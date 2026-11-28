/* What a phone call does to a sit (MainActivity audio focus -> window.FCPauseSession): the Quiet timer pauses, the
   background sound stops, the dark cover lifts, the phone's end bell is cancelled; Resume carries on with the time
   that was left, sound and bell back. A guided Faith prayer pauses the same way. */
'use strict';
const assert = require('assert');
const W = require('../../../tests/lib/web.cjs');
(async () => {
  const t = await W.open({ time: new Date(2026, 10, 26, 21, 30) });
  const { page, base } = t;
  await page.addInitScript(() => {
    window.__alarm = [];
    window.__dim = [];
    window.FCAndroid = Object.assign(window.FCAndroid || {}, {
      calmAlarm: (ms, label) => window.__alarm.push(ms),
      dimScreen: (on) => window.__dim.push(!!on),
      keepAwake: () => {}, setBusy: () => {}
    });
  });
  await page.goto(base + '#calm');
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('wl.calm.v1') || '{"sessions":[],"settings":{}}'); s.settings = Object.assign(s.settings || {}, { noise: 'brown', aim: 'calm' }); localStorage.setItem('wl.calm.v1', JSON.stringify(s)); });
  await page.reload();
  await t.step('a call pauses the Quiet timer: sound off, cover lifted, bell cancelled; Resume carries on', async () => {
    await page.goto(base + '#calm/s/timer'); await page.waitForSelector('#c-pp');
    await page.click('#c-len [data-len="5"]');
    await page.click('#c-pp');
    assert.strictEqual(await page.evaluate(() => WLNoise.current()), 'brown');
    await page.clock.runFor(70000); // a minute in: the dark cover is up
    assert.ok(await page.$('#c-dark'), 'dark cover up');
    const leftBefore = await page.textContent('#c-left');
    await page.evaluate(() => window.FCPauseSession());
    assert.strictEqual(await page.textContent('#c-pp'), '▶ Resume');
    assert.strictEqual(await page.evaluate(() => WLNoise.current()), 'off', 'sound off');
    assert.ok(!(await page.$('#c-dark')), 'cover lifted');
    assert.strictEqual(await page.evaluate(() => window.__alarm[window.__alarm.length - 1]), 0, 'end bell cancelled');
    await page.clock.runFor(120000); // the call lasts two minutes: the timer doesn't move
    assert.strictEqual(await page.textContent('#c-left'), leftBefore);
    await page.click('#c-pp');
    assert.strictEqual(await page.textContent('#c-pp'), '⏸ Pause');
    assert.strictEqual(await page.evaluate(() => WLNoise.current()), 'brown', 'sound back');
    const ms = await page.evaluate(() => window.__alarm[window.__alarm.length - 1]);
    assert.ok(ms > 225000 && ms <= 231000, 'bell re-armed for the ~3:50 left: ' + ms);
    await page.evaluate(() => window.FCPauseSession()); await page.goto(base + '#calm');
  });
  await t.step('533: phone call pauses a path sit for 35 min -> Finish here counts only time sat before pause, dark cover lifted, end alarm cancelled', async () => {
    await page.goto(base + '#calm/s/count'); await page.waitForSelector('#c-len');
    await page.click('#c-len [data-len="20"]');
    const beforeCount = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.calm.v1')).sessions.length);
    await page.click('#c-pp');
    assert.strictEqual(await page.evaluate(() => WLNoise.current()), 'brown');
    const armed = await page.evaluate(() => window.__alarm[window.__alarm.length - 1]);
    assert.strictEqual(armed, 20 * 60000, 'end alarm armed for 20 min: ' + armed);

    // Sit for 7 minutes: dark screen activates after 10 s and stays up
    await page.clock.runFor(7 * 60000);
    assert.ok(await page.$('#c-dark'), 'dark cover up during sit');
    assert.strictEqual(await page.evaluate(() => window.__dim[window.__dim.length - 1]), true, 'screen dimmed');

    // Phone call arrives -> pauses sit, lifts dark cover, stops sound, cancels end alarm
    await page.evaluate(() => window.FCPauseSession());
    assert.strictEqual(await page.textContent('#c-pp'), '▶ Resume');
    assert.strictEqual(await page.evaluate(() => WLNoise.current()), 'off', 'sound off');
    assert.strictEqual(await page.$('#c-dark'), null, 'dark cover lifted on call');
    assert.strictEqual(await page.evaluate(() => window.__dim[window.__dim.length - 1]), false, 'brightness restored');
    assert.strictEqual(await page.evaluate(() => window.__alarm[window.__alarm.length - 1]), 0, 'end alarm cancelled on call');

    // App backgrounded during a 35-minute phone call (longer than the 20-min sit), then user returns
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    const nowMs = await page.evaluate(() => Date.now());
    await page.clock.setSystemTime(nowMs + 35 * 60000);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });

    await page.waitForSelector('#c-finish-here', { state: 'visible' });
    assert.strictEqual((await page.textContent('#c-finish-here')).trim(), 'Finish here (7 min counts)');
    assert.strictEqual((await page.textContent('#c-pp')).trim(), '▶ Carry on');
    assert.strictEqual(await page.$('#c-dark'), null, 'dark cover stays lifted while paused');
    assert.strictEqual(await page.evaluate(() => window.__alarm[window.__alarm.length - 1]), 0, 'end alarm still cancelled');

    // Tap Finish here: logs 7 min (not 20 or 42), pre-ticks Interrupted, keeps cover lifted and alarm cancelled
    await page.click('#c-finish-here');
    await page.waitForSelector('#c-after', { state: 'visible' });
    assert.strictEqual(await page.getAttribute('#c-hind [data-h="Interrupted"]', 'aria-pressed'), 'true', 'Interrupted pre-ticked');
    assert.strictEqual(await page.evaluate(() => WLNoise.current()), 'off');
    assert.strictEqual(await page.evaluate(() => window.__alarm[window.__alarm.length - 1]), 0, 'end alarm cancelled after Finish here');
    assert.strictEqual(await page.evaluate(() => window.__dim[window.__dim.length - 1]), false, 'brightness stays restored');
    const sessions = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.calm.v1')).sessions);
    assert.strictEqual(sessions.length, beforeCount + 1);
    const last = sessions[sessions.length - 1];
    assert.strictEqual(last.id, 'count');
    assert.ok(last.mins >= 6.8 && last.mins <= 7.2, 'minutes counted = time sat before call (~7 min): ' + last.mins);
    // Dark cover must not re-arm after finishing
    await page.clock.runFor(20000);
    assert.strictEqual(await page.$('#c-dark'), null, 'dark cover stays gone after Finish here');
    await page.click('#c-save'); await page.waitForSelector('#c-today');
  });
  await t.step('a call pauses a guided Faith prayer too', async () => {
    await page.goto(base + '#faith/session/day/1'); await page.waitForSelector('#pp');
    if ((await page.getAttribute('#pp', 'data-state')) !== 'playing') await page.click('#pp');
    await page.waitForFunction(() => document.getElementById('pp').dataset.state === 'playing');
    await page.evaluate(() => window.FCPauseSession());
    assert.notStrictEqual(await page.getAttribute('#pp', 'data-state'), 'playing');
    await page.goto(base + '#home');
  });
  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('call pause');
})().catch((e) => { console.error(e); process.exit(1); });

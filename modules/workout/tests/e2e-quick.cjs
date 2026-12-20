/* 892: the 15-minute version of a Move day: offered over the holidays (23 Dec - 2 Jan) and from 8 pm; one round of each
   superset (one set chip per move, rest goes straight on to the next superset); it counts as a full workout and the
   next full day's advice still builds on the last full workout. "Do the full workout" switches back. 44 px, contrast,
   no sideways scroll at 320 px / 1.3x text, light, dark and night. */
'use strict';
const assert = require('assert');
const Wb = require('../../../tests/lib/web.cjs');
const A = require('../../../tests/lib/a11y.cjs');
(async () => {
  const t = await Wb.open({ time: new Date(2026, 11, 20, 12, 0) }); // Sun 20 Dec, noon
  const { page, base } = t;
  const at = (d, h) => new Date(2026, 11, d, h, 0).toISOString();
  const full = { id: 'f1', date: '2026-12-17', day: 'C', start: at(17, 17), end: at(17, 18),
    sets: [11, 10, 9].map((val, k) => ({ i: 0, ex: 'Bulgarian Split Squats', n: k + 1, val, w: 15, at: at(17, 17) })) };
  const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('wl.workout.v1')));
  await page.goto(base + '#home');
  await page.evaluate((f) => localStorage.setItem('wl.workout.v1', JSON.stringify({ equipment: 'adjustable', weights: {}, sessions: [f], history: [], next: {} })), full);

  await t.step('an ordinary day at noon: no 15-minute offer', async () => {
    await page.goto(base + '#workout'); await page.reload(); await page.waitForSelector('#ex-0');
    assert.strictEqual(await page.$('#wo-quick'), null);
  });
  await t.step('from 8 pm: offered; picking it shows one set per move and the card says how to go back', async () => {
    await page.clock.setFixedTime(new Date(2026, 11, 20, 20, 15));
    await page.goto(base + '#home'); await page.goto(base + '#workout'); await page.waitForSelector('#wo-quick-on');
    assert.match(await page.textContent('#wo-quick'), /15-minute version.*one round of each superset.*counts as a full workout/);
    assert.strictEqual(await page.locator('#ex-0 .setchips .sc').count(), 3, 'full day before picking it');
    await page.click('#wo-quick-on');
    await page.waitForSelector('#wo-quick-off');
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'wo-quick-off', 'focus on the way back');
    assert.strictEqual(await page.locator('#ex-0 .setchips .sc').count(), 1);
    assert.match(await page.textContent('#ex-0 .adv'), /^1 × /);
    assert.match(await page.textContent('#ex-0 .adv'), /Last: 11\/10\/9/, 'advice from the last full workout');
    await page.click('#wo-quick-off'); await page.waitForSelector('#wo-quick-on');
    assert.strictEqual(await page.locator('#ex-0 .setchips .sc').count(), 3, 'back to the full day');
    assert.strictEqual((await state()).quickDay, undefined);
  });
  await t.step('a11y: 44 px, contrast and no sideways scroll at 320 px / 1.3x, light, dark and night', async () => {
    await page.setViewportSize({ width: 320, height: 700 });
    for (const th of ['light', 'dark', 'night']) await A.auditContainers(page, th, 1.3, ['#wo-quick']);
    await page.click('#wo-quick-on'); await page.waitForSelector('#wo-quick-off');
    for (const th of ['light', 'dark', 'night']) await A.auditContainers(page, th, 1.3, ['#wo-quick']);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1, since: '2026-10-01T12:00:00.000Z' })));
    await page.reload(); await page.waitForSelector('#wo-quick-off');
  });
  await t.step('logging: one set and on to the partner, then straight to the next superset; Finish counts it as a workout', async () => {
    const day = (await state()).sessions.length; assert.strictEqual(day, 1);
    await page.fill('#ex-0 .val', '13'); await page.click('#ex-0 .logbtn');
    await page.waitForSelector('#restbar:not([hidden])');
    assert.match(await page.textContent('#rest-label'), /Next: .* \(set 1\)/);
    assert.ok(await page.$('#ex-0.ex-done'), 'one set and the move is done');
    await page.click('#rest-skip');
    await page.click('#ex-1 .logbtn');
    await page.waitForSelector('#restbar:not([hidden])');
    const nxt = await page.textContent('#ex-2 h3');
    assert.ok((await page.textContent('#rest-label')).includes('Rest, then ' + nxt.trim()), await page.textContent('#rest-label'));
    await page.click('#rest-skip');
    const s = await state(), open = s.sessions[s.sessions.length - 1];
    assert.strictEqual(open.quick, true);
    await page.click('#wo-finish');
    await page.waitForSelector('#wo-done-today');
    const s2 = await state();
    assert.ok(s2.sessions[s2.sessions.length - 1].end, 'finished');
  });
  await t.step('next time: the full day again, and its advice still builds on the last full workout', async () => {
    await page.clock.setFixedTime(new Date(2026, 11, 21, 12, 0)); // Mon 21 Dec noon: no offer
    await page.goto(base + '#home'); await page.goto(base + '#workout');
    await page.waitForSelector('#ex-0');
    assert.strictEqual(await page.$('#wo-quick'), null);
    const w = await page.evaluate(() => WorkoutCore.last(JSON.parse(localStorage.getItem('wl.workout.v1')), 'Bulgarian Split Squats'));
    assert.deepStrictEqual(w.sets, [11, 10, 9], 'the full one, not the 15-minute 13');
    assert.ok(await page.evaluate(() => WorkoutCore.weekStats(JSON.parse(localStorage.getItem('wl.workout.v1')), new Date(2026, 11, 20, 21)).thisWeek >= 2), 'the short one counts');
  });
  await t.step('holidays: offered in the daytime too (24 Dec)', async () => {
    await page.clock.setFixedTime(new Date(2026, 11, 24, 10, 0));
    await page.goto(base + '#home'); await page.goto(base + '#workout'); await page.waitForSelector('#wo-quick-on');
  });
  await t.step('893: Home\'s Move card offers it too (holidays / from 8 pm): one tap picks it and opens Move as the 15-minute day', async () => {
    await page.clock.setFixedTime(new Date(2026, 11, 26, 10, 0));
    await page.goto(base + '#workout'); await page.goto(base + '#home');
    await page.waitForSelector('#wo-home-quick');
    await page.click('#wo-home-quick');
    await page.waitForSelector('#wo-quick-off');
    assert.strictEqual(await page.locator('#ex-0 .setchips .sc').count(), 1);
    assert.strictEqual((await state()).quickDay, '2026-12-26');
    await page.goto(base + '#home'); await page.waitForSelector('.home-card');
    assert.strictEqual(await page.$('#wo-home-quick'), null, 'picked already: Start opens it');
    // not on an ordinary afternoon
    await page.clock.setFixedTime(new Date(2027, 0, 5, 15, 0));
    await page.goto(base + '#workout'); await page.goto(base + '#home'); await page.waitForSelector('.home-card');
    assert.strictEqual(await page.$('#wo-home-quick'), null);
    // 320 px, 1.3x: the card's buttons fit and are 44 px
    await page.clock.setFixedTime(new Date(2027, 0, 5, 20, 30));
    await page.setViewportSize({ width: 320, height: 700 });
    for (const th of ['light', 'dark', 'night']) {
      await A.auditContainers(page, th, 1.3, ['.home-card[data-module="workout"]']);
      await page.waitForSelector('#wo-home-quick');
      const r = { over: await A.overflow(page), small: await A.smallTargets(page, '#wo-home-quick', { hidden: 'none', round: false }) };
      assert.deepStrictEqual(r, { over: 0, small: [] }, th);
    }
    await page.setViewportSize({ width: 390, height: 844 });
  });
  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('workout quick');
})().catch((e) => { console.error(String(e && e.stack || e).slice(0, 3000)); process.exit(1); });

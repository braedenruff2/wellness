/* Task 516: an app update downloaded but still not installed a day later gets one card on Home with the button
   (Update now when updates are allowed, Allow updates when not); none in the first day, none when up to date, and it
   goes once the update is installed. */
'use strict';
const assert = require('assert');
const W = require('./lib/web.cjs');
(async () => {
  const t = await W.open({ time: new Date(2026, 10, 28, 9, 0) });
  const { page, base } = t;
  await page.addInitScript(() => {
    const saved = JSON.parse(sessionStorage.getItem('__u') || 'null');
    window.__u = saved || { version: '0.1.20261127.1924', code: 1, ready: false, readyName: '', allowed: true, checked: Date.now(), error: '' };
    window.__calls = [];
    window.FCAndroid = Object.assign(window.FCAndroid || {}, {
      updateStatus: () => JSON.stringify(window.__u),
      updateCheck: () => {}, updateAllow: () => window.__calls.push('allow'), updateInstall: () => window.__calls.push('install')
    });
  });
  const setU = (u) => page.evaluate((u) => { Object.assign(window.__u, u); sessionStorage.setItem('__u', JSON.stringify(window.__u)); }, u);
  const home = async () => { await page.goto(base + '#settings'); await page.goto(base + '#home'); await page.waitForSelector('#wl-today'); };
  await t.step('up to date: no card', async () => {
    await home();
    assert.strictEqual(await page.$('#wl-upd-nudge'), null);
  });
  await t.step('an update just downloaded: no card on the first day', async () => {
    await setU({ ready: true, readyName: '0.1.20261128.1915' });
    await home();
    assert.strictEqual(await page.$('#wl-upd-nudge'), null);
    await page.clock.fastForward(20 * 3600e3); await home();
    assert.strictEqual(await page.$('#wl-upd-nudge'), null, 'still within a day');
  });
  await t.step('a day later, still not installed: the card with Update now', async () => {
    await page.clock.fastForward(5 * 3600e3); await home();
    const txt = await page.textContent('#wl-upd-nudge');
    assert.ok(/An app update is waiting.*0\.1\.20261128\.1915.*downloaded Nov 28/.test(txt), txt);
    await page.click('#wl-upd-now');
    assert.deepStrictEqual(await page.evaluate(() => window.__calls), ['install']);
    assert.ok(await page.isDisabled('#wl-upd-now'));
  });
  await t.step('526: Android is waiting for a tap: the card says where to tap', async () => {
    await setU({ error: 'install: waiting for a tap (notification)' }); await home();
    assert.ok(/waiting for your OK: tap the “Wellness update ready” notification/.test(await page.textContent('#wl-upd-nudge')));
    await setU({ error: '' });
  });
  await t.step('a newer update replaces it: the day starts again', async () => {
    await setU({ readyName: '0.1.20261129.0100' }); await home();
    assert.strictEqual(await page.$('#wl-upd-nudge'), null);
  });
  await t.step('updates not allowed: the card asks for the one-time OK', async () => {
    await page.clock.fastForward(25 * 3600e3);
    await setU({ allowed: false }); await home();
    assert.ok(/needs your OK once/.test(await page.textContent('#wl-upd-nudge')));
    await page.click('#wl-upd-allow');
    assert.strictEqual(await page.evaluate(() => window.__calls[window.__calls.length - 1]), 'allow');
  });
  await t.step('allowed in Android, back in the app: the card turns into Update now (FCUpdateState), and the button works again', async () => {
    await page.evaluate(() => { Object.assign(window.__u, { allowed: true }); sessionStorage.setItem('__u', JSON.stringify(window.__u)); window.FCUpdateState(); });
    assert.ok(await page.$('#wl-upd-now'), 'Update now shown');
    assert.ok(!(await page.isDisabled('#wl-upd-now')));
    await page.click('#wl-upd-now');
    assert.ok(await page.isDisabled('#wl-upd-now'));
    await page.evaluate(() => window.FCUpdateState()); // the install was cancelled: Android says so
    assert.ok(!(await page.isDisabled('#wl-upd-now')), 'enabled again after a cancelled install');
  });
  await t.step('installed: Android says so (FCUpdateState) and the card goes at once', async () => {
    await page.evaluate(() => { Object.assign(window.__u, { ready: false, readyName: '', allowed: true, version: '0.1.20261129.0100' }); sessionStorage.setItem('__u', JSON.stringify(window.__u)); window.FCUpdateState(); });
    assert.strictEqual(await page.$('#wl-upd-nudge'), null);
    assert.strictEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('wl.shell.v1')).updSeen), undefined, 'forgotten once installed');
  });
  await t.step('fits at 320 px and text size 1.3; button is 44 px', async () => {
    await setU({ ready: true, readyName: '0.1.20261130.0100' }); await home();
    await page.clock.fastForward(25 * 3600e3);
    await page.evaluate(() => localStorage.setItem('wl.shell.v1', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('wl.shell.v1')), { textSize: 1.3 }))));
    await page.setViewportSize({ width: 320, height: 700 });
    await home();
    const h = await page.evaluate(() => Math.round(document.getElementById('wl-upd-now').getBoundingClientRect().height));
    assert.ok(h >= 44, 'button ' + h);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2), 'no sideways scroll');
  });
  await t.step('528: Home shows at most one nudge card (update > Drive sync > backup) and Not now works with an update waiting', async () => {
    const p2 = await page.context().newPage();
    await p2.clock.install({ time: new Date(2026, 10, 28, 9, 0) });
    await p2.addInitScript(() => {
      if (!sessionStorage.getItem('s528')) {
        localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1, since: '2026-11-01T12:00:00.000Z' }));
        sessionStorage.setItem('s528', '1');
      }
      window.__u2 = { version: '0.1.20261127.1924', code: 1, ready: true, readyName: '0.1.20261201.0100', allowed: true, checked: Date.now(), error: '' };
      window.FCAndroid = {
        updateStatus: () => JSON.stringify(window.__u2),
        updateCheck: () => {}, updateAllow: () => {}, updateInstall: () => {},
        syncStatus: () => JSON.stringify({ configured: false, name: '', lastSync: 0, error: '', busy: false, answersConfigured: false, answersName: '', answersError: '' }),
        syncPick: () => {}, syncRead: () => {}, syncWrite: () => {}
      };
    });
    const goHome = async () => { await p2.goto(base + '#settings'); await p2.goto(base + '#home'); await p2.waitForSelector('#wl-today'); };
    const shown = () => p2.evaluate(() => ['#wl-upd-nudge', '#wl-sync-nudge', '#wl-backup'].filter((s) => !!document.querySelector(s)));

    // Day 0: update downloaded (< 24 h), Drive sync unconfigured, backup overdue -> sync nudge shows; Not now hides it without clobbering updSeen
    await goHome();
    assert.deepStrictEqual(await shown(), ['#wl-sync-nudge'], 'first day of update: sync nudge beats backup');
    await p2.click('#wl-sync-later');
    assert.strictEqual(await p2.$('#wl-sync-nudge'), null, 'Not now hides sync nudge');
    const sh1 = await p2.evaluate(() => JSON.parse(localStorage.getItem('wl.shell.v1')));
    assert.ok(sh1.syncLater && sh1.updSeen && sh1.updSeen.name === '0.1.20261201.0100', 'Not now kept updSeen: ' + JSON.stringify(sh1));

    // Next Home draw still on Day 0 (sync deferred): backup nudge shows alone
    await goHome();
    assert.deepStrictEqual(await shown(), ['#wl-backup'], 'backup nudge shows once sync is deferred');

    // Advance 8 days so syncLater (7 d) and backup nudged (7 d) expire and ALL THREE nudges are due at once -> only update nudge shows
    const day0Nudged = await p2.evaluate(() => JSON.parse(localStorage.getItem('wl.shell.v1')).nudged);
    await p2.clock.fastForward(8 * 864e5);
    await goHome();
    assert.deepStrictEqual(await shown(), ['#wl-upd-nudge'], 'all three due: only update nudge shows');
    // Update won, so backup nudge did not advance SH.nudged
    assert.strictEqual(await p2.evaluate(() => JSON.parse(localStorage.getItem('wl.shell.v1')).nudged), day0Nudged, 'backup nudged not stamped while hidden by update');

    // Update finishes -> now sync & backup are both due -> only sync nudge shows
    await p2.evaluate(() => { Object.assign(window.__u2, { ready: false, readyName: '', version: '0.1.20261201.0100' }); });
    await goHome();
    assert.deepStrictEqual(await shown(), ['#wl-sync-nudge'], 'after update installed: sync nudge beats backup');

    // Defer sync again -> backup nudge shows alone
    await p2.click('#wl-sync-later');
    await goHome();
    assert.deepStrictEqual(await shown(), ['#wl-backup'], 'after sync deferred: backup nudge shows alone');
    await p2.close();
  });
  await t.step('542: Settings App updates card and Home card agree; Update now asks Android once across both screens', async () => {
    await page.evaluate(() => { window.__calls = []; });
    await setU({ ready: true, readyName: '0.1.20261205.0200', allowed: true, error: '' });
    await home();
    await page.clock.fastForward(25 * 3600e3);
    await home();
    const hTxt = await page.textContent('#wl-upd-nudge');
    assert.ok(hTxt.includes('0.1.20261205.0200') && !(await page.isDisabled('#wl-upd-now')));
    await page.goto(base + '#settings'); await page.waitForSelector('#wl-update');
    const sTxt = await page.textContent('#wl-update');
    assert.ok(sTxt.includes('0.1.20261205.0200') && !(await page.isDisabled('#wl-install')));
    // Tapping Update now in Settings disables #wl-install AND keeps #wl-upd-now on Home disabled until FCUpdateState
    await page.click('#wl-install');
    assert.deepStrictEqual(await page.evaluate(() => window.__calls), ['install']);
    assert.ok(await page.isDisabled('#wl-install'));
    await page.goto(base + '#home'); await page.waitForSelector('#wl-upd-now');
    assert.ok(await page.isDisabled('#wl-upd-now'), 'Home button stays disabled while install is running');
    // Cancelled install (FCUpdateState) re-enables both; tapping Home disables Settings
    await page.evaluate(() => window.FCUpdateState());
    assert.ok(!(await page.isDisabled('#wl-upd-now')));
    await page.click('#wl-upd-now');
    assert.strictEqual((await page.evaluate(() => window.__calls)).length, 2);
    await page.goto(base + '#settings'); await page.waitForSelector('#wl-install');
    assert.ok(await page.isDisabled('#wl-install'), 'Settings button stays disabled while Home install is running');
    await page.evaluate(() => window.FCUpdateState());
    assert.ok(!(await page.isDisabled('#wl-install')));
  });
  await t.step('890: Settings says a failed check didn\'t get through instead of "Up to date"; an install wait still reads as before', async () => {
    await setU({ ready: false, readyName: '', allowed: true, error: 'GitHub: HTTP 503' });
    await page.goto(base + '#home'); await page.goto(base + '#settings'); await page.waitForSelector('#wl-update');
    let txt = await page.textContent('#wl-update');
    assert.ok(/The last check \(.+\) didn.t get through\./.test(txt) && /Last check: GitHub: HTTP 503/.test(txt) && !/Up to date/.test(txt), txt);
    await setU({ error: '' }); await page.goto(base + '#home'); await page.goto(base + '#settings'); await page.waitForSelector('#wl-update');
    txt = await page.textContent('#wl-update');
    assert.ok(/Up to date as of/.test(txt) && !/didn.t get through/.test(txt), txt);
  });
  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('update nudge');
})().catch((e) => { console.error(String(e && e.stack || e).slice(0, 3000)); process.exit(1); });

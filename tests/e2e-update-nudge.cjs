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
  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('update nudge');
})().catch((e) => { console.error(String(e && e.stack || e).slice(0, 3000)); process.exit(1); });

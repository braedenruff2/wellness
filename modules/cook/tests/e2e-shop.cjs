/* Cooking > Fridge & shopping list > "Price this list at my stores": set up the stores, ask (the PC answers or the
   request waits for the cloud), the plan by store, a cloud answer arriving later, and the card at 320 px / text 1.3. */
'use strict';
const assert = require('assert');
const W = require('../../../tests/lib/web.cjs');
const ANSWER = { checked: '2026-12-14', stores: [{ name: 'Store B', items: [{ item: 'chicken thighs', buy: 'Family pack, about 1 kg', price: 11, sale: true }, { item: 'garlic', buy: '3 bulbs', price: 3.5 }] }],
  total: 14.5, options: [{ label: 'all at Store B', total: 14.5 }, { label: 'all at Store A', total: 18 }], why: 'Store B is cheaper and you go anyway.' };
// the phone's PC link and Drive sync (as in e2e-planner): test.pc.down makes the PC unreachable, so requests queue
const FAKE = `
  (function () {
    function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
    var d = window.__drive = { configured: true, content: ls('test.drive.content') || '' };
    var pc = window.__pc = { asks: [] };
    window.FCAndroid = {
      pcStatus: function () { return '{"paired":true,"host":"192.168.1.20","name":"PC"}'; },
      pcRequest: function (id, op, a, b) {
        Promise.resolve().then(function () {
          if (ls('test.pc.down') === '1') return window.FCPcDone(id, false, "couldn't reach the PC at 192.168.1.20.");
          if (op === 'post' && a === '/v1/ask') { var body = JSON.parse(b); pc.asks.push(body); return window.FCPcDone(id, true, JSON.stringify({ job: 'j' + pc.asks.length })); }
          if (op === 'get' && /^\\/v1\\/job/.test(a)) return setTimeout(function () { window.FCPcDone(id, true, JSON.stringify({ state: 'done', answer: ${JSON.stringify(ANSWER)} })); }, 30);
          window.FCPcDone(id, true, '{}');
        });
      },
      syncStatus: function () { return JSON.stringify({ configured: d.configured, name: 'wellness-sync.json', lastSync: 0, error: '', busy: false }); },
      syncRead: function (id) { Promise.resolve().then(function () { window.FCSyncDone(id, true, d.content); }); },
      syncWrite: function (id, text) { Promise.resolve().then(function () { d.content = text; ls('test.drive.content', text); window.FCSyncDone(id, true, ''); }); }
    };
  })();
`;
(async () => {
  const t = await W.open({ time: new Date(2026, 11, 14, 9, 0) });
  const { page, base } = t;
  await page.addInitScript(FAKE);
  await page.goto(base + '#home');
  await page.evaluate(() => {
    const s = CookCore.defaults(), now = new Date();
    CookCore.ensureWeekPlan(s, now);
    const days = CookCore.weekDays(now);
    CookCore.applyAiPlan(s, { days: [{ date: days[0], dinner: { title: 'Adobo', steps: ['Brown the chicken', 'Simmer with garlic'], ingredients: [
      { name: 'chicken thighs', qty: 1000, unit: 'g', cat: 'meat' }, { name: 'garlic', qty: 6, unit: 'cloves', cat: 'produce' }] } }] }, now);
    for (const d of days) for (const m of CookCore.MEALS) if (!(m === 'dinner' && d === days[0])) CookCore.markSlot(s, d, m, 'skipped', '', now);
    localStorage.setItem('wl.cook.v1', JSON.stringify(s));
    WL.modules.cook.reload();
  });
  await t.step('first time: a form for his stores; saving needs at least one store', async () => {
    await page.goto(base + '#cook/pantry');
    await page.waitForSelector('#ck-stores-form');
    await page.click('#ck-stores-form button[type="submit"]');
    assert.ok(await page.$('#ck-stores-form'), 'still the form');
    await page.fill('#ck-store-0', 'Store A'); await page.fill('#ck-worth-0', '0');
    await page.fill('#ck-store-1', 'Store B'); await page.fill('#ck-worth-1', '0');
    await page.fill('#ck-store-2', 'Store C'); await page.fill('#ck-worth-2', '25');
    await page.click('#ck-stores-form button[type="submit"]');
    await page.waitForSelector('#ck-price');
    assert.ok(/Store A · Store B · Store C \(worth a stop from \$25\)/.test(await page.textContent('#ck-stores-list')));
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.cook.v1')).shop.stores);
    assert.deepStrictEqual(saved, [{ name: 'Store A', worth: 0 }, { name: 'Store B', worth: 0 }, { name: 'Store C', worth: 25 }]);
  });

  await t.step('Check prices: Claude gets his stores and what is left to buy; the plan shows by store with prices', async () => {
    await page.click('#ck-price');
    await page.waitForSelector('#ck-price-res');
    const ask = await page.evaluate(() => window.__pc.asks[0]);
    assert.strictEqual(ask.task, 'cook-shop');
    assert.deepStrictEqual(ask.input.stores.map((s) => s.worth), [0, 0, 25]);
    assert.deepStrictEqual(ask.input.items.map((x) => x.item).sort(), ['chicken thighs', 'garlic']);
    assert.ok(!('listKey' in ask.input), 'the list key stays on the phone');
    const res = await page.textContent('#ck-price-res');
    assert.ok(/Buy it all at Store B · about \$14\.50/.test(res) && /Family pack, about 1 kg/.test(res) && /\$11\.00\s*sale/.test(res) && /Compared: all at Store B \$14\.50 · all at Store A \$18\.00/.test(res), res);
    assert.ok(await page.$('#ck-price-copy'));
    assert.strictEqual(await page.$('#ck-price-stale'), null);
  });

  await t.step('ticking an item bought makes the prices stale ("check again")', async () => {
    const idx = await page.$$eval('#ck-shop li', (ls) => ls.findIndex((l) => /garlic/i.test(l.textContent)));
    await page.click('#ck-shop li:nth-child(' + (idx + 1) + ') [data-buy]');
    await page.waitForSelector('#ck-price-stale');
  });

  await t.step('PC not answering: the request waits for the cloud; the cloud answer lands on the card, no longer stale', async () => {
    await page.evaluate(() => localStorage.setItem('test.pc.down', '1'));
    await page.click('#ck-price');
    await page.waitForSelector('#ck-price-queued');
    assert.ok(await page.$('#ck-price[disabled]'), 'one request at a time');
    await page.waitForFunction(() => (JSON.parse(window.__drive.content || '{}').requests || []).some((r) => r.task === 'cook-shop'));
    const req = (await page.evaluate(() => JSON.parse(window.__drive.content).requests)).find((r) => r.task === 'cook-shop');
    assert.deepStrictEqual(req.input.items.map((x) => x.item), ['chicken thighs'], 'garlic was ticked bought');
    await page.evaluate((id) => {
      const f = JSON.parse(window.__drive.content);
      f.answers = { [id]: { task: 'cook-shop', answer: { checked: '2026-12-14', stores: [{ name: 'Store A', items: [{ item: 'chicken thighs', buy: 'Bone-in thighs 1.1 kg', price: 9.9 }] }], total: 9.9, why: 'Cheapest at Store A this week.' } } };
      window.__drive.content = JSON.stringify(f); return WL.driveSync.sync();
    }, req.id);
    await page.waitForFunction(() => /Buy it all at Store A · about \$9\.90/.test((document.querySelector('#ck-price-res') || {}).textContent || ''));
    assert.strictEqual(await page.$('#ck-price-stale'), null, 'priced for the list as it is now');
    assert.strictEqual(await page.$('#ck-price-queued'), null);
    await page.evaluate(() => localStorage.removeItem('test.pc.down'));
  });

  await t.step('the card at 320 px and text 1.3: no overflow, buttons 44 px', async () => {
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('wl.shell.v1') || '{}'); s.textSize = 1.3; localStorage.setItem('wl.shell.v1', JSON.stringify(s)); });
    await page.setViewportSize({ width: 320, height: 760 });
    await page.reload(); await page.waitForSelector('#ck-stores');
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(ov <= 2, 'overflow ' + ov);
    const small = await page.$$eval('#ck-stores button', (bs) => bs.filter((b) => b.offsetParent && (b.getBoundingClientRect().height < 44 || b.getBoundingClientRect().width < 44)).map((b) => b.id || b.textContent));
    assert.deepStrictEqual(small, []);
    await page.click('#ck-stores-edit');
    await page.waitForSelector('#ck-stores-form');
    const ov2 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(ov2 <= 2, 'form overflow ' + ov2);
    assert.strictEqual(await page.inputValue('#ck-store-2'), 'Store C');
    // 653: 3 saved stores show a 4th blank input so a 4th store can be added
    assert.ok(await page.$('#ck-store-3'), '4th store input available when 3 are saved');
    await page.fill('#ck-store-3', 'Store D'); await page.fill('#ck-worth-3', '15');
    await page.click('#ck-stores-form button[type="submit"]');
    await page.waitForSelector('#ck-price');
    assert.ok(/Store D \(worth a stop from \$15\)/.test(await page.textContent('#ck-stores-list')));
    await page.setViewportSize({ width: 360, height: 760 });
  });

  await t.step('653: navigating away to #home while Check prices runs never overwrites #home', async () => {
    await page.click('#ck-price');
    // Immediately navigate to #home before the 30 ms fake PC answer lands
    await page.goto(base + '#home');
    await page.waitForSelector('#wl-today');
    await page.waitForTimeout(120);
    assert.strictEqual(await page.evaluate(() => location.hash), '#home');
    assert.ok(await page.$('#wl-today'), '#home stays rendered when cook-shop finishes in background');
    assert.strictEqual(await page.$('#ck-stores'), null, '#cook/pantry did not overwrite #home');
  });

  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('cooking store prices');
})().catch((e) => { console.error(String(e && e.stack || e).slice(0, 3000)); process.exit(1); });

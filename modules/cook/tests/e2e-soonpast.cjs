/* 856: Use soon with things already past their day (a fridge list not updated for a while): still-good items keep the
   list with (today) / (n d); past ones get one line asking him to check them; Home says how many when nothing good is due. */
'use strict';
const assert = require('assert');
const Wb = require('../../../tests/lib/web.cjs');

(async () => {
  const t = await Wb.open({ time: new Date(2026, 11, 18, 14, 30) });
  const { page, base } = t;
  const seed = (items) => page.evaluate((items) => {
    const now = new Date(), s = CookCore.defaults();
    CookCore.ensureWeekPlan(s, now);
    items.forEach((x) => CookCore.addPantryItem(s, x, new Date(2026, 11, 9, 9, 0)));
    localStorage.setItem('wl.cook.v1', JSON.stringify(s));
  }, items);

  await t.step('past items: one line, not "(today)"; still-good ones listed as before', async () => {
    await page.goto(base + '#cook');
    await page.waitForSelector('[data-ck-meal="dinner"]');
    await seed([
      { name: 'spinach', cat: 'produce', expires: '2026-12-13' }, { name: 'bok choy', cat: 'produce', expires: '2026-12-14' },
      { name: 'pears', cat: 'produce', expires: '2026-12-14' }, { name: 'eggplant', cat: 'produce', expires: '2026-12-14' },
      { name: 'green beans', cat: 'produce', expires: '2026-12-14' },
      { name: 'whole milk', cat: 'dairy', expires: '2026-12-18' }, { name: 'cheddar', cat: 'dairy', expires: '2026-12-19' }
    ]);
    await page.reload(); await page.goto(base + '#cook');
    await page.waitForSelector('#ck-soon');
    const txt = await page.textContent('#ck-soon');
    assert.ok(/whole milk \(today\)/.test(txt) && /cheddar \(1 d\)/.test(txt), txt);
    assert.ok(!/spinach \(today\)|pears \(today\)/.test(txt), 'past items are not "today": ' + txt);
    const past = await page.textContent('#ck-soon-past');
    assert.ok(/^Past their day: spinach, bok choy, eggplant and 2 more\. Still there\? Check the fridge list$/.test(past.trim()), past);
    await page.click('#ck-soon-past a');
    await page.waitForSelector('#ck-p-name');
    assert.strictEqual(await page.evaluate(() => location.hash), '#cook/pantry');
    // Home: the good ones first
    await page.goto(base + '#home');
    const home = await page.textContent('.home-card[data-module="cook"]');
    assert.ok(/Use soon: whole milk \(today\), cheddar \(1 d\)/.test(home), home);
    assert.strictEqual(await page.$('#ck-home-past'), null);
  });
  await t.step('only past items: Home says how many and links to the fridge list; the Cooking card has no empty list', async () => {
    await seed([{ name: 'spinach', cat: 'produce', expires: '2026-12-13' }, { name: 'pears', cat: 'produce', expires: '2026-12-17' }]);
    await page.reload(); await page.goto(base + '#home');
    await page.waitForSelector('#ck-home-past');
    assert.ok(/2 things in the fridge list are past their day: check them/.test(await page.textContent('#ck-home-past')));
    assert.ok(!/Use soon:/.test(await page.textContent('.home-card[data-module="cook"]')));
    await page.click('#ck-home-past a');
    await page.waitForSelector('#ck-p-name');
    await page.goto(base + '#cook');
    await page.waitForSelector('#ck-soon-past');
    assert.ok(/Past their day: spinach, pears\./.test(await page.textContent('#ck-soon-past')));
    assert.strictEqual(await page.$$eval('#ck-soon > p.meta', (ps) => ps.length), 1, 'just the past line');
  });
  await t.step('855: a fridge list saved by an older version (fish sauce "use by" 2 days after buying) is repaired when the app opens', async () => {
    await page.evaluate(() => {
      const s = CookCore.defaults(); CookCore.ensureWeekPlan(s, new Date());
      const at = new Date(2026, 11, 9, 8, 55).toISOString();
      s.pantry = [
        { id: 'a', name: 'fish sauce (patis)', qty: 9, unit: 'tsp', status: 'low', expires: '2026-12-11', cat: 'pantry', added: at, updated: at },
        { id: 'b', name: 'frozen salmon or haddock', qty: 800, unit: 'g', status: 'plenty', expires: '2026-12-11', cat: 'frozen', added: at, updated: at },
        { id: 'c', name: 'lemons', qty: 1, unit: '', status: 'plenty', expires: '2026-12-14', cat: 'produce', added: at, updated: at },
        { id: 'd', name: 'spinach', qty: 300, unit: 'g', status: 'plenty', expires: '2026-12-13', cat: 'produce', added: at, updated: at }
      ];
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
    });
    await page.reload(); await page.goto(base + '#cook');
    await page.waitForSelector('#ck-soon-past');
    const ex = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.cook.v1')).pantry.map((p) => p.expires));
    assert.deepStrictEqual(ex, [null, null, '2026-12-30', '2026-12-13'], 'saved repaired');
    const txt = await page.textContent('#ck-soon');
    assert.ok(!/fish sauce|frozen salmon|lemons/.test(txt) && /Past their day: spinach\./.test(txt), txt);
  });
  await t.step('320 px, text 1.3: the past lines fit (no sideways scroll), no page errors', async () => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '130%'; });
    await page.goto(base + '#home'); await page.goto(base + '#cook');
    await page.waitForSelector('#ck-soon-past');
    await t.noOverflow(['#cook', '#home']);
    assert.deepStrictEqual(t.errors, []);
  });
  await t.close('cook use-soon past e2e');
})().catch((e) => { console.error(String(e && e.stack || e).slice(0, 3000)); process.exit(1); });

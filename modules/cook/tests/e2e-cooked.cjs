/* 655: cooked food in the fridge. After "Made it" on a dinner: "Any left over?" (servings), the "In the fridge,
   cooked" card with eat-by, Had some / Gone, past 3 days "best thrown out", the chat input carries it, a backup round
   trip keeps it, and "Back to plan" takes it off again. */
'use strict';
const assert = require('assert');
const Wb = require('../../../tests/lib/web.cjs');

(async () => {
  const t = await Wb.open({ time: new Date(2026, 11, 9, 19, 0) }); // Wed 9 Dec, 7 pm
  const { page, base } = t;
  const cook = () => page.evaluate(() => JSON.parse(localStorage.getItem('wl.cook.v1')));

  await t.step('Made it on dinner asks how much is left; breakfast never asks', async () => {
    await page.goto(base + '#cook');
    await page.waitForSelector('[data-ck-made="dinner"]');
    await page.click('[data-ck-made="breakfast"]');
    await page.waitForFunction(() => document.querySelector('[data-ck-meal="breakfast"]').textContent.includes('Made'));
    assert.strictEqual(await page.$('[data-ck-left^="breakfast|"]'), null, 'no question for breakfast');
    await page.click('[data-ck-made="dinner"]');
    await page.waitForSelector('[data-ck-left="dinner|3"]');
    const h = await page.$eval('[data-ck-left="dinner|3"]', (e) => Math.round(e.getBoundingClientRect().height));
    assert.ok(h >= 44, 'tap target >= 44 px: ' + h);
    await page.click('[data-ck-left="dinner|3"]');
    await page.waitForSelector('#ck-cooked');
    assert.strictEqual(await page.$('[data-ck-left^="dinner|"]'), null, 'asked once');
    const txt = await page.textContent('#ck-cooked');
    assert.ok(/3 servings · eat by Sat/.test(txt), txt);
    const s = await cook();
    assert.deepStrictEqual(s.planner.cooked.map((c) => c.key + ' ' + c.servings), ['2026-12-09|dinner 3']);
  });

  await t.step('Had some takes one; the chat input lists it; a backup round trip keeps it', async () => {
    await page.click('[data-ck-cooked-eat="2026-12-09|dinner"]');
    await page.waitForFunction(() => /2 servings/.test(document.getElementById('ck-cooked').textContent));
    const input = await page.evaluate(() => window.CookPlan.chatInput(JSON.parse(localStorage.getItem('wl.cook.v1')), new Date(2026, 11, 9, 19, 30), {}));
    assert.strictEqual(input.cooked.length, 1);
    assert.ok(/: 2 servings, made 2026-12-09, eat by 2026-12-12$/.test(input.cooked[0]), input.cooked[0]);
    const back = await page.evaluate(() => window.CookPlan.validate(JSON.parse(JSON.stringify(JSON.parse(localStorage.getItem('wl.cook.v1')).planner))));
    assert.deepStrictEqual(back.cooked.map((c) => c.servings), [2]);
  });

  await t.step('four days later it says to throw it out (no "Had some"), Gone takes it off; Back to plan clears it', async () => {
    await page.clock.setSystemTime(new Date(2026, 11, 13, 12, 0));
    await page.goto(base + '#home'); await page.goto(base + '#cook');
    await page.waitForSelector('#ck-cooked');
    assert.ok(/best thrown out/.test(await page.textContent('#ck-cooked')));
    assert.strictEqual(await page.$('[data-ck-cooked-eat]'), null);
    const input = await page.evaluate(() => window.CookPlan.chatInput(JSON.parse(localStorage.getItem('wl.cook.v1')), new Date(2026, 11, 13, 12, 0), {}));
    assert.deepStrictEqual(input.cooked, [], 'too old to plan with');
    await page.click('[data-ck-cooked-gone="2026-12-09|dinner"]');
    await page.waitForFunction(() => !document.getElementById('ck-cooked'));
    // today's dinner: made with 2 left, then Back to plan: the leftovers go too
    await page.click('[data-ck-made="dinner"]');
    await page.click('[data-ck-left="dinner|2"]');
    await page.waitForSelector('#ck-cooked');
    await page.click('[data-ck-meal="dinner"] [data-ck-reset="dinner"]');
    await page.waitForFunction(() => !document.getElementById('ck-cooked'));
    assert.ok(!(await cook()).planner.cooked.some((c) => c.key === '2026-12-13|dinner'));
  });

  await t.step('fits at 320 px with text 1.3', async () => {
    await page.click('[data-ck-made="dinner"]');
    await page.click('[data-ck-left="dinner|4"]');
    await page.waitForSelector('#ck-cooked');
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(base + '#home'); await page.goto(base + '#cook');
    await page.waitForSelector('#ck-cooked');
    await page.evaluate(() => { document.documentElement.style.fontSize = '130%'; });
    await page.waitForTimeout(50);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(over <= 0, 'no sideways scroll: ' + over);
  });

  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('cook e2e-cooked');
})().catch((e) => { console.error(String(e && e.stack || e).slice(0, 3000)); process.exit(1); });

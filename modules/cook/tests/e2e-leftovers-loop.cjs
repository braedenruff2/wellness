/* 715: the whole leftovers loop over three days on the fake clock, so a break between the pieces built on 12 Dec
   (682 plan cooked food first, 690/691 "from the fridge", 696 saved servings, 697 log a leftovers meal, 683 Home's
   list, 705 Gone) shows up in one place. */
'use strict';
const assert = require('assert');
const Wb = require('../../../tests/lib/web.cjs');

(async () => {
  const t = await Wb.open({ time: new Date(2026, 11, 9, 19, 0) }); // Wed 9 Dec, 7 pm
  const { page, base } = t;
  const cook = () => page.evaluate(() => JSON.parse(localStorage.getItem('wl.cook.v1')));
  const at = async (d, hash) => { await page.clock.setSystemTime(d); await page.goto(base + '#settings'); await page.goto(base + hash); };

  await t.step('Wed: Made it on dinner, 3 left: tomorrow\'s lunch becomes leftovers from the fridge, 1 saved for it', async () => {
    await page.goto(base + '#cook');
    await page.waitForSelector('[data-ck-made="dinner"]');
    await page.click('[data-ck-made="dinner"]');
    await page.waitForSelector('[data-ck-left="dinner|3"]');
    await page.click('[data-ck-left="dinner|3"]');
    await page.waitForFunction(() => /Tomorrow’s lunch: leftovers of it/.test(document.getElementById('toast').textContent));
    await page.waitForSelector('#ck-cooked');
    assert.ok(/2 servings · eat by Sat · 1 more saved for tomorrow’s lunch/.test(await page.textContent('#ck-cooked')));
    const s = await cook();
    assert.strictEqual(s.plan.days['2026-12-10'].lunch.status, 'leftovers');
    assert.strictEqual(s.plan.days['2026-12-10'].lunch.cookedTaken, true);
  });

  await t.step('Thu lunch: Today and Home say it comes from the fridge; it goes to the food log once', async () => {
    await at(new Date(2026, 11, 10, 12, 30), '#cook');
    await page.waitForSelector('[data-ck-meal="lunch"]');
    assert.ok(/Leftovers from the fridge/.test(await page.textContent('[data-ck-meal="lunch"]')));
    await page.click('[data-ck-logmeal="lunch"]');
    await page.waitForSelector('[data-ck-logged="lunch"]');
    assert.strictEqual((await cook()).logs.filter((l) => l.date === '2026-12-10' && l.meal === 'lunch').length, 1);
    await at(new Date(2026, 11, 10, 12, 30), '#home');
    await page.waitForSelector('#ck-home-left');
    assert.ok(/From the fridge: just reheat, nothing to cook/.test(await page.textContent('.home-card[data-module="cook"]')));
    // after lunch time it's no longer "saved"
    await at(new Date(2026, 11, 10, 16, 0), '#cook');
    await page.waitForSelector('#ck-cooked');
    assert.ok(!/saved for/.test(await page.textContent('#ck-cooked')), await page.textContent('#ck-cooked'));
  });

  await t.step('Fri evening: Home lists it to eat by tomorrow; Gone takes it off and nothing points at it any more', async () => {
    await at(new Date(2026, 11, 11, 17, 0), '#home');
    await page.waitForSelector('#ck-home-cooked');
    assert.ok(/2 servings · eat by tomorrow/.test(await page.textContent('#ck-home-cooked')));
    await page.click('[data-ck-home-gone="2026-12-09|dinner"]');
    await page.waitForFunction(() => !document.getElementById('ck-home-cooked'));
    assert.ok(/^Taken off/.test(await page.textContent('#toast')));
    const s = await cook();
    assert.deepStrictEqual(s.planner.cooked.map((c) => c.servings), [0]);
    const held = Object.values(s.plan.days).flatMap((d) => Object.values(d)).filter((x) => x && x.cookedTaken);
    assert.deepStrictEqual(held, [], 'no meal holds a serving');
    await at(new Date(2026, 11, 11, 17, 0), '#cook/week');
    await page.waitForSelector('[data-wk-slot="2026-12-12|lunch"]');
    const week = await page.evaluate(() => [...document.querySelectorAll('[data-wk-slot]')].filter((e) => e.dataset.wkSlot >= '2026-12-11').map((e) => e.textContent).join(' '));
    assert.ok(!/from the fridge/.test(week), 'nothing ahead says from the fridge');
    assert.deepStrictEqual(t.errors, []);
  });

  await t.close('cook leftovers loop');
})().catch((e) => { console.error(e); process.exit(1); });

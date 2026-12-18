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
    // 682: tomorrow's lunch becomes leftovers of it (3 servings for 2 adults: one meal), which takes a serving
    assert.ok(/2 servings · eat by Sat · 1 more saved for tomorrow’s lunch/.test(txt), txt); // 696
    const s = await cook();
    assert.deepStrictEqual(s.planner.cooked.map((c) => c.key + ' ' + c.servings), ['2026-12-09|dinner 2']);
    const thu = s.plan.days['2026-12-10'];
    assert.strictEqual(thu.lunch.status, 'leftovers'); assert.strictEqual(thu.lunch.from, '2026-12-09|dinner'); assert.strictEqual(thu.lunch.cookedTaken, true);
    assert.strictEqual(thu.dinner.status, 'planned', 'one meal of leftovers only');
  });

  await t.step('703: with the other servings eaten, the saved one still shows ("all saved for tomorrow’s lunch"), no Had some', async () => {
    const keep = await page.evaluate(() => localStorage.getItem('wl.cook.v1'));
    for (let i = 0; i < 2; i++) { await page.click('[data-ck-cooked-eat="2026-12-09|dinner"]'); await page.waitForTimeout(50); }
    await page.waitForFunction(() => /all saved for tomorrow’s lunch/.test((document.getElementById('ck-cooked') || {}).textContent || ''));
    assert.strictEqual(await page.$('[data-ck-cooked-eat="2026-12-09|dinner"]'), null, 'nothing left to eat but the saved serving');
    // 705: Gone: tomorrow's lunch goes back to being cooked
    await page.click('[data-ck-cooked-gone="2026-12-09|dinner"]');
    await page.waitForFunction(() => /^Taken off\. Tomorrow’s lunch back to /.test(document.getElementById('toast').textContent));
    assert.strictEqual((await cook()).plan.days['2026-12-10'].lunch.status, 'planned');
    // 836: the saved serving went in the bin: counted as waste this week
    assert.deepStrictEqual((await cook()).planner.cooked.map((c) => [c.wasted, c.goneOn]), [[1, '2026-12-09']]);
    assert.strictEqual(await page.evaluate(() => WL.modules.cook.week()), '1 serving of cooked food thrown out (0 last week)');
    await page.evaluate((v) => { localStorage.setItem('wl.cook.v1', v); WL.modules.cook.reload(); }, keep);
    await page.goto(base + '#cook/week'); await page.goto(base + '#cook');
    await page.waitForFunction(() => /2 servings/.test((document.getElementById('ck-cooked') || {}).textContent || ''));
  });

  await t.step('690/691: the Week page and Home say that leftovers meal comes from the fridge (nothing to cook)', async () => {
    await page.goto(base + '#cook/week');
    await page.waitForSelector('[data-wk-slot="2026-12-10|lunch"]');
    const lunch = await page.textContent('[data-wk-slot="2026-12-10|lunch"]');
    assert.ok(/from the fridge/.test(lunch) && /Leftovers: /.test(lunch), lunch);
    assert.ok(!/from the fridge/.test(await page.textContent('[data-wk-slot="2026-12-10|dinner"]')), 'the planned dinner is cooked as usual');
    assert.ok(/Cooked Wed, eat by Sat — reheat/.test(lunch), '707: ' + lunch);
    await page.clock.setSystemTime(new Date(2026, 11, 10, 12, 0)); // Thu noon: Home's card is about lunch
    await page.goto(base + '#home');
    await page.waitForSelector('.home-card[data-module="cook"] #ck-home-left');
    const card = await page.textContent('.home-card[data-module="cook"]');
    assert.ok(/Leftovers: /.test(card) && /From the fridge: just reheat, nothing to cook/.test(card), card);
    assert.strictEqual(await page.$('#ck-sick-soup'), null);
    await page.goto(base + '#cook');
    await page.waitForSelector('[data-ck-meal="lunch"]');
    assert.ok(/Leftovers from the fridge/.test(await page.textContent('[data-ck-meal="lunch"]')));
    // 697: the leftovers meal can go to the food log (as the dish), once
    const lb = await page.$eval('[data-ck-logmeal="lunch"]', (e) => Math.round(e.getBoundingClientRect().height));
    assert.ok(lb >= 44, 'tap target >= 44 px: ' + lb);
    const keep697 = await page.evaluate(() => localStorage.getItem('wl.cook.v1'));
    await page.click('[data-ck-logmeal="lunch"]');
    await page.waitForSelector('[data-ck-logged="lunch"]');
    const lg = (await cook()).logs.filter((l) => l.date === '2026-12-10' && l.meal === 'lunch');
    assert.strictEqual(lg.length, 1); assert.ok(lg[0].recipeId, 'logged with the dish\'s recipe');
    await page.evaluate((v) => { localStorage.setItem('wl.cook.v1', v); WL.modules.cook.reload(); }, keep697);
    await page.clock.setSystemTime(new Date(2026, 11, 9, 19, 5));
    await page.goto(base + '#cook');
    await page.waitForSelector('#ck-cooked');
  });

  await t.step('712: Gone with two leftovers meals going back to different dishes names each', async () => {
    const keep = await page.evaluate(() => localStorage.getItem('wl.cook.v1'));
    const n = await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      s.planner.cooked.find((c) => c.key === '2026-12-09|dinner').servings = 4;
      const used = window.CookPlan.planCookedFirst(s, new Date(2026, 11, 9, 19, 5), { key: '2026-12-09|dinner' });
      localStorage.setItem('wl.cook.v1', JSON.stringify(s)); WL.modules.cook.reload();
      return used.length;
    });
    await page.goto(base + '#cook/week'); await page.goto(base + '#cook');
    await page.waitForSelector('[data-ck-cooked-gone="2026-12-09|dinner"]');
    await page.click('[data-ck-cooked-gone="2026-12-09|dinner"]');
    await page.waitForFunction(() => /^Taken off\. /.test(document.getElementById('toast').textContent));
    const txt = await page.textContent('#toast');
    const st = await cook();
    const backs = ['2026-12-10|lunch', '2026-12-10|dinner'].filter((k) => { const [d, m] = k.split('|'); return st.plan.days[d][m].status === 'planned'; });
    assert.ok(n >= 1 && backs.length === 2, n + ' ' + txt); // tomorrow's lunch was already one of them
    const titles = backs.map((k) => { const [d, m] = k.split('|'); return st.plan.days[d][m].title; });
    if (titles[0] !== titles[1]) assert.ok(txt.includes('Tomorrow’s lunch back to ' + titles[0] + ', Tomorrow’s dinner back to ' + titles[1]), txt);
    else assert.ok(txt.includes('Tomorrow’s lunch and Tomorrow’s dinner back to ' + titles[0]), txt);
    await page.evaluate((v) => { localStorage.setItem('wl.cook.v1', v); WL.modules.cook.reload(); }, keep);
    await page.goto(base + '#cook/week'); await page.goto(base + '#cook');
    await page.waitForFunction(() => /2 servings/.test((document.getElementById('ck-cooked') || {}).textContent || ''));
  });

  await t.step('714: Leftovers on a meal after a dish with nothing left in the fridge list says so (and is kept)', async () => {
    const keep = await page.evaluate(() => localStorage.getItem('wl.cook.v1'));
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('wl.cook.v1')); s.planner.cooked.find((c) => c.key === '2026-12-09|dinner').servings = 0; localStorage.setItem('wl.cook.v1', JSON.stringify(s)); WL.modules.cook.reload(); });
    await page.goto(base + '#cook'); await page.goto(base + '#cook/week');
    await page.waitForSelector('[data-wk-left="2026-12-10|dinner"]');
    await page.evaluate(() => { document.getElementById('toast').textContent = ''; });
    await page.click('[data-wk-left="2026-12-10|dinner"]');
    await page.waitForFunction(() => /^Nothing of .* left in your fridge list$/.test(document.getElementById('toast').textContent));
    const sl = (await cook()).plan.days['2026-12-10'].dinner;
    assert.strictEqual(sl.status, 'leftovers'); assert.ok(!sl.cookedTaken);
    await page.evaluate((v) => { localStorage.setItem('wl.cook.v1', v); WL.modules.cook.reload(); }, keep);
    await page.goto(base + '#cook/week'); await page.goto(base + '#cook');
    await page.waitForFunction(() => /2 servings/.test((document.getElementById('ck-cooked') || {}).textContent || ''));
  });

  await t.step('Had some takes one; the chat input lists it; a backup round trip keeps it', async () => {
    await page.click('[data-ck-cooked-eat="2026-12-09|dinner"]');
    await page.waitForFunction(() => /1 serving\b/.test(document.getElementById('ck-cooked').textContent));
    const input = await page.evaluate(() => window.CookPlan.chatInput(JSON.parse(localStorage.getItem('wl.cook.v1')), new Date(2026, 11, 9, 19, 30), {}));
    assert.strictEqual(input.cooked.length, 1);
    assert.ok(/: 1 serving, made 2026-12-09, eat by 2026-12-12$/.test(input.cooked[0]), input.cooked[0]);
    const back = await page.evaluate(() => window.CookPlan.validate(JSON.parse(JSON.stringify(JSON.parse(localStorage.getItem('wl.cook.v1')).planner))));
    assert.deepStrictEqual(back.cooked.map((c) => c.servings), [1]);
  });

  await t.step('683: Home shows cooked food to eat today or tomorrow, Had some / Gone work there', async () => {
    // Wed 9 Dec dinner, 2 servings: on Wed and Thu it isn't urgent; Fri (eat by Sat) it is
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('wl.cook.v1')); s.planner.cooked[0].servings = 2; localStorage.setItem('wl.cook.v1', JSON.stringify(s)); WL.modules.cook.reload(); });
    await page.goto(base + '#home');
    await page.waitForSelector('.home-card[data-module="cook"]');
    assert.strictEqual(await page.$('#ck-home-cooked'), null, 'not on Home while it keeps 3 more days');
    await page.clock.setSystemTime(new Date(2026, 11, 11, 17, 0));
    await page.goto(base + '#cook'); await page.goto(base + '#home');
    await page.waitForSelector('#ck-home-cooked');
    assert.ok(/2 servings · eat by tomorrow/.test(await page.textContent('#ck-home-cooked')));
    const h = await page.$eval('[data-ck-home-eat="2026-12-09|dinner"]', (e) => Math.round(e.getBoundingClientRect().height));
    assert.ok(h >= 44, 'tap target >= 44 px: ' + h);
    await page.click('[data-ck-home-eat="2026-12-09|dinner"]');
    await page.waitForFunction(() => /1 serving · eat by tomorrow/.test((document.getElementById('ck-home-cooked') || {}).textContent || ''));
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-ck-home-eat')), '2026-12-09|dinner', 'focus stays on the dish');
    assert.deepStrictEqual((await cook()).planner.cooked.map((c) => c.servings), [1]);
    // Sat: eat today; Sun (past 3 days): best thrown out, Gone only
    await page.clock.setSystemTime(new Date(2026, 11, 12, 12, 0));
    await page.goto(base + '#cook'); await page.goto(base + '#home');
    await page.waitForSelector('#ck-home-cooked');
    assert.ok(/1 serving · eat today/.test(await page.textContent('#ck-home-cooked')));
    // 718: from 9 pm on its last day, "eat today" is mostly over: best thrown out tomorrow (Home and the Cooking page)
    await page.clock.setSystemTime(new Date(2026, 11, 12, 21, 30));
    await page.goto(base + '#cook');
    await page.waitForSelector('#ck-cooked');
    assert.ok(/1 serving · last day: best thrown out tomorrow/.test(await page.textContent('#ck-cooked')), await page.textContent('#ck-cooked'));
    await page.goto(base + '#home');
    await page.waitForSelector('#ck-home-cooked');
    assert.ok(/1 serving · last day: best thrown out tomorrow/.test(await page.textContent('#ck-home-cooked')));
    assert.ok(await page.$('[data-ck-home-eat="2026-12-09|dinner"]'), 'Had some is still there on its last evening');
    await page.clock.setSystemTime(new Date(2026, 11, 12, 20, 59));
    await page.goto(base + '#cook'); await page.goto(base + '#home');
    await page.waitForSelector('#ck-home-cooked');
    assert.ok(/1 serving · eat today/.test(await page.textContent('#ck-home-cooked')), 'before 9 pm: eat today');
    await page.clock.setSystemTime(new Date(2026, 11, 13, 9, 0));
    await page.goto(base + '#cook'); await page.goto(base + '#home');
    await page.waitForSelector('#ck-home-cooked');
    assert.ok(/best thrown out/.test(await page.textContent('#ck-home-cooked')));
    assert.strictEqual(await page.$('[data-ck-home-eat]'), null, 'no Had some on old food');
    // put the serving back for the next step's checks (Gone is tested there on the Cooking page and here below on a copy)
    const keep = await page.evaluate(() => localStorage.getItem('wl.cook.v1'));
    await page.click('[data-ck-home-gone="2026-12-09|dinner"]');
    await page.waitForFunction(() => !document.getElementById('ck-home-cooked'));
    assert.deepStrictEqual((await cook()).planner.cooked.map((c) => c.servings), [0]);
    await page.evaluate((v) => { localStorage.setItem('wl.cook.v1', v); WL.modules.cook.reload(); }, keep);
    await page.clock.setSystemTime(new Date(2026, 11, 9, 19, 30));
  });

  await t.step('720: Home left open: coming back after midnight or after 9 pm redraws the fridge card\'s wording', async () => {
    const resume = () => page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.clock.setSystemTime(new Date(2026, 11, 11, 20, 30));
    await page.goto(base + '#cook'); await page.goto(base + '#home');
    await page.waitForSelector('#ck-home-cooked');
    assert.ok(/1 serving · eat by tomorrow/.test(await page.textContent('#ck-home-cooked')));
    await page.clock.setSystemTime(new Date(2026, 11, 12, 0, 10));
    await resume();
    await page.waitForFunction(() => /1 serving · eat today/.test((document.getElementById('ck-home-cooked') || {}).textContent || ''));
    await page.clock.setSystemTime(new Date(2026, 11, 12, 21, 30));
    await resume();
    await page.waitForFunction(() => /last day: best thrown out tomorrow/.test((document.getElementById('ck-home-cooked') || {}).textContent || ''));
    await page.clock.setSystemTime(new Date(2026, 11, 9, 19, 30));
    await page.goto(base + '#cook');
  });

  await t.step('four days later it says to throw it out (no "Had some"), Gone takes it off; Back to plan clears it', async () => {
    await page.clock.setSystemTime(new Date(2026, 11, 13, 12, 0));
    await page.goto(base + '#home'); await page.goto(base + '#cook');
    await page.waitForSelector('#ck-cooked');
    assert.ok(/best thrown out/.test(await page.textContent('#ck-cooked')));
    assert.strictEqual(await page.$('[data-ck-cooked-eat]'), null);
    const input = await page.evaluate(() => window.CookPlan.chatInput(JSON.parse(localStorage.getItem('wl.cook.v1')), new Date(2026, 11, 13, 12, 0), {}));
    assert.deepStrictEqual(input.cooked, [], 'too old to plan with');
    assert.deepStrictEqual(input.cookedOld.length, 1, '687: sent as past its eat-by');
    assert.ok(/: made 2026-12-09, past its eat-by 2026-12-12 \(don’t plan it\)$/.test(input.cookedOld[0]), input.cookedOld[0]);
    await page.click('[data-ck-cooked-gone="2026-12-09|dinner"]');
    await page.waitForFunction(() => !document.querySelector('#ck-cooked [data-ck-cooked]'));
    // 840: the card stays for the week's waste (it went in the bin uneaten)
    const waste = await page.textContent('#ck-waste'); assert.ok(/^This week so far: \d+ servings? of cooked food thrown out/.test(waste), waste);
    // today's dinner: made with 2 left, then Back to plan: the leftovers go too
    await page.click('[data-ck-made="dinner"]');
    await page.click('[data-ck-left="dinner|2"]');
    await page.waitForSelector('#ck-cooked');
    await page.click('[data-ck-meal="dinner"] [data-ck-reset="dinner"]');
    await page.waitForFunction(() => !document.querySelector('#ck-cooked [data-ck-cooked]'));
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

  await t.step('660: Leftovers toggle, status change, and Today Back to plan restore taken fridge serving', async () => {
    const { tomorrow } = await page.evaluate(() => {
      const d = new Date(), wk = CookCore.weekDays(d), idx = wk.indexOf(CookCore.iso(d));
      const td = idx >= 0 && idx < 6 ? wk[idx] : wk[0], tm = idx >= 0 && idx < 6 ? wk[idx + 1] : wk[1];
      const s = CookCore.defaults();
      CookCore.ensureWeekPlan(s, d);
      s.plan.days[td].dinner.status = 'made';
      CookPlan.setCooked(s, td, 'dinner', 'Chicken adobo', 2, d);
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
      return { tomorrow: tm };
    });
    const servings = () => page.evaluate(() => JSON.parse(localStorage.getItem('wl.cook.v1')).planner.cooked[0].servings);

    await page.goto(base + '#cook/week');
    await page.waitForSelector(`[data-wk-left="${tomorrow}|lunch"]`);

    // Repeated toggle on/off does not drain servings
    for (let i = 0; i < 2; i++) {
      await page.click(`[data-wk-left="${tomorrow}|lunch"]`);
      await page.waitForSelector(`[data-wk-left="${tomorrow}|lunch"][aria-pressed="true"]`);
      assert.strictEqual(await servings(), 1, 'took 1 serving on round ' + i);
      await page.click(`[data-wk-left="${tomorrow}|lunch"]`);
      await page.waitForSelector(`[data-wk-left="${tomorrow}|lunch"][aria-pressed="false"]`);
      assert.strictEqual(await servings(), 2, 'restored serving on untoggle round ' + i);
    }

    // Toggle Leftovers on -> change to Out -> serving restored
    await page.click(`[data-wk-left="${tomorrow}|lunch"]`);
    await page.waitForSelector(`[data-wk-left="${tomorrow}|lunch"][aria-pressed="true"]`);
    assert.strictEqual(await servings(), 1);
    await page.click(`[data-wk-out="${tomorrow}|lunch"]`);
    await page.waitForSelector(`[data-wk-out="${tomorrow}|lunch"][aria-pressed="true"]`);
    assert.strictEqual(await servings(), 2);

    // Toggle Leftovers on -> advance clock to tomorrow -> Today "Back to plan" [data-ck-reset] restores serving
    await page.click(`[data-wk-left="${tomorrow}|lunch"]`);
    await page.waitForSelector(`[data-wk-left="${tomorrow}|lunch"][aria-pressed="true"]`);
    assert.strictEqual(await servings(), 1);
    const p = tomorrow.split('-').map(Number);
    await page.clock.setFixedTime(new Date(p[0], p[1] - 1, p[2], 12, 0).getTime());
    await page.goto(base + '#cook');
    await page.waitForSelector('[data-ck-meal="lunch"] [data-ck-reset="lunch"]');
    await page.click('[data-ck-meal="lunch"] [data-ck-reset="lunch"]');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('wl.cook.v1')).planner.cooked[0].servings === 2);
    assert.ok((await page.textContent('#ck-cooked')).includes('2 servings'), await page.textContent('#ck-cooked'));
  });

  await t.step('669: Made it on a batch leftover slot does not deduct raw pantry ingredients', async () => {
    await page.evaluate(() => {
      const now = new Date();
      const s = CookCore.defaults();
      CookCore.ensureWeekPlan(s, now);
      const td = CookCore.iso(now);
      s.pantry = [];
      CookCore.addPantryItem(s, { name: 'salmon', qty: 400, unit: 'g', cat: 'meat', status: 'plenty' }, now);
      s.plan.days[td].lunch = { recipeId: 'salmon-tray', title: 'Leftovers: tray-baked salmon', status: 'planned', note: '', leftover: true };
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
    });
    await page.goto(base + '#cook/week'); await page.goto(base + '#cook');
    await page.waitForSelector('[data-ck-made="lunch"]');
    assert.ok((await page.textContent('[data-ck-meal="lunch"]')).includes('Leftovers'));
    await page.click('[data-ck-made="lunch"]');
    await page.waitForFunction(() => document.querySelector('[data-ck-meal="lunch"]').textContent.includes('Made'));
    const salmon = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.cook.v1')).pantry.find((x) => x.name === 'salmon'));
    assert.strictEqual(salmon.qty, 400, 'leftover slot did not deduct raw salmon');
    assert.strictEqual(salmon.status, 'plenty', 'salmon stays plenty');
    const toast = await page.textContent('#toast');
    assert.ok(toast.includes('Marked made') && !toast.includes('Updated fridge'), toast);
  });

  await t.step('684: Week offers "Cook ¾ size" after dinners keep leaving 2+ servings; one tap, undo, Not now', async () => {
    await page.clock.setSystemTime(new Date(2026, 11, 12, 18, 0));
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      s.planner.cooked = [['2026-12-11', 2], ['2026-12-10', 3], ['2026-12-08', 0], ['2026-12-07', 2]].map(([d, n]) => ({ key: d + '|dinner', title: 'Dish ' + d, servings: 0, made: d, left0: n }));
      delete s.prefs; localStorage.setItem('wl.cook.v1', JSON.stringify(s)); WL.modules.cook.reload();
    });
    await page.goto(base + '#home'); await page.goto(base + '#cook/week');
    await page.waitForSelector('#ck-smaller-ask');
    for (const sel of ['[data-ck-smaller="1"]', '[data-ck-smaller-hide]']) {
      const h = await page.$eval(sel, (e) => Math.round(e.getBoundingClientRect().height));
      assert.ok(h >= 44, sel + ' tap target >= 44 px: ' + h);
    }
    await page.click('[data-ck-smaller="1"]');
    await page.waitForSelector('[data-ck-smaller="0"]');
    assert.strictEqual(await page.$('#ck-smaller-ask'), null, 'asked no more');
    assert.ok(/cooked at ¾ size/.test(await page.textContent('#ck-week-setup')));
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-ck-smaller')), '0', 'focus on the undo');
    assert.strictEqual((await cook()).prefs.smaller, true);
    await page.goto(base + '#cook');
    const how = await page.evaluate(() => [...document.querySelectorAll('details summary')].filter((x) => /How to make it/.test(x.textContent)).map((x) => x.parentElement.textContent).join(' '));
    assert.ok(/Scaled for:[^)]*¾ size \(×0\.75\)/.test(how), how.slice(0, 300));
    await page.goto(base + '#cook/week');
    await page.click('[data-ck-smaller="0"]');
    await page.waitForSelector('#ck-smaller-ask');
    assert.strictEqual((await cook()).prefs, undefined, 'back to full size');
    await page.click('[data-ck-smaller-hide]');
    await page.waitForFunction(() => !document.getElementById('ck-smaller-ask'));
    assert.strictEqual((await cook()).planner.smallerHide, '2026-12-26');
  });

  await t.step('840: the fridge card says this week\'s waste so far and the dish thrown out most lately; Cook it smaller plans it at 3/4 (Week page note with Full size), undo from either place', async () => {
    await page.clock.setSystemTime(new Date(2026, 11, 17, 19, 0)); // Thu 17 Dec
    const title = await page.evaluate(() => {
      const s = CookCore.defaults(), now = new Date(2026, 11, 17, 19, 0);
      CookCore.ensureWeekPlan(s, now);
      const t = s.plan.days['2026-12-19'].dinner.title;
      s.planner = CookPlan.validate({ cooked: [
        { key: '2026-12-15|dinner', title: t, servings: 0, made: '2026-12-15', left0: 3, wasted: 2, goneOn: '2026-12-16' },
        { key: '2026-12-05|dinner', title: t, servings: 0, made: '2026-12-05', left0: 1, wasted: 1, goneOn: '2026-12-08' } // left0 1: not 834's own smaller
      ] });
      localStorage.setItem('wl.cook.v1', JSON.stringify(s)); WL.modules.cook.reload();
      return t;
    });
    await page.goto(base + '#home'); await page.goto(base + '#cook');
    await page.waitForSelector('#ck-waste-dish');
    assert.strictEqual(await page.textContent('#ck-waste'), 'This week so far: 2 servings of cooked food thrown out (1 last week)');
    assert.ok(/Nothing cooked in the fridge right now/.test(await page.textContent('#ck-cooked')));
    assert.strictEqual(await page.textContent('#ck-waste-dish .meta'), 'Thrown out most lately: ' + title + ' (2 times in 3 weeks)');
    const tap = async (sel) => { const b = await page.$eval(sel, (e) => [e.getBoundingClientRect().width, e.getBoundingClientRect().height].map(Math.round)); assert.ok(b[0] >= 44 && b[1] >= 44, sel + ' ' + b); };
    await tap('[data-ck-dish-smaller="1"]');
    await page.click('[data-ck-dish-smaller="1"]');
    await page.waitForSelector('#ck-waste-dish [data-ck-dish-smaller="0"]');
    await tap('#ck-waste-dish [data-ck-dish-smaller="0"]');
    assert.ok(/Cooked at ¾ size now/.test(await page.textContent('#ck-waste-dish')));
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.dataset.ckDishSmaller), '0', 'focus on the undo');
    assert.ok(/cooked at ¾ size from now on/.test(await page.textContent('#toast')));
    assert.deepStrictEqual((await cook()).planner.smallerDishes, [title]);
    await page.goto(base + '#cook/week');
    await page.waitForSelector('[data-wk-slot="2026-12-19|dinner"] .ck-smaller-dish');
    assert.ok(/you chose this after it was thrown out/.test(await page.textContent('[data-wk-slot="2026-12-19|dinner"]')));
    await tap('[data-wk-slot="2026-12-19|dinner"] [data-ck-dish-smaller="0"]');
    await page.click('[data-wk-slot="2026-12-19|dinner"] [data-ck-dish-smaller="0"]');
    await page.waitForFunction(() => !document.querySelector('[data-wk-slot="2026-12-19|dinner"] .ck-smaller-dish'));
    assert.strictEqual((await cook()).planner.smallerDishes, undefined);
    assert.ok(/back to full size/.test(await page.textContent('#toast')));
  });

  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('cook e2e-cooked');
})().catch((e) => { console.error(String(e && e.stack || e).slice(0, 3000)); process.exit(1); });

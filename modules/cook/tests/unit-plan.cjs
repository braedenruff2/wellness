/* Cooking planner core (cook-plan.js, task 553): statuses, leftovers, days out, the week's nutrition per person,
   Claude's chat answers, the input sent to Claude, and a backup round trip. */
'use strict';
const assert = require('assert');
const K = require('../../../app/www/modules/cook/cook-core.js');
const P = require('../../../app/www/modules/cook/cook-plan.js');
let n = 0;
function test(name, f) { f(); n++; console.log('ok', name); }

const NOW = new Date(2026, 11, 9, 9, 0); // Wednesday 9 Dec 2026
const DAYS = K.weekDays(NOW); // Mon 7 .. Sun 13
function fresh() { const s = K.defaults(); K.ensureWeekPlan(s, NOW); return s; }
const E = (kcal, extra) => Object.assign({ kcal, pro: Math.round(kcal / 20), carb: Math.round(kcal / 8), fat: Math.round(kcal / 30), fib: 4, iron: 2, ca: 200, vitc: 20, k: 400, vita: 200, vitd: 2, zinc: 2, b12: 1, fol: 80, dha: 50, na: 300 }, extra || {});

test('week days run Monday to Sunday', () => { assert.strictEqual(DAYS[0], '2026-12-07'); assert.strictEqual(DAYS[6], '2026-12-13'); });

test('new statuses: out keeps a note, leftovers take the lunch/dinner before and go back to the planned meal', () => {
  const s = fresh();
  assert.ok(K.markSlot(s, DAYS[2], 'dinner', 'out', 'Tita’s party', NOW));
  assert.strictEqual(s.plan.days[DAYS[2]].dinner.note, 'Tita’s party');
  const tueDinner = s.plan.days[DAYS[1]].dinner.title, wedLunch = s.plan.days[DAYS[2]].lunch.title;
  const l = K.markSlot(s, DAYS[2], 'lunch', 'leftovers', undefined, NOW);
  assert.strictEqual(l.title, tueDinner); assert.strictEqual(l.from, DAYS[1] + '|dinner');
  K.markSlot(s, DAYS[2], 'lunch', 'planned', undefined, NOW);
  assert.strictEqual(s.plan.days[DAYS[2]].lunch.title, wedLunch);
  assert.strictEqual(s.plan.days[DAYS[2]].lunch.from, undefined);
  // Monday breakfast: nothing before it this week to be leftovers of
  assert.strictEqual(K.markSlot(s, DAYS[0], 'breakfast', 'leftovers', undefined, NOW), null);
  assert.strictEqual(K.markSlot(s, DAYS[0], 'breakfast', 'bogus', '', NOW), null);
});

test('refreshing the offline plan keeps out and leftovers meals; out meals are off the shopping list', () => {
  const s = fresh();
  K.markSlot(s, DAYS[4], 'dinner', 'out', '', NOW);
  K.markSlot(s, DAYS[4], 'lunch', 'leftovers', undefined, NOW);
  K.ensureWeekPlan(s, NOW, { force: true });
  assert.strictEqual(s.plan.days[DAYS[4]].dinner.status, 'out');
  assert.strictEqual(s.plan.days[DAYS[4]].lunch.status, 'leftovers');
  assert.deepStrictEqual(K.slotFood(s, DAYS[4], 'dinner'), { text: 'Ate out', tags: [] });
});

test('out all day marks the three meals and back again', () => {
  const s = fresh();
  P.markDayOut(s, DAYS[5], true, 'Family party', NOW);
  K.MEALS.forEach((m) => assert.strictEqual(s.plan.days[DAYS[5]][m].status, 'out'));
  assert.strictEqual(s.planner.days[DAYS[5]].note, 'Family party');
  P.markDayOut(s, DAYS[5], false, '', NOW);
  K.MEALS.forEach((m) => assert.strictEqual(s.plan.days[DAYS[5]][m].status, 'planned'));
  assert.strictEqual(s.planner.days[DAYS[5]], undefined);
});

test('week nutrition: a meal out leaves out both its food and its share of the guide', () => {
  const s = fresh();
  const a = P.weekNutrition(s, 'child', NOW);
  K.markSlot(s, DAYS[3], 'dinner', 'mama', '', NOW);
  const b = P.weekNutrition(s, 'child', NOW);
  const ka = a.bars.find((x) => x.key === 'kcal'), kb = b.bars.find((x) => x.key === 'kcal');
  assert.ok(kb.target < ka.target && kb.val < ka.val, JSON.stringify([ka, kb]));
  assert.strictEqual(b.left.mama, 1); assert.strictEqual(b.counted, a.counted - 1);
  // built-in recipes carry the main nutrients only
  assert.strictEqual(b.bars.find((x) => x.key === 'dha').known, false);
  // the toddler's guide is the toddler's, the adults' theirs; his own Food log targets win for him
  assert.strictEqual(P.weekNutrition(s, 'child', NOW).targets.iron, 7);
  assert.strictEqual(P.weekNutrition(s, 'mama', NOW).targets.iron, 18);
  s.targets = { me: { pro: 150 } };
  assert.strictEqual(P.weekNutrition(s, 'me', NOW).targets.pro, 150);
});

test('Claude’s chat answer: reply, people, marks, a plan with estimates and snacks; Mama’s meal kept', () => {
  const s = fresh();
  P.addMessage(s, 'me', 'Me, Mama and the baby. Mama cooks Thursday dinner.', NOW);
  K.markSlot(s, DAYS[1], 'dinner', 'mama', 'adobo', NOW);
  const r = P.applyChat(s, {
    reply: 'Great, here is the week.', chips: ['Looks good', '', 'x'.repeat(200)],
    people: [{ id: 'me', name: 'You', kind: 'adult-m' }, { name: 'Mama', kind: 'adult-f' }, { id: 'child', name: '{child}', kind: 'toddler' }, { name: 'Lola', kind: 'nope' }],
    marks: [{ date: DAYS[3], meal: 'dinner', status: 'mama', note: 'sinigang' }, { date: '2025-01-01', meal: 'dinner', status: 'out' }, { date: DAYS[5], meal: 'day', status: 'out', note: 'party' }],
    plan: { note: 'Fish twice.', days: [
      { date: DAYS[1], dinner: { title: 'Salmon', steps: ['a'], nutri: { adult: E(600), child: E(200) } } },
      { date: DAYS[2], dinner: { title: 'Beef & broccoli rice', steps: ['a', 'b'], nutri: { adult: E(650), child: E(220, { kcal: 99999 }) } }, snack: { title: 'Milk and banana', nutri: { child: E(320) } } }
    ] }
  }, NOW, NOW.toISOString());
  assert.deepStrictEqual(r, { ok: true, planned: 2, marked: 2, people: true });
  assert.strictEqual(s.plan.days[DAYS[1]].dinner.status, 'mama', 'Mama’s dinner stays');
  assert.strictEqual(s.planner.meals[DAYS[1] + '|dinner'], undefined, 'no estimate for a meal not planned');
  assert.strictEqual(s.plan.days[DAYS[2]].dinner.title, 'Beef & broccoli rice');
  assert.strictEqual(s.planner.meals[DAYS[2] + '|dinner'].adult.kcal, 650);
  assert.strictEqual(s.planner.meals[DAYS[2] + '|dinner'].child, undefined, 'an implausible estimate is refused');
  assert.strictEqual(s.planner.days[DAYS[2]].snack.title, 'Milk and banana');
  assert.strictEqual(s.plan.days[DAYS[3]].dinner.note, 'sinigang');
  assert.strictEqual(s.plan.days[DAYS[5]].lunch.status, 'out');
  assert.deepStrictEqual(s.planner.people.map((p) => p.id + ':' + p.kind), ['me:adult-m', 'mama:adult-f', 'child:toddler', 'lola:adult-f']);
  const last = s.planner.chat[s.planner.chat.length - 1];
  assert.strictEqual(last.who, 'claude'); assert.deepStrictEqual(last.chips, ['Looks good', 'x'.repeat(80)]);
  // the snack and Claude's estimates count in the child's week
  const wn = P.weekNutrition(s, 'child', NOW);
  assert.ok(wn.bars.find((b) => b.key === 'dha').known);
  assert.strictEqual(wn.days[2].val.dha, 50 + 50 * 0.35, 'snack + a toddler share of the adult estimate');
  // a reply-less answer changes nothing
  assert.deepStrictEqual(P.applyChat(s, { plan: { days: [] } }, NOW), { ok: false });
  assert.deepStrictEqual(P.applyChat(s, null, NOW), { ok: false });
});

test('estimates for meals already planned land on them (only while the title matches)', () => {
  const s = fresh();
  const title = s.plan.days[DAYS[0]].lunch.title;
  P.applyChat(s, { reply: 'Here are the numbers.', estimates: [{ date: DAYS[0], meal: 'lunch', adult: E(500), child: E(180) }, { date: DAYS[0], meal: 'lunch', adult: { kcal: 'x' } }] }, NOW);
  assert.strictEqual(s.planner.meals[DAYS[0] + '|lunch'].title, title);
  K.swapSlot(s, DAYS[0], 'lunch', null, NOW);
  const e = P.slotEstimate(s, DAYS[0], 'lunch', 'toddler');
  assert.strictEqual(e.source, 'recipe', 'a swapped meal uses its own recipe numbers');
});

test('estimates: odd numbers refused (no energy, calories far from the macros)', () => {
  assert.strictEqual(P.cleanEst({ pro: 20 }), null);
  assert.strictEqual(P.cleanEst({ kcal: 900, pro: 2, carb: 5, fat: 1 }), null);
  assert.deepStrictEqual(Object.keys(P.cleanEst(E(400))).length, 16);
});

test('the input sent to Claude: the week with statuses, people, gaps, the last 16 messages without error lines', () => {
  const s = fresh();
  for (let i = 0; i < 20; i++) P.addMessage(s, i % 2 ? 'claude' : 'me', 'message ' + i, new Date(NOW.getTime() + i * 1000), i === 19 ? { err: true } : null);
  K.markSlot(s, DAYS[4], 'dinner', 'out', 'Party', NOW);
  P.setGuests(s, DAYS[6], 'lunch', 2);
  const inp = P.chatInput(s, NOW, { childAge: '13 months' });
  assert.strictEqual(inp.today, '2026-12-09'); assert.strictEqual(inp.week.length, 7);
  assert.strictEqual(inp.week[4].weekday, 'Friday');
  assert.deepStrictEqual(inp.week[4].dinner, { status: 'out', title: 'Party' });
  assert.strictEqual(inp.week[0].breakfast.status, 'cook');
  assert.strictEqual(inp.week[6].lunch.guests, 2);
  assert.strictEqual(inp.messages.length, 16);
  assert.ok(!inp.messages.some((m) => m.text === 'message 19'));
  assert.strictEqual(inp.messages[0].who, 'claude');
  assert.strictEqual(inp.childAge, '13 months');
  assert.strictEqual(inp.nutrition.length, 3);
  assert.ok(JSON.stringify(inp).length < 12000);
});

test('backup round trip keeps the planner; junk is dropped', () => {
  const s = fresh();
  P.addMessage(s, 'me', 'hi', NOW);
  P.markDayOut(s, DAYS[6], true, 'Church lunch', NOW);
  K.markSlot(s, DAYS[3], 'lunch', 'leftovers', undefined, NOW);
  P.applyChat(s, { reply: 'ok', plan: { days: [{ date: DAYS[2], dinner: { title: 'Tinola', steps: ['a'], nutri: { adult: E(500) } } }] } }, NOW);
  s.planner.people.push({ id: '<x>', name: '', kind: 'adult-m' });
  s.planner.chat.push({ who: 'evil', text: 'x', at: NOW.toISOString() });
  const v = K.validate(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(v.planner.people.length, 3);
  assert.strictEqual(v.planner.chat.length, 2);
  assert.strictEqual(v.planner.days[DAYS[6]].out, true);
  assert.strictEqual(v.planner.meals[DAYS[2] + '|dinner'].adult.kcal, 500);
  assert.strictEqual(v.plan.days[DAYS[3]].lunch.status, 'leftovers');
  assert.strictEqual(v.plan.days[DAYS[3]].lunch.from, s.plan.days[DAYS[3]].lunch.from);
  assert.strictEqual(v.plan.days[DAYS[6]].dinner.status, 'out');
  // an old backup without a planner still restores
  const old = K.validate({ plan: s.plan });
  assert.strictEqual(old.planner, undefined);
});

test('558: applyChat single-meal mark off "out" clears outAllDay flag/note so snacks count again', () => {
  const s = fresh();
  P.markDayOut(s, DAYS[5], true, 'Family party', NOW);
  s.planner.days[DAYS[5]].snack = { title: 'Milk and banana', child: E(250) };
  assert.strictEqual(s.planner.days[DAYS[5]].out, true);
  assert.strictEqual(P.slotEstimate(s, DAYS[5], 'snack', 'toddler'), null, 'snack ignored while outAllDay');
  P.applyChat(s, { reply: 'Back home for dinner Saturday.', marks: [{ date: DAYS[5], meal: 'dinner', status: 'cook' }] }, NOW);
  assert.strictEqual(s.plan.days[DAYS[5]].dinner.status, 'planned');
  assert.strictEqual(s.planner.days[DAYS[5]].out, undefined, 'outAllDay cleared');
  assert.strictEqual(s.planner.days[DAYS[5]].note, undefined, 'outAllDay note cleared');
  assert.ok(P.slotEstimate(s, DAYS[5], 'snack', 'toddler'), 'snack counts again once not out all day');
  // Day without snack cleans up empty days[date] entry completely
  P.markDayOut(s, DAYS[4], true, 'Trip', NOW);
  P.applyChat(s, { reply: 'Mama cooks Friday dinner.', marks: [{ date: DAYS[4], meal: 'dinner', status: 'mama', note: 'adobo' }] }, NOW);
  assert.strictEqual(s.planner.days[DAYS[4]], undefined, 'empty day object removed');
});

test('632: a chat answer asked Sunday night that lands Monday: old-week marks are dropped, the new week keeps his own marks', () => {
  const sun = new Date(2026, 11, 13, 23, 50), mon = new Date(2026, 11, 14, 7, 0);
  const s = K.defaults(); K.ensureWeekPlan(s, sun);
  // Monday morning, before the answer: a new week, and he marks Monday lunch as Mama's
  K.ensureWeekPlan(s, mon);
  const NEW = K.weekDays(mon);
  assert.strictEqual(NEW[0], '2026-12-14');
  K.markSlot(s, NEW[0], 'lunch', 'mama', 'Pancit', mon);
  const r = P.applyChat(s, {
    reply: 'Here is the week.',
    marks: [{ date: '2026-12-13', meal: 'dinner', status: 'mama' }, { date: NEW[1], meal: 'dinner', status: 'out', note: 'Party' }],
    plan: { days: [
      { date: '2026-12-13', dinner: { title: 'Sunday roast', ingredients: [{ name: 'chicken', qty: 1, unit: 'kg' }], steps: ['Roast'] } },
      { date: NEW[0], lunch: { title: 'Tinola', ingredients: [{ name: 'chicken', qty: 500, unit: 'g' }], steps: ['Simmer'] }, dinner: { title: 'Ginisang monggo', ingredients: [{ name: 'mung beans', qty: 1, unit: 'cup' }], steps: ['Cook'] } }
    ] }
  }, mon, sun.toISOString());
  assert.ok(r.ok);
  assert.strictEqual(s.plan.week, NEW[0], 'the plan stays on the new week');
  assert.ok(!s.plan.days['2026-12-13'], 'nothing written into last week');
  assert.strictEqual(s.plan.days[NEW[0]].lunch.status, 'mama', 'his own Monday mark stays');
  assert.strictEqual(s.plan.days[NEW[1]].dinner.status, 'out');
  assert.strictEqual(r.marked, 1, 'only the new week mark counts');
});

test('635: a guest for one meal adds half a recipe to the shopping list (once, even for a batch); family nutrition unchanged', () => {
  const s = fresh();
  K.applyAiPlan(s, { days: [{ date: DAYS[3], dinner: { title: 'Adobo', steps: ['Cook'], ingredients: [{ name: 'chicken thighs', qty: 1000, unit: 'g', cat: 'meat' }, { name: 'rice', qty: 2, unit: 'cup', cat: 'pantry' }] } }] }, NOW);
  for (const d of DAYS) for (const m of K.MEALS) if (!(m === 'dinner' && d === DAYS[3])) K.markSlot(s, d, m, 'skipped', '', NOW);
  const amt = (n) => K.shoppingList(s, NOW).filter((x) => x.name === n)[0].qty;
  const before = amt('chicken thighs');
  const nutBefore = JSON.stringify(P.weekNutrition(s, 'me', NOW).total || P.weekNutrition(s, 'me', NOW));
  P.setGuests(s, DAYS[3], 'dinner', 2);
  assert.strictEqual(K.guestsFor(s, DAYS[3], 'dinner'), 2);
  assert.strictEqual(amt('chicken thighs'), before + 1000, '2 guests = one more recipe');
  assert.strictEqual(JSON.stringify(P.weekNutrition(s, 'me', NOW).total || P.weekNutrition(s, 'me', NOW)), nutBefore, 'his bars are unchanged');
  // a batch cooked for 2 days: the guests eat once
  s.plan.days[DAYS[3]].dinner.cookDays = 2;
  assert.strictEqual(amt('chicken thighs'), K.servingScale(s) * 2 * 1000 + 1000);
  P.setGuests(s, DAYS[3], 'dinner', 0);
  assert.strictEqual(K.guestsFor(s, DAYS[3], 'dinner'), 0);
  assert.strictEqual(K.guestsFor(s, 'nonsense', 'dinner'), 0);
  assert.strictEqual(K.guestsFor({}, DAYS[3], 'dinner'), 0);
});

test('647: snack food Claude put under a breakfast is kept apart (still bought, labelled snacks); snack.ingredients go on the list', () => {
  const s = fresh();
  const wed = DAYS[2];
  const r = P.applyChat(s, {
    reply: 'Planned.',
    plan: { days: [
      { date: wed,
        breakfast: { title: 'Scrambled eggs, toast & mandarins', babyNote: 'Eggs fully set, toast fingers, mandarin segments cut in half.',
          steps: ['Crack the eggs into a bowl, add a splash of milk and whisk.', 'Melt a small knob of butter in a pan.', 'Pour in the eggs and stir.', 'Toast the bread.'],
          ingredients: [{ name: 'eggs', qty: 4.6667, unit: 'pcs', cat: 'dairy' }, { name: 'whole-grain bread', qty: 4.6667, unit: 'slices', cat: 'pantry' }, { name: 'butter', qty: 0.6667, unit: 'tbsp', cat: 'dairy' },
            { name: 'mandarins', qty: 2.6667, unit: 'pcs', cat: 'produce' }, { name: 'whole milk', qty: 1.3333, unit: 'cups', cat: 'dairy' }, { name: 'cheddar', qty: 33.3333, unit: 'g', cat: 'dairy' },
            { name: 'pears', qty: 0.6667, unit: 'pcs', cat: 'produce' }, { name: 'avocados', qty: 0.6667, unit: 'pcs', cat: 'produce' }, { name: 'plain whole-milk yogurt', qty: 66.6667, unit: 'g', cat: 'dairy' }] },
        snack: { title: '{child}: cheese cubes, pear; banana', ingredients: [{ name: 'banana', qty: 1, unit: 'pcs', cat: 'produce' }, 'rice cakes', { name: '', qty: 2 }] } }
    ] }
  }, NOW);
  assert.ok(r.ok);
  const rec = K.recipeById(s, s.plan.days[wed].breakfast.recipeId);
  const sp = K.dishSplit(rec);
  assert.deepStrictEqual(sp.dish.map((x) => x.name), ['eggs', 'whole-grain bread', 'butter', 'mandarins', 'whole milk']);
  assert.deepStrictEqual(sp.extra.map((x) => x.name), ['cheddar', 'pears', 'avocados', 'plain whole-milk yogurt']);
  assert.deepStrictEqual(P.get(s).days[wed].snack.ingredients.map((x) => [x.name, x.qty]), [['banana', 1], ['rice cakes', 0]]);
  for (const d of DAYS) for (const m of K.MEALS) if (!(m === 'breakfast' && d === wed)) K.markSlot(s, d, m, 'skipped', '', NOW);
  const list = K.shoppingList(s, NOW), line = (n) => list.filter((x) => x.name === n)[0];
  assert.deepStrictEqual(line('cheddar').meals, ['snacks Wed'], 'kept on the list, for the snacks');
  assert.deepStrictEqual(line('eggs').meals, ['Scrambled eggs, toast & mandarins']);
  assert.deepStrictEqual(line('banana').meals, ['snacks Wed']);
  assert.strictEqual(line('banana').qty, 1, 'snack amounts as given (not scaled for the adults)');
  assert.ok(line('rice cakes'), 'a snack food without an amount is listed by name');
  // a built-in recipe is left as written; a Claude recipe naming every ingredient has nothing apart
  assert.strictEqual(K.dishSplit(K.RECIPES[0]).extra.length, 0);
  assert.strictEqual(K.dishSplit({ id: 'ai-x', title: 'Rice', steps: ['Cook the rice'], ingredients: [{ name: 'jasmine rice', qty: 1 }] }).extra.length, 0);
  // never empties a dish (a recipe whose steps name nothing keeps its list)
  assert.strictEqual(K.dishSplit({ id: 'ai-y', title: 'Mystery', steps: ['Cook.'], ingredients: [{ name: 'tofu', qty: 1 }] }).dish.length, 1);
  // kept after a load
  const v = K.validate(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(P.get(v).days[wed].snack.ingredients.length, 2);
});

test('560: Halifax DST spring-forward (8 Mar 2026) and Monday 00:01 week rollover', () => {
  const dstSun = new Date(2026, 2, 8, 23, 30); // Sunday 8 Mar 2026 (23-hour spring-forward day in Halifax/NY)
  const dstDays = K.weekDays(dstSun);
  assert.deepStrictEqual(dstDays, ['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06', '2026-03-07', '2026-03-08']);
  const s = K.defaults(); K.ensureWeekPlan(s, dstSun);
  // markDayOut on DST Sunday removes it from weekNutrition and restores cleanly
  const before = P.weekNutrition(s, 'child', dstSun);
  assert.strictEqual(before.days.length, 7);
  assert.strictEqual(before.days[6].date, '2026-03-08');
  assert.ok(P.markDayOut(s, '2026-03-08', true, 'Spring outing', dstSun));
  const outWn = P.weekNutrition(s, 'child', dstSun);
  assert.strictEqual(outWn.outDays, 1);
  assert.strictEqual(outWn.days[6].out, true);
  assert.strictEqual(outWn.days[6].target.kcal, 0);
  assert.strictEqual(outWn.left.out, 3);
  assert.strictEqual(outWn.counted, before.counted - 3);
  P.setGuests(s, '2026-03-07', 'dinner', 2);
  K.addPantryItem(s, { name: 'Spinach', status: 'plenty', cat: 'produce', expiresInDays: 2 }, dstSun);
  const inpSun = P.chatInput(s, dstSun);
  assert.strictEqual(inpSun.today, '2026-03-08');
  assert.strictEqual(inpSun.weekStart, '2026-03-02');
  assert.deepStrictEqual(inpSun.week.map((w) => w.weekday), ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
  assert.strictEqual(inpSun.week[6].outAllDay, 'Spring outing');
  assert.strictEqual(inpSun.week[5].dinner.guests, 2);
  assert.ok(inpSun.pantry.some((x) => /Spinach \(use in 2 d\)/.test(x)), inpSun.pantry.join(', '));
  // toggling markDayOut off on DST Sunday restores planned meals & nutrition
  assert.ok(P.markDayOut(s, '2026-03-08', false, '', dstSun));
  assert.strictEqual(s.planner.days['2026-03-08'], undefined);
  assert.strictEqual(P.weekNutrition(s, 'child', dstSun).counted, before.counted);

  // Monday 00:01 rollover: new week 2026-03-09..2026-03-15; prune keeps last week (2026-03-02..08), drops 2026-03-01
  const mon = new Date(2026, 2, 9, 0, 1);
  K.ensureWeekPlan(s, mon);
  s.planner.meals['2026-03-01|dinner'] = { title: 'Old', adult: E(500) };
  s.planner.meals['2026-03-02|dinner'] = { title: 'KeepMon', adult: E(500) };
  s.planner.meals['2026-03-08|dinner'] = { title: 'KeepDstSun', adult: E(500) };
  s.planner.days['2026-03-01'] = { out: true, note: 'Old' };
  s.planner.days['2026-03-02'] = { out: true, note: 'Keep' };
  s.planner.guests['2026-03-01|lunch'] = 1;
  s.planner.guests['2026-03-02|lunch'] = 1;
  P.prune(s, mon);
  assert.strictEqual(s.planner.meals['2026-03-01|dinner'], undefined, '2 weeks ago meal pruned');
  assert.ok(s.planner.meals['2026-03-02|dinner'], 'last Monday meal kept');
  assert.ok(s.planner.meals['2026-03-08|dinner'], 'DST Sunday meal kept');
  assert.strictEqual(s.planner.days['2026-03-01'], undefined, '2 weeks ago day pruned');
  assert.ok(s.planner.days['2026-03-02'], 'last Monday day kept');
  assert.strictEqual(s.planner.guests['2026-03-01|lunch'], undefined, '2 weeks ago guest pruned');
  assert.strictEqual(s.planner.guests['2026-03-02|lunch'], 1, 'last Monday guest kept');
  const inpMon = P.chatInput(s, mon);
  assert.strictEqual(inpMon.today, '2026-03-09');
  assert.strictEqual(inpMon.weekStart, '2026-03-09');
  assert.strictEqual(inpMon.week[0].date, '2026-03-09');
  assert.strictEqual(inpMon.week[0].weekday, 'Monday');
  assert.strictEqual(inpMon.week[6].date, '2026-03-15');
  assert.strictEqual(inpMon.week[5].dinner.guests, undefined, 'previous week guests do not leak');
  const wnMon = P.weekNutrition(s, 'child', mon);
  assert.strictEqual(wnMon.days[0].date, '2026-03-09');
  assert.strictEqual(wnMon.outDays, 0);
});

test('560: Halifax DST fall-back (1 Nov 2026) and Monday 00:01 week rollover', () => {
  const dstSun = new Date(2026, 10, 1, 23, 55); // Sunday 1 Nov 2026 (25-hour fall-back day in Halifax/NY)
  const dstDays = K.weekDays(dstSun);
  assert.deepStrictEqual(dstDays, ['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01']);
  const s = K.defaults(); K.ensureWeekPlan(s, dstSun);
  const before = P.weekNutrition(s, 'me', dstSun);
  assert.ok(P.markDayOut(s, '2026-11-01', true, 'Fall-back dinner out', dstSun));
  const outWn = P.weekNutrition(s, 'me', dstSun);
  assert.strictEqual(outWn.outDays, 1);
  assert.strictEqual(outWn.days[6].date, '2026-11-01');
  assert.strictEqual(outWn.days[6].out, true);
  assert.strictEqual(outWn.counted, before.counted - 3);
  const inpSun = P.chatInput(s, dstSun);
  assert.strictEqual(inpSun.today, '2026-11-01');
  assert.strictEqual(inpSun.weekStart, '2026-10-26');
  assert.deepStrictEqual(inpSun.week.map((w) => w.weekday), ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
  assert.strictEqual(inpSun.week[6].outAllDay, 'Fall-back dinner out');

  // Monday 00:01 rollover after 25-hour Sunday: prune keeps 2026-10-26..2026-11-01, drops 2026-10-25
  const mon = new Date(2026, 10, 2, 0, 1);
  K.ensureWeekPlan(s, mon);
  s.planner.meals['2026-10-25|dinner'] = { title: 'Old', adult: E(500) };
  s.planner.meals['2026-10-26|dinner'] = { title: 'KeepMon', adult: E(500) };
  s.planner.meals['2026-11-01|dinner'] = { title: 'KeepDstSun', adult: E(500) };
  s.planner.days['2026-10-25'] = { out: true, note: 'Old' };
  s.planner.days['2026-10-26'] = { out: true, note: 'Keep' };
  s.planner.guests['2026-10-25|dinner'] = 3;
  s.planner.guests['2026-10-26|dinner'] = 2;
  P.prune(s, mon);
  assert.strictEqual(s.planner.meals['2026-10-25|dinner'], undefined);
  assert.ok(s.planner.meals['2026-10-26|dinner']);
  assert.ok(s.planner.meals['2026-11-01|dinner']);
  assert.strictEqual(s.planner.days['2026-10-25'], undefined);
  assert.ok(s.planner.days['2026-10-26']);
  assert.ok(s.planner.days['2026-11-01'], 'DST fall-back Sunday kept');
  assert.strictEqual(s.planner.guests['2026-10-25|dinner'], undefined);
  assert.strictEqual(s.planner.guests['2026-10-26|dinner'], 2);
  const inpMon = P.chatInput(s, mon);
  assert.strictEqual(inpMon.today, '2026-11-02');
  assert.strictEqual(inpMon.weekStart, '2026-11-02');
  assert.strictEqual(inpMon.week[0].date, '2026-11-02');
  assert.strictEqual(inpMon.week[6].date, '2026-11-08');
  assert.strictEqual(inpMon.week[6].outAllDay, undefined);
  // Stale chat mark for previous DST Sunday is ignored on new Monday
  const r = P.applyChat(s, { reply: 'New week.', marks: [{ date: '2026-11-01', meal: 'dinner', status: 'mama' }, { date: '2026-11-02', meal: 'dinner', status: 'mama', note: 'tinola' }] }, mon);
  assert.strictEqual(r.marked, 1);
  assert.strictEqual(s.plan.days['2026-11-02'].dinner.status, 'mama');
});

test('569: leftovers never come from a meal more than 3 days earlier', () => {
  const s = fresh();
  // Sunday lunch, with Thu-Sat lunches and dinners all Mama's: the nearest own-cooked meal is Wednesday dinner (4 days)
  for (const d of DAYS.slice(3, 6)) for (const m of ['lunch', 'dinner']) K.markSlot(s, d, m, 'mama', '', NOW);
  K.markSlot(s, DAYS[6], 'breakfast', 'mama', '', NOW);
  assert.strictEqual(K.markSlot(s, DAYS[6], 'lunch', 'leftovers', undefined, NOW), null, 'Wednesday dinner is too old for Sunday');
  // Saturday lunch: Wednesday dinner is 3 days back: fine
  K.markSlot(s, DAYS[5], 'lunch', 'planned', '', NOW);
  const l = K.markSlot(s, DAYS[5], 'lunch', 'leftovers', undefined, NOW);
  assert.ok(l && l.from === DAYS[2] + '|dinner', JSON.stringify(l));
});
test('574: leftovers prefer a meal he marked made or Claude planned over an offline-plan meal never marked', () => {
  const s = fresh();
  // Wednesday lunch: Tuesday dinner is Mama's, Tuesday lunch is the offline plan (never marked), Monday dinner was made
  K.markSlot(s, DAYS[1], 'dinner', 'mama', '', NOW);
  K.markSlot(s, DAYS[0], 'dinner', 'made', '', NOW);
  const l = K.markSlot(s, DAYS[2], 'lunch', 'leftovers', undefined, NOW);
  assert.strictEqual(l.from, DAYS[0] + '|dinner', 'the made dinner, not the unmarked lunch');
  // nothing marked or planned with Claude: the nearest meal, as before
  const s2 = fresh();
  K.markSlot(s2, DAYS[1], 'dinner', 'mama', '', NOW);
  assert.strictEqual(K.markSlot(s2, DAYS[2], 'lunch', 'leftovers', undefined, NOW).from, DAYS[1] + '|lunch');
  // a Claude-planned dinner (ai- recipe) counts as sure
  const s3 = fresh();
  K.applyAiPlan(s3, { days: [{ date: DAYS[0], dinner: { title: 'Tinola', steps: ['Cook'], ingredients: [{ name: 'chicken', qty: 500, unit: 'g' }] } }] }, NOW);
  K.markSlot(s3, DAYS[1], 'dinner', 'mama', '', NOW);
  assert.strictEqual(K.markSlot(s3, DAYS[2], 'lunch', 'leftovers', undefined, NOW).title, 'Tinola');
});

test('567: past days before today are not counted unless marked made/cook or logged', () => {
  // NOW is Wed 9 Dec 2026; DAYS[0] Mon 7 and DAYS[1] Tue 8 are in the past
  const s = fresh();
  let wn = P.weekNutrition(s, 'child', NOW);
  assert.strictEqual(wn.counted, 15, 'only Wed..Sun (5 x 3) counted on fresh mid-week offline plan');
  assert.strictEqual(wn.left.past, 6, 'Mon & Tue (2 x 3) left out as earlier');
  assert.strictEqual(wn.days[0].target.kcal, 0, 'Monday not counted');
  assert.strictEqual(wn.days[1].target.kcal, 0, 'Tuesday not counted');
  assert.ok(wn.days[2].target.kcal > 0, 'Wednesday (today) counted');

  // Orphan snack on an uncounted past day is not counted either
  s.planner.days[DAYS[0]] = { snack: { title: 'Milk and banana', child: E(250) } };
  assert.strictEqual(P.weekNutrition(s, 'child', NOW).days[0].target.kcal, 0, 'orphan past snack ignored');

  // Marking Monday dinner made counts Monday dinner (and Monday snack)
  K.markSlot(s, DAYS[0], 'dinner', 'made', '', NOW);
  wn = P.weekNutrition(s, 'child', NOW);
  assert.strictEqual(wn.counted, 17, 'Monday dinner + snack counted');
  assert.strictEqual(wn.left.past, 5);
  assert.ok(wn.days[0].target.kcal > 0);

  // Marking Tuesday lunch Cook (planned) sets marked:true, survives validate(), and counts
  K.markSlot(s, DAYS[1], 'lunch', 'planned', '', NOW);
  assert.strictEqual(s.plan.days[DAYS[1]].lunch.marked, true);
  const restored = K.validate(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(restored.plan.days[DAYS[1]].lunch.marked, true, 'marked preserved on backup/restore');
  wn = P.weekNutrition(restored, 'child', NOW);
  assert.strictEqual(wn.counted, 18);
  assert.strictEqual(wn.left.past, 4);
  assert.ok(wn.days[1].target.kcal > 0);

  // Logging Monday breakfast in the food log counts Monday breakfast
  K.logMe(restored, { date: DAYS[0], meal: 'breakfast', text: 'Oatmeal' }, NOW);
  wn = P.weekNutrition(restored, 'child', NOW);
  assert.strictEqual(wn.counted, 19);
  assert.strictEqual(wn.left.past, 3);

  // Telling Claude in chat what they ate on a past day marks and counts that past meal
  P.applyChat(restored, {
    reply: 'Counted your Tuesday dinner.',
    plan: { days: [{ date: DAYS[1], dinner: { title: 'Cantonese chicken', nutri: { adult: E(600), child: E(200) } } }] }
  }, NOW);
  assert.strictEqual(restored.plan.days[DAYS[1]].dinner.marked, true);
  wn = P.weekNutrition(restored, 'child', NOW);
  assert.strictEqual(wn.counted, 20);
  assert.strictEqual(wn.left.past, 2);
});

test('579: what he logged for a meal counts in the week chart for him and {child}, also when the meal was out', () => {
  const s = fresh();
  const before = P.weekNutrition(s, 'me', NOW);
  const dayBefore = before.days[1].val.kcal;
  // Tuesday dinner was out: not counted from the plan
  K.markSlot(s, DAYS[1], 'dinner', 'out', 'Tita', NOW);
  const outW = P.weekNutrition(s, 'me', NOW);
  assert.ok(outW.days[1].val.kcal <= dayBefore);
  // ...but he logged what he ate there (numbers given by hand): it counts, for him only
  K.logMe(s, { date: DAYS[1], meal: 'dinner', text: 'Pancit and lechon', portion: 'Regular', tags: [] }, NOW);
  const id = s.logs[s.logs.length - 1].id;
  K.updateLogNutri(s, id, { kcal: 900, pro: 40, carb: 90, fat: 40, fib: 4, iron: 4, ca: 100, vitc: 20, k: 700 });
  const w = P.weekNutrition(s, 'me', NOW);
  assert.strictEqual(w.logged, 1);
  assert.ok(Math.abs(w.days[1].val.kcal - (outW.days[1].val.kcal + 900)) < 1, w.days[1].val.kcal + ' vs ' + outW.days[1].val.kcal);
  assert.strictEqual(w.left.out, outW.left.out - 1, 'that dinner is no longer "left out" for him');
  assert.strictEqual(P.weekNutrition(s, 'mama', NOW).logged, 0, 'Mama keeps the plan (his log is his)');
  // an unknown text with no numbers doesn't count (nothing recognised)
  K.logMe(s, { date: DAYS[2], meal: 'lunch', text: 'zzqx', portion: 'Regular', tags: [] }, NOW);
  assert.strictEqual(P.weekNutrition(s, 'me', NOW).logged, 1);
});
test('586: only {child} has a log for a dinner: her bars use the log, his the plan; "from what you logged" counts per person', () => {
  const s = fresh();
  const meBefore = P.weekNutrition(s, 'me', NOW), kidBefore = P.weekNutrition(s, 'child', NOW);
  const log = (day) => {
    const e = K.logChild(s, { date: DAYS[day], meal: 'dinner', offered: 'Arroz caldo', ate: 'Most', tags: [] }, NOW); // newest first in s.logs
    K.updateLogNutri(s, e.id, { kcal: 250, pro: 9, carb: 35, fat: 6, fib: 1, iron: 2, ca: 60, vitc: 5, k: 200 });
  };
  log(3); // Thursday (today or later: planned meals count anyway)
  let me = P.weekNutrition(s, 'me', NOW), kid = P.weekNutrition(s, 'child', NOW);
  assert.strictEqual(kid.logged, 1, 'hers counts as logged');
  assert.strictEqual(me.logged, 0, 'his does not');
  assert.strictEqual(me.days[3].val.kcal, meBefore.days[3].val.kcal, 'his Thursday is the plan');
  const kidDinnerPlan = kidBefore.days[3].val.kcal;
  assert.ok(kid.days[3].val.kcal !== kidDinnerPlan || kidDinnerPlan === 250, 'her Thursday dinner from the log');
  assert.strictEqual(P.weekNutrition(s, 'mama', NOW).logged, 0);
  // Tuesday (past, never marked): her log says the dinner happened, so it counts for him too, from the plan
  assert.strictEqual(meBefore.days[1].val.kcal, 0);
  log(1);
  me = P.weekNutrition(s, 'me', NOW);
  assert.ok(me.days[1].val.kcal > 0 && me.logged === 0 && me.counted === meBefore.counted + 1, JSON.stringify([me.days[1].val.kcal, me.logged, me.counted, meBefore.counted]));
});
test('617: a day "Out all day" with a dinner he logged: that dinner shows in the day square (not blank), the rest of the day stays out', () => {
  const s = fresh();
  P.markDayOut(s, DAYS[4], true, 'Wedding', NOW);
  const before = P.weekNutrition(s, 'me', NOW);
  assert.strictEqual(before.days[4].out, true); assert.strictEqual(before.days[4].val.kcal, 0, 'out all day: nothing counted');
  K.logMe(s, { date: DAYS[4], meal: 'dinner', text: 'Lechon and rice', portion: 'Large', tags: [] }, NOW);
  K.updateLogNutri(s, s.logs[s.logs.length - 1].id, { kcal: 1100, pro: 50, carb: 110, fat: 50, fib: 3, iron: 4, ca: 80, vitc: 10, k: 800 });
  const w = P.weekNutrition(s, 'me', NOW);
  assert.strictEqual(w.days[4].out, true);
  assert.ok(Math.abs(w.days[4].val.kcal - 1100) < 1, 'only the logged dinner: ' + w.days[4].val.kcal);
  assert.ok(w.days[4].share > 0 && w.days[4].target.kcal > 0, 'its share of the day is the guide for it');
  // 623: {child}'s snack logged that day counts for her too (not left out)
  const kidBefore = P.weekNutrition(s, 'child', NOW);
  const snack = K.logChild(s, { date: DAYS[4], meal: 'snack', offered: 'Banana', ate: 'About half', tags: [] }, NOW);
  K.updateLogNutri(s, snack.id, { kcal: 105, pro: 1, carb: 27, fat: 0, fib: 3, iron: 0.3, ca: 6, vitc: 10, k: 420 });
  const kid = P.weekNutrition(s, 'child', NOW);
  assert.strictEqual(kid.logged, kidBefore.logged + 1);
  const est = K.nutri.estimateEntry(s.logs.find((x) => x.id === snack.id), s.customFoods, K.RECIPES).nutri.kcal;
  assert.ok(est > 0 && Math.abs(kid.days[4].val.kcal - kidBefore.days[4].val.kcal - est) < 1, kid.days[4].val.kcal + ' vs ' + kidBefore.days[4].val.kcal + ' + ' + est);
});
test('639: chat keeps newest 30 whole and shortens older long messages to 600 chars (addMessage + validate)', () => {
  const s = fresh();
  const longText = 'word '.repeat(500).trim(); // ~2500 chars
  // add 35 messages: first 5 become older than the newest 30; make index 1 short so it is NOT marked cut
  for (let i = 0; i < 35; i++) {
    const txt = i === 1 ? 'Short older message' : ('msg' + i + ' ' + longText);
    P.addMessage(s, i % 2 ? 'claude' : 'me', txt, new Date(NOW.getTime() + i * 6e4));
  }
  const chat = P.get(s).chat;
  assert.strictEqual(chat.length, 35);
  assert.ok(chat[0].text.length <= 600 && chat[0].cut === true, 'older long message cut to <= 600 with cut=true');
  assert.strictEqual(chat[1].text, 'Short older message');
  assert.ok(!chat[1].cut, 'older short message is not marked cut');
  assert.ok(chat[4].text.length <= 600 && chat[4].cut === true, '31st-from-newest long message is cut');
  assert.ok(chat[5].text.length > 2000 && !chat[5].cut, '30th-from-newest long message stays whole');
  assert.ok(chat[34].text.length > 2000 && !chat[34].cut, 'newest long message stays whole');
  // chatInput still sends the last 16 unshortened (capped at 1500 per chatInput)
  const inp = P.chatInput(s, NOW);
  assert.strictEqual(inp.messages.length, 16);
  assert.ok(inp.messages.every((m) => m.text.length === 1500), 'newest 16 messages arrive whole in chatInput');
  // validate() trims legacy untrimmed older messages and preserves cut flag on reload
  const raw = JSON.parse(JSON.stringify(s));
  raw.planner.chat[0].text = 'legacy ' + longText;
  delete raw.planner.chat[0].cut;
  const loaded = K.validate(raw);
  assert.ok(loaded.planner.chat[0].text.length <= 600 && loaded.planner.chat[0].cut === true, 'validate trims legacy older long messages');
  assert.ok(loaded.planner.chat[4].cut === true, 'validate preserves cut flag');
  assert.ok(loaded.planner.chat[5].text.length > 2000 && !loaded.planner.chat[5].cut, 'validate keeps newest 30 whole');
});
test('648: dishSplit marks splash/a little/drizzle snack foods as splash in dish and puts full amount in extra/snacks', () => {
  const s = fresh();
  const wed = DAYS[2];
  P.applyChat(s, {
    reply: 'Planned.',
    plan: { days: [{
      date: wed,
      breakfast: {
        title: 'Scrambled eggs & toast',
        steps: [
          'Crack eggs into a bowl, add a splash of milk and whisk.',
          'Toast the bread; finish with a drizzle of olive oil and a little honey.'
        ],
        ingredients: [
          { name: 'eggs', qty: 4, unit: 'pcs', cat: 'dairy' },
          { name: 'bread', qty: 4, unit: 'slices', cat: 'pantry' },
          { name: 'whole milk', qty: 2, unit: 'cups', cat: 'dairy' },
          { name: 'olive oil', qty: 2, unit: 'tbsp', cat: 'pantry' },
          { name: 'honey', qty: 3, unit: 'tbsp', cat: 'pantry' }
        ]
      },
      snack: { title: '{child}: cheese cubes, pear, whole milk & honey' }
    }] }
  }, NOW);
  const rec = K.recipeById(s, s.plan.days[wed].breakfast.recipeId);
  const snTitle = P.get(s).days[wed].snack.title;
  const sp = K.dishSplit(rec, snTitle);
  const dMilk = sp.dish.find((x) => x.name === 'whole milk');
  const dHoney = sp.dish.find((x) => x.name === 'honey');
  const dOil = sp.dish.find((x) => x.name === 'olive oil');
  assert.strictEqual(dMilk && dMilk.splash, true, 'splash of milk + milk in snack -> splash in dish');
  assert.strictEqual(dHoney && dHoney.splash, true, 'a little honey + honey in snack -> splash in dish');
  assert.ok(dOil && !dOil.splash, 'olive oil not in snack title stays normal in dish');
  assert.deepStrictEqual(sp.extra.map((x) => x.name), ['whole milk', 'honey'], 'full amounts move to extra');
  // Shopping list counts whole milk ONCE (no double count) and labels it snacks Wed
  for (const d of DAYS) for (const m of K.MEALS) if (!(m === 'breakfast' && d === wed)) K.markSlot(s, d, m, 'skipped', '', NOW);
  const list = K.shoppingList(s, NOW);
  const milkLine = list.find((x) => x.name === 'whole milk');
  assert.ok(milkLine && milkLine.qty === 2, 'whole milk counted once at 2 cups: ' + JSON.stringify(milkLine));
  assert.deepStrictEqual(milkLine.meals, ['snacks Wed']);
  // Negative cases:
  // (1) Snack mentions "whole-milk yogurt", NOT milk -> whole milk is NOT split
  const spYog = K.dishSplit(rec, '{child}: whole-milk yogurt and pear');
  assert.ok(!spYog.dish.find((x) => x.name === 'whole milk').splash, 'whole-milk yogurt does not false-match whole milk');
  assert.strictEqual(spYog.extra.length, 0);
  // (2) Dish uses milk substantively ("Simmer oats in milk") as well as a splash -> NOT split
  const oats = { id: 'ai-oats', title: 'Oatmeal', steps: ['Simmer oats in milk.', 'Top with a splash of milk.'],
    ingredients: [{ name: 'oats', qty: 1, unit: 'cup' }, { name: 'whole milk', qty: 2, unit: 'cups' }] };
  const spOats = K.dishSplit(oats, '{child}: banana, whole milk');
  assert.ok(!spOats.dish.find((x) => x.name === 'whole milk').splash, 'substantive milk use is not treated as splash-only');
  assert.strictEqual(spOats.extra.length, 0);
});

test('654: a Claude "Leftovers: <dish>" meal is cooked with its dish (cookDays), never bought or cooked again', () => {
  const s = fresh();
  const monggo = { title: 'Ginisang monggo with pork & spinach', steps: ['Simmer the beans', 'Add pork'], ingredients: [{ name: 'ground pork', qty: 300, unit: 'g', cat: 'meat' }, { name: 'dried mung beans', qty: 1, unit: 'cups', cat: 'pantry' }] };
  K.applyAiPlan(s, { days: [
    { date: DAYS[3], dinner: monggo },
    // the way Claude's chat writes it: a meal of its own, with reheat steps and the dish's food listed again
    { date: DAYS[4], lunch: { title: 'Leftovers: Ginisang monggo with pork & spinach', steps: ['Reheat until bubbling'], ingredients: [{ name: 'ground pork', qty: 300, unit: 'g', cat: 'meat' }, { name: 'rice', qty: 1, unit: 'cups', cat: 'pantry' }] } },
    // fridge food with no dish this week: kept as its own card, nothing to buy
    { date: DAYS[4], dinner: { title: 'Leftovers: Cantonese chicken & salmon', steps: ['Reheat'], ingredients: [{ name: 'rice', qty: 1, unit: 'cups', cat: 'pantry' }] } },
    // a new dish made from leftovers is a real meal
    { date: DAYS[5], lunch: { title: 'Leftover chicken fried rice', steps: ['Fry'], ingredients: [{ name: 'eggs', qty: 3, unit: 'pcs', cat: 'dairy' }] } },
  ] }, NOW);
  const mine = [DAYS[3] + '|dinner', DAYS[4] + '|lunch', DAYS[4] + '|dinner', DAYS[5] + '|lunch'];
  for (const d of DAYS) for (const m of K.MEALS) if (mine.indexOf(d + '|' + m) < 0) K.markSlot(s, d, m, 'skipped', '', NOW);
  const thu = s.plan.days[DAYS[3]].dinner, fri = s.plan.days[DAYS[4]];
  assert.strictEqual(thu.cookDays, 2, 'the dinner is cooked for the next day\'s lunch too');
  assert.strictEqual(fri.lunch.leftover, true);
  assert.strictEqual(fri.lunch.recipeId, thu.recipeId, 'the lunch shows the dinner (reheat card)');
  assert.strictEqual(fri.dinner.leftover, true);
  assert.ok(!s.plan.days[DAYS[5]].lunch.leftover, '"Leftover chicken fried rice" is a new dish');
  const list = K.shoppingList(s, NOW), q = (n) => list.filter((x) => x.name === n).reduce((a, x) => a + x.qty, 0);
  assert.strictEqual(q('ground pork'), 600 * K.servingScale(s), 'pork once, for two meals (not 3x)');
  assert.strictEqual(q('rice'), 0, 'leftovers meals add nothing');
  assert.strictEqual(q('eggs'), 3 * K.servingScale(s));
  // a second leftovers meal of the same dish: cooked for 3 meals, never more than 4
  K.markSlot(s, DAYS[5], 'dinner', 'planned', '', NOW); K.markSlot(s, DAYS[6], 'dinner', 'planned', '', NOW);
  K.applyAiPlan(s, { days: [{ date: DAYS[5], dinner: { title: 'Leftovers: ginisang monggo with pork & spinach', steps: ['Reheat'] } }] }, NOW);
  assert.strictEqual(s.plan.days[DAYS[3]].dinner.cookDays, 3);
  // Sunday dinner is still within 3 days of Thursday's dinner: cooked for 4 meals, the most
  K.applyAiPlan(s, { days: [{ date: DAYS[6], dinner: { title: 'Leftovers: Ginisang monggo with pork & spinach', steps: ['Reheat'] } }] }, NOW);
  assert.strictEqual(s.plan.days[DAYS[3]].dinner.cookDays, 4);
  // a dish from more than 3 days before isn't leftovers of it (Monday's dinner, Friday's lunch)
  const o = fresh();
  K.applyAiPlan(o, { days: [{ date: DAYS[0], dinner: monggo }, { date: DAYS[4], lunch: { title: 'Leftovers: Ginisang monggo with pork & spinach', steps: ['Reheat'] } }] }, NOW);
  assert.ok(!(o.plan.days[DAYS[0]].dinner.cookDays > 1));
  assert.strictEqual(o.plan.days[DAYS[4]].lunch.leftover, true);
  // batch mode's own cookDays is kept when it's bigger
  const b = fresh();
  K.applyAiPlan(b, { days: [{ date: DAYS[2], dinner: Object.assign({ cookDays: 3 }, monggo) }, { date: DAYS[3], dinner: { title: 'Leftovers: Ginisang monggo with pork & spinach', leftover: true, steps: ['Reheat'] } }] }, NOW);
  assert.strictEqual(b.plan.days[DAYS[2]].dinner.cookDays, 3);
});

test('655: cooked food in the fridge: servings, eat by (3 days), had some / gone, chat input, backup, prune', () => {
  const s = fresh();
  assert.strictEqual(P.cookedAsked(s, DAYS[2], 'dinner'), false);
  P.setCooked(s, DAYS[2], 'dinner', 'Tinolang manok', 4, NOW);
  P.setCooked(s, DAYS[1], 'dinner', 'Cantonese chicken', 2, NOW);
  P.setCooked(s, DAYS[2], 'lunch', 'Sandwiches', 0, NOW); // none left: asked, not listed
  assert.ok(P.cookedAsked(s, DAYS[2], 'lunch'));
  let l = P.cookedList(s, NOW);
  assert.deepStrictEqual(l.map((c) => c.title + ' ' + c.servings + ' ' + c.eatBy + ' ' + c.daysLeft), ['Cantonese chicken 2 2026-12-11 2', 'Tinolang manok 4 2026-12-12 3'], 'oldest first');
  assert.strictEqual(P.eatCooked(s, DAYS[2] + '|dinner', 1), 3);
  assert.strictEqual(P.eatCooked(s, 'nope|dinner', 1), null);
  // setting it again replaces (no duplicates)
  P.setCooked(s, DAYS[2], 'dinner', 'Tinolang manok', 3, NOW);
  assert.strictEqual(P.get(s).cooked.filter((c) => c.key === DAYS[2] + '|dinner').length, 1);
  const inp = P.chatInput(s, NOW, {});
  assert.deepStrictEqual(inp.cooked, ['Cantonese chicken: 2 servings, made 2026-12-08, eat by 2026-12-11', 'Tinolang manok: 3 servings, made 2026-12-09, eat by 2026-12-12']);
  // Saturday: Tuesday's chicken is past 3 days: listed as old, not sent to Claude
  const SAT = new Date(2026, 11, 12, 12, 0);
  l = P.cookedList(s, SAT);
  assert.ok(l[0].old && !l[1].old && l[1].daysLeft === 0);
  assert.deepStrictEqual(P.chatInput(s, SAT, {}).cooked, ['Tinolang manok: 3 servings, made 2026-12-09, eat by 2026-12-12']);
  assert.strictEqual(P.eatCooked(s, DAYS[1] + '|dinner', 'all'), 0);
  assert.strictEqual(P.cookedList(s, SAT).length, 1);
  // backup round trip; junk dropped
  const raw = JSON.parse(JSON.stringify(P.get(s)));
  raw.cooked.push({ key: 'bad', servings: 2, made: DAYS[0] }, { key: DAYS[0] + '|dinner', servings: 99, made: DAYS[0] }, { key: DAYS[0] + '|lunch', title: '<b>x</b>', servings: 1, made: DAYS[0] });
  const v = P.validate(raw);
  assert.deepStrictEqual(v.cooked.map((c) => c.key), raw.cooked.slice(0, 3).map((c) => c.key).concat([DAYS[0] + '|lunch']));
  // a week later nothing is left in the fridge (693: the entries stay as history), three weeks later they go
  P.prune(s, new Date(2026, 11, 17, 9, 0));
  assert.deepStrictEqual(P.cookedList(s, new Date(2026, 11, 17, 9, 0)), []);
  assert.ok(P.get(s).cooked.length && P.get(s).cooked.every((c) => c.servings === 0));
  P.prune(s, new Date(2026, 11, 31, 9, 0));
  assert.deepStrictEqual(P.get(s).cooked, []);
});

test('660: Leftovers slot takes 1 cooked serving once and restores it on untoggle, status change, markDayOut, swapSlot, and across validate()', () => {
  const Kc = require('../../../app/www/modules/cook/cook-core.js');
  const now = new Date(2026, 11, 9, 18, 0);
  const s = Kc.defaults();
  Kc.ensureWeekPlan(s, now);
  Kc.markSlot(s, '2026-12-09', 'dinner', 'made', '', now);
  P.setCooked(s, '2026-12-09', 'dinner', 'Chicken adobo', 2, now);
  const servings = () => P.get(s).cooked.find((c) => c.key === '2026-12-09|dinner').servings;

  // 1. Toggle on takes 1 (2 -> 1); re-marking leftovers does not double-take; untoggle to planned restores (1 -> 2)
  const sl = Kc.markSlot(s, '2026-12-10', 'lunch', 'leftovers', undefined, now);
  assert.strictEqual(sl.from, '2026-12-09|dinner');
  assert.strictEqual(sl.cookedTaken, true);
  assert.strictEqual(servings(), 1);
  Kc.markSlot(s, '2026-12-10', 'lunch', 'leftovers', undefined, now);
  assert.strictEqual(servings(), 1, 'already leftovers does not take a second serving');
  Kc.markSlot(s, '2026-12-10', 'lunch', 'planned', '', now);
  assert.strictEqual(servings(), 2, 'untoggling restores serving');
  assert.strictEqual(sl.cookedTaken, undefined);

  // 2. Changing leftovers -> mama / out / skipped / markDayOut / swapSlot each restore the serving cleanly
  for (const st of ['mama', 'out', 'skipped']) {
    Kc.markSlot(s, '2026-12-10', 'lunch', 'leftovers', undefined, now);
    assert.strictEqual(servings(), 1);
    Kc.markSlot(s, '2026-12-10', 'lunch', st, '', now);
    assert.strictEqual(servings(), 2, 'changing to ' + st + ' restores serving');
    Kc.markSlot(s, '2026-12-10', 'lunch', 'planned', '', now);
  }
  Kc.markSlot(s, '2026-12-10', 'lunch', 'leftovers', undefined, now);
  assert.strictEqual(servings(), 1);
  P.markDayOut(s, '2026-12-10', true, 'trip', now); // (was ('trip', now): no now, so the real clock, which failed once the real week was a later one)
  assert.strictEqual(servings(), 2, 'markDayOut restores taken serving');
  P.markDayOut(s, '2026-12-10', false, '', now); // clear day out
  Kc.markSlot(s, '2026-12-10', 'lunch', 'leftovers', undefined, now);
  assert.strictEqual(servings(), 1);
  Kc.swapSlot(s, '2026-12-10', 'lunch', Kc.RECIPES[0].id, now);
  assert.strictEqual(servings(), 2, 'swapSlot restores taken serving');

  // 3. Repeated leftovers -> validate() keeps cookedTaken only while leftovers, and restores after reload
  Kc.markSlot(s, '2026-12-10', 'lunch', 'leftovers', undefined, now);
  assert.strictEqual(servings(), 1);
  const reloaded = Kc.validate(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(reloaded.plan.days['2026-12-10'].lunch.cookedTaken, true, 'validate preserves cookedTaken on leftovers');
  Kc.markSlot(reloaded, '2026-12-10', 'lunch', 'planned', '', now);
  assert.strictEqual(P.cookedList(reloaded, now)[0].servings, 2, 'restores after validate round-trip');
  const dirty = JSON.parse(JSON.stringify(s));
  dirty.plan.days['2026-12-10'].lunch.status = 'planned';
  assert.strictEqual(Kc.validate(dirty).plan.days['2026-12-10'].lunch.cookedTaken, undefined, 'validate strips stale cookedTaken when not leftovers');

  // 4. Zero servings in fridge -> never takes or sets cookedTaken -> untoggling stays 0
  P.setCooked(s, '2026-12-09', 'dinner', 'Chicken adobo', 0, now);
  const z = Kc.markSlot(s, '2026-12-10', 'lunch', 'leftovers', undefined, now);
  assert.strictEqual(z.cookedTaken, undefined);
  assert.strictEqual(servings(), 0);
  Kc.markSlot(s, '2026-12-10', 'lunch', 'planned', '', now);
  assert.strictEqual(servings(), 0, 'does not invent a serving when none was taken');

  // 5. "Had some" stays consistent when last serving went to slot, whereas "Gone" ('all') and setCooked clear cookedTaken
  P.setCooked(s, '2026-12-09', 'dinner', 'Chicken adobo', 1, now);
  Kc.markSlot(s, '2026-12-10', 'lunch', 'leftovers', undefined, now);
  assert.strictEqual(servings(), 0);
  P.eatCooked(s, '2026-12-09|dinner', 'all');
  Kc.markSlot(s, '2026-12-10', 'lunch', 'planned', '', now);
  assert.strictEqual(servings(), 0, 'Gone clears cookedTaken so untoggling does not resurrect it');

  // 6. Leftovers marked before fridge entry existed -> setCooked -> untoggling does not inflate count
  Kc.markSlot(s, '2026-12-10', 'lunch', 'planned', '', now);
  s.planner.cooked = [];
  Kc.markSlot(s, '2026-12-10', 'lunch', 'leftovers', undefined, now);
  assert.strictEqual(s.plan.days['2026-12-10'].lunch.cookedTaken, undefined);
  P.setCooked(s, '2026-12-09', 'dinner', 'Chicken adobo', 1, now);
  Kc.markSlot(s, '2026-12-10', 'lunch', 'planned', '', now);
  assert.strictEqual(servings(), 1, 'slot that never took a serving does not inflate newly added cooked count');
});

test('664: batch leftover status/swap/day-out updates source cookDays and slotEstimate inherits source nutrition', () => {
  const s = fresh();
  P.applyChat(s, {
    reply: 'Tinola for Thursday dinner plus Friday & Saturday leftovers.',
    plan: { days: [
      {
        date: DAYS[3],
        dinner: {
          title: 'Chicken tinola',
          steps: ['Simmer chicken with ginger and papaya.'],
          ingredients: [{ name: 'chicken thighs', qty: 300, unit: 'g', cat: 'meat' }],
          nutri: { adult: { kcal: 540, pro: 38, carb: 42, fat: 22, fib: 4, iron: 2.5, ca: 80, vitc: 18, k: 620 }, child: { kcal: 190, pro: 13, carb: 15, fat: 8, fib: 1.5, iron: 1.2, ca: 35, vitc: 7, k: 220 } }
        }
      },
      { date: DAYS[4], lunch: { title: 'Leftovers: Chicken tinola', leftover: true, steps: ['Reheat'] } },
      { date: DAYS[5], lunch: { title: 'Leftovers: Chicken tinola', leftover: true, steps: ['Reheat'] } }
    ] }
  }, NOW);
  const keep = [DAYS[3] + '|dinner', DAYS[4] + '|lunch', DAYS[5] + '|lunch'];
  for (const d of DAYS) for (const m of K.MEALS) if (keep.indexOf(d + '|' + m) < 0) K.markSlot(s, d, m, 'skipped', '', NOW);

  const scale = K.servingScale(s);
  const chickenQty = () => K.shoppingList(s, NOW).filter((x) => x.name === 'chicken thighs').reduce((a, x) => a + x.qty, 0);
  const thuDinner = () => s.plan.days[DAYS[3]].dinner;

  assert.strictEqual(thuDinner().cookDays, 3);
  assert.strictEqual(chickenQty(), 900 * scale);
  // 664b: leftover slot with no own nutri estimate inherits Claude's source dish estimate
  const est = P.slotEstimate(s, DAYS[4], 'lunch', 'adult-m');
  assert.ok(est && est.source === 'claude' && est.est.kcal === 540 && est.est.pro === 38, JSON.stringify(est));
  const estChild = P.slotEstimate(s, DAYS[4], 'lunch', 'toddler');
  assert.ok(estChild && estChild.source === 'claude' && estChild.est.kcal === 190, JSON.stringify(estChild));

  // 664a: marking a batch leftover Mama -> Out lowers cookDays once (3 -> 2), then Skip lowers (2 -> 1)
  K.markSlot(s, DAYS[4], 'lunch', 'mama', '', NOW);
  assert.strictEqual(thuDinner().cookDays, 2);
  assert.strictEqual(chickenQty(), 600 * scale);
  K.markSlot(s, DAYS[4], 'lunch', 'out', '', NOW);
  assert.strictEqual(thuDinner().cookDays, 2, 'changing mama -> out does not decrement twice');
  K.markSlot(s, DAYS[5], 'lunch', 'skipped', '', NOW);
  assert.strictEqual(thuDinner().cookDays, undefined, 'back down to 1 meal');
  assert.strictEqual(chickenQty(), 300 * scale);

  // Marking back to planned restores cookDays; marking made preserves it; markDayOut toggles cleanly; swapSlot decrements
  K.markSlot(s, DAYS[4], 'lunch', 'planned', '', NOW);
  assert.strictEqual(thuDinner().cookDays, 2);
  K.markSlot(s, DAYS[4], 'lunch', 'made', '', NOW);
  assert.strictEqual(thuDinner().cookDays, 2, 'made leftover still eaten from batch');
  K.markSlot(s, DAYS[4], 'lunch', 'planned', '', NOW);
  P.markDayOut(s, DAYS[4], true, 'outing', NOW);
  assert.strictEqual(thuDinner().cookDays, undefined, 'markDayOut drops leftover from batch');
  P.markDayOut(s, DAYS[4], false, '', NOW);
  assert.strictEqual(thuDinner().cookDays, 2, 'clearing day out restores batch cookDays');
  K.swapSlot(s, DAYS[4], 'lunch', K.RECIPES[0].id, NOW);
  assert.strictEqual(thuDinner().cookDays, undefined, 'swapSlot drops unbatching leftover from cookDays');
});
test('685: dropCooked removes the fridge entry and clears cookedTaken on leftovers meals that took from it', () => {
  const Kc = require('../../../app/www/modules/cook/cook-core.js');
  const now = new Date(2026, 11, 9, 18, 0);
  const s = Kc.defaults();
  Kc.ensureWeekPlan(s, now);
  Kc.markSlot(s, '2026-12-09', 'dinner', 'made', '', now);
  P.setCooked(s, '2026-12-09', 'dinner', 'Tinola', 3, now);
  P.setCooked(s, '2026-12-08', 'dinner', 'Adobo', 1, now);
  const sl = Kc.markSlot(s, '2026-12-10', 'lunch', 'leftovers', undefined, now);
  assert.strictEqual(sl.cookedTaken, true);
  assert.strictEqual(P.dropCooked(s, '2026-12-09|dinner'), true);
  assert.deepStrictEqual(P.get(s).cooked.map((c) => c.key), ['2026-12-08|dinner'], 'only that dish goes');
  assert.strictEqual(s.plan.days['2026-12-10'].lunch.cookedTaken, undefined, 'no serving claim left pointing at nothing');
  assert.strictEqual(P.dropCooked(s, '2026-12-09|dinner'), false, 'nothing to drop twice');
  // made again later: the leftovers lunch can take a serving again, untoggling gives it back
  P.setCooked(s, '2026-12-09', 'dinner', 'Tinola', 2, now);
  Kc.markSlot(s, '2026-12-10', 'lunch', 'planned', '', now);
  Kc.markSlot(s, '2026-12-10', 'lunch', 'leftovers', undefined, now);
  assert.strictEqual(P.get(s).cooked.find((c) => c.key === '2026-12-09|dinner').servings, 1);
});
test('688: portions: built-in lunches/dinners are sized for 2 adults + a toddler; a third adult scales by 1.5 and leaving goes back', () => {
  // meat/fish per recipe in grams (bone-in thighs ~100 g of meat each, a can of tuna ~140 g): about 200 g an adult + the
  // toddler's share, so no more than ~500 g; the 11 Dec report was 4 servings of tinola left from one dinner
  const gramsOf = (i) => /^g$/i.test(i.unit) ? i.qty : /^kg$/i.test(i.unit) ? i.qty * 1000 : /^pcs$/i.test(i.unit) && /thigh|breast|drumstick/i.test(i.name) ? i.qty * 100 : /^cans?$/i.test(i.unit) ? i.qty * 140 : 0;
  for (const r of K.RECIPES.filter((x) => x.meal === 'lunch' || x.meal === 'dinner')) {
    const meat = (r.ingredients || []).filter((i) => /^(meat|fish|seafood)$/.test(i.cat) || /chicken|pork|beef|salmon|tuna|shrimp/i.test(i.name) && !/broth|stock/i.test(i.name));
    const g = meat.reduce((a, i) => a + gramsOf(i), 0);
    assert.ok(g <= 500, r.id + ': ' + g + ' g of meat/fish for 2 adults + a toddler');
  }
  const s = K.defaults();
  assert.strictEqual(K.servingScale(s), 1, 'You, Mama, {child}');
  P.setPerson(s, { id: 'lola', name: 'Lola', kind: 'adult-f', eats: true });
  assert.strictEqual(K.servingScale(s), 1.5, 'a third adult eating with them');
  assert.strictEqual(P.removePerson(s, 'lola'), true);
  assert.strictEqual(K.servingScale(s), 1, 'back to 2 adults + baby once she has left');
  P.setPerson(s, { id: 'lola', name: 'Lola', kind: 'adult-f', eats: false });
  assert.strictEqual(K.servingScale(s), 1, 'someone not eating with them does not count');
});
test('682: planCookedFirst puts cooked food on the next offline-planned lunch/dinner up to its eat-by, never on his own or Claude\'s', () => {
  const Kc = require('../../../app/www/modules/cook/cook-core.js');
  const mk = (h) => { const now = new Date(2026, 11, 9, h, 0); const s = Kc.defaults(); Kc.ensureWeekPlan(s, now); return { s, now }; };
  // Wed dinner made, 4 left, 2 adults eating: Thu lunch and Thu dinner
  let { s, now } = mk(19);
  Kc.markSlot(s, '2026-12-09', 'dinner', 'made', '', now);
  P.setCooked(s, '2026-12-09', 'dinner', 'Tinola', 4, now);
  let used = P.planCookedFirst(s, now, { key: '2026-12-09|dinner' });
  assert.deepStrictEqual(used.map((u) => u.date + ' ' + u.meal), ['2026-12-10 lunch', '2026-12-10 dinner']);
  assert.strictEqual(P.get(s).cooked[0].servings, 2, 'each leftovers meal takes a serving, as tapping Leftovers does');
  assert.strictEqual(s.plan.days['2026-12-10'].lunch.was.recipeId !== undefined, true, 'the planned dish comes back if he changes it');
  Kc.markSlot(s, '2026-12-10', 'lunch', 'planned', '', now);
  assert.strictEqual(P.get(s).cooked[0].servings, 3, 'untoggling gives the serving back');
  assert.deepStrictEqual(P.planCookedFirst(s, now, { key: '2026-12-09|dinner' }).map((u) => u.meal), [], 'Thu lunch he set himself is left alone; Thu dinner already has it; 3 servings make one meal');

  // Thu lunch he marked, Thu dinner Claude planned, Fri a day out: Sat lunch (eat by Sat); nothing after the eat-by
  ({ s, now } = mk(19));
  Kc.markSlot(s, '2026-12-09', 'dinner', 'made', '', now);
  P.setCooked(s, '2026-12-09', 'dinner', 'Tinola', 2, now);
  Kc.markSlot(s, '2026-12-10', 'lunch', 'mama', '', now);
  P.get(s).meals['2026-12-10|dinner'] = { title: 'Salmon sinigang' };
  P.markDayOut(s, '2026-12-11', true, 'party', now);
  used = P.planCookedFirst(s, now);
  assert.deepStrictEqual(used.map((u) => u.date + ' ' + u.meal), ['2026-12-12 lunch']);
  assert.strictEqual(s.plan.days['2026-12-10'].lunch.status, 'mama');
  // two days later the same dish again: nothing more (one serving left, already planned once; past Sat nothing)
  assert.deepStrictEqual(P.planCookedFirst(s, new Date(2026, 11, 13, 9, 0)), [], 'past its eat-by');

  // a lunch made today at noon, asked at 13:00: not today's lunch, today's dinner is fine
  ({ s, now } = mk(13));
  Kc.markSlot(s, '2026-12-09', 'lunch', 'made', '', now);
  P.setCooked(s, '2026-12-09', 'lunch', 'Pancit', 1, now);
  assert.deepStrictEqual(P.planCookedFirst(s, now).map((u) => u.date + ' ' + u.meal), ['2026-12-09 dinner']);
  // asked at 18:00 (dinner time): tomorrow's lunch instead
  ({ s, now } = mk(18));
  Kc.markSlot(s, '2026-12-09', 'lunch', 'made', '', now);
  P.setCooked(s, '2026-12-09', 'lunch', 'Pancit', 1, now);
  assert.deepStrictEqual(P.planCookedFirst(s, now).map((u) => u.date + ' ' + u.meal), ['2026-12-10 lunch']);
  // batch meals (cooked for several days) are never replaced
  const b = Kc.defaults(); Kc.setPrefs(b, { batch: true }); const bn = new Date(2026, 11, 9, 19, 0); Kc.ensureWeekPlan(b, bn);
  P.setCooked(b, '2026-12-09', 'dinner', 'Adobo', 3, bn);
  const before = JSON.parse(JSON.stringify(b.plan.days));
  for (const u of P.planCookedFirst(b, bn)) {
    const was = before[u.date][u.meal];
    assert.ok(!was.leftover && !(was.cookDays > 1), 'replaced only a single-day meal: ' + u.date + ' ' + u.meal + ' ' + JSON.stringify(was));
  }
});
test('686: cooked food eat-by around midnight (runs in New York, Manila and Halifax time too)', () => {
  const s = K.defaults();
  P.setCooked(s, '2026-12-09', 'dinner', 'Tinola', 2, new Date(2026, 11, 9, 19, 0));
  const at = (d, h, m) => P.cookedList(s, new Date(2026, 11, d, h, m))[0];
  assert.deepStrictEqual([at(11, 23, 30).daysLeft, at(11, 23, 30).eatBy, at(11, 23, 30).old], [1, '2026-12-12', false], 'Fri 23:30: eat by tomorrow');
  assert.deepStrictEqual([at(12, 0, 30).daysLeft, at(12, 0, 30).old], [0, false], 'Sat 00:30: eat today');
  assert.deepStrictEqual([at(12, 23, 59).daysLeft, at(12, 23, 59).old], [0, false], 'Sat 23:59: still today');
  assert.deepStrictEqual([at(13, 0, 30).daysLeft, at(13, 0, 30).old], [-1, true], 'Sun 00:30: past it');
  assert.strictEqual(P.cookedList(s, new Date(2026, 11, 8, 23, 30)).length, 0, 'not listed before the day it was made');
});
test('684: dinners leaving 2+ servings 3 times in the last 5 suggest cooking ¾ size; the choice scales the shopping list and survives a backup', () => {
  const now = new Date(2026, 11, 12, 18, 0);
  const s = K.defaults();
  K.ensureWeekPlan(s, now);
  const left = (date, meal, n) => P.setCooked(s, date, meal, 'Dish ' + date, n, now);
  left('2026-12-05', 'dinner', 3); left('2026-12-07', 'dinner', 0); left('2026-12-08', 'dinner', 2);
  left('2026-12-09', 'lunch', 4); // lunches don't count
  assert.strictEqual(P.suggestSmaller(s, now), false, '2 of 3 dinners');
  left('2026-12-10', 'dinner', 1);
  P.eatCooked(s, '2026-12-05|dinner', 'all'); // eating it later doesn't change what was left at first
  left('2026-12-11', 'dinner', 2);
  assert.strictEqual(P.suggestSmaller(s, now), true, '3 of the last 5 dinners left 2+');
  assert.strictEqual(P.suggestSmaller(s, new Date(2026, 11, 30, 18, 0)), false, 'only the last 3 weeks count');
  // Not now: hidden 14 days
  const h = JSON.parse(JSON.stringify(s));
  P.hideSmaller(h, now);
  assert.strictEqual(P.suggestSmaller(h, new Date(2026, 11, 25, 18, 0)), false);
  assert.strictEqual(P.validate(h.planner).smallerHide, '2026-12-26', 'kept in a backup');
  // 737: after Not now it comes back only for dinners made since, not on day 15 by itself
  assert.strictEqual(P.suggestSmaller(h, new Date(2026, 11, 26, 18, 0)), false, 'day 15: the old dinners no longer count');
  const leftH = (date, n) => P.setCooked(h, date, 'dinner', 'Dish ' + date, n, now);
  leftH('2026-12-24', 2); leftH('2026-12-25', 3);
  assert.strictEqual(P.suggestSmaller(h, new Date(2026, 11, 26, 18, 0)), false, '2 new big dinners');
  leftH('2026-12-26', 2);
  assert.strictEqual(P.suggestSmaller(h, new Date(2026, 11, 26, 19, 0)), true, '3 new dinners left 2+: offered again');
  // Cook ¾ size: shopping amounts x0.75, no more suggestion, undo goes back
  const before = K.shoppingList(s, now).map((x) => x.qty);
  K.setPrefs(s, { smaller: true });
  assert.strictEqual(K.servingScale(s), 0.75);
  assert.strictEqual(P.suggestSmaller(s, now), false);
  const after = K.shoppingList(s, now).map((x) => x.qty);
  assert.ok(after.length && after.some((q, i) => q < before[i]), 'the list got smaller');
  assert.deepStrictEqual(K.validate(JSON.parse(JSON.stringify(s))).prefs, { servings: '2+baby', batch: false, smaller: true }, 'kept in a backup');
  K.setPrefs(s, { batch: true });
  assert.strictEqual(K.cookSmaller(s), true, 'changing the rhythm keeps it');
  K.setPrefs(s, { smaller: false, batch: false });
  assert.strictEqual(s.prefs, undefined, 'all defaults again');
  assert.strictEqual(K.servingScale(s), 1);
  // with a third adult: 1.5 x 0.75
  P.setPerson(s, { id: 'lola', name: 'Lola', kind: 'adult-f', eats: true }); K.setPrefs(s, { smaller: true });
  assert.strictEqual(K.servingScale(s), 1.125);
});
test('689: cooking ¾ size changes what is bought, not what each person eats: slot estimates and the week chart stay the same', () => {
  const s = fresh();
  const at = new Date(DAYS[0] + 'T08:00:00');
  const ids = ['me', 'child'];
  const full = ids.map((id) => P.weekNutrition(s, id, at));
  const slots = [];
  DAYS.forEach((d) => ['breakfast', 'lunch', 'dinner'].forEach((m) => ['adult-m', 'toddler'].forEach((k) => slots.push(JSON.stringify(P.slotEstimate(s, d, m, k))))));
  assert.ok(slots.some((x) => x !== 'null'), 'the offline plan has estimates');
  K.setPrefs(s, { smaller: true });
  assert.strictEqual(K.servingScale(s), 0.75);
  const slots2 = [];
  DAYS.forEach((d) => ['breakfast', 'lunch', 'dinner'].forEach((m) => ['adult-m', 'toddler'].forEach((k) => slots2.push(JSON.stringify(P.slotEstimate(s, d, m, k))))));
  assert.deepStrictEqual(slots2, slots, 'per-person portions ignore the cooking scale');
  ids.forEach((id, i) => {
    const w = P.weekNutrition(s, id, at);
    assert.ok(full[i].counted > 0 && full[i].bars && full[i].days.length === 7, id + ': the week has counted meals');
    assert.deepStrictEqual(w.bars, full[i].bars, id + ': the chart bars stay');
    assert.deepStrictEqual(w.days, full[i].days, id + ': each day stays');
  });
});
test('699: a chat answer that changes who eats keeps ¾ size and rescales the shopping list (2+baby 0.75 -> 3+baby 1.125 -> back)', () => {
  const s = fresh();
  const people = (n) => [{ name: 'You', kind: 'adult-m', eats: true }, { name: 'Mama', kind: 'adult-f', eats: true }]
    .concat(n === 3 ? [{ name: 'Lola', kind: 'adult-f', eats: true }] : []).concat([{ name: 'Baby', kind: 'toddler', eats: true }]);
  K.setPrefs(s, { smaller: true });
  const qty = () => K.shoppingList(s, NOW).reduce((a, x) => a + (+x.qty || 0), 0);
  assert.strictEqual(K.servingScale(s), 0.75);
  const two = qty();
  assert.ok(two > 0, 'the offline plan has a list');
  assert.ok(P.applyChat(s, { reply: 'Lola is staying this week.', people: people(3) }, NOW).people);
  assert.strictEqual(K.servingMode(s), '3+baby');
  assert.strictEqual(K.cookSmaller(s), true, '¾ size kept');
  assert.strictEqual(K.servingScale(s), 1.125);
  const three = qty();
  assert.ok(three > two * 1.3 && three < two * 1.7, 'list x1.5: ' + two + ' -> ' + three);
  assert.strictEqual(P.chatInput(s, NOW, {}).cookSmaller, true, 'the next chat still hears ¾ size');
  assert.ok(P.applyChat(s, { reply: 'Lola went home.', people: people(2) }, NOW).people);
  assert.strictEqual(K.servingScale(s), 0.75);
  assert.ok(Math.abs(qty() - two) < 1e-6, 'back to the same list');
  assert.deepStrictEqual(K.validate(JSON.parse(JSON.stringify(s))).prefs.smaller, true, 'kept in a backup');
});
test('692: the chat input says cookSmaller only while ¾ size is on', () => {
  const s = fresh();
  assert.strictEqual('cookSmaller' in P.chatInput(s, NOW, {}), false);
  K.setPrefs(s, { smaller: true });
  assert.strictEqual(P.chatInput(s, NOW, {}).cookSmaller, true);
  K.setPrefs(s, { smaller: false });
  assert.strictEqual('cookSmaller' in P.chatInput(s, NOW, {}), false);
});
test('693: eaten fridge entries stay 3 weeks for the ¾-size suggestion; the cap drops eaten ones first, never a dish still in the fridge', () => {
  const s = fresh();
  // three big dinners 10-12 days ago, eaten since; then a chat answer prunes: the suggestion still sees them
  ['2026-11-28', '2026-11-29', '2026-11-30'].forEach((d) => { P.setCooked(s, d, 'dinner', 'Tinola', 3, NOW); P.eatCooked(s, d + '|dinner', 'all'); });
  P.prune(s, NOW);
  assert.strictEqual(P.get(s).cooked.length, 3, 'kept as history');
  assert.strictEqual(P.suggestSmaller(s, NOW), true, '3 of the last 5 dinners left 2+, within 3 weeks');
  // food made 8 days ago and never marked eaten is long gone: no longer in the fridge, and leftovers stop pointing at it
  P.setCooked(s, '2026-12-01', 'lunch', 'Adobo', 2, NOW);
  P.prune(s, NOW);
  assert.strictEqual(P.get(s).cooked.find((c) => c.key === '2026-12-01|lunch').servings, 0);
  assert.strictEqual(P.cookedList(s, NOW).length, 0);
  // many eaten meals: a dish in the fridge is never pushed out by the cap
  P.setCooked(s, '2026-12-08', 'dinner', 'Sinigang', 2, NOW);
  for (let i = 0; i < 40; i++) { const d = K.iso(new Date(2026, 10, 20 + (i % 18))); const m = i < 18 ? 'lunch' : 'breakfast'; P.setCooked(s, d, m, 'Meal ' + i, 1, NOW); P.eatCooked(s, d + '|' + m, 'all'); }
  const c = P.get(s).cooked;
  assert.ok(c.length <= 30, 'capped: ' + c.length);
  assert.ok(c.some((x) => x.key === '2026-12-08|dinner' && x.servings === 2), 'the sinigang is still in the fridge');
  // the same in a backup restored with more entries than the cap
  const raw = JSON.parse(JSON.stringify(P.get(s)));
  raw.cooked = raw.cooked.concat(Array.from({ length: 20 }, (_, i) => ({ key: K.iso(new Date(2026, 10, 1 + i)) + '|lunch', title: 'Old ' + i, servings: 0, made: K.iso(new Date(2026, 10, 1 + i)) })));
  const v = P.validate(raw);
  assert.ok(v.cooked.length <= 30 && v.cooked.some((x) => x.key === '2026-12-08|dinner' && x.servings === 2));
});
test('696: the fridge list knows which servings a planned Leftovers meal already took', () => {
  const s = fresh();
  P.setCooked(s, '2026-12-09', 'dinner', 'Tinola', 5, NOW);
  const now = new Date(2026, 11, 9, 19, 0);
  const used = P.planCookedFirst(s, now, { key: '2026-12-09|dinner' });
  assert.ok(used.length >= 1);
  const c = P.cookedList(s, now)[0];
  assert.strictEqual(c.servings, 5 - used.length);
  assert.deepStrictEqual(c.saved, used.map((u) => ({ date: u.date, meal: u.meal })));
  // the day after that meal it no longer counts as saved
  const later = new Date(2026, 11, 13, 9, 0);
  assert.deepStrictEqual(P.cookedList(s, later)[0].saved.filter((x) => x.date < '2026-12-13'), []);
});
test('698: at ¾ size countable amounts stay whole (eggs, cans, cloves, thighs, onions); never 2.25 eggs', () => {
  const cases = [[3 * 0.75, '', 'eggs', '3 eggs'], [0.75, 'can', 'coconut milk', '1 can coconut milk'], [0.75, '', 'onion', '1 onion'], [3 * 0.75, 'cloves', 'garlic', '3 cloves garlic'], [5 * 0.75, 'pcs', 'chicken thighs', '4 chicken thighs']];
  cases.forEach(([q, u, n, want]) => assert.strictEqual(K.fmtQty(q, u, n).text, want));
  const s = fresh(); K.setPrefs(s, { smaller: true });
  K.shoppingList(s, NOW).forEach((x) => {
    const txt = K.fmtQty(x.qty, x.unit, x.name).text;
    assert.ok(!/\b\d+\.\d+ (eggs?|cans?|cloves?|pcs|onions?)\b/.test(txt), txt);
  });
});
test('701: a backup whose Leftovers meal holds a serving of a dish no longer in the fridge list loads without the mark', () => {
  const s = fresh();
  P.setCooked(s, '2026-12-09', 'dinner', 'Tinola', 3, NOW);
  const used = P.planCookedFirst(s, new Date(2026, 11, 9, 19, 0), { key: '2026-12-09|dinner' });
  const slot = s.plan.days[used[0].date][used[0].meal];
  assert.strictEqual(slot.cookedTaken, true);
  const ok = K.validate(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(ok.plan.days[used[0].date][used[0].meal].cookedTaken, true, 'kept while the dish is listed');
  const raw = JSON.parse(JSON.stringify(s)); raw.planner.cooked = [];
  const v = K.validate(raw), vs = v.plan.days[used[0].date][used[0].meal];
  assert.strictEqual(vs.status, 'leftovers'); assert.strictEqual(vs.cookedTaken, undefined);
  assert.strictEqual(P.fromFridge(v, vs), false);
});
test('700: the chat input marks a leftovers meal that eats a serving from the fridge', () => {
  const s = fresh();
  P.setCooked(s, '2026-12-09', 'dinner', 'Tinola', 3, NOW);
  const now = new Date(2026, 11, 9, 19, 0);
  const used = P.planCookedFirst(s, now, { key: '2026-12-09|dinner' });
  const inp = P.chatInput(s, now, {});
  const row = inp.week.find((r) => r.date === used[0].date)[used[0].meal];
  assert.strictEqual(row.status, 'leftovers'); assert.strictEqual(row.fromFridge, true);
  assert.ok(/Tinola: 2 servings/.test(inp.cooked[0]), inp.cooked[0]);
  const other = inp.week.flatMap((r) => ['breakfast', 'lunch', 'dinner'].map((m) => r[m])).filter((x) => x && x.fromFridge);
  assert.strictEqual(other.length, used.length);
});
test('703: a dish with every serving saved for a planned Leftovers meal still shows in the lists (withSaved), never in the chat input', () => {
  const s = fresh();
  P.setCooked(s, '2026-12-09', 'dinner', 'Tinola', 1, NOW);
  const now = new Date(2026, 11, 9, 19, 0);
  const used = P.planCookedFirst(s, now, { key: '2026-12-09|dinner' });
  assert.strictEqual(used.length, 1);
  assert.deepStrictEqual(P.cookedList(s, now), [], 'nothing left to plan');
  const l = P.cookedList(s, now, { withSaved: true });
  assert.strictEqual(l.length, 1); assert.strictEqual(l[0].servings, 0); assert.strictEqual(l[0].saved.length, 1);
  assert.deepStrictEqual(P.chatInput(s, now, {}).cooked, []);
  // once that meal's day has passed it's gone from the list
  assert.deepStrictEqual(P.cookedList(s, new Date(2026, 11, 11, 9, 0), { withSaved: true }), []);
});
test('705: Gone on a dish puts the leftovers meals still ahead back to what was planned; ones being eaten stay', () => {
  const s = fresh();
  P.setCooked(s, '2026-12-09', 'dinner', 'Tinola', 5, NOW);
  const now = new Date(2026, 11, 9, 19, 0);
  const used = P.planCookedFirst(s, now, { key: '2026-12-09|dinner' });
  assert.strictEqual(used.length, 2, 'two meals of it');
  const was = used.map((u) => s.plan.days[u.date][u.meal].was.title);
  // the next day at 12:30: the first (Thu lunch) is being eaten, the second goes back
  const g = P.goneCooked(s, '2026-12-09|dinner', new Date(2026, 11, 10, 12, 30));
  assert.strictEqual(g.servings, 0);
  assert.deepStrictEqual(g.back.map((b) => b.date + '|' + b.meal), used.slice(1).map((u) => u.date + '|' + u.meal));
  const first = s.plan.days[used[0].date][used[0].meal], second = s.plan.days[used[1].date][used[1].meal];
  assert.strictEqual(first.status, 'leftovers'); assert.strictEqual(first.cookedTaken, undefined);
  assert.strictEqual(second.status, 'planned'); assert.strictEqual(second.title, was[1]); assert.strictEqual(second.from, undefined);
  assert.strictEqual(P.goneCooked(s, 'nope|dinner', now), null);
});
test('706: a leftovers lunch logged from Today counts once in the week (the log replaces the plan estimate for him)', () => {
  const s = fresh();
  P.setCooked(s, '2026-12-09', 'dinner', 'Tinola', 3, NOW);
  const now = new Date(2026, 11, 9, 19, 0);
  const used = P.planCookedFirst(s, now, { key: '2026-12-09|dinner' });
  const u = used[0], at = new Date(u.date + 'T13:00:00');
  const before = P.weekNutrition(s, 'me', at);
  const f = K.slotFood(s, u.date, u.meal);
  assert.ok(f && f.recipeId, 'logged as the dish');
  K.logMe(s, { date: u.date, meal: u.meal, text: f.text, portion: 'Regular', tags: f.tags, recipeId: f.recipeId }, at);
  const after = P.weekNutrition(s, 'me', at);
  assert.strictEqual(after.counted, before.counted, 'same number of meals counted');
  assert.strictEqual(after.logged, before.logged + 1);
});
test('710: a Claude "Leftovers: <dish>" meal of a dish already made with servings in the fridge eats one of them', () => {
  const s = fresh();
  const wed = s.plan.days['2026-12-09'].dinner;
  K.markSlot(s, '2026-12-09', 'dinner', 'made', undefined, NOW);
  P.setCooked(s, '2026-12-09', 'dinner', wed.title, 3, NOW);
  K.applyAiPlan(s, { days: [{ date: '2026-12-10', lunch: { title: 'Leftovers: ' + wed.title, steps: ['Reheat until hot'] } }] }, NOW);
  const thu = s.plan.days['2026-12-10'].lunch;
  assert.strictEqual(thu.status, 'leftovers'); assert.strictEqual(thu.from, '2026-12-09|dinner'); assert.strictEqual(thu.cookedTaken, true);
  assert.strictEqual(thu.title, wed.title);
  assert.strictEqual(P.get(s).cooked[0].servings, 2);
  assert.strictEqual(P.fromFridge(s, thu), true);
  assert.ok(!K.shoppingList(s, NOW).some((x) => (x.meals || []).some((m) => /Leftovers/.test(m))), 'nothing bought for it');
  // nothing in the fridge list for it: stays a plain Claude leftovers meal (654)
  const o = fresh();
  K.markSlot(o, '2026-12-09', 'dinner', 'made', undefined, NOW);
  K.applyAiPlan(o, { days: [{ date: '2026-12-10', lunch: { title: 'Leftovers: ' + o.plan.days['2026-12-09'].dinner.title, steps: ['Reheat'] } }] }, NOW);
  assert.strictEqual(o.plan.days['2026-12-10'].lunch.status, 'planned'); assert.strictEqual(o.plan.days['2026-12-10'].lunch.leftover, true);
});
test('711: Cook on a Claude leftovers meal linked to the fridge goes back to Claude\'s leftovers meal (nothing bought), and gives the serving back', () => {
  const s = fresh();
  const wed = s.plan.days['2026-12-09'].dinner;
  K.markSlot(s, '2026-12-09', 'dinner', 'made', undefined, NOW);
  P.setCooked(s, '2026-12-09', 'dinner', wed.title, 3, NOW);
  K.applyAiPlan(s, { days: [{ date: '2026-12-10', lunch: { title: 'Leftovers: ' + wed.title, steps: ['Reheat until hot'] } }] }, NOW);
  const back = JSON.parse(JSON.stringify(K.validate(JSON.parse(JSON.stringify(s)))));
  assert.strictEqual(back.plan.days['2026-12-10'].lunch.was.leftover, true, 'kept in a backup');
  K.markSlot(s, '2026-12-10', 'lunch', 'planned', '', NOW);
  const thu = s.plan.days['2026-12-10'].lunch;
  assert.strictEqual(thu.status, 'planned'); assert.strictEqual(thu.leftover, true); assert.ok(/^Leftovers: /.test(thu.title), thu.title);
  assert.strictEqual(P.get(s).cooked[0].servings, 3, 'the serving is back');
  assert.ok(!K.shoppingList(s, NOW).some((x) => (x.meals || []).some((m) => /Leftovers/.test(m))), 'nothing bought for it');
  // Gone on the dish leaves a linked Claude leftovers meal as it is (only its mark goes)
  K.markSlot(s, '2026-12-10', 'lunch', 'leftovers', undefined, NOW);
  const g = P.goneCooked(s, '2026-12-09|dinner', NOW);
  assert.deepStrictEqual(g.back, []);
});
test('709: the plan keeps one week, and the fridge list with 30 dishes and saved meals is quick', () => {
  const s = K.defaults();
  for (let i = 0; i < 30; i++) K.ensureWeekPlan(s, new Date(2026, 11, 1 + i, 9, 0));
  assert.ok(Object.keys(s.plan.days).length <= 7, 'plan days: ' + Object.keys(s.plan.days).length);
  const now = new Date(2026, 11, 30, 19, 0);
  for (let i = 0; i < 30; i++) P.setCooked(s, K.iso(new Date(2026, 11, 30 - (i % 10))), i % 2 ? 'lunch' : 'dinner', 'Dish ' + i, 2, now);
  P.planCookedFirst(s, now);
  P.cookedList(s, now, { withSaved: true });
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < 50; i++) P.cookedList(s, now, { withSaved: true });
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 50;
  assert.ok(ms < 5, 'cookedList took ' + ms.toFixed(2) + ' ms');
});
test('708: a saved leftovers meal stops counting as saved once its time has gone, and the next day', () => {
  const s = fresh();
  P.setCooked(s, '2026-12-09', 'dinner', 'Tinola', 3, NOW);
  const used = P.planCookedFirst(s, new Date(2026, 11, 9, 19, 0), { key: '2026-12-09|dinner' });
  const u = used[0]; // tomorrow's lunch
  const at = (h, m) => new Date(+u.date.slice(0, 4), +u.date.slice(5, 7) - 1, +u.date.slice(8, 10), h, m || 0);
  assert.strictEqual(P.cookedList(s, at(11, 0))[0].saved.length, 1, 'before lunch');
  assert.strictEqual(P.cookedList(s, at(14, 59))[0].saved.length, 1, 'still lunch time');
  assert.strictEqual(P.cookedList(s, at(15, 0))[0].saved.length, 0, 'lunch is over');
  assert.strictEqual(P.cookedList(s, new Date(at(0, 5).getTime() + 864e5))[0].saved.length, 0, 'the next day');
});
test('719: random sequences of cooking, leftovers, eating, Gone, prune and restore never leave a dangling fridge mark or bad counts', () => {
  let seed = 719; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const DAYSX = K.weekDays(NOW);
  for (let run = 0; run < 60; run++) {
    let s = fresh();
    for (let step = 0; step < 25; step++) {
      const d = DAYSX[rnd(7)], m = ['lunch', 'dinner'][rnd(2)], now = new Date(d + 'T' + String(8 + rnd(14)).padStart(2, '0') + ':00:00');
      const key = d + '|' + m, cooked = P.get(s).cooked, ck = cooked.length ? cooked[rnd(cooked.length)].key : key;
      switch (rnd(9)) {
        case 0: K.markSlot(s, d, m, 'made', undefined, now); P.setCooked(s, d, m, (s.plan.days[d][m] || {}).title, rnd(5), now); break;
        case 1: P.planCookedFirst(s, now); break;
        case 2: K.markSlot(s, d, m, 'leftovers', undefined, now); break;
        case 3: K.markSlot(s, d, m, ['planned', 'mama', 'out', 'skipped'][rnd(4)], '', now); break;
        case 4: P.eatCooked(s, ck, rnd(2) ? 1 : 'all'); break;
        case 5: P.goneCooked(s, ck, now); break;
        case 6: P.dropCooked(s, ck); break;
        case 7: P.prune(s, new Date(now.getTime() + rnd(20) * 864e5)); break;
        default: s = K.validate(JSON.parse(JSON.stringify(s)));
      }
      const list = P.get(s).cooked;
      list.forEach((c) => assert.ok(c.servings >= 0 && c.servings <= 20, 'servings in range: ' + c.servings));
      assert.strictEqual(new Set(list.map((c) => c.key)).size, list.length, 'one entry per dish');
      Object.keys(s.plan.days).forEach((dd) => ['breakfast', 'lunch', 'dinner'].forEach((mm) => {
        const x = s.plan.days[dd][mm];
        if (!x || !x.cookedTaken) return;
        assert.strictEqual(x.status, 'leftovers', 'only a leftovers meal holds a serving: ' + JSON.stringify(x));
        assert.ok(list.some((c) => c.key === x.from), 'run ' + run + ' step ' + step + ': its dish is listed: ' + JSON.stringify(x));
      }));
    }
  }
});
test('789: chatInput sends cooked food he froze as `frozen` (dish: servings, frozen on), not in `pantry`', () => {
  const s = fresh();
  P.setCooked(s, '2026-12-08', 'dinner', 'Pork adobo', 3, new Date(2026, 11, 8, 19));
  P.freezeCooked(s, '2026-12-08|dinner', null, new Date(2026, 11, 8, 20));
  K.addPantryItem(s, { name: 'peas', cat: 'frozen', expiresInDays: 90 }, NOW);
  const inp = P.chatInput(s, NOW, {});
  assert.deepStrictEqual(inp.frozen, ['Pork adobo: 3 servings, frozen 2026-12-08']);
  assert.ok(inp.pantry.includes('peas') && !inp.pantry.some((x) => /adobo/.test(x)), JSON.stringify(inp.pantry));
  assert.deepStrictEqual(inp.cooked, []);
});
test('790: freezerItemFor matches a "From the freezer: <dish>" meal to the Frozen shelf dish', () => {
  const s = fresh();
  P.setCooked(s, '2026-12-08', 'dinner', 'Pork adobo', 3, new Date(2026, 11, 8, 19));
  P.freezeCooked(s, '2026-12-08|dinner', null, new Date(2026, 11, 8, 20));
  K.addPantryItem(s, { name: 'adobo seasoning', cat: 'frozen' }, NOW);
  const it = s.pantry.find((x) => x.name === 'Pork adobo (cooked)');
  assert.strictEqual(P.freezerItemFor(s, 'From the freezer: Pork adobo'), it);
  assert.strictEqual(P.freezerItemFor(s, 'from the freezer: adobo'), it);
  assert.strictEqual(P.freezerItemFor(s, 'From the freezer: Pork adobo (cooked)'), it);
  assert.strictEqual(P.freezerItemFor(s, 'Pork adobo'), null);
  assert.strictEqual(P.freezerItemFor(s, 'From the freezer: tinola'), null);
  P.thawCooked(s, it.id, NOW);
  assert.strictEqual(P.freezerItemFor(s, 'From the freezer: Pork adobo'), null, 'thawed: nothing left to thaw');
});
test('791: Made it on a "From the freezer: <dish>" meal takes the dish off the Frozen shelf; Back to plan / Mama put it back', () => {
  const s = fresh(), d = K.weekDays(NOW)[2];
  P.setCooked(s, '2026-12-08', 'dinner', 'Pork adobo', 3, new Date(2026, 11, 8, 19));
  P.freezeCooked(s, '2026-12-08|dinner', null, new Date(2026, 11, 8, 20));
  const it = s.pantry.find((x) => x.name === 'Pork adobo (cooked)');
  const exp = it.expires, fon = it.frozenOn;
  s.plan.days[d] = s.plan.days[d] || {};
  s.plan.days[d].dinner = { recipeId: null, title: 'From the freezer: Pork adobo', status: 'planned', note: '' };
  const at = new Date(d + 'T18:30:00');
  K.markSlot(s, d, 'dinner', 'made', undefined, at);
  assert.strictEqual(s.pantry.some((x) => /adobo \(cooked\)/i.test(x.name)), false, 'off the Frozen shelf');
  assert.deepStrictEqual(s.plan.days[d].dinner.thawed, { from: 'freezer', n: 3, title: 'Pork adobo', frozenOn: fon, expires: exp });
  // survives a save/load
  const s2 = K.validate(JSON.parse(JSON.stringify(s)));
  assert.deepStrictEqual(s2.plan.days[d].dinner.thawed, s.plan.days[d].dinner.thawed);
  // Any left over? -> the dish's own name, not "From the freezer: ..."
  P.setCooked(s, d, 'dinner', s.plan.days[d].dinner.title, 1, at);
  assert.strictEqual(P.get(s).cooked.find((c) => c.key === d + '|dinner').title, 'Pork adobo');
  // made again: nothing more taken
  K.markSlot(s, d, 'dinner', 'made', undefined, at);
  assert.strictEqual(s.plan.days[d].dinner.thawed.n, 3);
  // Back to plan: back on the shelf as it was
  K.markSlot(s, d, 'dinner', 'planned', '', at);
  const back = s.pantry.find((x) => x.name === 'Pork adobo (cooked)');
  assert.ok(back && back.cat === 'frozen' && back.qty === 3 && back.expires === exp && back.frozenOn === fon, JSON.stringify(back));
  assert.strictEqual(s.plan.days[d].dinner.thawed, undefined);
  assert.strictEqual(P.freezerItemFor(s, 'From the freezer: Pork adobo'), back, 'Today offers it again');
  // made, then Mama cooked instead: back again (added to one frozen meanwhile)
  K.markSlot(s, d, 'dinner', 'made', undefined, at);
  P.setCooked(s, '2026-12-09', 'lunch', 'Pork adobo', 1, new Date(2026, 11, 9, 13));
  P.freezeCooked(s, '2026-12-09|lunch', null, new Date(2026, 11, 9, 14));
  K.markSlot(s, d, 'dinner', 'mama', '', at);
  assert.strictEqual(s.pantry.filter((x) => x.name === 'Pork adobo (cooked)').map((x) => x.qty).join(), '4');
  // a plain dinner: nothing to do with the freezer
  s.plan.days[d].lunch = { recipeId: null, title: 'Pork adobo', status: 'planned', note: '' };
  K.markSlot(s, d, 'lunch', 'made', undefined, at);
  assert.strictEqual(s.plan.days[d].lunch.thawed, undefined);
  assert.strictEqual(s.pantry.find((x) => x.name === 'Pork adobo (cooked)').qty, 4);
});
test('791: Made it after 790 thawed it takes the thawing servings off the cooked list (not the shelf); Back to plan puts them back', () => {
  const s = fresh(), d = K.weekDays(NOW)[2], prev = K.addDays ? K.addDays(d, -1) : require('../../../app/www/lib/dates.js').addDays(d, -1);
  P.setCooked(s, '2026-12-01', 'dinner', 'Beef stew', 2, new Date(2026, 11, 1, 19));
  P.freezeCooked(s, '2026-12-01|dinner', null, new Date(2026, 11, 1, 20));
  P.setCooked(s, '2026-12-02', 'dinner', 'Beef stew', 2, new Date(2026, 11, 2, 19));
  const it = s.pantry.find((x) => x.name === 'Beef stew (cooked)');
  const tc = P.thawCooked(s, it.id, new Date(prev + 'T20:00:00'));
  s.plan.days[d] = s.plan.days[d] || {};
  s.plan.days[d].dinner = { recipeId: null, title: 'From the freezer: beef stew', status: 'planned', note: '' };
  const at = new Date(d + 'T18:30:00');
  K.markSlot(s, d, 'dinner', 'made', undefined, at);
  assert.strictEqual(P.get(s).cooked.some((c) => c.key === tc.key), false, 'the thawed stew is eaten');
  assert.ok(P.get(s).cooked.some((c) => c.key === '2026-12-02|dinner' && c.servings === 2), 'the fresh one stays');
  assert.deepStrictEqual(s.plan.days[d].dinner.thawed, { from: 'fridge', n: 2, title: 'Beef stew', made: prev });
  K.markSlot(s, d, 'dinner', 'planned', '', at);
  const c = P.get(s).cooked.find((x) => x.key === tc.key);
  assert.ok(c && c.servings === 2 && c.made === prev && c.title === 'Beef stew', JSON.stringify(P.get(s).cooked));
  // a thawed one older than 3 days isn't taken (and there's nothing on the shelf): plain Made it
  P.get(s).cooked.forEach((x) => { if (x.key === tc.key) x.made = '2026-11-20'; });
  K.markSlot(s, d, 'dinner', 'made', undefined, at);
  assert.strictEqual(s.plan.days[d].dinner.thawed, undefined);
});
test('791: bad `thawed` on a saved slot is dropped or cleaned; only on made meals', () => {
  const s = fresh(), d = K.weekDays(NOW)[0];
  s.plan.days[d] = { dinner: { title: 'x', status: 'made', thawed: { from: 'oven', n: 2, title: 'a' } },
    lunch: { title: 'x', status: 'planned', thawed: { from: 'fridge', n: 2, title: 'a' } },
    breakfast: { title: 'x', status: 'made', thawed: { from: 'freezer', n: 99, title: '  Lugaw  ', frozenOn: 'nope', expires: '2027-01-01' } } };
  const v = K.validate(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(v.plan.days[d].dinner.thawed, undefined);
  assert.strictEqual(v.plan.days[d].lunch.thawed, undefined);
  assert.deepStrictEqual(v.plan.days[d].breakfast.thawed, { from: 'freezer', n: 1, title: 'Lugaw', expires: '2027-01-01' });
});
test('793: a made "From the freezer: <dish>" meal goes in the food log as the dish, and leftovers of it are "Leftovers: <dish>"', () => {
  const s = fresh(), d = K.weekDays(NOW)[2], d2 = K.weekDays(NOW)[3];
  K.addPantryItem(s, { name: 'Pork Adobo (cooked)', qty: 2, unit: 'serving', cat: 'frozen', expiresInDays: 90 }, NOW);
  s.plan.days[d].dinner = { recipeId: null, title: 'From the freezer: pork adobo', status: 'planned', note: '' };
  assert.strictEqual(K.slotFood(s, d, 'dinner').text, 'pork adobo', 'planned: the dish as planned');
  const at = new Date(d + 'T19:00:00');
  K.markSlot(s, d, 'dinner', 'made', undefined, at);
  assert.strictEqual(K.slotFood(s, d, 'dinner').text, 'Pork Adobo', 'made: as it was on the shelf');
  assert.strictEqual(K.slotLogged(s, d, 'dinner'), false);
  K.logMe(s, { date: d, meal: 'dinner', text: K.slotFood(s, d, 'dinner').text, portion: 'Regular', tags: [] }, at);
  assert.strictEqual(K.slotLogged(s, d, 'dinner'), true, 'logged once');
  assert.strictEqual(P.chatInput(s, at, {}).recentMeals.some((x) => /From the freezer/.test(x)), false);
  // the next day's lunch as leftovers of it
  s.plan.days[d2].lunch = { recipeId: null, title: 'Something', status: 'planned', note: '' };
  s.plan.days[d2].breakfast = { recipeId: null, title: 'Oats', status: 'planned', note: '' };
  const l = K.markSlot(s, d2, 'lunch', 'leftovers', undefined, at);
  assert.strictEqual(l.title, 'Pork Adobo');
  assert.strictEqual(K.slotFood(s, d2, 'lunch').text, 'Pork Adobo');
  // any other meal: its own title
  assert.strictEqual(K.dishTitle({ title: 'Tinola' }), 'Tinola');
  assert.strictEqual(K.dishTitle({ title: 'From the freezer: Beef stew (cooked)' }), 'Beef stew');
});
test('833: 27-30 Dec are light days: quick lunches and dinners, and a new week starts with the fridge\'s cooked food on every meal there', () => {
  assert.strictEqual(K.lightDay('2026-12-27'), true); assert.strictEqual(K.lightDay('2026-12-30'), true);
  assert.strictEqual(K.lightDay('2026-12-26'), false); assert.strictEqual(K.lightDay('2026-12-31'), false); assert.strictEqual(K.lightDay(''), false);
  const mon = new Date(2026, 11, 28, 9, 0), s = K.defaults();
  K.ensureWeekPlan(s, mon);
  ['2026-12-28', '2026-12-29', '2026-12-30'].forEach((d) => ['lunch', 'dinner'].forEach((m) => {
    const sl = s.plan.days[d][m], r = K.recipeById(s, sl.recipeId);
    assert.ok(r.mins <= 30, d + ' ' + m + ' ' + r.id + ' ' + r.mins);
    assert.strictEqual(sl.light, true);
  }));
  assert.strictEqual(s.plan.days['2026-12-28'].breakfast.light, undefined);
  assert.strictEqual(s.plan.days['2026-12-31'].dinner.light, undefined, 'New Year\'s Eve is not a light day');
  // the week before: Sunday 27 Dec dinner was the feast, 5 servings left; Monday's new week puts them on 28-30 Dec
  const sun = new Date(2026, 11, 27, 20, 0), t = K.defaults();
  K.ensureWeekPlan(t, sun);
  K.markSlot(t, '2026-12-27', 'dinner', 'made', '', sun);
  P.setCooked(t, '2026-12-27', 'dinner', 'Lechon', 5, sun);
  assert.deepStrictEqual(P.planCookedFirst(t, sun), [], 'nothing left this week after Sunday dinner');
  K.ensureWeekPlan(t, mon);
  const lo = [];
  Object.keys(t.plan.days).sort().forEach((d) => ['lunch', 'dinner'].forEach((m) => { const x = t.plan.days[d][m]; if (x.status === 'leftovers') lo.push(d.slice(8) + ' ' + m + ' ' + x.title); }));
  assert.deepStrictEqual(lo, ['28 lunch Lechon', '28 dinner Lechon', '29 lunch Lechon', '29 dinner Lechon', '30 lunch Lechon'], 'every serving on the light days, up to its eat-by');
  assert.strictEqual(P.get(t).cooked[0].servings, 0);
  // an ordinary week: Sunday's dinner leftovers go on Monday too, but only one or two meals as before
  const u = K.defaults(), sun2 = new Date(2026, 11, 13, 20, 0);
  K.ensureWeekPlan(u, sun2); K.markSlot(u, '2026-12-13', 'dinner', 'made', '', sun2);
  P.setCooked(u, '2026-12-13', 'dinner', 'Adobo', 5, sun2);
  K.ensureWeekPlan(u, new Date(2026, 11, 14, 9, 0));
  const lo2 = Object.keys(u.plan.days).sort().reduce((a, d) => a.concat(['lunch', 'dinner'].filter((m) => u.plan.days[d][m].status === 'leftovers').map((m) => d.slice(8) + ' ' + m)), []);
  assert.deepStrictEqual(lo2, ['14 lunch', '14 dinner']);
  assert.strictEqual(u.plan.days['2026-12-14'].lunch.light, undefined);
});
test('833: the Christmas feast\'s Holiday mark: home keeps dinner, out / bringing mark it Out with the note; clearing puts it back; kept in backups and sent to Claude; the Noche Buena list is the Filipino recipes he has', () => {
  const now = new Date(2026, 11, 22, 10, 0), s = K.defaults();
  K.ensureWeekPlan(s, now);
  assert.strictEqual(P.holidayDay('2026-12-23'), false); assert.strictEqual(P.holidayDay('2026-12-24'), true); assert.strictEqual(P.holidayDay('2026-12-27'), false);
  assert.strictEqual(P.setHoliday(s, '2026-12-23', 'home', '', now), false);
  assert.strictEqual(P.setHoliday(s, '2026-12-24', 'party', '', now), false);
  const din = s.plan.days['2026-12-24'].dinner.title;
  assert.ok(P.setHoliday(s, '2026-12-24', 'home', ' lechon  and pancit ', now));
  assert.deepStrictEqual(P.get(s).days['2026-12-24'].holiday, { kind: 'home', note: 'lechon and pancit' });
  assert.strictEqual(s.plan.days['2026-12-24'].dinner.title, din);
  P.setHoliday(s, '2026-12-25', 'bring', 'leche flan', now);
  assert.strictEqual(s.plan.days['2026-12-25'].dinner.status, 'out'); assert.strictEqual(s.plan.days['2026-12-25'].dinner.note, 'Bringing: leche flan');
  P.setHoliday(s, '2026-12-26', 'out', '', now);
  assert.strictEqual(s.plan.days['2026-12-26'].dinner.note, 'Holiday party');
  // a meal Mama cooks stays hers
  K.markSlot(s, '2026-12-25', 'lunch', 'mama', '', now);
  // home after out: dinner back on the plan; clearing after bring: the same
  P.setHoliday(s, '2026-12-26', 'home', '', now);
  assert.strictEqual(s.plan.days['2026-12-26'].dinner.status, 'planned');
  const input = P.chatInput(s, now);
  assert.strictEqual(input.week[3].holiday, 'feast at home: lechon and pancit');
  assert.strictEqual(input.week[4].holiday, 'Bringing: leche flan');
  // backup round trip keeps the marks; a mark on a non-holiday date or a bad kind is dropped
  const raw = JSON.parse(JSON.stringify(s.planner));
  raw.days['2026-12-23'] = { holiday: { kind: 'home' } }; raw.days['2026-12-26'].holiday.kind = 'bogus';
  const v = P.validate ? P.validate(raw) : null;
  if (v) {
    assert.deepStrictEqual(v.days['2026-12-24'].holiday, { kind: 'home', note: 'lechon and pancit' });
    assert.strictEqual(v.days['2026-12-23'], undefined); assert.strictEqual(v.days['2026-12-26'], undefined);
  }
  P.setHoliday(s, '2026-12-25', null, '', now);
  assert.strictEqual(s.plan.days['2026-12-25'].dinner.status, 'planned');
  assert.strictEqual(P.get(s).days['2026-12-25'], undefined);
  // the list: built-in Filipino lunch/dinner recipes, pancit first, plus his own Filipino ones from Claude
  const ids = P.feastDishes(s).map((r) => r.id);
  assert.deepStrictEqual(ids.slice(0, 4), ['pancit', 'adobo', 'sinigang', 'tinola']);
  assert.ok(ids.indexOf('arroz-caldo') < 0 && ids.length <= 6);
  s.aiRecipes = { 'ai-menudo': { id: 'ai-menudo', title: 'Pork menudo', meal: 'dinner', filipino: true }, 'ai-x': { id: 'ai-x', title: 'Pasta', meal: 'dinner' } };
  assert.ok(P.feastDishes(s).some((r) => r.id === 'ai-menudo') && !P.feastDishes(s).some((r) => r.id === 'ai-x'));
});
test('838: bringing one of the recipes to the feast puts its shopping on the list, party-size (2x), labelled "(to bring)"; a dish that is no recipe adds nothing', () => {
  const now = new Date(2026, 11, 22, 10, 0), s = K.defaults();
  K.ensureWeekPlan(s, now);
  assert.strictEqual(P.bringRecipe(s, "pancit to Lola's").id, 'pancit');
  assert.strictEqual(P.bringRecipe(s, 'Chicken adobo').id, 'adobo');
  assert.strictEqual(P.bringRecipe(s, 'lumpia'), null);
  assert.strictEqual(P.bringRecipe(s, ''), null);
  assert.strictEqual(P.shortTitle(K.recipeById(s, 'pancit')), 'Pancit bihon');
  P.setHoliday(s, '2026-12-24', 'bring', 'lumpia to Lola\'s', now);
  const base = K.shoppingList(s, now);
  assert.ok(!base.some((x) => x.meals.some((m) => /to bring/.test(m))), 'not a recipe: nothing added');
  P.setHoliday(s, '2026-12-24', 'bring', 'Pancit bihon to Lola\'s', now);
  const list = K.shoppingList(s, now), noodles = list.find((x) => /rice noodles/.test(x.name));
  const pan = K.recipeById(s, 'pancit').ingredients.find((i) => /rice noodles/.test(i.name));
  const before = (base.find((x) => /rice noodles/.test(x.name)) || { qty: 0 }).qty;
  assert.strictEqual(noodles.qty, before + pan.qty * 2 * K.servingScale(s));
  assert.ok(noodles.meals.indexOf('Pancit bihon (rice noodles with chicken & vegetables) (to bring)') >= 0, JSON.stringify(noodles.meals));
  // a day already past: not bought for any more
  assert.ok(!K.shoppingList(s, new Date(2026, 11, 25, 10, 0)).some((x) => x.meals.some((m) => /to bring/.test(m))));
});
test('834: a dish that left 2+ servings the last two times it was cooked is planned at 3/4 (that meal only): shopping and recipe scale, a note on the Week page; full size again after a time with little left, or when the whole plan is already smaller', () => {
  const now = new Date(2026, 11, 16, 10, 0), s = K.defaults();
  K.ensureWeekPlan(s, now);
  const ad = K.recipeById(s, 'adobo');
  K.swapSlot(s, '2026-12-18', 'dinner', 'adobo', now);
  const slot = s.plan.days['2026-12-18'].dinner;
  const chick = () => K.shoppingList(s, now).filter((x) => x.meals.indexOf(ad.title) >= 0).map((x) => [x.name, x.qty]).find((x) => /chicken/.test(x[0]));
  const full = chick();
  assert.strictEqual(K.dishSmaller(s, slot), false);
  P.setCooked(s, '2026-12-01', 'dinner', ad.title, 3, now);
  assert.strictEqual(K.dishSmaller(s, slot), false, 'once is not enough');
  P.setCooked(s, '2026-12-08', 'dinner', ad.title, 2, now);
  assert.strictEqual(K.dishSmaller(s, slot), true);
  const small = chick();
  const q = ad.ingredients.find((i) => i.name === full[0]).qty;
  assert.strictEqual(Math.round((full[1] - small[1]) * 100) / 100, q * (1 - K.SMALLER) * K.servingScale(s), JSON.stringify([full, small, q]));
  assert.strictEqual(K.dishSmaller(s, s.plan.days['2026-12-17'].dinner), false, 'other dishes stay full size');
  assert.strictEqual(K.dishSmaller(s, { title: 'Leftovers: ' + ad.title, status: 'planned', leftover: true }), false);
  K.setPrefs(s, { smaller: true });
  assert.strictEqual(K.dishSmaller(s, slot), false, 'the whole plan is already at 3/4: not twice');
  K.setPrefs(s, { smaller: false });
  P.setCooked(s, '2026-12-14', 'dinner', ad.title, 1, now);
  assert.strictEqual(K.dishSmaller(s, slot), false, 'the last time left little: full size again');
});
test('836: waste: Gone on cooked food still there (and servings saved for meals ahead) counts per week, eating it all does not; use-soon fridge items past their day this week; the line for Sunday\'s Your week; kept in backups', () => {
  const now = new Date(2026, 11, 16, 19, 0), s = K.defaults();
  K.ensureWeekPlan(s, now);
  assert.strictEqual(P.wasteLine(s, now), '');
  P.setCooked(s, '2026-12-09', 'dinner', 'Tinola', 3, new Date(2026, 11, 9, 19, 0));
  P.goneCooked(s, '2026-12-09|dinner', new Date(2026, 11, 11, 9, 0), true); // last week
  P.setCooked(s, '2026-12-14', 'dinner', 'Adobo', 4, new Date(2026, 11, 14, 19, 0));
  P.eatCooked(s, '2026-12-14|dinner', 1);
  P.goneCooked(s, '2026-12-14|dinner', now, true); // 3 this week
  P.setCooked(s, '2026-12-15', 'dinner', 'Sinigang', 2, new Date(2026, 11, 15, 19, 0));
  P.goneCooked(s, '2026-12-15|dinner', now); // eaten the rest: not waste
  assert.deepStrictEqual(P.wasteCount(s, now), { servings: 3, lastWeek: 3, items: 0 });
  K.addPantryItem(s, { name: 'spinach', cat: 'produce', expires: '2026-12-15' }, now);
  K.addPantryItem(s, { name: 'yogurt', cat: 'dairy', expires: '2026-12-13' }, now); // last week: not this week's
  K.addPantryItem(s, { name: 'peas', cat: 'frozen', expires: '2026-12-15' }, now);
  K.addPantryItem(s, { name: 'milk', cat: 'dairy', expires: '2026-12-17' }, now);
  assert.deepStrictEqual(P.wasteCount(s, now), { servings: 3, lastWeek: 3, items: 1 });
  assert.strictEqual(P.wasteLine(s, now), '3 servings of cooked food thrown out (3 last week), 1 fridge item past their day');
  const v = P.validate(JSON.parse(JSON.stringify(s.planner)));
  assert.deepStrictEqual(v.cooked.filter((c) => c.wasted).map((c) => [c.title, c.wasted, c.goneOn]).sort(), [['Adobo', 3, '2026-12-16'], ['Tinola', 3, '2026-12-11']]);
});
test('840: the dish thrown out most in the last 3 weeks (2+ times); "Cook it smaller" plans it at 3/4 from now on (kept in backups), Full size again undoes it', () => {
  const now = new Date(2026, 11, 17, 19, 0), s = K.defaults();
  K.ensureWeekPlan(s, now);
  assert.strictEqual(P.mostWasted(s, now), null);
  const ad = K.recipeById(s, 'adobo');
  const throwOut = (day, title, n, gone) => { P.setCooked(s, day, 'dinner', title, n, new Date(day + 'T19:00')); P.goneCooked(s, day + '|dinner', new Date(gone + 'T09:00'), true); };
  throwOut('2026-12-01', 'Tinola', 2, '2026-12-04'); // 13 days ago... and one older than 3 weeks
  throwOut('2026-11-20', 'Tinola', 2, '2026-11-23');
  assert.strictEqual(P.mostWasted(s, now), null, 'once in 3 weeks is not enough');
  throwOut('2026-12-07', ad.title, 3, '2026-12-10');
  throwOut('2026-12-14', ad.title.toUpperCase(), 1, '2026-12-16');
  P.setCooked(s, '2026-12-15', 'dinner', 'Tinola', 2, new Date(2026, 11, 15, 19, 0)); P.goneCooked(s, '2026-12-15|dinner', now); // eaten: not waste
  assert.deepStrictEqual(P.mostWasted(s, now), { title: ad.title.toUpperCase(), times: 2, chosen: false });
  throwOut('2026-12-12', 'Tinola', 1, '2026-12-13');
  assert.deepStrictEqual(P.mostWasted(s, now), { title: ad.title.toUpperCase(), times: 2, chosen: false }, 'a tie: the most recent one');
  K.swapSlot(s, '2026-12-19', 'dinner', 'adobo', now);
  const slot = s.plan.days['2026-12-19'].dinner;
  const chick = () => K.shoppingList(s, now).filter((x) => x.meals.indexOf(ad.title) >= 0).map((x) => x.qty).reduce((a, b) => a + b, 0);
  const full = chick();
  assert.strictEqual(K.dishSmaller(s, slot), false);
  assert.ok(P.setDishSmaller(s, ad.title.toUpperCase(), true));
  assert.strictEqual(K.dishSmaller(s, slot), true);
  assert.strictEqual(K.dishChosenSmaller(s, 'Leftovers: ' + ad.title), true);
  assert.strictEqual(K.dishSmaller(s, { title: 'Leftovers: ' + ad.title, status: 'planned', leftover: true }), false, 'a leftovers meal is never scaled');
  assert.ok(chick() < full, 'shopping list smaller');
  assert.strictEqual(P.mostWasted(s, now).chosen, true);
  const v = P.validate(JSON.parse(JSON.stringify(s.planner)));
  assert.deepStrictEqual(v.smallerDishes, [ad.title.toUpperCase()]);
  assert.strictEqual(P.validate({ smallerDishes: ['A', 'a', '', 5, ' b '] }).smallerDishes.join('|'), 'A|b', 'deduped, trimmed, junk dropped');
  assert.strictEqual(P.validate({ smallerDishes: Array.from({ length: 20 }, (_, i) => 'D' + i) }).smallerDishes.length, 12);
  K.setPrefs(s, { smaller: true });
  assert.strictEqual(K.dishSmaller(s, slot), false, 'the whole plan already at 3/4: not twice');
  K.setPrefs(s, { smaller: false });
  assert.ok(P.setDishSmaller(s, ad.title, false));
  assert.strictEqual(K.dishSmaller(s, slot), false);
  assert.strictEqual(s.planner.smallerDishes, undefined);
  assert.strictEqual(P.setDishSmaller(s, '  ', true), false);
  assert.strictEqual(P.mostWasted(s, new Date(2027, 0, 10, 9, 0)), null, 'more than 3 weeks later: nothing');
});
test('839: New Year\'s Eve (Media Noche) has the feast mark too; 1 Jan and 27-30 Dec do not', () => {
  const now = new Date(2026, 11, 29, 10, 0), s = K.defaults();
  K.ensureWeekPlan(s, now);
  assert.strictEqual(P.holidayDay('2026-12-31'), true); assert.strictEqual(P.holidayDay('2027-01-01'), false); assert.strictEqual(P.holidayDay('2026-12-29'), false);
  assert.ok(P.setHoliday(s, '2026-12-31', 'bring', 'Pancit bihon to Lola\'s', now));
  assert.strictEqual(s.plan.days['2026-12-31'].dinner.status, 'out');
  assert.ok(K.shoppingList(s, now).some((x) => x.meals.some((m) => /\(to bring\)/.test(m))));
  const v = P.validate(JSON.parse(JSON.stringify(s.planner)));
  assert.deepStrictEqual(v.days['2026-12-31'].holiday, { kind: 'bring', note: 'Pancit bihon to Lola\'s' });
  assert.strictEqual(P.setHoliday(s, '2027-01-01', 'home', '', now), false);
});
test('842: "Light day" on any day ahead: quick lunch and dinner (marked ones stay), every serving in the fridge goes on it first; kept in backups, sent to Claude; off keeps the meals; not past days or 27-30 Dec', () => {
  const now = new Date(2026, 11, 15, 9, 0), s = K.defaults();
  K.ensureWeekPlan(s, now);
  const day = '2026-12-17', slots = s.plan.days[day];
  // make sure the day has a slow dinner and a dinner of his own choosing stays
  const slow = K.RECIPES.filter((r) => r.meal === 'dinner' && r.mins > 30)[0];
  assert.ok(slow, 'a dinner over 30 min exists');
  s.plan.days[day].dinner = { recipeId: slow.id, title: slow.title, status: 'planned', note: '' }; // the planner's pick
  K.swapSlot(s, '2026-12-19', 'dinner', slow.id, now); // his own pick (marked) stays
  K.markSlot(s, '2026-12-18', 'lunch', 'mama', '', now);
  assert.strictEqual(K.isLightDay(s, day), false);
  P.setCooked(s, '2026-12-15', 'lunch', 'Tinola', 4, new Date(2026, 11, 15, 8, 0));
  P.get(s).cooked[0].made = '2026-12-15';
  assert.ok(P.setLightDay(s, day, true, now));
  assert.strictEqual(K.isLightDay(s, day), true);
  ['lunch', 'dinner'].forEach((m) => {
    const sl = s.plan.days[day][m];
    if (sl.status === 'leftovers') { assert.strictEqual(sl.from, '2026-12-15|lunch'); return; }
    assert.ok(K.recipeById(s, sl.recipeId).mins <= 30, m + ' ' + sl.recipeId);
    assert.strictEqual(sl.light, true);
  });
  const lo = Object.keys(s.plan.days).sort().filter((d) => ['lunch', 'dinner'].some((m) => s.plan.days[d][m].status === 'leftovers' && s.plan.days[d][m].from === '2026-12-15|lunch'));
  assert.ok(lo.indexOf(day) >= 0, 'the light day eats the leftovers: ' + lo);
  assert.strictEqual(s.plan.days[day].breakfast.light, undefined);
  assert.strictEqual(P.setLightDay(s, '2026-12-18', true, now), true);
  assert.strictEqual(s.plan.days['2026-12-18'].lunch.status, 'mama', 'what he marked stays');
  assert.ok(P.setLightDay(s, '2026-12-19', true, now));
  assert.strictEqual(s.plan.days['2026-12-19'].dinner.recipeId, slow.id, 'a dish he swapped in himself stays');
  const input = P.chatInput(s, now, {});
  assert.strictEqual(input.week.find((r) => r.date === day).light, true);
  assert.strictEqual(input.week.find((r) => r.date === '2026-12-16').light, undefined);
  const v = P.validate(JSON.parse(JSON.stringify(s.planner)));
  assert.strictEqual(v.days[day].light, true);
  assert.strictEqual(P.validate({ days: { '2026-12-19': { light: 'yes' } } }).days['2026-12-19'], undefined);
  const keep = JSON.stringify(s.plan.days[day]);
  assert.ok(P.setLightDay(s, day, false, now));
  assert.strictEqual(P.get(s).days[day], undefined);
  assert.strictEqual(K.isLightDay(s, day), false);
  assert.deepStrictEqual(Object.keys(s.plan.days[day]).map((m) => s.plan.days[day][m].recipeId), Object.keys(JSON.parse(keep)).map((m) => JSON.parse(keep)[m].recipeId), 'the meals stay');
  assert.ok(['lunch', 'dinner'].every((m) => s.plan.days[day][m].light === undefined));
  assert.strictEqual(P.setLightDay(s, '2026-12-14', true, now), false, 'a past day');
  assert.strictEqual(P.setLightDay(s, '2026-12-28', true, new Date(2026, 11, 28, 9, 0)), false, '27-30 Dec are light already');
  // a new week: a day he marked light ahead is planned light from the start
  const t = K.defaults(), sat = new Date(2026, 11, 19, 9, 0);
  K.ensureWeekPlan(t, sat);
  P.get(t).days['2026-12-22'] = { light: true };
  K.ensureWeekPlan(t, new Date(2026, 11, 21, 9, 0));
  ['lunch', 'dinner'].forEach((m) => assert.ok(K.recipeById(t, t.plan.days['2026-12-22'][m].recipeId).mins <= 30, m));
});
test('849: tooMuchFood: his ways of saying meals leave too much, not other talk about leftovers', () => {
  ['Also don\'t make so many leftovers, it\'s just the three of us and we don\'t eat that much.', 'Everytime there\'s so much leftovers', 'too much food every night', 'smaller portions please',
    'we have leftovers every time', 'cook less this week', 'you\'re making too much', 'not so many leftovers', 'there is so much left over', 'We don’t eat that much', 'fewer leftovers'
  ].forEach((t) => assert.strictEqual(P.tooMuchFood(t), true, t));
  ['we love leftovers', 'make extra for leftovers tomorrow', 'not enough food', 'Plan this week for us', 'so many vegetables', 'Mama cooks some nights', 'there was too much salt', '', null
  ].forEach((t) => assert.strictEqual(P.tooMuchFood(t), false, String(t)));
});
test('844: every field chatInput can send is named in the cook-chat prompt (a new field fails here until the prompt says what it means)', () => {
  const fs = require('fs'), path = require('path');
  const prompt = fs.readFileSync(path.join(__dirname, '../../../pc/prompts/cook-chat.md'), 'utf8');
  const now = new Date(2026, 11, 22, 10, 0), s = K.defaults();
  K.ensureWeekPlan(s, now);
  P.setHoliday(s, '2026-12-24', 'home', 'lechon', now); P.markDayOut(s, '2026-12-26', true, 'party', now); P.setGuests(s, '2026-12-23', 'dinner', 2);
  K.markSlot(s, '2026-12-22', 'dinner', 'made', '', now); P.setCooked(s, '2026-12-22', 'dinner', 'Adobo', 3, now); P.planCookedFirst(s, now);
  P.setCooked(s, '2026-12-14', 'dinner', 'Tinola', 2, new Date(2026, 11, 14, 19, 0));
  K.addPantryItem(s, { name: 'beef stew (cooked)', qty: 2, unit: 'serving', cat: 'frozen' }, now);
  K.addPantryItem(s, { name: 'spinach', cat: 'produce' }, now);
  K.setPrefs(s, { smaller: true });
  const input = P.chatInput(s, now), keys = new Set();
  (function walk(o, d) { if (d > 3 || !o || typeof o !== 'object') return; Object.keys(o).forEach((k) => { if (!/^\d+$/.test(k)) keys.add(k); walk(o[k], d + 1); }); })(input, 0);
  // plain words the prompt uses as such (today, the people, the week's days and meals, the nutrition per person)
  const PLAIN = ['today', 'weekStart', 'people', 'id', 'name', 'kind', 'eats', 'household', 'childAge', 'date', 'weekday', 'breakfast', 'lunch', 'dinner',
    'status', 'title', 'guests', 'nutrition', 'who', 'low', 'mealsCounted', 'workout'];
  ['holiday', 'outAllDay', 'fromFridge', 'cooked', 'frozen', 'cookSmaller'].forEach((k) => assert.ok(keys.has(k), 'the test state sends ' + k));
  const missing = [...keys].filter((k) => PLAIN.indexOf(k) < 0 && !new RegExp('`' + k + '[`:]').test(prompt));
  assert.deepStrictEqual(missing, []);
});
// 899: photos in the chat
const IMG = 'A'.repeat(4000) + '==', THUMB = 'data:image/jpeg;base64,' + 'B'.repeat(200);
test('899: a photo goes with his message, only until Claude answers; the preview stays', () => {
  const s = fresh();
  const t0 = new Date(2026, 11, 9, 9, 0), t1 = new Date(2026, 11, 9, 9, 1), t2 = new Date(2026, 11, 9, 9, 5);
  P.addMessage(s, 'me', 'What can I make with this?', t0, { photo: THUMB, img: IMG });
  const m = P.get(s).chat[0];
  assert.strictEqual(m.photo, THUMB); assert.strictEqual(m.img, IMG);
  let inp = P.chatInput(s, NOW);
  assert.strictEqual(inp.imageBase64, IMG); assert.strictEqual(inp.photoAt, t0.toISOString());
  assert.strictEqual(inp.messages[0].photo, true);
  assert.ok(!JSON.stringify(inp.messages).includes(IMG) && !JSON.stringify(inp.messages).includes(THUMB), 'messages carry only a flag');
  // an error reply doesn't count as seen: "Ask again" sends the photo again
  P.addMessage(s, 'claude', 'Could not reach Claude.', t1, { err: true });
  assert.strictEqual(P.chatInput(s, NOW).imageBase64, IMG);
  assert.ok(P.applyChat(s, { reply: 'That looks like pechay: a quick garlic stir-fry.' }, t2, t1.toISOString()).ok);
  assert.strictEqual(P.dropChatImages(s, t1.toISOString()), 1);
  assert.strictEqual(P.get(s).chat[0].img, undefined); assert.strictEqual(P.get(s).chat[0].photo, THUMB);
  inp = P.chatInput(s, NOW);
  assert.strictEqual(inp.imageBase64, undefined); assert.strictEqual(inp.photoAt, undefined);
  assert.strictEqual(inp.messages[0].photo, true);
});
test('899: a photo sent after the question that was answered stays for its own answer; only the newest is sent', () => {
  const s = fresh();
  const a = new Date(2026, 11, 9, 9, 0), b = new Date(2026, 11, 9, 9, 2), c = new Date(2026, 11, 9, 9, 3);
  P.addMessage(s, 'me', 'one', a, { photo: THUMB, img: IMG });
  P.addMessage(s, 'me', 'two', c, { photo: THUMB, img: IMG.replace(/^A/, 'C') });
  assert.strictEqual(P.get(s).chat.filter((m) => m.img).length, 1, 'only the newest photo is kept');
  assert.ok(P.get(s).chat[0].photo, 'the older one keeps its preview');
  assert.strictEqual(P.chatInput(s, NOW).imageBase64[0], 'C');
  assert.strictEqual(P.dropChatImages(s, b.toISOString()), 0, 'the answer to an earlier question leaves the newer photo');
  assert.strictEqual(P.dropChatImages(s, 'garbage'), 1, 'no time: all go');
});
test('899: bad photo data is never kept; only his messages carry photos; old previews let go past 8', () => {
  const s = fresh();
  assert.ok(P.addMessage(s, 'me', 'x', NOW, { photo: 'javascript:alert(1)', img: '<script>' }));
  let m = P.get(s).chat[0];
  assert.strictEqual(m.img, undefined); assert.strictEqual(m.photo, true, 'a bad preview becomes "there was a photo"');
  assert.strictEqual(P.addMessage(s, 'claude', 'hi', NOW, { photo: THUMB, img: IMG }).photo, undefined, 'only his messages have photos');
  assert.strictEqual(P.addMessage(s, 'me', 'plain', NOW).photo, undefined);
  assert.strictEqual(P.addMessage(s, 'me', 'big', NOW, { photo: 'data:image/jpeg;base64,' + 'A'.repeat(40000) }).photo, true, 'an oversized preview is let go');
  for (let i = 0; i < 12; i++) P.addMessage(s, 'me', 'p' + i, new Date(NOW.getTime() + i * 1000), { photo: THUMB });
  const thumbs = P.get(s).chat.filter((x) => typeof x.photo === 'string');
  assert.strictEqual(thumbs.length, 8); assert.strictEqual(thumbs[7].text, 'p11');
  assert.ok(P.get(s).chat.filter((x) => x.photo === true).length >= 5);
});
test('899: a backup round trip keeps previews and an unanswered photo, drops junk', () => {
  const s = fresh();
  P.addMessage(s, 'me', 'with photo', NOW, { photo: THUMB, img: IMG });
  P.get(s).chat.push({ id: 'z1', who: 'me', text: 'hostile', at: NOW.toISOString(), photo: 'data:text/html;base64,AAAA', img: 'not base64!' });
  P.get(s).chat.push({ id: 'z2', who: 'claude', text: 'reply', at: NOW.toISOString(), photo: THUMB, img: IMG });
  const v = P.validate(JSON.parse(JSON.stringify(P.get(s))));
  assert.strictEqual(v.chat[0].photo, THUMB); assert.strictEqual(v.chat[0].img, IMG);
  assert.strictEqual(v.chat[1].photo, true); assert.strictEqual(v.chat[1].img, undefined);
  assert.strictEqual(v.chat[2].photo, undefined); assert.strictEqual(v.chat[2].img, undefined);
});
console.log(n + ' planner unit tests passed');

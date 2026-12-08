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

console.log(n + ' planner unit tests passed');

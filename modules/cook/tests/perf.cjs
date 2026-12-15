/* 758: speed guard for the Fridge page and Home on an old phone: K.shoppingList with 150 fridge items (40 of them
   ran out and are to buy again, 747), a full week's plan and this week's ticks stays under 10 ms in node after a
   warm-up (median of 9 runs, so one slow tick on a busy test machine doesn't fail it). */
'use strict';
const assert = require('assert');
const K = require('../../../app/www/modules/cook/cook-core.js');
require('../../../app/www/modules/cook/cook-plan.js');
const NOW = new Date(2026, 11, 14, 9, 0); // Monday: the whole week still ahead
const s = K.defaults(); K.ensureWeekPlan(s, NOW);
const foods = ['milk', 'eggs', 'spinach', 'rice', 'soy sauce', 'garlic', 'onion', 'chicken thighs', 'bread', 'butter', 'oil', 'tomato',
  'carrots', 'cabbage', 'pork belly', 'tofu', 'yogurt', 'cheese', 'banana', 'apple', 'pear', 'mango', 'calamansi', 'ginger', 'fish sauce'];
for (let i = 0; i < 150; i++) {
  const p = K.addPantryItem(s, { name: foods[i % foods.length] + (i >= foods.length ? ' ' + i : ''), qty: (i % 5) + 1, unit: i % 2 ? 'pack' : '',
    cat: K.CATS[i % K.CATS.length], status: i < 40 ? 'out' : i % 3 ? 'plenty' : 'low' }, NOW);
  if (i < 40) p.rebuy = true;
}
assert.strictEqual(s.pantry.length, 150);
// a few ticks this week, so the bought lookups run too
K.shoppingList(s, NOW).slice(0, 8).forEach((x) => K.toggleBought(s, x, NOW));
const list = K.shoppingList(s, NOW);
assert.ok(list.filter((x) => x.out).length >= 25 && list.filter((x) => x.onlyOut).length >= 10, 'the ran-out lines are listed');
for (let i = 0; i < 5; i++) K.shoppingList(s, NOW); // warm-up
// 788: the full suite runs ~8 suites at once, and one busy stretch pushed a single median to 10.3 ms (5 ms alone):
// three rounds of 9 and the best median, so the limit stays 10 ms but measures the code, not the machine's load
let med = Infinity;
for (let r = 0; r < 3; r++) {
  const times = [];
  for (let i = 0; i < 9; i++) { const t0 = process.hrtime.bigint(); K.shoppingList(s, NOW); times.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  times.sort((a, b) => a - b);
  med = Math.min(med, times[4]);
}
console.log('shoppingList median ' + med.toFixed(2) + ' ms (' + list.length + ' lines)');
assert.ok(med < 10, 'shoppingList took ' + med.toFixed(2) + ' ms');

// 816: Tell Cooking parses one sentence of up to 400 characters (the box's max) on every Check: with the cooked list,
// today's plan, the week and the freezer as context, CookVoice.parse stays under 20 ms (best median of 3 x 9)
global.WL = global.WL || { esc: String };
const P = require('../../../app/www/modules/cook/cook-plan.js');
const V = require('../../../app/www/modules/cook/cook-voice.js');
P.setCooked(s, '2026-12-14', 'dinner', 'Chicken adobo (adobong manok)', 3, NOW);
const said = ("we had tinola and rice for dinner, she ate most of it, and there's 2 servings left. we're out of milk and low on eggs. " +
  "we bought spinach, 2 bags of bok choy and a daikon radish, we need to use them by friday. mama is cooking tomorrow night. " +
  "make adobo on wednesday and pancit for lunch on thursday. we threw out the yogurt. we're having 4 guests for dinner on saturday. the bananas are going bad").slice(0, 400);
assert.ok(said.length >= 380 && said.length <= 400, String(said.length));
const vctx = () => ({ now: NOW, people: P.get(s).people, cooked: P.cookedList(s, NOW), plan: s.plan.days, frozen: ['Beef stew'],
  planned: [{ meal: 'dinner', title: s.plan.days['2026-12-14'].dinner.title }], made: [] });
const vr = V.parse(said, vctx());
assert.ok(vr.actions.length >= 6, 'it understood most of it: ' + vr.actions.map((a) => a.kind).join(','));
for (let i = 0; i < 5; i++) V.parse(said, vctx());
let vmed = Infinity;
for (let r = 0; r < 3; r++) {
  const times = [];
  for (let i = 0; i < 9; i++) { const c = vctx(); const t0 = process.hrtime.bigint(); V.parse(said, c); times.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  times.sort((a, b) => a - b);
  vmed = Math.min(vmed, times[4]);
}
console.log('CookVoice.parse (400 chars, ' + vr.actions.length + ' actions) median ' + vmed.toFixed(2) + ' ms');
assert.ok(vmed < 20, 'CookVoice.parse took ' + vmed.toFixed(2) + ' ms');
console.log('2 cook perf tests passed');

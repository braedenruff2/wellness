/* Cooking: one spoken sentence into the food log or the fridge (744, cook-voice.js): parse, apply, undo, describe. */
'use strict';
const assert = require('assert');
global.WL = { esc: (s) => String(s) };
const K = require('../../../app/www/modules/cook/cook-core.js');
const P = require('../../../app/www/modules/cook/cook-plan.js');
const V = require('../../../app/www/modules/cook/cook-voice.js');
let n = 0;
function test(name, f) { f(); n++; console.log('ok', name); }

const AFTERNOON = new Date(2026, 11, 12, 15, 20); // Saturday 3:20 pm local
const at = (h, m) => new Date(2026, 11, 12, h, m || 0);
const parse = (t, ctx) => V.parse(t, Object.assign({ now: AFTERNOON }, ctx || {}));

test('his first example: "we just ate half a pear dipped in yogurt" -> one food log line for him and {child}', () => {
  for (const said of ['We just ate half a pear dipped in yogurt', 'we just ate half a pear and dipped it in yogurt',
    'Hey Google, tell Wellness we just ate half a pear dipped in yogurt.']) {
    const r = parse(said);
    assert.strictEqual(r.ok, true, said);
    assert.deepStrictEqual(r.unplaced, [], said);
    assert.strictEqual(r.actions.length, 1);
    const a = r.actions[0];
    assert.strictEqual(a.kind, 'ate');
    assert.deepStrictEqual(a.who, ['me', 'child']);
    assert.strictEqual(a.meal, 'snack'); // 3:20 pm
    assert.strictEqual(a.date, '2026-12-12');
    assert.strictEqual(a.text, 'half a pear, 2 tbsp yogurt'); // a dip is a spoonful or two, not a bowl
    assert.ok(a.foods.every((f) => f.known));
  }
});

test('his second example: spinach and a daikon radish into the fridge, the radish flagged use soon', () => {
  const r = parse('We have 2 bags of spinach and a daikon radish that needs to be used up sometime soon');
  assert.deepStrictEqual(r.unplaced, []);
  assert.deepStrictEqual(r.actions, [{ kind: 'have', items: [
    { name: 'spinach', qty: 2, unit: 'bag', cat: 'produce', soon: null },
    { name: 'daikon radish', qty: 1, unit: '', cat: 'produce', soon: 2 }] }]);
  assert.deepStrictEqual(V.describe(r), ['Fridge: 2 bags of spinach, 1 daikon radish (use soon)']);
});

test('"they need using up" after the list flags every item; today / tomorrow set how soon', () => {
  let r = parse('we have chicken thighs and broccoli, they need using up tomorrow');
  assert.deepStrictEqual(r.actions[0].items.map((i) => [i.name, i.cat, i.soon]), [['chicken thighs', 'meat', 1], ['broccoli', 'produce', 1]]);
  r = parse('We got a bunch of cilantro. It all needs to be used today');
  assert.deepStrictEqual(r.actions[0].items.map((i) => [i.name, i.unit, i.soon]), [['cilantro', 'bunch', 0]]);
  assert.deepStrictEqual(r.unplaced, []);
  r = parse('we have milk and yogurt that is going bad');
  assert.deepStrictEqual(r.actions[0].items.map((i) => [i.name, i.soon]), [['milk', null], ['yogurt', 2]]);
});

test('amounts: a dozen, half a, a couple of, fractions, units, cans go to the pantry shelf', () => {
  const am = (t) => { const x = V.amountName(t); return [x.qty, x.unit, x.name]; };
  assert.deepStrictEqual(am('a dozen eggs'), [12, '', 'eggs']);
  assert.deepStrictEqual(am('half a cabbage'), [0.5, '', 'cabbage']);
  assert.deepStrictEqual(am('a couple of avocados'), [2, '', 'avocados']);
  assert.deepStrictEqual(am('1/2 bag of carrots'), [0.5, 'bag', 'carrots']);
  assert.deepStrictEqual(am('2 kg chicken thighs'), [2, 'kg', 'chicken thighs']);
  assert.deepStrictEqual(am('three litres of milk'), [3, 'L', 'milk']);
  assert.deepStrictEqual(am('some ground pork'), [null, '', 'ground pork']);
  assert.deepStrictEqual(am('a bag of rice'), [1, 'bag', 'rice']);
  const r = parse('we bought a dozen eggs, milk and 3 cans of tomatoes');
  assert.deepStrictEqual(r.actions[0].items.map((i) => [i.name, i.qty, i.unit, i.cat]),
    [['eggs', 12, '', 'dairy'], ['milk', null, '', 'dairy'], ['tomatoes', 3, 'can', 'pantry']]);
});

test('who: I / she / her name / "she and I"; "we" follows the planner (no child eating -> just him)', () => {
  assert.deepStrictEqual(parse('I had 2 eggs and toast for breakfast').actions[0].who, ['me']);
  assert.deepStrictEqual(parse('she ate a banana').actions[0].who, ['child']);
  assert.deepStrictEqual(parse('the baby had some yogurt').actions[0].who, ['child']);
  assert.deepStrictEqual(parse('Mira ate rice and egg', { childName: 'Mira' }).actions[0].who, ['child']);
  assert.deepStrictEqual(parse('she and I had oatmeal').actions[0].who, ['me', 'child']);
  assert.deepStrictEqual(parse('just ate an apple').actions[0].who, ['me']);
  const s = K.defaults();
  const people = P.get(s).people.map((q) => (q.id === 'child' ? Object.assign({}, q, { eats: false }) : q));
  assert.deepStrictEqual(parse('we ate rice', { people }).actions[0].who, ['me']);
  assert.deepStrictEqual(parse('we ate rice', { people: P.get(K.defaults()).people }).actions[0].who, ['me', 'child']);
});

test('someone else eating (Mama) is not his food log: it goes to the Cooking chat instead of a guess', () => {
  const r = parse('Mama had rice');
  assert.strictEqual(r.ok, false);
  assert.deepStrictEqual(r.unplaced, ['mama had rice']);
});

test('meal: named words win, else the time of day; yesterday and last night move the day', () => {
  assert.strictEqual(parse('I had pancit for lunch').actions[0].meal, 'lunch');
  assert.strictEqual(parse('we had adobo for supper').actions[0].meal, 'dinner');
  assert.strictEqual(parse('we had crackers as a snack', { now: at(12, 0) }).actions[0].meal, 'snack');
  assert.strictEqual(parse('we ate oatmeal', { now: at(7, 30) }).actions[0].meal, 'breakfast');
  assert.strictEqual(parse('we ate rice and egg', { now: at(12, 30) }).actions[0].meal, 'lunch');
  assert.strictEqual(parse('we ate tinola', { now: at(18, 15) }).actions[0].meal, 'dinner');
  assert.strictEqual(parse('we ate a banana', { now: at(22, 0) }).actions[0].meal, 'snack');
  let a = parse('yesterday we had sinigang for dinner').actions[0];
  assert.deepStrictEqual([a.date, a.meal], ['2026-12-11', 'dinner']);
  a = parse('we had tinola last night', { now: at(8, 0) }).actions[0];
  assert.deepStrictEqual([a.date, a.meal], ['2026-12-11', 'dinner']);
  a = parse('we had tinola last night', { now: at(23, 30) }).actions[0];
  assert.strictEqual(a.date, '2026-12-12'); // said before midnight, it's tonight
  // 818: in the afternoon and evening "last night" is still yesterday (it was today's from noon on)
  for (const h of [12, 15, 18, 20]) assert.strictEqual(parse('we had tinola last night', { now: at(h, 30) }).actions[0].date, '2026-12-11', h + ':30');
  assert.strictEqual(parse('we had tinola last night', { now: at(21, 15) }).actions[0].date, '2026-12-12', '9 pm on: tonight');
  assert.strictEqual(parse('mama made sinigang last night', { now: at(15, 0) }).actions[0].date, '2026-12-11', '811 too');
});

test('the meal right after the verb: "we had lunch: rice and adobo", "breakfast, oatmeal", "dinner of tinola"', () => {
  const r = (t) => { const a = parse(t).actions[0]; return [a.meal, a.text]; };
  assert.deepStrictEqual(r('we just had lunch: rice and adobo'), ['lunch', 'rice, adobo']);
  assert.deepStrictEqual(r('I had breakfast, oatmeal and a banana'), ['breakfast', 'oatmeal, a banana']);
  assert.deepStrictEqual(r('we had dinner of tinola'), ['dinner', 'tinola']);
  assert.deepStrictEqual(r('For breakfast we had oatmeal'), ['breakfast', 'oatmeal']);
  assert.strictEqual(parse('we had lunch').actions.length, 0, 'no food named: nothing to log');
});

test('two things in one breath: "we ate X and we have Y" -> a food log line and fridge items', () => {
  const r = parse('we ate rice and egg for lunch and we have 2 bags of spinach');
  assert.deepStrictEqual(r.actions.map((a) => a.kind), ['ate', 'have']);
  assert.strictEqual(r.actions[0].text, 'rice, egg');
  assert.deepStrictEqual(r.actions[1].items.map((i) => i.name), ['spinach']);
});

test('what it cannot place goes to the chat, not a guess: questions, cooked leftovers, "we ran out of it"', () => {
  for (const t of ['what should I make tonight', 'we have 2 servings of adobo left', 'we have some leftover tinola', 'we ran out of it', 'hmm', '']) {
    const r = parse(t);
    assert.strictEqual(r.actions.length, 0, t);
    assert.strictEqual(r.ok, false, t);
  }
  // 799: servings left with no dish named, right after eating one dish at lunch or dinner: that dish (cooked food)
  const r = parse('we ate pancit for lunch and we have 2 servings left');
  assert.deepStrictEqual(r.actions.map((a) => a.kind), ['ate', 'cooked']);
  assert.deepStrictEqual([r.actions[1].key, r.actions[1].title, r.actions[1].servings, r.actions[1].isNew], ['2026-12-12|lunch', 'Pancit', 2, true]);
  assert.deepStrictEqual(r.unplaced, []);
  // two dishes, or a breakfast: which dish isn't sure: the chat, with the dish said when there was one; a side (rice) doesn't count (804)
  assert.deepStrictEqual(parse("we had adobo and pancit for dinner and there's 2 servings left").unplaced, ["there's 2 servings left"]);
  const side = parse("we had rice and adobo for dinner and there's 2 servings left");
  assert.deepStrictEqual([side.unplaced, side.actions.map((a) => a.kind + ':' + (a.title || a.text))], [[], ['ate:rice, adobo', 'cooked:Adobo']]);
  assert.deepStrictEqual(parse("we had sinigang for breakfast and there's 3 servings left").unplaced, ["there's 3 servings left (the sinigang)"]);
});

test('an unknown food is kept as said and marked unknown (the log keeps it; nutrition can be asked later)', () => {
  const a = parse('we ate pierogi').actions[0];
  assert.deepStrictEqual(a.foods.map((f) => [f.text, f.known]), [['pierogi', false]]);
});

test('749: spellings speech gives for Filipino foods are in the food list (pansit, mungo, longanisa, camote, talong, pechay, moringa, galunggong, daikon)', () => {
  const N = K.nutri;
  for (const w of ['pansit', 'pansit canton', 'mungo', 'longanisa', 'camote', 'talong', 'pechay', 'moringa', 'galunggong', 'daikon radish', 'labanos']) {
    assert.ok(N.estimateEntry({ who: 'me', text: w }).matched, w);
  }
  assert.ok(parse('we ate pansit and galunggong').actions[0].foods.every((f) => f.known));
  // longest name first: the eggplant omelette stays itself, not "talong" alone
  assert.ok(/Tortang talong/.test(N.estimateEntry({ who: 'me', text: 'tortang talong' }).summary));
});

test('apply: one food log entry per eater ({child} "Most of it"), fridge items with their dates; undo takes it all back', () => {
  const s = K.defaults();
  const r = parse('we just ate half a pear dipped in yogurt and we have 2 bags of spinach and a daikon radish that needs to be used up soon');
  assert.deepStrictEqual(r.actions.map((a) => a.kind), ['ate', 'have']);
  const done = V.apply(s, r, AFTERNOON);
  assert.strictEqual(s.logs.length, 2);
  const me = s.logs.find((x) => x.who === 'me'), ch = s.logs.find((x) => x.who === 'child');
  assert.deepStrictEqual([me.text, me.meal, me.date, me.portion], ['half a pear, 2 tbsp yogurt', 'snack', '2026-12-12', 'Regular']);
  assert.deepStrictEqual([ch.offered, ch.ate, ch.meal], ['half a pear, 2 tbsp yogurt', 'Most of it', 'snack']);
  const est = K.nutri.estimateEntry(me);
  assert.ok(est.matched && est.nutri.kcal > 40 && est.nutri.kcal < 120, JSON.stringify(est)); // half a pear + a dip, not a bowl
  const sp = s.pantry.find((x) => x.name === 'spinach'), dr = s.pantry.find((x) => x.name === 'daikon radish');
  assert.deepStrictEqual([sp.qty, sp.unit, sp.status], [2, 'bag', 'plenty']);
  assert.strictEqual(sp.expires, '2026-12-16'); // spinach keeps its usual 4 days
  assert.strictEqual(dr.expires, '2026-12-14'); // use soon: 2 days
  assert.ok(K.expiringSoon(s, AFTERNOON, 2).some((x) => x.item.name === 'daikon radish'));
  assert.strictEqual(V.undo(s, done), true);
  assert.deepStrictEqual([s.logs.length, s.pantry.length], [0, 0]);
  assert.strictEqual(V.undo(s, done), false);
});

test('apply over an item already in the fridge updates it; undo puts the old one back exactly', () => {
  const s = K.defaults();
  const old = K.addPantryItem(s, { name: 'Spinach', qty: 1, unit: 'bag', cat: 'produce', status: 'low', expiresInDays: 1 }, at(9));
  const snap = JSON.parse(JSON.stringify(s.pantry));
  const done = V.apply(s, parse('we have 2 bags of spinach'), AFTERNOON);
  assert.strictEqual(s.pantry.length, 1);
  assert.deepStrictEqual([s.pantry[0].id, s.pantry[0].qty, s.pantry[0].status], [old.id, 2, 'plenty']);
  V.undo(s, done);
  assert.deepStrictEqual(s.pantry, snap);
});

test('the edited card is what gets written: a changed meal, who and text', () => {
  const s = K.defaults();
  const r = parse('we ate rice and egg');
  r.actions[0].meal = 'lunch'; r.actions[0].who = ['child']; r.actions[0].text = 'rice, 1 egg';
  V.apply(s, r, AFTERNOON);
  assert.deepStrictEqual(s.logs.map((x) => [x.who, x.meal, x.offered]), [['child', 'lunch', 'rice, 1 egg']]);
  const s2 = K.defaults();
  r.actions[0].text = '   ';
  V.apply(s2, r, AFTERNOON);
  assert.strictEqual(s2.logs.length, 0);
});

test('saved through validate (a restore) unchanged', () => {
  const s = K.defaults();
  V.apply(s, parse('we just ate half a pear dipped in yogurt and we have a daikon radish that needs using up'), AFTERNOON);
  const v = K.validate(JSON.parse(JSON.stringify(s)));
  assert.deepStrictEqual(v.logs.map((x) => x.id), s.logs.map((x) => x.id));
  assert.deepStrictEqual(v.pantry.map((x) => [x.name, x.expires]), s.pantry.map((x) => [x.name, x.expires]));
});

test('746: "we ate the leftover tinola" / "had some of the adobo" with that dish in the fridge: the card offers a serving of it; apply takes one, undo puts it back', () => {
  const s = K.defaults();
  P.setCooked(s, '2026-12-11', 'dinner', 'Chicken tinola', 3, at(19));
  P.setCooked(s, '2026-12-10', 'dinner', 'Pork adobo', 2, at(19));
  const cooked = P.cookedList(s, AFTERNOON);
  let r = parse('we ate the leftover tinola', { cooked });
  assert.strictEqual(r.actions.length, 1);
  assert.deepStrictEqual([r.actions[0].cooked.key, r.actions[0].cooked.servings, r.actions[0].takeCooked], ['2026-12-11|dinner', 3, true]);
  r = parse('I had some of the adobo for lunch', { cooked });
  assert.deepStrictEqual([r.actions[0].cooked.title, r.actions[0].who, r.actions[0].meal], ['Pork adobo', ['me'], 'lunch']);
  r = parse('she ate rice and the rest of the chicken tinola', { cooked });
  assert.strictEqual(r.actions[0].cooked.title, 'Chicken tinola');
  // a dish not in the fridge, or a food that only shares a word, is just the food log
  for (const t of ['we ate sinigang', 'we ate chicken nuggets', 'we ate an apple']) assert.strictEqual(parse(t, { cooked }).actions[0].cooked, undefined, t);
  assert.strictEqual(parse('we ate the leftover tinola').actions[0].cooked, undefined, 'no cooked list given');
  // a staple alone only when he points at it ("the chicken"), any dish word ("tinola") always
  P.setCooked(s, '2026-12-11', 'lunch', 'Garlic fried rice', 2, at(12));
  const c2 = P.cookedList(s, AFTERNOON);
  assert.strictEqual(parse('we ate rice and egg', { cooked: c2 }).actions[0].cooked, undefined);
  assert.strictEqual(parse('we ate the fried rice', { cooked: c2 }).actions[0].cooked.title, 'Garlic fried rice');
  assert.strictEqual(parse('I had tinola', { cooked: c2 }).actions[0].cooked.title, 'Chicken tinola');
  assert.strictEqual(parse('we ate the leftover chicken', { cooked: c2 }).actions[0].cooked.title, 'Chicken tinola');
  P.dropCooked(s, '2026-12-11|lunch');
  // the newest of two matching dishes
  P.setCooked(s, '2026-12-12', 'lunch', 'Tinola', 4, at(13));
  assert.strictEqual(parse('we had tinola', { cooked: P.cookedList(s, AFTERNOON) }).actions[0].cooked.key, '2026-12-12|lunch');
  // apply: the food log for both and one serving out of the fridge; undo: logs gone, servings back
  r = parse('we ate the leftover tinola', { cooked });
  assert.deepStrictEqual(V.describe(r, { child: '{child}' }), ['Food log (you and {child}, snack): leftover tinola', 'Cooked food: 1 serving of Chicken tinola taken from the fridge']);
  const done = V.apply(s, r, AFTERNOON);
  const tin = () => P.get(s).cooked.find((c) => c.key === '2026-12-11|dinner').servings;
  assert.deepStrictEqual([s.logs.length, tin()], [2, 2]);
  assert.strictEqual(V.undo(s, done), true);
  assert.deepStrictEqual([s.logs.length, tin()], [0, 3]);
  // unticked on the card: the food log only
  r.actions[0].takeCooked = false;
  V.apply(s, r, AFTERNOON);
  assert.deepStrictEqual([s.logs.length, tin()], [2, 3]);
  // nobody ticked: nothing logged, nothing taken
  const s2 = K.defaults(); P.setCooked(s2, '2026-12-11', 'dinner', 'Chicken tinola', 1, at(19));
  const r2 = parse('we ate the leftover tinola', { cooked: P.cookedList(s2, AFTERNOON) }); r2.actions[0].who = [];
  V.apply(s2, r2, AFTERNOON);
  assert.strictEqual(P.get(s2).cooked[0].servings, 1);
  // the last serving: 0 left, gone from the fridge list
  r2.actions[0].who = ['me'];
  const d2 = V.apply(s2, r2, AFTERNOON);
  assert.deepStrictEqual([P.get(s2).cooked[0].servings, P.cookedList(s2, AFTERNOON).length], [0, 0]);
  V.undo(s2, d2);
  assert.strictEqual(P.cookedList(s2, AFTERNOON).length, 1);
});

test('791: "we had the adobo" when dinner is "From the freezer: Pork adobo": apply takes it off the Frozen shelf; undo puts it back', () => {
  const EVE = at(18, 40);
  const s = K.defaults(); K.ensureWeekPlan(s, EVE);
  s.plan.days['2026-12-12'].dinner = { recipeId: null, title: 'From the freezer: Pork adobo', status: 'planned', note: '' };
  const it = K.addPantryItem(s, { name: 'Pork adobo (cooked)', qty: 2, unit: 'serving', cat: 'frozen', expiresInDays: 90 }, at(9));
  it.frozenOn = '2026-12-01';
  const r = V.parse('we had the pork adobo', { now: EVE, planned: [{ meal: 'dinner', title: 'From the freezer: Pork adobo' }] });
  assert.deepStrictEqual([r.actions[0].made && r.actions[0].made.meal, r.actions[0].markMade], ['dinner', true]);
  const done = V.apply(s, r, EVE);
  assert.strictEqual(s.plan.days['2026-12-12'].dinner.status, 'made');
  assert.strictEqual(s.pantry.some((x) => /adobo/i.test(x.name)), false, 'off the shelf');
  P.setCooked(s, '2026-12-12', 'dinner', s.plan.days['2026-12-12'].dinner.title, 1, EVE); // "Any left over?" 1
  assert.strictEqual(P.get(s).cooked[0].title, 'Pork adobo');
  assert.strictEqual(V.undo(s, done), true);
  const back = s.pantry.find((x) => x.name === 'Pork adobo (cooked)');
  assert.ok(back && back.qty === 2 && back.frozenOn === '2026-12-01' && back.cat === 'frozen', JSON.stringify(s.pantry));
  assert.deepStrictEqual([s.plan.days['2026-12-12'].dinner.status, s.plan.days['2026-12-12'].dinner.thawed, P.get(s).cooked.length], ['planned', undefined, 0]);
});
test('769: "for tomorrow\'s lunch we\'ll have the adobo" / "make tinola tomorrow" / "let\'s cook sinigang tonight" plan that meal; apply sets the slot; undo puts it back', () => {
  const NOONISH = at(11, 0); // Saturday 12 Dec; the plan week ends Sunday 13
  const s = K.defaults(); K.ensureWeekPlan(s, NOONISH);
  const sun0 = JSON.parse(JSON.stringify(s.plan.days['2026-12-13']));
  const ctx = () => ({ now: NOONISH, plan: s.plan.days, frozen: ['Beef stew'] });
  let r = V.parse("for tomorrow's lunch we'll have the adobo", ctx());
  assert.deepStrictEqual(r.actions.map((a) => [a.kind, a.date, a.meal, a.recipeId]), [['plan', '2026-12-13', 'lunch', 'adobo']]);
  assert.deepStrictEqual(r.actions[0].days.map((d) => d.label), ['Today', 'Tomorrow']);
  assert.strictEqual(r.actions[0].prev, sun0.lunch.title);
  assert.deepStrictEqual(V.describe(r), ['Tomorrow’s lunch: Chicken adobo (adobong manok) (instead of ' + sun0.lunch.title + ')']);
  for (const [t, want] of [
    ['make tinola tomorrow', ['2026-12-13', 'dinner', 'tinola']],
    ["let's cook sinigang tonight", ['2026-12-12', 'dinner', 'sinigang']],
    ['tomorrow we\'re having pancit for lunch', ['2026-12-13', 'lunch', 'pancit']],
    ['I\'m going to make chicken soup for dinner on Sunday', ['2026-12-13', 'dinner', null]],
    ['we\'ll have the beef stew from the freezer tomorrow night', ['2026-12-13', 'dinner', null]],
    ['Hey Google, we will have salmon for lunch', ['2026-12-12', 'lunch', null]]
  ]) {
    const a = V.parse(t, ctx()).actions[0];
    assert.deepStrictEqual(a && [a.kind, a.date, a.meal, a.recipeId], ['plan'].concat(want), t);
  }
  assert.strictEqual(V.parse("we'll have the beef stew from the freezer tomorrow night", ctx()).actions[0].title, 'From the freezer: Beef stew');
  assert.strictEqual(V.parse('we will have chicken soup for dinner tomorrow', ctx()).actions[0].title, 'Chicken soup', 'his words, not a chicken recipe');
  // after 3 pm "for lunch" is tomorrow's
  assert.strictEqual(V.parse("let's have pancit for lunch", { now: at(16), plan: s.plan.days }).actions[0].date, '2026-12-13');
  // not a dish to plan: past, chores, eating out (797: that's Out / party), next week (no plan yet), today's dinner already made, no dish
  s.plan.days['2026-12-12'].dinner.status = 'made';
  for (const t of ['we had tinola for dinner', "we'll have to use the spinach by tomorrow", "we'll eat out tomorrow", 'make tinola on Monday', "let's cook sinigang tonight", "let's make something for dinner", "we're going to go shopping tomorrow"]) {
    assert.ok(!V.parse(t, ctx()).actions.some((a) => a.kind === 'plan' && a.status !== 'out'), t);
  }
  s.plan.days['2026-12-12'].dinner.status = 'planned';
  // apply / undo
  const done = V.apply(s, r, NOONISH);
  assert.deepStrictEqual([s.plan.days['2026-12-13'].lunch.recipeId, s.plan.days['2026-12-13'].lunch.status], ['adobo', 'planned']);
  const r2 = V.parse('we will have chicken soup for dinner tomorrow', ctx());
  const done2 = V.apply(s, r2, NOONISH);
  assert.deepStrictEqual([s.plan.days['2026-12-13'].dinner.title, s.plan.days['2026-12-13'].dinner.recipeId], ['Chicken soup', null]);
  assert.strictEqual(K.validate(JSON.parse(JSON.stringify(s))).plan.days['2026-12-13'].dinner.title, 'Chicken soup', 'kept on save');
  V.undo(s, done2); V.undo(s, done);
  assert.deepStrictEqual(s.plan.days['2026-12-13'].lunch, sun0.lunch);
  assert.deepStrictEqual(s.plan.days['2026-12-13'].dinner, sun0.dinner);
});
test('769: planning over a Leftovers meal gives its fridge serving back; undo takes it again', () => {
  const NOONISH = at(11, 0);
  const s = K.defaults(); K.ensureWeekPlan(s, NOONISH);
  K.markSlot(s, '2026-12-12', 'dinner', 'made', undefined, NOONISH);
  P.setCooked(s, '2026-12-12', 'dinner', s.plan.days['2026-12-12'].dinner.title, 3, NOONISH);
  const l = K.markSlot(s, '2026-12-13', 'lunch', 'leftovers', undefined, NOONISH);
  assert.ok(l && l.cookedTaken, 'took a serving');
  assert.strictEqual(P.get(s).cooked[0].servings, 2);
  const r = V.parse("for tomorrow's lunch we'll have the adobo", { now: NOONISH, plan: s.plan.days });
  const done = V.apply(s, r, NOONISH);
  assert.strictEqual(P.get(s).cooked[0].servings, 3, 'serving back');
  assert.strictEqual(s.plan.days['2026-12-13'].lunch.recipeId, 'adobo');
  V.undo(s, done);
  assert.deepStrictEqual([s.plan.days['2026-12-13'].lunch.status, s.plan.days['2026-12-13'].lunch.cookedTaken, P.get(s).cooked[0].servings], ['leftovers', true, 2]);
});
test('795: "we\'ll have the leftover adobo for lunch tomorrow" plans a Leftovers meal of the cooked adobo (takes a serving); undo gives it back', () => {
  const NOONISH = at(11, 0);
  const s = K.defaults(); K.ensureWeekPlan(s, NOONISH);
  s.plan.days['2026-12-11'].dinner = { recipeId: 'adobo', title: 'Chicken adobo (adobong manok)', status: 'made', note: '', marked: true };
  P.setCooked(s, '2026-12-11', 'dinner', 'Chicken adobo (adobong manok)', 2, NOONISH);
  const lunch0 = JSON.parse(JSON.stringify(s.plan.days['2026-12-13'].lunch));
  const ctx = { now: NOONISH, plan: s.plan.days, cooked: P.cookedList(s, NOONISH) };
  const r = V.parse("we'll have the leftover adobo for lunch tomorrow", ctx);
  const a = r.actions[0];
  assert.deepStrictEqual([a.kind, a.date, a.meal, a.title, a.leftover.key], ['plan', '2026-12-13', 'lunch', 'Leftovers: Chicken adobo (adobong manok)', '2026-12-11|dinner']);
  assert.strictEqual(V.parse('we will have adobo leftovers for lunch tomorrow', ctx).actions[0].leftover.key, '2026-12-11|dinner');
  // nothing cooked of it: his words
  assert.strictEqual(V.parse("we'll have the leftover tinola tomorrow", ctx).actions[0].leftover, undefined);
  const done = V.apply(s, r, NOONISH);
  const l = s.plan.days['2026-12-13'].lunch;
  assert.deepStrictEqual([l.status, l.from, l.cookedTaken, l.recipeId, l.was.title], ['leftovers', '2026-12-11|dinner', true, 'adobo', lunch0.title]);
  assert.strictEqual(P.get(s).cooked[0].servings, 1, 'one serving taken');
  assert.strictEqual(P.cookedList(s, NOONISH)[0].saved.length, 1, 'shown as saved for Sunday lunch');
  // survives a save/load
  assert.strictEqual(K.validate(JSON.parse(JSON.stringify(s))).plan.days['2026-12-13'].lunch.from, '2026-12-11|dinner');
  V.undo(s, done);
  assert.deepStrictEqual(s.plan.days['2026-12-13'].lunch, lunch0);
  assert.strictEqual(P.get(s).cooked[0].servings, 2, 'serving back');
  // edited on the card to his own words: a plain meal, nothing taken
  const r2 = JSON.parse(JSON.stringify(r)); r2.actions[0].title = 'Adobo fried rice'; r2.actions[0].recipeId = null; delete r2.actions[0].leftover;
  V.apply(s, r2, NOONISH);
  assert.deepStrictEqual([s.plan.days['2026-12-13'].lunch.status, s.plan.days['2026-12-13'].lunch.title, P.get(s).cooked[0].servings], ['planned', 'Adobo fried rice', 2]);
});
test('764: recent sentences: newest first, 8 at most, a repeat moves to the top, Undo takes its one off; validate keeps them clean', () => {
  const s = K.defaults();
  for (let i = 0; i < 10; i++) V.addRecent(s, 'we ate apple ' + i, ['Food log (you, snack): apple ' + i], new Date(2026, 11, 12, 9, i));
  assert.deepStrictEqual(s.sayRecent.map((x) => x.text), [9, 8, 7, 6, 5, 4, 3, 2].map((i) => 'we ate apple ' + i));
  const at = V.addRecent(s, '  We ate   apple 4 ', ['x'], new Date(2026, 11, 12, 10));
  assert.strictEqual(s.sayRecent[0].text, 'We ate apple 4');
  assert.strictEqual(s.sayRecent.filter((x) => /apple 4$/i.test(x.text)).length, 1, 'no copy');
  assert.strictEqual(V.dropRecent(s, at), true);
  assert.strictEqual(s.sayRecent[0].text, 'we ate apple 9');
  assert.strictEqual(V.addRecent(s, '   ', [], new Date()), null);
  const v = K.validate({ sayRecent: [{ text: 'ok', at: '2026-12-12T13:00:00.000Z', did: ['a', 3, '', 'b'] }, { text: '', at: '2026-12-12T13:00:00.000Z' }, { text: 'bad date', at: 'nope' }, null, 'x'] });
  assert.deepStrictEqual(v.sayRecent, [{ text: 'ok', at: '2026-12-12T13:00:00.000Z', did: ['a', 'b'] }]);
  assert.strictEqual(K.validate({}).sayRecent, undefined);
});
test('748: "we had the tinola" when tinola is today\'s planned dinner: Mark dinner made (ticked), the log line goes under dinner; apply marks it made and takes the recipe out of the fridge; undo puts both back', () => {
  const EVE = at(18, 40);
  const s = K.defaults(); K.ensureWeekPlan(s, EVE);
  s.plan.days['2026-12-12'].dinner = { recipeId: 'tinola', title: 'Tinolang manok (chicken & ginger soup)', status: 'planned', note: '' };
  K.addPantryItem(s, { name: 'Chicken thighs', qty: 1, unit: 'kg', cat: 'meat', status: 'plenty' }, at(9));
  const planned = [{ meal: 'lunch', title: 'Ginisang monggo (mung bean stew)' }, { meal: 'dinner', title: 'Tinolang manok (chicken & ginger soup)' }];
  let r = V.parse('we had the tinola', { now: EVE, planned });
  assert.deepStrictEqual([r.actions[0].made, r.actions[0].markMade, r.actions[0].meal], [{ meal: 'dinner', title: 'Tinolang manok (chicken & ginger soup)' }, true, 'dinner']);
  // at 3:20 pm (a snack by the clock) the line still goes under dinner; a named meal stays as he said it
  assert.strictEqual(parse('we ate tinola', { planned }).actions[0].meal, 'dinner');
  const named = parse('we had tinola as a snack', { planned }).actions[0];
  assert.deepStrictEqual([named.meal, named.made.meal], ['snack', 'dinner']);
  // lunch by name: the monggo
  assert.strictEqual(parse('we had the monggo for lunch', { planned }).actions[0].made.meal, 'lunch');
  // not today, leftovers, other food, or no plan: no offer
  for (const [t, ctx] of [['we had tinola yesterday', { planned }], ['we ate the leftover tinola', { planned }], ['we ate an apple', { planned }], ['we had the tinola', {}]]) {
    assert.strictEqual(V.parse(t, Object.assign({ now: EVE }, ctx)).actions[0].made, undefined, t);
  }
  // also cooked tinola in the fridge and he didn't say leftover: made fresh is ticked, the fridge serving offered unticked
  const both = V.parse('we had the tinola', { now: EVE, planned, cooked: [{ key: '2026-12-11|dinner', title: 'Tinola', servings: 2, made: '2026-12-11' }] }).actions[0];
  assert.deepStrictEqual([both.markMade, both.takeCooked], [true, false]);
  // apply: logs with the recipe (so Today's "Log it" sees it), dinner made, chicken taken from the fridge
  assert.deepStrictEqual(V.describe(r, { child: '{child}' }), ['Food log (you and {child}, dinner): the tinola'.replace('the tinola', r.actions[0].text), 'Today’s dinner: Tinolang manok (chicken & ginger soup) marked made']);
  const pantry0 = JSON.parse(JSON.stringify(s.pantry)), dinner0 = JSON.parse(JSON.stringify(s.plan.days['2026-12-12'].dinner));
  const done = V.apply(s, r, EVE);
  assert.strictEqual(s.plan.days['2026-12-12'].dinner.status, 'made');
  assert.ok(K.slotLogged(s, '2026-12-12', 'dinner'), 'Today shows it logged');
  assert.notDeepStrictEqual(s.pantry, pantry0, 'the recipe came out of the fridge');
  assert.ok(done.made[0].updated.length >= 1);
  P.setCooked(s, '2026-12-12', 'dinner', 'Tinolang manok', 2, EVE); // he answered "Any left over?"
  assert.strictEqual(V.undo(s, done), true);
  assert.deepStrictEqual([s.plan.days['2026-12-12'].dinner, s.pantry, s.logs.length, P.get(s).cooked.length], [dinner0, pantry0, 0, 0]);
  // unticked: the food log only
  r.actions[0].markMade = false;
  V.apply(s, r, EVE);
  assert.deepStrictEqual([s.plan.days['2026-12-12'].dinner.status, s.logs.length], ['planned', 2]);
  // nobody ticked: not made either
  const s3 = K.defaults(); K.ensureWeekPlan(s3, EVE); s3.plan.days['2026-12-12'].dinner = Object.assign({}, dinner0);
  const r3 = V.parse('we had the tinola', { now: EVE, planned }); r3.actions[0].who = [];
  V.apply(s3, r3, EVE);
  assert.strictEqual(s3.plan.days['2026-12-12'].dinner.status, 'planned');
});

test('747: "we\'re out of milk" / "we ran out of eggs": fridge items set to Out (or Low for "running out of") and onto the shopping list; buying ticks it, unticking puts it back; undo restores', () => {
  const said = {
    "we're out of milk": [['milk']], 'we ran out of eggs': [['eggs']], "we're all out of rice and soy sauce": [['rice', 'soy sauce']],
    "I've run out of oil": [['oil']], 'no more bread': [['bread']], 'we used up all the eggs': [['eggs']], 'there is no more milk': [['milk']] };
  for (const [t, want] of Object.entries(said)) {
    const r = parse(t);
    assert.deepStrictEqual([r.unplaced, r.actions.map((a) => [a.kind, a.items.map((i) => i.name)])], [[], [['out', want[0]]]], t);
  }
  assert.deepStrictEqual(parse("we ate an apple and we're out of milk").actions.map((a) => a.kind), ['ate', 'out']);
  assert.deepStrictEqual(parse('we have spinach but we ran out of eggs').actions.map((a) => a.kind), ['have', 'out']);
  const low = parse("we're running out of milk").actions[0];
  assert.deepStrictEqual([low.kind, low.low, low.items[0].name], ['out', true, 'milk']);
  assert.deepStrictEqual(V.describe(parse("we're out of milk and eggs")), ['Out of: milk, eggs (on the shopping list)']);

  const s = K.defaults();
  const eggs = K.addPantryItem(s, { name: 'Eggs', qty: 12, unit: '', cat: 'dairy', status: 'plenty' }, at(9));
  const snap = JSON.parse(JSON.stringify(s.pantry));
  const done = V.apply(s, parse("we're out of milk and we ran out of eggs"), AFTERNOON);
  const milk = s.pantry.find((x) => x.name === 'milk');
  assert.deepStrictEqual([milk.status, milk.rebuy, milk.cat, eggs.status, eggs.qty, eggs.rebuy], ['out', true, 'dairy', 'out', 0, true]);
  let list = K.shoppingList(s, AFTERNOON);
  const line = (n) => list.find((x) => K.sameFood(x.name, n));
  assert.ok(line('milk') && line('milk').onlyOut && !line('milk').bought, 'milk is on the list though no recipe needs it');
  assert.ok(line('eggs'), 'eggs too');
  assert.ok(/- milk \(ran out\)/.test(K.shoppingListText(list)));
  // bought: back to plenty, still on the list ticked (so the tick can be undone); untick: Out and to buy again
  assert.strictEqual(K.toggleBought(s, line('milk'), AFTERNOON), true);
  list = K.shoppingList(s, AFTERNOON);
  assert.deepStrictEqual([line('milk').bought, s.pantry.find((x) => x.name === 'milk').status, !!s.pantry.find((x) => x.name === 'milk').rebuy], [true, 'plenty', false]);
  assert.strictEqual(K.toggleBought(s, line('milk'), AFTERNOON), false);
  list = K.shoppingList(s, AFTERNOON);
  assert.deepStrictEqual([line('milk').bought, s.pantry.find((x) => x.name === 'milk').status], [false, 'out']);
  // kept through a restore
  assert.ok(K.validate(JSON.parse(JSON.stringify(s))).pantry.find((x) => x.name === 'milk').rebuy);
  // "we have milk" (Tell Cooking or the fridge form) takes it off the list
  V.apply(s, parse('we have milk'), AFTERNOON);
  list = K.shoppingList(s, AFTERNOON);
  assert.strictEqual(line('milk'), undefined);
  // undo of the first sentence: eggs back exactly, the new milk row gone
  const s2 = K.defaults(); K.addPantryItem(s2, { name: 'Eggs', qty: 12, unit: '', cat: 'dairy', status: 'plenty' }, at(9));
  const snap2 = JSON.parse(JSON.stringify(s2.pantry));
  const d2 = V.apply(s2, parse("we're out of milk and we ran out of eggs"), AFTERNOON);
  assert.strictEqual(V.undo(s2, d2), true);
  assert.deepStrictEqual(s2.pantry.map((x) => [x.name, x.status, x.qty, !!x.rebuy]), snap2.map((x) => [x.name, x.status, x.qty, false]));
  assert.strictEqual(K.shoppingList(s2, AFTERNOON).find((x) => /milk/i.test(x.name)), undefined);
  // running low: Low, on the list as running low
  const s3 = K.defaults();
  V.apply(s3, parse("we're running low on rice"), AFTERNOON);
  const r3 = K.shoppingList(s3, AFTERNOON).find((x) => x.name === 'rice');
  assert.deepStrictEqual([s3.pantry[0].status, r3 && r3.haveStatus], ['low', 'low']);
  void snap; void done;
});

test('751: speech spellings name the planned dish: "mungo" / "munggo" -> Ginisang monggo, "pansit" -> Pancit canton', () => {
  const planned = [{ meal: 'lunch', title: 'Ginisang monggo (mung bean stew)' }, { meal: 'dinner', title: 'Pancit canton with vegetables' }];
  assert.strictEqual(parse('we had mungo for lunch', { planned }).actions[0].made.meal, 'lunch');
  assert.strictEqual(parse('we had munggo', { planned }).actions[0].made.meal, 'lunch');
  assert.strictEqual(parse('we ate the pansit', { planned }).actions[0].made.meal, 'dinner');
  assert.strictEqual(parse('we ate rice', { planned }).actions[0].made, undefined);
});

test('752: "we ate the last of the adobo" / "finished the tinola": all of it off the fridge list; a Leftovers meal ahead that was to eat it goes back to its plan; undo puts both back', () => {
  const s = K.defaults(); K.ensureWeekPlan(s, AFTERNOON);
  P.setCooked(s, '2026-12-11', 'dinner', 'Pork adobo', 3, at(19));
  const days0 = JSON.parse(JSON.stringify(s.plan.days));
  // tomorrow's dinner was to be leftovers of it
  const tmr = '2026-12-13';
  s.plan.days[tmr].dinner = { recipeId: 'adobo', title: 'Pork adobo', status: 'leftovers', note: '', from: '2026-12-11|dinner', cookedTaken: true,
    was: { recipeId: s.plan.days[tmr].dinner.recipeId, title: s.plan.days[tmr].dinner.title } };
  const plan1 = JSON.parse(JSON.stringify(s.plan.days));
  const cooked = P.cookedList(s, AFTERNOON);
  for (const t of ['we ate the last of the adobo', 'we finished the adobo', 'I had the rest of the adobo']) {
    const a = parse(t, { cooked }).actions[0];
    assert.deepStrictEqual([a.cooked.title, a.cookedAll, a.takeCooked], ['Pork adobo', true, true], t);
  }
  assert.strictEqual(parse('we had some of the adobo', { cooked }).actions[0].cookedAll, undefined);
  const r = parse('we ate the last of the adobo', { cooked });
  assert.deepStrictEqual(V.describe(r, { child: '{child}' })[1], 'Cooked food: Pork adobo all eaten, off the fridge list');
  const done = V.apply(s, r, AFTERNOON);
  assert.deepStrictEqual([P.get(s).cooked[0].servings, P.cookedList(s, AFTERNOON).length], [0, 0]);
  assert.strictEqual(s.plan.days[tmr].dinner.status, 'planned', 'tomorrow cooks again');
  assert.strictEqual(s.plan.days[tmr].dinner.recipeId, days0[tmr].dinner.recipeId);
  V.undo(s, done);
  assert.deepStrictEqual([P.get(s).cooked[0].servings, s.plan.days, s.logs.length], [3, plan1, 0]);
});

test('754: setRebuy puts an Out/Low item on the shopping list or takes it off; Plenty (status chip) clears it; a Plenty item cannot be added', () => {
  const s = K.defaults();
  const oil = K.addPantryItem(s, { name: 'oil', cat: 'pantry', status: 'out', expires: null }, AFTERNOON);
  const has = () => K.shoppingList(s, AFTERNOON).some((x) => x.name === 'oil');
  assert.strictEqual(has(), false);
  assert.ok(K.setRebuy(s, oil.id, true, AFTERNOON));
  assert.strictEqual(has(), true);
  assert.ok(K.setRebuy(s, oil.id, false, AFTERNOON));
  assert.deepStrictEqual([oil.rebuy, has()], [undefined, false]);
  K.setRebuy(s, oil.id, true, AFTERNOON);
  K.updatePantryStatus(s, oil.id, 'low', AFTERNOON);
  assert.deepStrictEqual([oil.rebuy, has()], [true, true]);
  K.updatePantryStatus(s, oil.id, 'plenty', AFTERNOON);
  assert.deepStrictEqual([oil.rebuy, has()], [undefined, false]);
  assert.strictEqual(K.setRebuy(s, oil.id, true, AFTERNOON), null);
  assert.strictEqual(K.setRebuy(s, 'nope', true, AFTERNOON), null);
});

test('757: "we bought milk and 2 bags of spinach": lines on this week\'s shopping list are ticked bought (his amount goes in the fridge); others are a plain fridge add; undo unticks', () => {
  const s = K.defaults(); K.ensureWeekPlan(s, AFTERNOON);
  const milk = K.addPantryItem(s, { name: 'milk', cat: 'dairy', status: 'out', expires: null }, at(9)); milk.rebuy = true;
  const list0 = K.shoppingList(s, AFTERNOON);
  const onList = (n) => K.shoppingList(s, AFTERNOON).find((x) => K.sameFood(x.name, n));
  assert.ok(list0.some((x) => x.name === 'spinach'), 'spinach is needed this week');
  const r = parse('we bought milk, 2 bags of spinach and a pineapple');
  assert.strictEqual(r.actions[0].bought, true);
  assert.strictEqual(parse('we have milk').actions[0].bought, undefined);
  const done = V.apply(s, r, AFTERNOON);
  assert.deepStrictEqual(done.bought.map((b) => b.name), ['milk', 'spinach']);
  assert.deepStrictEqual([onList('milk').bought, onList('spinach').bought], [true, true]);
  const sp = s.pantry.find((x) => x.name === 'spinach');
  assert.deepStrictEqual([sp.qty, sp.unit, sp.status], [2, 'bag', 'plenty']);
  assert.ok(s.pantry.some((x) => x.name === 'pineapple'), 'not on the list: a plain fridge add');
  assert.deepStrictEqual([milk.status, milk.rebuy], ['plenty', undefined]);
  assert.strictEqual(V.undo(s, done), true);
  assert.deepStrictEqual([onList('milk').bought, onList('spinach').bought], [false, false]);
  assert.deepStrictEqual([milk.status, milk.rebuy, s.pantry.some((x) => x.name === 'spinach' || x.name === 'pineapple')], ['out', true, false]);
  // "we have milk" (not bought) stays a plain fridge add, as before
  const s2 = K.defaults(); const m2 = K.addPantryItem(s2, { name: 'milk', cat: 'dairy', status: 'out', expires: null }, at(9)); m2.rebuy = true;
  const d2 = V.apply(s2, parse('we have milk'), AFTERNOON);
  assert.deepStrictEqual([d2.bought.length, m2.status], [0, 'plenty']);
});

test('760: two eaters, two foods in one breath: one food log line each ("and", ",", "but", "while")', () => {
  for (const t of ['I had rice and she had a banana', 'I ate rice, she ate a banana', 'I had rice while she had a banana', 'I ate rice but she only had a banana']) {
    const r = parse(t);
    assert.deepStrictEqual([r.unplaced, r.actions.map((a) => [a.who, a.text])], [[], [[['me'], 'rice'], [['child'], 'a banana']]], t);
  }
  // a list after one verb stays one line; a fridge part then an eaten part stay two
  assert.deepStrictEqual(parse('we ate pancit, rice and egg').actions.map((a) => a.text), ['pancit, rice, egg']);
  assert.deepStrictEqual(parse('we have milk, she ate a pear').actions.map((a) => a.kind), ['have', 'ate']);
  // apply: his line and hers
  const s = K.defaults();
  V.apply(s, parse('I ate rice, she ate a banana'), AFTERNOON);
  assert.deepStrictEqual(s.logs.map((x) => [x.who, x.text || x.offered]).sort(), [['child', 'a banana'], ['me', 'rice']]);
});

test('756: "we had leftovers for lunch": the one cooked dish in the fridge (named in the log), or a choice of them, newest first', () => {
  const one = [{ key: '2026-12-11|dinner', title: 'Chicken tinola', servings: 2, made: '2026-12-11' }];
  const two = one.concat([{ key: '2026-12-12|lunch', title: 'Pork adobo', servings: 3, made: '2026-12-12' }]);
  let a = parse('we had leftovers for lunch', { cooked: one }).actions[0];
  assert.deepStrictEqual([a.text, a.meal, a.cooked.key, a.takeCooked, a.cookedChoices], ['leftover Chicken tinola', 'lunch', '2026-12-11|dinner', true, undefined]);
  a = parse('we ate leftovers', { cooked: two }).actions[0];
  assert.deepStrictEqual([a.text, a.cooked.title, a.cookedChoices.map((c) => c.title)], ['leftover Pork adobo', 'Pork adobo', ['Pork adobo', 'Chicken tinola']]);
  assert.strictEqual(parse('we ate leftovers', { cooked: [] }).actions[0].cooked, undefined);
  assert.strictEqual(parse('we ate leftovers').actions[0].text, 'leftovers');
  // the dish picked on the card is the one a serving comes from, and the log names it
  const s = K.defaults();
  P.setCooked(s, '2026-12-11', 'dinner', 'Chicken tinola', 2, at(19));
  P.setCooked(s, '2026-12-12', 'lunch', 'Pork adobo', 3, at(12));
  const r = parse('we ate leftovers', { cooked: P.cookedList(s, AFTERNOON) });
  const el = { querySelector: (sel) => ({ '#ck-say-0-text': { value: r.actions[0].text }, '#ck-say-0-me': { checked: true }, '#ck-say-0-child': { checked: false },
    '#ck-say-0-meal': { value: 'snack' }, '#ck-say-0-cooked': { checked: true }, '#ck-say-0-dish': { value: '2026-12-11|dinner' } })[sel] || null };
  const edited = V.readCard(r, el);
  assert.deepStrictEqual([edited.actions[0].cooked.title, edited.actions[0].text], ['Chicken tinola', 'leftover Chicken tinola']);
  V.apply(s, edited, AFTERNOON);
  assert.deepStrictEqual(P.get(s).cooked.map((c) => [c.title, c.servings]).sort(), [['Chicken tinola', 1], ['Pork adobo', 3]]);
  assert.deepStrictEqual(s.logs.map((x) => x.text), ['leftover Chicken tinola']);
});

test('762: how much {child} ate: "and she ate most of it", "but she barely touched it", "she refused it", "a few bites of rice" -> her log\'s "ate"', () => {
  const EVE = at(18, 20);
  const cases = {
    'we had tinola and she ate most of it': [['me', 'child'], 'tinola', 'Most of it'],
    'we had tinola but she barely touched it': [['me', 'child'], 'tinola', 'A few bites'],
    'I had adobo and she ate all of it': [['me', 'child'], 'adobo', 'All + more'],
    'we ate pancit, she refused it': [['me', 'child'], 'pancit', 'Refused / none'],
    "we ate rice and she wouldn't touch hers": [['me', 'child'], 'rice', 'Refused / none'],
    'she ate a few bites of rice': [['child'], 'rice', 'A few bites'],
    'she had half of her banana': [['child'], 'banana', 'About half'],
    'we just ate half a pear dipped in yogurt': [['me', 'child'], 'half a pear, 2 tbsp yogurt', undefined] };
  for (const [t, want] of Object.entries(cases)) {
    const r = V.parse(t, { now: EVE });
    assert.deepStrictEqual([r.unplaced, r.actions.length, r.actions[0].who, r.actions[0].text, r.actions[0].ate], [[], 1, want[0], want[1], want[2]], t);
  }
  // nothing said before "she ate everything": which food is not known -> the chat
  assert.deepStrictEqual(V.parse('she ate everything', { now: EVE }).unplaced, ['she ate everything']);
  // apply: her line has it; his doesn't change
  const s = K.defaults();
  V.apply(s, V.parse('we had tinola but she barely touched it', { now: EVE }), EVE);
  assert.deepStrictEqual(s.logs.map((x) => [x.who, x.ate || x.portion]).sort(), [['child', 'A few bites'], ['me', 'Regular']]);
  // the card's choice is what's saved
  const r = V.parse('we had tinola', { now: EVE });
  const el = { querySelector: (sel) => ({ '#ck-say-0-text': { value: 'tinola' }, '#ck-say-0-me': { checked: false }, '#ck-say-0-child': { checked: true },
    '#ck-say-0-meal': { value: 'dinner' }, '#ck-say-0-ate': { value: 'About half' } })[sel] || null };
  assert.strictEqual(V.readCard(r, el).actions[0].ate, 'About half');
  assert.ok(/<select id="ck-say-0-ate">/.test(V.sayHtml({ res: r, today: '2026-12-12' })));
});

test('761: text shared from other apps: emoji, links, quotes, bullets and numbered lines, "ate:" parse cleanly', () => {
  const cases = [
    ['🍐 we just ate half a pear dipped in yogurt 😋', 'we just ate half a pear dipped in yogurt', [['ate', 'half a pear, 2 tbsp yogurt']]],
    ['• we have spinach\n• a daikon radish that needs using up soon', 'we have spinach, a daikon radish that needs using up soon', [['have', 'spinach/daikon radish']]],
    ['we have spinach\n• a radish\n2. milk', 'we have spinach, a radish, milk', [['have', 'spinach/radish/milk']]],
    ['1. we ate rice\n2. we have 2 bags of spinach', 'we ate rice, we have 2 bags of spinach', [['ate', 'rice'], ['have', 'spinach']]],
    ['we ate pancit https://example.com/recipe?x=1', 'we ate pancit', [['ate', 'pancit']]],
    ['"we ate adobo"', 'we ate adobo', [['ate', 'adobo']]],
    ['We ate: rice, egg!!!', 'We ate rice, egg!!!', [['ate', 'rice, egg']]],
    ['we just\n ate half a pear', 'we just ate half a pear', [['ate', 'half a pear']]],
    ['we had lunch: rice and adobo', 'we had lunch: rice and adobo', [['ate', 'rice, adobo']]]];
  for (const [said, text, acts] of cases) {
    const r = parse(said);
    assert.deepStrictEqual([r.text, r.unplaced, r.actions.map((a) => [a.kind, a.text || a.items.map((i) => i.name).join('/')])], [text, [], acts], said);
  }
});

test('765: amounts said as words past twelve and mixed: fifteen, thirty two, 1 and a half, a dozen and a half, half a dozen, 2 dozen, three quarters of a cup, ounces', () => {
  const cases = { 'a dozen and a half eggs': [18, '', 'eggs'], 'fifteen eggs': [15, '', 'eggs'], '1 and a half cups of rice': [1.5, 'cup', 'rice'],
    'twenty-one grapes': [21, '', 'grapes'], 'thirty two ounces of yogurt': [32, 'oz', 'yogurt'], 'a half dozen eggs': [6, '', 'eggs'],
    '2 dozen eggs': [24, '', 'eggs'], 'three quarters of a cup of milk': [0.75, 'cup', 'milk'], 'half a pear': [0.5, '', 'pear'], 'a dozen eggs': [12, '', 'eggs'] };
  for (const [t, want] of Object.entries(cases)) {
    const a = V.amountName(t);
    assert.deepStrictEqual([a.qty, a.unit, a.name], want, t);
  }
  assert.deepStrictEqual(V.describe(parse('we bought thirty two ounces of yogurt and fifteen eggs')), ['Fridge: 32 oz of yogurt, 15 eggs']);
});

test('767: "we threw out the spinach" / "the milk went bad": off the fridge list (nothing eaten); a cooked dish thrown out is all gone; undo puts them back', () => {
  const cases = { 'we threw out the spinach': [['gone', 'spinach']], 'the milk went bad': [['gone', 'milk']],
    'I had to throw away the old lettuce and the yogurt': [['gone', 'lettuce/yogurt']], 'the spinach went bad so we threw it out': [['gone', 'spinach']],
    'we had rice and the milk went off': [['ate', 'rice'], ['gone', 'milk']], 'we have milk and the cheese went bad': [['have', 'milk'], ['gone', 'cheese']],
    'the yogurt is moldy': [['gone', 'yogurt']] };
  for (const [t, want] of Object.entries(cases)) {
    const r = parse(t);
    assert.deepStrictEqual([r.unplaced, r.actions.map((a) => [a.kind, a.text || a.items.map((i) => i.name).join('/')])], [[], want], t);
  }
  assert.deepStrictEqual(V.describe(parse('we threw out the spinach and the milk')), ['Thrown out: spinach, milk (off the fridge list)']);
  const s = K.defaults(); K.ensureWeekPlan(s, AFTERNOON);
  K.addPantryItem(s, { name: 'Eggs', qty: 6, cat: 'dairy' }, at(9));
  K.addPantryItem(s, { name: 'Spinach', qty: 1, unit: 'bag', cat: 'produce' }, at(9));
  K.addPantryItem(s, { name: 'Milk', qty: 1, unit: 'L', cat: 'dairy' }, at(9));
  P.setCooked(s, '2026-12-11', 'dinner', 'Pork adobo', 2, at(19));
  const pantry0 = JSON.parse(JSON.stringify(s.pantry));
  const done = V.apply(s, parse('we threw out the spinach and the leftover adobo, and the milk went bad'), AFTERNOON);
  assert.deepStrictEqual([s.pantry.map((x) => x.name), P.cookedList(s, AFTERNOON).length, s.logs.length], [['Eggs'], 0, 0]);
  assert.strictEqual(V.undo(s, done), true);
  assert.deepStrictEqual([s.pantry, P.get(s).cooked[0].servings], [pantry0, 2]);
  // something not in the fridge: nothing to take off, nothing breaks
  const d2 = V.apply(s, parse('we threw out the kale'), AFTERNOON);
  assert.deepStrictEqual([d2.removed.length, s.pantry.length], [0, 3]);
});

test('768: "the bananas are going bad" / "the spinach is about to go off" (no have-verb): use soon; an item in the fridge keeps its amount, only its date comes closer', () => {
  for (const [t, name, soon] of [['the bananas are going bad', 'bananas', 2], ['the spinach is about to go off', 'spinach', 2], ['the bananas need using up today', 'bananas', 0]]) {
    const r = parse(t);
    assert.deepStrictEqual([r.unplaced, r.actions[0].kind, r.actions[0].soonOnly, r.actions[0].items.map((i) => [i.name, i.soon])], [[], 'have', true, [[name, soon]]], t);
  }
  const s = K.defaults();
  const sp = K.addPantryItem(s, { name: 'Spinach', qty: 1, unit: 'bag', cat: 'produce', status: 'low', expiresInDays: 4 }, at(9));
  const mk = K.addPantryItem(s, { name: 'Milk', qty: 1, unit: 'L', cat: 'dairy', expiresInDays: 0 }, at(9));
  const snap = JSON.parse(JSON.stringify(s.pantry));
  const done = V.apply(s, parse('the spinach is about to go off and the milk is going bad'), AFTERNOON);
  assert.deepStrictEqual([sp.qty, sp.unit, sp.status, sp.expires], [1, 'bag', 'low', '2026-12-14']);
  assert.strictEqual(mk.expires, '2026-12-12', 'never later than it was');
  V.apply(s, parse('the mangoes are going bad'), AFTERNOON);
  assert.ok(s.pantry.some((x) => x.name === 'mangoes' && x.expires === '2026-12-14'), 'not in the fridge: added, use soon');
  s.pantry = s.pantry.filter((x) => x.name !== 'mangoes');
  V.undo(s, done);
  assert.deepStrictEqual(s.pantry, snap);
});

test('766: "chicken in the freezer" / "frozen peas": the Frozen shelf, kept 3 months (not 3 days); "in the freezer" after a list goes with the meat and veg, not the milk', () => {
  const items = (t) => parse(t).actions[0].items.map((i) => [i.name, i.cat]);
  assert.deepStrictEqual(items('we have chicken in the freezer'), [['chicken', 'frozen']]);
  assert.deepStrictEqual(items('we bought frozen peas and milk'), [['peas', 'frozen'], ['milk', 'dairy']]);
  assert.deepStrictEqual(items('we have milk, 2 bags of shrimp and some pork in the freezer'), [['milk', 'dairy'], ['shrimp', 'frozen'], ['pork', 'frozen']]);
  assert.deepStrictEqual(items('we have chicken thighs'), [['chicken thighs', 'meat']]);
  const s = K.defaults();
  V.apply(s, parse('we have chicken in the freezer'), AFTERNOON);
  assert.deepStrictEqual([s.pantry[0].cat, s.pantry[0].expires], ['frozen', '2027-03-12']);
});

test('771: the meal or day said once goes with every part: "for breakfast she had oatmeal and I had coffee", "yesterday I ate adobo and she ate rice"', () => {
  const rows = (t, ctx) => parse(t, ctx).actions.map((a) => [a.who, a.text, a.meal, a.date]);
  assert.deepStrictEqual(rows('for breakfast she had oatmeal and I had coffee'), [[['child'], 'oatmeal', 'breakfast', '2026-12-12'], [['me'], 'coffee', 'breakfast', '2026-12-12']]);
  // 826: a dish on an earlier day is dinner (was the clock's meal, a snack at 3:20 pm), and the rice goes with it
  assert.deepStrictEqual(rows('yesterday I ate adobo and she ate rice'), [[['me'], 'adobo', 'dinner', '2026-12-11'], [['child'], 'rice', 'dinner', '2026-12-11']]);
  // each part's own words still win
  assert.deepStrictEqual(rows('I had rice for lunch, she had a banana as a snack').map((r) => r[2]), ['lunch', 'snack']);
  // a meal he named stays, even when the food is today's planned dinner
  const planned = [{ meal: 'dinner', title: 'Tinolang manok' }];
  const a = parse('for lunch she had oatmeal and I had the tinola', { planned }).actions[1];
  assert.deepStrictEqual([a.meal, a.made.meal], ['lunch', 'dinner']);
});

test('772: two meals in one breath -> a line for each: "oatmeal for breakfast and rice for lunch", "this morning we had oatmeal, then for lunch rice and adobo"', () => {
  const rows = (t) => parse(t).actions.map((a) => [a.who, a.text, a.meal]);
  const want = [[['me', 'child'], 'oatmeal', 'breakfast'], [['me', 'child'], 'rice, adobo', 'lunch']];
  assert.deepStrictEqual(rows('this morning we had oatmeal, then for lunch rice and adobo'), want);
  assert.deepStrictEqual(rows('for breakfast we had oatmeal, for lunch rice and adobo'), want);
  assert.deepStrictEqual(rows('we had oatmeal for breakfast and rice and adobo for lunch'), want);
  // one meal stays one line
  assert.deepStrictEqual(rows('we ate rice for lunch'), [[['me', 'child'], 'rice', 'lunch']]);
  assert.deepStrictEqual(rows('we had lunch: rice and adobo'), [[['me', 'child'], 'rice, adobo', 'lunch']]);
  const s = K.defaults();
  V.apply(s, parse('I had oatmeal for breakfast and rice for lunch'), AFTERNOON);
  assert.deepStrictEqual(s.logs.map((x) => [x.meal, x.text]).sort(), [['breakfast', 'oatmeal'], ['lunch', 'rice']]);
});

test('773: each line of a two-meal sentence gets the same offers as a one-line sentence (cooked dish, planned meal, her amount)', () => {
  const planned = [{ meal: 'lunch', title: 'Ginisang monggo' }];
  const cooked = [{ key: '2026-12-11|dinner', title: 'Chicken tinola', servings: 2, made: '2026-12-11' }];
  const r = parse('we had the leftover tinola for breakfast and monggo for lunch', { planned, cooked });
  assert.deepStrictEqual(r.actions.map((a) => [a.text, a.meal, a.cooked && a.cooked.title, a.made && a.made.meal]),
    [['leftover tinola', 'breakfast', 'Chicken tinola', undefined], ['monggo', 'lunch', undefined, 'lunch']]);
  const b = parse('she had a few bites of oatmeal for breakfast and rice for lunch').actions;
  assert.deepStrictEqual(b.map((a) => [a.who, a.text, a.meal, a.ate]), [[['child'], 'oatmeal', 'breakfast', 'A few bites'], [['child'], 'rice', 'lunch', undefined]]);
});

test('759: "we have 2 servings of adobo left" sets that dish\'s servings; "3 bowls of leftover tinola" after a tinola made today adds it; unknown dishes still go to the chat; undo', () => {
  const s = K.defaults(); K.ensureWeekPlan(s, AFTERNOON);
  P.setCooked(s, '2026-12-11', 'dinner', 'Pork adobo', 4, at(19));
  const made = [{ date: '2026-12-12', meal: 'lunch', title: 'Tinolang manok' }];
  const ctx = () => ({ cooked: P.cookedList(s, AFTERNOON), made });
  let r = parse('we have 2 servings of adobo left', ctx());
  assert.deepStrictEqual(r.actions, [{ kind: 'cooked', key: '2026-12-11|dinner', title: 'Pork adobo', servings: 2, before: 4 }]);
  assert.deepStrictEqual(V.describe(r), ['Cooked food: Pork adobo, 2 servings left']);
  const d1 = V.apply(s, r, AFTERNOON);
  assert.strictEqual(P.get(s).cooked.find((c) => c.title === 'Pork adobo').servings, 2);
  r = parse('we have 3 bowls of leftover tinola', ctx());
  const d2 = V.apply(s, r, AFTERNOON);
  const tin = P.get(s).cooked.find((c) => c.key === '2026-12-12|lunch');
  assert.deepStrictEqual([tin.title, tin.servings], ['Tinolang manok', 3]);
  V.undo(s, d2);
  assert.strictEqual(P.get(s).cooked.find((c) => c.key === '2026-12-12|lunch'), undefined);
  V.undo(s, d1);
  assert.strictEqual(P.get(s).cooked.find((c) => c.title === 'Pork adobo').servings, 4);
  for (const t of ['we have 2 servings of sinigang left', 'we have 2 servings left', 'we have some leftover sinigang']) assert.deepStrictEqual(parse(t, ctx()).unplaced, [t], t);
  // 775: no number said: the entry comes with an empty servings box; nothing is added until he fills it in
  r = parse('we have some leftover tinola', ctx());
  assert.deepStrictEqual([r.unplaced, r.actions[0].kind, r.actions[0].title, r.actions[0].servings], [[], 'cooked', 'Tinolang manok', null]);
  assert.deepStrictEqual(V.describe(r), ['Cooked food: Tinolang manok (how many servings?)']);
  assert.ok(/placeholder="how many\?"/.test(V.sayHtml({ res: r, today: '2026-12-12' })));
  V.apply(s, r, AFTERNOON);
  assert.strictEqual(P.get(s).cooked.find((c) => c.key === '2026-12-12|lunch'), undefined);
  const el = { querySelector: (sel) => (sel === '#ck-say-0-servings' ? { value: '2' } : null) };
  V.apply(s, V.readCard(r, el), AFTERNOON);
  assert.strictEqual(P.get(s).cooked.find((c) => c.key === '2026-12-12|lunch').servings, 2);
});

test('fuzz: odd input never throws, at most 12 items a part, names at most 80 characters', () => {
  const words = ['we', 'ate', 'have', 'and', 'a', 'half', 'bag', 'of', 'spinach', ',', '.', 'that', 'needs', 'using', 'up', 'she', 'I', 'had',
    'for', 'lunch', 'dipped', 'in', 'yogurt', '2', '1/2', 'dozen', 'they', 'today', '"', "'", '½', 'x'.repeat(120), 'bought', 'there', 'is'];
  let seed = 7;
  const rnd = (k) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % k; };
  for (let i = 0; i < 1500; i++) {
    const len = 1 + rnd(40), t = [];
    for (let j = 0; j < len; j++) t.push(words[rnd(words.length)]);
    const r = V.parse(t.join(' '), { now: AFTERNOON });
    for (const a of r.actions) {
      if (a.kind === 'have') { assert.ok(a.items.length <= 12); a.items.forEach((it) => assert.ok(it.name.length && it.name.length <= 80)); }
      else { assert.ok(a.foods.length <= 12 && a.who.length >= 1); }
    }
    const s = K.defaults(); const done = V.apply(s, r, AFTERNOON); V.undo(s, done);
    assert.deepStrictEqual([s.logs.length, s.pantry.length], [0, 0]);
  }
  for (const bad of [null, undefined, 42, {}, 'x'.repeat(5000)]) V.parse(bad, { now: AFTERNOON });
});

test('786: "I took the chicken out of the freezer" / "thawing the pork for tomorrow" / "the shrimp is defrosting": the Frozen shelf thaw (2 days); undo puts it back', () => {
  const cases = [
    ['I took the chicken thighs out of the freezer', ['chicken thighs']],
    ['took 2 packs of ground pork out of the freezer for dinner tomorrow', ['ground pork']],
    ['thawing the pork for tomorrow', ['pork']],
    ['defrosting the frozen shrimp in the fridge', ['shrimp']],
    ['the shrimp is defrosting', ['shrimp']],
    ['Hey Google, tell Wellness I pulled the salmon and the peas out of the freezer', ['salmon', 'peas']]
  ];
  for (const [said, names] of cases) {
    const r = parse(said);
    assert.deepStrictEqual(r.unplaced, [], said);
    assert.strictEqual(r.actions.length, 1, said);
    assert.strictEqual(r.actions[0].kind, 'thaw', said);
    assert.deepStrictEqual(r.actions[0].items.map((x) => x.name), names, said);
  }
  // eating what was thawed is eating, not a thaw
  assert.strictEqual(parse('we ate the chicken I thawed').actions[0].kind, 'ate');
  // with another part: two actions
  const two = parse('we had oatmeal and I took the chicken out of the freezer');
  assert.deepStrictEqual(two.actions.map((a) => a.kind), ['ate', 'thaw']);
  assert.deepStrictEqual(V.describe(parse('I took the chicken out of the freezer')), ['Thawing in the fridge: chicken (use within 2 days)']);

  const s = K.defaults();
  const fz = K.addPantryItem(s, { name: 'chicken thighs', cat: 'frozen', expiresInDays: 90 }, new Date(2026, 10, 30, 12));
  const fridgeShrimp = K.addPantryItem(s, { name: 'shrimp', cat: 'meat', expiresInDays: 5 }, new Date(2026, 11, 11, 12));
  const before = JSON.parse(JSON.stringify(s));
  const done = V.apply(s, parse('I took the chicken thighs and the shrimp and some peas out of the freezer'), AFTERNOON);
  const ch = s.pantry.find((x) => x.id === fz.id);
  assert.strictEqual(ch.cat, 'meat');
  assert.strictEqual(ch.expires, '2026-12-14');
  assert.strictEqual(ch.thawed.fo, '2026-11-30');
  // not on the Frozen shelf but in the fridge: its date only moves closer
  assert.strictEqual(s.pantry.find((x) => x.id === fridgeShrimp.id).expires, '2026-12-14');
  // not there at all: added as thawing, eat within 2 days
  const peas = s.pantry.find((x) => x.name === 'peas');
  assert.strictEqual(peas.expires, '2026-12-14');
  assert.notStrictEqual(peas.cat, 'frozen');
  assert.strictEqual(done.pantry.length, 3);
  assert.strictEqual(V.undo(s, done), true);
  assert.deepStrictEqual(s.pantry, before.pantry);
});
test('787: "put the leftover adobo in the freezer" / "froze 2 servings of tinola" / "we had tinola and froze the rest" / "I put the chicken in the freezer"; undo', () => {
  const s = K.defaults();
  P.setCooked(s, '2026-12-11', 'dinner', 'Chicken tinola', 4, at(19));
  P.setCooked(s, '2026-12-10', 'dinner', 'Pork adobo', 3, at(19));
  const ctx = () => ({ cooked: P.cookedList(s, AFTERNOON) });
  const k = (r) => r.actions.map((a) => a.kind);
  let r = parse('I put the leftover adobo in the freezer', ctx());
  assert.deepStrictEqual(k(r), ['freeze']);
  assert.strictEqual(r.actions[0].items[0].cooked.key, '2026-12-10|dinner');
  assert.strictEqual(r.actions[0].items[0].servings, null);
  assert.deepStrictEqual(V.describe(r), ['Freezer: the rest of the Pork adobo (off the cooked food list)']);
  r = parse('froze 2 servings of the tinola', ctx());
  assert.strictEqual(r.actions[0].items[0].servings, 2);
  assert.deepStrictEqual(V.describe(r), ['Freezer: 2 servings of Chicken tinola']);
  r = parse('we had tinola for lunch and froze the rest', ctx());
  assert.deepStrictEqual(k(r), ['ate', 'freeze'], JSON.stringify(r.actions));
  assert.strictEqual(r.actions[1].items[0].cooked.key, '2026-12-11|dinner');
  assert.strictEqual(parse('I froze the chicken thighs', ctx()).actions[0].items[0].cooked, null);
  assert.deepStrictEqual(k(parse('we have frozen peas', ctx())), ['have'], 'frozen as a word is not freezing');
  assert.deepStrictEqual(k(parse('we have chicken in the freezer', ctx())), ['have']);

  // apply: eat one tinola, freeze the rest (3) -> Frozen "Chicken tinola (cooked)" 3 servings, off the cooked list
  s.pantry.push(Object.assign(K.addPantryItem(K.defaults(), { name: 'chicken thighs', cat: 'meat', expiresInDays: 2 }, at(9)), {}));
  const before = JSON.parse(JSON.stringify(s));
  const done = V.apply(s, parse('we had tinola for lunch and froze the rest. I put the chicken thighs in the freezer', ctx()), AFTERNOON);
  const ft = s.pantry.find((x) => x.name === 'Chicken tinola (cooked)');
  assert.ok(ft, JSON.stringify(s.pantry.map((x) => x.name)));
  assert.strictEqual(ft.cat, 'frozen'); assert.strictEqual(ft.qty, 3); assert.strictEqual(ft.unit, 'serving');
  assert.strictEqual(K.frozenOn(ft), '2026-12-12');
  assert.strictEqual(P.cookedList(s, AFTERNOON).some((c) => c.title === 'Chicken tinola'), false);
  const th = s.pantry.find((x) => x.name === 'chicken thighs');
  assert.strictEqual(th.cat, 'frozen'); assert.strictEqual(th.expires, '2027-03-12'); assert.strictEqual(th.frozenOn, '2026-12-12');
  assert.strictEqual(V.undo(s, done), true);
  assert.deepStrictEqual(s.pantry, before.pantry);
  assert.deepStrictEqual(P.get(s).cooked.map((c) => [c.key, c.servings]), P.get(before).cooked.map((c) => [c.key, c.servings]));
  // freezing more of the same dish adds to the frozen servings
  P.freezeCooked(s, '2026-12-10|dinner', 1, AFTERNOON);
  const f2 = P.freezeCooked(s, '2026-12-10|dinner', null, AFTERNOON);
  assert.strictEqual(f2.item.qty, 3); assert.strictEqual(f2.all, true);
  assert.strictEqual(s.pantry.filter((x) => x.name === 'Pork adobo (cooked)').length, 1);
  assert.strictEqual(P.freezeCooked(s, '2026-12-10|dinner', null, AFTERNOON), null, 'nothing left to freeze');
});
test('788: thawing a frozen "<dish> (cooked)" puts it back on the cooked-food list (made today, its servings); voice too; undo', () => {
  const s = K.defaults();
  P.setCooked(s, '2026-12-10', 'dinner', 'Pork adobo', 3, at(19));
  P.freezeCooked(s, '2026-12-10|dinner', null, at(20));
  const fr = s.pantry.find((x) => x.name === 'Pork adobo (cooked)');
  assert.ok(P.isCookedFrozen(fr));
  assert.strictEqual(P.isCookedFrozen(K.addPantryItem(K.defaults(), { name: 'peas', cat: 'frozen' }, at(9))), false);
  const tc = P.thawCooked(s, fr.id, AFTERNOON);
  assert.deepStrictEqual([tc.key, tc.title, tc.servings], ['2026-12-12|thaw', 'Pork adobo', 3]);
  assert.strictEqual(s.pantry.some((x) => x.id === fr.id), false);
  const c = P.cookedList(s, AFTERNOON).find((x) => x.key === '2026-12-12|thaw');
  assert.strictEqual(c.servings, 3); assert.strictEqual(c.eatBy, '2026-12-15');
  // survives validate (the key is not a meal)
  assert.ok(K.validate(JSON.parse(JSON.stringify(s))).planner.cooked.some((x) => x.key === '2026-12-12|thaw'));
  // a second thaw the same day gets its own key
  P.freezeCooked(s, '2026-12-12|thaw', 1, AFTERNOON);
  const tc2 = P.thawCooked(s, s.pantry.find((x) => x.name === 'Pork adobo (cooked)').id, AFTERNOON);
  assert.strictEqual(tc2.key, '2026-12-12|thaw2');
  // voice: "took the adobo out of the freezer" -> back on the cooked list; undo puts it back in the freezer
  P.freezeCooked(s, '2026-12-12|thaw', null, AFTERNOON); P.freezeCooked(s, '2026-12-12|thaw2', null, AFTERNOON);
  const before = JSON.parse(JSON.stringify(s));
  const r = parse('I took the adobo out of the freezer');
  assert.deepStrictEqual(r.actions.map((a) => a.kind), ['thaw']);
  const done = V.apply(s, r, AFTERNOON);
  assert.strictEqual(s.pantry.some((x) => x.name === 'Pork adobo (cooked)'), false);
  assert.strictEqual(P.cookedList(s, AFTERNOON).filter((x) => x.title === 'Pork adobo' && x.servings === 3).length, 1);
  assert.strictEqual(V.undo(s, done), true);
  assert.deepStrictEqual(s.pantry, before.pantry);
  assert.deepStrictEqual(P.get(s).cooked, P.get(before).cooked);
});
test('796: "Mama is cooking tomorrow night" / "Mama will cook lunch on Sunday" / "Mama\'s making sinigang for dinner tomorrow" -> that slot Mama cooks (dish as note); undo', () => {
  const NOONISH = at(11, 0); // Saturday 12 Dec; the plan week ends Sunday 13
  const s = K.defaults(); K.ensureWeekPlan(s, NOONISH);
  const sun0 = JSON.parse(JSON.stringify(s.plan.days['2026-12-13']));
  const ctx = () => ({ now: NOONISH, plan: s.plan.days });
  for (const [t, want] of [
    ['Mama is cooking tomorrow night', ['2026-12-13', 'dinner', '']],
    ['mama will cook lunch on Sunday', ['2026-12-13', 'lunch', '']],
    ["Mama's making sinigang for dinner tomorrow", ['2026-12-13', 'dinner', 'Sinigang']],
    ['Hey Google, mama is going to cook tonight', ['2026-12-12', 'dinner', '']],
    ['my mom said she will bring pancit for lunch tomorrow', ['2026-12-13', 'lunch', 'Pancit']],
    ['Mama cooks dinner for us tomorrow', ['2026-12-13', 'dinner', '']]
  ]) {
    const r = V.parse(t, ctx());
    assert.deepStrictEqual(r.actions.map((a) => [a.kind, a.status, a.date, a.meal, a.note]), [['plan', 'mama'].concat(want)], t);
    assert.deepStrictEqual(r.unplaced, [], t);
  }
  const r = V.parse("Mama's making sinigang for dinner tomorrow", ctx());
  assert.deepStrictEqual(V.describe(r), ['Tomorrow’s dinner: Mama cooks (Sinigang), instead of ' + sun0.dinner.title]);
  // not plans for Mama: the past (811: that's "Mama cooked", a.past), next week, a made meal
  s.plan.days['2026-12-12'].dinner.status = 'made';
  for (const t of ['mama cooked dinner yesterday', 'mama made sinigang', 'mama is cooking on Monday', 'mama is cooking tonight']) {
    assert.ok(!V.parse(t, ctx()).actions.some((a) => a.kind === 'plan' && !a.past), t);
  }
  s.plan.days['2026-12-12'].dinner.status = 'planned';
  // two parts: Mama's plan and a fridge line
  const two = V.parse("mama is cooking tomorrow night and we're out of rice", ctx());
  assert.deepStrictEqual(two.actions.map((a) => a.kind + (a.status ? ':' + a.status : '')), ['plan:mama', 'out']);
  // apply / undo
  const uses = () => K.shoppingList(s, NOONISH).reduce((n, l) => n + (l.meals || []).filter((m) => m === sun0.dinner.title).length, 0);
  const uses0 = uses();
  assert.ok(uses0 > 0);
  const done = V.apply(s, r, NOONISH);
  assert.deepStrictEqual([s.plan.days['2026-12-13'].dinner.status, s.plan.days['2026-12-13'].dinner.note], ['mama', 'Sinigang']);
  assert.ok(uses() < uses0, 'its ingredients come off the shopping list');
  assert.strictEqual(K.validate(JSON.parse(JSON.stringify(s))).plan.days['2026-12-13'].dinner.status, 'mama', 'kept on save');
  assert.strictEqual(V.undo(s, done), true);
  assert.deepStrictEqual(s.plan.days['2026-12-13'].dinner, sun0.dinner);
  // over a Leftovers meal: its fridge serving goes back; undo takes it again
  K.markSlot(s, '2026-12-12', 'dinner', 'made', undefined, NOONISH);
  P.setCooked(s, '2026-12-12', 'dinner', s.plan.days['2026-12-12'].dinner.title, 3, NOONISH);
  K.markSlot(s, '2026-12-13', 'lunch', 'leftovers', undefined, NOONISH);
  assert.strictEqual(P.get(s).cooked[0].servings, 2);
  const d2 = V.apply(s, V.parse('mama will cook lunch tomorrow', { now: NOONISH, plan: s.plan.days }), NOONISH);
  assert.deepStrictEqual([s.plan.days['2026-12-13'].lunch.status, P.get(s).cooked[0].servings], ['mama', 3]);
  V.undo(s, d2);
  assert.deepStrictEqual([s.plan.days['2026-12-13'].lunch.status, s.plan.days['2026-12-13'].lunch.cookedTaken, P.get(s).cooked[0].servings], ['leftovers', true, 2]);
});
test('797: "we\'re eating out on Sunday" / "no dinner tomorrow, we are at a party" / "a birthday party all day Sunday" -> Out / party (where as note); all day marks the day out; undo', () => {
  const NOONISH = at(11, 0); // Saturday 12 Dec
  const s = K.defaults(); K.ensureWeekPlan(s, NOONISH);
  const sun0 = JSON.parse(JSON.stringify(s.plan.days['2026-12-13']));
  const ctx = () => ({ now: NOONISH, plan: s.plan.days });
  for (const [t, want] of [
    ["we're eating out on Sunday", ['2026-12-13', 'dinner', undefined, '']],
    ["we'll eat out tomorrow", ['2026-12-13', 'dinner', undefined, '']],
    ['no dinner tomorrow, we are at a party', ['2026-12-13', 'dinner', undefined, '']],
    ["no dinner tomorrow, we're at a party", ['2026-12-13', 'dinner', undefined, '']],
    ["we're going out for lunch tomorrow", ['2026-12-13', 'lunch', undefined, '']],
    ["we're eating out at jollibee tonight", ['2026-12-12', 'dinner', undefined, 'Jollibee']],
    ["we're going to my cousin's wedding tomorrow", ['2026-12-13', 'dinner', undefined, "My cousin's wedding"]],
    ["we'll be at a birthday party all day Sunday", ['2026-12-13', 'dinner', true, 'Birthday party']]
  ]) {
    const r = V.parse(t, ctx());
    assert.deepStrictEqual(r.actions.map((a) => [a.kind, a.status, a.date, a.meal, a.allDay, a.note]), [['plan', 'out'].concat(want)], t);
    assert.deepStrictEqual(r.unplaced, [], t);
  }
  assert.deepStrictEqual(V.describe(V.parse("we're eating out at jollibee tonight", ctx())), ['Today’s dinner: out / party (Jollibee), instead of ' + s.plan.days['2026-12-12'].dinner.title]);
  assert.deepStrictEqual(V.describe(V.parse("we'll be at a birthday party all day Sunday", ctx())), ['Tomorrow: out all day (Birthday party)']);
  // the past: not a plan, and not a food called "out" either (the chat)
  for (const t of ['we ate out yesterday', 'we had dinner out last night', 'we were at a party', 'we ate at jollibee']) {
    const r = V.parse(t, ctx());
    assert.deepStrictEqual([r.actions.length, r.unplaced.length], [0, 1], t);
  }
  // one meal: apply / undo
  const r = V.parse('no dinner tomorrow, we are at a party', ctx());
  const done = V.apply(s, r, NOONISH);
  assert.deepStrictEqual([s.plan.days['2026-12-13'].dinner.status, s.plan.days['2026-12-13'].dinner.note], ['out', '']);
  assert.strictEqual(V.undo(s, done), true);
  assert.deepStrictEqual(s.plan.days['2026-12-13'], sun0);
  // all day: every meal not made / Mama's is out, the planner day is out with the note; a made breakfast stays made
  K.markSlot(s, '2026-12-13', 'breakfast', 'made', undefined, NOONISH);
  const made = JSON.parse(JSON.stringify(s.plan.days['2026-12-13'].breakfast));
  const ra = V.parse("we'll be at a birthday party all day Sunday", ctx());
  const da = V.apply(s, ra, NOONISH);
  assert.deepStrictEqual(['breakfast', 'lunch', 'dinner'].map((m) => s.plan.days['2026-12-13'][m].status), ['made', 'out', 'out']);
  assert.deepStrictEqual([P.get(s).days['2026-12-13'].out, P.get(s).days['2026-12-13'].note], [true, 'Birthday party']);
  assert.strictEqual(K.validate(JSON.parse(JSON.stringify(s))).plan.days['2026-12-13'].lunch.status, 'out', 'kept on save');
  V.undo(s, da);
  assert.deepStrictEqual(s.plan.days['2026-12-13'].breakfast, made);
  assert.deepStrictEqual([s.plan.days['2026-12-13'].lunch, s.plan.days['2026-12-13'].dinner], [sun0.lunch, sun0.dinner]);
  assert.ok(!P.get(s).days['2026-12-13'] || !P.get(s).days['2026-12-13'].out, 'day not out any more');
  // Mama cooking a meal of a day marked out all day: that day isn't all out any more; undo puts it back
  P.markDayOut(s, '2026-12-13', true, 'Trip', NOONISH);
  const dm = V.apply(s, V.parse('mama will cook dinner tomorrow', ctx()), NOONISH);
  assert.deepStrictEqual([s.plan.days['2026-12-13'].dinner.status, !!P.get(s).days['2026-12-13'].out], ['mama', false]);
  V.undo(s, dm);
  assert.deepStrictEqual([s.plan.days['2026-12-13'].dinner.status, P.get(s).days['2026-12-13'].out, P.get(s).days['2026-12-13'].note], ['out', true, 'Trip']);
});
test('797 hunt: a party, someone\'s place or takeout said as the "dish" is Out / party (not a meal called "Party" / "Mama\'s"); where it was eaten isn\'t the food', () => {
  const NOONISH = at(11, 0); // Saturday 12 Dec
  const s = K.defaults(); K.ensureWeekPlan(s, NOONISH);
  const ctx = { now: NOONISH, plan: s.plan.days };
  for (const [t, want] of [
    ["we're having a party on Sunday", ['2026-12-13', 'dinner', '']],
    ["we're having a birthday party for her on sunday", ['2026-12-13', 'dinner', 'Birthday party']],
    ["we are going to mama's for dinner on Sunday", ['2026-12-13', 'dinner', "Mama's"]],
    ["dinner at mama's tomorrow", ['2026-12-13', 'dinner', "Mama's"]],
    ["we'll have dinner at lola's on sunday", ['2026-12-13', 'dinner', "Lola's"]],
    ["we're doing takeout tomorrow", ['2026-12-13', 'dinner', 'Takeout']],
    ["we'll get takeout tonight", ['2026-12-12', 'dinner', 'Takeout']],
    ['ordering pizza tonight', ['2026-12-12', 'dinner', 'Pizza (takeout)']]
  ]) {
    const r = V.parse(t, ctx);
    assert.deepStrictEqual(r.actions.map((a) => [a.kind, a.status, a.date, a.meal, a.note]), [['plan', 'out'].concat(want)], t);
  }
  // still a dish: "at home" / "for him" aren't part of it
  assert.strictEqual(V.parse("let's have adobo at home tomorrow", ctx).actions[0].recipeId, 'adobo');
  assert.strictEqual(V.parse("we'll make pancit for him tomorrow", ctx).actions[0].recipeId, 'pancit');
  // eaten somewhere: the food only; nowhere-but-a-place goes to the chat
  assert.strictEqual(V.parse('we had pizza at a party', ctx).actions[0].text, 'pizza');
  assert.strictEqual(V.parse("she had rice at daycare", ctx).actions[0].text, 'rice');
  assert.deepStrictEqual(V.parse("we ate at mama's house", ctx).actions, []);
  assert.deepStrictEqual(V.parse('we ordered pizza', ctx).actions.map((a) => a.kind + ':' + (a.status || a.text)), ['plan:out', 'ate:pizza'], '812: takeout');
});
test('799: "we had sinigang for dinner and there\'s 3 servings left" -> the food log line and Sinigang on the cooked-food list (3); apply / undo; "before bed" isn\'t food', () => {
  const s = K.defaults(); K.ensureWeekPlan(s, at(19));
  const r = V.parse("we had sinigang for dinner and there's 3 servings left", { now: at(19), plan: s.plan.days, cooked: P.cookedList(s, at(19)) });
  assert.deepStrictEqual(V.describe(r), ['Food log (you and {child}, dinner): sinigang', 'Cooked food: Sinigang, 3 servings left']);
  const done = V.apply(s, r, at(19));
  assert.deepStrictEqual(P.get(s).cooked.map((c) => [c.key, c.title, c.servings]), [['2026-12-12|dinner', 'Sinigang', 3]]);
  V.undo(s, done);
  assert.deepStrictEqual(P.get(s).cooked, []);
  // a dish already on the cooked list: its servings are set
  P.setCooked(s, '2026-12-12', 'lunch', 'Chicken tinola', 4, at(19));
  const r2 = V.parse('we had the tinola for dinner and there are 2 bowls left', { now: at(19), plan: s.plan.days, cooked: P.cookedList(s, at(19)) });
  assert.deepStrictEqual(r2.actions.map((a) => a.kind + ':' + (a.key || '') + ':' + (a.servings != null ? a.servings : '')), ['ate::', 'cooked:2026-12-12|lunch:2']);
  for (const [t, want] of [['she had a bottle of milk before bed', 'a bottle of milk'], ['I had a protein shake after my workout', 'a protein shake'], ['she had crackers after her nap', 'crackers']]) {
    assert.strictEqual(parse(t).actions[0].text, want, t);
  }
});
test('800: "we\'re low on rice" / "low on rice" / "we\'re almost out of bread" -> Running low (shopping list); "ate nothing" isn\'t a food ("she ate nothing" after a line sets Refused / none)', () => {
  for (const t of ["we're low on rice", 'we are low on rice', 'low on rice', "we're getting low on rice", "we're almost out of rice", "we're nearly out of rice"]) {
    const r = parse(t);
    assert.deepStrictEqual(r.actions.map((a) => [a.kind, a.low, a.items.map((i) => i.name)]), [['out', true, ['rice']]], t);
  }
  assert.deepStrictEqual(parse("we're out of rice").actions.map((a) => [a.kind, !!a.low]), [['out', false]]);
  assert.deepStrictEqual(parse('the fridge is low on space').actions, [], 'not a food to buy');
  for (const t of ['I ate nothing today', 'she ate nothing']) assert.deepStrictEqual([parse(t).actions.length, parse(t).unplaced.length], [0, 1], t);
  const r = parse('we had rice and she ate nothing');
  assert.deepStrictEqual(r.actions.map((a) => [a.text, a.who, a.ate]), [['rice', ['me', 'child'], 'Refused / none']]);
});
test('801: "we need to use the chicken by friday" / "use the spinach soon" / "the yogurt expires tomorrow" / "3 avocados that are ripe" -> use soon (by that day)', () => {
  const soon = (t) => { const r = parse(t); return r.actions.map((a) => [a.kind, a.items.map((i) => [i.name, i.soon])]); };
  assert.deepStrictEqual(soon('we need to use the chicken by friday'), [['have', [['chicken', 6]]]]); // Saturday -> Friday
  assert.deepStrictEqual(soon('we need to use the chicken by monday'), [['have', [['chicken', 2]]]]);
  assert.deepStrictEqual(soon('use the spinach soon'), [['have', [['spinach', 2]]]]);
  assert.deepStrictEqual(soon('the yogurt expires tomorrow'), [['have', [['yogurt', 1]]]]);
  assert.deepStrictEqual(soon('the yogurt is good until monday'), [['have', [['yogurt', 2]]]]);
  assert.deepStrictEqual(soon('we should use up the bananas and the spinach this week'), [['have', [['bananas', 3], ['spinach', 3]]]]);
  assert.deepStrictEqual(soon('we have 3 avocados that are ripe'), [['have', [['avocados', 2]]]]);
  assert.strictEqual(parse('we have 3 avocados that are ripe').actions[0].items[0].qty, 3);
  assert.ok(parse('we need to use the chicken by friday').actions[0].soonOnly, 'an item already in the fridge keeps its amount');
  for (const t of ['we need to use it by friday', 'I need to use the bathroom']) assert.deepStrictEqual(parse(t).actions, [], t);
});
test('802: "I cooked tinola for dinner" / "I made adobo, there\'s 4 servings" -> cooked food for the fridge list; today\'s planned tinola gets Mark made; apply / undo; not dishes -> the chat', () => {
  const EVE = at(18, 40);
  const s = K.defaults(); K.ensureWeekPlan(s, EVE);
  s.plan.days['2026-12-12'].dinner = { recipeId: 'tinola', title: 'Tinolang manok (chicken & ginger soup)', status: 'planned', note: '' };
  K.addPantryItem(s, { name: 'Chicken thighs', qty: 1, unit: 'kg', cat: 'meat', status: 'plenty' }, at(9));
  const before = JSON.parse(JSON.stringify(s));
  const planned = [{ meal: 'dinner', title: 'Tinolang manok (chicken & ginger soup)' }];
  const ctx = () => ({ now: EVE, planned, cooked: P.cookedList(s, EVE) });
  let r = V.parse('I cooked tinola for dinner', ctx());
  assert.deepStrictEqual(r.actions.map((a) => [a.kind, a.key, a.title, a.servings, a.isNew, a.markMade]), [['cooked', '2026-12-12|dinner', 'Tinolang manok (chicken & ginger soup)', null, true, true]]);
  assert.deepStrictEqual(V.describe(r), ['Today’s dinner: Tinolang manok (chicken & ginger soup) marked made', 'Cooked food: Tinolang manok (chicken & ginger soup) (how many servings?)']);
  for (const [t, want] of [["I made adobo, there's 4 servings", ['2026-12-12|dinner', 'Adobo', 4]],
    ['we made sinigang tonight and there are 3 servings left', ['2026-12-12|dinner', 'Sinigang', 3]],
    ['I just made a big pot of arroz caldo for lunch', ['2026-12-12|lunch', 'Arroz caldo', null]],
    ['we made pancit for lunch yesterday', ['2026-12-11|lunch', 'Pancit', null]]]) {
    r = V.parse(t, ctx());
    assert.deepStrictEqual(r.actions.map((a) => [a.kind, a.key, a.title, a.servings]), [['cooked'].concat(want)], t);
    assert.deepStrictEqual(r.unplaced, [], t);
  }
  for (const t of ['I made a mistake', 'I made coffee', 'we made cookies', 'I made breakfast', 'mama made sinigang']) assert.ok(!V.parse(t, ctx()).actions.some((a) => a.kind === 'cooked'), t);
  // apply: dinner made (the chicken comes out of the fridge), tinola on the cooked list with the servings he typed; undo puts both back
  r = V.parse('I cooked tinola for dinner', ctx());
  r.actions[0].servings = 4;
  const done = V.apply(s, r, EVE);
  assert.ok(V.added(done));
  assert.strictEqual(s.plan.days['2026-12-12'].dinner.status, 'made');
  assert.deepStrictEqual(P.get(s).cooked.map((c) => [c.key, c.title, c.servings]), [['2026-12-12|dinner', 'Tinolang manok (chicken & ginger soup)', 4]]);
  V.undo(s, done);
  assert.deepStrictEqual(s.plan.days['2026-12-12'].dinner, before.plan.days['2026-12-12'].dinner);
  assert.deepStrictEqual(P.get(s).cooked, []);
  assert.deepStrictEqual(s.pantry, before.pantry);
  // Mark made unticked and no servings: nothing happens (the Add button says so)
  r = V.parse('I cooked tinola for dinner', ctx());
  r.actions[0].markMade = false;
  assert.strictEqual(V.added(V.apply(s, r, EVE)), false);
  // already on the cooked list: the servings are set
  P.setCooked(s, '2026-12-12', 'dinner', 'Tinolang manok (chicken & ginger soup)', 2, EVE);
  r = V.parse('we made tinola for dinner and there are 5 servings left', ctx());
  assert.deepStrictEqual(r.actions.map((a) => [a.isNew, a.servings, a.before]), [[false, 5, 2]]);
});
test('803: a new cooked-food entry alone counts as added (V.added): it used to say "Nothing to add" and not save', () => {
  const s = K.defaults(); K.ensureWeekPlan(s, at(19));
  const done = V.apply(s, { actions: [{ kind: 'cooked', isNew: true, date: '2026-12-12', meal: 'dinner', key: '2026-12-12|dinner', title: 'Tinola', servings: 3 }] }, at(19));
  assert.deepStrictEqual([done.logs.length, done.cooked.length, (done.cookedNew || []).length], [0, 0, 1]);
  assert.strictEqual(V.added(done), true);
  assert.strictEqual(V.added({ logs: [], pantry: [], at: 'x' }), false);
});
test('804: "skip dinner tomorrow" / "no lunch on Sunday" / "we\'re not cooking tomorrow" -> that meal Not making it; undo; "no dinner tomorrow, we\'re at a party" stays Out', () => {
  const NOONISH = at(11, 0); // Saturday 12 Dec
  const s = K.defaults(); K.ensureWeekPlan(s, NOONISH);
  const sun0 = JSON.parse(JSON.stringify(s.plan.days['2026-12-13']));
  const ctx = () => ({ now: NOONISH, plan: s.plan.days });
  for (const [t, want] of [['skip dinner tomorrow', ['2026-12-13', 'dinner']], ['cancel dinner tomorrow', ['2026-12-13', 'dinner']], ['no lunch on Sunday', ['2026-12-13', 'lunch']],
    ["we're not cooking tomorrow", ['2026-12-13', 'dinner']], ['no cooking tonight', ['2026-12-12', 'dinner']]]) {
    const r = V.parse(t, ctx());
    assert.deepStrictEqual(r.actions.map((a) => [a.kind, a.status, a.date, a.meal]), [['plan', 'skipped'].concat(want)], t);
  }
  assert.deepStrictEqual(V.describe(V.parse('skip dinner tomorrow', ctx())), ['Tomorrow’s dinner: not making it (was ' + sun0.dinner.title + ')']);
  assert.strictEqual(V.parse("no dinner tomorrow, we're at a party", ctx()).actions[0].status, 'out');
  assert.strictEqual(V.parse("we're making tinola tomorrow", ctx()).actions[0].recipeId, 'tinola', 'a plan, not a skip');
  assert.strictEqual(V.parse('no more milk', ctx()).actions[0].kind, 'out');
  const done = V.apply(s, V.parse('skip dinner tomorrow', ctx()), NOONISH);
  assert.strictEqual(s.plan.days['2026-12-13'].dinner.status, 'skipped');
  V.undo(s, done);
  assert.deepStrictEqual(s.plan.days['2026-12-13'], sun0);
});
test('805: "we have chicken thighs, we need to use them by monday" / "we bought spinach and we should use it by tomorrow" / ", use them soon": those items use soon (not an item called "we should use it...")', () => {
  const soon = (t) => parse(t).actions.map((a) => [a.kind, a.items.map((i) => [i.name, i.soon])]);
  assert.deepStrictEqual(soon('we have chicken thighs, we need to use them by monday'), [['have', [['chicken thighs', 2]]]]); // Saturday -> Monday
  assert.deepStrictEqual(soon('we bought spinach and we should use it by tomorrow'), [['have', [['spinach', 1]]]]);
  assert.deepStrictEqual(soon('we have 2 bags of spinach, use them soon'), [['have', [['spinach', 2]]]]);
  assert.deepStrictEqual(soon('got salmon, need to use it by monday'), [['have', [['salmon', 2]]]]);
  assert.deepStrictEqual(soon('we have milk and eggs, we need to use them up by tomorrow'), [['have', [['milk', 1], ['eggs', 1]]]]);
  assert.deepStrictEqual(soon('we have milk and eggs'), [['have', [['milk', null], ['eggs', null]]]]);
  assert.deepStrictEqual(parse('we need to use it by friday').actions, [], 'no item before it: the chat');
  assert.deepStrictEqual(parse('we need to use them up soon').actions, [], 'no item called "we need to"');
  assert.deepStrictEqual(soon("let's use up the spinach and the radish"), [['have', [['spinach', 2], ['radish', 2]]]]);
});
test('808: "she had lunch at daycare" / "she ate at daycare" / "I had lunch at work" (no food named) -> a food log line "Lunch at daycare" (not the chat); a food named keeps the food', () => {
  const EVE = at(18, 30);
  const r = (t) => V.parse(t, { now: EVE }).actions.map((a) => [a.who.join('+'), a.meal, a.text, a.foods.length]);
  assert.deepStrictEqual(r('she had lunch at daycare'), [['child', 'lunch', 'Lunch at daycare', 1]]);
  assert.deepStrictEqual(r('she ate at daycare'), [['child', 'lunch', 'Lunch at daycare', 1]], 'lunch unless he said, even at 6:30 pm');
  assert.deepStrictEqual(r('she had a snack at daycare'), [['child', 'snack', 'Snack at daycare', 1]]);
  assert.deepStrictEqual(r('I had lunch at work'), [['me', 'lunch', 'Lunch at work', 1]]);
  assert.deepStrictEqual(r('she had pasta at daycare'), [['child', 'dinner', 'pasta', 1]]);
  assert.deepStrictEqual(V.parse("we ate at mama's house", { now: EVE }).actions, [], 'what she cooked is known to him: the chat');
  assert.strictEqual(V.parse('she ate at daycare', { now: EVE }).actions[0].foods[0].known, false);
});
test('807: "we\'re having 4 guests for dinner tomorrow" / "my parents are coming for lunch on Sunday" -> that meal\'s guests (the shopping list scales); undo; "we have guests" isn\'t a fridge item', () => {
  const NOONISH = at(11, 0); // Saturday 12 Dec
  const s = K.defaults(); K.ensureWeekPlan(s, NOONISH);
  const ctx = () => ({ now: NOONISH, plan: s.plan.days });
  for (const [t, want] of [["we're having 4 guests for dinner tomorrow", ['2026-12-13', 'dinner', 4, '']],
    ['my parents are coming for lunch on sunday', ['2026-12-13', 'lunch', 2, 'my parents']],
    ['2 friends are coming over for dinner tonight', ['2026-12-12', 'dinner', 2, '']],
    ["we're having a couple of friends over tomorrow", ['2026-12-13', 'dinner', 2, '']],
    ['my sister is coming for dinner tomorrow', ['2026-12-13', 'dinner', 1, 'my sister']],
    ["we're having people over on sunday", ['2026-12-13', 'dinner', null, '']]]) {
    const r = V.parse(t, ctx());
    assert.deepStrictEqual(r.actions.map((a) => [a.kind, a.status, a.date, a.meal, a.guests, a.note]), [['plan', 'guests'].concat(want)], t);
  }
  assert.strictEqual(V.parse("we're having tinola tomorrow", ctx()).actions[0].recipeId, 'tinola', 'a dish, not guests');
  assert.ok(!parse('we have guests').actions.some((a) => a.kind === 'have'), 'not a fridge item (819: guests for today)');
  const title = s.plan.days['2026-12-13'].dinner.title;
  const qty = () => K.shoppingList(s, NOONISH).reduce((n, l) => n + ((l.meals || []).indexOf(title) >= 0 ? (+l.qty || 0) : 0), 0);
  const q0 = qty();
  const done = V.apply(s, V.parse("we're having 4 guests for dinner tomorrow", ctx()), NOONISH);
  assert.strictEqual(P.get(s).guests['2026-12-13|dinner'], 4);
  assert.ok(qty() > q0, 'more on the shopping list');
  assert.strictEqual(V.undo(s, done), true);
  assert.strictEqual(P.get(s).guests['2026-12-13|dinner'], undefined);
  // no number said and none typed: nothing to add
  assert.strictEqual(V.added(V.apply(s, V.parse("we're having people over on sunday", ctx()), NOONISH)), false);
  // a meal eaten out: the card says so and offers to cook it instead (814; was the chat)
  K.markSlot(s, '2026-12-13', 'dinner', 'out', '', NOONISH);
  assert.deepStrictEqual(V.parse("we're having 4 guests for dinner tomorrow", ctx()).actions.map((a) => [a.status, a.blocked, a.cookIt]), [['guests', 'out', true]]);
});
test('815: "make tinola tomorrow and adobo on sunday" / "pancit for lunch tomorrow and sinigang for dinner" plan two meals (not one called "Tinola and adobo"); apply / undo both', () => {
  const NOONISH = at(11, 0); // Saturday 12 Dec
  const s = K.defaults(); K.ensureWeekPlan(s, NOONISH);
  const before = JSON.parse(JSON.stringify(s.plan.days));
  const ctx = () => ({ now: NOONISH, plan: s.plan.days });
  let r = V.parse('make tinola tonight and adobo on sunday', ctx());
  assert.deepStrictEqual(r.actions.map((a) => [a.kind, a.date, a.meal, a.recipeId]), [['plan', '2026-12-12', 'dinner', 'tinola'], ['plan', '2026-12-13', 'dinner', 'adobo']]);
  r = V.parse("let's have pancit for lunch tomorrow and sinigang for dinner", ctx());
  assert.deepStrictEqual(r.actions.map((a) => [a.date, a.meal, a.recipeId]), [['2026-12-13', 'lunch', 'pancit'], ['2026-12-13', 'dinner', 'sinigang']]);
  // one dish with "and" in it stays one meal
  assert.deepStrictEqual(V.parse("let's have mac and cheese for dinner tomorrow", ctx()).actions.map((a) => a.title), ['Mac and cheese']);
  const done = V.apply(s, r, NOONISH);
  assert.deepStrictEqual([s.plan.days['2026-12-13'].lunch.recipeId, s.plan.days['2026-12-13'].dinner.recipeId], ['pancit', 'sinigang']);
  V.undo(s, done);
  assert.deepStrictEqual(s.plan.days, before);
});
test('811: "Mama cooked dinner tonight" / "mama made sinigang" / "lola brought pancit for lunch yesterday" -> that meal Mama cooked (dish as note); undo; not last week, not a made meal', () => {
  const EVE = at(18, 30); // Saturday 12 Dec
  const s = K.defaults(); K.ensureWeekPlan(s, EVE);
  const ctx = () => ({ now: EVE, plan: s.plan.days });
  for (const [t, want] of [['Mama cooked dinner tonight', ['2026-12-12', 'dinner', '']], ['mama made sinigang', ['2026-12-12', 'dinner', 'Sinigang']],
    ['lola brought pancit for lunch yesterday', ['2026-12-11', 'lunch', 'Pancit']], ['my mom made breakfast', ['2026-12-12', 'breakfast', '']]]) {
    const r = V.parse(t, ctx());
    assert.deepStrictEqual(r.actions.map((a) => [a.kind, a.status, a.past, a.date, a.meal, a.note]), [['plan', 'mama', true].concat(want)], t);
  }
  assert.deepStrictEqual(V.describe(V.parse('mama made sinigang', ctx())), ['Today’s dinner: Mama cooked (Sinigang), instead of ' + s.plan.days['2026-12-12'].dinner.title]);
  assert.deepStrictEqual(V.parse('mama made sinigang', ctx()).actions[0].days.map((d) => d.label), ['Yesterday', 'Today']);
  for (const t of ['mama made sinigang last week', 'mama always makes sinigang', 'mama made sinigang 3 days ago']) assert.ok(!V.parse(t, ctx()).actions.some((a) => a.past), t);
  const d0 = JSON.parse(JSON.stringify(s.plan.days['2026-12-12'].dinner));
  const done = V.apply(s, V.parse('mama made sinigang', ctx()), EVE);
  assert.deepStrictEqual([s.plan.days['2026-12-12'].dinner.status, s.plan.days['2026-12-12'].dinner.note], ['mama', 'Sinigang']);
  assert.deepStrictEqual(K.slotFood(s, '2026-12-12', 'dinner'), { text: 'Sinigang', tags: ['Mama cooked'] }, 'what the food log takes');
  V.undo(s, done);
  assert.deepStrictEqual(s.plan.days['2026-12-12'].dinner, d0);
  K.markSlot(s, '2026-12-12', 'dinner', 'made', undefined, EVE);
  assert.ok(!V.parse('mama made sinigang', ctx()).actions.some((a) => a.past), 'he marked it made');
});
test('812: "we ordered pizza tonight" / "we got takeout for lunch" / "we had jollibee delivered" -> that meal ate out (Takeout) and the food in the food log; undo; not groceries, not Friday', () => {
  const EVE = at(18, 30);
  const s = K.defaults(); K.ensureWeekPlan(s, EVE);
  const ctx = () => ({ now: EVE, plan: s.plan.days });
  let r = V.parse('we ordered pizza tonight', ctx());
  assert.deepStrictEqual(r.actions.map((a) => [a.kind, a.status, a.past, a.date, a.meal, a.note || a.text]),
    [['plan', 'out', true, '2026-12-12', 'dinner', 'Pizza (takeout)'], ['ate', undefined, undefined, '2026-12-12', 'dinner', 'pizza']]);
  assert.deepStrictEqual(r.actions[1].who, ['me', 'child']);
  assert.deepStrictEqual(V.describe(r)[0], 'Today’s dinner: ate out / takeout (Pizza (takeout)), instead of ' + s.plan.days['2026-12-12'].dinner.title);
  assert.deepStrictEqual(V.parse('we got takeout for lunch', ctx()).actions.map((a) => [a.kind, a.meal, a.note]), [['plan', 'lunch', 'Takeout']]);
  assert.deepStrictEqual(V.parse('I ordered thai food for lunch', ctx()).actions.map((a) => a.who || a.status), ['out', ['me']]);
  for (const t of ['we ordered diapers online', 'we got groceries delivered', 'we ordered pizza for friday']) assert.ok(!V.parse(t, ctx()).actions.some((a) => a.status === 'out'), t);
  const d0 = JSON.parse(JSON.stringify(s.plan.days['2026-12-12'].dinner)), logs0 = s.logs.length;
  const done = V.apply(s, r, EVE);
  assert.deepStrictEqual([s.plan.days['2026-12-12'].dinner.status, s.plan.days['2026-12-12'].dinner.note, s.logs.length - logs0], ['out', 'Pizza (takeout)', 2]);
  V.undo(s, done);
  assert.deepStrictEqual([s.plan.days['2026-12-12'].dinner, s.logs.length], [d0, logs0]);
});
test('813: "move tomorrow\'s dinner to Sunday" / "swap the adobo with tomorrow\'s lunch" / "move dinner to tomorrow": the two meals trade places; undo; made / Mama meals and non-food don\'t move', () => {
  const NOONISH = at(11, 0); // Saturday 12 Dec
  const s = K.defaults(); K.ensureWeekPlan(s, NOONISH);
  s.plan.days['2026-12-12'].dinner = { recipeId: 'adobo', title: 'Chicken adobo (adobong manok)', status: 'planned', note: '' };
  const before = JSON.parse(JSON.stringify(s.plan.days));
  const ctx = () => ({ now: NOONISH, plan: s.plan.days });
  let r = V.parse('move dinner to tomorrow', ctx());
  assert.deepStrictEqual(r.actions.map((a) => [a.kind, a.status, a.from.date, a.from.meal, a.date, a.meal, a.title]), [['plan', 'move', '2026-12-12', 'dinner', '2026-12-13', 'dinner', 'Chicken adobo (adobong manok)']]);
  assert.deepStrictEqual(V.describe(r), ['Tomorrow’s dinner: Chicken adobo (adobong manok)', 'Today’s dinner: ' + before['2026-12-13'].dinner.title]);
  r = V.parse("swap the adobo with tomorrow's lunch", ctx());
  assert.deepStrictEqual(r.actions.map((a) => [a.from.date, a.from.meal, a.date, a.meal]), [['2026-12-12', 'dinner', '2026-12-13', 'lunch']], 'the meal named in the target');
  assert.deepStrictEqual(V.parse("move the adobo to sunday", ctx()).actions.map((a) => [a.date, a.meal]), [['2026-12-13', 'dinner']], 'else the same meal');
  for (const t of ['move the car to the garage', 'switch to decaf', 'move the tinola to monday']) assert.ok(!V.parse(t, ctx()).actions.some((a) => a.status === 'move'), t);
  const done = V.apply(s, V.parse('move dinner to tomorrow', ctx()), NOONISH);
  assert.deepStrictEqual([s.plan.days['2026-12-13'].dinner.recipeId, s.plan.days['2026-12-12'].dinner.title], ['adobo', before['2026-12-13'].dinner.title]);
  V.undo(s, done);
  assert.deepStrictEqual(s.plan.days, before);
  K.markSlot(s, '2026-12-13', 'dinner', 'mama', '', NOONISH);
  assert.ok(!V.parse('move dinner to tomorrow', ctx()).actions.some((a) => a.status === 'move'), "Mama's meal stays");
});
test('819: "we have guests" / "we\'re having people over" with no day: today\'s next lunch or dinner (the number box when none said); not late at night', () => {
  const s = K.defaults(); K.ensureWeekPlan(s, at(11));
  const g = (t, h) => V.parse(t, { now: at(h), plan: s.plan.days }).actions.map((a) => [a.status, a.date, a.meal, a.guests]);
  assert.deepStrictEqual(g('we have guests', 11), [['guests', '2026-12-12', 'lunch', null]]);
  assert.deepStrictEqual(g("we're having people over", 16), [['guests', '2026-12-12', 'dinner', null]]);
  assert.deepStrictEqual(g('my parents are coming', 9), [['guests', '2026-12-12', 'lunch', 2]]);
  assert.deepStrictEqual(g('we have guests', 22), []);
  assert.deepStrictEqual(g('we had guests yesterday', 11), []);
});
test('821: "we\'re having 4 guests for dinner tomorrow and making adobo": a Guests card and a Plan a meal card, the day and meal said once go to both; fun / next week / vague dishes are not a meal', () => {
  const MON = new Date(2026, 11, 14, 10, 0); // Monday 14 Dec, 10 am
  const s = K.defaults(); K.ensureWeekPlan(s, MON);
  const g = (t) => V.parse(t, { now: MON, plan: s.plan.days });
  const sum = (r) => r.actions.map((a) => [a.status || a.kind, a.date, a.meal, a.status === 'guests' ? a.guests : a.recipeId || a.title]);
  assert.deepStrictEqual(sum(g("we're having 4 guests for dinner tomorrow and making adobo")), [['guests', '2026-12-15', 'dinner', 4], ['plan', '2026-12-15', 'dinner', 'adobo']]);
  assert.deepStrictEqual(sum(g("we're having guests tomorrow and making pancit for lunch")).map((x) => x.slice(0, 3)), [['guests', '2026-12-15', 'lunch'], ['plan', '2026-12-15', 'lunch']], 'the meal said in the dish part goes to the guests too');
  assert.deepStrictEqual(sum(g("my parents are coming for lunch on sunday and we'll cook sinigang")).map((x) => x.slice(0, 3)), [['guests', '2026-12-20', 'lunch'], ['plan', '2026-12-20', 'lunch']]);
  assert.deepStrictEqual(sum(g("we're having people over friday, let's make pancit")).map((x) => x.slice(0, 3)), [['guests', '2026-12-18', 'dinner'], ['plan', '2026-12-18', 'dinner']]);
  assert.deepStrictEqual(sum(g('we have guests tomorrow and we are making adobo')).map((x) => x[0]), ['guests', 'plan'], 'a separate "we are making" part joins the guests part');
  const r = g("we're having 4 guests for dinner tomorrow and making adobo");
  assert.strictEqual(r.actions[0].slotTitle, r.actions[1].title, 'the guests line names the new dish ("<dish> for more")');
  assert.deepStrictEqual(r.unplaced, []);
  for (const t of ["we're having 4 guests tomorrow and having fun", "we're having guests for dinner tomorrow and having a party", "we're having guests for dinner tomorrow and making something nice"]) {
    const x = g(t);
    assert.deepStrictEqual([x.actions.map((a) => a.status || a.kind), x.unplaced], [['guests'], []], t);
  }
  for (const t of ["we're having guests for dinner next tuesday and making adobo", "we're having guests next friday", 'make adobo next friday']) {
    assert.ok(!g(t).actions.some((a) => a.kind === 'plan'), t + ': next week is the chat');
  }
  const slot0 = JSON.parse(JSON.stringify(s.plan.days['2026-12-15'].dinner)), g0 = P.get(s).guests['2026-12-15|dinner'] || 0;
  const done = V.apply(s, r, MON);
  assert.deepStrictEqual([P.get(s).guests['2026-12-15|dinner'], s.plan.days['2026-12-15'].dinner.recipeId], [4, 'adobo']);
  V.undo(s, done);
  assert.deepStrictEqual([P.get(s).guests['2026-12-15|dinner'] || 0, s.plan.days['2026-12-15'].dinner], [g0, slot0], 'Undo takes both back');
});
test('814: guests for a meal that is Mama\'s / out / not made: a card that says so, "Cook it instead" ticked; Add puts it back on the plan (a day out all day is off), Undo puts it back', () => {
  const MON = new Date(2026, 11, 14, 10, 0);
  for (const [status, note, line] of [['mama', 'sinigang', 'Tomorrow’s dinner: +4 guests, cooking it instead of Mama'], ['skipped', '', 'Tomorrow’s dinner: +4 guests, cooking it instead of skipping it'], ['out', 'party', 'Tomorrow’s dinner: +4 guests, cooking it instead of eating out']]) {
    const s = K.defaults(); K.ensureWeekPlan(s, MON);
    if (status === 'out') P.markDayOut(s, '2026-12-15', true, 'party', MON); else K.markSlot(s, '2026-12-15', 'dinner', status, note, MON);
    const before = JSON.parse(JSON.stringify(s.plan.days['2026-12-15'])), pd0 = JSON.parse(JSON.stringify(P.get(s).days['2026-12-15'] || null));
    const r = V.parse("we're having 4 guests for dinner tomorrow", { now: MON, plan: s.plan.days });
    assert.deepStrictEqual(r.actions.map((a) => [a.status, a.blocked, a.cookIt, a.guests]), [['guests', status, true, 4]], status);
    assert.ok(V.describe(r)[0].startsWith(line), V.describe(r)[0]);
    const done = V.apply(s, r, MON);
    assert.deepStrictEqual([s.plan.days['2026-12-15'].dinner.status, P.get(s).guests['2026-12-15|dinner']], ['planned', 4], status);
    if (status === 'out') assert.ok(!(P.get(s).days['2026-12-15'] || {}).out, 'not out all day any more');
    V.undo(s, done);
    assert.deepStrictEqual([s.plan.days['2026-12-15'], P.get(s).days['2026-12-15'] || null, P.get(s).guests['2026-12-15|dinner']], [before, pd0, undefined], status + ' undo');
    // unticked: the guests only
    const d2 = V.apply(s, Object.assign({}, r, { actions: r.actions.map((a) => Object.assign({}, a, { cookIt: false })) }), MON);
    assert.deepStrictEqual([s.plan.days['2026-12-15'].dinner.status, P.get(s).guests['2026-12-15|dinner']], [status, 4]);
    V.undo(s, d2);
  }
  const s = K.defaults(); K.ensureWeekPlan(s, MON);
  K.markSlot(s, '2026-12-15', 'dinner', 'mama', '', MON);
  const r = V.parse("we're having guests for dinner tomorrow and making adobo", { now: MON, plan: s.plan.days });
  assert.deepStrictEqual(r.actions.map((a) => [a.status || a.kind, a.blocked || a.recipeId]), [['guests', 'mama'], ['plan', 'adobo']], 'with 821: both cards');
});
test('823: "the day after tomorrow" plans two days on (the dish without it); "the day before yesterday" logs two days back; "let\'s have tinola sometime" / "we\'ll make sinigang next week" go to the chat (not a fridge item)', () => {
  const WED = new Date(2026, 11, 16, 10, 0);
  const s = K.defaults(); K.ensureWeekPlan(s, WED);
  const g = (t) => V.parse(t, { now: WED, plan: s.plan.days });
  for (const t of ['make adobo the day after tomorrow', "let's have adobo for dinner the day after tomorrow", 'make adobo on the day after tomorrow']) {
    assert.deepStrictEqual(g(t).actions.map((a) => [a.kind, a.date, a.meal, a.recipeId]), [['plan', '2026-12-18', 'dinner', 'adobo']], t);
  }
  assert.deepStrictEqual(g('make adobo tomorrow').actions.map((a) => a.date), ['2026-12-17'], 'tomorrow unchanged');
  assert.deepStrictEqual(g('we had adobo the day before yesterday').actions.map((a) => [a.kind, a.date, a.text]), [['ate', '2026-12-14', 'adobo']]);
  assert.deepStrictEqual(g('the day before yesterday we ate pancit for dinner').actions.map((a) => [a.date, a.meal, a.text]), [['2026-12-14', 'dinner', 'pancit']]);
  assert.deepStrictEqual(g('we had adobo yesterday').actions.map((a) => a.date), ['2026-12-15'], 'yesterday unchanged');
  for (const t of ["let's have tinola sometime", "we'll make sinigang next week", "we're going to have leftovers", "i'm going to eat an apple"]) {
    const r = g(t);
    assert.deepStrictEqual([r.actions, r.unplaced], [[], [t]], t);
  }
  assert.deepStrictEqual(g('we have 2 bags of spinach').actions.map((a) => a.kind), ['have'], 'the fridge unchanged');
});
test('824 / 825: "adobo for dinner on Saturday and Sunday" / "adobo tomorrow for lunch and dinner" plan the same dish for both (and all four with both); apply / undo', () => {
  const WED = new Date(2026, 11, 16, 10, 0);
  const s = K.defaults(); K.ensureWeekPlan(s, WED);
  const g = (t) => V.parse(t, { now: WED, plan: s.plan.days });
  const sum = (t) => g(t).actions.map((a) => [a.kind, a.date, a.meal, a.recipeId]);
  assert.deepStrictEqual(sum("we'll have adobo for dinner on saturday and sunday"), [['plan', '2026-12-19', 'dinner', 'adobo'], ['plan', '2026-12-20', 'dinner', 'adobo']]);
  assert.deepStrictEqual(sum('make adobo today and tomorrow').map((x) => x[1]), ['2026-12-16', '2026-12-17']);
  assert.deepStrictEqual(sum("let's have adobo tomorrow for lunch and dinner"), [['plan', '2026-12-17', 'lunch', 'adobo'], ['plan', '2026-12-17', 'dinner', 'adobo']]);
  assert.deepStrictEqual(sum('make pancit for lunch and dinner on friday').map((x) => x[2]), ['lunch', 'dinner']);
  assert.deepStrictEqual(sum("we'll have adobo for lunch and dinner on saturday and sunday").map((x) => x[1] + ' ' + x[2]),
    ['2026-12-19 lunch', '2026-12-19 dinner', '2026-12-20 lunch', '2026-12-20 dinner']);
  assert.deepStrictEqual(sum('make tinola tomorrow and adobo on friday').map((x) => x[3]), ['tinola', 'adobo'], '815 unchanged');
  const before = JSON.parse(JSON.stringify(s.plan.days));
  const done = V.apply(s, g("we'll have adobo for dinner on saturday and sunday"), WED);
  assert.deepStrictEqual([s.plan.days['2026-12-19'].dinner.recipeId, s.plan.days['2026-12-20'].dinner.recipeId], ['adobo', 'adobo']);
  V.undo(s, done);
  assert.deepStrictEqual(s.plan.days, before);
});
test('826: an earlier day with no meal said goes under that day\'s planned meal of the dish, else a known dish is dinner (not the clock\'s meal); a meal said, a pear and today unchanged', () => {
  const WED = new Date(2026, 11, 16, 10, 0);
  const s = K.defaults(); K.ensureWeekPlan(s, WED);
  s.plan.days['2026-12-15'].lunch = { recipeId: 'pancit', title: 'Pancit bihon (rice noodles with chicken & vegetables)', status: 'planned', note: '' };
  const m = (t) => V.parse(t, { now: WED, plan: s.plan.days }).actions.map((a) => [a.date, a.meal]);
  assert.deepStrictEqual(m('we had pancit yesterday'), [['2026-12-15', 'lunch']], 'the planned lunch');
  assert.deepStrictEqual(m('we had adobo yesterday'), [['2026-12-15', 'dinner']], 'a dish: dinner');
  assert.deepStrictEqual(m('we had adobo yesterday for lunch'), [['2026-12-15', 'lunch']], 'said');
  assert.deepStrictEqual(m('we had a pear yesterday'), [['2026-12-15', 'breakfast']], 'not a dish: as before');
  assert.deepStrictEqual(m('we ate adobo'), [['2026-12-16', 'breakfast']], 'today: as before');
});
test('827: "let\'s have tinola this weekend" / "on the weekend" plans its Saturday (Sunday on a Sunday; the day select has both); "next weekend" is the chat', () => {
  const WED = new Date(2026, 11, 16, 10, 0), SUN = new Date(2026, 11, 20, 9, 0);
  const s = K.defaults(); K.ensureWeekPlan(s, WED);
  const g = (t, now) => V.parse(t, { now: now || WED, plan: s.plan.days });
  for (const t of ["let's have tinola this weekend", 'make tinola on the weekend', "let's make tinola for dinner this weekend"]) {
    const r = g(t);
    assert.deepStrictEqual(r.actions.map((a) => [a.kind, a.date, a.meal, a.recipeId]), [['plan', '2026-12-19', 'dinner', 'tinola']], t);
    assert.ok(r.actions[0].days.some((d) => d.date === '2026-12-20'), 'Sunday in the day select');
  }
  assert.deepStrictEqual(g("let's make pancit for lunch this weekend").actions.map((a) => [a.date, a.meal]), [['2026-12-19', 'lunch']]);
  assert.deepStrictEqual(g("we're having guests this weekend").actions.map((a) => [a.status, a.date]), [['guests', '2026-12-19']]);
  assert.deepStrictEqual(g("let's have tinola this weekend", SUN).actions.map((a) => a.date), ['2026-12-20']);
  const r = g("let's have tinola next weekend");
  assert.deepStrictEqual([r.actions, r.unplaced], [[], ["let's have tinola next weekend"]]);
});
test('828: "we\'re out of eggs and low on milk" -> eggs Out and milk Low (two cards; either order); "we have no more rice" / "we don\'t have any more milk" -> Out (not a fridge item "no more rice"); apply / undo', () => {
  const g = (t) => parse(t).actions.map((a) => [a.kind, !!a.low, (a.items || []).map((i) => i.name)]);
  assert.deepStrictEqual(g('we are out of eggs and low on milk'), [['out', false, ['eggs']], ['out', true, ['milk']]]);
  assert.deepStrictEqual(g("we're low on rice and out of soy sauce"), [['out', true, ['rice']], ['out', false, ['soy sauce']]]);
  assert.deepStrictEqual(g("we ran out of eggs and we're low on milk and butter"), [['out', false, ['eggs']], ['out', true, ['milk', 'butter']]]);
  assert.deepStrictEqual(g("we're out of eggs, milk and bread"), [['out', false, ['eggs', 'milk', 'bread']]], 'one list unchanged');
  assert.deepStrictEqual(g("we're running out of eggs and almost out of milk"), [['out', true, ['eggs', 'milk']]], 'both low: one card');
  assert.deepStrictEqual(g('we have no more rice'), [['out', false, ['rice']]]);
  assert.deepStrictEqual(g("we don't have any more milk"), [['out', false, ['milk']]]);
  assert.deepStrictEqual(g("we're out of eggs and we bought milk").map((x) => x[0]), ['out', 'have'], 'a bought part stays the fridge');
  const s = K.defaults();
  K.addPantryItem(s, { name: 'eggs', cat: 'dairy', status: 'In stock' }, AFTERNOON);
  K.addPantryItem(s, { name: 'milk', cat: 'dairy', status: 'In stock' }, AFTERNOON);
  const before = JSON.parse(JSON.stringify(s.pantry));
  const done = V.apply(s, parse('we are out of eggs and low on milk'), AFTERNOON);
  const st = (n) => s.pantry.find((p) => p.name === n).status;
  assert.deepStrictEqual([st('eggs'), st('milk')], ['out', 'low']);
  V.undo(s, done);
  assert.deepStrictEqual(s.pantry, before);
});
test('829: "we finished the milk" / "used the last of the spinach" with that item in the fridge -> Out (not eaten); a cooked dish, a food not in the fridge, or a meal said stays eaten', () => {
  const ctx = { pantry: ['Milk', 'eggs', 'Bread', 'spinach'], cooked: [{ key: '2026-12-11|dinner', title: 'Chicken adobo', servings: 2 }] };
  const g = (t) => parse(t, ctx).actions.map((a) => [a.kind, a.items ? a.items.map((i) => i.name) : a.text]);
  assert.deepStrictEqual(g('we finished the milk'), [['out', ['Milk']]]);
  assert.deepStrictEqual(g('i just finished off the eggs and the bread'), [['out', ['eggs', 'Bread']]]);
  assert.deepStrictEqual(g('we used the last of the spinach'), [['out', ['spinach']]]);
  assert.deepStrictEqual(g('we finished the adobo').map((x) => x[0]), ['ate'], 'a cooked dish: 752');
  assert.deepStrictEqual(g('she finished the pear').map((x) => x[0]), ['ate']);
  assert.deepStrictEqual(g('we finished the milk and the chocolate').map((x) => x[0]), ['ate'], 'not all in the fridge');
  assert.deepStrictEqual(parse('we finished the milk').actions.map((a) => a.kind), ['ate'], 'no fridge list given: as before');
});
test('830: "dinner was sinigang and rice" / "her lunch was a pear" are eaten lines; "milk, eggs and bread at costco today" -> bread (not "bread at costco today"); "2 eggs each" -> 2 eggs; "dinner was great" stays the chat', () => {
  const EVE = new Date(2026, 11, 16, 18, 30);
  const g = (t) => V.parse(t, { now: EVE }).actions.map((a) => [a.kind, a.who ? a.who.join('+') : '', a.meal || '', a.text || a.items.map((i) => i.name).join('|')]);
  assert.deepStrictEqual(g('dinner was sinigang and rice'), [['ate', 'me+child', 'dinner', 'sinigang, rice']]);
  assert.deepStrictEqual(g('her lunch was a pear'), [['ate', 'child', 'lunch', 'a pear']]);
  assert.deepStrictEqual(g('we bought milk, eggs and bread at costco today'), [['have', '', '', 'milk|eggs|bread']]);
  assert.deepStrictEqual(g('we got salmon from the seafood market'), [['have', '', '', 'salmon']]);
  assert.deepStrictEqual(g('we bought apples at the store'), [['have', '', '', 'apples']]);
  assert.deepStrictEqual(g('we got chicken from the freezer').map((x) => x[0]), ['thaw'], 'the freezer is 786');
  assert.deepStrictEqual(g('we had 2 eggs each'), [['ate', 'me+child', 'dinner', '2 eggs']]);
  for (const t of ['dinner was great', "dinner was mama's sinigang", 'lunch was late']) assert.deepStrictEqual(V.parse(t, { now: EVE }).actions.filter((a) => a.kind === 'ate'), [], t);
});
test('831: "lunch was at daycare" -> her "Lunch at daycare" (808; "my lunch was at work" -> mine); "dinner was mama\'s sinigang" -> Mama cooked (811); "dinner was at a restaurant" stays the chat', () => {
  const EVE = new Date(2026, 11, 16, 18, 30);
  const s = K.defaults(); K.ensureWeekPlan(s, EVE);
  const g = (t) => V.parse(t, { now: EVE, plan: s.plan.days }).actions.map((a) => [a.kind, a.status || (a.who || []).join('+'), a.meal, a.title || a.text]);
  assert.deepStrictEqual(g('lunch was at daycare'), [['ate', 'child', 'lunch', 'Lunch at daycare']]);
  assert.deepStrictEqual(g('my lunch was at work'), [['ate', 'me', 'lunch', 'Lunch at work']]);
  assert.deepStrictEqual(g("dinner was mama's sinigang"), [['plan', 'mama', 'dinner', 'Mama cooked: Sinigang']]);
  assert.deepStrictEqual(g("lunch was lola's pancit").map((x) => x[1]), ['mama']);
  for (const t of ['dinner was at a restaurant', 'dinner was at 8']) assert.deepStrictEqual(g(t), [], t);
});
test('832: a part that is only an amount ("and I had 2 bowls", "I had the same") takes the food of the part before; alone it stays as said', () => {
  const EVE = new Date(2026, 11, 16, 18, 30);
  const g = (t) => V.parse(t, { now: EVE }).actions.map((a) => [a.who.join('+'), a.text]);
  assert.deepStrictEqual(g('she had a few bites of rice and I had 2 bowls'), [['child', 'rice'], ['me', '2 bowls of rice']]);
  assert.deepStrictEqual(g('she had pancit and I had the same'), [['child', 'pancit'], ['me', 'pancit']]);
  assert.deepStrictEqual(g('I ate rice and she had a couple of bowls'), [['me', 'rice'], ['child', 'a couple of bowls of rice']]);
  assert.deepStrictEqual(g('I had 2 bowls'), [['me', '2 bowls']], 'nothing before: as said');
  assert.deepStrictEqual(g('I had adobo and rice and she had seconds'), [['me+child', 'adobo, rice']], '762 unchanged');
});
test('835: "she had milk before bed" / "a protein shake after my workout" / "crackers after daycare" are snacks whatever the time; a meal said wins', () => {
  const EVE = new Date(2026, 11, 16, 18, 30);
  const g = (t) => V.parse(t, { now: EVE }).actions.map((a) => [a.meal, a.date, a.text]);
  assert.deepStrictEqual(g('she had milk before bed'), [['snack', '2026-12-16', 'milk']]);
  assert.deepStrictEqual(g('I had a protein shake after my workout'), [['snack', '2026-12-16', 'a protein shake']]);
  assert.deepStrictEqual(g('she had crackers after daycare'), [['snack', '2026-12-16', 'crackers']]);
  assert.deepStrictEqual(g('she had milk before bed yesterday'), [['snack', '2026-12-15', 'milk']], '826 leaves it a snack');
  assert.deepStrictEqual(g('she had a banana for dinner before bed').map((x) => x[0]), ['dinner']);
  assert.deepStrictEqual(g('we had adobo').map((x) => x[0]), ['dinner'], 'the clock otherwise');
});
test('833: holidays by name in Tell Cooking ("for Noche Buena", "Christmas dinner", "on Boxing Day", "Christmas Eve") plan that date once its week is planned; "we\'ll be at lola\'s on Christmas Eve" / "we\'re at lola\'s for dinner tomorrow" -> Out / party (was a meal "Be at lola\'s" / the chat)', () => {
  const TUE = new Date(2026, 11, 22, 10, 0), WED16 = new Date(2026, 11, 16, 10, 0);
  const s = K.defaults(); K.ensureWeekPlan(s, TUE);
  const g = (t, now) => V.parse(t, { now: now || TUE, plan: s.plan.days }).actions.map((a) => [a.status || a.kind, a.date, a.meal, a.title, a.guests]);
  assert.deepStrictEqual(g("let's make lechon for noche buena"), [['plan', '2026-12-24', 'dinner', 'Lechon', undefined]]);
  assert.deepStrictEqual(g("we're having 6 guests for christmas dinner"), [['guests', '2026-12-25', 'dinner', 'Guests', 6]]);
  assert.deepStrictEqual(g("let's have ham for christmas").map((x) => [x[1], x[3]]), [['2026-12-25', 'Ham']]);
  assert.deepStrictEqual(g("we'll eat out on boxing day").map((x) => [x[0], x[1]]), [['out', '2026-12-26']]);
  assert.deepStrictEqual(g("we'll be at lola's on christmas eve").map((x) => [x[0], x[1], x[3]]), [['out', '2026-12-24', "Out / party: Lola's"]]);
  assert.deepStrictEqual(g("we're at lola's for dinner tomorrow").map((x) => [x[0], x[1]]), [['out', '2026-12-23']]);
  assert.deepStrictEqual(g('make christmas cookies tomorrow').map((x) => [x[1], x[3]]), [['2026-12-23', 'Christmas cookies']], '"christmas" in a dish name stays');
  assert.deepStrictEqual(g("let's make lechon for noche buena", WED16), [], 'next week, not planned yet: the chat');
  assert.deepStrictEqual(g("let's make adobo on new year's eve"), [], 'past this week: the chat');
});
test('837: use-by dates ("expires on the 20th", "good until December 22", "12/30", "Jan 3"), "that we need to use by Friday" / "to use by Friday" tails, weekdays in a "that needs using by <day>" tail, and gallons / quarts', () => {
  const WED = new Date(2026, 11, 16, 10, 0);
  const g = (t) => V.parse(t, { now: WED }).actions.map((a) => [a.kind, a.items.map((i) => [i.qty, i.unit, i.name, i.soon])]);
  assert.deepStrictEqual(g('the chicken expires on the 20th'), [['have', [[null, '', 'chicken', 4]]]]);
  assert.deepStrictEqual(g('the yogurt is good until december 22')[0][1][0][3], 6);
  assert.deepStrictEqual(g('the cheese expires 12/30')[0][1][0][3], 14);
  assert.deepStrictEqual(g('the milk expires on jan 3')[0][1][0][3], 18, 'next year');
  assert.deepStrictEqual(g('we bought chicken thighs that we need to use by the 19th'), [['have', [[null, '', 'chicken thighs', 3]]]]);
  assert.deepStrictEqual(g('we bought chicken thighs that need to be used by saturday')[0][1][0][3], 3, 'the weekday counts (was always 2)');
  assert.deepStrictEqual(g('we have spinach to use by friday'), [['have', [[null, '', 'spinach', 2]]]]);
  assert.deepStrictEqual(g('we have a gallon of milk'), [['have', [[1, 'gallon', 'milk', null]]]]);
  assert.deepStrictEqual(g('we have 2 quarts of strawberries')[0][1][0].slice(0, 3), [2, 'quart', 'strawberries']);
  assert.deepStrictEqual(g('the eggs expire tomorrow')[0][1][0][3], 1, 'unchanged');
});
test('838: "we\'re bringing pancit to lola\'s on Christmas Eve" / "I\'ll bring a salad to the party on Saturday" -> Out / party "Bringing: <dish> to <place>"; dinner on 24-26 Dec sets the feast\'s Holiday mark (bring / out); undo takes it back', () => {
  const TUE = new Date(2026, 11, 22, 10, 0);
  const P = require('../../../app/www/modules/cook/cook-plan.js');
  const s = K.defaults(); K.ensureWeekPlan(s, TUE);
  const g = (t) => V.parse(t, { now: TUE, plan: s.plan.days }).actions.map((a) => [a.status, a.date, a.meal, a.note]);
  assert.deepStrictEqual(g("we're bringing pancit to lola's on christmas eve"), [['out', '2026-12-24', 'dinner', "Bringing: pancit to Lola's"]]);
  assert.deepStrictEqual(g("we'll bring lumpia to lola's on christmas eve"), [['out', '2026-12-24', 'dinner', "Bringing: lumpia to Lola's"]], 'was a meal "Bring lumpia to lola\'s"');
  assert.deepStrictEqual(g("we're bringing leche flan to tita's house for christmas dinner"), [['out', '2026-12-25', 'dinner', "Bringing: leche flan to Tita's"]]);
  assert.deepStrictEqual(g("i'm bringing a salad to the party on saturday"), [['out', '2026-12-26', 'dinner', 'Bringing: salad to the party']]);
  assert.deepStrictEqual(g("i'll bring some cookies to the potluck tomorrow"), [['out', '2026-12-23', 'dinner', 'Bringing: cookies to the potluck']]);
  assert.deepStrictEqual(g("we need to bring it to lola's tomorrow"), [], 'no dish: the chat');
  // apply on Christmas Eve: dinner out with the note, and the Holiday mark Bringing a dish; undo puts both back
  const before = JSON.parse(JSON.stringify(s.plan.days['2026-12-24'].dinner));
  const done = V.apply(s, V.parse("we're bringing pancit to lola's on christmas eve", { now: TUE, plan: s.plan.days }), TUE);
  assert.strictEqual(s.plan.days['2026-12-24'].dinner.status, 'out');
  assert.strictEqual(s.plan.days['2026-12-24'].dinner.note, "Bringing: pancit to Lola's");
  assert.deepStrictEqual(P.get(s).days['2026-12-24'].holiday, { kind: 'bring', note: "pancit to Lola's" });
  assert.strictEqual(V.undo(s, done), true);
  assert.deepStrictEqual(s.plan.days['2026-12-24'].dinner, before);
  assert.strictEqual(P.get(s).days['2026-12-24'], undefined);
  // "we'll be at lola's on christmas eve": the mark is At someone's place
  V.apply(s, V.parse("we'll be at lola's on christmas eve", { now: TUE, plan: s.plan.days }), TUE);
  assert.deepStrictEqual(P.get(s).days['2026-12-24'].holiday, { kind: 'out', note: "Lola's" });
  // another day, or lunch: no Holiday mark
  V.apply(s, V.parse("i'll bring some cookies to the potluck tomorrow", { now: TUE, plan: s.plan.days }), TUE);
  assert.strictEqual(s.plan.days['2026-12-23'].dinner.status, 'out');
  assert.strictEqual((P.get(s).days['2026-12-23'] || {}).holiday, undefined);
});
test('836: "the adobo went bad" (a cooked dish) counts as waste this week; undo takes the count back', () => {
  const now = new Date(2026, 11, 16, 19, 0);
  const P = require('../../../app/www/modules/cook/cook-plan.js');
  const s = K.defaults(); K.ensureWeekPlan(s, now);
  P.setCooked(s, '2026-12-14', 'dinner', 'Adobo', 3, new Date(2026, 11, 14, 19, 0));
  const done = V.apply(s, V.parse('the adobo went bad', { now }), now);
  assert.deepStrictEqual(P.wasteCount(s, now), { servings: 3, lastWeek: 0, items: 0 });
  assert.strictEqual(V.undo(s, done), true);
  assert.deepStrictEqual(P.wasteCount(s, now), { servings: 0, lastWeek: 0, items: 0 });
  assert.strictEqual(P.get(s).cooked[0].servings, 3);
});
test('841: waste phrasings: "the pancit smells off", "the tinola spoiled", "the milk expired yesterday", "we threw out the expired yogurt", "binned the leftover tinola" -> gone (a cooked dish counts as waste); "we finished the adobo" / "the chicken expires on the 20th" never do', () => {
  const now = new Date(2026, 11, 16, 19, 0);
  const P = require('../../../app/www/modules/cook/cook-plan.js');
  const run = (t) => {
    const s = K.defaults(); K.ensureWeekPlan(s, now);
    P.setCooked(s, '2026-12-14', 'dinner', 'Adobo', 3, new Date(2026, 11, 14, 19, 0));
    P.setCooked(s, '2026-12-15', 'dinner', 'Tinola', 2, new Date(2026, 11, 15, 19, 0));
    P.setCooked(s, '2026-12-16', 'lunch', 'Pancit', 2, new Date(2026, 11, 16, 12, 0));
    const r = V.parse(t, { now, cooked: P.cookedList(s, now) });
    V.apply(s, r, now);
    return [r.actions.map((a) => a.kind + ':' + (a.items || []).map((i) => i.name).join('/')).join(' '), P.wasteCount(s, now).servings];
  };
  assert.deepStrictEqual(run('the pancit smells off'), ['gone:pancit', 2]);
  assert.deepStrictEqual(run('the tinola spoiled'), ['gone:tinola', 2]);
  assert.deepStrictEqual(run('the pancit has spoiled'), ['gone:pancit', 2]);
  assert.deepStrictEqual(run('binned the leftover tinola'), ['gone:leftover tinola', 2]);
  assert.deepStrictEqual(run('the milk expired yesterday'), ['gone:milk', 0]);
  assert.deepStrictEqual(run('we threw out the expired yogurt'), ['gone:yogurt', 0]);
  assert.deepStrictEqual(run('the sinigang tastes funny so we threw it out')[0], 'gone:sinigang');
  assert.deepStrictEqual(run('we finished the adobo'), ['ate:', 0]);
  assert.strictEqual(run('the chicken expires on the 20th')[0].split(':')[0], 'have');
});
test('839: "we\'ll be at lola\'s for media noche" -> Out / party on 31 Dec with the feast mark', () => {
  const now = new Date(2026, 11, 29, 10, 0);
  const P = require('../../../app/www/modules/cook/cook-plan.js');
  const s = K.defaults(); K.ensureWeekPlan(s, now);
  const r = V.parse("we'll be at lola's for media noche", { now, plan: s.plan.days });
  assert.deepStrictEqual(r.actions.map((a) => [a.status, a.date, a.meal]), [['out', '2026-12-31', 'dinner']]);
  V.apply(s, r, now);
  assert.deepStrictEqual(P.get(s).days['2026-12-31'].holiday, { kind: 'out', note: "Lola's" });
});
test('847: rows from his Google assistant: held for checking, cleaned, kept through validate, the sentence Tell Cooking checks', () => {
  const s = K.validate({}), now = new Date(2026, 11, 17, 15, 0);
  const x = V.assistAdd(s, 'food-log', { date: '2026-12-14', items: ['  pan de sal ', 'Eden cheese', ''], note: 'Recorded via assistant' }, 'food-log-1', now);
  assert.deepStrictEqual([x.kind, x.date, x.items], ['food-log', '2026-12-14', ['pan de sal', 'Eden cheese']]);
  assert.strictEqual(V.assistAdd(s, 'food-log', { date: '2026-12-14', items: ['x'] }, 'food-log-1', now), null, 'same id twice: once');
  assert.strictEqual(V.assistAdd(s, 'food-log', { items: [] }, 'e', now), null, 'no items: nothing');
  assert.strictEqual(V.assistAdd(s, 'other', { items: ['a'] }, 'o', now), null, 'only food-log / pantry-add');
  assert.strictEqual(V.assistAdd(s, 'food-log', { date: '2027-01-02', items: 'banana, yogurt and toast' }, 'f2', now).date, '2026-12-17', 'a future day is today');
  assert.deepStrictEqual(s.assist[1].items, ['banana', 'yogurt', 'toast'], 'a string list is split');
  assert.strictEqual(V.assistAdd(s, 'pantry-add', { date: 'soon', items: [{ name: 'spinach' }] }, 'p1', now).date, '2026-12-17', 'no day: today');
  assert.strictEqual(V.assistSentence(s.assist[0]), 'I had pan de sal and Eden cheese');
  assert.strictEqual(V.assistSentence(s.assist[1]), 'I had banana, yogurt and toast');
  assert.strictEqual(V.assistSentence(s.assist[2]), 'we have spinach');
  const r = parse(V.assistSentence(s.assist[0]), { now });
  assert.ok(r.actions.length === 1 && r.actions[0].kind === 'ate' && r.actions[0].who.join() === 'me', JSON.stringify(r.actions));
  const v = K.validate(JSON.parse(JSON.stringify(Object.assign({}, s, { assist: s.assist.concat([{ id: 'bad', kind: 'food-log', date: 'x', items: ['a'] }, null]) }))));
  assert.deepStrictEqual(v.assist.map((y) => y.id), ['food-log-1', 'f2', 'p1'], 'kept through validate; bad ones dropped');
  for (let i = 0; i < 14; i++) V.assistAdd(s, 'food-log', { items: ['x' + i] }, 'many' + i, now);
  assert.strictEqual(s.assist.length, 10, 'at most 10 held');
  assert.ok(V.assistDrop(s, 'many13') && !V.assistDrop(s, 'many13'));
  assert.match(V.assistHtml(s.assist.slice(0, 1).concat([{ id: 'q"<', kind: 'pantry-add', date: '2026-12-16', items: ['<b>'] }]), '2026-12-17'), /Fridge, yesterday:/);
});
console.log(n + ' tests passed');

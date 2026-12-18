/* Cooking & family nutrition logic tests (runs in 4 time zones via run-all.cjs). */
'use strict';
const assert = require('assert');
const K = require('../../../app/www/modules/cook/cook-core.js');
let n = 0;
function t(name, f) { f(); n++; console.log('ok', name); }

const now = new Date(2026, 10, 26, 12, 0); // Thu 2026-11-26

t('recipes: unique ids, beginner steps, ingredients, and {child} placeholders only', () => {
  const ids = new Set();
  assert.ok(K.RECIPES.length >= 12);
  for (const r of K.RECIPES) {
    assert.ok(!ids.has(r.id), 'dup ' + r.id); ids.add(r.id);
    assert.ok(r.title && r.mins > 0 && K.ALL_MEALS.includes(r.meal), r.id);
    assert.ok(Array.isArray(r.ingredients) && r.ingredients.length >= 2, r.id);
    assert.ok(Array.isArray(r.steps) && r.steps.length >= 1, r.id);
    assert.ok(r.babyNote && r.babyNote.includes('{child}'), r.id + ' mentions {child}');
  }
});

t('pantry: add, smart shelf life, dedupe by name, expiringSoon sorted soonest first', () => {
  const s = K.defaults();
  const a = K.addPantryItem(s, { name: 'Spinach', qty: 3, unit: 'cups', cat: 'produce', expiresInDays: 2 }, now);
  const b = K.addPantryItem(s, { name: 'Salmon', qty: 400, unit: 'g', cat: 'meat', expiresInDays: 1 }, now);
  const c = K.addPantryItem(s, { name: 'Rice', qty: 4, unit: 'cups', cat: 'pantry', expires: null }, now);
  assert.strictEqual(s.pantry.length, 3);
  assert.strictEqual(a.expires, '2026-11-28');
  assert.strictEqual(b.expires, '2026-11-27');
  assert.strictEqual(c.expires, null);
  // dedupe updates existing item in place
  K.addPantryItem(s, { name: 'spinach', qty: 4, unit: 'cups', cat: 'produce', expiresInDays: 2 }, now);
  assert.strictEqual(s.pantry.length, 3);
  assert.strictEqual(s.pantry.find((x) => x.id === a.id).qty, 4);
  const soon = K.expiringSoon(s, now, 3);
  assert.deepStrictEqual(soon.map((x) => [x.item.name, x.daysLeft]), [['Salmon', 1], ['Spinach', 2]]);
  const matches = K.matchExpiring(s, now, 3);
  assert.strictEqual(matches[0].recipe.id, 'salmon-tray', 'salmon + spinach recipe ranks #1');
  assert.deepStrictEqual(matches[0].hits.sort(), ['Salmon', 'Spinach']);
  // marking out removes from expiringSoon
  K.updatePantryStatus(s, b.id, 'out', now);
  assert.deepStrictEqual(K.expiringSoon(s, now, 3).map((x) => x.item.name), ['Spinach']);
  assert.strictEqual(K.removePantryItem(s, b.id), true);
  assert.strictEqual(s.pantry.length, 2);
});

t('week plan: builds Mon-Sun, prioritizes expiring items, preserves made & mama slots on refresh', () => {
  const s = K.defaults();
  K.addPantryItem(s, { name: 'salmon', qty: 400, unit: 'g', cat: 'meat', expiresInDays: 1 }, now);
  const plan = K.ensureWeekPlan(s, now);
  const days = K.weekDays(now);
  assert.strictEqual(plan.week, '2026-11-23');
  assert.strictEqual(days.length, 7);
  assert.strictEqual(plan.days['2026-11-26'].dinner.recipeId, 'salmon-tray', 'today dinner uses expiring salmon');

  K.markSlot(s, '2026-11-26', 'lunch', 'mama', 'Sinigang', now);
  K.markSlot(s, '2026-11-26', 'breakfast', 'made', '', now);
  K.ensureWeekPlan(s, now, { force: true });
  assert.strictEqual(s.plan.days['2026-11-26'].lunch.status, 'mama');
  assert.strictEqual(s.plan.days['2026-11-26'].lunch.note, 'Sinigang');
  assert.strictEqual(s.plan.days['2026-11-26'].breakfast.status, 'made');

  const swapped = K.swapSlot(s, '2026-11-26', 'dinner', null, now);
  assert.notStrictEqual(swapped.recipeId, 'salmon-tray');
});

t('deductRecipe: subtracts matching numeric quantities and steps down status when unitless', () => {
  const s = K.defaults();
  K.addPantryItem(s, { name: 'eggs', qty: 6, unit: 'pcs', cat: 'dairy', expiresInDays: 10 }, now);
  K.addPantryItem(s, { name: 'spinach', qty: 2, unit: 'cups', cat: 'produce', expiresInDays: 2 }, now);
  K.addPantryItem(s, { name: 'butter', status: 'plenty', cat: 'dairy', expiresInDays: 20 }, now);
  const res = K.deductRecipe(s, 'eggs-toast', now);
  assert.strictEqual(res.updated.length, 3);
  const eggs = s.pantry.find((x) => x.name === 'eggs');
  const spin = s.pantry.find((x) => x.name === 'spinach');
  const but = s.pantry.find((x) => x.name === 'butter');
  assert.deepStrictEqual([eggs.qty, eggs.status], [3, 'low']);
  assert.deepStrictEqual([spin.qty, spin.status], [0, 'out']);
  assert.strictEqual(but.status, 'low');
});

t('shoppingList & toggleBought: aggregates remaining planned meals, skips mama/made/plenty, bought adds to fridge', () => {
  const s = K.defaults();
  K.ensureWeekPlan(s, now);
  // Mark Fri-Sun as mama so only Thu remains planned
  for (const d of ['2026-11-27', '2026-11-28', '2026-11-29']) {
    for (const m of K.MEALS) K.markSlot(s, d, m, 'mama', '', now);
  }
  K.swapSlot(s, '2026-11-26', 'breakfast', 'eggs-toast', now);
  K.markSlot(s, '2026-11-26', 'lunch', 'mama', '', now);
  K.markSlot(s, '2026-11-26', 'dinner', 'made', '', now);
  // Already have plenty of butter
  K.addPantryItem(s, { name: 'butter', status: 'plenty', cat: 'dairy' }, now);

  const list = K.shoppingList(s, now);
  const names = list.map((x) => x.name);
  assert.ok(names.includes('eggs') && names.includes('spinach') && names.includes('bread'), names);
  assert.ok(!names.includes('butter'), 'already plenty in fridge');

  const spinItem = list.find((x) => x.name === 'spinach');
  assert.strictEqual(K.toggleBought(s, spinItem, now), true);
  assert.ok(s.pantry.some((x) => x.name === 'spinach' && x.status === 'plenty' && x.expires === '2026-11-30'), 'bought adds to fridge with 4-day shelf life');
  // Undo bought unmarks it
  assert.strictEqual(K.toggleBought(s, spinItem, now), false);
});

t('food logs: Me (portion + tags) and {child} (Offered vs Actually ate + 14-day summary)', () => {
  const s = K.defaults();
  assert.strictEqual(K.logMe(s, { text: '  ' }, now), null);
  assert.strictEqual(K.logChild(s, { offered: '' }, now), null);
  const m1 = K.logMe(s, { meal: 'dinner', text: 'Chicken & broccoli rice', portion: 'Large', tags: ['High protein', 'Workout fuel', 'BadTag'] }, now);
  assert.deepStrictEqual(m1.tags, ['High protein', 'Workout fuel']);
  assert.strictEqual(m1.portion, 'Large');
  const c1 = K.logChild(s, { meal: 'lunch', offered: 'Soft scrambled egg + avocado', ate: 'Most of it', note: 'loved avocado' }, now);
  K.logChild(s, { meal: 'dinner', offered: 'Steamed broccoli', ate: 'Refused / none' }, now);
  K.logChild(s, { meal: 'breakfast', offered: 'Old porridge', ate: 'All + more', date: '2026-10-01' }, now);
  assert.strictEqual(K.dayLogs(s, '2026-11-26').length, 3);
  const sum = K.childSummary(s, now);
  assert.strictEqual(sum.count, 2);
  assert.deepStrictEqual(sum.liked, ['Soft scrambled egg + avocado']);
  assert.deepStrictEqual(sum.refused, ['Steamed broccoli']);
  assert.strictEqual(K.removeLog(s, c1.id), true);
  assert.strictEqual(K.dayLogs(s, '2026-11-26').length, 2);
});

t('applyAiPlan & applyPhotoScan: merges AI recipes and fridge photo items cleanly', () => {
  const s = K.defaults();
  K.ensureWeekPlan(s, now);
  K.markSlot(s, '2026-11-26', 'lunch', 'mama', 'Adobo', now);
  const ok = K.applyAiPlan(s, {
    note: 'Use the chicken and spinach early this week.',
    days: [{
      date: '2026-11-26',
      breakfast: { recipeId: 'oatmeal-pb', title: 'Warm protein oatmeal with banana & peanut butter' },
      lunch: { title: 'Should not overwrite Mama slot' },
      dinner: {
        title: 'Simple garlic tilapia & rice', mins: 20, protein: '~35 g protein',
        babyNote: 'Plain flaked tilapia for {child}.',
        ingredients: [{ name: 'tilapia', qty: 400, unit: 'g', cat: 'meat' }],
        steps: ['Pan sear tilapia 4 min per side.', 'Serve with warm rice.']
      }
    }]
  }, now);
  assert.strictEqual(ok, true);
  assert.strictEqual(s.plan.source, 'ai');
  assert.strictEqual(s.plan.note, 'Use the chicken and spinach early this week.');
  assert.strictEqual(s.plan.days['2026-11-26'].lunch.status, 'mama', 'mama slot preserved');
  assert.strictEqual(s.plan.days['2026-11-26'].dinner.title, 'Simple garlic tilapia & rice');
  assert.ok(K.recipeById(s, s.plan.days['2026-11-26'].dinner.recipeId), 'custom AI recipe stored');

  K.addPantryItem(s, { name: 'milk', qty: 2, unit: 'cups', cat: 'dairy', expiresInDays: 5 }, now);
  const ph = K.applyPhotoScan(s, [
    { name: 'milk', qty: 0.5, unit: 'liters', status: 'low', cat: 'dairy', expiresInDays: 3 },
    { name: 'broccoli', qty: 1, unit: 'head', status: 'plenty', cat: 'produce', expiresInDays: 4 }
  ], now);
  assert.deepStrictEqual(ph, { added: 1, updated: 1 });
  assert.strictEqual(s.pantry.find((x) => x.name === 'milk').status, 'low');
  assert.ok(s.pantry.some((x) => x.name === 'broccoli'));
});

t('validate: round-trips clean state and strips corrupt dates/entries', () => {
  const s = K.defaults();
  K.addPantryItem(s, { name: 'eggs', qty: 6, unit: 'pcs', cat: 'dairy', expiresInDays: 10 }, now);
  K.ensureWeekPlan(s, now);
  K.logMe(s, { text: 'Eggs & toast', meal: 'breakfast', portion: 'Regular', tags: ['High protein'] }, now);
  K.logChild(s, { offered: 'Soft egg', ate: 'Most of it', meal: 'breakfast' }, now);
  const raw = JSON.parse(JSON.stringify(s));
  raw.pantry.push(null, { name: '', status: 'plenty' }, { name: 'bad-exp', expires: '2026-02-30' });
  raw.logs.push(null, { who: 'me', date: '2026-02-30', text: 'bad date' }, { who: 'alien', date: '2026-11-26', text: 'x' });
  const v = K.validate(raw);
  assert.strictEqual(v.pantry.length, 2);
  assert.strictEqual(v.pantry[1].expires, null, 'impossible date dropped');
  assert.strictEqual(v.logs.length, 2);
  assert.strictEqual(K.validate(null), null);
});

t('a log day in an earlier week never replaces this week\'s plan (made / Mama cooked marks stay)', () => {
  const s = K.defaults();
  K.ensureWeekPlan(s, now);
  const wk = s.plan.week, tue = '2026-11-24';
  K.markSlot(s, tue, 'dinner', 'mama', '', now);
  K.ensureWeekPlan(s, new Date(2026, 10, 22, 12, 0)); // Sunday of last week (Log for an earlier day)
  assert.strictEqual(s.plan.week, wk);
  assert.strictEqual(s.plan.days[tue].dinner.status, 'mama');
  K.ensureWeekPlan(s, new Date(2026, 11, 1, 12, 0)); // next week: a new plan
  assert.strictEqual(s.plan.week, '2026-11-30');
});

t('sameFood: whole words; a describing word before or a cut after still matches, a different food does not', () => {
  const yes = [['chicken thighs', 'chicken'], ['Chicken breasts', 'chicken'], ['boneless skinless chicken thighs', 'chicken'], ['red lentils', 'lentils'], ['ground beef', 'beef'], ['broccoli florets', 'broccoli'], ['baby spinach', 'spinach'], ['tomatoes', 'tomato'], ['eggs', 'egg'], ['greek yogurt', 'yogurt'], ['frozen peas', 'peas']];
  yes.push(['blueberries', 'berries'], ['strawberries', 'berries'], ['garlic cloves', 'garlic'], ['onion, diced', 'onion'], ['garlic (minced)', 'garlic'], ['cherry tomatoes, halved', 'cherry tomatoes'], ['sweet onion', 'onion'], ['corn tortillas', 'tortilla'], ['baking potatoes', 'potato'], ['canned tuna', 'tuna']);
  const no = [['blueberries', 'strawberries'], ['pineapple', 'apple'], ['fish sauce', 'fish'], ['bell pepper', 'pepper'],
    ['peanut butter', 'butter'], ['chicken broth', 'chicken'], ['tomato sauce', 'tomato'], ['sweet potato', 'potatoes'], ['oat milk', 'milk'], ['rice noodles', 'rice'], ['cream cheese', 'cheese'], ['egg noodles', 'eggs'], ['carrots', 'car']];
  // 577: names Claude writes: brackets, sizes, " - diced", "x2"; green / spring onions are not onions
  yes.push(['chicken thighs (bone-in)', 'Chicken thigh'], ['onions (medium)', 'onion'], ['bone-in chicken thighs', 'chicken thigh'], ['large eggs', 'egg'],
    ['tomatoes - diced', 'tomato'], ['salmon fillets x2', 'salmon'], ['salmon fillets x 2', 'salmon fillet'], ['eggs (large)', 'eggs'], ['ground pork (lean)', 'pork'], ['2% milk', 'milk']);
  no.push(['green onions', 'onion'], ['spring onions', 'onions'], ['green onions (scallions)', 'onion'], ['coconut water', 'water'], ['garlic powder', 'garlic'], ['onion powder', 'onion']);
  // 585: Filipino names with the English in brackets or after a slash; brackets never match brackets
  yes.push(['kangkong (water spinach)', 'kangkong'], ['kangkong (water spinach)', 'water spinach'], ['sitaw / long beans', 'sitaw'], ['sitaw / long beans', 'long beans'],
    ['patis (fish sauce)', 'fish sauce'], ['pechay / bok choy', 'bok choy'], ['shrimp paste (bagoong)', 'bagoong'], ['malunggay leaves', 'malunggay']);
  no.push(['calamansi', 'lime'], ['bagoong', 'shrimp'], ['salt (optional)', 'pepper (optional)'], ['eggs (large)', 'potatoes (large)'], ['patis (fish sauce)', 'fish']);
  for (const [a, b] of yes) { assert.strictEqual(K.sameFood(a, b), true, a + ' ~ ' + b); assert.strictEqual(K.sameFood(b, a), true, b + ' ~ ' + a); }
  for (const [a, b] of no) { assert.strictEqual(K.sameFood(a, b), false, a + ' !~ ' + b); assert.strictEqual(K.sameFood(b, a), false, b + ' !~ ' + a); }
});

t('Made it on a recipe with peanut butter leaves the butter alone; peanut butter still goes on the shopping list', () => {
  const s = K.defaults();
  K.addPantryItem(s, { name: 'butter', qty: 1, unit: 'pack', cat: 'dairy', status: 'plenty' }, now);
  K.addPantryItem(s, { name: 'tomato', qty: 4, unit: 'pcs', cat: 'produce', status: 'plenty' }, now);
  const r = K.RECIPES.find((x) => x.ingredients.some((i) => i.name === 'peanut butter'));
  K.deductRecipe(s, r.id, now);
  assert.strictEqual(s.pantry.find((p) => p.name === 'butter').status, 'plenty');
  // this week's only planned meals: the peanut-butter one and one with tomato sauce (butter and tomato are plenty)
  K.ensureWeekPlan(s, now);
  Object.values(s.plan.days).forEach((day) => Object.keys(day).forEach((m) => { day[m].status = 'made'; }));
  const ts = K.RECIPES.find((x) => x.ingredients.some((i) => i.name === 'tomato sauce'));
  s.plan.days['2026-11-27'].breakfast = { recipeId: r.id, title: r.title, status: 'planned', note: '' };
  s.plan.days['2026-11-27'].dinner = { recipeId: ts.id, title: ts.title, status: 'planned', note: '' };
  const names = K.shoppingList(s, now).map((x) => x.name);
  assert.ok(names.includes('peanut butter'), 'peanut butter to buy: ' + names);
  assert.ok(names.includes('tomato sauce'), 'tomato sauce to buy: ' + names);
  assert.ok(!names.includes('butter') && !names.includes('tomato'));
});

t('583: shopping list vs the fridge with names Claude writes: green onions still to buy with onions plenty; bone-in thighs, patis covered', () => {
  const s = K.defaults();
  K.addPantryItem(s, { name: 'Onion', qty: 5, unit: 'pcs', cat: 'produce', status: 'plenty' }, now);
  K.addPantryItem(s, { name: 'Chicken thigh', qty: 8, unit: 'pcs', cat: 'meat', status: 'plenty' }, now);
  K.addPantryItem(s, { name: 'fish sauce', qty: 1, unit: 'bottle', cat: 'pantry', status: 'plenty' }, now);
  K.addPantryItem(s, { name: 'Garlic', qty: 1, unit: 'head', cat: 'produce', status: 'low' }, now);
  K.ensureWeekPlan(s, now);
  Object.values(s.plan.days).forEach((day) => Object.keys(day).forEach((m) => { day[m].status = 'made'; }));
  s.aiRecipes['ai-2026-11-27-dinner'] = { id: 'ai-2026-11-27-dinner', title: 'Chicken tinola', meal: 'dinner', mins: 40, protein: '', babyNote: '', tip: '', steps: ['a'],
    ingredients: [{ name: 'chicken thighs (bone-in)', qty: 1, unit: 'kg', cat: 'meat' }, { name: 'green onions', qty: 2, unit: 'pcs', cat: 'produce' },
      { name: 'onions (medium)', qty: 1, unit: 'pcs', cat: 'produce' }, { name: 'patis (fish sauce)', qty: 2, unit: 'tbsp', cat: 'pantry' }, { name: 'garlic cloves', qty: 4, unit: 'pcs', cat: 'produce' }] };
  s.plan.days['2026-11-27'].dinner = { recipeId: 'ai-2026-11-27-dinner', title: 'Chicken tinola', status: 'planned', note: '' };
  const list = K.shoppingList(s, now), names = list.map((x) => x.name);
  assert.ok(names.includes('green onions'), 'green onions to buy: ' + names);
  assert.ok(!names.some((n) => /^onions|chicken|patis/.test(n)), 'onions, thighs and patis are plenty: ' + names);
  assert.strictEqual((list.find((x) => /garlic/.test(x.name)) || {}).haveStatus, 'low', 'garlic running low: ' + names);
});

t('597: a count or size in a photo item\'s name moves out of it; grades and odd names stay', () => {
  const r = K.cleanPhotoItems([{ name: 'eggs (x12)' }, { name: '12 eggs' }, { name: 'milk 2L' }, { name: 'chicken 1.5 kg' }, { name: '2% milk' }, { name: '5-spice powder' },
    { name: 'pechay / bok choy' }, { name: 'eggs x 6', qty: 10 }, { name: '7 Up' }, { name: '500 g ground pork' }, { name: 'Greek yogurt 750g', amount: '1 tub' }, { name: 'x2' }]);
  assert.deepStrictEqual(r.map((x) => [x.name, x.qty, x.amount]), [['eggs', 12, undefined], ['eggs', 12, undefined], ['milk', undefined, '2L'], ['chicken', undefined, '1.5 kg'],
    ['2% milk', undefined, undefined], ['5-spice powder', undefined, undefined], ['pechay / bok choy', undefined, undefined], ['eggs', 10, undefined], ['7 Up', undefined, undefined],
    ['500 g ground pork', undefined, undefined], ['Greek yogurt', undefined, '1 tub'], ['x2', undefined, undefined]]);
  // 602: half a cabbage
  const h = K.cleanPhotoItems([{ name: '1/2 cabbage' }, { name: '½ cabbage' }, { name: '¼ watermelon', qty: 1 }, { name: '1/2 cup rice' }]);
  assert.deepStrictEqual(h.map((x) => [x.name, x.qty]), [['cabbage', 0.5], ['cabbage', 0.5], ['watermelon', 1], ['1/2 cup rice', undefined]]);
});

t('599: one food written differently by two recipes is one shopping line (onions (medium) / onion, eggs / egg, sitaw / long beans); green onions stay apart', () => {
  const s = K.defaults();
  K.ensureWeekPlan(s, now);
  Object.values(s.plan.days).forEach((day) => Object.keys(day).forEach((m) => { day[m].status = 'made'; }));
  const add = (id, ings) => { s.aiRecipes[id] = { id, title: id, meal: 'dinner', mins: 30, protein: '', babyNote: '', tip: '', steps: ['a'], ingredients: ings }; };
  add('ai-2026-11-27-dinner', [{ name: 'onions (medium)', qty: 1, unit: 'pcs', cat: 'produce' }, { name: 'eggs', qty: 2, unit: 'pcs', cat: 'dairy' }, { name: 'sitaw / long beans', qty: 200, unit: 'g', cat: 'produce' }, { name: 'green onions', qty: 2, unit: 'pcs', cat: 'produce' }]);
  add('ai-2026-11-28-dinner', [{ name: 'onion', qty: 2, unit: 'pcs', cat: 'produce' }, { name: 'egg', qty: 1, unit: '', cat: 'dairy' }, { name: 'long beans', qty: 300, unit: 'g', cat: 'produce' }]);
  s.plan.days['2026-11-27'].dinner = { recipeId: 'ai-2026-11-27-dinner', title: 'A', status: 'planned', note: '' };
  s.plan.days['2026-11-28'].dinner = { recipeId: 'ai-2026-11-28-dinner', title: 'B', status: 'planned', note: '' };
  const list = K.shoppingList(s, now);
  const by = (re) => list.filter((x) => re.test(x.name));
  assert.strictEqual(by(/^onions? ?(\(|$)/).length, 1, JSON.stringify(list.map((x) => x.name)));
  assert.strictEqual(by(/^onions? ?(\(|$)/)[0].qty, 3);
  assert.deepStrictEqual(by(/^onions? ?(\(|$)/)[0].meals, ['ai-2026-11-27-dinner', 'ai-2026-11-28-dinner'], '608: each meal named once');
  assert.strictEqual(by(/^eggs?$/).length, 1); assert.strictEqual(by(/^eggs?$/)[0].qty, 3);
  assert.strictEqual(by(/long beans/).length, 1); assert.strictEqual(by(/long beans/)[0].qty, 500);
  assert.strictEqual(by(/green onions/).length, 1, 'green onions are their own line');
  // 607: ticked bought, the tick stays when the other recipe's spelling comes first; unticking clears it (and an old-style tick)
  const onion = by(/^onions? ?(\(|$)/)[0];
  assert.strictEqual(K.toggleBought(s, onion, now), true);
  const wk = Object.keys(s.bought)[0];
  s.bought[wk]['eggs'] = true; // a tick from before 607, by the exact name
  s.plan.days['2026-11-27'].dinner = { recipeId: 'ai-2026-11-28-dinner', title: 'B', status: 'planned', note: '' };
  s.plan.days['2026-11-28'].dinner = { recipeId: 'ai-2026-11-27-dinner', title: 'A', status: 'planned', note: '' };
  const l2 = K.shoppingList(s, now), on2 = l2.find((x) => /^onions? ?(\(|$)/.test(x.name));
  assert.ok(on2.bought, 'still ticked: ' + on2.name);
  assert.strictEqual(K.toggleBought(s, on2, now), false);
  assert.ok(!Object.keys(s.bought[wk]).some((k) => /onion/.test(k)), 'unticked: ' + JSON.stringify(s.bought[wk]));
  delete s.bought[wk].eggs;
  s.bought[wk].egg = true; // an old-style tick under the first recipe's exact name still reads
  assert.ok(K.shoppingList(s, now).find((x) => /^eggs?$/.test(x.name)).bought);
  const lb = l2.find((x) => /long beans/.test(x.name));
  K.toggleBought(s, lb, now);
  assert.ok(Object.keys(s.bought[wk]).includes('=sitaw') && Object.keys(s.bought[wk]).includes('=long bean'), JSON.stringify(s.bought[wk]));
});

t('613: unticking a shopping-list item undoes what the tick put in the fridge (new item removed, an existing one restored), unless he changed it since', () => {
  const s = K.defaults();
  K.addPantryItem(s, { name: 'garlic', qty: 1, unit: 'head', cat: 'produce', status: 'low' }, now);
  K.ensureWeekPlan(s, now);
  Object.values(s.plan.days).forEach((day) => Object.keys(day).forEach((m) => { day[m].status = 'made'; }));
  s.aiRecipes['ai-x'] = { id: 'ai-x', title: 'X', meal: 'dinner', mins: 30, protein: '', babyNote: '', tip: '', steps: ['a'], ingredients: [{ name: 'carrots', qty: 3, unit: 'pcs', cat: 'produce' }, { name: 'garlic', qty: 4, unit: 'cloves', cat: 'produce' }, { name: 'celery', qty: 2, unit: 'pcs', cat: 'produce' }] };
  s.plan.days['2026-11-27'].dinner = { recipeId: 'ai-x', title: 'X', status: 'planned', note: '' };
  const find = (re) => K.shoppingList(s, now).find((x) => re.test(x.name));
  const later = new Date(now.getTime() + 60000);
  assert.strictEqual(K.toggleBought(s, find(/carrot/), now), true);
  assert.strictEqual(K.toggleBought(s, find(/garlic/), now), true);
  assert.strictEqual(s.pantry.find((p) => p.name === 'garlic').status, 'plenty');
  // a reload in between (validate) keeps what to undo
  const v = K.validate(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(K.toggleBought(v, K.shoppingList(v, later).find((x) => /carrot/.test(x.name)), later), false);
  assert.ok(!v.pantry.some((p) => /carrot/.test(p.name)), 'the carrots the tick added are gone');
  assert.ok(K.shoppingList(v, later).find((x) => /carrot/.test(x.name)), 'carrots back on the list');
  K.toggleBought(v, K.shoppingList(v, later).find((x) => /garlic/.test(x.name)), later);
  const g = v.pantry.find((p) => p.name === 'garlic');
  assert.deepStrictEqual([g.status, g.qty, g.unit], ['low', 1, 'head'], 'garlic as it was');
  // changed in the fridge after the tick: unticking leaves it
  assert.strictEqual(K.toggleBought(v, find.call(null, /celery/) && K.shoppingList(v, later).find((x) => /celery/.test(x.name)), later), true);
  const c = v.pantry.find((p) => /celery/.test(p.name));
  K.updatePantryStatus(v, c.id, 'low', new Date(later.getTime() + 60000));
  K.toggleBought(v, K.shoppingList(v, later).find((x) => /celery/.test(x.name)), later);
  assert.ok(v.pantry.find((p) => /celery/.test(p.name)), 'his fridge change stays');
});

t('AI plan: a null or odd ingredient is skipped, not a crash', () => {
  const s = K.defaults();
  const ok = K.applyAiPlan(s, { days: [{ dinner: { title: 'Rice bowl', steps: ['Cook rice'], ingredients: [null, 7, 'rice', { name: 'eggs', qty: 2 }] } }] }, now);
  assert.ok(ok);
  const r = Object.values(s.aiRecipes)[0];
  assert.deepStrictEqual(r.ingredients.map((x) => x.name), ['rice', 'eggs']);
  const v = K.validate(JSON.parse(JSON.stringify(Object.assign({}, s, { aiRecipes: { x: Object.assign({}, r, { ingredients: [null, { name: 'milk' }] }) } }))));
  assert.deepStrictEqual(v.aiRecipes.x.ingredients.map((x) => x.name), ['milk']);
});

t('validate keeps the AI recipes this week\'s plan uses (and the newest), and a waiting photo scan', () => {
  const s = K.defaults();
  K.ensureWeekPlan(s, now);
  for (let w = 0; w < 3; w++) for (let d = 0; d < 7; d++) for (const m of ['breakfast', 'lunch', 'dinner']) {
    const date = K.iso(new Date(2026, 10, 9 + 7 * w + d)), id = 'ai-' + date + '-' + m;
    s.aiRecipes[id] = { id, title: 'AI ' + date + ' ' + m, meal: m, mins: 20, protein: '', babyNote: '', tip: '', ingredients: [{ name: 'rice', qty: 1, unit: '', cat: 'pantry' }], steps: ['a'] };
    if (w === 2) s.plan.days[date] = Object.assign(s.plan.days[date] || {}, { [m]: { recipeId: id, title: 'AI', status: 'planned', note: '' } });
  }
  assert.strictEqual(Object.keys(s.aiRecipes).length, 63);
  const v = K.validate(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(Object.keys(v.aiRecipes).length, 40);
  Object.keys(v.plan.days).forEach((day) => ['breakfast', 'lunch', 'dinner'].forEach((m) => { const x = v.plan.days[day][m]; if (x && /^ai-/.test(x.recipeId)) assert.ok(v.aiRecipes[x.recipeId], 'kept ' + x.recipeId); }));
  assert.ok(v.aiRecipes['ai-2026-11-22-dinner'] && !v.aiRecipes['ai-2026-11-09-breakfast'], 'newest kept, oldest dropped');
  s.lastPhoto = { at: now.toISOString(), summary: 'Fridge', items: [null, { name: 'Milk', qty: '2', unit: 'L', status: 'low', cat: 'dairy', expiresInDays: 4 }, { name: '' }, { name: 'Kale', expiresInDays: 'x' }] };
  const v2 = K.validate(JSON.parse(JSON.stringify(s)));
  assert.deepStrictEqual(v2.lastPhoto.items, [{ name: 'Milk', qty: 2, unit: 'L', status: 'low', cat: 'dairy', expiresInDays: 4 }, { name: 'Kale' }]);
  assert.deepStrictEqual(K.cleanPhotoItems([{ name: 'Eggs', amount: ' 3 eggs left ' }, 'x']), [{ name: 'Eggs', amount: '3 eggs left' }], 'the plain amount stays');
  assert.strictEqual(v2.lastPhoto.summary, 'Fridge');
  assert.deepStrictEqual(K.validate(JSON.parse(JSON.stringify(v2))).lastPhoto, v2.lastPhoto, 'stable');
});

t('toddler portions: eggs cooked through, light tuna, low-sodium broth, no cucumber rounds for {child}', () => {
  assert.ok(!K.RECIPES.some((r) => /soft scrambled/i.test(r.babyNote)), 'no soft-scrambled egg for {child}');
  for (const r of K.RECIPES) {
    if (r.ingredients.some((i) => /cucumber/.test(i.name))) assert.ok(/strips|dice/.test(r.babyNote), r.id + ': how to cut her cucumber');
    if (r.ingredients.some((i) => /tuna/.test(i.name))) assert.ok(/light tuna/.test(r.babyNote), r.id + ': light tuna');
    if (r.ingredients.some((i) => /broth|stock/.test(i.name))) assert.ok(r.ingredients.some((i) => /low-sodium/.test(i.name)), r.id + ': low-sodium broth');
  }
});
t('Filipino family dishes: there, beginner-sized, {child} served before fish sauce / salty seasoning, pork cuts match "pork"', () => {
  const ids = ['tinola', 'arroz-caldo', 'monggo', 'sinigang', 'adobo', 'pancit'];
  for (const id of ids) {
    const r = K.recipeById(K.defaults(), id);
    assert.ok(r && r.filipino, id);
    assert.ok(r.steps.length >= 4 && r.steps.length <= 7 && r.mins <= 60, id + ' beginner-sized');
    const salty = r.ingredients.some((i) => /fish sauce|soy sauce|soup mix/.test(i.name));
    if (salty) assert.ok(/before|salty|only a spoon/.test(r.babyNote), id + ': her portion before the salty part');
    assert.ok(!/whole nut|popcorn|honey/i.test(r.babyNote), id);
  }
  assert.ok(K.sameFood('pork', 'pork shoulder') && K.sameFood('pork belly', 'pork') && !K.sameFood('pork', 'fish sauce'));
  for (const r of K.RECIPES.filter((x) => x.filipino)) {
    assert.ok(Array.isArray(r.words) && r.words.length >= 4, r.id + ' has its Tagalog words');
    for (const w of r.words) assert.ok(/^[a-z ]+$/.test(w.tl) && w.en && w.en.length < 30, r.id + ': ' + JSON.stringify(w));
  }
});
t('offline week plans: a recipe at most twice a week, no 45+ min dish on a workout day, and the weeks differ', () => {
  const seen = new Set();
  for (let w = 0; w < 8; w++) {
    const s = K.defaults(), now = new Date(2026, 10, 23 + 7 * w, 9);
    K.ensureWeekPlan(s, now);
    const cnt = {};
    K.weekDays(now).forEach((d, i) => ['breakfast', 'lunch', 'dinner'].forEach((m) => {
      const x = s.plan.days[d][m]; cnt[x.recipeId] = (cnt[x.recipeId] || 0) + 1;
      if ([0, 2, 4].includes(i)) assert.ok(K.recipeById(s, x.recipeId).mins < 45, 'week ' + w + ' ' + d + ' ' + m + ': ' + x.recipeId);
    }));
    assert.ok(Object.values(cnt).every((c) => c <= 2), JSON.stringify(cnt));
    seen.add(JSON.stringify(K.weekDays(now).map((d) => s.plan.days[d].dinner.recipeId)));
  }
  assert.ok(seen.size >= 4, 'dinners vary from week to week: ' + seen.size);
});
t('weekly AI plans for months keep at most 40 AI recipes, always the ones this week uses', () => {
  const s = K.defaults();
  for (let w = 0; w < 10; w++) {
    const now = new Date(2026, 10, 23 + 7 * w, 9);
    K.applyAiPlan(s, { days: K.weekDays(now).map((date) => ({ date, lunch: { title: 'L ' + date, steps: ['a'], ingredients: ['rice'] }, dinner: { title: 'D ' + date, steps: ['a'], ingredients: ['rice'] } })) }, now);
    const ids = Object.keys(s.aiRecipes);
    assert.ok(ids.length <= 40, 'week ' + w + ': ' + ids.length);
    K.weekDays(now).forEach((d) => ['lunch', 'dinner'].forEach((m) => assert.ok(s.aiRecipes[s.plan.days[d][m].recipeId], 'kept ' + d + ' ' + m)));
  }
});
t('earlier-day food logs stay newest-first chronologically, and toggleBought prunes older weeks to 4', () => {
  const s = K.defaults();
  const thu = new Date(2026, 10, 26, 18, 0), wed = new Date(2026, 10, 25, 18, 0), tue = new Date(2026, 10, 24, 12, 0);
  K.logMe(s, { date: '2026-11-26', meal: 'dinner', text: 'Thu dinner' }, thu);
  K.logChild(s, { date: '2026-11-24', meal: 'lunch', offered: 'Tue lunch', ate: 'Most of it' }, tue);
  K.logMe(s, { date: '2026-11-25', meal: 'dinner', text: 'Wed dinner' }, wed);
  assert.deepStrictEqual(s.logs.map((x) => x.date), ['2026-11-26', '2026-11-25', '2026-11-24'], 'newest date first even when backfilled');
  for (let w = 0; w < 6; w++) {
    K.toggleBought(s, { name: 'eggs', qty: 2, unit: 'pcs', cat: 'dairy', shelfDays: 21 }, new Date(2026, 9, 5 + w * 7, 12, 0));
  }
  assert.strictEqual(Object.keys(s.bought).length, 4, 'bought map stays capped at 4 newest weeks');
});
t('applyAiPlan week-boundary guard: rejects last week\'s dates on Monday and skips out-of-week entries', () => {
  const mon = new Date(2026, 10, 30, 9, 0); // Mon 2026-11-30 (week 2026-11-30..2026-12-06)
  const s = K.defaults();
  K.ensureWeekPlan(s, mon);
  const before = JSON.parse(JSON.stringify(s.plan));
  const stale = {
    note: 'Stale note from last week',
    days: [
      { date: '2026-11-23', dinner: { title: 'Old Mon', steps: ['a'], ingredients: ['rice'] } },
      { date: '2026-11-29', dinner: { title: 'Old Sun', steps: ['a'], ingredients: ['rice'] } }
    ]
  };
  assert.strictEqual(K.applyAiPlan(s, stale, mon), false, 'all out-of-week dates rejected');
  assert.deepStrictEqual(s.plan, before, 'this week plan untouched');
  assert.deepStrictEqual(s.aiRecipes, {}, 'no stale aiRecipes created');
  assert.strictEqual(K.applyAiPlan(s, { note: 'empty', days: [] }, mon), false, 'empty days rejected');
  assert.strictEqual(K.applyAiPlan(s, { days: [{ date: '2026-11-30', dinner: { title: '   ' } }] }, mon), false, 'blank meals rejected');

  // Mixed plan (last Sunday + this Monday): skips last Sunday, applies this Monday
  const mixed = {
    note: 'Fresh week',
    days: [
      { date: '2026-11-29', dinner: { title: 'Stale Sun', steps: ['a'], ingredients: ['rice'] } },
      { date: '2026-11-30', dinner: { title: 'Fresh Mon Curry', steps: ['Simmer'], ingredients: ['chicken'] } }
    ]
  };
  assert.strictEqual(K.applyAiPlan(s, mixed, mon), true);
  assert.strictEqual(s.plan.source, 'ai');
  assert.strictEqual(s.plan.days['2026-11-29'], undefined, 'out-of-week Sunday not written');
  assert.strictEqual(s.aiRecipes['ai-2026-11-29-dinner'], undefined, 'out-of-week AI recipe not written');
  assert.strictEqual(s.plan.days['2026-11-30'].dinner.title, 'Fresh Mon Curry');
});
t('applyAiPlan: days without dates fill this week by order only when the plan was asked for this week', () => {
  const mon = new Date(2026, 10, 30, 9), lastWeek = new Date(2026, 10, 27, 20);
  const plan = { days: [{ dinner: { title: 'Rice bowl', steps: ['Cook rice'], ingredients: ['rice'] } }] };
  const s1 = K.defaults();
  assert.strictEqual(K.applyAiPlan(s1, plan, mon, lastWeek.toISOString()), false, 'asked last week: refused');
  const s2 = K.defaults();
  assert.strictEqual(K.applyAiPlan(s2, plan, mon, new Date(2026, 10, 30, 8).toISOString()), true, 'asked this week: Monday');
  assert.strictEqual(s2.plan.days['2026-11-30'].dinner.title, 'Rice bowl');
  const s3 = K.defaults();
  assert.strictEqual(K.applyAiPlan(s3, plan, mon), true, 'no request time (asked just now from the PC): by order');
  const s4 = K.defaults();
  assert.strictEqual(K.applyAiPlan(s4, { days: [{ date: '2026-12-01', dinner: plan.days[0].dinner }] }, mon, lastWeek.toISOString()), true, 'dated days still count');
});

t('skipped ("Not making") meal slot drops from shoppingList and survives plan refresh, AI plan, and validate', () => {
  const s = K.defaults();
  K.ensureWeekPlan(s, now);
  for (const d of ['2026-11-27', '2026-11-28', '2026-11-29']) {
    for (const m of K.MEALS) K.markSlot(s, d, m, 'skipped', '', now);
  }
  K.swapSlot(s, '2026-11-26', 'breakfast', 'eggs-toast', now);
  K.markSlot(s, '2026-11-26', 'lunch', 'skipped', '', now);
  K.markSlot(s, '2026-11-26', 'dinner', 'skipped', '', now);
  const names = K.shoppingList(s, now).map((x) => x.name);
  assert.ok(names.includes('eggs') && names.includes('spinach'), 'planned breakfast stays on shopping list: ' + names);
  K.markSlot(s, '2026-11-26', 'breakfast', 'skipped', '', now);
  assert.deepStrictEqual(K.shoppingList(s, now), [], 'all skipped means empty shopping list');

  K.ensureWeekPlan(s, now, { force: true });
  assert.strictEqual(s.plan.days['2026-11-26'].dinner.status, 'skipped', 'survives force refresh');
  K.applyAiPlan(s, { days: [{ date: '2026-11-26', dinner: { title: 'Should not overwrite skipped', steps: ['a'], ingredients: ['rice'] }, lunch: { title: 'Also skipped', steps: ['a'], ingredients: ['rice'] } }] }, now);
  assert.strictEqual(s.plan.days['2026-11-26'].dinner.status, 'skipped', 'AI plan respects skipped slot');
  const v = K.validate(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(v.plan.days['2026-11-26'].dinner.status, 'skipped', 'validate preserves skipped status');
});

t('Cronometer nutrition targets & estimator: counts, no double-count, portions, {child} ate scale, 7d avg, custom foods & targets', () => {
  const CN = K.nutri;
  assert.ok(CN && CN.FOOD_DB.length >= 35, 'offline food database loaded');
  // 2 eggs + half avocado + peanut butter (must NOT double-count butter)
  const e1 = CN.estimateEntry({ who: 'me', text: '2 eggs, half avocado, peanut butter', portion: 'Regular' });
  assert.strictEqual(e1.matched, true);
  // the avocado serving is itself half an avocado (1/2 medium): "half avocado" is one serving, not a quarter
  const expKcal = 2 * CN.FOOD_BY.egg.nutri.kcal + 1 * CN.FOOD_BY.avocado.nutri.kcal + CN.FOOD_BY.pb.nutri.kcal;
  assert.strictEqual(Math.round(e1.nutri.kcal), Math.round(expKcal), 'exact count + no butter double-count');

  // Portion scaling for Me
  const sm = CN.estimateEntry({ who: 'me', text: 'Chicken & rice', portion: 'Small' });
  const lg = CN.estimateEntry({ who: 'me', text: 'Chicken & rice', portion: 'Large' });
  assert.ok(lg.nutri.kcal > sm.nutri.kcal * 1.6, 'Large scales higher than Small');

  // Filipino dish & recipeId matching
  const fil = CN.estimateEntry({ who: 'me', text: 'Sinigang', portion: 'Regular' });
  assert.strictEqual(fil.matched, true);
  assert.ok(fil.nutri.kcal >= 300 && fil.nutri.pro >= 20, 'Filipino dish estimated');
  const rec = CN.estimateEntry({ who: 'me', recipeId: 'salmon-tray', portion: 'Regular' });
  assert.strictEqual(rec.nutri.kcal, CN.RECIPE_NUTRI['salmon-tray'].kcal);

  // {child} scaling by Actually ate
  const cNone = CN.estimateEntry({ who: 'child', offered: 'Banana & oatmeal', ate: 'Refused / none' });
  const cHalf = CN.estimateEntry({ who: 'child', offered: 'Banana & oatmeal', ate: 'About half' });
  const cAll = CN.estimateEntry({ who: 'child', offered: 'Banana & oatmeal', ate: 'All + more' });
  assert.strictEqual(cNone.nutri.kcal, 0, 'Refused / none contributes 0');
  assert.ok(Math.abs(cHalf.nutri.kcal * 2 - cAll.nutri.kcal) < 1, 'About half is 50% of All + more');

  // State-level dailyNutrition, 7-day average, custom foods, and custom targets round-trip
  const s = K.defaults();
  const cf = K.addCustomFood(s, { name: 'Mama chicken sopas', serving: '1 bowl', kcal: 380, pro: 28, carb: 36, fat: 12 });
  assert.ok(cf && s.customFoods.length === 1);
  assert.ok(CN.searchFoods('sopas', 'all', s.customFoods).some((f) => f.id === 'custom:' + cf.id));
  K.logMe(s, { date: '2026-11-26', meal: 'lunch', text: 'Mama chicken sopas', portion: 'Regular' }, now);
  K.logMe(s, { date: '2026-11-24', meal: 'dinner', text: 'Chicken & rice', portion: 'Regular', nutri: { kcal: 620, pro: 42, carb: 60, fat: 16, fib: 4, iron: 3, ca: 40, vitc: 10, k: 500 } }, now);
  K.logChild(s, { date: '2026-11-26', meal: 'breakfast', offered: 'Egg & banana', ate: 'Most of it' }, now);

  const meDay = K.dailyNutrition(s, 'me', '2026-11-26', { range: 'day' });
  assert.strictEqual(meDay.totals.kcal, 380);
  assert.strictEqual(meDay.totals.pro, 28);
  const me7d = K.dailyNutrition(s, 'me', '2026-11-26', { range: '7d' });
  assert.strictEqual(me7d.days, 2, 'averages over logged days only');
  assert.strictEqual(me7d.totals.kcal, 500, '(380 + 620) / 2');

  const chDay = K.dailyNutrition(s, 'child', '2026-11-26', { range: 'day' });
  assert.strictEqual(chDay.entries, 1);
  assert.ok(chDay.totals.kcal > 0 && chDay.bars.length === CN.NUTRI_KEYS.length);

  K.setTargets(s, 'me', { kcal: 2500, pro: 150 });
  assert.strictEqual(K.dailyNutrition(s, 'me', '2026-11-26').targets.kcal, 2500);
  const v = K.validate(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(v.customFoods.length, 1, 'validate keeps customFoods');
  assert.strictEqual(v.targets.me.kcal, 2500, 'validate keeps custom targets');
  assert.strictEqual(K.removeCustomFood(v, cf.id), true);
  K.resetTargets(v, 'me');
  assert.strictEqual(K.dailyNutrition(v, 'me', '2026-11-26').targets.kcal, CN.DEFAULT_TARGETS.me.kcal);
  const vClean = K.validate(JSON.parse(JSON.stringify(v)));
  assert.strictEqual(vClean.customFoods, undefined, 'empty customFoods omitted from saved state');
  assert.strictEqual(vClean.targets, undefined, 'default targets omitted from saved state');

  // Task 353: custom food names ending in non-letters (%, !, )) still compute exact phraseIdx & countBefore
  const s2 = K.defaults();
  K.addCustomFood(s2, { name: 'Milk 2%', serving: '1 cup', kcal: 120, pro: 8, carb: 12, fat: 5 });
  K.addCustomFood(s2, { name: 'PB&J!', serving: '1 sandwich', kcal: 300, pro: 10, carb: 40, fat: 12 });
  K.addCustomFood(s2, { name: 'Mini bar (oat)', serving: '1 bar', kcal: 150, pro: 5, carb: 20, fat: 6 });
  const m2 = CN.estimateEntry({ who: 'me', text: '2 milk 2% and egg', portion: 'Regular' }, s2.customFoods);
  assert.strictEqual(Math.round(m2.nutri.kcal), 2 * 120 + CN.FOOD_BY.egg.nutri.kcal, '2 milk 2% + egg scaled accurately');
  const pbj = CN.estimateEntry({ who: 'me', text: '2 pb&j!!', portion: 'Regular' }, s2.customFoods);
  assert.strictEqual(Math.round(pbj.nutri.kcal), 600, '2 pb&j!! with trailing matching char scaled accurately');
  const bar = CN.estimateEntry({ who: 'me', text: 'half mini bar (oat)', portion: 'Regular' }, s2.customFoods);
  assert.strictEqual(Math.round(bar.nutri.kcal), 75, 'half mini bar (oat) scaled accurately');
});
t('AI plan: a Filipino dish may carry its Tagalog words (cleaned, at most 8); junk words are dropped; validate keeps them', () => {
  const s = K.defaults(), now = new Date(2026, 10, 26, 12);
  K.applyAiPlan(s, { days: [{ dinner: { title: 'Bistek', steps: ['a'], ingredients: ['beef'], words: [{ tl: 'Baka', en: 'beef' }, { tl: 'kalamansi', en: 'calamansi lime' }, { tl: '<b>x</b>', en: 'bad' }, { tl: 'sibuyas', en: '' }, null] } }, { lunch: { title: 'Rice', steps: ['a'] } }] }, now);
  const r = Object.values(s.aiRecipes).find((x) => x.title === 'Bistek');
  assert.deepStrictEqual(r.words, [{ tl: 'baka', en: 'beef' }, { tl: 'kalamansi', en: 'calamansi lime' }]);
  assert.ok(!('words' in Object.values(s.aiRecipes).find((x) => x.title === 'Rice')));
  const v = K.validate(JSON.parse(JSON.stringify(s)));
  assert.deepStrictEqual(Object.values(v.aiRecipes).find((x) => x.title === 'Bistek').words, r.words);
});
t('392: a count never carries to the next food; a recipe title keeps the other foods; picker logs scale with portion; 7-day average skips days with no estimate', () => {
  const CN = K.nutri, F = CN.FOOD_BY, me = (text, o) => CN.estimateEntry(Object.assign({ who: 'me', text, portion: 'Regular' }, o || {}), [], K.RECIPES).nutri.kcal;
  assert.strictEqual(Math.round(me('2 eggs rice')), 2 * F.egg.nutri.kcal + F.rice.nutri.kcal, '"2 eggs rice" is 2 eggs + 1 rice');
  assert.strictEqual(Math.round(me('3 eggs, rice')), 3 * F.egg.nutri.kcal + F.rice.nutri.kcal);
  assert.strictEqual(Math.round(me('half avocado toast')), Math.round(F.avocado.nutri.kcal + F.toast.nutri.kcal), 'half applies to the avocado only (its serving is half an avocado)');
  assert.strictEqual(Math.round(me('rice 2 eggs')), 2 * F.egg.nutri.kcal + F.rice.nutri.kcal);
  // the child's "Fill from dinner" + a chip: the recipe and the banana both count
  const ad = K.RECIPES.find((r) => r.id === 'adobo'), ch = (t) => CN.estimateEntry({ who: 'child', offered: t, ate: 'All' }, [], K.RECIPES).nutri.kcal;
  const alone = ch(ad.title + ' (soft, unsalted)'), withBanana = ch(ad.title + ' (soft, unsalted), Banana');
  assert.ok(alone > 0 && Math.abs(withBanana - alone - ch('Banana')) < 0.5, 'adobo + banana = adobo + banana (' + alone + ', ' + withBanana + ')');
  assert.strictEqual(Math.round(me(ad.title)), CN.RECIPE_NUTRI.adobo.kcal, 'a recipe title alone is that recipe, once');
  // picker logs (saved numbers) follow Small / Large like typed meals
  const n = { kcal: 144, pro: 12 };
  assert.ok(me('x', { nutri: n, portion: 'Large' }) > 144 && me('x', { nutri: n, portion: 'Small' }) < 144 && me('x', { nutri: n }) === 144);
  // 7-day average: a day with only "Mama's cooking" (no estimate) doesn't halve the average
  const s = K.defaults();
  K.logMe(s, { date: '2026-11-25', meal: 'lunch', text: 'rice', portion: 'Regular' }, now);
  K.logMe(s, { date: '2026-11-26', meal: 'dinner', text: 'Mama’s cooking', portion: 'Regular' }, now);
  const w = K.dailyNutrition(s, 'me', '2026-11-26', { range: '7d' });
  assert.strictEqual(w.totals.kcal, F.rice.nutri.kcal, 'averaged over the one day with an estimate');
  assert.strictEqual(w.days, 1);
  assert.strictEqual(w.unmatched, 1);
});

t('393: slotFood / slotLogged: a skipped dinner is no food, Mama-cooked is what she made, a logged slot is logged once', () => {
  const s = K.defaults();
  K.ensureWeekPlan(s, now);
  const date = '2026-11-26', planned = s.plan.days[date].dinner.title;
  assert.ok(planned && K.slotFood(s, date, 'dinner').text === planned);
  K.markSlot(s, date, 'dinner', 'skipped', '', now);
  assert.strictEqual(K.slotFood(s, date, 'dinner'), null, 'Not making: nothing to log or fill');
  assert.strictEqual(K.slotLogged(s, date, 'dinner'), false);
  K.markSlot(s, date, 'dinner', 'mama', 'Sinigang na baboy', now);
  assert.deepStrictEqual(K.slotFood(s, date, 'dinner'), { text: 'Sinigang na baboy', tags: ['Mama cooked'] }, 'what Mama made, not the planned recipe');
  K.markSlot(s, date, 'dinner', 'mama', '', now);
  assert.strictEqual(K.slotFood(s, date, 'dinner').text, 'Mama’s cooking');
  K.markSlot(s, date, 'dinner', 'made', undefined, now);
  const f = K.slotFood(s, date, 'dinner');
  assert.strictEqual(f.text, planned);
  assert.ok(f.recipeId, 'made: the recipe goes with the log');
  assert.strictEqual(K.slotLogged(s, date, 'dinner'), false);
  K.logMe(s, { date, meal: 'dinner', text: f.text, portion: 'Regular', recipeId: f.recipeId }, now);
  assert.strictEqual(K.slotLogged(s, date, 'dinner'), true);
  assert.strictEqual(K.slotLogged(s, '2026-11-27', 'dinner'), false, 'another day is not logged');
});

t('394: custom foods that differ only by symbols, or have non-Latin names, never overwrite each other', () => {
  const s = K.defaults();
  K.addCustomFood(s, { name: 'Milk 2%', kcal: 120 });
  K.addCustomFood(s, { name: 'Milk 2', kcal: 300 });
  K.addCustomFood(s, { name: '粥', kcal: 200 });
  K.addCustomFood(s, { name: '饺子', kcal: 400 });
  assert.deepStrictEqual(s.customFoods.map((x) => x.name + ':' + x.nutri.kcal).sort(), ['Milk 2%:120', 'Milk 2:300', '粥:200', '饺子:400'].sort());
  // the same name again (case, spaces) still updates the one food
  K.addCustomFood(s, { name: '  milk  2% ', kcal: 130 });
  assert.strictEqual(s.customFoods.length, 4);
  assert.strictEqual(s.customFoods.find((x) => x.name.trim().toLowerCase().replace(/\s+/g, ' ') === 'milk 2%').nutri.kcal, 130);
});

t('395: every bundled recipe has its own nutrition profile and no profile is orphaned', () => {
  const ids = K.RECIPES.map((r) => r.id), prof = Object.keys(K.nutri.RECIPE_NUTRI);
  assert.deepStrictEqual(ids.filter((id) => !K.nutri.RECIPE_NUTRI[id]), [], 'recipes without a profile');
  assert.deepStrictEqual(prof.filter((id) => ids.indexOf(id) < 0), [], 'profiles matching no recipe');
  for (const id of prof) { const n = K.nutri.RECIPE_NUTRI[id]; assert.ok(n.kcal >= 100 && n.kcal <= 900 && n.pro > 0, id); }
  // a made snack logs its own profile, not a guess from the title
  const snack = K.RECIPES.find((r) => r.id === 'snack-eggs');
  assert.strictEqual(K.nutri.estimateEntry({ who: 'me', recipeId: 'snack-eggs', text: snack.title, portion: 'Regular' }, [], K.RECIPES).nutri.kcal, K.nutri.RECIPE_NUTRI['snack-eggs'].kcal);
});

t('396: typed cup / tbsp / tsp amounts are measured against the food\'s own serving', () => {
  const CN = K.nutri, F = CN.FOOD_BY, me = (text) => Math.round(CN.estimateEntry({ who: 'me', text, portion: 'Regular' }, [], K.RECIPES).nutri.kcal);
  assert.strictEqual(me('1/2 cup rice'), Math.round(F.rice.nutri.kcal / 2), 'rice serving is 1 cup');
  assert.strictEqual(me('half a cup of rice'), Math.round(F.rice.nutri.kcal / 2));
  assert.strictEqual(me('1 1/2 cups rice'), Math.round(F.rice.nutri.kcal * 1.5));
  assert.strictEqual(me('2 tbsp hummus'), F.hummus.nutri.kcal, 'hummus serving is already 2 tbsp');
  assert.strictEqual(me('1 cup carrots'), F.carrot.nutri.kcal * 2, 'carrot serving is 1/2 cup');
  assert.strictEqual(me('2 tbsp peanut butter'), F.pb.nutri.kcal * 2, 'pb serving is 1 tbsp');
  assert.strictEqual(me('3 slices bread'), 3 * F.toast.nutri.kcal, 'non-volume units still count servings');
  assert.strictEqual(me('½ cup oatmeal'), Math.round(F.oatmeal.nutri.kcal / 2));
  // a custom food's own serving counts too
  const cf = [{ id: 'x', name: 'Sopas', serving: '1/2 cup', nutri: { kcal: 100 } }];
  assert.strictEqual(Math.round(CN.estimateEntry({ who: 'me', text: '1 cup sopas', portion: 'Regular' }, cf, K.RECIPES).nutri.kcal), 200);
});

t('400: servingTbsp handles unicode fractions & full unit words, and NUM_RE handles mixed unicode fractions', () => {
  const CN = K.nutri, F = CN.FOOD_BY;
  const me = (text, cf) => Math.round(CN.estimateEntry({ who: 'me', text, portion: 'Regular' }, cf || [], K.RECIPES).nutri.kcal);
  assert.strictEqual(me('1 ½ cups rice'), Math.round(F.rice.nutri.kcal * 1.5), 'mixed unicode fraction');
  assert.strictEqual(me('2 ¼ tbsp peanut butter'), Math.round(F.pb.nutri.kcal * 2.25), 'mixed quarter unicode fraction');
  const cfs = [
    { id: 'c1', name: 'Tahini dip', serving: '2 tablespoons', nutri: { kcal: 120 } },
    { id: 'c2', name: 'Chia pudding', serving: '½ cup', nutri: { kcal: 180 } },
    { id: 'c3', name: 'Honey glaze', serving: '1 teaspoon', nutri: { kcal: 20 } }
  ];
  assert.strictEqual(me('2 tbsp tahini dip', cfs), 120, '2 tablespoons serving matches 2 tbsp');
  assert.strictEqual(me('1 cup chia pudding', cfs), 360, '½ cup serving scales 2x for 1 cup');
  assert.strictEqual(me('1 tbsp honey glaze', cfs), 60, '1 teaspoon serving scales 3x for 1 tbsp');
});

t('White / brioche bread default, expanded everyday Western foods, transparent match summary, and updateLogNutri (manual + AI)', () => {
  const CN = K.nutri, F = CN.FOOD_BY;
  assert.ok(CN.FOOD_DB.length >= 75, 'expanded everyday food list: ' + CN.FOOD_DB.length);
  // Default toast/bread is white / brioche (120 kcal/slice), separate from whole-wheat bread (82 kcal/slice)
  const pbToast = CN.estimateEntry({ who: 'me', text: 'peanut butter on toast', portion: 'Regular' });
  assert.strictEqual(pbToast.matched, true);
  assert.strictEqual(Math.round(pbToast.nutri.kcal), F.pb.nutri.kcal + F.toast.nutri.kcal);
  assert.ok(/White \/ brioche bread/i.test(pbToast.summary) && /Peanut butter/i.test(pbToast.summary), pbToast.summary);
  const ww = CN.estimateEntry({ who: 'me', text: 'whole wheat bread', portion: 'Regular' });
  assert.strictEqual(Math.round(ww.nutri.kcal), F.wholegrain.nutri.kcal);

  // Everyday non-Filipino foods match cleanly
  assert.ok(CN.FOOD_DB.length >= 135, 'broad everyday + Filipino food library: ' + CN.FOOD_DB.length);
  for (const [txt, minK] of [
    ['grilled cheese', 300], ['cheeseburger & fries', 700], ['2 slices pizza', 500],
    ['mac and cheese', 300], ['bagel with cream cheese', 320], ['pancakes and bacon', 300],
    ['turkey sandwich & grapes', 420], ['chicken nuggets', 200], ['granola bar & latte', 200],
    ['nilaga', 300], ['nilagang baboy & rice', 500], ['sopas', 300], ['shepherds pie', 350],
    ['poutine', 600], ['butter chicken & naan', 650], ['lumpia', 250], ['pandesal', 150],
    ['ramen', 400], ['sushi', 250], ['pb&j', 300], ['beef stew', 300], ['chicken wings', 350]
  ]) {
    const e = CN.estimateEntry({ who: 'me', text: txt, portion: 'Regular' });
    assert.ok(e.matched && e.nutri.kcal >= minK, txt + ' -> ' + JSON.stringify(e));
  }

  // updateLogNutri: exact manual override & AI estimate are NOT re-scaled by portion or child ate; null resets to auto
  const s = K.defaults();
  const lm = K.logMe(s, { date: '2026-11-27', meal: 'lunch', text: 'peanut butter on toast', portion: 'Large' }, now);
  K.updateLogNutri(s, lm.id, { kcal: 420, pro: 16, carb: 44, fat: 20 }, { exact: true, note: 'Edited numbers', source: 'manual' });
  const estM = CN.estimateEntry(lm);
  assert.strictEqual(estM.nutri.kcal, 420, 'exact manual override not double-scaled by Large');
  assert.strictEqual(estM.summary, 'Edited numbers');

  const lc = K.logChild(s, { date: '2026-11-27', meal: 'snack', offered: 'Brioche & PB', ate: 'About half' }, now);
  K.updateLogNutri(s, lc.id, { kcal: 135, pro: 4, carb: 16, fat: 6 }, { exact: true, note: 'Half slice brioche + thin PB', source: 'ai' });
  const estC = CN.estimateEntry(lc);
  assert.strictEqual(estC.nutri.kcal, 135, 'exact AI child estimate kept as-is');
  assert.ok(/^AI estimate: Half slice brioche/.test(estC.summary), estC.summary);

  const v = K.validate(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(v.logs[0].nutriExact, true);
  assert.strictEqual(v.logs[0].nutriSource, 'ai');
  assert.strictEqual(v.logs[0].nutriNote, 'Half slice brioche + thin PB');
  K.updateLogNutri(v, lm.id, null);
  assert.strictEqual(v.logs.find((x) => x.id === lm.id).nutri, undefined, 'null resets to auto-estimate');
});

t('AI nutrition replies are checked before they are kept; typed numbers need calories or a macro (406)', () => {
  const CN = require('../../../app/www/modules/cook/cook-nutri.js');
  const now = new Date(2026, 10, 27, 12);
  const s = K.defaults();
  const l = K.logMe(s, { date: '2026-11-27', meal: 'dinner', text: 'grandma casserole', portion: 'Regular' }, now);
  const ai = (n) => K.updateLogNutri(s, l.id, n, { exact: true, source: 'ai' });
  assert.strictEqual(ai({ error: 'cannot estimate', vitc: 1 }), null, 'an error reply with a stray number');
  assert.strictEqual(ai({ kcal: 0, pro: 0, carb: 0, fat: 0, vitc: 3 }), null, 'no calories');
  assert.strictEqual(ai({ kcal: 15000, pro: 19999 }), null, 'absurd amounts');
  assert.strictEqual(ai({ kcal: 900, pro: 10, carb: 10, fat: 5 }), null, 'calories far from the macros (125 kcal of macros)');
  assert.strictEqual(ai({ kcal: 500 }), null, 'calories with no macros');
  assert.strictEqual(l.nutri, undefined, 'nothing stored by the refused replies');
  assert.ok(ai({ kcal: 610, pro: 22, carb: 70, fat: 26, fib: 5 }), 'a sensible estimate (602 kcal of macros)');
  assert.strictEqual(l.nutri.kcal, 610);
  assert.ok(ai({ kcal: 5, pro: 0.3, carb: 0, fat: 0 }), 'black coffee: tiny numbers are fine');
  assert.ok(CN.plausibleAi({ kcal: 430, pro: 15, carb: 46, fat: 21 }), 'the e2e reply');
  // Edit numbers with all four fields cleared (older micros still in the base) is refused
  K.updateLogNutri(s, l.id, { kcal: 400, pro: 20, carb: 40, fat: 15, fib: 6, iron: 2 }, { exact: true, source: 'manual' });
  assert.strictEqual(K.updateLogNutri(s, l.id, { kcal: 0, pro: 0, carb: 0, fat: 0, fib: 6, iron: 2 }, { exact: true, source: 'manual' }), null);
  assert.strictEqual(l.nutri.kcal, 400, 'kept the last good numbers');
  assert.ok(K.updateLogNutri(s, l.id, { kcal: 0, pro: 12, carb: 0, fat: 0 }, { exact: true, source: 'manual' }), 'protein only is fine');
});
t('408: words that used to match the wrong food; "half a banana"; avocado by the piece; spoonfuls of a food served by the piece', () => {
  const CN = K.nutri, F = CN.FOOD_BY, me = (text) => Math.round(CN.estimateEntry({ who: 'me', text, portion: 'Regular' }, [], K.RECIPES).nutri.kcal);
  assert.strictEqual(me('chicken stew'), F.chickenstew.nutri.kcal, 'not chicken + a bowl of beef stew');
  assert.strictEqual(me('lentil stew'), F.lentils.nutri.kcal);
  assert.strictEqual(me('beef stew'), F.beefstew.nutri.kcal);
  assert.ok(me('diet pop') <= 5, 'diet pop is not orange juice');
  assert.strictEqual(me('a can of pop'), F.soda.nutri.kcal);
  assert.strictEqual(me('pop tart'), F.poptart.nutri.kcal, 'not juice');
  assert.strictEqual(me('salmon with lemon wedges'), F.salmon.nutri.kcal, 'lemon wedges are not fries');
  assert.strictEqual(me('potato wedges'), F.fries.nutri.kcal);
  assert.strictEqual(me('fish cake'), F.fishcake.nutri.kcal, 'not fish + cake');
  assert.strictEqual(me('half a banana'), Math.round(F.banana.nutri.kcal / 2));
  assert.strictEqual(me('half an avocado'), F.avocado.nutri.kcal, 'the serving is half an avocado');
  assert.strictEqual(me('1 avocado'), 2 * F.avocado.nutri.kcal);
  assert.strictEqual(me('2 tbsp guacamole'), F.avocado.nutri.kcal, 'spoons of a food served by the piece: one serving');
  assert.strictEqual(me('half a cup of rice'), Math.round(F.rice.nutri.kcal / 2));
  assert.strictEqual(me('2 tbsp hummus') > 0, true);
  // every new food: kcal roughly agrees with its macros
  ['chickenstew', 'fishcake', 'soda', 'poptart'].forEach((id) => {
    const n = F[id].nutri, m = 4 * n.pro + 4 * n.carb + 9 * n.fat;
    assert.ok(Math.abs(n.kcal - m) <= 0.1 * n.kcal, id + ' ' + n.kcal + ' vs ' + m);
  });
});

t('415: sickSoupOffer picks a comforting soup for today or tomorrow\'s next planned dinner', () => {
  const now = new Date(2026, 10, 26, 16, 0); // Thu 2026-11-26
  const s = K.defaults();
  K.ensureWeekPlan(s, now);
  // Force non-soup meals on Wed/Thu/Fri
  s.plan.days['2026-11-25'].dinner = { recipeId: 'beef-broccoli', title: 'One-pan ground beef, broccoli & rice', status: 'made', note: '' };
  s.plan.days['2026-11-26'].dinner = { recipeId: 'sheet-chicken', title: 'Sheet-pan garlic chicken, broccoli & sweet potato', status: 'planned', note: '' };
  s.plan.days['2026-11-27'].dinner = { recipeId: 'salmon-tray', title: '20-minute baked salmon, spinach & potatoes', status: 'planned', note: '' };

  const o1 = K.sickSoupOffer(s, now);
  assert.ok(o1 && o1.date === '2026-11-26' && !o1.isTomorrow, JSON.stringify(o1));
  assert.strictEqual(o1.recipe.id, 'tinola', 'prefers Tinola when not recently planned');
  assert.strictEqual(o1.soups.length, 3, 'lists existing soup recipes');

  // If Tinola was made yesterday, prefer Arroz caldo
  s.plan.days['2026-11-25'].dinner = { recipeId: 'tinola', title: 'Tinolang manok (chicken & ginger soup)', status: 'made', note: '' };
  const o2 = K.sickSoupOffer(s, now);
  assert.strictEqual(o2.recipe.id, 'arroz-caldo', 'rotates to Arroz caldo if Tinola was yesterday');

  // Swapping tonight's dinner to the suggested soup clears the offer
  K.swapSlot(s, o2.date, 'dinner', o2.recipe.id, now);
  assert.strictEqual(s.plan.days['2026-11-26'].dinner.recipeId, 'arroz-caldo');
  assert.strictEqual(K.sickSoupOffer(s, now), null, 'no offer once dinner is already a soup');

  // When tonight's dinner is already made/mama/skipped, offer swaps tomorrow's planned dinner
  s.plan.days['2026-11-26'].dinner = { recipeId: 'sheet-chicken', title: 'Sheet-pan garlic chicken, broccoli & sweet potato', status: 'made', note: '' };
  const o3 = K.sickSoupOffer(s, now);
  assert.ok(o3 && o3.date === '2026-11-27' && o3.isTomorrow === true, JSON.stringify(o3));

  // If tomorrow's dinner is already a soup, or on Sunday evening after dinner, return null
  s.plan.days['2026-11-27'].dinner = { recipeId: 'lentil-soup', title: 'One-pot red lentil & carrot soup', status: 'planned', note: '' };
  assert.strictEqual(K.sickSoupOffer(s, now), null, 'tomorrow already soup');
  const sun = new Date(2026, 10, 29, 19, 0); // Sun 2026-11-29 (last day of week)
  s.plan.days['2026-11-29'].dinner = { recipeId: 'sheet-chicken', title: 'Sheet-pan garlic chicken, broccoli & sweet potato', status: 'made', note: '' };
  assert.strictEqual(K.sickSoupOffer(s, sun), null, 'Sunday night after dinner has no tomorrow in this week');
});
t('445: restoreSlot puts a swapped dinner back exactly, only while the soup is still there', () => {
  const s = K.defaults(); const now = new Date(2026, 10, 26, 12);
  K.ensureWeekPlan(s, now);
  const day = '2026-11-26'; s.plan.days[day].dinner.note = 'kept';
  const prev = JSON.parse(JSON.stringify(s.plan.days[day].dinner));
  const sw = K.swapSlot(s, day, 'dinner', 'tinola', now);
  assert.strictEqual(sw.recipeId, 'tinola');
  assert.deepStrictEqual(K.restoreSlot(s, day, 'dinner', prev, 'tinola'), prev);
  assert.deepStrictEqual(s.plan.days[day].dinner, prev, 'note and status back too');
  K.swapSlot(s, day, 'dinner', 'tinola', now); K.swapSlot(s, day, 'dinner', 'lentil-soup', now);
  assert.strictEqual(K.restoreSlot(s, day, 'dinner', prev, 'tinola'), null, 'changed since: left alone');
  assert.strictEqual(s.plan.days[day].dinner.recipeId, 'lentil-soup');
  K.swapSlot(s, day, 'dinner', 'tinola', now); s.plan.days[day].dinner.status = 'made';
  assert.strictEqual(K.restoreSlot(s, day, 'dinner', prev, 'tinola'), null, 'made: never undone (its fridge items were used)');
  assert.strictEqual(s.plan.days[day].dinner.status, 'made');
  assert.strictEqual(K.restoreSlot(s, '2026-12-25', 'dinner', prev, 'tinola'), null);
  assert.strictEqual(K.restoreSlot(s, day, 'brunch', prev, 'lentil-soup'), null);
});
t('492: weekDays, shoppingList/toggleBought, pantry expiry, and 7-day nutrition averages across DST transitions and late-evening local timestamps', () => {
  // Spring-forward Sunday (8 Mar 2026, 23-hour day in Halifax/New York) & late evening (next UTC day in west-of-UTC zones)
  const springLate = new Date(2026, 2, 8, 23, 45);
  const springWeek = K.weekDays(springLate);
  assert.deepStrictEqual(springWeek, ['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06', '2026-03-07', '2026-03-08']);
  assert.deepStrictEqual(K.weekDays(new Date(2026, 2, 9, 0, 15)), ['2026-03-09', '2026-03-10', '2026-03-11', '2026-03-12', '2026-03-13', '2026-03-14', '2026-03-15']);

  // Fall-back Sunday (1 Nov 2026, 25-hour day in Halifax/New York) at 00:30, 01:30, and 23:45 local time
  const fallExpected = ['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01'];
  assert.deepStrictEqual(K.weekDays(new Date(2026, 10, 1, 0, 30)), fallExpected);
  assert.deepStrictEqual(K.weekDays(new Date(2026, 10, 1, 1, 30)), fallExpected);
  const fallLate = new Date(2026, 10, 1, 23, 45);
  assert.deepStrictEqual(K.weekDays(fallLate), fallExpected);
  assert.deepStrictEqual(K.weekDays(new Date(2026, 10, 2, 0, 15)), ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08']);

  // Shopping list + toggleBought + pantry expiry on late-evening DST days use local calendar day, not UTC next day
  for (const [dt, monIso, sunIso, exp4] of [
    [springLate, '2026-03-02', '2026-03-08', '2026-03-12'],
    [fallLate, '2026-10-26', '2026-11-01', '2026-11-05']
  ]) {
    const s = K.defaults();
    K.ensureWeekPlan(s, dt);
    assert.strictEqual(s.plan.week, monIso);
    K.swapSlot(s, sunIso, 'breakfast', 'eggs-toast', dt);
    K.markSlot(s, sunIso, 'lunch', 'skipped', '', dt);
    K.markSlot(s, sunIso, 'dinner', 'skipped', '', dt);
    const list = K.shoppingList(s, dt);
    const spin = list.find((x) => x.name === 'spinach');
    assert.ok(spin, 'Sunday late evening still includes Sunday breakfast on shopping list: ' + sunIso);
    assert.strictEqual(K.toggleBought(s, spin, dt), true);
    assert.strictEqual(s.bought[monIso] && s.bought[monIso]['=spinach'], true, 'bought keyed to local week Monday ' + monIso);
    const pSpin = s.pantry.find((x) => x.name === 'spinach');
    assert.strictEqual(pSpin.expires, exp4, '4-day expiry counts whole calendar days across DST');
    assert.strictEqual(K.daysUntilExpiry(pSpin, dt), 4);
  }

  // 7-day nutrition averages across spring-forward (window 2026-03-04..2026-03-10)
  const sSpr = K.defaults();
  const sprNow = new Date(2026, 2, 10, 23, 45);
  K.logMe(sSpr, { meal: 'dinner', text: 'Outside window', nutri: { kcal: 900, pro: 50, carb: 80, fat: 30 } }, new Date(2026, 2, 3, 23, 45));
  const sprEdge = K.logMe(sSpr, { meal: 'dinner', text: 'Window start', nutri: { kcal: 300, pro: 20, carb: 30, fat: 10 } }, new Date(2026, 2, 4, 23, 45));
  const sprDst = K.logMe(sSpr, { meal: 'dinner', text: 'DST night', nutri: { kcal: 600, pro: 40, carb: 60, fat: 20 } }, springLate);
  const sprEnd = K.logMe(sSpr, { meal: 'dinner', text: 'Window end', nutri: { kcal: 900, pro: 60, carb: 90, fat: 30 } }, sprNow);
  assert.deepStrictEqual([sprEdge.date, sprDst.date, sprEnd.date], ['2026-03-04', '2026-03-08', '2026-03-10'], 'late-evening logs stay on local calendar dates');
  const spr7 = K.dailyNutrition(sSpr, 'me', sprNow, { range: '7d' });
  assert.strictEqual(spr7.date, '2026-03-10');
  assert.strictEqual(spr7.days, 3, '2026-03-03 excluded; 03-04, 03-08, 03-10 included');
  assert.strictEqual(spr7.totals.kcal, 600, '(300 + 600 + 900) / 3 across spring-forward');
  assert.strictEqual(spr7.totals.pro, 40);

  // 7-day nutrition averages & 14-day childSummary across fall-back (window 2026-10-28..2026-11-03)
  const sFall = K.defaults();
  const fallNow = new Date(2026, 10, 3, 23, 45);
  K.logMe(sFall, { meal: 'dinner', text: 'Outside window', nutri: { kcal: 1200, pro: 80, carb: 100, fat: 40 } }, new Date(2026, 9, 27, 23, 45));
  const f1 = K.logMe(sFall, { meal: 'dinner', text: 'Window start', nutri: { kcal: 400, pro: 30, carb: 40, fat: 12 } }, new Date(2026, 9, 28, 23, 45));
  const f2 = K.logMe(sFall, { meal: 'dinner', text: 'Fall-back night', nutri: { kcal: 500, pro: 30, carb: 50, fat: 18 } }, fallLate);
  const f3 = K.logMe(sFall, { meal: 'dinner', text: 'Window end', nutri: { kcal: 600, pro: 60, carb: 60, fat: 15 } }, fallNow);
  assert.deepStrictEqual([f1.date, f2.date, f3.date], ['2026-10-28', '2026-11-01', '2026-11-03']);
  const fall7 = K.dailyNutrition(sFall, 'me', fallNow, { range: '7d' });
  assert.strictEqual(fall7.date, '2026-11-03');
  assert.strictEqual(fall7.days, 3, '2026-10-27 excluded; 10-28, 11-01, 11-03 included');
  assert.strictEqual(fall7.totals.kcal, 500, '(400 + 500 + 600) / 3 across fall-back');
  assert.strictEqual(fall7.totals.pro, 40);

  // 14-day childSummary across fall-back (2026-10-21..2026-11-03)
  K.logChild(sFall, { meal: 'lunch', offered: 'Too old pear', ate: 'Most of it' }, new Date(2026, 9, 20, 23, 45));
  K.logChild(sFall, { meal: 'lunch', offered: 'Edge avocado', ate: 'Most of it' }, new Date(2026, 9, 21, 23, 45));
  K.logChild(sFall, { meal: 'dinner', offered: 'DST banana', ate: 'All + more' }, fallLate);
  const ch = K.childSummary(sFall, fallNow);
  assert.strictEqual(ch.count, 2);
  assert.deepStrictEqual(ch.liked.sort(), ['DST banana', 'Edge avocado']);
});

t('Week-long batch cooking, 2+baby / 3+baby scaling, shopping list dedup, weekPlanNutrition gaps, and menu chat', () => {
  const s = K.defaults();
  assert.strictEqual(K.servingMode(s), '2+baby');
  assert.strictEqual(K.servingScale(s), 1);
  assert.strictEqual(K.batchMode(s), false);

  // Switch to 3 adults + baby and batch cooking every 2-3 days
  K.setPrefs(s, { servings: '3+baby', batch: true });
  assert.strictEqual(K.servingMode(s), '3+baby');
  assert.strictEqual(K.servingScale(s), 1.5);
  assert.strictEqual(K.batchMode(s), true);
  K.ensureWeekPlan(s, new Date(2026, 10, 23, 9, 0), { force: true }); // Mon 23 Nov
  const days = K.weekDays(new Date(2026, 10, 23, 9, 0));
  const dinners = days.map((d) => s.plan.days[d].dinner);
  assert.strictEqual(dinners[0].cookDays, 3, 'Mon dinner covers 3 days');
  assert.strictEqual(dinners[1].leftover, true, 'Tue dinner is leftovers');
  assert.strictEqual(dinners[2].leftover, true, 'Wed dinner is leftovers');
  assert.strictEqual(dinners[3].cookDays, 2, 'Thu dinner covers 2 days');
  assert.strictEqual(dinners[4].leftover, true, 'Fri dinner is leftovers');
  // Mixes Filipino family dishes with non-Filipino dishes
  const dinnerRecipes = [dinners[0], dinners[3], dinners[5]].map((x) => K.recipeById(s, x.recipeId));
  assert.ok(dinnerRecipes.some((r) => r && r.filipino), 'includes at least one Filipino family dish');
  assert.ok(dinnerRecipes.some((r) => r && !r.filipino), 'includes at least one non-Filipino dish');

  // Shopping list skips leftover days and scales cook-day ingredients by servingScale * cookDays
  const sOne = K.defaults();
  K.setPrefs(sOne, { servings: '3+baby', batch: true });
  K.ensureWeekPlan(sOne, new Date(2026, 10, 23, 9, 0), { force: true });
  days.forEach((d) => {
    K.MEALS.forEach((m) => { sOne.plan.days[d][m] = { recipeId: null, title: '', status: 'skipped', note: '' }; });
  });
  // Only Mon dinner = salmon-tray (salmon 400g) for 2 days, Tue = Leftovers: salmon-tray
  sOne.plan.days[days[0]].dinner = { recipeId: 'salmon-tray', title: '20-minute baked salmon, spinach & potatoes', status: 'planned', note: '', cookDays: 2 };
  sOne.plan.days[days[1]].dinner = { recipeId: 'salmon-tray', title: 'Leftovers: 20-minute baked salmon, spinach & potatoes', status: 'planned', note: '', leftover: true };
  const shop3 = K.shoppingList(sOne, new Date(2026, 10, 23, 9, 0));
  const sal3 = shop3.find((x) => x.name === 'salmon');
  assert.strictEqual(sal3.qty, 400 * 1.5 * 2, '400g * 1.5 (3+baby) * 2 (cookDays) = 1200g; leftover day not double-counted');

  // weekPlanNutrition computes 7-day average macros + micros and spots glaring gaps (< 65%)
  const wnMe = K.weekPlanNutrition(s, new Date(2026, 10, 23, 9, 0), 'me');
  assert.strictEqual(wnMe.daysPlanned, 7);
  assert.strictEqual(wnMe.bars.length, 9, 'all 9 macro + micro bars');
  assert.ok(wnMe.totals.kcal > 800 && wnMe.totals.pro > 40);
  // Sparse plan (1 egg/day) flags glaring gaps with plain food-first fixes
  const sLow = K.defaults();
  K.ensureWeekPlan(sLow, new Date(2026, 10, 23, 9, 0));
  days.forEach((d) => {
    sLow.plan.days[d].breakfast = { recipeId: null, title: '1 egg', status: 'planned', note: '' };
    sLow.plan.days[d].lunch = { recipeId: null, title: '', status: 'skipped', note: '' };
    sLow.plan.days[d].dinner = { recipeId: null, title: '', status: 'skipped', note: '' };
  });
  const wnLow = K.weekPlanNutrition(sLow, new Date(2026, 10, 23, 9, 0), 'me');
  assert.ok(wnLow.gaps.length >= 5, 'sparse plan detects glaring gaps: ' + wnLow.gaps.length);
  assert.ok(wnLow.gaps.every((g) => g.pct < 65 && g.fix.length > 10));

  // Conversational menu chat + AI batch reply + validate round-trip
  K.addPlanChat(s, 'user', 'Make Mon-Wed sinigang and boost calcium', new Date(2026, 10, 23, 10, 0));
  const okAi = K.applyAiPlan(s, {
    reply: 'Swapped Mon-Wed dinner to Sinigang and added yogurt for calcium.',
    note: 'Batch plan with extra calcium.',
    days: [
      { date: days[0], dinner: { recipeId: 'sinigang', title: 'Sinigang na baboy (sour pork soup)', cookDays: 3 } },
      { date: days[1], dinner: { recipeId: 'sinigang', title: 'Leftovers: Sinigang na baboy (sour pork soup)', leftover: true } }
    ]
  }, new Date(2026, 10, 23, 10, 1));
  assert.strictEqual(okAi, true);
  assert.strictEqual(s.plan.chat.length, 2);
  assert.strictEqual(s.plan.chat[1].role, 'ai');
  assert.strictEqual(s.plan.days[days[0]].dinner.cookDays, 3);
  assert.strictEqual(s.plan.days[days[1]].dinner.leftover, true);
  const v = K.validate(JSON.parse(JSON.stringify(s)));
  assert.deepStrictEqual(v.prefs, { servings: '3+baby', batch: true });
  assert.strictEqual(v.plan.chat.length, 2);
  assert.strictEqual(v.plan.days[days[0]].dinner.cookDays, 3);
  assert.strictEqual(v.plan.days[days[1]].dinner.leftover, true);
  assert.deepStrictEqual(K.validate(JSON.parse(JSON.stringify(v))), v, 'validate round-trip is idempotent');
  K.clearPlanChat(v);
  assert.strictEqual(v.plan.chat, undefined);
});
t('557: amounts read like a shop list (fmtQty)', () => {
  const f = (q, u, nm) => K.fmtQty(q, u, nm).text;
  assert.strictEqual(f(4.5, 'pcs', 'eggs'), '5 eggs', 'half an egg rounds up, no pcs');
  assert.strictEqual(f(4.0000001, 'pcs', 'eggs'), '4 eggs');
  assert.strictEqual(f(4.6667 * 1.5, 'pcs', 'eggs'), '7 eggs', 'a pre-divided AI amount times the household comes back whole');
  assert.strictEqual(f(1, 'pcs', 'apples'), '1 apple');
  assert.strictEqual(f(1, 'pcs', 'onions (medium)'), '1 onion (medium)');
  assert.strictEqual(f(1, 'pcs', 'sweet potatoes (large)'), '1 sweet potato (large)');
  assert.strictEqual(f(1, '', 'peaches'), '1 peach');
  assert.strictEqual(f(0.3, 'pcs', 'lemons'), '1 lemon', 'never 0 of something on the list');
  assert.strictEqual(f(1.5, 'head', 'broccoli'), '2 heads broccoli');
  assert.strictEqual(f(4.5, 'cloves', 'garlic'), '5 cloves garlic');
  assert.strictEqual(f(1, 'cloves', 'garlic'), '1 clove garlic');
  assert.strictEqual(f(2, 'cans', 'crushed tomatoes, no salt added (796 ml)'), '2 cans crushed tomatoes, no salt added (796 ml)');
  assert.strictEqual(f(2000, 'g', 'chicken thighs'), '2 kg chicken thighs');
  assert.strictEqual(f(1400, 'g', 'ground pork'), '1.4 kg ground pork');
  assert.strictEqual(f(1250, 'g', 'salmon'), '1.25 kg salmon');
  assert.strictEqual(f(33.3333, 'g', 'cheddar'), '35 g cheddar');
  assert.strictEqual(f(450, 'g', 'eggplant'), '450 g eggplant');
  assert.strictEqual(f(7.4, 'g', 'yeast'), '7 g yeast');
  assert.strictEqual(f(1500, 'ml', 'broth'), '1.5 L broth');
  assert.strictEqual(f(1, 'cups', 'frozen peas'), '1 cup frozen peas');
  assert.strictEqual(f(0.75, 'cups', 'oats'), '¾ cup oats');
  assert.strictEqual(f(2.75, 'cups', 'oats'), '2¾ cups oats');
  assert.strictEqual(f(1.5, 'tbsp', 'butter'), '1½ tbsp butter');
  assert.strictEqual(f(0.6667, 'cup', 'rice'), '⅔ cup rice');
  assert.strictEqual(f(0.98, 'cups', 'rice'), '1 cup rice');
  assert.strictEqual(f(0.05, 'tsp', 'salt'), 'a pinch of salt', 'a pinch is never 0 (634: says a pinch)');
  assert.strictEqual(f(13, 'cups', 'whole milk'), '13 cups whole milk (about 3.1 L)');
  assert.strictEqual(f(2, 'cups', 'whole milk'), '2 cups whole milk', 'small amounts stay in cups');
  assert.strictEqual(f(1, 'L', 'milk'), '1 L milk');
  assert.strictEqual(f(2, 'thumb', 'ginger'), '2 thumbs ginger');
  assert.strictEqual(f(0, 'pcs', 'salt & pepper'), 'salt & pepper', 'no amount: just the name');
  assert.strictEqual(f(null, '', 'salt'), 'salt');
  assert.strictEqual(K.fmtQty(4.5, 'pcs', 'eggs').amount, '5');
  // 578: the amount already in the name isn't printed twice
  assert.strictEqual(f(2, 'pcs', '2 medium carrots'), '2 medium carrots');
  assert.strictEqual(f(1, 'cans', '1 can light tuna'), '1 can light tuna');
  assert.strictEqual(f(1, '', 'half a cabbage'), 'half a cabbage');
  assert.strictEqual(f(3, 'pcs', 'apples'), '3 apples', 'a normal name still gets its amount');
  // 581: a name that starts with a percentage or a hyphenated grade isn't an amount
  assert.strictEqual(f(2, 'cups', '2% milk'), '2 cups 2% milk');
  assert.strictEqual(f(1, 'L', '3.25% milk'), '1 L 3.25% milk');
  assert.strictEqual(f(500, 'g', '0% Greek yogurt'), '500 g 0% Greek yogurt');
  assert.strictEqual(f(1, 'tsp', '5-spice powder'), '1 tsp 5-spice powder');
  assert.strictEqual(f(1, 'tsp', 'five-spice powder'), '1 tsp five-spice powder');
  assert.strictEqual(f(250, 'ml', '35 % cream'), '250 ml 35 % cream');
  assert.strictEqual(f(3, 'pcs', '2-3 medium carrots'), '2-3 medium carrots', 'a range is still an amount');
  assert.strictEqual(f(1, 'pcs', '1/2 onion'), '1/2 onion');
  assert.strictEqual(f(1, 'pcs', '1.5 lb pork shoulder'), '1.5 lb pork shoulder');
  // review fixes: 995 g is 1 kg (not "1000 g"); words that aren't plurals stay; the fridge shows what's there
  assert.strictEqual(f(996, 'g', 'flour'), '1 kg flour');
  assert.strictEqual(f(999.6, 'ml', 'broth'), '1 L broth');
  assert.strictEqual(f(994, 'g', 'flour'), '990 g flour');
  assert.strictEqual(f(1, 'pcs', 'hummus'), '1 hummus');
  assert.strictEqual(f(1, '', 'asparagus'), '1 asparagus');
  assert.strictEqual(f(1, 'pcs', 'bay leaves'), '1 bay leaf');
  assert.strictEqual(f(1, '', 'molasses'), '1 molasses');
  assert.strictEqual(K.fmtQty(0.5, 'pcs', 'cabbage', { exact: true }).amount, '0.5', 'the fridge: half a cabbage stays half');
  assert.strictEqual(K.fmtQty(0.5, 'pcs', 'cabbage').amount, '1', 'the shop list: buy one');
  // every built-in recipe at every household scale and batch reads without "pcs", long decimals or "0 "
  for (const r of K.RECIPES) for (const m of [1, 1.5, 2, 3, 4.5]) for (const x of r.ingredients) {
    const txt = f(x.qty ? x.qty * m : 0, x.unit, x.name);
    assert.ok(!/\bpcs\b|\d\.\d{3}|^0 |\b1 cups\b/.test(txt), r.id + ' x' + m + ': ' + txt);
  }
});
t('566: the shopping list adds one food across unit spellings, keeps other kinds of amount on their own line', () => {
  const s = K.defaults();
  K.ensureWeekPlan(s, now);
  const days = K.weekDays(now).filter((d) => d >= K.iso(now));
  const meal = (title, ingredients) => ({ title, steps: ['Cook it'], ingredients });
  const ok = K.applyAiPlan(s, { days: [
    { date: days[0], dinner: meal('A', [{ name: 'eggs', qty: 4, unit: 'pcs', cat: 'dairy' }, { name: 'garlic', qty: 2, unit: 'clove', cat: 'produce' }, { name: 'rice', qty: 1, unit: 'cup', cat: 'pantry' }, { name: 'chicken', qty: 500, unit: 'g', cat: 'meat' }, { name: 'spinach', qty: 2, unit: 'cups', cat: 'produce' }]) },
    { date: days[1], dinner: meal('B', [{ name: 'Eggs', qty: 2, unit: '', cat: 'dairy' }, { name: 'garlic', qty: 3, unit: 'cloves', cat: 'produce' }, { name: 'rice', qty: 1.5, unit: 'cups', cat: 'pantry' }, { name: 'chicken', qty: 1, unit: 'kg', cat: 'meat' }, { name: 'spinach', qty: 300, unit: 'g', cat: 'produce' }]) }
  ] }, now);
  assert.ok(ok);
  // only the two dinners above are left to cook
  for (const d of days) for (const m of K.MEALS) if (!(m === 'dinner' && days.indexOf(d) < 2)) K.markSlot(s, d, m, 'mama', '', now);
  const list = K.shoppingList(s, now);
  const sc = K.servingScale(s);
  const by = (n) => list.filter((x) => x.name.toLowerCase() === n);
  assert.strictEqual(by('eggs').length, 1, 'pcs + no unit: one line');
  assert.strictEqual(by('eggs')[0].qty, 6 * sc, 'nothing dropped (was 4: the second recipe\'s eggs were lost)');
  assert.strictEqual(by('garlic')[0].qty, 5 * sc);
  assert.strictEqual(K.fmtQty(by('garlic')[0].qty, by('garlic')[0].unit, 'garlic').text, Math.ceil(5 * sc - 0.05) + ' cloves garlic');
  assert.strictEqual(by('rice')[0].qty, 2.5 * sc, 'cup + cups');
  assert.strictEqual(by('chicken').length, 1);
  assert.strictEqual(by('chicken')[0].qty, 1500 * sc, '500 g + 1 kg in grams');
  assert.strictEqual(by('spinach').length, 2, '2 cups and 300 g of spinach: two lines, neither mixed in nor lost');
  assert.deepStrictEqual(by('spinach').map((x) => x.unit).sort(), ['cups', 'g']);
  // ticking one spinach line as bought ticks the food (one key per food)
  K.toggleBought(s, by('spinach')[0], now);
  assert.ok(K.shoppingList(s, now).filter((x) => x.name === 'spinach').every((x) => x.bought));
});
t('605: fmtQty and applyAiPlan clean trailing x2/(x2) so recipes and shopping list agree without duplicate counts', () => {
  assert.strictEqual(K.fmtQty(2, 'pcs', 'salmon fillets x2').text, '2 salmon fillets');
  assert.strictEqual(K.fmtQty(4, '', 'salmon fillets (x2)').text, '4 salmon fillets');
  assert.strictEqual(K.fmtQty(1, 'pcs', 'salmon fillets ×2').text, '1 salmon fillet');
  assert.strictEqual(K.fmtQty(4, '', 'eggs (x4)').text, '4 eggs');
  const s = K.defaults();
  const days = K.weekDays(now).filter((d) => d >= K.iso(now));
  K.applyAiPlan(s, { days: [{
    date: days[0],
    dinner: { title: 'Pan salmon', steps: ['Sear'], ingredients: ['salmon fillets x2', { name: 'eggs (x3)', cat: 'dairy' }, { name: 'cod fillets x2', qty: 4, unit: 'pcs', cat: 'meat' }] }
  }] }, now);
  const r = K.recipeById(s, s.plan.days[days[0]].dinner.recipeId);
  assert.deepStrictEqual(r.ingredients.map((x) => [x.name, x.qty]), [['salmon fillets', 2], ['eggs', 3], ['cod fillets', 4]]);
});
t('629: trailing x-counts need a space or bracket before the x; a bare qty 1 takes the x count', () => {
  assert.strictEqual(K.fmtQty(2, 'pcs', 'Weetabix 2').text.indexOf('Weetabi '), -1);
  assert.ok(/Weetabix 2/.test(K.fmtQty(1, '', 'Weetabix 2').text));
  assert.strictEqual(K.fmtQty(4, '', 'eggs(x4)').text, '4 eggs');
  const s = K.defaults();
  const days = K.weekDays(now).filter((d) => d >= K.iso(now));
  K.applyAiPlan(s, { days: [{
    date: days[0],
    dinner: { title: 'Fish night', steps: ['Sear'], ingredients: [{ name: 'salmon fillets x2', qty: 1, cat: 'meat' }, { name: 'Weetabix 2', qty: 1, cat: 'pantry' }, { name: 'tilapia x 3', qty: 2, cat: 'meat' }, { name: 'cod x0', cat: 'meat' }] }
  }] }, now);
  const r = K.recipeById(s, s.plan.days[days[0]].dinner.recipeId);
  assert.deepStrictEqual(r.ingredients.map((x) => [x.name, x.qty]), [['salmon fillets', 2], ['Weetabix 2', 1], ['tilapia', 2], ['cod', 1]]);
});
t('630/634: pounds and ounces, small spoon amounts read as you measure them; lb+oz and tbsp+tsp add up on one line', () => {
  const f = (q, u, nm) => K.fmtQty(q, u, nm).text;
  assert.strictEqual(f(1.5, 'lb', 'ground beef'), '1½ lb ground beef');
  assert.strictEqual(f(2, 'lbs', 'chicken thighs'), '2 lb chicken thighs');
  assert.strictEqual(f(0.5, 'lb', 'pork'), '½ lb pork');
  assert.strictEqual(f(0.1, 'lb', 'bacon'), '2 oz bacon');
  assert.strictEqual(f(16, 'oz', 'cheddar'), '1 lb cheddar');
  assert.strictEqual(f(24, 'oz', 'beef'), '1½ lb beef');
  assert.strictEqual(f(8, 'oz', 'cream cheese'), '8 oz cream cheese');
  assert.strictEqual(f(0.333, 'tbsp', 'soy sauce'), '1 tsp soy sauce');
  assert.strictEqual(f(3, 'tsp', 'salt'), '1 tbsp salt');
  assert.strictEqual(f(4.5, 'tsp', 'cumin'), '1½ tbsp cumin');
  assert.strictEqual(f(1.5, 'tsp', 'salt'), '1½ tsp salt');
  assert.strictEqual(f(0.125, 'tsp', 'chili flakes'), 'a pinch of chili flakes');
  assert.strictEqual(f(0.1, 'cup', 'milk'), '1½ tbsp milk');
  assert.strictEqual(f(0.25, 'cup', 'oil'), '¼ cup oil', 'a quarter cup stays in cups');
  assert.strictEqual(f(6, 'tbsp', 'soy sauce'), '6 tbsp soy sauce');
  assert.strictEqual(K.fmtQty(0.5, 'lb', 'pork', { exact: true }).amount, '0.5 lb', 'the fridge shows what he typed');
  const s = K.defaults();
  const days = K.weekDays(now).filter((d) => d >= K.iso(now));
  K.applyAiPlan(s, { days: [
    { date: days[0], dinner: { title: 'Burgers', steps: ['Cook'], ingredients: [{ name: 'ground beef', qty: 1, unit: 'lb', cat: 'meat' }, { name: 'soy sauce', qty: 1, unit: 'tbsp', cat: 'pantry' }] } },
    { date: days[1], dinner: { title: 'Meatballs', steps: ['Cook'], ingredients: [{ name: 'ground beef', qty: 8, unit: 'oz', cat: 'meat' }, { name: 'soy sauce', qty: 2, unit: 'tsp', cat: 'pantry' }] } }
  ] }, now);
  for (const d of days) for (const m of K.MEALS) if (!(m === 'dinner' && days.indexOf(d) < 2)) K.markSlot(s, d, m, 'skipped', '', now);
  const list = K.shoppingList(s, now);
  const beef = list.filter((x) => /beef/.test(x.name)), soy = list.filter((x) => /soy/.test(x.name));
  assert.strictEqual(beef.length, 1, JSON.stringify(beef));
  assert.strictEqual(soy.length, 1, JSON.stringify(soy));
  assert.strictEqual(beef[0].unit, 'oz');
  assert.ok(beef[0].qty >= 24, 'at least 1 lb + 8 oz: ' + JSON.stringify(beef[0]));
  assert.ok(/ lb ground beef$/.test(K.fmtQty(beef[0].qty, beef[0].unit, beef[0].name).text), K.fmtQty(beef[0].qty, beef[0].unit, beef[0].name).text);
  assert.ok(/ tbsp soy sauce$/.test(K.fmtQty(soy[0].qty, soy[0].unit, soy[0].name).text), K.fmtQty(soy[0].qty, soy[0].unit, soy[0].name).text);
});
t('637: ticks belong to their week: a Sunday tick does not mark the Monday list; a Monday untick puts back the Monday fridge state', () => {
  const sun = new Date(2026, 10, 29, 20, 0), mon = new Date(2026, 10, 30, 9, 0);
  const s = K.defaults();
  const only = (d0, when) => { for (const d of K.weekDays(when)) for (const m of K.MEALS) if (!(m === 'dinner' && d === d0)) K.markSlot(s, d, m, 'skipped', '', when); };
  K.ensureWeekPlan(s, sun);
  K.applyAiPlan(s, { days: [{ date: K.iso(sun), dinner: { title: 'Spinach eggs', steps: ['Cook'], ingredients: [{ name: 'spinach', qty: 1, unit: 'bag', cat: 'produce' }] } }] }, sun);
  only(K.iso(sun), sun);
  let list = K.shoppingList(s, sun).filter((x) => x.name === 'spinach');
  assert.strictEqual(list.length, 1);
  assert.strictEqual(K.toggleBought(s, list[0], sun), true);
  const p = s.pantry.find((x) => /spinach/i.test(x.name));
  assert.ok(p && p.status === 'plenty' && p.boughtFor && p.boughtFor.wk === K.weekDays(sun)[0]);
  // Monday: the spinach is used up (he marks it low), the new week's plan needs it again
  p.status = 'low'; p.updated = new Date(2026, 10, 30, 8, 0).toISOString();
  K.ensureWeekPlan(s, mon);
  K.applyAiPlan(s, { days: [{ date: K.iso(mon), dinner: { title: 'Spinach soup', steps: ['Cook'], ingredients: [{ name: 'spinach', qty: 1, unit: 'bag', cat: 'produce' }] } }] }, mon);
  only(K.iso(mon), mon);
  list = K.shoppingList(s, mon).filter((x) => x.name === 'spinach');
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0].bought, false, "last week's tick doesn't count");
  assert.strictEqual(list[0].haveStatus, 'low');
  assert.strictEqual(K.toggleBought(s, list[0], mon), true);
  assert.strictEqual(s.pantry.filter((x) => /spinach/i.test(x.name)).length, 1, 'no second spinach');
  list = K.shoppingList(s, mon).filter((x) => x.name === 'spinach');
  assert.strictEqual(K.toggleBought(s, list[0], mon), false);
  const after = s.pantry.filter((x) => /spinach/i.test(x.name));
  assert.strictEqual(after.length, 1);
  assert.strictEqual(after[0].status, 'low', "untick puts back Monday's state, not last week's");
  assert.ok(Object.keys(s.bought).every((wk) => wk <= K.weekDays(mon)[0]));
});
t('641: shopping list lines: under 1 tbsp of something is just its name; bigger amounts keep them', () => {
  assert.strictEqual(K.shopText({ name: 'salt', qty: 0.5, unit: 'tsp' }), 'salt');
  assert.strictEqual(K.shopText({ name: 'cumin', qty: 2, unit: 'tsp' }), 'cumin');
  assert.strictEqual(K.shopText({ name: 'soy sauce', qty: 6, unit: 'tsp' }), '2 tbsp soy sauce');
  assert.strictEqual(K.shopText({ name: 'oil', qty: 0.5, unit: 'tbsp' }), 'oil');
  assert.strictEqual(K.shopText({ name: 'rice', qty: 2, unit: 'cups' }), '2 cups rice');
  assert.strictEqual(K.shopText({ name: 'eggs', qty: 4.5, unit: 'pcs' }), '5 eggs');
  assert.strictEqual(K.shopText({ name: 'salt & pepper', qty: 0, unit: '' }), 'salt & pepper');
});
t('627: toggleBought replenishes existing sameFood fridge item (no duplicate / stale low) and unticks cleanly after recipe spelling swap while respecting fridge rename', () => {
  const s = K.defaults();
  K.ensureWeekPlan(s, now);
  const days = K.weekDays(now).filter((d) => d >= K.iso(now));
  const meal = (title, ingredients) => ({ title, steps: ['Cook'], ingredients });
  K.applyAiPlan(s, { days: [
    { date: days[0], dinner: meal('First', [{ name: 'onions (medium)', qty: 2, unit: 'pcs', cat: 'produce' }]) },
    { date: days[1], dinner: meal('Second', [{ name: 'onion', qty: 1, unit: 'pcs', cat: 'produce' }]) }
  ] }, now);
  for (const d of days) for (const m of K.MEALS) if (!(m === 'dinner' && days.indexOf(d) < 2)) K.markSlot(s, d, m, 'skipped', '', now);
  // (a) Fridge already has "Onion" as low: ticking "onions (medium)" replenishes "Onion" in place (no duplicate, no stale low)
  K.addPantryItem(s, { name: 'Onion', status: 'low', cat: 'produce' }, new Date(2026, 10, 24, 12, 0));
  const beforeTick = K.shoppingList(s, now);
  assert.strictEqual(beforeTick.length, 1);
  assert.strictEqual(beforeTick[0].haveStatus, 'low');
  K.toggleBought(s, beforeTick[0], now);
  assert.strictEqual(s.pantry.length, 1, 'no duplicate pantry item created: ' + JSON.stringify(s.pantry));
  assert.strictEqual(s.pantry[0].name, 'Onion');
  assert.strictEqual(s.pantry[0].status, 'plenty');
  const afterTick = K.shoppingList(s, now);
  assert.strictEqual(afterTick.length, 1);
  assert.strictEqual(afterTick[0].bought, true);
  assert.strictEqual(afterTick[0].haveStatus, 'plenty', 'replenished item is no longer low');
  // Survives validate round-trip, then plan changes so "onion" comes first (607): unticking still restores "Onion" to low
  const s2 = K.validate(JSON.parse(JSON.stringify(s)));
  K.markSlot(s2, days[0], 'dinner', 'skipped', '', now);
  const afterSwap = K.shoppingList(s2, now);
  assert.strictEqual(afterSwap.length, 1);
  assert.strictEqual(afterSwap[0].name, 'onion');
  assert.strictEqual(afterSwap[0].bought, true);
  K.toggleBought(s2, afterSwap[0], now);
  assert.strictEqual(s2.pantry.length, 1);
  assert.strictEqual(s2.pantry[0].status, 'low', 'unticking after spelling swap restored Onion to low');
  const afterUntick = K.shoppingList(s2, now);
  assert.strictEqual(afterUntick.length, 1);
  assert.strictEqual(afterUntick[0].bought, false);
  assert.strictEqual(afterUntick[0].haveStatus, 'low');
  // (b) If he renamed the fridge item himself ("Onion" -> "Red onion") between tick and untick, untick leaves it alone
  K.toggleBought(s2, afterUntick[0], now);
  s2.pantry[0].name = 'Red onion';
  K.toggleBought(s2, K.shoppingList(s2, now)[0], now);
  assert.strictEqual(s2.pantry[0].status, 'plenty', 'renamed fridge item is not reverted on untick');
});
t('640: shoppingListText groups unbought items by aisle/category and leaves bought items out', () => {
  const txt = K.shoppingListText([
    { name: 'eggs', qty: 6, unit: 'pcs', cat: 'dairy', bought: false, haveStatus: 'none' },
    { name: 'spinach', qty: 200, unit: 'g', cat: 'produce', bought: false, haveStatus: 'low' },
    { name: 'chicken thighs', qty: 1, unit: 'lb', cat: 'meat', bought: true, haveStatus: 'plenty' },
    { name: 'carrots', qty: 2, unit: 'pcs', cat: 'produce', bought: false, haveStatus: 'none' }
  ]);
  assert.strictEqual(txt, 'Produce\n- 200 g spinach (running low)\n- 2 carrots\n\nDairy & eggs\n- 6 eggs');
  assert.strictEqual(K.shoppingListText([{ name: 'eggs', qty: 6, unit: 'pcs', cat: 'dairy', bought: true }]), '', 'all bought -> empty string');
  assert.strictEqual(K.shoppingListText([]), '', 'empty list -> empty string');
  // 653: Copy list uses shopText so tiny spoon amounts (< 1 tbsp) copy as just the name
  const spices = K.shoppingListText([
    { name: 'salt', qty: 0.1, unit: 'tsp', cat: 'pantry', bought: false },
    { name: 'cumin', qty: 1, unit: 'tsp', cat: 'pantry', bought: false },
    { name: 'soy sauce', qty: 2, unit: 'tbsp', cat: 'pantry', bought: false }
  ]);
  assert.strictEqual(spices, 'Pantry & grains\n- salt\n- cumin\n- 2 tbsp soy sauce');
});
t('646: 0.1 tsp scaled x1.5 stays "a pinch of" and fmtQty never shows "0 tsp"/"0 tbsp"/"0 cup" across 0.01..50', () => {
  // Recipe with 0.1 tsp salt scaled x1.5 (e.g. 3+baby) still reads "a pinch of salt"
  assert.strictEqual(K.fmtQty(0.1 * 1.5, 'tsp', 'salt').text, 'a pinch of salt');
  assert.strictEqual(K.fmtQty(0.1, 'tsp', 'black pepper').text, 'a pinch of black pepper');
  // Fuzz 0.01..50 across cup, tbsp, tsp (dense below 5, plus every 0.05 up to 50)
  const qtys = [];
  for (let i = 1; i <= 500; i++) qtys.push(Math.round(i) / 100); // 0.01..5.00 step 0.01
  for (let i = 101; i <= 1000; i++) qtys.push(Math.round(i * 5) / 100); // 5.05..50.00 step 0.05
  for (const unit of ['cup', 'cups', 'tbsp', 'tablespoons', 'tsp', 'teaspoons']) {
    for (const q of qtys) {
      for (const opts of [undefined, { exact: true }]) {
        const res = K.fmtQty(q, unit, 'cumin', opts);
        assert.ok(res.amount && res.text, `empty result for ${q} ${unit}`);
        assert.ok(!/^0(\s|$)/.test(res.amount) && !/\b0\s*(tsp|tbsp|cup|cups)\b/i.test(res.text), `zero amount for ${q} ${unit}: ${res.text}`);
        assert.ok(!/undefined|NaN/i.test(res.text), `bad token for ${q} ${unit}: ${res.text}`);
      }
    }
  }
});
t('679: CookNutri 7-day average works without opts.addDays, child entries with missing offered do not evaluate as "undefined", and searchFoods skips corrupt customFoods', () => {
  const CN = K.nutri;
  const s = K.defaults();
  K.logMe(s, { date: '2026-11-26', meal: 'lunch', text: 'rice', portion: 'Regular' }, now);
  K.logMe(s, { date: '2026-11-21', meal: 'dinner', text: 'rice', portion: 'Regular' }, now);
  K.logMe(s, { date: '2026-11-18', meal: 'dinner', text: 'egg', portion: 'Regular' }, now); // outside 7d window (20..26)
  // Direct call without opts.addDays averages across 7d window (2026-11-20..26), counting 2 days (21st and 26th)
  const res7 = CN.dailyNutrition(s, 'me', '2026-11-26', { range: '7d' });
  assert.strictEqual(res7.days, 2);
  assert.strictEqual(res7.entries, 2);
  assert.strictEqual(res7.totals.kcal, CN.FOOD_BY.rice.nutri.kcal);
  // Missing/null child offered does not produce "undefined" custom food matches
  const badChild = CN.estimateEntry({ who: 'child' }, [{ id: 'u1', name: 'undefined', nutri: { kcal: 99 } }]);
  assert.strictEqual(badChild.matched, false);
  assert.strictEqual(badChild.nutri.kcal, 0);
  // searchFoods handles null/incomplete customFoods entries cleanly
  const found = CN.searchFoods('oatmeal', 'all', [null, {}, { name: 'Valid custom', nutri: { kcal: 50 } }]);
  assert.ok(found.some((f) => f.id === 'oatmeal'));
});
t('770: Frozen shelf: frozen items after the fridge, oldest frozen first; thaw to the fridge (2 days) and back the same day', () => {
  const s = K.defaults();
  const day = (iso, h) => { const a = iso.split('-'); return new Date(+a[0], +a[1] - 1, +a[2], h || 12, 0); };
  K.addPantryItem(s, { name: 'chicken thighs', qty: 1, unit: 'kg', cat: 'frozen', expiresInDays: 90 }, day('2026-12-01'));
  K.addPantryItem(s, { name: 'peas', cat: 'frozen', expiresInDays: 90 }, day('2026-11-20'));
  K.addPantryItem(s, { name: 'spinach', cat: 'produce', expiresInDays: 9 }, day('2026-12-10'));
  K.addPantryItem(s, { name: 'rice', cat: 'pantry', expires: null }, day('2026-12-10'));
  const at = day('2026-12-14');
  assert.deepStrictEqual(K.sortedPantry(s, at).map((x) => x.name), ['spinach', 'rice', 'peas', 'chicken thighs']);
  const ch = s.pantry.find((x) => x.name === 'chicken thighs');
  assert.strictEqual(K.frozenOn(ch), '2026-12-01');
  // thaw: to the meat shelf, eat within 2 days; frozen-on kept for the undo
  assert.strictEqual(K.thawPantryItem(s, s.pantry.find((x) => x.name === 'spinach').id, 'produce', at), null, 'only frozen items thaw');
  const th = K.thawPantryItem(s, ch.id, 'meat', at);
  assert.strictEqual(th.cat, 'meat');
  assert.strictEqual(th.expires, '2026-12-16');
  assert.deepStrictEqual(th.thawed, { on: '2026-12-14', exp: '2027-03-01', fo: '2026-12-01' });
  assert.ok(K.expiringSoon(s, at, 2).some((x) => x.item.id === ch.id), 'a thawing item is on Use soon');
  // survives validate (backup / sync round trip)
  const v = K.validate(JSON.parse(JSON.stringify(s)));
  assert.deepStrictEqual(v.pantry.find((x) => x.id === ch.id).thawed, th.thawed);
  // back in the freezer: as it was
  const rf = K.refreezePantryItem(s, ch.id, at);
  assert.strictEqual(rf.cat, 'frozen');
  assert.strictEqual(rf.expires, '2027-03-01');
  assert.strictEqual(rf.thawed, undefined);
  assert.strictEqual(K.frozenOn(rf), '2026-12-01');
  assert.strictEqual(K.validate(JSON.parse(JSON.stringify(s))).pantry.find((x) => x.id === ch.id).frozenOn, '2026-12-01');
  assert.strictEqual(K.refreezePantryItem(s, ch.id, at), null, 'nothing to undo twice');
  // a thaw with no fridge shelf named goes to produce; adding the same food as frozen again puts it back in today
  const pe = s.pantry.find((x) => x.name === 'peas');
  assert.strictEqual(K.thawPantryItem(s, pe.id, 'frozen', at).cat, 'produce');
  K.addPantryItem(s, { name: 'Peas', cat: 'frozen', expiresInDays: 90 }, day('2026-12-15'));
  assert.strictEqual(K.frozenOn(pe), '2026-12-15');
  assert.strictEqual(pe.thawed, undefined);
  // Out frozen items still go last
  K.updatePantryStatus(s, pe.id, 'out', at);
  assert.strictEqual(K.sortedPantry(s, at).slice(-1)[0].name, 'peas');
});
t('794: a food log entry "From the freezer: <dish>" from an older APK is estimated as the dish (also its leftovers, "(cooked)"): already so, pinned', () => {
  const CN = K.nutri;
  for (const who of ['me', 'child']) {
    const plain = CN.estimateEntry(who === 'me' ? { who, text: 'Chicken adobo (adobong manok)', portion: 'Regular' } : { who, offered: 'Chicken adobo (adobong manok)', ate: 'Most of it' }, [], K.RECIPES);
    assert.ok(plain.matched && plain.nutri.kcal > 0, who);
    for (const said of ['From the freezer: Chicken adobo (adobong manok)', 'Leftovers: From the freezer: Chicken adobo (adobong manok)', 'From the freezer: Chicken adobo (adobong manok) (cooked)']) {
      const e = CN.estimateEntry(who === 'me' ? { who, text: said, portion: 'Regular' } : { who, offered: said, ate: 'Most of it' }, [], K.RECIPES);
      assert.ok(e.matched, said);
      assert.strictEqual(Math.round(e.nutri.kcal), Math.round(plain.nutri.kcal), who + ' ' + said);
    }
  }
  // a food named like it elsewhere in the text is untouched
  assert.strictEqual(CN.estimateEntry({ who: 'me', text: 'rice from the freezer', portion: 'Regular' }).matched, CN.estimateEntry({ who: 'me', text: 'rice', portion: 'Regular' }).matched);
});
t('851: the same food under another name: daikon / labanos are radish, spaghetti / penne are pasta (both ways); Use soon offers sinigang and the pasta dish for them', () => {
  const yes = [['daikon', 'radish'], ['daikon radish', 'radish'], ['Daikon radishes', 'radish'], ['labanos', 'radish'], ['spaghetti', 'pasta'], ['penne', 'pasta'], ['sayote', 'chayote']];
  const no = [['spaghetti sauce', 'pasta'], ['spaghetti', 'pasta sauce'], ['radish', 'horseradish'], ['daikon', 'carrot'], ['pasta', 'macaroni salad dressing']];
  for (const [a, b] of yes) { assert.strictEqual(K.sameFood(a, b), true, a + ' ~ ' + b); assert.strictEqual(K.sameFood(b, a), true, b + ' ~ ' + a); }
  for (const [a, b] of no) { assert.strictEqual(K.sameFood(a, b), false, a + ' !~ ' + b); assert.strictEqual(K.sameFood(b, a), false, b + ' !~ ' + a); }
  const s = K.defaults(), now = new Date(2026, 11, 17, 10, 0);
  K.ensureWeekPlan(s, now);
  K.addPantryItem(s, { name: 'daikon', cat: 'produce', expires: '2026-12-18' }, now);
  K.addPantryItem(s, { name: 'spaghetti', cat: 'pantry', expires: '2026-12-18' }, now);
  const ids = K.matchExpiring(s, now, 3).map((m) => m.recipe.id);
  assert.ok(ids.indexOf('sinigang') >= 0 && ids.indexOf('pasta-meat') >= 0, ids.join(','));
});
t('852: sameFood/sameName lookup parity across cuts, OTHER_FOOD exclusions, berries, and duplicate rebuy entries', () => {
  const yes = [['chicken', 'chicken thighs boneless'], ['broccoli', 'broccoli florets'], ['blueberries', 'berries'], ['patis (fish sauce)', 'fish sauce']];
  const no = [['butter', 'peanut butter'], ['potato', 'sweet potato'], ['onion', 'green onions'], ['salt (optional)', 'pepper (optional)'], ['rice', 'rice flour']];
  for (const [a, b] of yes) { assert.strictEqual(K.sameFood(a, b), true, a + ' ~ ' + b); assert.strictEqual(K.sameFood(b, a), true, b + ' ~ ' + a); }
  for (const [a, b] of no) { assert.strictEqual(K.sameFood(a, b), false, a + ' !~ ' + b); assert.strictEqual(K.sameFood(b, a), false, b + ' !~ ' + a); }
  const s = K.defaults(), mon = new Date(2026, 11, 14, 9, 0);
  K.ensureWeekPlan(s, mon);
  const p1 = K.addPantryItem(s, { name: 'oat milk', cat: 'dairy', status: 'out' }, mon); p1.rebuy = true;
  const p2 = K.addPantryItem(s, { name: 'Oat Milk', cat: 'dairy', status: 'out' }, mon); p2.rebuy = true;
  const list = K.shoppingList(s, mon);
  assert.strictEqual(list.filter((x) => /oat milk/i.test(x.name)).length, 1, 'duplicate rebuy items collapse to one line');
});
t('855: a bought bottle, can or frozen pack is not "use soon" because of a food word in its name; old auto dates repaired, typed ones kept', () => {
  // from his fridge list: fish sauce had 2 days (fish), frozen salmon 2 days (salmon), canned crushed tomatoes 5 (tomato)
  const g = (n, c) => K.guessShelfDays(n, c);
  assert.ok(g('fish sauce (patis)', 'pantry') > 30 && g('soy sauce', 'pantry') > 30 && g('patis', 'produce') > 30);
  assert.ok(g('frozen salmon or haddock', 'frozen') > 30 && g('salmon', 'frozen') > 30 && g('frozen berries', 'produce') > 30);
  assert.ok(g('crushed tomatoes, no salt added (796 ml)', 'pantry') > 30 && g('coconut milk', 'pantry') > 30 && g('dried mung beans (monggo)', 'pantry') > 30);
  // fresh food keeps its short guess; a word only counts as shelf-stable in the pantry aisle ("salad mix" is fresh)
  assert.strictEqual(g('salmon fillets', 'meat'), 2); assert.strictEqual(g('Roma tomatoes', 'produce'), 5); assert.strictEqual(g('salad mix', 'produce'), 5);
  assert.strictEqual(g('chicken thighs (bone-in)', 'meat'), 3); assert.strictEqual(g('whole milk', 'dairy'), 7); assert.strictEqual(g('whole-grain bread', 'pantry'), 5);
  assert.ok(g('lemons', 'produce') >= 14 && g('ginger', 'produce') >= 14 && g('apples', 'produce') >= 14 && g('daikon radish', 'produce') >= 14);
  // buying them from the shopping list: no "use by" for the keepers, a longer one for lemons
  const now = new Date(2026, 11, 9, 8, 55);
  const s = K.defaults();
  const fs = K.addPantryItem(s, { name: 'fish sauce (patis)', cat: 'pantry' }, now);
  const fz = K.addPantryItem(s, { name: 'frozen salmon or haddock', cat: 'frozen' }, now);
  const le = K.addPantryItem(s, { name: 'lemons', cat: 'produce' }, now);
  assert.strictEqual(fs.expires, null); assert.strictEqual(fz.expires, null); assert.strictEqual(le.expires, '2026-12-30');
  // a saved fridge list from before (his phone): dates the old guess set on the day added are set again on load
  const at = new Date(2026, 11, 9, 8, 55).toISOString(), later = new Date(2026, 11, 11, 20, 0).toISOString();
  const old = { pantry: [
    { id: 'a', name: 'fish sauce (patis)', qty: 9, unit: 'tsp', status: 'low', expires: '2026-12-11', cat: 'pantry', added: at, updated: later },
    { id: 'b', name: 'frozen salmon or haddock', qty: 800, unit: 'g', status: 'plenty', expires: '2026-12-11', cat: 'frozen', added: at, updated: at },
    { id: 'c', name: 'crushed tomatoes, no salt added (796 ml)', qty: 2, unit: 'cans', status: 'plenty', expires: '2026-12-14', cat: 'pantry', added: at, updated: at },
    { id: 'd', name: 'lemons', qty: 1, unit: '', status: 'plenty', expires: '2026-12-14', cat: 'produce', added: at, updated: later },
    { id: 'e', name: 'ginger', qty: 60, unit: 'g', status: 'plenty', expires: '2026-12-14', cat: 'produce', added: '2026-12-01T12:00:00.000Z', updated: at, boughtFor: { wk: '2026-12-07', at: at } },
    // typed by him (not added + old guess): kept
    { id: 'f', name: 'fish sauce', qty: 1, unit: '', status: 'plenty', expires: '2026-12-20', cat: 'pantry', added: at, updated: at },
    { id: 'g', name: 'apples', qty: 3, unit: '', status: 'plenty', expires: '2026-12-12', cat: 'produce', added: at, updated: at },
    // unchanged guesses stay as they are
    { id: 'h', name: 'spinach', qty: 300, unit: 'g', status: 'plenty', expires: '2026-12-13', cat: 'produce', added: at, updated: at },
    { id: 'i', name: 'salmon fillets', qty: 800, unit: 'g', status: 'plenty', expires: '2026-12-11', cat: 'meat', added: at, updated: at }
  ] };
  const v = K.validate(JSON.parse(JSON.stringify(old)));
  const ex = {}; v.pantry.forEach((p) => { ex[p.id] = p.expires; });
  assert.deepStrictEqual(ex, { a: null, b: null, c: null, d: '2026-12-30', e: '2026-12-30', f: '2026-12-20', g: '2026-12-12', h: '2026-12-13', i: '2026-12-11' });
  // loading again changes nothing
  assert.deepStrictEqual(K.validate(JSON.parse(JSON.stringify(v))).pantry.map((p) => p.expires), v.pantry.map((p) => p.expires));
  // and the keepers leave Use soon
  const names = K.expiringSoon(v, new Date(2026, 11, 18, 10, 0), 3).map((x) => x.item.name);
  assert.ok(!names.some((x) => /fish sauce \(patis\)|frozen salmon|crushed tomatoes/.test(x)) && names.indexOf('salmon fillets') >= 0, names.join(','));
});
t('857: no recipe chip or offline plan for food already past its day; still-good food is used as before', () => {
  const now = new Date(2026, 11, 18, 10, 0);
  const s = K.defaults();
  K.addPantryItem(s, { name: 'chicken thighs', cat: 'meat', expires: '2026-12-12' }, now);
  K.addPantryItem(s, { name: 'salmon fillets', cat: 'meat', expires: '2026-12-11' }, now);
  assert.deepStrictEqual(K.matchExpiring(s, now, 4), [], 'a week past: nothing offered');
  K.ensureWeekPlan(s, new Date(2026, 11, 21, 9, 0));
  const planned = Object.keys(s.plan.days).map((d) => s.plan.days[d]).reduce((a, sl) => a.concat(['lunch', 'dinner'].map((m) => sl[m] && sl[m].recipeId)), []);
  // the past items don't steer the plan: same plan as with an empty fridge
  const e = K.defaults(); K.ensureWeekPlan(e, new Date(2026, 11, 21, 9, 0));
  const plannedEmpty = Object.keys(e.plan.days).map((d) => e.plan.days[d]).reduce((a, sl) => a.concat(['lunch', 'dinner'].map((m) => sl[m] && sl[m].recipeId)), []);
  assert.deepStrictEqual(planned, plannedEmpty);
  // the same salmon still good tomorrow: offered
  K.addPantryItem(s, { name: 'salmon fillets', cat: 'meat', expires: '2026-12-19' }, now);
  assert.ok(K.matchExpiring(s, now, 4).some((m) => m.recipe.id === 'salmon-tray'));
  // today is still fine (its last day)
  const t2 = K.defaults(); K.addPantryItem(t2, { name: 'salmon', cat: 'meat', expires: '2026-12-18' }, now);
  assert.ok(K.matchExpiring(t2, now, 4).some((m) => m.recipe.id === 'salmon-tray'));
});
console.log(n + ' cook unit tests passed');

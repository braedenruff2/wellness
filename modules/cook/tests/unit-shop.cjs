/* Cooking "Price this list at my stores" (cook-shop.js): his stores, the input Claude gets, Claude's answer checked,
   stale prices after the list changes, the card and the copy text. */
'use strict';
const assert = require('assert');
const K = require('../../../app/www/modules/cook/cook-core.js');
const P = require('../../../app/www/modules/cook/cook-plan.js');
const C = require('../../../app/www/modules/cook/cook-shop.js');
let n = 0;
function test(name, f) { f(); n++; console.log('ok', name); }
global.WL = { esc: (s) => String(s) };

const NOW = new Date(2026, 11, 14, 9, 0); // Monday
function week() {
  const s = K.defaults(); K.ensureWeekPlan(s, NOW);
  const days = K.weekDays(NOW);
  K.applyAiPlan(s, { days: [{ date: days[0], dinner: { title: 'Adobo', steps: ['Brown the chicken', 'Simmer with garlic'], ingredients: [
    { name: 'chicken thighs', qty: 1000, unit: 'g', cat: 'meat' }, { name: 'garlic', qty: 6, unit: 'cloves', cat: 'produce' }, { name: 'salt', qty: 0.5, unit: 'tsp', cat: 'pantry' }] } }] }, NOW);
  for (const d of days) for (const m of K.MEALS) if (!(m === 'dinner' && d === days[0])) K.markSlot(s, d, m, 'skipped', '', NOW);
  return s;
}
const ANSWER = {
  checked: '2026-12-14',
  stores: [
    { name: 'Store B', subtotal: 14.5, items: [{ item: 'chicken thighs', buy: 'Family pack bone-in thighs, about 1 kg', price: 11.0, unitPrice: '$11.00/kg', sale: true }, { item: 'garlic', buy: '3-bulb pack', price: 3.5 }] },
    { name: 'Store A', items: [{ item: 'salt', buy: 'Table salt 1 kg', price: 1.99, estimate: true }] }
  ],
  total: 16.49,
  options: [{ label: 'Store B + Store A', total: 16.49 }, { label: 'all at Store A', total: 19.2 }, { label: 'bad', total: 'x' }],
  why: 'Store C would save $4, less than the $25 that drive is worth to you.',
  missing: ['sinigang mix'],
  note: 'Online prices are for a default store.'
};

test('stores: names kept as typed (trimmed, no duplicates, at most 4), worth a whole number 0-500', () => {
  const st = C.cleanStores([{ name: '  Store A  ', worth: '0' }, { name: 'store a', worth: 3 }, { name: 'Store B', worth: '25.4' }, { name: '', worth: 5 },
    { name: 'Store C', worth: -3 }, { name: 'Store D', worth: 9999 }, { name: 'Store E', worth: 1 }]);
  assert.deepStrictEqual(st, [{ name: 'Store A', worth: 0 }, { name: 'Store B', worth: 25 }, { name: 'Store C', worth: 0 }, { name: 'Store D', worth: 0 }]);
});

test('input: what is still to buy (ticked ones left out), amounts as the list says them, his stores', () => {
  const s = week();
  C.setStores(s, [{ name: 'Store A', worth: 0 }, { name: 'Store B', worth: 25 }]);
  let inp = C.input(s, NOW);
  assert.strictEqual(inp.today, '2026-12-14');
  assert.deepStrictEqual(inp.stores.map((x) => x.name), ['Store A', 'Store B']);
  assert.deepStrictEqual(inp.items.map((x) => x.item).sort(), ['chicken thighs', 'garlic', 'salt']);
  assert.ok(inp.items.find((x) => x.item === 'salt').amount === 'salt', 'a spoonful is just the name (641)');
  const garlic = K.shoppingList(s, NOW).find((x) => x.name === 'garlic');
  K.toggleBought(s, garlic, NOW);
  inp = C.input(s, NOW);
  assert.ok(!inp.items.some((x) => x.item === 'garlic'), 'bought already');
  assert.ok(inp.listKey.length > 0);
});

test('answer: checked and kept; subtotal worked out when missing; bad options dropped; stale once the list changes', () => {
  const s = week();
  C.setStores(s, [{ name: 'Store A', worth: 0 }, { name: 'Store B', worth: 0 }]);
  const key = C.input(s, NOW).listKey;
  assert.ok(C.applyAnswer(s, ANSWER, NOW, key));
  const a = s.shop.last;
  assert.strictEqual(a.stores[1].subtotal, 1.99);
  assert.strictEqual(a.options.length, 2);
  assert.strictEqual(a.stores[0].items[0].sale, true);
  assert.strictEqual(a.stores[1].items[0].estimate, true);
  assert.strictEqual(C.stale(s, NOW), false);
  K.toggleBought(s, K.shoppingList(s, NOW).find((x) => x.name === 'garlic'), NOW);
  assert.strictEqual(C.stale(s, NOW), true, 'the list changed: price again');
  // nothing usable
  for (const bad of [null, {}, { stores: [] }, { stores: [{ name: 'X', items: [] }] }, { stores: [{ name: '', items: [{ item: 'a', price: 1 }] }] }]) assert.strictEqual(C.cleanAnswer(bad), null, JSON.stringify(bad));
  assert.strictEqual(C.applyAnswer(s, { stores: 'nope' }, NOW), false);
  assert.strictEqual(s.shop.last.total, 16.49, 'a bad answer keeps the last good one');
  // silly numbers
  const c = C.cleanAnswer({ stores: [{ name: 'X', items: [{ item: 'a', price: -3 }, { item: 'b', price: 1e9 }, { item: 'c', price: '2.499' }] }] });
  assert.deepStrictEqual(c.stores[0].items.map((x) => x.price), [null, null, 2.5]);
  assert.strictEqual(c.total, 2.5);
});

test('kept through the app\'s load (validate) and a backup; nothing stored for an empty setup', () => {
  const s = week();
  C.setStores(s, [{ name: 'Store A', worth: 0 }, { name: 'Store B', worth: 25 }]);
  C.applyAnswer(s, ANSWER, NOW, 'k');
  const v = K.validate(JSON.parse(JSON.stringify(s)));
  assert.deepStrictEqual(v.shop.stores, s.shop.stores);
  assert.strictEqual(v.shop.last.total, 16.49);
  assert.strictEqual(v.shop.listKey, 'k');
  const e = K.defaults(); e.shop = { stores: [] };
  assert.strictEqual(K.validate(JSON.parse(JSON.stringify(e))).shop, undefined);
  assert.strictEqual(C.validate({ stores: 'x', last: 5 }), null);
});

test('card: setup form first; then stores, the button, the plan by store with prices, estimates and sale marked', () => {
  const s = week();
  let h = C.html(s, {});
  assert.ok(/id="ck-stores-form"/.test(h) && (h.match(/class="row ck-store-row"/g) || []).length === 3);
  C.setStores(s, [{ name: 'Store A', worth: 0 }, { name: 'Store <B>', worth: 25 }]);
  h = C.html(s, { now: NOW });
  assert.ok(/id="ck-price"/.test(h) && /Check prices at my stores/.test(h) && /Store &lt;B&gt; \(worth a stop from \$25\)/.test(h), h);
  h = C.html(s, { now: NOW, busy: true });
  assert.ok(/id="ck-price" disabled/.test(h) && /Checking prices/.test(h));
  h = C.html(s, { now: NOW, queued: [{ id: 'q1' }], queuedText: 'Waiting for the cloud', cancelHtml: (id) => '<button data-cancel="' + id + '">Cancel</button>' });
  assert.ok(/disabled/.test(h) && /Waiting for the cloud/.test(h) && /data-cancel="q1"/.test(h));
  const hMulti = C.html(s, { now: NOW, queued: [{ id: 'q1' }, { id: 'q2' }], queuedText: 'Waiting for the cloud', cancelHtml: (ids, what) => '<button data-cancel="' + [].concat(ids).join(' ') + '" data-what="' + what + '">Cancel</button>' });
  assert.ok(/data-cancel="q1 q2"/.test(hMulti) && /data-what="this price check"/.test(hMulti), hMulti);
  C.applyAnswer(s, ANSWER, NOW, C.input(s, NOW).listKey);
  h = C.html(s, { now: NOW });
  // 651: a store Claude names his way is shown under his own name ("Store B" -> "Store <B>")
  assert.ok(/Split it: Store &lt;B&gt; \+ Store A · about \$16\.49/.test(h), h);
  assert.ok(/Store &lt;B&gt; · \$14\.50/.test(h) && /\$11\.00 <span class="meta">sale<\/span>/.test(h) && /\$1\.99 <span class="meta">est\.<\/span>/.test(h));
  assert.ok(/Compared: Store B \+ Store A \$16\.49 · all at Store A \$19\.20/.test(h));
  assert.ok(/Not found online.*sinigang mix/.test(h) && /on 2026-12-14/.test(h) && /Check prices again/.test(h));
  assert.ok(!/ck-price-stale/.test(h));
  assert.ok(/id="ck-stores-form"/.test(C.html(s, { editing: true })), 'Change shows the form with his stores');
  assert.ok(/value="Store &lt;B&gt;"/.test(C.html(s, { editing: true })));
  // 653: with 3 stores saved, Change shows a 4th blank row so up to MAX_STORES (4) can be added
  C.setStores(s, [{ name: 'Store A', worth: 0 }, { name: 'Store B', worth: 0 }, { name: 'Store C', worth: 25 }]);
  const h4 = C.html(s, { editing: true });
  assert.strictEqual((h4.match(/class="row ck-store-row"/g) || []).length, 4, '3 saved stores show a 4th blank input');
  assert.ok(/id="ck-store-3"/.test(h4));
});

test('copy by store: plain text per store with what to pick up and the price', () => {
  const s = week();
  C.applyAnswer(s, ANSWER, NOW, 'k');
  const t = C.copyText(s);
  assert.ok(t.startsWith('Store B (about $14.50)\n- chicken thighs: Family pack bone-in thighs, about 1 kg $11.00\n- garlic: 3-bulb pack $3.50\n\nStore A'), t);
  assert.strictEqual(C.copyText(K.defaults()), '');
});


test('651: items priced at a store that isn\'t his go under "Other" (with the store named), never dropped', () => {
  const mine = ['Walmart Charlottetown', 'Sobeys Stratford', 'No Frills Stratford'];
  const a = C.cleanAnswer({ stores: [
    { name: 'Sobeys', subtotal: 5, items: [{ item: 'garlic', price: 2 }, { item: 'onions', price: 3 }] },          // his, named shorter
    { name: 'Wallmart Charlottetown', items: [{ item: 'chicken thighs', price: 11 }] },                            // a typo
    { name: 'Costco', items: [{ item: 'rice', price: 9.5 }] },                                                    // not his
    { name: 'sobeys stratford', items: [{ item: 'milk', price: 6 }] },                                            // his again: merged
    { name: 'Store 5', items: [{ item: 'salt', price: 1 }] }, { name: 'Store 6', items: [{ item: 'pepper', price: 2 }] },
  ], total: 39.5 }, mine);
  assert.deepStrictEqual(a.stores.map((s) => s.name), ['Sobeys Stratford', 'Other'], JSON.stringify(a.stores.map((s) => s.name)));
  assert.deepStrictEqual(a.stores[0].items.map((x) => x.item), ['garlic', 'onions', 'milk']);
  assert.strictEqual(a.stores[0].subtotal, 11, 'merged store adds up again');
  const o = a.stores[1];
  assert.strictEqual(o.other, true);
  assert.deepStrictEqual(o.items.map((x) => x.item + '@' + x.at), ['chicken thighs@Wallmart Charlottetown', 'rice@Costco', 'salt@Store 5', 'pepper@Store 6']);
  assert.strictEqual(o.subtotal, 23.5);
  // kept through a backup round trip (validate re-checks it without his stores)
  const again = C.cleanAnswer(JSON.parse(JSON.stringify(a)));
  assert.deepStrictEqual(again.stores, a.stores);
  // the card and the copy text say where each was listed
  const s = week(); C.setStores(s, mine.map((n) => ({ name: n })));
  assert.ok(C.applyAnswer(s, { stores: [{ name: 'Costco', items: [{ item: 'rice', price: 9.5 }] }] }, NOW));
  const h = C.html(s, { now: NOW, queue: [] });
  assert.ok(/Prices found/.test(h) && /isn’t one of yours/.test(h) && /listed at Costco/.test(h), h);
  assert.ok(/- rice.*\(listed at Costco\)/.test(C.copyText(s)), C.copyText(s));
  // without his stores (old callers) nothing changes
  assert.deepStrictEqual(C.cleanAnswer({ stores: [{ name: 'Costco', items: [{ item: 'rice', price: 9.5 }] }] }).stores.map((x) => x.name), ['Costco']);
});
test('753: what he ran out of (Tell Cooking "we\'re out of milk") goes into the price request as a plain item; bought, it leaves', () => {
  const s = K.defaults(); K.ensureWeekPlan(s, NOW);
  for (const d of K.weekDays(NOW)) for (const m of K.MEALS) K.markSlot(s, d, m, 'skipped', '', NOW);
  const milk = K.addPantryItem(s, { name: 'milk', cat: 'dairy', status: 'out', expires: null }, NOW); milk.rebuy = true;
  const inp = C.input(s, NOW);
  assert.deepStrictEqual(inp.items, [{ item: 'milk', amount: 'milk', cat: 'dairy' }]);
  K.toggleBought(s, K.shoppingList(s, NOW)[0], NOW);
  assert.deepStrictEqual(C.input(s, NOW).items, []);
});
console.log(n + ' store price tests passed');

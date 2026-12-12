/* 726: CookViews.eatWhen, the one wording Home's fridge card and the Cooking page share (718: from 9 pm on a
   dish's last day it's "best thrown out tomorrow"). Runs in the New York, Manila and Halifax zones too (run-all). */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const K = require('../../../app/www/modules/cook/cook-core.js');
const P = require('../../../app/www/modules/cook/cook-plan.js');
const root = { WL: { esc: (t) => String(t) }, CookCore: K, CookPlan: P };
root.window = root;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../../app/www/modules/cook/cook-views.js'), 'utf8'), Object.assign(root, { console, Date, Math, JSON }));
const V = root.CookViews;
let n = 0;
function test(name, f) { f(); n++; console.log('ok', name); }

const at = (d, h, m) => new Date(2026, 11, d, h, m || 0);
function entry(now) {
  const s = K.defaults(); K.ensureWeekPlan(s, now);
  P.setCooked(s, '2026-12-09', 'dinner', 'Tinola', 2, at(9, 19));
  return P.cookedList(s, now)[0];
}

test('Wed (made today): eat by Sat on the Cooking page, by Sat on Home', () => {
  const c = entry(at(9, 20));
  assert.strictEqual(V.eatWhen(c, at(9, 20), true), 'eat by Sat');
  assert.strictEqual(V.eatWhen(c, at(9, 20)), 'eat by Sat');
});
test('Fri: eat by tomorrow on Home, eat by Sat on the Cooking page; the same at 23:30', () => {
  [at(11, 12), at(11, 23, 30)].forEach((now) => {
    const c = entry(now);
    assert.strictEqual(V.eatWhen(c, now), 'eat by tomorrow');
    assert.strictEqual(V.eatWhen(c, now, true), 'eat by Sat');
  });
});
test('Sat (last day): eat today until 20:59, then last day: best thrown out tomorrow, on both', () => {
  [[at(12, 0, 30), 'eat today'], [at(12, 20, 59), 'eat today'], [at(12, 21, 0), 'last day: best thrown out tomorrow'], [at(12, 23, 59), 'last day: best thrown out tomorrow']].forEach(([now, want]) => {
    const c = entry(now);
    assert.strictEqual(V.eatWhen(c, now), want, String(now));
    assert.strictEqual(V.eatWhen(c, now, true), want, String(now));
  });
});
test('Sun (past 3 days): best thrown out, the Cooking page names the day it was made', () => {
  const now = at(13, 9);
  const c = entry(now);
  assert.strictEqual(c.old, true);
  assert.strictEqual(V.eatWhen(c, now), 'over 3 days old: best thrown out');
  assert.strictEqual(V.eatWhen(c, now, true), 'made Wed: over 3 days, best thrown out');
});

console.log(n + ' cook eat-by wording tests passed');

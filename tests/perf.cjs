/* 868 (873: all Home cards): a speed guard for Home's cards without browser timing (e2e-perf measures the drawn page under a 4x
   slower CPU and has failed a few times on a busy test machine with no related change). Here the work behind the
   Tagalog, Move and Cooking cards runs in node on a year of heavy use (tests/lib/year.cjs: 600 reviews, ~3000 word
   cards, ~90 workouts, a full fridge) plus 12 cooked dishes, and each must stay under its budget: best median of 3
   rounds of 9 after a warm-up, so it measures the code, not the machine's load. A real slowdown (an accidental
   quadratic loop, say) is caught here first, with the slow piece named. Run solo by run-all (perf.cjs). */
'use strict';
const assert = require('assert');
const path = require('path');
const { simulate } = require('./lib/year.cjs');

const stores = simulate(365);
// the app's scripts attach to window in the browser: give them the same globals here
global.window = global;
const app = (p) => require(path.join(__dirname, '..', 'app', 'www', p));
global.WLD = global.WLDates = app('lib/dates.js');
global.TagalogCore = app('modules/tagalog/tagalog-core.js');
app('modules/tagalog/review.js');
global.WorkoutCore = app('modules/workout/workout-core.js');
global.WL = { esc: (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]) };
app('modules/cook/cook-util.js');
global.CookCore = app('modules/cook/cook-core.js');
app('modules/cook/cook-shop.js');
app('modules/cook/cook-nutri.js');
global.CookPlan = app('modules/cook/cook-plan.js');
app('modules/cook/cook-views.js');
// 873: the other Home cards' cores (they export for node)
const FC = app('modules/faith/core.js'), CA = app('modules/calm/calm-core.js'), TD = app('modules/todo/todo-core.js'), ME = app('modules/me/me-core.js');
const T = global.TagalogCore, R = global.TagalogReview, W = global.WorkoutCore, K = global.CookCore, P = global.CookPlan, V = global.CookViews;
assert.ok(T && R && W && K && P && V, 'the cores load in node');

const now = new Date(2027, 10, 17, 18, 0); // the simulated year's last day
const tg = stores['wl.tagalog.v1'], wk = stores['wl.workout.v1'], ck = stores['wl.cook.v1'];
const fc = stores['fc.v1'], ca = stores['wl.calm.v1'], td = stores['wl.todo.v1'], me = stores['wl.me.v1'];
// 694: 12 cooked dishes from the last days (Home's Cooking card lists the ones to eat soon)
const isoOf = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
ck.planner = { cooked: Array.from({ length: 12 }, (_, i) => {
  const made = isoOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (i % 6)));
  return { key: made + '|' + (i % 2 ? 'lunch' : 'dinner'), title: 'Cooked dish ' + i, servings: 1 + (i % 3), made, left0: 2 + (i % 3) };
}).filter((c, i, a) => a.findIndex((x) => x.key === c.key) === i) };
// the store is as big as the guard says
assert.ok(tg.reviews.length >= 500 && Object.keys(tg.cards).length >= 2000, 'Tagalog: ' + tg.reviews.length + ' reviews, ' + Object.keys(tg.cards).length + ' cards');
assert.ok(wk.sessions.length >= 60, 'Move: ' + wk.sessions.length + ' workouts');
assert.ok(ck.pantry.length >= 100, 'Cooking: ' + ck.pantry.length + ' fridge items');
assert.ok(me.feedback.length >= 500 && Object.keys(me.checkins).length >= 100, 'About you: ' + me.feedback.length + ' answers, ' + Object.keys(me.checkins).length + ' check-ins');

function best(f) {
  for (let i = 0; i < 10; i++) f(); // warm-up
  let b = Infinity;
  for (let r = 0; r < 3; r++) {
    const ms = [];
    for (let i = 0; i < 9; i++) { const t0 = process.hrtime.bigint(); f(); ms.push(Number(process.hrtime.bigint() - t0) / 1e6); }
    ms.sort((a, c) => a - c);
    b = Math.min(b, ms[4]);
  }
  return b;
}
// 881: 8 weekly packs shaped like the bundled ones (7 lessons each, the newest this Wednesday), the first two weeks
// done and week 3 part done: Home's "week N is ready" and "This week: lesson 1" scan them
const pack0 = require(path.join(__dirname, '..', 'modules', 'tagalog', 'packs', '2026-12-16.json'));
const packs8 = Array.from({ length: 8 }, (_, i) => Object.assign(JSON.parse(JSON.stringify(pack0)), { id: isoOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7 * (7 - i))), week: i + 1 }));
const tg8 = Object.assign({}, tg, { done: {} }); // only these packs' lessons (the simulated year marks its own dated weeks done)
packs8.slice(0, 2).forEach((p) => p.lessons.forEach((l) => { tg8.done[p.id + '/' + l.day] = now.toISOString(); }));
tg8.done[packs8[2].id + '/1'] = now.toISOString();
const nx8 = T.nextLesson(tg8, packs8);
assert.strictEqual(nx8.pack.week, 3);
assert.strictEqual(T.weeksAfter(tg8, packs8, nx8, now).n, 5);
assert.strictEqual(T.thisWeekLesson(tg8, packs8, nx8, now).pack.week, 8, 'this week\'s lesson offered');
// budgets in ms (about 10x what each takes on the test machine, so only a real slowdown fails)
const checks = [
  ['Tagalog card: stats', 15, () => T.stats(tg)],
  ['Tagalog card: due count', 10, () => R.dueCount(tg)],
  ['Tagalog card: next lesson, away days, back in', 10, () => { T.nextLesson(tg, []); T.awayDays(tg, now); T.backIn(tg, now, 5); T.reviewText(R.dueCount(tg)); }],
  ['Tagalog card: weeks waiting, this week\'s lesson (8 packs)', 5, () => { T.nextLesson(tg8, packs8); T.weeksAfter(tg8, packs8, nx8, now); T.thisWeekLesson(tg8, packs8, nx8, now); }],
  ['Move card: open / finished / next day', 5, () => { W.openSession(wk, now); W.finishedToday(wk, now); W.nextDay(wk, now); }],
  ['Move card: coach line', 10, () => W.coach(wk, now, {})],
  ['Move card: week dots', 10, () => W.weekStats(wk, now)],
  ['Move: advice per exercise (weekly plan input)', 20, () => W.adviceKinds(wk)],
  ['Cooking card: week plan', 10, () => K.ensureWeekPlan(ck, now)],
  ['Cooking card: cooked in the fridge', 10, () => V.cookedHomeHtml(ck, now)],
  ['Cooking card: today', 15, () => V.cardHtml(ck, { realNow: now, childLabel: () => 'her', sick: false, undo: null })],
  // 873: Faith, Calm, To-do and About you (600 quick answers, 120 check-ins)
  ['Faith card: current day, done today', 5, () => { FC.currentDay(fc, 120); FC.finishedToday(fc, now); }],
  ['Calm card: today and the suggestion', 15, () => { CA.today(ca, now); CA.suggest(ca, now, {}); }],
  ['To-do card: groups', 10, () => TD.groups(td, now)],
  ['About you card: For you guidance', 15, () => ME.guidance(me, now, 3)],
  ['About you card: what\'s working', 15, () => ME.working(me, now, ca)]
];
let total = 0;
const out = checks.map(([name, budget, f]) => { const ms = best(f); total += ms; return [name, budget, ms]; });
out.forEach(([name, budget, ms]) => console.log((ms < budget ? 'ok ' : 'SLOW ') + name + ': ' + ms.toFixed(2) + ' ms (budget ' + budget + ')'));
const slow = out.filter(([, budget, ms]) => ms >= budget).map(([name, budget, ms]) => name + ' ' + ms.toFixed(2) + ' ms >= ' + budget);
assert.deepStrictEqual(slow, [], 'slow Home card work');
assert.ok(total < 80, 'all of it together ' + total.toFixed(2) + ' ms');
// the cards really built something from the big store (so a broken shortcut can't pass as fast)
assert.ok(T.stats(tg).known > 0 && R.dueCount(tg) >= 0);
assert.ok(/Cooked dish/.test(V.cookedHomeHtml(ck, now)), 'the cooked list is drawn');
assert.ok(W.adviceKinds(wk).length >= 10);
console.log('Home card work in all: ' + total.toFixed(2) + ' ms');
console.log(checks.length + ' perf checks passed');

/* How big the phone's saved data gets: 120 days (his parental leave) of heavy daily use through the real cores, all
   stores together, must stay well under the WebView's localStorage quota (about 5 million characters per app), and
   the logs that are capped stay capped after a year. (A refused save is shown on Home: tests/e2e-savefail.cjs.) */
'use strict';
const assert = require('assert');
const { simulate } = require('./lib/year.cjs');
const sizes = (s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, JSON.stringify(v).length]));
const total = (z) => Object.values(z).reduce((a, b) => a + b, 0);
const z120 = sizes(simulate(120));
console.log('120 days:', JSON.stringify(z120), 'total', total(z120));
assert.ok(total(z120) < 2500000, 'under half the quota after 120 days: ' + total(z120));
const s365 = simulate(365);
assert.ok(s365['wl.tagalog.v1'].answers.length <= 1000 && s365['wl.tagalog.v1'].reviews.length <= 600, 'Tagalog logs capped');
assert.ok(s365['wl.coach.v1'].history.length <= 300, 'coach history capped');
assert.ok(s365['wl.me.v1'].feedback.length <= 600, 'quick answers capped');
const z365 = sizes(s365);
console.log('365 days total', total(z365), 'calm', z365['wl.calm.v1']);
assert.ok(z365['wl.calm.v1'] < 400000, 'a year of Calm (3 a day incl. a rated sit) stays small: ' + z365['wl.calm.v1']);
assert.ok(total(z365) < 4000000, 'a year of everything stays under the quota: ' + total(z365));
// his own words (quick answers, sits, check-in notes, 600 characters each, every day) and the autopilot's replies stay bounded
assert.ok(s365['wl.calm.v1'].sessions.filter((x) => x.note).length <= 200, 'sit notes: only the newest 200 kept');
assert.ok(s365['wl.calm.v1'].sessions.slice(-200).every((x) => x.id !== 'count' || x.note), 'the newest sits keep theirs');
assert.ok(Object.keys(s365['wl.me.v1'].checkins).length <= 120, 'check-ins (with notes) capped at 120 days');
assert.ok(s365['wl.notes.v1'].notes.every((x) => !x.reply || x.reply.length <= 300), 'replies at most 300 characters');
const y2 = simulate(730), s730 = sizes(y2);
console.log('730 days:', JSON.stringify(s730), 'total', total(s730));
assert.ok(total(s730) < 4500000, 'two years of heavy daily use stays under 4.5M chars (WebView ~5M quota): ' + total(s730));
assert.strictEqual(y2['fc.v1'].journal.length, 730, 'his own journal writing is never dropped');
for (const k of ['wl.me.v1', 'wl.notes.v1', 'wl.calm.v1', 'wl.workout.v1']) assert.ok(s730[k] < 1.25 * Math.max(z365[k], 1) + 50000, k + ': a second year adds little (bounded): ' + z365[k] + ' -> ' + s730[k]);
const sitWords = (st) => st.sessions.reduce((a, x) => a + (x.note ? x.note.length : 0), 0);
assert.ok(sitWords(y2['wl.calm.v1']) <= 200 * 600, 'sit notes after two years: at most 200 x 600 characters: ' + sitWords(y2['wl.calm.v1']));
// the backup / Drive sync file has the same stores as JSON strings: a year must stay well under what the phone reads
// back from Drive (Sync.MAX_READ_BYTES, 16 MB) and quick to write
const backup = JSON.stringify({ app: 'wellness', exported: new Date().toISOString(), stores: Object.fromEntries(Object.entries(s365).map(([k, v]) => [k, JSON.stringify(v)])), requests: [], acked: [] });
console.log('a year as a backup/sync file:', backup.length, 'chars');
assert.ok(Buffer.byteLength(backup, 'utf8') < 4 * 1024 * 1024, 'backup of a year < 4 MB: ' + Buffer.byteLength(backup, 'utf8'));
// to-dos: done ones older than 30 days go when the app starts (todo.js tidyNow), so a year of daily errands stays small
const TD = require('../app/www/modules/todo/todo-core.js');
const td = JSON.parse(JSON.stringify(s365['wl.todo.v1'])); TD.tidy(td, new Date(2026, 10, 18 + 364, 20, 0));
const end = new Date(2026, 10, 18 + 364, 20, 0).getTime();
assert.ok(td.tasks.filter((x) => x.done).every((x) => end - Date.parse(x.done) <= 30 * 864e5), 'only the last 30 days of done tasks are kept');
assert.ok(JSON.stringify(td).length < JSON.stringify(s365['wl.todo.v1']).length / 2, 'tidy at least halves a year of to-dos: ' + JSON.stringify(td).length);
assert.ok(td.tasks.some((x) => x.repeat === 'weekly') && td.tasks.some((x) => x.repeat === 'monthly'), 'repeats are never tidied away');
// 633: a full Cooking planner (the most the app keeps: 80 long chat messages, Claude's week of recipes, a 150-item
// fridge, 4 people, weeks of ticks and estimates) stays bounded, also after the app's own load (validate)
{
  const CK = require('../app/www/modules/cook/cook-core.js');
  const P = require('../app/www/modules/cook/cook-plan.js');
  const now = new Date(2026, 11, 9, 19, 0);
  const ck = CK.defaults(); CK.ensureWeekPlan(ck, now);
  const days = CK.weekDays(now);
  const long = (n, c) => (c + ' ').repeat(Math.ceil(n / 2)).slice(0, n);
  for (let i = 0; i < 200; i++) P.addMessage(ck, i % 2 ? 'claude' : 'me', long(3000, 'w' + (i % 7)), new Date(now.getTime() - (200 - i) * 6e4));
  const meal = (d, m) => ({ title: 'Claude ' + m + ' ' + d + ' ' + long(80, 't'), note: long(200, 'n'), babyNote: long(300, 'b'), tip: long(300, 'p'),
    steps: Array.from({ length: 10 }, (_, k) => long(300, 's' + k)),
    ingredients: Array.from({ length: 15 }, (_, k) => ({ name: 'ingredient ' + k + ' ' + long(40, 'i'), qty: k + 1, unit: 'g', cat: 'produce' })) });
  CK.applyAiPlan(ck, { days: days.map((d) => ({ date: d, breakfast: meal(d, 'breakfast'), lunch: meal(d, 'lunch'), dinner: meal(d, 'dinner') })) }, now);
  for (let i = 0; i < 300; i++) CK.addPantryItem(ck, { name: 'Fridge item ' + i + ' ' + long(50, 'f'), qty: 2, unit: 'g', status: 'plenty', cat: 'produce' }, now);
  const pl = P.get(ck);
  ['Mom', 'Lola', 'Tito'].forEach((n) => P.setPerson(ck, { name: n, kind: 'adult-f', eats: true }));
  const E = { kcal: 500, pro: 20, carb: 60, fat: 15, fib: 4, iron: 2, ca: 200, vitc: 20, k: 400, vita: 200, vitd: 2, zinc: 2, b12: 1, fol: 80, dha: 50, na: 300 };
  for (let w = 0; w < 26; w++) for (let d = 0; d < 7; d++) for (const m of ['breakfast', 'lunch', 'dinner']) {
    const day = CK.iso(new Date(now.getTime() - (w * 7 + d) * 864e5));
    pl.meals[day + '|' + m] = { title: long(120, 'm'), adult: E, child: E };
    pl.guests[day + '|' + m] = 2; pl.days[day] = { out: true, note: long(120, 'o') };
  }
  for (let w = 0; w < 12; w++) { ck.bought = ck.bought || {}; ck.bought[CK.weekDays(new Date(now.getTime() - w * 7 * 864e5))[0]] = Object.fromEntries(Array.from({ length: 60 }, (_, k) => ['=food ' + k + ' ' + w, true])); }
  // 713: a full fridge history (693 keeps eaten dishes 3 weeks, at most 30): 60 dishes with long names over 3 weeks
  for (let i = 0; i < 60; i++) { const day = CK.iso(new Date(now.getTime() - (i % 21) * 864e5)); const m = i % 2 ? 'lunch' : 'dinner'; P.setCooked(ck, day, m, long(200, 'c' + i), i % 3, now); }
  P.prune(ck, now); // every chat answer prunes old estimates, days out and guests (applyChat)
  const raw = JSON.stringify(ck).length;
  const loaded = CK.validate(JSON.parse(JSON.stringify(ck)));
  const sz = JSON.stringify(loaded).length;
  console.log('a full Cooking planner:', raw, 'chars as kept,', sz, 'after a load');
  assert.ok(P.get(ck).chat.length <= 80, 'chat capped at 80 messages');
  // 639: newest 30 chat messages stay whole, older 50 trim to 600 chars so the full planner stays well under 350k
  assert.ok(P.get(ck).chat.slice(0, 50).every((m) => m.text.length <= 600 && m.cut === true), 'older 50 long messages trimmed to 600 chars with cut flag');
  assert.ok(P.get(ck).chat.slice(50).every((m) => m.text.length > 2900 && !m.cut), 'newest 30 long messages kept whole');
  assert.ok(raw < 650000, 'a full Cooking planner as kept stays under 650k chars: ' + raw);
  assert.ok(sz < 350000, 'and under 350k after the app loads it (fridge capped at 150, older chat trimmed): ' + sz);
  assert.ok(loaded.pantry.length <= 150 && Object.keys(loaded.planner.meals).length <= 120 && Object.keys(loaded.planner.days).length <= 40, 'fridge and planner capped on load');
  assert.ok(P.get(ck).cooked.length <= 30 && loaded.planner.cooked.length <= 30, '713: cooked food list capped at 30: ' + P.get(ck).cooked.length);
  assert.ok(JSON.stringify(loaded.planner.cooked).length < 8000, '713: the fridge history stays small: ' + JSON.stringify(loaded.planner.cooked).length);
}
console.log('storage size checks passed');

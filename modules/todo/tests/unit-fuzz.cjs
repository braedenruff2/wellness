/* Task 508: to-do quick add, fuzzed. Random phrases built from plain text + a time + a repeat + a date, in any order,
   typed at random moments across a year (DST change days, 23:59, 00:00). Runs in four time zones (run-all).
   node modules/todo/tests/unit-fuzz.cjs */
'use strict';
const assert = require('assert');
const T = require('../../../app/www/modules/todo/todo-core.js');
const D = require('../../../app/www/lib/dates.js');
let n = 0;
function t(name, f) { f(); n++; console.log('ok', name); }
let seed = 20261128;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const WORDS = ['call Mom', 'bins', 'pay rent', 'buy milk', 'friend wedding gift', 'email the landlord', 'sundeck stain',
  'pick up meds', 'Christmas lights', 'book dentist', 'month end report', 'thank Lola', 'fix the gate at the stairs',
  'oil change', 'call friend', 'water plants', 'taxes', 'monday.com login', 'at home stuff', 'every little thing'];
const TIMES = [['at 7pm', '19:00'], ['at 7:30 am', '07:30'], ['9am', '09:00'], ['at noon', '12:00'], ['at 14:00', '14:00'],
  ['at 2', '14:00'], ['at 02:30', '02:30'], ['at 11.15pm', '23:15'], ['12pm', '12:00'], ['12am', '00:00']];
const REPEATS = [['every day', 'daily'], ['daily', 'daily'], ['every weekday', 'weekdays'], ['weekly', 'weekly'],
  ['every other week', 'biweekly'], ['monthly', 'monthly'], ['every 3 months', 'month3'], ['every year', 'yearly'],
  ['every thursday', 'weekly'], ['every other friday', 'biweekly'], ['every 15th', 'monthly'], ['every 31st', 'monthly'],
  ['every last friday', 'monthly'], ['every last day of the month', 'monthly'], ['last day of every month', 'monthly']];
const DAYS = [['tomorrow', 1], ['today', 0], ['fri', null], ['next tuesday', null], ['in 3 days', 3], ['in a week', 7],
  ['next week', null], ['this weekend', null], ['dec 24', null], ['24/12', null], ['the 1st of march', null], ['on the 1st', null], ['the 30th', null],
  ['last day of the month', null], ['on the last friday of the month', null]];
const STRAY = /\s(at|on|every|next|in|the|this)$/i;
// moments: every day of a year at awkward hours, plus the DST change days (Halifax / New York: 8 Mar, 1 Nov 2026)
const moments = [];
for (let d = 0; d < 366; d += 3) moments.push(new Date(2026, 0, 1 + d, pick([0, 1, 9, 13, 19, 23]), pick([0, 1, 30, 59])));
[[2, 8], [10, 1], [2, 7], [9, 31], [11, 31], [1, 28]].forEach(([m, d]) => [0, 1, 2, 3, 23].forEach((h) => moments.push(new Date(2026, m, d, h, 59))));

t('random phrases never throw and always give a sane task', () => {
  let checked = 0;
  for (const now of moments) {
    const today = D.iso(now), yearOut = D.addDays(today, 400);
    for (let i = 0; i < 25; i++) {
      const parts = [];
      const time = rnd() < 0.5 ? pick(TIMES) : null, rep = rnd() < 0.35 ? pick(REPEATS) : null, day = rnd() < 0.5 ? pick(DAYS) : null;
      if (time) parts.push(time[0]); if (rep) parts.push(rep[0]); if (day && !rep) parts.push(day[0]);
      for (let k = parts.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [parts[k], parts[j]] = [parts[j], parts[k]]; }
      const base = pick(WORDS), text = [base].concat(parts).join(' ');
      const q = T.quickParse(text, now), label = JSON.stringify(text) + ' at ' + now.toString().slice(0, 24) + ' -> ' + JSON.stringify(q);
      assert.ok(q.text && q.text.trim(), 'text kept: ' + label);
      assert.ok(!STRAY.test(q.text) || STRAY.test(base), 'no stray keyword left: ' + label);
      if (q.due !== null) {
        assert.ok(D.isDate(q.due), 'due is a date: ' + label);
        assert.ok(q.due >= today, 'due never in the past: ' + label);
        assert.ok(q.due <= yearOut, 'due within a year: ' + label);
      }
      if (q.at !== null) assert.ok(/^([01]\d|2[0-3]):[0-5]\d$/.test(q.at), 'at is HH:MM: ' + label);
      if (time && !STRAY.test(base)) assert.strictEqual(q.at, time[1], 'time read: ' + label);
      if (rep) assert.strictEqual(q.repeat, rep[1], 'repeat read: ' + label);
      if (day && !rep && day[1] !== null) assert.strictEqual(q.due, D.addDays(today, day[1]), 'day read: ' + label);
      if (time && !rep && !day && q.at) {
        const hm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
        assert.strictEqual(q.due, q.at <= hm ? D.addDays(today, 1) : today, 'a time already gone today moves to tomorrow: ' + label);
      }
      const st = T.defaults(), task = T.add(st, text, null, now);
      assert.ok(task && task.text === q.text, 'add keeps the parsed text: ' + label);
      if (task.repeat === 'weekdays') assert.ok([0, 6].indexOf(new Date(task.due + 'T12:00').getDay()) < 0, 'weekdays starts on a weekday: ' + label);
      checked++;
    }
  }
  assert.ok(checked > 3000, 'checked ' + checked);
});

t('a repeating task ticked 400 times always moves forward and keeps its rule', () => {
  for (const [phrase, rule] of REPEATS.concat([['rent on dec 31 monthly', 'monthly'], ['leap feb 29 yearly', 'yearly']])) {
    for (const now of [new Date(2026, 0, 31, 9), new Date(2026, 2, 7, 23, 59), new Date(2026, 9, 31, 23, 30), new Date(2026, 1, 28, 0, 1)]) {
      const st = T.defaults(), task = T.add(st, 'x ' + phrase, null, now);
      assert.strictEqual(task.repeat, rule, phrase);
      const mday = task.mday, lastWd = task.lastWd;
      let prev = task.due, day = D.iso(now);
      for (let i = 0; i < 400; i++) {
        T.complete(st, task.id, new Date(prev + 'T10:00'), prev);
        assert.ok(task.due > prev, phrase + ': ' + prev + ' -> ' + task.due);
        const dt = new Date(task.due + 'T12:00'), gap = Math.round((dt - new Date(prev + 'T12:00')) / 864e5);
        if (rule === 'daily') assert.strictEqual(gap, 1, phrase);
        if (rule === 'weekly') assert.strictEqual(gap, 7, phrase);
        if (rule === 'biweekly') assert.strictEqual(gap, 14, phrase);
        if (rule === 'weekdays') { assert.ok(dt.getDay() >= 1 && dt.getDay() <= 5, phrase + ' on ' + task.due); assert.ok(gap >= 1 && gap <= 3, phrase); }
        if (lastWd != null) {
          assert.strictEqual(dt.getDay(), lastWd, phrase + ' keeps weekday ' + lastWd + ': ' + task.due);
          assert.notStrictEqual(new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 7).getMonth(), dt.getMonth(), phrase + ' is the last in its month: ' + task.due);
        }
        if (mday) {
          const last = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
          assert.strictEqual(dt.getDate(), Math.min(mday, last), phrase + ' keeps day ' + mday + ': ' + task.due);
        }
        prev = task.due; day = prev;
      }
      assert.strictEqual(st.tasks.filter((x) => x.fromRepeat === task.id).length, 400, phrase + ' logs each tick');
      void day;
    }
  }
});

t('odd input: empty, only keywords, very long, emoji', () => {
  const now = new Date(2026, 10, 28, 14, 0);
  for (const s of ['', '   ', 'tomorrow', 'every day', 'at 7pm', 'fri at 7pm', 'x'.repeat(5000) + ' tomorrow', '🎄 lights tomorrow at 6pm', 'at at at', 'in 999 days', 'in 0 days', '31/2', '99/99', 'at 25:00', 'at 7:75pm']) {
    const q = T.quickParse(s, now);
    assert.strictEqual(typeof q.text, 'string', s.slice(0, 20));
    if (s.trim()) assert.ok(q.text.length > 0, 'a keyword-only line stays as text: ' + s.slice(0, 20));
    if (q.due) assert.ok(q.due >= '2026-11-28' && q.due <= '2027-12-31', s.slice(0, 20) + ' -> ' + q.due);
  }
  assert.strictEqual(T.quickParse('🎄 lights tomorrow at 6pm', now).text, '🎄 lights');
  assert.strictEqual(T.quickParse('x'.repeat(5000) + ' tomorrow', now).due, '2026-11-29');
});
console.log(n + ' to-do fuzz tests passed');

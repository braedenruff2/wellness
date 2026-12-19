/* Parenting coach logic tests. node modules/coach/tests/unit.cjs */
'use strict';
const assert = require('assert');
const K = require('../../../app/www/modules/coach/coach-core.js');
let n = 0;
function t(name, f) { f(); n++; console.log('ok', name); }

t('age in words', () => {
  const b = '2025-11-24';
  assert.strictEqual(K.ageMonths(b, new Date(2026, 10, 23)), 11, 'the day before her birthday');
  assert.strictEqual(K.ageMonths(b, new Date(2026, 10, 24)), 12);
  assert.strictEqual(K.ageText(b, new Date(2026, 10, 23)), '11 months old');
  assert.strictEqual(K.ageText(b, new Date(2027, 10, 24)), '24 months old'.replace('24 months', '2 years'));
  assert.strictEqual(K.ageText(b, new Date(2028, 0, 25)), '2 years and 2 months old');
  assert.strictEqual(K.ageText(b, new Date(2025, 11, 3)), '9 days old');
  assert.strictEqual(K.ageText(b, new Date(2025, 11, 12)), '2 weeks old');
  assert.strictEqual(K.ageText(b, new Date(2025, 11, 24)), '1 month old');
  assert.strictEqual(K.ageText('2026-12-25', new Date(2026, 10, 19)), '', 'not born yet');
  assert.strictEqual(K.ageText('', new Date()), '');
  assert.strictEqual(K.ageMonths('2024-01-31', new Date(2024, 1, 28)), 0, 'not yet');
  assert.strictEqual(K.ageMonths('2024-01-31', new Date(2024, 1, 29)), 1, 'born on the 31st: a month old on the last day of February');
  assert.strictEqual(K.ageMonths('2025-10-31', new Date(2026, 10, 30)), 13, 'end of a 30-day month');
  assert.strictEqual(K.ageText('2024-02-29', new Date(2026, 1, 28)), K.ageText('2024-02-29', new Date(2026, 2, 1)), '29 Feb birthday: 2 on 28 Feb');
  // spring-forward DST (2026-03-08 in North America): 23-hour day still counts as 1 full calendar day
  assert.strictEqual(K.ageText('2026-03-08', new Date(2026, 2, 9, 0, 30)), '1 day old');
  assert.strictEqual(K.ageText('2026-03-07', new Date(2026, 2, 9, 0, 30)), '2 days old');
});

t('scenario, grade, skills and what to practise next', () => {
  const s = K.defaults(); s.child = { name: 'Kid', birth: '2025-11-24' };
  assert.strictEqual(K.suggestSkill(s), K.SKILLS[0]);
  const now = new Date(2026, 10, 19);
  const inp = K.scenarioInput(s, null, now);
  assert.deepStrictEqual([inp.child, inp.age, inp.skill], ['Kid', '11 months old', 'Connection']);
  assert.throws(() => K.setScenario(s, { title: 'x' }, now), /scenario/);
  K.setScenario(s, { title: 'T', skill: 'Made up skill', scenario: 'S <b>', question: 7 }, now);
  assert.strictEqual(s.current.skill, 'Connection', 'unknown skill falls back');
  assert.strictEqual(s.current.question, 'What do you do and say?');
  const h = K.grade(s, 'I would hug her', { score: '8', good: ['a', 5], sources: [{ title: 'AAP', url: 'https://healthychildren.org' }, { url: 'javascript:alert(1)' }] }, now);
  assert.strictEqual(h.result.score, 8);
  assert.deepStrictEqual(h.result.good, ['a']);
  assert.strictEqual(h.result.sources.length, 1, 'only https links');
  assert.strictEqual(s.current, null);
  assert.strictEqual(K.suggestSkill(s), K.SKILLS[1], 'next untried skill');
  K.SKILLS.slice(1).forEach((sk, i) => { K.setScenario(s, { skill: sk, scenario: 'S' }, now); K.grade(s, 'answer here', { score: 9 - (i % 3) }, now); });
  const st = K.skillStats(s);
  assert.ok(st.every((x) => x.n === 1));
  const low = st.slice().sort((a, b) => a.avg - b.avg)[0].skill;
  assert.strictEqual(K.suggestSkill(s), low, 'then the weakest');
  assert.strictEqual(K.scenarioInput(s, 'Sleep', now).recent.length, 10);
  { // scores over time, oldest first, the last 10 kept
    const q = K.defaults();
    for (let i = 1; i <= 12; i++) { K.setScenario(q, { skill: 'Sleep', scenario: 'S' }, now); K.grade(q, 'answer here', { score: (i % 10) + 1 }, now); }
    const sl = K.skillStats(q).find((x) => x.skill === 'Sleep');
    assert.strictEqual(sl.n, 12); assert.deepStrictEqual(sl.scores, [4, 5, 6, 7, 8, 9, 10, 1, 2, 3]);
    assert.ok(K.skillStats(q).filter((x) => x.skill !== 'Sleep').every((x) => Array.isArray(x.scores) && !x.scores.length));
  }
  assert.strictEqual(K.grade(K.defaults(), 'x', {}), null, 'nothing to grade');
  const bad = K.cleanResult({ score: 42 });
  assert.strictEqual(bad.score, null);
});

t('a real situation: advice kept (no score), practised as a scenario, kept through backup', () => {
  const s = K.defaults(); s.child.birth = '2025-11-24';
  assert.throws(() => K.addReal(s, 'x', {}), /advice/);
  const h = K.addReal(s, 'She screams in the car seat', { title: 'Car seat', skill: 'Nope', steps: ['a', 5, 'b'], say: ['hi'], summary: 'S', sources: [{ title: 'x', url: 'javascript:alert(1)' }] }, new Date(2026, 10, 19));
  assert.strictEqual(h.kind, 'real'); assert.strictEqual(h.skill, 'Connection'); assert.deepStrictEqual(h.advice.steps, ['a', 'b']);
  assert.deepStrictEqual(h.advice.sources, [], 'only https links');
  assert.deepStrictEqual(K.skillStats(s).filter((x) => x.n), [], 'not a score');
  const c = K.practiseReal(s, h.id, new Date(2026, 10, 19));
  assert.strictEqual(c.scenario, 'She screams in the car seat'); assert.ok(/Next time/.test(c.question));
  assert.strictEqual(K.practiseReal(s, 'nope'), null);
  const v = K.validate(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(v.history[0].kind, 'real'); assert.deepStrictEqual(v.history[0].advice.steps, ['a', 'b']);
});
t('what she can do now: chips toggle in list order, a note, sent with scenario requests, kept by a restore', () => {
  const s = K.defaults(); s.child.birth = '2025-06-10';
  assert.strictEqual(K.canText(s), '');
  assert.strictEqual(K.scenarioInput(s, null, new Date(2026, 5, 10)).can, '');
  K.toggleCan(s, 'Climbs'); K.toggleCan(s, 'Walks'); K.toggleCan(s, 'Gets down by herself');
  assert.deepStrictEqual(s.child.can, ['Walks', 'Gets down by herself', 'Climbs'], 'list order');
  K.toggleCan(s, 'Climbs');
  assert.deepStrictEqual(s.child.can, ['Walks', 'Gets down by herself'], 'tap again: off');
  assert.strictEqual(K.toggleCan(s, 'Flies'), null, 'unknown chip');
  K.setCanNote(s, '  says mama and dada  ');
  assert.strictEqual(K.canText(s), 'walks; gets down by herself. Also: says mama and dada');
  assert.strictEqual(K.scenarioInput(s, 'Sleep', new Date(2026, 5, 10)).can, 'walks; gets down by herself. Also: says mama and dada');
  K.setCanNote(s, ''); assert.strictEqual(s.child.canNote, undefined);
  K.setCanNote(s, 'x'.repeat(500)); assert.strictEqual(s.child.canNote.length, 300);
  const v = K.validate({ child: { name: 'K', birth: '2025-06-10', can: ['Points', 'Walks', 'Walks', 'Hacks', 5], canNote: 'only note' }, history: [] });
  assert.deepStrictEqual(v.child.can, ['Walks', 'Points']);
  assert.strictEqual(v.child.canNote, 'only note');
  const w = K.validate({ child: { name: 'K', birth: '2025-06-10' }, history: [] });
  assert.strictEqual(w.child.can, undefined); assert.strictEqual(K.canText(w), '');
});

t('validate: a damaged backup can not break it', () => {
  assert.strictEqual(K.validate(null), null);
  const v = K.validate({ child: { name: 'K'.repeat(100), birth: 'yesterday' }, history: [null, { at: 'x', scenario: 's' }, { at: '2026-11-19T10:00:00Z', scenario: 's', skill: 'Sleep', result: { score: 5 } }] });
  assert.strictEqual(v.child.name.length, 40);
  assert.strictEqual(v.child.birth, '');
  assert.strictEqual(v.history.length, 1);
  assert.strictEqual(v.history[0].result.score, 5);
});
t('tips: "Try this week" lines from the last 7 days, newest first, no repeats', () => {
  const s = K.defaults(); s.child = { name: 'Kid', birth: '2025-11-24' };
  const add = (day, practice, skill) => { K.setScenario(s, { scenario: 'x', skill: skill || 'Sleep' }, new Date(2026, 10, day)); K.grade(s, 'my answer', { score: 7, practice: practice }, new Date(2026, 10, day, 12)); };
  add(10, 'Too old');
  add(15, 'Name her feelings.', 'Connection');
  add(16, '');
  add(17, 'Same bedtime song');
  add(18, 'name her feelings. ');
  add(19, 'Pause before you answer');
  const now = new Date(2026, 10, 19, 20);
  assert.deepStrictEqual(K.tips(s, now).map((x) => x.text), ['Pause before you answer', 'name her feelings.', 'Same bedtime song']);
  assert.deepStrictEqual(K.tips(s, now, 5).map((x) => x.text), ['Pause before you answer', 'name her feelings.', 'Same bedtime song']);
  assert.strictEqual(K.tips(s, new Date(2026, 11, 30)).length, 0, 'all older than a week');
  assert.strictEqual(K.tips(K.defaults(), now).length, 0);
  K.addReal(s, 'She bites', { steps: ['a'] }, new Date(2026, 10, 19, 13));
  assert.strictEqual(K.tips(s, now).length, 3, 'advice for a real situation has no "try this week" line');
});
t('validate keeps the scenario he was answering and his drafts', () => {
  const s = K.defaults(); s.child = { name: 'Kid', birth: '2025-11-24' };
  K.setScenario(s, { title: 'T', skill: 'Sleep', scenario: 'S' }, new Date(2026, 10, 19));
  s.current.answer = 'half an answer'; s.realDraft = 'she bites';
  const v = K.validate(JSON.parse(JSON.stringify(s)));
  assert.deepStrictEqual([v.current.scenario, v.current.answer, v.current.skill, v.realDraft], ['S', 'half an answer', 'Sleep', 'she bites']);
  assert.strictEqual(K.validate({ history: [], current: { scenario: '  ' } }).current, null);
  assert.strictEqual(K.validate({ history: [], current: 'x', realDraft: 5 }).realDraft, undefined);
});
t('a grade that comes back after he moved on is saved for the scenario he answered', () => {
  const s = K.defaults(); s.child.birth = '2025-06-10';
  K.setScenario(s, { title: 'X', skill: 'Crying and comfort', scenario: 'scenario X text here', question: 'What do you do?' });
  const x = s.current;
  K.setScenario(s, { title: 'Y', skill: 'Sleep', scenario: 'scenario Y text here', question: 'What do you do?' });
  const h = K.grade(s, 'my answer to X, long enough', { score: 7, verdict: 'ok' }, null, x);
  assert.strictEqual(h.title, 'X'); assert.strictEqual(s.current.title, 'Y', 'the new scenario stays');
});
t('tipNotes: his "Did you try it?" and "Not for me?" answers on tips, newest last, with the tip text', () => {
  const s = K.defaults(); s.child = { name: 'Kid', birth: '2025-11-24' };
  K.setScenario(s, { scenario: 'x', skill: 'Safety' }, new Date(2026, 10, 18));
  const h = K.grade(s, 'my answer', { score: 7, practice: 'Pause one beat after a wobble' }, new Date(2026, 10, 18, 12));
  K.setScenario(s, { scenario: 'y', skill: 'Sleep' }, new Date(2026, 10, 19));
  const h2 = K.grade(s, 'my answer', { score: 6, practice: 'Same bedtime song' }, new Date(2026, 10, 19, 12));
  const me = { feedback: [
    { part: 'coach', kind: 'after', about: 'tip:' + h2.id, a: { tried: 'Didn’t work' } },
    { part: 'coach', kind: 'after', about: 'tip:' + h.id, a: { tried: 'Not yet' } },
    { part: 'calm', kind: 'notfit', about: 'tip:' + h.id, a: { reasons: ['Too long'] } },
    { part: 'coach', kind: 'notfit', about: 'tip:' + h.id, a: { reasons: ['I know this already', 5] }, shown: 'Pause one beat after a wobble', note: ' She already does this ' },
    { part: 'coach', kind: 'notfit', about: 'tip:gone', a: { reasons: [] }, shown: 'An old tip', note: '' },
    { part: 'coach', kind: 'notfit', about: 'tip:gone2', a: { reasons: [] } },
    { part: 'coach', kind: 'notfit', about: 'advice:x', a: { reasons: [] }, shown: 'not a tip' }
  ] };
  assert.deepStrictEqual(K.tipNotes(s, me), [
    { tip: 'Same bedtime song', skill: 'Sleep', tried: 'Didn’t work' },
    { tip: 'Pause one beat after a wobble', skill: 'Safety', notForMe: true, reasons: ['I know this already'], note: 'She already does this' },
    { tip: 'An old tip', notForMe: true }
  ]);
  assert.strictEqual(K.tipNotes(s, me, 1).length, 1);
  assert.strictEqual(K.tipNotes(s, me, 1)[0].tip, 'An old tip', 'keeps the newest');
  assert.deepStrictEqual(K.tipNotes(s, null), []);
  assert.deepStrictEqual(K.tipNotes(s, { feedback: 'x' }), []);
});
t('workedTips: tips rated "It worked", newest first, deduped, survives past 7 days, excludes Not for me', () => {
  const s = K.defaults(); s.child = { name: 'Kid', birth: '2025-11-24' };
  const add = (day, practice, skill) => {
    K.setScenario(s, { scenario: 'x', skill: skill || 'Sleep' }, new Date(2026, 9, day));
    return K.grade(s, 'my answer', { score: 8, practice }, new Date(2026, 9, day, 12));
  };
  const hOld = add(1, 'Sing the same quiet song', 'Sleep');
  const hDup = add(5, 'sing the same quiet song ', 'Routines');
  const hMid = add(10, 'Offer two safe choices', 'Connection');
  const hNotFit = add(12, 'Count to three', 'Safety');
  const hOther = add(14, 'Use a calm whisper', 'Crying and comfort');
  const me = { feedback: [
    { part: 'coach', kind: 'after', about: 'tip:' + hOld.id, at: '2026-10-02T12:00:00Z', a: { tried: 'It worked' } },
    { part: 'coach', kind: 'after', about: 'tip:' + hDup.id, at: '2026-10-06T12:00:00Z', a: { tried: 'It worked' } },
    { part: 'coach', kind: 'after', about: 'tip:' + hMid.id, at: '2026-10-11T12:00:00Z', edited: '2026-10-20T12:00:00Z', a: { tried: 'It worked' } },
    { part: 'coach', kind: 'after', about: 'tip:' + hNotFit.id, at: '2026-10-13T12:00:00Z', a: { tried: 'It worked' } },
    { part: 'coach', kind: 'notfit', about: 'tip:' + hNotFit.id, at: '2026-10-14T12:00:00Z', a: { reasons: ['Doesn’t fit my situation'] } },
    { part: 'coach', kind: 'after', about: 'tip:' + hOther.id, at: '2026-10-15T12:00:00Z', a: { tried: 'Sort of' } },
    { part: 'coach', kind: 'after', about: 'tip:missing', at: '2026-10-16T12:00:00Z', a: { tried: 'It worked' } }
  ] };
  const w = K.workedTips(s, me);
  assert.deepStrictEqual(w.map((x) => [x.id, x.text, x.skill]), [
    [hMid.id, 'Offer two safe choices', 'Connection'],
    [hDup.id, 'sing the same quiet song', 'Routines']
  ], 'edited timestamp newest first, deduped to newest, excludes Sort of / notfit / missing');
  assert.strictEqual(K.workedTips(s, me, 1).length, 1);
  assert.deepStrictEqual(K.workedTips(s, null), []);
  assert.deepStrictEqual(K.workedTips(s, { feedback: 'bad' }), []);
});
t('tipNotes orders feedback chronologically by timestamp and validate/ageMonths reject impossible calendar dates', () => {
  const s = K.defaults(); s.child = { name: 'Kid', birth: '2025-11-24' };
  const me = { feedback: [
    { part: 'coach', kind: 'notfit', about: 'tip:newer', at: '2026-11-20T12:00:00Z', shown: 'Newer tip', a: { reasons: ['I know this already'] } },
    { part: 'coach', kind: 'notfit', about: 'tip:older', at: '2026-11-18T12:00:00Z', shown: 'Earlier-day logged tip', a: { reasons: ['Too long'] } }
  ] };
  assert.deepStrictEqual(K.tipNotes(s, me, 1).map((x) => x.tip), ['Newer tip'], 'earlier-day entry appended later does not displace newer tip');
  assert.strictEqual(K.ageMonths('2025-02-30', new Date(2026, 10, 20)), null);
  assert.strictEqual(K.ageText('2025-13-01', new Date(2026, 10, 20)), '');
  assert.strictEqual(K.validate({ child: { name: 'Kid', birth: '2025-02-30' }, history: [] }).child.birth, '');
  assert.strictEqual(K.validate({ child: { name: 'Kid', birth: '2024-02-29' }, history: [] }).child.birth, '2024-02-29');
});
t('teachForAge, setTeach, doneToday, doneInLast, and validate persistence', () => {
  const s = K.defaults();
  assert.strictEqual(K.teachForAge(s, new Date(2026, 10, 20)), null, 'no birthday -> null');
  assert.ok(K.TEACH.some((x) => x.id === 'opencup' && x.from === 6), 'open cup starts at 6 months');
  assert.ok(K.TEACH.some((x) => x.id === 'sleepnear' && x.from <= 12 && x.to >= 15), 'falling asleep in the crib is offered at 12-15 months');
  // 11-month-old: open cup is in "now", bottle transition/spoon are in "next" (12m), tummy time (0-6m) is in "earlier"
  s.child.birth = '2025-12-15';
  const now11 = new Date(2026, 10, 20); // 11 months
  const t11 = K.teachForAge(s, now11);
  assert.strictEqual(t11.ageMonths, 11);
  assert.ok(t11.now.some((x) => x.id === 'opencup'), 'open cup shown in now at 11m');
  assert.ok(t11.next.some((x) => x.id === 'nobottle' && x.from === 12), 'bottle transition previewed in coming up next');
  assert.ok(t11.earlier.some((x) => x.id === 'tummy'), 'unfinished earlier skill listed gently');
  // At 14 months, open cup (6-12m) moves to "earlier" catch-up unless marked done
  const now14 = new Date(2027, 1, 20);
  assert.ok(K.teachForAge(s, now14).earlier.some((x) => x.id === 'opencup'), 'missed 6-12m open cup shows in catch-up at 14m');
  K.setTeach(s, 'opencup', 'doing');
  assert.strictEqual(s.teach.opencup, 'doing');
  assert.deepStrictEqual(K.scenarioInput(s, null, now14).practising, ['Drink from an open cup'], 'practising skills included in scenario input');
  K.setTeach(s, 'opencup', 'done');
  assert.ok(!K.teachForAge(s, now14).earlier.some((x) => x.id === 'opencup'), 'marked done drops out of catch-up');
  assert.strictEqual(K.setTeach(s, 'unknown-id', 'done'), null);
  K.setTeach(s, 'opencup', '');
  assert.strictEqual(s.teach.opencup, undefined);
  // validate keeps valid teach statuses and drops unknown ids/values
  const v = K.validate({ child: { birth: '2025-12-15' }, history: [], teach: { opencup: 'doing', backwards: 'done', bad: 'done', spoon: 'maybe' }, teachAt: { opencup: '2026-10-25', backwards: '2026-10-01', bad: '2026-10-01', point: '2026-02-30' }, teachNudged: { opencup: '2026-11-18', backwards: '2026-11-01' } });
  assert.deepStrictEqual(v.teach, { opencup: 'doing', backwards: 'done' });
  assert.deepStrictEqual(v.teachAt, { opencup: '2026-10-25' }, 'validate keeps teachAt only for valid doing items');
  assert.deepStrictEqual(v.teachNudged, { opencup: '2026-11-18' }, 'validate keeps teachNudged only for valid doing items');
  // 3-week gentle nudge on items marked "doing" (once only, DST-safe calendar days)
  const sn = K.defaults(); sn.child.birth = '2025-12-15';
  const startDay = new Date(2026, 9, 25, 10, 0); // Oct 25 2026 (crosses Nov 1 DST end)
  K.setTeach(sn, 'opencup', 'doing', startDay);
  assert.strictEqual(sn.teachAt.opencup, '2026-10-25');
  assert.strictEqual(K.teachForAge(sn, new Date(2026, 10, 14, 18, 0)).now.find((x) => x.id === 'opencup').nudge, false, '20 days -> no nudge yet');
  assert.strictEqual(K.teachForAge(sn, new Date(2026, 10, 15, 8, 0)).now.find((x) => x.id === 'opencup').nudge, true, '21 days across DST -> nudge offered');
  assert.strictEqual(K.ackTeachNudge(sn, 'opencup', new Date(2026, 10, 15, 9, 0)), true);
  assert.strictEqual(K.teachForAge(sn, new Date(2026, 11, 10, 9, 0)).now.find((x) => x.id === 'opencup').nudge, false, 'ackTeachNudge silences nudge once acknowledged');
  assert.strictEqual(sn.teach.opencup, 'doing', 'remains doing after ack');
  K.setTeach(sn, 'opencup', 'done', new Date(2026, 11, 10, 9, 0));
  assert.strictEqual(sn.teachAt, undefined, 'marking done cleans up teachAt');
  assert.strictEqual(sn.teachNudged, undefined, 'marking done cleans up teachNudged');
  // doneToday & doneInLast ignore real-situation advice and count only graded scenarios
  const today = new Date(2026, 10, 20, 15, 0);
  assert.strictEqual(K.doneToday(s, today), false);
  K.addReal(s, 'Car seat crying', { steps: ['Sing'] }, today);
  assert.strictEqual(K.doneToday(s, today), false, 'real advice is not the daily scenario');
  assert.strictEqual(K.doneInLast(s, 7, today), 0);
  K.setScenario(s, { skill: 'Feeding', scenario: 'Refuses cup' }, today);
  K.grade(s, 'Offer a small open cup with a splash of water', { score: 8 }, today);
  assert.strictEqual(K.doneToday(s, today), true);
  assert.strictEqual(K.doneToday(s, new Date(2026, 10, 21, 9, 0)), false, 'next day resets');
  assert.strictEqual(K.doneInLast(s, 7, new Date(2026, 10, 26, 9, 0)), 1);
  assert.strictEqual(K.doneInLast(s, 7, new Date(2026, 10, 28, 9, 0)), 0);
});
t('scenarioDue & validate persistence for daily auto-generated scenarios', () => {
  const day1 = new Date(2026, 10, 20, 10, 0), day2 = new Date(2026, 10, 21, 10, 0);
  const s = K.defaults();
  assert.strictEqual(K.scenarioDue(s, day1), false, 'not due without child birthday');
  s.child.birth = '2025-11-24';
  assert.strictEqual(K.scenarioDue(s, day1), true, 'due once birthday set');
  s.autoTried = '2026-11-20';
  assert.strictEqual(K.scenarioDue(s, day1), false, 'not due again same day after autoTried');
  assert.strictEqual(K.scenarioDue(s, day2), true, 'due again next day');
  s.autoCancelled = '2026-11-21';
  assert.strictEqual(K.scenarioDue(s, day2), false, 'not due same day after cancel');
  delete s.autoTried; delete s.autoCancelled;
  K.setScenario(s, { skill: 'Sleep', scenario: 'Crying at nap' }, day1);
  assert.strictEqual(K.scenarioDue(s, day1), false, 'not due when scenario already active');
  K.grade(s, 'Hold calmly and sing', { score: 8 }, day1);
  assert.strictEqual(K.scenarioDue(s, day1), false, 'not due when already graded today');
  assert.strictEqual(K.scenarioDue(s, day2), true, 'due next day after yesterday graded');
  const v = K.validate({ child: { birth: '2025-11-24' }, history: [], autoTried: '2026-11-20', autoCancelled: '2026-02-30' });
  assert.strictEqual(v.autoTried, '2026-11-20');
  assert.strictEqual(v.autoCancelled, undefined, 'invalid calendar date dropped');
});
t('validate keeps the automatic scenario back-off ({day, n 1-3, next}) and drops a bad one', () => {
  const base = { child: { name: 'M', birth: '2025-11-24' }, history: [], current: null, pending: null };
  assert.deepStrictEqual(K.validate({ ...base, autoFail: { day: '2026-11-22', n: 2, next: 1795000000000 } }).autoFail, { day: '2026-11-22', n: 2, next: 1795000000000 });
  assert.strictEqual(K.validate({ ...base, autoFail: { day: 'x', n: 2, next: 1 } }).autoFail, undefined);
  assert.strictEqual(K.validate({ ...base, autoFail: { day: '2026-11-22', n: 9, next: 1 } }).autoFail, undefined);
});
t('recentAdvice: the newest real-situation advice of the last 3 days with its first step', () => {
  const s = { child: { name: 'M', birth: '2025-11-24' }, history: [], current: null, pending: null, teach: {} };
  assert.strictEqual(K.recentAdvice(s, new Date(2026, 10, 27)), null);
  const h = K.addReal(s, 'She cries when put down', { title: 'Crib', summary: 'x', steps: ['Same short routine', 'Stay beside the crib'] }, new Date(2026, 10, 27, 20));
  assert.deepStrictEqual(K.recentAdvice(s, new Date(2026, 10, 28, 9)), { id: h.id, title: 'Crib', step: 'Same short routine' });
  assert.strictEqual(K.recentAdvice(s, new Date(2026, 10, 31, 21)), null, 'after 3 days: gone');
  s.history.push({ id: 'g', at: new Date(2026, 10, 28, 10).toISOString(), title: 'scenario', skill: 'Sleep', result: { score: 7 } });
  assert.strictEqual(K.recentAdvice(s, new Date(2026, 10, 28, 11)).id, h.id, 'a graded scenario after it doesn\'t hide it');
  K.addReal(s, 'Another', { summary: 'only a summary' }, new Date(2026, 10, 28, 12));
  assert.strictEqual(K.recentAdvice(s, new Date(2026, 10, 28, 13)), null, 'the newest advice has no steps: nothing');
});
t('tipNotes: his answer on advice he asked for goes with later requests (including own-words note)', () => {
  const s = { child: { name: 'M', birth: '2025-11-24' }, history: [], current: null, pending: null, teach: {} };
  const h = K.addReal(s, 'She cries when put down', { title: 'Crib', summary: 'x', steps: ['Stay beside the crib'] }, new Date(2026, 10, 27, 20));
  const me = { feedback: [{ id: 'coach/after/real:' + h.id, at: new Date(2026, 10, 30).toISOString(), part: 'coach', about: 'real:' + h.id, kind: 'after', a: { tried: 'Sort of' }, note: 'Helped after 5 minutes of humming' },
    { id: 'coach/after/real:gone', at: new Date(2026, 10, 30).toISOString(), part: 'coach', about: 'real:gone', kind: 'after', a: { tried: 'It worked' } }] };
  assert.deepStrictEqual(K.tipNotes(s, me), [{ tip: 'Advice he asked for (Crib): Stay beside the crib', skill: h.skill, tried: 'Sort of', note: 'Helped after 5 minutes of humming' }]);
});
t('865: tipNotes: "Not for me?" on a guide goes with the next requests by its title (or what was shown, once removed)', () => {
  const s = K.validate({ history: [], guides: [] }) || { history: [] };
  s.guides = [{ id: 'g1', title: 'Cup and sleep', at: '2026-12-18T10:00:00Z', sections: [] }];
  const me = { feedback: [
    { at: '2026-12-18T11:00:00Z', part: 'coach', about: 'cguide:g1', kind: 'notfit', a: { reasons: ['Too long', 7] }, note: ' too much at once ' },
    { at: '2026-12-18T11:05:00Z', part: 'coach', about: 'cguide:gone', kind: 'notfit', a: {}, shown: 'Old guide' },
    { at: '2026-12-18T11:06:00Z', part: 'coach', about: 'cguide:none', kind: 'notfit', a: {} },
    { at: '2026-12-18T11:07:00Z', part: 'coach', about: 'cguide:g1', kind: 'after', a: { tried: 'Yes' } },
    { at: '2026-12-18T11:08:00Z', part: 'calm', about: 'cguide:g1', kind: 'notfit', a: {} }
  ] };
  assert.deepStrictEqual(K.tipNotes(s, me), [
    { tip: 'Guide he was sent: Cup and sleep', notForMe: true, reasons: ['Too long'], note: 'too much at once' },
    { tip: 'Guide he was sent: Old guide', notForMe: true }
  ]);
});
t('866: guides survive a backup round trip (read marks too), stay within their budget, and save as text', () => {
  const s = K.validate({ history: [] }) || { history: [] };
  const now = new Date('2026-12-18T10:00:00Z');
  K.addGuide(s, { id: 'cup', title: 'Cup and sleep', intro: 'Short.', sections: [{ heading: 'Books', items: [{ name: 'One', text: 'Read daily.' }, { name: 'Two', text: '' }] }, { heading: 'Cup', intro: 'Nearly.', items: ['Straw cup before bath.'] }] }, now);
  K.addGuide(s, { id: 'walk', title: 'Walks', sections: [{ items: ['Out once a day.'] }] }, new Date('2026-12-18T11:00:00Z'));
  K.markGuideRead(s, 'cup');
  const back = K.validate(JSON.parse(JSON.stringify(s)));
  assert.deepStrictEqual(back.guides, s.guides, 'export -> import keeps every guide as it was');
  assert.strictEqual(back.guides.filter((g) => g.id === 'cup')[0].read, true);
  assert.strictEqual(back.guides.filter((g) => g.id === 'walk')[0].read, undefined);
  // the largest guide the app accepts: 12 sections x 15 items at full length
  const long = (n, c) => c.repeat(n);
  const big = (id) => ({ id, title: long(200, 'T'), intro: long(900, 'i'), sections: Array.from({ length: 14 }, (_, k) => ({ heading: long(200, 'H'), intro: long(900, 'n'), items: Array.from({ length: 20 }, () => ({ name: long(200, 'N'), text: long(2000, 'x') })) })) });
  const one = K.cleanGuide(big('big0'), now);
  assert.strictEqual(one.sections.length, 12); assert.ok(one.sections.every((x) => x.items.length === 15));
  const oneSize = JSON.stringify(one).length;
  assert.ok(oneSize < K.GUIDES_CHARS, 'one guide at its largest fits the budget: ' + oneSize);
  // twenty of them never pass the budget: the oldest go first, the newest always stays
  const t = K.validate({ history: [] }) || { history: [] };
  for (let i = 0; i < 20; i++) K.addGuide(t, big('big' + i), new Date(now.getTime() + i * 6e4));
  const size = JSON.stringify(t.guides).length;
  assert.ok(size <= K.GUIDES_CHARS, 'guides ' + size);
  assert.strictEqual(t.guides[t.guides.length - 1].id, 'big19');
  assert.ok(JSON.stringify(t).length < 500000, 'the whole Parenting store stays small: ' + JSON.stringify(t).length);
  // an imported backup with too many is cut the same way
  const raw = { history: [], guides: Array.from({ length: 20 }, (_, i) => K.cleanGuide(big('b' + i), now)) };
  const v = K.validate(raw);
  assert.ok(JSON.stringify(v.guides).length <= K.GUIDES_CHARS && v.guides[v.guides.length - 1].id === 'b19');
  // text: titles listed first, newest first; numbered named items, bullets otherwise; the safety line
  const txt = K.guidesText(s);
  assert.ok(txt.startsWith('Parenting guides (2)\n- Walks\n- Cup and sleep\n'), txt.slice(0, 80));
  const g = K.guideText(K.guide(s, 'cup'));
  assert.ok(/^Cup and sleep\n/.test(g) && g.includes('BOOKS\n1. One: Read daily.\n2. Two\n') && g.includes('CUP\nNearly.\n- Straw cup before bath.') && g.includes('not medical advice'), g);
  assert.strictEqual(K.guidesText({ history: [] }), '');
});
t('878: a guide is new on Home for 3 days from when it reached the phone, not from when it was written', () => {
  const s = K.validate({ history: [] }) || { history: [] };
  const arrived = new Date('2026-12-22T09:00:00Z');
  K.addGuide(s, { id: 'late', title: 'Written days ago', at: '2026-12-18T10:00:00Z', sections: [{ items: ['x'] }] }, arrived);
  assert.strictEqual(s.guides[0].got, arrived.toISOString());
  assert.strictEqual(K.newGuide(s, new Date('2026-12-22T10:00:00Z')).id, 'late', 'new on the day it arrives');
  assert.ok(K.newGuide(s, new Date('2026-12-24T20:00:00Z')), 'still new 2.5 days later');
  assert.strictEqual(K.newGuide(s, new Date('2026-12-25T10:00:00Z')), null, 'after 3 days');
  // kept through a backup; a guide saved before 878 (no got) counts from its written time as before
  assert.strictEqual(K.validate(JSON.parse(JSON.stringify(s))).guides[0].got, arrived.toISOString());
  const old = K.validate({ history: [], guides: [{ id: 'old', title: 'Old', at: '2026-12-21T10:00:00Z', sections: [{ items: ['x'] }], got: 'junk' }] });
  assert.strictEqual(old.guides[0].got, undefined);
  assert.strictEqual(K.newGuide(old, new Date('2026-12-22T10:00:00Z')).id, 'old');
  assert.strictEqual(K.newGuide(old, new Date('2026-12-25T10:00:00Z')), null);
  K.markGuideRead(s, 'late');
  assert.strictEqual(K.newGuide(s, new Date('2026-12-22T10:00:00Z')), null, 'read: not new');
});
t('884: a guide that can\'t be read is noted (newest 5, no text of it), kept through a backup, and logged for the cloud run', () => {
  const s = K.validate({ history: [] }) || { history: [] };
  for (let i = 0; i < 7; i++) K.guideBad(s, 'A guide needs a title and at least one section.', new Date(Date.UTC(2026, 11, 19, 10, i)));
  assert.strictEqual(s.guideBad.length, 5);
  assert.strictEqual(s.guideBad[4].at, '2026-12-19T10:06:00.000Z');
  const back = K.validate(JSON.parse(JSON.stringify(Object.assign({}, s, { guideBad: s.guideBad.concat([{ at: 'x' }, null]) }))));
  assert.deepStrictEqual(back.guideBad, s.guideBad);
  const A = require('../../../app/www/lib/activity.js');
  const ev = A.collect({ 'wl.coach.v1': s }, {}, new Date('2026-12-19T12:00:00Z')).filter((e) => e.kind === 'guide-bad');
  assert.strictEqual(ev.length, 5);
  assert.ok(/^Parenting: a guide arrived but could not be read \(A guide needs a title/.test(A.describe(ev[0])), A.describe(ev[0]));
});
t('858: guides: cleaned, replaced by id, newest first, kept through validate, new on Home for 3 days until read', () => {
  const s = K.defaults(), now = new Date(2026, 11, 18, 10, 0);
  assert.throws(() => K.addGuide(s, { title: 'No sections' }, now), /section/);
  assert.throws(() => K.addGuide(s, { sections: [{ heading: 'x' }] }, now), /title/);
  assert.throws(() => K.addGuide(s, [], now), /object/);
  const g = K.addGuide(s, { id: 'cups-sleep', title: '  Cups and sleep  ', intro: 'Hi', sections: [
    { heading: 'Cup', items: ['Bedtime milk in the straw cup', 5, { name: 'Milk', text: 'About 2 to 3 cups a day' }, { name: '', text: '' }] },
    { heading: '', intro: '', items: [] }, 'not a section'] }, now);
  assert.strictEqual(g.title, 'Cups and sleep');
  assert.strictEqual(g.sections.length, 1, 'empty and odd sections dropped');
  assert.deepStrictEqual(g.sections[0].items, [{ name: '', text: 'Bedtime milk in the straw cup' }, { name: 'Milk', text: 'About 2 to 3 cups a day' }]);
  assert.strictEqual(g.at, now.toISOString());
  assert.strictEqual(K.addGuide(s, { id: 'Bad Id!', title: 'B', sections: [{ items: ['x'] }] }, now).id.length > 0, true, 'a bad id gets a new one');
  K.addGuide(s, { id: 'cups-sleep', title: 'Cups and sleep v2', sections: [{ items: ['y'] }] }, new Date(2026, 11, 19));
  assert.deepStrictEqual(K.guides(s).map((x) => x.title), ['Cups and sleep v2', 'B'], 'same id replaces, newest first');
  assert.strictEqual(K.newGuide(s, new Date(2026, 11, 19, 12)).title, 'Cups and sleep v2');
  assert.strictEqual(K.newGuide(s, new Date(2026, 11, 23)), null, 'over 3 days: not new');
  assert.ok(K.markGuideRead(s, 'cups-sleep')); assert.ok(!K.markGuideRead(s, 'cups-sleep'));
  assert.strictEqual(K.newGuide(s, new Date(2026, 11, 19, 12)), null, 'read: not new');
  const v = K.validate(JSON.parse(JSON.stringify(s)));
  assert.deepStrictEqual(v.guides, s.guides, 'kept through a restore (read mark too)');
  assert.strictEqual(K.validate({ guides: [{ title: 'x' }] }).guides, undefined, 'a broken guide is dropped');
  assert.strictEqual(K.validate(K.defaults()).guides, undefined, 'none: no key');
  for (let i = 0; i < 25; i++) K.addGuide(s, { id: 'g' + i, title: 'G' + i, sections: [{ items: ['x'] }] }, now);
  assert.strictEqual(K.guides(s).length, 20, 'at most 20');
  assert.ok(K.removeGuide(s, 'g24')); assert.ok(!K.guide(s, 'g24'));
  assert.ok(!K.removeGuide(s, 'nope'));
});
console.log(n + ' coach tests passed');

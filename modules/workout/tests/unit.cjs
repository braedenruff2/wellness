/* Workout logic tests. node modules/workout/tests/unit.cjs */
'use strict';
const assert = require('assert');
const W = require('../../../app/www/modules/workout/workout-core.js');
let n = 0;
function t(name, f) { f(); n++; console.log('ok', name); }
const at = (d, h, m) => new Date(2026, 10, d, h, m || 0);

t('program: every exercise is defined, sets 1-4, superset partners agree', () => {
  for (const d of W.ORDER) for (const it of W.PROGRAM[d].items) {
    assert.ok(W.EX[it.ex], it.ex); assert.ok(it.sets >= 1 && it.sets <= 4);
  }
  // each main muscle area is trained on at least 2 of the 3 days
  const legs = W.ORDER.filter((d) => W.PROGRAM[d].items.some((i) => /Squat|Lunge|RDL/.test(i.ex))).length;
  const push = W.ORDER.filter((d) => W.PROGRAM[d].items.some((i) => /Push|Press/.test(i.ex))).length;
  const pull = W.ORDER.filter((d) => W.PROGRAM[d].items.some((i) => /Row|Fly|Pullover|Curl/.test(i.ex))).length;
  assert.ok(legs >= 2 && push >= 2 && pull >= 2, [legs, push, pull].join());
});

t('rest rules match the sheet: transition to partner, rest between rounds, then next group', () => {
  const r1 = W.restInfo('A', 0, 1);
  assert.strictEqual(r1.secs, 20); assert.ok(/Pushups \(set 1\)/.test(r1.label)); assert.strictEqual(r1.next, 1);
  const r2 = W.restInfo('A', 1, 1);
  assert.strictEqual(r2.secs, 75); assert.ok(/Bulgarian Split Squats set 2/.test(r2.label));
  const r3 = W.restInfo('A', 1, 3);
  assert.ok(/One-Arm Rows/.test(r3.label)); assert.strictEqual(r3.next, 2);
  // Day B group B: Reverse Lunges 2 sets, Rear Delt Flys 3 sets -> round 3 has only the flys
  const b = W.restInfo('B', 3, 2); assert.ok(/Rear Delt Flys set 3/.test(b.label), b.label);
  const lastWalk = W.PROGRAM.A.items.length - 1; assert.strictEqual(W.restInfo('A', lastWalk, 1).secs, 0);
});

t('rotation: next day follows the last day logged; skipped days do not matter', () => {
  const s = W.defaults();
  assert.strictEqual(W.nextDay(s, at(18, 9)), 'A');
  W.logSet(s, 'A', 0, 12, 10, at(18, 9)); W.endSession(s, at(18, 9, 30));
  assert.strictEqual(W.nextDay(s, at(25, 9)), 'B', 'a week later it is still B');
  W.logSet(s, 'C', 0, 12, 10, at(26, 9)); W.endSession(s, at(26, 9, 30));
  assert.strictEqual(W.nextDay(s, at(27, 9)), 'A');
});

t('a workout stays open all day until Finish (it used to close after 45 min: his 19 Nov workout was cut in two)', () => {
  const s = W.defaults();
  W.logSet(s, 'A', 0, 17, 10, at(19, 11, 29)); W.logSet(s, 'A', 1, 19, null, at(19, 13, 0));
  assert.ok(W.openSession(s, at(19, 13, 50)), '50 min after the last set: still open');
  assert.strictEqual(W.nextDay(s, at(19, 13, 50)), 'A', 'and still Day A');
  W.logSet(s, 'A', 2, 10, 10, at(19, 17, 0));
  assert.strictEqual(s.sessions.length, 1, 'hours later: the same workout');
  assert.strictEqual(s.sessions[0].sets.length, 3);
  // past midnight, late sets still count (within 6 h of the last one)
  const n = W.defaults();
  W.logSet(n, 'B', 0, 10, 10, at(19, 23, 30));
  assert.ok(W.openSession(n, at(20, 0, 30)), 'just past midnight');
  assert.strictEqual(W.openSession(n, at(20, 9, 0)), null, 'next morning: a new day');
  W.logSet(n, 'C', 0, 10, 10, at(20, 9, 0));
  assert.strictEqual(n.sessions.length, 2); assert.ok(n.sessions[0].end, "yesterday's unfinished one is closed at its last set");
  assert.strictEqual(n.sessions[0].end, at(19, 23, 30).toISOString());
});

t('finished by mistake: carry on with it', () => {
  const s = W.defaults();
  W.logSet(s, 'A', 0, 17, 10, at(19, 11)); W.endSession(s, at(19, 11, 5));
  assert.strictEqual(W.openSession(s, at(19, 12)), null);
  const f = W.finishedToday(s, at(19, 12));
  assert.ok(f && f.day === 'A');
  assert.strictEqual(W.finishedToday(s, at(20, 12)), null, 'only the same day');
  W.reopen(s, f.id);
  W.logSet(s, 'A', 0, 16, 10, at(19, 12));
  assert.strictEqual(s.sessions.length, 1); assert.strictEqual(s.sessions[0].sets[1].n, 2);
});

t('logging for an earlier day: its own session, in date order, and today\'s open workout is left alone', () => {
  const s = W.defaults();
  W.logSet(s, 'A', 0, 17, 10, at(19, 11));                 // today's workout, still open
  W.logSet(s, 'C', 0, 12, 10, at(18, 11, 5));              // logging yesterday's
  assert.strictEqual(s.sessions.length, 2);
  assert.deepStrictEqual(s.sessions.map((x) => x.date), ['2026-11-18', '2026-11-19'], 'kept in date order');
  assert.strictEqual(W.openSession(s, at(19, 11, 10)).day, 'A', "today's is still the open one");
  assert.strictEqual(W.openSession(s, at(18, 11, 10)).day, 'C');
  W.endSession(s, at(18, 11, 20));
  assert.ok(s.sessions[0].end && !s.sessions[1].end, 'finishing yesterday leaves today open');
  assert.strictEqual(W.nextDay(s, at(18, 12)), 'A', 'for yesterday the rotation looks only at that day and before');
  W.logSet(s, 'A', 1, 19, null, at(19, 11, 30));
  assert.strictEqual(s.sessions[1].sets.length, 2);
});

t('fixing a mistyped set: new number, or removed with the later sets renumbered', () => {
  const s = W.defaults();
  W.logSet(s, 'A', 0, 71, 10, at(19, 11)); W.logSet(s, 'A', 1, 19, null, at(19, 11, 2)); W.logSet(s, 'A', 0, 17, 10, at(19, 11, 5));
  const f = W.editSet(s, 0, 0, 17, undefined, at(19, 11, 6));
  assert.strictEqual(f.val, 17); assert.ok(f.edited); assert.strictEqual(f.w, 10, 'weight untouched');
  W.editSet(s, 0, 1, 16, '12.5', at(19, 11, 7));
  assert.strictEqual(s.sessions[0].sets[2].w, 12.5); assert.strictEqual(s.weights['Bulgarian Split Squats'], 12.5, 'the latest set\'s weight is remembered');
  W.editSet(s, 0, 0, 0, undefined, at(19, 11, 8));
  const sq = s.sessions[0].sets.filter((x) => x.i === 0);
  assert.deepStrictEqual(sq.map((x) => [x.n, x.val]), [[1, 16]], 'removed, the other one is now set 1');
  assert.strictEqual(s.sessions[0].removed.length, 1);
  assert.strictEqual(W.editSet(s, 0, 5, 3, undefined, at(19, 11, 9)), null, 'no such set');
  const v = W.validate(JSON.parse(JSON.stringify(s)));
  assert.ok(v.sessions[0].sets.find((x) => x.i === 0).edited && v.sessions[0].removed.length === 1, 'kept through backup');
  W.endSession(s, at(19, 12));
  assert.strictEqual(W.editSet(s, 1, 0, 20, undefined, at(19, 12, 1)), null, 'a finished workout is not changed (Carry on first)');
});

t('set numbers, weights remembered, undo', () => {
  const s = W.defaults();
  W.logSet(s, 'A', 0, 12, 10, at(18, 9)); const r = W.logSet(s, 'A', 0, 11, '15', at(18, 9, 3));
  assert.strictEqual(r.set.n, 2); assert.strictEqual(s.weights['Bulgarian Split Squats'], 15);
  assert.strictEqual(W.undoSet(s, at(18, 9, 5)).val, 11); assert.strictEqual(s.sessions[0].sets.length, 1);
  W.endSession(s, at(18, 9, 6)); assert.strictEqual(W.undoSet(s, at(18, 9, 7)), null, 'no undo after finishing');
  const e = W.defaults(); W.startSession(e, 'A', at(18, 9)); W.endSession(e, at(18, 9, 1)); assert.strictEqual(e.sessions.length, 0, 'empty sessions are not kept');
});

t('advice: progression with the 10 lb pair vs adjustable dumbbells (no tempo/hold counting)', () => {
  // No exercise suggests counting tempo/lowering seconds or pauses
  for (const [name, ex] of Object.entries(W.EX)) {
    const hs = W.hardSteps(name).join(' | ');
    assert.ok(!/\b\d-sec\b|pause|squeeze|hold at the top/i.test(hs), name + ' hard step should not use tempo/pause: ' + hs);
    assert.ok(!/\b\d-sec\b|pause/i.test(ex.cue || ''), name + ' cue should not use tempo/pause: ' + ex.cue);
  }
  const s = W.defaults(), it = W.PROGRAM.A.items[0]; // Bulgarian 3 x 8-15
  assert.ok(/Start comfortably/.test(W.advice(s, it, null)));
  const top = { sets: [15, 15, 15], w: 10 };
  assert.ok(/Ready for harder: elevate your front foot/.test(W.advice(s, it, top)));
  s.next['Bulgarian Split Squats'] = W.EX['Bulgarian Split Squats'].hard;
  assert.ok(/add a set or switch to a harder variation/.test(W.advice(s, it, top)), 'already switched: other suggestion (no tempo)');
  s.equipment = 'adjustable';
  assert.strictEqual(W.nextWeight(s, it, top), 15);
  assert.ok(/go up to 15 lb/.test(W.advice(s, it, top)));
  // Custom weightStep (5 lb vs 2.5 lb)
  const fly = W.PROGRAM.B.items[3]; // Rear Delt Flys (default load 2.5)
  const flyTop = { sets: [25, 25, 25], w: 10 };
  assert.strictEqual(W.nextWeight(s, fly, flyTop), 12.5, 'auto step uses 2.5 lb for small muscles');
  s.weightStep = 5;
  assert.strictEqual(W.nextWeight(s, fly, flyTop), 15, '5 lb step overrides to 15 lb');
  assert.strictEqual(W.validate(JSON.parse(JSON.stringify(s))).weightStep, 5, 'weightStep survives validate');
  s.weightStep = 2.5;
  assert.strictEqual(W.nextWeight(s, it, top), 12.5, '2.5 lb step overrides big moves too');
  delete s.weightStep;
  // Single Leg Glute Bridge (bodyweightFirst) starts weighted progression at 10 lb on adjustable dumbbells
  const glute = W.PROGRAM.C.items[4];
  assert.strictEqual(W.nextWeight(s, glute, { sets: [20, 20], w: null }), 10);
  assert.strictEqual(W.nextWeight(s, glute, { sets: [20, 20], w: 10 }), 15);
  // 777: Dead Bug holds a dumbbell overhead: a weight like the glute bridge (bodyweight first, small-muscle step)
  const bug = W.PROGRAM.B.items[4];
  assert.strictEqual(bug.ex, 'Dead Bug');
  assert.strictEqual(W.EX['Dead Bug'].bodyweightFirst, true);
  assert.strictEqual(W.stepFor(s, 'Dead Bug'), 2.5, 'auto step 2.5 lb');
  assert.strictEqual(W.nextWeight(s, bug, { sets: [16, 16], w: null }), 10, 'first weight 10 lb');
  assert.strictEqual(W.nextWeight(s, bug, { sets: [16, 16], w: 10 }), 12.5);
  assert.strictEqual(W.nextWeight(s, bug, { sets: [12, 16], w: 10 }), null, 'not ready');
  const sb = W.defaults(); W.logSet(sb, 'B', 4, 8, '10', new Date(2026, 11, 13, 18, 0));
  assert.strictEqual(sb.sessions[0].sets[0].w, 10, 'a Dead Bug set keeps its weight');
  assert.ok(/@ 10 lb/.test(W.advice(s, bug, { sets: [8, 3], w: 10 })));
  assert.ok(/beat it by one rep/.test(W.advice(s, it, { sets: [12, 12, 10], w: 10 })));
  assert.ok(/Every set was below the range: go down to 5 lb and aim for 8/.test(W.advice(s, it, { sets: [6, 5, 5], w: 10 })), '859 on adjustable');
  assert.ok(/Below the range last time/.test(W.advice(s, it, { sets: [9, 8, 7], w: 10 })), 'one set below: same again');
  assert.ok(/Below the range last time/.test(W.advice(W.defaults(), it, { sets: [6, 5, 5], w: 10 })), 'fixed 10 lb pair: no lighter weight');
  assert.ok(!W.ready(it, { sets: [15, 15], w: 10 }), 'missing a set is not ready');
});

t('859: lighter dumbbell when every set was below the range (his rear delt flys 8/6/5 at 10 lb)', () => {
  const s = W.defaults(); s.equipment = 'adjustable';
  const fly = W.PROGRAM.B.items[3]; assert.strictEqual(fly.ex, 'Rear Delt Flys');
  const his = { sets: [8, 6, 5], w: 10 };
  assert.strictEqual(W.lighterWeight(s, fly, his), 7.5, 'auto 2.5 lb step for small muscles');
  assert.ok(/Last: 8\/6\/5 @ 10 lb\. Every set was below the range: go down to 7\.5 lb and aim for 12 good reps/.test(W.advice(s, fly, his)), W.advice(s, fly, his));
  s.weightStep = 5;
  assert.strictEqual(W.lighterWeight(s, fly, his), 5, 'his 5 lb step');
  assert.strictEqual(W.lighterWeight(s, fly, { sets: [8, 6, 5], w: 12.5 }), 10, 'off-step weight goes to the step below');
  assert.strictEqual(W.lighterWeight(s, fly, { sets: [8, 6, 5], w: 5 }), null, 'never below one step');
  assert.strictEqual(W.lighterWeight(s, fly, { sets: [12, 8, 6], w: 10 }), null, 'one set in the range: not lighter');
  assert.strictEqual(W.lighterWeight(s, fly, { sets: [6], w: 10 }), null, 'one set is not enough to judge');
  assert.strictEqual(W.lighterWeight(s, fly, { sets: [8, 6, 5], w: null }), null, 'no weight logged');
  assert.strictEqual(W.lighterWeight(s, fly, null), null);
  assert.strictEqual(W.nextWeight(s, fly, his), null, 'never both up and down');
  // bodyweight-first moves can go back to no dumbbell
  const bug = W.PROGRAM.B.items[4];
  assert.strictEqual(W.lighterWeight(s, bug, { sets: [5, 3], w: 5 }), 0);
  assert.ok(/try it without the dumbbell/.test(W.advice(s, bug, { sets: [5, 3], w: 5 })));
  // timed moves never get a weight
  assert.strictEqual(W.lighterWeight(s, W.PROGRAM.A.items.filter((x) => x.ex === 'Plank')[0], { sets: [10, 10], w: 10 }), null);
  // kg: by his plates (904) 10 lb (4.5 kg) -> 3 kg; 6.8 kg with 2 kg -> 6 kg
  delete s.weightStep; s.unit = 'kg';
  assert.strictEqual(W.lighterWeight(s, fly, his), 3);
  assert.ok(/go down to 3 kg \(2×1\.5\)/.test(W.advice(s, fly, his)));
  s.weightStepKg = 2;
  assert.strictEqual(W.lighterWeight(s, fly, { sets: [8, 6, 5], w: W.toLb(s, 6.8) }), 6);
  // the fixed 10 lb pair has no lighter dumbbell
  assert.strictEqual(W.lighterWeight(W.defaults(), fly, his), null);
});

t('863: adviceKinds says what each exercise\'s advice tells him now (up / down / same / new), Walk left out; lastDoneAt', () => {
  const s = W.defaults(); s.equipment = 'adjustable'; s.weightStep = 5;
  const at = (m) => new Date(2026, 11, 18, 17, m).toISOString();
  const set = (ex, i, vals, w, m0) => vals.map((v, k) => ({ i, ex, n: k + 1, val: v, w, at: at(m0 + k) }));
  s.sessions = [{ id: 'b', date: '2026-12-18', day: 'B', start: at(0), end: at(40), sets: [].concat(set('Rear Delt Flys', 3, [8, 6, 5], 10, 1), set('Pike Pushups', 1, [25, 25, 25], null, 5), set('Single Leg RDL', 0, [10, 9, 9], 20, 9), set('Walk', 5, [20], null, 20)) }];
  const k = W.adviceKinds(s), by = (n) => k.filter((x) => x.ex === n)[0];
  assert.deepStrictEqual(by('Rear Delt Flys'), { ex: 'Rear Delt Flys', kind: 'down', last: '8/6/5 @ 10 lb', to: '5 lb' });
  assert.strictEqual(by('Pike Pushups').kind, 'up'); assert.ok(by('Pike Pushups').to, 'the harder step or more sets');
  assert.deepStrictEqual(by('Single Leg RDL'), { ex: 'Single Leg RDL', kind: 'same', last: '10/9/9 @ 20 lb' });
  assert.deepStrictEqual(by('Pushups'), { ex: 'Pushups', kind: 'new' });
  assert.ok(!by('Walk'), 'Walk left out');
  assert.strictEqual(k.filter((x) => x.ex === 'Pushups').length, 1, 'each exercise once (Pushups is on A and C)');
  // the same rules as the advice text he sees
  k.forEach((x) => {
    const it = ['A', 'B', 'C'].map((d) => W.PROGRAM[d].items.filter((i) => i.ex === x.ex)[0]).filter(Boolean)[0];
    const adv = W.advice(s, it, W.last(s, x.ex));
    if (x.kind === 'down') assert.ok(/go down to|without the dumbbell/.test(adv), adv);
    if (x.kind === 'up') assert.ok(/⬆/.test(adv), adv);
    if (x.kind === 'same') assert.ok(!/⬆|go down/.test(adv), adv);
  });
  // a dumbbell move ready to go up names the weight
  s.sessions[0].sets = set('Rear Delt Flys', 3, [25, 25, 25], 10, 1);
  assert.deepStrictEqual(W.adviceKinds(s).filter((x) => x.ex === 'Rear Delt Flys')[0], { ex: 'Rear Delt Flys', kind: 'up', last: '25/25/25 @ 10 lb', to: '15 lb' });
  assert.strictEqual(W.adviceKinds(W.defaults()).every((x) => x.kind === 'new'), true);
  // 877: a move done only on his old sheet (imported history) isn't 'new': the sheet's last sets count
  const h = W.defaults(); h.equipment = 'adjustable';
  h.history = [{ date: '2026-11-01', ex: 'Hammer Curls', sets: [8, 6], w: 15 }];
  assert.deepStrictEqual(W.adviceKinds(h).filter((x) => x.ex === 'Hammer Curls')[0], { ex: 'Hammer Curls', kind: 'down', last: '8/6 @ 15 lb', to: '12.5 lb' });
  // lastDoneAt: the newest finished workout with sets; open or empty sessions don't count
  assert.strictEqual(W.lastDoneAt(s), Date.parse(at(40)));
  s.sessions.push({ id: 'o', date: '2026-12-19', day: 'C', start: at(50), end: null, sets: set('Pushups', 1, [10], null, 51) }, { id: 'e', date: '2026-12-19', day: 'C', start: at(55), end: at(59), sets: [] });
  assert.strictEqual(W.lastDoneAt(s), Date.parse(at(40)));
  assert.strictEqual(W.lastDoneAt(W.defaults()), 0);
  // 882: a move last done over 6 months ago (compacted into the archive: bests and days only) is 'new' for the plan,
  // which is what Move itself says ("Start comfortably"), and both agree; one done since keeps its own kind
  const a = W.defaults(); a.equipment = 'adjustable';
  const old = (m) => new Date(2026, 0, 10, 17, m).toISOString();
  a.sessions = [{ id: 'old', date: '2026-01-10', day: 'B', start: old(0), end: old(30), sets: [8, 6, 5].map((v, k) => ({ i: 3, ex: 'Rear Delt Flys', n: k + 1, val: v, w: 10, at: old(1 + k) })) }];
  assert.strictEqual(W.adviceKinds(a).filter((x) => x.ex === 'Rear Delt Flys')[0].kind, 'down', 'before the archive');
  assert.ok(W.compact(a, new Date(2026, 11, 19)) >= 1, 'moved to the archive');
  const fly = W.PROGRAM.B.items[3];
  assert.deepStrictEqual(W.adviceKinds(a).filter((x) => x.ex === 'Rear Delt Flys')[0], { ex: 'Rear Delt Flys', kind: 'new' });
  assert.ok(/Start comfortably/.test(W.advice(a, fly, W.last(a, 'Rear Delt Flys'))), 'Move says the same');
  assert.ok(W.bestSet(a, 'Rear Delt Flys'), 'the best set is still kept');
});

t('778: kg option: stored in lb, shown and typed in kg, kg step-up', () => {
  const s = W.defaults(); s.equipment = 'adjustable';
  assert.strictEqual(W.wUnit(s), 'lb');
  assert.strictEqual(W.showW(s, 15), 15); assert.strictEqual(W.showW(s, 12.5), 12.5); assert.strictEqual(W.showW(s, 13.228), 13.2); assert.strictEqual(W.toLb(s, '12.5'), 12.5);
  s.unit = 'kg';
  assert.strictEqual(W.wUnit(s), 'kg');
  assert.strictEqual(W.showW(s, 15), 6.8, '15 lb -> 6.8 kg');
  assert.strictEqual(W.showW(s, 10), 4.5);
  [1, 2, 2.5, 4, 5, 7.5, 12, 22.5].forEach((kg) => assert.strictEqual(W.showW(s, W.toLb(s, kg)), kg, kg + ' kg round trip'));
  assert.strictEqual(W.toLb(s, 5), 11.023);
  assert.strictEqual(W.toLb(s, ''), ''); assert.strictEqual(W.showW(s, ''), ''); assert.strictEqual(W.showW(s, null), null);
  assert.strictEqual(W.wText(s, W.toLb(s, 5)), '5 kg');
  // a set typed in kg is stored in lb and shows back the same
  W.logSet(s, 'A', 0, 10, W.toLb(s, '5'), new Date(2026, 11, 14, 9, 0));
  assert.strictEqual(s.sessions[0].sets[0].w, 11.023);
  assert.strictEqual(W.showW(s, s.weights['Bulgarian Split Squats']), 5);
  // step-up in kg: to the next weight his 1.5 and 2.5 kg plates make (904)
  const it = W.PROGRAM.A.items[0], fly = W.PROGRAM.B.items[3], bug = W.PROGRAM.B.items[4];
  assert.strictEqual(W.stepKg(s, it.ex), 2); assert.strictEqual(W.stepKg(s, fly.ex), 1);
  assert.strictEqual(W.nextWeight(s, it, { sets: [15, 15, 15], w: 15 }), 8, '6.8 kg -> 8 kg');
  assert.strictEqual(W.nextWeight(s, it, { sets: [15, 15, 15], w: W.toLb(s, 8) }), 10, '8 kg -> 10 kg');
  assert.strictEqual(W.nextWeight(s, fly, { sets: [25, 25, 25], w: 10 }), 5, '4.5 kg -> 5 kg');
  assert.strictEqual(W.nextWeight(s, bug, { sets: [16, 16], w: null }), 3, 'bodyweight first -> 3 kg');
  s.weightStepKg = 2.5;
  assert.strictEqual(W.nextWeight(s, it, { sets: [15, 15, 15], w: 15 }), 7.5, '2.5 kg steps: 6.8 -> 7.5');
  assert.ok(/go up to 7\.5 kg/.test(W.advice(s, it, { sets: [15, 15, 15], w: 15 })));
  assert.ok(/@ 6\.8 kg/.test(W.advice(s, it, { sets: [10, 10, 10], w: 15 })));
  const v = W.validate(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(v.unit, 'kg'); assert.strictEqual(v.weightStepKg, 2.5);
  assert.strictEqual(W.validate({ sessions: [], unit: 'stone', weightStepKg: 7 }).unit, undefined, 'only kg is kept');
  assert.strictEqual(W.validate({ sessions: [], weightStepKg: 7 }).weightStepKg, undefined);
  assert.strictEqual(W.validate({ sessions: [], weightStepKg: 1.5 }).weightStepKg, undefined, 'a fixed 1.5 kg jump would suggest weights paired plates can\'t make');
});

t('780: fix a set of a finished workout without reopening it', () => {
  const s = W.defaults(); s.equipment = 'adjustable';
  const d1 = new Date(2026, 11, 11, 18, 0), d2 = new Date(2026, 11, 13, 18, 0);
  W.logSet(s, 'B', 4, 8, null, d1); W.endSession(s, new Date(2026, 11, 11, 18, 30));
  W.logSet(s, 'B', 4, 8, null, d2); W.logSet(s, 'B', 4, 3, null, new Date(2026, 11, 13, 18, 2)); W.endSession(s, new Date(2026, 11, 13, 18, 30));
  const [newest, older] = W.recentFinished(s, 3);
  assert.strictEqual(newest.date, '2026-12-13'); assert.strictEqual(older.date, '2026-12-11');
  assert.strictEqual(W.editPastSet(s, older.id, 0, 9, 5, d2).val, 9);
  assert.strictEqual(s.weights['Dead Bug'], undefined, 'an older workout does not set the current weight');
  W.editPastSet(s, newest.id, 0, 8, 10, d2);
  assert.strictEqual(s.weights['Dead Bug'], undefined, 'not the last set there');
  W.editPastSet(s, newest.id, 1, 4, 10, d2);
  assert.strictEqual(s.weights['Dead Bug'], 10, 'newest workout, last set: current weight');
  assert.ok(newest.sets[1].edited, 'marked edited (the PC log updates)');
  assert.strictEqual(newest.end != null, true, 'stays finished');
  assert.deepStrictEqual(W.last(s, 'Dead Bug').sets, [8, 4]);
  assert.strictEqual(W.last(s, 'Dead Bug').w, 10);
  W.editPastSet(s, newest.id, 0, 0, undefined, d2);
  assert.strictEqual(newest.sets.length, 1); assert.strictEqual(newest.sets[0].n, 1, 'renumbered');
  assert.strictEqual(newest.removed.length, 1);
  assert.strictEqual(W.editPastSet(s, 'nope', 0, 5), null); assert.strictEqual(W.editPastSet(s, newest.id, 9, 5), null);
  assert.strictEqual(W.validate(JSON.parse(JSON.stringify(s))).sessions[1].sets[0].w, 10);
});

t('week stats and coaching', () => {
  const s = W.defaults();
  assert.ok(/30 minutes/.test(W.coach(s, at(18, 9))));
  W.logSet(s, 'A', 0, 12, 10, at(16, 9)); W.endSession(s);
  W.logSet(s, 'B', 0, 12, 10, at(18, 9)); W.endSession(s);
  const st = W.weekStats(s, at(19, 9)); // week of Mon 16 Nov
  assert.strictEqual(st.thisWeek, 2);
  assert.ok(/Done for today/.test(W.coach(s, at(18, 20))));
  W.logSet(s, 'C', 0, 12, 10, at(19, 9));
  assert.ok(/In progress: 1 set so far/.test(W.coach(s, at(19, 9, 5))), 'not "done" mid-workout');
  W.undoSet(s); W.endSession(s);
  assert.strictEqual(W.weekStats(s, at(24, 9)).streak, 1, 'last week had 2 -> streak 1');
  assert.ok(/Start easy/.test(W.coach(s, at(30, 9))), '12 days later');
});

t('weekly sets per area and the balance advice', () => {
  const s = W.defaults();
  assert.strictEqual(W.volumeAdvice(s, at(18, 9)), '', 'nothing logged: no advice');
  Object.keys(W.EX).filter((e) => e !== 'Walk').forEach((e) => assert.ok(W.AREAS.includes(W.AREA[e]), e + ' has an area'));
  W.logSet(s, 'A', 0, 12, 10, at(10, 9)); // last week (Mon 9 Nov - Sun 15)
  for (let i = 0; i < 3; i++) { W.logSet(s, 'A', 0, 12, 10, at(16, 9, i)); W.logSet(s, 'A', 1, 15, null, at(16, 9, i + 1)); }
  W.logSet(s, 'A', 2, 0, 10, at(16, 9, 10)); // a 0 (skipped) set does not count
  W.endSession(s);
  s.history.push({ date: '2026-11-17', ex: 'One-Arm Rows', sets: [12, 12], w: 10, from: 'sheet' }, { date: '2026-11-17', ex: 'Walk', sets: [20], w: null, from: 'sheet' });
  const v = W.weekVolume(s, at(19, 9));
  assert.deepStrictEqual(v.thisWeek, { legs: 3, push: 3, pull: 2, core: 0 });
  assert.deepStrictEqual(v.lastWeek, { legs: 1, push: 0, pull: 0, core: 0 });
  assert.strictEqual(W.volumeAdvice(s, at(19, 9)), 'Core has 0 of about 3 sets this week: Day A gives it the most.');
  ['Plank', 'Dead Bug', 'Plank'].forEach((e) => s.history.push({ date: '2026-11-18', ex: e, sets: [40], w: null }));
  assert.ok(/^Pull has 2 of about 6/.test(W.volumeAdvice(s, at(19, 9))), W.volumeAdvice(s, at(19, 9)));
  assert.deepStrictEqual(W.weekVolume(s, at(30, 9)).thisWeek, { legs: 0, push: 0, pull: 0, core: 0 }, 'a new week starts at 0');
});

t('import the sheet’s Log CSV (quoted notes, speed in Weight for walks, Rest rows, duplicates)', () => {
  const csv = 'Date,Day,Exercise,Set 1,Set 2,Set 3,Set 4,Weight,Notes,240,My Body Weight\r\n' +
    '2026-11-02,Monday,Pushups,17,16,10,,,"A · 3 x 8–20 reps  |  Last: 15/15, again",43,\r\n' +
    '2026-11-03,Tuesday,Bulgarian Split Squats,15,15,15,,10 lbs,x,45,\r\n' +
    '2026-11-03,Tuesday,Treadmill Walk,54,48,,,2.6 mph,x,4,\r\n' +
    '2026-11-14,Saturday,Rest,,,,,,,,\r\n2026-11-16,Monday,Pushups,,,,,,,0,\r\n';
  const s = W.defaults();
  assert.strictEqual(W.importSheetCsv(s, csv), 3);
  assert.strictEqual(W.importSheetCsv(s, csv), 0, 'importing twice adds nothing');
  assert.deepStrictEqual(W.last(s, 'Pushups').sets, [17, 16, 10]);
  assert.strictEqual(W.last(s, 'Bulgarian Split Squats').w, 10);
  assert.deepStrictEqual(W.last(s, 'Walk').sets, [102]);
  assert.strictEqual(W.last(s, 'Walk').w, null, 'speed is not a weight');
  assert.throws(() => W.importSheetCsv(s, 'a,b\n1,2'));
  assert.ok(W.ready(W.PROGRAM.A.items[0], W.last(s, 'Bulgarian Split Squats')), 'sheet history drives progression');
});

t('validate a backup: drops unknown exercises, bad dates and junk', () => {
  const v = W.validate({ equipment: 'x', sessions: [{ date: '2026-11-18', day: 'A', sets: [{ ex: 'Pushups', val: 10 }, { ex: '<img>', val: 3 }, { ex: 'Pushups', val: '9' }] }, { date: 'bad', day: 'A', sets: [] }], history: [{ date: '2026-11-01', ex: 'Pushups', sets: [1, 'x'] }] });
  assert.strictEqual(v.equipment, 'fixed10'); assert.strictEqual(v.sessions.length, 1); assert.strictEqual(v.sessions[0].sets.length, 1);
  assert.deepStrictEqual(v.history[0].sets, [1]);
  assert.strictEqual(W.validate({}), null);
});

t('undo tells the PC the set is gone (it may have been sent already)', () => {
  const s = W.defaults(), at = (h, m) => new Date(2026, 10, 19, h, m);
  W.logSet(s, 'A', 1, 12, null, at(9, 0)); W.logSet(s, 'A', 1, 15, null, at(9, 2));
  const x = W.undoSet(s, at(9, 3));
  assert.strictEqual(x.val, 15);
  assert.deepStrictEqual(s.sessions[0].removed, [{ at: x.at, i: 1 }]);
  assert.deepStrictEqual(W.validate(JSON.parse(JSON.stringify(s))).sessions[0].removed, [{ at: x.at, i: 1 }], 'kept through a backup');
});
t('today line for Home: done, planned rest, in progress, next', () => {
  const s = W.defaults(), d = (day, h, m) => new Date(2026, 10, day, h || 9, m || 0); // Mon 16 Nov 2026
  assert.deepStrictEqual(W.today(s, d(16)), { done: false, text: 'Full body A (about 30 min)' });
  W.logSet(s, 'A', 0, 12, 10, d(16, 9)); 
  assert.ok(/in progress/.test(W.today(s, d(16, 9, 5)).text));
  W.endSession(s, d(16, 9, 30));
  assert.deepStrictEqual(W.today(s, d(16, 20)), { done: true, text: 'workout done' });
  assert.ok(W.today(s, d(17)).done && /rest day/.test(W.today(s, d(17)).text), 'the day after: rest');
  assert.ok(!W.today(s, d(18)).done && /Full body B/.test(W.today(s, d(18)).text));
  W.logSet(s, 'B', 0, 12, 10, d(18)); W.endSession(s, d(18, 9, 30));
  W.logSet(s, 'C', 0, 12, 10, d(20)); W.endSession(s, d(20, 9, 30));
  assert.ok(W.today(s, d(22)).done && /3 this week/.test(W.today(s, d(22)).text), 'three done: Sunday is rest');
  // late in the week with an area behind: named
  const b = W.defaults();
  W.logSet(b, 'B', 1, 10, null, d(17)); W.endSession(b, d(17, 9, 30)); // pike pushups only (push)
  assert.ok(!/light on/.test(W.today(b, d(19)).text), 'Thursday: not yet');
  assert.ok(/light on (legs|pull) this week/.test(W.today(b, d(20)).text), W.today(b, d(20)).text);
});
t('every set undone: no workout "in progress", the day can change, removed sets still reach the PC', () => {
  const s = W.defaults();
  W.logSet(s, 'A', 0, 12, 10, at(18, 9)); W.undoSet(s, at(18, 9, 1));
  assert.strictEqual(W.openSession(s, at(18, 9, 2)), null);
  assert.ok(!/in progress/.test(W.today(s, at(18, 9, 2)).text));
  W.logSet(s, 'B', 0, 10, 10, at(18, 9, 5));
  assert.strictEqual(W.openSession(s, at(18, 9, 6)).day, 'B', 'switched to B');
  const s2 = W.defaults(); W.logSet(s2, 'A', 0, 12, 10, at(18, 9)); W.editSet(s2, 0, 0, 0, null, at(18, 9, 1));
  W.endSession(s2, at(18, 9, 2));
  assert.ok(s2.sessions.some((x) => x.removed && x.removed.length), 'kept (closed) for the PC');
});
t('adjustable dumbbells prompt: asks from 6 Dec onward, again a week after "Not yet", never once switched', () => {
  const s = W.defaults();
  assert.ok(!W.askDumbbells(s, new Date(2026, 11, 5, 12)));
  assert.ok(W.askDumbbells(s, new Date(2026, 11, 6, 9)));
  s.dbAsked = '2026-12-06';
  assert.ok(!W.askDumbbells(s, new Date(2026, 11, 12, 9)));
  assert.ok(W.askDumbbells(s, new Date(2026, 11, 13, 9)));
  assert.strictEqual(W.validate(JSON.parse(JSON.stringify(s))).dbAsked, '2026-12-06', 'kept through a backup');
  s.equipment = 'adjustable'; assert.ok(!W.askDumbbells(s, new Date(2026, 11, 20, 9)));
});
t('logging for an earlier week: weekStats, weekVolume and coach ignore sessions in later weeks', () => {
  const s = W.defaults();
  // Monday 23 Nov workout already logged; now looking at Sunday 22 Nov (previous week)
  W.logSet(s, 'A', 0, 12, 10, at(23, 9)); W.endSession(s, at(23, 9, 30));
  assert.strictEqual(W.weekStats(s, at(22, 18)).thisWeek, 0, 'Monday workout not counted in previous week');
  assert.strictEqual(W.weekVolume(s, at(22, 18)).thisWeek.legs, 0, 'Monday sets not counted in previous week');
  assert.ok(/0 of 3|busy week/.test(W.coach(s, at(22, 18))), 'coach does not treat future session as today');
  // Imported history newer than last in-app session counts for coach()
  W.logSet(s, 'A', 0, 12, 10, at(10, 9)); W.endSession(s, at(10, 9, 30));
  s.history.push({ date: '2026-11-22', ex: 'Pushups', sets: [15, 15], w: null, from: 'sheet' });
  assert.ok(/Done for today/.test(W.coach(s, at(22, 18))), 'newer imported history recognised');
});
t('465: the first workout after a sick day goes lighter, once; not while still unwell; not after a workout since', () => {
  const s = W.defaults();
  W.logSet(s, 'A', 0, 12, 10, at(20, 9)); W.endSession(s, at(20, 10));
  W.logRest(s, '2026-11-25', 'Sick', at(25, 9)); W.logRest(s, '2026-11-26', 'Sick', at(26, 9));
  const back = /First workout after being sick: go lighter/;
  assert.ok(back.test(W.coach(s, at(27, 9))), W.coach(s, at(27, 9)));
  assert.ok(back.test(W.coach(s, at(28, 9))), 'still the first one back the next day: ' + W.coach(s, at(28, 9)));
  assert.ok(!back.test(W.coach(s, at(27, 9), { unwell: true })), 'still unwell today: not yet');
  assert.ok(/Rest until you’re better/.test(W.coach(s, at(26, 12))) && !back.test(W.coach(s, at(26, 12))), 'on the sick day itself: the rest line');
  W.logSet(s, 'B', 0, 12, 10, at(28, 18)); W.endSession(s, at(28, 19));
  assert.ok(!back.test(W.coach(s, at(29, 9))), 'trained since: back to normal: ' + W.coach(s, at(29, 9)));
  assert.ok(!back.test(W.coach(s, at(26 + 8, 9))), 'more than a week later: no');
  const t2 = W.defaults(); W.logRest(t2, '2026-11-20', 'Sick', at(20, 9));
  assert.ok(!back.test(W.coach(t2, at(28, 9))), 'a sick day 8 days ago: no');
  assert.ok(back.test(W.coach(t2, at(27, 9))), '7 days: yes');
  // 470: a sick rest from Home's check-in whose note was later edited to fine: not a sick day after all
  const t3 = W.defaults(); W.logRest(t3, '2026-11-26', 'Sick', at(26, 9), { fromCheckin: true });
  assert.ok(back.test(W.coach(t3, at(27, 9), { unwell: false, unwellOn: () => true })), 'still a sick day in the check-in');
  assert.ok(!back.test(W.coach(t3, at(27, 9), { unwell: false, unwellOn: () => false })), 'the note said fine after all');
  W.logRest(t3, '2026-11-25', 'Sick', at(25, 9)); // chosen on Move by hand: always counts
  assert.ok(back.test(W.coach(t3, at(27, 9), { unwell: false, unwellOn: () => false })));
  // Unwell check-in within the last 7 days WITHOUT a Sick rest day (e.g. too sick to open Move): still triggers go lighter
  const t4 = W.defaults();
  W.logSet(t4, 'A', 0, 12, 10, at(20, 9)); W.endSession(t4, at(20, 10));
  assert.ok(back.test(W.coach(t4, at(27, 9), { unwell: false, unwellOn: (d) => d === '2026-11-22' })), 'unwell check-in 5 days ago triggers go-lighter');
  assert.ok(!back.test(W.coach(t4, at(27, 9), { unwell: false, unwellOn: (d) => d === '2026-11-19' })), 'unwell check-in before last workout does not trigger');
  // 539: "Rest today (sick)" tapped at 23:59 counts for that day; a check-in note edited after midnight doesn't move the sick day
  const t5 = W.defaults();
  W.logRest(t5, '2026-11-26', 'Sick', at(26, 23, 59), { fromCheckin: true });
  assert.strictEqual(W.restOn(t5, '2026-11-26'), 'Sick');
  assert.strictEqual(W.restOn(t5, '2026-11-27'), null, 'after midnight is a new day, not a rest day');
  assert.ok(back.test(W.coach(t5, at(27, 0, 10), { unwell: false, unwellOn: (d) => d === '2026-11-26' })), 'next day after 23:59 sick rest goes lighter');
  assert.ok(!back.test(W.coach(t5, at(27, 0, 10), { unwell: false, unwellOn: () => false })), 'if 26th check-in was edited to fine, sick rest does not move or trigger go-lighter');
});
t('rest days with a reason: done for the day, kind coach line, not a workout, undo, validate', () => {
  const s = W.defaults();
  W.logSet(s, 'A', 0, 12, 10, at(19, 9)); W.endSession(s, at(19, 10)); // Thursday
  // Sunday 22 Nov: busy, no workout
  W.logRest(s, '2026-11-22', 'Busy day', at(22, 20));
  assert.deepStrictEqual(W.today(s, at(22, 21)), { done: true, text: 'rest day (busy day)' });
  assert.ok(/busy day isn’t a missed workout/.test(W.coach(s, at(22, 21))), W.coach(s, at(22, 21)));
  assert.strictEqual(W.weekStats(s, at(22, 21)).thisWeek, 1, 'a rest day is not a workout');
  assert.deepStrictEqual(W.restThisWeek(s, at(22, 21)), [{ date: '2026-11-22', why: 'Busy day' }]);
  // the next day it's in the past: today() is the next workout again
  assert.strictEqual(W.today(s, at(23, 9)).done, false);
  // Sore: the line says normal + pain caveat; next day "two sets"
  W.logRest(s, '2026-11-23', 'Sore', at(23, 9));
  assert.ok(/normal/.test(W.coach(s, at(23, 10))) && /doctor or physio/.test(W.coach(s, at(23, 10))));
  assert.ok(/two sets of each/.test(W.coach(s, at(24, 9))), W.coach(s, at(24, 9)));
  // changing the reason replaces it and remembers the old one as removed (so the PC drops it)
  const first = s.rest['2026-11-23'].at;
  W.logRest(s, '2026-11-23', 'Tired', at(23, 11));
  assert.strictEqual(W.restOn(s, '2026-11-23'), 'Tired');
  assert.deepStrictEqual(s.restRemoved, [{ date: '2026-11-23', at: first }]);
  assert.ok(W.clearRest(s, '2026-11-23')); assert.strictEqual(W.restOn(s, '2026-11-23'), null);
  assert.ok(!W.clearRest(s, '2026-11-23'));
  assert.throws(() => W.logRest(s, '2026-11-23', 'Lazy'));
  // a busy week names the rest days
  const b = W.defaults(); W.logRest(b, '2026-11-26', 'Busy day', at(26, 9)); W.logRest(b, '2026-11-27', 'Planned rest', at(27, 9)); // (a Sick day here gets 465's back-after-sick line instead)
  assert.ok(/rest days logged/.test(W.coach(b, at(28, 18))) || /Rest until/.test(W.coach(b, at(28, 18))), W.coach(b, at(28, 18)));
  assert.ok(/2 rest days logged/.test(W.coach(b, at(29, 9))), W.coach(b, at(29, 9)));
  // a workout on the same day wins over a rest day
  W.logSet(b, 'A', 0, 12, 10, at(27, 18)); W.endSession(b, at(27, 18, 30));
  assert.deepStrictEqual(W.restThisWeek(b, at(29, 9)), [{ date: '2026-11-26', why: 'Busy day' }]);
  // validate keeps good entries, drops bad ones; old saves without rest still load
  const v = W.validate(JSON.parse(JSON.stringify(Object.assign(s, { rest: { '2026-11-22': { why: 'Busy day', at: at(22, 20).toISOString() }, 'x': { why: 'Sore', at: 'y' }, '2026-11-21': { why: 'Nope', at: at(21, 1).toISOString() } } }))));
  assert.deepStrictEqual(Object.keys(v.rest), ['2026-11-22']);
  assert.strictEqual(v.restRemoved.length, 2, "the Sore and Tired entries were undone");
  const old = W.validate({ sessions: [] }); assert.strictEqual(old.rest, undefined); assert.strictEqual(W.restOn(old, '2026-11-22'), null);
  assert.deepStrictEqual(W.restThisWeek(old, at(22, 9)), []);
});
t('early days back: after the first 1-2 workouts in 4 weeks, leave reps in reserve; then the usual line', () => {
  const s = W.defaults();
  assert.ok(!/Early days/.test(W.coach(s, at(19, 9))), 'nothing logged yet: no early-days line');
  W.logSet(s, 'A', 0, 17, 10, at(19, 9)); W.endSession(s, at(19, 10));
  assert.ok(/Done for today/.test(W.coach(s, at(19, 12))));
  assert.ok(/Early days back/.test(W.coach(s, at(20, 9))) && /normal/.test(W.coach(s, at(20, 9))));
  W.logRest(s, '2026-11-21', 'Sore', at(21, 9));
  assert.ok(/Still sore/.test(W.coach(s, at(22, 9))), 'the day after "Sore" wins');
  W.logSet(s, 'B', 0, 10, 10, at(24, 9)); W.endSession(s, at(24, 10));
  assert.ok(/Early days back/.test(W.coach(s, at(25, 9))), 'second workout back');
  W.logSet(s, 'C', 0, 10, 10, at(26, 9)); W.endSession(s, at(26, 10));
  assert.ok(!/Early days back/.test(W.coach(s, at(27, 9))), W.coach(s, at(27, 9)));
  // a long gap still says "start easy" first
  assert.ok(/It’s been/.test(W.coach(s, new Date(2026, 11, 10, 9))));
});
t('a week or more since the last workout: start easy with two sets (7 days yes, 6 days no)', () => {
  const s = W.defaults();
  W.logSet(s, 'A', 0, 17, 10, at(2, 9)); W.endSession(s, at(2, 10));
  W.logSet(s, 'B', 0, 17, 10, at(4, 9)); W.endSession(s, at(4, 10));
  W.logSet(s, 'C', 0, 17, 10, at(6, 9)); W.endSession(s, at(6, 10));
  assert.ok(!/It’s been/.test(W.coach(s, at(12, 9))), '6 days: ' + W.coach(s, at(12, 9)));
  assert.ok(/It’s been 7 days\. Start easy today: do two sets/.test(W.coach(s, at(13, 9))), W.coach(s, at(13, 9)));
  assert.ok(/It’s been 9 days/.test(W.coach(s, at(15, 9))));
});
t('a rest day logged, then a workout the same day: the rest day is cleared (and marked removed for the PC)', () => {
  const s = W.defaults();
  W.logRest(s, '2026-11-24', 'Tired', at(24, 9));
  W.logSet(s, 'A', 0, 10, 10, at(24, 19));
  assert.strictEqual(W.restOn(s, '2026-11-24'), null);
  assert.strictEqual(s.restRemoved.length, 1);
  assert.deepStrictEqual(W.today(s, at(24, 20)), { done: false, text: 'in progress (Full body A)' });
  W.logSet(s, 'A', 1, 10, null, at(24, 19, 5));
  assert.strictEqual(s.restRemoved.length, 1, 'only once');
});
t('2 or 3 a week: target used everywhere; offered once after 2 busy weeks of 3; Not now hides it 4 weeks', () => {
  const s = W.defaults();
  assert.strictEqual(W.targetOf(s), 3);
  // weeks of 2, 9 and 16 Nov (Mon): busy rest days and 1 workout in two of them
  W.logRest(s, '2026-11-04', 'Busy day', at(4, 9)); W.logSet(s, 'A', 0, 10, 10, at(5, 9)); W.endSession(s, at(5, 10));
  W.logRest(s, '2026-11-11', 'Busy day', at(11, 9)); W.logSet(s, 'B', 0, 10, 10, at(12, 9)); W.endSession(s, at(12, 10));
  assert.ok(W.offerTwo(s, at(23, 9)), 'Mon 23 Nov: weeks of 2 and 9 Nov were busy');
  assert.ok(!W.offerTwo(s, at(30, 9)), 'a week later only one busy week is in the last three');
  s.twoAsked = '2026-11-23'; assert.ok(!W.offerTwo(s, at(24, 9)));
  s.twoAsked = '2026-10-20'; assert.ok(W.offerTwo(s, at(23, 9)));
  // "Sore" rest days don't count as busy; 3 workouts in a busy week don't either
  const t2 = W.defaults(); W.logRest(t2, '2026-11-04', 'Sore', at(4, 9)); W.logRest(t2, '2026-11-11', 'Sore', at(11, 9));
  assert.ok(!W.offerTwo(t2, at(23, 9)));
  // with 2 a week
  s.target = 2;
  assert.ok(!W.offerTwo(s, at(23, 9)), 'already 2');
  assert.strictEqual(W.weekStats(s, at(23, 9)).target, 2);
  W.logSet(s, 'C', 0, 10, 10, at(23, 9)); W.endSession(s, at(23, 10)); W.logSet(s, 'A', 0, 10, 10, at(25, 9)); W.endSession(s, at(25, 10));
  assert.ok(/^Two this week/.test(W.coach(s, at(26, 9))), W.coach(s, at(26, 9)));
  assert.deepStrictEqual(W.today(s, at(26, 9)), { done: true, text: '2 this week, rest or a walk' });
  const v = W.validate(JSON.parse(JSON.stringify(s))); assert.strictEqual(v.target, 2); assert.strictEqual(v.twoAsked, '2026-10-20');
  assert.strictEqual(W.validate({ sessions: [], target: 7 }).target, undefined);
});
t('fourWeeks: 28 days Monday 3 weeks ago to this Sunday; workout / rest with reason / none / future', () => {
  const s = W.defaults();
  W.logSet(s, 'A', 0, 10, 10, at(2, 9)); W.endSession(s, at(2, 10));
  W.logSet(s, 'B', 0, 10, 10, at(19, 9)); W.endSession(s, at(19, 10));
  W.logRest(s, '2026-11-21', 'Busy day', at(21, 20));
  W.logRest(s, '2026-11-23', 'Sore', at(23, 8));
  s.history.push({ date: '2026-11-04', ex: 'Pushups', sets: [10], w: null, from: 'sheet' });
  const f = W.fourWeeks(s, at(24, 9));
  assert.strictEqual(f.length, 28);
  assert.strictEqual(f[0].date, '2026-11-02'); assert.strictEqual(f[27].date, '2026-11-29');
  const by = Object.fromEntries(f.map((d) => [d.date, d]));
  assert.strictEqual(by['2026-11-02'].kind, 'workout'); assert.strictEqual(by['2026-11-04'].kind, 'workout', 'imported sheet days count');
  assert.deepStrictEqual(by['2026-11-21'], { date: '2026-11-21', kind: 'rest', why: 'Busy day' });
  assert.strictEqual(by['2026-11-23'].why, 'Sore');
  assert.strictEqual(by['2026-11-24'].kind, 'none', 'today, nothing yet');
  assert.strictEqual(by['2026-11-25'].kind, 'future');
  assert.strictEqual(f.filter((d) => d.kind === 'workout').length, 3);
  // Sunday: the whole week is past or today
  assert.strictEqual(W.fourWeeks(s, at(29, 23)).filter((d) => d.kind === 'future').length, 0);
  // DST end (1 Nov 2026 in North America) inside the window: still 28 distinct dates
  const g = W.fourWeeks(s, at(16, 9)); assert.strictEqual(new Set(g.map((d) => d.date)).size, 28); assert.strictEqual(g[0].date, '2026-10-26');
});
t('"Sore from last time?": asked 1-3 days after a workout, once a day, not on a rest day; Very/A bit shape the coach line', () => {
  const s = W.defaults();
  assert.ok(!W.askSore(s, at(20, 9)), 'no workout yet');
  W.logSet(s, 'A', 0, 17, 10, at(19, 9)); W.endSession(s, at(19, 10));
  assert.ok(!W.askSore(s, at(19, 12)), 'same day');
  assert.ok(W.askSore(s, at(20, 9)) && W.askSore(s, at(22, 9)), 'days 1-3');
  assert.ok(!W.askSore(s, at(23, 9)), '4 days later');
  W.setSore(s, '2026-11-21', 'Very', at(21, 9));
  assert.ok(!W.askSore(s, at(21, 10)), 'answered today');
  assert.ok(/Very sore today/.test(W.coach(s, at(21, 10))), W.coach(s, at(21, 10)));
  W.setSore(s, '2026-11-21', 'A bit', at(21, 11));
  assert.ok(/A bit sore is normal/.test(W.coach(s, at(21, 12))));
  W.setSore(s, '2026-11-21', 'No', at(21, 12));
  assert.ok(!/Very sore|A bit sore/.test(W.coach(s, at(21, 13))), W.coach(s, at(21, 13)));
  W.logRest(s, '2026-11-22', 'Busy day', at(22, 8)); assert.ok(!W.askSore(s, at(22, 9)), 'not on a rest day');
  assert.throws(() => W.setSore(s, '2026-11-22', 'Extremely'));
  const v = W.validate(JSON.parse(JSON.stringify(Object.assign({}, s, { sore: Object.assign({}, s.sore, { bad: { level: 'Very', at: 'x' }, '2026-11-01': { level: 'Huge', at: at(1, 1).toISOString() } }) }))));
  assert.deepStrictEqual(Object.keys(v.sore), ['2026-11-21']); assert.strictEqual(v.sore['2026-11-21'].level, 'No');
});
t('progress numbers: a sheet row for a day also logged in the app counts once; 0 cells are not sets; fixed and removed sets show as fixed', () => {
  const s = W.defaults();
  s.history.push({ date: '2026-11-19', ex: 'Pushups', sets: [19, 15], w: null, from: 'sheet' });
  s.history.push({ date: '2026-11-17', ex: 'Pushups', sets: [12, 0, 0], w: null, from: 'sheet' });
  s.history.push({ date: '2026-11-16', ex: 'Pushups', sets: [0], w: null, from: 'sheet' });
  W.logSet(s, 'A', 1, 19, null, at(19, 9)); W.logSet(s, 'A', 1, 51, null, at(19, 9, 5)); W.logSet(s, 'A', 1, 14, null, at(19, 9, 10));
  W.editSet(s, 1, 1, 15, undefined, at(19, 9, 11)); // 51 was a typo for 15
  W.editSet(s, 1, 2, 0, undefined, at(19, 9, 12)); // third set removed
  W.endSession(s, at(19, 10));
  const p = W.performances(s, 'Pushups');
  assert.deepStrictEqual(p.map((x) => [x.date, x.sets]), [['2026-11-17', [12]], ['2026-11-19', [19, 15]]]);
  assert.strictEqual(p[1].session !== undefined, true, 'the app session is the one kept');
  assert.strictEqual(Math.max(...p.flatMap((x) => x.sets)), 19, 'best set is not the typo 51');
  // weekly volume: the same day isn't counted twice (2 app sets, not 2 + 2)
  assert.strictEqual(W.weekVolume(s, at(20, 9)).thisWeek.push, 2 + 1);
  // a sheet row for an exercise the app session didn't do that day still counts
  s.history.push({ date: '2026-11-19', ex: 'Plank', sets: [30, 30], w: null, from: 'sheet' });
  assert.strictEqual(W.performances(s, 'Plank').length, 1);
});
t('0-set imported sheet rows never count as workout days; imported workout days exclude rest days', () => {
  const s = W.defaults();
  // 0-only history row on Mon 16 Nov: must not count in weekStats, fourWeeks, today, coach, or offerTwo
  s.history.push({ date: '2026-11-16', ex: 'Pushups', sets: [0, 0, 0], w: null, from: 'sheet' });
  assert.strictEqual(W.weekStats(s, at(18, 9)).thisWeek, 0);
  assert.strictEqual(W.weekStats(s, at(18, 9)).total, 0);
  assert.strictEqual(W.fourWeeks(s, at(18, 9)).find((d) => d.date === '2026-11-16').kind, 'none');
  assert.strictEqual(W.today(s, at(16, 12)).done, false);
  assert.strictEqual(W.today(s, at(17, 9)).done, false, 'not "worked out yesterday"');
  assert.ok(!/Done for today/.test(W.coach(s, at(16, 12))), W.coach(s, at(16, 12)));
  // importSheetCsv skips 0-only rows and strips 0 cells from mixed rows
  const csv = 'Date,Day,Exercise,Set 1,Set 2,Set 3,Set 4,Weight\n2026-11-17,Tue,Pushups,0,0,0,,\n2026-11-18,Wed,Pushups,12,0,10,,\n';
  assert.strictEqual(W.importSheetCsv(s, csv), 1, '0-only row skipped on import');
  assert.deepStrictEqual(W.last(s, 'Pushups').sets, [12, 10]);
  // restThisWeek excludes days with a valid imported sheet workout
  W.logRest(s, '2026-11-18', 'Busy day', at(18, 8));
  W.logRest(s, '2026-11-19', 'Tired', at(19, 8));
  assert.deepStrictEqual(W.restThisWeek(s, at(19, 12)), [{ date: '2026-11-19', why: 'Tired' }]);
});
t('logSet and editSet ignore NaN or negative weights cleanly', () => {
  const s = W.defaults();
  const r = W.logSet(s, 'A', 0, 12, 'abc', at(20, 9));
  assert.strictEqual(r.set.w, null);
  assert.strictEqual(s.weights['Bulgarian Split Squats'], undefined);
  W.logSet(s, 'A', 0, 12, -5, at(20, 9, 2));
  assert.strictEqual(s.sessions[0].sets[1].w, null);
  W.editSet(s, 0, 1, 12, 15, at(20, 9, 3));
  assert.strictEqual(s.sessions[0].sets[1].w, 15);
  assert.strictEqual(s.weights['Bulgarian Split Squats'], 15);
  W.editSet(s, 0, 1, 12, 'nope', at(20, 9, 4));
  assert.strictEqual(s.sessions[0].sets[1].w, null);
  assert.strictEqual(s.weights['Bulgarian Split Squats'], 15, 'bad edit weight does not corrupt saved weight');
});
t('validate drops invalid weights, non-positive sets, and 0-only imported history rows', () => {
  const v = W.validate({
    equipment: 'adjustable',
    weights: { Pushups: -5, 'One-Arm Rows': 15 },
    sessions: [{ id: 's1', date: '2026-11-20', day: 'A', start: '2026-11-20T10:00:00Z', end: null, sets: [
      { i: 0, ex: 'One-Arm Rows', n: 1, val: 0, w: 10, at: '2026-11-20T10:01:00Z' },
      { i: 0, ex: 'One-Arm Rows', n: 2, val: -3, w: 10, at: '2026-11-20T10:02:00Z' },
      { i: 0, ex: 'One-Arm Rows', n: 3, val: 12, w: -4, at: '2026-11-20T10:03:00Z' }
    ] }],
    history: [
      { date: '2026-11-10', ex: 'Pushups', sets: [0, 0, 0], w: null },
      { date: '2026-11-11', ex: 'One-Arm Rows', sets: [12, 0, -1, 10], w: -2 }
    ]
  });
  assert.deepStrictEqual(v.weights, { 'One-Arm Rows': 15 });
  assert.strictEqual(v.sessions[0].sets.length, 1);
  assert.strictEqual(v.sessions[0].sets[0].val, 12);
  assert.strictEqual(v.sessions[0].sets[0].w, null);
  assert.strictEqual(v.history.length, 1);
  assert.deepStrictEqual(v.history[0].sets, [12, 10]);
  assert.strictEqual(v.history[0].w, null);
});
t('weekStats and weekVolume bound this week at now so later-week workouts do not leak into earlier days of the same week', () => {
  const s = W.defaults();
  // Mon 26 Oct, Wed 28 Oct, Sun 1 Nov (DST end day)
  W.logSet(s, 'A', 0, 12, 10, new Date(2026, 9, 26, 9)); W.endSession(s, new Date(2026, 9, 26, 9, 30));
  W.logSet(s, 'B', 0, 12, 10, new Date(2026, 9, 28, 9)); W.endSession(s, new Date(2026, 9, 28, 9, 30));
  W.logSet(s, 'C', 0, 12, 10, new Date(2026, 10, 1, 10)); W.endSession(s, new Date(2026, 10, 1, 10, 30));
  assert.strictEqual(W.weekStats(s, new Date(2026, 9, 31, 23, 59)).thisWeek, 2, 'Sat 23:59 does not count Sun workout');
  assert.strictEqual(W.weekVolume(s, new Date(2026, 9, 31, 23, 59)).thisWeek.legs, 2, 'Sat 23:59 volume ignores Sun set');
  assert.strictEqual(W.today(s, new Date(2026, 9, 31, 23, 59)).done, false, 'Sat does not claim 3 this week before Sun');
  assert.strictEqual(W.weekStats(s, new Date(2026, 10, 1, 12, 0)).thisWeek, 3, 'Sun noon counts all 3');
  assert.strictEqual(W.weekStats(s, new Date(2026, 10, 2, 0, 0)).thisWeek, 0, 'Mon 00:00 resets week to 0');
});
t('bestSet: heaviest weight wins (then highest reps at that weight); unweighted uses highest reps; sheet dedup and edits respected', () => {
  const s = W.defaults();
  assert.strictEqual(W.bestSet(s, 'Bulgarian Split Squats'), null);
  // Sheet: 15/15/15 @ 10 lb
  s.history.push({ date: '2026-11-10', ex: 'Bulgarian Split Squats', sets: [15, 15, 15], w: 10, from: 'sheet' });
  assert.deepStrictEqual(W.bestSet(s, 'Bulgarian Split Squats'), { val: 15, w: 10, date: '2026-11-10' });
  // Step up to 15 lb for 8 reps (fewer reps, heavier weight -> new best)
  W.logSet(s, 'A', 0, 8, 15, at(15, 9));
  assert.deepStrictEqual(W.bestSet(s, 'Bulgarian Split Squats'), { val: 8, w: 15, date: '2026-11-15' });
  // Within the same session, 10 @ 15 lb beats 8 @ 15 lb, and a lighter warmup 20 @ 10 lb does not replace it
  W.logSet(s, 'A', 0, 10, 15, at(15, 9, 5));
  W.logSet(s, 'A', 0, 20, 10, at(15, 9, 8));
  assert.deepStrictEqual(W.bestSet(s, 'Bulgarian Split Squats'), { val: 10, w: 15, date: '2026-11-15' });
  // Removing the 15 lb sets reverts bestSet back to 20 @ 10 lb
  W.editSet(s, 0, 1, 0, undefined, at(15, 9, 10));
  W.editSet(s, 0, 0, 0, undefined, at(15, 9, 11));
  assert.deepStrictEqual(W.bestSet(s, 'Bulgarian Split Squats'), { val: 20, w: 10, date: '2026-11-15' });
  // Unweighted exercise (Pushups): highest reps wins
  W.logSet(s, 'A', 1, 16, null, at(15, 9, 12));
  W.logSet(s, 'A', 1, 19, null, at(15, 9, 15));
  assert.deepStrictEqual(W.bestSet(s, 'Pushups'), { val: 19, w: null, date: '2026-11-15' });
  // Duplicate sheet row on same day as app session is ignored
  s.history.push({ date: '2026-11-15', ex: 'Pushups', sets: [99], w: null, from: 'sheet' });
  assert.deepStrictEqual(W.bestSet(s, 'Pushups'), { val: 19, w: null, date: '2026-11-15' });
});
t('earlier-day bounds & out-of-order sessions: coach, weekStats.total, fourWeeks, offerTwo, askSore, nextDay ignore future dates', () => {
  const s = W.defaults();
  // Unsorted sessions (Nov 18 stored before Nov 10, plus a future Nov 25 session)
  s.sessions.push(
    { id: 'f1', date: '2026-11-25', day: 'C', start: at(25, 9).toISOString(), end: at(25, 9, 30).toISOString(), sets: [{ i: 0, ex: 'Pushups', n: 1, val: 12, w: null, at: at(25, 9).toISOString() }] },
    { id: 's2', date: '2026-11-18', day: 'B', start: at(18, 9).toISOString(), end: at(18, 9, 30).toISOString(), sets: [{ i: 0, ex: 'Pushups', n: 1, val: 12, w: null, at: at(18, 9).toISOString() }] },
    { id: 's1', date: '2026-11-10', day: 'A', start: at(10, 9).toISOString(), end: at(10, 9, 30).toISOString(), sets: [{ i: 0, ex: 'Pushups', n: 1, val: 12, w: null, at: at(10, 9).toISOString() }] }
  );
  // Viewing Nov 19: latest workout <= Nov 19 is Nov 18 (Day B), NOT Nov 10 (even though Nov 10 is last in array) and NOT Nov 25 (future)
  assert.strictEqual(W.nextDay(s, at(19, 9)), 'C', 'nextDay picks max date <= now even if unsorted');
  assert.strictEqual(W.askSore(s, at(19, 9)), true, 'askSore sees gap=1 from Nov 18');
  assert.strictEqual(W.weekStats(s, at(19, 9)).total, 2, 'total excludes future Nov 25 session');
  assert.ok(/Early days back/.test(W.coach(s, at(19, 9))), 'coach counts only 2 workouts <= Nov 19: ' + W.coach(s, at(19, 9)));
  // Viewing Nov 19: Nov 20+ are marked future in fourWeeks
  const fw = W.fourWeeks(s, at(19, 9));
  assert.strictEqual(fw.find((d) => d.date === '2026-11-18').kind, 'workout');
  assert.strictEqual(fw.find((d) => d.date === '2026-11-20').kind, 'future');
  // DST spring-forward (8 Mar 2026 in North America): fourWeeks has 28 distinct dates with no gap or duplicate
  const spring = W.fourWeeks(s, new Date(2026, 2, 15, 12));
  assert.strictEqual(new Set(spring.map((d) => d.date)).size, 28);
  assert.strictEqual(spring[0].date, '2026-02-16');
  assert.strictEqual(spring[27].date, '2026-03-15');
});
t('validate and importSheetCsv reject impossible calendar dates (2026-02-30, 2026-99-99)', () => {
  const ts = '2026-11-20T12:00:00.000Z';
  const v = W.validate({
    dbAsked: '2026-02-30',
    twoAsked: '2026-99-99',
    rest: { '2026-02-30': { why: 'Busy day', at: ts }, '2028-02-29': { why: 'Tired', at: ts } },
    sore: { '2026-04-31': { level: 'Very', at: ts }, '2026-11-20': { level: 'A bit', at: ts } },
    restRemoved: [{ date: '2026-02-29', at: ts }, { date: '2026-11-19', at: ts }],
    sessions: [
      { id: 'bad1', date: '2026-02-30', day: 'A', start: ts, end: null, sets: [{ ex: 'Pushups', val: 10 }] },
      { id: 'bad2', date: '2026-99-99', day: 'B', start: ts, end: null, sets: [{ ex: 'Pushups', val: 10 }] },
      { id: 'ok1', date: '2026-11-20', day: 'A', start: ts, end: null, sets: [{ ex: 'Pushups', val: 10 }] }
    ],
    history: [
      { date: '2026-02-29', ex: 'Pushups', sets: [12] },
      { date: '2026-11-18', ex: 'Pushups', sets: [12] }
    ]
  });
  assert.strictEqual(v.dbAsked, undefined);
  assert.strictEqual(v.twoAsked, undefined);
  assert.deepStrictEqual(Object.keys(v.rest), ['2028-02-29']);
  assert.deepStrictEqual(Object.keys(v.sore), ['2026-11-20']);
  assert.deepStrictEqual(v.restRemoved.map((r) => r.date), ['2026-11-19']);
  assert.deepStrictEqual(v.sessions.map((s) => s.id), ['ok1']);
  assert.deepStrictEqual(v.history.map((h) => h.date), ['2026-11-18']);
  const csv = 'Date,Day,Exercise,Set 1\n2026-02-30,Mon,Pushups,10\n2026-99-99,Tue,Pushups,10\n2026-11-20,Fri,Pushups,15\n';
  const s = W.defaults();
  assert.strictEqual(W.importSheetCsv(s, csv), 1);
  assert.strictEqual(s.history[0].date, '2026-11-20');
});
t('ageBracket, benchmark, weeklyTrend, exerciseSeries, and age validation', () => {
  assert.strictEqual(W.ageBracket(25), '20–29');
  assert.strictEqual(W.ageBracket(34), '30–39');
  assert.strictEqual(W.ageBracket(45), '40–49');
  assert.strictEqual(W.ageBracket(52), '50–59');
  assert.strictEqual(W.ageBracket(65), '60+');
  assert.strictEqual(W.ageBracket(12), null);
  assert.strictEqual(W.ageBracket(120), null);
  const p30 = W.benchmark('Pushups', 34);
  assert.strictEqual(p30.kind, 'age'); assert.strictEqual(p30.bracket, '30–39'); assert.strictEqual(p30.avg, 19);
  const pl40 = W.benchmark('Plank', 42);
  assert.strictEqual(pl40.kind, 'age'); assert.strictEqual(pl40.unit, 'sec'); assert.strictEqual(pl40.avg, 50);
  const noAge = W.benchmark('Pushups', null);
  assert.strictEqual(noAge.kind, 'target'); assert.strictEqual(noAge.high, 20);
  const rowBm = W.benchmark('One-Arm Rows', 34);
  assert.strictEqual(rowBm.kind, 'age'); assert.strictEqual(rowBm.bracket, '30–39');
  // Every exercise in EX (all 17) has valid age-group norms across all 5 age brackets
  // (905: not the bench press: reps mean nothing there without the weight, so it shows the program's target)
  assert.strictEqual(W.benchmark('Dumbbell Bench Press', 34).kind, 'target');
  const exNames = Object.keys(W.EX).filter((x) => x !== 'Dumbbell Bench Press' && !W.EX[x].ladder); // 908: nor the band moves
  assert.strictEqual(W.benchmark('Band Pull-Aparts', 34).kind, 'target');
  assert.strictEqual(exNames.length, 17, '17 other exercises in WorkoutCore.EX');
  const ageCases = [[25, '20–29'], [34, '30–39'], [45, '40–49'], [55, '50–59'], [65, '60+']];
  for (const name of exNames) {
    const unit = W.EX[name].track === 'sec' ? 'sec' : W.EX[name].track === 'min' ? 'min' : 'reps';
    for (const [age, bracket] of ageCases) {
      const bm = W.benchmark(name, age);
      assert.strictEqual(bm && bm.kind, 'age', name + ' age ' + age + ' should have an age benchmark');
      assert.strictEqual(bm.bracket, bracket, name + ' bracket mismatch');
      assert.strictEqual(bm.unit, unit, name + ' unit mismatch');
      assert.ok(bm.low > 0 && bm.low <= bm.avg && bm.avg <= bm.high && bm.high <= bm.good, name + ' age ' + age + ': ' + JSON.stringify(bm));
      assert.ok(bm.source && bm.source.length > 5, name + ' source');
    }
    const fallback = W.benchmark(name, null);
    assert.strictEqual(fallback && fallback.kind, 'target', name + ' without age falls back to program target');
  }
  // weeklyTrend across 8 weeks + exerciseSeries
  const s = W.defaults();
  W.logSet(s, 'A', 1, 16, null, at(16, 9)); W.logSet(s, 'A', 1, 14, null, at(16, 9, 3)); W.endSession(s, at(16, 9, 30));
  W.logSet(s, 'A', 1, 20, null, at(18, 9)); W.endSession(s, at(18, 9, 30));
  W.logSet(s, 'A', 0, 12, 10, at(18, 9, 5));
  s.history.push({ date: '2026-11-03', ex: 'Pushups', sets: [12, 10], w: null, from: 'sheet' });
  const tr = W.weeklyTrend(s, at(19, 12), 8);
  assert.strictEqual(tr.length, 8);
  assert.strictEqual(tr[7].workouts, 2, 'current week has 2 workout days');
  assert.strictEqual(tr[7].sets, 4, 'current week has 4 sets');
  assert.strictEqual(tr[5].workouts, 1, 'two weeks ago has 1 sheet workout');
  const ser = W.exerciseSeries(s, 'Pushups');
  assert.deepStrictEqual(ser.map((x) => [x.date, x.bestVal, x.totalReps]), [
    ['2026-11-03', 12, 22],
    ['2026-11-16', 16, 30],
    ['2026-11-18', 20, 20]
  ]);
  // validate keeps valid age and drops out-of-range / non-numeric age
  assert.strictEqual(W.validate({ sessions: [], age: 34 }).age, 34);
  assert.strictEqual(W.validate({ sessions: [], age: 10 }).age, undefined);
  assert.strictEqual(W.validate({ sessions: [], age: '34' }).age, undefined);
});
t('the day after a "Tired" rest day (e.g. from Home after a short night): as planned, or two sets', () => {
  const s = W.defaults();
  W.logSet(s, 'A', 0, 12, 10, at(19, 9)); W.endSession(s, at(19, 10));
  W.logRest(s, '2026-11-22', 'Tired', at(22, 9)); // Sunday
  assert.ok(/Rested yesterday/.test(W.coach(s, at(23, 8))), W.coach(s, at(23, 8))); // Monday (a new week)
  assert.ok(!/Rested yesterday/.test(W.coach(s, at(24, 8))), 'only the next day');
  W.logRest(s, '2026-11-23', 'Busy day', at(23, 9));
  assert.ok(!/Rested yesterday/.test(W.coach(s, at(23, 10))), 'resting again today: the rest line');
});
t('activeTime: a session split by a long break counts only the training (start, sets, now), not the break', () => {
  const at = (h, m) => new Date(2026, 10, 23, h, m).toISOString();
  const s = { start: at(14, 56), end: null, sets: [at(14, 57), at(15, 20), at(15, 45), at(20, 43), at(20, 48), at(21, 40)].map((x) => ({ at: x })) };
  // 14:56 -> 15:45 = 49 min; the 4 h 58 min break left out; 20:43 -> 21:40 = 57 min; then 5 min to now
  let a = W.activeTime(s, new Date(2026, 10, 23, 21, 45));
  assert.strictEqual(a.secs, (49 + 57 + 5) * 60); assert.strictEqual(a.broke, true);
  // no break: plain wall time
  a = W.activeTime({ start: at(9, 0), sets: [{ at: at(9, 10) }, { at: at(9, 40) }] }, new Date(2026, 10, 23, 9, 50));
  assert.deepStrictEqual(a, { secs: 50 * 60, broke: false });
  // a finished session uses its end, not now; past midnight still counts (23:30 -> 00:20)
  a = W.activeTime({ start: at(23, 30), end: new Date(2026, 10, 24, 0, 20).toISOString(), sets: [{ at: at(23, 50) }] }, new Date(2026, 10, 25));
  assert.deepStrictEqual(a, { secs: 50 * 60, broke: false });
  // exactly 90 min between sets still counts; sets out of order or a damaged time are fine
  a = W.activeTime({ start: at(10, 0), sets: [{ at: at(11, 30) }, { at: 'x' }, { at: at(11, 0) }] }, new Date(2026, 10, 23, 11, 30));
  assert.deepStrictEqual(a, { secs: 90 * 60, broke: false });
  // just started, no sets yet
  assert.deepStrictEqual(W.activeTime({ start: at(8, 0), sets: [] }, new Date(2026, 10, 23, 8, 1)), { secs: 60, broke: false });
});
t('validate keeps a session as the app saved it: no empty "removed" added; real ones kept', () => {
  const s = W.defaults();
  s.sessions.push({ id: 'a', date: '2026-11-20', day: 'A', start: '2026-11-20T12:00:00.000Z', end: '2026-11-20T12:30:00.000Z', sets: [{ i: 0, ex: 'Pushups', n: 1, val: 10, w: null, at: '2026-11-20T12:05:00.000Z' }] });
  s.sessions.push({ id: 'b', date: '2026-11-21', day: 'B', start: '2026-11-21T12:00:00.000Z', end: '2026-11-21T12:30:00.000Z', sets: [], removed: [{ at: '2026-11-21T12:05:00.000Z', i: 0 }] });
  const v = W.validate(JSON.parse(JSON.stringify(s)));
  assert.ok(!('removed' in v.sessions[0]), 'no empty removed');
  assert.deepStrictEqual(v.sessions[1].removed, [{ at: '2026-11-21T12:05:00.000Z', i: 0 }]);
  assert.deepStrictEqual(W.validate(JSON.parse(JSON.stringify(v))), v, 'a restore of a restore is unchanged');
});
t('a workout from 23:30 Sunday to 00:20 Monday counts for Sunday everywhere (last week), not as Monday', () => {
  // Sun 1 Nov 2026 is also the night the clocks go back in Halifax: run the same check on 1 Nov and on 29 Nov
  for (const sun of [1, 29]) {
    const s = W.defaults();
    W.logSet(s, 'A', 0, 10, 10, new Date(2026, 10, sun, 23, 30));
    W.logSet(s, 'A', 1, 12, null, new Date(2026, 10, sun, 23, 50));
    W.logSet(s, 'A', 0, 10, 10, new Date(2026, 10, sun + 1, 0, 15));
    W.endSession(s, new Date(2026, 10, sun + 1, 0, 20));
    assert.strictEqual(s.sessions.length, 1, 'one session');
    assert.strictEqual(s.sessions[0].sets.length, 3, 'the set after midnight is in it');
    assert.strictEqual(s.sessions[0].date, W.iso(new Date(2026, 10, sun)), 'dated the day it began');
    const mon = new Date(2026, 10, sun + 1, 9);
    assert.strictEqual(W.weekStats(s, mon).thisWeek, 0, 'Monday: a new week, nothing yet');
    assert.strictEqual(W.finishedToday(s, mon), null, 'Monday is not "done for today"');
    assert.strictEqual(W.weekStats(s, new Date(2026, 10, sun, 23, 59)).thisWeek, 1, 'Sunday counts it');
    assert.ok(!/Done for today/.test(W.coach(s, mon)), W.coach(s, mon));
  }
});
t('Pushups two-step harder progression: steps through feet on a chair then close-grip (diamond) pushups, and stays compatible with legacy saves', () => {
  assert.deepStrictEqual(W.hardSteps('Pushups'), ['feet on a chair', 'close-grip (diamond) pushups']);
  assert.deepStrictEqual(W.hardSteps('Walk'), []);
  const s = W.defaults(), it = W.PROGRAM.A.items[1], top = { sets: [20, 20, 20], w: null }; s.bench = false;
  assert.strictEqual(W.hardLevel(s, 'Pushups'), 0);
  assert.ok(/Ready for harder: feet on a chair\./.test(W.advice(s, it, top)), W.advice(s, it, top));
  W.setHard(s, 'Pushups', 1);
  assert.strictEqual(s.next.Pushups, 'feet on a chair');
  assert.strictEqual(W.hardLevel(s, 'Pushups'), 1);
  assert.ok(/Ready for harder: close-grip \(diamond\) pushups\./.test(W.advice(s, it, top)), W.advice(s, it, top));
  W.setHard(s, 'Pushups', 2);
  assert.strictEqual(s.next.Pushups, 'close-grip (diamond) pushups');
  assert.strictEqual(W.hardLevel(s, 'Pushups'), 2);
  assert.ok(/add a set or switch to a harder variation/.test(W.advice(s, it, top)), W.advice(s, it, top));
  // Stepping back from 2 -> 1 -> 0
  W.setHard(s, 'Pushups', 1);
  assert.strictEqual(s.next.Pushups, 'feet on a chair');
  W.setHard(s, 'Pushups', 0);
  assert.strictEqual(s.next.Pushups, undefined);
  // Legacy combined string in older backups maps to level 1 (feet on a chair) without reviving retired tempo step
  const legacy = W.validate({ sessions: [], next: { Pushups: '3-sec lowering on every rep, then feet on a chair' } });
  assert.strictEqual(W.hardLevel(legacy, 'Pushups'), 1);
  assert.strictEqual(W.nextHard(legacy, 'Pushups'), 'close-grip (diamond) pushups');
  assert.strictEqual(W.doingText(legacy, 'Pushups'), 'feet on a chair');
  // Legacy tempo-only string drops cleanly from doingText
  const legacyTempo = W.validate({ sessions: [], next: { Pushups: '3-sec lowering on every rep' } });
  assert.strictEqual(W.hardLevel(legacyTempo, 'Pushups'), 0);
  assert.strictEqual(W.doingText(legacyTempo, 'Pushups'), '');
});
t('402: "Now doing" names every harder step he has ticked (they add up)', () => {
  const s = W.defaults();
  assert.strictEqual(W.doingText(s, 'Pushups'), '');
  W.setHard(s, 'Pushups', 1);
  assert.strictEqual(W.doingText(s, 'Pushups'), 'feet on a chair');
  W.setHard(s, 'Pushups', 2);
  assert.strictEqual(W.doingText(s, 'Pushups'), 'feet on a chair + close-grip (diamond) pushups');
  s.next.Pushups = '3-sec lowering on every rep, then feet on a chair'; // an older save
  assert.strictEqual(W.doingText(s, 'Pushups'), 'feet on a chair');
  W.setHard(s, 'Hammer Curls', 1);
  assert.strictEqual(W.doingText(s, 'Hammer Curls'), 'cross-body hammer curls');
});
t('436: compact archives closed sessions older than 180 days while preserving all-time bestSet, total workout days, weekly streaks, and validate round-trip', () => {
  const s = W.defaults();
  // Two sessions > 180 days ago with a heavy PR on Pushups and Bulgarian Split Squats
  const old1 = new Date(2026, 0, 5, 9, 0);
  W.logSet(s, 'A', 0, 15, 25, old1);
  W.logSet(s, 'A', 1, 22, null, old1);
  W.endSession(s, new Date(2026, 0, 5, 9, 30));
  const old2 = new Date(2026, 0, 8, 9, 0);
  W.logSet(s, 'A', 1, 18, null, old2);
  W.endSession(s, new Date(2026, 0, 8, 9, 30));
  // Recent session within 180 days with lower reps/weight
  const rec = new Date(2026, 10, 20, 9, 0);
  W.logSet(s, 'A', 0, 12, 10, rec);
  W.logSet(s, 'A', 1, 14, null, rec);
  W.endSession(s, new Date(2026, 10, 20, 9, 30));
  // Open session older than 180d is never archived until closed
  assert.strictEqual(s.sessions.length, 1, 'endSession compacted the two >180d closed sessions');
  assert.deepStrictEqual(s.archive.days, ['2026-01-05', '2026-01-08']);
  assert.deepStrictEqual(W.bestSet(s, 'Bulgarian Split Squats'), { val: 15, w: 25, date: '2026-01-05' });
  assert.deepStrictEqual(W.bestSet(s, 'Pushups'), { val: 22, w: null, date: '2026-01-05' });
  assert.strictEqual(W.weekStats(s, new Date(2026, 10, 21, 9, 0)).total, 3, 'all 3 workout days counted');
  const v = W.validate(JSON.parse(JSON.stringify(s)));
  assert.deepStrictEqual(v.archive, s.archive, 'archive survives validate() identically');
});
t('451: sick rest tapped from check-in stays a rest day when check-in is edited to fine, but stops calling it a sick day', () => {
  const s = W.defaults();
  W.logRest(s, '2026-11-28', 'Sick', at(28, 9), { fromCheckin: true });
  assert.strictEqual(W.restOn(s, '2026-11-28'), 'Sick');
  assert.deepStrictEqual(W.today(s, at(28, 10), { unwell: true }), { done: true, text: 'rest day (sick)' });
  assert.ok(/Rest until you’re better/.test(W.coach(s, at(28, 10), { unwell: true })));
  // check-in edited to fine (unwell: false): rest day stays done, no longer called a sick day
  assert.deepStrictEqual(W.today(s, at(28, 10), { unwell: false }), { done: true, text: 'rest day' });
  assert.ok(/Rest day logged/.test(W.coach(s, at(28, 10), { unwell: false })) && !/better/i.test(W.coach(s, at(28, 10), { unwell: false })));
  const v = W.validate(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(v.rest['2026-11-28'].fromCheckin, true, 'fromCheckin preserved on Sick rest');
  // manual Sick rest picked directly on Move (without fromCheckin) still says sick even when unwell is false
  const m = W.defaults();
  W.logRest(m, '2026-11-28', 'Sick', at(28, 9));
  assert.deepStrictEqual(W.today(m, at(28, 10), { unwell: false }), { done: true, text: 'rest day (sick)' });
  assert.ok(/Rest until you’re better/.test(W.coach(m, at(28, 10), { unwell: false })));
});
t('453: 730-day compacted archive preserves archived-only exercise bestSet, weekStats, and validate round-trip', () => {
  const s = W.defaults();
  // Day 0: Day B exercise ("Pike Pushups", index 1 on Day B) logged only once > 180 days ago
  const d0 = new Date(2026, 10, 18, 9, 0);
  W.logSet(s, 'B', 1, 14, null, d0);
  W.endSession(s, new Date(2026, 10, 18, 9, 30));
  // 730 days of Day A sessions every 2 days (never Pike Pushups again)
  for (let d = 2; d < 730; d += 2) {
    const t0 = new Date(2026, 10, 18 + d, 9, 0);
    W.logSet(s, 'A', 0, 12 + (d % 4), d === 10 ? 25 : 15, t0);
    W.endSession(s, new Date(2026, 10, 18 + d, 9, 30));
  }
  const end = new Date(2026, 10, 18 + 729, 12, 0);
  assert.strictEqual(W.performances(s, 'Pike Pushups').length, 0, 'Pike Pushups has no uncompacted sessions left');
  assert.deepStrictEqual(W.bestSet(s, 'Pike Pushups'), { val: 14, w: null, date: '2026-11-18' }, 'archived-only PR kept');
  assert.deepStrictEqual(W.bestSet(s, 'Bulgarian Split Squats'), { val: 14, w: 25, date: '2026-11-28' }, 'archived heavier PR beats recent lighter sets');
  const wsBefore = W.weekStats(s, end);
  const v = W.validate(JSON.parse(JSON.stringify(s)));
  assert.deepStrictEqual(W.weekStats(v, end), wsBefore, 'weekStats identical after validate');
  assert.deepStrictEqual(W.bestSet(v, 'Pike Pushups'), W.bestSet(s, 'Pike Pushups'));
  assert.deepStrictEqual(W.bestSet(v, 'Bulgarian Split Squats'), W.bestSet(s, 'Bulgarian Split Squats'));
});
t('892: the 15-minute version: one round of each superset, offered over the holidays and from 8 pm, kept through validate, and advice builds on full workouts', () => {
  const D = (m, d, h) => new Date(2026, m - 1, d, h || 12, 0);
  // offered 23 Dec - 2 Jan and from 8 pm
  assert.strictEqual(W.offerQuick(D(12, 22, 12)), false); assert.strictEqual(W.offerQuick(D(12, 23, 9)), true); assert.strictEqual(W.offerQuick(D(12, 31, 9)), true);
  assert.strictEqual(W.offerQuick(new Date(2027, 0, 2, 9)), true); assert.strictEqual(W.offerQuick(new Date(2027, 0, 3, 9)), false);
  assert.strictEqual(W.offerQuick(D(12, 10, 19)), false); assert.strictEqual(W.offerQuick(D(12, 10, 20)), true);
  // same moves, one set each; the program itself is untouched
  const q = W.items('A', true);
  assert.deepStrictEqual(q.map((x) => x.ex), W.PROGRAM.A.items.map((x) => x.ex));
  assert.ok(q.every((x) => x.sets === 1)); assert.strictEqual(W.PROGRAM.A.items[0].sets, 3);
  // rest: partner, then straight on to the next superset (no second round)
  assert.strictEqual(W.restInfo('A', 0, 1, true).next, 1);
  const r1 = W.restInfo('A', 1, 1, true); assert.strictEqual(r1.next, 2); assert.strictEqual(r1.set, 1); assert.match(r1.label, /One-Arm Rows/);
  assert.strictEqual(W.restInfo('A', 1, 1, false).next, 0, 'the full day goes round again');
  // picked before starting: the session started today is the short one; tomorrow's isn't
  const s = W.defaults(), now = D(12, 24, 18);
  W.setQuick(s, true, now); assert.strictEqual(W.isQuick(s, now), true);
  const r = W.logSet(s, 'A', 0, 14, 15, now);
  assert.strictEqual(s.sessions[0].quick, true); assert.strictEqual(r.rest.next, 1);
  const r2 = W.logSet(s, 'A', 1, 12, null, new Date(now.getTime() + 60e3));
  assert.strictEqual(r2.rest.next, 2, 'after Pushups: on to superset B');
  W.endSession(s, new Date(now.getTime() + 15 * 60e3));
  assert.strictEqual(W.isQuick(s, D(12, 25, 18)), false, 'a new day starts full again');
  // counts as a workout
  assert.strictEqual(W.weekStats(s, now).thisWeek, 1, 'counts as this week\'s workout'); assert.strictEqual(W.lastDoneAt(s) > 0, true);
  // kept through validate (backup / restore)
  const v = W.validate(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(v.sessions[0].quick, true); assert.strictEqual(v.quickDay, '2026-12-24');
  assert.strictEqual(W.validate({ sessions: [], quickDay: 'x' }).quickDay, undefined);
  // advice: a full workout's sets win over a later 15-minute one; with only short ones, those are used
  const full = { id: 'f1', date: '2026-12-20', day: 'A', start: D(12, 20, 17).toISOString(), end: D(12, 20, 18).toISOString(), sets: [11, 10, 9].map((val, k) => ({ i: 0, ex: 'Bulgarian Split Squats', n: k + 1, val, w: 15, at: D(12, 20, 17).toISOString() })) };
  const st = W.defaults(); st.sessions = [full, s.sessions[0]];
  assert.deepStrictEqual(W.last(st, 'Bulgarian Split Squats').sets, [11, 10, 9]);
  assert.deepStrictEqual(W.last(s, 'Bulgarian Split Squats').sets, [14], 'only the short one: it is used');
  // switching back mid-workout: the open session becomes full
  const s2 = W.defaults(); W.setQuick(s2, true, now); W.logSet(s2, 'B', 0, 10, null, now);
  W.setQuick(s2, false, now); assert.strictEqual(s2.sessions[0].quick, undefined); assert.strictEqual(s2.quickDay, undefined);
  assert.strictEqual(W.logSet(s2, 'B', 1, 8, null, now).rest.next, 0, 'full again: round 2');
});
// ---- 900: a workout finished without logging the rest, added the next day ----
const half = (st, d) => { // Superset A of day B, 21:16-21:34
  let m = 16;
  for (let k = 0; k < 3; k++) { W.logSet(st, 'B', 0, 12 - k, 15, at(d, 21, m)); W.logSet(st, 'B', 1, 11, null, at(d, 21, m + 2)); m += 8; }
};
const pastNow = at(23, 10, 49); // the next morning's 10:49, on the 23rd (WL.logNow)
t('900: a workout that stops part way is offered the next days, not once finished, replaced or a week old', () => {
  const st = W.defaults(); half(st, 23);
  assert.strictEqual(W.leftOpen(st, at(23, 21, 40)), null, 'still doing it');
  assert.strictEqual(W.leftOpen(st, at(24, 1)), null, 'past midnight it is still open');
  const lo = W.leftOpen(st, at(24, 10, 49));
  assert.deepStrictEqual([lo.session.date, lo.done, lo.total], ['2026-11-23', 6, 13]);
  assert.ok(W.leftOpen(st, at(30, 9)), '7 days back'); assert.strictEqual(W.leftOpen(st, new Date(2026, 11, 1, 9)), null, '8 days back');
  const a = W.validate(JSON.parse(JSON.stringify(st))); W.closeAsIs(a, a.sessions[0].id);
  assert.strictEqual(W.leftOpen(W.validate(JSON.parse(JSON.stringify(a))), at(24, 10)), null, "that's all I did");
  const b = W.validate(JSON.parse(JSON.stringify(st))); W.endSession(b, at(23, 21, 50));
  assert.strictEqual(W.leftOpen(b, at(24, 10)), null, 'he pressed Finish');
  const c = W.validate(JSON.parse(JSON.stringify(st))); W.logSet(c, 'C', 0, 10, 15, at(24, 18));
  assert.strictEqual(W.leftOpen(c, at(24, 18, 5)), null); assert.strictEqual(W.leftOpen(c, at(25, 9)).session.date, '2026-11-24', 'only the latest workout');
});
t('900: sets added for an earlier day come after its last set, never at a time already used or removed', () => {
  const st = W.defaults(); half(st, 23);
  const lastAt = Date.parse(st.sessions[0].sets[5].at);
  W.logSet(st, 'B', 2, 13, 15, pastNow, W.stampAt(st, pastNow));
  const x = st.sessions[0].sets[6]; assert.strictEqual(st.sessions.length, 1);
  assert.strictEqual(Date.parse(x.at), lastAt + 60e3);
  W.undoSet(st, pastNow); W.logSet(st, 'B', 2, 14, 15, pastNow, W.stampAt(st, pastNow));
  assert.notStrictEqual(st.sessions[0].sets[6].at, st.sessions[0].removed[0].at, 'the PC drops a removed time');
  W.endSession(st, pastNow, W.stampAt(st, pastNow));
  const s = st.sessions[0]; assert.ok(Date.parse(s.end) > Date.parse(s.sets[6].at) && W.activeTime(s).secs < 1800, 'ends after it started, no 13-hour gap');
  assert.strictEqual(W.stampAt(W.defaults(), pastNow), pastNow, 'nothing logged that day: that day at this time');
});
t('900: fill in the rest like last time (round by round, no walk), and Undo', () => {
  const st = W.defaults(); st.equipment = 'adjustable';
  [[2, 13, 15], [3, 8, 10], [2, 12, 15], [3, 6, 10], [3, 5, 10], [4, 8, null], [4, 3, null]].forEach(([i, v, w], k) => W.logSet(st, 'B', i, v, w, at(13, 18, k)));
  W.endSession(st, at(13, 19)); half(st, 23);
  const added = W.fillRest(st, 'B', pastNow), s = st.sessions[1];
  assert.deepStrictEqual(added.map((x) => [x.i, x.n, x.val, x.w]), [[2, 1, 13, 15], [3, 1, 8, 10], [2, 2, 12, 15], [3, 2, 6, 10], [3, 3, 5, 10], [4, 1, 8, null], [4, 2, 3, null]]);
  assert.strictEqual(s.sets.length, 13); assert.strictEqual(new Set(s.sets.map((x) => x.at)).size, 13);
  assert.deepStrictEqual(W.progressOf(s), { done: 13, total: 13 });
  assert.strictEqual(W.fillRest(st, 'B', pastNow).length, 0, 'nothing left');
  W.unfill(st, added); assert.strictEqual(s.sets.length, 6); assert.strictEqual(s.removed.length, 7);
  // never done before: the bottom of the range; a set he logged himself is repeated for that move
  const f = W.defaults(); W.logSet(f, 'A', 0, 9, 20, at(23, 8)); const fa = W.fillRest(f, 'A', pastNow);
  assert.strictEqual(fa.length, 13); assert.deepStrictEqual(fa.filter((x) => x.i === 0).map((x) => [x.val, x.w]), [[9, 20], [9, 20]]);
  assert.strictEqual(fa.filter((x) => x.i === 1)[0].val, 8); assert.ok(!fa.some((x) => x.ex === 'Walk'));
});
t('900: an earlier day never changes the current weight, and "last time" is not a later workout', () => {
  const st = W.defaults(); W.logSet(st, 'B', 0, 10, 20, at(25, 18)); W.endSession(st, at(25, 19));
  W.logSet(st, 'B', 0, 10, 12, at(23, 18), W.stampAt(st, at(23, 18)));
  assert.strictEqual(st.weights['Single Leg RDL'], 20, 'a later workout has it at 20');
  W.editSet(st, 0, 0, 10, 14, at(23, 18)); assert.strictEqual(st.weights['Single Leg RDL'], 20);
  assert.strictEqual(W.last(st, 'Single Leg RDL', st.sessions[0].id, '2026-11-23'), null);
  assert.strictEqual(W.last(st, 'Single Leg RDL').w, 20);
  W.logSet(st, 'B', 0, 10, 25, at(26, 18)); assert.strictEqual(st.weights['Single Leg RDL'], 25);
});
t('903: a second workout added for an earlier day comes after the first, in one piece', () => {
  for (const [h, m] of [[8, 0], [22, 0]]) {
    const st = W.defaults(), now = at(23, h, m); half(st, 23); W.endSession(st, at(23, 21, 50)); // 21:16-21:34
    W.logSet(st, 'C', 0, 10, 15, now, W.stampAt(st, now)); W.logSet(st, 'C', 1, 10, null, now, W.stampAt(st, now)); W.endSession(st, now, W.stampAt(st, now));
    const [a, b] = st.sessions; assert.deepStrictEqual([a.day, b.day], ['B', 'C'], h + ':00');
    assert.ok(b.start === b.sets[0].at && Date.parse(b.end) > Date.parse(b.sets[1].at), 'start, sets, end in order');
    assert.strictEqual(W.finishedToday(st, now).day, 'C'); assert.strictEqual(W.nextDay(st, at(24, 8)), 'A');
  }
});
t('903: opened again: the next end is always later than the one the PC has; left without Finish it is finished as it is', () => {
  const st = W.defaults(); half(st, 23); W.endSession(st, at(23, 22, 30)); const s = st.sessions[0], was = s.end;
  W.reopen(st, s.id); assert.strictEqual(W.validate(JSON.parse(JSON.stringify(st))).sessions[0].ended, was, 'kept in storage and backups');
  W.logSet(st, 'B', 2, 12, 15, pastNow, W.stampAt(st, pastNow)); W.endSession(st, pastNow, W.stampAt(st, pastNow));
  assert.ok(s.end > was && !('ended' in s), s.end + ' after ' + was);
  const e2 = s.end; W.reopen(st, s.id); // then Back to today
  assert.strictEqual(W.leftOpen(st, at(24, 11)), null, 'no "did you do the rest?" for one he had finished');
  assert.strictEqual(W.closeLeft(st, at(23, 23)), false, 'not on its own day'); assert.strictEqual(W.closeLeft(st, at(24, 11)), true);
  assert.ok(s.end > e2 && W.recentFinished(st, 3).length === 1); assert.strictEqual(W.leftOpen(st, at(24, 11)), null);
  assert.strictEqual(W.closeLeft(st, at(24, 11)), false);
  // one never finished (closed at its last set): looked at and left, it is still asked about
  const u = W.defaults(); half(u, 23); u.sessions[0].end = u.sessions[0].sets[5].at; W.reopen(u, u.sessions[0].id);
  assert.ok(!u.sessions[0].ended && W.leftOpen(u, at(24, 11)));
});
t('903: filled in with last time\'s weight, not a later one; stamps stay on the day near midnight', () => {
  const st = W.defaults(), rows = (d, v, w) => { for (let k = 0; k < 3; k++) W.logSet(st, 'A', 2, v, w, at(d, 18, k)); W.endSession(st, at(d, 19)); };
  rows(18, 12, 10); rows(25, 10, 20);
  const f = W.fillRest(st, 'A', at(22, 10)).filter((x) => x.i === 2);
  assert.deepStrictEqual(f.map((x) => [x.val, x.w]), [[12, 10], [12, 10], [12, 10]]);
  assert.strictEqual(W.bestSet(st, 'One-Arm Rows').val, 10, 'no record he never lifted'); assert.strictEqual(st.weights['One-Arm Rows'], 20);
  const l = W.defaults(); W.fillRest(l, 'C', at(23, 23, 52)); W.endSession(l, at(23, 23, 52), W.stampAt(l, at(23, 23, 52)));
  const s = l.sessions[0]; assert.strictEqual(s.sets.length, 15); assert.strictEqual(new Set(s.sets.map((x) => x.at)).size, 15);
  assert.ok(s.sets.every((x) => W.iso(new Date(x.at)) === '2026-11-23') && W.iso(new Date(s.end)) === '2026-11-23' && s.end > s.sets[14].at, s.end);
});
t('bench, plates, and per-variation tracking', () => {
  // Bench flag + display-only labels keep canonical state.next intact
  const s = W.defaults(); s.bench = false;
  assert.strictEqual(W.validate(JSON.parse(JSON.stringify(s))).bench, false, 'No bench is kept');
  assert.ok(/chair/.test(W.cueFor(s, 'One-Arm Rows')));
  assert.ok(/floor/.test(W.cueFor(s, 'Dumbbell Pullovers')));
  W.setHard(s, 'Pushups', 2);
  assert.strictEqual(W.doingText(s, 'Pushups'), 'feet on a chair + close-grip (diamond) pushups');
  delete s.bench; // on unless he says no (904: he has one)
  assert.strictEqual(W.hasBench(W.validate(JSON.parse(JSON.stringify(s)))), true);
  assert.strictEqual(W.validate({ sessions: [], bench: 'yes' }).bench, undefined);
  assert.ok(/your bench/.test(W.cueFor(s, 'One-Arm Rows')));
  assert.ok(/your bench/.test(W.cueFor(s, 'Dumbbell Pullovers')));
  assert.strictEqual(W.doingLabel(s, 'Pushups'), 'feet on your bench + close-grip (diamond) pushups');
  assert.strictEqual(W.stepLabel(s, 'chest supported on an inclined chair back'), 'chest supported on an inclined bench');
  assert.strictEqual(W.doingText(s, 'Pushups'), 'feet on a chair + close-grip (diamond) pushups');

  // his plates: only weights that pairs of 1.5 and 2.5 kg make
  s.equipment = 'adjustable'; s.unit = 'kg';
  const row = W.PROGRAM.A.items[2];
  assert.strictEqual(W.nextWeight(s, row, { sets: [20, 20, 20], w: W.toLb(s, 5) }), 6);
  assert.strictEqual(W.nextWeight(s, row, { sets: [20, 20, 20], w: W.toLb(s, 8) }), 10);
  assert.strictEqual(W.lighterWeight(s, row, { sets: [8, 8, 8], w: W.toLb(s, 8) }), 6);
  assert.strictEqual(W.lighterWeight(s, row, { sets: [8, 8, 8], w: W.toLb(s, 3) }), null, 'nothing lighter than one pair of 1.5');
  assert.deepStrictEqual(W.PLATE_LOADS.slice(0, 8), [3, 5, 6, 8, 10, 11, 13, 16]);
  W.PLATE_LOADS.forEach((kg) => assert.ok(W.platesText(kg), kg + ' kg can be made'));
  assert.ok(W.PLATE_LOADS.every((x, i, a) => !i || x > a[i - 1]) && W.plateLoad(32, 1) === null, 'rising, and nothing past the heaviest');
  assert.strictEqual(W.platesText(8), '2×2.5 + 2×1.5'); assert.strictEqual(W.platesText(7), '');
  assert.ok(/go up to 10 kg \(4×2\.5\)/.test(W.advice(s, row, { sets: [20, 20, 20], w: W.toLb(s, 8) })));

  // Per-variation set.mod logging, editing, validation, archiving, filtering, and advice
  const v = W.defaults();
  W.logSet(v, 'A', 1, 20, null, at(10, 18)); W.endSession(v, at(10, 19));
  assert.strictEqual(v.sessions[0].sets[0].mod, '', 'a standard set says so (missing = not known)');
  assert.strictEqual(W.validate(JSON.parse(JSON.stringify(v))).sessions[0].sets[0].mod, '');
  W.setHard(v, 'Pushups', 1);
  W.logSet(v, 'C', 1, 15, null, at(14, 18)); W.endSession(v, at(14, 19));
  assert.strictEqual(v.sessions[1].sets[0].mod, 'feet on a chair');
  W.setHard(v, 'Pushups', 2);
  W.logSet(v, 'A', 1, 6, null, at(18, 18)); W.endSession(v, at(18, 19));
  const lastMod = 'feet on a chair + close-grip (diamond) pushups';
  assert.strictEqual(v.sessions[2].sets[0].mod, lastMod);
  assert.deepStrictEqual(W.variations(v, 'Pushups'), ['', 'feet on a chair', lastMod]);
  assert.strictEqual(W.bestSet(v, 'Pushups').val, 20);
  assert.strictEqual(W.bestSet(v, 'Pushups', '').val, 20);
  assert.strictEqual(W.bestSet(v, 'Pushups', 'feet on a chair').val, 15);
  assert.strictEqual(W.bestSet(v, 'Pushups', lastMod).val, 6);
  assert.strictEqual(W.exerciseSeries(v, 'Pushups', lastMod).length, 1);
  assert.strictEqual(W.exerciseSeries(v, 'Pushups', lastMod)[0].mod, lastMod);
  // Advice shows recorded variation and warns on switch instead of saying "Ready for harder"
  const lpStep1 = W.performances(v, 'Pushups')[1];
  const advSwitch = W.advice(v, W.PROGRAM.A.items[1], lpStep1);
  assert.ok(/\(feet on your bench\)/.test(advSwitch) && /Now doing feet on your bench \+ close-grip/.test(advSwitch), advSwitch);
  // editPastSet updates and clears mod
  W.editPastSet(v, v.sessions[2].id, 0, 7, undefined, at(18, 20), 'feet on a chair');
  assert.strictEqual(v.sessions[2].sets[0].mod, 'feet on a chair');
  W.editPastSet(v, v.sessions[2].id, 0, 7, undefined, at(18, 21), '');
  assert.strictEqual(v.sessions[2].sets[0].mod, '');
  // validate keeps mod on sets and archive bests
  W.editPastSet(v, v.sessions[2].id, 0, 7, undefined, at(18, 22), lastMod);
  const vs = W.validate(JSON.parse(JSON.stringify(v)));
  assert.strictEqual(vs.sessions[2].sets[0].mod, lastMod);
  W.compact(vs, '2027-08-01');
  assert.strictEqual(vs.archive.bests.Pushups.val, 20);
  assert.strictEqual(vs.archive.bests.Pushups.mod, undefined);
  const vsModOnly = W.defaults();
  W.setHard(vsModOnly, 'Pushups', 1);
  W.logSet(vsModOnly, 'A', 1, 12, null, at(10, 18)); W.endSession(vsModOnly, at(10, 19));
  W.compact(vsModOnly, '2027-08-01');
  assert.strictEqual(W.validate(JSON.parse(JSON.stringify(vsModOnly))).archive.bests.Pushups.mod, 'feet on a chair');
});
t('904: a variation he just switched to: no step up, numbers from the same variation, the plan agrees', () => {
  const s = W.defaults(); s.equipment = 'adjustable';
  const it = W.PROGRAM.A.items[1], log = (d, v) => { for (let k = 0; k < 3; k++) W.logSet(s, 'A', 1, v, null, new Date(2026, 11, d, 18, k)); W.endSession(s, new Date(2026, 11, d, 19)); };
  log(10, 20);
  let lp = W.last(s, 'Pushups');
  assert.ok(/Ready for harder: feet on your bench/.test(W.advice(s, it, lp)));
  assert.strictEqual(W.adviceKinds(s).find((x) => x.ex === 'Pushups').to, 'feet on your bench');
  W.setHard(s, 'Pushups', 1); // he does what it says: the next step isn't offered on the strength of the old one
  assert.ok(/20\/20\/20 \(standard\)\. Now doing feet on your bench: start at the bottom/.test(W.advice(s, it, lp)), W.advice(s, it, lp));
  assert.deepStrictEqual(W.adviceKinds(s).find((x) => x.ex === 'Pushups'), { ex: 'Pushups', kind: 'new', last: '20/20/20', to: 'feet on your bench' });
  assert.strictEqual(W.suggest(s, it, [], lp, false).val, 8, 'the bottom of the range, not 20');
  log(12, 11); W.setHard(s, 'Pushups', 0); lp = W.last(s, 'Pushups');
  assert.ok(/Now doing the standard version: last time that was 20\/20\/20 \(2026-12-10\)/.test(W.advice(s, it, lp)), W.advice(s, it, lp));
  assert.strictEqual(W.suggest(s, it, [], lp, false).val, 20);
  // below the range on the second step: the step under it by name
  W.setHard(s, 'Pushups', 2); log(14, 5); lp = W.last(s, 'Pushups');
  assert.ok(/go back to feet on your bench for now/.test(W.advice(s, it, lp)), W.advice(s, it, lp));
  // a weighted move switched to a harder variation keeps its weight
  const sq = W.PROGRAM.A.items[0];
  for (let k = 0; k < 3; k++) W.logSet(s, 'A', 0, 15, 20, new Date(2026, 11, 16, 18, k));
  W.endSession(s, new Date(2026, 11, 16, 19)); lp = W.last(s, sq.ex);
  assert.strictEqual(W.nextWeight(s, sq, lp), 25);
  W.setHard(s, sq.ex, 1); assert.strictEqual(W.nextWeight(s, sq, lp), null);
  assert.strictEqual(W.suggest(s, sq, [], lp, false).w, 20);
});

t('904: workouts from before the variation was kept: a guess from the drops, saved in one go', () => {
  const s = W.defaults(); s.equipment = 'adjustable';
  const ses = (d, ex, vals, w) => ({ id: 's' + d + ex[0], date: '2026-12-' + String(d).padStart(2, '0'), day: 'A', start: new Date(2026, 11, d, 17).toISOString(), end: new Date(2026, 11, d, 18).toISOString(), sets: vals.map((v, k) => ({ i: 1, ex, n: k + 1, val: v, w: w || null, at: new Date(2026, 11, d, 17, k).toISOString() })) });
  s.sessions = [ses(1, 'Pushups', [19, 19, 19]), ses(3, 'Pushups', [20, 20, 20]), ses(5, 'Pushups', [10, 10, 10]), ses(7, 'Pushups', [15, 14, 13]), ses(9, 'Pushups', [20, 20, 20]), ses(11, 'Pushups', [5, 5, 5])];
  assert.deepStrictEqual(W.untagged(s, 'Pushups'), [], 'standard now: nothing to ask');
  W.setHard(s, 'Pushups', 2);
  const one = 'feet on a chair', two = one + ' + close-grip (diamond) pushups', g = W.untagged(s, 'Pushups');
  assert.deepStrictEqual(g.map((x) => x.mod), ['', '', one, one, one, two]);
  const mods = {}; g.forEach((x) => { mods[x.id] = x.mod; });
  assert.strictEqual(W.tagPast(s, 'Pushups', mods, new Date(2026, 11, 12)), 18);
  assert.ok(!s.sessions[0].sets[0].edited && s.sessions[5].sets[0].edited, 'only a changed one is sent to the PC again');
  assert.deepStrictEqual(W.untagged(s, 'Pushups'), []);
  assert.deepStrictEqual(W.variations(s, 'Pushups'), ['', one, two]);
  assert.deepStrictEqual(W.validate(JSON.parse(JSON.stringify(s))).sessions, s.sessions, 'kept through a restart');
  // fewer reps because the weight went up isn't a harder version
  const b = W.defaults(); b.sessions = [ses(1, 'Bulgarian Split Squats', [18, 18], 10), ses(3, 'Bulgarian Split Squats', [9, 9], 15), ses(5, 'Bulgarian Split Squats', [12, 12], 15)];
  W.setHard(b, 'Bulgarian Split Squats', 1);
  assert.deepStrictEqual(W.untagged(b, 'Bulgarian Split Squats').map((x) => x.mod), ['', '', ''], 'no drop at the same weight: he picks');
  // "hold a dumbbell": by the weight he logged
  const g2 = W.defaults(); g2.sessions = [ses(1, 'Single Leg Glute Bridge', [14, 20]), ses(3, 'Single Leg Glute Bridge', [20, 20]), ses(5, 'Single Leg Glute Bridge', [10, 10], 17.637)];
  W.setHard(g2, 'Single Leg Glute Bridge', 1);
  assert.deepStrictEqual(W.untagged(g2, 'Single Leg Glute Bridge').map((x) => x.mod), ['', '', 'hold a dumbbell across your hips']);
});
t('904 review: earlier days keep that time\'s variation; a mixed workout is split; unknown stays unknown; bests per variation archived', () => {
  const one = 'feet on a chair', two = one + ' + close-grip (diamond) pushups', it = W.PROGRAM.A.items[1];
  const D = (d, h, m) => new Date(2026, 11, d, h, m || 0);
  // 3: today he does diamond; the workout before the earlier day was feet up
  const s = W.defaults(); W.setHard(s, 'Pushups', 1);
  [15, 14, 13].forEach((v, k) => W.logSet(s, 'A', 1, v, null, D(10, 18, k))); W.endSession(s, D(10, 19));
  W.setHard(s, 'Pushups', 2);
  const added = W.fillRest(s, 'A', D(13, 18)).filter((x) => x.ex === 'Pushups');
  assert.deepStrictEqual(added.map((x) => [x.val, x.mod]), [[15, one], [14, one], [13, one]]);
  assert.strictEqual(W.bestSet(s, 'Pushups', two), null, 'no diamond best made up');
  const u = W.defaults(); u.sessions = [{ id: 'o', date: '2026-12-10', day: 'A', start: D(10, 17).toISOString(), end: D(10, 18).toISOString(), sets: [{ i: 1, ex: 'Pushups', n: 1, val: 20, w: null, at: D(10, 17).toISOString() }, { i: 1, ex: 'Pushups', n: 2, val: 19, w: null, at: D(10, 17, 1).toISOString() }] }];
  W.setHard(u, 'Pushups', 2);
  assert.ok(W.fillRest(u, 'A', D(13, 18)).filter((x) => x.ex === 'Pushups').every((x) => !('mod' in x)), 'not known stays not known');
  // 4: one new set on an old workout doesn't label the rest
  u.sessions = u.sessions.slice(0, 1); u.sessions[0].sets.push({ i: 1, ex: 'Pushups', n: 3, val: 18, w: null, at: D(10, 17, 2).toISOString(), mod: two });
  assert.strictEqual(W.last(u, 'Pushups').known, undefined); assert.strictEqual(W.untagged(u, 'Pushups').length, 1);
  // 6: switched part way: two entries, and the next set starts from the new variation
  const m = W.defaults();
  [20, 19].forEach((v, k) => W.logSet(m, 'A', 1, v, null, D(10, 18, k)));
  W.setHard(m, 'Pushups', 2);
  assert.strictEqual(W.suggest(m, it, m.sessions[0].sets, null, false).val, 8);
  W.logSet(m, 'A', 1, 6, null, D(10, 18, 5)); W.endSession(m, D(10, 19));
  assert.deepStrictEqual(W.performances(m, 'Pushups').map((p) => [p.sets, p.mod]), [[[20, 19], undefined], [[6], two]]);
  assert.strictEqual(W.exerciseSeries(m, 'Pushups', two)[0].bestVal, 6);
  assert.strictEqual(W.suggest(m, it, [], W.last(m, 'Pushups'), false).val, 6);
  // 7: only a 15-minute workout with the new variation so far: its numbers, not "start at the bottom"
  const q = W.defaults();
  [20, 20, 20].forEach((v, k) => W.logSet(q, 'A', 1, v, null, D(10, 18, k))); W.endSession(q, D(10, 19));
  W.setHard(q, 'Pushups', 1); W.setQuick(q, true, D(12, 18)); W.logSet(q, 'A', 1, 14, null, D(12, 18)); W.endSession(q, D(12, 19));
  assert.strictEqual(q.sessions[1].quick, true);
  assert.strictEqual(W.suggest(q, it, [], W.last(q, 'Pushups'), false).val, 14);
  assert.ok(/last time that was 14 \(2026-12-12\)/.test(W.advice(q, it, W.last(q, 'Pushups'))));
  // 8: back to a variation: its own weight, and no dumbbell where it had none
  const w = W.defaults(); w.equipment = 'adjustable'; const rdl = W.PROGRAM.B.items[0];
  W.logSet(w, 'B', 0, 12, 20, D(10, 18)); W.endSession(w, D(10, 19));
  W.setHard(w, rdl.ex, 1); W.logSet(w, 'B', 0, 9, 10, D(12, 18)); W.endSession(w, D(12, 19));
  W.setHard(w, rdl.ex, 0);
  assert.deepStrictEqual(W.suggest(w, rdl, [], W.last(w, rdl.ex), false), { val: 12, w: 20 });
  const bug = W.PROGRAM.B.items[4]; W.setHard(w, bug.ex, 1); W.logSet(w, 'B', 4, 9, 10, D(14, 18)); W.endSession(w, D(14, 19)); W.setHard(w, bug.ex, 0);
  assert.strictEqual(W.suggest(w, bug, [], W.last(w, bug.ex), false).w, null);
  // 1 + 9: archived: the best of each variation is kept; nothing offered to draw that has no workouts left
  const a = W.defaults(); W.logSet(a, 'A', 1, 30, null, D(1, 18)); W.endSession(a, D(1, 19));
  W.setHard(a, 'Pushups', 2); W.logSet(a, 'A', 1, 15, null, D(3, 18)); W.endSession(a, D(3, 19));
  W.compact(a, '2027-08-01'); assert.strictEqual(a.sessions.length, 0);
  W.logSet(a, 'A', 1, 9, null, new Date(2027, 7, 1, 18)); W.endSession(a, new Date(2027, 7, 1, 19));
  const r = W.validate(JSON.parse(JSON.stringify(a)));
  assert.deepStrictEqual(W.variations(r, 'Pushups'), [two]);
  assert.strictEqual(W.bestSet(r, 'Pushups', two).val, 15); assert.strictEqual(W.bestSet(r, 'Pushups', '').val, 30); assert.strictEqual(W.bestSet(r, 'Pushups').val, 30);
});
t('905: with a bench, Day C can have the bench press: his choice, its own history, a sensible first weight', () => {
  const s = W.defaults(), D = (d, h, m) => new Date(2026, 11, d, h, m || 0); s.equipment = 'adjustable'; s.unit = 'kg';
  s.weights['Overhead Press'] = W.toLb(s, 8); s.weights.Pushups = undefined;
  const exs = (day, ses) => W.items(day, false, s, ses).map((x) => x.ex);
  assert.ok(W.offerPress(s, 'C', null) && !W.offerPress(s, 'A', null) && !W.offerPress(s, 'C', { sets: [] }));
  assert.strictEqual(exs('C')[1], 'Pushups', 'off until he picks it');
  s.benchPress = true;
  assert.ok(!W.offerPress(s, 'C', null));
  assert.strictEqual(exs('C')[1], 'Dumbbell Bench Press'); assert.strictEqual(exs('A')[1], 'Pushups'); assert.strictEqual(exs('B')[1], 'Pike Pushups');
  const q = W.items('C', true, s)[1]; assert.deepStrictEqual([q.ex, q.sets, q.group], ['Dumbbell Bench Press', 1, 'A']);
  assert.strictEqual(W.PROGRAM.C.items[1].ex, 'Pushups', 'the plan itself is not changed');
  const it = W.items('C', false, s)[1];
  assert.deepStrictEqual(W.suggest(s, it, [], null, false), { val: 8, w: W.toLb(s, 8) }, 'starts at his overhead press weight');
  const r = W.logSet(s, 'C', 0, 12, 10, D(10, 18)); assert.strictEqual(r.rest.label, 'Next: Dumbbell Bench Press (set 1)');
  for (let k = 0; k < 3; k++) W.logSet(s, 'C', 1, 15, W.toLb(s, 8), D(10, 18, k + 1));
  // he changes his mind part way: that place keeps what he logged
  delete s.benchPress; assert.strictEqual(exs('C', s.sessions[0])[1], 'Dumbbell Bench Press'); assert.strictEqual(exs('C')[1], 'Pushups'); s.benchPress = true;
  W.endSession(s, D(10, 19));
  assert.ok(/go up to 10 kg/.test(W.advice(s, it, W.last(s, it.ex))));
  assert.strictEqual(W.adviceKinds(s).find((x) => x.ex === 'Dumbbell Bench Press').kind, 'up');
  assert.ok(W.adviceKinds(s).some((x) => x.ex === 'Pushups'), 'still on Day A');
  assert.strictEqual(W.weekVolume(s, D(10, 20)).thisWeek.push, 3);
  assert.deepStrictEqual(W.fillRest(s, 'C', D(13, 18)).filter((x) => x.i === 1).map((x) => x.ex), ['Dumbbell Bench Press', 'Dumbbell Bench Press', 'Dumbbell Bench Press']);
  const v = W.validate(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(v.benchPress, true); assert.strictEqual(v.sessions[0].sets[1].ex, 'Dumbbell Bench Press');
  // "No bench" (away from home): pushups again, his choice kept for later
  s.bench = false; assert.strictEqual(exs('C')[1], 'Pushups'); assert.ok(!W.offerPress(Object.assign(W.defaults(), { bench: false }), 'C', null));
  // an old session of Day C with pushups still reads as pushups
  assert.strictEqual(W.items('C', false, v, { sets: [{ i: 1, ex: 'Pushups' }] })[1].ex, 'Pushups');
  const no = W.defaults(); no.benchAsked = '2026-12-30'; assert.ok(!W.offerPress(W.validate(JSON.parse(JSON.stringify(no))), 'C', null));
});

t('908: resistance bands: the kind he has decides the moves; one band at a time, heavier when ready', () => {
  const s = W.defaults(), D = (d, h, m) => new Date(2027, 0, d, h, m || 0), ex = (day, ses) => W.items(day, false, s, ses).map((x) => x.ex);
  assert.ok(W.askBands(s)); assert.deepStrictEqual(W.bandSwaps(s), []); assert.strictEqual(ex('B')[3], 'Rear Delt Flys', 'nothing changes until he says which kind');
  s.bands = false; assert.ok(!W.askBands(s)); assert.strictEqual(ex('B')[3], 'Rear Delt Flys');
  s.bands = 'mini'; assert.strictEqual(ex('B')[3], 'Rear Delt Flys'); assert.strictEqual(ex('C')[4], 'Band Side Steps');
  for (const k of ['handles', 'loops']) { s.bands = k; assert.strictEqual(ex('B')[3], 'Band Pull-Aparts'); assert.strictEqual(ex('C')[2], 'Dumbbell Pullovers', 'pulldowns need a door anchor: off until he turns them on'); assert.strictEqual(ex('C')[4], 'Single Leg Glute Bridge'); }
  W.setBand(s, 'down', true); assert.strictEqual(ex('C')[2], 'Band Pulldowns'); W.setBand(s, 'down', false);
  assert.strictEqual(W.PROGRAM.B.items[3].ex, 'Rear Delt Flys', 'the plan itself is not changed');
  for (const d of W.ORDER) assert.deepStrictEqual(W.items(d, false, s).map((x) => x.sets), W.PROGRAM[d].items.map((x) => x.sets));
  const it = W.items('B', false, s)[3], log = (d, v) => { for (let k = 0; k < 3; k++) W.logSet(s, 'B', 3, v, null, D(d, 18, k)); W.endSession(s, D(d, 19)); };
  assert.ok(!W.last(s, it.ex)); log(4, 25);
  assert.strictEqual(s.sessions[0].sets[0].mod, ''); assert.strictEqual(s.sessions[0].sets[0].w, null);
  const adv = W.advice(s, it, W.last(s, it.ex));
  assert.ok(/Last: 25\/25\/25 \(band 1 of 5 \(lightest\)\)/.test(adv) && /Ready for harder: band 2 of 5\./.test(adv), adv);
  assert.deepStrictEqual(W.adviceKinds(s).filter((x) => x.ex === it.ex).map((x) => [x.kind, x.to]), [['up', 'band 2 of 5']]);
  W.setHard(s, it.ex, 2); assert.strictEqual(W.doingText(s, it.ex), 'band 3 of 5', 'bands do not add up');
  const sw = W.advice(s, it, W.last(s, it.ex)); assert.ok(/Now doing band 3 of 5: start at the bottom/.test(sw) && !/standard/.test(sw), sw);
  assert.strictEqual(W.suggest(s, it, [], W.last(s, it.ex), false).val, 12);
  log(6, 10);
  const low = W.advice(s, it, W.last(s, it.ex)); assert.ok(/go back to band 2 of 5 for now\./.test(low) && !/Setup/.test(low), low);
  assert.strictEqual(W.bestSet(s, it.ex).val, 10, 'best = the heaviest band, not the most reps on a light one'); assert.strictEqual(W.bestSet(s, it.ex, '').val, 25);
  W.setHard(s, it.ex, 0); log(8, 12); // back on the lightest: the record stays
  assert.strictEqual(W.bestSet(s, it.ex).mod, 'band 3 of 5'); assert.ok(/Now|Last: 12/.test(W.advice(s, it, W.last(s, it.ex))));
  assert.deepStrictEqual(W.variations(s, it.ex), ['', 'band 3 of 5']); assert.deepStrictEqual(W.untagged(s, it.ex), []);
  W.setHard(s, it.ex, 4); log(10, 25); assert.ok(/heaviest band: slow/.test(W.advice(s, it, W.last(s, it.ex))));
  assert.strictEqual(W.weekVolume(s, D(10, 20)).thisWeek.pull, 12);
  // he changes his mind part way: that place keeps what he logged; an old flys session still reads as flys
  W.logSet(s, 'B', 3, 12, null, D(12, 18)); s.bands = false; assert.strictEqual(W.items('B', false, s, s.sessions[s.sessions.length - 1])[3].ex, 'Band Pull-Aparts'); s.bands = 'loops';
  assert.strictEqual(W.items('B', false, s, { sets: [{ i: 3, ex: 'Rear Delt Flys' }] })[3].ex, 'Rear Delt Flys');
  const v = W.validate(JSON.parse(JSON.stringify(s))); assert.strictEqual(v.bands, 'loops'); assert.deepStrictEqual(v.bandMoves, { down: false }); assert.strictEqual(v.next[it.ex], 'band 5 of 5 (heaviest)');
  const bad = W.validate({ sessions: [], bands: 'rope', bandMoves: { pull: 'x', nope: true } }); assert.ok(!('bands' in bad) && !('bandMoves' in bad));
  assert.strictEqual(W.validate({ sessions: [], bands: false }).bands, false);
  // the steps of the other moves still add up
  const o = W.defaults(); W.setHard(o, 'Pushups', 2); assert.strictEqual(W.doingText(o, 'Pushups'), 'feet on a chair + close-grip (diamond) pushups');
});

t('910: a day before he had the bands (or picked the bench press) keeps the moves it had', () => {
  const s = W.defaults(), D = (d, h, m) => new Date(2026, 11, d, h, m || 0), at = (day, d, ses) => W.items(day, false, s, ses, d).map((x) => x.ex);
  for (let k = 0; k < 3; k++) W.logSet(s, 'B', 3, 18 - k, 10, D(20, 18, k)); W.endSession(s, D(20, 19));
  W.logSet(s, 'B', 0, 10, 10, D(28, 18)); s.sessions[1].end = s.sessions[1].sets[0].at;
  W.changeMoves(s, '2026-12-30', () => { s.bands = 'loops'; });
  assert.deepStrictEqual(s.swapSince, { pull: '2026-12-30' });
  assert.strictEqual(at('B', '2026-12-29')[3], 'Rear Delt Flys'); assert.strictEqual(at('B', '2026-12-30')[3], 'Band Pull-Aparts'); assert.strictEqual(at('B')[3], 'Band Pull-Aparts');
  W.reopen(s, s.sessions[1].id); const add = W.fillRest(s, 'B', D(28, 20)).filter((x) => x.i === 3);
  assert.deepStrictEqual(add.map((x) => [x.ex, x.val, x.w]), [['Rear Delt Flys', 18, 10], ['Rear Delt Flys', 17, 10], ['Rear Delt Flys', 16, 10]]);
  W.changeMoves(s, '2027-01-03', () => { W.setBand(s, 'down', true); s.benchPress = true; });
  assert.deepStrictEqual(s.swapSince, { press: '2027-01-03', pull: '2026-12-30', down: '2027-01-03' }, 'the first one keeps its date');
  assert.deepStrictEqual([at('C', '2027-01-02')[1], at('C', '2027-01-02')[2], at('C', '2027-01-03')[1], at('C', '2027-01-03')[2]], ['Pushups', 'Dumbbell Pullovers', 'Dumbbell Bench Press', 'Band Pulldowns']);
  const v = W.validate(JSON.parse(JSON.stringify(s))); assert.deepStrictEqual(v.swapSince, s.swapSince);
  assert.ok(!('swapSince' in W.validate({ sessions: [], swapSince: { pull: 'soon', x: '2027-01-01' } })));
  W.changeMoves(s, '2027-01-04', () => { s.bands = false; delete s.benchPress; }); assert.ok(!('swapSince' in s));
  const old = W.defaults(); old.benchPress = true; assert.strictEqual(W.items('C', false, old, null, '2026-12-01')[1].ex, 'Dumbbell Bench Press', 'picked before dates were kept: as it was');
});

t('907: allDays merges sessions, non-duplicate sheet rows, rest days, soreness, and archived dates newest first', () => {
  const s = W.defaults();
  const t = (d, h, m) => new Date(2026, 10, d, h || 18, m || 0).toISOString();
  s.sessions.push(
    { id: 'empty', date: '2026-11-28', day: 'A', start: t(28), end: t(28, 19), sets: [] },
    { id: 's1', date: '2026-11-25', day: 'A', start: t(25, 10), end: t(25, 11), sets: [{ i: 0, ex: 'Pushups', n: 1, val: 12, w: null, mod: 'feet up', at: t(25, 10, 1) }, { i: 0, ex: 'Pushups', n: 2, val: 10, w: null, mod: 'feet up + diamond', at: t(25, 10, 3) }] },
    { id: 's2', date: '2026-11-25', day: 'C', start: t(25, 17), end: null, quick: true, sets: [{ i: 0, ex: 'Split Squats', n: 1, val: 10, w: 15, at: t(25, 17, 1) }] },
    { id: 's3', date: '2026-11-10', day: 'B', start: t(10, 18), end: t(10, 19), sets: [{ i: 0, ex: 'Reverse Lunges', n: 1, val: 12, w: 10, at: t(10, 18, 1) }] }
  );
  s.history.push(
    { date: '2026-11-25', ex: 'Pushups', sets: [8, 8], w: null, from: 'sheet' }, // duplicate of app session
    { date: '2026-11-25', ex: 'Dead Bug', sets: [10, 0, 8], w: null, from: 'sheet' }, // distinct exercise on same day
    { date: '2026-10-01', ex: 'Split Squats', sets: [12, 12], w: 10, from: 'sheet' }
  );
  s.rest = { '2026-11-20': { why: 'Busy day', at: t(20, 12) }, '2026-11-25': { why: 'Tired', at: t(25, 8) } };
  s.sore = { '2026-11-25': { level: 'Mild', at: t(25, 9) } };
  s.archive = { days: ['2026-11-10', '2026-09-15'], bests: {} };
  const days = W.allDays(s);
  assert.deepStrictEqual(days.map((d) => d.date), ['2026-11-25', '2026-11-20', '2026-11-10', '2026-10-01', '2026-09-15'], 'empty session skipped; newest first');
  assert.deepStrictEqual(days[0].sessions.map((x) => x.id), ['s2', 's1'], 'same-day sessions sorted newest start first');
  assert.strictEqual(days[0].sessions[0].open, true);
  assert.strictEqual(days[0].sessions[0].quick, true);
  assert.strictEqual(days[0].sessions[1].groups[0].sets.length, 2);
  assert.deepStrictEqual(days[0].sheet, [{ ex: 'Dead Bug', sets: [10, 8], w: null }], 'duplicate Pushups dropped; zero filtered');
  assert.strictEqual(days[0].rest, 'Tired');
  assert.strictEqual(days[0].sore, 'Mild');
  assert.strictEqual(days[0].archived, false);
  assert.strictEqual(days[1].rest, 'Busy day');
  assert.strictEqual(days[2].archived, false, 'session overrides archive marker');
  assert.deepStrictEqual(days[3].sheet, [{ ex: 'Split Squats', sets: [12, 12], w: 10 }]);
  assert.strictEqual(days[4].archived, true);
  assert.deepStrictEqual(W.allDays(null), []);
});
console.log(n + ' workout unit tests passed');

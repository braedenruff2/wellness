/* tools/cloud-answer.cjs: a cloud run turns the phone's queued requests into the same prompts the PC link runs, then
   its answers into wellness-answers sheet rows that the phone reads back (pruning rows the phone already acked). */
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const T = require('../tools/cloud-answer.cjs');
const C = require('../app/www/lib/sync-core.js');

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'cloud-answer-'));
const now = new Date('2026-11-21T15:00:00Z');
const sync = {
  app: 'wellness', exported: now.toISOString(),
  stores: {
    'wl.me.v1': JSON.stringify({ feedback: [], skipped: {}, plan: null, checkins: {
      '2026-11-20': { at: '2026-11-20T16:12:01.040Z', sleep: '6–7 h', wakes: '2', energy: 'Low', mood: 'OK', day: 'Busy', note: 'Sore throat today' },
      '2026-11-21': { at: '2026-11-21T13:00:00.000Z', stillUnwell: 'Yes' }
    } }),
    'wl.calm.v1': JSON.stringify({ sessions: [{ id: 'body', date: '2026-11-19', at: '2026-11-20T01:02:57.519Z', mins: 8.4, before: 1, after: 1 }], settings: {} })
  },
  requests: [
    { id: 'r1', task: 'advice', input: { question: 'Tired lately' }, at: '2026-11-21T12:00:00Z' },
    { id: 'r2', task: 'tagalog-check', input: { task: 'Say: water', expected: 'tubig', answer: 'tubeg' }, at: '2026-11-21T12:01:00Z' },
    { id: 'r3', task: 'coach-scenario', input: { child: 'Test', age: 'about one year old' }, at: '2026-11-21T12:02:00Z' },
    { id: 'r4', task: 'no-such-task', input: {}, at: '2026-11-21T12:03:00Z' },
    { id: 'r0', task: 'advice', input: {}, at: '2026-11-20T12:00:00Z' }
  ],
  acked: ['r0', 'old-acked']
};
const file = path.join(work, 'wellness-sync.json');
fs.writeFileSync(file, JSON.stringify(sync));
let n = 0;
function test(name, fn) { fn(); n++; console.log('ok ' + name); }

test('prepare: one prompt per unacked request, same text as the PC link, summary from the synced data', () => {
  const l = T.prepare(file, work, now);
  assert.deepStrictEqual(l.map((x) => x.id), ['r1', 'r2', 'r3', 'r4']);
  const adv = fs.readFileSync(path.join(work, 'r1.prompt.md'), 'utf8');
  assert.ok(/Active on \d+ of \d+ days/.test(adv), adv.slice(0, 600));
  assert.ok(adv.includes('energy Low') && adv.includes('Tired lately'), 'the check-in and his question are in it');
  assert.ok(adv.includes('still unwell: Yes') && !adv.includes('stillUnwell'), 'multi-day stillUnwell surfaces cleanly in cloud prompts');
  const tl = fs.readFileSync(path.join(work, 'r2.prompt.md'), 'utf8');
  assert.ok(tl.includes('"tubeg"') && tl.includes('"tubig"'));
  assert.ok(!/\{\{[a-z]+\}\}/.test(tl + adv), 'every placeholder filled');
  assert.ok(fs.existsSync(path.join(work, 'r3.prompt.md')));
  const bad = l.find((x) => x.id === 'r4');
  assert.ok(bad.error && /unknown task/.test(bad.error) && !bad.prompt);
});

test('rows: answers become sheet rows the phone reads back; acked rows pruned, others kept, old rows blanked', () => {
  fs.writeFileSync(path.join(work, 'answers', 'r1.json'), JSON.stringify({ headline: 'Rest a little', points: ['a, with comma', 'b "quoted"', 'c'], next: 'n' }));
  fs.writeFileSync(path.join(work, 'answers', 'r2.json'), JSON.stringify({ ok: false, corrected: 'tubig', meaning: 'water', explain: 'i, not e', tip: '' }));
  fs.writeFileSync(path.join(work, 'answers', 'r3.json'), JSON.stringify({ error: 'Could not answer this one.' }));
  fs.writeFileSync(path.join(work, 'answers', 'r0.json'), JSON.stringify({ headline: 'already acked' }));
  const csv = path.join(work, 'sheet.csv');
  fs.writeFileSync(csv, 'id,task,answer-json,at\nold-acked,advice,"{""task"":""advice"",""answer"":{}}",2026-11-19T00:00:00Z\n' +
    'still-waiting,advice,"{""task"":""advice"",""answer"":{""headline"":""h""}}",2026-11-20T00:00:00Z\nr2,tagalog-check,"{}",2026-11-20T00:00:00Z\n');
  const r = T.rows(file, work, csv, now);
  assert.deepStrictEqual(r.problems, []);
  assert.deepStrictEqual(r.rows[0], T.HEADER);
  const ids = r.rows.map((x) => x[0]);
  assert.deepStrictEqual(ids.filter(Boolean), ['id', 'still-waiting', 'r1', 'r2', 'r3'], 'acked dropped, r2 replaced, r0 skipped');
  assert.strictEqual(r.rows.length, 5, 'covers the old 4 rows (header + 3 data) and more');
  assert.ok(r.rows.every((x) => x.length === 4));
  const back = C.rowsToAnswers(r.rows);
  assert.strictEqual(back.r1.task, 'advice'); assert.strictEqual(back.r1.answer.points[1], 'b "quoted"');
  assert.strictEqual(back.r3.error, 'Could not answer this one.');
  assert.ok(!back.r0 && !back['old-acked']);
  // through the phone's own path: CSV text -> mergeRemote
  const state = C.defaults(); state.requests = sync.requests.slice(0, 3);
  const text = r.rows.map((x) => x.map((c) => /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c).join(',')).join('\r\n');
  const m = C.mergeRemote(state, text);
  assert.deepStrictEqual(m.fresh.sort(), ['r1', 'r2', 'r3', 'still-waiting']);
  assert.strictEqual(state.requests.length, 0);
});

test('rows: an answer for an id the sync file never asked, or not JSON, is reported, not written', () => {
  fs.writeFileSync(path.join(work, 'answers', 'zz.json'), '{}');
  fs.writeFileSync(path.join(work, 'answers', 'r2.json'), 'not json');
  const r = T.rows(file, work, null, now);
  assert.ok(r.problems.some((p) => /^zz: not a request/.test(p)) && r.problems.some((p) => /^r2: not JSON/.test(p)), r.problems.join('; '));
  assert.ok(!r.rows.some((x) => x[0] === 'zz' || x[0] === 'r2'));
});

test('no requests: nothing to do', () => {
  const f2 = path.join(work, 'empty.json');
  fs.writeFileSync(f2, JSON.stringify(Object.assign({}, sync, { requests: [] })));
  assert.deepStrictEqual(T.prepare(f2, path.join(work, 'e'), now), []);
});

test('prepare with sheet CSV skips already-answered ids (still includes missing or invalid rows) and handles Unicode', () => {
  const csv = path.join(work, 'already.csv');
  fs.writeFileSync(csv, 'id,task,answer-json,at\n' +
    'r1,advice,"{""task"":""advice"",""answer"":{""headline"":""Already answered""}}",2026-11-21T13:00:00Z\n' +
    'r2,tagalog-check,"not-json",2026-11-21T13:00:00Z\n');
  const w2 = path.join(work, 'w2');
  const f3 = path.join(work, 'uni.json');
  const uniSync = JSON.parse(JSON.stringify(sync));
  uniSync.requests[2].input.can = 'waves ✓ and smiles 😊';
  fs.writeFileSync(f3, JSON.stringify(uniSync));
  const l = T.prepare(f3, w2, csv, now);
  assert.deepStrictEqual(l.map((x) => x.id), ['r2', 'r3', 'r4'], 'r1 already validly answered in sheet is skipped; invalid r2 is kept');
  assert.ok(!fs.existsSync(path.join(w2, 'r1.prompt.md')));
  assert.ok(fs.readFileSync(path.join(w2, 'r3.prompt.md'), 'utf8').includes('waves ✓ and smiles 😊'));
});
test('a year of heavy use: the advice and weekly-plan prompts stay small (under 20 KB each)', () => {
  const { simulate } = require('./lib/year.cjs');
  const st = simulate(365);
  const end = new Date(2027, 10, 17, 18, 0);
  const big = { app: 'wellness', exported: end.toISOString(), stores: Object.fromEntries(Object.entries(st).map(([k, v]) => [k, JSON.stringify(v)])),
    requests: [{ id: 'y1', task: 'weekly-plan', input: {}, at: end.toISOString() }, { id: 'y2', task: 'advice', input: { question: 'How is my week going?' }, at: end.toISOString() }], acked: [] };
  const f = path.join(work, 'year-sync.json'); fs.writeFileSync(f, JSON.stringify(big));
  const w = path.join(work, 'year'); const l = T.prepare(f, w, end);
  assert.deepStrictEqual(l.map((x) => x.error), [null, null]);
  for (const id of ['y1', 'y2']) {
    const size = fs.statSync(path.join(w, id + '.prompt.md')).size;
    console.log('   ' + id + ' prompt ' + size + ' bytes');
    assert.ok(size < 20000, id + ' prompt is ' + size + ' bytes');
  }
});
test('870: a queued weekly-plan with moveAdvice (863) fills {{moveadvice}}; one from an older app says so', () => {
  const s = JSON.parse(JSON.stringify(sync)); s.acked = [];
  s.requests = [
    { id: 'mv1', task: 'weekly-plan', input: { checkins: {}, feedback: [], moveAdvice: [{ ex: 'Rear Delt Flys', kind: 'down', to: '5 lb', last: '8/6/5 @ 10 lb' }, { ex: 'Pike Pushups', kind: 'up', to: 'feet on a chair' }] }, at: now.toISOString() },
    { id: 'mv2', task: 'weekly-plan', input: { checkins: {}, feedback: [] }, at: now.toISOString() }
  ];
  const f = path.join(work, 'mv-sync.json'); fs.writeFileSync(f, JSON.stringify(s));
  const w = path.join(work, 'mv'); const l = T.prepare(f, w, now);
  assert.deepStrictEqual(l.map((x) => [x.id, x.error]), [['mv1', null], ['mv2', null]]);
  const p1 = fs.readFileSync(path.join(w, 'mv1.prompt.md'), 'utf8'), p2 = fs.readFileSync(path.join(w, 'mv2.prompt.md'), 'utf8');
  assert.ok(p1.includes('"ex": "Rear Delt Flys", "kind": "down", "to": "5 lb"') && p1.includes('"kind": "up"') && p1.includes('must never contradict it'), p1.slice(p1.indexOf('Move'), p1.indexOf('Move') + 400));
  assert.ok(p2.includes('none sent (older app)'));
  for (const p of [p1, p2]) assert.ok(!/\{\{[a-z]+\}\}/.test(p), 'no placeholder left');
});
test('879: the cloud weekly plan knows the same workout facts as the PC\'s: sets with weight and version, rest days, soreness, his weekly target', () => {
  const s = JSON.parse(JSON.stringify(sync)); s.acked = [];
  const day = (d, k) => '2026-11-' + d + 'T17:0' + k + ':00.000Z';
  s.stores['wl.workout.v1'] = JSON.stringify({ equipment: 'adjustable', target: 2, weights: {}, next: {}, history: [],
    sore: { '2026-11-20': { level: 'A bit', at: day(20, 0) } }, rest: { '2026-11-19': { why: 'Busy day', at: day(19, 0) } },
    sessions: [{ id: 'w1', date: '2026-11-18', day: 'A', start: day(18, 0), end: day(18, 9), sets: [
      { i: 0, ex: 'Bulgarian Split Squats', n: 1, val: 12, w: 17.637, mod: '', at: day(18, 1) },
      { i: 1, ex: 'Pushups', n: 1, val: 20, w: null, mod: '', at: day(18, 2) }, { i: 1, ex: 'Pushups', n: 2, val: 6, w: null, mod: 'feet on a chair', at: day(18, 3) }] }] });
  s.requests = [{ id: 'wf1', task: 'weekly-plan', input: { checkins: {}, feedback: [] }, at: now.toISOString() }];
  const f = path.join(work, 'wf-sync.json'); fs.writeFileSync(f, JSON.stringify(s));
  const w = path.join(work, 'wf'); T.prepare(f, w, now);
  const p = fs.readFileSync(path.join(w, 'wf1.prompt.md'), 'utf8');
  for (const x of ['Bulgarian Split Squats: 12@17.6lb', 'Pushups: 20 [standard], 6 [feet on a chair]', '2026-11-19 Busy day', '2026-11-20 A bit', 'he aims for 2 workouts a week'])
    assert.ok(p.includes(x), x + '\n' + (p.match(/- workout.*/) || [''])[0]);
});
fs.rmSync(work, { recursive: true, force: true });
test('ack-notes: the unread autopilot notes become one notes-ack row the phone reads back; none -> no row', () => {
  const w = fs.mkdtempSync(path.join(os.tmpdir(), 'cloud-notes-'));
  const s = JSON.parse(JSON.stringify(sync)); s.requests = []; s.acked = [];
  s.stores['wl.notes.v1'] = JSON.stringify({ notes: [{ id: 'n2', at: '2026-11-21T10:00:00Z', where: '#calm', tag: 'Idea', text: 'b' }, { id: 'n1', at: '2026-11-20T10:00:00Z', where: '#home', tag: 'Bug', text: 'a', read: '2026-11-20T20:00:00Z' }] });
  const f = path.join(w, 'sync.json'); fs.writeFileSync(f, JSON.stringify(s));
  const a = T.ackNotes(f, w, now);
  assert.deepStrictEqual(a.ids, ['n2'], 'only the unread one');
  assert.ok(/^notes-ack-\d{14}$/.test(a.id), a.id);
  const r = T.rows(f, w, null, now);
  assert.deepStrictEqual(r.problems, []);
  const back = C.rowsToAnswers(r.rows);
  assert.strictEqual(back[a.id].task, 'notes-ack'); assert.deepStrictEqual(back[a.id].answer.ids, ['n2']);
  // nothing unread: no file, no row
  const s2 = JSON.parse(JSON.stringify(s)); s2.stores['wl.notes.v1'] = JSON.stringify({ notes: [] });
  const w2 = fs.mkdtempSync(path.join(os.tmpdir(), 'cloud-notes-')); const f2 = path.join(w2, 'sync.json'); fs.writeFileSync(f2, JSON.stringify(s2));
  assert.strictEqual(T.ackNotes(f2, w2, now).id, null);
  assert.strictEqual(T.rows(f2, w2, null, now).added, 0);
});
test('ack-notes with replies: a one-line answer per note goes with the ack (also to a note read before); unknown ids and repeats left out', () => {
  const w = fs.mkdtempSync(path.join(os.tmpdir(), 'cloud-notes-'));
  const s = JSON.parse(JSON.stringify(sync)); s.requests = []; s.acked = [];
  s.stores['wl.notes.v1'] = JSON.stringify({ notes: [
    { id: 'n3', at: '2026-11-22T10:00:00Z', where: '#calm', tag: 'Idea', text: 'c' },
    { id: 'n2', at: '2026-11-21T10:00:00Z', where: '#calm', tag: 'Idea', text: 'b', read: '2026-11-21T20:00:00Z' },
    { id: 'n1', at: '2026-11-20T10:00:00Z', where: '#home', tag: 'Bug', text: 'a', read: '2026-11-20T20:00:00Z', reply: 'Fixed.' }] });
  const f = path.join(w, 'sync.json'); fs.writeFileSync(f, JSON.stringify(s));
  const a = T.ackNotes(f, w, now, { n2: '  Done in the next app update:\n the sound loops smoothly now. ', n1: 'Fixed.', nope: 'x' });
  assert.deepStrictEqual(a.ids, ['n3', 'n2'], 'unread n3 + already-read n2 with a new reply; n1\'s reply is unchanged');
  assert.strictEqual(a.replies, 1);
  const r = T.rows(f, w, null, now), back = C.rowsToAnswers(r.rows);
  assert.deepStrictEqual(back[a.id].answer.replies, { n2: 'Done in the next app update: the sound loops smoothly now.' });
  // the phone side
  const N = require('../app/www/lib/notes.js'), st = N.validate(JSON.parse(s.stores['wl.notes.v1']));
  assert.strictEqual(N.markRead(st, back[a.id].answer.ids, back[a.id].answer.at, back[a.id].answer.replies), 2);
  assert.strictEqual(st.notes.find((x) => x.id === 'n2').reply, 'Done in the next app update: the sound loops smoothly now.');
  assert.strictEqual(st.notes.find((x) => x.id === 'n2').read, '2026-11-21T20:00:00.000Z', 'read date kept');
  assert.strictEqual(N.markRead(st, back[a.id].answer.ids, back[a.id].answer.at, back[a.id].answer.replies), 0, 'taken twice: no change');
  assert.strictEqual(N.validate(JSON.parse(JSON.stringify(st))).notes.find((x) => x.id === 'n2').reply.length > 0, true, 'kept through a restore');
  const long = N.validate({ notes: [{ id: 'x', at: '2026-11-22T10:00:00Z', text: 't', reply: 'y'.repeat(900) }] });
  assert.strictEqual(long.notes[0].reply.length, 300);
});
test('493: phoneLine says plainly whether the phone can receive cloud answers', () => {
  assert.match(T.phoneLine({ app: 'wellness', stores: {} }), /no device info/);
  const no = T.phoneLine({ device: { version: '0.1.20261128.1400', answersSheet: false, answersError: '', answersReadDay: null, waiting: 1 } });
  assert.match(no, /app 0\.1\.20261128\.1400/); assert.match(no, /answers sheet NOT chosen/); assert.match(no, /1 request\(s\) waiting/);
  const yes = T.phoneLine({ device: { version: 'v', answersSheet: true, answersError: 'Drive refused the export', answersReadDay: '2026-11-28', waiting: 0 } });
  assert.match(yes, /chosen, last read 2026-11-28/); assert.match(yes, /answers error: Drive refused/); assert.doesNotMatch(yes, /waiting/);
});
test('890: phoneLine says what the last update check saw, and flags a newer build that never arrived', () => {
  const l = T.phoneLine({ device: { version: '0.1.20261218.1416', answersSheet: true, update: { waiting: '', allowed: true, error: '', seen: '0.1.20261219.0603', checkedDay: '2026-12-19' } } });
  assert.match(l, /update check 2026-12-19: saw 0\.1\.20261219\.0603 \(NEWER than the app, not downloaded yet\)/);
  const same = T.phoneLine({ device: { version: '0.1.20261219.0603', update: { waiting: '', allowed: true, error: '', seen: '0.1.20261219.0603', checkedDay: '2026-12-19' } } });
  assert.match(same, /update check 2026-12-19: saw 0\.1\.20261219\.0603/); assert.doesNotMatch(same, /NEWER/);
  const waiting = T.phoneLine({ device: { version: 'v1', update: { waiting: 'v2', allowed: true, error: '', seen: 'v2', checkedDay: '2026-12-19' } } });
  assert.doesNotMatch(waiting, /NEWER/, 'downloaded already: the UPDATE bit says so');
  assert.match(T.phoneLine({ device: { version: 'v1', update: { waiting: '', allowed: true, error: '' } } }), /update check: not reported/);
});

test('517: phoneLine names an app update that is waiting to install, and whether the phone allows it', () => {
  const l = T.phoneLine({ device: { version: 'v1', answersSheet: true, answersReadDay: '2026-11-28', waiting: 0, update: { waiting: 'v2', allowed: false, error: 'install: waiting for a tap (notification)' } } });
  assert.match(l, /UPDATE v2 downloaded but not installed/); assert.match(l, /NOT allowed/); assert.match(l, /update error: install: waiting for a tap/);
  assert.doesNotMatch(T.phoneLine({ device: { version: 'v1', answersSheet: true, update: { waiting: '', allowed: true, error: '' } } }), /UPDATE|update error|NOT allowed/);
});
test('496: stuckLines names sheet rows the phone reads but never takes, only when it says it reads the sheet', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stuck-')), csv = path.join(dir, 's.csv');
  fs.writeFileSync(csv, 'id,task,answer-json,at\r\nr-old,weekly-plan,"{""task"":""weekly-plan""}",2026-11-26T10:00:00Z\r\n'
    + 'r-new,advice,"{}",2026-11-28T09:00:00Z\r\nr-acked,advice,"{}",2026-11-25T09:00:00Z\r\nnotes-ack-1,notes-ack,"{}",2026-11-20T09:00:00Z\r\n');
  const now = new Date(2026, 10, 28, 12, 0);
  const sync = (dv) => ({ app: 'wellness', stores: {}, acked: ['r-acked'], device: dv });
  const l = T.stuckLines(sync({ answersSheet: true, answersReadDay: '2026-11-28' }), csv, now);
  assert.strictEqual(l.length, 1, l.join('\n')); assert.match(l[0], /^STUCK r-old \(weekly-plan/);
  assert.strictEqual(T.stuckLines(sync({ answersSheet: true, answersReadDay: '2026-11-27' }), csv, now).length, 1, 'read yesterday: still counts');
  assert.deepStrictEqual(T.stuckLines(sync({ answersSheet: true, answersReadDay: '2026-11-20' }), csv, now), [], 'not read lately: not a parse bug');
  assert.deepStrictEqual(T.stuckLines(sync({ answersSheet: false, answersReadDay: null }), csv, now), [], 'sheet not chosen: phoneLine says so');
  assert.deepStrictEqual(T.stuckLines({ app: 'wellness', stores: {} }, csv, now), [], 'old app');
  assert.deepStrictEqual(T.stuckLines(sync({ answersSheet: true, answersReadDay: '2026-11-28' }), path.join(dir, 'none.csv'), now), []);
  // 505: DST fall-back day late evening (25-hour day in Halifax: 23:30 minus 24h is still today, not yesterday)
  const dstCsv = path.join(dir, 'dst.csv');
  fs.writeFileSync(dstCsv, 'id,task,answer-json,at\r\nr-dst,advice,"{}",2026-10-30T10:00:00Z\r\n');
  const dstLate = new Date(2026, 10, 1, 23, 30);
  assert.strictEqual(T.stuckLines(sync({ answersSheet: true, answersReadDay: '2026-10-31' }), dstCsv, dstLate).length, 1, '505: yesterday still counts at 23:30 on DST fall-back day');
});
test('545: phoneLine and stuckLines say when the phone reads a plain file (wellness-answers.csv) instead of the sheet', () => {
  const dv = { version: 'v', answersSheet: true, answersName: 'wellness-answers.csv', answersPlain: true, answersRows: 0, answersReadDay: '2026-11-28', waiting: 1 };
  const l = T.phoneLine({ device: dv });
  assert.match(l, /WRONG ANSWERS FILE/); assert.match(l, /wellness-answers\.csv/); assert.match(l, /0 answer row\(s\)/);
  // an app that sends the name but not the flag (or the flag only): either one is enough
  assert.match(T.phoneLine({ device: Object.assign({}, dv, { answersPlain: false }) }), /WRONG ANSWERS FILE/);
  const ok = T.phoneLine({ device: Object.assign({}, dv, { answersName: 'wellness-answers', answersPlain: false, answersRows: 3 }) });
  assert.doesNotMatch(ok, /WRONG/); assert.match(ok, /\(wellness-answers\), last read 2026-11-28, 3 answer row/);
  assert.match(ok, /NOT THE DOC: the phone reads "wellness-answers"/, '846: the Sheet only reaches the phone as a cut-off PDF');
  const doc = T.phoneLine({ device: Object.assign({}, dv, { answersName: 'wellness-answers-doc', answersPlain: false, answersRows: 4 }) });
  assert.doesNotMatch(doc, /WRONG|NOT THE DOC/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plain-')), csv = path.join(dir, 's.csv');
  fs.writeFileSync(csv, 'id,task,answer-json,at\r\nr-old,weekly-plan,"{}",2026-11-26T10:00:00Z\r\n');
  const s = T.stuckLines({ app: 'wellness', stores: {}, acked: [], device: dv }, csv, new Date(2026, 10, 28, 12, 0));
  assert.strictEqual(s.length, 1); assert.match(s[0], /plain file "wellness-answers\.csv", not this sheet/);
});
test('499: rows drops sheet rows over 8 days old even when never acked, keeps younger ones', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'old-rows-')), csv = path.join(dir, 's.csv'), sf = path.join(dir, 'sync.json');
  fs.writeFileSync(sf, JSON.stringify({ app: 'wellness', stores: {}, requests: [], acked: [] }));
  fs.writeFileSync(csv, 'id,task,answer-json,at\r\nr-9d,advice,"{}",2026-11-19T09:00:00Z\r\nnotes-ack-old,notes-ack,"{}",2026-11-18T09:00:00Z\r\nr-2d,advice,"{""task"":""advice"",""answer"":{}}",2026-11-26T09:00:00Z\r\n');
  const r = T.rows(sf, dir, csv, new Date('2026-11-28T12:00:00Z'));
  assert.deepStrictEqual(r.rows.slice(1).filter((x) => x[0]).map((x) => x[0]), ['r-2d']);
  assert.strictEqual(r.dropped, 2); assert.strictEqual(r.rows.length, 4, 'blank rows over the old ones');
  assert.deepStrictEqual(r.problems, []);
});
test('553: pc-file: this run\'s answers plus the PC file\'s unacked ones under 8 days old; a cook-chat prompt is made', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pcfile-')), sf = path.join(dir, 'sync.json'), old = path.join(dir, 'old.json');
  fs.writeFileSync(sf, JSON.stringify({ app: 'wellness', stores: {}, acked: ['r-acked'],
    requests: [{ id: 'r-chat', task: 'cook-chat', input: { today: '2026-12-07', messages: [{ who: 'him', text: 'Mama cooks Friday' }], week: [] }, at: '2026-12-07T10:00:00Z' }] }));
  fs.writeFileSync(old, JSON.stringify({ answers: { 'r-acked': { task: 'advice', answer: {}, at: '2026-12-06T10:00:00Z' }, 'r-wait': { task: 'advice', answer: { a: 1 }, at: '2026-12-06T10:00:00Z' }, 'r-old': { task: 'advice', answer: {}, at: '2026-11-20T10:00:00Z' } } }));
  const l = T.prepare(sf, dir, null, new Date('2026-12-07T11:00:00Z'));
  assert.strictEqual(l.length, 1); assert.strictEqual(l[0].task, 'cook-chat');
  assert.match(fs.readFileSync(path.join(dir, l[0].prompt), 'utf8'), /Mama cooks Friday/);
  fs.mkdirSync(path.join(dir, 'answers'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'answers', 'r-chat.json'), JSON.stringify({ reply: 'Got it' }));
  const r = T.pcFile(sf, dir, old, new Date('2026-12-07T11:00:00Z'));
  const out = JSON.parse(fs.readFileSync(r.file, 'utf8')).answers;
  assert.deepStrictEqual(Object.keys(out).sort(), ['r-chat', 'r-wait']);
  assert.deepStrictEqual(out['r-chat'].answer, { reply: 'Got it' }); assert.strictEqual(out['r-chat'].task, 'cook-chat');
  assert.deepStrictEqual(r.problems, []);
  // the weekly message: a prompt from the phone's own planner; its answer goes out like any other
  const ck = { pantry: [], plan: { week: '2026-12-07', days: { '2026-12-11': { dinner: { recipeId: 'tinola', title: 'Tinola', status: 'mama', note: 'adobo' } } } }, planner: { people: [{ id: 'me', name: 'You', kind: 'adult-m' }], chat: [{ who: 'me', text: 'We love fish', at: '2026-12-06T10:00:00Z' }] } };
  const sw = JSON.parse(fs.readFileSync(sf, 'utf8')); sw.stores['wl.cook.v1'] = JSON.stringify(ck); fs.writeFileSync(sf, JSON.stringify(sw));
  const wid = T.cookWeekly(sf, dir, new Date(2026, 11, 7, 8, 30));
  assert.strictEqual(wid, 'cc-2026-12-07');
  const wp = fs.readFileSync(path.join(dir, wid + '.prompt.md'), 'utf8');
  assert.ok(wp.includes('We love fish') && wp.includes('weekly start') && wp.includes('"status": "mama"'), wp.slice(-1500));
  fs.writeFileSync(path.join(dir, 'answers', wid + '.json'), JSON.stringify({ reply: 'Good morning!' }));
  const r2 = T.pcFile(sf, dir, null, new Date('2026-12-07T12:00:00Z'));
  assert.deepStrictEqual(r2.problems, []);
  assert.strictEqual(JSON.parse(fs.readFileSync(r2.file, 'utf8')).answers[wid].task, 'cook-chat');
  sw.acked = ['cc-2026-12-07']; fs.writeFileSync(sf, JSON.stringify(sw));
  assert.strictEqual(T.cookWeekly(sf, dir, new Date(2026, 11, 7, 9, 30)), null, 'once a week');
  // what the phone does with it (sync-core mergeRemote, like the sheet)
  const st = {}; const m = C.mergeRemote(st, JSON.stringify({ answers: out }));
  assert.deepStrictEqual(m.fresh.sort(), ['r-chat', 'r-wait']);
});
test('663: cook-chat cloud prompt preserves cooked fridge leftovers', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cooked-')), sf = path.join(dir, 'sync.json');
  fs.writeFileSync(sf, JSON.stringify({
    app: 'wellness', stores: {}, acked: [],
    requests: [{
      id: 'r-cooked', task: 'cook-chat', at: '2026-12-09T10:00:00Z',
      input: {
        today: '2026-12-09',
        cooked: ['Chicken adobo: 2 servings, made 2026-12-08, eat by 2026-12-11'],
        messages: [{ who: 'him', text: 'Plan the rest of the week' }],
        week: []
      }
    }]
  }));
  const l = T.prepare(sf, dir, null, new Date('2026-12-09T11:00:00Z'));
  assert.strictEqual(l.length, 1);
  assert.ok(!l[0].error, l[0].error);
  const prompt = fs.readFileSync(path.join(dir, l[0].prompt), 'utf8');
  assert.ok(prompt.includes('Chicken adobo: 2 servings, made 2026-12-08, eat by 2026-12-11'), 'cooked field reached filled prompt');
});
test('665: syncAnswerFile / sync-file merges unacked answers into sync JSON, keeps all other fields, prunes acked & >8d entries', () => {
  const { execFileSync } = require('child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'syncfile-')), sf = path.join(dir, 'wellness-sync.json'), csv = path.join(dir, 'sheet.csv');
  const now = new Date('2026-12-11T12:00:00Z');
  fs.mkdirSync(path.join(dir, 'answers'), { recursive: true });
  fs.writeFileSync(sf, JSON.stringify({
    app: 'wellness',
    exported: '2026-12-11T11:00:00.000Z',
    stores: { 'wl.notes.v1': JSON.stringify({ notes: [{ id: 'n1', text: 'hi' }] }) },
    requests: [{ id: 'r-new', task: 'advice', input: { question: 'test' }, at: '2026-12-11T10:00:00Z' }],
    acked: ['r-done'],
    device: { version: '0.1.20261211.1737', answersSheet: true },
    answers: {
      'r-done': { task: 'advice', answer: { headline: 'old' }, at: '2026-12-10T10:00:00Z' },
      'r-stale': { task: 'advice', answer: { headline: 'stale' }, at: '2026-12-01T10:00:00Z' },
      'r-keep': { task: 'advice', answer: { headline: 'still waiting' }, at: '2026-12-08T10:00:00Z' }
    }
  }));
  fs.writeFileSync(csv, 'id,task,answer-json,at\r\nr-sheet,coach-grade,"{""task"":""coach-grade"",""answer"":{""ok"":true}}",2026-12-10T10:00:00Z\r\n');
  fs.writeFileSync(path.join(dir, 'answers', 'r-new.json'), JSON.stringify({ headline: 'Fresh advice' }));
  fs.writeFileSync(path.join(dir, 'answers', 'notes-ack-20261211120000.json'), JSON.stringify({ read: ['n1'], replies: { n1: 'Got it' } }));

  const r = T.syncAnswerFile(sf, dir, csv, now);
  assert.deepStrictEqual(r.problems, []);
  assert.strictEqual(r.dropped, 2, 'pruned acked + >8d stale entries');
  assert.strictEqual(r.kept, 1);
  assert.strictEqual(r.added, 3, 'r-sheet + r-new + notes-ack');
  const outText = fs.readFileSync(r.file, 'utf8');
  assert.strictEqual(C.describeBackup(outText).app, 'wellness');
  const updated = JSON.parse(outText);
  assert.strictEqual(updated.exported, '2026-12-11T11:00:00.000Z', 'other fields preserved');
  assert.deepStrictEqual(updated.acked, ['r-done']);
  assert.strictEqual(updated.requests[0].id, 'r-new');
  assert.strictEqual(updated.device.version, '0.1.20261211.1737');
  assert.deepStrictEqual(Object.keys(updated.answers).sort(), ['notes-ack-20261211120000', 'r-keep', 'r-new', 'r-sheet']);
  assert.strictEqual(updated.answers['r-new'].answer.headline, 'Fresh advice');

  // Phone side WLSyncCore.mergeRemote consumes the written sync JSON directly
  const phoneState = {};
  const merged = C.mergeRemote(phoneState, outText);
  assert.deepStrictEqual(merged.fresh.sort(), ['notes-ack-20261211120000', 'r-keep', 'r-new', 'r-sheet']);
  assert.strictEqual(phoneState.answers['r-new'].answer.headline, 'Fresh advice');

  // CLI smoke check + empty-answers cleanup when all remaining answers are acked
  const cliOut = path.join(dir, 'cli-out.json');
  fs.writeFileSync(sf, JSON.stringify({ app: 'wellness', stores: {}, requests: [], acked: ['r-done', 'r-keep', 'r-new', 'r-sheet', 'notes-ack-20261211120000'], answers: updated.answers }));
  fs.rmSync(path.join(dir, 'answers'), { recursive: true, force: true });
  const cliTxt = execFileSync(process.execPath, [path.join(__dirname, '..', 'tools', 'cloud-answer.cjs'), 'sync-file', sf, dir, csv, cliOut], { encoding: 'utf8' });
  assert.match(cliTxt, /0 answer\(s\) merged/);
  assert.strictEqual('answers' in JSON.parse(fs.readFileSync(cliOut, 'utf8')), false, 'empty answers key removed');
});
const { execFileSync: execDoc } = require('child_process');
test('846: doc: the same rows as text for the answers Google Doc, which reads back from its PDF / DOCX / text exports', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cloud-doc-'));
  const tricky = 'Café ñ — “quotes” ✓ 10 lb; back\\slash \\ end, tab\there, line\nbreak, emoji 🍲, <b>&amp;</b>';
  const rowsArr = [T.HEADER,
    ['cc-1', 'cook-chat', JSON.stringify({ task: 'cook-chat', answer: { reply: tricky } }), '2026-12-17T19:00:00Z'],
    ['', '', '', ''],
    ['food-log-1', 'food-log', JSON.stringify({ task: 'food-log', date: '2026-12-14', items: ['pan de sal'] }), '2026-12-14T13:04:00Z']];
  fs.writeFileSync(path.join(dir, 'rows.json'), JSON.stringify(rowsArr));
  const r = T.doc(dir);
  assert.deepStrictEqual(r.problems, []); assert.strictEqual(r.count, 2);
  const text = fs.readFileSync(r.file, 'utf8');
  const lines = text.split('\n');
  assert.ok(!/WLA1/.test(lines[0]), 'a plain first line says what the page is');
  assert.ok(lines.slice(1).every((l) => l.length <= 60 && /^[\x21-\x7e]+$/.test(l)), 'payload: ASCII, no spaces, 60-character lines');
  // what Drive's exports do to it: page breaks, line breaks, non-breaking spaces
  const json = T.wlaDecode(text.replace(/\n/g, '\r\n \u00a0').replace(/(.{37})/g, '$1\n'));
  const st = { requests: [], acked: [] };
  C.mergeRemote(st, json);
  assert.strictEqual(st.answers['cc-1'].answer.reply, tricky, 'every character comes back');
  assert.ok(st.answers['food-log-1'], 'rows nobody asked for (Gemini food-log) are carried too');
  assert.strictEqual(T.wlaDecode(text.slice(0, -10)), null, 'cut off: nothing');
  assert.strictEqual(T.wlaDecode(text.replace('cc-1', 'cc-11')), null, 'length mismatch: nothing');
  // the Java reader's fixture (a real Google Docs export of text this function wrote) decodes the same way here
  const fx = fs.readFileSync(path.join(__dirname, 'java', 'fixtures', 'answers-doc.txt'), 'utf8');
  const st2 = { requests: [], acked: [] }; C.mergeRemote(st2, T.wlaDecode(fx));
  assert.deepStrictEqual(Object.keys(st2.answers).sort(), ['test-ack-2', 'test-cc-1']);
  assert.match(st2.answers['test-cc-1'].answer.reply, /— and “quotes”/);
  // CLI
  const out = execDoc(process.execPath, [path.join(__dirname, '..', 'tools', 'cloud-answer.cjs'), 'doc', dir], { encoding: 'utf8' });
  assert.match(out, /2 answer\(s\), \d+ chars, for the Google Doc wellness-answers-doc/);
  fs.rmSync(dir, { recursive: true, force: true });
});
test('858: rows: answers/guide-<slug>.json becomes a coach-guide row, and a guide row stays past 8 days until acked', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guide-')), csv = path.join(dir, 's.csv'), sf = path.join(dir, 'sync.json');
  fs.writeFileSync(sf, JSON.stringify({ app: 'wellness', stores: {}, requests: [], acked: ['guide-acked'] }));
  fs.writeFileSync(csv, 'id,task,answer-json,at\r\nguide-old,coach-guide,"{""task"":""coach-guide"",""answer"":{""title"":""T""}}",2026-11-01T09:00:00Z\r\n' +
    'guide-acked,coach-guide,"{}",2026-11-01T09:00:00Z\r\nr-9d,advice,"{}",2026-11-19T09:00:00Z\r\n');
  fs.mkdirSync(path.join(dir, 'answers'));
  const g = { id: 'sleep-and-cups', title: 'Cups and sleep', sections: [{ heading: 'Sleep', items: [{ name: 'Same every time', text: 'Do the same thing at 1 AM too.' }] }] };
  fs.writeFileSync(path.join(dir, 'answers', 'guide-sleep-and-cups.json'), JSON.stringify(g));
  fs.writeFileSync(path.join(dir, 'answers', 'Guide-Bad.json'), '{}'); // not a guide name: not a request either
  const r = T.rows(sf, dir, csv, new Date('2026-11-28T12:00:00Z'));
  assert.deepStrictEqual(r.rows.slice(1).filter((x) => x[0]).map((x) => x[0]), ['guide-old', 'guide-sleep-and-cups']);
  assert.deepStrictEqual(r.problems, ['Guide-Bad: not a request in the sync file']);
  const back = C.rowsToAnswers(r.rows);
  assert.strictEqual(back['guide-sleep-and-cups'].task, 'coach-guide');
  assert.deepStrictEqual(back['guide-sleep-and-cups'].answer, g);
  fs.rmSync(dir, { recursive: true, force: true });
});
test('899: a queued cook-chat message with a photo: the photo is saved next to the prompt and Claude may Read it; a phone-sent path is ignored', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chatpic-')), sf = path.join(dir, 'sync.json');
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0xff, 0xd9]).toString('base64');
  const msgs = [{ who: 'him', text: 'What can I make with this?', at: '2026-12-22T15:00:00Z', photo: true }];
  fs.writeFileSync(sf, JSON.stringify({ app: 'wellness', stores: {}, acked: [], requests: [
    { id: 'cpic', task: 'cook-chat', at: '2026-12-22T15:00:05Z', input: { today: '2026-12-22', messages: msgs, imageBase64: jpg, photoAt: '2026-12-22T15:00:00Z' } },
    { id: 'cnopic', task: 'cook-chat', at: '2026-12-22T15:01:00Z', input: { today: '2026-12-22', messages: msgs, photopath: '/etc/passwd' } }
  ] }));
  const l = T.prepare(sf, dir, null, new Date('2026-12-22T15:02:00Z'));
  const a = l.find((x) => x.id === 'cpic'), b = l.find((x) => x.id === 'cnopic');
  assert.strictEqual(a.tools, 'Read'); assert.strictEqual(b.tools, '');
  const pa = fs.readFileSync(path.join(dir, 'cpic.prompt.md'), 'utf8'), pb = fs.readFileSync(path.join(dir, 'cnopic.prompt.md'), 'utf8');
  const pic = path.join(path.resolve(dir), 'cpic.jpg');
  assert.ok(pa.includes('Read at: ' + pic) && fs.readFileSync(pic).equals(Buffer.from(jpg, 'base64')), pa.slice(0, 300));
  assert.ok(!pb.includes('/etc/passwd') && !pb.includes('Read at:'));
  assert.ok(!/\{\{[a-z]+\}\}/.test(pa + pb), 'every placeholder filled');
  fs.rmSync(dir, { recursive: true, force: true });
});
console.log(n + ' cloud-answer tests passed');

/* Unit tests for app/www/lib/sync-core.js (Google Drive sync merge, acks, 30-min throttle, payload). */
'use strict';
const assert = require('assert');
const C = require('../app/www/lib/sync-core.js');

let n = 0;
function t(name, f) { f(); n++; console.log('ok', name); }

t('autoDue: at most every 30 minutes (sync or failed attempt), safe on backward clock', () => {
  const s = C.defaults();
  const t0 = new Date('2026-11-21T10:00:00Z');
  assert.strictEqual(C.autoDue(s, t0), true, 'never synced');
  s.lastSync = t0.toISOString();
  assert.strictEqual(C.autoDue(s, new Date('2026-11-21T10:15:00Z')), false, '15 min later');
  assert.strictEqual(C.autoDue(s, new Date('2026-11-21T10:29:59Z')), false, '29m59s later');
  assert.strictEqual(C.autoDue(s, new Date('2026-11-21T10:30:00Z')), true, 'at 30 min');
  assert.strictEqual(C.autoDue(s, new Date('2026-11-21T09:50:00Z')), true, 'clock moved back');
  const s2 = C.defaults();
  s2.lastAuto = t0.toISOString();
  assert.strictEqual(C.autoDue(s2, new Date('2026-11-21T10:10:00Z')), false, 'throttled after failed auto-sync too');
  assert.strictEqual(C.autoDue(s2, new Date('2026-11-21T10:30:01Z')), true, 'due again after 30 min');
});

t('enqueue, mergeRemote (answers -> kept until taken, acked written, answered request dropped)', () => {
  const s = C.defaults();
  const now = new Date('2026-11-21T10:00:00Z');
  const r1 = C.enqueue(s, 'coach-scenario', { child: 'Kid', skill: 'Sleep' }, now, 'req-1');
  const r2 = C.enqueue(s, 'advice', { question: 'sleep?' }, now, 'req-2');
  assert.strictEqual(s.requests.length, 2);
  assert.strictEqual(r1.id, 'req-1'); assert.strictEqual(r2.task, 'advice');

  // empty brand-new file or junk JSON never breaks merge
  assert.deepStrictEqual(C.mergeRemote(s, ''), { fresh: [], badRemote: false, total: 0 });
  assert.deepStrictEqual(C.mergeRemote(s, '{not json'), { fresh: [], badRemote: true, total: 0 });
  assert.strictEqual(s.requests.length, 2);

  // cloud answers req-1
  const remote = JSON.stringify({
    app: 'wellness',
    answers: { 'req-1': { at: '2026-11-21T12:00:00Z', answer: { title: 'Bedtime', scenario: 'S' } } }
  });
  const m = C.mergeRemote(s, remote);
  assert.deepStrictEqual(m, { fresh: ['req-1'], badRemote: false, total: 1 });
  assert.deepStrictEqual(s.acked, ['req-1']);
  assert.deepStrictEqual(s.requests.map((r) => r.id), ['req-2'], 'answered request removed from queue');
  assert.strictEqual(s.answers['req-1'].answer.title, 'Bedtime', 'answer kept until shown');

  // show/consume the answer
  const taken = C.takeAnswer(s, 'req-1');
  assert.strictEqual(taken.answer.title, 'Bedtime');
  assert.strictEqual(C.takeAnswer(s, 'req-1'), null, 'taken once');

  // if Drive still holds the old answer on the next read, it is NOT re-added
  const m2 = C.mergeRemote(s, remote);
  assert.deepStrictEqual(m2, { fresh: [], badRemote: false, total: 1 });
  assert.strictEqual(s.answers['req-1'], undefined);
  assert.deepStrictEqual(s.acked, ['req-1']);
});

t('buildPayload: backup JSON + requests + acked, merges external queue without duplicates or acked ids', () => {
  const s = C.defaults();
  const now = new Date('2026-11-21T11:00:00Z');
  C.enqueue(s, 'weekly-plan', { days: 14 }, now, 'r1');
  s.acked = ['r0'];
  const backup = { app: 'wellness', exported: '2026-11-21T10:00:00Z', stores: { 'wl.todo.v1': '{"tasks":[]}' } };
  const extra = [
    { id: 'r0', task: 'advice', input: {}, at: now.toISOString() }, // already acked: excluded
    { id: 'r1', task: 'weekly-plan', input: {}, at: now.toISOString() }, // duplicate: excluded
    { id: 'r2', task: 'tagalog-check', input: { given: 'po' }, at: now.toISOString() }
  ];
  const out = JSON.parse(C.buildPayload(backup, s, now, extra));
  assert.strictEqual(out.app, 'wellness');
  assert.strictEqual(out.exported, now.toISOString());
  assert.deepStrictEqual(out.stores, backup.stores);
  assert.deepStrictEqual(out.requests.map((r) => r.id), ['r1', 'r2']);
  assert.deepStrictEqual(out.acked, ['r0']);
});

t('validate cleans corrupt stored state and caps acked/requests', () => {
  const many = {};
  const acked = [];
  for (let i = 0; i < 250; i++) { acked.push('a' + i); many['x' + i] = i; }
  const v = C.validate({
    requests: [null, { id: '', task: 'x' }, { id: 'ok1', task: 'advice', input: { q: 'hi' }, at: '2026-11-21T00:00:00Z' }],
    answers: { ok0: { v: 1 } },
    acked: acked,
    lastSync: 'not-a-date',
    lastAuto: '2026-11-21T01:00:00Z',
    lastError: 'err'
  });
  assert.strictEqual(v.requests.length, 1);
  assert.strictEqual(v.requests[0].id, 'ok1');
  assert.strictEqual(v.acked.length, 200);
  assert.strictEqual(v.acked[0], 'a50');
  assert.strictEqual(v.lastSync, null);
  assert.strictEqual(v.lastAuto, '2026-11-21T01:00:00Z');
  assert.strictEqual(v.lastError, 'err');
  assert.deepStrictEqual(C.validate(null), C.defaults());
});

t('parseCsv + rowsToAnswers + mergeRemote handle wellness-answers sheet CSV and Java {"rows":[...]} JSON', () => {
  const s = C.defaults();
  const now = new Date('2026-11-21T10:00:00Z');
  C.enqueue(s, 'advice', { question: 'sleep?' }, now, 'req-a');
  C.enqueue(s, 'coach-scenario', { child: 'Kid' }, now, 'req-b');
  C.enqueue(s, 'weekly-plan', {}, now, 'req-c');

  // 1) Raw CSV with BOM, header, doubled quotes, commas, multiline JSON, wrapped/bare/error objects, and one corrupt JSON row
  const csv = '\uFEFFid,task,answer-json,at\r\n'
    + 'req-a,advice,"{""headline"":""Steady, calm week"",""points"":[""p1"",""p2""],""next"":""Nap""}",2026-11-21T12:00:00Z\r\n'
    + 'req-bad,advice,"{broken json",2026-11-21T12:01:00Z\r\n'
    + 'req-b,coach-scenario,"{\n""error"":""Could not answer this one""\n}",2026-11-21T12:02:00Z\r\n';
  const m1 = C.mergeRemote(s, csv);
  assert.deepStrictEqual(m1, { fresh: ['req-a', 'req-b'], badRemote: false, total: 2 });
  assert.strictEqual(s.answers['req-a'].task, 'advice');
  assert.strictEqual(s.answers['req-a'].answer.headline, 'Steady, calm week');
  assert.strictEqual(s.answers['req-a'].at, '2026-11-21T12:00:00Z');
  assert.strictEqual(s.answers['req-b'].task, 'coach-scenario');
  assert.strictEqual(s.answers['req-b'].error, 'Could not answer this one');
  assert.strictEqual(s.answers['req-bad'], undefined, 'corrupt JSON row skipped safely');
  assert.deepStrictEqual(s.acked, ['req-a', 'req-b']);
  assert.deepStrictEqual(s.requests.map((r) => r.id), ['req-c'], 'answered requests removed');

  // 2) Java Sync.answersFromCsv output: {"rows":[...]} with wrapped {task, answer}
  const javaOut = JSON.stringify({
    rows: [
      { id: 'req-a', task: 'advice', raw: JSON.stringify({ headline: 'Duplicate ignored' }), at: '2026-11-21T12:00:00Z' },
      { id: 'req-c', task: 'weekly-plan', raw: JSON.stringify({ task: 'weekly-plan', answer: { headline: 'Rest first' } }), at: '2026-11-21T12:05:00Z' }
    ]
  });
  const m2 = C.mergeRemote(s, javaOut);
  assert.deepStrictEqual(m2, { fresh: ['req-c'], badRemote: false, total: 2 });
  assert.strictEqual(s.answers['req-c'].task, 'weekly-plan');
  assert.strictEqual(s.answers['req-c'].answer.headline, 'Rest first');
  assert.strictEqual(s.answers['req-a'].answer.headline, 'Steady, calm week', 'acked answer not overwritten');
  assert.deepStrictEqual(s.requests, []);
  assert.deepStrictEqual(s.acked, ['req-a', 'req-b', 'req-c']);
});

t('describeBackup validates wellness-sync.json and legacy backups before confirm restore', () => {
  const ok = C.describeBackup('\uFEFF' + JSON.stringify({
    app: 'wellness', exported: '2026-11-21T10:00:00Z',
    stores: { 'wl.todo.v1': '{}', 'wl.calm.v1': '{}' }, requests: [], acked: []
  }));
  assert.deepStrictEqual(ok, { app: 'wellness', exported: '2026-11-21T10:00:00Z', storeCount: 2 });

  const old = C.describeBackup(JSON.stringify({ app: 'faith-companion', exported: '2026-11-18T00:00:00Z' }));
  assert.strictEqual(old.app, 'faith-companion');

  assert.throws(() => C.describeBackup('not json'), /not a backup/);
  assert.throws(() => C.describeBackup(JSON.stringify({ app: 'other', stores: {} })), /not a backup/);
  assert.throws(() => C.describeBackup(JSON.stringify({ app: 'wellness', stores: [] })), /not a backup/);
});

t('440: unchanged: an auto-sync whose payload differs from Drive\'s file only in "exported" skips the write', () => {
  const st = C.defaults();
  const bk = { app: 'wellness', stores: { 'wl.todo.v1': '{"tasks":[]}' } };
  const p1 = C.buildPayload(bk, st, new Date('2026-11-28T05:00:00Z'));
  const p2 = C.buildPayload(bk, st, new Date('2026-11-28T05:31:00Z'));
  assert.notStrictEqual(p1, p2, 'the exported time differs');
  assert.strictEqual(C.unchanged(p1, p2), true, 'same data as Drive: skip');
  assert.strictEqual(C.unchanged('\uFEFF' + p1, p2), true, 'a BOM from the provider is fine');
  assert.strictEqual(C.unchanged(p1.replace('"requests"', '"requests" '), p2), false, 'Drive file changed: write');
  assert.strictEqual(C.unchanged('', p2), false, 'Drive file empty: write');
  assert.strictEqual(C.unchanged(null, p2), false);
  assert.strictEqual(C.unchanged('{"app":"x"}', p2), false, 'not our file: write');
  const p3 = C.buildPayload({ app: 'wellness', stores: { 'wl.todo.v1': '{"tasks":[1]}' } }, st, new Date('2026-11-28T06:00:00Z'));
  assert.strictEqual(C.unchanged(p1, p3), false, 'data changed: write');
  C.enqueue(st, 'weekly-plan', {}, new Date('2026-11-28T06:00:00Z'));
  assert.strictEqual(C.unchanged(p1, C.buildPayload(bk, st, new Date('2026-11-28T06:01:00Z'))), false, 'a new request: write');
  // a year-sized payload compares quickly
  const big = C.buildPayload({ app: 'wellness', stores: { a: 'x'.repeat(4e6) } }, st, new Date('2026-11-28T07:00:00Z'));
  const big2 = C.buildPayload({ app: 'wellness', stores: { a: 'x'.repeat(4e6) } }, st, new Date('2026-11-28T07:30:00Z'));
  const t0 = Date.now(); assert.strictEqual(C.unchanged(big, big2), true); assert.ok(Date.now() - t0 < 100, 'took ' + (Date.now() - t0) + ' ms');
});

t('486: newestDataDay finds newest recorded day across stores, ignores future due/plan dates, and isOlderBackup compares local dates', () => {
  const now = new Date(2026, 10, 28, 12, 0);
  assert.strictEqual(C.newestDataDay({}, now), null, 'empty phone');
  // Future due dates in to-do or future planned slots in Cooking never count as recorded data
  assert.strictEqual(C.newestDataDay({
    'wl.todo.v1': JSON.stringify({ tasks: [{ id: 't1', text: 'Rent', due: '2026-12-15', created: new Date(2026, 10, 20, 12, 0).toISOString() }] }), // local noon: the same day in every zone
    'wl.cook.v1': JSON.stringify({ plan: { days: { '2026-12-05': { dinner: { status: 'planned' } } } }, logs: [], pantry: [] })
  }, now), '2026-11-20');
  // Picks newest across modules (bounded at today)
  assert.strictEqual(C.newestDataDay({
    'fc.v1': JSON.stringify({ done: { 1: '2026-11-21' }, journal: [] }),
    'wl.workout.v1': JSON.stringify({ sessions: [{ date: '2026-11-25' }], rest: { '2026-11-27': { why: 'Sick' } } }),
    'wl.me.v1': JSON.stringify({ checkins: { '2026-11-26': { mood: 'OK' } }, feedback: [] })
  }, now), '2026-11-27');
  assert.strictEqual(C.isOlderBackup('2026-11-20T15:00:00.000Z', '2026-11-27'), true);
  assert.strictEqual(C.isOlderBackup('2026-11-27T15:00:00.000Z', '2026-11-27'), false, 'same day is not older');
  assert.strictEqual(C.isOlderBackup('2026-11-28T15:00:00.000Z', '2026-11-27'), false, 'newer day is not older');
  assert.strictEqual(C.isOlderBackup(null, '2026-11-27'), false);
  assert.strictEqual(C.isOlderBackup('2026-11-20T15:00:00.000Z', null), false);
});

t('493: buildPayload carries a small device block (version, answers sheet chosen, last read day) only when given', () => {
  const st = C.defaults(), bk = { app: 'wellness', stores: {} };
  assert.strictEqual(JSON.parse(C.buildPayload(bk, st, new Date('2026-11-28T05:00:00Z'))).device, undefined, 'old callers: no block');
  const dv = { version: '0.1.20261128.1400', answersSheet: false, answersError: 'x'.repeat(500), answersReadDay: 'bad', waiting: 2.7, extra: 'dropped' };
  const out = JSON.parse(C.buildPayload(bk, st, new Date('2026-11-28T05:00:00Z'), [], dv));
  assert.deepStrictEqual(Object.keys(out.device), ['version', 'answersSheet', 'answersError', 'answersReadDay', 'waiting', 'answersName', 'answersPlain', 'answersRows']);
  assert.strictEqual(out.device.answersSheet, false); assert.strictEqual(out.device.answersError.length, 300);
  assert.strictEqual(out.device.answersReadDay, null); assert.strictEqual(out.device.waiting, 2);
  // the same device state later the same day: still an identical file, so the auto-sync skips the write
  const d2 = { version: 'v', answersSheet: true, answersError: '', answersReadDay: '2026-11-28', waiting: 0 };
  assert.strictEqual(C.unchanged(C.buildPayload(bk, st, new Date('2026-11-28T05:00:00Z'), [], d2), C.buildPayload(bk, st, new Date('2026-11-28T05:31:00Z'), [], d2)), true);
  assert.strictEqual(C.unchanged(C.buildPayload(bk, st, new Date('2026-11-28T05:00:00Z'), [], d2), C.buildPayload(bk, st, new Date('2026-11-29T05:31:00Z'), [], Object.assign({}, d2, { answersReadDay: '2026-11-29' }))), false, 'a new read day: write once');
  // answersReadDay survives validate (the phone's own wl.sync.v1)
  assert.strictEqual(C.validate({ answersReadDay: '2026-11-28' }).answersReadDay, '2026-11-28');
  assert.strictEqual(C.validate({ answersReadDay: 'x' }).answersReadDay, null);
});

t('517: the device block says when an app update is downloaded but not installed, if installing is allowed, and the last error', () => {
  const st = C.defaults(), bk = { app: 'wellness', stores: {} };
  const dv = { version: '0.1.20261127.1924', answersSheet: true, answersError: '', answersReadDay: '2026-11-28', waiting: 0, update: { waiting: '0.1.20261128.1915', allowed: false, error: 'install: waiting for a tap (notification)' + 'x'.repeat(300), other: 1 } };
  const out = JSON.parse(C.buildPayload(bk, st, new Date('2026-11-28T05:00:00Z'), [], dv));
  assert.deepStrictEqual(Object.keys(out.device.update), ['waiting', 'allowed', 'error']);
  assert.strictEqual(out.device.update.waiting, '0.1.20261128.1915'); assert.strictEqual(out.device.update.allowed, false);
  assert.strictEqual(out.device.update.error.length, 200);
  assert.strictEqual(JSON.parse(C.buildPayload(bk, st, new Date(), [], { version: 'v' })).device.update, undefined, 'none given: none written');
});

t('890: the device block carries the newest version the update checks saw and the day of the last check, only when sent', () => {
  const st = C.defaults(), bk = { app: 'wellness', stores: {} };
  const dv = { version: '0.1.20261218.1416', update: { waiting: '', allowed: true, error: '', seen: '0.1.20261219.0603' + 'x'.repeat(60), checkedDay: '2026-12-19' } };
  const u = JSON.parse(C.buildPayload(bk, st, new Date('2026-12-19T13:00:00Z'), [], dv)).device.update;
  assert.deepStrictEqual(Object.keys(u), ['waiting', 'allowed', 'error', 'seen', 'checkedDay']);
  assert.strictEqual(u.seen.length, 40); assert.strictEqual(u.checkedDay, '2026-12-19');
  const old = JSON.parse(C.buildPayload(bk, st, new Date(), [], { version: 'v', update: { waiting: '', allowed: true, error: '', seen: '', checkedDay: '19 Dec' } })).device.update;
  assert.deepStrictEqual(Object.keys(old), ['waiting', 'allowed', 'error'], 'empty seen and a bad day are left out');
  // day-level: two syncs the same day with nothing else changed stay identical (unchanged() can skip the write)
  const a = C.buildPayload(bk, st, new Date('2026-12-19T13:00:00Z'), [], dv), b = C.buildPayload(bk, st, new Date('2026-12-19T13:00:00Z'), [], JSON.parse(JSON.stringify(dv)));
  assert.strictEqual(a, b);
});

t('505: newestDataDay picks up Faith prayer answered, Cooking pantry added/updated, and Wisdom decision review timestamps', () => {
  const now = new Date(2026, 10, 28, 12, 0);
  const L = (m, d, h) => new Date(2026, m - 1, d, h).toISOString(); // local times: the same day in every zone
  assert.strictEqual(C.newestDataDay({
    'fc.v1': JSON.stringify({ prayers: [{ id: 'p1', at: L(11, 10, 12), text: 'Peace', answered: L(11, 27, 15) }] })
  }, now), '2026-11-27', 'Faith answered prayer timestamp counted');
  assert.strictEqual(C.newestDataDay({
    'wl.cook.v1': JSON.stringify({ pantry: [{ id: 'c1', name: 'Milk', added: L(11, 20, 12), updated: L(11, 26, 15) }], logs: [], plan: null })
  }, now), '2026-11-26', 'Cooking pantry added/updated timestamps counted');
  assert.strictEqual(C.newestDataDay({
    'wl.wisdom.v1': JSON.stringify({ zoomouts: [], principles: [], decisions: [{ id: 'd1', at: L(11, 1, 12), review: { at: L(11, 28, 10), date: '2026-11-28', outcome: 'As expected' } }] })
  }, now), '2026-11-28', 'Wisdom decision review timestamp counted');
});
t('545: plainAnswersFile spots a plain file picked instead of the Google Sheet; mergeRemote counts the answers it saw; device block carries them', () => {
  ['wellness-answers.csv', 'wellness-answers.CSV', 'answers.json', 'x.txt', 'wellness-answers.xlsx', ' a.tsv '].forEach((nm) => assert.ok(C.plainAnswersFile(nm), nm));
  ['wellness-answers', 'wellness-answers (1)', 'my csv answers', '', null].forEach((nm) => assert.ok(!C.plainAnswersFile(nm), String(nm)));
  const st = C.defaults();
  assert.strictEqual(C.mergeRemote(st, 'id,task,answer-json,at').total, 0, 'header only: 0');
  assert.strictEqual(C.mergeRemote(st, '').total, 0);
  const m = C.mergeRemote(st, 'id,task,answer-json,at\r\nr1,advice,"{""text"":""a""}",x\r\nr2,advice,"{""text"":""b""}",y\r\n');
  assert.strictEqual(m.total, 2); assert.strictEqual(m.fresh.length, 2);
  assert.strictEqual(C.mergeRemote(st, 'id,task,answer-json,at\r\nr1,advice,"{""text"":""a""}",x\r\n').total, 1, 'acked rows still count as seen');
  assert.strictEqual(C.mergeRemote(st, '{"answers":{"a":{"task":"x","answer":{}}}}').total, 1);
  const dv = C.deviceInfo({ version: 'v', answersSheet: true, answersName: 'wellness-answers.csv', answersPlain: true, answersRows: 0 });
  assert.strictEqual(dv.answersName, 'wellness-answers.csv'); assert.strictEqual(dv.answersPlain, true); assert.strictEqual(dv.answersRows, 0);
  assert.strictEqual(C.deviceInfo({ version: 'v' }).answersRows, null, 'unknown stays null');
  assert.strictEqual(C.validate({ answersRows: 3 }).answersRows, 3);
  assert.strictEqual(C.validate({ answersRows: -1 }).answersRows, null);
  assert.strictEqual(C.validate({ answersRows: 'x' }).answersRows, null);
});
t('558: newestDataDay counts edited journal entries, edited autopilot notes, and Cooking planner chat/updates', () => {
  const now = new Date(2026, 11, 8, 12, 0);
  const L = (m, d, h) => new Date(2026, m - 1, d, h).toISOString();
  assert.strictEqual(C.newestDataDay({
    'fc.v1': JSON.stringify({ journal: [{ id: 'j1', at: L(11, 20, 12), edited: L(12, 7, 15), text: 'Updated' }] })
  }, now), '2026-12-07', 'edited journal entry timestamp counted');
  assert.strictEqual(C.newestDataDay({
    'wl.notes.v1': JSON.stringify({ notes: [{ id: 'n1', at: L(11, 22, 12), edited: L(12, 8, 9), text: 'Clarified note' }] })
  }, now), '2026-12-08', 'edited autopilot note timestamp counted');
  assert.strictEqual(C.newestDataDay({
    'wl.cook.v1': JSON.stringify({ logs: [], pantry: [], planner: { updated: L(12, 6, 18), chat: [{ id: 'm1', who: 'me', at: L(12, 8, 10), text: 'Party Saturday' }] } })
  }, now), '2026-12-08', 'Cooking planner chat timestamp counted');
  assert.strictEqual(C.newestDataDay({
    'wl.cook.v1': JSON.stringify({ logs: [], pantry: [], planner: { updated: L(12, 6, 18), chat: [] } })
  }, now), '2026-12-06', 'Cooking planner updated timestamp counted');
});
console.log(n + ' sync tests passed');

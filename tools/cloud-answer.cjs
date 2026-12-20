#!/usr/bin/env node
/* Cloud runs answering the phone's queued Claude requests (cloud-plan.md task B / 34; pc/prompts/README.md).
   Work in a private scratch dir OUTSIDE the repo: the sync file and answers are his data.

   1. node tools/cloud-answer.cjs prepare <wellness-sync.json> <work> [<sheet-export.csv>]
      Lists the requests not yet acked (and not already answered in the sheet); writes <work>/<id>.prompt.md (the same prompt the PC link would run,
      advice/weekly-plan with the same 14-day summary, made from the synced data) and <work>/requests.json.
   2. Answer each prompt as it says (one JSON object) into <work>/answers/<id>.json, or {"error": "..."}.
   3. node tools/cloud-answer.cjs rows <wellness-sync.json> <work> [<sheet-export.csv>]
      Writes <work>/rows.json: the full wellness-answers sheet (header, rows still unacked, new answers, then blank
      rows over any old ones), ready for Sheets update_values on Sheet1!A1:D<rows.length>.
   4. node tools/cloud-answer.cjs pc-file <wellness-sync.json> <work> [<the PC's current cloud-answers.json>]
      Writes <work>/cloud-answers.json for the PC link's progress folder (WELLNESS_PROGRESS; main PC: Google Drive
      "Wellness (private)/wellness-progress"); the phone takes it through the PC link.
   5. node tools/cloud-answer.cjs cook-weekly <wellness-sync.json> <work>: the Cooking planner's Monday message
      (<work>/cc-<monday>.prompt.md); answer it into <work>/answers/cc-<monday>.json before step 3/4.
   A parenting guide nobody asked for (858): <work>/answers/guide-<slug>.json ({id, title, intro, sections}) before step 3;
      it shows under Parenting > Your guides and its row stays until the phone takes it.
   Notes he left for the autopilot (wl.notes.v1): after reading them,
      node tools/cloud-answer.cjs ack-notes <wellness-sync.json> <work> [<replies.json>]
   adds a notes-ack answer (before step 3) so the phone shows "Read by the autopilot" on each; replies.json
   ({noteId: "one line: what was done"}) shows that line under the note ("Autopilot: ...").
   6. node tools/cloud-answer.cjs doc <work>  (after 3): <work>/answers-doc.txt, the same rows as text for the Google Doc
      wellness-answers-doc (846: the phone reads that Doc's PDF; Drive gives it nothing else for Google files). */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const A = require(path.join(ROOT, 'app/www/lib/activity.js'));
const C = require(path.join(ROOT, 'app/www/lib/sync-core.js'));
const HEADER = ['id', 'task', 'answer-json', 'at'];
let cachedPy = null;
function pythonBin() {
  if (cachedPy) return cachedPy;
  const cands = process.platform === 'win32' ? ['python', 'python3'] : ['python3', 'python'];
  for (const c of cands) { if (spawnSync(c, ['--version'], { stdio: 'ignore' }).status === 0) return (cachedPy = c); }
  return (cachedPy = cands[0]);
}

function readSync(file) {
  const raw = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  const o = JSON.parse(raw);
  if (!o || o.app !== 'wellness' || typeof o.stores !== 'object') throw new Error(file + ' is not a wellness sync file');
  return o;
}
function states(sync) {
  const out = {};
  for (const k of Object.keys(sync.stores || {})) { try { out[k] = JSON.parse(sync.stores[k]); } catch (e) { /* skip odd */ } }
  return out;
}
function answeredIds(csvFile) {
  if (!csvFile || !fs.existsSync(csvFile)) return new Set();
  const ans = C.rowsToAnswers(C.parseCsv(fs.readFileSync(csvFile, 'utf8')));
  return new Set(Object.keys(ans));
}
function pending(sync, csvFile) {
  const acked = new Set(Array.isArray(sync.acked) ? sync.acked : []);
  const already = answeredIds(csvFile);
  return (Array.isArray(sync.requests) ? sync.requests : []).filter((r) => r && r.id && r.task && !acked.has(r.id) && !already.has(r.id));
}

function prepare(syncFile, work, csvOrNow, maybeNow) {
  const csvFile = csvOrNow instanceof Date ? null : csvOrNow;
  const now = csvOrNow instanceof Date ? csvOrNow : maybeNow;
  const sync = readSync(syncFile), st = states(sync), reqs = pending(sync, csvFile);
  fs.mkdirSync(path.join(work, 'answers'), { recursive: true });
  const journalText = !!(st['wl.pc.v1'] && st['wl.pc.v1'].journalText);
  const events = A.collect(st, { journalText }, now || new Date());
  const payload = { events, requests: reqs, work: path.resolve(work) };
  if (now instanceof Date && !isNaN(now.getTime())) payload.now = now.toISOString();
  const filled = reqs.length ? JSON.parse(execFileSync(pythonBin(), [path.join(__dirname, 'cloud_prompts.py')], {
    input: JSON.stringify(payload), encoding: 'utf8', maxBuffer: 64 << 20
  })) : {};
  const list = reqs.map((r) => {
    const f = filled[r.id] || { error: 'not filled' };
    const item = { id: r.id, task: r.task, at: r.at, tools: f.tools || '', prompt: f.prompt ? r.id + '.prompt.md' : null, error: f.error || null };
    if (f.prompt) fs.writeFileSync(path.join(work, r.id + '.prompt.md'), f.prompt + '\n');
    return item;
  });
  fs.writeFileSync(path.join(work, 'requests.json'), JSON.stringify(list, null, 1));
  return list;
}

/* The notes not yet read by the autopilot -> <work>/answers/notes-ack-<stamp>.json ({ids, at[, replies]}); [] when none.
   replies (optional): {noteId: "one line"}, the run's answer to a note (what was done), shown under it on the phone;
   a reply can go to a note read earlier too. Replies to notes that aren't in the file are left out. */
function ackNotes(syncFile, work, now, replies) {
  const st = states(readSync(syncFile)), notes = st['wl.notes.v1'] && Array.isArray(st['wl.notes.v1'].notes) ? st['wl.notes.v1'].notes : [];
  const rp = {};
  for (const n of notes) {
    const r = n && n.id && replies && typeof replies[n.id] === 'string' ? replies[n.id].replace(/\s+/g, ' ').trim().slice(0, 300) : '';
    if (r && r !== n.reply) rp[String(n.id)] = r;
  }
  const ids = notes.filter((n) => n && n.id && (!n.read || rp[n.id])).map((n) => String(n.id));
  if (!ids.length) return { id: null, ids, replies: 0 };
  const at = (now || new Date()).toISOString(), id = 'notes-ack-' + at.replace(/[^0-9]/g, '').slice(0, 14);
  fs.mkdirSync(path.join(work, 'answers'), { recursive: true });
  const ans = { ids, at }; if (Object.keys(rp).length) ans.replies = rp;
  fs.writeFileSync(path.join(work, 'answers', id + '.json'), JSON.stringify(ans));
  return { id, ids, replies: Object.keys(rp).length };
}

function rows(syncFile, work, csvFile, now) {
  const sync = readSync(syncFile), acked = new Set(Array.isArray(sync.acked) ? sync.acked : []);
  const tasks = {}; for (const r of Array.isArray(sync.requests) ? sync.requests : []) if (r && r.id) tasks[r.id] = r.task;
  const dir0 = path.join(work, 'answers');
  for (const f of fs.existsSync(dir0) ? fs.readdirSync(dir0) : []) if (/^notes-ack-\d+\.json$/.test(f)) tasks[f.slice(0, -5)] = 'notes-ack';
  // the Cooking planner's weekly message (cook-weekly): an answer nobody asked for, shown in the chat
  for (const f of fs.existsSync(dir0) ? fs.readdirSync(dir0) : []) if (/^cc-\d{4}-\d\d-\d\d\.json$/.test(f)) tasks[f.slice(0, -5)] = 'cook-chat';
  // 858: a parenting guide for the Parenting page (nobody asked for it): answers/guide-<slug>.json, {id, title, intro, sections}
  for (const f of fs.existsSync(dir0) ? fs.readdirSync(dir0) : []) if (/^guide-[a-z0-9-]{1,40}\.json$/.test(f)) tasks[f.slice(0, -5)] = 'coach-guide';
  const old = csvFile && fs.existsSync(csvFile) ? C.parseCsv(fs.readFileSync(csvFile, 'utf8')) : [];
  const oldData = old.filter((r, i) => !(i === 0 && String(r[0]).trim().toLowerCase() === 'id'));
  const dir = path.join(work, 'answers'), fresh = [], problems = [];
  const at = (now || new Date()).toISOString();
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort() : []) {
    const id = f.slice(0, -5);
    if (!tasks[id]) { problems.push(id + ': not a request in the sync file'); continue; }
    if (acked.has(id)) continue; // the phone already has an answer for it
    let obj;
    try { obj = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { problems.push(id + ': not JSON (' + e.message + ')'); continue; }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) { problems.push(id + ': not one JSON object'); continue; }
    const cell = typeof obj.error === 'string' && Object.keys(obj).length === 1 ? { task: tasks[id], error: obj.error.slice(0, 400) } : { task: tasks[id], answer: obj };
    fresh.push([id, tasks[id], JSON.stringify(cell), at]);
  }
  const freshIds = new Set(fresh.map((r) => r[0]));
  // 499: rows over 8 days old go even if never acked: the phone drops answers over a week old that it isn't waiting
  // for (pc.js deliver; a request itself expires after 7 days), so they could only pile up while the sheet isn't chosen
  const tooOld = (now || new Date()).getTime() - 8 * 864e5;
  const kept = oldData.filter((r) => r[0] && !acked.has(String(r[0]).trim()) && !freshIds.has(String(r[0]).trim()) && (String(r[1]).trim() === 'coach-guide' || !(Date.parse(r[3]) < tooOld))) // 858: a guide waits until the phone takes it
    .map((r) => [0, 1, 2, 3].map((i) => String(r[i] == null ? '' : r[i])));
  const out = [HEADER].concat(kept, fresh);
  while (out.length < oldData.length + 1) out.push(['', '', '', '']);
  // what the phone will read back from this sheet (a check that every cell parses)
  const csv = out.map((r) => r.map((c) => /[",\n\r]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c).join(',')).join('\n');
  const back = C.rowsToAnswers(C.parseCsv(csv));
  for (const r of fresh) if (!back[r[0]]) problems.push(r[0] + ': does not read back');
  fs.writeFileSync(path.join(work, 'rows.json'), JSON.stringify(out));
  return { rows: out, kept: kept.length, added: fresh.length, dropped: oldData.filter((r) => r[0]).length - kept.length, problems };
}

/* 553: the Cooking planner's weekly message: the cook-chat prompt filled from the phone's own planner (who eats,
   the week, the chat so far) with a note asking Claude to open this week's planning. Writes <work>/cc-<monday>.prompt.md
   and returns its id; null when the phone already has it (acked) or the planner isn't in the sync file. */
function cookWeekly(syncFile, work, now) {
  now = now || new Date();
  const sync = readSync(syncFile), st = states(sync), ck = st['wl.cook.v1'];
  if (!ck) return null;
  global.WLDates = require(path.join(ROOT, 'app/www/lib/dates.js'));
  const K = require(path.join(ROOT, 'app/www/modules/cook/cook-core.js'));
  const P = require(path.join(ROOT, 'app/www/modules/cook/cook-plan.js'));
  const s = K.validate(ck) || K.defaults();
  K.ensureWeekPlan(s, now);
  const id = 'cc-' + K.weekDays(now)[0];
  if ((sync.acked || []).includes(id)) return null;
  const inp = P.chatInput(s, now, {});
  inp.messages.push({ who: 'app', text: '(No message from him: this is the app\'s weekly start. It is the start of a new week. Greet him in one line, say in one or two lines how last week looked if you can tell, then ask what is different this week: who is eating, which meals Mama cooks, parties or days out. If you know enough from the chat, also send a draft plan for this week in `plan`.)', at: now.toISOString() });
  fs.mkdirSync(path.join(work, 'answers'), { recursive: true });
  const filled = JSON.parse(execFileSync(pythonBin(), [path.join(__dirname, 'cloud_prompts.py')], {
    input: JSON.stringify({ events: [], requests: [{ id, task: 'cook-chat', input: inp }], work: path.resolve(work), now: now.toISOString() }), encoding: 'utf8', maxBuffer: 64 << 20
  }))[id];
  if (!filled || !filled.prompt) throw new Error('cook-weekly: ' + ((filled && filled.error) || 'not filled'));
  fs.writeFileSync(path.join(work, id + '.prompt.md'), filled.prompt + '\n');
  return id;
}

/* 553: the same answers for the PC (<progress folder>\cloud-answers.json, served at /v1/answers), so the
   phone gets them through the PC link even when it can't read the Drive answers sheet. Keeps the old file's
   entries the phone hasn't acked (and under 8 days old), adds this run's. Writes <work>/cloud-answers.json. */
function pcFile(syncFile, work, oldFile, now) {
  const r = rows(syncFile, work, null, now), acked = new Set(readSync(syncFile).acked || []);
  let old = {};
  try { old = (JSON.parse(fs.readFileSync(oldFile, 'utf8')) || {}).answers || {}; } catch (e) { old = {}; }
  const tooOld = (now || new Date()).getTime() - 8 * 864e5, out = {};
  for (const id of Object.keys(old)) if (!acked.has(id) && old[id] && typeof old[id] === 'object' && !(Date.parse(old[id].at) < tooOld)) out[id] = old[id];
  for (const row of r.rows.slice(1)) if (row[0]) { const cell = JSON.parse(row[2]); cell.at = row[3]; out[row[0]] = cell; }
  const file = path.join(work, 'cloud-answers.json');
  fs.writeFileSync(file, JSON.stringify({ answers: out }));
  return { file, count: Object.keys(out).length, problems: r.problems };
}

/* 665: update a freshly downloaded wellness-sync.json for Drive in place (Step 3f): keeps every field of syncFile
   untouched except `answers`, merges unacked <8-day answers from existing `sync.answers` + sheet rows + new
   <work>/answers/*.json, and prunes acked or >8-day-old entries. Validates with WLSyncCore.describeBackup. */
function syncAnswerFile(syncFile, work, csvFile, now, outFile) {
  now = now || new Date();
  const sync = readSync(syncFile), acked = new Set(Array.isArray(sync.acked) ? sync.acked : []);
  const r = rows(syncFile, work, csvFile, now);
  const tooOld = now.getTime() - 8 * 864e5;
  const old = sync.answers && typeof sync.answers === 'object' && !Array.isArray(sync.answers) ? sync.answers : {};
  const merged = {};
  let dropped = 0, kept = 0, added = 0;
  for (const id of Object.keys(old)) {
    const v = old[id];
    if (acked.has(id) || !v || typeof v !== 'object' || Array.isArray(v) || Date.parse(v.at) < tooOld) { dropped++; continue; }
    merged[id] = v; kept++;
  }
  for (const row of r.rows.slice(1)) {
    if (!row[0]) continue;
    const cell = JSON.parse(row[2]);
    cell.at = row[3];
    if (!merged[row[0]]) added++;
    merged[row[0]] = cell;
  }
  if (Object.keys(merged).length) sync.answers = merged;
  else delete sync.answers;
  const text = JSON.stringify(sync, null, 1);
  C.describeBackup(text);
  const file = outFile || path.join(work, 'wellness-sync.updated.json');
  fs.writeFileSync(file, text);
  return { file, count: Object.keys(merged).length, kept, added, dropped, problems: r.problems };
}

/* One plain line about the phone's side of the answers channel (493: sync files from newer apps carry `device`), so a
   run sees at once why answers it wrote never got acked. */
function phoneLine(sync) {
  const d = sync && sync.device;
  if (!d || typeof d !== 'object') return 'PHONE: no device info (app older than 0.1.20261128.13xx)';
  const bits = ['app ' + (d.version || '?')];
  if (!d.answersSheet) bits.push('answers sheet NOT chosen (Settings > Sync with Google Drive > Choose answers sheet): cloud answers cannot reach the phone');
  else bits.push('answers sheet chosen' + (d.answersName ? ' (' + d.answersName + ')' : '') + ', last read ' + (d.answersReadDay || 'never') +
    (d.answersRows != null ? ', ' + d.answersRows + ' answer row(s) in it' : ''));
  // 545: a plain file next to the sheet (wellness-answers.csv) reads fine and never changes: answers can't arrive
  if (d.answersSheet && (d.answersPlain || C.plainAnswersFile(d.answersName))) bits.push('WRONG ANSWERS FILE: the phone reads the plain file ' + JSON.stringify(d.answersName) + ', not the Google Sheet wellness-answers (Settings > Sync with Google Drive > Change answers sheet)');
  if (d.answersError) bits.push('answers error: ' + d.answersError);
  // 846: the Sheet reaches the phone only as a cut-off PDF; the Doc wellness-answers-doc is the channel that works
  if (d.answersSheet && d.answersName && !/answers-doc/i.test(d.answersName) && !(d.answersPlain || C.plainAnswersFile(d.answersName)))
    bits.push('NOT THE DOC: the phone reads ' + JSON.stringify(d.answersName) + '; answers reach it only through the Google Doc wellness-answers-doc (he picks it in Settings > Sync with Google Drive > Change answers sheet; app 0.1.20261217.1905+)');
  if (d.waiting) bits.push(d.waiting + ' request(s) waiting on the phone');
  const u = d.update;
  if (u && typeof u === 'object') {
    if (u.waiting) bits.push('UPDATE ' + u.waiting + ' downloaded but not installed' + (u.allowed === false ? ' (installing updates is NOT allowed on the phone: Settings > App updates > Allow updates)' : ''));
    else if (u.allowed === false) bits.push('installing updates is NOT allowed on the phone');
    if (u.error) bits.push('update error: ' + u.error);
    // 890: what the phone's last update check saw (app 0.1.20261219.2356+); a newer build seen but not waiting = still downloading or failed
    if (u.seen || u.checkedDay) {
      const behind = u.seen && u.seen !== d.version && u.seen !== u.waiting;
      bits.push('update check ' + (u.checkedDay || 'day unknown') + ': saw ' + (u.seen || 'nothing') + (behind ? ' (NEWER than the app, not downloaded yet)' : ''));
    } else if (d.version) bits.push('update check: not reported (app older than 0.1.20261219.2356)');
  }
  return 'PHONE: ' + bits.join('; ');
}

/* 496: sheet rows the phone should have taken by now but hasn't acked, although it says it reads the sheet fine:
   a parse/merge bug on the phone to chase (not "he hasn't chosen the sheet"). One line per row, [] when none. */
function stuckLines(sync, csvFile, now) {
  const d = sync && sync.device;
  if (!d || !d.answersSheet || !d.answersReadDay || !csvFile || !fs.existsSync(csvFile)) return [];
  const plain = !!d.answersPlain || C.plainAnswersFile(d.answersName);
  now = now || new Date();
  const day = (t) => { const x = new Date(t); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (d.answersReadDay !== day(now) && d.answersReadDay !== day(yesterday)) return [];
  const acked = new Set(Array.isArray(sync.acked) ? sync.acked : []);
  return C.parseCsv(fs.readFileSync(csvFile, 'utf8'))
    .filter((r, i) => !(i === 0 && String(r[0]).trim().toLowerCase() === 'id'))
    .filter((r) => r[0] && String(r[1]).trim() !== 'notes-ack' && !acked.has(String(r[0]).trim()) && Date.parse(r[3]) < now.getTime() - 864e5)
    .map((r) => 'STUCK ' + String(r[0]).trim() + ' (' + String(r[1]).trim() + ', in the sheet since ' + r[3] + ')' + (plain ? ': the phone reads the plain file ' + JSON.stringify(d.answersName) + ', not this sheet (wrong file chosen)'
      : ': the phone reads the sheet (last ' + d.answersReadDay + ') but has not taken it'));
}

/* 846: Drive on his phone gives Google files only as PDF (from Dec 2026), and a Sheet's PDF cuts the answer cells off.
   So the same rows also go into the Google Doc "wellness-answers-doc" as text that survives a PDF: the {"rows":[...]}
   JSON the phone's Sync.java builds, ASCII only and with no spaces (\u0020 / \uXXXX escapes inside strings), between
   "WLA1:<length>:" and ":END", in 60-character lines. Whitespace anywhere is ignored when it is read back
   (Sync.wlaPayload), so PDF line breaks and page breaks don't matter, and the length catches a cut-off copy. */
const WLA = 'WLA1:';
const DOC_HEAD = 'Wellness answers for the app (the autopilot writes this page; the app reads it through Drive). Please don\'t edit.';
function wlaEncode(rowsArr) {
  const data = rowsArr.filter((r, i) => r && r[0] && !(i === 0 && String(r[0]).trim().toLowerCase() === 'id' && String(r[1]).trim().toLowerCase() === 'task'))
    .map((r) => ({ id: String(r[0]).trim(), task: String(r[1] || '').trim(), raw: String(r[2] || '').trim(), at: String(r[3] || '').trim() }))
    .filter((r) => r.id && r.raw);
  const json = JSON.stringify({ rows: data }).replace(/[^\x21-\x7e]/g, (ch) => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'));
  const body = WLA + json.length + ':' + json + ':END';
  const lines = [];
  for (let i = 0; i < body.length; i += 60) lines.push(body.slice(i, i + 60));
  return DOC_HEAD + '\n' + lines.join('\n');
}
/* The reader (same rules as Sync.wlaPayload): the JSON text, or null. */
function wlaDecode(text) {
  const s = String(text || '').replace(/[\s\u00a0\u200b\ufeff]+/g, '');
  const a = s.indexOf(WLA); if (a < 0) return null;
  const c = s.indexOf(':', a + WLA.length); if (c < 0) return null;
  const n = Number(s.slice(a + WLA.length, c)); if (!Number.isInteger(n) || n < 2) return null;
  const json = s.slice(c + 1, c + 1 + n);
  if (s.slice(c + 1 + n, c + 5 + n) !== ':END' || !json.startsWith('{"rows":[') || !json.endsWith(']}')) return null;
  return json;
}
function doc(work) {
  const rowsFile = path.join(work, 'rows.json');
  if (!fs.existsSync(rowsFile)) throw new Error('run rows first (no ' + rowsFile + ')');
  const out = JSON.parse(fs.readFileSync(rowsFile, 'utf8'));
  const text = wlaEncode(out), problems = [];
  const back = wlaDecode(text);
  const state = { requests: [], acked: [] };
  const merged = back ? C.mergeRemote(state, back) : null;
  const want = out.filter((r, i) => i > 0 && r[0] && r[2]).map((r) => String(r[0]).trim());
  if (!merged || merged.badRemote) problems.push('the doc text does not read back');
  else for (const id of want) if (!state.answers[id]) problems.push(id + ': not in the doc read back');
  fs.writeFileSync(path.join(work, 'answers-doc.txt'), text);
  return { file: path.join(work, 'answers-doc.txt'), count: want.length, chars: text.length, problems };
}

module.exports = { wlaEncode, wlaDecode, doc, prepare, rows, pcFile, syncAnswerFile, cookWeekly, ackNotes, pending, phoneLine, stuckLines, HEADER };

if (require.main === module) {
  const [cmd, syncFile, work, csv, extra] = process.argv.slice(2); // ack-notes: 4th is replies JSON; sync-file: 5th is optional outFile
  if (cmd === 'prepare' && syncFile && work) {
    const l = prepare(syncFile, work, csv);
    console.log(phoneLine(readSync(syncFile)));
    for (const x of stuckLines(readSync(syncFile), csv)) console.log(x);
    if (!l.length) console.log('No requests waiting.');
    for (const x of l) console.log(x.id + '  ' + x.task + '  ' + (x.error ? 'ERROR ' + x.error : path.join(work, x.prompt)) + (x.tools ? '  (web: ' + x.tools + ')' : ''));
  } else if (cmd === 'ack-notes' && syncFile && work) {
    const r = ackNotes(syncFile, work, undefined, csv ? JSON.parse(fs.readFileSync(csv, 'utf8')) : undefined);
    console.log(r.id ? r.id + ': ' + r.ids.length + ' note(s) marked read' + (r.replies ? ', ' + r.replies + ' reply(ies)' : '') : 'No unread notes.');
  } else if (cmd === 'rows' && syncFile && work) {
    const r = rows(syncFile, work, csv);
    console.log('rows.json: ' + r.rows.length + ' rows (kept ' + r.kept + ', added ' + r.added + ', dropped ' + r.dropped + '); range Sheet1!A1:D' + r.rows.length);
    for (const p of r.problems) console.log('PROBLEM ' + p);
    if (r.problems.length) process.exitCode = 1;
  } else if (cmd === 'doc' && syncFile) {
    // 846: after rows: node tools/cloud-answer.cjs doc <work>  (the work dir is the only argument)
    const r = doc(syncFile);
    console.log(r.file + ': ' + r.count + ' answer(s), ' + r.chars + ' chars, for the Google Doc wellness-answers-doc');
    for (const p of r.problems) console.log('PROBLEM ' + p);
    if (r.problems.length) process.exitCode = 1;
  } else if (cmd === 'cook-weekly' && syncFile && work) {
    const id = cookWeekly(syncFile, work);
    console.log(id ? 'Weekly cooking message: answer ' + path.join(work, id + '.prompt.md') + ' into ' + path.join(work, 'answers', id + '.json') : 'Weekly cooking message: already sent this week (or no Cooking data).');
  } else if (cmd === 'pc-file' && syncFile && work) {
    // csv here: the PC's current cloud-answers.json (staged), if any
    const r = pcFile(syncFile, work, csv);
    console.log(r.file + ': ' + r.count + ' answer(s) for the PC (cloud-answers.json in the PC link\'s progress folder)');
    for (const p of r.problems) console.log('PROBLEM ' + p);
    if (r.problems.length) process.exitCode = 1;
  } else if (cmd === 'sync-file' && syncFile && work) {
    const r = syncAnswerFile(syncFile, work, csv, undefined, extra);
    console.log(r.file + ': ' + r.count + ' answer(s) merged (kept ' + r.kept + ', added ' + r.added + ', dropped ' + r.dropped + ')');
    for (const p of r.problems) console.log('PROBLEM ' + p);
    if (r.problems.length) process.exitCode = 1;
  } else {
    console.log('usage: node tools/cloud-answer.cjs prepare <wellness-sync.json> <work> [<sheet.csv>]\n'
      + '       node tools/cloud-answer.cjs rows <wellness-sync.json> <work> [<sheet.csv>]\n'
      + '       node tools/cloud-answer.cjs sync-file <wellness-sync.json> <work> [<sheet.csv>] [<out.json>]');
    process.exitCode = 2;
  }
}

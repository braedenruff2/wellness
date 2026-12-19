/* Pure logic for Google Drive sync (wellness-sync.json): 30-min auto-sync throttle, reading cloud answers
   before writing, keeping answers locally until shown, writing acked ids, and building the backup+requests JSON.
   Tested directly in Node (tests/sync.cjs) and used by lib/sync.js in the browser/WebView. */
(function (root) {
  'use strict';
  var AUTO_MS = 30 * 60 * 1000;
  var MAX_ACKED = 200;
  var MAX_REQUESTS = 50;

  function defaults() {
    return { requests: [], answers: {}, acked: [], lastSync: null, lastAuto: null, lastError: null, answersError: null, answersReadDay: null, answersRows: null };
  }

  function newId(now) {
    return 'r' + (now ? now.getTime() : Date.now()).toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  /* Automatic sync (on app open or background) runs at most once every 30 minutes. */
  function autoDue(state, now) {
    now = now || new Date();
    var nowMs = now.getTime();
    var ls = state && state.lastSync ? Date.parse(state.lastSync) : 0;
    var la = state && state.lastAuto ? Date.parse(state.lastAuto) : 0;
    var last = Math.max(isNaN(ls) ? 0 : ls, isNaN(la) ? 0 : la);
    return !last || nowMs < last || nowMs - last >= AUTO_MS;
  }

  /* Add a cloud request {id, task, input, at} to the queue. */
  function enqueue(state, task, input, now, id) {
    now = now || new Date();
    state.requests = Array.isArray(state.requests) ? state.requests : [];
    var req = {
      id: String(id || newId(now)).slice(0, 60),
      task: String(task || '').slice(0, 60),
      input: input && typeof input === 'object' ? input : {},
      at: now.toISOString()
    };
    state.requests.push(req);
    if (state.requests.length > MAX_REQUESTS) state.requests.splice(0, state.requests.length - MAX_REQUESTS);
    return req;
  }

  function cancelRequest(state, id) {
    if (!Array.isArray(state.requests)) return;
    state.requests = state.requests.filter(function (r) { return r && r.id !== id; });
  }

  /* RFC-4180 CSV parser (handles quotes, doubled quotes, commas & newlines inside quotes, BOM, CRLF/LF/CR). */
  function parseCsv(text) {
    var s = String(text || '');
    if (s.charCodeAt(0) === 0xFEFF) s = s.slice(1);
    var rows = [], row = [], cell = '', inQ = false, has = false;
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (inQ) {
        if (c === '"') {
          if (i + 1 < s.length && s.charAt(i + 1) === '"') { cell += '"'; i++; }
          else inQ = false;
        } else cell += c;
      } else {
        if (c === '"' && !cell.length) { inQ = true; has = true; }
        else if (c === ',') { row.push(cell); cell = ''; has = true; }
        else if (c === '\r' || c === '\n') {
          if (c === '\r' && i + 1 < s.length && s.charAt(i + 1) === '\n') i++;
          if (has || cell.length || row.length) { row.push(cell); rows.push(row); }
          row = []; cell = ''; has = false;
        } else { cell += c; has = true; }
      }
    }
    if (has || cell.length || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  /* Converts sheet rows ({id, task, raw, at} or CSV arrays [id, task, raw, at]) into an answers map.
     Malformed JSON in one row is skipped safely so other answers still arrive. */
  function rowsToAnswers(rows) {
    var out = {};
    if (!Array.isArray(rows)) return out;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i], id, task, raw, at;
      if (Array.isArray(r)) {
        if (r.length < 3) continue;
        id = String(r[0] || '').trim();
        task = String(r[1] || '').trim();
        raw = String(r[2] || '').trim();
        at = r.length > 3 ? String(r[3] || '').trim() : '';
        if (i === 0 && id.toLowerCase() === 'id' && task.toLowerCase() === 'task') continue;
      } else if (r && typeof r === 'object') {
        id = String(r.id || '').trim();
        task = String(r.task || '').trim();
        raw = String(r.raw || '').trim();
        at = String(r.at || '').trim();
      } else continue;
      if (!id || !raw) continue;
      var obj;
      try { obj = JSON.parse(raw); } catch (e) { continue; }
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) continue;
      var entry;
      if ((obj.answer && typeof obj.answer === 'object') || typeof obj.error === 'string') {
        entry = Object.assign({}, obj);
        if (!entry.task && task) entry.task = task;
        if (!entry.at && at) entry.at = at;
      } else {
        entry = { task: task, answer: obj };
        if (at) entry.at = at;
      }
      out[id] = entry;
    }
    return out;
  }

  /* Read the existing Drive file (or exported answers sheet CSV / {"rows":[...]}) before writing:
     take any new `answers` (keyed by request id) not yet acked, store them in state.answers until shown,
     add their ids to state.acked, and drop answered requests. */
  function mergeRemote(state, remoteText) {
    state.requests = Array.isArray(state.requests) ? state.requests : [];
    state.answers = state.answers && typeof state.answers === 'object' && !Array.isArray(state.answers) ? state.answers : {};
    state.acked = Array.isArray(state.acked) ? state.acked : [];
    var raw = String(remoteText || '');
    if (raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);
    raw = raw.trim();
    if (!raw) return { fresh: [], badRemote: false, total: 0 };
    var ans = null;
    if (raw.charAt(0) === '{') {
      var remote;
      try { remote = JSON.parse(raw); } catch (e) { return { fresh: [], badRemote: true, total: 0 }; }
      if (!remote || typeof remote !== 'object') return { fresh: [], badRemote: true, total: 0 };
      ans = {};
      if (remote.answers && typeof remote.answers === 'object' && !Array.isArray(remote.answers)) {
        Object.assign(ans, remote.answers);
      }
      if (Array.isArray(remote.rows)) {
        Object.assign(ans, rowsToAnswers(remote.rows));
      }
    } else {
      ans = rowsToAnswers(parseCsv(raw));
    }
    var fresh = [], total = 0;
    if (ans && typeof ans === 'object' && !Array.isArray(ans)) {
      total = Object.keys(ans).filter(function (id) { return id && ans[id] != null; }).length;
      Object.keys(ans).forEach(function (id) {
        if (!id || ans[id] == null) return;
        if (state.acked.indexOf(id) < 0) {
          state.answers[id] = ans[id];
          state.acked.push(id);
          fresh.push(id);
        }
        state.requests = state.requests.filter(function (r) { return r && r.id !== id; });
      });
      if (state.acked.length > MAX_ACKED) state.acked = state.acked.slice(-MAX_ACKED);
    }
    return { fresh: fresh, badRemote: false, total: total };
  }

  /* The answers channel only works with the Google Sheet "wellness-answers" (cloud runs write its rows). Drive also
     shows plain files next to it (an old wellness-answers.csv that never changes): picking one of those reads fine
     but never brings an answer, so the app says so (545). A Google Sheet's name has no extension. */
  function plainAnswersFile(name) {
    return /\.(csv|tsv|json|txt|xlsx?|ods)$/i.test(String(name || '').trim());
  }

  /* Take (and remove) a stored cloud answer once it has been shown. */
  function takeAnswer(state, id) {
    if (!state || !state.answers || !(id in state.answers)) return null;
    var v = state.answers[id];
    delete state.answers[id];
    return v;
  }

  /* Build the Drive file JSON: same shape as "Save a backup" plus `requests` and `acked`. */
  /* device (493): what a cloud run can't otherwise see about the phone's side of the channel: app version, whether
     the answers sheet is chosen, its last read error and the (local) day it was last read fine. Day-level on purpose,
     so an unchanged phone still skips identical writes (unchanged()) within a day. Nothing personal.
     update (517): an app update downloaded but not installed, whether Android allows installing, the last install error. */
  function deviceInfo(device) {
    if (!device || typeof device !== 'object') return null;
    return {
      version: typeof device.version === 'string' ? device.version.slice(0, 40) : '',
      answersSheet: !!device.answersSheet,
      answersError: typeof device.answersError === 'string' ? device.answersError.slice(0, 300) : '',
      answersReadDay: typeof device.answersReadDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(device.answersReadDay) ? device.answersReadDay : null,
      waiting: Math.max(0, Math.floor(+device.waiting || 0)),
      // 545: which file the phone reads answers from and how many answers it held last time, so a run can tell
      // "reads the wrong file" (a plain .csv, 0 rows) from "reads the sheet but doesn't take them"
      answersName: typeof device.answersName === 'string' ? device.answersName.slice(0, 80) : '',
      answersPlain: !!device.answersPlain,
      answersRows: device.answersRows == null || isNaN(+device.answersRows) ? null : Math.max(0, Math.floor(+device.answersRows)),
      update: device.update && typeof device.update === 'object' ? {
        waiting: typeof device.update.waiting === 'string' ? device.update.waiting.slice(0, 40) : '',
        allowed: device.update.allowed !== false,
        error: typeof device.update.error === 'string' ? device.update.error.slice(0, 200) : '',
        // 890: only when the app sends them (older apps don't), so older blocks keep their shape
        seen: typeof device.update.seen === 'string' && device.update.seen ? device.update.seen.slice(0, 40) : undefined,
        checkedDay: typeof device.update.checkedDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(device.update.checkedDay) ? device.update.checkedDay : undefined
      } : undefined
    };
  }

  function buildPayload(backupObj, state, now, extraRequests, device) {
    now = now || new Date();
    var out = {
      app: (backupObj && backupObj.app) || 'wellness',
      exported: now.toISOString(),
      stores: backupObj && backupObj.stores && typeof backupObj.stores === 'object' ? backupObj.stores : {}
    };
    var seen = {}, ackSet = {}, reqs = [];
    (Array.isArray(state && state.acked) ? state.acked : []).forEach(function (id) { ackSet[id] = 1; });
    function addReq(r) {
      if (!r || !r.id || !r.task || seen[r.id] || ackSet[r.id]) return;
      seen[r.id] = 1;
      reqs.push({
        id: String(r.id),
        task: String(r.task),
        input: r.input && typeof r.input === 'object' ? r.input : {},
        at: r.at || now.toISOString()
      });
    }
    (Array.isArray(state && state.requests) ? state.requests : []).forEach(addReq);
    (Array.isArray(extraRequests) ? extraRequests : []).forEach(addReq);
    out.requests = reqs;
    out.acked = (Array.isArray(state && state.acked) ? state.acked : []).slice(-MAX_ACKED);
    var dv = deviceInfo(device);
    if (dv) out.device = dv;
    return JSON.stringify(out, null, 1);
  }

  /* Skipping a write that would change nothing: an automatic sync whose payload is, apart from its "exported" time,
     exactly what Drive's file already holds leaves the file alone, so Drive's version history isn't filled with the
     same copy every 30 minutes. Any change here or in Drive's file, or Sync now, writes as before. A plain string
     comparison of the two texts after their "exported" line: no hashing of megabytes, nothing kept. */
  function afterExported(t) {
    t = String(t || '');
    if (t.charCodeAt(0) === 0xFEFF) t = t.slice(1);
    var i = t.indexOf('"exported"');
    if (i < 0 || i > 200) return null;
    var j = t.indexOf('\n', i);
    return j < 0 ? null : [t.slice(0, i), t.slice(j)];
  }
  function unchanged(remoteText, payload) {
    var a = afterExported(remoteText), b = afterExported(payload);
    return !!a && !!b && a[0] === b[0] && a[1].length === b[1].length && a[1] === b[1];
  }

  function validate(raw) {
    var d = defaults();
    if (!raw || typeof raw !== 'object') return d;
    if (Array.isArray(raw.requests)) {
      raw.requests.slice(-MAX_REQUESTS).forEach(function (r) {
        if (r && typeof r.id === 'string' && r.id && typeof r.task === 'string' && r.task) {
          d.requests.push({
            id: r.id.slice(0, 60),
            task: r.task.slice(0, 60),
            input: r.input && typeof r.input === 'object' ? r.input : {},
            at: typeof r.at === 'string' ? r.at : new Date().toISOString()
          });
        }
      });
    }
    if (raw.answers && typeof raw.answers === 'object' && !Array.isArray(raw.answers)) {
      Object.keys(raw.answers).forEach(function (k) { if (k && raw.answers[k] != null) d.answers[k] = raw.answers[k]; });
    }
    if (Array.isArray(raw.acked)) {
      d.acked = raw.acked.filter(function (x) { return typeof x === 'string' && x; }).slice(-MAX_ACKED);
    }
    if (typeof raw.lastSync === 'string' && !isNaN(Date.parse(raw.lastSync))) d.lastSync = raw.lastSync;
    if (typeof raw.lastAuto === 'string' && !isNaN(Date.parse(raw.lastAuto))) d.lastAuto = raw.lastAuto;
    if (typeof raw.lastError === 'string' && raw.lastError) d.lastError = raw.lastError.slice(0, 300);
    if (typeof raw.answersError === 'string' && raw.answersError) d.answersError = raw.answersError.slice(0, 300);
    if (raw.lastSame === true) d.lastSame = true;
    if (typeof raw.answersReadDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.answersReadDay)) d.answersReadDay = raw.answersReadDay;
    if (typeof raw.answersRows === 'number' && raw.answersRows >= 0) d.answersRows = Math.floor(raw.answersRows);
    return d;
  }

  /* Validate a backup / wellness-sync.json string before confirming restore. Returns {app, exported, storeCount}. */
  function describeBackup(text) {
    var raw = String(text || '');
    if (raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);
    var o;
    try { o = JSON.parse(raw); } catch (e) { throw new Error('This is not a backup from this app.'); }
    if (!o || typeof o !== 'object') throw new Error('This is not a backup from this app.');
    if (o.app === 'faith-companion') {
      return { app: 'faith-companion', exported: typeof o.exported === 'string' && !isNaN(Date.parse(o.exported)) ? o.exported : null, storeCount: 1 };
    }
    if (o.app !== 'wellness' || !o.stores || typeof o.stores !== 'object' || Array.isArray(o.stores)) {
      throw new Error('This is not a backup from this app.');
    }
    var keys = Object.keys(o.stores).filter(function (k) { return typeof o.stores[k] === 'string'; });
    return {
      app: 'wellness',
      exported: typeof o.exported === 'string' && !isNaN(Date.parse(o.exported)) ? o.exported : null,
      storeCount: keys.length
    };
  }

  /* Newest calendar day (YYYY-MM-DD, local, bounded at today) with recorded user data across the app's stores,
     or null when the phone has no saved data yet. Ignores future-scheduled due/review/plan dates. */
  function newestDataDay(stores, now) {
    var WLD = root.WLDates || (typeof require === 'function' ? require('./dates.js') : null);
    if (!WLD || !stores || typeof stores !== 'object') return null;
    var todayIso = WLD.iso(now || new Date()), best = null;
    function take(v) {
      if (typeof v !== 'string' || !v) return;
      var d = null;
      if (WLD.isDate(v)) d = v;
      else { var t = Date.parse(v); if (!isNaN(t)) d = WLD.iso(new Date(t)); }
      if (d && d <= todayIso && (!best || d > best)) best = d;
    }
    function parse(k) {
      var raw = stores[k];
      if (!raw) return null;
      if (typeof raw === 'object') return raw;
      try { return JSON.parse(raw); } catch (e) { return null; }
    }
    var fc = parse('fc.v1');
    if (fc) {
      Object.keys(fc.done || {}).forEach(function (k) { take(fc.done[k]); });
      (fc.pastRounds || []).forEach(function (r) { Object.keys((r && r.done) || {}).forEach(function (k) { take(r.done[k]); }); });
      (fc.journal || []).forEach(function (e) { if (e) { take(e.at); take(e.edited); } });
      (fc.prayers || []).forEach(function (p) { if (p) { take(p.at); take(p.answered); take(p.answeredAt); } });
      (fc.sessions || []).forEach(function (s) { if (s) take(s.at); });
    }
    var ca = parse('wl.calm.v1');
    if (ca) {
      (ca.sessions || []).forEach(function (s) { if (s) { take(s.date); take(s.at); } });
      if (ca.archive) take(ca.archive.until);
    }
    var wk = parse('wl.workout.v1');
    if (wk) {
      (wk.sessions || []).forEach(function (s) { if (s) take(s.date); });
      (wk.history || []).forEach(function (h) { if (h) take(h.date); });
      Object.keys(wk.rest || {}).forEach(take);
      Object.keys(wk.sore || {}).forEach(take);
      if (wk.archive && Array.isArray(wk.archive.days)) wk.archive.days.forEach(take);
    }
    var tg = parse('wl.tagalog.v1');
    if (tg) {
      Object.keys(tg.done || {}).forEach(function (k) { take(tg.done[k]); });
      (tg.answers || []).forEach(function (a) { if (a) take(a.at); });
      (tg.reviews || []).forEach(function (r) { if (r) take(r.at); });
      Object.keys(tg.listened || {}).forEach(take);
    }
    var td = parse('wl.todo.v1');
    if (td) {
      (td.tasks || []).forEach(function (x) { if (x) { take(x.created); take(x.done); } });
    }
    var co = parse('wl.coach.v1');
    if (co) {
      (co.history || []).forEach(function (h) { if (h) take(h.at); });
      if (co.current) take(co.current.at);
    }
    var me = parse('wl.me.v1');
    if (me) {
      Object.keys(me.checkins || {}).forEach(take);
      (me.feedback || []).forEach(function (f) { if (f) { take(f.at); take(f.edited); } });
    }
    var ck = parse('wl.cook.v1');
    if (ck) {
      (ck.logs || []).forEach(function (l) { if (l) { take(l.date); take(l.at); } });
      (ck.pantry || []).forEach(function (p) { if (p) { take(p.added); take(p.updated); take(p.addedAt); } });
      var days = (ck.plan && ck.plan.days) || {};
      Object.keys(days).forEach(function (d) {
        var row = days[d] || {};
        ['breakfast', 'lunch', 'dinner'].forEach(function (sl) {
          var s = row[sl];
          if (s && s.status && s.status !== 'planned') take(s.at || d);
        });
      });
      if (ck.planner && typeof ck.planner === 'object') {
        take(ck.planner.updated);
        (ck.planner.chat || []).forEach(function (m) { if (m) take(m.at); });
      }
    }
    var nt = parse('wl.notes.v1');
    if (nt) (nt.notes || []).forEach(function (x) { if (x) { take(x.at); take(x.edited); } });
    var ws = parse('wl.wisdom.v1');
    if (ws) {
      (ws.zoomouts || []).forEach(function (x) { if (x) take(x.at); });
      (ws.decisions || []).forEach(function (x) { if (x) { take(x.at); if (x.review) { take(x.review.at); take(x.review.date); } } });
      (ws.principles || []).forEach(function (x) { if (x) take(x.at); });
    }
    return best;
  }

  function isOlderBackup(exportedIso, newestDay) {
    var WLD = root.WLDates || (typeof require === 'function' ? require('./dates.js') : null);
    if (!WLD || !exportedIso || !newestDay || !WLD.isDate(newestDay)) return false;
    var t = Date.parse(exportedIso);
    if (isNaN(t)) return false;
    return WLD.iso(new Date(t)) < newestDay;
  }

  var api = {
    AUTO_MS: AUTO_MS, unchanged: unchanged, defaults: defaults, autoDue: autoDue, enqueue: enqueue, cancelRequest: cancelRequest,
    parseCsv: parseCsv, rowsToAnswers: rowsToAnswers, describeBackup: describeBackup,
    newestDataDay: newestDataDay, isOlderBackup: isOlderBackup,
    mergeRemote: mergeRemote, plainAnswersFile: plainAnswersFile, takeAnswer: takeAnswer, buildPayload: buildPayload, deviceInfo: deviceInfo, validate: validate
  };
  root.WLSyncCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);

/* Wellness app shell: the home screen, bottom navigation, look (theme / text size), shared speech and bell,
   backup of every module, and a tiny router. Each module (modules/<id>/) registers itself with WL.register
   and owns its screens under #<id>/..., its own storage key and its own tests.
   Module contract: { id, title, icon, nav (bool), route(parts, view), leave(), card() -> html for Home,
                      storageKeys: [...] (for backup) } */
(function () {
  'use strict';
  var modules = {}, order = [], current = null;
  var native = window.FCAndroid || null;
  var view = null;
  var SKEY = 'wl.shell.v1';

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }

  /* Per-module JSON store with defaults merged in (and an in-memory fallback when storage is blocked). */
  function store(key, defaults) {
    var mem = null;
    return {
      load: function () {
        var raw = lsGet(key); if (raw == null) raw = mem;
        var d = defaults ? defaults() : {};
        if (!raw) return d;
        try { var s = JSON.parse(raw); if (!s || typeof s !== 'object') return d; for (var k in d) if (!(k in s)) s[k] = d[k]; return s; } catch (e) { return d; }
      },
      save: function (s) {
        var raw = JSON.stringify(s); mem = raw;
        var ok = lsSet(key, raw);
        if (!ok) saveFailed(key); else if (saveFail && saveFail.key === key) saveFail = null;
        return ok;
      },
      key: key
    };
  }

  /* A save the phone refused (storage full or blocked): until it saves again, what changed lives only in memory and
     is lost when the app closes. Say so once per session, and on Home and in Settings while it lasts. */
  var saveFail = null, saveFailToasted = false;
  function saveFailed(key) {
    saveFail = { key: key, at: Date.now() };
    if (!saveFailToasted) { saveFailToasted = true; setTimeout(function () { try { toast('Couldn’t save on this phone (its storage for the app is full or blocked). Save a backup in Settings now.'); } catch (e) {} }, 0); }
  }
  function saveFailHtml(id) {
    return saveFail ? '<div class="card ui gentle" id="' + id + '"><p><b>The last change couldn’t be saved on this phone.</b> Its storage for the app is full or blocked, so changes since then are kept only until the app closes. Save a backup now (Settings), then tell Claude.</p></div>' : '';
  }

  var shellStore = store(SKEY, function () { return { theme: null, textSize: null }; });
  var SH = shellStore.load();
  /* Write one field onto what's currently stored (and mirror on SH), so a draw-time or action write never puts back
     an older theme or text size from a stale in-memory SH (522). */
  function saveShellField(k, v) {
    var cur = shellStore.load();
    if (v == null) { delete cur[k]; delete SH[k]; } else { cur[k] = v; SH[k] = v; }
    shellStore.save(cur);
  }

  function $(sel, el) { return (el || document).querySelector(sel); }
  function $$(sel, el) { return [].slice.call((el || document).querySelectorAll(sel)); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(msg) {
    var t = document.getElementById('toast'); if (!t) return;
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }
  var isoDate = window.WLDates.iso;

  /* ---- look (shared by every module) ---- */
  function nightHours(when) { var h = (when || new Date()).getHours(); return h >= 21 || h < 6; }
  function look() {
    // first run after the faith app became a module: take its look settings
    if (SH.theme == null) {
      var f = null; try { f = JSON.parse(lsGet('fc.v1') || 'null'); } catch (e) {}
      SH.theme = (f && f.settings && f.settings.theme) || 'auto';
      SH.textSize = (f && f.settings && f.settings.textSize) || 1;
      shellStore.save(SH);
    }
    return SH;
  }
  function themeNow(when) { var t = look().theme; return t === 'auto' ? (nightHours(when) ? 'night' : 'light') : t; }
  function applyLook() {
    var theme = themeNow();
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.setProperty('--size', look().textSize || 1);
    if (native && native.setDark) try { native.setDark(theme !== 'light'); } catch (e) {}
  }
  function setLook(k, v) { look(); saveShellField(k, v); applyLook(); }
  setInterval(function () { if (look().theme === 'auto') applyLook(); }, 60000);

  /* ---- speech: the phone's own voice through the Android bridge, else the browser's ---- */
  function wordsSeconds(text, rate) {
    var w = String(text || '').split(/\s+/).filter(Boolean).length;
    return w / (2.4 * (rate || 1)) + 0.4;
  }
  var speech = (function () {
    var cbs = {}, n = 0, watchdog = null;
    window.FCSpeechDone = function (id) { var f = cbs[id]; delete cbs[id]; if (f) f(); };
    function synth() { return window.speechSynthesis || null; }
    return {
      /* opts: {voice: false = don't speak, just wait the reading time; rate; lang: 'en-US' | 'fil-PH'} */
      speak: function (text, done, opts) {
        opts = opts || {};
        var rate = opts.rate || 1;
        clearTimeout(watchdog);
        var once = false, fin = function () { if (!once) { once = true; clearTimeout(watchdog); if (done) done(); } };
        var later = function () { watchdog = setTimeout(fin, wordsSeconds(text, rate) * 1000); };
        if (opts.voice === false) return later();
        if (native && native.speak) {
          var id = 's' + (++n); cbs[id] = fin;
          try {
            if (opts.lang && native.speakIn) native.speakIn(text, id, rate, opts.lang);
            else native.speak(text, id, rate);
          } catch (e) { delete cbs[id]; return later(); }
          // if the voice never answers, carry on (Loudbook's voices make speech first, so they get longer)
          var nice = false; try { nice = native.voiceKind && native.voiceKind() === 'nice'; } catch (e) {}
          watchdog = setTimeout(fin, wordsSeconds(text, rate) * (nice ? 4000 : 2500) + (nice ? 30000 : 6000));
          return;
        }
        var s = synth();
        if (s) {
          try {
            s.cancel();
            var u = new SpeechSynthesisUtterance(text);
            u.rate = rate; u.lang = opts.lang || 'en-US';
            u.onend = fin; u.onerror = fin;
            s.speak(u);
            watchdog = setTimeout(fin, wordsSeconds(text, rate) * 2500 + 6000);
            return;
          } catch (e) { /* fall through */ }
        }
        later();
      },
      stop: function () {
        clearTimeout(watchdog); cbs = {};
        if (native && native.stopSpeaking) try { native.stopSpeaking(); } catch (e) {}
        var s = synth(); if (s) try { s.cancel(); } catch (e) {}
      }
    };
  })();

  var audioCtx = null;
  function getAudio() {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended' && audioCtx.resume) audioCtx.resume();
    return audioCtx;
  }
  function bell() {
    try {
      var ctx = getAudio(), t = ctx.currentTime;
      [528, 792, 1056].forEach(function (f, i) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18 / (i + 1), t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5);
        o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 3.6);
      });
    } catch (e) {}
  }
  /* A very soft, short tick (breathing pacers: each change of phase). pitch: 'up' | 'down' | 'hold'. */
  function tick(pitch) {
    try {
      var ctx = getAudio(), t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = pitch === 'up' ? 660 : pitch === 'down' ? 440 : 550;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.3);
    } catch (e) {}
  }
  /* One soft bell (interval bells during a sit): quieter and shorter than the start/end bell. */
  function softBell() {
    if (window.WLNoise && WLNoise.duck) WLNoise.duck(2.5); // heard over the background sound
    try {
      var ctx = getAudio(), t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = 528;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.5);
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 2.6);
    } catch (e) {}
  }
  /* Keep the screen awake: Android bridge on the phone, else the browser's Screen Wake Lock API (re-requested after
     switching tabs while still active, released on keepAwake(false)). */
  var wakeWant = false, wakeSentinel = null, wakeReq = 0;
  function releaseWake() {
    var s = wakeSentinel; wakeSentinel = null;
    if (s && s.release) try { var p = s.release(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }
  function requestWake(force) {
    if (!wakeWant || document.hidden || !(navigator && navigator.wakeLock && navigator.wakeLock.request)) return;
    if (!force && wakeSentinel && !wakeSentinel.released) return;
    var tok = ++wakeReq;
    try {
      var p = navigator.wakeLock.request('screen');
      if (p && p.then) p.then(function (s) {
        if (!s) return;
        if (!wakeWant || tok !== wakeReq || document.hidden) {
          if (s.release) try { var r = s.release(); if (r && r.catch) r.catch(function () {}); } catch (e) {}
          return;
        }
        wakeSentinel = s;
        if (s.addEventListener) try { s.addEventListener('release', function () { if (wakeSentinel === s) wakeSentinel = null; }); } catch (e) {}
      }, function () {});
    } catch (e) {}
  }
  function keepAwake(on) {
    if (native && native.keepAwake) { try { native.keepAwake(!!on); } catch (e) {} return; }
    wakeWant = !!on;
    if (wakeWant) requestWake(false);
    else { wakeReq++; releaseWake(); }
  }
  document.addEventListener('visibilitychange', function () {
    if (native && native.keepAwake) return;
    if (document.hidden) wakeSentinel = null;
    else if (wakeWant && (!wakeSentinel || wakeSentinel.released !== false)) requestWake(true);
  });
  /* Screen brightness & dark-screen cover live in lib/dark.js (loaded before shell.js). */
  var dimScreen = window.WLDark.dimScreen, darkScreen = window.WLDark.darkScreen;

  /* ---- modules and routing ---- */
  function register(m) { modules[m.id] = m; order.push(m.id); }

  function greeting() {
    var h = new Date().getHours();
    if (h < 5) return 'Up in the night';
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    if (h < 21) return 'Good evening';
    return 'Good night';
  }

  /* Logging for an earlier day (forgot to log yesterday's workout, prayer, calm session or to-do): every part records
     with WL.logNow(): that day at the current time of day. Kept in memory only, and back to today after 2 hours. */
  var logDay = null, logDaySet = 0;
  function addDaysIso(n) { var d = new Date(); return isoDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() - n)); }
  function getLogDay() {
    if (logDay && (Date.now() - logDaySet > 2 * 3600e3 || logDay >= isoDate())) {
      // ran out: say so at once (the banner used to keep showing the old day while new entries went to today)
      logDay = null; setTimeout(function () { drawLogDay(); toast('Logging for today again'); }, 0);
    }
    return logDay;
  }
  function setLogDay(iso) { logDay = iso && iso < isoDate() ? iso : null; logDaySet = Date.now(); drawLogDay(); }
  function logNow() {
    var d = getLogDay(), now = new Date();
    if (!d) return now;
    logDaySet = Date.now(); // the 2 hours count from the last entry for that day (a workout with long breaks stays on it)
    var p = d.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2], now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
  }
  function dayLabel(iso) {
    var p = iso.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]);
    return (iso === addDaysIso(1) ? 'yesterday, ' : '') + d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  }
  function drawLogDay() {
    var el = document.getElementById('logday'); if (!el) return;
    var d = getLogDay();
    el.hidden = !d;
    el.innerHTML = d ? '<span class="grow">Logging for <b>' + esc(dayLabel(d)) + '</b></span><button id="logday-back" class="chip">Back to today</button>' : '';
    var b = document.getElementById('logday-back'); if (b) b.onclick = function () { setLogDay(null); route(); toast('Logging for today'); };
  }
  function logDayHtml() {
    var cur = getLogDay(), o = '<option value="">Today</option>';
    for (var i = 1; i <= 7; i++) { var v = addDaysIso(i); o += '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + esc(dayLabel(v)) + '</option>'; }
    return '<div class="card ui"><div class="row"><label for="wl-logday" class="grow">Log for an earlier day<br><span class="meta">Forgot to log something? Pick the day, then use any part as usual.</span></label>' +
      '<select id="wl-logday" aria-label="Log for which day">' + o + '</select></div></div>';
  }

  /* One list of what each part asks of today (module.today() -> {label, done, href} or null), so it's clear what's
     left and when the day is done. Each part decides what "done" means, the same way its own card does. */
  function todayList() {
    var items = [];
    order.forEach(function (id) { var m = modules[id]; if (!m.today) return; try { var t = m.today(); if (t && t.label) items.push(t); } catch (e) {} });
    if (!items.length) return '';
    var n = items.filter(function (t) { return t.done; }).length;
    // a sick day (today's check-in): no count that reads like a score; rest is what counts (479)
    var sick = !!(window.WLMe && WLMe.unwell && WLMe.unwell());
    return '<div class="card ui" id="wl-today"><div class="row"><b class="grow">' + (sick ? 'A sick day: rest counts' : n === items.length ? 'All done for today ✓' : n + ' of ' + items.length + ' done today') + '</b></div>' +
      '<ul class="today-list">' + items.map(function (t) {
        return '<li' + (t.done ? ' class="done"' : '') + '><a href="' + esc(t.href || '#home') + '"><span class="tk" aria-hidden="true">' + (t.done ? '✓' : '○') + '</span> ' + esc(t.label) + '</a></li>';
      }).join('') + '</ul>' + (sick ? '<p class="meta" id="wl-today-sick">Nothing here needs doing today. Anything you do is a bonus.</p>' : n === items.length ? '<p class="meta">Nothing else you need to do. Anything more is a bonus.</p>'
        : new Date().getHours() >= 20 ? '<p class="meta">It’s evening: what’s left can wait. Tomorrow is fine.</p>'
        : n === 0 ? '<p class="meta">Do what fits today; on a hard day one of these is plenty.</p>' : '') + '</div>';
  }
  /* A gentle backup nudge: everything lives only on the phone, so 14 days without a backup file earns one line in
     Settings, and on Home at most one day a week. */
  function backupDue(now) {
    now = now || new Date();
    if (!SH.since) { var cur = shellStore.load(); if (cur.since) SH.since = cur.since; else saveShellField('since', now.toISOString()); }
    var last = Date.parse(SH.lastBackup || SH.since);
    // Drive sync writes the same backup to Drive, so a recent sync counts as a backup
    var ds = driveState(), synced = ds && ds.configured && ds.lastSync ? Date.parse(ds.lastSync) : 0;
    if (synced > last) last = synced;
    return !(now.getTime() - last < 14 * 864e5);
  }
  function driveState() {
    var ds = window.WL && WL.driveSync; if (!ds || !ds.available()) return null;
    try { return ds.status(); } catch (e) { return null; }
  }
  /* Until Drive sync and the answers sheet are set up (in the phone app), one card on Home says what it gives and
     where to do it; "Not now" hides it for a week. */
  /* 854: an answers file is set, it isn't the answers Doc, and the last read failed: the Doc is the fix */
  function notAnswersDoc(st) {
    return !!(st && st.answersConfigured && !st.answersPlain && st.answersError && !/answers-doc/i.test(st.answersName || ''));
  }
  /* 901: the answers Doc is chosen, but Drive has refused it for 2+ days (it drops the app's permission now and then):
     nothing Claude answers or replies reaches the phone until he picks the Doc again. One refusal can be a passing one. */
  function docRefused(st, now) {
    if (!st || !st.answersConfigured || !/answers-doc/i.test(st.answersName || '') || !/refused (permission|access)/i.test(st.answersError || '')) return false;
    var d = st.answersReadDay; if (!d) return true;
    return isoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2)) >= d;
  }
  function syncNudge(now) {
    now = now || new Date();
    var st = driveState(); if (!st) return '';
    var step = !st.configured ? 'file' : st.answersSupported && !st.answersConfigured ? 'sheet'
      : st.answersSupported && st.answersPlain ? 'plain' : st.answersSupported && notAnswersDoc(st) ? 'notdoc' : st.answersSupported && docRefused(st, now) ? 'refused' : '';
    if (!step) return '';
    // questions already waiting for the cloud can't come back without the sheet: then the card stays (no "Not now")
    var waiting = step !== 'file' ? st.pendingRequests || 0 : 0;
    if (step === 'plain') {
      // 545: a plain file next to the sheet (wellness-answers.csv) reads fine but never gets an answer
      if (!waiting && SH.syncLater && now.getTime() - Date.parse(SH.syncLater) < 7 * 864e5 && now.getTime() >= Date.parse(SH.syncLater)) return '';
      return '<div class="card ui" id="wl-sync-nudge"><p><b>Answers: wrong file chosen.</b> This phone reads <b>' + esc(st.answersName) +
        '</b>, a plain file that never gets answers. Cloud answers go to the Google Doc <b>wellness-answers-doc</b> (blue doc icon)' +
        (waiting ? ', and ' + waiting + (waiting === 1 ? ' question is' : ' questions are') + ' waiting for it' : '') + '.</p>' +
        '<div class="row"><a class="btn primary" href="#settings/sync" id="wl-sync-nudge-go">Fix it</a>' + (waiting ? '' : '<button class="link" id="wl-sync-later">Not now</button>') + '</div></div>';
    }
    if (step === 'refused') {
      if (backupDue(now)) return '';
      if (!waiting && SH.syncLater && now.getTime() - Date.parse(SH.syncLater) < 7 * 864e5 && now.getTime() >= Date.parse(SH.syncLater)) return '';
      return '<div class="card ui" id="wl-sync-nudge"><p><b>Answers from Claude can’t reach this phone.</b> Google Drive stopped letting the app read <b>' + esc(st.answersName) +
        '</b>' + (st.answersReadDay ? ' (last read ' + esc(new Date(st.answersReadDay + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) + ')' : '') +
        '. Pick the same Doc once more and it works again' + (waiting ? '; ' + waiting + (waiting === 1 ? ' question is' : ' questions are') + ' waiting for it' : '') + '.</p>' +
        '<div class="row"><button class="primary" id="wl-sync-repick" type="button">Pick it again</button>' + (waiting ? '' : '<button class="link" id="wl-sync-later">Not now</button>') + '</div></div>';
    }
    if (step === 'notdoc') {
      // 854: the old answers Sheet can't be read any more (Drive refuses it, or gives only a PDF that cuts answers off);
      // a backup that is overdue matters more (his data), so that card comes first
      if (backupDue(now)) return '';
      if (!waiting && SH.syncLater && now.getTime() - Date.parse(SH.syncLater) < 7 * 864e5 && now.getTime() >= Date.parse(SH.syncLater)) return '';
      return '<div class="card ui" id="wl-sync-nudge"><p><b>Answers from Claude can’t reach this phone.</b> Drive won’t give the app <b>' + esc(st.answersName) +
        '</b>. Answers now come through the Google Doc <b>wellness-answers-doc</b> (blue doc icon): pick it once in Sync with Google Drive' +
        (waiting ? '; ' + waiting + (waiting === 1 ? ' question is' : ' questions are') + ' waiting for it' : '') + '.</p>' +
        '<div class="row"><a class="btn primary" href="#settings/sync" id="wl-sync-nudge-go">Fix it</a>' + (waiting ? '' : '<button class="link" id="wl-sync-later">Not now</button>') + '</div></div>';
    }
    if (!waiting && SH.syncLater && now.getTime() - Date.parse(SH.syncLater) < 7 * 864e5 && now.getTime() >= Date.parse(SH.syncLater)) return '';
    return '<div class="card ui" id="wl-sync-nudge"><p>' + (step === 'file'
      ? 'Let Claude answer from the cloud when your PC isn’t around, and keep a live backup: turn on <b>Sync with Google Drive</b> and pick your private Wellness folder.'
      : waiting ? '<b>Answers sheet: not set.</b> ' + waiting + (waiting === 1 ? ' question is' : ' questions are') + ' waiting for the cloud, and the answers can’t reach this phone until you choose the <b>wellness-answers-doc</b> Google Doc in Sync with Google Drive.'
      : '<b>Answers sheet: not set.</b> One more step for cloud answers: choose the <b>wellness-answers-doc</b> Google Doc in Sync with Google Drive.') + '</p>' +
      '<div class="row"><a class="btn primary" href="#settings/sync" id="wl-sync-nudge-go">Set it up</a>' + (waiting ? '' : '<button class="link" id="wl-sync-later">Not now</button>') + '</div></div>';
  }
  /* An app update downloaded but not installed for a day (Android didn't install it when he left the app, or updates
     aren't allowed yet): one card on Home with the button, so the fixes made for him reach the phone. */
  function updateNudge(now) {
    now = now || new Date();
    var keep = function (v) { saveShellField('updSeen', v || null); };
    var u = updateState(); if (!u || !u.ready || !u.readyName) { if (SH.updSeen) keep(null); return ''; }
    if (!SH.updSeen || SH.updSeen.name !== u.readyName || isNaN(Date.parse(SH.updSeen.at))) keep({ name: u.readyName, at: now.toISOString() });
    var since = Date.parse(SH.updSeen.at);
    if (now.getTime() - since < 864e5) return '';
    return '<div class="card ui" id="wl-upd-nudge"><p><b>An app update is waiting</b> (version ' + esc(u.readyName) + ', downloaded ' +
      esc(new Date(since).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) + '). ' +
      (!u.allowed ? 'Android needs your OK once before Wellness can install its own updates.'
        : /waiting for a tap/.test(u.error || '') ? 'Android is waiting for your OK: tap the “Wellness update ready” notification, or Update now here.'
        : 'It installs when you leave the app, but hasn’t yet.') + '</p>' +
      '<div class="row">' + (u.allowed ? '<button class="primary" id="wl-upd-now" type="button"' + (updateInstalling ? ' disabled' : '') + '>Update now (the app restarts)</button>'
        : '<button class="primary" id="wl-upd-allow" type="button">Allow updates</button>') + '</div></div>';
  }
  function backupNudge(now) {
    now = now || new Date();
    if (!backupDue(now)) return '';
    var today = isoDate(now);
    var sinceNudge = SH.nudged ? Date.parse(today) - Date.parse(SH.nudged) : NaN;
    if (SH.nudged && SH.nudged !== today && sinceNudge > 0 && sinceNudge < 7 * 864e5) return '';
    if (SH.nudged !== today) saveShellField('nudged', today);
    // Drive sync worked before and has stopped: say when it last worked (newer than any backup file he saved)
    var ds = driveState(), synced = ds && ds.configured && ds.lastSync ? Date.parse(ds.lastSync) : 0;
    var days = function (t) { return Math.floor((now.getTime() - t) / 864e5); };
    if (synced && synced > (Date.parse(SH.lastBackup) || 0)) {
      return '<div class="card ui" id="wl-backup"><p style="margin-bottom:4px">Drive sync last worked ' + days(synced) + ' days ago, so your newest days aren’t backed up.</p>' +
        '<div class="row"><a class="link" href="#settings/sync">Check Sync with Google Drive</a><a class="link" href="#settings">Save a backup in Settings</a></div></div>';
    }
    return '<div class="card ui" id="wl-backup"><p style="margin-bottom:4px">' + (SH.lastBackup ? 'Your last backup was ' + days(Date.parse(SH.lastBackup)) + ' days ago.' : 'You haven’t saved a backup yet.') +
      ' Everything lives only on this phone.</p><div class="row"><a class="link" href="#settings">Save one in Settings</a></div></div>';
  }
  /* Sunday from noon: one plain line about the week across parts (no streaks, no scores). */
  function weekCard(now) {
    now = now || new Date();
    if (now.getDay() !== 0 || now.getHours() < 12) return '';
    var bits = [];
    order.forEach(function (id) { var m = modules[id]; if (!m.week) return; try { var w = m.week(); if (w) bits.push(w); } catch (e) {} });
    return '<div class="card ui" id="wl-week"><b>Your week</b><p>' + (bits.length ? esc(bits.join(', ')) + '.' : 'A quiet week in the app. That’s allowed; looking after her counts most.') + '</p>' +
      '<p class="meta">Whatever this week held, a new one starts tomorrow.</p></div>';
  }
  function refreshToday() { var el = document.getElementById('wl-today'); if (el) el.outerHTML = todayList(); }

  var homeStamp = '';
  function makeHomeStamp(now) {
    now = now || new Date();
    var h = now.getHours();
    return isoDate(now) + '|' + (h >= 20 ? 'e' : now.getDay() === 0 && h >= 12 ? 'w' : 'd');
  }
  function noteReplyBadge() {
    var n = WL.notes && WL.notes.unseenReplyCount ? WL.notes.unseenReplyCount() : 0;
    return n ? ' <span class="wl-reply-badge">' + n + (n === 1 ? ' reply' : ' replies') + '</span>' : '';
  }
  function redrawNotesBadge() {
    var b1 = $('#wl-note-open');
    if (b1) b1.innerHTML = '💡 Note for autopilot' + noteReplyBadge();
    var b2 = $('#wl-bar-note');
    if (b2) b2.innerHTML = '💡 Note for autopilot' + noteReplyBadge();
  }
  function home() {
    homeStamp = makeHomeStamp();
    var h = '<div class="meta ui">' + esc(greeting()) + ' · ' + esc(new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })) + '</div>' +
      '<h1>Today</h1>' +
      '<div class="chips ui" id="wl-quick" style="margin:0 0 12px">' +
      '<a class="chip" href="#journal">✎ Journal</a>' +
      (modules.cook ? '<a class="chip" href="#cook">🍳 Cook</a>' : '') +
      '<button class="chip" id="wl-note-open" data-wl-note="#home" type="button">💡 Note for autopilot' + noteReplyBadge() + '</button></div>' +
      saveFailHtml('wl-savefail') + todayList() + weekCard() + (updateNudge() || syncNudge() || backupNudge());
    order.forEach(function (id) {
      var m = modules[id];
      if (!m.card) return;
      var c = ''; try { c = m.card(); } catch (e) { c = ''; }
      if (c) h += '<div class="card home-card" data-module="' + id + '">' + c + '</div>';
    });
    h += logDayHtml();
    h += '<p class="ui" style="text-align:center"><a class="link" href="#settings">Settings and backup</a></p>';
    return h;
  }

  /* How much of the phone's storage for the app (about 5 million characters in a WebView) the saved parts use. */
  var SPACE = 5000000;
  function spaceUsed() { var b = spaceByKey(); return b && b.total; }
  /* {total, keys: {key: chars}} for the app's own stores, or null when storage can't be read. */
  function spaceByKey() {
    var n = 0, keys = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (/^(wl|fc)\./.test(k)) { var m = k.length + (localStorage.getItem(k) || '').length; keys[k] = m; n += m; }
      }
    } catch (e) { return null; }
    return { total: n, keys: keys };
  }
  /* Which part a store belongs to (its module's storageKeys; Faith is fc.*), for the breakdown. */
  function partOfKey(k) {
    for (var id in modules) if (modules[id].storageKeys && modules[id].storageKeys.indexOf(k) >= 0) return modules[id].title;
    if (/^fc\./.test(k)) return 'Faith';
    // a part's small on-phone helpers (wl.tagalog.sitting, 584) belong to that part
    var pm = /^wl\.([a-z]+)\./.exec(k); if (pm && modules[pm[1]]) return modules[pm[1]].title;
    return 'App';
  }
  function spaceHtml() {
    var b = spaceByKey(); if (!b) return '';
    var n = b.total, pc = Math.max(n > 0 ? 1 : 0, Math.round(100 * n / SPACE)), by = {};
    Object.keys(b.keys).forEach(function (k) { var p = partOfKey(k); by[p] = (by[p] || 0) + b.keys[k]; });
    var parts = Object.keys(by).filter(function (p) { return by[p] > 0; }).sort(function (x, y) { return by[y] - by[x]; });
    return '<p class="meta" id="wl-space">Saved on this phone: about ' + pc + '% of the space the app has.' +
      (pc >= 70 ? ' <b>It’s getting full: save a backup now, and tell Claude so older history can be trimmed.</b>' : '') + '</p>' +
      (parts.length > 1 ? '<details class="meta" id="wl-space-parts"><summary>Which parts use it</summary><ul>' + parts.map(function (p) {
        return '<li>' + esc(p) + ': ' + (100 * by[p] / n < 1 ? 'under 1' : Math.round(100 * by[p] / n)) + '%</li>'; }).join('') + '</ul></details>' : '');
  }
  function settingsHtml() {
    var L = look();
    function chips(name, vals, cur, labels) {
      return '<div class="chips">' + vals.map(function (v, i) { return '<button class="chip" data-look="' + name + '" data-val="' + v + '" aria-pressed="' + (String(cur) === String(v)) + '">' + labels[i] + '</button>'; }).join('') + '</div>';
    }
    var h = '<h1>Settings</h1><div class="card ui"><h3>Look</h3>' + chips('theme', ['auto', 'light', 'dark', 'night'], L.theme, ['Auto', 'Light', 'Dark', 'Night']) +
      '<p class="meta">Auto turns on Night (very dim, warm) from 9pm to 6am.</p><h3>Text size</h3>' +
      chips('textSize', [0.9, 1, 1.15, 1.3], L.textSize, ['Small', 'Normal', 'Large', 'Larger']) + '</div>';
    order.forEach(function (id) { var m = modules[id]; if (m.settingsLink) h += '<p class="ui" style="margin:0"><a class="link" href="' + m.settingsLink + '">' + esc(m.title) + ' settings</a></p>'; });
    h += voiceHtml();
    h += updateHtml();
    h += syncHtml();
    h += saveFailHtml('wl-savefail-s');
    if (window.WLMe && WLMe.hiddenHtml) try { h += WLMe.hiddenHtml(); } catch (e) {}
    h += '<div class="card ui"><h3>Backup</h3><p class="meta">Everything lives only on this phone. Save a backup file now and then (all parts of the app in one file).' +
      (SH.lastBackup ? ' Last saved ' + esc(new Date(SH.lastBackup).toLocaleDateString()) + '.' : '') + (backupDue() ? ' <b>It’s been a while: save one now.</b>' : '') + '</p>' +
      '<div class="row"><button id="wl-export">Save a backup</button><label class="btn" for="wl-import">Restore a backup</label><input type="file" id="wl-import" accept=".json,application/json" class="sr"></div>' +
      spaceHtml() + '</div>';
    return h;
  }

  /* Voices (Android: Voices.java): Loudbook's voices for English (Kokoro on the phone, the natural voice from the PC at
     home) and a Filipino voice (MMS Tagalog) for Tagalog, each downloaded once. */
  function voiceState() { try { return native && native.voiceStatus ? JSON.parse(native.voiceStatus()) : null; } catch (e) { return null; } }
  var VSTATE = { ready: 'ready ✓', loading: 'getting ready…', downloaded: 'getting ready…', missing: 'not downloaded yet' };
  function voiceHtml() {
    var v = voiceState(); if (!v || !v.speakers) return '';
    function chip(key, val, cur, label) { return '<button class="chip" data-voice="' + key + '" data-val="' + val + '" aria-pressed="' + (String(cur) === String(val)) + '">' + label + '</button>'; }
    var dl = v.downloading;
    var h = '<div class="card ui" id="wl-voice"><h3>Voice</h3><p class="meta">English: the voices from Loudbook (Kokoro on this phone; ' +
      'the natural voice from your PC when you\'re home). Tagalog: a Filipino voice (Meta\'s MMS Tagalog). The phone\'s own voice reads until they\'re downloaded.</p>' +
      '<h3>English</h3><div class="chips">' + chip('english', 'nice', v.english, 'Loudbook\'s voice') + chip('english', 'phone', v.english, 'Phone\'s voice') + '</div>' +
      '<p class="meta">Kokoro: ' + esc(dl === 'kokoro' ? 'downloading ' + (v.progress || '') : VSTATE[v.kokoro] || v.kokoro) + '</p>' +
      (v.kokoro === 'missing' && dl !== 'kokoro' ? '<div class="row"><button class="primary" id="wl-dl-kokoro">Download Kokoro (354 MB, Wi-Fi)</button></div>' : '') +
      '<label for="wl-sid" style="display:block;margin-top:8px">Kokoro voice</label><select id="wl-sid">' + v.speakers.map(function (s) { return '<option value="' + s.sid + '"' + (s.sid === v.sid ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select>' +
      '<label class="row" style="flex-wrap:nowrap;align-items:flex-start;margin:10px 0"><input type="checkbox" id="wl-pcv" style="margin-top:4px;min-width:20px;min-height:20px"' + (v.pcVoice ? ' checked' : '') + '><span class="grow">At home, use the natural voice from my PC (Loudbook\'s PC voice; needs the PC link)</span></label>' +
      '<h3>Tagalog</h3><div class="chips">' + chip('tagalog', 'nice', v.tagalog, 'Filipino voice') + chip('tagalog', 'phone', v.tagalog, 'Phone\'s voice') + '</div>' +
      '<p class="meta">Filipino voice: ' + esc(dl === 'tagalog' ? 'downloading ' + (v.progress || '') : VSTATE[v.tagalogVoice] || v.tagalogVoice) + '</p>' +
      (v.tagalogVoice === 'missing' && dl !== 'tagalog' ? '<div class="row"><button class="primary" id="wl-dl-tagalog">Download the Filipino voice (114 MB, from your PC)</button></div>' : '') +
      (v.error ? '<p class="no">' + esc(v.error) + '</p>' : '') +
      '<div class="row" style="margin-top:8px"><button id="wl-hear-en">▶ Hear English</button><button id="wl-hear-tl">▶ Hear Tagalog</button></div>' +
      (v.last ? '<p class="meta">Last read by: ' + esc(v.last) + '</p>' : '') + '</div>';
    return h;
  }
  function wireVoice() {
    $$('[data-voice]').forEach(function (b) { b.onclick = function () { native.voiceSet(b.dataset.voice, b.dataset.val); redrawVoice(); }; });
    var s = $('#wl-sid'); if (s) s.onchange = function () { native.voiceSet('sid', s.value); speech.speak('Be still, and know that I am God.', null, { rate: 0.9 }); };
    var p = $('#wl-pcv'); if (p) p.onchange = function () { native.voiceSet('pcVoice', String(p.checked)); };
    ['kokoro', 'tagalog'].forEach(function (k) { var b = $('#wl-dl-' + k); if (b) b.onclick = function () { b.disabled = true; native.voiceDownload(k); setTimeout(redrawVoice, 300); }; });
    var e = $('#wl-hear-en'); if (e) e.onclick = function () { speech.speak('Breathe in slowly. Be still, and know that I am God.', function () { redrawVoice(); }, { rate: 0.9 }); };
    var t = $('#wl-hear-tl'); if (t) t.onclick = function () { speech.speak('Magandang umaga po. Kumain ka na ba?', function () { redrawVoice(); }, { rate: 0.9, lang: 'fil-PH' }); };
    watchVoice();
  }
  function redrawVoice() { var el = $('#wl-voice'); if (el) { el.outerHTML = voiceHtml(); wireVoice(); } }
  window.FCVoiceState = redrawVoice;
  // while a download or loading is under way and the card is on screen, refresh it every few seconds (no timer otherwise)
  var voiceTimer = null;
  function watchVoice() {
    clearTimeout(voiceTimer);
    var st = voiceState();
    if (!$('#wl-voice') || !st || !(st.downloading || st.kokoro === 'loading' || st.tagalogVoice === 'loading' || st.kokoro === 'downloaded' || st.tagalogVoice === 'downloaded')) return;
    voiceTimer = setTimeout(function () { var el = $('#wl-voice'); if (el) { el.outerHTML = voiceHtml(); wireVoice(); } }, 3000);
  }

  /* App updates (Android: Updater.java). The app finds new versions by itself (on the PC at home, or GitHub),
     downloads them, and installs them when you leave the app. */
  var updateInstalling = false;
  function updateState() { try { return native && native.updateStatus ? JSON.parse(native.updateStatus()) : null; } catch (e) { return null; } }
  function startUpdateInstall(btn) {
    if (updateInstalling) return;
    updateInstalling = true;
    if (btn) btn.disabled = true;
    var other = btn && btn.id === 'wl-install' ? $('#wl-upd-now') : $('#wl-install');
    if (other) other.disabled = true;
    try { native.updateInstall(); } catch (e) { updateInstalling = false; if (btn) btn.disabled = false; if (other) other.disabled = false; }
  }
  function updateHtml() {
    var u = updateState(); if (!u) return '';
    var when = u.checked ? new Date(u.checked).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'not yet';
    var h = '<div class="card ui" id="wl-update"><h3>App updates</h3><p class="meta">Version ' + esc(u.version) + '. New versions download by themselves ' +
      '(from your PC at home, or from GitHub) and install when you leave the app.</p>';
    if (!u.allowed) h += '<p><b>One-time step:</b> let Wellness install its own updates.</p><div class="row"><button class="primary" id="wl-allow">Allow updates</button></div>';
    if (u.ready) h += '<p class="ok">Version ' + esc(u.readyName) + ' is downloaded.' + (u.allowed ? ' It installs when you leave the app, or now:' : '') + '</p>' +
      (u.allowed ? '<div class="row"><button class="primary" id="wl-install"' + (updateInstalling ? ' disabled' : '') + '>Update now (the app restarts)</button></div>' : '');
    // 890: a check that failed isn't "up to date" (GitHub errors now show even when the PC link answered)
    else h += '<p class="meta">' + (u.busy ? 'Checking…' : u.error && !/^install:/.test(u.error) ? 'The last check (' + esc(when) + ') didn\'t get through.' : 'Up to date as of ' + esc(when) + '.') + '</p>';
    if (u.error) h += '<p class="meta">Last check: ' + esc(u.error) + '</p>';
    return h + '<div class="row" style="margin-top:8px"><button id="wl-check"' + (u.busy ? ' disabled' : '') + '>Check now</button></div></div>';
  }
  function wireUpdate() {
    var c = $('#wl-check'); if (c) c.onclick = function () { native.updateCheck(); c.disabled = true; c.textContent = 'Checking…'; };
    var a = $('#wl-allow'); if (a) a.onclick = function () { native.updateAllow(); };
    var i = $('#wl-install'); if (i) i.onclick = function () { startUpdateInstall(i); };
  }
  function redrawUpdate() {
    updateInstalling = false;
    var el = $('#wl-update'); if (el) { el.outerHTML = updateHtml(); wireUpdate(); }
    // Home's card follows too: gone once installed, new text/button after "Allow updates" or a cancelled install
    var hn = $('#wl-upd-nudge'); if (hn) { var nh = updateNudge(); if (!nh) hn.remove(); else { hn.outerHTML = nh; wireUpdNudge(); } }
  }
  function wireUpdNudge() {
    var un = $('#wl-upd-now'); if (un) un.onclick = function () { startUpdateInstall(un); };
    var ua = $('#wl-upd-allow'); if (ua) ua.onclick = function () { try { native.updateAllow(); } catch (e) {} };
  }
  window.FCUpdateState = redrawUpdate;

  /* Google Drive sync (lib/sync.js + Android Sync.java): one-time SAF file pick, automatic sync on open & background. */
  function syncHtml() {
    var ds = window.WL && WL.driveSync; if (!ds || !ds.available()) return '';
    var s = ds.status();
    var h = '<div class="card ui" id="wl-sync"><h3>Sync with Google Drive</h3>';
    if (!s.configured) {
      h += '<p class="meta">Save a live copy (<code>wellness-sync.json</code>) into your private Google Drive folder so cloud runs can read your progress and answer queued requests.</p>';
      if (s.error) h += '<p class="no" id="wl-sync-err">' + esc(s.error) + '</p>';
      h += '<div class="row"><button class="primary" id="wl-sync-pick">Choose Google Drive folder</button>' +
        (s.restoreSupported ? '<button id="wl-sync-restore">Restore from Drive</button>' : '') + '</div></div>';
      return h;
    }
    var when = s.lastSync ? new Date(s.lastSync).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'not yet';
    var extra = [];
    if (s.pendingRequests) extra.push(s.pendingRequests + ' waiting for cloud');
    if (s.pendingAnswers) extra.push(s.pendingAnswers + ' cloud ' + (s.pendingAnswers === 1 ? 'answer' : 'answers') + ' ready');
    var un = window.WLNotes && WL.notes && WL.notes.state ? WLNotes.unread(WL.notes.state()).length : 0;
    if (un) extra.push(un + (un === 1 ? ' note' : ' notes') + ' for the autopilot not read yet');
    h += '<p class="meta">Syncing to <b>' + esc(s.name) + '</b> (on open and leaving the app, at most every 30 min).</p>' +
      '<p class="meta" id="wl-sync-when">' + (s.busy ? 'Syncing…' : 'Last synced: ' + esc(when) + (s.same && s.lastSync ? ' (nothing new to save)' : '')) + (extra.length ? ' · ' + esc(extra.join(' · ')) : '') + '</p>';
    if (s.error) h += '<p class="no" id="wl-sync-err">' + esc(s.error) + '</p>';
    h += '<div class="row"><button class="primary" id="wl-sync-now"' + (s.busy ? ' disabled' : '') + '>' + (s.busy ? 'Syncing…' : 'Sync now') + '</button>' +
      '<button id="wl-sync-pick">Change file</button>' +
      (s.restoreSupported ? '<button id="wl-sync-restore">Restore from Drive</button>' : '') + '</div>';
    if (s.answersSupported) {
      if (!s.answersConfigured) {
        h += '<p class="meta" id="wl-sync-ans" style="margin-top:10px">Answers sheet: <b>not set</b>. Choose the Google Doc <b>wellness-answers-doc</b> (blue doc icon) in your Wellness folder in Drive so answers from cloud runs show up here' +
          (s.pendingRequests ? ' (' + s.pendingRequests + ' waiting)' : '') + '.</p>';
        if (s.answersError) h += '<p class="no" id="wl-sync-ans-err">' + esc(s.answersError) + '</p>';
        h += '<div class="row"><button id="wl-sync-ans-pick">Choose answers sheet</button></div>';
      } else {
        h += '<p class="meta" id="wl-sync-ans" style="margin-top:10px">Answers sheet: <b>' + esc(s.answersName) + '</b> (checked on each sync).</p>';
        if (s.answersPlain) h += '<p class="no" id="wl-sync-ans-plain">That’s a plain file, not the answers Doc, so no answers will come through it. Tap Change answers sheet and pick <b>wellness-answers-doc</b> (the blue doc icon).</p>';
        if (s.answersError) h += '<p class="no" id="wl-sync-ans-err">' + esc(s.answersError) + '</p>';
        if (notAnswersDoc(s) && !/answers-doc/.test(s.answersError)) h += '<p class="meta" id="wl-sync-ans-doc">Answers from cloud runs now come only through the Google Doc <b>wellness-answers-doc</b> (blue doc icon): tap Change answers sheet and pick it.</p>';
        h += '<div class="row"><button id="wl-sync-ans-pick">Change answers sheet</button><button class="link" id="wl-sync-ans-forget">Remove sheet</button></div>';
      }
    }
    h += '<p style="margin:8px 0 0"><button class="link" id="wl-sync-forget">Turn off Drive sync</button></p></div>';
    return h;
  }
  /* After a restore, Drive's sync file gets the restored data straight away (not up to 30 min later), and a write that
     was already on its way with the old data is followed by this one. */
  function syncAfterRestore() {
    var ds = window.WL && WL.driveSync;
    try { if (ds && ds.status().configured) ds.sync({ auto: false }).catch(function () {}); } catch (e) {}
  }
  /* Confirmation message before restoring a backup file or Drive backup: warns plainly when the backup is older
     than the newest day of data already on this phone (486). */
  function restoreConfirmMsg(text, name, fromDrive) {
    var sc = window.WLSyncCore;
    var info = sc && sc.describeBackup ? sc.describeBackup(text) : null;
    var newest = sc && sc.newestDataDay ? sc.newestDataDay(backupObj().stores, new Date()) : null;
    if (info && info.exported && newest && sc.isOlderBackup && sc.isOlderBackup(info.exported, newest)) {
      return 'This backup is from ' + new Date(info.exported).toLocaleDateString() +
        '; days after it on this phone will be replaced.' + (name ? ' (' + name + ')' : '') + ' Restore anyway?';
    }
    if (fromDrive) {
      return 'Replace what is on this phone with the Drive backup' +
        (info && info.exported ? ' from ' + new Date(info.exported).toLocaleDateString() : '') +
        (name ? ' (' + name + ')' : '') + '?';
    }
    return 'Replace what is on this phone with the backup from that file?';
  }
  function handleDriveRestore(ok, text, name) {
    if (!ok) { toast(text || 'Could not read that Google Drive file'); return; }
    try {
      var msg = restoreConfirmMsg(text, name, true);
      if (!window.confirm || window.confirm(msg)) {
        var bad = restoreText(text) || []; applyLook();
        toast(bad.length ? 'Backup restored, except ' + bad.join(', ') + ' (unreadable there; kept as it was)' : 'Backup restored from Google Drive');
        route();
        syncAfterRestore();
      }
    } catch (e) { toast((e && e.message) || 'Could not read that file'); }
  }
  function wireSync() {
    var ds = window.WL && WL.driveSync; if (!ds || !ds.available()) return;
    var p = $('#wl-sync-pick'); if (p) p.onclick = function () { ds.pick(); };
    var r = $('#wl-sync-restore'); if (r) r.onclick = function () { ds.pickRestore(); };
    var ap = $('#wl-sync-ans-pick'); if (ap) ap.onclick = function () { ds.pickAnswers(); };
    var af = $('#wl-sync-ans-forget'); if (af) af.onclick = function () { ds.forgetAnswers(); toast('Answers sheet removed'); };
    var n = $('#wl-sync-now'); if (n) n.onclick = function () {
      n.disabled = true; n.textContent = 'Syncing…';
      ds.sync({ auto: false }).then(function (r) {
        if (r && r.skipped) return;
        toast(r && r.answersError ? 'Synced backup, but could not read the answers sheet' : 'Synced with Google Drive');
      }, function (e) { toast((e && e.message) || 'Sync failed'); });
    };
    var f = $('#wl-sync-forget'); if (f) f.onclick = function () {
      if (f.dataset.sure) { clearTimeout(f._t); ds.forget(); toast('Drive sync turned off'); return; }
      f.dataset.sure = '1'; f.textContent = 'Tap again to turn off';
      clearTimeout(f._t);
      f._t = setTimeout(function () { if (f.isConnected) { delete f.dataset.sure; f.textContent = 'Turn off Drive sync'; } }, 4000);
    };
  }
  function redrawSync() {
    var el = $('#wl-sync'); if (el) { el.outerHTML = syncHtml(); wireSync(); }
    var bn = $('#wl-backup'); if (bn && !backupDue()) bn.remove();
    var sn = $('#wl-sync-nudge'); if (sn && !syncNudge()) sn.remove();
  }
  // coming back from Android's "Install unknown apps" screen: show the new state
  document.addEventListener('visibilitychange', function () { if (!document.hidden) redrawUpdate(); });
  // an update never installs during a guided prayer or calm session (Android asks the page)
  if (window.MutationObserver && native && native.setBusy) {
    new MutationObserver(function () { try { native.setBusy(document.body.classList.contains('in-session')); } catch (e) {} })
      .observe(document.body || document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }

  /* One backup file for the whole app: {app:'wellness', stores:{key: json}}. Old Faith Companion backups still restore. */
  function backupObj() {
    var stores = {};
    order.forEach(function (id) { (modules[id].storageKeys || []).forEach(function (k) { var v = lsGet(k); if (v != null) stores[k] = v; }); });
    var v = lsGet(SKEY); if (v != null) stores[SKEY] = v;
    if (window.WLNotes) { var nv = lsGet(WLNotes.KEY); if (nv != null) stores[WLNotes.KEY] = nv; }
    return { app: 'wellness', exported: new Date().toISOString(), stores: stores };
  }
  function backupText() {
    return JSON.stringify(backupObj(), null, 1);
  }
  function validateShell(raw) {
    try {
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
      var d = {
        theme: ['auto', 'light', 'dark', 'night'].indexOf(o.theme) >= 0 ? o.theme : 'auto',
        textSize: [0.9, 1, 1.15, 1.3].indexOf(o.textSize) >= 0 ? o.textSize : 1
      };
      ['since', 'lastBackup', 'syncLater'].forEach(function (k) {
        if (typeof o[k] === 'string' && !isNaN(Date.parse(o[k]))) d[k] = o[k];
      });
      if (window.WLDates.isDate(o.nudged)) d.nudged = o.nudged;
      return JSON.stringify(d);
    } catch (e) { return null; }
  }
  function restoreText(text) {
    var raw = String(text == null ? '' : text);
    if (raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);
    var o = JSON.parse(raw);
    if (o && o.app === 'faith-companion' && modules.faith && modules.faith.importOld) { modules.faith.importOld(raw); return; }
    if (!o || o.app !== 'wellness' || !o.stores || typeof o.stores !== 'object') throw new Error('This is not a backup from this app.');
    var allowed = {}, skipped = []; allowed[SKEY] = 1;
    if (window.WLNotes) allowed[WLNotes.KEY] = 1;
    order.forEach(function (id) { (modules[id].storageKeys || []).forEach(function (k) { allowed[k] = 1; }); });
    // check every part first, then write them all; if the phone runs out of space part way, put back what was there
    // (a half-restored phone that says "Backup restored" is worse than a clear "nothing was changed")
    var writes = [];
    Object.keys(o.stores).forEach(function (k) {
      if (!allowed[k] || typeof o.stores[k] !== 'string') return;
      if (k === SKEY) { var sv = validateShell(o.stores[k]); if (sv != null) writes.push([k, sv]); else skipped.push('Settings'); return; }
      if (window.WLNotes && k === WLNotes.KEY) { var nv = WL.notes && WL.notes.validateRaw ? WL.notes.validateRaw(o.stores[k]) : null; if (nv != null) writes.push([k, nv]); else skipped.push('Autopilot notes'); return; }
      var m = order.map(function (id) { return modules[id]; }).filter(function (m) { return (m.storageKeys || []).indexOf(k) >= 0; })[0];
      var val = o.stores[k];
      if (m && m.validate) val = m.validate(k, val); // each module checks its own data
      if (val != null) writes.push([k, val]); else if (m) skipped.push(m.title || m.id || k);
    });
    var before = writes.map(function (w) { return [w[0], lsGet(w[0])]; });
    for (var i = 0; i < writes.length; i++) {
      if (lsSet(writes[i][0], writes[i][1])) continue;
      for (var j = i; j >= 0; j--) {          // roll back (the failed one too: a failed setItem may leave it either way)
        if (before[j][1] == null) { try { localStorage.removeItem(before[j][0]); } catch (e) {} } else lsSet(before[j][0], before[j][1]);
      }
      throw new Error('Not enough space on this phone to restore that backup. Nothing was changed.');
    }
    SH = shellStore.load();
    if (WL.notes && WL.notes.reload) WL.notes.reload();
    order.forEach(function (id) { if (modules[id].reload) modules[id].reload(); });
    return skipped; // parts whose data in the backup was unreadable (left as they were)
  }

  function saveFile(name, text) {
    if (native && native.saveFile) {
      try {
        var where = native.saveFile(name, text);
        toast(where ? 'Saved to ' + where : 'Could not save the file');
        return !!where;
      } catch (e) { toast('Could not save the file'); return false; }
    }
    var a = document.createElement('a');
    var url = URL.createObjectURL(new Blob([text], { type: /\.txt$/i.test(name) ? 'text/plain' : 'application/json' }));
    a.href = url;
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 10000);
    toast('Saved ' + name);
    return true;
  }

  function wireShell() {
    $$('[data-look]').forEach(function (b) {
      b.onclick = function () { var v = b.dataset.val; setLook(b.dataset.look, isNaN(+v) ? v : +v); route(); };
    });
    wireUpdate(); wireVoice(); wireSync();
    wireUpdNudge();
    // 901: the picker from Home; the card goes once the Doc is read again (or comes back with the next refusal)
    var rp = $('#wl-sync-repick'); if (rp) rp.onclick = function () { WL.driveSync.pickAnswers(); };
    var sl = $('#wl-sync-later'); if (sl) sl.onclick = function () { saveShellField('syncLater', new Date().toISOString()); var c = $('#wl-sync-nudge'); if (c) c.remove(); };
    var ld = $('#wl-logday'); if (ld) ld.onchange = function () { setLogDay(ld.value || null); toast(ld.value ? 'Logging for ' + dayLabel(ld.value) : 'Logging for today'); };
    var ex = $('#wl-export'); if (ex) ex.onclick = function () {
      if (saveFile('wellness-backup-' + isoDate() + '.json', backupText())) {
        saveShellField('lastBackup', new Date().toISOString()); route();
      }
    };
    var im = $('#wl-import');
    if (im) im.onchange = function () {
      var f = im.files && im.files[0]; im.value = ''; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var raw = String(r.result), msg = restoreConfirmMsg(raw, '', false);
          if (!window.confirm || window.confirm(msg)) {
            var bad = restoreText(raw) || []; applyLook();
            toast(bad.length ? 'Backup restored, except ' + bad.join(', ') + ' (unreadable there; kept as it was)' : 'Backup restored'); route(); syncAfterRestore();
          }
        } catch (e) { toast(e.message || 'Could not read that file'); }
      };
      r.readAsText(f);
    };
  }

  function route() {
    view = view || document.getElementById('view');
    var parts = (location.hash || '#home').slice(1).split('/');
    var id = parts[0] || 'home';
    var m = modules[id];
    speech.stop(); // nothing keeps talking on a screen that has no Stop button
    if (window.WLNoise) WLNoise.stop();
    darkScreen.stop(); // nor stays dark (each part also stops it when it leaves)
    if (current && current.leave) try { current.leave(); } catch (e) {}
    document.body.className = '';
    current = m || null;
    if (m) m.route(parts.slice(1), view);
    else {
      view.innerHTML = id === 'settings' ? settingsHtml() : home(); wireShell();
      $$('.home-card').forEach(function (el) { var mm = modules[el.dataset.module]; if (mm && mm.wireCard) try { mm.wireCard(el); } catch (e) {} });
    }
    var bar = document.getElementById('wl-bar');
    if (bar) {
      bar.innerHTML = '<button class="link" id="wl-bar-note" data-wl-note="1" type="button">💡 Note for autopilot' + noteReplyBadge() + '</button>';
    }
    var tab = m ? (m.navAs || id) : 'home';
    $$('nav#tabs a').forEach(function (a) {
      if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    drawLogDay();
    if (!m || !m.keepScroll) window.scrollTo(0, 0);
    if (id === 'settings' && (parts[1] === 'sync' || parts[1] === 'voice')) { var sc = $('#wl-' + parts[1]); if (sc && sc.scrollIntoView) sc.scrollIntoView(); }
  }

  function start() {
    applyLook();
    var nav = document.getElementById('tabs');
    if (nav) nav.innerHTML = '<a href="#home" data-tab="home"><span class="ico" aria-hidden="true">⌂</span>Home</a>' +
      order.filter(function (id) { return modules[id].nav; }).map(function (id) {
        var m = modules[id];
        return '<a href="#' + id + '" data-tab="' + id + '"><span class="ico" aria-hidden="true">' + m.icon + '</span>' + esc(m.short || m.title) + '</a>';
      }).join('');
    window.addEventListener('hashchange', route);
    window.addEventListener('pagehide', function () {
      order.forEach(function (id) { if (modules[id].saveNow) modules[id].saveNow(); });
      if (WL.driveSync) WL.driveSync.autoSync();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        order.forEach(function (id) { if (modules[id].saveNow) modules[id].saveNow(); });
        if (WL.driveSync) WL.driveSync.autoSync();
      } else {
        applyLook();
        var id = ((location.hash || '#home').slice(1).split('/')[0]) || 'home';
        var editing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
        if (!current && id !== 'settings' && !$('#me-sheet') && !editing && makeHomeStamp() !== homeStamp) route();
      }
    });
    if (WL.driveSync) {
      WL.driveSync.onState(redrawSync);
      if (WL.driveSync.onRestore) WL.driveSync.onRestore(handleDriveRestore);
      WL.driveSync.start();
    }
    if (WL.notes && WL.notes.onChange) WL.notes.onChange(function () { redrawSync(); redrawNotesBadge(); });
    route();
  }

  // The Android app calls these.
  window.FCSaveNow = function () {
    order.forEach(function (id) { if (modules[id].saveNow) modules[id].saveNow(); });
    if (WL.driveSync) WL.driveSync.autoSync();
  };
  window.FCPauseSession = function () { if (current && current.pause) current.pause(); };

  /* Modals redraw their box with innerHTML: focusKey() names the focused control (#id or its data-* values) so
     refocus() can put focus back on the same control afterwards instead of losing it to <body>; trapTab() keeps Tab /
     Shift+Tab inside an aria-modal dialog (TalkBack and a keyboard never wander into the page behind it). */
  function focusKey(el) {
    if (!el || el === document.body || !el.getAttribute) return '';
    if (el.id) return '#' + (window.CSS && CSS.escape ? CSS.escape(el.id) : el.id);
    var sel = '';
    for (var i = 0; i < el.attributes.length; i++) {
      var a = el.attributes[i];
      // every data-* value, so the Practising and Got it buttons of one item stay apart
      if (/^data-/.test(a.name)) sel += '[' + a.name + '="' + String(a.value).replace(/["\\]/g, '\\$&') + '"]';
    }
    return sel ? el.tagName.toLowerCase() + sel : '';
  }
  function focusables(box) {
    return [].slice.call(box.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])'))
      .filter(function (e) { return e.offsetParent !== null || e === document.activeElement; });
  }
  function refocus(box, key, fallback) {
    var el = null;
    try { el = key ? box.querySelector(key) : null; } catch (e) { el = null; }
    if (!el && fallback) { try { el = typeof fallback === 'string' ? box.querySelector(fallback) : fallback; } catch (e) { el = null; } }
    if (!el) el = focusables(box)[0] || null;
    if (el && el.focus) try { el.focus(); } catch (e) {}
    return el;
  }
  /* After a row is removed and the screen redrawn (520): put focus on the same kind of button in the row that took
     its place (selector, index), or the one before, else the fallback (a heading, search box or add button), so a
     keyboard or screen-reader user isn't sent back to the top of the page. Call before the redraw: it returns a
     function to call after it. */
  function keepRowFocus(btn, selector, fallback, always) {
    var shown = function () { var r = document.getElementById('view') || document; return Array.prototype.filter.call(r.querySelectorAll(selector), function (e) { return e.offsetParent !== null; }); };
    var was = always || (btn && btn === document.activeElement); // (always: the button was in a sheet the redraw closes)
    var i = shown().indexOf(btn);
    return function () {
      if (!was) return null;
      var root1 = document.getElementById('view') || document, all = shown(), el = null;
      if (all.length) el = all[Math.max(0, Math.min(i, all.length - 1))];
      if (!el && fallback) { try { el = root1.querySelector(fallback); } catch (e) { el = null; } }
      if (!el) el = root1.querySelector('h1, h2');
      // a heading takes focus only with a tabindex (and never a text box here: on a phone that pops the keyboard up)
      if (el && !el.matches('a[href], button, input, select, textarea, [tabindex]')) el.tabIndex = -1;
      if (el && el.focus) try { el.focus(); } catch (e) {}
      return el;
    };
  }
  /* Edit a list entry where it is (546: old journal entries): the entry's text turns into a box with Save / Cancel;
     Escape cancels. onSave(text) gets the trimmed text and redraws; empty text is refused with a plain line. */
  var editSeq = 0;
  function editInPlace(li, text, onSave) {
    if (!li || li.querySelector('.wl-edit')) return null;
    // one box at a time (552): another row's open box closes as if Cancel was tapped
    Array.prototype.forEach.call(document.querySelectorAll('.wl-edit .wl-edit-cancel'), function (c) { c.click(); });
    var p = li.querySelector('p'), id = 'wl-edit-' + (++editSeq);
    // the text and the row's buttons (also a row of buttons in a div, as on the Prayer list) step aside while editing
    var hide = Array.prototype.filter.call(li.children, function (c) { return c.tagName === 'P' || c.tagName === 'BUTTON' || (c.tagName === 'DIV' && c.querySelector('button')); });
    var opener = document.activeElement && li.contains(document.activeElement) ? document.activeElement : null;
    var box = document.createElement('div');
    box.className = 'wl-edit';
    box.innerHTML = '<label class="sr" for="' + id + '">Edit this entry</label><textarea id="' + id + '" class="wl-edit-ta"></textarea>' +
      '<div class="row" style="margin-top:6px"><button class="primary wl-edit-save" type="button">Save</button><button class="wl-edit-cancel" type="button">Cancel</button></div>' +
      '<p class="meta wl-edit-msg" aria-live="polite"></p>';
    hide.forEach(function (c) { c.hidden = true; });
    if (p && p.nextSibling) li.insertBefore(box, p.nextSibling); else li.appendChild(box);
    var ta = box.querySelector('textarea');
    ta.value = String(text == null ? '' : text);
    function cancel() {
      box.remove(); hide.forEach(function (c) { c.hidden = false; });
      if (opener && opener.focus) try { opener.focus(); } catch (e) {}
    }
    function save() {
      var v = ta.value.trim();
      if (!v) { box.querySelector('.wl-edit-msg').textContent = 'Write something, or use Delete to remove it.'; ta.focus(); return; }
      onSave(v);
    }
    box.querySelector('.wl-edit-save').onclick = save;
    box.querySelector('.wl-edit-cancel').onclick = cancel;
    box.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cancel(); } });
    try { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) {}
    return box;
  }
  function trapTab(modal) {
    modal.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Tab') return;
      var f = focusables(modal); if (!f.length) return;
      var first = f[0], last = f[f.length - 1], a = document.activeElement;
      if (ev.shiftKey && (a === first || !modal.contains(a))) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && (a === last || !modal.contains(a))) { ev.preventDefault(); first.focus(); }
    });
  }
  window.WL = {
    focusKey: focusKey, refocus: refocus, keepRowFocus: keepRowFocus, editInPlace: editInPlace, trapTab: trapTab,
    register: register, start: start, route: route, logNow: logNow, logDay: getLogDay, setLogDay: setLogDay, store: store, $: $, $$: $$, esc: esc, toast: toast, isoDate: isoDate,
    speech: speech, bell: bell, softBell: softBell, tick: tick, keepAwake: keepAwake, dimScreen: dimScreen, darkScreen: darkScreen, wordsSeconds: wordsSeconds, applyLook: applyLook, themeNow: themeNow,
    refreshToday: refreshToday, saveFile: saveFile, native: native, modules: modules, backupObj: backupObj, backupText: backupText, restoreText: restoreText
  };
})();

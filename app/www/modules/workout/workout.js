/* Workout module: #workout (today's session with set logging and a rest timer), #workout/history, #workout/settings. */
(function () {
  'use strict';
  var W = window.WorkoutCore, esc = WL.esc, $ = WL.$, $$ = WL.$$;
  var store = WL.store('wl.workout.v1', W.defaults);
  var S = store.load(), view = null, dayChoice = null, forceAhead = false, chartEx = '', chartMetric = 'best', chartVar = '__all__', pastOpen = false, allDaysOpen = false, focusAllDays = false, allDaysLimit = 20, tagPicks = null, filled = null, drawnPlan = null, drawnOn = '', drawn; // drawnPlan, drawnOn: the plan day (A/B/C) on it and its date (a day he picked yesterday isn't picked today); drawn: the earlier day (or null) the page shows, undefined when it isn't Move's Today; filled: sets added by "Fill in the rest" (900), for Undo
  var rest = null, restTimer = null, restHideTimer = null, clockTimer = null; // rest = {end, label, next, set}
  function save() { store.save(S); }

  function fmt(secs) { secs = Math.max(0, Math.round(secs)); var m = Math.floor(secs / 60), s = secs % 60; return m + ':' + (s < 10 ? '0' : '') + s; }
  function unit(e) { return e.track === 'sec' ? 'sec' : e.track === 'min' ? 'min' : 'reps'; }

  /* the phone's alarm for the rest's end (beeps with the screen off); the page beeps itself when on screen */
  function alarm() { var n = WL.native; if (n && n.restAlarm) try { n.restAlarm(rest ? Math.max(0, rest.end - Date.now()) : 0, rest ? rest.label : ''); } catch (e) {} }

  var beepCtx = null;
  function beep() {
    try {
      beepCtx = beepCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (beepCtx.state === 'suspended' && beepCtx.resume) beepCtx.resume();
      var ctx = beepCtx, t = ctx.currentTime;
      for (var i = 0; i < 2; i++) {
        var o = ctx.createOscillator(), g = ctx.createGain(), s = t + i * 0.28;
        o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.25, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.22);
        o.start(s); o.stop(s + 0.24);
      }
    } catch (e) {}
    try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) {}
  }

  function subnav(tab) {
    return '<div class="subnav ui">' + [['', 'Today'], ['history', 'Progress'], ['settings', 'Setup']].map(function (t) {
      return '<a href="#workout' + (t[0] ? '/' + t[0] : '') + '"' + (t[0] === tab ? ' aria-current="page"' : '') + '>' + t[1] + '</a>';
    }).join('') + '</div>';
  }

  /* Logged for the day picked on Home ("Log for an earlier day"), or now. */
  function now() { return WL.logNow ? WL.logNow() : new Date(); }
  /* 900: the earlier day being logged for ('2026-12-23'), or null for today; and the time its next set gets. */
  function pastDay() { return WL.logDay ? WL.logDay() : null; }
  /* 903: "Logging for <day>" ends by itself after 2 hours, while the page may still show that day (the phone lay there):
     a tap then would log it for today. So the page is drawn again for today and that tap does nothing. */
  function outOfDate() {
    if (drawn === undefined || pastDay() === drawn && (!drawnPlan || planDay() === drawnPlan && (!dayChoice || W.openSession(S, now()) || W.iso(now()) === drawnOn))) return false;
    var was = drawn;
    rest = null; alarm(); dayChoice = null; filled = null; renderToday();
    WL.toast(was ? 'Move shows today again. Pick the day once more to log for it.' : 'A new day: this is the workout that’s next.');
    return true;
  }
  /* The plan a tap would log for. 910: the page left open overnight still shows yesterday's (drawnPlan). */
  function planDay() { var o = W.openSession(S, now()); return o ? o.day : (dayChoice || W.nextDay(S, now())); }
  document.addEventListener('click', function (e) {
    if (drawn === undefined || !view || !view.contains(e.target) || !e.target.closest('button')) return;
    if (outOfDate()) { e.stopPropagation(); e.preventDefault(); }
  }, true);
  function stamp() { return pastDay() ? W.stampAt(S, now()) : undefined; }
  function weekday(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString(undefined, { weekday: 'long' }); }
  function dayName(iso) { return iso === W.iso(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - 1)) ? 'Yesterday' : weekday(iso); }
  function fullDate(iso) {
    var t = new Date(), todayIso = W.iso(t), yestIso = W.iso(new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1));
    if (iso === todayIso) return 'Today';
    if (iso === yestIso) return 'Yesterday';
    var p = String(iso || '').split('-');
    if (p.length !== 3) return iso || '';
    var opts = { weekday: 'short', month: 'short', day: 'numeric' };
    if (+p[0] !== t.getFullYear()) opts.year = 'numeric';
    return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString(undefined, opts);
  }

  /* 900: "Log or edit an earlier day" on Move itself: the last 7 days with what's logged on each. */
  function earlierHtml() {
    var t = new Date(), h = '';
    for (var i = 1; i <= 7; i++) {
      var iso = W.iso(new Date(t.getFullYear(), t.getMonth(), t.getDate() - i)), r = W.restOn(S, iso);
      var ses = S.sessions.filter(function (x) { return x.date === iso && x.sets.length; }), n = ses.reduce(function (a, x) { return a + x.sets.length; }, 0);
      h += '<li><button class="chip wo-early" type="button" data-early="' + iso + '"><b>' + esc(dayName(iso)) + '</b> <span class="meta">' + esc(shortDate(iso)) + ' · ' +
        esc(ses.length ? W.PROGRAM[ses[ses.length - 1].day].title.replace('Full body ', 'Day ') + ', ' + n + ' set' + (n === 1 ? '' : 's') : r ? 'rest day (' + r.toLowerCase() + ')' : 'nothing logged') + '</span></button></li>';
    }
    var total = W.allDays(S).length;
    if (total > 0) h += '<li><button class="chip wo-early" type="button" id="wo-all-days"><b>See all previous days</b> <span class="meta">' + total + ' day' + (total === 1 ? '' : 's') + ' logged in Progress</span></button></li>';
    return '<details class="ui" id="wo-earlier"><summary class="meta">Log or edit an earlier day</summary><ul class="wo-earlier">' + h + '</ul></details>';
  }
  /* 900: a workout from the last days that stops part way: he may have done the rest without logging it. */
  function leftOpenHtml() {
    var lo = pastDay() ? null : W.leftOpen(S, now()); if (!lo) return '';
    return '<div class="card ui" id="wo-leftopen" style="margin-top:8px"><p><b>' + esc(dayName(lo.session.date)) + '’s workout has ' + lo.done + ' of ' + lo.total + ' sets logged.</b> Did you do the rest?</p>' +
      '<div class="row"><button class="primary" id="wo-left-add" data-date="' + esc(lo.session.date) + '" data-id="' + esc(lo.session.id) + '">Add the rest</button><button id="wo-left-ok" data-id="' + esc(lo.session.id) + '">That’s all I did</button></div></div>';
  }
  function goDay(iso, id) {
    WL.setLogDay(iso); if (id) { W.reopen(S, id); save(); }
    rest = null; alarm(); dayChoice = null; forceAhead = false; filled = null;
    renderToday(); window.scrollTo(0, 0);
    var h1 = $('h1', view); if (h1) { h1.tabIndex = -1; try { h1.focus({ preventScroll: true }); } catch (e) {} }
  }

  function weekDots(when) {
    var st = W.weekStats(S, when), h = '<span class="dots" aria-label="' + st.thisWeek + ' of ' + st.target + ' workouts this week">';
    for (var i = 0; i < Math.max(st.target, st.thisWeek); i++) h += '<span class="dot' + (i < st.thisWeek ? ' on' : '') + '"></span>';
    return h + '</span>';
  }

  /* "Not for me?" on the coach line hides that line (whatever its numbers) for 14 days, like other guidance, so one tap
     never hides every later line ("Very sore today…", "It's been 14 days…") for good. */
  function coachKey(co) {
    return 'guide:coach:' + String(co || '').toLowerCase().replace(/[0-9]+/g, '#').replace(/[^a-z#]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  }
  function coachHidden(co) {
    var M = window.WLMe, n = Date.now();
    return !!(M && M.flagged && M.flagged('workout', coachKey(co), n - 14 * 864e5, n));
  }
  /* The one-tap weight chip under an exercise's advice: up a step (nextWeight), or down one (859, lighterWeight; 0 =
     without the dumbbell). Tapping it fills the weight and the bottom of the range (wired below, [data-stepup]). */
  function chipHtml(e, idx, nw, down, U) {
    var label = nw === 0 ? 'No dumbbell' : 'Use ' + esc(nw) + ' ' + U;
    return '<div class="chips ui" style="margin:4px 0 6px"><button class="chip primary" type="button" data-stepup="' + idx + '" data-w="' + esc(nw === 0 ? '' : nw) + '"' +
      (down ? ' data-down="1"' : '') + ' data-reps="' + esc(e.range[0]) + '">' + label + ' (aim for ' + esc(e.range[0]) + ')</button></div>';
  }
  function today() {
    drawnPlan = null;
    var open = W.openSession(S, now()), fin = !open && W.finishedToday(S, now()), past = pastDay();
    var day = open ? open.day : (dayChoice || W.nextDay(S, now())), plan = W.PROGRAM[day];
    var M = window.WLMe, co = W.coach(S, now(), meOpts());
    if (fin && !forceAhead) {
      var h0 = subnav('') + '<div class="row ui"><h1 class="grow" style="margin:0">' + (past ? esc(weekday(past)) + '’s workout' : 'Done for today') + ' \u2713</h1>' + weekDots(now()) + '</div>';
      if (!past && !coachHidden(co)) h0 += '<p class="meta ui">' + esc(co) + (M ? ' ' + M.fitLink('workout', coachKey(co), co) : '') + '</p>';
      if (M && !past) h0 += M.planLine('workout', { lastAt: W.lastDoneAt(S) });
      if (M) h0 += M.askHtml('workout', fin.id, 'Workout done \u2713 Quick questions (optional): they shape your next workouts');
      h0 += '<div class="card done-banner ui" id="wo-done-today"><p style="margin-bottom:6px"><b>Finished ' + esc(W.PROGRAM[fin.day].title) + '</b> (' + fin.sets.length + ' set' + (fin.sets.length === 1 ? '' : 's') + ').' + (past ? '' : ' Next time: <b>' + esc(plan.title) + '</b>.') + '</p>' +
        '<div class="row"><button id="wo-reopen" data-id="' + esc(fin.id) + '">' + (past ? 'Edit or add sets' : 'Carry on with it') + '</button><button class="link" id="wo-ahead">' + (past ? 'Log another workout' : 'Start ' + esc(plan.title) + ' anyway') + '</button></div></div>';
      return h0 + earlierHtml();
    }
    var h = subnav('') + '<div class="row ui"><h1 class="grow" style="margin:0">' + esc(plan.title) + '</h1>' + weekDots(now()) + '</div>' + leftOpenHtml();
    if (!past && !coachHidden(co)) h += '<p class="meta ui">' + esc(co) + (M ? ' ' + M.fitLink('workout', coachKey(co), co) : '') + '</p>';
    if (M && M.painNote && M.painNote()) {
      var pn = 'Pain came up after two workouts lately. Go lighter on the moves that hurt and check your form (the “How” notes). If it keeps up or is sharp, see a doctor or physio.';
      h += '<p class="gentle ui" id="wo-pain">' + esc(pn) + ' ' + M.fitLink('workout', 'guide:pain', pn) + '</p>';
    }
    if (M && !past) h += M.planLine('workout', { lastAt: W.lastDoneAt(S) });
    var dIso = W.iso(now()), worked = S.sessions.some(function (x) { return x.date === dIso && x.sets && x.sets.length; });
    if (W.askSore(S, now())) h += '<div class="card ui" id="wo-sore"><div class="meta">Sore from last time? (optional)</div><div class="chips">' + W.SORE_LEVELS.map(function (l) {
      return '<button class="chip" data-sore="' + esc(l) + '">' + esc(l) + '</button>'; }).join('') + '</div></div>';
    if (!open && !worked) {
      var rw = W.restOn(S, dIso);
      h += rw ? '<div class="card ui" id="wo-rest"><div class="row"><span class="grow">Rest day logged: <b>' + esc(rw) + '</b></span><button class="link" id="wo-rest-undo">Undo</button></div></div>'
        : (function () {
          // the picked day's check-in says unwell (487/489): the sheet is open with "Sick" first and highlighted
          var sk = !!(window.WLMe && (WLMe.unwellOn ? WLMe.unwellOn(dIso) : WLMe.unwell && WLMe.unwell())), rs = sk ? ['Sick'].concat(W.REST_REASONS.filter(function (r) { return r !== 'Sick'; })) : W.REST_REASONS;
          return '<details class="ui" id="wo-rest"' + (sk ? ' open' : '') + '><summary class="meta">' + (past ? 'Rested that day?' : 'Not training today?') + '</summary><div class="chips" style="margin-top:6px">' + rs.map(function (r) {
            return '<button class="chip' + (sk && r === 'Sick' ? ' primary' : '') + '" data-rest="' + esc(r) + '">' + esc(r) + '</button>'; }).join('');
        })() + '</div><p class="meta">It’s kept as a rest day with your reason, not a missed workout.</p></details>';
    }
    if (!open || past) h += earlierHtml();
    if (!open) h += '<div class="chips ui" style="margin-bottom:10px">' + W.ORDER.map(function (d) {
      return '<button class="chip" data-day="' + d + '" aria-pressed="' + (d === day) + '">' + W.PROGRAM[d].title.replace('Full body ', 'Day ') + '</button>';
    }).join('') + '</div>';
    if (W.askDumbbells(S, new Date())) h += '<div class="card ui" id="wo-db"><p><b>Got the adjustable dumbbells?</b> Switch to adding weight: when you hit the top of the range on every set, go up ' + (W.byPlates(S) ? 'to the next weight your plates make' : (W.wUnit(S) === 'kg' ? '2 kg (1 kg' : '5 lb (2.5 lb') + ' for small muscles)') + ' and start again at the bottom.</p>' +
      '<div class="row"><button class="primary" id="wo-db-yes">Yes, switch</button><button id="wo-db-no">Not yet</button></div></div>';
    if (!open && W.offerTwo(S, now())) h += '<div class="card ui" id="wo-two"><p><b>Busy weeks lately.</b> Would 2 workouts a week fit better right now? Full-body days still work every muscle twice a week. You can change it back in Setup.</p>' +
      '<div class="row"><button class="primary" id="wo-two-yes">Yes, 2 a week</button><button id="wo-two-no">Not now</button></div></div>';
    // 892: the 15-minute version (one round of each superset): offered over the holidays and from 8 pm; on until he switches back
    var quick = W.isQuick(S, now()), its = W.items(day, quick, S, open, W.iso(now()));
    drawnPlan = day; drawnOn = W.iso(now());
    if (quick) h += '<div class="card ui" id="wo-quick"><p><b>15-minute version:</b> one round of each superset, same moves and weights. It counts as a full workout.</p>' +
      '<div class="row"><button id="wo-quick-off">Do the full workout</button></div></div>';
    else if (!open && W.offerQuick(now())) h += '<div class="card ui" id="wo-quick"><p>Short on time? The <b>15-minute version</b> is one round of each superset, same moves and weights. It counts as a full workout.</p>' +
      '<div class="row"><button class="primary" id="wo-quick-on">15-minute version</button></div></div>';
    if (past) {
      var pr = open ? W.progressOf(open) : null, undoable = filled && open && filled.id === open.id && filled.sets.some(function (x) { return open.sets.indexOf(x) >= 0; });
      h += '<div class="card ui" id="wo-pastcard"><p>Log what you did' + (open ? ', or tap a set’s number to change it' : '') + '. No rest timer for an earlier day.</p><div class="row">' +
        (undoable ? '<span class="grow">Filled in ' + filled.sets.length + ' set' + (filled.sets.length === 1 ? '' : 's') + ' with last time’s numbers. Fix any that were different, then Finish.</span><button id="wo-unfill">Undo</button>'
          : !pr || pr.done < pr.total ? '<button id="wo-fill">' + (pr && pr.done ? 'I did the rest: fill it in like last time' : 'I did it all: fill it in like last time') + '</button>' : '<span class="meta">Every set is logged. Finish when it looks right.</span>') + '</div></div>';
    } else h += '<p class="meta ui">Warm up 2 minutes first: march on the spot, arm circles, 10 easy squats. Letters are supersets: one set of each, then rest.</p>';
    if (!past && W.offerPress(S, day, open)) h += '<div class="card ui" id="wo-press"><p><b>Use your bench for chest?</b> Day C can have the dumbbell bench press instead of pushups, so you can keep making it harder by adding weight. Pushups stay on Day A.</p>' +
      '<div class="row"><button class="primary" id="wo-press-yes">Yes, bench press</button><button id="wo-press-no">Keep pushups</button></div></div>';
    if (!open && !past && S.sessions.length && W.askBands(S)) h += '<div class="card ui" id="wo-bandask"><p><b>Use your resistance bands?</b> Which kind are they? One move changes to a band move, and it gets harder by going up a band.</p>' +
      '<div class="chips">' + BAND_LABELS.map(function (o) { return '<button class="chip" data-bandkind="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '<button class="chip" data-bandkind="">Not now</button></div></div>';
    var groupSeen = {};
    its.forEach(function (it, idx) {
      var e = W.EX[it.ex], lp = W.last(S, it.ex, open && open.id, past);
      var done = open ? open.sets.filter(function (x) { return x.i === idx; }) : [];
      var full = done.length >= it.sets;
      var sg = W.suggest(S, it, done, lp, !!past), w = W.showW(S, sg.w != null ? sg.w : '');
      var U = W.wUnit(S);
      var showWtIn = e.track === 'reps' && ((e.load && (!e.bodyweightFirst || S.equipment === 'adjustable')) || w !== '');
      var nw = !done.length && W.nextWeight ? W.nextWeight(S, it, lp) : null;
      // 859: every set below the range last time: one dumbbell step lighter (0 = without the dumbbell)
      var down = nw == null && !done.length && W.lighterWeight ? W.lighterWeight(S, it, lp) : null;
      if (down != null) nw = down;
      var head = it.group !== 'Z' && !groupSeen[it.group] ? '<div class="sslabel ui">Superset ' + it.group + '</div>' : '';
      groupSeen[it.group] = 1;
      h += head + '<div class="card ex' + (full ? ' ex-done' : '') + '" data-i="' + idx + '" data-ex="' + esc(it.ex) + '" id="ex-' + idx + '">' +
        '<div class="row"><h3 class="grow" style="margin:0">' + esc(it.ex) + (it.optional ? ' <span class="meta ui">optional</span>' : '') + '</h3>' +
        '<span class="setchips ui">' + Array.apply(null, Array(Math.max(it.sets, done.length))).map(function (_, k) {
          return done[k] ? '<button class="sc on" data-edit="' + k + '" aria-label="Set ' + (k + 1) + ': ' + done[k].val + '. Tap to fix">' + done[k].val + '</button>' : '<span class="sc"></span>';
        }).join('') + '</span></div><div class="editrow ui" hidden></div>' +
        '<p class="meta ui adv">' + esc(W.advice(S, it, lp, !!past)) + (done.length ? ' <span class="meta">Tap a set’s number to fix it.</span>' : '') + '</p>' +
        (nw != null && !full ? chipHtml(e, idx, nw, down != null, U) : '') +
        '<details class="ui"><summary class="meta">How</summary><p class="meta">' + esc(W.cueFor(S, it.ex)) + (W.doingText(S, it.ex) ? ' Now doing: ' + esc(W.doingLabel(S, it.ex)) + '.' : '') + (window.WLMe ? ' ' + WLMe.fitLink('workout', 'ex:' + it.ex, it.ex + ': ' + W.cueFor(S, it.ex)) : '') + '</p></details>' +
        (full ? '' : '<div class="row ui logrow"><button class="step" data-d="-1" aria-label="One less">−</button><input type="number" inputmode="numeric" class="val" value="' + esc(sg.val) + '" aria-label="' + esc(unit(e)) + '"><button class="step" data-d="1" aria-label="One more">+</button><span class="meta">' + unit(e) + '</span>' +
          (showWtIn ? '<input type="number" inputmode="decimal" class="wt" value="' + esc(w) + '" aria-label="Weight in ' + U + '"><span class="meta">' + U + '</span>' : '') +
          (e.ladder && !past ? bandHtml(it.ex) : past && W.hardSteps(it.ex).length && (e.ladder || W.doingText(S, it.ex) || lp && lp.mod) ? verHtml(it.ex, done, lp) : '') +
          '<button class="primary logbtn">Log set ' + (done.length + 1) + '</button></div>') + '</div>';
    });
    var fin = !open && W.finishedToday(S, now());
    if (fin) h = h.replace('</p>', function () { return '</p>' + (M ? M.askHtml('workout', fin.id, 'Workout done ✓ Quick questions (optional): they shape your next workouts') : '') + '<div class="card ui"><div class="row"><span class="grow">Finished ' + esc(W.PROGRAM[fin.day].title) + ' (' + fin.sets.length + ' sets) by mistake?</span><button id="wo-reopen" data-id="' + esc(fin.id) + '">Carry on with it</button></div></div>'; });
    h += '<div class="row ui" style="margin:8px 0 90px">' + (open ? '<button id="wo-undo">Undo last set</button><span class="grow"></span><button class="primary" id="wo-finish">Finish workout</button>' : '') + '</div>';
    h += '<div id="restbar" class="restbar ui" hidden><div class="grow"><div id="rest-label" class="meta"></div><div id="rest-time" class="rest-time">0:00</div></div><button id="rest-plus">+15 s</button><button id="rest-skip">Skip</button></div>';
    h += open && !(WL.logDay && WL.logDay()) ? '<div class="sessclock ui meta" id="sessclock"></div>' : '';
    return h;
  }

  function showRest() {
    var bar = $('#restbar'); if (!bar) return;
    clearInterval(restTimer);
    clearTimeout(restHideTimer); restHideTimer = null;
    if (!rest) { bar.hidden = true; return; }
    bar.hidden = false;
    $('#rest-label').textContent = rest.label;
    var tick = function () {
      if (!rest) { clearInterval(restTimer); return; }
      var left = (rest.end - Date.now()) / 1000;
      if (left <= 0) {
        // (back after the screen was off: the phone's alarm already beeped, don't beep again)
        clearInterval(restTimer); if (left > -3) beep();
        $('#rest-time').textContent = 'Go';
        var nx = rest.next != null ? $('#ex-' + rest.next) : null;
        rest = null;
        restHideTimer = setTimeout(function () { restHideTimer = null; var b = $('#restbar'); if (b && !rest) b.hidden = true; }, 2500);
        if (nx) nx.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      $('#rest-time').textContent = fmt(left);
    };
    tick(); if (rest) restTimer = setInterval(tick, 250);
  }

  function clock() {
    clearInterval(clockTimer);
    var open = W.openSession(S, now()), el = $('#sessclock'); if (!open || !el) return;
    // active time only: a break of over 90 min (half now, the rest tonight) isn't counted
    var t = function () { var e = $('#sessclock'); if (!e) return; var a = W.activeTime(open, new Date()); e.textContent = 'Session ' + fmt(a.secs) + (a.broke ? ' (not counting the break)' : ''); };
    t(); clockTimer = setInterval(t, 1000);
  }

  function renderToday() {
    if (!pastDay() && W.closeLeft(S, now())) save();
    drawn = pastDay();
    var open = !!W.openSession(S, now());
    document.body.classList.toggle('hide-bar', open);
    view.innerHTML = today(); wireToday(); showRest(); clock();
  }

  function wireToday() {
    $$('[data-early]').forEach(function (b) { b.onclick = function () { goDay(b.dataset.early); }; });
    var ad = $('#wo-all-days'); if (ad) ad.onclick = function () { allDaysOpen = true; focusAllDays = true; allDaysLimit = 20; location.hash = '#workout/history'; };
    var la = $('#wo-left-add'); if (la) la.onclick = function () { goDay(la.dataset.date, la.dataset.id); };
    var lk = $('#wo-left-ok'); if (lk) lk.onclick = function () { W.closeAsIs(S, lk.dataset.id); save(); renderToday(); WL.toast('Kept as it is. It counts as a workout.'); };
    var fl = $('#wo-fill'); if (fl) fl.onclick = function (ev) {
      if (ev && ev.detail > 1) return;
      var o = W.openSession(S, now()), sets = W.fillRest(S, o ? o.day : (dayChoice || W.nextDay(S, now())), now());
      o = W.openSession(S, now()); filled = o && sets.length ? { id: o.id, sets: sets } : null;
      save(); renderToday(); var ub = $('#wo-unfill'); if (ub) ub.focus();
    };
    var uf = $('#wo-unfill'); if (uf) uf.onclick = function () { if (filled) W.unfill(S, filled.sets); filled = null; save(); renderToday(); var fb = $('#wo-fill'); if (fb) fb.focus(); };
    $$('[data-day]').forEach(function (b) { b.onclick = function () { dayChoice = b.dataset.day; renderToday(); }; });
    var dy = $('#wo-db-yes'); if (dy) dy.onclick = function () { S.equipment = 'adjustable'; save(); WL.toast('Switched to adjustable dumbbells'); renderToday(); };
    $$('[data-rest]').forEach(function (b) { b.onclick = function () { W.logRest(S, W.iso(now()), b.dataset.rest, new Date()); save(); renderToday(); if (WL.refreshToday) WL.refreshToday(); }; });
    $$('[data-sore]').forEach(function (b) { b.onclick = function () { W.setSore(S, W.iso(now()), b.dataset.sore, new Date()); save(); renderToday(); }; });
    var ru = $('#wo-rest-undo'); if (ru) ru.onclick = function () { W.clearRest(S, W.iso(now())); save(); renderToday(); var rs = $('#wo-rest summary'); if (rs && rs.focus) rs.focus(); if (WL.refreshToday) WL.refreshToday(); };
    var qOn = $('#wo-quick-on'), qOff = $('#wo-quick-off');
    if (qOn) qOn.onclick = function () { W.setQuick(S, true, now()); save(); renderToday(); var b = $('#wo-quick-off'); if (b) b.focus(); };
    if (qOff) qOff.onclick = function () { W.setQuick(S, false, now()); save(); renderToday(); var b = $('#wo-quick-on') || $('.logbtn'); if (b && b.focus) b.focus(); };
    var ty = $('#wo-two-yes'); if (ty) ty.onclick = function () { S.target = 2; save(); WL.toast('2 workouts a week'); renderToday(); if (WL.refreshToday) WL.refreshToday(); };
    var py = $('#wo-press-yes'); if (py) py.onclick = function () { moves(function () { S.benchPress = true; }); save(); renderToday(); var x = $('#ex-1 .logbtn'); if (x) x.focus(); WL.toast('Day C has the bench press now. Change it in Setup.'); };
    var pn = $('#wo-press-no'); if (pn) pn.onclick = function () { S.benchAsked = W.iso(new Date()); save(); renderToday(); var x = $('#ex-1 .logbtn'); if (x) x.focus(); WL.toast('Pushups it is. You can change it in Setup.'); };
    $$('[data-bandkind]').forEach(function (b) { b.onclick = function () {
      moves(function () { S.bands = b.dataset.bandkind || false; }); save(); renderToday(); var x = $('.logbtn'); if (x) x.focus();
      WL.toast(S.bands ? bandToast() : 'No bands for now. They’re in Setup when you want them.');
    }; });
    var tn = $('#wo-two-no'); if (tn) tn.onclick = function () { S.twoAsked = W.iso(new Date()); save(); renderToday(); };
    var dn = $('#wo-db-no'); if (dn) dn.onclick = function () { S.dbAsked = W.iso(new Date()); save(); renderToday(); };
    $$('.ex').forEach(function (card) {
      var idx = +card.dataset.i, val = card.querySelector('.val');
      $$('.step', card).forEach(function (b) { b.onclick = function () { val.value = Math.max(0, (+val.value || 0) + +b.dataset.d); }; });
      var su = card.querySelector('[data-stepup]');
      if (su) su.onclick = function () {
        var wt = card.querySelector('.wt');
        if (wt) wt.value = su.dataset.w;
        if (val) val.value = su.dataset.reps;
        WL.toast((su.dataset.w ? 'Set to ' + su.dataset.w + ' ' + W.wUnit(S) : 'No dumbbell') + ' · aim for ' + su.dataset.reps + ' reps');
        var lb0 = card.querySelector('.logbtn');
        if (lb0 && lb0.focus) try { lb0.focus(); } catch (e) {}
      };
      var bd = card.querySelector('.band');
      if (bd) bd.onchange = function () {
        W.setHard(S, card.dataset.ex, bd.selectedIndex); save();
        if (outOfDate()) return;
        var y = window.scrollY, typed = val && val.value !== val.defaultValue ? val.value : null;
        renderToday(); window.scrollTo(0, y);
        if (typed !== null) $('#ex-' + idx + ' .val').value = typed; // the reps he already put in
        var again = $('#ex-' + idx + ' .band'); if (again) again.focus();
      };
      var lb = card.querySelector('.logbtn');
      if (lb) lb.onclick = function (ev) {
        if (ev && ev.detail > 1) return; // the second tap of a double-tap would log the next set too
        var v = +val.value; if (!(v > 0)) { val.focus(); return; }
        var day = W.openSession(S, now()) ? W.openSession(S, now()).day : (dayChoice || W.nextDay(S, now()));
        var wt = card.querySelector('.wt');
        var ver = card.querySelector('.ver'), op = W.openSession(S, now()), exName = card.dataset.ex;
        // an earlier day: the version he picked, else that time's, not today's (904)
        var mod = !pastDay() ? undefined : ver ? (ver.value === '__none__' ? null : ver.value) : W.modThen(S, exName, W.last(S, exName, op && op.id, pastDay()));
        var r = W.logSet(S, day, idx, v, wt ? W.toLb(S, wt.value) : null, now(), stamp(), mod);
        save();
        rest = r.rest.secs && !pastDay() ? // (900: nothing to rest for when it's an earlier day)
          { end: Date.now() + r.rest.secs * 1000, label: r.rest.label, next: r.rest.next } : null;
        alarm();
        var y = window.scrollY;
        renderToday();
        window.scrollTo(0, y);
        if (!rest) { var nxt = $('.ex:not(.ex-done)'); if (nxt) nxt.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      };
    });
    // tap a logged set to fix a mistyped number (or remove it)
    $$('[data-edit]').forEach(function (b) {
      b.onclick = function () {
        var card = b.closest('.ex'), idx = +card.dataset.i, k = +b.dataset.edit, row = card.querySelector('.editrow');
        var open = W.openSession(S, now()); if (!open) return;
        var set = open.sets.filter(function (x) { return x.i === idx; })[k]; if (!set) return;
        var exDef = W.EX[set.ex], showWt = set.w != null || (exDef && exDef.track === 'reps' && exDef.load);
        row.hidden = false;
        row.innerHTML = '<div class="row"><span class="meta">Set ' + (k + 1) + '</span><input type="number" inputmode="numeric" class="ed-val" value="' + esc(set.val) + '" aria-label="Fixed number">' +
          (showWt ? '<input type="number" inputmode="decimal" class="ed-wt" value="' + esc(set.w != null ? W.showW(S, set.w) : '') + '" aria-label="Weight in ' + W.wUnit(S) + '"><span class="meta">' + W.wUnit(S) + '</span>' : '') +
          '<button class="primary ed-save">Save</button><button class="ed-del">Remove</button><button class="link ed-cancel">Cancel</button></div>';
        var v = row.querySelector('.ed-val'); v.focus(); v.select();
        var wt = row.querySelector('.ed-wt');
        var y = function (focusNext) {
          var sy = window.scrollY; renderToday(); window.scrollTo(0, sy);
          if (focusNext) focusNext();
        };
        var doSave = function () {
          if (outOfDate()) return;
          if (!(+v.value > 0)) { v.focus(); return; }
          W.editSet(S, idx, k, v.value, wt ? W.toLb(S, wt.value) : undefined, now()); save();
          y(function () {
            var ed = document.querySelector('#ex-' + idx + ' [data-edit="' + k + '"]');
            if (ed && ed.focus) try { ed.focus(); } catch (e) {}
          });
          WL.toast('Set ' + (k + 1) + ' fixed: ' + (+v.value));
        };
        var doCancel = function () {
          row.onkeydown = null;
          row.hidden = true; row.innerHTML = '';
          if (b && b.isConnected && b.focus) try { b.focus(); } catch (e) {}
        };
        row.querySelector('.ed-save').onclick = doSave;
        row.querySelector('.ed-del').onclick = function () {
          W.editSet(S, idx, k, 0, undefined, now()); save();
          y(function () {
            var next = document.querySelector('#ex-' + idx + ' [data-edit="' + k + '"]') ||
              document.querySelector('#ex-' + idx + ' [data-edit="' + Math.max(0, k - 1) + '"]') ||
              document.querySelector('#ex-' + idx + ' .logbtn');
            if (next && next.focus) try { next.focus(); } catch (e) {}
          });
          WL.toast('Set ' + (k + 1) + ' removed');
        };
        row.querySelector('.ed-cancel').onclick = doCancel;
        row.onkeydown = function (ev) {
          if (ev.key === 'Escape') { ev.preventDefault(); doCancel(); }
        };
        [v, wt].forEach(function (inp) {
          if (!inp) return;
          inp.onkeydown = function (ev) {
            if (ev.key === 'Enter') { ev.preventDefault(); doSave(); }
          };
        });
      };
    });
    var ro = $('#wo-reopen'); if (ro) ro.onclick = function () { forceAhead = false; W.reopen(S, ro.dataset.id); save(); dayChoice = null; renderToday(); WL.toast('Carrying on: log the next set'); };
    var ah = $('#wo-ahead'); if (ah) ah.onclick = function () { forceAhead = true; renderToday(); };
    var u = $('#wo-undo'); if (u) u.onclick = function () { var s = W.undoSet(S, now()); save(); rest = null; alarm(); renderToday(); if (s) WL.toast('Removed ' + s.ex + ' set ' + s.n); };
    var f = $('#wo-finish'); if (f) f.onclick = function () {
      var open = W.openSession(S, now()), n = open ? open.sets.length : 0;
      W.endSession(S, now(), stamp()); save(); rest = null; filled = null; alarm(); dayChoice = null; forceAhead = false;
      WL.toast(n ? 'Workout saved: ' + n + ' sets. Well done.' : 'Nothing logged');
      renderToday(); window.scrollTo(0, 0);
    };
    var rs = $('#rest-skip'); if (rs) rs.onclick = function () { rest = null; alarm(); showRest(); };
    var rp = $('#rest-plus'); if (rp) rp.onclick = function () { if (rest) { rest.end += 15000; alarm(); } };
  }

  function sparkline(vals) {
    if (vals.length < 2) return '';
    var max = Math.max.apply(null, vals), min = Math.min.apply(null, vals), w = 120, hgt = 28;
    var pts = vals.map(function (v, i) { return (i * w / (vals.length - 1)).toFixed(1) + ',' + (hgt - 2 - (max === min ? hgt / 2 : (v - min) / (max - min) * (hgt - 4))).toFixed(1); }).join(' ');
    return '<svg class="spark" viewBox="0 0 ' + w + ' ' + hgt + '" width="' + w + '" height="' + hgt + '" aria-hidden="true"><polyline points="' + pts + '" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  }

  /* Sets per area this week (last week in brackets) and one line of advice. */
  function volume() {
    var v = W.weekVolume(S), adv = W.volumeAdvice(S);
    if (!adv) return '';
    var hideAdv = window.WLMe && WLMe.flagged && WLMe.flagged('workout', 'balance');
    return '<p class="meta" id="wo-volume" style="margin:.4em 0 0">Sets this week (last week): ' + W.AREAS.map(function (k) {
      return k + ' ' + v.thisWeek[k] + ' (' + v.lastWeek[k] + ')';
    }).join(' · ') + '</p>' + (hideAdv ? '' : '<p class="gentle" style="margin:.3em 0 0">' + esc(adv) + (window.WLMe ? ' ' + WLMe.fitLink('workout', 'balance', adv) : '') + '</p>');
  }

  /* 4 weeks x 7 days: filled = workout, outlined = a rest day he chose (reason in the label), faint = nothing. */
  function monthRow() {
    var days = W.fourWeeks(S, new Date());
    if (!days.some(function (d) { return d.kind === 'workout' || d.kind === 'rest'; })) return '';
    var name = function (iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); };
    var h = '<div id="wo-4w" class="wk4"><div class="wk4-row wk4-head meta" aria-hidden="true">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div>';
    for (var w = 0; w < 4; w++) {
      h += '<div class="wk4-row" role="list" aria-label="' + (w === 3 ? 'This week' : w === 2 ? 'Last week' : (3 - w) + ' weeks ago') + '">';
      days.slice(w * 7, w * 7 + 7).forEach(function (d) {
        var label = name(d.date) + ': ' + (d.kind === 'workout' ? (d.quick ? '15-minute workout' : 'workout') : d.kind === 'rest' ? 'rest day (' + d.why.toLowerCase() + ')' : d.kind === 'future' ? 'still to come' : 'nothing logged');
        h += '<span role="listitem" class="wk4-d wk4-' + d.kind + '" title="' + esc(label) + '" aria-label="' + esc(label) + '">' + (d.kind === 'rest' ? 'R' : d.quick ? '15' : '') + '</span>';
      });
      h += '</div>';
    }
    return h + '<p class="meta" style="margin:.3em 0 0"><span class="wk4-d wk4-workout wk4-key" aria-hidden="true"></span> workout · ' + (days.some(function (d) { return d.quick; }) ? '<span class="wk4-d wk4-workout wk4-key" aria-hidden="true">15</span> 15-minute version · ' : '') + '<span class="wk4-d wk4-rest wk4-key" aria-hidden="true">R</span> rest day you chose</p></div>';
  }

  function shortDate(iso) {
    var p = String(iso || '').split('-');
    if (p.length !== 3) return iso || '';
    var ms = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return (ms[+p[1] - 1] || '') + ' ' + (+p[2]);
  }

  /* 8-week bar chart of workouts per week with a dashed goal line (WHO/CSEP adult guideline: 2+ strength days/week). */
  function weeklyChartHtml() {
    var trend = W.weeklyTrend(S, new Date(), 8);
    if (!trend.some(function (x) { return x.workouts > 0; })) return '';
    var target = W.targetOf(S);
    var maxW = Math.max.apply(null, trend.map(function (x) { return x.workouts; }).concat([target + 1, 4]));
    var left = 24, right = 312, top = 16, bottom = 92, plotW = right - left, plotH = bottom - top;
    var step = plotW / trend.length, barW = Math.min(24, Math.floor(step * 0.62));
    var yAt = function (v) { return bottom - (v / maxW) * plotH; };
    var svg = '<svg class="wo-svg" id="wo-weekly-chart" viewBox="0 0 320 116" role="img" aria-label="Workouts per week over the last 8 weeks">';
    [0, target, maxW].filter(function (v, i, a) { return a.indexOf(v) === i; }).forEach(function (v) {
      var y = yAt(v).toFixed(1);
      svg += '<line x1="' + left + '" y1="' + y + '" x2="' + right + '" y2="' + y + '" stroke="var(--line)" stroke-width="1"/>';
      svg += '<text x="' + (left - 5) + '" y="' + (+y + 3).toFixed(1) + '" text-anchor="end">' + v + '</text>';
    });
    var ty = yAt(target).toFixed(1);
    svg += '<line x1="' + left + '" y1="' + ty + '" x2="' + right + '" y2="' + ty + '" stroke="var(--good)" stroke-width="1.5" stroke-dasharray="4 3"/>';
    svg += '<text class="wo-ref-lbl" x="' + right + '" y="' + Math.max(10, +ty - 4).toFixed(1) + '" text-anchor="end">Goal: ' + target + '/wk</text>';
    trend.forEach(function (wk, i) {
      var cx = left + step * (i + 0.5), x = (cx - barW / 2).toFixed(1);
      var bh = wk.workouts ? Math.max(4, (wk.workouts / maxW) * plotH) : 2;
      var y = (bottom - bh).toFixed(1);
      svg += '<rect x="' + x + '" y="' + y + '" width="' + barW + '" height="' + bh.toFixed(1) + '" rx="4" fill="var(--accent)"' + (wk.workouts ? '' : ' opacity="0.22"') + '><title>' + esc(wk.label + ': ' + wk.workouts + ' workout' + (wk.workouts === 1 ? '' : 's') + ', ' + wk.sets + ' sets') + '</title></rect>';
      if (wk.workouts) svg += '<text class="wo-val" x="' + cx.toFixed(1) + '" y="' + Math.max(11, +y - 4).toFixed(1) + '" text-anchor="middle">' + wk.workouts + '</text>';
      if (i === 0 || i === 3 || i === 5 || i === trend.length - 1) {
        svg += '<text x="' + cx.toFixed(1) + '" y="108" text-anchor="middle">' + esc(i === trend.length - 1 ? 'This wk' : wk.label) + '</text>';
      }
    });
    svg += '</svg><p class="meta" style="margin:.3em 0 0">Last 8 weeks · WHO/CSEP adult guideline: 2+ strength days/week.</p>';
    return svg;
  }

  /* A variation's short name for chips, lists and the graph: "Feet up + diamond". */
  function varName(mod, ex) {
    if (!mod && ex && W.EX[ex] && W.EX[ex].ladder) mod = W.stdText(ex); // 908: its lightest band
    if (!mod) return 'Standard';
    var t = String(mod).replace(/feet on a chair/g, 'feet up').replace(/close-grip \(diamond\) pushups/g, 'diamond');
    t = W.stepLabel(S, t);
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  /* 904: which version, for a set of an earlier day: this workout's last set's, else the one of the workout before it. */
  function verHtml(ex, done, lp) {
    var m = done.length ? (typeof done[done.length - 1].mod === 'string' ? done[done.length - 1].mod : null) : W.modThen(S, ex, lp);
    var o = modChoices(ex, m || '');
    if (m === null) o.unshift({ val: '__none__', label: 'Version not recorded' });
    return '<select class="ver" aria-label="Which version" style="flex-basis:100%">' + o.map(function (c) {
      return '<option value="' + esc(c.val) + '"' + (c.val === (m === null ? '__none__' : m) ? ' selected' : '') + '>' + esc(c.label) + '</option>'; }).join('') + '</select>';
  }
  /* 908: which band, on the log row of a band move: his choice is kept for the next sets and workouts. */
  function bandHtml(ex) {
    var cur = W.doingText(S, ex);
    return '<label class="row" style="flex-basis:100%"><span class="meta">Band</span><select class="band grow" aria-label="Which band">' + modChoices(ex, cur).map(function (c) {
      return '<option value="' + esc(c.val) + '"' + (c.val === cur ? ' selected' : '') + '>' + esc(c.label) + '</option>'; }).join('') + '</select></label>';
  }
  var BAND_LABELS = [['loops', 'Long loops'], ['handles', 'Tubes or flat bands'], ['mini', 'Short loops (mini)']];
  function moves(fn) { W.changeMoves(S, W.iso(new Date()), fn); }
  function bandToast() {
    var on = W.bandSwaps(S).filter(function (b) { return W.bandOn(S, b); });
    return on.length ? 'Day ' + on[0].day + ' has ' + on[0].to.toLowerCase() + ' now. Change it in Setup.' : 'Your bands are saved. Pick moves for them in Setup.';
  }
  function bandSetupHtml() {
    return '<div class="meta" style="margin:8px 0 4px">Resistance bands</div><div class="chips" id="wo-bands">' +
      BAND_LABELS.concat([['', 'Not using bands']]).map(function (o) { return '<button class="chip" data-bands="' + o[0] + '" aria-pressed="' + ((W.bandKind(S) || (S.bands === false ? '' : null)) === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>' +
      W.bandSwaps(S).map(function (b) {
        var on = W.bandOn(S, b);
        return '<div class="meta" style="margin:8px 0 4px">' + esc(b.label) + '</div><div class="chips">' + [[0, b.ex], [1, b.to + (b.id === 'down' ? ' (needs a door anchor)' : '')]].map(function (o) {
          return '<button class="chip" data-bandmove="' + b.id + '" data-on="' + o[0] + '" aria-pressed="' + (on === !!o[0]) + '">' + esc(o[1]) + '</button>'; }).join('') + '</div>';
      }).join('') +
      (W.bandKind(S) ? '<p class="meta" id="wo-band-note">Band 1 is your lightest, band 5 your heaviest. Start light, and pick the band on the move itself. Look a band over for nicks before you pull on it.</p>' : '');
  }
  function modChoices(ex, cur) {
    var steps = W.hardSteps(ex), out = [{ val: '', label: varName('', ex) }];
    for (var i = 0; i < steps.length; i++) {
      var val = W.stepsText(ex, i + 1);
      out.push({ val: val, label: varName(val) });
    }
    if (cur && !out.some(function (o) { return o.val === cur; })) out.push({ val: cur, label: varName(cur) });
    return out;
  }

  /* 904: workouts logged before the app kept the variation: one row each, filled in with a guess, saved in one go. */
  function tagHtml(ex) {
    var old = W.untagged(S, ex); if (!old.length) return '';
    var picks = tagPicks && tagPicks.ex === ex ? tagPicks.mods : {}; // what he already changed, kept when the graph is redrawn
    var e = W.EX[ex];
    return '<div class="card ui" id="wo-tag" data-ex="' + esc(ex) + '"><p><b>Which ' + esc(ex) + ' were the harder version?</b> The app didn’t keep that before. Here’s a guess from where your numbers dropped: change any that are wrong, then Save.</p>' +
      old.map(function (o) {
        var pick = Object.prototype.hasOwnProperty.call(picks, o.id) ? picks[o.id] : o.mod;
        var when = shortDate(o.date), txt = o.sets.join('/') + (o.w ? ' @ ' + W.wText(S, o.w) : '') + (e.track === 'sec' ? ' sec' : '');
        return '<label class="wo-tagrow" style="display:block;margin:0 0 10px"><span class="meta">' + esc(when + ': ' + txt) + '</span><select data-tag="' + esc(o.id) + '">' + modChoices(ex, o.mod).map(function (c) {
          return '<option value="' + esc(c.val) + '"' + (c.val === pick ? ' selected' : '') + '>' + esc(c.label) + '</option>'; }).join('') + '</select></label>';
      }).join('') + '<div class="row"><button class="primary" id="wo-tag-save">Save</button></div></div>';
  }

  /* Interactive per-exercise SVG progress graph with variation filtering and an age-group average or target reference line. */
  function exerciseChartHtml(rows) {
    if (!rows.length) return '';
    if (!chartEx || !rows.some(function (r) { return r.n === chartEx; })) {
      var pref = rows.filter(function (r) { return r.n === 'Pushups'; })[0] ||
        rows.filter(function (r) { return r.n === 'Plank'; })[0] ||
        rows.slice().sort(function (a, b) { return b.p.length - a.p.length; })[0];
      chartEx = pref.n;
      chartVar = '__all__';
    }
    var ex = chartEx, e = W.EX[ex], u = unit(e);
    var vars = W.variations(S, ex);
    var hasMods = vars.some(Boolean);
    if (chartVar !== '__all__' && vars.indexOf(chartVar) < 0) chartVar = '__all__';
    var series = W.exerciseSeries(S, ex, chartVar === '__all__' ? undefined : chartVar);
    var hasWeight = series.some(function (p) { return p.w > 0; });
    var metric = hasWeight && chartMetric === 'volume' ? 'volume' : 'best';
    var isStandardOnly = chartVar === '' || (chartVar === '__all__' && !hasMods);
    var bm = metric === 'best' && isStandardOnly ? W.benchmark(ex, S.age) : null;
    var WU = W.wUnit(S);
    // 778: volume in his unit (stored lb); bodyweight sessions count reps × 1 as before
    var vals = series.map(function (p) { return metric === 'volume' ? (p.w > 0 ? Math.round(p.totalReps * W.showW(S, p.w) * 10) / 10 : p.volume) : p.bestVal; });
    var rawMax = Math.max.apply(null, vals.concat(bm ? [bm.high || bm.avg, bm.avg] : [1]));
    var yMax = Math.max(4, Math.ceil(rawMax * 1.15));
    var left = 36, right = 308, top = 18, bottom = 134, plotW = right - left, plotH = bottom - top;
    var xAt = function (i) { return series.length === 1 ? left + plotW / 2 : left + (i * plotW / (series.length - 1)); };
    var yAt = function (v) { return bottom - (v / yMax) * plotH; };
    var svg = '<svg class="wo-svg" id="wo-ex-svg" viewBox="0 0 320 158" role="img" aria-label="' + esc(ex) + ' progress graph">';
    [0, Math.round(yMax / 2), yMax].forEach(function (v) {
      var y = yAt(v).toFixed(1);
      svg += '<line x1="' + left + '" y1="' + y + '" x2="' + right + '" y2="' + y + '" stroke="var(--line)" stroke-width="1"/>';
      svg += '<text x="' + (left - 5) + '" y="' + (+y + 3).toFixed(1) + '" text-anchor="end">' + v + '</text>';
    });
    if (bm) {
      if (bm.kind === 'age' && bm.low != null && bm.high != null) {
        var yHi = yAt(bm.high), yLo = yAt(bm.low);
        svg += '<rect x="' + left + '" y="' + yHi.toFixed(1) + '" width="' + plotW + '" height="' + Math.max(2, yLo - yHi).toFixed(1) + '" fill="var(--good)" opacity="0.12"/>';
      }
      var by = yAt(bm.avg).toFixed(1);
      svg += '<line x1="' + left + '" y1="' + by + '" x2="' + right + '" y2="' + by + '" stroke="var(--good)" stroke-width="1.5" stroke-dasharray="5 3"/>';
      var refLbl = bm.kind === 'age' ? 'Age ' + bm.bracket + ' avg: ' + bm.avg + ' ' + bm.unit : 'Target: ' + bm.avg + ' ' + bm.unit;
      svg += '<text class="wo-ref-lbl" x="' + (left + 4) + '" y="' + Math.max(11, +by - 4).toFixed(1) + '" text-anchor="start">' + esc(refLbl) + '</text>';
    }
    if (series.length >= 2) {
      // Break the line wherever the variation changes so a harder modifier never reads like a drop in strength.
      var runs = [], cur = null;
      series.forEach(function (p, i) {
        var m = p.mod || '';
        if (!cur || cur.mod !== m) { cur = { mod: m, pts: [] }; runs.push(cur); }
        cur.pts.push([i, vals[i]]);
      });
      runs.forEach(function (run) {
        if (run.pts.length >= 2) {
          var pts = run.pts.map(function (q) { return xAt(q[0]).toFixed(1) + ',' + yAt(q[1]).toFixed(1); });
          if (runs.length === 1) {
            var area = xAt(run.pts[0][0]).toFixed(1) + ',' + bottom + ' ' + pts.join(' ') + ' ' + xAt(run.pts[run.pts.length - 1][0]).toFixed(1) + ',' + bottom;
            svg += '<polygon points="' + area + '" fill="var(--accent)" opacity="0.14"/>';
          }
          svg += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
        }
      });
    }
    vals.forEach(function (v, i) {
      var cx = xAt(i).toFixed(1), cy = yAt(v).toFixed(1), last = i === vals.length - 1, isMod = !!series[i].mod;
      var tip = shortDate(series[i].date) + ': ' + v + (metric === 'volume' ? ' ' + WU + '·reps' : ' ' + u) + (isMod ? ' · ' + varName(series[i].mod) : hasMods ? ' · ' + varName('', ex) : '');
      var fill = isMod && chartVar === '__all__' ? 'var(--card)' : 'var(--accent)';
      var stroke = isMod && chartVar === '__all__' ? 'var(--accent)' : 'var(--card)';
      var sw = isMod && chartVar === '__all__' ? '2' : '1.5';
      svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (last ? 5 : 3.5) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"><title>' + esc(tip) + '</title></circle>';
      if (last) {
        var anchor = series.length === 1 ? 'middle' : 'end';
        svg += '<text class="wo-val" x="' + cx + '" y="' + Math.max(12, +cy - 8).toFixed(1) + '" text-anchor="' + anchor + '">' + esc(v + (metric === 'volume' ? '' : ' ' + u)) + '</text>';
      }
    });
    if (series.length === 1) {
      svg += '<text x="' + xAt(0).toFixed(1) + '" y="150" text-anchor="middle">' + esc(shortDate(series[0].date)) + '</text>';
    } else {
      svg += '<text x="' + left + '" y="150" text-anchor="start">' + esc(shortDate(series[0].date)) + '</text>';
      if (series.length >= 3) {
        var mid = Math.floor(series.length / 2);
        svg += '<text x="' + xAt(mid).toFixed(1) + '" y="150" text-anchor="middle">' + esc(shortDate(series[mid].date)) + '</text>';
      }
      svg += '<text x="' + right + '" y="150" text-anchor="end">' + esc(shortDate(series[series.length - 1].date)) + '</text>';
    }
    svg += '</svg>';
    var latest = series[series.length - 1], best = W.bestSet(S, ex, chartVar === '__all__' ? undefined : chartVar);
    var summary = '<p class="meta" style="margin:.45em 0 0">Best set' + (chartVar !== '__all__' ? ' (' + esc(varName(chartVar, ex)) + ')' : '') + ': <b>' + best.val + ' ' + u + (best.w ? ' @ ' + W.wText(S, best.w) : '') + (chartVar === '__all__' && hasMods ? ' (' + esc(varName(best.mod, ex)) + ')' : '') + '</b> · Latest (' + esc(shortDate(latest.date)) + '): ' + latest.sets.join('/') + (latest.w ? ' @ ' + W.wText(S, latest.w) : '') + (latest.mod ? ' (' + esc(varName(latest.mod)) + ')' : '') + '.</p>';
    var note = '';
    if (metric === 'volume') {
      note = '<p class="meta" id="wo-bench-note" style="margin:.25em 0 0">Total volume uses reps × logged weight (one dumbbell, plates only — the handle isn’t counted).</p>';
    } else if (e.ladder) {
      note = '<p class="meta" id="wo-bench-note" style="margin:.25em 0 0">Program set target: ' + e.range[0] + '–' + e.range[1] + ' ' + esc(u) + (hasMods ? ', then the next band. Lines break when the band changes.' : ', then the next band.') + '</p>';
    } else if (!isStandardOnly) {
      note = '<p class="meta" id="wo-bench-note" style="margin:.25em 0 0">Age-group averages are for the standard variation only, so modified sets aren’t compared against them.' + (vars.indexOf('') >= 0 ? ' Tap “Standard” above to compare standard sets.' : '') + ' Lines break when the variation changes.</p>';
    } else if (bm && bm.kind === 'age') {
      var wtCaveat = hasWeight ? ' Assumes bodyweight or light (~10 lb / 4.5 kg) dumbbells — not adjusted for your logged weight (one dumbbell, plates only).' : '';
      note = '<p class="meta" id="wo-bench-note" style="margin:.25em 0 0">Typical ' + esc(bm.bracket) + ' average: ' + bm.low + '–' + bm.high + ' ' + esc(bm.unit) + ' (midpoint ' + bm.avg + ', strong ' + bm.good + '+) · ' + esc(bm.source) + '.' + wtCaveat + ' General guidance, not medical advice.</p>';
    } else if (!S.age) {
      note = '<p class="meta" id="wo-bench-note" style="margin:.25em 0 0"><a class="link" href="#workout/settings">Set your age in Setup</a> to show an average for your age group on every exercise.</p>';
    } else if (e.range) {
      note = '<p class="meta" id="wo-bench-note" style="margin:.25em 0 0">Program set target: ' + e.range[0] + '–' + e.range[1] + ' ' + esc(u) + '.</p>';
    }
    var varHtml = vars.length >= 2 ? '<div class="chips" id="wo-chart-vars" role="group" aria-label="Filter by variation" style="margin-top:8px">' +
      '<button class="chip" data-wo-var="__all__" aria-pressed="' + (chartVar === '__all__') + '">All variations</button>' +
      vars.map(function (m) {
        return '<button class="chip" data-wo-var="' + esc(m) + '" aria-pressed="' + (chartVar === m) + '">' + esc(varName(m, ex)) + '</button>';
      }).join('') + '</div>' : '';
    return '<div class="card ui" id="wo-chart-card"><div class="row" style="margin-bottom:8px"><h3 class="grow" style="margin:0">Progress graph</h3></div>' +
      '<label class="sr" for="wo-chart-ex">Choose exercise to graph</label><select id="wo-chart-ex">' +
      rows.map(function (r) { return '<option value="' + esc(r.n) + '"' + (r.n === ex ? ' selected' : '') + '>' + esc(r.n) + ' (' + r.p.length + ')</option>'; }).join('') +
      '</select>' + varHtml +
      (hasWeight ? '<div class="chips" style="margin-top:8px"><button class="chip" data-wo-metric="best" aria-pressed="' + (metric === 'best') + '">Best set (' + esc(u) + ')</button><button class="chip" data-wo-metric="volume" aria-pressed="' + (metric === 'volume') + '">Total volume (reps × ' + WU + ')</button></div>' : '') +
      svg + summary + note + '</div>' + tagHtml(ex);
  }

  /* 780: Fix a past set: the last 3 finished workouts, each set a button; tap one to change its number, weight or variation. */
  function pastFixHtml() {
    var ses = W.recentFinished(S, 3); if (!ses.length) return '';
    return '<details class="card ui" id="wo-pastfix"' + (pastOpen ? ' open' : '') + '><summary><b>Fix a past set</b> <span class="meta">(a wrong number, weight, or variation)</span></summary>' +
      ses.map(function (s) {
        var byEx = [];
        s.sets.forEach(function (x, j) { var g = byEx.filter(function (b) { return b.ex === x.ex; })[0]; if (!g) byEx.push(g = { ex: x.ex, js: [] }); g.js.push(j); });
        return '<div class="wo-pf" data-ses="' + esc(s.id) + '"><p class="meta" style="margin:.6em 0 .2em"><b>' + esc(shortDate(s.date)) + '</b> · ' + esc(W.PROGRAM[s.day].title) +
          (s.date >= W.iso(new Date(Date.now() - 7 * 864e5)) ? ' · <button class="link" type="button" data-pfadd="' + esc(s.id) + '" data-date="' + esc(s.date) + '" aria-label="Add sets to ' + esc(shortDate(s.date)) + '">Add sets</button>' : '') + '</p>' +
          byEx.map(function (g) {
            return '<div class="row" style="flex-wrap:wrap;gap:4px;align-items:center"><span class="grow">' + esc(g.ex) + '</span>' + g.js.map(function (j) {
              var x = s.sets[j];
              return '<button class="chip" style="min-width:44px" data-pfix="' + j + '" aria-label="' + esc(g.ex + ' set ' + x.n + ': ' + x.val + (x.w ? ' at ' + W.wText(S, x.w) : '') + (x.mod ? ' (' + W.stepLabel(S, x.mod) + ')' : '') + '. Tap to fix') + '">' + esc(x.val + (x.w ? ' @' + W.showW(S, x.w) : '')) + '</button>';
            }).join('') + '</div>';
          }).join('') + '<div class="pf-edit" hidden></div></div>';
      }).join('') + '<p class="meta" style="margin:.5em 0 0">Weights in ' + W.wUnit(S) + '. Changes go to your Progress and the weekly plan.</p></details>';
  }

  function wirePastFix() {
    var det = $('#wo-pastfix'); if (!det) return;
    det.addEventListener('toggle', function () { pastOpen = det.open; });
    // 900: a set that was never logged: that day opens on Move
    $$('[data-pfadd]', det).forEach(function (b) { b.onclick = function () { var id = b.dataset.pfadd; WL.setLogDay(b.dataset.date); W.reopen(S, id); save(); filled = null; dayChoice = null; location.hash = '#workout'; window.scrollTo(0, 0); }; });
    $$('[data-pfix]', det).forEach(function (b) {
      b.onclick = function () {
        var box = b.closest('.wo-pf'), id = box.dataset.ses, j = +b.dataset.pfix, row = box.querySelector('.pf-edit');
        var ses = S.sessions.filter(function (x) { return x.id === id; })[0], set = ses && ses.sets[j]; if (!set) return;
        var e = W.EX[set.ex], U = W.wUnit(S), showWt = set.w != null || (e && e.track === 'reps' && e.load);
        var showMod = W.hardSteps(set.ex).length > 0 || !!set.mod;
        var modWas = typeof set.mod === 'string' ? set.mod : '__none__', mOpts = showMod ? modChoices(set.ex, set.mod || '') : [];
        if (showMod && modWas === '__none__') mOpts.unshift({ val: '__none__', label: 'Version not recorded' });
        // 906: the other sets of this exercise that day with the same version: changed along with it unless he unticks
        var sibs = ses.sets.filter(function (x) { return x !== set && x.ex === set.ex && (typeof x.mod === 'string' ? x.mod : '__none__') === modWas; });
        row.hidden = false;
        row.innerHTML = '<div class="row" style="flex-wrap:wrap"><span class="meta">' + esc(set.ex + ' set ' + set.n) + '</span><input type="number" inputmode="numeric" class="pf-val" value="' + esc(set.val) + '" aria-label="Fixed number">' +
          (showWt ? '<input type="number" inputmode="decimal" class="pf-wt" value="' + esc(set.w != null ? W.showW(S, set.w) : '') + '" aria-label="Weight in ' + U + '"><span class="meta">' + U + '</span>' : '') +
          (showMod ? '<select class="pf-mod" aria-label="Variation">' + mOpts.map(function (o) { return '<option value="' + esc(o.val) + '"' + (modWas === o.val ? ' selected' : '') + '>' + esc(o.label) + '</option>'; }).join('') + '</select>' +
            (sibs.length ? '<label class="pf-all row" style="flex-basis:100%;min-height:44px" hidden><input type="checkbox" checked style="min-width:20px;min-height:20px"> <span>All ' + (sibs.length + 1) + ' sets that day</span></label>' : '') : '') +
          '<button class="primary pf-save">Save</button><button class="pf-del">Remove</button><button class="link pf-cancel">Cancel</button></div>';
        var v = row.querySelector('.pf-val'), wt = row.querySelector('.pf-wt'), modEl = row.querySelector('.pf-mod');
        var all = row.querySelector('.pf-all');
        if (all) { all.style.display = 'none'; modEl.onchange = function () { all.hidden = modEl.value === modWas; all.style.display = all.hidden ? 'none' : ''; }; }
        v.focus(); v.select();
        var redraw = function (toast) {
          var y = window.scrollY; pastOpen = true; view.innerHTML = history(); wireHistory(); window.scrollTo(0, y);
          var again = document.querySelector('#wo-pastfix .wo-pf[data-ses="' + id + '"] [data-pfix="' + Math.min(j, Math.max(0, ses.sets.length - 1)) + '"]');
          if (again && again.focus) try { again.focus(); } catch (er) {}
          WL.toast(toast);
        };
        row.querySelector('.pf-save').onclick = function () {
          if (!(+v.value > 0)) { v.focus(); return; }
          var to = modEl && modEl.value !== modWas ? modEl.value : undefined, many = to !== undefined && all && all.querySelector('input').checked;
          W.editPastSet(S, id, j, v.value, wt ? W.toLb(S, wt.value) : undefined, new Date(), to);
          if (many) sibs.forEach(function (x) { W.editPastSet(S, id, ses.sets.indexOf(x), x.val, undefined, new Date(), to); });
          save();
          redraw(many ? 'All ' + (sibs.length + 1) + ' sets: ' + varName(to, set.ex) : 'Set fixed: ' + (+v.value) + (wt && wt.value !== '' ? ' @ ' + wt.value + ' ' + U : ''));
        };
        // 782: a finished workout has no Undo, so Remove asks for a second tap within 4 s (the PC log drops a removed set)
        var del = row.querySelector('.pf-del'), armT = null;
        del.onclick = function () {
          if (!del.dataset.armed) {
            del.dataset.armed = '1'; del.textContent = 'Tap again to remove';
            clearTimeout(armT); armT = setTimeout(function () { if (del.isConnected) { delete del.dataset.armed; del.textContent = 'Remove'; } }, 4000);
            return;
          }
          clearTimeout(armT);
          W.editPastSet(S, id, j, 0, undefined, new Date()); save(); redraw('Set removed');
        };
        row.querySelector('.pf-cancel').onclick = function () { row.hidden = true; row.innerHTML = ''; try { b.focus(); } catch (er) {} };
        row.onkeydown = function (ev) { if (ev.key === 'Escape') { ev.stopPropagation(); row.querySelector('.pf-cancel').click(); } else if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') row.querySelector('.pf-save').click(); };
      };
    });
  }

  /* 907: all previous days (sessions, non-duplicate imported sheet rows, rest days, archived dates), newest first. */
  function formatDayGroup(g) {
    var e = W.EX[g.ex], u = e && e.track !== 'reps' ? ' ' + unit(e) : '';
    var w0 = g.sets[0].w, sameW = g.sets.every(function (x) { return x.w === w0; });
    var m0 = typeof g.sets[0].mod === 'string' ? g.sets[0].mod : null;
    var sameM = m0 !== null && g.sets.every(function (x) { return typeof x.mod === 'string' && x.mod === m0; });
    var parts = g.sets.map(function (x) {
      var s = String(x.val);
      if (!sameW && x.w > 0) s += ' @ ' + W.wText(S, x.w);
      if (!sameM && typeof x.mod === 'string' && (x.mod || e && e.ladder)) s += ' (' + varName(x.mod, g.ex) + ')';
      return s;
    });
    return '<b>' + esc(g.ex) + '</b>: ' + esc(parts.join(', ') + u + (sameW && w0 > 0 ? ' @ ' + W.wText(S, w0) : '') + (sameM && (m0 || e && e.ladder) ? ' (' + varName(m0, g.ex) + ')' : ''));
  }
  function allDaysHtml() {
    var days = W.allDays(S); if (!days.length) return '';
    var todayIso = W.iso(new Date());
    var shown = days.slice(0, allDaysLimit), left = days.length - shown.length;
    var body = shown.map(function (d) {
      var meta = [];
      if (d.rest && !d.sessions.length && !d.sheet.length) meta.push('rest day (' + d.rest.toLowerCase() + ')');
      if (d.archived) meta.push('workout logged');
      if (d.sore) meta.push('soreness: ' + d.sore.toLowerCase());
      var fd = fullDate(d.date);
      var h = '<div class="wo-day" data-ad-row="' + esc(d.date) + '"><div class="row" style="flex-wrap:wrap;gap:2px 8px;align-items:baseline"><b>' + esc(fd) + '</b>' +
        (fd === 'Today' || fd === 'Yesterday' ? ' <span class="meta">' + esc(shortDate(d.date)) + '</span>' : '') +
        (meta.length ? ' <span class="meta">· ' + esc(meta.join(' · ')) + '</span>' : '') + '</div>';
      d.sessions.forEach(function (ses) {
        var title = W.PROGRAM[ses.day].title.replace('Full body ', 'Day ');
        var sMeta = title + (ses.quick ? ' · 15-min' : '') + ' · ' + ses.setsCount + ' set' + (ses.setsCount === 1 ? '' : 's') + (ses.open ? ' · in progress' : '');
        h += '<div class="wo-day-ses"><div class="meta">' + esc(sMeta) + '</div>' +
          '<div class="wo-day-sets">' + ses.groups.map(formatDayGroup).join('<br>') + '</div>' +
          '<div class="row wo-day-act"><button class="chip" type="button" data-ad-open="' + esc(ses.id) + '" data-ad-date="' + esc(d.date) + '" aria-label="' + esc((ses.open ? 'Carry on ' : 'Edit or add sets for ') + fullDate(d.date) + ' ' + title) + '">' + (ses.open ? 'Carry on' : 'Edit or add sets') + '</button></div></div>';
      });
      if (d.sheet.length) {
        h += '<div class="wo-day-ses"><div class="meta">From sheet</div><div class="wo-day-sets">' + d.sheet.map(function (sh) {
          var e = W.EX[sh.ex], u = e && e.track !== 'reps' ? ' ' + unit(e) : '';
          return '<b>' + esc(sh.ex) + '</b>: ' + esc(sh.sets.join(', ') + u + (sh.w > 0 ? ' @ ' + W.wText(S, sh.w) : ''));
        }).join('<br>') + '</div></div>';
      }
      if (d.rest && (d.sessions.length || d.sheet.length)) h += '<p class="meta" style="margin:4px 0 0">Rest note: ' + esc(d.rest) + '</p>';
      if (d.archived) h += '<p class="meta" style="margin:4px 0 0">Older summary (sets were not kept).</p>';
      if (!d.sessions.length && !d.sheet.length && d.date < todayIso) {
        h += '<div class="row wo-day-act"><button class="chip" type="button" data-ad-day="' + esc(d.date) + '" aria-label="Open ' + esc(fullDate(d.date)) + '">Open day</button></div>';
      }
      return h + '</div>';
    }).join('');
    if (left > 0) body += '<div class="row" style="margin-top:8px"><button class="chip" type="button" id="wo-alldays-more">Show older (' + left + ' more)</button></div>';
    return '<details class="card ui" id="wo-alldays"' + (allDaysOpen ? ' open' : '') + '><summary><b>All previous days</b> <span class="meta">(' + days.length + ' day' + (days.length === 1 ? '' : 's') + ')</span></summary><div class="wo-alldays">' + body + '</div></details>';
  }
  function wireAllDays() {
    var det = $('#wo-alldays'); if (!det) return;
    det.addEventListener('toggle', function () { allDaysOpen = det.open; });
    $$('[data-ad-open]', det).forEach(function (b) {
      b.onclick = function () {
        var id = b.dataset.adOpen, d = b.dataset.adDate, todayIso = W.iso(new Date());
        WL.setLogDay(d && d < todayIso ? d : null);
        W.reopen(S, id); save();
        rest = null; alarm(); // a rest running for today's workout doesn't count down on that day (as goDay)
        filled = null; dayChoice = null; forceAhead = false;
        location.hash = '#workout'; window.scrollTo(0, 0);
      };
    });
    $$('[data-ad-day]', det).forEach(function (b) {
      b.onclick = function () {
        WL.setLogDay(b.dataset.adDay);
        rest = null; alarm();
        filled = null; dayChoice = null; forceAhead = false;
        location.hash = '#workout'; window.scrollTo(0, 0);
      };
    });
    var more = $('#wo-alldays-more', det);
    if (more) more.onclick = function () {
      var prev = allDaysLimit;
      allDaysLimit += 50;
      allDaysOpen = true;
      var y = window.scrollY;
      view.innerHTML = history(); wireHistory();
      window.scrollTo(0, y);
      var rows = $$('#wo-alldays [data-ad-row]'), firstNew = rows[prev];
      if (firstNew) { firstNew.tabIndex = -1; try { firstNew.focus({ preventScroll: true }); } catch (e) {} }
    };
  }

  function history() {
    var st = W.weekStats(S);
    var h = subnav('history') + '<h1>Progress</h1><div class="card ui"><div class="row"><div class="grow"><b>' + st.thisWeek + '</b> of ' + st.target + ' this week</div>' + weekDots() + '</div>' +
      '<p class="meta" style="margin:.4em 0 0">' + (st.streak ? st.streak + ' week' + (st.streak > 1 ? 's' : '') + ' in a row with 2+ workouts. ' : '') + st.total + ' workout days logged in all.</p>' + weeklyChartHtml() + monthRow() + volume() + '</div>';
    var names = Object.keys(W.EX);
    var rows = names.map(function (n) {
      var p = W.performances(S, n), best = W.bestSet(S, n);
      return { n: n, p: p, best: best, area: W.AREA[n] || 'other' };
    }).filter(function (x) { return x.p.length || x.best; });
    if (!rows.length) return h + allDaysHtml() + '<p class="meta ui">Log a workout, or import your sheet under Setup, and your progress shows here.</p>';
    var chartRows = rows.filter(function (x) { return x.p.length; });
    if (chartRows.length) h += '<div id="wo-chart-wrap">' + exerciseChartHtml(chartRows) + '</div>';
    h += pastFixHtml();
    h += allDaysHtml();
    var areas = W.AREAS.concat('other').filter(function (a) { return rows.some(function (x) { return x.area === a; }); });
    if (areas.length >= 2) {
      var label = function (a) { return a === 'other' ? 'Walk' : a.charAt(0).toUpperCase() + a.slice(1); };
      h += '<div class="chips ui" id="wo-areas" role="group" aria-label="Filter by area" style="margin-bottom:12px">' +
        '<button class="chip" data-area="" aria-pressed="true">All</button>' +
        areas.map(function (a) { return '<button class="chip" data-area="' + a + '" aria-pressed="false">' + label(a) + '</button>'; }).join('') + '</div>';
    }
    rows.forEach(function (x) {
      var e = W.EX[x.n], best = x.best;
      if (x.p.length) {
        var lp = x.p[x.p.length - 1], lpMod = lp.mod || '';
        var vars = W.variations(S, x.n), mixed = vars.length >= 2;
        var spRows = mixed ? x.p.filter(function (p) { return (p.mod || '') === lpMod; }) : x.p;
        var tot = spRows.map(function (p) { return p.sets.reduce(function (a, b) { return a + +b; }, 0) * (p.w || 1); });
        h += '<div class="card wo-ex' + (x.n === chartEx ? ' wo-selected' : '') + '" data-area="' + esc(x.area) + '" data-ex="' + esc(x.n) + '"><div class="row"><h3 class="grow" style="margin:0">' + esc(x.n) + '</h3>' + sparkline(tot.slice(-12)) + '</div>' +
          '<p class="meta ui" style="margin:.3em 0 0">Last ' + esc(lp.date) + ': ' + lp.sets.join('/') + (lp.w ? ' @ ' + W.wText(S, lp.w) : '') + ' ' + unit(e) + (lpMod || e.ladder ? ' (' + esc(varName(lpMod, x.n)) + ')' : '') +
          (best ? ' · best set ' + best.val + (best.w ? ' @ ' + W.wText(S, best.w) : '') + (mixed ? ' (' + esc(varName(best.mod, x.n)) + ')' : '') : '') + ' · ' + x.p.length + ' times</p>' +
          '<div class="row ui" style="margin-top:2px"><button class="link" data-pick-ex="' + esc(x.n) + '">Show on graph</button></div></div>';
      } else if (best) {
        h += '<div class="card wo-ex wo-ex-archived" data-area="' + esc(x.area) + '" data-ex="' + esc(x.n) + '"><div class="row"><h3 class="grow" style="margin:0">' + esc(x.n) + '</h3></div>' +
          '<p class="meta ui" style="margin:.3em 0 0">All-time best set: ' + best.val + (best.w ? ' @ ' + W.wText(S, best.w) : '') + ' ' + unit(e) +
          (best.mod ? ' (' + esc(varName(best.mod)) + ')' : '') +
          (best.date ? ' (' + esc(best.date) + ')' : '') + ' · archived</p></div>';
      }
    });
    return h;
  }

  function wireHistory() {
    wirePastFix();
    wireAllDays();
    var rows = Object.keys(W.EX).map(function (n) { return { n: n, p: W.performances(S, n), area: W.AREA[n] || 'other' }; }).filter(function (x) { return x.p.length; });
    function redrawChart(focusFn) {
      var wrap = $('#wo-chart-wrap'); if (!wrap) return;
      wrap.innerHTML = exerciseChartHtml(rows);
      $$('.wo-ex').forEach(function (c) { c.classList.toggle('wo-selected', c.dataset.ex === chartEx); });
      wireChartControls();
      if (focusFn) {
        var target = typeof focusFn === 'function' ? focusFn(wrap) : $(focusFn, wrap);
        if (target && target.focus) try { target.focus(); } catch (e) {}
      }
    }
    function wireChartControls() {
      var sel = $('#wo-chart-ex');
      if (sel) sel.onchange = function () { chartEx = sel.value; chartVar = '__all__'; redrawChart('#wo-chart-ex'); };
      $$('[data-wo-metric]').forEach(function (b) {
        b.onclick = function () {
          var m = b.dataset.woMetric;
          chartMetric = m;
          redrawChart('[data-wo-metric="' + m + '"]');
        };
      });
      $$('#wo-tag [data-tag]').forEach(function (x) {
        x.onchange = function () { if (!tagPicks || tagPicks.ex !== chartEx) tagPicks = { ex: chartEx, mods: {} }; tagPicks.mods[x.dataset.tag] = x.value; };
      });
      var ts = $('#wo-tag-save');
      if (ts) ts.onclick = function () {
        var mods = {};
        $$('#wo-tag [data-tag]').forEach(function (x) { mods[x.dataset.tag] = x.value; });
        W.tagPast(S, $('#wo-tag').dataset.ex, mods, new Date()); save(); tagPicks = null;
        view.innerHTML = history(); wireHistory();
        var c = $('#wo-chart-ex'); if (c) c.focus();
        WL.toast('Saved. The graph now keeps each version apart.');
      };
      $$('[data-wo-var]').forEach(function (b) {
        b.onclick = function () {
          var v = b.dataset.woVar;
          chartVar = v;
          redrawChart(function (wrap) { return $$('[data-wo-var]', wrap).filter(function (x) { return x.dataset.woVar === v; })[0]; });
        };
      });
    }
    wireChartControls();
    $$('[data-pick-ex]').forEach(function (b) {
      b.onclick = function () {
        chartEx = b.dataset.pickEx;
        chartVar = '__all__';
        redrawChart();
        var card = $('#wo-chart-card'); if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
    });
    $$('#wo-areas [data-area]').forEach(function (b) {
      b.onclick = function () {
        var area = b.dataset.area;
        $$('#wo-areas [data-area]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        $$('.wo-ex').forEach(function (c) { c.hidden = !!area && c.dataset.area !== area; });
      };
    });
  }

  function settings() {
    var h = subnav('settings') + '<h1>Setup</h1><div class="card ui"><h3>Your equipment</h3><div class="chips">' +
      [['fixed10', 'One pair of 10 lb' + (W.wUnit(S) === 'kg' ? ' (4.5 kg)' : '')], ['adjustable', 'Adjustable']].map(function (o) { return '<button class="chip" data-eq="' + o[0] + '" aria-pressed="' + (S.equipment === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>' +
      '<div class="meta" style="margin:8px 0 4px">Bench</div><div class="chips" id="wo-bench">' +
        [['1', 'Workout bench'], ['0', 'No bench']].map(function (o) { return '<button class="chip" data-bench="' + o[0] + '" aria-pressed="' + (W.hasBench(S) === (o[0] === '1')) + '">' + o[1] + '</button>'; }).join('') + '</div>' +
      (W.hasBench(S) ? '<div class="meta" style="margin:8px 0 4px">Chest on Day C</div><div class="chips" id="wo-chest">' +
        [['0', 'Pushups'], ['1', 'Dumbbell bench press']].map(function (o) { return '<button class="chip" data-press="' + o[0] + '" aria-pressed="' + (W.pressOn(S) === (o[0] === '1')) + '">' + o[1] + '</button>'; }).join('') + '</div>' : '') +
      bandSetupHtml() +
      '<div class="meta" style="margin:8px 0 4px">Weights in</div><div class="chips" id="wo-unit">' +
        [['lb', 'lb'], ['kg', 'kg']].map(function (o) { return '<button class="chip" style="min-width:44px" data-wunit="' + o[0] + '" aria-pressed="' + (W.wUnit(S) === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>' +
      (S.equipment === 'adjustable' && W.wUnit(S) === 'lb' ? '<div class="meta" style="margin:8px 0 4px">Weight jump per dumbbell</div><div class="chips">' +
        [['auto', 'Auto (2.5 / 5 lb)'], ['2.5', '2.5 lb'], ['5', '5 lb']].map(function (o) {
          var cur = S.weightStep === 2.5 ? '2.5' : S.weightStep === 5 ? '5' : 'auto';
          return '<button class="chip" data-wstep="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '">' + o[1] + '</button>';
        }).join('') + '</div>' : '') +
      (S.equipment === 'adjustable' && W.wUnit(S) === 'kg' ? '<div class="meta" style="margin:8px 0 4px">Weight jump per dumbbell</div><div class="chips">' +
        [['auto', 'My plates (1.5 + 2.5 kg)'], ['1', '1 kg'], ['2', '2 kg'], ['2.5', '2.5 kg']].map(function (o) {
          var cur = W.KG_STEPS.indexOf(S.weightStepKg) >= 0 ? String(S.weightStepKg) : 'auto';
          return '<button class="chip" data-wstepkg="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '">' + o[1] + '</button>';
        }).join('') + '</div><p class="meta" id="wo-plate-note">' + (W.byPlates(S) ? 'Plates go on in pairs, so one dumbbell can be 3, 5, 6, 8, 10, 11, 13 or 16 kg (8 = 2×2.5 + 2×1.5). The app only suggests weights you can make.' : 'Your 1.5 and 2.5 kg plates can’t make every weight with this jump. “My plates” only suggests ones they can.') + '</p>' : '') +
      '<p class="meta">With the 10 lb pair, progress uses harder variations (like elevating your feet). With adjustable dumbbells, the app tells you when to add weight and lets you step up in one tap. With a workout bench, the “How” notes and harder steps use it.</p>' +
      '<p class="meta" id="wo-wt-how">Weights are for one dumbbell, plates only (the handle isn’t counted), even on moves that use two. Log it the same way every time and the app compares like with like; age-group averages are only rough bodyweight or light-dumbbell references.</p></div>';
    h += '<div class="card ui"><h3>Workouts a week</h3><div class="chips">' + [3, 2].map(function (n) {
      return '<button class="chip" data-target="' + n + '" aria-pressed="' + (W.targetOf(S) === n) + '">' + n + ' a week</button>'; }).join('') + '</div>' +
      '<p class="meta">3 is the plan. 2 still trains every muscle twice a week (full-body days) and fits busy stretches.</p></div>';
    h += '<div class="card ui" id="wo-age-card"><h3>Your age (optional)</h3><div class="row">' +
      '<label for="wo-age">Age</label><input type="number" inputmode="numeric" id="wo-age" min="18" max="90" value="' + esc(S.age || '') + '" placeholder="e.g. 32" style="width:6em">' +
      '<button id="wo-age-save">Save</button>' + (S.age ? '<button class="link" id="wo-age-clear">Clear</button>' : '') + '</div>' +
      '<p class="meta" style="margin:.4em 0 0">Stays only on this phone. Shows an age-group average line on Move Progress graphs (general fitness reference, not medical advice).</p></div>';
    h += '<div class="card ui"><h3>Harder versions you’ve switched to</h3><p class="meta">When the app says “ready for harder” and you make the switch, tick it so it stops suggesting it.</p><ul class="list">' +
      Object.keys(W.EX).filter(function (n) { return W.hardSteps(n).length && !W.EX[n].ladder && (n !== 'Dumbbell Bench Press' || W.pressOn(S)); }).map(function (n) {
        var steps = W.hardSteps(n), lvl = W.hardLevel(S, n);
        return steps.map(function (step, idx) {
          var stepNum = idx + 1, on = lvl >= stepNum;
          var title = steps.length > 1 ? n + ' (step ' + stepNum + ')' : n;
          return '<li><label class="row" style="flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" data-hard="' + esc(n) + '" data-hard-step="' + stepNum + '" style="margin-top:4px;min-width:20px;min-height:20px"' + (on ? ' checked' : '') + '> <span class="grow"><b>' + esc(title) + '</b><br><span class="meta">' + esc(W.stepLabel(S, step)) + '</span></span></label></li>';
        }).join('');
      }).join('') + '</ul></div>';
    h += '<div class="card ui"><h3>Bring in your Google Sheet</h3><p class="meta">In the sheet, open the Log tab, then File › Download › CSV. Pick that file here. Your past sets become “last time” numbers and progress.</p>' +
      '<label class="btn" for="wo-csv">Import the Log CSV</label><input type="file" id="wo-csv" accept=".csv,text/csv,text/plain" class="sr">' +
      (S.history.length ? '<p class="meta">' + S.history.length + ' exercises imported from the sheet.</p>' : '') + '</div>';
    h += '<div class="card"><h2>Why this plan</h2><p>Your sheet trained each muscle once a week (push Monday, legs Tuesday...). For beginners, working each muscle two or three times a week builds strength and muscle faster for the same total work, and a missed day doesn’t leave a gap of two weeks.</p>' +
      '<p>So there are three full-body days, A, B and C, about 25–30 minutes each. Do them in order on any three days; the app always shows the next one. Supersets and rests are like your sheet. Stop each set with one or two good reps left: that is enough to grow, and kinder on sleep-deprived joints.</p>' +
      '<p>Weight progression: once you hit the top of the rep range on every set with adjustable dumbbells, add weight (usually ' + (W.byPlates(S) ? 'the next weight your plates make' : (W.wUnit(S) === 'kg' ? '2 kg, or 1 kg' : '5 lb, or 2.5 lb') + ' on smaller moves') + ') and start again at the bottom of the range. For bodyweight moves, harder variations (like ' + (W.hasBench(S) ? 'feet on your bench' : 'feet on a chair') + ') keep things progressing without slow tempo counting.</p></div>';
    return h;
  }

  function wireSettings() {
    $$('[data-target]').forEach(function (b) { b.onclick = function () { if (+b.dataset.target === 2) S.target = 2; else delete S.target; save(); route(['settings']); }; });
    $$('[data-eq]').forEach(function (b) { b.onclick = function () { S.equipment = b.dataset.eq; save(); route(['settings']); }; });
    $$('[data-bench]').forEach(function (b) { b.onclick = function () { moves(function () { if (b.dataset.bench === '1') delete S.bench; else S.bench = false; }); save(); route(['settings']); WL.toast(W.hasBench(S) ? 'Moves use your bench' : 'Moves use a chair or the floor'); }; });
    $$('[data-press]').forEach(function (b) { b.onclick = function () { moves(function () { if (b.dataset.press === '1') S.benchPress = true; else { delete S.benchPress; S.benchAsked = W.iso(new Date()); } }); save(); route(['settings']); }; });
    $$('[data-bands]').forEach(function (b) { b.onclick = function () { moves(function () { S.bands = b.dataset.bands || false; }); save(); route(['settings']); var x = $('[data-bands="' + b.dataset.bands + '"]'); if (x) x.focus(); WL.toast(S.bands ? bandToast() : 'No band moves'); }; });
    $$('[data-bandmove]').forEach(function (b) { b.onclick = function () { moves(function () { W.setBand(S, b.dataset.bandmove, b.dataset.on === '1'); }); save(); route(['settings']); var x = $('[data-bandmove="' + b.dataset.bandmove + '"][data-on="' + b.dataset.on + '"]'); if (x) x.focus(); }; });
    $$('[data-wunit]').forEach(function (b) { b.onclick = function () { if (b.dataset.wunit === 'kg') S.unit = 'kg'; else delete S.unit; save(); route(['settings']); WL.toast('Weights in ' + W.wUnit(S)); }; });
    $$('[data-wstepkg]').forEach(function (b) { b.onclick = function () { var v = +b.dataset.wstepkg; if (W.KG_STEPS.indexOf(v) >= 0) S.weightStepKg = v; else delete S.weightStepKg; save(); route(['settings']); }; });
    $$('[data-wstep]').forEach(function (b) { b.onclick = function () { var v = +b.dataset.wstep; if (v === 2.5 || v === 5) S.weightStep = v; else delete S.weightStep; save(); route(['settings']); }; });
    var ageBtn = $('#wo-age-save');
    if (ageBtn) ageBtn.onclick = function () {
      var raw = $('#wo-age').value.trim();
      if (!raw) { delete S.age; save(); WL.toast('Age cleared'); route(['settings']); return; }
      var a = W.cleanAge(raw);
      if (a == null) { WL.toast('Enter an age between 18 and 90'); return; }
      S.age = a; save(); WL.toast('Age saved (' + W.ageBracket(a) + ' benchmarks)'); route(['settings']);
    };
    var ageClr = $('#wo-age-clear');
    if (ageClr) ageClr.onclick = function () { delete S.age; save(); WL.toast('Age cleared'); route(['settings']); };
    $$('[data-hard]').forEach(function (c) {
      c.onchange = function () {
        var n = c.dataset.hard, step = +c.dataset.hardStep || 1;
        W.setHard(S, n, c.checked ? step : step - 1);
        save();
        var lvl = W.hardLevel(S, n);
        $$('[data-hard]').forEach(function (other) {
          if (other.dataset.hard === n) other.checked = lvl >= (+other.dataset.hardStep || 1);
        });
      };
    });
    var f = $('#wo-csv');
    if (f) f.onchange = function () {
      var file = f.files && f.files[0]; f.value = ''; if (!file) return;
      var r = new FileReader();
      r.onload = function () {
        try { var n = W.importSheetCsv(S, String(r.result)); save(); WL.toast(n ? 'Imported ' + n + ' exercises from the sheet' : 'Nothing new in that file'); route(['settings']); }
        catch (e) { WL.toast(e.message); }
      };
      r.readAsText(file);
    };
  }

  function route(parts, v) {
    if (v) view = v;
    leave();
    var p = parts && parts[0] || '';
    if (p === 'history') {
      if (!pastDay() && W.closeLeft(S, now())) save();
      view.innerHTML = history(); wireHistory();
      if (focusAllDays) {
        focusAllDays = false;
        var adDet = $('#wo-alldays'), adSum = adDet && adDet.querySelector('summary');
        if (adDet && adDet.scrollIntoView) adDet.scrollIntoView({ block: 'start' });
        if (adSum && adSum.focus) try { adSum.focus({ preventScroll: true }); } catch (e) {}
      }
    }
    else if (p === 'settings') { view.innerHTML = settings(); wireSettings(); }
    else renderToday();
  }
  function leave() { drawn = undefined; forceAhead = false; clearInterval(restTimer); clearTimeout(restHideTimer); restHideTimer = null; clearInterval(clockTimer); }
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && rest && $('#restbar')) showRest();
  });

  function meOpts() { return window.WLMe && WLMe.unwell ? { unwell: !!WLMe.unwell(), unwellOn: WLMe.unwellOn } : null; }
  function card() {
    var open = W.openSession(S, now()), fin = !open && W.finishedToday(S, now()), day = open ? open.day : W.nextDay(S, now()), plan = W.PROGRAM[day];
    if (fin) {
      return '<div class="meta ui">Workout</div><div class="row"><h3 class="grow">\u2713 Done for today</h3>' + weekDots() + '</div>' +
        '<p class="meta ui">Finished ' + esc(W.PROGRAM[fin.day].title) + '. Next: ' + esc(plan.title) + '.</p><div class="row ui"><a class="btn" href="#workout">Open</a></div>';
    }
    return '<div class="meta ui">Workout</div><div class="row"><h3 class="grow">' + (open ? 'In progress: ' : 'Next: ') + esc(plan.title) + '</h3>' + weekDots() + '</div>' +
      '<p class="meta ui">' + esc(W.coach(S, now(), meOpts())) + '</p><div class="row ui" style="flex-wrap:wrap"><a class="btn primary" href="#workout">' + (open ? 'Carry on' : 'Start') + '</a>' + quickLink(open) + roughRest(open) + '</div>';
  }
  /* 893: the 15-minute version (892) from Home: over the holidays and from 8 pm, before a workout is under way and
     unless today is a rest day; one tap picks it and opens Move. Once picked, Start opens it as is. */
  function quickLink(open) {
    if (open || W.restOn(S, W.iso(now())) || W.isQuick(S, now()) || !W.offerQuick(now())) return '';
    return '<a class="btn" href="#workout" id="wo-home-quick" data-wo-quick="1">15-minute version</a>';
  }
  /* A rough night (today's check-in: very short sleep or low energy): one tap makes today a rest day ("Tired"),
     never a missed workout. Not once he has said "Not for me" to it, nor with a workout under way or a rest logged. */
  /* Also when today's check-in note says he is unwell ("we're all sick", "sore throat"): "Rest today (sick)". */
  function roughRest(open) {
    var M = window.WLMe, c = M && M.state && M.state().checkins && M.state().checkins[W.iso(now())];
    var sick = !!(M && M.unwell && M.unwell());
    if (open || !c || !(sick || c.sleep === 'Under 4 h' || c.energy === 'Low') || W.restOn(S, W.iso(now()))) return '';
    var about = sick ? 'sickrest' : 'roughrest', label = sick ? 'Rest today (sick)' : 'Rest today (tired)';
    if (M.state().feedback.some(function (f) { return f && f.part === 'workout' && f.kind === 'notfit' && f.about === about; })) return '';
    return '<button class="btn" id="wo-rough-rest" data-rough-rest="' + (sick ? 'Sick' : 'Tired') + '">' + label + '</button>' + (M.fitLink ? ' ' + M.fitLink('workout', about, label) : '');
  }
  function wireCard(el) {
    el.addEventListener('click', function (e) {
      var q = e.target.closest('[data-wo-quick]');
      if (q) { W.setQuick(S, true, now()); save(); return; } // the link then opens Move as the 15-minute day
      var b = e.target.closest('[data-rough-rest]'); if (!b) return;
      var why = b.dataset.roughRest === 'Sick' ? 'Sick' : 'Tired';
      W.logRest(S, W.iso(now()), why, new Date(), why === 'Sick' ? { fromCheckin: true } : null); save();
      el.innerHTML = card(); if (WL.refreshToday) WL.refreshToday();
      WL.toast('Rest day kept: ' + why.toLowerCase() + '. Not a missed workout.');
    });
  }

  WL.register({
    id: 'workout', title: 'Workout', short: 'Move', icon: '❁', nav: true,
    wireCard: wireCard,
    week: function () {
      // sick days the check-in already names ("N sick days (rest counted)", me module) aren't counted again as chosen rest (473)
      var M = window.WLMe, d = new Date(), n = W.weekStats(S, d).thisWeek, r = W.restThisWeek(S, d).filter(function (x) { return !(x.why === 'Sick' && M && M.unwellOn && M.unwellOn(x.date)); }).length;
      var t = n ? n + ' workout' + (n === 1 ? '' : 's') : '';
      return r ? (t ? t + ', ' : '') + r + ' rest day' + (r === 1 ? '' : 's') + ' you chose' : t;
    },
    today: function () { var t = W.today(S, new Date(), meOpts()); return t.done ? { label: 'Move: ' + t.text, done: true, href: '#workout' } : { label: 'Move: ' + t.text, done: false, href: '#workout' }; },
    storageKeys: [store.key], settingsLink: '#workout/settings',
    route: route, leave: leave, card: card,
    validate: function (k, raw) { try { var s = W.validate(JSON.parse(raw)); return s ? JSON.stringify(s) : null; } catch (e) { return null; } },
    reload: function () { S = store.load(); }
  });
})();

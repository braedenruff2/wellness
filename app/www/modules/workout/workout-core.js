/* Workout logic (no DOM). Ported from Braeden's Google Sheets "Dumbbell workout tracker" script and improved:
   - Full-body A / B / C days that rotate (the next one is whatever comes after the last one you did), so a skipped
     day never leaves a muscle untrained for two weeks. Each muscle gets worked 2-3 times a week instead of once.
   - Supersets with a short transition and one real rest per round (as in the sheet); target ranges per exercise.
   - Progression: with the 10 lb pair, hitting the top of the range on every set means "make it harder" (tempo,
     pauses, a harder variation); with adjustable dumbbells it means "add weight" (double progression).
   Storage key 'wl.workout.v1': { equipment, bench (false = none; on by default), benchPress (true: Day C has the bench press instead of pushups), benchAsked (date he said no to that), bands ('loops' | 'handles' | 'mini' = which kind he has; false = none; missing = not asked yet), bandMoves: {id: bool} his own choice per BAND_SWAPS, swapSince: {id or 'press': date a swap was turned on; an earlier day keeps the move it had}, unit ('kg' = show and type kg; stored in lb anyway), weightStepKg, weights:{name:lb}, sessions:[{id, date, day, start, end, sets:[{ex, n, val, w, at, mod? ('' = standard; missing = logged before 904, not known)}]}],
                                  history:[...imported rows], next: {name: variation note he switched to},
                                  rest: {date: {why, at}} days he chose not to train and why, restRemoved: [{date, at}] (undone; the PC drops them) }. */
(function (root) {
  'use strict';
  var WLD = root.WLDates || require('../../lib/dates.js');

  /* track: reps | sec | min.  range = target per set.  hard = mechanical/load variation once every set reaches the top
     (no tempo/pause counting).  load: default lb step per dumbbell when adjustable.  side: true = each side counts separately. */
  var BAND_STEPS = ['band 2 of 5', 'band 3 of 5', 'band 4 of 5', 'band 5 of 5 (heaviest)'];
  var EX = {
    'Bulgarian Split Squats': { track: 'reps', range: [8, 15], side: true, hard: 'elevate your front foot on a sturdy book or low step', load: 5, cue: 'Back foot on a chair. Most weight on the front leg; knee tracks over toes.' },
    'Pushups': { track: 'reps', range: [8, 20], hard: ['feet on a chair', 'close-grip (diamond) pushups'], cue: 'Body in one line, elbows about 45° from your sides, chest to a fist’s height from the floor.' },
    // 905: Day C's chest move when he picks it (benchPress); like = the move whose weight it starts from (pressing overhead is harder)
    'Dumbbell Bench Press': { track: 'reps', range: [8, 15], hard: 'one arm at a time (brace your core)', load: 5, like: 'Overhead Press', cue: 'Lying on your bench, feet flat, shoulder blades pulled together. Lower the dumbbells beside your chest with your elbows about 45° from your sides, then press up. Stop a rep or two early: to finish, bring them to your chest and sit up, or lower them to the floor beside you.' },
    'One-Arm Rows': { track: 'reps', range: [10, 20], side: true, hard: 'pull higher toward your chest for upper back', load: 5, cue: 'Hand and knee on a chair, flat back, pull the dumbbell to your hip.' },
    'Overhead Press': { track: 'reps', range: [10, 20], hard: 'half-kneeling (one knee on the floor)', load: 5, cue: 'Standing, ribs down, squeeze your glutes; press straight up.' },
    'Plank': { track: 'sec', range: [30, 90], hard: 'plank shoulder taps (keep hips still)', cue: 'Elbows under shoulders, straight line from head to heels.' },
    'Single Leg RDL': { track: 'reps', range: [8, 15], side: true, hard: 'hold a dumbbell in each hand', load: 5, cue: 'Hinge at the hip with a soft knee; back flat; hold a chair for balance if needed.' },
    'Pike Pushups': { track: 'reps', range: [6, 15], hard: 'feet on a chair', cue: 'Hips high, head goes forward of your hands, elbows back.' },
    'Rear Delt Flys': { track: 'reps', range: [12, 25], hard: 'chest supported on an inclined chair back', load: 2.5, cue: 'Bent over, slight bend in the elbows, lead with the elbows.' },
    'Reverse Lunges': { track: 'reps', range: [10, 20], side: true, hard: 'front foot on a low step or sturdy book', load: 5, cue: 'Step back, drop straight down, push through the front heel.' },
    'Dead Bug': { track: 'reps', range: [8, 16], side: true, hard: 'hold a dumbbell in your hands overhead', load: 2.5, bodyweightFirst: true, cue: 'Low back pressed to the floor the whole time; move with control.' },
    'Split Squats': { track: 'reps', range: [10, 20], side: true, hard: 'front foot on a step or book', load: 5, cue: 'Both feet on the floor, long stance, straight down and up.' },
    'Dumbbell Pullovers': { track: 'reps', range: [12, 25], hard: 'hold both dumbbells together', load: 5, cue: 'Lying on the floor, arms nearly straight, lower behind your head only as far as is comfortable.' },
    'Hammer Curls': { track: 'reps', range: [10, 20], hard: 'cross-body hammer curls', load: 2.5, cue: 'Elbows still at your sides, palms facing each other.' },
    'Single Leg Glute Bridge': { track: 'reps', range: [10, 20], side: true, hard: 'hold a dumbbell across your hips', load: 5, bodyweightFirst: true, cue: 'Drive through the heel, lift your hips high, don’t arch your back.' },
    'Calf Raises': { track: 'reps', range: [15, 30], hard: 'single-leg, holding a dumbbell', load: 5, cue: 'Full stretch at the bottom, rise all the way onto the balls of your feet. Hold a wall for balance.' },
    'Russian Twists': { track: 'reps', range: [16, 40], hard: 'feet off the floor, holding a heavier dumbbell', load: 5, cue: 'Turn your chest, not just your arms.' },
    // 908: band moves (BAND_SWAPS). ladder: the harder steps are heavier bands, so only the last one counts (they don't add up)
    'Band Pull-Aparts': { track: 'reps', range: [12, 25], ladder: true, std: 'band 1 of 5 (lightest)', hard: BAND_STEPS, cue: 'Hold the band at chest height, hands shoulder-width apart, arms nearly straight. Pull it apart until it touches your chest, squeeze your shoulder blades, then let it back slowly. Hands closer together is harder, wider is easier.' },
    'Band Pulldowns': { track: 'reps', range: [10, 20], ladder: true, std: 'band 1 of 5 (lightest)', hard: BAND_STEPS, cue: 'Fix the middle of the band at the top of a closed door with its door anchor. Use a door that opens away from you, so pulling keeps it shut, and give it a test tug. Kneel facing it, arms up, pull your elbows down to your ribs, then let it up slowly.' },
    'Band Side Steps': { track: 'reps', range: [10, 20], side: true, ladder: true, std: 'band 1 of 5 (lightest)', hard: BAND_STEPS, cue: 'Band just above your knees, feet hip-width, knees a little bent. Step sideways, keeping the band tight and your toes forward: count the steps one way, then the same back. Around your ankles is harder.' },
    'Walk': { track: 'min', range: [10, 40], cue: 'Treadmill or a stroller walk with the baby. Brisk enough to breathe a little harder.' }
  };

  /* Three full-body days, about 25-30 minutes each. Letters = supersets (do one set of each, then rest). */
  var PROGRAM = {
    A: { title: 'Full body A', items: [
      { ex: 'Bulgarian Split Squats', group: 'A', sets: 3, rest: 75 },
      { ex: 'Pushups', group: 'A', sets: 3, rest: 75 },
      { ex: 'One-Arm Rows', group: 'B', sets: 3, rest: 60 },
      { ex: 'Overhead Press', group: 'B', sets: 3, rest: 60 },
      { ex: 'Plank', group: 'C', sets: 2, rest: 45 },
      { ex: 'Walk', group: 'Z', sets: 1, rest: 0, optional: true }
    ] },
    B: { title: 'Full body B', items: [
      { ex: 'Single Leg RDL', group: 'A', sets: 3, rest: 75 },
      { ex: 'Pike Pushups', group: 'A', sets: 3, rest: 75 },
      { ex: 'Reverse Lunges', group: 'B', sets: 2, rest: 60 },
      { ex: 'Rear Delt Flys', group: 'B', sets: 3, rest: 60 },
      { ex: 'Dead Bug', group: 'C', sets: 2, rest: 45 },
      { ex: 'Walk', group: 'Z', sets: 1, rest: 0, optional: true }
    ] },
    C: { title: 'Full body C', items: [
      { ex: 'Split Squats', group: 'A', sets: 3, rest: 75 },
      { ex: 'Pushups', group: 'A', sets: 3, rest: 75 },
      { ex: 'Dumbbell Pullovers', group: 'B', sets: 3, rest: 60 },
      { ex: 'Hammer Curls', group: 'B', sets: 2, rest: 60 },
      { ex: 'Single Leg Glute Bridge', group: 'C', sets: 2, rest: 45 },
      { ex: 'Calf Raises', group: 'C', sets: 2, rest: 45 },
      { ex: 'Walk', group: 'Z', sets: 1, rest: 0, optional: true }
    ] }
  };
  var ORDER = ['A', 'B', 'C'];
  var TRANSITION = 20, WEEK_TARGET = 3, LATE_HOURS = 6;

  /* A day he chose not to train, and why (he asked not to be marked "inconsistent" for days with no time). A rest day
     with a reason counts as done for that day; it never adds to the week's workouts. */
  var REST_REASONS = ['Busy day', 'Sore', 'Tired', 'Sick', 'Planned rest'];
  /* Workouts a week he aims for: 3 (default) or 2 (busy stretches). */
  function targetOf(state) { return state && state.target === 2 ? 2 : WEEK_TARGET; }
  /* Offer 2 a week once: still on 3, and in 2 of the last 3 full weeks he logged a "Busy day" rest and did fewer than 3
     workouts. "Not now" (twoAsked) hides it for 4 weeks. */
  function offerTwo(state, now) {
    now = now || new Date();
    if (targetOf(state) !== 3) return false;
    if (state.twoAsked && (new Date(iso(now)) - new Date(state.twoAsked)) / 864e5 < 28) return false;
    var ws = weekStart(now), worked = {}, busy = 0;
    sessionsWithSets(state).forEach(function (x) { worked[x.date] = 1; }); historyWithSets(state).forEach(function (h) { worked[h.date] = 1; });
    for (var w = 1; w <= 3; w++) {
      var a = iso(new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() - 7 * w)), b = iso(new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() - 7 * (w - 1)));
      var n = Object.keys(worked).filter(function (d) { return d >= a && d < b; }).length;
      var hadBusy = Object.keys(state.rest || {}).some(function (d) { return d >= a && d < b && !worked[d] && restOn(state, d) === 'Busy day'; });
      if (hadBusy && n < 3) busy++;
    }
    return busy >= 2;
  }
  function restOn(state, day) { var r = state.rest && state.rest[day]; return r && r.why ? r.why : null; }
  function sickRestCleared(state, day, opts) {
    var r = state.rest && state.rest[day];
    return !!(r && r.why === 'Sick' && r.fromCheckin && opts && opts.unwell === false);
  }
  function logRest(state, day, why, now, opts) {
    if (REST_REASONS.indexOf(why) < 0) throw new Error('Unknown reason');
    clearRest(state, day);
    if (!state.rest) state.rest = {};
    var rec = { why: why, at: (now || new Date()).toISOString() };
    if (why === 'Sick' && opts && opts.fromCheckin) rec.fromCheckin = true;
    state.rest[day] = rec;
    var ks = Object.keys(state.rest).sort();
    if (ks.length > 200) ks.slice(0, ks.length - 200).forEach(function (k) { delete state.rest[k]; });
    return state.rest[day];
  }
  function clearRest(state, day) {
    var r = state.rest && state.rest[day]; if (!r) return false;
    delete state.rest[day];
    if (!Array.isArray(state.restRemoved)) state.restRemoved = [];
    state.restRemoved.push({ date: day, at: r.at });
    state.restRemoved = state.restRemoved.slice(-60);
    return true;
  }
  /* Rest days logged in the Monday-to-Sunday week of now: [{date, why}] (only days without a workout). */
  function restThisWeek(state, now) {
    now = now || new Date();
    var ws = weekStart(now), a = iso(ws), b = iso(new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + 7)), t = iso(now);
    var worked = {}; sessionsWithSets(state).forEach(function (s) { worked[s.date] = 1; }); historyWithSets(state).forEach(function (h) { worked[h.date] = 1; });
    return Object.keys(state.rest || {}).sort().filter(function (d) { return d >= a && d < b && d <= t && !worked[d] && restOn(state, d); })
      .map(function (d) { return { date: d, why: state.rest[d].why }; });
  }
  /* "Sore from last time?" before a workout, 1-3 days after the last one: {date: {level, at}}. */
  var SORE_LEVELS = ['No', 'A bit', 'Very'];
  function askSore(state, now) {
    now = now || new Date();
    var d = iso(now);
    if (openSession(state, now) || (state.sore && state.sore[d]) || restOn(state, d)) return false;
    var last = latestByDate(sessionsWithSets(state).filter(function (x) { return x.date <= d; }));
    if (!last || last.date === d) return false;
    var gap = Math.round((new Date(d) - new Date(last.date)) / 864e5);
    return gap >= 1 && gap <= 3;
  }
  function setSore(state, day, level, now) {
    if (SORE_LEVELS.indexOf(level) < 0) throw new Error('Unknown level');
    if (!state.sore) state.sore = {};
    state.sore[day] = { level: level, at: (now || new Date()).toISOString() };
    var ks = Object.keys(state.sore).sort(); if (ks.length > 120) ks.slice(0, ks.length - 120).forEach(function (k) { delete state.sore[k]; });
    return state.sore[day];
  }
  function soreOn(state, day) { var x = state.sore && state.sore[day]; return x ? x.level : null; }
  var REST_LINES = {
    'Busy day': 'Rest day logged: a busy day isn’t a missed workout. The next one picks up where you left off.',
    'Sore': 'Sore muscles a day or two after a workout are normal when you’re getting back into it. A walk or gentle stretching helps; train again when moving feels easy. Sharp or one-sided pain is different: rest it, and if it lasts, ask a doctor or physio.',
    'Tired': 'Rest day logged. Sleep comes first; the next workout keeps.',
    'Sick': 'Rest until you’re better. When you start again, do two sets of each.',
    'Planned rest': 'Rest day. This is when the muscle actually grows.'
  };

  function defaults() { return { equipment: 'fixed10', weights: {}, sessions: [], history: [], next: {} }; }
  var iso = WLD.iso;
  var idn = 0;
  function newId(now) { return (now || new Date()).getTime().toString(36) + '-' + (++idn); }

  /* 892: the 15-minute version of a day: one round of each superset (sets: 1), same moves, weights and order. It
     counts as a full workout (streaks, week dots, advice-free days). Offered over the holidays (23 Dec - 2 Jan) and
     from 8 pm, when a full ~30 minutes is least likely to fit; he can pick it any time from Move. */
  function pressOn(state) { return !!(state && state.benchPress === true && hasBench(state)); }
  /* 905: with state, Day C's pushups become the bench press when he picked it; with the session s too, a place where he
     already logged a set keeps that exercise (he can change his mind part way). */
  /* 908: what his resistance bands can take the place of, by the kind he has. on = swapped once he says which kind;
     the pulldowns need a door anchor, so those he turns on himself in Setup. */
  var BAND_KINDS = ['loops', 'handles', 'mini'];
  var BAND_SWAPS = [
    { id: 'pull', day: 'B', ex: 'Rear Delt Flys', to: 'Band Pull-Aparts', kinds: ['loops', 'handles'], on: true, label: 'Rear shoulders on Day B' },
    { id: 'down', day: 'C', ex: 'Dumbbell Pullovers', to: 'Band Pulldowns', kinds: ['loops', 'handles'], on: false, label: 'Back on Day C' },
    { id: 'side', day: 'C', ex: 'Single Leg Glute Bridge', to: 'Band Side Steps', kinds: ['mini'], on: true, label: 'Hips on Day C' }
  ];
  function bandKind(state) { return state && BAND_KINDS.indexOf(state.bands) >= 0 ? state.bands : null; }
  /* The swaps his kind of band allows. */
  function bandSwaps(state) { var k = bandKind(state); return BAND_SWAPS.filter(function (b) { return k && b.kinds.indexOf(k) >= 0; }); }
  function bandOn(state, b) { var m = state.bandMoves || {}; return typeof m[b.id] === 'boolean' ? m[b.id] : b.on; }
  function setBand(state, id, on) { if (!state.bandMoves) state.bandMoves = {}; state.bandMoves[id] = !!on; }
  /* Ask once which kind he has (false = he said he doesn't want them in his workouts). */
  function askBands(state) { return !!state && state.bands == null; }
  function swapsOn(state) { return (pressOn(state) ? ['press'] : []).concat(bandSwaps(state).filter(function (b) { return bandOn(state, b); }).map(function (b) { return b.id; })); }
  /* 910: every change of his equipment goes through here (fn makes it), so a workout logged for a day before it keeps
     the moves of that day. */
  function changeMoves(state, today, fn) {
    var was = swapsOn(state), since = state.swapSince || {}; fn();
    var is = swapsOn(state); state.swapSince = {};
    is.forEach(function (id) { if (was.indexOf(id) < 0) state.swapSince[id] = today; else if (since[id]) state.swapSince[id] = since[id]; });
    if (!Object.keys(state.swapSince).length) delete state.swapSince;
  }
  function swapped(state, day, ex, date) {
    var then = function (id) { var d = state && state.swapSince && state.swapSince[id]; return !d || !date || date >= d; };
    if (day === 'C' && ex === 'Pushups' && pressOn(state) && then('press')) return 'Dumbbell Bench Press';
    var b = bandSwaps(state).filter(function (x) { return x.day === day && x.ex === ex && bandOn(state, x) && then(x.id); })[0];
    return b ? b.to : ex;
  }
  function items(day, quick, state, s, date) { // date: the day it's for, when there is no session yet (910)
    if (s && s.date) date = s.date;
    var p = PROGRAM[day]; if (!p) return [];
    return p.items.map(function (it, i) {
      var ex = swapped(state, day, it.ex, date);
      var had = s ? (s.sets || []).filter(function (x) { return x.i === i && EX[x.ex]; })[0] : null;
      if (had) ex = had.ex;
      if (!quick && ex === it.ex) return it;
      var o = {}; for (var k in it) o[k] = it[k];
      o.ex = ex; if (quick) o.sets = 1;
      return o;
    });
  }
  /* Offer the bench press once, on a Day C he hasn't started: he has a bench and hasn't picked or said no. */
  function offerPress(state, day, s) { return day === 'C' && !s && hasBench(state) && state.benchPress !== true && !state.benchAsked; }
  function offerQuick(now) {
    now = now || new Date();
    var m = now.getMonth() + 1, d = now.getDate();
    return (m === 12 && d >= 23) || (m === 1 && d <= 2) || now.getHours() >= 20;
  }
  /* Is today's workout (the open one, or the next one he starts today) the 15-minute version? */
  function isQuick(state, now) {
    var open = openSession(state, now);
    return open ? !!open.quick : state.quickDay === iso(now || new Date());
  }
  /* Picks the 15-minute version (on) or the full one for today: the open session, else the next one started today. */
  function setQuick(state, on, now) {
    var open = openSession(state, now);
    if (open) { if (on) open.quick = true; else delete open.quick; }
    if (on) state.quickDay = iso(now || new Date()); else delete state.quickDay;
  }

  function sessionsWithSets(state) { return state.sessions.filter(function (s) { return s.sets && s.sets.length; }); }
  function historyWithSets(state) { return (state.history || []).filter(function (h) { return h && Array.isArray(h.sets) && h.sets.some(function (v) { return +v > 0; }); }); }
  function latestByDate(arr) {
    var best = null;
    arr.forEach(function (x) { if (!best || x.date >= best.date) best = x; });
    return best;
  }

  /* The next day in the rotation: the one after the most recent session (on or before now's day) with sets. */
  function nextDay(state, now) {
    var open = openSession(state, now);
    if (open) return open.day;
    var day = iso(now || new Date());
    var last = latestByDate(sessionsWithSets(state).filter(function (s) { return s.date <= day; }));
    if (!last) return 'A';
    return ORDER[(ORDER.indexOf(last.day) + 1) % ORDER.length] || 'A';
  }

  /* The workout in progress for now's day: not finished, and started that day (or, past midnight, sets within the
     last 6 hours). It stays open however long the gaps are (a set, the baby, another set hours later) until
     "Finish workout". (It used to close after 45 min without a set, cutting a workout in two.) */
  function openSession(state, now, withEmpty) {
    now = now || new Date();
    var day = iso(now), t = now.getTime();
    for (var i = state.sessions.length - 1; i >= 0; i--) {
      var s = state.sessions[i];
      if (s.end) continue;
      if (!s.sets.length && !withEmpty) continue; // every set undone or removed: not a workout in progress (the day can be changed again)
      if (s.date === day) return s;
      var lastAt = s.sets.length ? new Date(s.sets[s.sets.length - 1].at).getTime() : new Date(s.start).getTime();
      if (s.date < day && t >= lastAt && t - lastAt < LATE_HOURS * 3600e3) return s;
    }
    return null;
  }

  /* How long he has actually been training in a session: from the start through each set to now (or its end), leaving
     out any gap over 90 minutes (he did half, then the rest hours later). {secs, broke: true when a gap was left out}. */
  var GAP_MS = 90 * 60e3;
  function activeTime(s, now) {
    var pts = [Date.parse(s.start)].concat((s.sets || []).map(function (x) { return Date.parse(x.at); }));
    pts.push(s.end ? Date.parse(s.end) : (now || new Date()).getTime());
    pts = pts.filter(function (x) { return !isNaN(x); }).sort(function (a, b) { return a - b; });
    var ms = 0, broke = false;
    for (var i = 1; i < pts.length; i++) { var d = pts[i] - pts[i - 1]; if (d > GAP_MS) broke = true; else ms += d; }
    return { secs: Math.round(ms / 1000), broke: broke };
  }

  /* An unfinished session from an earlier day is closed at its last set (so it never swallows a later workout). */
  function closeStale(state, now) {
    var day = iso(now || new Date()), open = openSession(state, now);
    state.sessions.forEach(function (s) {
      if (s.end || s === open || s.date >= day) return;
      if (s.ended) closeReopened(s); else s.end = s.sets.length ? s.sets[s.sets.length - 1].at : s.start;
    });
  }
  /* 903: a finished workout opened again (Carry on, Edit or add sets) remembers when it had ended (s.ended): its next
     end is always a later one, because the PC keeps the newest end and would drop the new set count otherwise. */
  function laterEnd(s, t) { var e = Date.parse(s.ended); delete s.ended; return new Date(isNaN(e) ? t : Math.max(t, e + 1000)).toISOString(); }
  function closeReopened(s) {
    s.end = laterEnd(s, Math.max.apply(null, [Date.parse(s.start) || 0].concat(s.sets.map(function (x) { return (Date.parse(x.at) || 0) + 1000; }))));
  }
  /* One he opened again on an earlier day and left without Finish: finished as it is. True when one was. */
  function closeLeft(state, now) {
    var day = iso(now || new Date()), open = openSession(state, now), n = 0;
    state.sessions.forEach(function (s) { if (!s.end && s.ended && s !== open && s.date < day) { closeReopened(s); n++; } });
    return n > 0;
  }

  /* The last session with sets that was finished on now's day: "Carry on" reopens it (finished by mistake). */
  function finishedToday(state, now) {
    var day = iso(now || new Date());
    for (var i = state.sessions.length - 1; i >= 0; i--) { var s = state.sessions[i]; if (s.date === day && s.end && s.sets.length) return s; }
    return null;
  }
  function reopen(state, id) {
    var s = state.sessions.filter(function (x) { return x.id === id; })[0];
    if (s && s.end) {
      // (one closed at its last set by closeStale was never finished by him: leftOpen may ask about it again)
      if (!s.sets.length || s.end !== s.sets[s.sets.length - 1].at) s.ended = s.end;
      s.end = null;
    }
    return s || null;
  }

  function startSession(state, day, now, at) { // at: its start, if not now (903: a second workout added for an earlier day)
    now = now || new Date();
    var open = openSession(state, now);
    if (open) return open;
    closeStale(state, now);
    var s = { id: newId(now), date: iso(now), day: day, start: (at || now).toISOString(), end: null, sets: [] };
    if (state.quickDay === iso(now)) s.quick = true; // 892
    // an empty session left behind is replaced (one with removed sets is kept, closed, so the PC still hears of them)
    state.sessions = state.sessions.filter(function (x) { return x.sets.length || x.end || (x.removed && x.removed.length); });
    state.sessions.forEach(function (x) { if (!x.sets.length && !x.end) x.end = x.start; });
    // kept in date order (a session logged for an earlier day goes before later ones)
    var k = state.sessions.length;
    while (k > 0 && state.sessions[k - 1].start > s.start) k--;
    state.sessions.splice(k, 0, s);
    return s;
  }

  /* With no time given: the most recent unfinished one (the old behaviour). */
  function lastUnfinished(state) { for (var i = state.sessions.length - 1; i >= 0; i--) if (!state.sessions[i].end) return state.sessions[i]; return null; }

  /* Compact closed sessions older than ARCHIVE_DAYS (6 months) into state.archive ({days, bests}) so multi-year
     storage stays well within WebView localStorage limits while keeping all-time PRs (bestSet), total workout days,
     and weekly streaks (weekStats) exact, and keeping the last 6 months of sessions in full for every chart and summary. */
  var ARCHIVE_DAYS = 180;
  function cleanMod(v) { return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 120) : ''; }
  function betterSet(best, val, w, date, mod) {
    val = +val; if (!(val > 0)) return best;
    var wt = w > 0 ? +w : 0;
    var bw = best && best.w > 0 ? best.w : 0;
    if (!best || wt > bw || (wt === bw && val > best.val)) {
      var res = { val: val, w: wt || null, date: date };
      var cm = cleanMod(mod);
      if (cm) res.mod = cm;
      return res;
    }
    return best;
  }
  function compact(state, now) {
    if (!state || !Array.isArray(state.sessions) || !state.sessions.length) return 0;
    var refIso = typeof now === 'string' && WLD.isDate(now) ? now : iso(now || new Date());
    var cutoff = WLD.addDays(refIso, -ARCHIVE_DAYS);
    var hasOld = state.sessions.some(function (s) { return s && s.end && s.date && s.date < cutoff; });
    if (!hasOld) return 0;
    var arch = state.archive && typeof state.archive === 'object' ? state.archive : { days: [], bests: {} };
    var dayMap = {}, bests = arch.bests && typeof arch.bests === 'object' ? arch.bests : {};
    (Array.isArray(arch.days) ? arch.days : []).forEach(function (d) { if (WLD.isDate(d)) dayMap[d] = 1; });
    var kept = [], moved = 0, modBests = arch.modBests && typeof arch.modBests === 'object' ? arch.modBests : {};
    state.sessions.forEach(function (s) {
      if (s && s.end && s.date && s.date < cutoff) {
        moved++;
        var sets = (s.sets || []).filter(function (x) { return x && +x.val > 0 && Object.prototype.hasOwnProperty.call(EX, x.ex); });
        if (sets.length) {
          dayMap[s.date] = 1;
          sets.forEach(function (x) {
            var m = cleanMod(x.mod), was = bests[x.ex] || null; // 904: and the best of each variation, once there is one
            bests[x.ex] = betterSet(was, x.val, x.w, s.date, m);
            if (!Object.prototype.hasOwnProperty.call(modBests, x.ex)) {
              if (!m) return;
              modBests[x.ex] = {};
              if (was) modBests[x.ex][cleanMod(was.mod)] = was;
            }
            var mb = modBests[x.ex];
            mb[m] = betterSet(Object.prototype.hasOwnProperty.call(mb, m) ? mb[m] : null, x.val, x.w, s.date, m);
          });
        }
      } else {
        kept.push(s);
      }
    });
    state.sessions = kept;
    var days = Object.keys(dayMap).sort();
    if (days.length || Object.keys(bests).length) {
      state.archive = { days: days, bests: bests };
      if (Object.keys(modBests).length) state.archive.modBests = modBests;
    } else delete state.archive;
    return moved;
  }

  /* at: when it ended, if not now (900: finishing an earlier day, see stampAt). */
  function endSession(state, now, at) {
    var s = now ? openSession(state, now, true) : lastUnfinished(state);
    if (!s) return;
    if (!s.sets.length) { delete s.ended; if (s.removed && s.removed.length) s.end = s.start; else state.sessions.splice(state.sessions.indexOf(s), 1); }
    else s.end = laterEnd(s, (at || now || new Date()).getTime());
    compact(state, now || (s.date || new Date()));
  }

  /* After set n of item idx: a superset partner still due this round -> 20 s transition; another round -> rest;
     last round -> rest, then the next group. Same rules as the sheet's getRestInfo. */
  function restInfo(day, idx, n, quick, state, s) {
    var plan = items(day, quick, state, s), cur = plan[idx];
    if (!cur || !cur.rest) return { secs: 0, label: '' };
    var group = plan.filter(function (e) { return e.group === cur.group; });
    var pos = group.indexOf(cur);
    var partner = group.slice(pos + 1).filter(function (e) { return e.sets >= n; })[0];
    if (partner) return { secs: TRANSITION, label: 'Next: ' + partner.ex + ' (set ' + n + ')', next: plan.indexOf(partner), set: n };
    var round = group.filter(function (e) { return e.sets > n; })[0];
    if (round) return { secs: cur.rest, label: 'Rest, then ' + round.ex + ' set ' + (n + 1), next: plan.indexOf(round), set: n + 1 };
    var after = plan.filter(function (e, i) { return i > idx && e.group !== cur.group; })[0];
    if (after) return { secs: cur.rest, label: 'Rest, then ' + after.ex + (after.optional ? ' (optional)' : ''), next: plan.indexOf(after), set: 1 };
    return { secs: 0, label: '' };
  }

  function cleanWeight(w) {
    if (w == null || w === '') return null;
    var n = +w;
    return isFinite(n) && n >= 0 ? n : null;
  }

  /* 900: the time for a set (or the end) logged now for an earlier day: a minute after that day's last set, so an
     evening workout finished the next morning doesn't get sets "before" it started. now = that day at the present time
     of day (WL.logNow). Never a time a set of that session has or had (a removed set's time tells the PC to drop it). */
  function stampAt(state, now) {
    var day = iso(now), open = openSession(state, now), used = {}, t = 0;
    (open ? [open] : state.sessions.filter(function (s) { return s.date === day; })).forEach(function (s) {
      if (s.date !== day) return;
      s.sets.concat(s.removed || []).forEach(function (x) { var a = Date.parse(x.at); if (!isNaN(a)) used[a] = 1; });
      s.sets.forEach(function (x) { t = Math.max(t, Date.parse(x.at) || 0); });
    });
    if (!t) return now;
    // near midnight the steps get shorter, so they stay on that day (the PC files a set by its own time)
    var d = new Date(t), room = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - t;
    t += Math.min(60e3, Math.max(20, Math.floor(room / 25)));
    while (used[t]) t += 7;
    return new Date(t);
  }
  /* Does a later workout have this exercise? Then an older one's weight isn't his current weight. */
  function newerHas(state, s, ex) {
    return state.sessions.some(function (o) { return o !== s && o.date > s.date && o.sets.some(function (x) { return x.ex === ex; }); });
  }

  /* The number and weight (lb) offered for an item's next set: this workout's last set, else the same set last time. */
  function suggest(state, it, done, lp, past) { // past: an earlier day, so last time's weight, not today's (903)
    var e = EX[it.ex];
    // 905: a new move starts from a similar one's weight
    if (!done.length && !lp && state.weights[it.ex] == null && e.like && state.weights[e.like] != null) return { val: e.range[0], w: state.weights[e.like] };
    // 904: another variation than last time: the same variation's last numbers, else the bottom of the range
    var prev = done.length ? { known: typeof done[done.length - 1].mod === 'string', mod: done[done.length - 1].mod } : lp;
    if (!past && switched(state, it.ex, prev)) {
      var same = lastSame(state, it.ex);
      return { val: same ? same.sets[0] : e.range[0],
        // that variation's own weight; a move that starts without a dumbbell goes back to none
        w: same ? same.w : e.bodyweightFirst && !doingText(state, it.ex) ? null : state.weights[it.ex] != null ? state.weights[it.ex] : prev.w != null ? prev.w : e.track === 'reps' && e.load && !e.bodyweightFirst ? 10 : null };
    }
    return {
      val: done.length ? done[done.length - 1].val : lp && lp.sets[Math.min(done.length, lp.sets.length - 1)] != null ? lp.sets[Math.min(done.length, lp.sets.length - 1)] : e.range[0],
      w: done.length && done[done.length - 1].w != null ? done[done.length - 1].w : past && lp ? lp.w : state.weights[it.ex] != null ? state.weights[it.ex] : lp && lp.w != null ? lp.w : (e.track === 'reps' && e.load && !e.bodyweightFirst ? 10 : null)
    };
  }

  /* 900: sets logged and planned (without the optional walk) for a session. */
  function progressOf(s) {
    var done = 0, total = 0;
    items(s.day, s.quick).forEach(function (it, i) {
      if (it.optional) return;
      total += it.sets; done += Math.min(it.sets, s.sets.filter(function (x) { return x.i === i; }).length);
    });
    return { done: done, total: total };
  }
  /* 900: his latest workout, from the last 7 days before today, when it stops part way and he never pressed Finish
     (still open, or closed by closeStale at its last set): he may have done the rest without logging it.
     {session, done, total} or null. */
  function leftOpen(state, now) {
    now = now || new Date();
    if (openSession(state, now)) return null;
    var day = iso(now), s = latestByDate(sessionsWithSets(state).filter(function (x) { return x.date <= day; }));
    if (!s || s.date === day || s.date < WLD.addDays(day, -7)) return null;
    if (s.ended || (s.end && s.end !== s.sets[s.sets.length - 1].at)) return null;
    var p = progressOf(s);
    return p.done < p.total ? { session: s, done: p.done, total: p.total } : null;
  }
  /* "That's all I did": finished as it is (a minute after its last set, so it reads as finished by him). */
  function closeAsIs(state, id) {
    var s = state.sessions.filter(function (x) { return x.id === id; })[0]; if (!s || !s.sets.length) return null;
    var t = Math.max.apply(null, s.sets.map(function (x) { return Date.parse(x.at) || 0; }));
    s.end = laterEnd(s, t + 60e3);
    return s;
  }
  /* 900: log every set still missing on now's day (not the walk) with the suggested numbers, in workout order (round by
     round in each superset). Returns the sets added, for Undo (unfill). */
  function fillRest(state, day, now) {
    var open = openSession(state, now), quick = open ? !!open.quick : isQuick(state, now), plan = items(day, quick, state, open, iso(now || new Date())), added = [], groups = [];
    plan.forEach(function (it) { if (!it.optional && groups.indexOf(it.group) < 0) groups.push(it.group); });
    groups.forEach(function (g) {
      var most = Math.max.apply(null, plan.map(function (it) { return it.group === g ? it.sets : 0; }));
      for (var n = 1; n <= most; n++) plan.forEach(function (it, i) {
        if (it.group !== g || it.sets < n) return;
        var cur = openSession(state, now), done = cur ? cur.sets.filter(function (x) { return x.i === i; }) : [];
        if (done.length >= n) return;
        var lp = last(state, it.ex, cur && cur.id, iso(now)), sg = suggest(state, it, done, lp, true);
        // each set takes last time's number for that set, not a copy of the one before it
        if (lp && lp.sets[n - 1] != null && !done.some(function (x) { return added.indexOf(x) < 0; })) sg.val = lp.sets[n - 1];
        added.push(logSet(state, day, i, sg.val, EX[it.ex].track === 'reps' ? sg.w : null, now, stampAt(state, now), modThen(state, it.ex, lp)).set);
      });
    });
    return added;
  }
  function unfill(state, added) {
    state.sessions.forEach(function (s) {
      if (!s.sets.some(function (x) { return added.indexOf(x) >= 0; })) return;
      s.sets = s.sets.filter(function (x) {
        if (added.indexOf(x) < 0) return true;
        (s.removed = s.removed || []).push({ at: x.at, i: x.i }); return false;
      });
    });
  }

  /* at: the set's time, if not now (900, see stampAt). */
  function logSet(state, day, idx, val, weight, now, at, mod) { // mod: its variation, if not his current one; null = not known (904)
    now = now || new Date();
    var s = startSession(state, day, now, at), item = items(day, s.quick, state, s)[idx];
    var n = s.sets.filter(function (x) { return x.i === idx; }).length + 1;
    var set = { i: idx, ex: item.ex, n: n, val: +val, w: cleanWeight(weight), at: (at || now).toISOString() };
    if (mod === undefined) mod = hardSteps(item.ex).length ? doingText(state, item.ex) : null;
    if (mod !== null) set.mod = cleanMod(mod); // 904: '' = standard, on purpose
    s.sets.push(set);
    if (set.w != null && !newerHas(state, s, item.ex)) state.weights[item.ex] = set.w;
    clearRest(state, s.date); // he trained after all: that day isn't a rest day any more (the PC drops it too)
    return { set: set, rest: n <= item.sets ? restInfo(day, idx, n, s.quick, state, s) : { secs: 0, label: '' } };
  }

  function undoSet(state, now) {
    var s = now ? openSession(state, now) : lastUnfinished(state);
    if (!s || !s.sets.length) return null;
    var x = s.sets.pop();
    (s.removed = s.removed || []).push({ at: x.at, i: x.i }); // the PC may have it already: tell it it's gone
    return x;
  }

  /* Fix a logged set (mistyped reps): set k (0-based) of plan item idx in the open session. val <= 0 or null removes
     it; the later sets of that exercise are renumbered. Returns the set, or null. */
  function editSet(state, idx, k, val, weight, now, mod) {
    var s = now ? openSession(state, now) : lastUnfinished(state); if (!s) return null;
    var mine = s.sets.filter(function (x) { return x.i === idx; }), set = mine[k];
    if (!set) return null;
    if (!(+val > 0)) {
      s.sets.splice(s.sets.indexOf(set), 1);
      (s.removed = s.removed || []).push({ at: set.at, i: set.i }); // so the PC's log drops it too
      s.sets.filter(function (x) { return x.i === idx; }).forEach(function (x, j) { x.n = j + 1; });
      return set;
    }
    set.val = +val;
    if (weight !== undefined) { set.w = cleanWeight(weight); if (set.w != null && k === mine.length - 1 && !newerHas(state, s, set.ex)) state.weights[set.ex] = set.w; }
    if (mod !== undefined) set.mod = cleanMod(mod);
    set.edited = (now || new Date()).toISOString();
    return set;
  }

  /* 780: fix a set of a finished workout without reopening it (Progress > Fix a past set). j = index in session.sets.
     val <= 0 removes it (kept in session.removed so the PC's log drops it). The weight becomes his current one for that
     exercise only when this is the newest workout with it and the set is its last there. */
  function editPastSet(state, sesId, j, val, weight, now, mod) {
    var s = state.sessions.filter(function (x) { return x.id === sesId; })[0]; if (!s) return null;
    var set = s.sets[+j]; if (!set) return null;
    now = now || new Date();
    if (!(+val > 0)) {
      s.sets.splice(+j, 1);
      (s.removed = s.removed || []).push({ at: set.at, i: set.i });
      s.sets.filter(function (x) { return x.i === set.i; }).forEach(function (x, k) { x.n = k + 1; });
      return set;
    }
    set.val = +val;
    if (weight !== undefined) {
      set.w = cleanWeight(weight);
      var mine = s.sets.filter(function (x) { return x.ex === set.ex; });
      if (set.w != null && !newerHas(state, s, set.ex) && mine[mine.length - 1] === set) state.weights[set.ex] = set.w;
    }
    if (mod !== undefined) set.mod = cleanMod(mod);
    set.edited = now.toISOString();
    return set;
  }
  /* The newest finished workouts with sets, newest first (for Fix a past set). */
  function recentFinished(state, n) {
    return state.sessions.filter(function (s) { return s.end && s.sets.length; })
      .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : String(b.start).localeCompare(String(a.start)); }).slice(0, n || 3);
  }

  /* 907: every logged day (app sessions, non-duplicate imported sheet rows, rest days, archived dates), newest first. */
  function allDays(state) {
    if (!state || typeof state !== 'object') return [];
    var byDate = {}, dup = appDone(state);
    var ensure = function (d) {
      if (!byDate[d]) byDate[d] = { date: d, sessions: [], sheet: [], rest: restOn(state, d), sore: soreOn(state, d), archived: false };
      return byDate[d];
    };
    (Array.isArray(state.sessions) ? state.sessions : []).forEach(function (s) {
      if (!s || !WLD.isDate(s.date) || !PROGRAM[s.day] || !Array.isArray(s.sets)) return;
      var pos = s.sets.filter(function (x) { return x && EX[x.ex] && +x.val > 0; });
      if (!pos.length) return;
      var groups = [], gmap = {};
      pos.forEach(function (x) {
        if (!gmap[x.ex]) { gmap[x.ex] = { ex: x.ex, sets: [] }; groups.push(gmap[x.ex]); }
        var item = { val: +x.val, w: typeof x.w === 'number' && x.w > 0 ? x.w : null };
        if (typeof x.mod === 'string') item.mod = cleanMod(x.mod);
        gmap[x.ex].sets.push(item);
      });
      ensure(s.date).sessions.push({ id: s.id, day: s.day, start: String(s.start || ''), quick: !!s.quick, open: !s.end, setsCount: pos.length, groups: groups });
    });
    (Array.isArray(state.history) ? state.history : []).forEach(function (h) {
      if (!h || !WLD.isDate(h.date) || !EX[h.ex] || dup[h.date + '|' + h.ex] || !Array.isArray(h.sets)) return;
      var sets = h.sets.filter(function (v) { return +v > 0; }).map(Number);
      if (!sets.length) return;
      ensure(h.date).sheet.push({ ex: h.ex, sets: sets, w: typeof h.w === 'number' && h.w > 0 ? h.w : null });
    });
    if (state.rest && typeof state.rest === 'object') Object.keys(state.rest).forEach(function (d) {
      if (WLD.isDate(d) && restOn(state, d)) ensure(d);
    });
    if (state.archive && Array.isArray(state.archive.days)) state.archive.days.forEach(function (d) {
      if (WLD.isDate(d)) ensure(d).archived = true;
    });
    return Object.keys(byDate).sort().reverse().map(function (d) {
      var entry = byDate[d];
      entry.sessions.sort(function (a, b) { return b.start.localeCompare(a.start); });
      entry.sessions.forEach(function (s) { delete s.start; });
      if (entry.sessions.length || entry.sheet.length) entry.archived = false;
      return entry;
    });
  }

  /* Every performance of an exercise, newest last: [{date, sets:[vals], w}] from the app's sessions and the imported sheet. */
  /* "date|exercise" of every exercise done in the app: an imported sheet row for the same day and exercise is the same
     workout written twice (he kept the sheet going for a while), so the app's own sets win. */
  function appDone(state) {
    var k = {}; state.sessions.forEach(function (s) { (s.sets || []).forEach(function (x) { if (+x.val > 0) k[s.date + '|' + x.ex] = 1; }); });
    return k;
  }
  function performances(state, name) {
    var out = [], dup = appDone(state);
    state.history.forEach(function (h) {
      var sets = h.ex === name && !dup[h.date + '|' + name] ? h.sets.filter(function (v) { return +v > 0; }) : []; // empty sheet cells as 0 aren't sets
      if (sets.length) out.push({ date: h.date, sets: sets, w: h.w });
    });
    state.sessions.forEach(function (s) {
      var sets = s.sets.filter(function (x) { return x.ex === name; });
      if (sets.length) {
        // 904: known = every set says which variation it was; a workout with two of them (he switched part way) is two entries
        var known = sets.every(function (x) { return typeof x.mod === 'string'; }), groups = [];
        if (!known) groups.push(sets);
        else sets.forEach(function (x) {
          var g = groups.filter(function (y) { return cleanMod(y[0].mod) === cleanMod(x.mod); })[0];
          if (g) g.push(x); else groups.push([x]);
        });
        groups.forEach(function (g) {
          var pf = { date: s.date, sets: g.map(function (x) { return x.val; }), w: g[g.length - 1].w, session: s.id };
          if (s.quick) pf.quick = true;
          if (known) { pf.known = true; if (cleanMod(g[0].mod)) pf.mod = cleanMod(g[0].mod); }
          out.push(pf);
        });
      }
    });
    out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return out;
  }
  /* Distinct variations in an exercise's performances ('' = standard or not recorded), in chronological order (not the
     archive's: there is nothing left to draw for those). */
  function variations(state, name) {
    var seen = {}, out = [];
    performances(state, name).forEach(function (p) {
      var m = cleanMod(p.mod);
      if (!seen[m]) { seen[m] = 1; out.push(m); }
    });
    return out;
  }
  /* The newest performance advice builds on: a full workout's, not a 15-minute one's (892: one fresh set says nothing
     about "top of the range on every set"), unless he has only done the short version of it. */
  function last(state, name, exceptSession, upTo) { // upTo: 900, not after this day (logging for an earlier one)
    var p = performances(state, name).filter(function (x) { return (!exceptSession || x.session !== exceptSession) && (!upTo || x.date <= upTo); });
    var full = p.filter(function (x) { return !x.quick; });
    if (full.length) return full[full.length - 1];
    return p.length ? p[p.length - 1] : null;
  }
  /* Best single set for an exercise across app sessions and non-duplicate sheet rows: heaviest weight first,
     then highest reps/sec/min at that weight. Optional mod filters to one exact variation ('' = standard).
     Returns {val, w, date, mod?} or null. */
  function bestSet(state, name, mod) {
    var best = null, dup = appDone(state), filter = typeof mod === 'string';
    function consider(val, w, date, m) {
      var cm = cleanMod(m);
      if (filter && cm !== mod) return;
      if (EX[name] && EX[name].ladder && best && cm !== cleanMod(best.mod)) { // 908: a heavier band beats more reps on a lighter one
        var steps = hardSteps(name), up = steps.indexOf(cm) - steps.indexOf(cleanMod(best.mod));
        if (up < 0) return;
        if (up > 0) { if (+val > 0) best = null; }
      }
      best = betterSet(best, val, w, date, cm);
    }
    var ab = state.archive && state.archive.bests && Object.prototype.hasOwnProperty.call(state.archive.bests, name) ? state.archive.bests[name] : null;
    if (ab) consider(ab.val, ab.w, ab.date, ab.mod);
    var mbs = state.archive && state.archive.modBests && Object.prototype.hasOwnProperty.call(state.archive.modBests, name) ? state.archive.modBests[name] : {};
    Object.keys(mbs).forEach(function (m) { consider(mbs[m].val, mbs[m].w, mbs[m].date, m); });
    (state.history || []).forEach(function (h) {
      if (h.ex === name && !dup[h.date + '|' + name] && Array.isArray(h.sets))
        h.sets.forEach(function (v) { consider(v, h.w, h.date, ''); });
    });
    (state.sessions || []).forEach(function (s) {
      (s.sets || []).forEach(function (x) { if (x.ex === name) consider(x.val, x.w, s.date, x.mod); });
    });
    return best;
  }

  function ready(item, lastPerf) {
    var e = EX[item.ex];
    if (!e || !e.range || !lastPerf) return false;
    var vals = lastPerf.sets.slice(0, item.sets);
    return vals.length >= item.sets && vals.every(function (v) { return +v >= e.range[1]; });
  }

  /* 904: he does another variation now than that time (only when that time's is recorded), so its numbers say nothing
     about going up or down. */
  function switched(state, name, lastPerf) {
    return !!(lastPerf && lastPerf.known && cleanMod(lastPerf.mod) !== cleanMod(doingText(state, name)));
  }
  /* 904: the newest finished performance of the variation he does now (a full workout's if there is one), or null. */
  function lastSame(state, name) {
    var cur = cleanMod(doingText(state, name)), open = {};
    state.sessions.forEach(function (s) { if (!s.end) open[s.id] = 1; });
    var p = performances(state, name).filter(function (x) { return x.known && !open[x.session] && cleanMod(x.mod) === cur; });
    var full = p.filter(function (x) { return !x.quick; });
    p = full.length ? full : p;
    return p.length ? p[p.length - 1] : null;
  }
  /* 904: the variation to put on a set logged for an earlier day: the one of the workout before it (lp), null when that
     one's isn't recorded; his current one when there is none before it. */
  function modThen(state, name, lp) {
    if (!hardSteps(name).length) return null;
    return lp ? (lp.known ? cleanMod(lp.mod) : null) : cleanMod(doingText(state, name));
  }
  /* 904: workouts of an exercise from before the variation was recorded, oldest first, with a guess at which one each
     was: [{id, date, sets, w, mod}]. The steps up to his current one are placed at the biggest drops in his best set
     (25% or more at the same weight or less); a step that is "hold a dumbbell" goes by the logged weight when there is
     one. Empty when he does the standard version now (nothing to tell apart) or everything is recorded. */
  function untagged(state, name) {
    var lvl = hardLevel(state, name), steps = hardSteps(name);
    if (!lvl) return [];
    var ps = performances(state, name).filter(function (p) { return p.session; });
    var old = ps.filter(function (p) { return !p.known; });
    if (!old.length) return [];
    var modAt = function (l) { return stepsText(name, l); };
    var best = function (p) { return Math.max.apply(null, p.sets.map(Number)); };
    var byWeight = EX[name].bodyweightFirst && /dumbbell/.test(steps[0]) && old.some(function (p) { return p.w > 0; });
    var ups = {};
    if (!byWeight) {
      var drops = [];
      old.forEach(function (p, i) {
        if (!i) return;
        var q = old[i - 1], ratio = best(p) / best(q);
        if (ratio <= 0.75 && !((p.w || 0) > (q.w || 0) * 1.02)) drops.push({ i: i, ratio: ratio });
      });
      drops.sort(function (a, b) { return a.ratio - b.ratio; }).slice(0, lvl).forEach(function (d) { ups[d.i] = 1; });
    }
    var l = 0;
    return old.map(function (p, i) {
      if (byWeight) l = p.w > 0 ? 1 : 0; else if (ups[i]) l++;
      return { id: p.session, date: p.date, sets: p.sets, w: p.w, mod: modAt(l) };
    });
  }
  /* 904: record the variation of every set of an exercise in the given workouts ({session id: variation, '' =
     standard}). A set whose variation really changes is stamped as edited, so the PC's log gets it. */
  function tagPast(state, name, mods, now) {
    var n = 0;
    state.sessions.forEach(function (s) {
      if (!Object.prototype.hasOwnProperty.call(mods, s.id)) return;
      var m = cleanMod(mods[s.id]);
      s.sets.forEach(function (x) {
        if (x.ex !== name) return;
        if (cleanMod(x.mod) !== m) x.edited = (now || new Date()).toISOString();
        x.mod = m; n++;
      });
    });
    return n;
  }

  function hardSteps(name) {
    var e = EX[name];
    if (!e || !e.hard) return [];
    return Array.isArray(e.hard) ? e.hard.slice() : [e.hard];
  }
  /* The stored text of an exercise's version at a level: the steps add up ("feet on a chair + close-grip..."), except on
     a ladder (908: one band at a time). Level 0 is '' (its name: stdText). */
  function stepsText(name, lvl) {
    var steps = hardSteps(name);
    return lvl <= 0 ? '' : EX[name].ladder ? steps[lvl - 1] : steps.slice(0, lvl).join(' + ');
  }
  function stdText(name) { return EX[name] && EX[name].std || 'the standard version'; }
  var RETIRED_TEMPO = /^(3-sec lowering|2-sec |1-sec |1\.5 reps|dumbbell on the hip \+ 2-sec)/i;
  function hardLevel(state, name) {
    var steps = hardSteps(name), cur = state && state.next && state.next[name];
    if (!steps.length || !cur) return 0;
    var idx = steps.indexOf(cur);
    if (idx >= 0) return idx + 1;
    // Backwards compatibility: older saves stored multi-step Pushups joined by ", then " (with retired tempo step)
    if (name === 'Pushups' && cur === '3-sec lowering on every rep, then feet on a chair') return 1;
    if (steps.length > 1 && cur === steps.join(', then ')) return steps.length;
    return 0;
  }
  function nextHard(state, name) {
    var steps = hardSteps(name), lvl = hardLevel(state, name);
    return steps[lvl] || null;
  }
  /* What he is doing now for an exercise's harder versions: every step up to his level ("feet on a chair +
     close-grip (diamond) pushups"), since the steps add up; '' if none or retired tempo cue. */
  function doingText(state, name) {
    var lvl = hardLevel(state, name), cur = state && state.next && state.next[name];
    if (lvl > 0) return stepsText(name, lvl);
    if (typeof cur === 'string' && !RETIRED_TEMPO.test(cur)) return cur;
    return '';
  }
  /* Bench-aware display helpers (never alter stored state.next or set.mod strings). */
  var BENCH_CUES = {
    'Bulgarian Split Squats': 'Back foot on your bench. Most weight on the front leg; knee tracks over toes.',
    'One-Arm Rows': 'Hand and knee on your bench, flat back, pull the dumbbell to your hip.',
    'Single Leg RDL': 'Hinge at the hip with a soft knee; back flat; hold your bench for balance if needed.',
    'Dumbbell Pullovers': 'Lying flat or across your bench, knees bent and feet flat, arms nearly straight, lower behind your head only as far as is comfortable.',
    'Rear Delt Flys': 'Bent over (or chest-supported on an inclined bench), slight bend in the elbows, lead with the elbows.'
  };
  function hasBench(state) { return !!state && state.bench !== false; } // he has one (904); "No bench" in Setup
  function cueFor(state, name) {
    if (hasBench(state) && BENCH_CUES[name]) return BENCH_CUES[name];
    return (EX[name] && EX[name].cue) || '';
  }
  function stepLabel(state, step) {
    var s = String(step || '');
    if (!hasBench(state) || !s) return s;
    return s.replace(/an inclined chair back/g, 'an inclined bench').replace(/a chair/g, 'your bench');
  }
  function doingLabel(state, name, text) {
    var t = text !== undefined ? cleanMod(text) : doingText(state, name);
    return stepLabel(state, t);
  }
  function setHard(state, name, level) {
    var steps = hardSteps(name);
    if (!state.next) state.next = {};
    var lvl = Math.max(0, Math.min(steps.length, Math.floor(+level) || 0));
    if (lvl <= 0) delete state.next[name];
    else state.next[name] = steps[lvl - 1];
    return lvl;
  }

  /* 778: weights are always stored in lb (history, charts and the PC's weekly plan keep one unit); state.unit 'kg' only
     changes what he sees and types. A kg entry is stored to 0.001 lb so it shows back exactly (5 kg -> 11.023 lb -> 5 kg). */
  var LB_PER_KG = 2.20462262;
  var KG_STEPS = [1, 2, 2.5];
  /* 904: his plates are 1.5 and 2.5 kg and go on in pairs (one each side), so one dumbbell can only be 3, 5, 6, 8, 10,
     11, 13 or 16 kg with up to two pairs of each; heavier, up to four pairs. */
  var PLATE_LOADS = (function () {
    var out = [];
    for (var a = 0; a <= 4; a++) for (var b = 0; b <= 4; b++) {
      var kg = 3 * a + 5 * b;
      if (kg && (a <= 2 && b <= 2 || kg > 16) && out.indexOf(kg) < 0) out.push(kg);
    }
    return out.sort(function (x, y) { return x - y; });
  })();
  function byPlates(state) { return wUnit(state) === 'kg' && KG_STEPS.indexOf(state.weightStepKg) < 0; }
  /* The next weight his plates can make above (dir 1) or below (dir -1) kg; null when there is none. */
  function plateLoad(kg, dir) {
    var l = PLATE_LOADS.filter(function (x) { return dir > 0 ? x > kg + 0.25 : x < kg - 0.25; });
    return l.length ? l[dir > 0 ? 0 : l.length - 1] : null;
  }
  /* "2×2.5 + 2×1.5" for one dumbbell, with the fewest plates; '' when his plates can't make it. */
  function platesText(kg) {
    var best = null;
    for (var a = 0; a <= 4; a++) for (var b = 0; b <= 4; b++) if (Math.abs(3 * a + 5 * b - kg) < 0.05 && a + b && (!best || a + b < best.a + best.b)) best = { a: a, b: b };
    return best ? [best.b ? 2 * best.b + '×2.5' : '', best.a ? 2 * best.a + '×1.5' : ''].filter(Boolean).join(' + ') : '';
  }
  function wUnit(state) { return state && state.unit === 'kg' ? 'kg' : 'lb'; }
  /* A stored lb weight in his unit, to 0.1 (a kg entry seen in lb: 13.228 -> 13.2 lb); '' / null pass through. */
  function showW(state, lb) {
    if (lb == null || lb === '' || !isFinite(+lb)) return lb;
    return Math.round((wUnit(state) === 'kg' ? +lb / LB_PER_KG : +lb) * 10) / 10;
  }
  /* What he typed (in his unit) as lb for storing; '' / null pass through (cleanWeight makes them null). */
  function toLb(state, v) {
    if (v == null || v === '' || !isFinite(+v)) return v;
    return wUnit(state) === 'kg' ? Math.round(+v * LB_PER_KG * 1000) / 1000 : +v;
  }
  function wText(state, lb) { return showW(state, lb) + ' ' + wUnit(state); }
  /* kg jump per dumbbell: his choice (1, 2 or 2.5 kg); without one the weights go by his plates (byPlates), and this is 2 kg
     (1 kg for small muscles). */
  function stepKg(state, name) {
    var e = EX[name];
    if (!e || !e.load) return 0;
    if (state && KG_STEPS.indexOf(state.weightStepKg) >= 0) return state.weightStepKg;
    return e.load >= 5 ? 2 : 1;
  }

  /* Weight jump (lb per dumbbell) when on adjustable dumbbells: user's chosen step (2.5 or 5), else the exercise's default. */
  function stepFor(state, name) {
    var e = EX[name];
    if (!e || !e.load) return 0;
    if (state && (state.weightStep === 2.5 || state.weightStep === 5)) return state.weightStep;
    return e.load;
  }
  /* Recommended next weight in his unit (lb, or kg with state.unit 'kg') when on adjustable dumbbells and ready to move
     up, else null. In kg it goes to the next whole step (6.8 kg + 2 kg steps -> 8 kg). */
  function nextWeight(state, item, lastPerf) {
    var e = item && EX[item.ex];
    if (!state || state.equipment !== 'adjustable' || !e || !e.load || !ready(item, lastPerf) || switched(state, item.ex, lastPerf)) return null;
    if (wUnit(state) === 'kg') {
      var sk = stepKg(state, item.ex);
      if (byPlates(state)) return plateLoad(lastPerf && lastPerf.w > 0 ? showW(state, lastPerf.w) : (e.bodyweightFirst ? 0 : showW(state, 10)), 1);
      var ck = lastPerf && lastPerf.w > 0 ? showW(state, lastPerf.w) : (e.bodyweightFirst ? 0 : showW(state, 10));
      if (ck === 0) return Math.max(4, sk);
      return Math.round((Math.floor(ck / sk + 1e-6) * sk + sk) * 10) / 10;
    }
    var step = stepFor(state, item.ex);
    var cur = lastPerf && lastPerf.w > 0 ? +lastPerf.w : (e.bodyweightFirst ? 0 : 10);
    return Math.round((cur + (cur === 0 && e.bodyweightFirst ? Math.max(10, step) : step)) * 10) / 10;
  }

  /* 859: one dumbbell step lighter, in his unit, when on adjustable dumbbells and EVERY set last time was below the
     range (2+ sets; one tired last set isn't enough), else null. A weighted-later move (bodyweightFirst) can go back to
     bodyweight (0); otherwise it never goes below one step. */
  function lighterWeight(state, item, lastPerf) {
    var e = item && EX[item.ex];
    if (!state || state.equipment !== 'adjustable' || !e || !e.load || e.track !== 'reps' || !lastPerf || !(+lastPerf.w > 0) || switched(state, item.ex, lastPerf)) return null;
    var vals = (lastPerf.sets || []).map(Number).filter(function (v) { return v > 0; });
    if (vals.length < 2 || !vals.every(function (v) { return v < e.range[0]; })) return null;
    var cur, step;
    if (byPlates(state)) {
      var pl = plateLoad(showW(state, lastPerf.w), -1);
      return pl != null ? pl : e.bodyweightFirst ? 0 : null;
    }
    if (wUnit(state) === 'kg') { cur = showW(state, lastPerf.w); step = stepKg(state, item.ex); }
    else { cur = +lastPerf.w; step = stepFor(state, item.ex); }
    // the step at or below what he used, minus one step (6.8 kg, 2 kg steps -> 6 kg; 12.5 lb, 5 lb steps -> 10 lb; 10 lb -> 5 lb)
    var down = Math.round((Math.ceil(cur / step - 1e-6) * step - step) * 10) / 10;
    if (down <= 0) return e.bodyweightFirst ? 0 : null;
    return down < cur ? down : null;
  }

  /* 904: the step under his current one, by name ("go back to feet on your bench for now (in Setup)"). */
  function easierText(state, name) {
    var lvl = hardLevel(state, name), lad = EX[name].ladder;
    if (!lvl) return lad ? 'leave the band a little slacker' : 'use the easier version';
    return 'go back to ' + (lvl > 1 ? stepLabel(state, stepsText(name, lvl - 1)) : stdText(name)) + ' for now' + (lad ? '' : ' (in Setup)');
  }

  /* What to do this time, in plain words. */
  function advice(state, item, lastPerf, past) { // past: logging for an earlier day (904)
    var e = EX[item.ex]; if (!e) return '';
    var unit = e.track === 'sec' ? 'sec' : e.track === 'min' ? 'min' : 'reps';
    if (e.track === 'min') return 'Optional: ' + e.range[0] + '–' + e.range[1] + ' min.';
    var target = item.sets + ' × ' + e.range[0] + '–' + e.range[1] + ' ' + unit + (e.side ? ' each side' : '');
    if (!lastPerf) return target + '. Start comfortably; stop with 1–2 good reps left in the tank.';
    var lpMod = cleanMod(lastPerf.mod), curMod = doingText(state, item.ex);
    var lastTxt = 'Last: ' + lastPerf.sets.join('/') + (lastPerf.w ? ' @ ' + wText(state, lastPerf.w) : '') +
      (lpMod ? ' (' + stepLabel(state, lpMod) + ')' : e.ladder ? ' (' + e.std + ')' : '');
    if (switched(state, item.ex, lastPerf)) {
      if (past) return target + '. ' + lastTxt + '.';
      var same = lastSame(state, item.ex);
      return target + '. ' + lastTxt + (lpMod || e.ladder ? '' : ' (standard)') + '. Now doing ' + (curMod ? stepLabel(state, curMod) : stdText(item.ex)) + ': ' +
        (same ? 'last time that was ' + same.sets.join('/') + (same.w ? ' @ ' + wText(state, same.w) : '') + ' (' + same.date + ').' : 'start at the bottom of the range.');
    }
    if (ready(item, lastPerf)) {
      var nw = nextWeight(state, item, lastPerf);
      if (nw != null) {
        return target + '. ' + lastTxt + '. ⬆ You hit the top on every set: go up to ' + nw + ' ' + wUnit(state) + (byPlates(state) && platesText(nw) ? ' (' + platesText(nw) + ')' : '') + ' and aim for the bottom of the range again.';
      }
      var nh = nextHard(state, item.ex);
      if (nh) return target + '. ' + lastTxt + '. ⬆ Ready for harder: ' + stepLabel(state, nh) + '.';
      return target + '. ' + lastTxt + (e.ladder ? '. ⬆ Top of the range on your heaviest band: slow the way back down, or go for more reps.' : '. ⬆ Top of the range: add a set or switch to a harder variation.');
    }
    var lw = lighterWeight(state, item, lastPerf);
    if (lw != null) return target + '. ' + lastTxt + '. Every set was below the range: ' + (lw === 0 ? 'try it without the dumbbell' : 'go down to ' + lw + ' ' + wUnit(state) + (byPlates(state) && platesText(lw) ? ' (' + platesText(lw) + ')' : '')) + ' and aim for ' + e.range[0] + ' good reps.';
    var lowest = Math.min.apply(null, lastPerf.sets.map(Number));
    if (lowest < e.range[0] && lastPerf.sets.length) return target + '. ' + lastTxt + '. Below the range last time: same again, or ' + easierText(state, item.ex) + '.';
    return target + '. ' + lastTxt + '. Try to beat it by one rep on at least one set.';
  }

  /* 863: what each exercise's advice says right now (the same rules as advice()), for Claude's weekly plan so the plan
     never contradicts it: [{ex, kind: 'up' | 'down' | 'same' | 'new', to (weight in his unit or the harder step), last}].
     Walk (optional cardio, minutes) is left out. */
  function adviceKinds(state) {
    var out = [], seen = {};
    ORDER.forEach(function (d) {
      items(d, false, state).forEach(function (it) {
        var e = EX[it.ex];
        if (seen[it.ex] || !e || e.track === 'min') return;
        seen[it.ex] = 1;
        var lp = last(state, it.ex), o = { ex: it.ex, kind: 'new' };
        if (lp) {
          o.last = lp.sets.join('/') + (lp.w ? ' @ ' + wText(state, lp.w) : '') + (lp.mod ? ' (' + stepLabel(state, lp.mod) + ')' : e.ladder ? ' (' + e.std + ')' : '');
          if (switched(state, it.ex, lp)) {
            o.kind = 'new'; // 904: a variation he just switched to: nothing to build on yet
            o.to = doingLabel(state, it.ex) || stdText(it.ex);
          } else if (ready(it, lp)) {
            o.kind = 'up';
            var nw = nextWeight(state, it, lp);
            o.to = nw != null ? nw + ' ' + wUnit(state) : (stepLabel(state, nextHard(state, it.ex)) || 'add a set or a harder variation');
          } else {
            var lw = lighterWeight(state, it, lp);
            if (lw != null) { o.kind = 'down'; o.to = lw === 0 ? 'no dumbbell' : lw + ' ' + wUnit(state); }
            else o.kind = 'same';
          }
        }
        out.push(o);
      });
    });
    return out;
  }
  /* The newest finished workout's end (ms), or 0: a weekly plan written before it is older than Move's advice. */
  function lastDoneAt(state) {
    var t = 0;
    (state.sessions || []).forEach(function (s) { var e = s && s.end && s.sets && s.sets.length ? Date.parse(s.end) : NaN; if (!isNaN(e) && e > t) t = e; });
    return t;
  }

  /* Weekly view: sessions (with sets) this week (Mon-Sun), streak of weeks hitting the target, totals. */
  function weekStart(d) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  function weekStats(state, now) {
    now = now || new Date();
    var wsDate = weekStart(now), ws = iso(wsDate), todayIso = iso(now), nextWs = iso(new Date(wsDate.getFullYear(), wsDate.getMonth(), wsDate.getDate() + 7));
    var days = {};
    ((state.archive && Array.isArray(state.archive.days)) ? state.archive.days : []).forEach(function (d) { if (WLD.isDate(d)) days[d] = 1; });
    sessionsWithSets(state).forEach(function (s) { days[s.date] = 1; });
    historyWithSets(state).forEach(function (h) { days[h.date] = 1; });
    var thisWeek = Object.keys(days).filter(function (d) { return d >= ws && d < nextWs && d <= todayIso; }).length;
    // weeks in a row (before this one) with at least 2 workouts
    var streak = 0, w = weekStart(now);
    for (;;) {
      w.setDate(w.getDate() - 7);
      var a = iso(w), b = iso(new Date(w.getFullYear(), w.getMonth(), w.getDate() + 7));
      var n = Object.keys(days).filter(function (d) { return d >= a && d < b; }).length;
      if (n >= 2) streak++; else break;
      if (streak > 520) break;
    }
    return { thisWeek: thisWeek, target: targetOf(state), streak: streak, total: Object.keys(days).filter(function (d) { return d <= todayIso; }).length };
  }

  /* The last 4 weeks (Monday 3 weeks ago to this Sunday), one entry per day: kind 'workout' | 'rest' (a rest day he
     chose, with why) | 'none' | 'future'. For Progress; no streaks. */
  function fourWeeks(state, now) {
    now = now || new Date();
    var ws = weekStart(now), todayIso = iso(now), days = {}, full = {}, out = [];
    // full: that day had more than the 15-minute version (897)
    sessionsWithSets(state).forEach(function (s) { days[s.date] = 1; if (!s.quick) full[s.date] = 1; }); historyWithSets(state).forEach(function (h) { days[h.date] = 1; full[h.date] = 1; });
    for (var i = 0; i < 28; i++) {
      var d = iso(new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() - 21 + i)), why = restOn(state, d);
      out.push(d > todayIso ? { date: d, kind: 'future' } : days[d] ? full[d] ? { date: d, kind: 'workout' } : { date: d, kind: 'workout', quick: true } : why ? { date: d, kind: 'rest', why: why } : { date: d, kind: 'none' });
    }
    return out;
  }

  /* Weekly sets per body area (Mon-Sun), this week and last, from logged sessions and the imported sheet. About 6+
     hard sets per area a week is a sound beginner dose (general guidance). Walk is cardio, not counted. */
  var AREA = { 'Bulgarian Split Squats': 'legs', 'Single Leg RDL': 'legs', 'Reverse Lunges': 'legs', 'Split Squats': 'legs',
    'Single Leg Glute Bridge': 'legs', 'Calf Raises': 'legs', 'Pushups': 'push', 'Dumbbell Bench Press': 'push', 'Overhead Press': 'push', 'Pike Pushups': 'push',
    'One-Arm Rows': 'pull', 'Rear Delt Flys': 'pull', 'Dumbbell Pullovers': 'pull', 'Hammer Curls': 'pull',
    'Band Pull-Aparts': 'pull', 'Band Pulldowns': 'pull', 'Band Side Steps': 'legs',
    'Plank': 'core', 'Dead Bug': 'core', 'Russian Twists': 'core' };
  var AREAS = ['legs', 'push', 'pull', 'core'], AREA_TARGET = { legs: 6, push: 6, pull: 6, core: 3 };
  function weekVolume(state, now) {
    now = now || new Date();
    var ws = weekStart(now), a = iso(ws), todayIso = iso(now), nextWs = iso(new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + 7)), b = iso(new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() - 7));
    var out = { thisWeek: {}, lastWeek: {} };
    AREAS.forEach(function (k) { out.thisWeek[k] = 0; out.lastWeek[k] = 0; });
    function add(date, ex, n) {
      var area = AREA[ex]; if (!area || !n) return;
      if (date >= a && date < nextWs && date <= todayIso) out.thisWeek[area] += n; else if (date >= b && date < a) out.lastWeek[area] += n;
    }
    state.sessions.forEach(function (s) { (s.sets || []).forEach(function (x) { if (+x.val > 0) add(s.date, x.ex, 1); }); });
    var dup = appDone(state);
    state.history.forEach(function (h) { if (!dup[h.date + '|' + h.ex]) add(h.date, h.ex, h.sets.filter(function (v) { return +v > 0; }).length); });
    return out;
  }
  /* One plain line about the week's balance, or '' when nothing is logged yet. */
  function volumeAdvice(state, now) {
    var v = weekVolume(state, now).thisWeek, total = AREAS.reduce(function (t, k) { return t + v[k]; }, 0);
    if (!total) return '';
    var behind = AREAS.filter(function (k) { return v[k] < AREA_TARGET[k]; });
    if (!behind.length) return 'Every area got enough work this week. Anything more is a bonus.';
    var k = behind.sort(function (x, y) { return v[x] / AREA_TARGET[x] - v[y] / AREA_TARGET[y]; })[0];
    var best = ORDER.map(function (d) { return { d: d, n: PROGRAM[d].items.filter(function (it) { return AREA[it.ex] === k; }).reduce(function (t, it) { return t + it.sets; }, 0) }; })
      .sort(function (x, y) { return y.n - x.n; })[0];
    return k.charAt(0).toUpperCase() + k.slice(1) + ' has ' + v[k] + ' of about ' + AREA_TARGET[k] + ' sets this week: Day ' + best.d + ' gives it the most.';
  }

  /* One sentence of coaching for the Home card. */
  function coach(state, now, opts) {
    now = now || new Date();
    var st = weekStats(state, now), dow = (now.getDay() + 6) % 7, todayIso = iso(now); // 0 = Monday
    var done = sessionsWithSets(state).filter(function (s) { return s.date <= todayIso; });
    var hist = historyWithSets(state).filter(function (h) { return h.date <= todayIso; });
    var lastSess = latestByDate(done), lastHist = latestByDate(hist);
    var lastSessDate = lastSess ? lastSess.date : null, lastHistDate = lastHist ? lastHist.date : null;
    var lastDate = lastSessDate && lastHistDate ? (lastSessDate > lastHistDate ? lastSessDate : lastHistDate) : (lastSessDate || lastHistDate);
    var gap = lastDate ? Math.round((new Date(todayIso) - new Date(lastDate)) / 864e5) : null;
    var open = openSession(state, now);
    if (open) return 'In progress: ' + open.sets.length + ' set' + (open.sets.length === 1 ? '' : 's') + ' so far. Keep going.';
    if (lastDate === iso(now)) return 'Done for today. Rest is when the muscle actually grows.';
    var restToday = restOn(state, todayIso);
    if (restToday) return sickRestCleared(state, todayIso, opts) ? 'Rest day logged. The next workout picks up where you left off.' : REST_LINES[restToday];
    var soreToday = soreOn(state, todayIso);
    if (soreToday === 'Very') return 'Very sore today: do two sets of each and keep the weights the same, or make it a rest day (“Not training today?” › Sore). Moving gently usually helps it ease.';
    if (soreToday === 'A bit') return 'A bit sore is normal: warm up well and it usually eases once you’re moving.';
    var yIso = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    if (restOn(state, yIso) === 'Sore') return 'Still sore? Do two sets of each today and keep the weights the same; moving usually eases it. If it still hurts to move, rest one more day.';
    if (restOn(state, yIso) === 'Tired') return 'Rested yesterday: today’s workout as planned, or two sets of each if you’re still tired.';
    // back after being sick (a "Sick" rest day or unwell check-in in the last week, no workout since, and today's check-in isn't unwell): go lighter once
    if (!(opts && opts.unwell)) {
      for (var sd = 1; sd <= 7; sd++) {
        var sIso = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - sd));
        if (lastDate && lastDate >= sIso) break; // trained since
        var rWhy = restOn(state, sIso);
        // a sick rest tapped from Home whose day's note was later changed to fine (451) wasn't a sick day after all
        var validSickRest = rWhy === 'Sick' && !(state.rest[sIso].fromCheckin && opts && opts.unwellOn && !opts.unwellOn(sIso));
        var unwellCheckin = !!(opts && opts.unwellOn && opts.unwellOn(sIso));
        if (validSickRest || unwellCheckin) return 'First workout after being sick: go lighter today (two sets of each, same weights) and stop if it feels wrong. Rest another day if you’re not really better.';
      }
    }
    // a week or more away (7+ days): start with two sets, not three (it used to wait for 11+ days)
    if (gap != null && gap >= 7) return 'It’s been ' + gap + ' days. Start easy today: do two sets of each, not three.';
    // the first workouts back (1-2 in the last 4 weeks): soreness is normal and drops after a couple of weeks; leave reps in reserve
    var from28 = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 28)), recent = {};
    done.forEach(function (x) { if (x.date >= from28) recent[x.date] = 1; }); hist.forEach(function (x) { if (x.date >= from28) recent[x.date] = 1; });
    var nRecent = Object.keys(recent).length;
    if (gap != null && nRecent >= 1 && nRecent <= 2 && st.thisWeek < st.target) return 'Early days back: stop each set 2–3 reps before you have to. Feeling sore after the first workouts is normal and gets much less within a couple of weeks.';
    if (st.thisWeek >= st.target) return (st.target === 2 ? 'Two' : 'Three') + ' this week. Anything more is a bonus: a stroller walk counts.';
    var left = st.target - st.thisWeek, daysLeft = 7 - dow;
    var rests = restThisWeek(state, now).length;
    if (left > daysLeft) return 'A busy week' + (rests ? ' (' + rests + ' rest day' + (rests === 1 ? '' : 's') + ' logged)' : '') + '. One good workout still counts; don’t try to catch up all at once.';
    return st.thisWeek + ' of ' + st.target + ' this week. ' + (st.streak >= 2 ? st.streak + ' good weeks in a row.' : 'About 30 minutes, any time today.');
  }

  /* Adjustable dumbbells prompt: from 6 Dec 2026 onward, while still on the 10 lb pair, ask (again a week after "Not yet"). */
  function askDumbbells(state, now) {
    now = now || new Date();
    if (state.equipment !== 'fixed10' || iso(now) < '2026-12-06') return false;
    return !state.dbAsked || (new Date(iso(now)) - new Date(state.dbAsked)) / 864e5 >= 7;
  }

  /* Home's "today" line: a workout done today, a rest day that's part of the plan (worked out yesterday, or the
     week's three are done), or the next workout. {done, text} */
  function today(state, now, opts) {
    now = now || new Date();
    var d = iso(now), y = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    var dates = {}; sessionsWithSets(state).forEach(function (s) { dates[s.date] = 1; }); historyWithSets(state).forEach(function (h) { dates[h.date] = 1; });
    var open = openSession(state, now);
    if (open) return { done: false, text: 'in progress (' + PROGRAM[open.day].title + ')' };
    if (dates[d]) return { done: true, text: 'workout done' };
    var rd = restOn(state, d);
    if (rd) return { done: true, text: sickRestCleared(state, d, opts) ? 'rest day' : 'rest day (' + rd.toLowerCase() + ')' };
    var st = weekStats(state, now);
    if (st.thisWeek >= st.target) return { done: true, text: st.target + ' this week, rest or a walk' };
    if (dates[y]) return { done: true, text: 'rest day (worked out yesterday)' };
    var txt = PROGRAM[nextDay(state, now)].title + ' (about 30 min)';
    // Friday to Sunday: name an area that's behind for the week (if anything was logged this week)
    if ((now.getDay() + 6) % 7 >= 4) {
      var v = weekVolume(state, now).thisWeek, tot = AREAS.reduce(function (t, k) { return t + v[k]; }, 0);
      var behind = AREAS.filter(function (k) { return v[k] < AREA_TARGET[k]; }).sort(function (x, y) { return v[x] / AREA_TARGET[x] - v[y] / AREA_TARGET[y]; });
      if (tot && behind.length) txt += ', light on ' + behind[0] + ' this week';
    }
    return { done: false, text: txt };
  }

  /* Import the Google Sheet "Log" tab saved as CSV (File > Download > CSV): Date, Day, Exercise, Set 1-4, Weight, ... */
  function parseCsv(text) {
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  var RENAME = { 'Treadmill Walk': 'Walk' };
  function importSheetCsv(state, text) {
    var rows = parseCsv(String(text || ''));
    if (!rows.length || !/date/i.test(rows[0][0] || '') || !/exercise/i.test(rows[0][2] || '')) throw new Error('That doesn’t look like the workout sheet’s Log (Date, Day, Exercise, Set 1...).');
    var seen = {}, added = 0;
    state.history.forEach(function (h) { seen[h.date + '|' + h.ex] = 1; });
    rows.slice(1).forEach(function (r) {
      var date = (r[0] || '').trim(), ex = (r[2] || '').trim();
      if (!WLD.isDate(date) || !ex || ex === 'Rest') return;
      var sets = r.slice(3, 7).map(function (v) { return String(v).trim(); }).filter(function (v) { return v !== '' && +v > 0; }).map(Number);
      if (!sets.length) return;
      var name = RENAME[ex] || ex;
      var w = parseFloat(String(r[7] || '').replace(/[^\d.]/g, ''));
      if (name === 'Walk') { w = null; sets = [sets.reduce(function (a, b) { return a + b; }, 0)]; } // minutes; the sheet kept speed in Weight
      var key = date + '|' + name; if (seen[key]) return; seen[key] = 1;
      state.history.push({ date: date, ex: name, sets: sets, w: isNaN(w) ? null : w, from: 'sheet' });
      added++;
    });
    state.history.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return added;
  }

  /* General adult age-group benchmarks for every exercise (general fitness reference only, never medical advice).
     Pushups use ACSM/CSEP adult endurance norms; Walk uses WHO/CSEP activity guidance; other exercises are realistic
     general-adult single-set estimates scaled for bodyweight / light (~10 lb) dumbbells. */
  function normBrackets(vals, unit, source) {
    var out = {}, bs = ['20–29', '30–39', '40–49', '50–59', '60+'];
    bs.forEach(function (b, i) { out[b] = { avg: vals[i][0], low: vals[i][1], high: vals[i][2], good: vals[i][3], unit: unit, source: source }; });
    return out;
  }
  var AGE_NORMS = {
    'Pushups': normBrackets([[23, 17, 29, 35], [19, 13, 24, 30], [15, 11, 20, 25], [13, 9, 17, 22], [11, 8, 14, 18]], 'reps', 'ACSM/CSEP general adult reference'),
    'Plank': normBrackets([[60, 45, 90, 90], [55, 45, 75, 85], [50, 40, 65, 75], [40, 35, 55, 65], [35, 30, 45, 55]], 'sec', 'rough guide only (there are no published age norms for planks)'),
    'Walk': normBrackets([[25, 20, 30, 30], [25, 20, 30, 30], [25, 20, 30, 30], [25, 20, 30, 30], [25, 20, 30, 30]], 'min', 'WHO/CSEP ~150 min/week activity guide'),
    'Bulgarian Split Squats': normBrackets([[12, 8, 15, 18], [10, 7, 14, 16], [9, 6, 12, 15], [8, 5, 11, 13], [7, 5, 10, 12]], 'reps', 'general adult estimate (per leg, bodyweight/light DB)'),
    'One-Arm Rows': normBrackets([[16, 12, 20, 24], [15, 11, 19, 22], [13, 10, 17, 20], [12, 9, 15, 18], [10, 8, 14, 16]], 'reps', 'general adult estimate (per side, light DB)'),
    'Overhead Press': normBrackets([[15, 11, 19, 22], [14, 10, 18, 20], [12, 9, 16, 18], [10, 8, 14, 16], [9, 7, 12, 15]], 'reps', 'general adult estimate (light DBs)'),
    'Single Leg RDL': normBrackets([[12, 8, 15, 18], [11, 8, 14, 16], [10, 7, 13, 15], [9, 6, 12, 14], [8, 5, 10, 12]], 'reps', 'general adult estimate (per leg, bodyweight/light DB)'),
    'Pike Pushups': normBrackets([[10, 6, 14, 18], [9, 5, 12, 15], [7, 4, 10, 13], [6, 4, 9, 11], [5, 3, 8, 10]], 'reps', 'general adult estimate (bodyweight)'),
    'Rear Delt Flys': normBrackets([[16, 12, 20, 25], [15, 11, 19, 23], [13, 10, 17, 21], [12, 9, 15, 19], [10, 8, 14, 17]], 'reps', 'general adult estimate (light DBs)'),
    'Reverse Lunges': normBrackets([[15, 11, 19, 22], [14, 10, 18, 20], [12, 9, 16, 18], [11, 8, 14, 16], [9, 7, 12, 15]], 'reps', 'general adult estimate (per leg, bodyweight/light DB)'),
    'Dead Bug': normBrackets([[12, 9, 15, 18], [11, 8, 14, 16], [10, 7, 13, 15], [9, 6, 12, 14], [8, 6, 10, 12]], 'reps', 'general adult estimate (per side, slow controlled reps)'),
    'Split Squats': normBrackets([[15, 11, 19, 22], [14, 10, 18, 20], [12, 9, 16, 18], [11, 8, 14, 16], [9, 7, 12, 15]], 'reps', 'general adult estimate (per leg, bodyweight/light DB)'),
    'Dumbbell Pullovers': normBrackets([[18, 14, 22, 25], [16, 12, 20, 24], [15, 11, 18, 22], [13, 10, 16, 20], [11, 8, 15, 18]], 'reps', 'general adult estimate (light DB)'),
    'Hammer Curls': normBrackets([[16, 12, 20, 24], [15, 11, 19, 22], [13, 10, 17, 20], [12, 9, 15, 18], [10, 8, 14, 16]], 'reps', 'general adult estimate (light DBs)'),
    'Single Leg Glute Bridge': normBrackets([[15, 11, 19, 22], [14, 10, 18, 20], [12, 9, 16, 18], [11, 8, 14, 16], [9, 7, 12, 15]], 'reps', 'general adult estimate (per leg, bodyweight)'),
    'Calf Raises': normBrackets([[25, 18, 30, 35], [22, 16, 28, 32], [20, 15, 25, 30], [18, 13, 22, 27], [15, 11, 20, 24]], 'reps', 'general adult estimate (standing)'),
    'Russian Twists': normBrackets([[28, 20, 36, 42], [24, 18, 32, 38], [22, 16, 28, 34], [18, 14, 24, 30], [16, 12, 20, 26]], 'reps', 'general adult estimate (total twists)')
  };
  function cleanAge(age) {
    if (age == null || age === '') return null;
    var a = Math.floor(+age);
    return isFinite(a) && a >= 18 && a <= 90 ? a : null;
  }
  function ageBracket(age) {
    var a = cleanAge(age); if (a == null) return null;
    if (a < 30) return '20–29';
    if (a < 40) return '30–39';
    if (a < 50) return '40–49';
    if (a < 60) return '50–59';
    return '60+';
  }
  function benchmark(exName, age) {
    var e = EX[exName];
    if (!e) return null;
    var unit = e.track === 'sec' ? 'sec' : e.track === 'min' ? 'min' : 'reps';
    var br = ageBracket(age);
    if (br && AGE_NORMS[exName] && AGE_NORMS[exName][br]) {
      var n = AGE_NORMS[exName][br];
      return { kind: 'age', bracket: br, avg: n.avg, low: n.low, high: n.high, good: n.good, unit: n.unit, source: n.source };
    }
    if (e.range) return { kind: 'target', avg: e.range[1], low: e.range[0], high: e.range[1], unit: unit, source: 'Program set target' };
    return null;
  }

  /* Last N Monday-to-Sunday weeks (oldest first): [{start, end, label, workouts, sets}]. */
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function weeklyTrend(state, now, weeks) {
    now = now || new Date();
    weeks = weeks || 8;
    var ws = weekStart(now), todayIso = iso(now), dup = appDone(state);
    var daySet = {}, setsByDay = {};
    sessionsWithSets(state).forEach(function (s) {
      if (s.date > todayIso) return;
      daySet[s.date] = 1;
      setsByDay[s.date] = (setsByDay[s.date] || 0) + s.sets.filter(function (x) { return +x.val > 0; }).length;
    });
    historyWithSets(state).forEach(function (h) {
      if (h.date > todayIso) return;
      daySet[h.date] = 1;
      if (!dup[h.date + '|' + h.ex]) setsByDay[h.date] = (setsByDay[h.date] || 0) + h.sets.filter(function (v) { return +v > 0; }).length;
    });
    var out = [];
    for (var w = weeks - 1; w >= 0; w--) {
      var d0 = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() - 7 * w);
      var d1 = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + 7);
      var a = iso(d0), b = iso(d1), workouts = 0, sets = 0;
      Object.keys(daySet).forEach(function (k) { if (k >= a && k < b) workouts++; });
      Object.keys(setsByDay).forEach(function (k) { if (k >= a && k < b) sets += setsByDay[k]; });
      out.push({ start: a, end: iso(new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + 6)), label: MONTHS[d0.getMonth()] + ' ' + d0.getDate(), workouts: workouts, sets: sets });
    }
    return out;
  }

  /* Chronological points for an exercise progress chart: [{date, sets, w, bestVal, totalReps, volume, mod?}].
     Optional mod filters to one exact variation ('' = standard). */
  function exerciseSeries(state, name, mod) {
    var filter = typeof mod === 'string';
    return performances(state, name).filter(function (p) {
      return !filter || cleanMod(p.mod) === mod;
    }).map(function (p) {
      var bestVal = Math.max.apply(null, p.sets.map(Number));
      var totalReps = p.sets.reduce(function (a, b) { return a + +b; }, 0);
      var w = p.w > 0 ? +p.w : null;
      var pt = { date: p.date, sets: p.sets, w: w, bestVal: bestVal, totalReps: totalReps, volume: Math.round(totalReps * (w || 1) * 10) / 10 };
      var pm = cleanMod(p.mod);
      if (pm) pt.mod = pm;
      return pt;
    });
  }

  function validate(s) {
    if (!s || typeof s !== 'object' || !Array.isArray(s.sessions)) return null;
    var d = defaults(), isDate = WLD.isDate;
    d.equipment = s.equipment === 'adjustable' ? 'adjustable' : 'fixed10';
    if (s.bench === false) d.bench = false;
    if (s.benchPress === true) d.benchPress = true;
    if (isDate(s.benchAsked)) d.benchAsked = s.benchAsked;
    if (s.swapSince && typeof s.swapSince === 'object') ['press'].concat(BAND_SWAPS.map(function (b) { return b.id; })).forEach(function (id) { if (isDate(s.swapSince[id])) { if (!d.swapSince) d.swapSince = {}; d.swapSince[id] = s.swapSince[id]; } });
    if (s.bands === false || BAND_KINDS.indexOf(s.bands) >= 0) d.bands = s.bands; // 908
    if (s.bandMoves && typeof s.bandMoves === 'object') BAND_SWAPS.forEach(function (b) { if (typeof s.bandMoves[b.id] === 'boolean') setBand(d, b.id, s.bandMoves[b.id]); });
    if (s.weightStep === 2.5 || s.weightStep === 5) d.weightStep = s.weightStep;
    if (s.unit === 'kg') d.unit = 'kg';
    if (KG_STEPS.indexOf(s.weightStepKg) >= 0) d.weightStepKg = s.weightStepKg;
    if (isDate(s.dbAsked)) d.dbAsked = s.dbAsked;
    if (s.target === 2) d.target = 2;
    if (isDate(s.quickDay)) d.quickDay = s.quickDay; // 892
    if (isDate(s.twoAsked)) d.twoAsked = s.twoAsked;
    if (typeof s.age === 'number') { var ag = cleanAge(s.age); if (ag != null) d.age = ag; }
    Object.keys(s.weights || {}).forEach(function (k) { var w = cleanWeight(s.weights[k]); if (EX[k] && typeof s.weights[k] === 'number' && w != null) d.weights[k] = w; });
    Object.keys(s.next || {}).forEach(function (k) { if (EX[k] && typeof s.next[k] === 'string') d.next[k] = s.next[k]; });
    if (s.rest && typeof s.rest === 'object') Object.keys(s.rest).sort().slice(-200).forEach(function (k) {
      var r = s.rest[k]; if (isDate(k) && r && REST_REASONS.indexOf(r.why) >= 0 && typeof r.at === 'string' && !isNaN(Date.parse(r.at))) {
        if (!d.rest) d.rest = {};
        var rec = { why: r.why, at: r.at };
        if (r.why === 'Sick' && r.fromCheckin === true) rec.fromCheckin = true;
        d.rest[k] = rec;
      }
    });
    if (s.sore && typeof s.sore === 'object') Object.keys(s.sore).sort().slice(-120).forEach(function (k) {
      var x = s.sore[k]; if (isDate(k) && x && SORE_LEVELS.indexOf(x.level) >= 0 && typeof x.at === 'string' && !isNaN(Date.parse(x.at))) { if (!d.sore) d.sore = {}; d.sore[k] = { level: x.level, at: x.at }; }
    });
    if (Array.isArray(s.restRemoved)) {
      var rr = s.restRemoved.filter(function (r) { return r && isDate(r.date) && typeof r.at === 'string' && !isNaN(Date.parse(r.at)); }).slice(-60).map(function (r) { return { date: r.date, at: r.at }; });
      if (rr.length) d.restRemoved = rr;
    }
    s.sessions.forEach(function (x) {
      if (!x || !isDate(x.date) || !PROGRAM[x.day] || !Array.isArray(x.sets)) return;
      var ses = { id: String(x.id || newId()), date: x.date, day: x.day, start: String(x.start || ''), end: x.end ? String(x.end) : null,
        sets: x.sets.filter(function (t) { return t && EX[t.ex] && typeof t.val === 'number' && isFinite(t.val) && t.val > 0; }).map(function (t) {
          var o = { i: +t.i || 0, ex: t.ex, n: +t.n || 1, val: t.val, w: typeof t.w === 'number' ? cleanWeight(t.w) : null, at: String(t.at || '') };
          if (typeof t.mod === 'string') o.mod = cleanMod(t.mod);
          if (typeof t.edited === 'string' && !isNaN(Date.parse(t.edited))) o.edited = t.edited;
          return o;
        }) };
      var rm = (Array.isArray(x.removed) ? x.removed : []).filter(function (r) { return r && typeof r.at === 'string' && !isNaN(Date.parse(r.at)); })
        .slice(-50).map(function (r) { return { at: r.at, i: +r.i || 0 }; });
      if (!ses.end && typeof x.ended === 'string' && !isNaN(Date.parse(x.ended))) ses.ended = x.ended; // 903
      if (rm.length) ses.removed = rm; // as the app keeps it: only when a set was taken back (a restore comes back unchanged)
      if (x.quick === true) ses.quick = true; // 892: the 15-minute version
      d.sessions.push(ses);
    });
    (Array.isArray(s.history) ? s.history : []).forEach(function (h) {
      if (h && isDate(h.date) && typeof h.ex === 'string' && Array.isArray(h.sets)) {
        var sets = h.sets.filter(function (v) { return typeof v === 'number' && isFinite(v) && v > 0; });
        if (sets.length) d.history.push({ date: h.date, ex: h.ex.slice(0, 60), sets: sets, w: typeof h.w === 'number' ? cleanWeight(h.w) : null, from: 'sheet' });
      }
    });
    if (s.archive && typeof s.archive === 'object') {
      var aDaysMap = {};
      (Array.isArray(s.archive.days) ? s.archive.days : []).slice(-4000).forEach(function (dt) { if (isDate(dt)) aDaysMap[dt] = 1; });
      var aDays = Object.keys(aDaysMap).sort();
      var aBests = {}, aMods = {};
      var okBest = function (b) {
        if (!(b && typeof b === 'object' && typeof b.val === 'number' && isFinite(b.val) && b.val > 0 && isDate(b.date))) return null;
        var ab = { val: b.val, w: typeof b.w === 'number' && b.w > 0 ? cleanWeight(b.w) : null, date: b.date };
        var bm = cleanMod(b.mod);
        if (bm) ab.mod = bm;
        return ab;
      };
      var eachEx = function (o, fn) { if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { if (Object.prototype.hasOwnProperty.call(EX, k)) fn(k, o[k]); }); };
      eachEx(s.archive.bests, function (k, b) { b = okBest(b); if (b) aBests[k] = b; });
      eachEx(s.archive.modBests, function (k, by) {
        if (!by || typeof by !== 'object') return;
        Object.keys(by).slice(0, 12).forEach(function (m) {
          var b = okBest(by[m]); if (!b) return;
          if (!aMods[k]) aMods[k] = {};
          aMods[k][cleanMod(b.mod)] = b;
        });
      });
      if (aDays.length || Object.keys(aBests).length) d.archive = { days: aDays, bests: aBests };
      if (d.archive && Object.keys(aMods).length) d.archive.modBests = aMods;
    }
    return d;
  }

  var api = { items: items, offerQuick: offerQuick, isQuick: isQuick, setQuick: setQuick, adviceKinds: adviceKinds, lastDoneAt: lastDoneAt, fourWeeks: fourWeeks, SORE_LEVELS: SORE_LEVELS, askSore: askSore, setSore: setSore, soreOn: soreOn, targetOf: targetOf, offerTwo: offerTwo, REST_REASONS: REST_REASONS, restOn: restOn, logRest: logRest, clearRest: clearRest, restThisWeek: restThisWeek, askDumbbells: askDumbbells, today: today, EX: EX, PROGRAM: PROGRAM, ORDER: ORDER, WEEK_TARGET: WEEK_TARGET, ARCHIVE_DAYS: ARCHIVE_DAYS, defaults: defaults, nextDay: nextDay, openSession: openSession, activeTime: activeTime, finishedToday: finishedToday, reopen: reopen, editSet: editSet,
    editPastSet: editPastSet, recentFinished: recentFinished, allDays: allDays, startSession: startSession, endSession: endSession, compact: compact, restInfo: restInfo, stampAt: stampAt, suggest: suggest, progressOf: progressOf, leftOpen: leftOpen, closeAsIs: closeAsIs, closeLeft: closeLeft, fillRest: fillRest, unfill: unfill, logSet: logSet, undoSet: undoSet, performances: performances, variations: variations,
    last: last, bestSet: bestSet, ready: ready, hardSteps: hardSteps, hardLevel: hardLevel, nextHard: nextHard, setHard: setHard, doingText: doingText, doingLabel: doingLabel, switched: switched, lastSame: lastSame, modThen: modThen, untagged: untagged, tagPast: tagPast, hasBench: hasBench, BAND_SWAPS: BAND_SWAPS, bandKind: bandKind, bandSwaps: bandSwaps, bandOn: bandOn, setBand: setBand, changeMoves: changeMoves, askBands: askBands, stepsText: stepsText, stdText: stdText, pressOn: pressOn, offerPress: offerPress, byPlates: byPlates, plateLoad: plateLoad, platesText: platesText, PLATE_LOADS: PLATE_LOADS, cueFor: cueFor, stepLabel: stepLabel, BENCH_CUES: BENCH_CUES, KG_STEPS: KG_STEPS, stepFor: stepFor, LB_PER_KG: LB_PER_KG, wUnit: wUnit, showW: showW, toLb: toLb, wText: wText, stepKg: stepKg, nextWeight: nextWeight, lighterWeight: lighterWeight, advice: advice, weekStats: weekStats, weekVolume: weekVolume, volumeAdvice: volumeAdvice, AREA: AREA, AREAS: AREAS, coach: coach, parseCsv: parseCsv, importSheetCsv: importSheetCsv,
    AGE_NORMS: AGE_NORMS, cleanAge: cleanAge, ageBracket: ageBracket, benchmark: benchmark, weeklyTrend: weeklyTrend, exerciseSeries: exerciseSeries,
    validate: validate, iso: iso };
  root.WorkoutCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);

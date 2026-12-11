/* "About you" logic, no DOM: what he tells the app about how things went, so guidance can fit him instead of being
   generic. Three kinds, all optional and one tap each:
   - after: a few quick questions at the end of something he did (a calm practice, a workout, a prayer, a parenting tip);
   - checkin: a 20-second daily check-in (sleep, night wakes, energy, mood, the day with her, one line);
   - notfit: "Not for me?" on any advice or practice, with reasons and an optional note.
   Plus the weekly plan Claude writes on his PC from all of it (plan).
   Storage 'wl.me.v1': { feedback:[{id, at, part, about, kind, a:{k: label | [labels]}, note}], checkins:{date: {at, k: label, note}},
                         plan: {at, week, headline, parts:{part: {focus, why, prefer?}}, check?} | null, skipped:{date:1} }
   Only on the phone and (with the PC link) in Google Drive "Wellness (private)/wellness-progress" (WELLNESS_PROGRESS): never in the repo. */
(function (root) {
  'use strict';
  var WLD = root.WLDates || require('../../lib/dates.js');

  var Q = {
    calm: [
      { k: 'helped', q: 'Did it help?', opts: ['Not really', 'A bit', 'A lot'] },
      { k: 'block', q: 'Anything get in the way?', multi: true, opts: ['Interrupted', 'Mind racing', 'Too tired', 'Voice or pace', 'Too long', 'Nothing'] }
    ],
    workout: [
      { k: 'hard', q: 'How hard was it?', opts: ['Easy', 'Just right', 'Hard', 'Too hard'] },
      { k: 'pain', q: 'Any pain?', opts: ['None', 'A little', 'Yes, I stopped'] },
      { k: 'energy', q: 'Energy going in?', opts: ['Low', 'OK', 'High'] }
    ],
    faith: [
      { k: 'felt', q: 'How was it?', opts: ['Hard to focus', 'Peaceful', 'Felt close to God', 'Moved'] },
      { k: 'stood', q: 'What stood out?', multi: true, opts: ['The Scripture', 'The prayer', 'The quiet', 'The reflection', 'Nothing much'] }
    ],
    coach: [
      { k: 'tried', q: 'Did you try it with her?', opts: ['It worked', 'Sort of', 'Didn’t work', 'Not yet'] }
    ],
    tagalog: [
      { k: 'level', q: 'That was', opts: ['Too easy', 'About right', 'Too hard'] }
    ]
  };

  var CHECKIN = [
    { k: 'sleep', q: 'Sleep last night', opts: ['Under 4 h', '4–5 h', '5–6 h', '6–7 h', '7 h+'] },
    { k: 'wakes', q: 'Up in the night', opts: ['0', '1', '2', '3+'] },
    { k: 'energy', q: 'Energy', opts: ['Low', 'OK', 'Good'] },
    { k: 'mood', q: 'Mood', opts: ['Low', 'OK', 'Good'] },
    { k: 'day', q: 'Yesterday with her', opts: ['Hard', 'Mixed', 'Good'] }
  ];

  var REASONS = ['Too generic', 'Doesn’t fit my situation', 'Too long', 'Too easy', 'Too hard', 'I know this already', 'Other'];
  var PARTS = ['calm', 'workout', 'faith', 'coach', 'tagalog', 'todo', 'home'];

  function defaults() { return { feedback: [], checkins: {}, plan: null, skipped: {} }; }
  var iso = WLD.iso;
  function cut(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) : s; }
  function questions(part) { return Q[part] || []; }
  function qFor(list, k) { return list.filter(function (q) { return q.k === k; })[0]; }

  function find(state, id) { return state.feedback.filter(function (f) { return f.id === id; })[0]; }

  /* One tap on an "after" question. A multi question toggles the option ("Nothing" clears the others and the
     others clear "Nothing"); a single one replaces it (tapping the chosen one again clears it). Returns the entry. */
  /* now: when it counts for (the "log for an earlier day" day); real: the real time of the tap (default now), which
     goes in `edited` so the PC keeps the newest change even when an earlier day is being logged. */
  function answer(state, part, about, k, v, now, real) {
    var q = qFor(questions(part), k);
    if (!q || q.opts.indexOf(v) < 0 || !about) return null;
    now = now || new Date();
    var id = part + '/after/' + cut(about, 80), f = find(state, id);
    if (!f) { f = { id: id, at: now.toISOString(), part: part, about: cut(about, 80), kind: 'after', a: {} }; state.feedback.push(f); }
    if (q.multi) {
      var cur = Array.isArray(f.a[k]) ? f.a[k] : [], none = q.opts[q.opts.length - 1];
      if (cur.indexOf(v) >= 0) cur = cur.filter(function (x) { return x !== v; });
      else if (v === none) cur = [v];
      else cur = cur.filter(function (x) { return x !== none; }).concat(v);
      if (cur.length) f.a[k] = cur; else delete f.a[k];
    } else if (f.a[k] === v) delete f.a[k];
    else f.a[k] = v;
    f.edited = (real || now).toISOString();
    trim(state);
    return f;
  }
  /* His own words with the quick questions ("the bubbles are too limiting"): saved as the entry's note (to 600
     characters), sent with the activity log like a "Not for me" note. Clearing it removes the note. */
  function afterNote(state, part, about, text, now, real) {
    if (!questions(part).length || !about) return null;
    now = now || new Date();
    var note = cut(String(text == null ? '' : text).replace(/\s+/g, ' ').trim(), 600);
    var id = part + '/after/' + cut(about, 80), f = find(state, id);
    if (!f && !note) return null;
    if (!f) { f = { id: id, at: now.toISOString(), part: part, about: cut(about, 80), kind: 'after', a: {} }; state.feedback.push(f); }
    if (note) f.note = note; else delete f.note;
    f.edited = (real || now).toISOString();
    trim(state);
    return f;
  }
  function afterNoteByPrefix(state, part, prefix, opts) {
    if (!state || !Array.isArray(state.feedback) || !prefix) return '';
    var pfx = String(prefix), pfxAt = pfx + '@', beforeDay = opts && opts.beforeDay;
    var hits = state.feedback.filter(function (f) {
      if (!f || f.kind !== 'after' || f.part !== part || !f.note) return false;
      var ab = String(f.about || '');
      if (ab !== pfx && ab.indexOf(pfxAt) !== 0) return false;
      if (beforeDay) {
        var t = Date.parse(f.at);
        if (!isNaN(t) && iso(new Date(t)) > beforeDay) return false;
      }
      return true;
    });
    if (!hits.length) return '';
    hits.sort(function (a, b) { return (Date.parse(b.edited || b.at) || 0) - (Date.parse(a.edited || a.at) || 0); });
    return hits[0].note || '';
  }
  function afterNoteOf(state, part, about, opts) {
    if (opts && opts.prefix) return afterNoteByPrefix(state, part, about, opts);
    var f = find(state, part + '/after/' + cut(about, 80));
    return (f && f.note) || '';
  }
  function answers(state, part, about) { var f = find(state, part + '/after/' + cut(about, 80)); return f ? f.a : {}; }

  /* "Not for me": what it was about (part + about + the text he saw), why (reasons from REASONS), an optional note. */
  function notFit(state, part, about, shown, reasons, note, now) {
    if (PARTS.indexOf(part) < 0 || !about) return null;
    now = now || new Date();
    var rs = (reasons || []).filter(function (r) { return REASONS.indexOf(r) >= 0; });
    var f = { id: part + '/notfit/' + cut(about, 80) + '/' + now.getTime(), at: now.toISOString(), part: part, about: cut(about, 80), kind: 'notfit',
      a: { reasons: rs }, shown: cut(shown, 300), note: cut(note, 600) };
    state.feedback.push(f); trim(state);
    return f;
  }
  function flagged(state, part, about, sinceMs, nowMs) {
    return state.feedback.some(function (f) {
      if (!f || f.kind !== 'notfit' || f.part !== part || f.about !== about) return false;
      if (sinceMs == null && nowMs == null) return true;
      return inRange(f, sinceMs, nowMs);
    });
  }

  /* What he marked "Not for me" and is still hidden (guide lines only for their 14 days), newest first, one per item;
     unFit brings one back (removes its marks, so plans and suggestions count it again). */
  function hiddenList(state, nowMs) {
    nowMs = nowMs == null ? Date.now() : nowMs;
    var seen = {}, out = [];
    for (var i = state.feedback.length - 1; i >= 0; i--) {
      var f = state.feedback[i];
      if (!f || f.kind !== 'notfit') continue;
      var k = f.part + '|' + f.about;
      if (seen[k]) continue;
      seen[k] = 1;
      if (/^guide:/.test(f.about) && !inRange(f, nowMs - 14 * 864e5, null)) continue;
      if (f.part === 'workout' && /^coach:/.test(f.about)) continue; // the old per-day key (before 27 Nov) hides nothing now
      out.push({ part: f.part, about: f.about, shown: f.shown || '', at: f.at });
    }
    return out;
  }
  function unFit(state, part, about, now) {
    var n = state.feedback.length, at = (now || new Date()).toISOString(), gone = [];
    state.feedback = state.feedback.filter(function (f) {
      var hit = f && f.kind === 'notfit' && f.part === part && f.about === about;
      if (hit && typeof f.id === 'string') gone.push({ id: f.id, part: f.part, at: at });
      return !hit;
    });
    // the PC link already has these marks: they go again as removed (fb/<id>/x), so plans stop counting them
    if (gone.length) state.unfitted = (Array.isArray(state.unfitted) ? state.unfitted : []).concat(gone).slice(-100);
    return n - state.feedback.length;
  }

  /* At most 600 answers: the oldest quick answers go first; "Not for me" marks are kept (they're few, and dropping
     one would quietly bring back something he hid). */
  function trim(state) {
    var over = state.feedback.length - 600;
    if (over <= 0) return;
    state.feedback = state.feedback.filter(function (f) { if (over > 0 && !(f && f.kind === 'notfit')) { over--; return false; } return true; });
    if (state.feedback.length > 600) state.feedback = state.feedback.slice(-600);
  }

  function trimCheckins(state) {
    var days = Object.keys(state.checkins).sort();
    while (days.length > 120) delete state.checkins[days.shift()];
  }
  function hasCheckin(c) { return !!c && (!!c.note || !!c.stillUnwell || CHECKIN.some(function (q) { return c[q.k] != null; })); }

  /* Daily check-in, one tap per question (tap again to clear). */
  function checkin(state, day, k, v, now) {
    var q = qFor(CHECKIN, k);
    if (!q || q.opts.indexOf(v) < 0 || !WLD.isDate(day)) return null;
    now = now || new Date();
    var c = state.checkins[day] || (state.checkins[day] = { at: now.toISOString() });
    if (c[k] === v) delete c[k]; else c[k] = v;
    c.edited = now.toISOString();
    if (!hasCheckin(c)) delete state.checkins[day];
    trimCheckins(state);
    return c;
  }
  function checkinNote(state, day, text, now) {
    if (!WLD.isDate(day)) return null;
    now = now || new Date();
    var note = cut(String(text || '').trim(), 600);
    var c = state.checkins[day];
    if (!note && !c) return null;
    c = c || (state.checkins[day] = { at: now.toISOString() });
    if (note) c.note = note; else delete c.note;
    c.edited = now.toISOString();
    if (!hasCheckin(c)) delete state.checkins[day];
    trimCheckins(state);
    return c;
  }
  /* Follow-up on the next 2 days after an unwell day: "Still unwell?" ('Yes' | 'Better now'; tap again clears). */
  function setStillUnwell(state, day, val, now) {
    if (!WLD.isDate(day)) return null;
    if (val !== 'Yes' && val !== 'Better now' && val !== '' && val != null) return null;
    now = now || new Date();
    var c = state.checkins[day];
    if ((!val || (c && c.stillUnwell === val)) && !c) return null;
    c = c || (state.checkins[day] = { at: now.toISOString() });
    if (!val || c.stillUnwell === val) delete c.stillUnwell; else c.stillUnwell = val;
    c.edited = now.toISOString();
    if (!hasCheckin(c)) delete state.checkins[day];
    trimCheckins(state);
    return c;
  }
  function checkinDone(c) { return !!c && CHECKIN.every(function (q) { return c[q.k] != null; }); }

  /* Today's check-in, and whether it's a rough day (little sleep or a broken night). */
  /* A check-in note that says he (or the family) is unwell: "we're all sick", "my throat hurts", "a cold", "fever".
     Whole words; not "sick of", "cold outside" or "ill" inside other words. Teething is not him unwell (see guidance). */
  var UNWELL = /\b(sick|ill|unwell|fever|feverish|flu|cough|coughing|throat|hoarse|vomit|vomited|vomiting|throwing up|threw up|puked|puking|diarrh(o)?ea|stomach bug|congested|runny nose|sniffles|covid|rsv|croup|ear infection|under the weather|a temperature)\b|\b(a|the|my|her|his|got|caught|have|has) cold\b/i;
  /* A strip rule that leaves the words alone when they follow one of these (473): "felt ill just after dinner" is ill,
     "got a cold day 3" is a cold. */
  var FEEL = /\b(felt|feel|feels|feeling|fell|been|am|very|quite|bit|kinda|seriously)\s*$/i; // not so/still/got/is: those come before "I'll" far more often
  var CAUGHT = /\b(got|caught|have|has|having|getting|fighting|another)\s*$/i;
  function keepAfter(re) { return function (m) { var at = arguments[arguments.length - 2], src = arguments[arguments.length - 1]; return re.test(src.slice(Math.max(0, at - 30), at)) ? m : ''; }; }
  function noteUnwell(text) {
    var t = String(text || '');
    if (!UNWELL.test(t)) return false;
    var rest = t.replace(/\bsick (of|and tired)\b/ig, '').replace(/\bthrew up (her|his|my|their|our) hands\b/ig, '')
      // vaccines and negative tests aren't being sick: "got our covid boosters", "her RSV shot", "flu jab", "covid test came back negative"
      .replace(/\b(covid|rsv|flu)(-19)?\s+(shot|shots|jab|jabs|vaccine|vaccines|booster|boosters|vaccination)\b/ig, '')
      .replace(/\b(covid|rsv|flu)(-19)?\s+tests?\s+(came back\s+|was\s+|were\s+|is\s+)?negative\b/ig, '').replace(/\bnegative for (covid|rsv|flu)\b/ig, '')
      // words that only look like it (468): "ill-fitting", "ill be there" (I'll), "a cold drink / day / shower", "fever pitch",
      // "flu season", someone outside the family ("a sick friend", "sick coworker")
      .replace(/\bill-[a-z]+/ig, '').replace(/\bill (be|go|do|try|get|call|see|take|make|let|just|text|send|check)\b/ig, keepAfter(FEEL))
      .replace(/\b(a|the|my|her|his|got|caught|have|has) cold (drinks?|beers?|ones?|snap|front|weather|showers?|plunge|water|glass|brew|coffee|pizza|wind|call|feet|hands|room|house|car)\b/ig, '')
      .replace(/\b(a|the|my|her|his) cold (days?|nights?|mornings?|evenings?|spell|start)\b/ig, keepAfter(CAUGHT))
      .replace(/\bfever pitch\b/ig, '').replace(/\bflu season (is|starts|coming|shots?|jabs?|vaccines?|again|already)\b/ig, '').replace(/\b(for|before|ahead of) flu season\b/ig, '')
      .replace(/\b(a|my|our|his|her) sick (friend|friends|neighbou?rs?|coworkers?|co-workers?|colleagues?|patients?)\b/ig, '')
      .replace(/\ba temperature of\b/ig, '').replace(/\bno (fever|cough|temperature)\b/ig, '').replace(/\b(not|isn['’]?t|aren['’]?t|no longer) (sick|ill|unwell)\b/ig, '');
    return UNWELL.test(rest);
  }
  function dayUnwell(c) {
    if (!c) return false;
    if (c.stillUnwell === 'Yes') return true;
    return !!(c.note && noteUnwell(c.note));
  }
  function unwell(state, now) { return dayUnwell(state.checkins[iso(now || new Date())]); }
  function unwellOn(state, day) { return dayUnwell(state.checkins[day]); }
  /* Which day of feeling unwell today is (462): 0 when today isn't, 1 on the first day, 2 after "Still unwell? Yes" the
     next day, and so on. A day with no check-in between two unwell days counts (he just didn't open the app). */
  function sickDayNo(state, now) {
    var t = iso(now || new Date());
    if (!dayUnwell(state.checkins[t])) return 0;
    var n = 1;
    for (var i = 1; i < 30; i++) {
      var c = state.checkins[WLD.addDays(t, -i)];
      if (dayUnwell(c)) { n++; continue; }
      if (!hasCheckin(c) && dayUnwell(state.checkins[WLD.addDays(t, -i - 1)])) { n++; continue; }
      break;
    }
    return n;
  }
  /* How many of the last n days (today included) were sick days: for Home's Sunday "Your week" (466). */
  function sickDaysIn(state, now, n) {
    var t = iso(now || new Date()), k = 0;
    for (var i = 0; i < (n || 7); i++) if (dayUnwell(state.checkins[WLD.addDays(t, -i)])) k++;
    return k;
  }
  /* Ask "Still unwell?" (Yes / Better now) for the next 2 calendar days after an unwell day, unless he already tapped "Better now" yesterday. */
  function askStillUnwell(state, now) {
    var t = iso(now || new Date()), c1 = state.checkins[WLD.addDays(t, -1)], c2 = state.checkins[WLD.addDays(t, -2)];
    if (dayUnwell(c1)) return true;
    if (c1 && c1.stillUnwell === 'Better now') return false;
    return dayUnwell(c2);
  }
  function rough(state, now) {
    var c = state.checkins[iso(now || new Date())];
    if (!c) return false;
    return c.sleep === 'Under 4 h' || c.sleep === '4–5 h' || c.wakes === '3+' || c.energy === 'Low';
  }

  function atMs(x) { var t = x && x.at ? Date.parse(x.at) : NaN; return isNaN(t) ? NaN : t; }
  function toMs(v) {
    if (v == null) return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (v instanceof Date) return isFinite(v.getTime()) ? v.getTime() : null;
    var t = Date.parse(v);
    return isNaN(t) ? null : t;
  }
  function inRange(x, sinceMs, nowMs) {
    var t = atMs(x);
    if (isNaN(t)) return false;
    if (sinceMs != null && t < sinceMs) return false;
    if (nowMs != null && t > nowMs) return false;
    return true;
  }

  function byTime(arr) {
    return arr.map(function (f, i) { var t = atMs(f); return { f: f, t: isNaN(t) ? 0 : t, i: i }; })
      .sort(function (a, b) { return a.t - b.t || a.i - b.i; })
      .map(function (x) { return x.f; });
  }

  /* Calm feedback entries sorted chronologically by timestamp (excluding weekly-plan lines). */
  function calmFeedback(state, kind) {
    return byTime((state.feedback || []).filter(function (f) {
      if (!f || f.part !== 'calm' || !f.a || typeof f.a !== 'object') return false;
      if (kind && f.kind !== kind) return false;
      return !/^plan:/.test(String(f.about).split('@')[0]);
    }));
  }

  /* Calm practices scored from his answers: helped a lot +2, a bit +1, not really -1; "not for me" -3.
     tooLong: practices where "Too long" got in the way. */
  /* racing: in the last 7 days, one of his last two calm answers given at night (21:00-05:00) named "Mind racing".
     flat: his latest calm answers in a row (14 days) that said "Not really". */
  function calmLikes(state, now) {
    var score = {}, tooLong = {}, all = calmFeedback(state);
    all.forEach(function (f) {
      var id = String(f.about).split('@')[0];
      if (f.kind === 'notfit') { score[id] = (score[id] || 0) - 3; if (Array.isArray(f.a.reasons) && f.a.reasons.indexOf('Too long') >= 0) tooLong[id] = 1; return; }
      var h = f.a.helped;
      if (h) score[id] = (score[id] || 0) + (h === 'A lot' ? 2 : h === 'A bit' ? 1 : -1);
      if (Array.isArray(f.a.block) && f.a.block.indexOf('Too long') >= 0) tooLong[id] = 1;
    });
    now = now || new Date();
    var nowMs = now.getTime(), since7Ms = nowMs - 7 * 864e5, since14Ms = nowMs - 14 * 864e5;
    var after = all.filter(function (f) { return f.kind === 'after'; });
    var night = after.filter(function (f) { var t = atMs(f); if (isNaN(t) || t > nowMs) return false; var h = new Date(t).getHours(); return h >= 21 || h < 5; }).slice(-2);
    var racing = night.some(function (f) { return atMs(f) >= since7Ms && Array.isArray(f.a.block) && f.a.block.indexOf('Mind racing') >= 0; });
    // flat: how many of his latest calm answers in a row (last 14 days) said it helped "Not really"
    var flat = 0;
    var rated = after.filter(function (f) { return f.a.helped && inRange(f, since14Ms, nowMs); });
    for (var i = rated.length - 1; i >= 0 && rated[i].a.helped === 'Not really'; i--) flat++;
    return { score: score, tooLong: tooLong, racing: racing, flat: flat };
  }

  /* Per Calm practice: how many of his "Did it help?" answers said it helped (A lot / A bit) out of all of them. */
  function calmHelped(state, since, until) {
    var out = {}, sinceMs = toMs(since), untilMs = toMs(until);
    calmFeedback(state, 'after').forEach(function (f) {
      if (!f.a.helped) return;
      if (sinceMs != null || untilMs != null) {
        if (!inRange(f, sinceMs, untilMs)) return;
      }
      var id = String(f.about).split('@')[0], o = out[id] = out[id] || { yes: 0, n: 0 };
      o.n++; if (f.a.helped === 'A lot' || f.a.helped === 'A bit') o.yes++;
    });
    return out;
  }
  /* "What's working", from his own quick answers (last 30 days): lines in plain words, or [] when there are fewer
     than 3 answers to go on. Calm practices that helped, workouts rated "Just right", Tagalog at "About right". */
  /* calm (optional): Calm's own state (wl.calm.v1). When he chose the meditation path (settings.aim 'train'), Calm's
     line is about his sits' steadiness (focus 1-3 on the session), not whether a practice eased stress. */
  function working(state, now, calm) {
    now = now || new Date();
    var nowMs = now.getTime(), sinceMs = nowMs - 30 * 864e5, out = [];
    var train = !!(calm && calm.settings && calm.settings.aim === 'train');
    var by = train ? {} : calmHelped(state, sinceMs, nowMs);
    var calmN = Object.keys(by).reduce(function (a, k) { return a + by[k].n; }, 0);
    var sits = train ? (calm.sessions || []).filter(function (x) { return x && [1, 2, 3].indexOf(x.focus) >= 0 && inRange(x, sinceMs, nowMs); }) : [];
    calmN += sits.length;
    var f = state.feedback.filter(function (x) { return x && x.kind === 'after' && inRange(x, sinceMs, nowMs) && x.a && typeof x.a === 'object'; });
    var wo = f.filter(function (x) { return x.part === 'workout' && x.a.hard; }),
      tl = f.filter(function (x) { return x.part === 'tagalog' && x.a.level; });
    if (calmN + wo.length + tl.length < 3) return [];
    var CC = typeof CalmCore !== 'undefined' ? CalmCore : root.CalmCore, title = function (id) { var p = CC && CC.PRACTICES.filter(function (q) { return q.id === id; })[0]; return p ? p.title : id; };
    var good = Object.keys(by).filter(function (k) { return by[k].yes > 0; }).sort(function (a, b) { return by[b].yes / by[b].n - by[a].yes / by[a].n; });
    if (train) {
      if (sits.length) out.push('Meditation: attention mostly steady in ' + sits.filter(function (x) { return x.focus === 3; }).length + ' of ' + sits.length + ' sits' +
        (sits.length >= 3 && !sits.some(function (x) { return x.focus === 3; }) ? '. Early days: noticing you wandered and coming back is the practice.' : '.'));
      var when = sits.length && CC && CC.pathWhen ? CC.pathWhen(calm, now) : null; // the time of day his sits go best
      if (when) out[out.length - 1] += ' ' + when.text;
    } else if (good.length) out.push('Calm: ' + good.slice(0, 3).map(function (k) { return title(k) + ' helped ' + by[k].yes + ' of ' + by[k].n; }).join('; ') + '.');
    else if (calmN >= 3) out.push('Calm: none of the practices has helped much yet (' + calmN + ' answers). Try a different kind, or a walk.');
    var jr = wo.filter(function (x) { return x.a.hard === 'Just right'; }).length;
    if (wo.length) out.push('Move: ' + jr + ' of ' + wo.length + ' workouts felt just right' + (wo.some(function (x) { return x.a.pain && x.a.pain !== 'None'; }) ? '; some pain noted' : ', no pain') + '.');
    var ar = tl.filter(function (x) { return x.a.level === 'About right'; }).length;
    if (tl.length) out.push('Tagalog: ' + ar + ' of ' + tl.length + ' lessons and reviews felt about right.');
    return out;
  }
  /* Pain after a workout ("A little" or "Yes, I stopped") twice in 14 days, unless he marked that line not for him in
     the last 14 days: Move shows one general line about it. */
  function painNote(state, now) {
    now = now || new Date();
    var nowMs = now.getTime(), sinceMs = nowMs - 14 * 864e5;
    if (state.feedback.some(function (f) { return f && f.kind === 'notfit' && f.part === 'workout' && f.about === 'guide:pain' && inRange(f, sinceMs, nowMs); })) return false;
    return state.feedback.filter(function (f) { return f && f.part === 'workout' && f.kind === 'after' && inRange(f, sinceMs, nowMs) && f.a && (f.a.pain === 'A little' || f.a.pain === 'Yes, I stopped'); }).length >= 2;
  }
  function lastN(state, part, kind, n) {
    return byTime(state.feedback.filter(function (f) {
      return f.part === part && f.kind === kind && (kind !== 'after' || (f.a && Object.keys(f.a).length > 0));
    })).slice(-n);
  }
  function recentCheckins(state, now, days) {
    now = now || new Date(); var out = [];
    for (var i = 0; i < days; i++) { var d = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)), c = state.checkins[d]; if (hasCheckin(c)) out.push(c); }
    return out;
  }

  /* A few lines of guidance from what he has told the app (newest, most useful first; at most `max`).
     Each: {part, text}. Plain rules here; the weekly plan from Claude on his PC goes deeper. */
  function guidance(state, now, max) {
    now = now || new Date(); var out = [];
    // a line he marked "not for me" stays hidden for two weeks (keys are stable even when the numbers in it change)
    var nowMs = now.getTime(), sinceMs = nowMs - 14 * 864e5, hidden = {};
    state.feedback.forEach(function (f) { if (f && f.kind === 'notfit' && /^guide:/.test(f.about) && inRange(f, sinceMs, nowMs)) hidden[f.about.slice(6)] = 1; });
    var today = state.checkins[iso(now)], week = recentCheckins(state, now, 7);
    if (rough(state, now)) out.push({ key: 'rough', part: 'home', text: 'Rough night. Keep today small: the one-minute reset, a shorter workout (or rest), and lie down when she naps if you can.' });
    // today's explicit check-in note (sick/teething or busy day) or "Still unwell? Yes" belongs near the top so multi-day trends never hide it on Home
    var sickN = sickDayNo(state, now);
    if (sickN >= 2) out.push({ key: 'sick', part: 'home', text: 'Day ' + sickN + ' of feeling unwell: everything else can wait. Comfort, fluids, rest' + (sickN >= 3 ? '; if it’s lasting or getting worse, call 811 or your doctor.' : '; call 811 if you’re unsure.') });
    else if (sickN || (today && today.note && /\b(teeth|teething)\b/i.test(today.note))) out.push({ key: 'sick', part: 'home', text: 'A sick or teething day: everything else can wait. Comfort, fluids, rest; call 811 if you’re unsure.' });
    else if (today && today.note && /\b(family|party|parties|visit|visits|visiting|visitors|guests|busy|hosting|birthday)\b/i.test(today.note)) out.push({ key: 'busyday', part: 'home', text: 'A full day with people around: keep it small. The one-minute reset between things, and a rest day from Move is fine (it won’t count as missed).' });
    var low = week.filter(function (c) { return c.mood === 'Low'; }).length;
    if (low >= 4) out.push({ key: 'lowmood', part: 'home', text: 'Your mood has been low on ' + low + ' of the last ' + week.length + ' check-ins. That’s worth sharing with someone you trust, or your doctor; 811 can help too.' });
    else if (week.length >= 3) {
      var short = week.filter(function (c) { return c.sleep === 'Under 4 h' || c.sleep === '4–5 h'; }).length;
      if (short >= 3) out.push({ key: 'shortsleep', part: 'home', text: 'Short sleep on ' + short + ' of the last ' + week.length + ' nights. Protect one nap-time rest a day this week; it matters more than anything else here.' });
    }
    var r5 = recentCheckins(state, now, 5), broken = r5.filter(function (c) { return c.wakes === '2' || c.wakes === '3+'; }).length;
    if (broken >= 3 && !out.some(function (g) { return g.key === 'shortsleep'; })) out.push({ key: 'brokennights', part: 'home', text: 'Broken nights on ' + broken + ' of the last ' + r5.length + ' check-ins. On these days a nap beats a workout, and Calm’s “Back to sleep” helps after a night feed.' });
    // low energy three check-ins running: point to the two easy ways out the app has (a rest day, a short sit)
    var r3 = recentCheckins(state, now, 3);
    if (r3.length === 3 && r3.every(function (c) { return c.energy === 'Low'; })) out.push({ key: 'lowenergy', part: 'home', text: 'Low energy three check-ins running. On Home, Move has “Rest today (tired)” after a short night, and Calm a 10-minute sit; both count. If it goes on, mention it to your doctor.' });
    // his last bedtime wind-down didn't help because his mind was racing: the next evening, write it down first
    var wd = byTime(state.feedback.filter(function (x) { return x && x.part === 'calm' && x.kind === 'after' && /^(sleep|night)@/.test(String(x.about)) && inRange(x, null, nowMs); })).slice(-1)[0];
    if (wd && now.getHours() >= 17 && Array.isArray(wd.a.block) && wd.a.block.indexOf('Mind racing') >= 0) {
      var wdDay = iso(new Date(wd.at)), y = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
      if (wdDay === y || wdDay === iso(now)) out.push({ key: 'mindracing', part: 'calm', text: 'Your mind was racing at your last wind-down. Tonight, write down what’s on it first (a few lines in the Journal, or any paper), then do the wind-down.' });
    }
    var w = lastN(state, 'workout', 'after', 3);
    var lw = w[w.length - 1];
    if (lw && lw.a.pain === 'Yes, I stopped') out.push({ key: 'wpain', part: 'workout', text: 'Last workout you stopped for pain. Next time skip or lighten that exercise, and if it keeps hurting, ask a doctor or physio.' });
    else if (lw && lw.a.hard === 'Too hard') out.push({ key: 'whard', part: 'workout', text: 'Last workout felt too hard: keep the same weights next time and aim for the bottom of each rep range.' });
    else if (w.length >= 2 && w.slice(-2).every(function (f) { return f.a.hard === 'Easy'; })) out.push({ key: 'weasy', part: 'workout', text: 'Your last two workouts felt easy: add a couple of reps, or the next weight up, where the app says you’re ready.' });
    var cl = calmLikes(state, now), best = Object.keys(cl.score).filter(function (k) { return cl.score[k] >= 3; }).sort(function (a, b) { return cl.score[b] - cl.score[a]; })[0];
    if (best) {
      var CC = typeof CalmCore !== 'undefined' ? CalmCore : root.CalmCore, cp = CC && CC.PRACTICES.filter(function (x) { return x.id === best; })[0];
      out.push({ key: 'calmbest', part: 'calm', text: 'What helps you most so far: ' + (cp ? cp.title.toLowerCase() : best) + '. Calm suggests it more often.', id: best });
    }
    var tips = lastN(state, 'coach', 'after', 10).filter(function (f) { return f.a.tried === 'It worked'; });
    if (tips.length) out.push({ key: 'tipworked', part: 'coach', text: 'A tip that worked with her: keep doing it, so it becomes a habit for you both.', id: tips[tips.length - 1].about });
    var f = lastN(state, 'faith', 'after', 5), hard = f.filter(function (x) { return x.a.felt === 'Hard to focus'; }).length;
    if (f.length >= 3 && hard >= 2) out.push({ key: 'faithfocus', part: 'faith', text: 'Focus has been hard in prayer lately. Try it shorter, or with the voice off and the words read slowly; a tired mind still counts.' });
    // a few more, each from his own recent answers (stable keys so "not for me" can hide them)
    var cf = lastN(state, 'calm', 'after', 5), intr = cf.filter(function (x) { return Array.isArray(x.a.block) && x.a.block.indexOf('Interrupted') >= 0; }).length;
    if (intr >= 2) out.push({ key: 'calminterrupt', part: 'calm', text: 'Calm got interrupted ' + intr + ' of the last ' + cf.length + ' times. The one-minute reset fits between things, or start one when she goes down for a nap; stopping part-way still counts.' });
    var lowE = w.filter(function (x) { return x.a.energy === 'Low'; }).length;
    if (w.length >= 2 && lowE >= 2 && !(lw && lw.a.pain === 'Yes, I stopped')) out.push({ key: 'wlowenergy', part: 'workout', text: 'Low energy going into ' + lowE + ' of your last ' + w.length + ' workouts. A short one still counts: do just the first superset on tired days, or move it to after her first nap.' });
    var ct = lastN(state, 'coach', 'after', 5), notW = ct.filter(function (x) { return x.a.tried === 'Didn’t work'; }).length;
    if (notW >= 2) out.push({ key: 'tipnot', part: 'coach', text: notW + ' recent tips didn’t work with her. Tap “Not for me?” on them and say why (her age, her mood, your situation); the next ones will take it into account.' });
    var tl = lastN(state, 'tagalog', 'after', 3), tlE = tl.filter(function (x) { return x.a.level === 'Too easy'; }).length, tlH = tl.filter(function (x) { return x.a.level === 'Too hard'; }).length;
    if (tlE >= 2) out.push({ key: 'tleasy', part: 'tagalog', text: 'Lessons have felt too easy: try “say it in Tagalog” in Review out loud, and next week’s lessons step up (longer sentences, more speaking).' });
    else if (tlH >= 2) out.push({ key: 'tlhard', part: 'tagalog', text: 'Lessons have felt hard: one lesson a day is plenty, and Review first helps the new words stick. Next week’s lessons slow down a little.' });
    var good = f.filter(function (x) { return x.a.felt === 'Felt close to God' || x.a.felt === 'Moved'; }), stood = {};
    good.forEach(function (x) { (Array.isArray(x.a.stood) ? x.a.stood : []).forEach(function (k) { if (k !== 'Nothing much') stood[k] = (stood[k] || 0) + 1; }); });
    var top = Object.keys(stood).sort(function (a, b) { return stood[b] - stood[a]; })[0];
    if (good.length >= 2 && top && stood[top] >= 2 && hard < 2) out.push({ key: 'faithstood', part: 'faith', text: 'When prayer has felt close lately, ' + top.toLowerCase() + ' stood out. Give it a little more time: ' + ({ 'The Scripture': 'read the passage twice, slowly, before you pray.', 'The prayer': 'stay with the prayer and add your own words to it.', 'The quiet': 'set the guided prayer to 10 min for longer silences.', 'The reflection': 'write a line after the Think part.' })[top] });
    return out.filter(function (g) { return !hidden[g.key]; }).slice(0, max || 3);
  }

  /* The weekly plan from Claude on the PC (task "weekly-plan"), checked. */
  function cleanPlan(p, now) {
    if (!p || typeof p !== 'object') return null;
    var out = { at: (now || new Date()).toISOString(), headline: cut(p.headline, 300), parts: {}, check: cut(p.check, 300) };
    var src = p.parts && typeof p.parts === 'object' ? p.parts : {};
    PARTS.forEach(function (k) {
      var x = src[k]; if (!x || typeof x !== 'object' || !x.focus) return;
      var y = { focus: cut(x.focus, 400), why: cut(x.why, 400) };
      if (Array.isArray(x.prefer)) {
        // calm.prefer boosts practices by id: keep only real ones (a typo or an old id would boost nothing), at most 3
        var CC = typeof CalmCore !== 'undefined' ? CalmCore : root.CalmCore, ids = k === 'calm' && CC ? CC.PRACTICES.map(function (q) { return q.id; }) : null;
        var seen = {}, maxP = ids ? 3 : 5;
        y.prefer = [];
        x.prefer.forEach(function (s) {
          if (typeof s !== 'string') return;
          var t = cut(s.trim(), 40);
          if (!t || (ids && ids.indexOf(t) < 0) || seen[t] || y.prefer.length >= maxP) return;
          seen[t] = 1; y.prefer.push(t);
        });
      }
      out.parts[k] = y;
    });
    if (!out.headline && !Object.keys(out.parts).length) return null;
    return out;
  }
  function planFor(state, part, now) {
    var p = state.plan; if (!p || !p.parts || !p.parts[part]) return null;
    if ((now || new Date()).getTime() - new Date(p.at).getTime() > 10 * 864e5) return null; // a plan is for one week
    return p.parts[part];
  }
  /* He tapped "Not for me?" on this week's plan line for a part: the line stays (it says "Noted"), but what the plan
     asks of that part's suggestions (calm.prefer) stops counting. */
  function planFlagged(state, part) {
    var p = state.plan; if (!p || !p.at) return false;
    return flagged(state, part, 'plan:' + String(p.at).slice(0, 10));
  }
  /* Dismiss "This week, for you" for a part (or Home) for the current weekly plan; a newer plan shows fresh. */
  function dismissPlan(state, part) {
    var p = state && state.plan;
    if (!p || !p.at || PARTS.indexOf(part) < 0) return false;
    if (!state.planDismissed || typeof state.planDismissed !== 'object') state.planDismissed = {};
    state.planDismissed[part] = p.at;
    return true;
  }
  function planDismissed(state, part) {
    var p = state && state.plan;
    return !!(p && p.at && state.planDismissed && state.planDismissed[part] === p.at);
  }
  function planDue(state, now) {
    now = now || new Date();
    return !state.plan || now.getTime() - new Date(state.plan.at).getTime() > 6.5 * 864e5;
  }

  /* The last try at a weekly plan didn't give one (Claude's error, an empty answer): a plan is due, a try was made,
     and the plan (if any) is older than that try. Then Home and About you say so with a "Try again". */
  function planFailed(state, now) {
    return planDue(state, now) && !!state.planTried && (!state.plan || iso(new Date(state.plan.at)) < state.planTried);
  }

  /* What the PC's weekly plan reads (the phone sends it with the request): the last 14 days of answers. */
  function forPlan(state, now) {
    now = now || new Date();
    var fromDay = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 14)), today = iso(now);
    var nowMs = now.getTime(), fromMs = nowMs - 14 * 864e5;
    var cks = {};
    Object.keys(state.checkins).forEach(function (d) { if (d >= fromDay && d <= today) cks[d] = state.checkins[d]; });
    return { checkins: cks, feedback: byTime(state.feedback.filter(function (f) { return inRange(f, fromMs, nowMs); })).map(function (f) {
      return { at: f.at, part: f.part, about: f.about, kind: f.kind, a: f.a, shown: f.shown, note: f.note };
    }).slice(-150) };
  }

  /* Only answers the app could have saved: known questions and their labels (a list for multi ones); reasons from REASONS. */
  function cleanA(part, kind, a) {
    var o = {};
    if (kind === 'notfit') { o.reasons = Array.isArray(a.reasons) ? a.reasons.filter(function (r) { return REASONS.indexOf(r) >= 0; }) : []; return o; }
    questions(part).forEach(function (q) {
      var v = a[q.k];
      if (q.multi) { if (Array.isArray(v)) { v = v.filter(function (x) { return q.opts.indexOf(x) >= 0; }); if (v.length) o[q.k] = v; } }
      else if (q.opts.indexOf(v) >= 0) o[q.k] = v;
    });
    return o;
  }

  function validate(s) {
    if (!s || typeof s !== 'object' || !Array.isArray(s.feedback)) return null;
    var d = defaults();
    s.feedback.forEach(function (f) {
      if (f && typeof f.id === 'string' && typeof f.at === 'string' && PARTS.indexOf(f.part) >= 0 && typeof f.about === 'string' && f.a && typeof f.a === 'object')
        d.feedback.push({ id: cut(f.id, 200), at: cut(f.at, 40), part: f.part, about: cut(f.about, 80), kind: f.kind === 'notfit' ? 'notfit' : 'after', a: cleanA(f.part, f.kind, f.a),
          shown: f.shown ? cut(f.shown, 300) : undefined, note: f.note ? cut(f.note, 600) : undefined, edited: f.edited ? cut(f.edited, 40) : undefined });
    });
    trim(d);
    if (s.checkins && typeof s.checkins === 'object') Object.keys(s.checkins).forEach(function (k) {
      var c = s.checkins[k]; if (!WLD.isDate(k) || !c || typeof c !== 'object') return;
      var o = { at: cut(c.at || '', 40) };
      CHECKIN.forEach(function (q) { if (q.opts.indexOf(c[q.k]) >= 0) o[q.k] = c[q.k]; });
      if (c.note) o.note = cut(c.note, 600); if (c.edited) o.edited = cut(c.edited, 40);
      if (c.stillUnwell === 'Yes' || c.stillUnwell === 'Better now') o.stillUnwell = c.stillUnwell;
      if (hasCheckin(o)) d.checkins[k] = o;
    });
    trimCheckins(d);
    if (s.plan) d.plan = typeof s.plan.at === 'string' && !isNaN(Date.parse(s.plan.at)) ? (function () { var p = cleanPlan(s.plan); if (p) p.at = cut(s.plan.at, 40); return p; })() : null;
    if (WLD.isDate(s.planTried)) d.planTried = s.planTried;
    if (WLD.isDate(s.planCancelled)) d.planCancelled = s.planCancelled;
    if (s.planDismissed && typeof s.planDismissed === 'object') {
      var pd = {};
      PARTS.forEach(function (k) {
        var v = s.planDismissed[k];
        if (typeof v === 'string' && !isNaN(Date.parse(v))) pd[k] = cut(v, 40);
      });
      if (Object.keys(pd).length) d.planDismissed = pd;
    }
    if (s.skipped && typeof s.skipped === 'object') Object.keys(s.skipped).forEach(function (k) { if (WLD.isDate(k)) d.skipped[k] = 1; });
    if (Array.isArray(s.unfitted)) {
      var uf = s.unfitted.filter(function (u) { return u && typeof u.id === 'string' && PARTS.indexOf(u.part) >= 0 && typeof u.at === 'string' && !isNaN(Date.parse(u.at)); })
        .slice(-100).map(function (u) { return { id: cut(u.id, 200), part: u.part, at: cut(u.at, 40) }; });
      if (uf.length) d.unfitted = uf;
    }
    return d;
  }

  /* 14 days of sleep / night wakes / energy / mood from check-ins, oldest first:
     {days:[{date, sleep, wakes, energy, mood}] (0-based levels or null), n}. For the #me page's trend. */
  function trend(state, now, n) {
    now = now || new Date(); n = n || 14;
    var out = [];
    for (var i = n - 1; i >= 0; i--) {
      var d = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)), c = state.checkins[d] || {};
      var lv = function (k) { var q = qFor(CHECKIN, k), j = q.opts.indexOf(c[k]); return j >= 0 ? j : null; };
      out.push({ date: d, sleep: lv('sleep'), wakes: lv('wakes'), energy: lv('energy'), mood: lv('mood') });
    }
    return { days: out, n: out.filter(function (x) { return x.sleep != null || x.wakes != null || x.mood != null || x.energy != null; }).length };
  }

  var api = { trend: trend, Q: Q, CHECKIN: CHECKIN, REASONS: REASONS, PARTS: PARTS, defaults: defaults, iso: iso, questions: questions, answer: answer, answers: answers,
    notFit: notFit, flagged: flagged, hiddenList: hiddenList, unFit: unFit, checkin: checkin, checkinNote: checkinNote, setStillUnwell: setStillUnwell, afterNote: afterNote, afterNoteOf: afterNoteOf, afterNoteByPrefix: afterNoteByPrefix, checkinDone: checkinDone, rough: rough, unwell: unwell, unwellOn: unwellOn, sickDayNo: sickDayNo, sickDaysIn: sickDaysIn, askStillUnwell: askStillUnwell, noteUnwell: noteUnwell, calmLikes: calmLikes, calmHelped: calmHelped, working: working, painNote: painNote, planFlagged: planFlagged, dismissPlan: dismissPlan, planDismissed: planDismissed,
    guidance: guidance, cleanPlan: cleanPlan, planFor: planFor, planDue: planDue, planFailed: planFailed, forPlan: forPlan, validate: validate, recentCheckins: recentCheckins };
  root.MeCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);

/* To-do logic (no DOM). Tasks: {id, text, due: 'YYYY-MM-DD'|null, at: 'HH:MM'|null (a reminder at that time on the due
   day), done: ISO|null, created: ISO, repeat: null|'daily'|'weekdays'|'weekly'|'biweekly'|'monthly'|'month2'|'month3'|'yearly', mday (month-based: its day of the month), lastWd (0-6: last weekday of the month)}.
   Storage key 'wl.todo.v1'. Used by todo.js and by modules/todo/tests. */
(function (root) {
  'use strict';
  var WLD = root.WLDates || require('../../lib/dates.js');
  function defaults() { return { tasks: [] }; }
  var iso = WLD.iso;
  function parse(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  var addDays = WLD.addDays;
  var n = 0;
  function id(now) { return (now || new Date()).getTime().toString(36) + '-' + (++n); }

  /* "call mum tomorrow", "bins fri", "pay bill 12/3", "stretch every day": pulls a date / repeat off the end. */
  var DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  /* "at 3pm", "3:30pm", "at 15:30", "at noon", "at midnight", "at 7" (1-6 without am/pm means afternoon): {at: 'HH:MM', rest}. */
  var TIME_RE = /\s+(?:at\s+(noon|midday|midnight)|(?:at\s+)?(\d{1,2})(?:[:.](\d\d))?\s*([ap])\.?m\.?|at\s+(\d{1,2})(?:[:.](\d\d))?)$/i;
  function pad(x) { return (x < 10 ? '0' : '') + x; }
  function takeTime(t) {
    var m = TIME_RE.exec(t); if (!m) return null;
    var h, mi;
    if (m[1]) { h = /^midnight$/i.test(m[1]) ? 0 : 12; mi = 0; }
    else if (m[2]) { h = +m[2]; mi = +(m[3] || 0); if (h < 1 || h > 12) return null; h = h % 12 + (m[4].toLowerCase() === 'p' ? 12 : 0); }
    else { h = +m[5]; mi = +(m[6] || 0); if (h > 23) return null; if (m[5].length === 1 && h >= 1 && h <= 6) h += 12; } // "at 2" / "at 2:30" = afternoon; "at 02:30" = night
    if (mi > 59) return null;
    var rest = t.slice(0, m.index);
    if (/^\s*at\s*$/i.test(rest)) return null;
    return { at: pad(h) + ':' + pad(mi), rest: rest, bare: !!m[5] && m[5].charAt(0) !== '0' && h < 12,  // bare: "at 7" (no am/pm)
      // the night after the day named: "at midnight", and "tonight at 12" (no am/pm)
      night: !!m[1] && h === 0, twelve: !!m[5] && h === 12 };
  }
  /* Weekday names: only real spellings ("fri", "friday"), so "call friend" or "the wedding" stay plain text. */
  var WD = '(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)';
  var MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  var MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  var NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  function wdIndex(w) { return DAYS.indexOf(w.slice(0, 3).toLowerCase()); }
  /* A day and month this year, or next year if it has passed; null if impossible (31/2). */
  function dayMonth(dd, mm, now, today) {
    if (!(mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31)) return null;
    var c = new Date(now.getFullYear(), mm - 1, dd);
    if (c.getMonth() !== mm - 1) return null;
    if (iso(c) < today) c = new Date(now.getFullYear() + 1, mm - 1, dd);
    return c.getMonth() === mm - 1 ? iso(c) : null;   // 29/2 can be impossible next year
  }
  /* The next date on day dd of a month (today counts); a month without it uses its last day ("the 31st" in November). */
  function nextDom(dd, now, today) {
    if (!(dd >= 1 && dd <= 31)) return null;
    var y = now.getFullYear(), mo = now.getMonth();
    for (var k = 0; k < 2; k++) {
      var last = new Date(y, mo + k + 1, 0).getDate(), c = iso(new Date(y, mo + k, Math.min(dd, last)));
      if (c >= today) return c;
    }
    return null;
  }
  /* The last weekday wd (0=Sun..6=Sat) in month (y, mo 0-11), and the next one on or after today. */
  function lastWdInMonth(y, mo, wd) {
    var last = new Date(y, mo + 1, 0);
    var back = (last.getDay() - wd + 7) % 7;
    return iso(new Date(y, mo, last.getDate() - back));
  }
  function nextLastWd(wd, now, today) {
    if (typeof wd !== 'number' || !(wd >= 0 && wd <= 6)) return null;
    var y = now.getFullYear(), mo = now.getMonth();
    for (var k = 0; k < 2; k++) {
      var c = lastWdInMonth(y, mo + k, wd);
      if (c >= today) return c;
    }
    return null;
  }
  /* A repeat at the end ("every day", "every 2 weeks", "every monday"): {repeat, due, rest} or null. */
  function takeRepeat(t, now, today) {
    var m;
    if ((m = /\s+(every day|daily)$/i.exec(t))) return { repeat: 'daily', due: today, rest: t.slice(0, m.index) };
    if ((m = /\s+(every weekday|weekdays)$/i.exec(t))) return { repeat: 'weekdays', due: today, rest: t.slice(0, m.index) };
    if ((m = /\s+(every week|weekly)$/i.exec(t))) return { repeat: 'weekly', due: today, rest: t.slice(0, m.index) };
    if ((m = /\s+(every (?:2|two|other) weeks?|every other week|fortnightly|biweekly)$/i.exec(t))) return { repeat: 'biweekly', due: today, rest: t.slice(0, m.index) };
    if ((m = /\s+(?:every last day(?: of (?:the|every) month)?|(?:on )?(?:the )?last day of every month)$/i.exec(t))) {
      return { repeat: 'monthly', due: nextDom(31, now, today), rest: t.slice(0, m.index), mday: 31 };
    }
    if ((m = new RegExp('\\s+(?:every last ' + WD + '(?: of (?:the|every) month)?|(?:on )?(?:the )?last ' + WD + ' of every month)$', 'i').exec(t))) {
      var lw = wdIndex(m[1] || m[2]);
      return { repeat: 'monthly', due: nextLastWd(lw, now, today), rest: t.slice(0, m.index), lastWd: lw };
    }
    if ((m = /\s+every (\d{1,2})(?:st|nd|rd|th)(?: of the month| of every month)?$/i.exec(t)) && nextDom(+m[1], now, today)) {   // "rent every 1st"
      return { repeat: 'monthly', due: nextDom(+m[1], now, today), rest: t.slice(0, m.index), mday: +m[1] };
    }
    if ((m = /\s+(every month|monthly)$/i.exec(t))) return { repeat: 'monthly', due: today, rest: t.slice(0, m.index) };
    if ((m = /\s+(every (?:2|two|other) months?|every other month|bimonthly)$/i.exec(t))) return { repeat: 'month2', due: today, rest: t.slice(0, m.index) };
    if ((m = /\s+(every (?:3|three) months?|quarterly)$/i.exec(t))) return { repeat: 'month3', due: today, rest: t.slice(0, m.index) };
    if ((m = /\s+(every year|yearly|annually)$/i.exec(t))) return { repeat: 'yearly', due: today, rest: t.slice(0, m.index) };
    if ((m = new RegExp('\\s+every (?:other|2nd|second|2) ' + WD + 's?$', 'i').exec(t))) {   // "recycling every other friday"
      return { repeat: 'biweekly', due: addDays(today, (wdIndex(m[1]) - now.getDay() + 7) % 7), rest: t.slice(0, m.index), wd: wdIndex(m[1]) };
    }
    if ((m = new RegExp('\\s+every ' + WD + 's?$', 'i').exec(t))) {   // "bins every thursday": weekly from the next one (today counts)
      return { repeat: 'weekly', due: addDays(today, (wdIndex(m[1]) - now.getDay() + 7) % 7), rest: t.slice(0, m.index), wd: wdIndex(m[1]) };
    }
    return null;
  }
  /* A date at the end ("tomorrow", "fri", "24/12", "dec 24", "in 3 days", "next week", "this weekend"): {due, rest} or null. */
  function takeDay(t, now, today) {
    var m, d;
    if ((m = /\s+(today|tonight|this evening)$/i.exec(t))) return { due: today, rest: t.slice(0, m.index), evening: !/^today$/i.test(m[1]) };
    if ((m = /\s+(tomorrow|tmrw)$/i.exec(t))) return { due: addDays(today, 1), rest: t.slice(0, m.index) };
    // ("last friday" alone is a day gone by: left as text, never "last" + next Friday)
    if ((m = new RegExp('\\s+(on |next |this )?' + WD + '$', 'i').exec(t)) && !/\slast$/i.test(t.slice(0, m.index))) {
      d = (wdIndex(m[2]) - now.getDay() + 7) % 7;
      if (!d && !/^this/i.test(m[1] || '')) d = 7;            // "bins fri" on a Friday: next week; "this fri" on a Friday: today
      return { due: addDays(today, d), rest: t.slice(0, m.index) };
    }
    if ((m = /\s+(\d{1,2})\/(\d{1,2})$/.exec(t))) { // day/month, Canadian style
      d = dayMonth(+m[1], +m[2], now, today);
      return d ? { due: d, rest: t.slice(0, m.index) } : null;
    }
    if ((m = new RegExp('\\s+(?:on )?' + MON + '\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?$', 'i').exec(t)) ||
        (m = new RegExp('\\s+(?:on )?(?:the )?()(\\d{1,2})(?:st|nd|rd|th)?(?: of)?\\s+' + MON + '$', 'i').exec(t))) {
      var mon = m[1] || m[3], day = +m[2];                     // "dec 24", "december 24th", "24 dec", "the 24th of december"
      d = dayMonth(day, MONTHS.indexOf(mon.slice(0, 3).toLowerCase()) + 1, now, today);
      return d ? { due: d, rest: t.slice(0, m.index) } : null;
    }
    if ((m = /\s+(?:on )?(?:the )?last day of (?:the|this) month$/i.exec(t))) {
      return { due: nextDom(31, now, today), rest: t.slice(0, m.index), mday: 31 };
    }
    if ((m = new RegExp('\\s+(?:on )?(?:the )?last ' + WD + ' of (?:the|this) month$', 'i').exec(t))) {
      var lw = wdIndex(m[1]);
      return { due: nextLastWd(lw, now, today), rest: t.slice(0, m.index), lastWd: lw };
    }
    if ((m = /\s+(?:on )?the (\d{1,2})(?:st|nd|rd|th)$/i.exec(t)) && nextDom(+m[1], now, today)) {   // "rent on the 1st" (needs "the" and st/nd/rd/th)
      return { due: nextDom(+m[1], now, today), rest: t.slice(0, m.index), mday: +m[1] };
    }
    if ((m = /\s+in\s+(\d{1,3}|an?|one|two|three|four|five|six|seven|eight|nine|ten)\s+(days?|weeks?)$/i.exec(t))) {
      var k = /^\d/.test(m[1]) ? +m[1] : NUMW[m[1].toLowerCase()], days = k * (/^w/i.test(m[2]) ? 7 : 1);
      if (!(k >= 1) || days > 366) return null;
      return { due: addDays(today, days), rest: t.slice(0, m.index) };
    }
    if ((m = /\s+next week$/i.exec(t))) return { due: addDays(today, (8 - now.getDay()) % 7 || 7), rest: t.slice(0, m.index) };  // next Monday
    if ((m = /\s+(?:this|on the|at the) weekend$/i.exec(t))) {
      var g = now.getDay();
      return { due: g === 0 || g === 6 ? today : addDays(today, 6 - g), rest: t.slice(0, m.index) };          // Saturday, or today on a weekend
    }
    return null;
  }
  function quickParse(text, now) {
    now = now || new Date();
    var t = String(text || '').trim(), today = iso(now), due = null, dueExplicit = false, repeat = null, at = null, r, tm, bare = false, evening = false, night = false, twelve = false, wd = null, mday = null, lastWd = null;
    // peel time, repeat and date off the end in any order (e.g. "rent every month on dec 1 at 9am", "take pills tomorrow at 8am every day")
    for (var pass = 0; pass < 3; pass++) {
      var changed = false;
      if (!at && (tm = takeTime(t))) { at = tm.at; bare = tm.bare; night = tm.night; twelve = tm.twelve; t = tm.rest; changed = true; }
      if (!repeat && (r = takeRepeat(t, now, today))) { repeat = r.repeat; wd = r.wd != null ? r.wd : null; if (r.mday) mday = r.mday; if (r.lastWd != null) lastWd = r.lastWd; if (!dueExplicit) due = r.due; t = r.rest; changed = true; }
      if (!dueExplicit && (r = takeDay(t, now, today))) { due = r.due; dueExplicit = true; evening = !!r.evening; if (r.mday) mday = r.mday; if (r.lastWd != null) lastWd = r.lastWd; t = r.rest; changed = true; }
      if (!changed) break;
    }
    if (at && bare && evening) at = pad(+at.slice(0, 2) % 12 + 12) + at.slice(2);   // "tonight at 7" = 19:00
    if (at && twelve && evening) { at = '00' + at.slice(2); night = true; }          // "tonight at 12" = midnight, not noon
    // "bins every thursday from tomorrow": a weekday repeat keeps its weekday, from the first one on/after the date given
    if (wd != null && dueExplicit && due) due = addDays(due, (wd - parse(due).getDay() + 7) % 7);
    if (night && due) due = addDays(due, 1);                                       // "fri at midnight": the night after Friday (a repeat from then too)
    if (at && !due) { due = today; if (!repeat && at <= hm(now)) due = addDays(today, 1); }  // "3pm" already gone: tomorrow
    if (!t.trim()) return { text: String(text || '').trim(), due: null, repeat: null, at: null };
    var out = { text: t.trim(), due: due, repeat: repeat, at: at };
    if (lastWd != null && MONTH_STEP[repeat]) out.lastWd = lastWd;                 // "every last friday": last Friday of each month
    else if (mday && MONTH_STEP[repeat]) out.mday = mday;                          // "the 31st" / "last day of the month": back to month end
    return out;
  }
  function hm(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); }

  function add(state, text, opts, now) {
    var q = quickParse(text, now);
    if (!q.text) return null;
    opts = opts || {};
    var task = { id: id(now), text: q.text, due: opts.due !== undefined ? opts.due : q.due, done: null,
      created: (now || new Date()).toISOString(), repeat: opts.repeat || q.repeat || null, at: opts.at !== undefined ? opts.at : q.at };
    task.due = firstDue(task);
    var lw = opts.lastWd !== undefined ? opts.lastWd : q.lastWd;
    if (MONTH_STEP[task.repeat] && task.due) {
      if (typeof lw === 'number' && isFinite(lw) && lw >= 0 && lw <= 6) task.lastWd = Math.floor(lw);
      else task.mday = q.mday || +task.due.slice(8, 10);
    }
    state.tasks.push(task);
    return task;
  }

  /* Repeats counted in months: how many months each step is. */
  var MONTH_STEP = { monthly: 1, month2: 2, month3: 3, yearly: 12 };
  function nextDue(task, today) {
    var base = task.due && task.due > today ? task.due : today, d;
    if (task.repeat === 'daily') return addDays(base, 1);
    if (task.repeat === 'weekly') { d = addDays(task.due || today, 7); while (d <= today) d = addDays(d, 7); return d; }
    if (task.repeat === 'biweekly') { d = addDays(task.due || today, 14); while (d <= today) d = addDays(d, 14); return d; }
    if (MONTH_STEP[task.repeat]) {
      // the same day each month (or every 2 / 3 / 12 months): the 31st falls on the last day of shorter months, then
      // back to the 31st; a yearly Feb 29 is Feb 28 in other years; lastWd keeps the last weekday of each month
      var from = task.due || today, y = +from.slice(0, 4), mo = +from.slice(5, 7) - 1, guard = 0, step = MONTH_STEP[task.repeat];
      if (typeof task.lastWd === 'number' && isFinite(task.lastWd) && task.lastWd >= 0 && task.lastWd <= 6) {
        var lw = Math.floor(task.lastWd);
        do { mo += step; while (mo > 11) { mo -= 12; y++; } d = lastWdInMonth(y, mo, lw); } while (d <= today && guard++ < 1200);
        return d;
      }
      var md = task.mday || +from.slice(8, 10);
      do { mo += step; while (mo > 11) { mo -= 12; y++; } d = iso(new Date(y, mo, Math.min(md, new Date(y, mo + 1, 0).getDate()))); } while (d <= today && guard++ < 1200);
      return d;
    }
    if (task.repeat === 'weekdays') { d = addDays(base, 1); while ([0, 6].indexOf(parse(d).getDay()) >= 0) d = addDays(d, 1); return d; }
    return null;
  }

  /* A "weekdays" task never falls on a weekend (added on a Saturday it starts Monday, not that Saturday). */
  function firstDue(task) {
    var d = task.due;
    if (task.repeat === 'weekdays' && d) while ([0, 6].indexOf(parse(d).getDay()) >= 0) d = addDays(d, 1);
    return d;
  }

  /* Ticking a repeating task logs it as done and moves the task to its next date. */
  /* day: which occurrence was done (Done on a notification after midnight is still the day it rang for). */
  function complete(state, taskId, now, day) {
    now = now || new Date();
    var t = find(state, taskId); if (!t) return null;
    if (t.repeat) {
      state.tasks.push({ id: id(now), text: t.text, due: t.due, done: now.toISOString(), created: t.created, repeat: null, fromRepeat: t.id, at: null }); // same shape as validate() gives back
      t.due = nextDue(t, day || iso(now));
      return t;
    }
    t.done = now.toISOString();
    return t;
  }
  /* "Done" tapped on a reminder notification (Android hands over "ms<TAB>taskId[<TAB>reminder day]" lines). A one-off task is ticked (once);
     a repeating one only if its current date is that day or earlier (if it already moved on, e.g. ticked in the app
     too, nothing happens). Returns the tasks ticked. */
  function applyTicked(state, lines) {
    var out = [];
    String(lines || '').split('\n').forEach(function (l) {
      var p = l.split('\t'); if (p.length < 2) return;
      var ms = +p[0], t = find(state, p[1].trim());
      if (!t || t.done || !(ms > 0)) return;
      var at = new Date(ms), day = /^\d{4}-\d\d-\d\d$/.test((p[2] || '').trim()) ? p[2].trim() : iso(at);
      // a repeating task: only the occurrence that notification was for (Done on yesterday's reminder, already ticked
      // in the app, must not tick today's)
      if (t.repeat && t.due && t.due > day) return;
      complete(state, t.id, at, day); out.push(t);
    });
    return out;
  }
  function uncomplete(state, taskId) { var t = find(state, taskId); if (t) t.done = null; return t; }
  function remove(state, taskId) { state.tasks = state.tasks.filter(function (t) { return t.id !== taskId; }); }
  function find(state, taskId) { for (var i = 0; i < state.tasks.length; i++) if (state.tasks[i].id === taskId) return state.tasks[i]; return null; }

  function groups(state, now) {
    var today = iso(now || new Date()), g = { overdue: [], today: [], upcoming: [], someday: [], done: [] };
    state.tasks.forEach(function (t) {
      if (t.done) g.done.push(t);
      else if (!t.due) g.someday.push(t);
      else if (t.due < today) g.overdue.push(t);
      else if (t.due === today) g.today.push(t);
      else g.upcoming.push(t);
    });
    var byDue = function (a, b) { return (a.due || '') < (b.due || '') ? -1 : (a.due || '') > (b.due || '') ? 1 : a.created < b.created ? -1 : 1; };
    g.overdue.sort(byDue); g.today.sort(byDue); g.upcoming.sort(byDue); g.someday.sort(byDue);
    g.done.sort(function (a, b) { return a.done < b.done ? 1 : -1; });
    return g;
  }

  function moveOverdueToToday(state, now) {
    var today = iso(now || new Date()), k = 0;
    state.tasks.forEach(function (t) { if (!t.done && t.due && t.due < today) { t.due = today; k++; } });
    return k;
  }

  /* Done tasks older than 30 days are dropped so the list stays small (the weekly counts keep them). */
  function tidy(state, now) {
    var cut = (now || new Date()).getTime() - 30 * 864e5;
    state.tasks = state.tasks.filter(function (t) { return !t.done || new Date(t.done).getTime() >= cut; });
  }

  function doneInLast(state, days, now) {
    now = now || new Date();
    var from = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1))), today = iso(now);
    return state.tasks.filter(function (t) { if (!t.done) return false; var d = iso(new Date(t.done)); return d >= from && d <= today; }).length;
  }

  /* One short, kind piece of advice for the Home card and the list. */
  function advice(state, now) {
    var g = groups(state, now), open = g.overdue.length + g.today.length;
    if (g.overdue.length >= 3) return 'A few things slipped. That happens with a baby. Move them to today, or to later, and pick just one.';
    if (open > 6) return 'That’s a lot for one day. Choose the three that matter most; the rest can wait.';
    if (open === 0 && g.upcoming.length + g.someday.length === 0) return 'Nothing on the list. Add anything that’s on your mind to get it out of your head.';
    if (open === 0) return 'Nothing due today. Enjoy it.';
    return '';
  }

  /* The reminders to set on the phone: [{id, when (ms), text}] for open tasks with a time, soonest first, within
     `days` days (repeating tasks: each coming occurrence). Sent to Android (TodoAlarm) after every change. */
  function when(day, at) { var p = day.split('-'), h = at.split(':'); return new Date(+p[0], +p[1] - 1, +p[2], +h[0], +h[1]).getTime(); }
  function reminders(state, now, days) {
    now = now || new Date(); days = days || 8;
    var t0 = now.getTime(), end = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days)), out = [];
    state.tasks.forEach(function (t) {
      if (t.done || !t.at || !t.due) return;
      var d = t.due, guard = 0, today = iso(now), skip = 0;
      // a repeating task left unticked for weeks: walk past the old days first, or the 40 steps run out on them
      while (t.repeat && d < today && skip++ < 5000) { var n0 = nextDue({ due: d, repeat: t.repeat, mday: t.mday, lastWd: t.lastWd }, d); if (!n0 || n0 <= d) break; d = n0; }
      while (d <= end && guard++ < 40) {
        var w = when(d, t.at);
        if (w > t0) out.push({ id: t.id + '@' + d, when: w, text: t.text });
        if (!t.repeat) break;
        var nx = nextDue({ due: d, repeat: t.repeat, mday: t.mday, lastWd: t.lastWd }, d); if (!nx || nx <= d) break; d = nx;
      }
    });
    out.sort(function (a, b) { return a.when - b.when; });
    return out.slice(0, 40);
  }
  /* Android's format: one "when<TAB>id<TAB>text" line each (no JSON parser needed there), then "#open<TAB>id,id" naming
     the open tasks that have a time: a reminder snoozed from the notification is kept only while its task is one of them. */
  function alarmLines(list, openIds) {
    var out = list.map(function (r) { return r.when + '\t' + String(r.id).replace(/[\t\n\r]/g, ' ') + '\t' + String(r.text).replace(/[\t\n\r]+/g, ' ').slice(0, 200); });
    // always sent (also empty): with no "#open" line Android keeps every snooze (older pages), so ticking the last
    // timed task left its snoozed reminder to ring anyway
    if (Array.isArray(openIds)) out.push('#open\t' + openIds.map(function (x) { return String(x).replace(/[\t\n\r,]/g, ' '); }).join(','));
    return out.join('\n');
  }
  /* Open tasks with a time whose reminder can be ringing now: a repeating one only while due today or earlier (ticked,
     it moves to its next date, and a snooze from today's notification must stop). */
  function openTimed(state, now) {
    var today = iso(now || new Date());
    return state.tasks.filter(function (t) { return !t.done && t.at && t.due && (!t.repeat || t.due <= today); }).map(function (t) { return t.id; });
  }
  /* "Remind me in an hour": the reminder moves to now + 60 min (rounded up to 5 min), on that day (after 11 pm that is
     tomorrow). Not for repeating tasks (it would move every coming day): returns null for those. */
  function remindIn(state, taskId, minutes, now) {
    now = now || new Date();
    var t = find(state, taskId); if (!t || t.done || t.repeat) return null;
    var w = new Date(now.getTime() + (minutes || 60) * 60000);
    var r = w.getMinutes() % 5; if (r || w.getSeconds() || w.getMilliseconds()) w = new Date(w.getFullYear(), w.getMonth(), w.getDate(), w.getHours(), w.getMinutes() - r + 5);
    t.due = iso(w); t.at = hm(w);
    return t;
  }
  function fmtTime(at) {
    if (!at) return '';
    var h = +at.slice(0, 2), mi = at.slice(3);
    return (h % 12 || 12) + (mi === '00' ? '' : ':' + mi) + (h < 12 ? ' am' : ' pm');
  }

  var isDate = WLD.isDate;

  function validate(s) {
    if (!s || !Array.isArray(s.tasks)) return null;
    return { tasks: s.tasks.filter(function (t) { return t && typeof t.text === 'string' && t.text.trim(); }).map(function (t) {
      var lw = typeof t.lastWd === 'number' && isFinite(t.lastWd) && t.lastWd >= 0 && t.lastWd <= 6 ? Math.floor(t.lastWd) : undefined;
      return { id: String(t.id || id()), text: t.text, due: isDate(t.due) ? t.due : null,
        done: t.done && !isNaN(new Date(t.done).getTime()) ? new Date(t.done).toISOString() : null,
        created: t.created && !isNaN(new Date(t.created).getTime()) ? new Date(t.created).toISOString() : new Date().toISOString(),
        repeat: ['daily', 'weekdays', 'weekly', 'biweekly', 'monthly', 'month2', 'month3', 'yearly'].indexOf(t.repeat) >= 0 ? t.repeat : null,
        mday: lw === undefined && typeof t.mday === 'number' && isFinite(t.mday) && t.mday >= 1 && t.mday <= 31 ? Math.floor(t.mday) : undefined,
        lastWd: lw,
        fromRepeat: typeof t.fromRepeat === 'string' ? t.fromRepeat : undefined,
        at: /^([01]\d|2[0-3]):[0-5]\d$/.test(t.at) ? t.at : null };
    }) };
  }

  var api = { MONTH_STEP: MONTH_STEP, defaults: defaults, quickParse: quickParse, add: add, complete: complete, applyTicked: applyTicked, uncomplete: uncomplete, remove: remove,
    find: find, groups: groups, moveOverdueToToday: moveOverdueToToday, tidy: tidy, doneInLast: doneInLast, advice: advice,
    nextDue: nextDue, validate: validate, iso: iso, addDays: addDays, reminders: reminders, alarmLines: alarmLines, openTimed: openTimed, firstDue: firstDue, remindIn: remindIn, fmtTime: fmtTime };
  root.TodoCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);

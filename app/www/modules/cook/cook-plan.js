/* Cooking planner (#cook/chat and the Week page): who is eating, a chat with Claude about the week (task cook-chat),
   per-meal nutrition estimates for each person, and the week's nutrition per person against general daily guides.
   Pure logic (no DOM), stored inside wl.cook.v1 as `planner`. Loaded after cook-core.js; required by its validate().
   General everyday food guidance only, never medical or paediatric nutrition advice. */
(function (root) {
  'use strict';
  var WLD = root.WLDates || require('../../lib/dates.js');
  var iso = WLD.iso, addDays = WLD.addDays, isDate = WLD.isDate;
  function K() { return root.CookCore || require('./cook-core.js'); }

  var MEALS = ['breakfast', 'lunch', 'dinner'];
  var THAW_KEY = /^thaw\d{0,2}$/; // 788: cooked food thawed from the freezer: '<day>|thaw', '<day>|thaw2', ...
  var SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'];

  /* Every nutrient the planner charts. `limit`: a most-per-day, not a goal (sodium). */
  var KEYS = ['kcal', 'pro', 'carb', 'fat', 'fib', 'iron', 'ca', 'vitc', 'k', 'vita', 'vitd', 'zinc', 'b12', 'fol', 'dha', 'na'];
  var META = {
    kcal: { label: 'Energy', unit: 'kcal', dec: 0, group: 'macro' },
    pro:  { label: 'Protein', unit: 'g', dec: 0, group: 'macro' },
    carb: { label: 'Carbs', unit: 'g', dec: 0, group: 'macro' },
    fat:  { label: 'Fat', unit: 'g', dec: 0, group: 'macro' },
    fib:  { label: 'Fibre', unit: 'g', dec: 0, group: 'macro' },
    iron: { label: 'Iron', unit: 'mg', dec: 1, group: 'mineral' },
    ca:   { label: 'Calcium', unit: 'mg', dec: 0, group: 'mineral' },
    zinc: { label: 'Zinc', unit: 'mg', dec: 1, group: 'mineral' },
    k:    { label: 'Potassium', unit: 'mg', dec: 0, group: 'mineral' },
    vita: { label: 'Vitamin A', unit: 'µg', dec: 0, group: 'vitamin' },
    vitc: { label: 'Vitamin C', unit: 'mg', dec: 0, group: 'vitamin' },
    vitd: { label: 'Vitamin D', unit: 'µg', dec: 1, group: 'vitamin' },
    b12:  { label: 'Vitamin B12', unit: 'µg', dec: 1, group: 'vitamin' },
    fol:  { label: 'Folate', unit: 'µg', dec: 0, group: 'vitamin' },
    dha:  { label: 'Omega-3 (DHA)', unit: 'mg', dec: 0, group: 'fat' },
    na:   { label: 'Sodium', unit: 'mg', dec: 0, group: 'limit', limit: true }
  };
  var MAX = { kcal: 5000, pro: 400, carb: 700, fat: 300, fib: 120, iron: 100, ca: 5000, vitc: 2000, k: 10000, vita: 10000, vitd: 250, zinc: 100, b12: 200, fol: 3000, dha: 5000, na: 10000 };

  /* Kinds of eater, with general daily reference amounts (US/Canada DRIs; DHA from EFSA's general advice; sodium is
     the most per day). A rough everyday guide only. `share`: how much of a standard adult serving they eat. */
  var KINDS = {
    'adult-m': { label: 'Man', share: 1, t: { kcal: 2400, pro: 60, carb: 300, fat: 80, fib: 34, iron: 8, ca: 1000, vitc: 90, k: 3400, vita: 900, vitd: 15, zinc: 11, b12: 2.4, fol: 400, dha: 250, na: 2300 } },
    'adult-f': { label: 'Woman', share: 0.85, t: { kcal: 2000, pro: 50, carb: 250, fat: 67, fib: 25, iron: 18, ca: 1000, vitc: 75, k: 2600, vita: 700, vitd: 15, zinc: 8, b12: 2.4, fol: 400, dha: 250, na: 2300 } },
    'teen':    { label: 'Teen (9–18)', share: 0.9, t: { kcal: 2200, pro: 46, carb: 280, fat: 73, fib: 28, iron: 11, ca: 1300, vitc: 65, k: 2500, vita: 700, vitd: 15, zinc: 9, b12: 2.0, fol: 350, dha: 250, na: 2300 } },
    'kid':     { label: 'Child (4–8)', share: 0.6, t: { kcal: 1400, pro: 19, carb: 180, fat: 50, fib: 20, iron: 10, ca: 1000, vitc: 25, k: 2300, vita: 400, vitd: 15, zinc: 5, b12: 1.2, fol: 200, dha: 150, na: 1500 } },
    'toddler': { label: 'Toddler (1–3)', share: 0.35, t: { kcal: 900, pro: 13, carb: 130, fat: 35, fib: 14, iron: 7, ca: 700, vitc: 15, k: 2000, vita: 300, vitd: 15, zinc: 3, b12: 0.9, fol: 150, dha: 100, na: 1200 } }
  };
  var KIND_IDS = Object.keys(KINDS);
  /* How much of a day's food each slot carries, per kind (a toddler eats a lot of it as snacks and milk). */
  var SLOT_SHARE = {
    adult: { breakfast: 0.25, lunch: 0.3, dinner: 0.35, snack: 0.1 },
    toddler: { breakfast: 0.22, lunch: 0.22, dinner: 0.22, snack: 0.34 }
  };
  function slotShare(kind) { return kind === 'toddler' || kind === 'kid' ? SLOT_SHARE.toddler : SLOT_SHARE.adult; }

  var COUNTED = ['planned', 'made', 'custom', 'leftovers'];
  var OUT_LABEL = { mama: 'Mama cooks', out: 'Out / party', skipped: 'Not making' };

  function defaults() {
    return {
      people: [
        { id: 'me', name: 'You', kind: 'adult-m', eats: true },
        { id: 'mama', name: 'Mama', kind: 'adult-f', eats: true },
        { id: 'child', name: '{child}', kind: 'toddler', eats: true }
      ],
      household: '',   // free text from the chat ("Lola eats with us on Sundays")
      chat: [],        // {id, who: 'me'|'claude', text, at, chips?, photo? (preview data: URL, or true), img? (899: the photo sent, until Claude answers)}
      waiting: null,   // {id (cloud request id or 'pc'), at, text}
      meals: {},       // 'YYYY-MM-DD|meal' -> {title, adult: {...}, child: {...}} (Claude's estimates per serving)
      days: {},        // 'YYYY-MM-DD' -> {out: bool, note, snack: {title, adult, child}}
      guests: {},      // 'YYYY-MM-DD|meal' -> extra people eating (number)
      cooked: [],      // 655: cooked food in the fridge {key: 'YYYY-MM-DD|meal', title, servings (0 = none left), made: date}
      chartWho: 'child',
      unread: false,   // a reply arrived while he was elsewhere (Home's Cooking card says so)
      updated: null
    };
  }

  function num(v, k) {
    var x = +v;
    if (!isFinite(x) || x < 0) return null;
    x = Math.min(MAX[k], x);
    var d = META[k].dec;
    return d ? Math.round(x * 10) / 10 : Math.round(x);
  }
  /* A per-serving estimate from Claude, cleaned: the known keys only, sane amounts; null when it has no energy. */
  function cleanEst(o) {
    if (!o || typeof o !== 'object') return null;
    var out = {}, any = false;
    KEYS.forEach(function (k) { var v = num(o[k], k); if (v != null) { out[k] = v; if (v > 0) any = true; } });
    if (!any || !(out.kcal > 0)) return null;
    // calories roughly agree with the macros when they are given (same check as the food log's estimates)
    var m = 4 * (out.pro || 0) + 4 * (out.carb || 0) + 9 * (out.fat || 0);
    if (Math.abs(out.kcal - m) > 0.45 * Math.max(out.kcal, m) && (m >= 60 || out.kcal >= 120)) return null;
    return out;
  }
  function cleanText(t, n) { return typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, n) : ''; }
  function cleanMultiline(t, n) { return typeof t === 'string' ? t.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, n) : ''; }

  function cleanPeople(list) {
    var seen = {}, out = [];
    (Array.isArray(list) ? list : []).slice(0, 10).forEach(function (p, i) {
      if (!p || typeof p !== 'object') return;
      var name = cleanText(p.name, 30); if (!name) return;
      var id = cleanText(p.id, 20).toLowerCase().replace(/[^a-z0-9-]/g, '') || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || ('p' + i);
      if (seen[id]) id = id + i;
      seen[id] = 1;
      out.push({ id: id, name: name, kind: KINDS[p.kind] ? p.kind : 'adult-f', eats: p.eats !== false });
    });
    return out;
  }

  var CHAT_MAX = 80, CHAT_FULL = 30, CHAT_SHORT = 600;
  // 899: photos in the chat. The preview (a small JPEG data: URL) stays on the newest 8 photo messages (older ones keep
  // only "there was a photo"); the photo itself (base64 JPEG, as the fridge photo) is kept only on the newest message
  // that has one, and only until Claude answers (dropChatImages), so storage and the sync file stay small.
  var THUMB_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/, IMG_RE = /^[A-Za-z0-9+\/=]+$/, THUMB_MAX = 30000, IMG_MAX = 750000, THUMBS_KEPT = 8;
  function cleanThumb(t) { return typeof t === 'string' && t.length <= THUMB_MAX && THUMB_RE.test(t) ? t : (t ? true : null); }
  function cleanImg(t) { return typeof t === 'string' && t.length >= 16 && t.length <= IMG_MAX && IMG_RE.test(t) ? t : null; }
  // 639: keep the newest 30 chat messages whole; older ones trim to 600 chars so 80 long messages never crowd WebView storage
  function trimChat(chat) {
    if (chat.length > CHAT_MAX) chat.splice(0, chat.length - CHAT_MAX);
    var cutBefore = chat.length - CHAT_FULL;
    for (var i = 0; i < cutBefore; i++) {
      var m = chat[i];
      if (m && typeof m.text === 'string' && m.text.length > CHAT_SHORT) {
        m.text = m.text.slice(0, CHAT_SHORT).replace(/\s+$/, '');
        m.cut = true;
      }
    }
    var thumbs = 0, img = false;
    for (var j = chat.length - 1; j >= 0; j--) {
      var c = chat[j]; if (!c) continue;
      if (typeof c.photo === 'string' && ++thumbs > THUMBS_KEPT) c.photo = true;
      if (c.img) { if (img) delete c.img; img = true; }
    }
  }

  function validate(s) {
    if (!s || typeof s !== 'object') return null;
    var d = defaults();
    var ppl = cleanPeople(s.people); if (ppl.length) d.people = ppl;
    d.household = cleanText(s.household, 400);
    (Array.isArray(s.chat) ? s.chat : []).slice(-CHAT_MAX).forEach(function (m) {
      if (!m || (m.who !== 'me' && m.who !== 'claude') || isNaN(Date.parse(m.at))) return;
      var text = cleanMultiline(m.text, 3000); if (!text) return;
      var x = { id: cleanText(m.id, 40) || ('m' + Date.parse(m.at).toString(36)), who: m.who, text: text, at: new Date(m.at).toISOString() };
      var ch = (Array.isArray(m.chips) ? m.chips : []).map(function (c) { return cleanText(c, 80); }).filter(Boolean).slice(0, 4);
      if (ch.length) x.chips = ch;
      if (m.err) x.err = true;
      if (m.cut) x.cut = true;
      if (m.planned) x.planned = true;
      if (m.who === 'me') {
        var ph = cleanThumb(m.photo); if (ph) x.photo = ph;
        var im = cleanImg(m.img); if (im) { x.img = im; if (!x.photo) x.photo = true; }
      }
      d.chat.push(x);
    });
    trimChat(d.chat);
    if (s.waiting && typeof s.waiting === 'object' && !isNaN(Date.parse(s.waiting.at))) {
      d.waiting = { id: cleanText(s.waiting.id, 60), at: new Date(s.waiting.at).toISOString(), text: cleanText(s.waiting.text, 300) };
    }
    Object.keys(s.meals && typeof s.meals === 'object' ? s.meals : {}).sort().slice(-120).forEach(function (key) {
      var m = s.meals[key], p = key.split('|');
      if (!m || !isDate(p[0]) || MEALS.indexOf(p[1]) < 0) return;
      var a = cleanEst(m.adult), c = cleanEst(m.child);
      if (!a && !c) return;
      d.meals[key] = { title: cleanText(m.title, 120) };
      if (a) d.meals[key].adult = a;
      if (c) d.meals[key].child = c;
    });
    Object.keys(s.days && typeof s.days === 'object' ? s.days : {}).sort().slice(-40).forEach(function (day) {
      var x = s.days[day]; if (!isDate(day) || !x || typeof x !== 'object') return;
      var o = {};
      if (x.out) o.out = true;
      if (x.light === true) o.light = true; // 842
      var note = cleanText(x.note, 120); if (note) o.note = note;
      if (x.holiday && typeof x.holiday === 'object' && HOLIDAY_KINDS.indexOf(x.holiday.kind) >= 0 && holidayDay(day)) { // 833
        o.holiday = { kind: x.holiday.kind }; var hn = cleanText(x.holiday.note, 120); if (hn) o.holiday.note = hn;
      }
      if (x.snack && typeof x.snack === 'object') {
        var sn = { title: cleanText(x.snack.title, 160) };
        var sa = cleanEst(x.snack.adult), sc = cleanEst(x.snack.child);
        if (sa) sn.adult = sa;
        if (sc) sn.child = sc;
        var si = cleanSnackIngs(x.snack.ingredients); if (si.length) sn.ingredients = si;
        if (sn.title) o.snack = sn;
      }
      if (Object.keys(o).length) d.days[day] = o;
    });
    Object.keys(s.guests && typeof s.guests === 'object' ? s.guests : {}).slice(-80).forEach(function (key) {
      var p = key.split('|'), n = Math.round(+s.guests[key]);
      if (isDate(p[0]) && MEALS.indexOf(p[1]) >= 0 && n > 0 && n <= 30) d.guests[key] = n;
    });
    d.cooked = cleanCooked(s.cooked);
    if (isDate(s.smallerHide)) d.smallerHide = s.smallerHide;
    var sdl = cleanSmallerDishes(s.smallerDishes); if (sdl.length) d.smallerDishes = sdl; // 840
    if (typeof s.chartWho === 'string') d.chartWho = cleanText(s.chartWho, 20);
    d.unread = s.unread === true;
    d.updated = typeof s.updated === 'string' && !isNaN(Date.parse(s.updated)) ? s.updated : null;
    return d;
  }

  function get(state) {
    if (!state.planner || typeof state.planner !== 'object') state.planner = defaults();
    var p = state.planner;
    if (!Array.isArray(p.people) || !p.people.length) p.people = defaults().people;
    ['meals', 'days', 'guests'].forEach(function (k) { if (!p[k] || typeof p[k] !== 'object') p[k] = {}; });
    if (!Array.isArray(p.chat)) p.chat = [];
    if (!Array.isArray(p.cooked)) p.cooked = [];
    return p;
  }

  /* ---- 655: cooked food in the fridge ----
     After "Made it" on a lunch or dinner he says how many servings are left (0 = none, so it isn't asked again).
     Cooked food keeps about 3 days in the fridge (eat by = made + 3); past that it's shown as one to throw out. */
  // 693: eaten entries (servings 0) stay up to COOKED_KEEP days for 684's "dinners keep leaving 2+ servings"; a cap that
  // drops eaten ones first, so a dish still in the fridge is never pushed out
  var COOKED_DAYS = 3, COOKED_MAX = 30, COOKED_KEEP = 21;
  function capCooked(list) {
    while (list.length > COOKED_MAX) {
      var i = -1;
      for (var j = list.length - 1; j >= 0; j--) if (!(list[j].servings > 0) && (i < 0 || list[j].made < list[i].made)) i = j;
      if (i < 0) for (j = list.length - 1; j >= 0; j--) if (i < 0 || list[j].made < list[i].made) i = j;
      list.splice(i, 1);
    }
    return list;
  }
  function cleanCooked(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (c) {
      if (!c || typeof c !== 'object' || out.length >= 3 * COOKED_MAX) return;
      var key = typeof c.key === 'string' ? c.key : '', kp = key.split('|');
      if (!isDate(kp[0]) || (MEALS.indexOf(kp[1]) < 0 && !THAW_KEY.test(kp[1])) || !isDate(c.made)) return; // 788: thawed from the freezer
      var n = Math.round(+c.servings); if (!(n >= 0 && n <= 20)) return;
      if (out.some(function (o) { return o.key === key; })) return;
      var rec = { key: key, title: cleanText(c.title, 120) || 'Cooked food', servings: n, made: c.made };
      var l0 = Math.round(+c.left0); if (l0 >= 0 && l0 <= 20) rec.left0 = l0; // 684: what he said was left at first
      var wn = Math.round(+c.wasted); if (wn >= 1 && wn <= 20 && isDate(c.goneOn)) { rec.wasted = wn; rec.goneOn = c.goneOn; } // 836
      out.push(rec);
    });
    return capCooked(out);
  }
  function clearTakenFrom(state, key) {
    var days = state && state.plan && state.plan.days;
    if (!days || !key) return;
    Object.keys(days).forEach(function (d) {
      var day = days[d]; if (!day || typeof day !== 'object') return;
      MEALS.forEach(function (m) { var s = day[m]; if (s && s.cookedTaken && s.from === key) delete s.cookedTaken; });
    });
  }
  function setCooked(state, date, meal, title, servings, now) {
    if (!isDate(date) || MEALS.indexOf(meal) < 0) return null;
    var p = get(state), key = date + '|' + meal, n = Math.max(0, Math.min(20, Math.round(+servings) || 0));
    clearTakenFrom(state, key);
    p.cooked = p.cooked.filter(function (c) { return c.key !== key; });
    // 791: a "From the freezer" meal: the dish's own name (as it was on the shelf), not 'From the freezer: ...'
    var sl = state.plan && state.plan.days && state.plan.days[date] && state.plan.days[date][meal];
    if (freezerDish(title)) title = sl && sl.thawed && sl.thawed.title || freezerDish(title);
    var rec = { key: key, title: cleanText(title, 120) || 'Cooked food', servings: n, made: date, left0: n };
    p.cooked.unshift(rec);
    capCooked(p.cooked);
    return rec;
  }
  // 685: the dish wasn't made after all (Back to plan, Skip, or a made meal changed to Mama / Out / Leftovers):
  // its fridge entry goes, and leftovers meals that took a serving of it no longer point at it
  function dropCooked(state, key) {
    var p = get(state), before = p.cooked.length;
    p.cooked = p.cooked.filter(function (c) { return c.key !== key; });
    clearTakenFrom(state, key);
    return p.cooked.length !== before;
  }
  function cookedAsked(state, date, meal) { var key = date + '|' + meal; return get(state).cooked.some(function (c) { return c.key === key; }); }
  // one serving eaten (n), or all of it gone (n = 'all'); returns the servings left, or null when there's no such food
  function eatCooked(state, key, n) {
    var c = get(state).cooked.filter(function (x) { return x.key === key; })[0];
    if (!c) return null;
    c.servings = n === 'all' ? 0 : Math.max(0, c.servings - (Math.round(+n) || 1));
    if (n === 'all') clearTakenFrom(state, key);
    return c.servings;
  }
  /* 849: his chat message says meals leave too much ("so many leftovers", "we don't eat that much", "smaller portions") */
  var TOO_MUCH_RE = /\b(?:so|too) (?:many|much) (?:left ?overs?|food left)\b|\btoo much food\b|\b(?:so|too) much (?:is )?left(?: ?over)?\b|\bdon[\u2019']?t eat (?:that|so|as) much\b|\b(?:smaller|less|fewer) (?:portions?|servings|meals|leftovers)\b|\bcook (?:less|smaller)\b|\b(?:make|making|cook|cooking) (?:too|so) much\b|\bnot (?:so|as) many leftovers\b|\bleftovers? every ?time\b/i;
  function tooMuchFood(text) { return TOO_MUCH_RE.test(String(text || '').replace(/\s+/g, ' ')); }
  /* 836: the week's waste: cooked servings tapped Gone uneaten this week (Mon-Sun) and last week, and use-soon fridge
     items (not frozen, not out) whose day passed this week and are still listed. {servings, lastWeek, items} */
  function wasteCount(state, now) {
    var Kc = K(), wk = Kc.weekDays(now)[0], prev = addDays(wk, -7), next = addDays(wk, 7), today = iso(now), out = { servings: 0, lastWeek: 0, items: 0 };
    get(state).cooked.forEach(function (c) {
      if (!(c.wasted > 0) || !isDate(c.goneOn)) return;
      if (c.goneOn >= wk && c.goneOn < next) out.servings += c.wasted;
      else if (c.goneOn >= prev && c.goneOn < wk) out.lastWeek += c.wasted;
    });
    (state.pantry || []).forEach(function (x) {
      if (x && x.status !== 'out' && x.cat !== 'frozen' && isDate(x.expires) && x.expires >= wk && x.expires < today) out.items++;
    });
    return out;
  }
  /* 840: dishes he chose to cook at 3/4 (planner.smallerDishes: titles, newest last, at most SMALLER_MAX) */
  var SMALLER_MAX = 12, WASTE_DAYS = 21;
  function lowTitle(x) { return String(x || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function cleanSmallerDishes(list) {
    var out = [], seen = {};
    (Array.isArray(list) ? list : []).forEach(function (x) {
      var t = cleanText(x, 120), k = lowTitle(t);
      if (!t || !k || seen[k]) return;
      seen[k] = 1; out.push(t);
    });
    return out.slice(-SMALLER_MAX);
  }
  function setDishSmaller(state, title, on) {
    var p = get(state), t = cleanText(String(title || '').replace(/^Leftovers:\s*/i, ''), 120), k = lowTitle(t);
    if (!k) return false;
    var l = cleanSmallerDishes(p.smallerDishes).filter(function (x) { return lowTitle(x) !== k; });
    if (on) l.push(t);
    l = l.slice(-SMALLER_MAX);
    if (l.length) p.smallerDishes = l; else delete p.smallerDishes;
    return true;
  }
  /* 840: the dish thrown out most in the last 3 weeks (each Gone with servings still there is one time; at least 2
     times), the most recent first on a tie: {title, times, chosen} or null */
  function mostWasted(state, now) {
    var since = addDays(iso(now), -WASTE_DAYS), by = {};
    get(state).cooked.forEach(function (c) {
      if (!(c.wasted > 0) || !isDate(c.goneOn) || c.goneOn < since) return;
      var k = lowTitle(c.title); if (!k) return;
      var b = by[k] || (by[k] = { title: c.title, times: 0, last: '' });
      b.times++;
      if (c.goneOn > b.last) { b.last = c.goneOn; b.title = c.title; }
    });
    var best = null;
    Object.keys(by).forEach(function (k) {
      var b = by[k];
      if (b.times >= 2 && (!best || b.times > best.times || (b.times === best.times && b.last > best.last))) best = b;
    });
    if (!best) return null;
    var Kc = K();
    return { title: best.title, times: best.times, chosen: !!(Kc.dishChosenSmaller && Kc.dishChosenSmaller(state, best.title)) };
  }
  function wasteLine(state, now) {
    var w = wasteCount(state, now), bits = [];
    if (w.servings || w.lastWeek) bits.push(w.servings + ' serving' + (w.servings === 1 ? '' : 's') + ' of cooked food thrown out (' + w.lastWeek + ' last week)');
    if (w.items) bits.push(w.items + ' fridge item' + (w.items === 1 ? '' : 's') + ' past their day');
    return bits.join(', ');
  }
  // 705: all of it gone: Leftovers meals still ahead that were to eat it go back to what was planned before
  // (so it gets cooked and bought again); returns {servings, back: [{date, meal, title}]} or null
  function goneCooked(state, key, now, waste) {
    var back = [], days = state && state.plan && state.plan.days, today = iso(now), h = now.getHours();
    if (days) Object.keys(days).sort().forEach(function (d) {
      if (d < today || !days[d]) return;
      ['lunch', 'dinner'].forEach(function (m) {
        var x = days[d][m];
        if (!x || x.status !== 'leftovers' || x.from !== key || !x.cookedTaken || !x.was || x.was.leftover) return; // 711: Claude's own leftovers meal stays
        if (d === today && (m === 'lunch' ? h >= 12 : h >= 17)) return; // being eaten now, or already
        days[d][m] = { recipeId: x.was.recipeId || null, title: x.was.title || '', status: 'planned', note: '' };
        back.push({ date: d, meal: m, title: x.was.title || '' });
      });
    });
    // 836: Gone on what was still there (not eaten: it went bad or was thrown out), with the servings saved for meals
    // ahead, counts as waste that week
    var wc = waste && get(state).cooked.filter(function (x) { return x.key === key; })[0], wn = wc ? (wc.servings > 0 ? wc.servings : 0) + back.length : 0;
    if (wn > 0) { wc.wasted = Math.min(20, (wc.wasted || 0) + wn); wc.goneOn = iso(now); }
    var left = eatCooked(state, key, 'all');
    return left == null && !back.length ? null : { servings: left || 0, back: back };
  }
  // 660: Leftovers slot takes 1 serving from planner.cooked only if servings > 0 (marking cookedTaken), and restores 1 if untoggled/changed
  function takeCookedForSlot(state, slot) {
    if (!slot || !slot.from) return 0;
    var c = get(state).cooked.filter(function (x) { return x.key === slot.from; })[0];
    if (!c || !(c.servings > 0)) { delete slot.cookedTaken; return 0; }
    c.servings = c.servings - 1;
    slot.cookedTaken = true;
    return 1;
  }
  // 690: a Leftovers meal that eats cooked food from the fridge (one that took a serving, or whose dish is still listed)
  function fromFridge(state, slot) {
    if (!slot || slot.status !== 'leftovers' || !slot.from) return false;
    if (slot.cookedTaken) return true;
    return get(state).cooked.some(function (x) { return x.key === slot.from && x.servings > 0; });
  }
  function releaseCookedForSlot(state, slot) {
    if (!slot || !slot.cookedTaken || !slot.from) { if (slot) delete slot.cookedTaken; return false; }
    var key = slot.from;
    delete slot.cookedTaken;
    var c = get(state).cooked.filter(function (x) { return x.key === key; })[0];
    if (!c) return false;
    c.servings = Math.min(20, (Math.round(+c.servings) || 0) + 1);
    return true;
  }
  /* 682: eat what's cooked before cooking more. For each dish in the fridge (or just `opts.key`), the next lunch or
     dinner still ahead and still only offline-planned (not one he set, Claude planned with him, or a batch meal) becomes
     "Leftovers" of it, up to its eat-by: one meal, or two when there are servings for two meals of the adults eating.
     Each takes a serving (takeCookedForSlot), so untoggling gives it back. Returns [{date, meal, title}]. */
  function planCookedFirst(state, now, opts) {
    opts = opts || {};
    var plan = state && state.plan, out = [];
    if (!plan || !plan.days) return out;
    var p = get(state), today = iso(now), h = now.getHours(), Kc = K();
    var adults = Math.max(1, eaters(state).filter(function (q) { return q.kind !== 'toddler'; }).length);
    var claimed = {};
    cookedList(state, now).forEach(function (c) {
      if (c.old || !(c.servings > 0) || (opts.key && c.key !== opts.key)) return;
      var kp = c.key.split('|'), src = plan.days[kp[0]] && plan.days[kp[0]][kp[1]];
      // meals already planned as leftovers of it (by him, or an earlier call) count toward it
      var want = (c.servings >= 2 * adults ? 2 : 1) - Object.keys(plan.days).filter(function (d) {
        return d >= today && MEALS.some(function (m) { var x = plan.days[d][m]; return x && x.status === 'leftovers' && x.from === c.key; });
      }).reduce(function (a, d) { return a + MEALS.filter(function (m) { var x = plan.days[d][m]; return x && x.status === 'leftovers' && x.from === c.key; }).length; }, 0);
      // 833: on the light days after Christmas (27-30 Dec) every serving left goes on a meal there, not only one or two
      for (var d = today; d <= c.eatBy; d = addDays(d, 1)) {
        var day = plan.days[d], light = Kc.isLightDay ? Kc.isLightDay(state, d) : Kc.lightDay && Kc.lightDay(d); // 842: his Light days too
        if (!day || (want <= 0 && !light)) continue;
        ['lunch', 'dinner'].forEach(function (meal) {
          if (want <= 0 && !light) return;
          var k = d + '|' + meal;
          if (claimed[k]) return;
          if (d === today && (meal === 'lunch' ? h >= 12 : h >= 17)) return; // already past (or being cooked now)
          if (d === kp[0] && MEALS.indexOf(meal) <= MEALS.indexOf(kp[1])) return;
          var cur = day[meal];
          if (!cur || cur.status !== 'planned' || cur.marked || cur.leftover || cur.cookDays > 1) return;
          if (/^ai-/.test(cur.recipeId || '') || p.meals[k] || p.days[d] && p.days[d].out) return;
          var slot = {
            recipeId: (src && src.recipeId) || null, title: (src && src.title || c.title).replace(/^Leftovers:\s*/i, ''),
            status: 'leftovers', note: '', from: c.key, was: { recipeId: cur.recipeId || null, title: cur.title || '' }
          };
          day[meal] = slot;
          if (!takeCookedForSlot(state, slot)) { day[meal] = cur; return; }
          claimed[k] = true; want--;
          out.push({ date: d, meal: meal, title: slot.title });
        });
      }
    });
    return out;
  }
  /* 684: dinners keep leaving 2+ servings (3 of the last 5 he answered "Any left over?" for, in the last 3 weeks):
     suggest cooking smaller, unless he already does or hid the suggestion in the last 14 days */
  function suggestSmaller(state, now) {
    var Kc = K(), p = get(state), today = iso(now);
    if (Kc.cookSmaller && Kc.cookSmaller(state)) return false;
    if (isDate(p.smallerHide) && p.smallerHide > today) return false;
    var since = addDays(today, -21);
    // 737: after "Not now", only dinners made since then count, so it doesn't come back on day 15 by itself
    var hidAt = isDate(p.smallerHide) ? addDays(p.smallerHide, -14) : '';
    var last = p.cooked.filter(function (c) { return /\|dinner$/.test(c.key) && c.made >= since && c.made <= today && (!hidAt || c.made > hidAt) && typeof c.left0 === 'number'; })
      .sort(function (a, b) { return a.made < b.made ? 1 : a.made > b.made ? -1 : 0; }).slice(0, 5);
    return last.filter(function (c) { return c.left0 >= 2; }).length >= 3;
  }
  function hideSmaller(state, now) { get(state).smallerHide = addDays(iso(now), 14); }
  // what's in the fridge now, oldest first: {key, title, servings, made, eatBy, daysLeft, old}
  // 696: saved = the Leftovers meals from today on that already took a serving of it ([{date, meal}]), so the list can
  // say "1 more saved for Thu lunch" and "Had some" isn't mistaken for that meal
  // 708: a meal of today whose time has gone (lunch from 3 pm, dinner from 9 pm) was eaten: no longer "saved"
  function cookedSaved(state, key, today, h) {
    var days = state && state.plan && state.plan.days, out = [];
    if (!days) return out;
    Object.keys(days).sort().forEach(function (d) {
      if (d < today || !days[d]) return;
      MEALS.forEach(function (m) {
        var x = days[d][m];
        if (!x || x.status !== 'leftovers' || !x.cookedTaken || x.from !== key) return;
        if (d === today && h != null && (m === 'breakfast' ? h >= 11 : m === 'lunch' ? h >= 15 : h >= 21)) return;
        out.push({ date: d, meal: m });
      });
    });
    return out;
  }
  // opts.withSaved (703): also a dish with every serving saved for a planned Leftovers meal (servings 0), for the lists
  /* 787: cooked food into the freezer: n servings (all of it when n is missing or covers what's left) become a Frozen
     shelf item "<dish> (cooked)" (added to one already there), frozen today, kept 90 days; all of it: the dish leaves the
     cooked list like "Gone" (Leftovers meals ahead go back to what was planned). Returns {item, servings, all, back}. */
  function freezeCooked(state, key, n, now) {
    now = now || new Date();
    var c = get(state).cooked.filter(function (x) { return x && x.key === key; })[0];
    if (!c || !(c.servings > 0)) return null;
    var want = n == null || !isFinite(+n) || +n <= 0 ? c.servings : Math.min(c.servings, Math.round(+n));
    var all = want >= c.servings, Kc = K(), name = (String(c.title || 'Cooked food').trim() + ' (cooked)').slice(0, 80);
    var norm = function (x) { return String(x || '').toLowerCase().replace(/\s+/g, ' ').trim(); };
    var item = (state.pantry || []).filter(function (x) { return x && x.cat === 'frozen' && x.status !== 'out' && norm(x.name) === norm(name); })[0];
    if (item) {
      item.qty = Math.round(((+item.qty || 0) + want) * 100) / 100; item.unit = 'serving';
      item.updated = now.toISOString();
    } else {
      item = Kc.addPantryItem(state, { name: name, qty: want, unit: 'serving', cat: 'frozen', expiresInDays: 90 }, now);
      if (!item) return null;
      item.frozenOn = iso(now);
    }
    var back = [];
    if (all) { var g = goneCooked(state, key, now); back = g && g.back || []; } else eatCooked(state, key, want);
    return { item: item, servings: want, all: all, back: back };
  }
  /* 788: a Frozen shelf "<dish> (cooked)" thawed: back on the cooked-food list (made today, its servings), off the
     Frozen shelf. Returns {key, title, servings, item, index} (item/index to put it back), or null. */
  function isCookedFrozen(item) { return !!(item && item.cat === 'frozen' && / \(cooked\)$/.test(String(item.name || ''))); }
  /* 790: a planned meal "From the freezer: <dish>" (789) -> the Frozen shelf item it eats, or null */
  function freezerItemFor(state, title) {
    var m = /^from the freezer:\s*(.+)$/i.exec(String(title || '').trim());
    if (!m) return null;
    var want = m[1].toLowerCase().replace(/\s*\(cooked\)$/, '').replace(/\s+/g, ' ').trim();
    var list = (state.pantry || []).filter(function (x) { return isCookedFrozen(x) && x.status !== 'out'; });
    var nm = function (x) { return x.name.toLowerCase().replace(/ \(cooked\)$/, '').replace(/\s+/g, ' ').trim(); };
    return list.filter(function (x) { return nm(x) === want; })[0] ||
      list.filter(function (x) { return want && (nm(x).indexOf(want) >= 0 || want.indexOf(nm(x)) >= 0); })[0] || null;
  }
  function thawCooked(state, id, now) {
    now = now || new Date();
    var list = state.pantry || [], i = list.findIndex(function (x) { return x && x.id === id; }), it = list[i];
    if (!isCookedFrozen(it)) return null;
    var p = get(state), today = iso(now), key = today + '|thaw', k = 2;
    while (p.cooked.some(function (c) { return c.key === key; })) key = today + '|thaw' + (k++);
    if (k > 99) return null;
    var n = Math.max(1, Math.min(20, Math.round(+it.qty) || 1));
    var title = cleanText(String(it.name).replace(/ \(cooked\)$/, ''), 120) || 'Cooked food';
    p.cooked.unshift({ key: key, title: title, servings: n, made: today });
    capCooked(p.cooked);
    list.splice(i, 1);
    return { key: key, title: title, servings: n, item: it, index: i };
  }
  /* 791: "Made it" on a "From the freezer: <dish>" meal eats that dish: a serving list thawed with 790's button
     (a '|thaw' entry made in the last 3 days) leaves the cooked list, or else the Frozen shelf item goes. What it took is
     kept on the slot (thawed: {from, n, title, made | frozenOn, expires}) so Back to plan / Mama cooked / an undo puts it
     back (unmadeFromFreezer). Any left over is asked as for any made meal. Returns slot.thawed, or null. */
  function freezerDish(title) {
    var m = /^from the freezer:\s*(.+)$/i.exec(String(title || '').trim());
    return m ? m[1].replace(/\s*\(cooked\)$/i, '').replace(/\s+/g, ' ').trim() : '';
  }
  function madeFromFreezer(state, date, meal, now) {
    var day = state && state.plan && state.plan.days && state.plan.days[date], slot = day && day[meal];
    var dish = slot && !slot.thawed ? freezerDish(slot.title) : '';
    if (!dish) return null;
    var p = get(state), want = dish.toLowerCase(), since = addDays(date, -COOKED_DAYS);
    var c = p.cooked.filter(function (x) {
      return x && THAW_KEY.test(String(x.key).split('|')[1] || '') && x.servings > 0 && x.made >= since && x.made <= date &&
        String(x.title).toLowerCase().replace(/\s+/g, ' ').trim() === want;
    })[0];
    if (c) {
      dropCooked(state, c.key);
      slot.thawed = { from: 'fridge', n: c.servings, title: c.title, made: c.made };
      return slot.thawed;
    }
    var it = freezerItemFor(state, slot.title);
    if (!it) return null;
    var list = state.pantry, i = list.indexOf(it);
    list.splice(i, 1);
    slot.thawed = { from: 'freezer', n: Math.max(1, Math.min(20, Math.round(+it.qty) || 1)), title: String(it.name).replace(/ \(cooked\)$/, '') };
    if (isDate(it.frozenOn)) slot.thawed.frozenOn = it.frozenOn;
    if (isDate(it.expires)) slot.thawed.expires = it.expires;
    return slot.thawed;
  }
  function unmadeFromFreezer(state, date, meal, now) {
    now = now || new Date();
    var day = state && state.plan && state.plan.days && state.plan.days[date], slot = day && day[meal], t = slot && slot.thawed;
    if (!t) return null;
    delete slot.thawed;
    var n = Math.max(1, Math.min(20, Math.round(+t.n) || 1)), title = cleanText(t.title, 80) || 'Cooked food';
    if (t.from === 'fridge') {
      var p = get(state), made = isDate(t.made) ? t.made : iso(now), key = made + '|thaw', k = 2;
      while (p.cooked.some(function (x) { return x.key === key; }) && k < 99) key = made + '|thaw' + (k++);
      p.cooked.unshift({ key: key, title: title, servings: n, made: made });
      capCooked(p.cooked);
      return { from: 'fridge', key: key };
    }
    var name = title + ' (cooked)', norm = function (x) { return String(x || '').toLowerCase().replace(/\s+/g, ' ').trim(); };
    var it = (state.pantry || []).filter(function (x) { return x && x.cat === 'frozen' && x.status !== 'out' && norm(x.name) === norm(name); })[0];
    if (it) { it.qty = Math.round(((+it.qty || 0) + n) * 100) / 100; it.updated = now.toISOString(); }
    else {
      it = K().addPantryItem(state, { name: name, qty: n, unit: 'serving', cat: 'frozen', expires: isDate(t.expires) ? t.expires : undefined, expiresInDays: isDate(t.expires) ? undefined : 90 }, now);
      if (!it) return null;
      it.frozenOn = isDate(t.frozenOn) ? t.frozenOn : iso(now);
    }
    return { from: 'freezer', item: it };
  }
  function cookedList(state, now, opts) {
    var today = iso(now), ws = opts && opts.withSaved;
    return get(state).cooked.filter(function (c) { return c.made <= today && (c.servings > 0 || ws); }).map(function (c) {
      var eatBy = addDays(c.made, COOKED_DAYS), left = Math.round((Date.parse(eatBy) - Date.parse(today)) / 864e5);
      return { key: c.key, title: c.title, servings: c.servings, made: c.made, eatBy: eatBy, daysLeft: left, old: left < 0, saved: cookedSaved(state, c.key, today, now.getHours()) };
    }).filter(function (c) { return c.servings > 0 || (c.saved.length && !c.old); }).sort(function (a, b) { return a.made < b.made ? -1 : a.made > b.made ? 1 : 0; });
  }

  /* ---- who is eating ---- */
  function setPerson(state, person) {
    var p = get(state), list = cleanPeople([person]);
    if (!list.length) return null;
    var x = list[0], i = p.people.findIndex(function (q) { return q.id === person.id; });
    if (i >= 0) { x.id = p.people[i].id; p.people[i] = x; } else {
      var id = x.id, n = 2; while (p.people.some(function (q) { return q.id === id; })) id = x.id + (n++);
      x.id = id; p.people.push(x);
    }
    return x;
  }
  function removePerson(state, id) {
    var p = get(state), before = p.people.length;
    p.people = p.people.filter(function (q) { return q.id !== id; });
    if (!p.people.length) p.people = defaults().people.slice(0, 1);
    return p.people.length !== before;
  }
  function setGuests(state, date, meal, n) {
    var p = get(state), key = date + '|' + meal;
    n = Math.max(0, Math.min(30, Math.round(+n || 0)));
    if (n) p.guests[key] = n; else delete p.guests[key];
    return n;
  }
  function eaters(state) { return get(state).people.filter(function (q) { return q.eats; }); }

  /* ---- a day out / at a party ---- */
  function markDayOut(state, date, on, note, now) {
    var Kc = K(), p = get(state);
    if (!isDate(date)) return false;
    var day = p.days[date] = p.days[date] || {};
    MEALS.forEach(function (meal) {
      var cur = state.plan && state.plan.days && state.plan.days[date] && state.plan.days[date][meal];
      if (on) {
        if (!cur || cur.status === 'planned' || cur.status === 'leftovers' || cur.status === 'custom') Kc.markSlot(state, date, meal, 'out', note || '', now);
      } else if (cur && cur.status === 'out') Kc.markSlot(state, date, meal, 'planned', '', now);
    });
    if (on) { day.out = true; if (note) day.note = cleanText(note, 120); }
    else { delete day.out; delete day.note; if (!Object.keys(day).length) delete p.days[date]; }
    return true;
  }

  /* 842: "Light day" on any day from today on (27-30 Dec already are): its planned lunch and dinner become quick
     meals and the fridge's cooked food goes on it first (all of it, as on 27-30 Dec). Off: the flag goes, the meals stay. */
  function setLightDay(state, date, on, now) {
    var Kc = K(), p = get(state);
    if (!isDate(date) || date < iso(now) || (Kc.lightDay && Kc.lightDay(date))) return false;
    var day = p.days[date] = p.days[date] || {};
    if (on) {
      day.light = true;
      if (Kc.lightenDay) Kc.lightenDay(state, date);
      planCookedFirst(state, now);
    } else {
      delete day.light;
      if (!Object.keys(day).length) delete p.days[date];
      var sd = state.plan && state.plan.days && state.plan.days[date];
      if (sd) MEALS.forEach(function (m) { if (sd[m]) delete sd[m].light; });
    }
    return true;
  }

  /* 833: 24-26 Dec (839: and 31 Dec): a Holiday mark on the day's feast (its dinner): 'home' (the feast at home: we cook), 'out' (at
     someone's place: dinner Out), 'bring' (at someone's place, bringing a dish: dinner Out, "Bringing: <note>").
     note: what's on the table / where / what we bring. kind null clears it (an Out dinner it set goes back). */
  var HOLIDAY_KINDS = ['home', 'out', 'bring'];
  function holidayDay(d) { var md = String(d || '').slice(5); return isDate(d) && ((md >= '12-24' && md <= '12-26') || md === '12-31'); } // 839: and Media Noche
  function holidayOutNote(kind, note) { return kind === 'bring' ? 'Bringing: ' + (note || 'a dish') : (note || 'Holiday party'); }
  /* 833: a short Noche Buena list: the Filipino family dishes among the built-in recipes and the ones Claude wrote for
     him (never invented here), pancit first (long life), at most 6 */
  var FEAST_ORDER = ['pancit', 'adobo', 'sinigang', 'tinola'];
  function feastDishes(state) {
    var Kc = K(), own = state && state.aiRecipes && typeof state.aiRecipes === 'object' ? Object.keys(state.aiRecipes).map(function (k) { return state.aiRecipes[k]; }) : [];
    var rank = function (r) { var i = FEAST_ORDER.indexOf(r.id); return i < 0 ? 99 : i; };
    return (Kc.RECIPES || []).concat(own).filter(function (r) { return r && r.id && r.title && r.filipino && r.meal !== 'breakfast' && r.meal !== 'snack'; })
      .sort(function (a, b) { return rank(a) - rank(b); }).slice(0, 6);
  }
  /* 838: the recipe a "Bringing a dish" note names ("pancit to Lola's", "Chicken adobo"): every word of the dish (before
     " to <place>") is in a recipe's title, or it is the recipe's id; Filipino family dishes first. null when none. */
  var BRING_STOP = ['a', 'an', 'the', 'some', 'our', 'my', 'of', 'and', 'with', 'big', 'tray', 'pot', 'batch'];
  function bringRecipe(state, note) {
    var dish = String(note || '').toLowerCase().replace(/\s+(?:to|for|at)\s+.*$/, '').replace(/[^a-z\s]/g, ' ');
    var words = dish.split(/\s+/).filter(function (w) { return w.length >= 3 && BRING_STOP.indexOf(w) < 0; });
    if (!words.length) return null;
    var own = state && state.aiRecipes && typeof state.aiRecipes === 'object' ? Object.keys(state.aiRecipes).map(function (k) { return state.aiRecipes[k]; }) : [];
    var hits = (K().RECIPES || []).concat(own).filter(function (r) {
      if (!r || !r.title || !Array.isArray(r.ingredients) || r.meal === 'breakfast' || r.meal === 'snack') return false;
      if (r.id === words.join('-')) return true;
      var tw = r.title.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/);
      return words.every(function (w) { return tw.indexOf(w) >= 0 || tw.indexOf(w.replace(/s$/, '')) >= 0; });
    });
    hits.sort(function (a, b) { return (b.filipino ? 1 : 0) - (a.filipino ? 1 : 0); });
    return hits[0] || null;
  }
  function shortTitle(r) { return String(r && r.title || '').replace(/\s*\([^)]*\)\s*$/, '').trim(); }
  function setHoliday(state, date, kind, note, now) {
    var Kc = K(), p = get(state);
    if (!holidayDay(date) || (kind && HOLIDAY_KINDS.indexOf(kind) < 0)) return false;
    Kc.ensureWeekPlan(state, now);
    var day = p.days[date] = p.days[date] || {}, prev = day.holiday && day.holiday.kind;
    var cur = state.plan && state.plan.days && state.plan.days[date] && state.plan.days[date].dinner;
    var wasOut = (prev === 'out' || prev === 'bring') && cur && cur.status === 'out';
    note = cleanText(note, 120);
    if (!kind) {
      if (wasOut) Kc.markSlot(state, date, 'dinner', 'planned', '', now);
      delete day.holiday; if (!Object.keys(day).length) delete p.days[date];
      return true;
    }
    day.holiday = { kind: kind }; if (note) day.holiday.note = note;
    if (kind === 'home') { if (wasOut) Kc.markSlot(state, date, 'dinner', 'planned', '', now); }
    else if (!cur || ['planned', 'leftovers', 'custom', 'out'].indexOf(cur.status) >= 0) Kc.markSlot(state, date, 'dinner', 'out', holidayOutNote(kind, note), now);
    return true;
  }

  /* ---- nutrition of one slot for one person ---- */
  function portionOf(kind) { return (KINDS[kind] || KINDS['adult-f']).share; }
  function scaled(est, mult) {
    var o = {}; KEYS.forEach(function (k) { if (est && est[k] != null) o[k] = est[k] * mult; }); return o;
  }
  /* What one person gets from a plan slot: {est, source} or null when it isn't eaten at home or isn't known. */
  function slotEstimate(state, date, meal, kind) {
    var Kc = K(), p = get(state), CN = Kc.nutri;
    var child = kind === 'toddler';
    if (meal === 'snack') {
      var sn = p.days[date] && !p.days[date].out && p.days[date].snack;
      if (!sn) return null;
      if (child && sn.child) return { est: sn.child, source: 'claude' };
      if (sn.adult) return { est: scaled(sn.adult, child ? 0.35 : portionOf(kind)), source: 'claude' };
      return null;
    }
    var slot = state.plan && state.plan.days && state.plan.days[date] && state.plan.days[date][meal];
    if (!slot || COUNTED.indexOf(slot.status) < 0) return null;
    var key = slot.status === 'leftovers' && slot.from ? slot.from : date + '|' + meal;
    var mine = p.meals[key];
    if (mine && mine.title === slot.title) {
      if (child && mine.child) return { est: mine.child, source: 'claude' };
      if (mine.adult) return { est: scaled(mine.adult, child ? 0.35 : portionOf(kind)), source: 'claude' };
    }
    if (slot.leftover && slot.recipeId && state.plan && state.plan.days && (meal === 'lunch' || meal === 'dinner')) {
      var days = Kc.weekDays(new Date(date + 'T12:00:00')), order = [];
      days.forEach(function (d) { ['lunch', 'dinner'].forEach(function (m) { order.push(d + '|' + m); }); });
      var at = order.indexOf(date + '|' + meal);
      for (var i = at - 1; i >= 0 && i >= at - 6; i--) {
        var sk = order[i], sp = sk.split('|'), sd = state.plan.days[sp[0]], ss = sd && sd[sp[1]];
        if (!ss || ss.leftover || ss.recipeId !== slot.recipeId) continue;
        var se = p.meals[sk];
        if (se && se.title === ss.title) {
          if (child && se.child) return { est: se.child, source: 'claude' };
          if (se.adult) return { est: scaled(se.adult, child ? 0.35 : portionOf(kind)), source: 'claude' };
        }
        break;
      }
    }
    var base = slot.recipeId && CN && CN.RECIPE_NUTRI && CN.RECIPE_NUTRI[slot.recipeId];
    if (base) return { est: scaled(base, child ? (CN.CHILD_PORTION_BASE || 0.35) : portionOf(kind)), source: 'recipe' };
    return null;
  }

  function targetsFor(state, person) {
    var t = Object.assign({}, (KINDS[person.kind] || KINDS['adult-f']).t);
    // his own Food log targets (and {child}'s) win where he set them
    var CN = K().nutri;
    if (CN && (person.id === 'me' || person.id === 'child')) {
      var own = CN.cleanTargets(state.targets && state.targets[person.id], person.id);
      CN.NUTRI_KEYS.forEach(function (k) { t[k] = own[k]; });
    }
    return t;
  }

  /* 567: a meal on a day before today only counts in the week's nutrition if it was explicitly marked (made, Cook,
     leftovers, custom, swapped, or named to Claude for that day) or logged in the food log — never an untouched
     offline auto-plan slot from before he started planning this week. */
  function hasLog(state, date, meal) {
    return (state.logs || []).some(function (l) { return l && l.date === date && l.meal === meal; });
  }
  function pastSlotConfirmed(state, date, meal, slot) {
    if (!slot) return false;
    if (slot.status === 'made' || slot.status === 'custom' || slot.status === 'leftovers' || slot.marked === true) return true;
    return hasLog(state, date, meal);
  }

  /* The week's nutrition for one person: per nutrient the amount from the meals counted, against the daily guide
     scaled to the share of the day those meals carry (a meal out or Mama's cooking is left out of both, so it never
     reads as a gap). Also per day, and what was left out. */
  /* 579: what he logged for a meal ("Log what we ate", the food log) is what was really eaten: for him ('me') and
     {child} it replaces the plan's estimate, also for a meal out or Mama's. Summed over that meal's log entries the
     estimator recognises; null when there are none. Only the food log's nutrients (kcal..potassium) are known. */
  function logEstimate(state, date, meal, person) {
    var Kc = K(), CN = Kc.nutri;
    var who = person.id === 'me' ? 'me' : person.id === 'child' ? 'child' : null;
    if (!who || !CN || !CN.estimateEntry || !Array.isArray(state.logs)) return null;
    var est = null;
    state.logs.forEach(function (x) {
      if (!x || x.who !== who || x.date !== date || x.meal !== meal) return;
      var e = CN.estimateEntry(x, state.customFoods, Kc.RECIPES);
      if (!e || !e.matched) return;
      if (!est) est = {};
      Object.keys(e.nutri).forEach(function (k) { if (KEYS.indexOf(k) >= 0) est[k] = (est[k] || 0) + (+e.nutri[k] || 0); });
    });
    return est ? { est: est, source: 'log' } : null;
  }

  function weekNutrition(state, personId, now) {
    var Kc = K(), p = get(state);
    var person = p.people.filter(function (q) { return q.id === personId; })[0] || p.people[0];
    var ref = now || new Date(), todayIso = iso(ref);
    var days = Kc.weekDays(ref), share = slotShare(person.kind), tg = targetsFor(state, person);
    var val = {}, tgt = {}, left = { mama: 0, out: 0, skipped: 0, unknown: 0, past: 0 }, counted = 0, outDays = 0, logged = 0;
    KEYS.forEach(function (k) { val[k] = 0; tgt[k] = 0; });
    var perDay = days.map(function (date) {
      var dv = {}, dt = {}, dayShare = 0, past = date < todayIso, dayMeals = 0;
      KEYS.forEach(function (k) { dv[k] = 0; dt[k] = 0; });
      var dayOut = !!(p.days[date] && p.days[date].out);
      if (dayOut) outDays++;
      SLOTS.forEach(function (meal) {
        var slot = meal !== 'snack' && state.plan && state.plan.days && state.plan.days[date] && state.plan.days[date][meal];
        // 579: what he logged is what was eaten, for him and {child}: it counts first, also for a meal out or a past day
        var e = logEstimate(state, date, meal, person);
        if (e) logged++;
        else {
          if (slot && OUT_LABEL[slot.status]) { left[slot.status]++; return; }
          if (past) {
            if (meal === 'snack') { if (!dayMeals && !hasLog(state, date, 'snack')) return; }
            else if (!pastSlotConfirmed(state, date, meal, slot)) { if (slot) left.past++; return; }
          }
          e = slotEstimate(state, date, meal, person.kind);
        }
        if (!e) { if (meal !== 'snack' || !dayOut) left.unknown++; return; }
        counted++; if (meal !== 'snack') dayMeals++; dayShare += share[meal];
        KEYS.forEach(function (k) {
          if (e.est[k] == null) return;
          dv[k] += e.est[k]; dt[k] += tg[k] * share[meal];
        });
      });
      KEYS.forEach(function (k) { val[k] += dv[k]; tgt[k] += dt[k]; });
      return { date: date, out: dayOut, share: Math.round(dayShare * 100) / 100, val: dv, target: dt };
    });
    var bars = KEYS.map(function (k) {
      var m = META[k], v = val[k], t = tgt[k];
      return { key: k, label: m.label, unit: m.unit, limit: !!m.limit, group: m.group,
        val: m.dec ? Math.round(v * 10) / 10 : Math.round(v), target: m.dec ? Math.round(t * 10) / 10 : Math.round(t),
        pct: t > 0 ? Math.round(v / t * 100) : null, daily: tg[k], known: t > 0 };
    });
    return { person: person, days: perDay, bars: bars, left: left, counted: counted, logged: logged, outDays: outDays, targets: tg };
  }

  /* Short notes on what the week is low or high on (for the chart and for Claude): nutrients under 70 % or a limit
     over 100 %, biggest gap first. */
  function gaps(wn) {
    return wn.bars.filter(function (b) { return b.known && (b.limit ? b.pct > 100 : b.pct < 70); })
      .sort(function (a, b) { return (a.limit ? 100 - a.pct : a.pct) - (b.limit ? 100 - b.pct : b.pct); })
      .map(function (b) { return { key: b.key, label: b.label, pct: b.pct, limit: b.limit }; });
  }

  /* ---- the chat ---- */
  var idSeq = 0;
  function msgId(now) { return 'm' + now.getTime().toString(36) + (++idSeq); }
  // 899: his newest message with a photo that Claude hasn't answered yet (or null)
  function chatPhoto(state) {
    var chat = get(state).chat;
    for (var i = chat.length - 1; i >= 0; i--) {
      var m = chat[i];
      if (m.who === 'claude' && !m.err) return null;
      if (m.who === 'me' && m.img) return m;
    }
    return null;
  }
  // 899: once Claude has answered, the photos he has seen go (the previews stay). askedAt: when that question was sent;
  // a photo sent after it (still waiting for its own answer) stays
  function dropChatImages(state, askedAt) {
    var n = 0, cut = Date.parse(askedAt);
    get(state).chat.forEach(function (m) { if (m.img && (isNaN(cut) || Date.parse(m.at) <= cut)) { delete m.img; n++; } });
    return n;
  }
  function addMessage(state, who, text, now, extra) {
    var p = get(state);
    var t = cleanMultiline(text, 3000); if (!t) return null;
    var m = { id: msgId(now || new Date()), who: who, text: t, at: (now || new Date()).toISOString() };
    if (extra && Array.isArray(extra.chips)) { var ch = extra.chips.map(function (c) { return cleanText(c, 80); }).filter(Boolean).slice(0, 4); if (ch.length) m.chips = ch; }
    if (extra && extra.err) m.err = true;
    if (extra && extra.planned) m.planned = true;
    if (who === 'me' && extra && (extra.photo || extra.img)) {
      var ph = cleanThumb(extra.photo), im = cleanImg(extra.img);
      if (ph || im) m.photo = ph || true;
      if (im) m.img = im;
    }
    p.chat.push(m);
    trimChat(p.chat);
    return m;
  }

  /* What Claude gets with each message: the conversation, who eats, the whole week as planned now, and how the
     week's nutrition looks for each person. Small enough for the Drive queue. */
  function chatInput(state, now, extra) {
    var Kc = K(), p = get(state), days = Kc.weekDays(now), ex = extra || {};
    var week = days.map(function (date) {
      var row = { date: date, weekday: new Date(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)).toLocaleDateString('en-US', { weekday: 'long' }) };
      MEALS.forEach(function (meal) {
        var s = state.plan && state.plan.days && state.plan.days[date] && state.plan.days[date][meal];
        if (!s) return;
        var x = { status: s.status === 'planned' ? 'cook' : s.status, title: s.status === 'mama' ? (s.note || 'Mama cooks') : s.status === 'out' ? (s.note || 'eating out') : s.title };
        var g = p.guests[date + '|' + meal]; if (g) x.guests = g;
        if (fromFridge(state, s)) x.fromFridge = true; // 700: eats a serving already cooked (counted in `cooked`)
        row[meal] = x;
      });
      var dd = p.days[date];
      if (dd && dd.out) row.outAllDay = dd.note || true;
      if (dd && dd.holiday) row.holiday = dd.holiday.kind === 'home' ? 'feast at home' + (dd.holiday.note ? ': ' + dd.holiday.note : '') : holidayOutNote(dd.holiday.kind, dd.holiday.note); // 833
      if (dd && dd.light) row.light = true; // 842: he asked for a light day
      if (dd && dd.snack) row.snack = dd.snack.title;
      return row;
    });
    var nutrition = eaters(state).map(function (q) {
      var wn = weekNutrition(state, q.id, now);
      return { who: q.name, kind: q.kind, low: gaps(wn).map(function (g) { return g.label + ' ' + g.pct + '%'; }), mealsCounted: wn.counted };
    });
    var out = {
      today: iso(now), weekStart: days[0],
      people: p.people.map(function (q) { return { id: q.id, name: q.name, kind: q.kind, eats: q.eats }; }),
      household: p.household || '',
      childAge: ex.childAge || '',
      week: week,
      nutrition: nutrition,
      // 655: cooked food in the fridge (not past its 3 days): plan these first
      cooked: cookedList(state, now).filter(function (c) { return !c.old; }).map(function (c) {
        return c.title + ': ' + c.servings + ' serving' + (c.servings === 1 ? '' : 's') + ', made ' + c.made + ', eat by ' + c.eatBy;
      }),
      // 687: still in the fridge past its 3 days: never to be planned (Claude may say it's best thrown out)
      cookedOld: cookedList(state, now).filter(function (c) { return c.old; }).map(function (c) {
        return c.title + ': made ' + c.made + ', past its eat-by ' + c.eatBy + ' (don’t plan it)';
      }),
      // 789: cooked food he froze (787): a thaw-and-eat meal instead of cooking more (thaw in the fridge the day before)
      frozen: (state.pantry || []).filter(isCookedFrozen).slice(0, 12).map(function (x) {
        var n = Math.max(1, Math.round(+x.qty) || 1);
        return x.name.replace(/ \(cooked\)$/, '') + ': ' + n + ' serving' + (n === 1 ? '' : 's') + ', frozen ' + (Kc.frozenOn ? Kc.frozenOn(x) : '');
      }),
      pantry: (state.pantry || []).filter(function (x) { return x.status !== 'out' && !isCookedFrozen(x); }).slice(0, 25).map(function (x) { var dl = Kc.daysUntilExpiry(x, now); return x.name + (dl != null && dl <= 3 ? ' (use in ' + Math.max(0, dl) + ' d)' : ''); }),
      workout: ex.workout || {},
      recentMeals: (state.logs || []).slice(0, 10).map(function (l) { return l.who === 'child' ? 'child ' + l.date + ': ' + l.offered + ' (' + l.ate + ')' : 'me ' + l.date + ': ' + l.text; }),
      messages: p.chat.filter(function (m) { return !m.err; }).slice(-16).map(function (m) {
        var x = { who: m.who === 'me' ? 'him' : 'claude', text: m.text.slice(0, 1500), at: m.at };
        if (m.photo) x.photo = true; // 899: this message came with a photo
        return x;
      })
    };
    // 899: the photo of his newest message(s) since Claude's last reply goes with the request (the PC link and the
    // cloud save it to a file Claude reads); older photos were already seen
    var pm = chatPhoto(state);
    if (pm) { out.imageBase64 = pm.img; out.photoAt = pm.at; }
    // 692: he chose ¾ size (684): the app shrinks the amounts itself, so Claude writes normal ones
    if (Kc.cookSmaller && Kc.cookSmaller(state)) out.cookSmaller = true;
    return out;
  }

  // 647: what the day's snacks need to buy (Claude's `snack.ingredients`), so they never end up in a meal's recipe
  function cleanSnackIngs(list) {
    var CATS = (K() && K().CATS) || ['produce', 'dairy', 'meat', 'pantry', 'frozen'];
    return (Array.isArray(list) ? list : []).slice(0, 10).map(function (x) {
      if (typeof x === 'string') x = { name: x };
      if (!x || typeof x !== 'object') return null;
      var name = cleanText(x.name, 60); if (!name) return null;
      var q = +x.qty;
      return { name: name, qty: isFinite(q) && q > 0 && q < 10000 ? Math.round(q * 1000) / 1000 : 0, unit: cleanText(x.unit, 20), cat: CATS.indexOf(x.cat) >= 0 ? x.cat : 'produce' };
    }).filter(Boolean);
  }
  function cleanMeal(m) {
    if (!m || typeof m !== 'object' || typeof m.title !== 'string' || !m.title.trim()) return null;
    var out = {}; Object.keys(m).forEach(function (k) { out[k] = m[k]; });
    var n = m.nutri && typeof m.nutri === 'object' ? m.nutri : {};
    out._adult = cleanEst(n.adult); out._child = cleanEst(n.child);
    return out;
  }

  /* Takes Claude's chat answer: {reply, chips?, people?, household?, marks?, plan?: {note, days:[{date, breakfast,
     lunch, dinner, snack}]}}. Adds the reply to the chat, applies who eats, the meals he marked as out / Mama's,
     and a new plan (through CookCore.applyAiPlan, which keeps made / Mama / out meals) with each meal's estimates.
     Returns {ok, planned: n days, marked: n} or {ok: false}. */
  function applyChat(state, ans, now, askedAt) {
    var Kc = K(), p = get(state);
    now = now || new Date();
    if (!ans || typeof ans !== 'object') return { ok: false };
    var reply = cleanMultiline(ans.reply, 3000);
    if (!reply) return { ok: false };
    var res = { ok: true, planned: 0, marked: 0, people: false };
    var ppl = cleanPeople(ans.people);
    if (ppl.length) {
      // keep the ids he already has for the same names (charts remember who they show)
      ppl.forEach(function (q) { var old = p.people.filter(function (o) { return o.name.toLowerCase() === q.name.toLowerCase(); })[0]; if (old) q.id = old.id; });
      if (!ppl.some(function (q) { return q.id === 'me'; }) && p.people.some(function (q) { return q.id === 'me'; })) {
        var meIdx = ppl.findIndex(function (q) { return /^(you|me|braeden|dad|papa|tatay)$/i.test(q.name); });
        if (meIdx >= 0) ppl[meIdx].id = 'me';
      }
      p.people = ppl; res.people = true;
    }
    if (typeof ans.household === 'string') p.household = cleanText(ans.household, 400);
    var days = Kc.weekDays(now);
    (Array.isArray(ans.marks) ? ans.marks : []).slice(0, 30).forEach(function (mk) {
      if (!mk || days.indexOf(mk.date) < 0) return;
      var st = mk.status === 'cook' ? 'planned' : mk.status;
      if (mk.meal === 'day' || mk.meal === 'all') { if (markDayOut(state, mk.date, st === 'out', cleanText(mk.note, 120), now)) res.marked++; return; }
      if (MEALS.indexOf(mk.meal) < 0 || ['planned', 'mama', 'out', 'skipped', 'leftovers'].indexOf(st) < 0) return;
      if (Kc.markSlot(state, mk.date, mk.meal, st, st === 'leftovers' ? undefined : cleanText(mk.note, 120), now)) {
        res.marked++;
        // a day marked out all day isn't any more once a meal is moved off "out" (matches cook.js manual tap)
        if (st !== 'out' && p.days[mk.date] && p.days[mk.date].out) {
          delete p.days[mk.date].out; delete p.days[mk.date].note;
          if (!Object.keys(p.days[mk.date]).length) delete p.days[mk.date];
        }
      }
      if (mk.guests != null) setGuests(state, mk.date, mk.meal, mk.guests);
    });
    var plan = ans.plan && typeof ans.plan === 'object' ? ans.plan : null;
    if (plan && Array.isArray(plan.days)) {
      var cleaned = plan.days.map(function (d) {
        if (!d || typeof d !== 'object') return null;
        var x = { date: d.date };
        MEALS.forEach(function (meal) { var m = cleanMeal(d[meal]); if (m) x[meal] = m; });
        if (d.snack && typeof d.snack === 'object') x.snack = cleanMeal(d.snack);
        else if (typeof d.snack === 'string' && d.snack.trim()) x.snack = { title: d.snack };
        return x;
      });
      var forAi = { note: typeof plan.note === 'string' ? plan.note : undefined, days: cleaned.map(function (d) { if (!d) return null; var y = { date: d.date }; MEALS.forEach(function (m) { if (d[m]) y[m] = d[m]; }); return y; }) };
      var hasMeals = forAi.days.some(function (d) { return d && MEALS.some(function (m) { return d[m]; }); });
      if (hasMeals && Kc.applyAiPlan(state, forAi, now, askedAt)) res.planned = forAi.days.filter(function (d) { return d && days.indexOf(d.date) >= 0; }).length;
      var todayIso = iso(now);
      cleaned.forEach(function (d, idx) {
        if (!d) return;
        var date = isDate(d.date) ? d.date : days[idx];
        if (days.indexOf(date) < 0) return;
        MEALS.forEach(function (meal) {
          var m = d[meal]; if (!m) return;
          var slot = state.plan.days[date] && state.plan.days[date][meal];
          // only for the meal the plan now has (a made / Mama's / out meal kept its own)
          if (!slot || slot.title !== m.title.trim().slice(0, 120)) return;
          if (date < todayIso) slot.marked = true; // 567: Claude explicitly named what they ate on a past day
          if (!m._adult && !m._child) return;
          var e = { title: slot.title }; if (m._adult) e.adult = m._adult; if (m._child) e.child = m._child;
          p.meals[date + '|' + meal] = e;
        });
        if (d.snack && d.snack.title) {
          var day = p.days[date] = p.days[date] || {};
          var sn = { title: cleanText(d.snack.title, 160) };
          if (d.snack._adult) sn.adult = d.snack._adult;
          if (d.snack._child) sn.child = d.snack._child;
          var sni = cleanSnackIngs(d.snack.ingredients); if (sni.length) sn.ingredients = sni;
          day.snack = sn;
          if (!res.planned) res.planned = 1;
        }
      });
    }
    // estimates for meals already planned (he asked "how does the week look?" without a new plan)
    (Array.isArray(ans.estimates) ? ans.estimates : []).slice(0, 30).forEach(function (e) {
      if (!e || days.indexOf(e.date) < 0 || MEALS.indexOf(e.meal) < 0) return;
      var slot = state.plan.days[e.date] && state.plan.days[e.date][e.meal];
      var a = cleanEst(e.adult), c = cleanEst(e.child);
      if (!slot || !slot.title || (!a && !c)) return;
      var x = { title: slot.title }; if (a) x.adult = a; if (c) x.child = c;
      p.meals[e.date + '|' + e.meal] = x;
    });
    prune(state, now);
    addMessage(state, 'claude', reply, now, { chips: ans.chips, planned: res.planned > 0 });
    p.updated = now.toISOString();
    return res;
  }

  /* Estimates and day notes older than last week go (the plan itself only keeps this week). */
  function prune(state, now) {
    var p = get(state), from = addDays(K().weekDays(now)[0], -7);
    Object.keys(p.meals).forEach(function (k) { if (k.slice(0, 10) < from) delete p.meals[k]; });
    Object.keys(p.days).forEach(function (k) { if (k < from) delete p.days[k]; });
    Object.keys(p.guests).forEach(function (k) { if (k.slice(0, 10) < from) delete p.guests[k]; });
    // 693: food still listed a week after it was made is long gone (it keeps 3 days); eaten entries stay 3 weeks
    var week = addDays(iso(now), -7), keep = addDays(iso(now), -COOKED_KEEP);
    p.cooked.forEach(function (c) { if (c.made < week && c.servings > 0) { c.servings = 0; clearTakenFrom(state, c.key); } });
    p.cooked = p.cooked.filter(function (c) { return c.made >= keep; });
  }

  var api = {
    KEYS: KEYS, META: META, KINDS: KINDS, KIND_IDS: KIND_IDS, SLOTS: SLOTS, COUNTED: COUNTED, OUT_LABEL: OUT_LABEL,
    defaults: defaults, validate: validate, get: get, cleanEst: cleanEst,
    setPerson: setPerson, removePerson: removePerson, setGuests: setGuests, eaters: eaters, markDayOut: markDayOut,
    slotEstimate: slotEstimate, targetsFor: targetsFor, pastSlotConfirmed: pastSlotConfirmed, weekNutrition: weekNutrition, gaps: gaps,
    addMessage: addMessage, chatInput: chatInput, chatPhoto: chatPhoto, dropChatImages: dropChatImages, applyChat: applyChat, prune: prune,
    COOKED_DAYS: COOKED_DAYS, setCooked: setCooked, freezeCooked: freezeCooked, thawCooked: thawCooked, madeFromFreezer: madeFromFreezer, unmadeFromFreezer: unmadeFromFreezer, freezerDish: freezerDish, isCookedFrozen: isCookedFrozen, freezerItemFor: freezerItemFor, cookedAsked: cookedAsked, eatCooked: eatCooked, cookedList: cookedList,
    clearTakenFrom: clearTakenFrom, dropCooked: dropCooked, planCookedFirst: planCookedFirst, holidayDay: holidayDay, setHoliday: setHoliday, setLightDay: setLightDay, feastDishes: feastDishes, bringRecipe: bringRecipe, shortTitle: shortTitle, HOLIDAY_KINDS: HOLIDAY_KINDS, suggestSmaller: suggestSmaller, hideSmaller: hideSmaller, takeCookedForSlot: takeCookedForSlot, releaseCookedForSlot: releaseCookedForSlot, fromFridge: fromFridge, goneCooked: goneCooked, wasteCount: wasteCount, wasteLine: wasteLine, tooMuchFood: tooMuchFood, mostWasted: mostWasted, setDishSmaller: setDishSmaller
  };
  root.CookPlan = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);

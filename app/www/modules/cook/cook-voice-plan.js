/* Cooking, Tell Cooking (744): the plan and meal-status parsers, split from cook-voice.js (822). "make tinola tomorrow",
   "Mama is cooking dinner tomorrow", "we're eating out on Friday", "skip dinner tomorrow", "we're having 4 guests",
   "Mama cooked sinigang", "we ordered pizza tonight", "move tomorrow's dinner to Friday", "I cooked tinola for dinner".
   Pure (no DOM). cook-voice.js calls CookVoicePlan(helpers) once with its shared helpers and uses what it returns.
   Loaded after cook-core.js and before cook-voice.js. */
(function (root) {
  'use strict';
  function make(h) {
    var K = h.K, MEAL_WORDS = h.MEAL_WORDS, dateFor = h.dateFor, namedMeal = h.namedMeal, namesDish = h.namesDish, numOf = h.numOf,
      plannedFor = h.plannedFor;
    /* 769: "for tomorrow's lunch we'll have the adobo", "make tinola tomorrow", "let's cook sinigang on Friday":
       plan that meal (this week only, never over a meal already made). {kind: 'plan', date, meal, title, recipeId,
       dish, days: [{date, label}], prev} or null. A frozen cooked dish (ctx.frozen) said "from the freezer", or with no
       recipe of that name, is planned as "From the freezer: <dish>" (790-792 remind to thaw it). */
    var PLAN_VERB_RE = /(?:^|\b)(?:(?:we|i)(?:'ll|'d| will| would|'re going to| are going to|'re gonna| are gonna|'m going to| am going to|'m gonna| want to| wanna)\s+(?!(?:have|need)\s+to\b|eat\s+out\b|go\b)(?:(?:have|make|cook|eat|do)\s+)?|(?:we|i)(?:'re| are|'m| am)\s+(?:having|making|cooking|doing)\s+|let'?s\s+(?:(?:have|make|cook|eat|do)\s+)?|(?:we|i)\s+plan\s+to\s+(?:have|make|cook|eat|do)\s+|^(?:please\s+)?(?:plan|make|cook)\s+)(?!to\b|out\b|some\s+shopping\b|groceries\b)/;
    var PLAN_WHEN_RE = /\b(?:christmas|noche\s+buena|boxing\s+day|new\s+year'?s\s+(?:eve|day)|media\s+noche|tomorrow|tonight|today|this\s+(?:morning|evening)|(?:this|the)\s+weekend|(?:mon|tues|wednes|thurs|fri|satur|sun)day|breakfast|lunch|dinner|supper)\b/;
    /* 833: the holidays by name: "Christmas Eve", "Noche Buena", "for Christmas", "Christmas dinner", "Boxing Day",
       "New Year's Eve", "Media Noche", "New Year's Day" -> that date (this year's; New Year's Day next year from December) */
    var HOLIDAY_RE = /\b(?:(?:on|for|at)\s+)?(christmas\s+eve|noche\s+buena|christmas\s+day|boxing\s+day|new\s+year'?s\s+eve|media\s+noche|new\s+year'?s\s+day)\b|\b(?:on|for)\s+(christmas)\b|\b(christmas)\s+(?=(?:breakfast|brunch|lunch|dinner|supper)\b)/;
    var HOLIDAY_DAYS = { 'christmas eve': '12-24', 'noche buena': '12-24', 'christmas day': '12-25', christmas: '12-25', 'boxing day': '12-26', "new year's eve": '12-31', 'new years eve': '12-31', 'media noche': '12-31', "new year's day": '01-01', 'new years day': '01-01' };
    function holidayDate(seg, now) {
      var m = HOLIDAY_RE.exec(seg);
      if (!m) return null;
      var md = HOLIDAY_DAYS[(m[1] || m[2] || m[3]).replace(/\s+/g, ' ')];
      if (!md) return null;
      var y = now.getFullYear() + (md === '01-01' && now.getMonth() === 11 ? 1 : 0);
      return y + '-' + md;
    }
    var WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    /* 802: "I cooked tinola for dinner", "we made adobo, there's 4 servings", "I just made a big pot of sinigang":
       cooked food for the fridge list ({kind: 'cooked', isNew, servings or null for the card's box}), and when it is
       today's planned lunch/dinner, a "Mark it made" tick (made). null: not sure it's a dish (the chat). */
    var COOKED_RE = /^(?:(?:and|so|then|also)\s+)?(?:we|i)(?:'ve|\s+have)?\s+(?:just\s+|already\s+)?(?:cooked|made|finished\s+(?:cooking|making)|prepared|whipped\s+up)\s+(.+)$/;
    function cookedMade(seg, now, ctx) {
      var m = COOKED_RE.exec(seg);
      if (!m) return null;
      var Kc = K(), rest = m[1];
      var nm = /\b(\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|a couple of|a couple|a few)\s+(?:more\s+)?(?:servings?|portions?|bowls?|plates?|containers?|tubs?)\b/.exec(rest);
      var n = nm ? Math.max(0, Math.min(20, Math.round(numOf(nm[1])))) : null;
      var dish = rest.replace(/\s*(?:,|\b(?:and|so|with|enough)\b)\s*(?:there(?:'s|\s+is|\s+are)|we\s+have|it\s+(?:makes|made)|that's|which\s+is|about|around|\d|for\s+(?:\d|a\s+few|the\s+week))\b.*$/, '')
        .replace(/\b(?:for|at)\s+(?:breakfast|brunch|lunch|dinner|supper)\b|\b(?:tonight|today|yesterday|last\s+night|this\s+(?:morning|afternoon|evening)|just\s+now|earlier)\b/g, ' ')
        .replace(/^\s*(?:a\s+(?:big\s+|huge\s+|large\s+|small\s+)?(?:pot|batch|tray|pan)\s+of|some|the|our|a|an)\s+/, '')
        .replace(/\s+(?:for\s+(?:us|everyone|her|him|them|me))\b.*$/, '').replace(/[\s,.!?]+$/, '').replace(/\s+/g, ' ').trim();
      if (!dish || dish.length < 3 || dish.split(' ').length > 6 ||
        /^(?:it|that|this|something|food|dinner|lunch|breakfast|a\s+mistake|mistakes?|coffee|tea|a\s+list|a\s+plan|plans|the\s+bed|bed|a\s+mess|an?\s+appointment|time|sure|it\s+work)$/.test(dish)) return null;
      var meal = namedMeal(seg), date = dateFor(seg, now);
      if (!meal) meal = /\btonight\b|\blast\s+night\b|\bthis\s+evening\b/.test(seg) ? 'dinner' : now.getHours() < 15 ? 'lunch' : 'dinner';
      if (meal !== 'lunch' && meal !== 'dinner') return null; // the cooked-food list is lunches and dinners
      var f = [{ text: dish }], today = Kc.iso(now);
      var pl = date === today ? plannedFor(f, ctx.planned, meal, seg) : null;
      if (pl && pl.meal !== meal && !namedMeal(seg)) meal = pl.meal;
      if (pl && pl.meal !== meal) pl = null;
      var recipe = (Kc.RECIPES || []).filter(function (r) { return r && r.title && namesDish(f[0], r.title, true); })[0];
      // not a dish it knows, no meal or servings said: the chat
      if (!pl && !recipe && n == null && !namedMeal(seg) && !/\b(?:tonight|last\s+night)\b/.test(seg)) return null;
      var key = date + '|' + meal, exist = (ctx.cooked || []).filter(function (c) { return c && c.key === key; })[0];
      if (exist && n == null && !pl) return null; // already on the list: "N servings left" says how many
      var title = pl ? pl.title : dish.charAt(0).toUpperCase() + dish.slice(1);
      var act = { kind: 'cooked', isNew: !exist, date: date, meal: meal, key: key, title: exist ? exist.title : title, servings: n };
      if (exist) act.before = exist.servings;
      if (pl) { act.made = pl; act.markMade = true; }
      return act;
    }
    /* the day and meal a plan sentence means: {today, wk, date, meal}; null for the past or next week (no plan yet) */
    function planWhen(seg, now) {
      // 821: "next Tuesday" / "next week" is next week's plan (not made yet): the chat, not this week's Tuesday
      if (!PLAN_WHEN_RE.test(seg) || /\b(?:yesterday|last\s+night|ago)\b|\bnext\s+(?:week(?:end)?|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/.test(seg)) return null;
      var Kc = K(), D = root.WLDates || (typeof require === 'function' ? require('../../lib/dates.js') : null);
      var today = Kc.iso(now), wk = Kc.weekDays(now), date = today, h = now.getHours();
      var meal = /\bbreakfast\b|\bthis\s+morning\b/.test(seg) ? 'breakfast' : /\blunch\b/.test(seg) && !/\b(?:dinner|supper|night)\b/.test(seg) ? 'lunch' : 'dinner';
      var wd = new RegExp('\\b(' + WEEKDAYS.join('|') + ')\\b').exec(seg);
      if (/\bday\s+after\s+tomorrow\b/.test(seg)) date = D.addDays(today, 2); // 823
      else if (/\btomorrow\b/.test(seg)) date = D.addDays(today, 1);
      else if (wd) date = D.addDays(today, (WEEKDAYS.indexOf(wd[1]) - now.getDay() + 7) % 7);
      else if (holidayDate(seg, now)) {
        // 833: "Christmas Eve" -> 24 Dec (this week's plan only, like any day; a day already past: the chat)
        date = holidayDate(seg, now);
        if (date < today) return null;
      }
      else if (/\b(?:this|the)\s+weekend\b/.test(seg)) {
        // 827: "this weekend": its Saturday (Sunday once Saturday is past); the card's day select has both
        date = wk.filter(function (d) { var p = d.split('-'), g = new Date(+p[0], +p[1] - 1, +p[2]).getDay(); return d >= today && (g === 6 || g === 0); })[0];
        if (!date) return null;
      }
      else if (!/\b(?:today|tonight|this\s+(?:morning|evening))\b/.test(seg) && (meal === 'breakfast' ? h >= 11 : meal === 'lunch' ? h >= 15 : h >= 21)) date = D.addDays(today, 1);
      if (date > wk[6]) return null; // next week's plan isn't made yet: the chat
      return { today: today, wk: wk, date: date, meal: meal };
    }
    /* a dish said after a plan verb, without the when-words */
    function planDish(rest) {
      var dish = rest.replace(/\b(?:from|out of)\s+the\s+freezer\b|\bfrozen\b|\b(?:on\s+)?the\s+day\s+after\b|\b(?:on\s+|over\s+|for\s+)?(?:this|the)\s+weekend\b|\b(?:(?:on|for|at)\s+)?(?:christmas\s+(?:eve|day)|noche\s+buena|boxing\s+day|new\s+year'?s\s+(?:eve|day)|media\s+noche)\b|\b(?:on|for)\s+christmas\b|\bchristmas(?=\s+(?:breakfast|brunch|lunch|dinner|supper)\b)/g, ' ')
        .replace(/\b(?:for|on|at)\s+(?=(?:tomorrow|tonight|today|this|(?:mon|tues|wednes|thurs|fri|satur|sun)day|breakfast|lunch|dinner|supper)\b)/g, ' ')
        .replace(/\b(?:tomorrow|tonight|today)(?:'s)?\b|\bthis\s+(?:morning|evening)\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day(?:'s)?\b|\b(?:breakfast|lunch|dinner|supper)\b/g, ' ')
        .replace(/\b(?:again|instead|then|please|night|for\s+(?:us|everyone|her|him|them|me)|at\s+home)\b/g, ' ')
        .replace(/\s+/g, ' ').replace(/^(?:the|some|our|a|an)\s+/, '').replace(/[\s,.;:!?]+$/, '').trim();
      return dish.replace(/\s+(?:for|on|at|and|with)$/, '').trim();
    }
    function weekLeft(today, wk) {
      var D = root.WLDates || require('../../lib/dates.js'), days = [];
      for (var d = today; d <= wk[6]; d = D.addDays(d, 1)) days.push({ date: d, label: dayLabel(d, today) });
      return days;
    }
    /* 796: "Mama is cooking tomorrow night", "Mama will cook lunch on Friday", "Mama's making sinigang for dinner
       tomorrow": that slot is Mama cooks (the dish, if named, is its note). {kind: 'plan', status: 'mama', note, ...} */
    var MAMA_PLAN_RE = /\b(?:mama|nanay|lola|grandma|my\s+mom|my\s+mother|mom)(?:'s|\s+is|\s+will|'ll|\s+(?:is|'s)\s+(?:going\s+to|gonna)|\s+(?:wants|offered)\s+to|\s+said\s+she(?:'d|'ll|\s+will|\s+would))?\s+(?:cook(?:s|ing)?|mak(?:e|es|ing)|do(?:es|ing)?|bring(?:s|ing)?)\b/;
    /* 797: "we're eating out on Friday", "no dinner tomorrow, we're at a party", "we'll be at a birthday party all day
       Saturday": that slot (or the whole day) is Out / party, with where / what as its note */
    var EVENT_WORDS = "(?:party|birthday(?:\\s+party)?|wedding|potluck|christening|baptism|reunion|fiesta|barbecue|bbq|celebration|debut)";
    var OUT_EVENT_RE = new RegExp("\\b(?:at|to)\\s+((?:a|an|the|my|our|his|her|their|[a-z]+'s)\\s+(?:[a-z']+\\s+){0,3}?" + EVENT_WORDS + ")\\b");
    var EAT_OUT_RE = /\b(?:eat(?:ing|s)?\s+out|go(?:ing)?\s+out\s+(?:to\s+eat|for\s+(?:breakfast|lunch|dinner|supper|food))|(?:breakfast|lunch|dinner|supper)\s+out\b|eat(?:ing)?\s+at\s+(?:a\s+restaurant|[a-z]+'s)|(?:breakfast|lunch|dinner|supper)\s+(?:over\s+)?at\s+(?!a\b|the\b)[a-z]+'s|go(?:ing)?\s+(?:over\s+)?to\s+(?!a\b|the\b)[a-z]+'s(?:\s+(?:house|place))?\s+for\s+(?:breakfast|lunch|dinner|supper)|take[\s-]?out\b|takeaway\b|order(?:ing)?\s+(?:in|food|takeout|pizza)\b|(?:we're|we\s+are|we'll\s+be|we\s+will\s+be)\s+(?:over\s+)?at\s+(?!a\b|the\b|home\b)[a-z]+'s\b)/;
    var TAKEOUT_RE = /\b(?:take[\s-]?out|takeaway|order(?:ing)?\s+(?:in|food|takeout|pizza))\b/;
    var OUT_PAST_RE = /\b(?:ate|went|were|was|had|ordered|got)\b/;
    // 804: "skip dinner tomorrow", "no dinner tomorrow", "cancel lunch on Friday", "we're not cooking tomorrow": Skip
    var SKIP_PLAN_RE = /^(?:(?:so|and|but|also)\s+)?(?:(?:let's|lets|please|we'll|we\s+will|we're\s+going\s+to|i'll|i\s+will)\s+)?(?:skip(?:ping)?|cancel(?:ling)?|no)\s+(?:the\s+)?(?:(breakfast|lunch|dinner|supper)|cooking)\b|^(?:(?:so|and|but|also)\s+)?(?:we're|we\s+are|i'm|i\s+am|we\s+won't\s+be|i\s+won't\s+be)\s+(?:not\s+)?(?:cooking|making)\s+(?:(breakfast|lunch|dinner|supper)|anything)?/;
    /* 807: "we're having 4 guests for dinner tomorrow", "my parents are coming for lunch on Sunday", "2 friends are coming
       over Friday": that meal's guests (the shopping list scales). {kind: 'plan', status: 'guests', guests: n or null} */
    var GUEST_NUM = "(\\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a\\s+couple(?:\\s+of)?|a\\s+few|some)";
    var GUESTS_RE = new RegExp("\\b(?:(?:we're|we\\s+are|we'll\\s+be|we\\s+will\\s+be|i'm|i\\s+am)\\s+(?:having|hosting)|(?:we\\s+have|we've\\s+got)|hosting)\\s+(?:" + GUEST_NUM + "\\s+)?(?:(?:extra|more)\\s+)?(guests?|people|friends|visitors|company|relatives|family)(?:\\s+over)?\\b|\\b" + GUEST_NUM + "?\\s*(guests?|people|friends|visitors|relatives)\\s+(?:are|will\\s+be|is)\\s+(?:coming|joining)\\b|\\b(?:my|our|his|her)\\s+(parents|in-?laws|mom\\s+and\\s+dad|grandparents|lola\\s+and\\s+lolo|sister|brother|lola|lolo|tita|tito|cousins?|friends?|boss)\\s+(?:is|are|will\\s+be)\\s+(?:coming|joining)\\b");
    // 821: "<guests ...> and making adobo" / ", let's make pancit": the guests part, then the dish after the cooking verb
    var GUEST_DISH_RE = /^(.+?)(?:\s*,\s*(?:and\s+|so\s+)?|\s+(?:and|so)\s+(?:then\s+)?)(?:(?:we're|we\s+are|we'll|we\s+will|i'm|i\s+am|i'll|i\s+will)\s+(?:(?:going\s+to|gonna)\s+)?|let'?s\s+)?(?:making|cooking|serving|having|make|cook|serve|have)\s+(.+)$/;
    var GUEST_WHO = { parents: 2, 'in-laws': 2, inlaws: 2, grandparents: 2, sister: 1, brother: 1, lola: 1, lolo: 1, tita: 1, tito: 1, cousin: 1, friend: 1, boss: 1 };
    function guestsFor(seg, now, ctx) {
      var g = GUESTS_RE.exec(seg);
      if (!g) return null;
      var w = planWhen(seg, now);
      // 819: no day said ("we're having people over"): today's next lunch or dinner (dinner from 1 pm on)
      if (!w && !/\b(?:yesterday|last\s+night|ago|last\s+week|next\s+(?:week|(?:mon|tues|wednes|thurs|fri|satur|sun)day))\b/.test(seg)) {
        var Kn = K();
        w = { today: Kn.iso(now), wk: Kn.weekDays(now), date: Kn.iso(now), meal: now.getHours() < 13 ? 'lunch' : 'dinner' };
        if (now.getHours() >= 21) return null; // too late for a meal today: the chat
      }
      if (!w) return null;
      var word = (g[1] || g[3] || '').replace(/\s+/g, ' '), who = (g[5] || '').replace(/\s+/g, ' ').replace(/^inlaws$/, 'in-laws');
      var n = null;
      if (word && word !== 'some') n = /^a couple/.test(word) ? 2 : word === 'a few' ? 3 : numOf(word);
      else if (who) n = /\band\b/.test(who) ? 2 : GUEST_WHO[who] != null ? GUEST_WHO[who] : null;
      if (n != null) n = Math.max(1, Math.min(30, Math.round(n)));
      var slot = ctx.plan && ctx.plan[w.date] && ctx.plan[w.date][w.meal];
      var act = { kind: 'plan', status: 'guests', date: w.date, meal: w.meal, guests: n, note: who ? 'my ' + who : '', title: 'Guests',
        recipeId: null, dish: '', days: weekLeft(w.today, w.wk), prev: (ctx.guests && ctx.guests[w.date + '|' + w.meal]) || 0, slotTitle: slot && slot.title || '' };
      // 814: that meal is Mama's / out / not made: the card says so and offers to cook it instead (ticked)
      if (slot && /^(?:skipped|out|mama)$/.test(slot.status)) {
        act.blocked = slot.status; act.blockedNote = String(slot.note || '').trim().slice(0, 60); act.cookIt = true;
        act.slotTitle = slot.status !== 'out' && slot.recipeId && slot.title ? slot.title : '';
      }
      return act;
    }
    /* 811: "Mama cooked dinner tonight", "mama made sinigang", "lola brought pancit for lunch yesterday": that meal (today or
       yesterday) was Mama's, with the dish as its note */
    var MAMA_PAST_RE = /\b(?:mama|nanay|lola|grandma|my\s+mom|my\s+mother|mom)\s+(?:just\s+|already\s+)?(?:cooked|made|brought|did|prepared)\b/;
    function mamaPastFor(seg, now, ctx) {
      var m = MAMA_PAST_RE.exec(seg);
      if (!m || /\btomorrow\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\blast\s+(?:week|month|time)\b|\bago\b|\b(?:used\s+to|always|usually|every)\b/.test(seg)) return null;
      var Kc = K(), D = root.WLDates || require('../../lib/dates.js'), today = Kc.iso(now), date = dateFor(seg, now);
      if (date !== today && date !== D.addDays(today, -1)) return null;
      var mm = /\b(?:cooked|made|did|brought|prepared)\s+(breakfast|lunch|dinner|supper)\b/.exec(seg);
      var meal = namedMeal(seg) || (mm && MEAL_WORDS[mm[1]]) || (/\btonight\b|\blast\s+night\b|\bthis\s+evening\b/.test(seg) ? 'dinner' : now.getHours() < 10 ? 'breakfast' : now.getHours() < 15 ? 'lunch' : 'dinner');
      if (meal === 'snack') return null;
      var slot = ctx.plan && ctx.plan[date] && ctx.plan[date][meal];
      if (slot && slot.status === 'made') return null; // he marked it made: the chat sorts it out
      var note = planDish(seg.slice(m.index + m[0].length).replace(/\b(?:for\s+us|us|for\s+(?:all\s+of\s+us|everyone|the\s+family))\b/g, ' ')
        .replace(/\b(?:yesterday|last\s+night|earlier|just\s+now)\b/g, ' '));
      if (!note || note.length < 3 || /^(?:it|that|this|something|food|whatever|the\s+cooking|cooking|again|dinner|lunch)$/.test(note) || note.split(' ').length > 6) note = '';
      note = note ? note.charAt(0).toUpperCase() + note.slice(1) : '';
      var days = [{ date: D.addDays(today, -1), label: 'Yesterday' }, { date: today, label: 'Today' }];
      return { kind: 'plan', status: 'mama', past: true, date: date, meal: meal, note: note, title: 'Mama cooked' + (note ? ': ' + note : ''),
        recipeId: null, dish: note, days: days, prev: slot && slot.title && ['skipped', 'mama', 'out'].indexOf(slot.status) < 0 ? slot.title : '' };
    }
    /* 812: "we ordered pizza tonight", "we got takeout for lunch", "we had jollibee delivered": that meal (today or yesterday)
       was Out / party (Takeout); the food, when named, is a food log line too (parse adds it) */
    var TAKEOUT_PAST_RE = /^(?:(?:and|so|then)\s+)?(?:we|i)\s+(?:just\s+)?(?:ordered|got|picked\s+up|had)\s+(?:some\s+)?(?:(.+?)\s+)?(?:take[\s-]?out|takeaway|delivery|delivered)\b|^(?:(?:and|so|then)\s+)?(?:we|i)\s+(?:just\s+)?ordered\s+(?:in\s+)?(.+)$/;
    function takeoutPastFor(seg, now, ctx) {
      var m = TAKEOUT_PAST_RE.exec(seg);
      if (!m || /\btomorrow\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\blast\s+week\b|\bago\b|\bonline\b|\bfrom\s+amazon\b/.test(seg)) return null;
      var food = String(m[1] || m[2] || '').replace(/\b(?:for\s+(?:breakfast|lunch|dinner|supper)|tonight|today|yesterday|last\s+night|for\s+us|in)\b/g, ' ')
        .replace(/^(?:a|an|some|the)\s+/, '').replace(/\s+/g, ' ').trim();
      if (m[2] && !food) return null;
      if (food && (!/^[a-z' &-]{2,40}$/.test(food) || /\b(?:groceries|grocery|diapers?|wipes|formula|package|parcel|order|stuff|things|supplies|amazon|clothes|toys?|gifts?|presents?)\b/.test(food))) return null;
      var Kc = K(), D = root.WLDates || require('../../lib/dates.js'), today = Kc.iso(now), date = dateFor(seg, now);
      if (date !== today && date !== D.addDays(today, -1)) return null;
      var meal = namedMeal(seg) || (/\btonight\b|\blast\s+night\b/.test(seg) ? 'dinner' : now.getHours() < 15 ? 'lunch' : 'dinner');
      if (meal !== 'lunch' && meal !== 'dinner') return null;
      var slot = ctx.plan && ctx.plan[date] && ctx.plan[date][meal];
      if (slot && slot.status === 'made') return null;
      var note = food ? food.charAt(0).toUpperCase() + food.slice(1) + ' (takeout)' : 'Takeout';
      return { kind: 'plan', status: 'out', past: true, date: date, meal: meal, note: note, title: 'Out / party: ' + note, recipeId: null, dish: note,
        food: food || '', days: [{ date: D.addDays(today, -1), label: 'Yesterday' }, { date: today, label: 'Today' }],
        prev: slot && slot.title && ['skipped', 'mama', 'out'].indexOf(slot.status) < 0 ? slot.title : '' };
    }
    /* 813: "move the tinola to Friday", "move tomorrow's dinner to Friday", "swap tomorrow's dinner with Friday's": the two
       meals trade places (nothing is lost); only planned meals of this week, today on. {kind: 'plan', status: 'move', from, to} */
    var MOVE_RE = /^(?:(?:so|and|also)\s+)?(?:(?:let's|lets|please|can\s+we|we'll|we\s+will|i'll|i\s+will|i\s+want\s+to)\s+)?(?:move|push|shift|swap|switch)\s+(.+?)\s+(?:to|with|and|for)\s+(.+)$/;
    function slotRef(txt, now, ctx, fallbackMeal) {
      var t = String(txt || '').replace(/[.,!?]+$/, '').replace(/^(?:the|our)\s+/, '').trim();
      var Kc = K(), D = root.WLDates || require('../../lib/dates.js'), today = Kc.iso(now), wk = Kc.weekDays(now);
      var wd = new RegExp('\\b(' + WEEKDAYS.join('|') + ')(?:\'s)?\\b').exec(t), date = null;
      if (/\btomorrow(?:'s)?\b/.test(t)) date = D.addDays(today, 1);
      else if (/\b(?:today(?:'s)?|tonight(?:'s)?)\b/.test(t)) date = today;
      else if (wd) date = D.addDays(today, (WEEKDAYS.indexOf(wd[1]) - now.getDay() + 7) % 7);
      var mm = /\b(breakfast|lunch|dinner|supper)\b/.exec(t), meal = mm ? MEAL_WORDS[mm[1]] : /\btonight\b/.test(t) ? 'dinner' : null;
      if (!date && meal && /^(?:breakfast|lunch|dinner|supper)$/.test(t)) date = today; // "move dinner to tomorrow": today's
      if (date) {
        if (date > wk[6]) return null;
        return { date: date, meal: meal || fallbackMeal || 'dinner', byDay: true };
      }
      // a dish on this week's plan, today on: "the tinola"
      var dish = { text: t.replace(/\b(?:meal|dish)\b/g, '').trim() }, hit = null;
      if (!dish.text) return null;
      for (var d = today; d <= wk[6] && !hit; d = D.addDays(d, 1)) {
        ['breakfast', 'lunch', 'dinner'].forEach(function (ml) {
          var sl = ctx.plan && ctx.plan[d] && ctx.plan[d][ml];
          if (!hit && sl && sl.title && (sl.status === 'planned' || sl.status === 'custom') && namesDish(dish, sl.title, true)) hit = { date: d, meal: ml };
        });
      }
      return hit;
    }
    function moveFor(seg, now, ctx) {
      var m = MOVE_RE.exec(seg);
      if (!m) return null;
      var from = slotRef(m[1], now, ctx, null);
      if (!from) return null;
      var to = slotRef(m[2], now, ctx, from.meal);
      if (!to || (to.date === from.date && to.meal === from.meal)) return null;
      var Kc = K(), today = Kc.iso(now), wk = Kc.weekDays(now);
      if (from.date < today || to.date < today) return null;
      var fs = ctx.plan && ctx.plan[from.date] && ctx.plan[from.date][from.meal], ts = ctx.plan && ctx.plan[to.date] && ctx.plan[to.date][to.meal];
      var movable = function (x) { return !x || x.status === 'planned' || x.status === 'custom'; };
      if (!fs || !fs.title || !movable(fs) || !movable(ts) || fs.leftover || ts && ts.leftover) return null; // made / Mama / out / leftovers stay (the chat)
      return { kind: 'plan', status: 'move', date: to.date, meal: to.meal, title: fs.title, recipeId: fs.recipeId || null, dish: fs.title, note: '',
        from: { date: from.date, meal: from.meal, title: fs.title }, toTitle: ts && ts.title || '', days: weekLeft(today, wk), prev: '' };
    }
    /* 838: "we're bringing pancit to lola's on Christmas Eve", "I'll bring a salad to the party on Saturday": that meal is
       Out / party and the note says what we bring and where ("Bringing: pancit to Lola's"); on 24-26 Dec dinner it is
       the feast's "Bringing a dish" mark. Was: nothing, or a meal called "Bring lumpia to lola's". */
    var BRING_RE = /\b(?:we're|we\s+are|we'll|we\s+will|i'm|i\s+am|i'll|i\s+will|(?:we|i)\s+(?:need|have|want)\s+to|(?:we're|we\s+are|i'm|i\s+am)\s+(?:going\s+to|gonna))\s+(?:also\s+)?bring(?:ing)?\s+(.+?)\s+(?:to|for)\s+((?!a\b|the\b|it\b)[a-z]+'s(?:\s+(?:house|place))?|(?:the|a|an)\s+(?:[a-z]+\s+){0,2}?(?:party|potluck|gathering|reunion|get-?together|celebration))(?=\s|[,.!?]|$)/;
    function bringFor(seg, now, ctx) {
      var b = BRING_RE.exec(seg);
      if (!b) return null;
      var w = planWhen(seg, now);
      if (!w) return null;
      var dish = planDish(b[1]).replace(/^(?:some|a|an|the|our|my)\s+/, '');
      if (!dish || dish.length < 3 || /^(?:it|that|this|something|food|stuff|them|her|him|everyone|the\s+kids?)$/.test(dish) || dish.split(' ').length > 5) return null;
      var place = b[2].replace(/\s+(?:house|place)$/, '').replace(/^(?:a|an)\s+/, 'the ');
      if (/'s$/.test(place)) place = place.charAt(0).toUpperCase() + place.slice(1);
      var slot = ctx.plan && ctx.plan[w.date] && ctx.plan[w.date][w.meal];
      if (slot && slot.status === 'made') return null;
      var note = 'Bringing: ' + dish + ' to ' + place;
      return { kind: 'plan', status: 'out', date: w.date, meal: w.meal, note: note, title: 'Out / party: ' + note, recipeId: null, dish: note,
        days: weekLeft(w.today, w.wk), prev: slot && slot.title && ['skipped', 'mama', 'out'].indexOf(slot.status) < 0 ? slot.title : '' };
    }
    function slotStatusFor(seg, now, ctx) {
      var mv = moveFor(seg, now, ctx);
      if (mv) return mv;
      var br = bringFor(seg, now, ctx);
      if (br) return br;
      var gu = guestsFor(seg, now, ctx) || mamaPastFor(seg, now, ctx) || takeoutPastFor(seg, now, ctx);
      if (gu) return gu;
      var m = MAMA_PLAN_RE.exec(seg), ev = !m && OUT_EVENT_RE.exec(seg), eo = !m && EAT_OUT_RE.exec(seg);
      var sk = !m && !ev && !eo && SKIP_PLAN_RE.exec(seg);
      if (sk && /^(?:(?:so|and|but|also)\s+)?(?:we're|we\s+are|i'm|i\s+am)\s+(?:cooking|making)\b/.test(seg)) sk = null; // "we're making tinola": a plan, not a skip
      if (sk) {
        var wk2 = planWhen(seg, now);
        if (!wk2) return null;
        var sslot = ctx.plan && ctx.plan[wk2.date] && ctx.plan[wk2.date][wk2.meal];
        if (sslot && sslot.status === 'made') return null;
        return { kind: 'plan', status: 'skipped', date: wk2.date, meal: wk2.meal, note: '', title: 'Not making it', recipeId: null, dish: '',
          days: weekLeft(wk2.today, wk2.wk), prev: sslot && sslot.title && ['skipped', 'mama', 'out'].indexOf(sslot.status) < 0 ? sslot.title : '' };
      }
      if (!m && !ev && !eo) return null;
      if (!m && OUT_PAST_RE.test(seg.replace(/\b(?:we|i)\s+had\s+(?:a|an)\s+(?:party|invite|invitation)\b/, ''))) return null; // "we ate out", "we were at a party"
      var w = planWhen(seg, now);
      if (!w) return null;
      var status = m ? 'mama' : 'out', allDay = !m && /\b(?:all\s+day|the\s+whole\s+day|all\s+of\s+(?:tomorrow|today))\b/.test(seg);
      var slot = ctx.plan && ctx.plan[w.date] && ctx.plan[w.date][w.meal];
      if (!allDay && slot && slot.status === 'made') return null; // already made: nothing to plan
      var note = '', m2;
      if (m) {
        note = planDish(seg.slice(m.index + m[0].length).replace(/\b(?:for\s+us|us|for\s+(?:all\s+of\s+us|everyone|the\s+family))\b/g, ' '));
        if (!note || note.length < 3 || /^(?:it|that|this|something|food|whatever|the\s+cooking|cooking|again)$/.test(note) || note.split(' ').length > 6) note = '';
      } else if (ev) note = ev[1].replace(/^(?:a|an|the)\s+/, '').replace(/^party$/, ''); // "a party" says nothing the status doesn't
      else if (TAKEOUT_RE.test(seg)) note = /\bpizza\b/.test(seg) ? 'Pizza (takeout)' : 'Takeout';
      else if ((m2 = /\b(?:at|to)\s+((?!a\b|the\b)[a-z]+'s)(?:\s+(?:house|place))?\b/.exec(seg))) note = m2[1]; // "dinner at mama's": her place
      else {
        var at = /\beat(?:ing)?\s+(?:out\s+)?at\s+([a-z0-9'& ]{2,30}?)(?=\s+(?:tomorrow|tonight|today|on|for|this|all|with)\b|[,.!?]|$)/.exec(seg);
        if (at && !/^(?:a\s+restaurant|home|the\s+house)$/.test(at[1])) note = at[1].replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }).replace(/'S\b/g, "'s");
      }
      note = note ? note.charAt(0).toUpperCase() + note.slice(1) : '';
      var label = status === 'mama' ? 'Mama cooks' : 'Out / party';
      return { kind: 'plan', status: status, allDay: allDay || undefined, date: w.date, meal: w.meal, note: note, title: label + (note ? ': ' + note : ''),
        recipeId: null, dish: note, days: weekLeft(w.today, w.wk),
        prev: !allDay && slot && slot.title && ['skipped', 'mama', 'out'].indexOf(slot.status) < 0 ? slot.title : '' };
    }
    function planFor(seg, now, ctx) {
      var v = PLAN_VERB_RE.exec(seg), w = v && planWhen(seg, now);
      if (!w) return null;
      var D = root.WLDates || (typeof require === 'function' ? require('../../lib/dates.js') : null);
      var Kc = K(), today = w.today, wk = w.wk, date = w.date, meal = w.meal;
      // the dish: what follows the verb, without the when-words (or before it: "adobo for dinner tomorrow, let's do that")
      var frozen = /\b(?:from|out of)\s+the\s+freezer\b|\bfrozen\b/.test(seg);
      var dish = planDish(seg.slice(v.index + v[0].length));
      // "we're having a party on Saturday", "we're going to mama's for dinner": not a dish: Out / party
      var evd = new RegExp('^(?:a|an|the|my|our)?\\s*(?:[a-z\']+\\s+){0,3}?' + EVENT_WORDS + '$').exec(dish), plc = /^(?:(?:at|to|over\s+at|over\s+to)\s+)?((?!a\b|the\b)[a-z]+'s)(?:\s+(?:house|place))?$/.exec(dish);
      if (evd || plc) {
        var slotE = ctx.plan && ctx.plan[date] && ctx.plan[date][meal];
        if (slotE && slotE.status === 'made') return null;
        var noteE = plc ? plc[1] : dish.replace(/^(?:a|an|the)\s+/, '').replace(/^party$/, '');
        noteE = noteE ? noteE.charAt(0).toUpperCase() + noteE.slice(1) : '';
        return { kind: 'plan', status: 'out', date: date, meal: meal, note: noteE, title: 'Out / party' + (noteE ? ': ' + noteE : ''), recipeId: null, dish: noteE,
          days: weekLeft(today, wk), prev: slotE && slotE.title && ['skipped', 'mama', 'out'].indexOf(slotE.status) < 0 ? slotE.title : '' };
      }
      if (!dish || dish.length < 3 || /^(?:it|that|this|something|food|whatever|leftovers?|out|shopping)$/.test(dish) || dish.split(' ').length > 6) return null;
      // 795: "the leftover adobo": a Leftovers meal of that cooked dish in the fridge (one made at a meal)
      var lo = /^(?:the\s+)?left ?overs?\s+(?:of\s+(?:the\s+|our\s+)?)?(.+)$/.exec(dish) || /^(.+?)\s+left ?overs?$/.exec(dish);
      if (lo) {
        var lw = lo[1].toLowerCase();
        var ck = (ctx.cooked || []).filter(function (c) {
          if (!c || !(c.servings > 0) || !/^\d{4}-\d\d-\d\d\|(?:lunch|dinner)$/.test(c.key) || c.key.split('|')[0] > date) return false;
          var ct = String(c.title || '').toLowerCase();
          return ct.indexOf(lw) >= 0 || lw.indexOf(ct) >= 0;
        })[0];
        var prevL = ctx.plan && ctx.plan[date] && ctx.plan[date][meal];
        if (ck && !(prevL && prevL.status === 'made')) {
          var daysL = [];
          for (var dl = today; dl <= wk[6]; dl = D.addDays(dl, 1)) daysL.push({ date: dl, label: dayLabel(dl, today) });
          return { kind: 'plan', date: date, meal: meal, title: 'Leftovers: ' + ck.title, recipeId: null, dish: dish, days: daysL,
            leftover: { key: ck.key, title: ck.title, servings: ck.servings },
            prev: prevL && prevL.title && prevL.status !== 'skipped' ? (prevL.status === 'leftovers' ? 'Leftovers: ' : '') + prevL.title : '' };
        }
      }
      var want = dish.toLowerCase(), rec = null, fz = null;
      (ctx.frozen || []).forEach(function (n) {
        var x = String(n || '').toLowerCase().replace(/\s+/g, ' ').trim();
        if (!fz && x && (x === want || x.indexOf(want) >= 0 || want.indexOf(x) >= 0)) fz = n;
      });
      if (!frozen || !fz) {
        // a dish's name ("adobo", "tinola"), not one ingredient ("chicken", "salmon": his own words)
        var generic = /^(?:chicken|beef|pork|fish|salmon|tuna|tofu|turkey|shrimp|rice|pasta|noodles|soup|stew|eggs?|veggies|vegetables|spinach|potatoes?|broccoli)$/.test(want);
        var pool = generic ? [] : (Kc.RECIPES || []).filter(function (r) { return r && r.title && (r.id === want.replace(/\s+/g, '-') || r.title.toLowerCase().indexOf(want) >= 0); });
        rec = pool.filter(function (r) { return r.meal === meal; })[0] || pool[0] || null;
      }
      var title = fz && (frozen || !rec) ? 'From the freezer: ' + fz : rec ? rec.title : dish.charAt(0).toUpperCase() + dish.slice(1);
      var prevSlot = ctx.plan && ctx.plan[date] && ctx.plan[date][meal];
      if (prevSlot && prevSlot.status === 'made') return null; // already made: nothing to plan
      var days = [];
      for (var d = today; d <= wk[6]; d = D.addDays(d, 1)) days.push({ date: d, label: dayLabel(d, today) });
      return { kind: 'plan', date: date, meal: meal, title: title, recipeId: fz && (frozen || !rec) ? null : rec ? rec.id : null, dish: dish, days: days,
        prev: prevSlot && prevSlot.title && prevSlot.status !== 'skipped' ? prevSlot.title : '' };
    }
    function dayLabel(date, today) {
      var D = root.WLDates || require('../../lib/dates.js');
      if (date === today) return 'Today';
      if (date === D.addDays(today, 1)) return 'Tomorrow';
      var p = date.split('-');
      return WEEKDAYS[new Date(+p[0], +p[1] - 1, +p[2]).getDay()].replace(/^./, function (c) { return c.toUpperCase(); });
    }
    return { PLAN_VERB_RE: PLAN_VERB_RE, PLAN_WHEN_RE: PLAN_WHEN_RE, MAMA_PLAN_RE: MAMA_PLAN_RE, OUT_EVENT_RE: OUT_EVENT_RE, EAT_OUT_RE: EAT_OUT_RE, GUESTS_RE: GUESTS_RE, GUEST_DISH_RE: GUEST_DISH_RE, cookedMade: cookedMade, guestsFor: guestsFor, planFor: planFor, slotStatusFor: slotStatusFor };
  }
  root.CookVoicePlan = make;
  if (typeof module !== 'undefined' && module.exports) module.exports = make;
})(typeof window !== 'undefined' ? window : this);

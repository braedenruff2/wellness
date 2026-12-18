/* Cooking tab & card HTML views (#cook, #cook/week, #cook/log, #cook/pantry, and Home card).
   Extracted from cook.js for code health (loaded after cook-core.js and before cook.js in index.html). */
(function (root) {
  'use strict';

  function esc(t) { return root.WL.esc(t); }

  function subnav(tab) {
    return '<div class="subnav ui">' + [['', 'Today'], ['week', 'Week'], ['chat', 'Chat'], ['log', 'Log'], ['pantry', 'Fridge']].map(function (t) {
      return '<a href="#cook' + (t[0] ? '/' + t[0] : '') + '"' + (t[0] === tab ? ' aria-current="page"' : '') + '>' + t[1] + '</a>';
    }).join('') + '</div>';
  }

  function dayHeading(iso, realNow) {
    var K = root.CookCore;
    var p = iso.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]);
    var tIso = K.iso(realNow);
    var prefix = iso === tIso ? 'Today · ' : '';
    return prefix + d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  }

  /* 770: "12 Dec" for an ISO day */
  function shortDay(isoDay) {
    var a = String(isoDay || '').split('-');
    if (a.length !== 3) return '';
    return +a[2] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+a[1] - 1];
  }
  /* 770: the Frozen shelf shows when it went in, not an eat-by countdown (it only warns near the freezer's limit) */
  function frozenBadge(on, daysLeft) {
    var txt = on ? 'Frozen ' + shortDay(on) : 'Frozen';
    if (daysLeft != null && daysLeft <= 7) return '<span class="ck-urg ck-soon ck-frz">' + esc(txt) + ' · use soon</span>';
    return '<span class="ck-urg ck-frz">' + esc(txt) + '</span>';
  }
  function expiryBadge(daysLeft) {
    if (daysLeft == null) return '<span class="ck-urg">Keeps</span>';
    if (daysLeft < 0) return '<span class="ck-urg ck-soon">Check / expired</span>';
    if (daysLeft === 0) return '<span class="ck-urg ck-soon">Use today</span>';
    if (daysLeft <= 2) return '<span class="ck-urg ck-soon">' + daysLeft + ' d left</span>';
    if (daysLeft <= 5) return '<span class="ck-urg">' + daysLeft + ' d left</span>';
    return '<span class="ck-urg ck-ok">' + daysLeft + ' d</span>';
  }

  // 707: a Leftovers meal eating fridge food: "Cooked Wed, eat by Sat"
  function cookedWhen(S, slot) {
    if (!S || !slot || slot.status !== 'leftovers' || !slot.from || !root.CookPlan || !root.CookPlan.fromFridge(S, slot)) return '';
    var c = ((S.planner && S.planner.cooked) || []).filter(function (x) { return x.key === slot.from; })[0];
    if (!c) return '';
    var wd = function (iso) { return new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)).toLocaleDateString('en-US', { weekday: 'short' }); };
    return 'Cooked ' + wd(c.made) + ', eat by ' + wd(root.WLDates.addDays(c.made, root.CookPlan.COOKED_DAYS || 3));
  }
  function recipeDetailsHtml(r, ctx, slot, key) {
    if (!r) return '';
    var K = root.CookCore;
    if (slot && (slot.leftover || slot.status === 'leftovers')) { // 573: a slot tapped Leftovers reheats too
      return '<details class="ui" style="margin-top:6px"><summary class="meta">Leftovers · Reheat &amp; original recipe (' + r.mins + ' min)</summary>' +
        '<p class="meta" style="margin:.2em 0 .5em">' + esc(cookedWhen(ctx.state, slot) || 'Already cooked earlier in the batch') + ' — reheat until piping hot (cool ' + esc(ctx.childLabel()) + '’s portion before serving).</p>' +
        (r.babyNote ? '<p class="gentle" style="margin:.4em 0"><b>For ' + esc(ctx.childLabel()) + ':</b> ' + esc(ctx.pers(r.babyNote)) + '</p>' : '') +
        '</details>';
    }
    var servMode = ctx.state && K.servingMode ? K.servingMode(ctx.state) : '2+baby';
    var baseScale = ctx.state && K.servingScale ? K.servingScale(ctx.state) : 1;
    var cookDays = slot && slot.cookDays > 1 ? slot.cookDays : 1;
    // 635: guests for this meal cook a bit more (once, not every batch day)
    var kp = typeof key === 'string' ? key.split('|') : [], guests = kp.length === 2 && ctx.state && K.guestsFor ? K.guestsFor(ctx.state, kp[0], kp[1]) : 0;
    var dSmall = !!(ctx.state && K.dishSmaller && K.dishSmaller(ctx.state, slot)); // 834
    var mult = baseScale * cookDays * (dSmall ? K.SMALLER : 1) + (guests ? K.GUEST_SHARE * guests : 0);
    // 647/648: food Claude listed for the day's snacks isn't part of the dish (or only a splash is): shown on its own line
    var pd = kp.length === 2 && ctx.state && ctx.state.planner && ctx.state.planner.days && ctx.state.planner.days[kp[0]];
    var snTitle = pd && pd.snack && pd.snack.title || '';
    var split = K.dishSplit ? K.dishSplit(r, snTitle) : { dish: r.ingredients || [], extra: [] };
    var fmt = function (x) { return K.fmtQty(x.qty ? x.qty * mult : 0, x.unit, x.name).text; };
    var fmtDish = function (x) { return x.splash ? 'a splash of ' + x.name : fmt(x); };
    var ing = split.dish.map(fmtDish), extraIng = split.extra.map(fmt);
    var scaleNote = [];
    if (servMode === '3+baby') scaleNote.push('3 adults + baby');
    if ((ctx.state && K.cookSmaller && K.cookSmaller(ctx.state)) || dSmall) scaleNote.push('¾ size');
    if (cookDays > 1) scaleNote.push('batch for ' + cookDays + ' days');
    if (guests) scaleNote.push('+' + guests + ' guest' + (guests === 1 ? '' : 's'));
    return '<details class="ui" style="margin-top:6px"><summary class="meta">How to make it (' + r.mins + ' min' + (r.protein ? ' · ' + esc(r.protein) : '') + ')</summary>' +
      (scaleNote.length ? '<p class="meta" style="margin:.2em 0"><b>Scaled for:</b> ' + esc(scaleNote.join(' · ')) + ' (×' + esc(Math.round(mult * 100) / 100) + ')</p>' : '') +
      (ing.length ? '<p class="meta" style="margin:.2em 0 .5em"><b>Ingredients:</b> ' + esc(ing.join(', ')) + '.</p>' : '') +
      (extraIng.length ? '<p class="meta ck-day-extra" style="margin:-.2em 0 .5em"><b>Also on the shopping list for the day (snacks, not this dish):</b> ' + esc(extraIng.join(', ')) + '.</p>' : '') +
      '<ol style="margin:0 0 .6em;padding-left:1.3em">' + (r.steps || []).map(function (s) { return '<li style="margin:.3em 0">' + esc(ctx.pers(s)) + '</li>'; }).join('') + '</ol>' +
      (r.babyNote ? '<p class="gentle" style="margin:.4em 0"><b>For ' + esc(ctx.childLabel()) + ':</b> ' + esc(ctx.pers(r.babyNote)) + '</p>' : '') +
      (r.tip ? '<p class="meta" style="margin:.3em 0 0"><b>Beginner tip:</b> ' + esc(ctx.pers(r.tip)) + '</p>' : '') +
      // a Filipino dish: its words in Tagalog, to hear (the Tagalog voice, like the lessons)
      (Array.isArray(r.words) && r.words.length ? '<div class="ck-tl" style="margin-top:.5em"><p class="meta" style="margin:0 0 .2em"><b>In Tagalog:</b></p><ul class="list">' +
        r.words.map(function (w) { return '<li class="row"><span class="grow"><b lang="tl">' + esc(w.tl) + '</b> <span class="meta">' + esc(w.en) + '</span></span><button class="link small hear" type="button" data-tl-say="' + esc(w.tl) + '" aria-label="Hear ' + esc(w.tl) + '">🔊</button></li>'; }).join('') + '</ul></div>' : '') +
      '</details>';
  }

  /* ---- Cronometer-style target bar row ---- */
  function targetBarHtml(b, who) {
    var w = Math.max(0, Math.min(100, b.pct));
    var cls = b.pct >= 80 && (who === 'child' || b.key !== 'kcal' || b.pct <= 125) ? ' ck-hit'
      : (who === 'me' && b.key === 'kcal' && b.pct > 125 ? ' ck-over' : '');
    return '<div class="ck-tbar" data-tbar="' + esc(b.key) + '">' +
      '<div class="ck-tbar-top"><span>' + esc(b.label) + '</span><span class="meta"><b>' + esc(b.val) + '</b> / ' + esc(b.target) + ' ' + esc(b.unit) + ' (' + esc(b.pct) + '%)</span></div>' +
      '<div class="ck-track" role="progressbar" aria-label="' + esc(b.label + ': ' + b.val + ' of ' + b.target + ' ' + b.unit) + '" aria-valuemin="0" aria-valuemax="' + esc(b.target) + '" aria-valuenow="' + esc(b.val) + '">' +
      '<div class="ck-fill' + cls + '" style="width:' + w + '%"></div></div></div>';
  }

  function targetsCardHtml(S, ctx) {
    var K = root.CookCore, d = ctx.logNow, tIso = K.iso(d);
    if (!K.dailyNutrition) return '';
    var who = ctx.targetWho === 'child' ? 'child' : 'me';
    var range = ctx.targetRange === '7d' ? '7d' : 'day';
    var cName = ctx.childLabel();
    var dn = K.dailyNutrition(S, who, tIso, { range: range });
    if (!dn) return '';
    var mainKeys = who === 'child' ? ['kcal', 'pro', 'fat', 'iron', 'ca'] : ['kcal', 'pro', 'carb', 'fat', 'fib'];
    var mainBars = dn.bars.filter(function (b) { return mainKeys.indexOf(b.key) >= 0; });
    var moreBars = dn.bars.filter(function (b) { return mainKeys.indexOf(b.key) < 0; });
    var whoLbl = who === 'child' ? cName : 'Me';
    var whenLbl = range === '7d'
      ? (dn.days ? '7-day daily average (' + dn.days + ' day' + (dn.days === 1 ? '' : 's') + ' logged)' : '7-day daily average (nothing logged yet)')
      : (dn.entries ? dn.entries + ' meal' + (dn.entries === 1 ? '' : 's') + ' logged on ' + tIso : 'Nothing logged yet on ' + tIso);

    var h = '<div class="card ui" id="ck-targets">' +
      '<div class="row" style="margin-bottom:6px"><h3 class="grow" style="margin:0">Daily targets</h3>' +
      '<div class="chips" role="group" aria-label="Target person">' +
      '<button class="chip" type="button" data-ck-twho="me" aria-pressed="' + (who === 'me') + '">Me</button>' +
      '<button class="chip" type="button" data-ck-twho="child" aria-pressed="' + (who === 'child') + '">' + esc(cName) + '</button></div></div>' +
      '<div class="row" style="margin-bottom:6px"><span class="meta grow">' + esc(whenLbl) + '</span>' +
      '<div class="chips" role="group" aria-label="Target time range">' +
      '<button class="chip" type="button" data-ck-trange="day" aria-pressed="' + (range === 'day') + '">Day</button>' +
      '<button class="chip" type="button" data-ck-trange="7d" aria-pressed="' + (range === '7d') + '">7-day avg</button></div></div>';

    h += mainBars.map(function (b) { return targetBarHtml(b, who); }).join('');
    if (dn.unmatched > 0) {
      h += '<p class="meta" style="margin:.4em 0 0">' + dn.unmatched + ' logged item' + (dn.unmatched === 1 ? '' : 's') + ' had no offline estimate — tap “Edit numbers”, “Estimate with AI”, or “+ Pick foods”.</p>';
    }
    h += '<details id="ck-micro" style="margin-top:6px"><summary class="meta">More nutrients (' + moreBars.map(function (b) { return b.label; }).join(', ') + ')</summary>' +
      moreBars.map(function (b) { return targetBarHtml(b, who); }).join('') + '</details>';

    var editKeys = ['kcal', 'pro', 'carb', 'fat', 'fib', 'iron', 'ca'];
    h += '<details id="ck-tedit" style="margin-top:2px"><summary class="meta">Customize ' + esc(whoLbl) + '’s targets</summary>' +
      '<div class="row" style="flex-wrap:wrap;gap:8px;margin-top:6px">' + editKeys.map(function (k) {
        var meta = K.nutri.NUTRI_META[k];
        return '<label style="flex:1 1 115px;min-width:0;box-sizing:border-box"><span class="meta">' + esc(meta.label + ' (' + meta.unit + ')') + '</span>' +
          '<input type="number" style="width:100%;box-sizing:border-box;min-width:0" min="1" step="' + (k === 'iron' ? '0.5' : '1') + '" data-ck-tval="' + k + '" value="' + esc(dn.targets[k]) + '"></label>';
      }).join('') + '</div>' +
      '<div class="row" style="margin-top:8px"><button class="primary" type="button" id="ck-t-save">Save targets</button>' +
      '<button class="link" type="button" id="ck-t-reset">Reset defaults</button></div></details>';

    h += '<p class="meta" style="margin:.5em 0 0">Rough everyday estimates from logged foods' +
      (who === 'child' ? ' (scaled by how much she actually ate; toddler appetites vary day to day)' : '') +
      '. General reference only — not medical or paediatric advice.</p></div>';
    return h;
  }

  /* ---- Tab 1: Today (#cook) ---- */
  var MAMA_CHIPS = ['Nilaga', 'Tinolang manok', 'Chicken adobo', 'Sinigang na baboy', 'Sopas', 'Ginisang monggo', 'Arroz caldo', 'Pancit bihon', 'Giniling'];
  // 718: when to eat a cooked dish. From 9 pm on its last day "eat today" is mostly over: say it's best thrown out
  // tomorrow instead. long: the Cooking page (names the day); short: Home's card.
  function eatWhen(c, now, long) {
    var dn = function (iso) { return new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)).toLocaleDateString('en-US', { weekday: 'short' }); };
    if (c.old) return long ? 'made ' + dn(c.made) + ': over 3 days, best thrown out' : 'over 3 days old: best thrown out';
    if (c.daysLeft <= 0) return now && now.getHours() >= 21 ? 'last day: best thrown out tomorrow' : 'eat today';
    return long ? 'eat by ' + dn(c.eatBy) : c.daysLeft === 1 ? 'eat by tomorrow' : 'eat by ' + dn(c.eatBy);
  }
  // 683: cooked food that needs eating today or tomorrow (or is past 3 days) on Home, so it gets eaten before
  // more is cooked; one tap for a serving eaten, or all of it gone (cook.js wires the buttons; moved here in 704)
  function cookedHomeHtml(S, d) {
    var P = root.CookPlan, list = P && P.cookedList ? P.cookedList(S, d, { withSaved: true }).filter(function (c) { return c.old || c.daysLeft <= 1; }) : [];
    if (!list.length) return '';
    return '<div class="ui" id="ck-home-cooked" tabindex="-1" style="margin:0 0 8px"><p class="meta" style="margin:0">In the fridge, cooked:</p><ul class="list">' +
      list.map(function (c) {
        return '<li class="row"><div class="grow"><span>' + esc(c.title) + '</span><div class="meta ck-soon">' +
          (c.old || !c.servings ? '' : c.servings + ' serving' + (c.servings === 1 ? '' : 's') + ' · ') + esc(eatWhen(c, d)) + (c.old ? '' : esc(savedText(c, d))) + '</div></div>' +
          (c.old || !c.servings ? '' : '<button type="button" data-ck-home-eat="' + esc(c.key) + '" aria-label="Had one serving of ' + esc(c.title) + '">Had some</button>') +
          '<button class="link" type="button" data-ck-home-gone="' + esc(c.key) + '" aria-label="' + esc(c.title) + ' is gone">Gone</button></li>';
      }).join('') + '</ul></div>';
  }
  // 696: " · 1 more saved for Thu lunch" (servings a planned Leftovers meal already took)
  function savedText(c, now) {
    var sv = c && c.saved || [];
    if (!sv.length) return '';
    var t = root.CookCore.iso(now), tom = root.WLDates ? root.WLDates.addDays(t, 1) : null;
    return ' · ' + (c.servings ? sv.length + ' more saved' : 'all saved') + ' for ' + sv.slice(0, 2).map(function (x) {
      var dn = x.date === t ? 'today’s' : x.date === tom ? 'tomorrow’s' : new Date(+x.date.slice(0, 4), +x.date.slice(5, 7) - 1, +x.date.slice(8, 10)).toLocaleDateString('en-US', { weekday: 'short' });
      return dn + ' ' + x.meal;
    }).join(' and ') + (sv.length > 2 ? ' and more' : '');
  }
  // 690/691: a Leftovers meal eating cooked food from the fridge (nothing to cook or buy)
  function fridgeLeft(S, slot) { var P = root.CookPlan; return !!(P && P.fromFridge && P.fromFridge(S, slot)); }
  function todayHtml(S, ctx) {
    var K = root.CookCore, d = ctx.realNow, tIso = K.iso(d);
    var soon = K.expiringSoon(S, d, 3);
    var pastList = function (xs) { // 856: "spinach, bok choy, pears and 9 more"
      var names = xs.map(function (x) { return x.item.name; });
      return names.length <= 4 ? names.join(', ') : names.slice(0, 3).join(', ') + ' and ' + (names.length - 3) + ' more';
    };
    var matches = soon.length ? K.matchExpiring(S, d, 3) : [];
    var wk = ctx.wk;
    var day = (S.plan && S.plan.days && S.plan.days[tIso]) || {};

    var h = subnav('') + '<h1>Cooking</h1>';
    if (wk && (wk.trainedToday || wk.plannedToday)) {
      h += '<p class="meta ui" id="ck-move-note">' + (wk.trainedToday
        ? 'Move workout logged today: aim for a solid protein portion and carbs at your next meal for recovery (general guidance).'
        : 'Move workout on the schedule today (' + wk.thisWeek + ' of ' + wk.target + ' this week): high-protein meals are highlighted below.') + '</p>';
    } else {
      h += '<p class="meta ui">Simple beginner meals for you and ' + esc(ctx.childLabel()) + '. Tap “Mama cooked” or “Not making” any time — the shopping list adjusts automatically.</p>';
    }
    if (K.dailyNutrition) {
      var meToday = K.dailyNutrition(S, 'me', tIso);
      var chToday = K.dailyNutrition(S, 'child', tIso);
      if ((meToday && meToday.entries) || (chToday && chToday.entries)) {
        var bits = [];
        if (meToday && meToday.entries) bits.push('Me: ' + meToday.totals.kcal + ' kcal (' + meToday.bars[0].pct + '%) · ' + meToday.totals.pro + ' g pro');
        if (chToday && chToday.entries) bits.push(ctx.childLabel() + ': ' + chToday.totals.kcal + ' kcal (' + chToday.bars[0].pct + '%)');
        h += '<div class="card ui" id="ck-today-targets"><div class="row"><span class="meta grow">' + esc(bits.join(' · ')) + '</span><a class="link" href="#cook/log">Targets</a></div></div>';
      }
    }
    h += '<div class="row ui" style="margin:0 0 8px"><a class="btn" id="ck-say-open" href="#cook/say/listen">🎤 Tell Cooking what we ate or have</a></div>' + assistLine(S, 'ck-assist-line');
    if (ctx.undo) h += '<div class="card ui" id="ck-sick-undo-card">' + undoHtml(ctx) + '</div>';
    if (ctx.sick) {
      var sickOffer = K.sickSoupOffer && K.sickSoupOffer(S, d);
      if (sickOffer) {
        h += '<div class="card ui" id="ck-sick-card"><h3>Warm soup for a sick day?</h3>' +
          '<p class="meta" style="margin-bottom:6px">Swap ' + (sickOffer.isTomorrow ? 'tomorrow’s' : 'tonight’s') + ' dinner in one tap — gentle, warm, and updates your shopping list.</p>' +
          '<div class="chips">' + sickOffer.soups.map(function (sp) {
            return '<button class="chip" type="button" data-sick-soup="' + esc(sickOffer.date + '|' + sp.id) + '">' + esc(sp.shortName) + '</button>';
          }).join('') + '</div></div>';
      }
    }
    // 655: cooked food in the fridge, oldest first (eat it before cooking more)
    var CP = root.CookPlan, cooked = CP && CP.cookedList ? CP.cookedList(S, d, { withSaved: true }) : [];
    // 840: this week's waste so far, and the dish thrown out most lately with a one-tap "Cook it smaller"
    var wasteNow = CP && CP.wasteLine ? CP.wasteLine(S, d) : '', wasteDish = CP && CP.mostWasted ? CP.mostWasted(S, d) : null;
    var wasteHtml = (wasteNow ? '<p class="meta" id="ck-waste" style="margin:.3em 0 0">This week so far: ' + esc(wasteNow) + '</p>' : '') +
      (wasteDish ? '<div class="row" id="ck-waste-dish" style="margin-top:6px;gap:8px;flex-wrap:wrap"><span class="meta grow">Thrown out most lately: ' + esc(wasteDish.title) + ' (' + wasteDish.times + ' times in 3 weeks)' +
        (wasteDish.chosen ? '. Cooked at ¾ size now.' : '') + '</span>' +
        (wasteDish.chosen ? '<button class="link" type="button" data-ck-dish-smaller="0" data-ck-dish="' + esc(wasteDish.title) + '" aria-label="' + esc('Cook ' + wasteDish.title + ' at full size again') + '">Full size again</button>'
          : '<button type="button" data-ck-dish-smaller="1" data-ck-dish="' + esc(wasteDish.title) + '" aria-label="' + esc('Cook ' + wasteDish.title + ' smaller from now on') + '">Cook it smaller</button>') + '</div>' : '');
    if (cooked.length || wasteHtml) {
      h += '<div class="card ui" id="ck-cooked"><h3>In the fridge, cooked</h3>' + (cooked.length ? '' : '<p class="meta" style="margin:0">Nothing cooked in the fridge right now.</p>') + wasteHtml;
    }
    if (cooked.length) {
      h += '<ul class="list">' + cooked.map(function (c) {
        var when = eatWhen(c, d, true);
        return '<li class="row" data-ck-cooked="' + esc(c.key) + '"><div class="grow"><span>' + esc(c.title) + '</span><div class="meta' + (c.old || c.daysLeft === 0 ? ' ck-soon' : '') + '">' +
          (c.servings ? c.servings + ' serving' + (c.servings === 1 ? '' : 's') + ' · ' : '') + esc(when) + esc(savedText(c, d)) + '</div></div>' +
          (c.old || !c.servings ? '' : '<button type="button" data-ck-cooked-eat="' + esc(c.key) + '" aria-label="Had one serving of ' + esc(c.title) + '">Had some</button>') +
          // 787: too much cooked: the rest goes in the freezer (not once it's past its fridge days)
          (c.old || !c.servings ? '' : '<button class="link" type="button" data-ck-cooked-freeze="' + esc(c.key) + '" aria-label="' + esc('Freeze the rest of ' + c.title) + '">Freeze</button>') +
          '<button class="link" type="button" data-ck-cooked-gone="' + esc(c.key) + '" aria-label="' + esc(c.title) + ' is gone">Gone</button></li>';
      }).join('') + '</ul><p class="meta" style="margin:.3em 0 0">Cooked food keeps about 3 days in the fridge. The Cooking chat plans these first.</p>';
    }
    if (cooked.length || wasteHtml) h += '</div>';
    // 856: things already past their day aren't "use today": a fridge list not updated for a while listed everything
    // as (today); they get one line that asks him to check them, and Use soon keeps what is still good
    var past = soon.filter(function (x) { return x.daysLeft < 0; }), fresh = soon.filter(function (x) { return x.daysLeft >= 0; });
    if (soon.length) {
      h += '<div class="card ui" id="ck-soon" style="border-color:var(--warn)"><h3>Use soon</h3>' +
        (fresh.length ? '<p class="meta" style="margin-bottom:6px">' + fresh.map(function (x) {
          return esc(x.item.name) + ' (' + (x.daysLeft <= 0 ? 'today' : x.daysLeft + ' d') + ')';
        }).join(' · ') + '</p>' : '') +
        (past.length ? '<p class="meta" id="ck-soon-past" style="margin-bottom:6px">Past their day: ' + esc(pastList(past)) +
          '. Still there? <a class="link" href="#cook/pantry">Check the fridge list</a></p>' : '') +
        (matches.length ? '<div class="chips">' + matches.map(function (m) {
          return '<button class="chip" type="button" data-use-recipe="' + esc(m.recipe.id) + '" data-use-meal="' + esc(m.recipe.meal) + '">Plan for ' + esc(K.MEAL_LABEL[m.recipe.meal].toLowerCase()) + ': ' + esc(m.recipe.title) + '</button>';
        }).join('') + '</div>' : '<a class="link" href="#cook/pantry">Open fridge list</a>') + '</div>';
    }
    if (S.plan && S.plan.note) {
      h += '<div class="card ui" id="ck-plan-note"><div class="meta">This week’s note</div><p style="margin:.2em 0 0">' + esc(S.plan.note) + '</p></div>';
    }

    // 655: after "Made it" on a lunch or dinner: how much is left (one tap; None so it isn't asked again)
    var leftAsk = function (meal, slot) {
      if (meal === 'breakfast' || slot.status !== 'made' || slot.leftover || !CP || !CP.setCooked || CP.cookedAsked(S, tIso, meal)) return '';
      return '<div class="ui ck-left-ask" style="margin-top:8px"><p class="meta" id="ck-left-q-' + meal + '" style="margin:0 0 4px">Any left over? (servings in the fridge)' +
        (slot.thawed ? ' · ' + slot.thawed.n + ' came out of the freezer' : '') + '</p>' + // 791
        '<div class="chips" role="group" aria-labelledby="ck-left-q-' + meal + '">' + [['0', 'None'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4+']].map(function (o) {
          return '<button class="chip" type="button" data-ck-left="' + meal + '|' + o[0] + '">' + o[1] + '</button>';
        }).join('') + '</div></div>';
    };
    // 790: a "From the freezer" meal tomorrow: thaw it in the fridge tonight
    var CPf = root.CookPlan, tmr = (S.plan && S.plan.days && S.plan.days[root.WLDates.addDays(tIso, 1)]) || {};
    if (CPf && CPf.freezerItemFor) K.MEALS.forEach(function (meal) {
      var sl = tmr[meal], fi = sl && sl.status === 'planned' ? CPf.freezerItemFor(S, sl.title) : null;
      if (!fi) return;
      h += '<div class="card ui" id="ck-thaw-' + meal + '"><div class="meta">Tomorrow’s ' + esc((K.MEAL_LABEL[meal] || meal).toLowerCase()) + ' is from the freezer</div>' +
        '<p style="margin:.2em 0 6px">Move <b>' + esc(fi.name.replace(/ \(cooked\)$/, '')) + '</b> to the fridge today so it thaws in time.</p>' +
        '<div class="row"><button type="button" data-ck-thawmeal="' + esc(fi.id) + '">Move to fridge to thaw</button></div></div>';
    });
    K.MEALS.forEach(function (meal) {
      var slot = day[meal] || { recipeId: null, title: '', status: 'planned', note: '' };
      var r = K.recipeById(S, slot.recipeId);
      var frzIt = slot.status === 'planned' && CPf && CPf.freezerItemFor ? CPf.freezerItemFor(S, slot.title) : null; // 790
      if (slot.status === 'skipped' || slot.status === 'out') {
        var outTxt = slot.status === 'out' ? 'Out / party' + (slot.note ? ': ' + slot.note : '') : 'Not making';
        h += '<div class="card ui" data-ck-meal="' + meal + '"><div class="row"><div class="grow"><div class="meta">' + esc(K.MEAL_LABEL[meal]) + ' · ' + esc(outTxt) + '</div>' +
          '<span class="meta">Off your shopping list.</span></div>' +
          '<button class="link" type="button" data-ck-reset="' + meal + '">Back to plan</button></div></div>';
        return;
      }
      var statusBadge = slot.status === 'made' ? ' <span class="tick">✓ Made</span>'
        : slot.status === 'mama' ? ' <span class="meta">· Mama cooked</span>' : slot.status === 'leftovers' ? ' <span class="meta">· Leftovers' + (fridgeLeft(S, slot) ? ' from the fridge' : '') + '</span>' : '';
      h += '<div class="card" data-ck-meal="' + meal + '">' +
        '<div class="meta ui">' + esc(K.MEAL_LABEL[meal]) + (slot.cookDays > 1 ? ' · Cook for ' + slot.cookDays + ' days' : slot.leftover ? ' · Leftovers' : '') + statusBadge + '</div>' +
        '<h3 style="margin:.2em 0">' + esc(slot.status === 'mama' ? (slot.note || 'Mama’s cooking') : (slot.title || 'Open slot')) + '</h3>' +
        (slot.status !== 'mama' ? recipeDetailsHtml(r, ctx, slot, tIso + '|' + meal) : (slot.title ? '<p class="meta ui">Original plan (' + esc(slot.title) + ') moved off the shopping list.</p>' : '') +
          // what she made (optional), right on the card: no system dialog + 1-tap Filipino dish chips
          '<form class="row ui ck-mama-form" data-ck-mama-form="' + meal + '" style="margin-top:6px"><label class="sr" for="ck-mama-' + meal + '">What did Mama cook? (optional)</label>' +
          '<input type="text" class="grow" id="ck-mama-' + meal + '" maxlength="200" placeholder="What did Mama cook? (optional)" value="' + esc(slot.note || '') + '" autocomplete="off">' +
          '<button type="submit">Save</button></form>' +
          '<div class="chips ui" style="margin-top:6px">' + MAMA_CHIPS.map(function (dish) {
            return '<button class="chip" type="button" data-ck-mama-pick="' + meal + '|' + esc(dish) + '">' + esc(dish) + '</button>';
          }).join('') + '</div>') +
        '<div class="row ui" style="margin-top:8px">' +
        (frzIt ? '<button type="button" data-ck-thawmeal="' + esc(frzIt.id) + '">Move to fridge to thaw</button>' : '') +
        (slot.status === 'planned' ? '<button class="primary" type="button" data-ck-made="' + meal + '">Made it ✓</button>' : '') +
        (slot.status !== 'mama' ? '<button type="button" data-ck-mama="' + meal + '">Mama cooked</button>' : '') +
        (slot.status === 'planned' ? '<button class="link" type="button" data-ck-skip="' + meal + '">Not making</button><button class="link" type="button" data-ck-swap="' + meal + '">Swap</button>' : '') +
        (slot.status === 'leftovers' && slot.title ? (K.slotLogged(S, tIso, meal) ? '<span class="tick" data-ck-logged="' + meal + '">✓ In your food log</span>' : '<button type="button" data-ck-logmeal="' + meal + '">Log to food log</button>') : '') + // 697
        (slot.status === 'leftovers' ? '<button class="link" type="button" data-ck-reset="' + meal + '">Back to plan</button>' : '') +
        (slot.status === 'made' || slot.status === 'mama' ? (K.slotLogged(S, tIso, meal) ? '<span class="tick" data-ck-logged="' + meal + '">✓ In your food log</span>' : '<button type="button" data-ck-logmeal="' + meal + '">Log to food log</button>') + '<button class="link" type="button" data-ck-reset="' + meal + '">Back to plan</button>' : '') +
        '</div>' + leftAsk(meal, slot) + tlOffer(r, slot) + '</div>';
    });

    h += '<div class="row ui" style="margin-top:4px"><a class="btn primary" href="#cook/log">Log food &amp; targets</a><a class="btn" href="#cook/pantry">Fridge &amp; shopping list</a></div>';
    h += '<p class="meta ui" style="margin-top:10px">General everyday cooking and fitness guidance only — not medical or paediatric nutrition advice.</p>';
    return h;
  }

  /* ---- Tab 2: Week (#cook/week) and Chat (#cook/chat) are in cook-plan-views.js ---- */

  /* ---- Tab 3: Food log & Cronometer-style targets (#cook/log) ---- */
  var CHILD_QUICK = ['PB on toast', 'Scrambled egg', 'Banana', 'Avocado', 'Greek yogurt', 'Mac & cheese', 'Chicken & rice'];
  var ME_QUICK = ['PB on brioche', '2 eggs & toast', 'Chicken & rice', 'Greek yogurt & berries', 'Protein shake', 'Sandwich'];
  function logHtml(S, ctx) {
    var K = root.CookCore, d = ctx.logNow, tIso = K.iso(d);
    var day = (S.plan && S.plan.days && S.plan.days[tIso]) || {};
    var dinnerFood = K.slotFood(S, tIso, 'dinner'), dinnerTitle = dinnerFood ? dinnerFood.text : '';
    var cName = ctx.childLabel();
    var cSum = K.childSummary(S, d);

    var h = subnav('log') + '<h1>Food log &amp; targets</h1>';
    if (ctx.logDateOverride) {
      h += '<div class="card ui" id="ck-log-daybar"><div class="row"><span class="grow">Logging actual meals for <b>' + esc(dayHeading(ctx.logDateOverride, ctx.realNow)) + '</b></span><button class="link" type="button" id="ck-log-today">Back to today</button></div></div>';
    }
    h += '<div id="ck-targets-wrap">' + targetsCardHtml(S, ctx) + '</div>';

    // Child food log: Offered vs Actually ate (1-tap quick-add + searchable food picker)
    h += '<div class="card ui" id="ck-log-child"><h3>What ' + esc(cName) + ' ate</h3>' +
      '<p class="meta">Tap quick foods or pick from the food list — scaled automatically by how much she actually ate.</p>' +
      '<div class="chips" id="ck-c-meal" style="margin:6px 0">' + K.ALL_MEALS.map(function (m) {
        return '<button class="chip" type="button" data-cmeal="' + m + '" aria-pressed="' + (m === 'lunch') + '">' + esc(K.MEAL_LABEL[m]) + '</button>';
      }).join('') + '</div>' +
      '<div class="chips" id="ck-c-quick" style="margin:6px 0"><button class="chip" type="button" id="ck-c-pick">+ Pick foods</button>' +
      CHILD_QUICK.map(function (q) { return '<button class="chip" type="button" data-cquick="' + esc(q) + '">+ ' + esc(q) + '</button>'; }).join('') + '</div>' +
      '<label for="ck-c-offered">What was offered</label>' +
      '<input type="text" id="ck-c-offered" placeholder="e.g. oatmeal, mashed banana, egg">' +
      (dinnerTitle ? '<div class="row" style="margin:4px 0 6px"><button class="link" type="button" id="ck-c-same">Fill from today’s dinner (soft/unsalted)</button></div>' : '') +
      '<div class="meta" style="margin:8px 0 4px">How much did she actually eat?</div>' +
      '<div class="chips" id="ck-c-ate">' + K.CHILD_ATE.map(function (v) {
        return '<button class="chip" type="button" data-cate="' + esc(v) + '" aria-pressed="' + (v === 'About half') + '">' + esc(v) + '</button>';
      }).join('') + '</div>' +
      '<label for="ck-c-note" style="display:block;margin-top:8px">Note (optional)</label>' +
      '<input type="text" id="ck-c-note" placeholder="e.g. loved the banana, new texture">' +
      '<div class="row" style="margin-top:10px"><button class="primary" id="ck-c-save" type="button">Save ' + esc(cName) + '’s meal</button></div>' +
      (cSum.liked.length ? '<p class="meta" id="ck-c-liked" style="margin:10px 0 0"><b>Ate well lately:</b> ' + esc(cSum.liked.join(' · ')) + '</p>' : '') +
      '</div>';

    // Adult food log: 1-tap quick-add + searchable food picker + rough portion + tags
    h += '<div class="card ui" id="ck-log-me"><h3>What I ate</h3>' +
      '<div class="chips" id="ck-m-meal" style="margin:6px 0">' + K.ALL_MEALS.map(function (m) {
        return '<button class="chip" type="button" data-mmeal="' + m + '" aria-pressed="' + (m === 'dinner') + '">' + esc(K.MEAL_LABEL[m]) + '</button>';
      }).join('') + '</div>' +
      '<div class="chips" id="ck-m-quick" style="margin:6px 0"><button class="chip" type="button" id="ck-m-pick">+ Pick foods</button>' +
      ME_QUICK.map(function (q) { return '<button class="chip" type="button" data-mquick="' + esc(q) + '">+ ' + esc(q) + '</button>'; }).join('') + '</div>' +
      '<label for="ck-m-text">Meal or snack</label>' +
      '<input type="text" id="ck-m-text" placeholder="e.g. chicken & broccoli rice, or Mama’s sinigang">' +
      '<div class="row" style="margin:4px 0 6px">' +
      (dinnerTitle ? '<button class="link" type="button" id="ck-m-same">Use today’s dinner</button>' : '') +
      '<button class="link" type="button" id="ck-m-mama-fill">Mama’s cooking</button></div>' +
      '<div class="meta" style="margin:6px 0 4px">Rough portion</div>' +
      '<div class="chips" id="ck-m-portion">' + K.PORTIONS.map(function (p) {
        return '<button class="chip" type="button" data-mport="' + esc(p) + '" aria-pressed="' + (p === 'Regular') + '">' + esc(p) + '</button>';
      }).join('') + '</div>' +
      '<div class="meta" style="margin:8px 0 4px">Quick tags (optional)</div>' +
      '<div class="chips" id="ck-m-tags">' + K.ME_TAGS.map(function (tg) {
        return '<button class="chip" type="button" data-mtag="' + esc(tg) + '" aria-pressed="false">' + esc(tg) + '</button>';
      }).join('') + '</div>' +
      '<div class="row" style="margin-top:10px"><button class="primary" id="ck-m-save" type="button">Save my meal</button></div></div>';

    // Recent logs list (transparent breakdown, manual number edit, and optional AI estimate)
    var recent = (S.logs || []).slice(0, 20);
    var canAi = !!(ctx.askable && ctx.askable());
    var nq = ctx.queuedFor ? ctx.queuedFor('cook-nutri') : [];
    var WL = root.WL;
    h += '<div class="card ui" id="ck-log-list"><h3>Recent meals</h3>' +
      (ctx.nutriErr ? '<p class="no" id="ck-nutri-err" style="margin:0 0 6px">' + esc(ctx.nutriErr) + '</p>' : '') +
      (nq.length && WL.pc && WL.pc.queuedText ? '<div class="meta" id="ck-nutri-queued" style="margin:0 0 6px">' + esc(WL.pc.queuedText()) + ' ' + (WL.pc.cancelHtml ? WL.pc.cancelHtml(nq.map(function (x) { return x.id; }), nq.length === 1 ? 'this nutrition estimate' : 'these nutrition estimates') : '') + '</div>' : '') +
      (recent.length ? '<ul class="list">' + recent.map(function (x) {
      var who = x.who === 'child' ? cName : 'Me';
      var est = K.nutri ? K.nutri.estimateEntry(x, S.customFoods, K.RECIPES) : null;
      var estTxt = est && est.matched && est.nutri.kcal > 0 ? ' · ~' + Math.round(est.nutri.kcal) + ' kcal, ' + Math.round(est.nutri.pro) + ' g pro' : '';
      var whyTxt = est && est.summary
        ? est.summary
        : 'No offline match yet — tap “Edit numbers”' + (canAi ? ' or “Estimate with AI”' : '') + '.';
      var body = x.who === 'child'
        ? 'Offered: ' + esc(x.offered) + ' · <b>' + esc(x.ate) + '</b>' + (x.note ? ' (' + esc(x.note) + ')' : '')
        : esc(x.text) + ' · ' + esc(x.portion) + (x.tags && x.tags.length ? ' (' + esc(x.tags.join(', ')) + ')' : '');
      var busyThis = ctx.nutriBusyId === x.id;
      return '<li class="entry" data-log-id="' + esc(x.id) + '"><span class="kind">' + esc(who + ' · ' + (K.MEAL_LABEL[x.meal] || x.meal)) + '</span> <span class="when">' + esc(x.date + estTxt) + '</span>' +
        '<p>' + body + '</p>' +
        '<div class="meta ck-est-why" style="margin-top:2px">' + esc(whyTxt) + '</div>' +
        '<div class="row" style="margin-top:2px;gap:6px">' +
        '<button class="link" type="button" data-log-edit="' + esc(x.id) + '">Edit numbers</button>' +
        (canAi ? '<button class="link" type="button" data-log-ai="' + esc(x.id) + '"' + (ctx.nutriBusyId ? ' disabled' : '') + '>' + (busyThis ? 'Estimating…' : 'Estimate with AI') + '</button>' : '') +
        '<button class="link ck-log-del" type="button" data-id="' + esc(x.id) + '" aria-label="Delete meal log">Delete</button>' +
        '</div><div class="ck-log-ed" hidden></div></li>';
    }).join('') + '</ul>' : '<p class="meta">Nothing logged yet.</p>') + '</div>';
    return h;
  }

  /* ---- Tab 4: Fridge, Pantry & Shopping List (#cook/pantry) ---- */
  var PANTRY_QUICK = [
    ['Eggs', 'dairy', 21], ['Milk', 'dairy', 7], ['Spinach', 'produce', 4], ['Chicken thighs', 'meat', 3],
    ['Banana', 'produce', 5], ['Greek yogurt', 'dairy', 10], ['Broccoli', 'produce', 5], ['Avocado', 'produce', 4]
  ];
  function pantryHtml(S, ctx) {
    var K = root.CookCore, WL = root.WL, d = ctx.realNow;
    var list = K.shoppingList(S, d), items = K.sortedPantry(S, d);
    var pq = ctx.queuedFor('cook-photo');

    var h = subnav('pantry') + '<h1>Fridge &amp; shopping list</h1>';

    // Shopping list card
    var unbought = list.some(function (x) { return !x.bought; });
    h += '<div class="card ui" id="ck-shop"><h3>Needed for this week’s plan</h3>' +
      '<p class="meta">Auto-calculated from remaining planned meals minus what’s plenty in your fridge, plus what you ran out of. Tapping “Bought” adds it straight to your fridge with a default shelf life.</p>' +
      (unbought ? '<div class="row" style="margin:6px 0"><button type="button" id="ck-shop-copy">Copy list</button></div>' : '');
    if (list.length) {
      h += '<ul class="list">' + list.map(function (x, i) {
        var qtyTxt = K.shopText(x); // 641: a spoonful of salt is just "salt" on the list
        return '<li class="row' + (x.bought ? ' is-done' : '') + '">' +
          '<button class="tick-box" type="button" data-buy="' + i + '" aria-label="' + esc((x.bought ? 'Unmark ' : 'Mark bought: ') + x.name) + '">' + (x.bought ? '✓' : '') + '</button>' +
          '<div class="grow"><span class="task-text"><b>' + esc(qtyTxt) + '</b></span>' +
          '<div class="meta">' + esc(K.CAT_LABEL[x.cat] || x.cat) + (!x.bought && x.haveStatus === 'low' ? ' · running low' : '') + (x.onlyOut ? ' · you ran out' : ' · for ' + esc(x.meals.slice(0, 2).join(', ') + (x.meals.length > 2 ? ' and ' + (x.meals.length - 2) + ' more' : ''))) + '</div></div></li>';
      }).join('') + '</ul>';
    } else {
      h += '<p class="meta">You already have everything for this week’s planned meals (or all slots are marked done / Mama cooked / skipped).</p>';
    }
    h += '</div>';

    // Photo pantry check card (PC link or cloud queue)
    if (root.CookShop && ctx.shop) h += root.CookShop.html(S, ctx.shop); // prices at his stores
    h += '<div class="card ui" id="ck-photo-card"><h3>Check what’s left with a photo</h3>' +
      '<p class="meta">Snap a photo of your fridge shelf or an ingredient and let Claude / Gemini estimate what’s there and how much is left.</p>' +
      '<label class="sr" for="ck-photo-note">Photo note (optional)</label>' +
      '<input type="text" id="ck-photo-note" placeholder="Optional note, e.g. fridge shelf or how much milk is left">' +
      '<div class="row" style="margin-top:8px"><label class="btn primary" for="ck-photo-in" id="ck-photo-lbl">' + (ctx.photoBusy ? 'Checking photo…' : '📷 Take or pick a photo') + '</label>' +
      '<input type="file" id="ck-photo-in" accept="image/*" capture="environment" class="sr"></div>' +
      (ctx.photoErr ? '<p class="no" style="margin-top:6px">' + esc(ctx.photoErr) + '</p>' : '') +
      (pq.length && WL.pc && WL.pc.queuedText ? '<div class="meta" id="ck-photo-queued" style="margin-top:6px">' + esc(WL.pc.queuedText()) + ' ' + (WL.pc.cancelHtml ? WL.pc.cancelHtml(pq.map(function (x) { return x.id; }), 'this fridge photo check') : '') + '</div>' : '');
    if (S.lastPhoto && Array.isArray(S.lastPhoto.items) && S.lastPhoto.items.length) {
      h += '<div id="ck-photo-res" style="margin-top:10px;border-top:1px solid var(--line);padding-top:8px">' +
        '<p style="margin-bottom:4px"><b>Detected from photo:</b> ' + esc(S.lastPhoto.summary || '') + '</p><ul class="me-g">' +
        S.lastPhoto.items.map(function (it) {
          if (!it || typeof it.name !== 'string') return '';
          return '<li><b>' + esc(it.name) + '</b> — ' + esc(String(it.amount || it.status || 'spotted')) + (isFinite(+it.expiresInDays) && it.expiresInDays != null ? ' (~' + Math.round(+it.expiresInDays) + ' d)' : '') + '</li>';
        }).join('') + '</ul>' +
        '<div class="row" style="margin-top:8px"><button class="primary" id="ck-photo-apply" type="button">Update fridge with these</button><button class="link" id="ck-photo-clear" type="button">Dismiss</button></div></div>';
    }
    h += '</div>';

    // Add item form (with 1-tap common staples)
    h += '<div class="card ui" id="ck-pantry-add"><h3>Add to fridge / pantry</h3>' +
      '<div class="chips" id="ck-p-quick" style="margin:0 0 8px">' + PANTRY_QUICK.map(function (q) {
        return '<button class="chip" type="button" data-pquick="' + esc(q[0] + '|' + q[1] + '|' + q[2]) + '">+ ' + esc(q[0]) + '</button>';
      }).join('') + '</div>' +
      '<label for="ck-p-name">Item</label><input type="text" id="ck-p-name" placeholder="e.g. chicken thighs, spinach, milk">' +
      '<div class="row" style="margin-top:8px">' +
      '<input type="number" id="ck-p-qty" class="ck-custom-min" min="0" step="any" placeholder="Qty" aria-label="Quantity">' +
      '<input type="text" id="ck-p-unit" style="width:6.5em" placeholder="unit (g/cups)" aria-label="Unit">' +
      '<select id="ck-p-cat" style="width:auto;flex:1" aria-label="Category">' + K.CATS.map(function (c) { return '<option value="' + c + '">' + esc(K.CAT_LABEL[c]) + '</option>'; }).join('') + '</select></div>' +
      '<div class="meta" style="margin:8px 0 4px">How fast does it spoil?</div>' +
      '<div class="chips" id="ck-p-exp">' + [['2', '1–2 days'], ['4', '3–4 days'], ['7', '1 week'], ['14', '2 weeks'], ['', 'Keeps']].map(function (e, idx) {
        return '<button class="chip" type="button" data-pexp="' + e[0] + '" aria-pressed="' + (idx === 1) + '">' + esc(e[1]) + '</button>';
      }).join('') + '</div>' +
      '<div class="row" style="margin-top:10px"><button class="primary" id="ck-p-save" type="button">Add item</button></div></div>';

    // Inventory list (soonest expiring first, with category filter chips once 10+ items exist)
    var showCats = items.length >= 10;
    var activeCat = showCats && ctx.pantryCat && K.CATS.indexOf(ctx.pantryCat) >= 0 ? ctx.pantryCat : 'all';
    var visible = activeCat === 'all' ? items : items.filter(function (x) { return x.cat === activeCat; });
    h += '<div class="card ui" id="ck-pantry-list"><h3>In your fridge &amp; pantry (' + (activeCat === 'all' ? items.length : visible.length + ' of ' + items.length) + ')</h3>';
    if (showCats) {
      h += '<div class="chips" id="ck-pantry-cats" style="margin:6px 0 8px">' +
        '<button class="chip" type="button" data-pcat="all" aria-pressed="' + (activeCat === 'all') + '">All</button>' +
        K.CATS.map(function (c) {
          return '<button class="chip" type="button" data-pcat="' + c + '" aria-pressed="' + (activeCat === c) + '">' + esc(K.CAT_LABEL[c]) + '</button>';
        }).join('') + '</div>';
    }
    if (visible.length) {
      h += '<ul class="list">' + visible.map(function (x) {
        var dl = K.daysUntilExpiry(x, d), frz = x.cat === 'frozen' && K.frozenOn;
        var qtyTxt = x.qty != null && x.qty > 0 ? ' · ' + K.fmtQty(x.qty, x.unit, '', { exact: true }).amount : '';
        var thawedToday = x.thawed && x.thawed.on === K.iso(d);
        return '<li data-pcat-item="' + esc(x.cat || '') + '"><div class="row"><div class="grow"><b>' + esc(x.name) + '</b>' + esc(qtyTxt) + ' ' + (frz ? frozenBadge(K.frozenOn(x), dl) : expiryBadge(dl)) +
          '<div class="meta">' + esc(K.CAT_LABEL[x.cat] || x.cat) + ' · ' + esc(x.status) + (x.rebuy && x.status !== 'plenty' ? ' · on the shopping list' : '') +
          (x.thawed ? ' · thawing since ' + esc(shortDay(x.thawed.on)) : '') + '</div></div></div>' +
          '<div class="chips" style="margin-top:6px">' + K.STATUS.map(function (st) {
            return '<button class="chip" type="button" data-pst="' + esc(x.id) + '|' + st + '" aria-pressed="' + (x.status === st) + '">' + (st === 'plenty' ? 'Plenty' : st === 'low' ? 'Low' : 'Out') + '</button>';
          }).join('') +
          // 754: Out / Low: on the shopping list or not
          (x.status !== 'plenty' ? '<button class="link" type="button" data-prebuy="' + esc(x.id) + '" aria-pressed="' + !!x.rebuy + '" aria-label="' + esc((x.rebuy ? 'Don’t need ' : 'Add to shopping list: ') + x.name) + '">' + (x.rebuy ? 'Don’t need it' : 'Add to shopping list') + '</button>' : '') +
          // 770: frozen -> fridge to thaw (2-day eat-by); the same day it can go back
          (frz && x.status !== 'out' ? '<button class="link" type="button" data-pthaw="' + esc(x.id) + '" aria-label="' + esc('Move ' + x.name + ' to the fridge to thaw') + '">Move to fridge to thaw</button>' : '') +
          (thawedToday ? '<button class="link" type="button" data-prefreeze="' + esc(x.id) + '" aria-label="' + esc('Put ' + x.name + ' back in the freezer') + '">Back in the freezer</button>' : '') +
          '<button class="link" type="button" data-pdel="' + esc(x.id) + '" aria-label="Remove ' + esc(x.name) + '">Remove</button></div></li>';
      }).join('') + '</ul>';
    } else if (items.length) {
      h += '<p class="meta" id="ck-pantry-empty">No items in ' + esc(K.CAT_LABEL[activeCat] || activeCat) + '.</p>';
    } else {
      h += '<p class="meta">Nothing added yet. Add perishables here (or tick items bought above) and the app will nudge you to use them before they spoil.</p>';
    }
    h += '</div>';
    return h;
  }

  /* ---- Home card ---- */
  /* Right after a sick-day soup swap: one tap puts the planned dinner back. */
  function undoHtml(ctx) {
    var u = ctx && ctx.undo;
    return u ? '<div class="row ui" id="ck-sick-undo-row" style="margin-bottom:6px"><span class="meta grow">Swapped to ' + esc(u.title) + '.</span><button class="btn" id="ck-sick-undo" type="button" data-sick-undo="1">Undo: back to ' + esc(u.prevTitle) + '</button></div>' : '';
  }
  function cardHtml(S, ctx) {
    var K = root.CookCore, d = ctx.realNow, tIso = K.iso(d);
    var day = (S.plan && S.plan.days && S.plan.days[tIso]) || {};
    var hr = d.getHours();
    var pickMeal = hr < 11 ? 'breakfast' : hr < 15 ? 'lunch' : 'dinner';
    var slot = day[pickMeal] || day.dinner || {};
    var soon = K.expiringSoon(S, d, 2), soonFresh = soon.filter(function (x) { return x.daysLeft >= 0; });
    var headline = slot.status === 'mama' ? 'Mama cooked' + (slot.note ? ': ' + slot.note : '')
      : slot.status === 'skipped' ? 'Flexible day (skipped ' + (K.MEAL_LABEL[pickMeal] || 'meal').toLowerCase() + ')'
      : slot.status === 'out' ? 'Out / party' + (slot.note ? ': ' + slot.note : '')
      : slot.status === 'leftovers' ? 'Leftovers: ' + (slot.title || '')
      : (slot.title || 'Plan today’s meals');
    var sickOffer = ctx.sick && K.sickSoupOffer ? K.sickSoupOffer(S, d) : null;
    return '<div class="meta ui">Cooking · ' + esc(K.MEAL_LABEL[pickMeal] || 'Today') + '</div>' +
      '<h3>' + esc(headline) + '</h3>' +
      (slot.status === 'leftovers' ? '<p class="meta ui" id="ck-home-left">' + (fridgeLeft(S, slot) ? 'From the fridge: just reheat, nothing to cook.' : 'Leftovers: just reheat, nothing to cook.') + '</p>' : '') +
      // 856: what's still good first; only things past their day: say how many, to check the fridge list
      (soonFresh.length ? '<p class="meta ui" style="color:var(--warn)">Use soon: ' + esc(soonFresh.slice(0, 3).map(function (x) { return x.item.name + ' (' + (x.daysLeft <= 0 ? 'today' : x.daysLeft + ' d') + ')'; }).join(', ')) + '</p>'
        : soon.length ? '<p class="meta ui" id="ck-home-past">' + soon.length + (soon.length === 1 ? ' thing in the fridge list is' : ' things in the fridge list are') + ' past their day: <a class="link" href="#cook/pantry">check them</a></p>'
        : '<p class="meta ui">Beginner recipes, flexible when Mama cooks, food logs &amp; targets for you &amp; ' + esc(ctx.childLabel()) + '.</p>') +
      undoHtml(ctx) + (sickOffer ? '<div class="row ui" id="ck-sick-soup-row" style="margin-bottom:6px"><button class="btn" id="ck-sick-soup" type="button" data-sick-soup="' + esc(sickOffer.date + '|' + sickOffer.recipe.id) + '">Swap ' + (sickOffer.isTomorrow ? 'tomorrow’s' : 'tonight’s') + ' dinner for ' + esc(sickOffer.shortName) + '</button>' +
        // a sick evening: often nobody cooks it (Mama does, or it's toast); both stay one tap away on Home (457)
        (sickOffer.isTomorrow ? '' : '<button class="btn" type="button" id="ck-home-mama" data-ck-home-mama="' + esc(sickOffer.date) + '">Mama cooked</button><button class="btn" type="button" id="ck-home-skip" data-ck-home-skip="' + esc(sickOffer.date) + '">Not making</button>') + '</div>' : '') +
      '<div class="row ui"><a class="btn primary" href="#cook">Today’s meals</a><a class="btn" href="#cook/log">Log food</a><a class="btn" href="#cook/pantry">Fridge &amp; list</a></div>' +
      // 744: one sentence, said or typed, into the food log or the fridge
      '<div class="row ui" style="margin-top:6px"><a class="btn" id="ck-home-say" href="#cook/say/listen">🎤 Tell Cooking what we ate or have</a></div>' + assistLine(S, 'ck-home-assist');
  }
  /* 847: what his Google assistant logged, waiting to be checked */
  function assistLine(S, id) {
    var n = S && Array.isArray(S.assist) ? S.assist.length : 0;
    return n ? '<p class="ui" id="' + id + '" style="margin:6px 0 8px"><a class="link" href="#cook/say">' + n + (n === 1 ? ' thing' : ' things') + ' from your Google assistant to check</a></p>' : '';
  }

  /* His Tagalog data as stored (only cards are added to it, nothing else is rewritten). */
  function tlState() {
    if (!root.TagalogCore) return null;
    try {
      var raw = localStorage.getItem('wl.tagalog.v1'), st = raw ? JSON.parse(raw) : root.TagalogCore.defaults();
      if (!st || typeof st !== 'object') return null;
      if (!st.cards || typeof st.cards !== 'object') st.cards = {};
      return st;
    } catch (e) { return null; }
  }
  /* After he made a Filipino dish: its Tagalog words can join his Tagalog review (the ones he doesn't have yet). */
  function tlOffer(r, slot) {
    if (!r || slot.status !== 'made' || !Array.isArray(r.words) || !r.words.length || !root.TagalogCore) return '';
    var st = tlState(); if (!st) return '';
    var fresh = r.words.filter(function (w) { return !st.cards[w.tl]; });
    if (!fresh.length) return '<p class="meta ui ck-tl-added">' + esc(r.words.map(function (w) { return w.tl; }).join(', ')) + ': in your Tagalog review ✓</p>';
    return '<div class="row ui" style="margin-top:6px"><button type="button" data-ck-tl-add="' + esc(r.id) + '">Add ' + fresh.length + ' Tagalog word' + (fresh.length === 1 ? '' : 's') + ' to my review</button></div>';
  }

  root.CookViews = {
    tlState: tlState, tlOffer: tlOffer,
    subnav: subnav, dayHeading: dayHeading, expiryBadge: expiryBadge, recipeDetailsHtml: recipeDetailsHtml,
    targetsCardHtml: targetsCardHtml, todayHtml: todayHtml, logHtml: logHtml, pantryHtml: pantryHtml, cardHtml: cardHtml, savedText: savedText, eatWhen: eatWhen, cookedHomeHtml: cookedHomeHtml
  };
})(typeof window !== 'undefined' ? window : this);

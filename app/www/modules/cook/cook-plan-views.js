/* Cooking planner views: the Week page (who eats, nutrition charts, every meal with one-tap statuses) and the Chat
   page (#cook/chat, talking the week through with Claude). HTML only; cook.js wires them. Loaded after cook-views.js. */
(function (root) {
  'use strict';
  function esc(t) { return root.WL.esc(t); }
  function V() { return root.CookViews; }

  var STATUS_CHIPS = [['planned', 'Cook', 'wk-cook', 'We cook'], ['mama', 'Mama', 'wk-mama', 'Mama cooks'], ['out', 'Out', 'wk-out', 'Out or a party'], ['leftovers', 'Leftovers', 'wk-left', 'Leftovers'], ['skipped', 'Skip', 'wk-skip', 'Skip']];

  function personName(p, ctx) { return p.name === '{child}' ? ctx.childLabel() : ctx.pers(p.name); }
  function fmt(v, dec) { return dec ? (Math.round(v * 10) / 10).toFixed(1) : String(Math.round(v)); }
  function dayShort(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString(undefined, { weekday: 'short' }); }

  /* ---- who is eating ---- */
  function peopleHtml(S, ctx) {
    var P = root.CookPlan, p = P.get(S), open = ctx.peopleOpen;
    var eat = p.people.filter(function (q) { return q.eats; });
    var h = '<details class="card ui" id="ck-people"' + (open ? ' open' : '') + '><summary><b>Who’s eating</b> <span class="meta">' +
      esc(eat.map(function (q) { return personName(q, ctx); }).join(', ') || 'nobody yet') + '</span></summary>' +
      '<p class="meta" style="margin:.5em 0">Each person gets their own nutrition guide (general daily amounts for their age). Guests for one meal: tap the meal’s “+ guest”.</p><ul class="list">';
    p.people.forEach(function (q) {
      h += '<li data-person="' + esc(q.id) + '"><div class="row" style="flex-wrap:wrap;gap:8px">' +
        '<input class="grow" type="text" maxlength="30" value="' + esc(personName(q, ctx)) + '" data-person-name="' + esc(q.id) + '" aria-label="Name" style="min-width:8em"' + (q.name === '{child}' ? ' readonly' : '') + '>' +
        '<select data-person-kind="' + esc(q.id) + '" aria-label="' + esc(personName(q, ctx)) + ': age group" style="width:auto">' + P.KIND_IDS.map(function (k) {
          return '<option value="' + k + '"' + (k === q.kind ? ' selected' : '') + '>' + esc(P.KINDS[k].label) + '</option>';
        }).join('') + '</select></div>' +
        '<div class="row" style="gap:8px;margin-top:4px"><button class="chip" type="button" aria-pressed="' + (q.eats ? 'true' : 'false') + '" data-person-eats="' + esc(q.id) + '">' + (q.eats ? 'Eats with us ✓' : 'Not eating with us') + '</button>' +
        (q.id !== 'me' && q.id !== 'child' ? '<button class="link" type="button" data-person-del="' + esc(q.id) + '">Remove</button>' : '') + '</div></li>';
    });
    h += '</ul><form id="ck-person-add" class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><input class="grow" id="ck-person-new" type="text" maxlength="30" placeholder="Add someone (e.g. Lola)" aria-label="Add someone" style="min-width:8em">' +
      '<select id="ck-person-newkind" aria-label="Their age group" style="width:auto">' + P.KIND_IDS.map(function (k) { return '<option value="' + k + '"' + (k === 'adult-f' ? ' selected' : '') + '>' + esc(P.KINDS[k].label) + '</option>'; }).join('') + '</select>' +
      '<button type="submit">Add</button></form></details>';
    return h;
  }

  /* ---- the week's nutrition: one bar per nutrient (percent of the guide for the meals counted) ---- */
  function barRow(b) {
    var pct = b.pct == null ? 0 : b.pct, w = Math.max(0, Math.min(150, pct)) / 150 * 100;
    var state = !b.known ? 'na' : b.limit ? (pct > 100 ? 'over' : 'ok') : pct >= 90 ? 'hit' : pct >= 70 ? 'near' : 'low';
    var word = !b.known ? 'no estimate yet' : b.limit ? (pct > 100 ? 'over the most' : 'under the most') : pct >= 90 ? 'covered' : pct >= 70 ? 'nearly' : 'low';
    var M = root.CookPlan.META[b.key];
    var nums = b.known ? fmt(b.val, M.dec) + ' / ' + fmt(b.target, M.dec) + ' ' + b.unit : '';
    return '<div class="ck-pbar ck-p-' + state + '" data-pbar="' + esc(b.key) + '">' +
      '<div class="ck-pbar-top"><span>' + esc(b.label) + (b.limit ? ' <span class="meta">(at most)</span>' : '') + '</span>' +
      '<span class="meta">' + (b.known ? '<b>' + esc(pct) + '%</b> ' : '') + esc(word) + '</span></div>' +
      '<div class="ck-ptrack" role="img" aria-label="' + esc(b.label + ': ' + (b.known ? pct + '% of the guide for these meals, ' + nums : 'no estimate yet')) + '">' +
      (b.known ? '<div class="ck-pfill" style="width:' + w.toFixed(1) + '%"></div>' : '') + '<div class="ck-pmark" style="left:' + (100 / 150 * 100).toFixed(2) + '%"></div></div>' +
      (nums ? '<div class="meta ck-pnums">' + esc(nums) + '</div>' : '') + '</div>';
  }

  var HEAT_KEYS = ['kcal', 'pro', 'iron', 'ca', 'vitd', 'dha', 'fib', 'vitc'];
  function heatHtml(wn, ctx) {
    var P = root.CookPlan, tIso = root.CookCore.iso(ctx.realNow);
    var h = '<div class="ck-heat" role="table" aria-label="Each day, percent of the guide for the meals counted">' +
      '<div class="ck-heat-row" role="row"><span class="ck-heat-k" role="columnheader"></span>' + wn.days.map(function (d) {
        return '<span class="ck-heat-h' + (d.date === tIso ? ' ck-heat-today' : '') + '" role="columnheader">' + esc(dayShort(d.date)) + '</span>';
      }).join('') + '</div>';
    HEAT_KEYS.forEach(function (k) {
      var M = P.META[k];
      h += '<div class="ck-heat-row" role="row"><span class="ck-heat-k" role="rowheader">' + esc(M.label.replace('Omega-3 (DHA)', 'DHA').replace('Vitamin ', 'Vit ')) + '</span>';
      wn.days.forEach(function (d) {
        var t = d.target[k], v = d.val[k];
        var label = dayShort(d.date) + ' · ' + M.label + ': ';
        if (d.out && !t) { h += '<span class="ck-heat-c ck-heat-out" role="cell" tabindex="0" data-heat="' + esc(label + 'out all day') + '" aria-label="' + esc(label + 'out all day') + '" title="' + esc(label + 'out all day') + '">out</span>'; return; }
        if (!t) { h += '<span class="ck-heat-c ck-heat-none" role="cell" tabindex="0" data-heat="' + esc(label + 'not counted') + '" aria-label="' + esc(label + 'not counted') + '" title="' + esc(label + 'not counted') + '">–</span>'; return; }
        var pct = Math.round(v / t * 100), lvl = Math.max(0, Math.min(4, Math.floor(pct / 25)));
        var tip = label + fmt(v, M.dec) + ' of ' + fmt(t, M.dec) + ' ' + M.unit + ' (' + pct + '%)';
        h += '<span class="ck-heat-c ck-heat-' + lvl + '" role="cell" tabindex="0" data-heat="' + esc(tip) + '" aria-label="' + esc(tip) + '" title="' + esc(tip) + '"><span class="sr">' + esc(pct + '%') + '</span></span>';
      });
      h += '</div>';
    });
    h += '</div><p class="meta" id="ck-heat-tip" aria-live="polite" style="min-height:1.4em;margin:.3em 0 0">Tap a square for the numbers. Darker = closer to the guide for that day’s meals.</p>';
    return h;
  }

  function nutritionHtml(S, ctx) {
    var P = root.CookPlan, p = P.get(S), eat = P.eaters(S);
    if (!eat.length) return '';
    var who = eat.some(function (q) { return q.id === p.chartWho; }) ? p.chartWho : eat[0].id;
    var wn = P.weekNutrition(S, who, ctx.realNow), g = P.gaps(wn);
    var h = '<div class="card ui" id="ck-nutri"><h2 style="margin-bottom:4px">Nutrition this week</h2>' +
      '<div class="chips" role="group" aria-label="Whose nutrition">' + eat.map(function (q) {
        return '<button class="chip" type="button" data-chart-who="' + esc(q.id) + '" aria-pressed="' + (q.id === who ? 'true' : 'false') + '">' + esc(personName(q, ctx)) + '</button>';
      }).join('') + '</div>';
    var left = wn.left, parts = [];
    if (left.mama) parts.push(left.mama + ' Mama’s');
    if (left.out) parts.push(left.out + ' out / party');
    if (left.skipped) parts.push(left.skipped + ' skipped');
    if (left.past) parts.push(left.past + ' earlier, not counted');
    h += '<p class="meta" style="margin:.5em 0">' + esc('Counting ' + wn.counted + ' meals and snacks at home' + (wn.logged ? ' (' + wn.logged + ' from what you logged)' : '') + (parts.length ? '; left out: ' + parts.join(', ') : '') +
      '. Each guide is scaled to the meals counted, so a party or Mama’s cooking never shows as a gap.') + '</p>';
    if (!wn.counted) return h + '<p class="gentle">No meals at home this week yet.</p></div>';
    var more = g.filter(function (x) { return !x.limit; }), less = g.filter(function (x) { return x.limit; });
    if (more.length) h += '<p style="margin:.2em 0 .3em"><b>To add more of:</b> ' + esc(more.slice(0, 4).map(function (x) { return x.label; }).join(', ')) + '</p>';
    if (less.length) h += '<p style="margin:.2em 0 .3em"><b>Go easier on:</b> ' + esc(less.map(function (x) { return x.label; }).join(', ')) + '</p>';
    if (!g.length) h += '<p class="ok" style="margin:.2em 0 .6em">The meals counted cover the guide well.</p>';
    var groups = [['macro', 'Energy & macros'], ['mineral', 'Minerals'], ['vitamin', 'Vitamins'], ['fat', 'Healthy fats'], ['limit', 'Keep low']];
    groups.forEach(function (gr) {
      var bars = wn.bars.filter(function (b) { return b.group === gr[0]; });
      if (!bars.length) return;
      h += '<p class="sslabel">' + esc(gr[1]) + '</p>' + bars.map(barRow).join('');
    });
    var unknown = wn.bars.filter(function (b) { return !b.known; }).length;
    if (unknown) h += '<p class="meta">Some nutrients have no estimate yet: the built-in recipes only carry the main ones. Plans Claude makes in Chat carry all of them.</p>';
    h += '<p class="sslabel">Day by day</p>' + heatHtml(wn, ctx);
    h += '<div class="row" style="margin-top:8px"><a class="btn primary" href="#cook/chat" data-chat-ask="' + esc(g.length ? 'Please look at the week as it is now and suggest easy changes for: ' + g.slice(0, 3).map(function (x) { return x.label; }).join(', ') + '.' : 'How does the week look? Anything to change?') + '">Ask Claude about this</a></div>';
    h += '<p class="meta" style="margin-top:8px">A rough everyday guide (general daily reference amounts for each age), not medical or paediatric advice.</p></div>';
    return h;
  }

  /* ---- the week: every meal with one-tap statuses ---- */
  // 806: a day still to come says "Mama cooks" (it hasn't happened yet)
  function slotTitle(m, ahead) {
    return m.status === 'mama' ? (ahead ? 'Mama cooks' : 'Mama cooked') + (m.note ? ': ' + m.note : '')
      : m.status === 'skipped' ? 'Not making'
      : m.status === 'out' ? 'Out / party' + (m.note ? ': ' + m.note : '')
      : m.status === 'leftovers' ? 'Leftovers: ' + (m.title || '')
      : (m.title || '—');
  }
  function weekHtml(S, ctx) {
    var K = root.CookCore, P = root.CookPlan, WL = root.WL, d = ctx.realNow, days = K.weekDays(d), p = P.get(S);
    var q = ctx.queuedFor('cook-plan'), tIso = K.iso(d);
    var h = V().subnav('week') + '<h1>This week</h1>';
    h += '<div class="card ui"><p class="meta">Tap how each meal happens: <b>Cook</b>, <b>Mama</b>, <b>Out</b> (eating out or a party), <b>Leftovers</b> or <b>Skip</b>. The shopping list and the nutrition below follow it. Talk the week through with Claude in <a href="#cook/chat">Chat</a>.</p>' +
      '<div class="row" style="margin-top:8px;flex-wrap:wrap"><a class="btn primary" href="#cook/chat">Plan with Claude</a><button id="ck-regen" type="button">Refresh offline plan</button>' +
      (ctx.askable() ? '<button id="ck-ai-plan" type="button"' + (ctx.planBusy ? ' disabled' : '') + '>' + (ctx.planBusy ? 'Asking Claude…' : 'Quick plan from Claude') + '</button>' : '') + '</div>' +
      (ctx.planErr ? '<p class="no" style="margin-top:6px">' + esc(ctx.planErr) + '</p>' : '') +
      (q.length && WL.pc && WL.pc.queuedText ? '<div class="meta" id="ck-plan-queued" style="margin-top:6px">' + esc(WL.pc.queuedText()) + ' ' + (WL.pc.cancelHtml ? WL.pc.cancelHtml(q.map(function (x) { return x.id; }), 'this meal plan') : '') + '</div>' : '') +
      (S.plan && S.plan.note && S.plan.source === 'ai' ? '<p class="gentle" style="margin-top:8px">' + esc(ctx.pers(S.plan.note)) + '</p>' : '') +
      '</div>';
    // cooking rhythm: every day, or a batch every 2-3 days with leftovers (scales recipes and the shopping list)
    var batch = K.batchMode ? K.batchMode(S) : false;
    h += '<div class="card ui" id="ck-week-setup"><div class="meta" style="margin-bottom:4px">Cooking rhythm (mixes Filipino family dishes &amp; everyday meals)</div>' +
      '<div class="chips" role="group" aria-label="Cooking rhythm">' +
      '<button class="chip" type="button" data-ck-batch="0" aria-pressed="' + (!batch) + '">Cook daily</button>' +
      '<button class="chip" type="button" data-ck-batch="1" aria-pressed="' + batch + '">Cook every 2–3 days</button></div>' +
      '<p class="meta" style="margin:.5em 0 0">Recipes and the shopping list are scaled for ' + esc(K.servingMode && K.servingMode(S) === '3+baby' ? '3 adults + baby' : '2 adults + baby') + ' (from who’s eating)' +
        (K.cookSmaller && K.cookSmaller(S) ? ', cooked at ¾ size.</p><div class="row" style="margin-top:6px"><button type="button" data-ck-smaller="0">Back to full size</button></div>' : '.</p>') +
      // 849: always within reach (Claude's replies point here), quietly when 684 isn't suggesting it
      (!(K.cookSmaller && K.cookSmaller(S)) && !(P.suggestSmaller && P.suggestSmaller(S, d)) ? '<div class="row" style="margin-top:4px"><button class="link" type="button" data-ck-smaller="1">Too much food? Cook ¾ size</button></div>' : '') +
      // 684: dinners keep leaving 2+ servings: offer to cook smaller (one tap, undoable; Not now hides it 14 days)
      (P.suggestSmaller && P.suggestSmaller(S, d)
        ? '<div id="ck-smaller-ask" style="margin-top:8px"><p class="meta ck-soon" style="margin:0 0 4px">Your dinners often leave 2 or more servings in the fridge. Cook smaller?</p>' +
          '<div class="row" style="flex-wrap:wrap"><button type="button" data-ck-smaller="1">Cook ¾ size</button><button class="link" type="button" data-ck-smaller-hide>Not now</button></div></div>'
        : '') + '</div>';
    h += peopleHtml(S, ctx);
    h += nutritionHtml(S, ctx);
    // 792: a "From the freezer: <dish>" meal still on the Frozen shelf: thaw it in the fridge the day before
    // (the button the day before and on the day, as Today's 790 card)
    var tmrIso = root.WLDates.addDays(tIso, 1);
    function freezerNote(m, iso, key) {
      if (m.status !== 'planned' || iso < tIso || !P.freezerItemFor) return '';
      var fi = P.freezerItemFor(S, m.title);
      if (!fi) return '';
      var soon = iso === tIso || iso === tmrIso;
      return '<div class="row ck-wk-thaw" style="margin-top:6px;flex-wrap:wrap"><span class="meta grow">' +
        (iso === tIso ? 'From the freezer: thaw it in the fridge now' : iso === tmrIso ? 'From the freezer: move it to the fridge today' : 'From the freezer: thaw it in the fridge the day before') + '</span>' +
        (soon ? '<button type="button" data-wk-thaw="' + esc(fi.id) + '" data-wk-thawslot="' + key + '">Move to fridge to thaw</button>' : '') + '</div>';
    }
    // 833: 24-26 Dec: the feast's Holiday mark (at home / out / bringing a dish) with a note
    var HOL = [['home', 'Feast at home', 'What’s on the table (optional)'], ['out', 'At someone’s place', 'Where (optional)'], ['bring', 'Bringing a dish', 'What you’re bringing (optional)']];
    // 833: the feast at home: the Filipino family dishes from the recipes he has (none invented), one tap cooks it that night
    function feastHtml(iso) {
      var din = S.plan && S.plan.days && S.plan.days[iso] && S.plan.days[iso].dinner;
      var list = P.feastDishes ? P.feastDishes(S) : [];
      if (!list.length) return '';
      return '<p class="meta" style="margin:.4em 0 2px">' + (iso.slice(5) === '12-24' ? 'Noche Buena' : iso.slice(5) === '12-31' ? 'Media Noche' : 'The feast') + ' from your recipes: tap one to cook it that night</p>' +
        '<div class="chips" role="group" aria-label="Dishes for the feast">' + list.map(function (r) {
          var on = !!(din && din.status !== 'out' && din.recipeId === r.id);
          return '<button class="chip" type="button" data-wk-feast="' + iso + '" data-recipe="' + esc(r.id) + '" aria-pressed="' + on + '">' + esc(ctx.pers(r.title)) + '</button>';
        }).join('') + '</div>';
    }
    // 843: the feast at home: how many guests, right under the mark (the dinner's own guest count: the shopping scales)
    function guestsHtml(iso) {
      var din = S.plan && S.plan.days && S.plan.days[iso] && S.plan.days[iso].dinner, key = iso + '|dinner';
      if (!din || ['planned', 'made', 'custom'].indexOf(din.status) < 0 || din.leftover) return '';
      var g = p.guests[key] || 0;
      return '<div class="row ck-feast-guests" style="margin-top:6px;flex-wrap:wrap"><span class="meta grow">' + (g ? 'Guests for the feast: ' + g : 'Guests for the feast?') + '</span>' +
        (g ? '<button class="link" type="button" data-wk-unguest="' + key + '" aria-label="One guest fewer for the feast">−</button>' : '') +
        '<button class="link" type="button" data-wk-guest="' + key + '" aria-label="Add a guest for the feast">+ guest</button></div>';
    }
    // 838: bringing a dish: one of his recipes is one tap (its shopping goes on the list, party-size)
    function bringHtml(iso, note) {
      var list = P.feastDishes ? P.feastDishes(S) : [], br = P.bringRecipe ? P.bringRecipe(S, note) : null;
      return (br ? '<p class="meta ck-bring-shop" style="margin:.4em 0 2px">' + esc(ctx.pers(P.shortTitle(br))) + ': its shopping is on the list (party-size)</p>' : '') +
        (list.length ? '<p class="meta" style="margin:.4em 0 2px">Bring one of your recipes?</p><div class="chips" role="group" aria-label="Dishes to bring">' + list.map(function (r) {
          return '<button class="chip" type="button" data-wk-bring="' + iso + '" data-recipe="' + esc(r.id) + '" aria-pressed="' + !!(br && br.id === r.id) + '">' + esc(ctx.pers(P.shortTitle(r))) + '</button>';
        }).join('') + '</div>' : '');
    }
    function holidayHtml(iso, dd) {
      if (!P.holidayDay || !P.holidayDay(iso) || dd.out) return '';
      var hk = dd.holiday && dd.holiday.kind, cur = HOL.filter(function (x) { return x[0] === hk; })[0];
      var lbl = iso.slice(5) === '12-24' ? 'Christmas Eve (Noche Buena)' : iso.slice(5) === '12-25' ? 'Christmas Day' : iso.slice(5) === '12-31' ? 'New Year’s Eve (Media Noche)' : 'Boxing Day';
      return '<div class="ck-holiday" style="margin-top:6px"><span class="meta">' + lbl + ': the feast</span>' +
        '<div class="chips" role="group" aria-label="' + esc(lbl + ', the feast') + '">' + HOL.map(function (x) {
          return '<button class="chip" type="button" data-wk-hol="' + iso + '" data-hol="' + x[0] + '" aria-pressed="' + (hk === x[0] ? 'true' : 'false') + '">' + esc(x[1]) + '</button>';
        }).join('') + '</div>' +
        (hk === 'home' ? guestsHtml(iso) + feastHtml(iso) : hk === 'bring' ? bringHtml(iso, dd.holiday.note) : '') +
        (cur ? '<form class="row" data-wk-holform="' + iso + '" style="gap:8px;margin-top:6px"><input class="grow" type="text" maxlength="120" value="' + esc(dd.holiday.note || '') + '" placeholder="' + esc(cur[2]) + '" aria-label="' + esc(cur[1] + ': note') + '" data-wk-holnote="' + iso + '"><button type="submit">Save</button></form>' : '') +
        '</div>';
    }
    days.forEach(function (iso) {
      var slot = (S.plan && S.plan.days && S.plan.days[iso]) || {}, dd = p.days[iso] || {}, past = iso < tIso;
      var canLight = !past && !dd.out && !(K.lightDay && K.lightDay(iso)); // 842
      h += '<div class="card ui ck-day' + (dd.out ? ' ck-day-out' : '') + '" data-wk-day="' + iso + '"><div class="row" style="flex-wrap:wrap;gap:6px"><h3 class="grow" style="margin:0">' + esc(V().dayHeading(iso, d)) + '</h3>' +
        (canLight ? '<button class="chip" type="button" data-wk-light="' + iso + '" aria-pressed="' + (dd.light ? 'true' : 'false') + '">' + (dd.light ? 'Light day ✓' : 'Light day') + '</button>' : '') +
        '<button class="chip" type="button" data-wk-dayout="' + iso + '" aria-pressed="' + (dd.out ? 'true' : 'false') + '">' + (dd.out ? 'Out all day ✓' : 'Out all day') + '</button></div>' +
        (iso <= tIso ? '<button class="link" type="button" data-wk-logday="' + iso + '">Log what we ate</button>' : '') +
        (dd.out && dd.note ? '<p class="meta" style="margin:.3em 0 0">' + esc(dd.note) + '</p>' : '') +
        (!dd.out && K.lightDay && K.lightDay(iso) ? '<p class="meta ck-light" style="margin:.3em 0 0">Light day after Christmas: leftovers first, then quick meals.</p>'
          : !dd.out && dd.light ? '<p class="meta ck-light" style="margin:.3em 0 0">Light day: leftovers first, then quick meals.</p>' : '') + // 842
        holidayHtml(iso, dd);
      K.MEALS.forEach(function (meal) {
        var m = slot[meal] || { title: '', status: 'planned', note: '' };
        var r = m.status === 'planned' || m.status === 'made' || m.status === 'leftovers' ? K.recipeById(S, m.recipeId) : null;
        var key = iso + '|' + meal, canGuest = (m.status === 'planned' || m.status === 'made' || m.status === 'custom') && !m.leftover;
        var guests = canGuest ? (p.guests[key] || 0) : 0;
        var batchLbl = m.status === 'planned' && m.cookDays > 1 ? ' · Cook for ' + m.cookDays + ' days' : m.status === 'planned' && m.leftover ? ' · Leftovers' : P.fromFridge && P.fromFridge(S, m) ? ' · from the fridge' : '';
        h += '<div class="ck-slot" data-wk-slot="' + key + '"><div class="row"><div class="grow"><span class="meta">' + esc(K.MEAL_LABEL[meal] + batchLbl) + (guests ? ' · +' + guests + ' guest' + (guests === 1 ? '' : 's') : '') + '</span><br><b>' +
          esc(ctx.pers(slotTitle(m, iso > tIso))) + '</b>' + (m.status === 'made' ? ' <span class="tick">✓</span>' : '') + '</div>' +
          (m.status === 'planned' || m.status === 'made' || m.status === 'custom' ? '<button class="link" type="button" data-wk-swap="' + key + '">Swap</button>' : '') +
          (guests ? '<button class="link" type="button" data-wk-unguest="' + key + '" aria-label="One guest fewer for ' + esc(K.MEAL_LABEL[meal]) + '">−</button>' : '') +
          (canGuest ? '<button class="link" type="button" data-wk-guest="' + key + '" aria-label="Add a guest for ' + esc(K.MEAL_LABEL[meal]) + '">+ guest</button>' : '') + '</div>' +
          '<div class="chips ck-st" role="group" aria-label="' + esc(K.MEAL_LABEL[meal] + ', ' + V().dayHeading(iso, d)) + '">' + STATUS_CHIPS.map(function (c) {
            var on = c[0] === 'planned' ? (m.status === 'made' || m.status === 'custom' || (m.status === 'planned' && (!past || P.pastSlotConfirmed(S, iso, meal, m)))) : m.status === c[0];
            return '<button class="chip" type="button" data-' + c[2] + '="' + key + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + esc(c[3]) + '"' + (m.status === 'made' && c[0] !== 'planned' && past ? ' disabled' : '') + '>' + esc(c[1]) + '</button>';
          }).join('') + '</div>' +
          (m.status === 'mama' || m.status === 'out' ? '<form class="row ck-slot-note" data-wk-noteform="' + key + '" style="gap:8px;margin-top:6px"><input class="grow" type="text" maxlength="120" value="' + esc(m.note || '') + '" placeholder="' + (m.status === 'mama' ? 'What she’s making (optional)' : 'Where / what (optional)') + '" aria-label="Note" data-wk-note="' + key + '"><button type="submit">Save</button></form>' : '') +
          (iso >= tIso && K.dishSmaller && K.dishSmaller(S, m) ? (K.dishChosenSmaller && K.dishChosenSmaller(S, m.title) // 840: his choice, with a way back
            ? '<div class="row" style="margin:.3em 0 0;gap:8px"><p class="meta ck-smaller-dish grow" style="margin:0">Made smaller (¾): you chose this after it was thrown out</p><button class="link" type="button" data-ck-dish-smaller="0" data-ck-dish="' + esc(m.title) + '" aria-label="' + esc('Cook ' + m.title + ' at full size again') + '">Full size</button></div>'
            : '<p class="meta ck-smaller-dish" style="margin:.3em 0 0">Made smaller (¾): had leftovers the last 2 times</p>') : '') + // 834
          freezerNote(m, iso, key) +
          V().recipeDetailsHtml(r, ctx, m, key) + '</div>';
      });
      if (dd.snack && !dd.out) h += '<div class="ck-slot"><span class="meta">Snacks & milk</span><br><b>' + esc(ctx.pers(dd.snack.title)) + '</b></div>';
      h += '</div>';
    });
    return h;
  }

  /* ---- the chat ---- */
  var STARTERS = ['Plan this week for us', 'Mama cooks some nights', 'We have a party this weekend', 'What should {child} eat more of?'];
  function bubble(m, ctx) {
    var mine = m.who === 'me';
    var cutHtml = m.cut ? (/\u2026$/.test(m.text) ? ' ' : '… ') + '<span class="ck-cut">(shortened)</span>' : '';
    // 899: a photo he sent: its preview (or a plain "Photo" line once the preview has been let go)
    var pic = !mine || !m.photo ? '' : typeof m.photo === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(m.photo)
      ? '<img class="ck-msg-img" src="' + m.photo + '" alt="Your photo">' : '<span class="ck-msg-nopic" aria-hidden="true">📷</span><span class="sr">(with a photo)</span> ';
    var txt = mine && m.photo && m.text === '📷 Photo' ? (pic && /<img/.test(pic) ? '' : 'Photo') : ctx.pers(m.text);
    return '<li class="ck-msg ' + (mine ? 'ck-me' : 'ck-claude') + (m.err ? ' ck-err' : '') + (pic ? ' ck-has-pic' : '') + '" data-msg="' + esc(m.id) + '">' +
      '<span class="sr">' + (mine ? 'You' : 'Claude') + ': </span>' + pic + esc(txt).replace(/\n/g, '<br>') + cutHtml + '</li>';
  }
  function chatHtml(S, ctx) {
    var P = root.CookPlan, WL = root.WL, p = P.get(S), msgs = p.chat;
    var h = V().subnav('chat') + '<h1>Plan with Claude</h1>';
    if (!msgs.length) h += '<div class="card ui"><p>Tell Claude about the week: who’s eating, when Mama cooks, parties or days out, what ' + esc(ctx.childLabel()) + ' likes. It plans simple meals that cover what she needs (iron, healthy fats, calcium, vitamin D, omega-3) and what the rest of you need, and puts them on the Week page with the nutrition charts.</p>' +
      '<p class="meta">Change any meal on the Week page any time (Mama cooks, a party, leftovers): Claude sees it with your next message.</p></div>';
    // 564: an error that a later answer got past ("unknown task", "Could not reach Claude") folds away; an error that
    // is still the last word gets "Ask again" (the chat is sent again, errors left out)
    var lastGood = -1; msgs.forEach(function (m, i) { if (m.who === 'claude' && !m.err) lastGood = i; });
    h += '<ul class="ck-chat" id="ck-chat" aria-live="polite">' + msgs.map(function (m, i) {
      if (m.err && i < lastGood) return '<li class="ck-msg ck-claude ck-err-old" data-msg="' + esc(m.id) + '"><details><summary class="meta">An earlier try didn’t go through</summary>' + esc(ctx.pers(m.text)) + (m.cut ? '… <span class="ck-cut">(shortened)</span>' : '') + '</details></li>';
      return bubble(m, ctx);
    }).join('') + '</ul>';
    var last = msgs[msgs.length - 1];
    if (last && last.err && !p.waiting && !ctx.chatBusy) h += '<div class="row ui" id="ck-chat-again-row" style="margin-bottom:8px"><button class="primary" type="button" id="ck-chat-again">Ask again</button></div>';
    // 849: he said meals leave too much: cook ¾ size in one tap, right here and offline (no need to wait for the reply)
    var lastMine = -1; msgs.forEach(function (m, i) { if (m.who === 'me') lastMine = i; });
    if (lastMine >= 0 && lastMine >= msgs.length - 2 && P.tooMuchFood && P.tooMuchFood(msgs[lastMine].text) && root.CookCore && root.CookCore.setPrefs) {
      var small = !!(root.CookCore.cookSmaller && root.CookCore.cookSmaller(S));
      h += '<div class="gentle ui" id="ck-chat-smaller" style="margin-bottom:8px">' + (small
        ? 'Every meal is cooked at ¾ size now (recipes and the shopping list). <button class="link" type="button" data-ck-smaller="0">Back to full size</button>'
        : 'Too much food? Every meal can be cooked at ¾ size: recipes and the shopping list get smaller. <button type="button" data-ck-smaller="1">Cook ¾ size</button>') + '</div>';
    }
    if (ctx.chatResult) h += '<p class="meta ck-chat-did" id="ck-chat-did">' + esc(ctx.chatResult) + ' <a href="#cook/week">See the week</a></p>';
    var w = p.waiting;
    // 650: after Claude plans a new week and stores are set, offer one-tap price checking right under the reply
    var hasStores = !!(root.CookShop && root.CookShop.get(S).stores.length);
    if (!w && !ctx.chatBusy && hasStores && last && last.who === 'claude' && !last.err && last.planned) {
      var shBusy = !!(ctx.shop && (ctx.shop.busy || (ctx.shop.queued && ctx.shop.queued.length)));
      h += '<div class="row ui" id="ck-chat-price-row" style="margin-bottom:8px"><button type="button" id="ck-chat-price"' + (shBusy ? ' disabled' : '') + '>' +
        (ctx.shop && ctx.shop.busy ? 'Checking prices…' : ctx.shop && ctx.shop.queued && ctx.shop.queued.length ? 'Waiting for store prices…' : 'Check prices at my stores') +
        '</button></div>';
    }
    if (w) {
      h += '<div class="gentle ui" id="ck-chat-wait" style="margin-bottom:10px">' +
        (w.id === 'pc' ? (ctx.chatBusy ? 'Claude is thinking' + (ctx.chatWait ? ' (' + ctx.chatWait + ' s)' : '') + '… usually under a minute.'
          : 'Claude’s reply didn’t come back (the app was closed or the PC stopped). Ask again, or send a new message. <div class="row" style="margin-top:6px"><button class="primary" type="button" id="ck-chat-retry">Ask again</button></div>')
          : (w.text ? esc(w.text) + ' ' + esc(String(ctx.queuedChatText).replace(/^Your PC isn’t answering, so this/, 'This')) : esc(ctx.queuedChatText)) + ' <button class="link" type="button" id="ck-chat-check">Check now</button> ' + (WL.pc && WL.pc.cancelHtml ? WL.pc.cancelHtml(w.id) : '')) + '</div>';
    }
    var chips = !w && last && last.who === 'claude' && last.chips ? last.chips : (!msgs.length ? STARTERS : []);
    if (chips.length) h += '<div class="chips ui" id="ck-chat-chips" style="margin-bottom:8px">' + chips.map(function (c) { return '<button class="chip" type="button" data-chat-chip="' + esc(ctx.pers(c)) + '">' + esc(ctx.pers(c)) + '</button>'; }).join('') + '</div>';
    if (!ctx.askable()) h += '<p class="no ui">To chat with Claude, pair the PC link (Settings › PC link) or turn on Settings › Sync with Google Drive.</p>';
    h += '<form id="ck-chat-form" class="ui"><label class="sr" for="ck-chat-in">Message to Claude</label><textarea id="ck-chat-in" rows="3" maxlength="1500" placeholder="E.g. It’s me, Mama and the baby. Mama cooks Tuesday and Thursday, party Saturday…">' + esc(ctx.chatDraft || '') + '</textarea>' +
      // 899: a photo for the next message (camera or gallery), with a preview and Remove until it's sent
      (ctx.chatPic ? '<div class="ck-chat-pic" id="ck-chat-pic">' + (ctx.chatPic.thumb ? '<img src="' + ctx.chatPic.thumb + '" alt="Photo to send">' : '<span aria-hidden="true">📷</span>') +
        ' <span class="meta">Photo ready: it goes with your message.</span> <button class="link" type="button" id="ck-chat-photo-rm">Remove photo</button></div>' : '') +
      // 848: only while the PC is answering; a reply that didn't come back (app closed) must not lock Send for good
      '<div class="row" style="margin-top:6px"><button class="primary" type="submit" id="ck-chat-send"' + ((w && w.id === 'pc' && ctx.chatBusy) || !ctx.askable() || ctx.chatPicBusy ? ' disabled' : '') + '>Send</button>' +
      (ctx.askable() ? '<label class="btn ghost" for="ck-chat-photo-in" id="ck-chat-photo-lbl">' + (ctx.chatPicBusy ? 'Getting the photo ready…' : ctx.chatPic ? '📷 Change photo' : '📷 Add a photo') + '</label>' +
        '<input type="file" id="ck-chat-photo-in" accept="image/*" class="sr"' + (ctx.chatPicBusy ? ' disabled' : '') + '>' : '') +
      (msgs.length ? '<button class="link" type="button" id="ck-chat-clear">Start a new chat</button>' : '') + '</div></form>' +
      '<p class="meta ui" style="margin-top:10px">General everyday family nutrition, not medical or paediatric advice. At home Claude answers through your PC in about a minute; away from home the next cloud run answers.</p>';
    return h;
  }

  root.CookPlanViews = { weekHtml: weekHtml, chatHtml: chatHtml, nutritionHtml: nutritionHtml, STATUS_CHIPS: STATUS_CHIPS };
})(typeof window !== 'undefined' ? window : this);

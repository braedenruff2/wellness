/* Cooking shopping list & "Price this list at my stores" (task cook-shop; 738). Week shopping-list builder, aisle-grouped
   text formatter, and fridge-backed bought ticks (`shoppingList`, `shoppingListText`, `toggleBought`, `shopText`) plus
   store pricing: he names his stores and how much cheaper the basket must be before an extra stop is worth the drive.
   Pure logic + HTML (no DOM); stored inside wl.cook.v1 as `shop` (ticks in `bought`). Loaded after cook-core.js;
   required by it on demand in Node. No store names in this file: he types his own (they stay on the phone). */
(function (root) {
  'use strict';
  var MAX_STORES = 4, MAX_ITEMS = 80;
  function K() { return root.CookCore || (typeof require === 'function' ? require('./cook-core.js') : null); }
  function P() { return root.CookPlan || (typeof require === 'function' ? (function () { try { return require('./cook-plan.js'); } catch (e) { return null; } })() : null); }
  function text(x, n) { return typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, n) : ''; }
  function money(x) { var v = +x; return isFinite(v) && v >= 0 && v < 5000 ? Math.round(v * 100) / 100 : null; }
  function isDay(x) { return typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x); }

  function cleanStores(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (s) {
      if (!s || out.length >= MAX_STORES) return;
      var name = text(s.name, 60); if (!name) return;
      if (out.some(function (o) { return o.name.toLowerCase() === name.toLowerCase(); })) return;
      var w = +s.worth; out.push({ name: name, worth: isFinite(w) && w >= 0 && w <= 500 ? Math.round(w) : 0 });
    });
    return out;
  }

  /* Claude's answer, checked: {checked, stores: [{name, items: [{item, buy, price, unitPrice, sale, estimate}], subtotal}],
     total, options: [{label, total}], why, missing: [names], note}. Null when it has nothing usable.
     651: mine = his stores' names: a store Claude names a little differently ("Sobeys" for "Sobeys Stratford") counts
     as his; items Claude priced at a store that isn't one of his (a typo, another store) go under "Other" with the
     store Claude named, never dropped (nor a store past the 4th). */
  function storeKey(x) { return String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function cleanAnswer(a, mine) {
    if (!a || typeof a !== 'object' || !Array.isArray(a.stores)) return null;
    var stores = [], n = 0, other = null;
    var own = (Array.isArray(mine) ? mine : []).map(function (m) { return { name: text(m, 60), key: storeKey(m) }; }).filter(function (m) { return m.key; });
    var ownFor = function (name) {
      var k = storeKey(name), hit = own.filter(function (m) { return m.key === k; })[0];
      if (!hit) hit = own.filter(function (m) { return (' ' + m.key + ' ').indexOf(' ' + k + ' ') >= 0 || (' ' + k + ' ').indexOf(' ' + m.key + ' ') >= 0; })[0];
      return hit ? hit.name : null;
    };
    a.stores.slice(0, 12).forEach(function (s) {
      if (!s || typeof s !== 'object') return;
      var name = text(s.name, 60); if (!name) return;
      var isOther = s.other === true || (own.length && !ownFor(name));
      var items = [];
      (Array.isArray(s.items) ? s.items : []).forEach(function (it) {
        if (!it || typeof it !== 'object' || n >= MAX_ITEMS) return;
        var item = text(it.item || it.name, 80); if (!item) return;
        var x = { item: item, buy: text(it.buy || it.product, 120), price: money(it.price) };
        var up = text(it.unitPrice, 30); if (up) x.unitPrice = up;
        if (it.sale) x.sale = true;
        if (it.estimate) x.estimate = true;
        var at = s.other === true ? text(it.at, 60) : isOther ? name : '';
        if (at) x.at = at;
        items.push(x); n++;
      });
      if (!items.length) return;
      if (isOther) { other = other || { name: 'Other', other: true, items: [] }; other.items = other.items.concat(items); return; }
      var mineName = own.length ? ownFor(name) : name;
      var same = stores.filter(function (o) { return storeKey(o.name) === storeKey(mineName); })[0];
      if (same) { same.items = same.items.concat(items); same.subtotal = null; return; }
      stores.push({ name: mineName, items: items, subtotal: money(s.subtotal) });
    });
    if (other) stores.push(other);
    stores.forEach(function (st) {
      if (st.subtotal == null || st.other) st.subtotal = Math.round(st.items.reduce(function (t, x) { return t + (x.price || 0); }, 0) * 100) / 100;
    });
    if (!stores.length) return null;
    var total = money(a.total);
    if (total == null) total = Math.round(stores.reduce(function (t, s) { return t + s.subtotal; }, 0) * 100) / 100;
    var out = { checked: isDay(a.checked) ? a.checked : '', stores: stores, total: total, why: text(a.why, 400) };
    var opts = (Array.isArray(a.options) ? a.options : []).map(function (o) {
      return o && typeof o === 'object' && text(o.label, 80) && money(o.total) != null ? { label: text(o.label, 80), total: money(o.total) } : null;
    }).filter(Boolean).slice(0, 6);
    if (opts.length) out.options = opts;
    var miss = (Array.isArray(a.missing) ? a.missing : []).map(function (m) { return text(m, 80); }).filter(Boolean).slice(0, 30);
    if (miss.length) out.missing = miss;
    var note = text(a.note, 300); if (note) out.note = note;
    return out;
  }

  function validate(s) {
    if (!s || typeof s !== 'object') return null;
    var d = { stores: cleanStores(s.stores) };
    var last = cleanAnswer(s.last);
    if (last) {
      d.last = last;
      if (typeof s.lastAt === 'string' && !isNaN(Date.parse(s.lastAt))) d.lastAt = new Date(s.lastAt).toISOString();
      if (typeof s.listKey === 'string') d.listKey = s.listKey.slice(0, 2000);
    }
    return d.stores.length || d.last ? d : null;
  }
  function get(state) {
    if (!state.shop || typeof state.shop !== 'object') state.shop = { stores: [] };
    if (!Array.isArray(state.shop.stores)) state.shop.stores = [];
    return state.shop;
  }
  function setStores(state, list) { var sh = get(state); sh.stores = cleanStores(list); return sh.stores.length; }

  /* ---- Shopping list for the remaining planned meals this week (738) ---- */
  var DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function unitClass(unit, S) {
    var lu = String(unit || '').trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(S.COUNT_UNITS, lu)) return { cls: 'n:' + S.COUNT_UNITS[lu], unit: S.COUNT_UNITS[lu] ? S.plural(S.COUNT_UNITS[lu]) : '', factor: 1 };
    if (S.SPOON_UNITS[lu] && S.SPOON_UNITS[lu] !== 'cup') return { cls: 's:tsp', unit: 'tsp', factor: S.SPOON_TSP[S.SPOON_UNITS[lu]] };
    if (S.SPOON_UNITS[lu]) return { cls: 's:cup', unit: 'cups', factor: 1 };
    if (lu === 'g' || lu === 'gram' || lu === 'grams') return { cls: 'g', unit: 'g', factor: 1 };
    if (lu === 'kg') return { cls: 'g', unit: 'g', factor: 1000 };
    if (lu === 'ml') return { cls: 'ml', unit: 'ml', factor: 1 };
    if (S.LB_UNITS[lu]) return { cls: 'oz', unit: 'oz', factor: 16 };
    if (S.OZ_UNITS[lu]) return { cls: 'oz', unit: 'oz', factor: 1 };
    if (lu === 'l' || lu === 'litre' || lu === 'liter' || lu === 'litres' || lu === 'liters') return { cls: 'ml', unit: 'ml', factor: 1000 };
    return { cls: 'x:' + S.stem(lu), unit: String(unit || '').trim(), factor: 1 };
  }
  function shopText(item) {
    if (!item || !(item.qty > 0)) return item ? item.name : '';
    var Kc = K(), S = Kc._shop;
    var lu = String(item.unit || '').trim().toLowerCase(), su = S.SPOON_UNITS[lu];
    if (su && su !== 'cup' && item.qty * S.SPOON_TSP[su] < 3 - 1e-9) return item.name;
    return Kc.fmtQty(item.qty, item.unit, item.name).text;
  }
  function shoppingList(state, now) {
    var Kc = K(), S = Kc._shop, norm = S.norm, foodNames = S.foodNames, nameWords = S.nameWords;
    now = now || new Date();
    Kc.ensureWeekPlan(state, now);
    var days = Kc.weekDays(now), todayIso = Kc.iso(now), wk = days[0];
    var boughtMap = (state.bought && state.bought[wk]) || {};
    var need = {}, alias = {};
    var scale = Kc.servingScale(state);
    days.forEach(function (d) {
      if (d < todayIso) return;
      var slot = state.plan.days[d]; if (!slot) return;
      var pd = state.planner && state.planner.days && state.planner.days[d], sn = pd && pd.snack;
      var snTitle = sn && sn.title || '';
      Kc.MEALS.forEach(function (meal) {
        var m = slot[meal];
        if (!m || m.status !== 'planned' || m.leftover || !m.recipeId) return;
        var r = Kc.recipeById(state, m.recipeId); if (!r) return;
        var mult = scale * (m.cookDays > 1 ? m.cookDays : 1) * (Kc.dishSmaller(state, m) ? Kc.SMALLER : 1) + Kc.GUEST_SHARE * Kc.guestsFor(state, d, meal);
        var extraOf = Kc.dishSplit(r, snTitle).extra;
        (r.ingredients || []).forEach(function (ing) {
          add(ing, mult, extraOf.indexOf(ing) >= 0 ? snackLabel(d) : r.title); // 647/648: the day's snack food Claude put under a meal
        });
      });
      // 838: a dish we bring to the feast (Holiday mark "Bringing a dish") that is one of the recipes: its shopping, made
      // party-size (twice a family batch)
      var hol = pd && pd.holiday, CPb = hol && hol.kind === 'bring' && hol.note ? P() : null, brR = CPb && CPb.bringRecipe ? CPb.bringRecipe(state, hol.note) : null;
      if (brR) (brR.ingredients || []).forEach(function (ing) { add(ing, 2 * scale, brR.title + ' (to bring)'); });
      // 647: the day's snacks Claude planned with their own shopping (for {child}: as given, not scaled for the adults)
      if (sn && Array.isArray(sn.ingredients)) sn.ingredients.forEach(function (ing) { add(ing, 1, snackLabel(d)); });
    });
    var keys = Object.keys(need), lines = new Array(keys.length);
    for (var ki = 0; ki < keys.length; ki++) lines[ki] = need[keys[ki]];
    var pantry = state.pantry || [];
    // 747: what he said he ran out of ("we're out of milk") is bought again, planned for or not (it stays, ticked,
    // once bought this week so the tick can be undone)
    for (var pi = 0; pi < pantry.length; pi++) {
      var p = pantry[pi];
      if (!p || !p.name) continue;
      var bf = p.boughtFor, boughtNow = bf && bf.wk === wk && bf.before && bf.before.rebuy;
      if (!(p.rebuy && (p.status === 'out' || p.status === 'low')) && !boughtNow) continue;
      var hit = null;
      for (var li = 0; li < lines.length; li++) if (Kc.sameFood(lines[li].name, p.name)) { hit = lines[li]; break; }
      if (hit) { hit.out = true; continue; }
      var nm = foodNames(p.name).main.map(function (n) { return nameWords(n).w.join(' '); }).filter(Boolean);
      var okKey = 'out|' + norm(p.name);
      var outLine = { key: norm(p.name), name: p.name, qty: 0, unit: '', cat: Kc.CATS.indexOf(p.cat) >= 0 ? p.cat : 'pantry',
        shelfDays: Kc.guessShelfDays(p.name, p.cat), meals: [], names: nm.slice(0, 1), out: true };
      if (!need[okKey]) lines.push(outLine);
      else lines[lines.indexOf(need[okKey])] = outLine;
      need[okKey] = outLine;
    }
    function snackLabel(d) { return 'snacks ' + DAY_SHORT[new Date(d + 'T12:00:00').getDay()]; }
    function add(ing, mult, forWhat) {
      var base = norm(ing.name); if (!base) return;
      // 599: one food written differently by two recipes ("onions (medium)" / "onion", "eggs" / "egg", "sitaw / long
      // beans" / "long beans") is one line: lines are found by the food's names, singular, without brackets
      var names = foodNames(ing.name).main.map(function (n) { return nameWords(n).w.join(' '); }).filter(Boolean);
      var canon = names[0] || base;
      for (var ni = 0; ni < names.length; ni++) if (need[names[ni]] || alias[names[ni]]) { canon = alias[names[ni]] || names[ni]; break; }
      names.forEach(function (n) { if (n !== canon && !need[n]) alias[n] = canon; });
      // 566: one food in "pcs" in one recipe and no unit in another, cup/cups, 500 g + 1 kg: one line; a different
      // kind of amount (2 cups spinach + 300 g spinach) gets its own line instead of being dropped or mixed in
      var u = unitClass(ing.unit, S), key = canon;
      if (need[key] && need[key].uclass !== u.cls) key = canon + '|' + u.cls;
      if (!need[key]) need[key] = { key: base, name: ing.name, qty: 0, unit: u.unit, uclass: u.cls, cat: ing.cat || 'pantry', shelfDays: ing.shelfDays || Kc.guessShelfDays(ing.name, ing.cat), meals: [], names: [] };
      // 607: every name this line goes by, so a tick stays whichever recipe's name comes first
      names.forEach(function (n) { if (need[key].names.indexOf(n) < 0) need[key].names.push(n); });
      if (ing.qty > 0) need[key].qty = Math.round((need[key].qty + ing.qty * u.factor * mult) * 100) / 100;
      if (need[key].meals.indexOf(forWhat) < 0) need[key].meals.push(forWhat);
    }
    var out = [];
    for (var oi = 0; oi < lines.length; oi++) {
      var x = lines[oi]; delete x.uclass;
      var k = x.key, have = null;
      for (var pj = 0; pj < pantry.length; pj++) {
        var px = pantry[pj];
        if (px && Kc.sameFood(px.name, x.name)) { have = px; break; }
      }
      x.haveStatus = have ? have.status : 'none';
      if (x.out && !x.meals.length) x.onlyOut = true;
      x.bought = !!boughtMap[k];
      if (!x.bought) for (var xi = 0; xi < x.names.length; xi++) if (boughtMap['=' + x.names[xi]]) { x.bought = true; break; }
      // skip items already plenty in pantry (unless he just ticked them bought this week so he can undo)
      if (x.haveStatus !== 'plenty' || x.bought) out.push(x);
    }
    return out.sort(function (a, b) {
      return (a.bought ? 1 : 0) - (b.bought ? 1 : 0) || Kc.CATS.indexOf(a.cat) - Kc.CATS.indexOf(b.cat) || (a.name < b.name ? -1 : 1);
    });
  }
  // 640: plain-text shopping list grouped by aisle/category (unbought items only) for pasting anywhere
  function shoppingListText(list) {
    var todo = (Array.isArray(list) ? list : []).filter(function (x) { return x && !x.bought; });
    if (!todo.length) return '';
    var Kc = K(), CATS = Kc.CATS, CAT_LABEL = Kc.CAT_LABEL;
    var groups = {}, order = [];
    CATS.forEach(function (c) { groups[c] = []; });
    todo.forEach(function (x) {
      var c = x.cat && Object.prototype.hasOwnProperty.call(groups, x.cat) ? x.cat : (x.cat || 'pantry');
      if (!groups[c]) { groups[c] = []; order.push(c); }
      var qtyTxt = shopText(x);
      groups[c].push('- ' + qtyTxt + (x.haveStatus === 'low' ? ' (running low)' : x.onlyOut ? ' (ran out)' : ''));
    });
    return CATS.concat(order).filter(function (c) { return groups[c] && groups[c].length; }).map(function (c) {
      return (CAT_LABEL[c] || c) + '\n' + groups[c].join('\n');
    }).join('\n\n');
  }
  function toggleBought(state, item, now) {
    var Kc = K(), S = Kc._shop, norm = S.norm, foodNames = S.foodNames, nameWords = S.nameWords;
    now = now || new Date();
    var wk = Kc.weekDays(now)[0];
    if (!state.bought || typeof state.bought !== 'object') state.bought = {};
    var m = state.bought[wk] = state.bought[wk] || {};
    var key = norm(item.name);
    // 607: ticked by the food's names ('=onion'), so the tick stays when another recipe's spelling comes first;
    // older ticks (by the exact name) still count and are cleared with it
    var names = Array.isArray(item.names) && item.names.length ? item.names : [foodNames(item.name).main[0]].map(function (n) { return nameWords(n).w.join(' '); }).filter(Boolean);
    var on = !!m[key] || names.some(function (n) { return !!m['=' + n]; });
    if (on) {
      delete m[key]; names.forEach(function (n) { delete m['=' + n]; });
      // 613/627: unticking also undoes what the tick put in the fridge (even if another recipe's spelling now comes
      // first, while leaving a fridge item he renamed himself untouched)
      var p = (state.pantry || []).filter(function (x) {
        if (!x || !x.boughtFor || x.boughtFor.wk !== wk) return false;
        if (x.boughtFor.name && norm(x.name) !== norm(x.boughtFor.name)) return false;
        return norm(x.name) === key || (Array.isArray(x.boughtFor.names) && x.boughtFor.names.some(function (n) { return names.indexOf(n) >= 0; }));
      })[0];
      // ...unless he changed that fridge item since (then it's his)
      if (p && p.boughtFor.at && p.updated !== p.boughtFor.at) { delete p.boughtFor; p = null; }
      if (p) {
        var b = p.boughtFor.before;
        if (!b) state.pantry.splice(state.pantry.indexOf(p), 1);
        else { p.status = b.status; p.qty = b.qty; p.unit = b.unit; p.expires = b.expires; if (b.rebuy) p.rebuy = true; delete p.boughtFor; }
      }
      return false;
    }
    var was = (state.pantry || []).filter(function (x) { return x && norm(x.name) === key; })[0]
      || (state.pantry || []).filter(function (x) { return x && Kc.sameFood(x.name, item.name); })[0];
    var before = was ? { status: was.status, qty: was.qty, unit: was.unit, expires: was.expires } : null;
    if (before && was.rebuy) before.rebuy = true;
    if (names.length) names.forEach(function (n) { m['=' + n] = true; }); else m[key] = true;
    var wks = Object.keys(state.bought).sort();
    while (wks.length > 4) delete state.bought[wks.shift()];
    // Automatically add/replenish in fridge/pantry with smart default shelf life so tracking is zero extra work
    var added = Kc.addPantryItem(state, {
      name: was ? was.name : item.name,
      qty: item.qty > 0 ? item.qty : null,
      unit: item.unit || '',
      status: 'plenty',
      cat: item.cat || 'produce',
      expiresInDays: item.shelfDays <= 30 ? item.shelfDays : undefined
    }, now);
    if (added) added.boughtFor = { wk: wk, at: added.updated, name: added.name, names: names.slice(0, 6), before: before };
    return true;
  }

  // what still needs buying (not ticked), as the shopping list shows it
  function needed(state, now) {
    return shoppingList(state, now).filter(function (x) { return !x.bought; }).slice(0, MAX_ITEMS).map(function (x) {
      return { item: x.name, amount: shopText(x), cat: x.cat };
    });
  }
  function listKey(items) { return items.map(function (x) { return x.amount; }).join('|').slice(0, 2000); }

  /* What Claude gets: the stores (with how much an extra stop must save), the list, today. */
  function input(state, now) {
    now = now || new Date();
    var items = needed(state, now);
    return { today: K().iso(now), stores: get(state).stores.slice(), items: items, listKey: listKey(items) };
  }
  function applyAnswer(state, ans, now, key) {
    var c = cleanAnswer(ans, get(state).stores.map(function (x) { return x.name; })); if (!c) return false;
    var sh = get(state); sh.last = c; sh.lastAt = (now || new Date()).toISOString();
    if (typeof key === 'string') sh.listKey = key.slice(0, 2000);
    return true;
  }
  function stale(state, now) {
    var sh = get(state); if (!sh.last) return false;
    return typeof sh.listKey === 'string' && sh.listKey !== listKey(needed(state, now));
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $f(v) { return v == null ? '—' : '$' + v.toFixed(2); }

  /* The card under the shopping list. ctx: {busy, err, queued: [requests], editing, askable, now} */
  function html(state, ctx) {
    var sh = get(state), h = '<div class="card ui" id="ck-stores"><h3>Price this list at my stores</h3>';
    if (!sh.stores.length || ctx.editing) {
      var rows = sh.stores.slice(), want = Math.min(MAX_STORES, Math.max(3, sh.stores.length + 1));
      while (rows.length < want) rows.push({ name: '', worth: '' });
      h += '<p class="meta">Name the stores you shop at. For each, how much cheaper the list must be before an extra stop there is worth the drive (0 for the one you always go to).</p>' +
        '<form id="ck-stores-form">' + rows.map(function (s, i) {
          return '<div class="row ck-store-row" style="gap:8px;margin:6px 0">' +
            '<label class="sr" for="ck-store-' + i + '">Store ' + (i + 1) + '</label>' +
            '<input type="text" class="grow" id="ck-store-' + i + '" maxlength="60" placeholder="Store and town" value="' + esc(s.name) + '">' +
            '<label class="meta" for="ck-worth-' + i + '">worth a stop from $</label>' +
            '<input type="number" id="ck-worth-' + i + '" min="0" max="500" step="1" inputmode="numeric" style="width:5em" value="' + esc(s.worth === '' ? '' : s.worth) + '">' +
            '</div>';
        }).join('') +
        '<div class="row" style="margin-top:8px"><button class="primary" type="submit">Save my stores</button>' +
        (sh.stores.length ? '<button class="link" type="button" id="ck-stores-cancel">Cancel</button>' : '') + '</div></form>';
      return h + '</div>';
    }
    h += '<p class="meta" id="ck-stores-list">' + sh.stores.map(function (s) { return esc(s.name) + (s.worth ? ' (worth a stop from $' + s.worth + ')' : ''); }).join(' · ') +
      ' <button class="link" type="button" id="ck-stores-edit">Change</button></p>';
    var q = ctx.queued || [];
    h += '<div class="row"><button class="primary" type="button" id="ck-price"' + (ctx.busy || q.length ? ' disabled' : '') + '>' +
      (ctx.busy ? 'Checking prices… (a few minutes)' : sh.last ? 'Check prices again' : 'Check prices at my stores') + '</button></div>';
    if (q.length && ctx.queuedText) h += '<p class="meta" id="ck-price-queued">' + esc(ctx.queuedText) + (ctx.cancelHtml ? ' ' + ctx.cancelHtml(q.map(function (x) { return x.id; }), 'this price check') : '') + '</p>';
    if (ctx.err) h += '<p class="meta" role="alert" id="ck-price-err">' + esc(ctx.err) + '</p>';
    var a = sh.last;
    if (a) {
      h += '<div id="ck-price-res" style="margin-top:10px;border-top:1px solid var(--line);padding-top:8px">';
      if (stale(state, ctx.now)) h += '<p class="gentle" id="ck-price-stale">Your list changed since these prices: check again for the new items.</p>';
      var named = a.stores.filter(function (s) { return !s.other; });
      h += '<p style="margin:.2em 0"><b>' + (!named.length ? 'Prices found' : named.length === 1 ? 'Buy it all at ' + esc(named[0].name) : 'Split it: ' + named.map(function (s) { return esc(s.name); }).join(' + ')) +
        ' · about ' + $f(a.total) + '</b></p>' + (a.why ? '<p class="meta" style="margin:.2em 0">' + esc(a.why) + '</p>' : '');
      a.stores.forEach(function (s, si) {
        h += '<h4 style="margin:.8em 0 .3em">' + esc(s.name) + ' · ' + $f(s.subtotal) + '</h4>' +
          (s.other ? '<p class="meta ck-price-other" style="margin:0 0 .3em">Priced at a store that isn’t one of yours: buy these at whichever of your stores you’re at.</p>' : '') +
          '<ul class="list ck-price-store" data-store="' + si + '">' +
          s.items.map(function (x) {
            var sub = [x.buy, x.unitPrice, x.at ? 'listed at ' + x.at : ''].filter(Boolean).map(esc).join(' · ');
            return '<li class="row"><div class="grow"><span>' + esc(x.item) + '</span>' + (sub ? '<div class="meta">' + sub + '</div>' : '') + '</div>' +
              '<span>' + $f(x.price) + (x.sale ? ' <span class="meta">sale</span>' : '') + (x.estimate ? ' <span class="meta">est.</span>' : '') + '</span></li>';
          }).join('') + '</ul>';
      });
      if (a.options) h += '<p class="meta" id="ck-price-opts">Compared: ' + a.options.map(function (o) { return esc(o.label) + ' ' + $f(o.total); }).join(' · ') + '</p>';
      if (a.missing) h += '<p class="meta">Not found online (buy wherever you are): ' + esc(a.missing.join(', ')) + '</p>';
      if (a.note) h += '<p class="meta">' + esc(a.note) + '</p>';
      h += '<p class="meta" style="margin-top:6px">Prices from the stores’ websites and flyers' + (a.checked ? ' on ' + esc(a.checked) : '') + '; “est.” means a typical price, not a listed one. Shelf prices can differ.</p>';
      h += '<div class="row"><button type="button" id="ck-price-copy">Copy by store</button></div></div>';
    }
    return h + '</div>';
  }
  // plain text for the clipboard, store by store
  function copyText(state) {
    var a = get(state).last; if (!a) return '';
    return a.stores.map(function (s) {
      return s.name + ' (about ' + $f(s.subtotal) + ')\n' + s.items.map(function (x) { return '- ' + x.item + (x.buy ? ': ' + x.buy : '') + (x.price != null ? ' ' + $f(x.price) : '') + (x.at ? ' (listed at ' + x.at + ')' : ''); }).join('\n');
    }).join('\n\n');
  }

  var api = { validate: validate, cleanAnswer: cleanAnswer, cleanStores: cleanStores, get: get, setStores: setStores, input: input,
    applyAnswer: applyAnswer, stale: stale, needed: needed, listKey: listKey, html: html, copyText: copyText,
    shopText: shopText, shoppingList: shoppingList, shoppingListText: shoppingListText, toggleBought: toggleBought };
  root.CookShop = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);

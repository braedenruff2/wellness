/* Cooking: "Price this list at my stores" (task cook-shop). He names the stores he shops at and, for each, how much
   cheaper the basket must be before an extra stop there is worth the drive. Claude (PC link first, the cloud queue
   when the PC can't be reached) looks up the stores' current online / flyer prices for the unbought shopping list and
   answers with what to buy where. Pure logic + HTML (no DOM); stored inside wl.cook.v1 as `shop`. Loaded after
   cook-core.js; required by its validate(). No store names in this file: he types his own (they stay on the phone). */
(function (root) {
  'use strict';
  var MAX_STORES = 4, MAX_ITEMS = 80;
  function K() { return root.CookCore || (typeof require === 'function' ? require('./cook-core.js') : null); }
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

  // what still needs buying (not ticked), as the shopping list shows it
  function needed(state, now) {
    var Kc = K();
    return Kc.shoppingList(state, now).filter(function (x) { return !x.bought; }).slice(0, MAX_ITEMS).map(function (x) {
      return { item: x.name, amount: Kc.shopText(x), cat: x.cat };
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
    applyAnswer: applyAnswer, stale: stale, needed: needed, listKey: listKey, html: html, copyText: copyText };
  root.CookShop = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);

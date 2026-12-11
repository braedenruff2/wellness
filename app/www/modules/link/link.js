/* PC link screen (#link): pair with the PC, see exactly what is logged and sent, choose whether journal text goes,
   send now, and ask Claude (on the PC) for advice from the log. Home card: advice, once paired.
   Several PCs can be paired: the first is the main PC, the others backups, tried in order when it doesn't answer. */
(function () {
  'use strict';
  var esc = WL.esc, $ = WL.$, pc = WL.pc, A = window.WLActivity;
  var view = null, advice = null, busy = false, found = null, showAll = false, adding = false;
  function here() { return !!(view && /^#link(\/|$)/.test(location.hash)); }

  function ago(iso) {
    if (!iso) return 'never';
    var m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return m + ' min ago';
    if (m < 48 * 60) return Math.round(m / 60) + ' h ago';
    return Math.round(m / 1440) + ' days ago';
  }

  function pairHtml(st, backup) {
    if (!st.available) return '<div class="card ui"><h3>Not in this browser</h3><p>The PC link works in the Wellness app on your phone.</p></div>';
    var h = '<div class="card ui" id="lk-pair-card"><h3>' + (backup ? 'Add a backup PC' : 'Pair with your PC') + '</h3>' +
      (backup ? '<p class="meta">The app tries your PCs in order: when the first one doesn’t answer, it uses the next.</p>' : '') +
      '<ol class="steps"><li>On the PC, double-click <b>Set up PC link.bat</b> in the wellness folder once (later, <b>Pair a phone.bat</b>). It shows a code.</li>' +
      '<li>Keep the phone on the same Wi-Fi as the PC.</li><li>Pick your PC below (or type its address), type the code, tap Pair.</li></ol>' +
      '<div class="row"><button id="lk-find">Find my PC</button></div><div id="lk-found">' + foundHtml() + '</div>' +
      '<label for="lk-host">PC address</label><input type="text" id="lk-host" inputmode="decimal" placeholder="e.g. 192.168.1.20" autocomplete="off" value="' + esc(found && found[0] ? found[0].host : '') + '">' +
      '<label for="lk-code">Code from the PC</label><input type="text" id="lk-code" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="XXXX-XXXX-XXXX">' +
      '<div class="row" style="margin-top:10px"><button class="primary" id="lk-pair">Pair</button>' + (backup ? '<button id="lk-add-cancel">Cancel</button>' : '') +
      '</div><p id="lk-msg" class="meta" aria-live="polite"></p></div>';
    return h;
  }
  function foundHtml() {
    if (!found) return '';
    if (!found.length) return '<p class="meta">No PC answered. Is the PC link running on it, and the phone on the same Wi-Fi? You can type the address instead.</p>';
    return '<div class="chips">' + found.map(function (f) { return '<button class="chip" data-host="' + esc(f.host) + '">' + esc(f.name || f.host) + ' (' + esc(f.host) + ')</button>'; }).join('') + '</div>';
  }

  function adviceCardHtml(paired) {
    advice = advice || pc.settings().advice || null;
    return '<div class="card ui" id="lk-advice-card"><h3>Advice from Claude</h3><p class="meta">' +
      (paired ? 'Claude reads the last two weeks of your log and suggests what would help most.'
        : 'Claude reads the last two weeks of your log from Drive sync and answers on the next cloud run.') + '</p>' +
      '<label for="lk-q">Anything on your mind? (optional)</label><textarea id="lk-q" rows="2"></textarea>' +
      '<div class="row"><button class="primary" id="lk-advice"' + (adviceBusy ? ' disabled' : '') + '>Ask for advice</button></div><div id="lk-adv" aria-live="polite">' + adviceHtml() + '</div></div>';
  }

  function render() {
    var st = pc.status(), P = pc.settings();
    var h = '<h1>PC link</h1><p class="ui meta">Your phone sends what you do in the app to your own PC (home Wi-Fi only), into the <b>wellness-progress</b> folder in Google Drive “Wellness (private)”. ' +
      'Claude on your PC reads it to suggest next steps and to coach you, using your own Claude Code. Nothing goes anywhere else.</p>';
    if (!st.paired) {
      var canCloud = !!(pc.canAsk && pc.canAsk());
      view.innerHTML = h + (canCloud ? adviceCardHtml(false) : '') + pairHtml(st) + logHtml(P);
      wire(); return;
    }
    var list = pc.pcs ? pc.pcs() : [{ host: st.host, name: st.name }];
    h += '<div class="card ui"><h3>' + (list.length > 1 ? 'Paired with ' + list.length + ' PCs' : 'Paired with ' + esc(st.name || st.host)) + '</h3>' +
      (list.length > 1 ? pcsHtml(list) : '') +
      '<p class="meta">Last sent: ' + esc(ago(P.lastSync)) + (P.lastSync ? ' (' + (P.lastSent || 0) + ' new)' : '') +
      (P.lastError ? '<br><span class="no">Last try: ' + esc(P.lastError) + ' (' + esc(ago(P.lastErrorAt)) + ')</span>' : '') + '</p>' +
      '<div class="row"><button class="primary" id="lk-sync"' + (busy ? ' disabled' : '') + '>Send now</button><button id="lk-test">Check the PC</button>' +
      (adding ? '' : '<button id="lk-add">Add a backup PC</button>') + '</div>' + (adding ? '' : '<p id="lk-msg" class="meta" aria-live="polite"></p>') + '</div>';
    if (adding) h += pairHtml(st, true);
    h += adviceCardHtml(true);
    h += logHtml(P);
    h += '<p class="ui"><button class="link" id="lk-forget">Unpair this phone</button></p>';
    view.innerHTML = h;
    wire();
  }

  function adviceHtml() {
    var q = pc.queued && pc.queued('advice').length && !(advice && advice.waiting != null) ? '<p class="meta" id="lk-queued">' + esc(pc.queuedText ? pc.queuedText() : pc.QUEUED) + (pc.cancelHtml ? pc.cancelHtml(pc.queued('advice').map(function (x) { return x.id; }), 'the advice request') : '') + '</p>' : '';
    return q + adviceBody();
  }
  function adviceBody() {
    if (!advice) return '';
    if (advice.error) return '<p class="no">' + esc(advice.error) + '</p>';
    if (advice.waiting != null) return '<p class="meta">Claude is thinking… ' + advice.waiting + ' s</p>';
    if (window.WLMe && WLMe.flagged && WLMe.flagged('home', 'advice:' + String(advice.at || '').slice(0, 16))) return '';
    var a = advice.answer || {};
    return '<div class="advice">' + (a.headline ? '<p><b>' + esc(a.headline) + '</b></p>' : '') +
      (Array.isArray(a.points) ? '<ul>' + a.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' : '') +
      (a.next ? '<p>Next step: ' + esc(a.next) + '</p>' : '') + (a.text ? '<p>' + esc(a.text) + '</p>' : '') +
      '<p class="meta">' + esc(ago(advice.at)) + (window.WLMe ? ' ' + WLMe.fitLink('home', 'advice:' + String(advice.at || '').slice(0, 16), [a.headline].concat(a.points || []).concat(a.next || []).join(' / ')) : '') + '</p></div>';
  }

  function logHtml(P) {
    var all = pc.events(), unsent = A.unsent(all, P.sent).length;
    // daily settings (Move's workouts a week, what Calm is for): each listed once (its newest), not every day
    var tg = {}; all.forEach(function (e) { if (e.kind === 'target') tg[e.part] = e; });
    var shown = all.filter(function (e) { return e.kind !== 'target' || tg[e.part] === e; }).reverse(), list = shown.slice(0, showAll ? 300 : 30);
    return '<div class="card ui"><h3>What gets logged</h3>' +
      '<p class="meta">' + all.length + ' things from the last ' + A.MAX_DAYS + ' days; ' + unsent + ' not sent yet. Faith days, guided prayers and practices, ' +
      'calm sessions with your stress ratings, every workout set, Tagalog lessons, answers and reviews, to-dos and parenting practice.</p>' +
      '<label class="row" style="flex-wrap:nowrap;align-items:flex-start;margin:10px 0"><input type="checkbox" id="lk-jt" style="margin-top:4px;min-width:20px;min-height:20px"' + (P.journalText ? ' checked' : '') + '><span class="grow">Include what I write in my journal and prayers (otherwise only that I wrote, and how much)</span></label>' +
      (list.length ? '<ul class="list log">' + list.map(function (e) {
        return '<li><span class="meta">' + esc(new Date(e.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + '</span> ' +
          esc(A.describe(e)) + (P.sent[e.id] ? '' : ' <span class="meta">· not sent</span>') + '</li>';
      }).join('') + '</ul>' + (shown.length > list.length ? '<button class="link" id="lk-more">Show more</button>' : '') : '<p class="meta">Nothing yet.</p>') + '</div>';
  }

  /* The paired PCs in the order they're tried, each with Make main (backups) and Remove. */
  function pcsHtml(list) {
    return '<ol class="steps" id="lk-pcs">' + list.map(function (p, i) {
      return '<li><b>' + esc(p.name || p.host) + '</b> (' + esc(p.host) + ')' + (i === 0 ? ' · main' : ' · backup') +
        '<span class="row">' + (i > 0 ? '<button class="link" data-pc-first="' + i + '">Make main</button>' : '') +
        '<button class="link" data-pc-forget="' + i + '">Remove</button></span></li>';
    }).join('') + '</ol>';
  }
  function msg(t, cls) { var m = $('#lk-msg'); if (m) { m.className = cls || 'meta'; m.textContent = t; } }

  function wire() {
    var f = $('#lk-find');
    if (f) f.onclick = function () {
      f.disabled = true; msg('Looking for your PC…');
      pc.request('find').then(function (t) { found = JSON.parse(t || '[]'); }, function () { found = []; }).then(function () {
        if (!here()) return;
        msg(''); f.disabled = false;
        var lf = $('#lk-found'); if (lf) { lf.innerHTML = foundHtml(); wireFound(); }
        var lh = $('#lk-host'); if (found.length === 1 && lh) lh.value = found[0].host;
      });
    };
    wireFound();
    var pr = $('#lk-pair');
    if (pr) pr.onclick = function () {
      var host = $('#lk-host').value.trim(), code = $('#lk-code').value.trim();
      if (!host) return msg('Type the PC address (or tap Find my PC).', 'no');
      if (code.replace(/[^0-9A-Za-z]/g, '').length < 12) return msg('The code has 12 letters and numbers.', 'no');
      pr.disabled = true; msg('Pairing… (takes a few seconds)');
      pc.request('pair', host, code).then(function () {
        WL.toast(adding ? 'Added as a backup PC' : 'Paired with your PC');
        adding = false; found = null;
        if (here()) render();
        pc.sync().then(function () { if (here()) render(); }, function () {});
      }, function (e) { if (!here()) return; pr.disabled = false; msg(e.message, 'no'); });
    };
    var sy = $('#lk-sync');
    if (sy) sy.onclick = function () {
      busy = true; sy.disabled = true; msg('Sending…');
      pc.sync().then(function (n) { busy = false; WL.toast(n ? 'Sent ' + n + ' new' : 'Up to date'); if (here()) render(); }, function (e) { busy = false; if (here()) { render(); msg(e.message, 'no'); } });
    };
    var te = $('#lk-test');
    if (te) te.onclick = function () {
      msg('Checking…');
      pc.get('/v1/health').then(function (h) {
        if (!here()) return;
        var ready = !!(h.claude || h.gemini);
        var text = h.claude && h.gemini && h.provider === 'gemini' ? 'Using Gemini backup until Claude resets Wednesday.'
          : h.claude && h.gemini ? 'Claude Code is ready on it (Gemini backup ready).'
          : h.claude ? 'Claude Code is ready on it.'
          : h.gemini ? 'Gemini CLI is ready on it (Claude Code was not found).'
          : 'Claude Code was not found on it: install it and sign in once.';
        msg('The PC answered. ' + text, ready ? 'ok' : 'no');
      }, function (e) { if (here()) msg(e.message, 'no'); });
    };
    var ad = $('#lk-advice');
    if (ad) ad.onclick = function () { askAdvice(($('#lk-q') || {}).value || ''); };
    var jt = $('#lk-jt');
    if (jt) jt.onchange = function () { var P = pc.settings(); P.journalText = jt.checked; pc.save(); render(); };
    var mo = $('#lk-more');
    if (mo) mo.onclick = function () { showAll = true; render(); };
    var ad2 = $('#lk-add');
    if (ad2) ad2.onclick = function () { adding = true; found = null; render(); var f2 = $('#lk-find'); if (f2) f2.focus(); };
    var ac = $('#lk-add-cancel');
    if (ac) ac.onclick = function () { adding = false; render(); };
    Array.prototype.forEach.call(document.querySelectorAll('[data-pc-first]'), function (b) {
      b.onclick = function () { pc.request('first', b.dataset.pcFirst).then(function () { WL.toast('Main PC changed'); if (here()) render(); }, function (e) { if (here()) msg(e.message, 'no'); }); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-pc-forget]'), function (b) {
      b.onclick = function () {
        if (b.dataset.sure) {
          clearTimeout(b._t);
          pc.request('forget', b.dataset.pcForget).then(function () { if (!pc.ready()) pc.reset(); if (here()) render(); }, function (e) { if (here()) msg(e.message, 'no'); });
          return;
        }
        b.dataset.sure = '1'; b.textContent = 'Tap again to remove';
        clearTimeout(b._t);
        b._t = setTimeout(function () { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Remove'; } }, 4000);
      };
    });
    var fo = $('#lk-forget');
    if (fo) fo.onclick = function () {
      if (fo.dataset.sure) { clearTimeout(fo._t); pc.request('forget').then(function () { pc.reset(); if (here()) render(); }); return; }
      fo.dataset.sure = '1'; fo.textContent = 'Tap again to unpair';
      clearTimeout(fo._t);
      fo._t = setTimeout(function () { if (fo.isConnected) { delete fo.dataset.sure; fo.textContent = 'Unpair this phone'; } }, 4000);
    };
  }
  function wireFound() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-host]'), function (b) { b.onclick = function () { $('#lk-host').value = b.dataset.host; $('#lk-code').focus(); }; });
  }

  var adviceBusy = false;
  function askAdvice(q) {
    if (adviceBusy) return; // a second tap would start another Claude job on the PC
    adviceBusy = true;
    advice = { waiting: 0 }; draw();
    // send the latest first, so Claude sees today
    pc.sync().catch(function () {}).then(function () {
      return pc.ask('advice', { question: String(q).slice(0, 1000) }, function (s) { if (advice && advice.waiting != null) { advice.waiting = s; draw(); } });
    }).then(function (a) { adviceBusy = false; advice = { answer: a, at: new Date().toISOString() }; keep(); draw(); }, function (e) {
      adviceBusy = false; advice = e.queued ? pc.settings().advice || null : { error: e.message }; draw();
    });
  }
  // an answer from the cloud run (the PC wasn't answering) shows like the PC's
  if (pc.onCloudAnswer) pc.onCloudAnswer('advice', function (e, a, meta, info) {
    // 495: an answer to an older ask never replaces advice to a newer ask (from the PC, or the cloud); compared by
    // when each was asked (a PC answer comes back moments after its ask)
    var asked = info && info.at ? Date.parse(info.at) : NaN, cur = pc.settings().advice;
    if (!isNaN(asked) && cur && cur.answer && Date.parse(cur.asked || cur.at) > asked) { draw(); return; }
    if (!e) {
      var rec = { answer: a || {}, at: new Date().toISOString() };
      if (!isNaN(asked)) rec.asked = new Date(asked).toISOString();
      var P = pc.settings(); P.advice = rec; pc.save();
      if (!adviceBusy) advice = rec;
    } else if (!adviceBusy) {
      advice = { error: e };
    }
    draw();
  });
  function keep() { var P = pc.settings(); P.advice = advice; pc.save(); }
  function draw() {
    var sheet = document.getElementById('me-sheet');
    var el = document.getElementById('lk-adv'); if (el && (!sheet || !el.contains(sheet))) el.innerHTML = adviceHtml();
    var ad = document.getElementById('lk-advice'); if (ad) ad.disabled = adviceBusy;
    var c = document.querySelector('.home-card[data-module="link"]'); if (c && (!sheet || !c.contains(sheet))) c.innerHTML = card();
  }

  function card() {
    var paired = pc.ready();
    if (!paired && !(pc.canAsk && pc.canAsk())) return '';
    advice = advice || pc.settings().advice || null;
    return '<div class="meta ui">' + (paired ? 'Claude on your PC' : 'Claude (answers from the cloud run)') + '</div><h3>Advice for this week</h3>' + adviceHtml() +
      '<div class="row ui"><button class="primary" data-advice="1"' + (adviceBusy ? ' disabled' : '') + '>' + (advice && advice.answer ? 'Ask again' : 'Ask for advice') + '</button>' + (paired ? '<a class="btn" href="#link">PC link</a>' : '<a class="btn" href="#link">Ask a question</a>') + '</div>';
  }

  WL.register({
    id: 'link', title: 'PC link', short: 'PC', icon: '🖥', nav: false, storageKeys: [pc.storeKey], settingsLink: '#link',
    route: function (parts, v) { view = v; render(); },
    card: card,
    wireCard: function (el) { el.addEventListener('click', function (e) { if (e.target.closest('[data-advice]')) askAdvice(''); }); },
    validate: function (k, raw) {
      // a restored backup keeps the settings but sends everything again (the PC skips what it already has)
      try { var o = JSON.parse(raw); if (!o || typeof o !== 'object' || Array.isArray(o)) return null; return JSON.stringify({ sent: {}, lastSync: null, lastError: null, lastSent: 0, journalText: !!o.journalText, weekSent: null }); } catch (e) { return null; }
    },
    reload: function () { pc.reload(); advice = null; }
  });
})();

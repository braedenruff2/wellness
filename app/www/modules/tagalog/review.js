/* Tagalog spaced-review & hard-word practice screen (#tagalog/review, #tagalog/review/hard).
   Extracted from tagalog.js for code health; loaded before tagalog.js in index.html. */
(function (root) {
  'use strict';
  var reviewKey = null;
  // 561: after a few days away 100+ words can be due at once; they come in rounds, the least known first (dueCards
  // sorts by box), with "Another round" at the end, so a 3-minute review is still a whole one
  var ROUND = (root.TagalogCore && root.TagalogCore.ROUND) || 20; // one round (864: Home says "a short review (20 of N)")

  // 584: the cards reviewed in this sitting (3 h), kept on the phone: when Android closes the app in the background and
  // the review starts again (after midnight, say), a card he just missed isn't asked again because its "tomorrow" came.
  // A card counts only while it is as the review left it (same due day and last review), so a restore or a reseeded
  // card is asked as usual.
  var SIT_KEY = 'wl.tagalog.sitting', SIT_MS = 3 * 3600e3;
  function readSit() {
    try { var o = JSON.parse(localStorage.getItem(SIT_KEY) || 'null'); return o && o.k && Date.now() - o.at < SIT_MS && Date.now() >= o.at ? o : null; } catch (e) { return null; }
  }
  function sitting(S) {
    var o = readSit(), out = {}; if (!o) return out;
    Object.keys(o.k).forEach(function (k) { var c = S.cards[k], v = o.k[k]; if (c && Array.isArray(v) && c.due === v[0] && c.last === v[1]) out[k] = 1; });
    return out;
  }
  function remember(S, k) {
    var c = S.cards[k]; if (!c) return;
    try { var o = readSit() || { k: {} }; o.at = Date.now(); o.k[k] = [c.due, c.last]; localStorage.setItem(SIT_KEY, JSON.stringify(o)); } catch (e) {}
  }
  function dueNow(T, S) { var sit = sitting(S); return T.dueCards(S).filter(function (k) { return !sit[k]; }); }

  // 594: a screen reader hears how a round went (the card's contents are replaced, which it doesn't announce)
  var LIVE = '<p id="tl-live" aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;margin:0"></p>';

  function clearKey() {
    if (reviewKey) { document.removeEventListener('keydown', reviewKey); reviewKey = null; }
  }

  // 723: quick = "5 minutes" after a break: one round of TagalogCore.QUICK, then the next lesson is offered
  function html(ctx, hard, quick) {
    var T = root.TagalogCore, S = ctx.state();
    if (hard) {
      var hw = T.weakWords(S, 10);
      if (!hw.length) return ctx.subnav('review') + '<h1>Practise hard words</h1><p class="ui">No hard words yet. <a class="link" href="#tagalog/words">Your words</a></p>';
      return ctx.subnav('review') + '<h1>Practise hard words</h1><p class="meta ui">' + hw.length + ' words you missed most. Extra practice: this doesn’t change when they come back for review.</p><div class="card flash" id="tl-card"></div>' + LIVE;
    }
    var due = dueNow(T, S);
    if (!due.length) return ctx.subnav('review') + '<h1>Review</h1><p class="ui">Nothing due right now. ' + (Object.keys(S.cards).length ? 'Come back tomorrow.' : 'Finish a lesson and its words will show up here.') + '</p>';
    if (quick) return ctx.subnav('review') + '<h1>5 minutes of Tagalog</h1><p class="meta ui" id="tl-due-line">' + Math.min(due.length, root.TagalogCore.QUICK) + ' words, the ones you know least first. Say the meaning out loud, then check.</p><div class="card flash" id="tl-card"></div>' + LIVE;
    return ctx.subnav('review') + '<h1>Review</h1><p class="meta ui" id="tl-due-line">' + due.length + ' due' + (due.length > ROUND ? ', in rounds of ' + ROUND + ' (the ones you know least first)' : '') + '. Say the meaning out loud, then check.</p><div class="card flash" id="tl-card"></div>' + LIVE;
  }

  function run(ctx, hard, quick) {
    var T = root.TagalogCore, WL = root.WL, esc = WL.esc, $ = WL.$, S = ctx.state();
    // hard: the words he missed most (Your words > Practise these), shown like a review but not rescheduled
    var due = hard ? T.weakWords(S, 10) : dueNow(T, S).slice(0, quick ? T.QUICK : ROUND), i = 0, el = $('#tl-card'), missed = [], again = 0, round = 1, seen = {}; if (!el) return;
    // a card answered this session never comes back in a later round, even if its new due day is today (log day set
    // to yesterday, or a box-0 card): rounds go through what was due, once
    var dueLeft = function () { return dueNow(T, S).filter(function (k) { return !seen[k]; }); };
    // again: going through the missed ones once more (round 1, 2...): extra practice that changes no box or due date
    clearKey();
    reviewKey = function (ev) {
      if (!el.isConnected) { clearKey(); return; }
      if (ev.metaKey || ev.ctrlKey || ev.altKey || $('#me-sheet')) return;
      var tag = ev.target && ev.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (ev.key === ' ' || ev.key === 'Enter') {
        var sh = $('#tl-show', el);
        if (!sh || ((tag === 'BUTTON' || tag === 'A') && ev.target !== sh)) return;
        ev.preventDefault(); sh.click();
      } else if (ev.key === '1') {
        var no = $('#tl-no', el);
        if (no) { ev.preventDefault(); no.click(); }
      } else if (ev.key === '2') {
        var yes = $('#tl-yes', el);
        if (yes) { ev.preventDefault(); yes.click(); }
      } else if (ev.key === '3') {
        var easyB = $('#tl-easy', el);
        if (easyB) { ev.preventDefault(); easyB.click(); }
      }
    };
    var keyFn = reviewKey;
    document.addEventListener('keydown', reviewKey);
    function show() {
      if (i >= due.length) {
        clearKey();
        // the words he said "Not yet" to, once more with their sound (they come back tomorrow anyway)
        var miss = missed.filter(function (k, j) { return missed.indexOf(k) === j && S.cards[k]; });
        var left = hard ? 0 : dueLeft().length;
        var doneTxt = again ? '<p class="ui" id="tl-again-done"><b>Done.</b> ' + (due.length - miss.length) + ' of ' + due.length + ' this time. They come back tomorrow as planned.</p>'
          : hard ? '<p class="ui"><b>Done.</b> ' + (due.length - missed.length) + ' of ' + due.length + ' got. They come back in reviews as usual.</p>'
          : quick && round === 1 ? '<p class="ui" id="tl-quick-done"><b>5 minutes done:</b> ' + (due.length - miss.length) + ' of ' + due.length + ' got. That’s today’s Tagalog.</p>'
          : left ? '<p class="ui" id="tl-round-done"><b>Round done:</b> ' + (due.length - miss.length) + ' of ' + due.length + ' got.</p>'
          : '<p class="ui"><b>All done.</b> See you tomorrow.</p>';
        // 723: after the 5 minutes, the next lesson is the step offered (more review stays one tap away)
        var nl = quick && round === 1 && !again && ctx.next ? ctx.next() : null;
        el.innerHTML = doneTxt +
          (nl ? '<div class="row ui"><a class="btn primary" id="tl-quick-lesson" href="' + esc(nl.href) + '">If you have time: Lesson ' + esc(String(nl.day)) + '</a></div>' : '') +
          (left ? '<p class="ui" id="tl-left">' + left + ' more due; they keep until you have time.</p><div class="row ui"><button' + (nl ? '' : ' class="primary"') + ' id="tl-next-round" type="button">Another ' + Math.min(ROUND, left) + '</button></div>' : '') +
          (miss.length ? '<div class="row ui"><button' + (left ? '' : ' class="primary"') + ' id="tl-repeat">Go through ' + (miss.length === 1 ? 'that one' : 'these ' + miss.length) + ' again</button></div>' : '') +
          (!hard && miss.length >= 3 ? '<p class="ui" id="tl-hard-link"><a class="link" href="#tagalog/review/hard">Practise your hard words now</a></p>' : '') + (miss.length ? '<div id="tl-missed"><p class="meta ui">' + (hard ? 'Once more before you go:' : 'Once more before you go (they’re back tomorrow):') + '</p><ul class="list">' +
          miss.map(function (k) { return '<li class="row"><span class="grow"><b lang="tl">' + esc(k) + '</b><br><span class="meta">' + esc(S.cards[k].en) + '</span></span>' + ctx.hear(k) + '</li>'; }).join('') + '</ul></div>' : '') + (root.WLMe && due.length && !hard && !again && !left ? root.WLMe.askHtml('tagalog', 'review@' + new Date().toISOString().slice(0, 16), 'Quick question (optional): it shapes next week’s lessons', true) : '') + '<a class="btn" id="tl-back" href="#tagalog">Back</a>';
        ctx.wireHear(el);
        // 594: say how it went, and put the next step under the finger / keyboard
        var live = $('#tl-live'), firstP = el.querySelector('p');
        if (live) { live.textContent = ''; setTimeout(function () { if (live.isConnected) live.textContent = (firstP ? firstP.textContent : '') + (left ? ' ' + left + ' more due.' : ''); }, 50); }
        var nxt = $('#tl-quick-lesson', el) || $('#tl-next-round', el) || $('#tl-repeat', el) || $('#tl-back', el);
        if (nxt && nxt.focus) try { nxt.focus({ preventScroll: true }); } catch (e) {}
        var nr = $('#tl-next-round', el);
        if (nr) nr.onclick = function () {
          due = dueLeft().slice(0, ROUND); i = 0; missed = []; again = 0; round++;
          reviewKey || document.addEventListener('keydown', reviewKey = keyFn); show();
          var sh = $('#tl-show', el); if (sh) sh.focus();
        };
        var rp = $('#tl-repeat', el);
        if (rp) rp.onclick = function () {
          due = miss.slice(); i = 0; missed = []; again++;
          reviewKey || document.addEventListener('keydown', reviewKey = keyFn); show();
          var sh = $('#tl-show', el); if (sh) sh.focus();
        };
        return;
      }
      var k = due[i], c = S.cards[k], sayIt = T.direction(c) === 'say';
      // a word he has missed twice or more comes back with a sentence from the lessons that uses it
      var exm = (c.wrong || 0) >= 2 && T.exampleFor ? T.exampleFor(ctx.packs(), k) : null;
      var exHtml = exm ? '<p class="meta" id="tl-example"><span lang="tl">' + esc(exm.tl) + '</span> ' + ctx.hear(exm.tl) + '<br>' + esc(exm.en) + '</p>' : '';
      el.innerHTML = '<div class="meta ui">' + (again ? 'Once more · ' : round > 1 ? 'Round ' + round + ' · ' : '') + (i + 1) + ' / ' + due.length + (sayIt ? ' · say it in Tagalog' : '') + '</div>' +
        (sayIt ? '<p class="big">' + esc(c.en) + '</p><div id="tl-ans" hidden><p class="big" lang="tl">' + esc(k) + ' ' + ctx.hear(k) + '</p>' + exHtml + '</div>'
          : '<p class="big" lang="tl">' + esc(k) + ' ' + ctx.hear(k) + '</p><div id="tl-ans" hidden><p>' + esc(c.en) + '</p>' + exHtml + '</div>') +
        '<div class="row ui" id="tl-btns"><button class="primary" id="tl-show">' + (sayIt ? 'Show the Tagalog' : 'Show meaning') + '</button></div>';
      ctx.wireHear(el);
      $('#tl-show').onclick = function () {
        $('#tl-ans').hidden = false;
        if (sayIt) ctx.say(k); // hear it right after saying it yourself
        $('#tl-btns').innerHTML = '<button id="tl-no">Not yet</button><button class="primary" id="tl-yes">Got it</button>' + (!hard && !again ? '<button id="tl-easy" aria-label="Easy: knew it at once (comes back later)">Easy</button>' : '');
        // a double-tap on Show would land on "Not yet" (now where Show was): ignore taps for a moment
        var shownAt = Date.now(), late = function () { return Date.now() - shownAt >= 400; };
        // 615: stop the previous card's spoken Tagalog before moving to the next card
        var stopSay = function () { if (WL.speech && WL.speech.stop) WL.speech.stop(); };
        $('#tl-no').onclick = function () {
          if (!late()) return;
          stopSay();
          if (!hard && !again) { T.review(S, k, false, ctx.logNow()); seen[k] = 1; ctx.save(); remember(S, k); }
          else if (again && T.againMiss) { T.againMiss(S, k); ctx.save(); } // still missed on another go: a hard word (no box change)
          missed.push(k); i++; show();
        };
        $('#tl-yes').onclick = function () { if (!late()) return; stopSay(); if (!hard && !again) { T.review(S, k, true, ctx.logNow()); seen[k] = 1; ctx.save(); remember(S, k); } i++; show(); };
        var ez = $('#tl-easy'); if (ez) ez.onclick = function () { if (!late()) return; stopSay(); T.review(S, k, true, ctx.logNow(), true); seen[k] = 1; ctx.save(); remember(S, k); i++; show(); };
      };
    }
    show();
  }

  // 592: what's due as the review screen counts it (without the cards held back after a restart), for Home and the card
  function dueCount(S) { return dueNow(root.TagalogCore, S).length; }

  root.TagalogReview = { html: html, run: run, clearKey: clearKey, dueCount: dueCount };
})(typeof window !== 'undefined' ? window : this);

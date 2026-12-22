/* Cooking & family nutrition module (#cook, #cook/week, #cook/log, #cook/pantry).
   Tab HTML rendering lives in cook-views.js (loaded before this file); core logic lives in cook-core.js.
   This file handles state, event wiring, AI/cloud request lifecycles, and WL registration (photo and clipboard helpers: cook-util.js). */
(function () {
  'use strict';
  var compressImage = window.CookUtil.compressImage, copyToClipboard = window.CookUtil.copyToClipboard; // 704: in cook-util.js
  var K = window.CookCore, V = window.CookViews, P = window.CookPlan, PV = window.CookPlanViews, $ = WL.$, $$ = WL.$$;
  var store = WL.store('wl.cook.v1', K.defaults);
  var S = store.load(), view = null, curTab = '', pantryCat = 'all';
  // 855: fridge dates the old shelf guess set (fish sauce "use in 2 days") are set again once, on load
  function loadFix() { try { if (K.repairShelf && K.repairShelf(S)) store.save(S); } catch (e) {} }
  loadFix();
  var targetWho = 'me', targetRange = 'day', logDateOverride = null, foodKeyFn = null, foodTrigger = null;
  var chatBusy = false, chatWait = 0, chatDraft = '', chatResult = '', peopleOpen = false;
  var chatPic = null, chatPicBusy = false; // 899: the photo picked for his next chat message ({img, thumb}), not saved
  var planBusy = false, photoBusy = false, photoErr = '', planErr = '', nutriBusyId = '', nutriErr = '', pendingNutriId = '';
  var shopBusy = false, shopErr = '', shopEditing = false; // cook-shop: prices at his stores
  var say = { text: '', res: null, done: null, listening: false, error: '' }; // 744: #cook/say (Tell Cooking)

  function save() { store.save(S); }
  // the food log records on the day picked in "Log for an earlier day" (or picked from Week's "Log what we ate");
  // the meal plan, fridge and shopping list are always about now (an earlier day must never re-plan the week)
  function now() {
    if (logDateOverride) {
      var p = logDateOverride.split('-'), r = new Date();
      return new Date(+p[0], +p[1] - 1, +p[2], r.getHours(), r.getMinutes(), r.getSeconds());
    }
    return WL.logNow ? WL.logNow() : new Date();
  }
  function realNow() { return new Date(); }
  function childName() { return (window.WLPersonal && WLPersonal.childName ? WLPersonal.childName() : '') || ''; }
  function childLabel() { return childName() || 'your daughter'; }
  function pers(text) {
    return window.WLPersonal && WLPersonal.fill ? WLPersonal.fill(text, childName(), 'your daughter') : String(text || '');
  }

  /* Read Move workout state (if any) to adapt today's protein/recovery note and AI meal plan. */
  function workoutInfo(d) {
    try {
      var raw = localStorage.getItem('wl.workout.v1');
      if (!raw || !window.WorkoutCore) return null;
      var ws = WorkoutCore.validate(JSON.parse(raw));
      if (!ws) return null;
      var td = WorkoutCore.today(ws, d), st = WorkoutCore.weekStats(ws, d);
      var todayIso = K.iso(d);
      var trainedToday = (ws.sessions || []).some(function (s) { return s.date === todayIso && s.sets && s.sets.length; });
      return { trainedToday: trainedToday, restToday: !!WorkoutCore.restOn(ws, todayIso), plannedToday: !td.done, thisWeek: st.thisWeek, target: st.target };
    } catch (e) { return null; }
  }

  function childAgeText() {
    try {
      var raw = localStorage.getItem('wl.coach.v1');
      if (!raw || !window.CoachCore) return '';
      var cs = JSON.parse(raw);
      return cs && cs.child && cs.child.birth ? CoachCore.ageText(cs.child.birth, new Date()) : '';
    } catch (e) { return ''; }
  }

  function askable() { var pc = WL.pc; return !!(pc && (pc.canAsk ? pc.canAsk() : pc.ready())); }
  function isSick() { return !!(window.WLMe && WLMe.unwell && WLMe.unwell()); }
  function queuedFor(task) {
    var pc = WL.pc;
    return pc && pc.queued ? pc.queued().filter(function (x) { return x.task === task; }) : [];
  }

  /* Resize and JPEG-compress a picked photo in browser so it fits comfortably inside PC / Drive payloads (~60-100 KB). */

  function compactWeekPlan(d) {
    var days = K.weekDays(d), out = [];
    days.forEach(function (dt) {
      var row = S.plan && S.plan.days && S.plan.days[dt];
      if (!row) return;
      var item = { date: dt };
      K.MEALS.forEach(function (m) {
        var sl = row[m];
        if (!sl) return;
        item[m] = sl.status === 'mama' ? 'Mama: ' + (sl.note || 'cooked')
          : sl.status === 'skipped' ? 'skipped'
          : (sl.title || '') + (sl.cookDays > 1 ? ' (cook ' + sl.cookDays + 'd)' : sl.leftover ? ' (leftovers)' : '') + (sl.status === 'made' ? ' [made]' : '');
      });
      out.push(item);
    });
    return out;
  }

  function askAiPlan(userMsg) {
    if (planBusy || !WL.pc) return;
    var msg = typeof userMsg === 'string' ? userMsg.trim().slice(0, 500) : '';
    if (msg) { K.ensureWeekPlan(S, realNow()); K.addPlanChat(S, 'user', msg, realNow()); save(); }
    planBusy = true; planErr = ''; render();
    var d = realNow(), wk = workoutInfo(d);
    var wnMe = K.weekPlanNutrition ? K.weekPlanNutrition(S, d, 'me') : null;
    var wnChild = K.weekPlanNutrition ? K.weekPlanNutrition(S, d, 'child') : null;
    var input = {
      weekStart: K.weekDays(d)[0],
      prefs: {
        servings: K.servingMode ? K.servingMode(S) : '2+baby',
        batch: K.batchMode ? K.batchMode(S) : false
      },
      currentPlan: compactWeekPlan(d),
      weekBreakdown: {
        me: wnMe ? { totals: wnMe.totals, gaps: wnMe.gaps.map(function (g) { return g.label + ' ' + g.pct + '%'; }) } : null,
        child: wnChild ? { totals: wnChild.totals, gaps: wnChild.gaps.map(function (g) { return g.label + ' ' + g.pct + '%'; }) } : null
      },
      chat: (S.plan && Array.isArray(S.plan.chat) ? S.plan.chat : []).slice(-8).map(function (c) { return { role: c.role, text: c.text }; }),
      message: msg,
      expiring: K.expiringSoon(S, d, 5).map(function (x) { return { name: x.item.name, daysLeft: x.daysLeft, qty: x.item.qty, unit: x.item.unit }; }),
      pantry: (S.pantry || []).filter(function (x) { return x.status !== 'out'; }).slice(0, 30).map(function (x) { return { name: x.name, status: x.status, qty: x.qty, unit: x.unit }; }),
      workout: wk || {},
      childAge: childAgeText(),
      childSummary: K.childSummary(S, d),
      recentMeals: (S.logs || []).slice(0, 14).map(function (l) { return l.who === 'child' ? { who: 'child', offered: l.offered, ate: l.ate } : { who: 'me', text: l.text, tags: l.tags }; })
    };
    WL.pc.ask('cook-plan', input).then(function (ans) {
      planBusy = false;
      if (K.applyAiPlan(S, ans, realNow())) { save(); WL.toast('Updated this week’s meal plan'); redrawCookBg(['', 'week', 'pantry'], ''); }
      else { planErr = 'Claude’s reply didn’t include meals for this week. Try again.'; redrawCookBg(['', 'week', 'pantry'], planErr); }
    }, function (e) {
      planBusy = false;
      if (!e.queued) planErr = (e && e.message) || 'Could not reach Claude.';
      redrawCookBg(['', 'week', 'pantry'], !e.queued ? planErr : '');
    });
  }

  function clearNativePhoto() {
    var n = WL.native;
    if (n && n.clearFridgePhotos) try { n.clearFridgePhotos(); } catch (e) {}
  }

  function noFoodMessage(ans) {
    var s = ans && typeof ans.summary === 'string' ? ans.summary.trim() : '';
    return s || 'No food found — could not identify any food items in that photo.';
  }

  function askPhotoCheck(file, note) {
    if (photoBusy) return;
    if (!askable()) { clearNativePhoto(); photoErr = 'Pair the PC link (Settings › PC link) or turn on Drive sync to check photos with Claude / Gemini.'; render(); return; }
    photoBusy = true; photoErr = ''; render();
    compressImage(file).then(function (b64) {
      clearNativePhoto();
      var input = {
        imageBase64: b64,
        mime: 'image/jpeg',
        note: String(note || '').trim().slice(0, 300),
        pantry: (S.pantry || []).slice(0, 40).map(function (x) { return { name: x.name, qty: x.qty, unit: x.unit, status: x.status }; })
      };
      return WL.pc.ask('cook-photo', input);
    }, function (err) {
      clearNativePhoto();
      throw err;
    }).then(function (ans) {
      photoBusy = false;
      var found = ans && K.cleanPhotoItems(ans.items);
      if (found && found.length) {
        S.lastPhoto = { at: new Date().toISOString(), summary: typeof ans.summary === 'string' ? ans.summary.trim().slice(0, 300) : '', items: found };
        save();
        WL.toast('Found ' + S.lastPhoto.items.length + ' item' + (S.lastPhoto.items.length === 1 ? '' : 's'));
        redrawCookBg('pantry', '');
      } else {
        photoErr = noFoodMessage(ans);
        redrawCookBg('pantry', photoErr);
      }
    }, function (e) {
      photoBusy = false;
      if (!e.queued) photoErr = (e && e.message) || 'Photo check failed.';
      redrawCookBg('pantry', !e.queued ? photoErr : '');
    });
  }

  // cook-shop: Claude looks up his stores' prices for what's still to buy and says what to get where
  function askPrices() {
    var CS = window.CookShop; if (!CS || shopBusy) return;
    if (!askable()) { shopErr = 'Pair the PC link (Settings › PC link) or turn on Drive sync so Claude can check prices.'; render(); return; }
    var inp = CS.input(S, realNow());
    if (!inp.items.length) { shopErr = 'Nothing left to buy on this week’s list.'; render(); return; }
    shopBusy = true; shopErr = ''; render();
    var key = inp.listKey; delete inp.listKey;
    WL.pc.ask('cook-shop', inp, null, { listKey: key }).then(function (ans) {
      shopBusy = false;
      if (CS.applyAnswer(S, ans, realNow(), key)) { save(); WL.toast('Prices are in'); redrawCookBg('pantry', ''); }
      else { shopErr = 'Claude’s answer had no prices in it. Try again later.'; redrawCookBg('pantry', shopErr); }
    }, function (e) {
      shopBusy = false;
      if (!e.queued) shopErr = (e && e.message) || 'Checking prices failed.';
      redrawCookBg('pantry', !e.queued ? shopErr : '');
    });
  }

  function askNutriEstimate(log) {
    if (!log || nutriBusyId || !WL.pc) return;
    nutriBusyId = log.id; pendingNutriId = log.id; nutriErr = '';
    render();
    var inp = {
      logId: log.id,
      who: log.who === 'child' ? 'toddler (' + (childAgeText() || 'around 1–2 years old') + ')' : 'adult',
      meal: log.meal || 'meal',
      foodtext: log.who === 'child' ? (log.offered || '') : (log.text || ''),
      portion: log.who === 'child' ? ('Actually ate: ' + (log.ate || 'About half')) : (log.portion || 'Regular'),
      note: log.note || ''
    };
    // meta names the meal, so an answer from the cloud (hours later, after a restart) lands on this one
    WL.pc.ask('cook-nutri', inp, null, { input: { logId: log.id } }).then(function (ans) {
      nutriBusyId = '';
      var note = ans && typeof ans.breakdown === 'string' ? ans.breakdown : '';
      var ok = K.updateLogNutri(S, log.id, ans, { exact: true, note: note, source: 'ai' });
      if (ok) { targetWho = log.who === 'child' ? 'child' : 'me'; save(); WL.toast('Updated nutrition estimate'); redrawCookBg('log', ''); }
      else { nutriErr = 'Could not read that nutrition estimate. Try again or edit numbers directly.'; redrawCookBg('log', nutriErr); }
    }, function (e) {
      nutriBusyId = '';
      if (!e.queued) nutriErr = (e && e.message) || 'Could not reach Claude.';
      redrawCookBg('log', !e.queued ? nutriErr : '');
    });
  }

  /* ---- Chat with Claude about the week (task cook-chat): the PC first, the cloud queue when it can't be reached ---- */
  function onCook() { return view && /^#cook/.test(location.hash); }
  // "Tomorrow's lunch", "Fri dinner" (682 toasts)
  function dayMealName(date, meal, todayIso) {
    var dn = date === todayIso ? 'Today' : date === WLDates.addDays(todayIso, 1) ? 'Tomorrow' :
      new Date(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)).toLocaleDateString('en-US', { weekday: 'short' });
    return dn + (dn === 'Today' || dn === 'Tomorrow' ? '’s ' : ' ') + meal;
  }
  // 705: "Taken off", and which planned leftovers meals went back to being cooked
  function goneToast(g, todayIso) {
    if (!g || !g.back || !g.back.length) return 'Taken off';
    var same = g.back.every(function (b) { return b.title === g.back[0].title; });
    if (same) return 'Taken off. ' + g.back.map(function (b) { return dayMealName(b.date, b.meal, todayIso); }).join(' and ') + ' back to ' + g.back[0].title;
    return 'Taken off. ' + g.back.map(function (b) { return dayMealName(b.date, b.meal, todayIso) + ' back to ' + b.title; }).join(', '); // 712
  }
  function cookTyping() {
    if (!view) return false;
    var a = document.activeElement;
    // the chat box doesn't count: its draft (chatDraft, kept on every keystroke) is drawn back by render(), and
    // chatRender() puts focus and the caret back, so a reply arriving while he types the next message shows at once
    if (a && view.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.id !== 'ck-chat-in') return true;
    if (document.getElementById('ck-food-modal') || view.querySelector('.ck-log-ed:not([hidden])')) return true;
    // 853: keep open Tell Cooking confirm/done cards intact when a background Google Assistant row arrives
    if (curTab === 'say' && (say.res || say.done || document.getElementById('ck-say-card') || document.getElementById('ck-say-done'))) return true;
    var els = view.querySelectorAll('input:not([type="file"]):not([type="checkbox"]):not([type="radio"]), textarea');
    for (var i = 0; i < els.length; i++) {
      if (els[i].id === 'ck-chat-in' && els[i].value === chatDraft) continue;
      if (els[i].value !== els[i].defaultValue) return true;
    }
    return false;
  }
  // render() keeping the chat box's focus and caret (its text comes back from chatDraft)
  function chatRender(scroll) {
    var a = document.activeElement, inChat = !!(a && a.id === 'ck-chat-in'), s0 = 0, s1 = 0;
    if (inChat) { try { s0 = a.selectionStart; s1 = a.selectionEnd; } catch (e) {} }
    render();
    if (scroll && curTab === 'chat') scrollChat();
    if (inChat && curTab === 'chat') {
      var nc = document.getElementById('ck-chat-in');
      if (nc && nc.focus) try { nc.focus({ preventScroll: true }); nc.setSelectionRange(s0, s1); } catch (e) {}
    }
  }
  function syncCookBgUi() {
    if (!onCook()) return;
    var qLen = function (k) { return WL.pc && WL.pc.queued ? WL.pc.queued(k).length : 0; };
    var pb = document.getElementById('ck-ai-plan');
    if (pb && !planBusy) {
      if (!qLen('cook-plan')) pb.disabled = false;
      pb.textContent = 'Quick plan from Claude';
    }
    var sb = document.getElementById('ck-price');
    if (sb && !shopBusy) {
      var CS = window.CookShop;
      sb.disabled = !!qLen('cook-shop');
      sb.textContent = (CS && CS.get(S).last) ? 'Check prices again' : 'Check prices at my stores';
    }
    var pl = document.getElementById('ck-photo-lbl');
    if (pl && !photoBusy) pl.textContent = '📷 Take or pick a photo';
    if (!nutriBusyId) {
      var nbs = view.querySelectorAll('[data-log-ai]');
      for (var i = 0; i < nbs.length; i++) {
        nbs[i].disabled = false;
        nbs[i].textContent = 'Estimate with AI';
      }
    }
    var w = P.get(S).waiting;
    var cw = document.getElementById('ck-chat-wait');
    if (!w) {
      if (cw && cw.parentNode) cw.parentNode.removeChild(cw);
    } else if (cw && w.id !== 'pc' && (!cw.querySelector('#ck-chat-check') || (cw.querySelector('[data-cloud-cancel]') && cw.querySelector('[data-cloud-cancel]').getAttribute('data-cloud-cancel') !== w.id))) {
      var msg = w.pcOld
        ? 'Your PC link is an older version — run Set up PC link.bat on the PC to update it. This will be answered by the next cloud run.'
        : 'PC isn’t answering — queued for the cloud (usually answers within the hour).';
      var cancelBtn = (WL.pc && WL.pc.cancelHtml) ? WL.pc.cancelHtml(w.id, 'this question') : '';
      cw.innerHTML = '<span class="meta">' + msg + '</span> ' +
        '<button type="button" class="btn ghost" id="ck-chat-check">Check now</button>' +
        (cancelBtn ? ' ' + cancelBtn : '');
      wireChatCheck(cw);
    }
    var cs = document.getElementById('ck-chat-send');
    if (cs) cs.disabled = !askable() || !!(w && w.id === 'pc' && chatBusy); // 849: as 848's render: a stale 'pc' wait never locks Send
  }
  function wireChatCheck(root) {
    var ck = (root || view || document).querySelector('#ck-chat-check');
    if (ck) ck.onclick = function () {
      ck.disabled = true;
      var jobs = [WL.pc && WL.pc.pcAnswers ? WL.pc.pcAnswers(true) : Promise.resolve(0)];
      if (WL.driveSync && WL.driveSync.status().configured) jobs.push(WL.driveSync.sync().catch(function () {}));
      Promise.all(jobs).then(function () { if (WL.pc && WL.pc.deliver) WL.pc.deliver(); if (P.get(S).waiting && onCook() && curTab === 'chat') { if (!cookTyping()) render(); else ck.disabled = false; WL.toast('No reply yet'); } });
    };
  }
  function redrawCookBg(tabs, errMsg) {
    if (!onCook()) return;
    var okTab = !tabs || (Array.isArray(tabs) ? tabs.indexOf(curTab) >= 0 : curTab === tabs);
    if (!okTab || cookTyping()) {
      syncCookBgUi();
      if (errMsg) WL.toast(errMsg);
      return;
    }
    chatRender(curTab === 'chat');
  }
  function chatDone(ans, askedAt) {
    var r = P.applyChat(S, ans, realNow(), askedAt);
    if (!r.ok) { P.addMessage(S, 'claude', 'Sorry, my reply came out garbled. Could you say that again?', realNow(), { err: true }); chatResult = ''; }
    else chatResult = r.planned ? 'Updated the week’s meals' + (r.marked ? ' and ' + r.marked + ' change' + (r.marked === 1 ? '' : 's') : '') + '.'
      : r.marked ? 'Marked ' + r.marked + ' meal' + (r.marked === 1 ? '' : 's') + ' on the week.' : r.people ? 'Updated who’s eating.' : '';
    if (r.ok && P.dropChatImages) P.dropChatImages(S, askedAt); // 899: Claude has seen the photo; its preview stays
    return r;
  }
  function askChat() {
    var pl = P.get(S), d = realNow();
    if (chatBusy || !WL.pc) return;
    // one waiting at a time: a new message replaces a queued one (the new one carries the whole chat)
    if (pl.waiting && pl.waiting.id !== 'pc' && WL.pc.cancel) WL.pc.cancel(pl.waiting.id, true);
    var input = P.chatInput(S, d, { childAge: childAgeText(), workout: workoutInfo(d) || {} });
    var at = d.toISOString();
    pl.waiting = { id: 'pc', at: at, text: '' }; chatBusy = true; chatWait = 0; chatResult = ''; save(); if (onCook()) render();
    WL.pc.ask('cook-chat', input, function (secs) {
      chatWait = secs; var w = $('#ck-chat-wait', view); if (w && curTab === 'chat') w.textContent = 'Claude is thinking (' + secs + ' s)… usually under a minute.';
    }, { at: at }).then(function (ans) {
      chatBusy = false; P.get(S).waiting = null; chatDone(ans, at);
      if (onCook() && curTab === 'chat' && !cookTyping()) {
        save(); chatRender(true);
      } else {
        P.get(S).unread = true; save(); syncCookBgUi(); WL.toast('Claude answered in Cooking › Chat');
      }
    }, function (e) {
      chatBusy = false;
      var msg = '';
      if (e && e.queued) P.get(S).waiting = { id: e.queued.id, at: at, text: e.stale || '' }; // 562: why it went to the cloud
      else { msg = (e && e.message) || 'Could not reach Claude.'; P.get(S).waiting = null; P.addMessage(S, 'claude', msg, realNow(), { err: true }); if (!(onCook() && curTab === 'chat')) P.get(S).unread = true; }
      save(); redrawCookBg('chat', msg);
    });
  }
  function sendChat(text) {
    text = String(text || '').trim();
    var pic = chatPic;
    if ((!text && !pic) || chatPicBusy || P.get(S).waiting && chatBusy) return;
    // 899: a photo goes with this message (a photo on its own is fine too)
    P.addMessage(S, 'me', text || '📷 Photo', realNow(), pic ? { photo: pic.thumb || true, img: pic.img } : null);
    chatDraft = ''; chatPic = null; save();
    askChat();
    if (curTab === 'chat') scrollChat();
  }
  function scrollChat() {
    var f = $('#ck-chat-form', view); if (f && f.scrollIntoView) try { f.scrollIntoView({ block: 'end' }); } catch (e) {}
  }
  function queuedChatText() {
    return WL.pc && WL.pc.queuedText ? WL.pc.queuedText().replace(/within about 5 hours/, 'usually within the hour, 7 am–10 pm') : '';
  }

  // Handle cloud answers arriving later via Drive sync
  if (WL.pc && WL.pc.onCloudAnswer) {
    WL.pc.onCloudAnswer('cook-chat', function (e, ans, meta, info) {
      var pl = P.get(S), errToast = '';
      if (pl.waiting && info && pl.waiting.id === info.id) pl.waiting = null;
      // 891: a reply nobody queued (the weekly message, or a cloud run answering a message whose PC reply never came
      // back) answers the chat so far: a stale PC wait ("didn't get a reply") goes; one still in flight stays
      else if (!e && pl.waiting && pl.waiting.id === 'pc' && !chatBusy) pl.waiting = null;
      if (e) { errToast = 'The cloud couldn’t answer: ' + e; P.addMessage(S, 'claude', errToast, realNow(), { err: true }); }
      else { chatDone(ans, (meta && meta.at) || (info && info.at)); WL.toast('Claude answered in Cooking › Chat'); }
      if (!(onCook() && curTab === 'chat' && !cookTyping())) pl.unread = true;
      save(); redrawCookBg('chat', errToast);
    });
    if (WL.pc.onCancel) WL.pc.onCancel(function (task, id) {
      var pl = P.get(S);
      if (task === 'cook-chat' && pl.waiting && pl.waiting.id === id) {
        pl.waiting = null; save();
        if (onCook() && curTab === 'chat') {
          if (!cookTyping()) render();
          else { var w = $('#ck-chat-wait', view); if (w && w.parentNode) w.parentNode.removeChild(w); }
        }
      }
    });
    // 847: rows his Google assistant adds to the answers sheet (nobody asked from the phone): held for him to check
    Object.keys(VO() ? VO().ASSIST_KINDS : { 'food-log': 1, 'pantry-add': 1 }).forEach(function (kind) {
      WL.pc.onCloudAnswer(kind, function (e, ans, meta, info) {
        if (e || !VO() || !VO().assistAdd(S, kind, ans, info && info.id, realNow())) return;
        save(); WL.toast('From your Google assistant: check it in Tell Cooking');
        redrawCookBg('say', '');
      });
    });
    WL.pc.onCloudAnswer('cook-plan', function (e, ans, meta, info) {
      var errToast = '';
      if (!e && K.applyAiPlan(S, ans, realNow(), info && info.at)) { planErr = ''; save(); WL.toast('Your cloud meal plan arrived'); }
      else if (e) { planErr = e; errToast = e; }
      else { planErr = 'That cloud meal plan was for another week or incomplete. Ask again for this week’s plan.'; errToast = planErr; }
      redrawCookBg(['', 'week', 'pantry'], errToast);
    });
    WL.pc.onCloudAnswer('cook-shop', function (e, ans, meta, info) {
      var CS = window.CookShop; if (!CS) return;
      var key = meta && typeof meta.listKey === 'string' ? meta.listKey : undefined;
      var errToast = '';
      if (e) { shopErr = e; errToast = e; }
      else if (CS.applyAnswer(S, ans, realNow(), key)) { shopErr = ''; save(); WL.toast('Store prices arrived (Cooking › Fridge)'); }
      else { shopErr = 'The cloud answer had no prices in it.'; errToast = shopErr; }
      redrawCookBg('pantry', errToast);
    });
    WL.pc.onCloudAnswer('cook-photo', function (e, ans) {
      var found = !e && ans && K.cleanPhotoItems(ans.items), errToast = '';
      if (found && found.length) {
        photoErr = '';
        S.lastPhoto = { at: new Date().toISOString(), summary: typeof ans.summary === 'string' ? ans.summary.trim().slice(0, 300) : '', items: found };
        save(); WL.toast('Photo inventory result arrived');
      } else if (!e) {
        photoErr = noFoodMessage(ans); errToast = photoErr;
      } else if (e) { photoErr = e; errToast = e; }
      redrawCookBg('pantry', errToast);
    });
    WL.pc.onCloudAnswer('cook-nutri', function (e, ans, meta) {
      var errToast = '';
      if (!e) {
        // the meal it was asked for, never simply the newest one (requests queued before meta named it: the one
        // asked about in this session, if any)
        var tid = meta ? (meta.input && meta.input.logId) || meta.logId || '' : pendingNutriId;
        var has = tid && (S.logs || []).some(function (l) { return l && l.id === tid; });
        var note = ans && typeof ans.breakdown === 'string' ? ans.breakdown : '';
        if (!has) { nutriErr = 'A nutrition estimate arrived, but the meal it was for isn’t in your food log any more.'; errToast = nutriErr; }
        else if (K.updateLogNutri(S, tid, ans, { exact: true, note: note, source: 'ai' })) {
          nutriErr = ''; save(); WL.toast('Your AI nutrition estimate arrived');
        } else { nutriErr = 'That cloud nutrition reply was incomplete. Try again.'; errToast = nutriErr; }
      } else { nutriErr = e; errToast = e; }
      redrawCookBg('log', errToast);
    });
  }

  /* The last sick-day soup swap, for 10 minutes: one tap puts the planned dinner back (kept in memory only). */
  var lastSwap = null;
  function undoNow() {
    if (!lastSwap || Date.now() - lastSwap.at > 10 * 60 * 1000) { lastSwap = null; return null; }
    // only while the dinner is still the soup, still planned (once it's made, or changed another way, Undo goes:
    // putting the old dinner back would drop a "made" mark whose fridge items were already used)
    var day = S.plan && S.plan.days && S.plan.days[lastSwap.date], cur = day && day.dinner;
    if (!cur || cur.recipeId !== lastSwap.to || cur.status !== 'planned') { lastSwap = null; return null; }
    return lastSwap;
  }
  function sickSwap(date, recipeId, d) {
    var day = S.plan && S.plan.days && S.plan.days[date], prev = day && day.dinner ? JSON.parse(JSON.stringify(day.dinner)) : null;
    var s = K.swapSlot(S, date, 'dinner', recipeId, d);
    if (!s) return null;
    lastSwap = prev && prev.recipeId !== s.recipeId ? { date: date, prev: prev, to: s.recipeId, title: s.title, prevTitle: prev.title || 'the planned dinner', at: Date.now() } : null;
    return s;
  }
  function sickUndo() {
    var u = undoNow(); lastSwap = null;
    if (!u || !K.restoreSlot(S, u.date, 'dinner', u.prev, u.to)) return null;
    return u;
  }
  function viewCtx() {
    var rn = realNow();
    return {
      state: S, realNow: rn, logNow: now(), logDateOverride: logDateOverride,
      childLabel: childLabel, pers: pers, sick: isSick(), undo: undoNow(),
      wk: curTab === '' ? workoutInfo(rn) : null,
      askable: askable, queuedFor: queuedFor, pantryCat: pantryCat,
      targetWho: targetWho, targetRange: targetRange,
      planBusy: planBusy, planErr: planErr, photoBusy: photoBusy, photoErr: photoErr,
      nutriBusyId: nutriBusyId, nutriErr: nutriErr,
      peopleOpen: peopleOpen, chatBusy: chatBusy, chatWait: chatWait, chatDraft: chatDraft, chatResult: chatResult,
      chatPic: chatPic, chatPicBusy: chatPicBusy,
      queuedChatText: queuedChatText(),
      shop: { busy: shopBusy, err: shopErr, editing: shopEditing, now: rn, queued: queuedFor('cook-shop'),
        queuedText: WL.pc && WL.pc.queuedText ? WL.pc.queuedText() : '', cancelHtml: WL.pc && WL.pc.cancelHtml }
    };
  }

  /* ---- Closable Quick-Add Food Picker modal (for Me or {child}) ---- */
  function closeFoodModal(noFocus) {
    var m = document.getElementById('ck-food-modal');
    if (m) m.remove();
    if (foodKeyFn) { document.removeEventListener('keydown', foodKeyFn); foodKeyFn = null; }
    var tr = foodTrigger; foodTrigger = null;
    if (!noFocus && tr && tr.isConnected && tr.focus) try { tr.focus(); } catch (e) {}
  }
  function openFoodModal(who, opts) {
    opts = opts || {};
    closeFoodModal(true);
    var CN = K.nutri; if (!CN) return;
    foodTrigger = opts.trigger || null;
    var picked = [], activeCat = 'all', query = '';
    var modal = document.createElement('div');
    modal.id = 'ck-food-modal';
    modal.className = 'wl-modal ui';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'ck-food-h');
    var esc = WL.esc, whoName = who === 'child' ? childLabel() : 'Me';

    function pickedTotals() {
      var tot = CN.zeroNutri();
      var scale = who === 'child' ? CN.CHILD_PORTION_BASE : 1;
      picked.forEach(function (p) { CN.addNutri(tot, p.food.nutri, p.qty * scale); });
      return CN.roundNutri(tot);
    }
    function pickedLabel() {
      return picked.map(function (p) { return (p.qty > 1 ? p.qty + '× ' : '') + p.food.name; }).join(', ');
    }
    function renderBody() {
      var hits = CN.searchFoods(query, activeCat, S.customFoods).slice(0, 30);
      var tot = pickedTotals();
      var cats = [['all', 'All']].concat(S.customFoods && S.customFoods.length ? [['custom', 'My foods']] : []).concat(CN.FOOD_CATS);
      var h = '<div class="row" style="margin-bottom:4px"><h3 class="grow" id="ck-food-h" style="margin:0">Pick foods for ' + esc(whoName) + '</h3>' +
        '<button class="link" id="ck-food-x" type="button" aria-label="Close">\u2715</button></div>' +
        '<label class="sr" for="ck-food-q">Search foods</label>' +
        '<input type="search" id="ck-food-q" placeholder="Search foods (e.g. egg, banana, tinola, rice)..." value="' + esc(query) + '" autocomplete="off">' +
        '<div class="chips" id="ck-food-cats" style="margin:8px 0">' + cats.map(function (c) {
          return '<button class="chip" type="button" data-fcat="' + esc(c[0]) + '" aria-pressed="' + (activeCat === c[0]) + '">' + esc(c[1]) + '</button>';
        }).join('') + '</div>';
      if (picked.length) {
        h += '<div class="card" id="ck-food-picked" style="margin:6px 0 8px;padding:10px 12px">' +
          '<div class="meta"><b>Selected:</b> ' + esc(pickedLabel()) + '</div>' +
          '<div class="meta" style="margin-top:2px">~' + tot.kcal + ' kcal · ' + tot.pro + ' g protein · ' + tot.carb + ' g carbs · ' + tot.fat + ' g fat' +
          (who === 'child' ? ' (offered; scaled by what she eats)' : '') + '</div>' +
          '<div class="row" style="margin-top:6px"><button class="primary" type="button" id="ck-food-log">Log now</button>' +
          '<button type="button" id="ck-food-fill">Add to box</button>' +
          '<button class="link" type="button" id="ck-food-clear">Clear</button></div></div>';
      }
      h += '<div id="ck-food-results">' + (hits.length ? hits.map(function (f) {
        var mult = who === 'child' ? CN.CHILD_PORTION_BASE : 1;
        var k = Math.round(f.nutri.kcal * mult), pr = Math.round(f.nutri.pro * mult);
        var delBtn = f.cat === 'custom'
          ? '<button class="link" type="button" data-fdel="' + esc(f.id.slice(7)) + '" aria-label="Remove ' + esc(f.name) + '">Remove</button>'
          : '';
        return '<div class="ck-food-row"><div class="grow"><b>' + esc(f.name) + '</b><div class="meta">' + esc(f.serving) + ' · ~' + k + ' kcal · ' + pr + ' g pro</div></div>' +
          delBtn + '<button class="chip" type="button" data-fadd="' + esc(f.id) + '">+ Add</button></div>';
      }).join('') : '<p class="meta">No matching foods — save your own below.</p>') + '</div>';

      h += '<details id="ck-cf-add" style="margin-top:8px"><summary class="meta">+ Save a custom food (1-tap forever)</summary>' +
        '<label for="ck-cf-name">Food name</label><input type="text" id="ck-cf-name" placeholder="e.g. Mama’s chicken sopas">' +
        '<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:6px"><input type="text" id="ck-cf-serv" style="flex:2 1 120px;min-width:0;width:auto;box-sizing:border-box" placeholder="Serving (e.g. 1 bowl)" aria-label="Serving size">' +
        '<input type="number" id="ck-cf-kcal" style="flex:1 1 78px;min-width:0;width:auto;box-sizing:border-box" min="0" placeholder="kcal" aria-label="Calories"></div>' +
        '<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:6px">' +
        '<input type="number" id="ck-cf-pro" style="flex:1 1 72px;min-width:0;width:auto;box-sizing:border-box" min="0" placeholder="Pro g" aria-label="Protein grams">' +
        '<input type="number" id="ck-cf-carb" style="flex:1 1 72px;min-width:0;width:auto;box-sizing:border-box" min="0" placeholder="Carb g" aria-label="Carbs grams">' +
        '<input type="number" id="ck-cf-fat" style="flex:1 1 72px;min-width:0;width:auto;box-sizing:border-box" min="0" placeholder="Fat g" aria-label="Fat grams"></div>' +
        '<div class="row" style="margin-top:8px"><button class="primary" type="button" id="ck-cf-save">Save food</button></div></details>' +
        '<div class="row" style="margin-top:10px"><button id="ck-food-close" type="button">Close</button></div>';
      return h;
    }

    function wireModal() {
      var box = $('#ck-food-sheet', modal); if (!box) return;
      // redraw the box and keep focus on the control he used (or the search box when it went away)
      function redraw(fallback) { var k = WL.focusKey(document.activeElement); box.innerHTML = renderBody(); wireModal(); WL.refocus(box, k, fallback || '#ck-food-q'); }
      var x = $('#ck-food-x', box); if (x) x.onclick = function () { closeFoodModal(); };
      var cl = $('#ck-food-close', box); if (cl) cl.onclick = function () { closeFoodModal(); };
      var q = $('#ck-food-q', box);
      if (q) q.oninput = function () {
        query = q.value;
        var pos = q.selectionStart;
        box.innerHTML = renderBody();
        wireModal();
        var q2 = $('#ck-food-q', box);
        if (q2) { q2.focus(); try { q2.setSelectionRange(pos, pos); } catch (e) {} }
      };
      $$('[data-fcat]', box).forEach(function (b) {
        b.onclick = function () { activeCat = b.dataset.fcat; redraw(); };
      });
      $$('[data-fadd]', box).forEach(function (b) {
        b.onclick = function () {
          var id = b.dataset.fadd;
          var all = CN.searchFoods('', 'all', S.customFoods);
          var f = all.filter(function (x) { return x.id === id; })[0];
          if (!f) return;
          var ex = picked.filter(function (p) { return p.food.id === id; })[0];
          if (ex) ex.qty++; else picked.push({ food: f, qty: 1 });
          redraw();
        };
      });
      $$('[data-fdel]', box).forEach(function (b) {
        b.onclick = function () {
          var cid = b.dataset.fdel;
          if (!K.removeCustomFood(S, cid)) return;
          save();
          picked = picked.filter(function (p) { return p.food.id !== 'custom:' + cid; });
          if (activeCat === 'custom' && !(S.customFoods && S.customFoods.length)) activeCat = 'all';
          redraw();
          WL.toast('Removed custom food');
        };
      });
      var clr = $('#ck-food-clear', box);
      if (clr) clr.onclick = function () { picked = []; redraw(); };
      var fillBtn = $('#ck-food-fill', box);
      if (fillBtn) fillBtn.onclick = function () {
        var txt = pickedLabel();
        if (opts.onFill) opts.onFill(txt, pickedTotals());
        closeFoodModal();
      };
      var logBtn = $('#ck-food-log', box);
      if (logBtn) logBtn.onclick = function () {
        var txt = pickedLabel(), tot = pickedTotals();
        if (opts.onLog) opts.onLog(txt, tot);
        closeFoodModal(true);
      };
      var cfSave = $('#ck-cf-save', box);
      if (cfSave) cfSave.onclick = function () {
        var nm = $('#ck-cf-name', box), kc = $('#ck-cf-kcal', box);
        var rec = K.addCustomFood(S, {
          name: nm ? nm.value : '',
          serving: ($('#ck-cf-serv', box) && $('#ck-cf-serv', box).value) || '1 serving',
          kcal: kc ? +kc.value : 0,
          pro: +($('#ck-cf-pro', box) && $('#ck-cf-pro', box).value || 0),
          carb: +($('#ck-cf-carb', box) && $('#ck-cf-carb', box).value || 0),
          fat: +($('#ck-cf-fat', box) && $('#ck-cf-fat', box).value || 0)
        });
        if (!rec) { if (nm) nm.focus(); WL.toast('Enter a food name and calories'); return; }
        save();
        picked.push({ food: { id: 'custom:' + rec.id, name: rec.name, serving: rec.serving, nutri: rec.nutri }, qty: 1 });
        activeCat = 'custom'; query = '';
        redraw('#ck-food-log');
        WL.toast('Saved ' + rec.name);
      };
    }

    modal.innerHTML = '<div class="card wl-modal-box" id="ck-food-sheet">' + renderBody() + '</div>';
    document.body.appendChild(modal);
    WL.trapTab(modal);
    modal.onclick = function (e) { if (e.target === modal) closeFoodModal(); };
    wireModal();
    foodKeyFn = function (ev) {
      if (!modal.isConnected) { closeFoodModal(true); return; }
      if (ev.key === 'Escape') { ev.preventDefault(); closeFoodModal(); }
    };
    document.addEventListener('keydown', foodKeyFn);
    var q0 = $('#ck-food-q', modal);
    if (q0) try { q0.focus(); } catch (e) {}
  }

  /* ---- 744: Tell Cooking (#cook/say): one sentence, said or typed, into the food log or the fridge ---- */
  function VO() { return window.CookVoice; }
  function micOk() { return !!(window.FCAndroid && typeof FCAndroid.listen === 'function'); }
  function sayCtx() {
    return { text: say.text, res: say.res, done: say.done, mic: micOk(), listening: say.listening, error: say.error,
      childLabel: childLabel, today: K.iso(sayNow()), recent: S.sayRecent || [], assist: S.assist || [] };
  }
  function sayNow() { return WL.logNow ? WL.logNow() : new Date(); }
  function sayParse(text) {
    say.text = String(text || '').slice(0, 400); say.error = ''; say.assistId = null;
    if (!say.text.trim()) { say.res = null; say.error = 'Say or type one sentence first.'; return; }
    say.res = VO().parse(say.text, { now: sayNow(), people: P.get(S).people, childName: childName(), cooked: P.cookedList ? P.cookedList(S, realNow()) : [],
      planned: sayPlanned(K.iso(sayNow())), made: sayMade(sayNow()),
      plan: S.plan && S.plan.days || {}, // 769
      pantry: (S.pantry || []).filter(function (x) { return x && x.name && x.status !== 'out'; }).map(function (x) { return x.name; }), // 829
      frozen: (S.pantry || []).filter(function (x) { return P.isCookedFrozen && P.isCookedFrozen(x) && x.status !== 'out'; }).map(function (x) { return x.name.replace(/ \(cooked\)$/, ''); }) });
  }
  // 759: lunches and dinners made today or yesterday, for "we have 2 servings of adobo left"
  function sayMade(d) {
    var out = [], days = S.plan && S.plan.days || {};
    [K.iso(d), K.iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1))].forEach(function (date) {
      ['dinner', 'lunch'].forEach(function (m) { var x = days[date] && days[date][m]; if (x && x.status === 'made' && x.title) out.push({ date: date, meal: m, title: x.title }); });
    });
    return out;
  }
  // 748: today's meals still only planned, for "we had the tinola" -> Mark dinner made
  function sayPlanned(date) {
    var day = S.plan && S.plan.days && S.plan.days[date];
    return day ? ['breakfast', 'lunch', 'dinner'].map(function (m) { var x = day[m]; return x && x.status === 'planned' && x.title ? { meal: m, title: x.title } : null; }).filter(Boolean) : [];
  }
  function sayArrive(how) {
    say.done = null; say.error = ''; say.listening = false;
    if (how === 'heard') {
      // from "Hey Google, tell Wellness ..." / the share sheet: Android keeps the sentence until the page takes it once
      var t = ''; try { t = window.FCAndroid && FCAndroid.takeHeard ? String(FCAndroid.takeHeard() || '') : ''; } catch (e) {}
      if (t) sayParse(t);
    } else if (how === 'listen') {
      say.text = ''; say.res = null;
      if (micOk()) setTimeout(sayListen, 0);
    } else if (!say.res) say.text = say.text || '';
  }
  function sayListen() {
    if (!micOk() || say.listening) return;
    say.listening = true; say.error = '';
    if (onCook() && curTab === 'say') render();
    try { FCAndroid.listen('Say what you ate or what you have'); } catch (e) { say.listening = false; say.error = 'The microphone didn’t start: type it instead.'; if (onCook() && curTab === 'say') render(); }
  }
  // Android: the speech result (text, or '' with why)
  window.FCHeard = function (text, err) {
    say.listening = false;
    if (text) sayParse(text);
    else say.error = err === 'unavailable' ? 'Speech isn’t available on this phone: type it instead.' : err === 'cancel' ? '' : 'I didn’t catch that. Tap Speak to try again, or type it.';
    if (onCook() && curTab === 'say') { render(); var f = $('#ck-say-add', view) || $('#ck-say-chat', view) || $('#ck-say-text', view); if (f) try { f.focus(); } catch (e) {} }
  };
  // Android (744): "Tell Wellness" / the tile / Share while the app is open. On that same screen already, the hash
  // wouldn't change, so it is handled in place.
  window.FCSayOpen = function (how) {
    how = how === 'heard' ? 'heard' : 'listen';
    var target = '#cook/say/' + how;
    if (location.hash !== target || !view || curTab !== 'say') { location.hash = target; return; }
    sayArrive(how); render();
  };
  function wireSay() {
    var form = $('#ck-say-form', view), ta = $('#ck-say-text', view);
    if (ta) ta.oninput = function () { say.text = ta.value; };
    if (form) form.onsubmit = function (ev) {
      ev.preventDefault(); say.done = null; sayParse(ta.value); render();
      var f = $('#ck-say-card', view) ? ($('#ck-say-add', view) || $('#ck-say-chat', view)) : $('#ck-say-text', view); if (f) try { f.focus(); } catch (e) {}
    };
    var mic = $('#ck-say-mic', view); if (mic) mic.onclick = sayListen;
    var add = $('#ck-say-add', view);
    if (add) add.onclick = function () {
      var res = VO().readCard(say.res, view), d = realNow();
      var lines = VO().describe(res, { me: 'you', child: childLabel() });
      var done = VO().apply(S, res, d); // 769: done.plans (a planned meal) counts as something added
      if (done.bought.length) lines.push('Shopping list: ' + done.bought.map(function (b) { return b.name; }).join(', ') + ' ticked off as bought');
      // 803: anything apply() recorded counts (a new cooked-food entry alone used to say "Nothing to add" and not save)
      if (!VO().added(done)) { WL.toast('Nothing to add: tick who ate it or name the food'); return; }
      save();
      // 763: the Food log button opens the day the lines went in ("yesterday")
      var ateDay = (res.actions.filter(function (a) { return a.kind === 'ate' && a.who.length; })[0] || {}).date;
      var recentAt = VO().addRecent(S, res.text || say.text, lines, d); save(); // 764
      if (say.assistId) { VO().assistDrop(S, say.assistId); say.assistId = null; save(); } // 847: checked and added
      say.done = { undo: done, lines: lines, date: ateDay || null, recentAt: recentAt }; say.res = null; say.text = '';
      if (WL.refreshToday) WL.refreshToday();
      render(); WL.toast('Added'); var u = $('#ck-say-undo', view); if (u) try { u.focus(); } catch (e) {}
    };
    var cancel = $('#ck-say-cancel', view); if (cancel) cancel.onclick = function () { say.res = null; say.assistId = null; render(); var t = $('#ck-say-text', view); if (t) try { t.focus(); } catch (e) {} };
    var undo = $('#ck-say-undo', view);
    if (undo) undo.onclick = function () {
      if (say.done && say.done.recentAt) VO().dropRecent(S, say.done.recentAt); // 764
      var ok = say.done && VO().undo(S, say.done.undo); say.done = null;
      if (ok) { save(); if (WL.refreshToday) WL.refreshToday(); }
      render(); WL.toast(ok ? 'Undone' : 'Nothing to undo'); var t = $('#ck-say-text', view); if (t) try { t.focus(); } catch (e) {}
    };
    // 847: something his Google assistant logged: check it like a sentence (its day kept), or drop it
    $$('[data-assist-check]', view).forEach(function (b) {
      b.onclick = function () {
        var x = (S.assist || []).filter(function (y) { return y.id === b.dataset.assistCheck; })[0];
        if (!x) return;
        say.done = null; sayParse(VO().assistSentence(x)); say.assistId = x.id;
        if (say.res) say.res.actions.forEach(function (a) { if (a.kind === 'ate') a.date = x.date; });
        render();
        var f = $('#ck-say-card', view) ? ($('#ck-say-add', view) || $('#ck-say-chat', view)) : $('#ck-say-text', view); if (f) try { f.focus(); } catch (e) {}
      };
    });
    $$('[data-assist-drop]', view).forEach(function (b) {
      b.onclick = function () {
        VO().assistDrop(S, b.dataset.assistDrop); save(); render(); WL.toast('Left out');
        var t = $('[data-assist-check]', view) || $('#ck-say-text', view); if (t) try { t.focus(); } catch (e) {}
      };
    });
    // 764: say a recent sentence again: it fills the box and is checked (nothing is saved before Add)
    $$('[data-say-again]', view).forEach(function (b) {
      b.onclick = function () {
        var x = (S.sayRecent || [])[+b.dataset.sayAgain];
        if (!x) return;
        say.done = null; sayParse(x.text); render();
        var f = $('#ck-say-card', view) ? ($('#ck-say-add', view) || $('#ck-say-chat', view)) : $('#ck-say-text', view); if (f) try { f.focus(); } catch (e) {}
      };
    });
    var chat = $('#ck-say-chat', view);
    if (chat) chat.onclick = function () {
      // the part it couldn't place (or the whole sentence) goes to the Cooking chat as he said it
      var msg = say.res && say.res.actions.length ? say.res.unplaced.join('. ') : say.text;
      if (!String(msg || '').trim()) return;
      if (say.res && say.res.actions.length) say.res.unplaced = []; else { say.res = null; say.text = ''; }
      location.hash = '#cook/chat'; sendChat(msg);
    };
  }

  function render() {
    if (!view) return;
    var ctx = viewCtx();
    if (curTab === '' || curTab === 'week' || curTab === 'chat') { K.ensureWeekPlan(S, ctx.realNow); save(); }
    else if (curTab === 'log') K.ensureWeekPlan(S, ctx.realNow);
    if (curTab === 'say') { view.innerHTML = VO().sayHtml(sayCtx()); wireSay(); return; }
    view.innerHTML = curTab === 'week' ? PV.weekHtml(S, ctx)
      : curTab === 'chat' ? PV.chatHtml(S, ctx)
      : curTab === 'log' ? V.logHtml(S, ctx)
      : curTab === 'pantry' ? V.pantryHtml(S, ctx)
      : V.todayHtml(S, ctx);
    wire();
  }

  function wire() {
    var d = curTab === 'log' ? now() : realNow(), tIso = K.iso(d);
    $$('[data-tl-say]', view).forEach(function (b) { b.onclick = function () { WL.speech.speak(b.dataset.tlSay, null, { lang: 'fil-PH', rate: 0.8 }); }; });
    $$('[data-ck-tl-add]', view).forEach(function (b) { b.onclick = function () {
      var r = K.recipeById(S, b.dataset.ckTlAdd), st = V.tlState(); if (!r || !st) return;
      var n = TagalogCore.addWords(st, r.words, 'cook/' + r.id, realNow());
      try { localStorage.setItem('wl.tagalog.v1', JSON.stringify(st)); } catch (e) { return; }
      if (WL.modules && WL.modules.tagalog && WL.modules.tagalog.reload) WL.modules.tagalog.reload();
      render(); WL.toast(n ? n + ' word' + (n === 1 ? '' : 's') + ' added to Tagalog review (from tomorrow)' : 'Already in your review');
    }; });
    // 684: cook smaller (¾ size) or back to full size (Week page; 849: also the chat, after he says meals leave too much)
    $$('[data-ck-smaller]', view).forEach(function (b) {
      b.onclick = function () {
        var on = b.dataset.ckSmaller === '1', box = b.parentElement && b.parentElement.closest('[id]'), want = '[data-ck-smaller="' + (on ? '0' : '1') + '"]';
        K.setPrefs(S, { smaller: on }); save();
        var openSlots = $$('[data-wk-slot]', view).filter(function (el) { var det = el.querySelector('details'); return det && det.open; }).map(function (el) { return el.dataset.wkSlot; });
        render();
        openSlots.forEach(function (key) { var det = $('[data-wk-slot="' + key + '"] details', view); if (det) det.open = true; });
        var f = (box && box.id && $('#' + box.id + ' ' + want, view)) || $(want, view) || $('#ck-regen', view);
        if (f) try { f.focus(); } catch (e) {}
        WL.toast(on ? 'Cooking ¾ size: recipes and the shopping list are smaller' : 'Back to full-size meals');
      };
    });
    // 840: one dish at 3/4 (the fridge card's "Cook it smaller", or Full size again there / on the Week page)
    $$('[data-ck-dish-smaller]', view).forEach(function (b) {
      b.onclick = function () {
        var on = b.dataset.ckDishSmaller === '1', title = b.dataset.ckDish || '';
        if (!P.setDishSmaller(S, title, on)) return;
        save();
        var openSlots = $$('[data-wk-slot]', view).filter(function (el) { var det = el.querySelector('details'); return det && det.open; }).map(function (el) { return el.dataset.wkSlot; });
        render();
        openSlots.forEach(function (key) { var det = $('[data-wk-slot="' + key + '"] details', view); if (det) det.open = true; });
        var f = $('#ck-waste-dish [data-ck-dish-smaller]', view) || $('#ck-cooked', view) || $('h1', view);
        if (f) { if (!/^(BUTTON|A)$/.test(f.tagName)) f.setAttribute('tabindex', '-1'); try { f.focus(); } catch (e) {} }
        WL.toast(on ? title + ': cooked at ¾ size from now on (recipe and shopping list)' : title + ': back to full size');
      };
    });
    if (curTab === '') {
      $$('[data-use-recipe]', view).forEach(function (b) {
        b.onclick = function () {
          K.swapSlot(S, tIso, b.dataset.useMeal, b.dataset.useRecipe, d);
          save(); render(); WL.toast('Added to today’s plan');
        };
      });
      $$('[data-sick-soup]', view).forEach(function (b) {
        b.onclick = function () {
          var p = b.dataset.sickSoup.split('|');
          var s = sickSwap(p[0], p[1], d);
          if (!s) return;
          save(); render(); WL.toast('Swapped dinner to ' + s.title);
        };
      });
      $$('[data-sick-undo]', view).forEach(function (b) {
        b.onclick = function () { var u = sickUndo(); save(); render(); WL.toast(u ? 'Back to ' + u.prevTitle : 'Too late to undo: change dinner below'); };
      });
      $$('[data-ck-made]', view).forEach(function (b) {
        b.onclick = function () {
          var meal = b.dataset.ckMade;
          var slot = S.plan && S.plan.days && S.plan.days[tIso] && S.plan.days[tIso][meal];
          K.markSlot(S, tIso, meal, 'made', undefined, d);
          var ded = slot && slot.recipeId && !slot.leftover ? K.deductRecipe(S, slot.recipeId, d) : { updated: [] };
          var tz = S.plan.days[tIso][meal] && S.plan.days[tIso][meal].thawed; // 791
          save(); render();
          if (tz) { WL.toast('Made it ✓ ' + tz.title + ' is off the ' + (tz.from === 'fridge' ? 'thawing list' : 'Frozen shelf')); return; }
          WL.toast(ded.updated.length
            ? 'Made it ✓ Updated fridge: ' + ded.updated.slice(0, 3).map(function (u) { return u.name + ' → ' + u.after; }).join(', ')
            : 'Marked made ✓');
        };
      });
      // 655: servings left after a meal he made; one serving eaten / all gone
      $$('[data-ck-left]', view).forEach(function (b) {
        b.onclick = function () {
          var p = b.dataset.ckLeft.split('|'), slot = S.plan && S.plan.days && S.plan.days[tIso] && S.plan.days[tIso][p[0]];
          P.setCooked(S, tIso, p[0], slot ? slot.title : '', +p[1], d);
          // 682: the next free lunch/dinner becomes leftovers of it, so less gets cooked (and bought)
          var used = +p[1] && P.planCookedFirst ? P.planCookedFirst(S, d, { key: tIso + '|' + p[0] }) : [];
          save(); render();
          WL.toast(!+p[1] ? 'Saved' : used.length
            ? 'Saved: ' + p[1] + ' in the fridge. ' + used.map(function (u) { return dayMealName(u.date, u.meal, tIso); }).join(' and ') + ': leftovers of it'
            : 'Saved: ' + p[1] + ' in the fridge (eat within 3 days)');
          var c = $('#ck-cooked', view); if (c && +p[1]) { c.setAttribute('tabindex', '-1'); c.focus(); }
        };
      });
      $$('[data-ck-cooked-eat]', view).forEach(function (b) {
        b.onclick = function () { var left = P.eatCooked(S, b.dataset.ckCookedEat, 1); save(); render(); WL.toast(left ? left + ' left' : 'All eaten'); };
      });
      // 790: "From the freezer" meals: thaw the dish (back on the cooked-food list)
      $$('[data-ck-thawmeal]', view).forEach(function (b) {
        b.onclick = function () {
          var tc = P.thawCooked(S, b.dataset.ckThawmeal, d);
          if (!tc) return;
          save(); render();
          var c = $('#ck-cooked', view) || $('h1', view); if (c) { c.setAttribute('tabindex', '-1'); try { c.focus(); } catch (e) {} }
          WL.toast(tc.title + ': ' + tc.servings + ' serving' + (tc.servings === 1 ? '' : 's') + ' thawing in the fridge');
        };
      });
      $$('[data-ck-cooked-freeze]', view).forEach(function (b) {
        b.onclick = function () {
          var f = P.freezeCooked(S, b.dataset.ckCookedFreeze, null, d);
          if (!f) return;
          save(); render();
          var c = $('#ck-cooked', view) || $('h1', view); if (c) { c.setAttribute('tabindex', '-1'); try { c.focus(); } catch (e) {} }
          WL.toast('In the freezer: ' + f.servings + ' serving' + (f.servings === 1 ? '' : 's') + ' of ' + f.item.name.replace(/ \(cooked\)$/, '') +
            (f.back.length ? '. ' + goneToast(f, K.iso(d)).replace(/^Taken off\. /, '') : ''));
        };
      });
      $$('[data-ck-cooked-gone]', view).forEach(function (b) {
        b.onclick = function () { var g = P.goneCooked(S, b.dataset.ckCookedGone, d, true); save(); render(); WL.toast(goneToast(g, K.iso(d))); };
      });
      $$('[data-ck-mama]', view).forEach(function (b) {
        b.onclick = function () {
          var meal = b.dataset.ckMama;
          var cur = S.plan && S.plan.days && S.plan.days[tIso] && S.plan.days[tIso][meal];
          var wasMade = cur && cur.status === 'made';
          K.markSlot(S, tIso, meal, 'mama', '', d);
          if (wasMade) P.dropCooked(S, tIso + '|' + meal);
          save(); render(); WL.toast('Marked Mama cooked — shopping list updated');
          var inp = $('#ck-mama-' + meal, view); if (inp) inp.focus();
        };
      });
      $$('[data-ck-mama-form]', view).forEach(function (f) {
        f.onsubmit = function (e) {
          e.preventDefault();
          var meal = f.dataset.ckMamaForm, inp = $('#ck-mama-' + meal, view);
          K.markSlot(S, tIso, meal, 'mama', inp ? inp.value.trim() : '', d);
          save(); render(); WL.toast('Saved');
        };
      });
      $$('[data-ck-mama-pick]', view).forEach(function (b) {
        b.onclick = function () {
          var p = b.dataset.ckMamaPick.split('|');
          K.markSlot(S, tIso, p[0], 'mama', p[1], d);
          save(); render(); WL.toast('Saved: ' + p[1]);
        };
      });
      $$('[data-ck-skip]', view).forEach(function (b) {
        b.onclick = function () {
          K.markSlot(S, tIso, b.dataset.ckSkip, 'skipped', '', d);
          P.dropCooked(S, tIso + '|' + b.dataset.ckSkip);
          save(); render(); WL.toast('Skipped — shopping list updated');
        };
      });
      $$('[data-ck-logmeal]', view).forEach(function (b) {
        b.onclick = function () {
          var meal = b.dataset.ckLogmeal, f = K.slotFood(S, tIso, meal);
          if (!f) return;
          // once per meal: a second tap (or a re-render) never adds a copy
          if (K.slotLogged(S, tIso, meal)) { WL.toast('Already in today’s food log'); return; }
          K.logMe(S, { date: tIso, meal: meal, text: f.text, portion: 'Regular', tags: f.tags, recipeId: f.recipeId }, d);
          save(); render(); WL.toast('Logged ' + f.text + ' to food log');
        };
      });
      $$('[data-ck-reset]', view).forEach(function (b) {
        b.onclick = function () {
          K.markSlot(S, tIso, b.dataset.ckReset, 'planned', '', d);
          // 655: not made after all: what he said was left of it goes too
          P.dropCooked(S, tIso + '|' + b.dataset.ckReset);
          save(); render();
        };
      });
      $$('[data-ck-swap]', view).forEach(function (b) {
        b.onclick = function () { var s = K.swapSlot(S, tIso, b.dataset.ckSwap, null, d); save(); render(); if (s) WL.toast('Swapped to ' + s.title); };
      });
    } else if (curTab === 'week') {
      function rerenderWeek(focusSel) {
        var openSlots = [];
        $$('[data-wk-slot]', view).forEach(function (el) {
          var det = el.querySelector('details');
          if (det && det.open) openSlots.push(el.dataset.wkSlot);
        });
        render();
        openSlots.forEach(function (key) {
          var det = $('[data-wk-slot="' + key + '"] details', view);
          if (det) det.open = true;
        });
        if (focusSel) {
          var target = $(focusSel, view);
          if (target && target.focus) try { target.focus(); } catch (e) {}
        }
      }
      // 684: "Not now" hides the cook-smaller suggestion for 14 days (the ¾ size buttons are wired for every tab above)
      var sh = $('[data-ck-smaller-hide]', view);
      if (sh) sh.onclick = function () { P.hideSmaller(S, realNow()); save(); rerenderWeek('#ck-regen'); };
      $$('[data-ck-batch]', view).forEach(function (b) {
        b.onclick = function () {
          var on = b.dataset.ckBatch === '1';
          K.setPrefs(S, { batch: on });
          K.ensureWeekPlan(S, d, { force: true }); save();
          rerenderWeek('[data-ck-batch="' + b.dataset.ckBatch + '"]');
          WL.toast(on ? 'Switched to cooking every 2–3 days (batch + leftovers)' : 'Switched to daily meals');
        };
      });
      $$('[data-wk-logday]', view).forEach(function (b) {
        b.onclick = function () {
          location.hash = '#cook/log/' + b.dataset.wkLogday;
        };
      });
      var rg = $('#ck-regen', view);
      if (rg) rg.onclick = function () {
        K.ensureWeekPlan(S, d, { force: true });
        var used = P.planCookedFirst ? P.planCookedFirst(S, realNow()) : []; // 682: cooked food in the fridge first
        save(); rerenderWeek('#ck-regen'); // 695: focus stays on the button
        WL.toast(used.length ? 'Refreshed plan: ' + used.map(function (u) { return dayMealName(u.date, u.meal, K.iso(realNow())); }).join(' and ') + ': leftovers from the fridge' : 'Refreshed plan (using expiring foods first)');
      };
      var ap = $('#ck-ai-plan', view);
      if (ap) ap.onclick = function () { askAiPlan(''); };
      // 792: thaw a "From the freezer" meal's dish from the Week page (as Today's 790 button)
      $$('[data-wk-thaw]', view).forEach(function (b) {
        b.onclick = function () {
          var tc = P.thawCooked(S, b.dataset.wkThaw, d), key = b.dataset.wkThawslot;
          if (!tc) return;
          save(); rerenderWeek('[data-wk-swap="' + key + '"]');
          WL.toast(tc.title + ': ' + tc.servings + ' serving' + (tc.servings === 1 ? '' : 's') + ' thawing in the fridge');
        };
      });
      $$('[data-wk-swap]', view).forEach(function (b) {
        b.onclick = function () {
          var key = b.dataset.wkSwap, p = key.split('|');
          K.swapSlot(S, p[0], p[1], null, d); save();
          rerenderWeek('[data-wk-swap="' + key + '"]');
        };
      });
      // one tap per meal: Cook / Mama / Out / Leftovers / Skip (Mama and Skip tapped again go back to Cook)
      [['wk-cook', 'planned'], ['wk-mama', 'mama'], ['wk-out', 'out'], ['wk-left', 'leftovers'], ['wk-skip', 'skipped']].forEach(function (pair) {
        $$('[data-' + pair[0] + ']', view).forEach(function (b) {
          b.onclick = function () {
            var key = b.getAttribute('data-' + pair[0]), p = key.split('|');
            var cur = S.plan && S.plan.days && S.plan.days[p[0]] && S.plan.days[p[0]][p[1]];
            var wasMade = cur && cur.status === 'made';
            var st = pair[1];
            if (cur && cur.status === st && st !== 'planned') st = 'planned';
            if (st === 'planned' && cur && (cur.status === 'made' || cur.status === 'custom')) return;
            if (!K.markSlot(S, p[0], p[1], st, st === 'mama' || st === 'out' ? '' : undefined, d)) {
              if (st === 'leftovers') WL.toast('No lunch or dinner before this one to have leftovers from');
              return;
            }
            // made, then changed to something else: what he said was left of it goes too (as Not made does)
            if (wasMade && st !== 'made') P.dropCooked(S, key);
            // a day marked out all day isn't any more once a meal is back
            var pd = P.get(S).days[p[0]]; if (pd && pd.out && st !== 'out') { delete pd.out; delete pd.note; }
            save();
            rerenderWeek('[data-' + pair[0] + '="' + key + '"]');
            // 714: leftovers of a dish whose fridge list says nothing is left: kept (he may have some), but said
            var nl = st === 'leftovers' && S.plan.days[p[0]][p[1]], src = nl && nl.from && P.get(S).cooked.filter(function (c) { return c.key === nl.from; })[0];
            if (src && !nl.cookedTaken) WL.toast('Nothing of ' + src.title + ' left in your fridge list');
          };
        });
      });
      $$('[data-wk-dayout]', view).forEach(function (b) {
        b.onclick = function () {
          var date = b.dataset.wkDayout, on = !(P.get(S).days[date] && P.get(S).days[date].out);
          P.markDayOut(S, date, on, '', d); save();
          rerenderWeek('[data-wk-dayout="' + date + '"]');
          WL.toast(on ? 'Out all day: left out of the nutrition and shopping list' : 'Back to cooking that day');
        };
      });
      // 842: Light day on any day ahead: quick meals and the fridge's leftovers first; tap again to clear
      $$('[data-wk-light]', view).forEach(function (b) {
        b.onclick = function () {
          var date = b.dataset.wkLight, on = !(P.get(S).days[date] && P.get(S).days[date].light);
          if (!P.setLightDay(S, date, on, d)) return;
          save();
          rerenderWeek('[data-wk-light="' + date + '"]');
          WL.toast(on ? 'Light day: quick meals and leftovers first (shopping list updated)' : 'Not a light day any more (the meals stay; swap any you like)');
        };
      });
      // 833: the Christmas feast's Holiday mark (tap it again to clear)
      $$('[data-wk-hol]', view).forEach(function (b) {
        b.onclick = function () {
          var date = b.dataset.wkHol, pd = P.get(S).days[date], was = pd && pd.holiday && pd.holiday.kind, kind = was === b.dataset.hol ? null : b.dataset.hol;
          P.setHoliday(S, date, kind, kind && pd && pd.holiday ? pd.holiday.note : '', d); save();
          rerenderWeek('[data-wk-hol="' + date + '"][data-hol="' + b.dataset.hol + '"]');
          WL.toast(!kind ? 'Holiday mark cleared' : kind === 'home' ? 'Feast at home: on the plan' : 'Dinner out: left out of the nutrition and shopping list');
        };
      });
      $$('[data-wk-feast]', view).forEach(function (b) {
        b.onclick = function () {
          var date = b.dataset.wkFeast, sl = K.swapSlot(S, date, 'dinner', b.dataset.recipe, d); save();
          rerenderWeek('[data-wk-feast="' + date + '"][data-recipe="' + b.dataset.recipe + '"]');
          if (sl) WL.toast('The feast: ' + sl.title);
        };
      });
      $$('[data-wk-bring]', view).forEach(function (b) {
        b.onclick = function () {
          // 838: the dish we bring is this recipe ("Pancit bihon to Lola's" keeps where it goes)
          var date = b.dataset.wkBring, pd = P.get(S).days[date], r = K.recipeById(S, b.dataset.recipe); if (!r) return;
          var where = /\s+to\s+.+$/.exec((pd && pd.holiday && pd.holiday.note) || '');
          P.setHoliday(S, date, 'bring', P.shortTitle(r) + (where ? where[0] : ''), d); save();
          rerenderWeek('[data-wk-bring="' + date + '"][data-recipe="' + b.dataset.recipe + '"]');
          WL.toast('Bringing ' + P.shortTitle(r) + ': its shopping is on the list');
        };
      });
      $$('[data-wk-holform]', view).forEach(function (f) {
        f.onsubmit = function (e) {
          e.preventDefault();
          var date = f.dataset.wkHolform, pd = P.get(S).days[date], inp = $('[data-wk-holnote="' + date + '"]', f);
          if (!pd || !pd.holiday) return;
          P.setHoliday(S, date, pd.holiday.kind, inp ? inp.value : '', d); save();
          rerenderWeek('[data-wk-holnote="' + date + '"]'); WL.toast('Saved');
        };
      });
      $$('[data-wk-guest],[data-wk-unguest]', view).forEach(function (b) {
        b.onclick = function () {
          var add = b.hasAttribute('data-wk-guest'), key = add ? b.dataset.wkGuest : b.dataset.wkUnguest, p = key.split('|');
          var n = (P.get(S).guests[key] || 0) + (add ? 1 : -1);
          P.setGuests(S, p[0], p[1], n); save();
          rerenderWeek(add || n > 0 ? '[data-wk-' + (add ? 'guest' : 'unguest') + '="' + key + '"]' : '[data-wk-guest="' + key + '"]');
        };
      });
      $$('[data-wk-noteform]', view).forEach(function (f) {
        f.onsubmit = function (e) {
          e.preventDefault();
          var key = f.dataset.wkNoteform, p = key.split('|'), cur = S.plan.days[p[0]] && S.plan.days[p[0]][p[1]], inp = $('[data-wk-note="' + key + '"]', f);
          if (!cur) return;
          K.markSlot(S, p[0], p[1], cur.status, inp ? inp.value : '', d); save();
          rerenderWeek('[data-wk-note="' + key + '"]'); WL.toast('Saved');
        };
      });
      // who's eating
      var pp = $('#ck-people', view); if (pp) pp.addEventListener('toggle', function () { peopleOpen = pp.open; });
      $$('[data-person-name]', view).forEach(function (inp) {
        inp.onchange = function () {
          var q = P.get(S).people.filter(function (x) { return x.id === inp.dataset.personName; })[0]; if (!q || q.name === '{child}') return;
          if (!inp.value.trim()) { inp.value = q.name; return; }
          P.setPerson(S, { id: q.id, name: inp.value, kind: q.kind, eats: q.eats }); save(); rerenderWeek('[data-person-name="' + q.id + '"]');
        };
      });
      $$('[data-person-kind]', view).forEach(function (sel) {
        sel.onchange = function () {
          var q = P.get(S).people.filter(function (x) { return x.id === sel.dataset.personKind; })[0]; if (!q) return;
          P.setPerson(S, { id: q.id, name: q.name, kind: sel.value, eats: q.eats }); save(); rerenderWeek('[data-person-kind="' + q.id + '"]');
        };
      });
      $$('[data-person-eats]', view).forEach(function (b) {
        b.onclick = function () {
          var q = P.get(S).people.filter(function (x) { return x.id === b.dataset.personEats; })[0]; if (!q) return;
          P.setPerson(S, { id: q.id, name: q.name, kind: q.kind, eats: !q.eats }); save(); rerenderWeek('[data-person-eats="' + q.id + '"]');
        };
      });
      $$('[data-person-del]', view).forEach(function (b) {
        b.onclick = function () { P.removePerson(S, b.dataset.personDel); save(); rerenderWeek('#ck-person-new'); };
      });
      var pa = $('#ck-person-add', view);
      if (pa) pa.onsubmit = function (e) {
        e.preventDefault();
        var n = $('#ck-person-new', view), k = $('#ck-person-newkind', view);
        if (!n || !n.value.trim()) return;
        P.setPerson(S, { name: n.value, kind: k ? k.value : 'adult-f', eats: true }); save(); rerenderWeek('#ck-person-new');
      };
      // whose chart, and the numbers behind a day's square
      $$('[data-chart-who]', view).forEach(function (b) {
        b.onclick = function () { P.get(S).chartWho = b.dataset.chartWho; save(); rerenderWeek('[data-chart-who="' + b.dataset.chartWho + '"]'); };
      });
      var heat = $('.ck-heat', view), tip = $('#ck-heat-tip', view);
      if (heat && tip) {
        var showTip = function (e) { var c = e.target && e.target.closest && e.target.closest('[data-heat]'); if (c) tip.textContent = c.getAttribute('data-heat'); };
        heat.addEventListener('click', showTip); heat.addEventListener('mouseover', showTip);
        heat.addEventListener('focusin', showTip);
        heat.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            var c = e.target && e.target.closest && e.target.closest('[data-heat]');
            if (c) { e.preventDefault(); tip.textContent = c.getAttribute('data-heat'); }
          }
        });
      }
      $$('[data-chat-ask]', view).forEach(function (a) {
        a.onclick = function (e) {
          e.preventDefault();
          if (!askable() || P.get(S).waiting) { location.hash = '#cook/chat'; return; }
          var msg = a.getAttribute('data-chat-ask'); location.hash = '#cook/chat'; sendChat(msg);
        };
      });
    } else if (curTab === 'chat') {
      var form = $('#ck-chat-form', view), ta = $('#ck-chat-in', view);
      if (ta) ta.oninput = function () { chatDraft = ta.value; };
      if (form) form.onsubmit = function (e) { e.preventDefault(); if (ta) sendChat(ta.value); var t2 = $('#ck-chat-in', view); if (t2) t2.focus(); };
      if (ta) ta.onkeydown = function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : form.onsubmit(e); } };
      $$('[data-chat-chip]', view).forEach(function (b) { b.onclick = function () { sendChat(b.dataset.chatChip); }; });
      // 899: a photo for the next message: shrunk like the fridge photo, shown above Send until it goes or is removed
      var cpi = $('#ck-chat-photo-in', view);
      if (cpi) cpi.onchange = function () {
        var f = cpi.files && cpi.files[0]; cpi.value = '';
        if (!f || chatPicBusy) return;
        chatPicBusy = true; chatRender();
        compressImage(f).then(function (b64) {
          clearNativePhoto();
          return window.CookUtil.thumbFromB64(b64).then(function (thumb) { return { img: b64, thumb: thumb }; });
        }).then(function (pic) {
          chatPicBusy = false; chatPic = pic;
          // then the box, so he can say what the photo is about (unless he's typing there already)
          if (onCook() && curTab === 'chat') { chatRender(); var ci = $('#ck-chat-in', view); if (ci && document.activeElement !== ci) try { ci.focus({ preventScroll: true }); } catch (e) {} }
        }, function (err) {
          clearNativePhoto(); chatPicBusy = false;
          if (onCook() && curTab === 'chat') chatRender();
          WL.toast((err && err.message) || 'Could not use that photo.');
        });
      };
      var cpr = $('#ck-chat-photo-rm', view);
      if (cpr) cpr.onclick = function () { chatPic = null; chatRender(); var l = $('#ck-chat-photo-lbl', view); if (l) l.focus(); };
      var rt = $('#ck-chat-retry', view); if (rt) rt.onclick = function () { askChat(); };
      var ag = $('#ck-chat-again', view); if (ag) ag.onclick = function () { askChat(); };
      var cp = $('#ck-chat-price', view); if (cp) cp.onclick = function () { askPrices(); location.hash = '#cook/pantry'; };
      wireChatCheck(view);
      var cl = $('#ck-chat-clear', view);
      if (cl) cl.onclick = function () {
        var pl = P.get(S);
        if (pl.waiting && pl.waiting.id !== 'pc' && WL.pc && WL.pc.cancel) WL.pc.cancel(pl.waiting.id, true);
        pl.chat = []; pl.waiting = null; chatResult = ''; save(); render(); WL.toast('New chat: the week’s plan stays as it is');
      };
    } else if (curTab === 'log') {
      var lt = $('#ck-log-today', view);
      if (lt) lt.onclick = function () { logDateOverride = null; if (location.hash !== '#cook/log') location.hash = '#cook/log'; else render(); };
      // Target graph controls (Me / {child}, Day / 7-day avg, Customize targets) redraw only #ck-targets-wrap
      // so typed meal drafts in #ck-c-offered / #ck-m-text and open #ck-micro state stay intact.
      function redrawTargets(focusSel) {
        var wrap = $('#ck-targets-wrap', view);
        if (!wrap) { render(); return; }
        var microOpen = !!($('#ck-micro', wrap) && $('#ck-micro', wrap).open);
        wrap.innerHTML = V.targetsCardHtml(S, viewCtx());
        if (microOpen) { var m = $('#ck-micro', wrap); if (m) m.open = true; }
        wireTargets();
        if (focusSel) {
          var target = $(focusSel, wrap);
          if (target && target.focus) try { target.focus(); } catch (e) {}
        }
      }
      function wireTargets() {
        var wrap = $('#ck-targets-wrap', view) || view;
        $$('[data-ck-twho]', wrap).forEach(function (b) {
          b.onclick = function () { targetWho = b.dataset.ckTwho; redrawTargets('[data-ck-twho="' + targetWho + '"]'); };
        });
        $$('[data-ck-trange]', wrap).forEach(function (b) {
          b.onclick = function () { targetRange = b.dataset.ckTrange; redrawTargets('[data-ck-trange="' + targetRange + '"]'); };
        });
        var ts = $('#ck-t-save', wrap);
        if (ts) ts.onclick = function () {
          var vals = {};
          $$('[data-ck-tval]', wrap).forEach(function (inp) { vals[inp.dataset.ckTval] = +inp.value; });
          K.setTargets(S, targetWho, vals); save(); redrawTargets(); WL.toast('Saved targets');
        };
        var tr = $('#ck-t-reset', wrap);
        if (tr) tr.onclick = function () { K.resetTargets(S, targetWho); save(); redrawTargets(); WL.toast('Targets reset to defaults'); };
      }
      wireTargets();

      var cMeal = 'lunch', cAte = 'About half', mMeal = 'dinner', mPort = 'Regular', mTags = [];
      var cPickedNutri = null, mPickedNutri = null;
      $$('[data-cmeal]', view).forEach(function (b) { b.onclick = function () { cMeal = b.dataset.cmeal; $$('[data-cmeal]', view).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); }; });
      $$('[data-cate]', view).forEach(function (b) { b.onclick = function () { cAte = b.dataset.cate; $$('[data-cate]', view).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); }; });
      $$('[data-mmeal]', view).forEach(function (b) { b.onclick = function () { mMeal = b.dataset.mmeal; $$('[data-mmeal]', view).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); }; });
      $$('[data-mport]', view).forEach(function (b) { b.onclick = function () { mPort = b.dataset.mport; $$('[data-mport]', view).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); }; });
      $$('[data-mtag]', view).forEach(function (b) { b.onclick = function () {
        var tg = b.dataset.mtag, idx = mTags.indexOf(tg);
        if (idx >= 0) mTags.splice(idx, 1); else mTags.push(tg);
        b.setAttribute('aria-pressed', mTags.indexOf(tg) >= 0);
      }; });
      function appendFood(inp, item) {
        if (!inp) return;
        var cur = inp.value.trim();
        inp.value = cur ? cur + ', ' + item : item;
      }
      $$('[data-cquick]', view).forEach(function (b) {
        b.onclick = function () { cPickedNutri = null; appendFood($('#ck-c-offered', view), b.dataset.cquick); };
      });
      $$('[data-mquick]', view).forEach(function (b) {
        b.onclick = function () { mPickedNutri = null; appendFood($('#ck-m-text', view), b.dataset.mquick); };
      });
      var cPick = $('#ck-c-pick', view);
      if (cPick) cPick.onclick = function () {
        openFoodModal('child', {
          trigger: cPick,
          onFill: function (txt, tot) { var inp = $('#ck-c-offered', view); if (inp) inp.value = txt; cPickedNutri = tot; },
          onLog: function (txt, tot) {
            K.logChild(S, { date: tIso, meal: cMeal, offered: txt, ate: cAte, note: ($('#ck-c-note', view) && $('#ck-c-note', view).value) || '', nutri: tot }, d);
            targetWho = 'child'; save(); render(); WL.toast('Saved ' + childLabel() + '’s meal');
          }
        });
      };
      var mPick = $('#ck-m-pick', view);
      if (mPick) mPick.onclick = function () {
        openFoodModal('me', {
          trigger: mPick,
          onFill: function (txt, tot) { var inp = $('#ck-m-text', view); if (inp) inp.value = txt; mPickedNutri = tot; },
          onLog: function (txt, tot) {
            K.logMe(S, { date: tIso, meal: mMeal, text: txt, portion: mPort, tags: mTags, nutri: tot }, d);
            targetWho = 'me'; save(); render(); WL.toast('Saved your meal');
          }
        });
      };
      var cIn = $('#ck-c-offered', view); if (cIn) cIn.oninput = function () { cPickedNutri = null; };
      var mIn = $('#ck-m-text', view); if (mIn) mIn.oninput = function () { mPickedNutri = null; };
      // today's dinner as food: never a "Not making" dinner, and what Mama made rather than the planned recipe
      var dinner = K.slotFood(S, tIso, 'dinner'), dinnerTitle = dinner ? dinner.text : '';
      var cs = $('#ck-c-same', view); if (cs) cs.onclick = function () { cPickedNutri = null; $('#ck-c-offered', view).value = dinnerTitle + ' (soft, unsalted)'; };
      var ms = $('#ck-m-same', view); if (ms) ms.onclick = function () { mPickedNutri = null; $('#ck-m-text', view).value = dinnerTitle; };
      var mf = $('#ck-m-mama-fill', view); if (mf) mf.onclick = function () { mPickedNutri = null; $('#ck-m-text', view).value = 'Mama’s cooking: '; $('#ck-m-text', view).focus(); };
      $('#ck-c-save', view).onclick = function () {
        var inp = $('#ck-c-offered', view), note = $('#ck-c-note', view);
        if (!K.logChild(S, { date: tIso, meal: cMeal, offered: inp.value, ate: cAte, note: note.value, nutri: cPickedNutri }, d)) { inp.focus(); return; }
        targetWho = 'child'; save(); render(); WL.toast('Saved ' + childLabel() + '’s meal');
      };
      $('#ck-m-save', view).onclick = function () {
        var inp = $('#ck-m-text', view);
        if (!K.logMe(S, { date: tIso, meal: mMeal, text: inp.value, portion: mPort, tags: mTags, nutri: mPickedNutri }, d)) { inp.focus(); return; }
        targetWho = 'me'; save(); render(); WL.toast('Saved your meal');
      };
      $$('[data-log-edit]', view).forEach(function (b) {
        b.onclick = function () {
          var id = b.dataset.logEdit;
          var li = b.closest('li'), ed = li && li.querySelector('.ck-log-ed');
          var log = (S.logs || []).filter(function (x) { return x && x.id === id; })[0];
          if (!ed || !log) return;
          if (!ed.hidden) { ed.hidden = true; ed.innerHTML = ''; return; }
          var est = K.nutri ? K.nutri.estimateEntry(log, S.customFoods, K.RECIPES) : null;
          var cur = K.nutri ? K.nutri.roundNutri(est && est.nutri ? est.nutri : {}) : { kcal: 0, pro: 0, carb: 0, fat: 0 };
          var esc = WL.esc;
          ed.hidden = false;
          ed.innerHTML = '<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:6px">' +
            '<input type="number" min="0" class="ck-ed-kcal" value="' + esc(cur.kcal || '') + '" placeholder="kcal" aria-label="Calories" style="flex:1 1 70px;min-width:0;width:auto;box-sizing:border-box">' +
            '<input type="number" min="0" class="ck-ed-pro" value="' + esc(cur.pro || '') + '" placeholder="Pro g" aria-label="Protein grams" style="flex:1 1 65px;min-width:0;width:auto;box-sizing:border-box">' +
            '<input type="number" min="0" class="ck-ed-carb" value="' + esc(cur.carb || '') + '" placeholder="Carb g" aria-label="Carbs grams" style="flex:1 1 65px;min-width:0;width:auto;box-sizing:border-box">' +
            '<input type="number" min="0" class="ck-ed-fat" value="' + esc(cur.fat || '') + '" placeholder="Fat g" aria-label="Fat grams" style="flex:1 1 65px;min-width:0;width:auto;box-sizing:border-box">' +
            '</div><div class="row" style="margin-top:6px">' +
            '<button class="primary ck-ed-save" type="button">Save numbers</button>' +
            (log.nutri && (log.nutriSource === 'ai' || log.nutriSource === 'manual') ? '<button class="link ck-ed-auto" type="button">Use auto-estimate</button>' : '') + // picked foods' amounts are never thrown away
            '<button class="link ck-ed-cancel" type="button">Cancel</button></div>';
          var kc = ed.querySelector('.ck-ed-kcal'); if (kc) kc.focus();
          ed.querySelector('.ck-ed-save').onclick = function () {
            var base = Object.assign({}, est && est.nutri ? est.nutri : {});
            base.kcal = +(ed.querySelector('.ck-ed-kcal').value || 0);
            base.pro = +(ed.querySelector('.ck-ed-pro').value || 0);
            base.carb = +(ed.querySelector('.ck-ed-carb').value || 0);
            base.fat = +(ed.querySelector('.ck-ed-fat').value || 0);
            if (!K.updateLogNutri(S, id, base, { exact: true, note: 'Edited numbers', source: 'manual' })) {
              if (kc) kc.focus(); WL.toast('Enter at least one number above 0'); return;
            }
            targetWho = log.who === 'child' ? 'child' : 'me';
            save(); render(); WL.toast('Saved numbers');
          };
          var au = ed.querySelector('.ck-ed-auto');
          if (au) au.onclick = function () { K.updateLogNutri(S, id, null); save(); render(); WL.toast('Back to auto-estimate'); };
          ed.querySelector('.ck-ed-cancel').onclick = function () { ed.hidden = true; ed.innerHTML = ''; if (b.focus) try { b.focus(); } catch (e) {} };
        };
      });
      $$('[data-log-ai]', view).forEach(function (b) {
        b.onclick = function () {
          var id = b.dataset.logAi;
          var log = (S.logs || []).filter(function (x) { return x && x.id === id; })[0];
          if (log) askNutriEstimate(log);
        };
      });
      $$('.ck-log-del', view).forEach(function (b) { b.onclick = function () { var back = WL.keepRowFocus(b, '.ck-log-del', 'h2, h3'); K.removeLog(S, b.dataset.id); save(); render(); back(); }; });
    } else if (curTab === 'pantry') {
      $$('[data-pquick]', view).forEach(function (b) {
        b.onclick = function () {
          var p = b.dataset.pquick.split('|');
          var rec = K.addPantryItem(S, { name: p[0], cat: p[1], status: 'plenty', expiresInDays: +p[2] }, d);
          if (rec) { save(); render(); WL.toast('Added ' + rec.name + ' to fridge'); }
        };
      });
      var list = K.shoppingList(S, d);
      var copyBtn = $('#ck-shop-copy', view);
      if (copyBtn) copyBtn.onclick = function () { copyToClipboard(K.shoppingListText(list), 'Copied shopping list', 'Could not copy shopping list'); };
      var CSh = window.CookShop;
      var stf = $('#ck-stores-form', view);
      if (stf && CSh) stf.onsubmit = function (ev) {
        ev.preventDefault();
        var rows = $$('.ck-store-row', view).map(function (r, i) { return { name: $('#ck-store-' + i, view).value, worth: $('#ck-worth-' + i, view).value }; });
        if (!CSh.setStores(S, rows)) { WL.toast('Type at least one store'); return; }
        shopEditing = false; save(); render(); WL.toast('Stores saved');
      };
      var stc = $('#ck-stores-cancel', view); if (stc) stc.onclick = function () { shopEditing = false; render(); };
      var ste = $('#ck-stores-edit', view); if (ste) ste.onclick = function () { shopEditing = true; render(); };
      var prb = $('#ck-price', view); if (prb) prb.onclick = askPrices;
      var pcp = $('#ck-price-copy', view); if (pcp && CSh) pcp.onclick = function () { copyToClipboard(CSh.copyText(S), 'Copied the list by store', 'Could not copy'); };
      $$('[data-buy]', view).forEach(function (b) {
        b.onclick = function () {
          var item = list[+b.dataset.buy]; if (!item) return;
          var on = K.toggleBought(S, item, d); save(); render();
          WL.toast(on ? 'Added ' + item.name + ' to your fridge' : 'Unchecked ' + item.name);
        };
      });
      var expDays = '4';
      $$('[data-pexp]', view).forEach(function (b) { b.onclick = function () { expDays = b.dataset.pexp; $$('[data-pexp]', view).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); }; });
      $('#ck-p-save', view).onclick = function () {
        var nm = $('#ck-p-name', view), q = $('#ck-p-qty', view), u = $('#ck-p-unit', view), c = $('#ck-p-cat', view);
        var rec = K.addPantryItem(S, {
          name: nm.value, qty: q.value, unit: u.value, cat: c.value, status: 'plenty',
          expires: expDays === '' ? null : undefined,
          expiresInDays: expDays !== '' ? +expDays : undefined
        }, d);
        if (!rec) { nm.focus(); return; }
        save(); render(); WL.toast('Added ' + rec.name);
      };
      $$('[data-pcat]', view).forEach(function (b) {
        b.onclick = function () {
          pantryCat = b.dataset.pcat || 'all';
          render();
          var btn = $('[data-pcat="' + pantryCat + '"]', view);
          if (btn && btn.focus) try { btn.focus(); } catch (e) {}
        };
      });
      $$('[data-pst]', view).forEach(function (b) {
        b.onclick = function () { var p = b.dataset.pst.split('|'); K.updatePantryStatus(S, p[0], p[1], d); save(); render(); };
      });
      $$('[data-prebuy]', view).forEach(function (b) {
        b.onclick = function () {
          var on = b.getAttribute('aria-pressed') !== 'true', it = K.setRebuy(S, b.dataset.prebuy, on, d);
          if (!it) return;
          save(); render();
          var nb = view.querySelector('[data-prebuy="' + (window.CSS && CSS.escape ? CSS.escape(it.id) : it.id) + '"]'); if (nb) try { nb.focus(); } catch (e) {}
          WL.toast(on ? it.name + ' is on the shopping list' : it.name + ' is off the shopping list');
        };
      });
      // 770: frozen -> fridge to thaw, and back the same day
      $$('[data-pthaw]', view).forEach(function (b) {
        b.onclick = function () {
          var it0 = (S.pantry || []).filter(function (x) { return x.id === b.dataset.pthaw; })[0];
          // 788: a cooked dish from the freezer goes back on the cooked-food list (Freeze there puts it back)
          if (P.isCookedFrozen && P.isCookedFrozen(it0)) {
            var tc = P.thawCooked(S, it0.id, d);
            if (!tc) return;
            save(); render();
            var hh = $('#ck-pantry-list h3', view); if (hh) { hh.setAttribute('tabindex', '-1'); try { hh.focus(); } catch (e) {} }
            WL.toast(tc.title + ': ' + tc.servings + ' serving' + (tc.servings === 1 ? '' : 's') + ' thawing, on Today’s cooked food (eat within 3 days)');
            return;
          }
          var cat = it0 && window.CookVoice && CookVoice.guessCat ? CookVoice.guessCat(it0.name) : 'produce';
          var it = K.thawPantryItem(S, b.dataset.pthaw, cat, d);
          if (!it) return;
          save(); render();
          var nb = view.querySelector('[data-prefreeze="' + (window.CSS && CSS.escape ? CSS.escape(it.id) : it.id) + '"]'); if (nb) try { nb.focus(); } catch (e) {}
          WL.toast(it.name + ' is thawing in the fridge: use it within 2 days');
        };
      });
      $$('[data-prefreeze]', view).forEach(function (b) {
        b.onclick = function () {
          var it = K.refreezePantryItem(S, b.dataset.prefreeze, d);
          if (!it) return;
          save(); render();
          var nb = view.querySelector('[data-pthaw="' + (window.CSS && CSS.escape ? CSS.escape(it.id) : it.id) + '"]'); if (nb) try { nb.focus(); } catch (e) {}
          WL.toast(it.name + ' is back in the freezer');
        };
      });
      $$('[data-pdel]', view).forEach(function (b) {
        b.onclick = function () { var back = WL.keepRowFocus(b, '[data-pdel]', 'h2, h3'); K.removePantryItem(S, b.dataset.pdel); save(); render(); back(); };
      });
      var ph = $('#ck-photo-in', view);
      if (ph) ph.onchange = function () {
        var f = ph.files && ph.files[0]; ph.value = '';
        if (f) askPhotoCheck(f, $('#ck-photo-note', view) ? $('#ck-photo-note', view).value : '');
      };
      var pa = $('#ck-photo-apply', view);
      if (pa) pa.onclick = function () {
        var res = K.applyPhotoScan(S, S.lastPhoto && S.lastPhoto.items, d);
        S.lastPhoto = null; save(); render();
        WL.toast('Fridge updated (' + res.added + ' added, ' + res.updated + ' updated)');
      };
      var pc2 = $('#ck-photo-clear', view);
      if (pc2) pc2.onclick = function () { S.lastPhoto = null; save(); render(); };
    }
  }

  function card() {
    var d = realNow();
    K.ensureWeekPlan(S, d);
    var pl = P.get(S);
    return (pl.unread ? '<p class="ui" style="margin:0 0 6px"><a href="#cook/chat" id="ck-home-chat">💬 Claude sent a message about the week’s meals</a></p>'
      // 850: a message whose PC reply never came back (the app was closed while it was asked) doesn't sit unseen
      : pl.waiting && pl.waiting.id === 'pc' && !chatBusy ? '<p class="ui" style="margin:0 0 6px"><a href="#cook/chat" id="ck-home-chat-stale">💬 Your message to Claude didn’t get a reply: open the chat to ask again</a></p>' : '') +
      V.cookedHomeHtml(S, d) +
      V.cardHtml(S, { realNow: d, childLabel: childLabel, sick: isSick(), undo: undoNow() });
  }
  function wireCard(el) {
    el.addEventListener('click', function (e) {
      var un = e.target.closest && e.target.closest('[data-sick-undo]');
      if (un) { var u = sickUndo(); save(); el.innerHTML = card(); WL.toast(u ? 'Back to ' + u.prevTitle : 'Too late to undo: change dinner in Cooking'); return; }
      var ce = e.target.closest && e.target.closest('[data-ck-home-eat],[data-ck-home-gone]');
      if (ce) {
        var eat = !!ce.dataset.ckHomeEat, ckey = eat ? ce.dataset.ckHomeEat : ce.dataset.ckHomeGone;
        var g = eat ? null : P.goneCooked(S, ckey, realNow(), true), left = eat ? P.eatCooked(S, ckey, 1) : g && g.servings;
        if (left == null) return;
        save(); el.innerHTML = card();
        WL.toast(eat ? (left ? left + ' left' : 'All eaten') : goneToast(g, K.iso(realNow())));
        // focus stays in the card: the same dish's button, else the list, else the card itself
        var nf = el.querySelector('[data-ck-home-eat="' + ckey + '"]') || el.querySelector('#ck-home-cooked') || el;
        if (nf === el && !el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
        try { nf.focus({ preventScroll: true }); } catch (x) {}
        return;
      }
      var hm = e.target.closest && e.target.closest('[data-ck-home-mama],[data-ck-home-skip]');
      if (hm) {
        var mama = !!hm.dataset.ckHomeMama, date = mama ? hm.dataset.ckHomeMama : hm.dataset.ckHomeSkip;
        if (!K.markSlot(S, date, 'dinner', mama ? 'mama' : 'skipped', '', realNow())) return;
        lastSwap = null; save(); el.innerHTML = card();
        WL.toast(mama ? 'Marked Mama cooked: add what she made in Cooking if you like' : 'Not making dinner tonight: that’s fine');
        if (WL.refreshToday) WL.refreshToday();
        return;
      }
      var b = e.target.closest && e.target.closest('[data-sick-soup]');
      if (!b) return;
      var p = b.dataset.sickSoup.split('|'), d = realNow();
      var s = sickSwap(p[0], p[1], d);
      if (!s) return;
      save();
      el.innerHTML = card();
      WL.toast('Swapped dinner to ' + s.title);
    });
  }

  var prevBackCook = window.FCBack;
  window.FCBack = function () {
    if (WL.darkScreen && WL.darkScreen.isDark && WL.darkScreen.isDark()) return prevBackCook ? prevBackCook() : true;
    if (document.getElementById('ck-food-modal')) { closeFoodModal(); return true; }
    return prevBackCook ? prevBackCook() : false;
  };
  window.addEventListener('hashchange', function () { closeFoodModal(true); });

  WL.register({
    id: 'cook', title: 'Cooking', short: 'Cook', icon: '🍳', nav: true, storageKeys: [store.key],
    route: function (parts, v) {
      view = v;
      closeFoodModal(true);
      var t = (parts && parts[0]) || '';
      curTab = ['week', 'chat', 'log', 'pantry', 'say'].indexOf(t) >= 0 ? t : '';
      if (curTab === 'say') sayArrive(parts && parts[1]);
      if (curTab !== 'chat') chatResult = '';
      else if (P.get(S).unread) { P.get(S).unread = false; save(); }
      if (curTab !== 'pantry') pantryCat = 'all';
      logDateOverride = curTab === 'log' && parts && parts[1] && /^\d{4}-\d{2}-\d{2}$/.test(parts[1]) ? parts[1] : null;
      render();
    },
    leave: function () { closeFoodModal(true); },
    card: card,
    wireCard: wireCard,
    week: function () { return P.wasteLine ? P.wasteLine(S, realNow()) : ''; }, // 836: Sunday's "Your week"
    validate: function (k, raw) { try { var s = K.validate(JSON.parse(raw)); return s ? JSON.stringify(s) : null; } catch (e) { return null; } },
    reload: function () { S = store.load(); loadFix(); }
  });
})();

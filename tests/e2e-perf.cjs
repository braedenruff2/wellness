/* Speed on an old phone: with a year of heavy use in every store (tests/lib/year.cjs) and the CPU slowed 4x (roughly a
   budget Android phone), Home draws in under 300 ms, no single Home card takes over 100 ms, and the parts' own pages
   open in under 500 ms. Prints the times so a slow card stands out. */
'use strict';
const assert = require('assert');
const W = require('./lib/web.cjs');
const { simulate } = require('./lib/year.cjs');
(async () => {
  const DAYS = 365;
  const stores = simulate(DAYS);
  stores['wl.todo.v1'] = { tasks: Array.from({ length: 300 }, (_, i) => ({ id: 't' + i, text: 'Task number ' + i, due: '2027-11-' + String(1 + (i % 28)).padStart(2, '0'), repeat: i % 7 === 0 ? 'weekly' : null, at: i % 3 ? null : '09:00', done: i % 2 ? '2027-11-10T10:00:00.000Z' : null, created: '2027-01-01T10:00:00.000Z' })) };
  const end = new Date(2026, 10, 18 + DAYS - 1, 18, 0);
  // 694: a fridge with 12 cooked dishes from the last days (Home's Cooking card lists the ones to eat soon, 683)
  const isoOf = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  stores['wl.cook.v1'].planner = { cooked: Array.from({ length: 12 }, (_, i) => {
    const made = isoOf(new Date(end.getFullYear(), end.getMonth(), end.getDate() - (i % 6)));
    return { key: made + '|' + (i % 2 ? 'lunch' : 'dinner'), title: 'Cooked dish ' + i, servings: 1 + (i % 3), made, left0: 2 + (i % 3) };
  }).filter((c, i, a) => a.findIndex((x) => x.key === c.key) === i) };
  const t = await W.open({ time: end });
  const { page, base } = t;
  const json = Object.fromEntries(Object.entries(stores).map(([k, v]) => [k, JSON.stringify(v)]));
  await page.addInitScript((json) => {
    if (sessionStorage.getItem('seeded')) return;
    for (const [k, v] of Object.entries(json)) localStorage.setItem(k, v);
    localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1, since: '2026-11-18T12:00:00.000Z' }));
    sessionStorage.setItem('seeded', '1');
  }, json);
  await page.goto(base + '#home'); await page.waitForSelector('.home-card');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const homeMs = async () => page.evaluate(() => {
    history.replaceState(null, '', '#settings'); window.dispatchEvent(new HashChangeEvent('hashchange'));
    history.replaceState(null, '', '#home');
    const t0 = performance.now(); window.dispatchEvent(new HashChangeEvent('hashchange'));
    if (!document.querySelector('.home-card')) throw new Error('Home not drawn');
    return performance.now() - t0;
  });
  await t.step('Home with a year of data, CPU 4x slower: under 300 ms', async () => {
    await homeMs(); // warm
    const ms = []; for (let i = 0; i < 5; i++) ms.push(await homeMs());
    ms.sort((a, b) => a - b);
    console.log('   Home draw median ' + ms[2].toFixed(0) + ' ms (all: ' + ms.map((x) => x.toFixed(0)).join(', ') + ')');
    assert.ok(ms[2] < 300, 'Home took ' + ms[2].toFixed(0) + ' ms');
  });
  await t.step('469: on day 30 of a sick stretch (every card sick-aware), Home still draws under 300 ms', async () => {
    const calls = await page.evaluate(() => {
      const me = JSON.parse(localStorage.getItem('wl.me.v1')); me.checkins = me.checkins || {};
      for (let i = 0; i < 30; i++) { const d = new Date(); d.setDate(d.getDate() - i); const k = MeCore.iso(d); me.checkins[k] = Object.assign({}, me.checkins[k] || { at: new Date().toISOString() }, i ? { stillUnwell: 'Yes' } : { note: 'we are all sick, sore throat' }); }
      localStorage.setItem('wl.me.v1', JSON.stringify(me)); WL.modules.me.reload();
      let n = 0; const u = WLMe.unwell; WLMe.unwell = function () { n++; return u.apply(this, arguments); };
      history.replaceState(null, '', '#settings'); window.dispatchEvent(new HashChangeEvent('hashchange'));
      history.replaceState(null, '', '#home'); window.dispatchEvent(new HashChangeEvent('hashchange'));
      WLMe.unwell = u;
      return { n, sick: WLMe.unwell(), day: MeCore.sickDayNo(JSON.parse(localStorage.getItem('wl.me.v1')), new Date()) };
    });
    assert.ok(calls.sick && calls.day >= 30, JSON.stringify(calls));
    await homeMs();
    const ms = []; for (let i = 0; i < 5; i++) ms.push(await homeMs());
    ms.sort((a, b) => a - b);
    console.log('   sick-day Home draw median ' + ms[2].toFixed(0) + ' ms, WLMe.unwell calls per draw: ' + calls.n);
    assert.ok(ms[2] < 300, 'sick-day Home took ' + ms[2].toFixed(0) + ' ms');
  });
  await t.step('no Home card over 100 ms', async () => {
    const per = await page.evaluate(() => {
      const out = {};
      Object.keys(WL.modules).forEach((k) => {
        const m = WL.modules[k]; if (!m.card) return;
        m.card(); const t0 = performance.now(); for (let i = 0; i < 3; i++) m.card(); out[k] = (performance.now() - t0) / 3;
        if (m.today) { m.today(); const t1 = performance.now(); m.today(); out[k + '.today'] = performance.now() - t1; }
      });
      return out;
    });
    assert.ok(await page.evaluate(() => /In the fridge, cooked/.test(WL.modules.cook.card())), '694: the cooked list is on the Cooking card');
    console.log('   per card (ms): ' + Object.entries(per).map(([k, v]) => k + ' ' + v.toFixed(1)).join(', '));
    const slow = Object.entries(per).filter(([, v]) => v > 100);
    assert.deepStrictEqual(slow, [], 'slow cards');
  });
  await t.step('each part opens in under 500 ms', async () => {
    const times = {};
    for (const h of ['#calm', '#workout', '#workout/history', '#tagalog', '#tagalog/words', '#faith', '#faith/journal', '#faith/pray', '#todo', '#coach', '#me', '#journal', '#journal/wisdom', '#journal/awe', '#journal/gratitude', '#cook', '#cook/week', '#cook/log', '#cook/pantry', '#settings']) {
      // the median of 3 opens (one sample swung 2x on a shared 2-CPU runner with no code change)
      times[h] = await page.evaluate((h) => [0, 1, 2].map(() => {
        history.replaceState(null, '', '#home'); window.dispatchEvent(new HashChangeEvent('hashchange'));
        history.replaceState(null, '', h);
        const t0 = performance.now(); window.dispatchEvent(new HashChangeEvent('hashchange'));
        return performance.now() - t0;
      }).sort((a, b) => a - b)[1], h);
    }
    console.log('   pages (ms): ' + Object.entries(times).map(([k, v]) => k + ' ' + v.toFixed(0)).join(', '));
    const slow = Object.entries(times).filter(([, v]) => v > 500);
    assert.deepStrictEqual(slow, [], 'slow pages');
  });
  await t.step('511: Journal > Your words with quick answers > Show all, with a year of own words: 100 at a time, each under 300 ms', async () => {
    // the median of 3 first taps, each on a fresh draw of the page (30 rows) left to settle first; one sample swung
    // 180-430 ms on a busy 2-CPU runner with no code change
    const taps = [];
    for (let i = 0; i < 3; i++) {
      await page.goto(base + '#home'); await page.goto(base + '#journal'); await page.waitForSelector('#j-words');
      await page.waitForTimeout(150);
      taps.push(await page.evaluate(() => {
        document.getElementById('j-words').open = true;
        const b = document.getElementById('j-words-all'); if (!b) return null;
        const label = b.textContent, before = document.querySelectorAll('#j-words-list li').length;
        const t0 = performance.now(); b.click();
        return { ms: performance.now() - t0, label, before, rows: document.querySelectorAll('#j-words-list li').length };
      }));
    }
    const r = taps.some((x) => !x) ? null : taps.some((x) => x.before !== 30 || x.rows !== taps[0].rows) ? { bad: taps } : await page.evaluate((m) => {
      const ms = m.ms, rows = m.rows, label = m.label;
      let clicks = 1;
      while (document.getElementById('j-words-all') && clicks < 50) { document.getElementById('j-words-all').click(); clicks++; }
      return { ms, rows, clicks, label, all: document.querySelectorAll('#j-words-list li').length };
    }, Object.assign({}, taps[2], { ms: taps.map((x) => x.ms).sort((a, b) => a - b)[1] }));
    assert.ok(r, 'a year of own words has more than 30 (Show all is there)');
    assert.ok(!r.bad, 'each tap starts from 30 rows: ' + JSON.stringify(r.bad));
    console.log('   Journal Show all: ' + r.ms.toFixed(0) + ' ms for ' + r.rows + ' rows; all ' + r.all + ' after ' + r.clicks + ' taps');
    assert.strictEqual(r.rows, 130, '100 more per tap');
    assert.ok(/^Show more \(\d+ left\)$/.test(r.label), r.label);
    assert.ok(r.all > 600 && r.clicks === Math.ceil((r.all - 30) / 100), 'Show more until all are shown, then the button goes: ' + JSON.stringify(r));
    assert.ok(r.ms < 300, 'took ' + r.ms.toFixed(0) + ' ms'); // ~80 ms alone; drawing all 650 at once took ~360
  });
  await t.step('527: Settings with 120 hidden "not for me" items and 200 notes for the autopilot (+ a year): under 500 ms at CPU 4x', async () => {
    const ms = await page.evaluate(() => {
      const me = JSON.parse(localStorage.getItem('wl.me.v1'));
      for (let i = 0; i < 120; i++) me.feedback.push({ id: 'workout/notfit/ex:Ex' + i + '/1', at: new Date(Date.now() - i * 60000).toISOString(), part: 'workout', about: 'ex:Ex' + i, kind: 'notfit', a: { reasons: [] } });
      localStorage.setItem('wl.me.v1', JSON.stringify(me));
      const nt = { notes: [] };
      for (let i = 0; i < 200; i++) nt.notes.push({ id: 'n' + i, at: new Date(Date.now() - i * 3600e3).toISOString(), where: '#home', tag: 'Idea', text: 'A note for the autopilot number ' + i + ' '.repeat(1) + 'with some words '.repeat(i % 3 ? 3 : 40) });
      localStorage.setItem('wl.notes.v1', JSON.stringify(nt));
      Object.keys(WL.modules).forEach((k) => { if (WL.modules[k].reload) WL.modules[k].reload(); });
      if (WL.notes && WL.notes.reload) WL.notes.reload();
      const one = () => {
        history.replaceState(null, '', '#home'); window.dispatchEvent(new HashChangeEvent('hashchange'));
        history.replaceState(null, '', '#settings');
        const t0 = performance.now(); window.dispatchEvent(new HashChangeEvent('hashchange'));
        return performance.now() - t0;
      };
      one(); const xs = [one(), one(), one()].sort((a, b) => a - b);
      return xs[1];
    });
    console.log('   Settings with 120 hidden + 200 notes: ' + ms.toFixed(0) + ' ms');
    assert.ok(ms < 500, 'took ' + ms.toFixed(0) + ' ms');
    assert.ok(await page.$('#me-hidden'), 'the hidden list is there');
  });
  await t.step('571: #cook/week, #cook/pantry and #cook/chat with a Claude-planned week (21 aiRecipes x 10 ing, 4 people, 40 chat msgs) at CPU 4x: each under 300 ms', async () => {
    const res = await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1')) || CookCore.defaults();
      const now = new Date(), days = CookCore.weekDays(now), meals = ['breakfast', 'lunch', 'dinner'];
      const est = (k) => ({ kcal: k, pro: Math.round(k / 18), carb: Math.round(k / 8), fat: Math.round(k / 28), fib: 7, iron: 3.2, ca: 280, vitc: 28, k: 620, vita: 240, vitd: 3.5, zinc: 2.8, b12: 1.1, fol: 110, dha: 120, na: 420 });
      const ingPool = [
        ['chicken thighs', 500, 'g', 'meat'], ['yellow onions', 2, 'pcs', 'produce'], ['garlic', 4, 'cloves', 'produce'],
        ['spinach', 200, 'g', 'produce'], ['carrots', 3, 'pcs', 'produce'], ['brown rice', 2, 'cups', 'pantry'],
        ['whole milk', 2, 'cups', 'dairy'], ['eggs', 4, 'pcs', 'dairy'], ['olive oil', 2, 'tbsp', 'pantry'],
        ['salmon fillets', 450, 'g', 'meat'], ['broccoli', 1, 'head', 'produce'], ['tomatoes', 3, 'pcs', 'produce'],
        ['rolled oats', 1.5, 'cups', 'pantry'], ['bananas', 4, 'pcs', 'produce'], ['tofu', 350, 'g', 'meat'],
        ['ginger', 2, 'tbsp', 'produce'], ['bell pepper', 2, 'pcs', 'produce'], ['lentils', 1, 'cup', 'pantry'],
        ['cheddar cheese', 150, 'g', 'dairy'], ['sweet potatoes', 2, 'pcs', 'produce']
      ];
      s.plan = { week: days[0], days: {}, note: 'Balanced Filipino & everyday week for {child} and family.', source: 'ai', updated: now.toISOString() };
      s.aiRecipes = {};
      s.planner = CookPlan.defaults();
      s.planner.people = [
        { id: 'me', name: 'You', kind: 'adult-m', eats: true },
        { id: 'mama', name: 'Mama', kind: 'adult-f', eats: true },
        { id: 'child', name: '{child}', kind: 'toddler', eats: true },
        { id: 'lola', name: 'Lola', kind: 'adult-f', eats: true }
      ];
      s.planner.meals = {}; s.planner.days = {}; s.planner.guests = {};
      days.forEach((d, di) => {
        s.plan.days[d] = {};
        s.planner.days[d] = { snack: { title: 'Whole milk and banana for {child}', adult: est(220), child: est(310) } };
        meals.forEach((m, mi) => {
          const rid = 'ai-' + d + '-' + m, idx = di * 3 + mi;
          const title = (idx % 2 === 0 ? 'Tinolang manok ' : 'Baked salmon bowl ') + (idx + 1);
          const ings = [];
          for (let j = 0; j < 10; j++) {
            const p = ingPool[(idx + j) % ingPool.length];
            ings.push({ name: p[0], qty: p[1], unit: p[2], cat: p[3] });
          }
          s.aiRecipes[rid] = {
            id: rid, title, meal: m, mins: 25, protein: 'High protein',
            babyNote: 'Serve soft pieces for {child} before seasoning.',
            tip: 'Keep warm until dinner.',
            ingredients: ings,
            steps: ['Prep ingredients for ' + title, 'Heat oil in pot', 'Cook protein through', 'Add vegetables and simmer', 'Cool {child} portion before serving'],
            words: idx % 2 === 0 ? ['manok', 'luya', 'bawang'] : undefined
          };
          s.plan.days[d][m] = { recipeId: rid, title, status: 'planned', note: '', marked: true };
          s.planner.meals[d + '|' + m] = { title, adult: est(m === 'dinner' ? 680 : 480), child: est(m === 'dinner' ? 230 : 170) };
        });
      });
      s.planner.chat = [];
      for (let i = 0; i < 40; i++) {
        s.planner.chat.push({
          id: 'cm' + i, who: i % 2 ? 'claude' : 'me',
          text: (i % 2 ? 'Here is a balanced update for {child} covering iron, calcium, and DHA across the week. ' : 'Can we keep Tuesday simple for {child} and Mama? ') + 'Message #' + i,
          at: new Date(now.getTime() - (40 - i) * 60000).toISOString(),
          chips: i === 39 ? ['Looks good', 'Swap Friday dinner'] : undefined
        });
      }
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
      const measure = (hash) => {
        const one = () => {
          history.replaceState(null, '', '#home'); window.dispatchEvent(new HashChangeEvent('hashchange'));
          history.replaceState(null, '', hash);
          const t0 = performance.now(); window.dispatchEvent(new HashChangeEvent('hashchange'));
          return performance.now() - t0;
        };
        one(); // warm
        const xs = [one(), one(), one()].sort((a, b) => a - b);
        return xs[1];
      };
      const weekMs = measure('#cook/week');
      const weekChecks = { slots: document.querySelectorAll('.ck-slot').length, people: document.querySelectorAll('[data-chart-who]').length };
      const pantryMs = measure('#cook/pantry');
      const pantryChecks = { buy: document.querySelectorAll('[data-buy]').length };
      const chatMs = measure('#cook/chat');
      const chatChecks = { msgs: document.querySelectorAll('#ck-chat .ck-msg').length };
      return { weekMs, pantryMs, chatMs, weekChecks, pantryChecks, chatChecks };
    });
    console.log('   571 Claude-planned Cooking (CPU 4x): #cook/week ' + res.weekMs.toFixed(0) + ' ms, #cook/pantry ' + res.pantryMs.toFixed(0) + ' ms, #cook/chat ' + res.chatMs.toFixed(0) + ' ms');
    assert.ok(res.weekChecks.slots >= 21 && res.weekChecks.people === 4, JSON.stringify(res.weekChecks));
    assert.ok(res.pantryChecks.buy >= 10, JSON.stringify(res.pantryChecks));
    assert.strictEqual(res.chatChecks.msgs, 40, JSON.stringify(res.chatChecks));
    assert.ok(res.weekMs < 300, '#cook/week took ' + res.weekMs.toFixed(0) + ' ms');
    assert.ok(res.pantryMs < 300, '#cook/pantry took ' + res.pantryMs.toFixed(0) + ' ms');
    assert.ok(res.chatMs < 300, '#cook/chat took ' + res.chatMs.toFixed(0) + ' ms');
  });
  await t.step('590: Tagalog review with 1500 cards and 600 reviews at CPU 4x: #tagalog/review, Home and a round\'s end ("Another 20") each under 300 ms', async () => {
    const res = await page.evaluate(() => {
      const keep = localStorage.getItem('wl.tagalog.v1');
      const cards = {}, reviews = [], now = new Date();
      for (let n = 0; n < 1500; n++) cards['salita ' + n] = { en: 'word ' + n, box: n % 7, due: n < 400 ? '2026-01-01' : '2099-01-01', seen: 5, right: 4, wrong: n % 3, from: '2026-11-18/1', last: '2026-11-20' };
      for (let n = 0; n < 600; n++) reviews.push({ at: new Date(now.getTime() - n * 6e5).toISOString(), tl: 'salita ' + n, right: n % 4 !== 0, dir: 'meaning' });
      const st = JSON.parse(keep || 'null') || { packs: {}, done: {}, answers: [] };
      st.cards = cards; st.reviews = reviews;
      localStorage.setItem('wl.tagalog.v1', JSON.stringify(st));
      localStorage.setItem('wl.tagalog.sitting', JSON.stringify({ at: Date.now(), k: Object.fromEntries(Array.from({ length: 300 }, (_, i) => ['salita ' + (1000 + i), ['2099-01-01', '2026-11-20']])) }));
      WL.modules.tagalog.reload();
      const measure = (hash) => {
        const one = () => {
          history.replaceState(null, '', '#settings'); window.dispatchEvent(new HashChangeEvent('hashchange'));
          history.replaceState(null, '', hash);
          const t0 = performance.now(); window.dispatchEvent(new HashChangeEvent('hashchange'));
          return performance.now() - t0;
        };
        one();
        const xs = [one(), one(), one()].sort((a, b) => a - b);
        return xs[1];
      };
      const reviewMs = measure('#tagalog/review');
      const line = (document.getElementById('tl-due-line') || {}).textContent || '';
      const homeMs = measure('#home');
      // a round's end: what "Another 20" works out (what's due, minus this sitting and this round)
      const t0 = performance.now();
      for (let i = 0; i < 3; i++) TagalogReview.dueCount(JSON.parse(localStorage.getItem('wl.tagalog.v1')));
      const roundMs = (performance.now() - t0) / 3;
      if (keep) localStorage.setItem('wl.tagalog.v1', keep); else localStorage.removeItem('wl.tagalog.v1');
      localStorage.removeItem('wl.tagalog.sitting');
      WL.modules.tagalog.reload();
      return { reviewMs, homeMs, roundMs, line };
    });
    console.log('   590 Tagalog review, 1500 cards (CPU 4x): #tagalog/review ' + res.reviewMs.toFixed(0) + ' ms, Home ' + res.homeMs.toFixed(0) + ' ms, due count ' + res.roundMs.toFixed(0) + ' ms');
    assert.ok(/^400 due, in rounds of 20/.test(res.line), res.line);
    assert.ok(res.reviewMs < 300, '#tagalog/review took ' + res.reviewMs.toFixed(0) + ' ms');
    assert.ok(res.homeMs < 300, 'Home took ' + res.homeMs.toFixed(0) + ' ms');
    assert.ok(res.roundMs < 100, 'due count took ' + res.roundMs.toFixed(0) + ' ms');
  });

  await t.step('727: Home with a full fridge (30 cooked), 200 Parenting history and Tagalog back after a break (1000 answers, 600 reviews) at CPU 4x: under 300 ms', async () => {
    const res = await page.evaluate(() => {
      const keys = ['wl.cook.v1', 'wl.coach.v1', 'wl.tagalog.v1', 'wl.me.v1'], mods = ['cook', 'coach', 'tagalog', 'me'], keep = keys.map((k) => localStorage.getItem(k));
      const now = new Date(), iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      // not a sick day (469 left one): the Tagalog card is the back-after-a-break one then
      const me = JSON.parse(keep[3] || '{}'); if (me.checkins) Object.keys(me.checkins).forEach((d) => { if (d >= iso(new Date(now.getTime() - 3 * 864e5))) delete me.checkins[d]; });
      localStorage.setItem('wl.me.v1', JSON.stringify(me));
      const ck = JSON.parse(keep[0]);
      ck.planner = Object.assign({}, ck.planner, { cooked: Array.from({ length: 30 }, (_, i) => { const made = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (i % 10))); return { key: made + '|' + ['breakfast', 'lunch', 'dinner'][i % 3], title: 'Dish ' + i, servings: 1 + (i % 3), made, left0: 3 }; }).filter((c, i, a) => a.findIndex((x) => x.key === c.key) === i) });
      localStorage.setItem('wl.cook.v1', JSON.stringify(ck));
      const co = JSON.parse(keep[1] || 'null') || { child: { name: '{child}', birth: '2025-11-24' }, history: [], current: null, pending: null, teach: {} };
      co.history = Array.from({ length: 200 }, (_, i) => ({ id: 'p' + i, at: new Date(now.getTime() - (i + 1) * 864e5).toISOString(), title: 'Moment ' + i, skill: 'Connection', scenario: 's', question: 'q', age: '12 months', answer: 'a', result: { score: 7, verdict: 'v', good: [], improve: [], better: '', why: '', practice: 'Tip ' + i, text: '', sources: [] } }));
      localStorage.setItem('wl.coach.v1', JSON.stringify(co));
      const old = (n) => new Date(now.getTime() - (5 + n % 200) * 864e5).toISOString();
      const tl = JSON.parse(keep[2] || 'null') || { packs: {}, done: {}, cards: {} };
      tl.answers = Array.from({ length: 1000 }, (_, n) => ({ at: old(n), pack: 'x', day: 1, ok: true, prompt: 'p', type: 'mc' }));
      tl.reviews = Array.from({ length: 600 }, (_, n) => ({ at: old(n), tl: 'salita ' + n, right: true, dir: 'meaning' }));
      tl.done = Object.fromEntries(Object.keys(tl.done || {}).map((k) => [k, old(1)]));
      tl.cards = Object.fromEntries(Array.from({ length: 400 }, (_, n) => ['salita ' + n, { en: 'word ' + n, box: 1 + n % 5, due: '2026-01-01', seen: 3, right: 2, wrong: 1, from: 'x' }]));
      delete tl.listened;
      localStorage.setItem('wl.tagalog.v1', JSON.stringify(tl));
      mods.forEach((m) => WL.modules[m] && WL.modules[m].reload && WL.modules[m].reload());
      const one = () => {
        history.replaceState(null, '', '#settings'); window.dispatchEvent(new HashChangeEvent('hashchange'));
        history.replaceState(null, '', '#home');
        const t0 = performance.now(); window.dispatchEvent(new HashChangeEvent('hashchange'));
        return performance.now() - t0;
      };
      one();
      const ms = [one(), one(), one(), one(), one()].sort((a, b) => a - b)[2];
      const back = !!document.getElementById('tl-card-quick'), fridge = !!document.getElementById('ck-home-cooked');
      keys.forEach((k, i) => { if (keep[i] == null) localStorage.removeItem(k); else localStorage.setItem(k, keep[i]); });
      mods.forEach((m) => WL.modules[m] && WL.modules[m].reload && WL.modules[m].reload());
      return { ms, back, fridge };
    });
    console.log('   727 Home with fridge 30 + coach 200 + Tagalog back (CPU 4x): ' + res.ms.toFixed(0) + ' ms');
    assert.ok(res.back, 'the Tagalog card is the back-after-a-break one');
    assert.ok(res.fridge, 'the fridge list is on Home');
    assert.ok(res.ms < 300, 'Home took ' + res.ms.toFixed(0) + ' ms');
  });

  await t.step('Drive sync of a heavy year: Home first draw stays under 200 ms at CPU 4x and 30-min throttle skips repeats', async () => {
    const p2 = await page.context().newPage();
    const cdp2 = await p2.context().newCDPSession(p2);
    await p2.clock.install({ time: end });
    await p2.addInitScript((json) => {
      if (!sessionStorage.getItem('seeded2')) {
        for (const [k, v] of Object.entries(json)) localStorage.setItem(k, v);
        localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1, since: '2026-11-18T12:00:00.000Z' }));
        sessionStorage.setItem('seeded2', '1');
      }
      window.__drivePerf = { reads: 0, writes: 0, bytes: 0, writeStartAt: 0 };
      window.FCAndroid = {
        syncStatus: () => JSON.stringify({ configured: true, name: 'wellness-sync.json', lastSync: 0, error: '', busy: false, answersConfigured: true, answersName: 'wellness-answers', answersError: '' }),
        syncRead: (id) => { window.__drivePerf.reads++; Promise.resolve().then(() => window.FCSyncDone(id, true, '')); },
        syncReadAnswers: (id) => { Promise.resolve().then(() => window.FCSyncDone(id, true, '')); },
        syncWrite: (id, text) => {
          window.__drivePerf.writes++;
          window.__drivePerf.bytes = String(text || '').length;
          window.__drivePerf.writeStartAt = performance.now();
          Promise.resolve().then(() => window.FCSyncDone(id, true, ''));
        }
      };
    }, json);
    await cdp2.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await p2.goto(base + '#home');
    await p2.waitForSelector('.home-card');
    // Home's first draw must not be blocked by Drive sync (autoSync is deferred 1.5s after start)
    const beforeSync = await p2.evaluate(() => ({
      writes: window.__drivePerf.writes,
      // a warm-up draw, then the median of 3 (one sample on a busy 2-CPU runner swung 150-350 ms with no code change)
      all: [0, 1, 2, 3].map(() => {
        history.replaceState(null, '', '#settings'); window.dispatchEvent(new HashChangeEvent('hashchange'));
        history.replaceState(null, '', '#home');
        const t0 = performance.now(); window.dispatchEvent(new HashChangeEvent('hashchange'));
        return performance.now() - t0;
      })
    }));
    beforeSync.drawMs = beforeSync.all.slice(1).sort((a, b) => a - b)[1]; // the first is a warm-up (as the Settings step)
    console.log('   Home draw with Drive sync configured: median ' + beforeSync.drawMs.toFixed(0) + ' ms (all: ' + beforeSync.all.map((x) => x.toFixed(0)).join(', ') + ')');
    assert.strictEqual(beforeSync.writes, 0, 'Drive sync deferred past initial Home draw');
    assert.ok(beforeSync.drawMs < 200, 'Home draw with Drive sync configured took ' + beforeSync.drawMs.toFixed(0) + ' ms');
    // Let the 1.5 s autoSync fire and measure the synchronous payload build + Home draw responsiveness
    const syncTiming = await p2.evaluate(async () => {
      const t0 = performance.now();
      await WL.driveSync.sync({ auto: true });
      const syncMs = performance.now() - t0;
      // Throttled autoSync immediately after must skip with 0 extra writes
      const t1 = performance.now();
      const skipped = await WL.driveSync.sync({ auto: true });
      const skipMs = performance.now() - t1;
      const writes = window.__drivePerf.writes, bytes = window.__drivePerf.bytes;
      // two more (manual) syncs: the median of 3 build + dispatch times (one sample swung 150-220 ms on a busy runner)
      const more = [];
      for (let i = 0; i < 2; i++) { const t2 = performance.now(); await WL.driveSync.sync({}); more.push(performance.now() - t2); }
      const all = [syncMs].concat(more);
      return { syncMs: all.slice().sort((a, b) => a - b)[1], all, skipMs, skipped: !!(skipped && skipped.skipped), writes, bytes };
    });
    console.log('   Drive sync (year, CPU 4x): Home ' + beforeSync.drawMs.toFixed(0) + ' ms, sync median ' + syncTiming.syncMs.toFixed(0) + ' ms (all: ' + syncTiming.all.map((x) => x.toFixed(0)).join(', ') + '; ' + (syncTiming.bytes / 1e6).toFixed(2) + ' MB), throttled skip ' + syncTiming.skipMs.toFixed(1) + ' ms');
    assert.strictEqual(syncTiming.writes, 1, 'wrote once, second autoSync throttled');
    assert.strictEqual(syncTiming.skipped, true, '30-min throttle skipped repeat write');
    assert.ok(syncTiming.bytes > 1000000, 'heavy year sync payload built: ' + syncTiming.bytes);
    assert.ok(syncTiming.syncMs < 200, 'building + dispatching Drive sync payload took ' + syncTiming.syncMs.toFixed(0) + ' ms');
    await cdp2.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await p2.close();
  });
  await t.step('no errors', async () => { await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); assert.deepStrictEqual(t.errors, []); });
  await t.close('performance');
})().catch((e) => { console.error(e); process.exit(1); });

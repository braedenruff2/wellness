/* 847: rows his Google assistant (Gemini) adds to the answers sheet on its own ("food-log" {date, items, note},
   "pantry-add" {items}) reach the phone like cloud answers. Nothing is saved by itself: Home and Cooking say there is
   something to check; Tell Cooking lists it; "Check it" opens the usual card with the row's day; Add saves and clears
   it; "Not this" drops it. Also: 44 px taps, contrast and no sideways scroll at 320 px with big text, light/dark/night. */
'use strict';
const assert = require('assert');
const W = require('../../../tests/lib/web.cjs');
const A = require('../../../tests/lib/a11y.cjs');

const FAKE = `
  (function () {
    function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
    var d = window.__drive = { configured: true, content: ls('test.drive.content') || '', writes: 0 };
    window.FCAndroid = {
      pcStatus: function () { return '{"paired":false}'; },
      pcRequest: function (id) { Promise.resolve().then(function () { window.FCPcDone(id, false, 'not paired'); }); },
      syncStatus: function () { return JSON.stringify({ configured: d.configured, name: 'wellness-sync.json', lastSync: 0, error: '', busy: false }); },
      syncRead: function (id) { Promise.resolve().then(function () { window.FCSyncDone(id, true, d.content); }); },
      syncWrite: function (id, text) { d.writes++; Promise.resolve().then(function () { d.content = text; ls('test.drive.content', text); window.FCSyncDone(id, true, ''); }); }
    };
  })();
`;

(async () => {
  const t = await W.open({ time: new Date(2026, 11, 17, 15, 0) }); // Thu 17 Dec, 3 pm
  const { page, base } = t;
  await page.addInitScript(FAKE);
  await page.goto(base + '#home');
  const cook = () => page.evaluate(() => JSON.parse(localStorage.getItem('wl.cook.v1') || '{}'));
  const arrive = (answers) => page.evaluate((a) => {
    const f = JSON.parse(window.__drive.content || '{}'); f.answers = Object.assign(f.answers || {}, a); window.__drive.content = JSON.stringify(f);
    return WL.driveSync.sync().then(() => WL.pc.deliver && WL.pc.deliver());
  }, answers);

  await t.step('a food-log row from the assistant: held, not logged; Home and Cooking say there is one to check', async () => {
    await page.evaluate(() => WL.driveSync.sync());
    await arrive({
      'food-log-20261214090400': { task: 'food-log', answer: { task: 'food-log', date: '2026-12-14', items: ['pan de sal', 'Eden cheese'], note: 'Recorded via assistant: had pan de sal and Eden cheese.' }, at: '2026-12-14T13:04:00.000Z' },
      'food-log-bad': { task: 'food-log', answer: { task: 'food-log', date: '2026-12-15', items: [] }, at: '2026-12-15T13:04:00.000Z' }
    });
    await page.waitForFunction(() => (JSON.parse(localStorage.getItem('wl.cook.v1') || '{}').assist || []).length === 1);
    const s = await cook();
    assert.deepStrictEqual(s.assist.map((x) => [x.id, x.kind, x.date, x.items.join('|')]), [['food-log-20261214090400', 'food-log', '2026-12-14', 'pan de sal|Eden cheese']]);
    assert.strictEqual((s.logs || []).length, 0, 'nothing logged by itself');
    await page.goto(base + '#cook'); await page.goto(base + '#home');
    await page.waitForSelector('#ck-home-assist');
    assert.match(await page.textContent('#ck-home-assist'), /1 thing from your Google assistant to check/);
    await page.goto(base + '#cook');
    await page.waitForSelector('#ck-assist-line');
    await page.click('#ck-assist-line a');
    await page.waitForSelector('#ck-say-assist');
    const txt = await page.textContent('#ck-say-assist');
    assert.match(txt, /Food log, Mon 14 Dec:\s*pan de sal and Eden cheese/);
  });

  await t.step('the same row again (next sync) is not added twice', async () => {
    await page.evaluate(() => WL.driveSync.sync().then(() => WL.pc.deliver()));
    assert.strictEqual((await cook()).assist.length, 1);
  });

  await t.step('a11y: taps 44 px, contrast, no sideways scroll at 320 px / 1.3x text in light, dark and night', async () => {
    for (const theme of ['light', 'dark', 'night']) {
      await page.setViewportSize({ width: 320, height: 700 });
      await page.evaluate((th) => { document.documentElement.dataset.theme = th; document.documentElement.style.fontSize = '130%'; }, theme);
      const r = await page.evaluate(() => {
        const parse = (c) => { const m = c && c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/); return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null; };
        const lum = (c) => c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
        const bgOf = (el) => { const layers = []; for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c[3] > 0) { layers.push(c); if (c[3] >= 0.99) break; } }
          let out = [255, 255, 255]; for (let i = layers.length - 1; i >= 0; i--) { const a = layers[i][3]; out = [0, 1, 2].map((k) => layers[i][k] * a + out[k] * (1 - a)); } return out; };
        const min = document.documentElement.dataset.theme === 'night' ? 3 : 4.5, small = [], low = [];
        document.querySelectorAll('#ck-say-assist button').forEach((el) => { const b = el.getBoundingClientRect(); if (b.height < 43.5 || b.width < 43.5) small.push(el.textContent.trim() + ' ' + Math.round(b.width) + 'x' + Math.round(b.height)); });
        document.querySelectorAll('#ck-say-assist *').forEach((el) => {
          if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return;
          const fg = parse(getComputedStyle(el).color), bg = bgOf(el), la = lum(fg), lb = lum(bg);
          const ratio = (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); if (ratio < min) low.push(el.tagName + ' ' + ratio.toFixed(2));
        });
        return { small, low, over: document.documentElement.scrollWidth - innerWidth };
      });
      assert.deepStrictEqual(r, { small: [], low: [], over: 0 }, theme + ': ' + JSON.stringify(r));
    }
    await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; document.documentElement.style.fontSize = ''; });
    await page.setViewportSize({ width: 412, height: 900 });
  });

  await t.step('Check it: the card for him on Mon 14 Dec; Add logs it there and clears it', async () => {
    await page.click('[data-assist-check="food-log-20261214090400"]');
    await page.waitForSelector('#ck-say-card');
    assert.strictEqual(await page.inputValue('#ck-say-text'), 'I had pan de sal and Eden cheese');
    assert.match(await page.textContent('#ck-say-card'), /2026-12-14/);
    assert.strictEqual(await page.isChecked('#ck-say-0-me'), true);
    assert.strictEqual((await cook()).assist.length, 1, 'still held until Add');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    const s = await cook();
    assert.ok((s.logs || []).some((l) => l.who === 'me' && l.date === '2026-12-14' && /pan de sal/.test(l.text)), JSON.stringify(s.logs));
    assert.strictEqual(s.assist, undefined, 'cleared once added');
    assert.strictEqual(await page.$('#ck-say-assist'), null);
    await page.goto(base + '#home');
    await page.waitForSelector('#ck-home-say');
    assert.strictEqual(await page.$('#ck-home-assist'), null);
  });

  await t.step('pantry-add: "we have ..." to the fridge; Not this drops a row without saving anything', async () => {
    await arrive({
      'pantry-add-1': { task: 'pantry-add', answer: { task: 'pantry-add', items: ['2 bags of spinach', 'a daikon radish'] }, at: '2026-12-17T18:00:00.000Z' },
      'food-log-2': { task: 'food-log', answer: { task: 'food-log', date: '2026-12-30', items: 'banana, yogurt' }, at: '2026-12-17T18:01:00.000Z' }
    });
    await page.waitForFunction(() => (JSON.parse(localStorage.getItem('wl.cook.v1') || '{}').assist || []).length === 2);
    const s0 = await cook();
    assert.strictEqual(s0.assist.filter((x) => x.id === 'food-log-2')[0].date, '2026-12-17', 'a day ahead becomes today');
    await page.goto(base + '#cook/say');
    await page.waitForSelector('#ck-say-assist');
    const logs0 = (s0.logs || []).length, pantry0 = (s0.pantry || []).length;
    await page.click('[data-assist-drop="food-log-2"]');
    await page.waitForFunction(() => (JSON.parse(localStorage.getItem('wl.cook.v1')).assist || []).length === 1);
    assert.strictEqual(((await cook()).logs || []).length, logs0);
    await page.click('[data-assist-check="pantry-add-1"]');
    await page.waitForSelector('#ck-say-card');
    assert.strictEqual(await page.inputValue('#ck-say-text'), 'we have 2 bags of spinach and a daikon radish');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    const s = await cook();
    assert.ok((s.pantry || []).length > pantry0 && s.pantry.some((p) => /spinach/.test(p.name)) && s.pantry.some((p) => /daikon/.test(p.name)), JSON.stringify(s.pantry.map((p) => p.name)));
    assert.strictEqual(s.assist, undefined);
  });

  await t.step('848: a Cooking chat reply that never came back from the PC (app closed) leaves Send usable; a new message goes out', async () => {
    await page.evaluate(() => {
      const c = JSON.parse(localStorage.getItem('wl.cook.v1') || '{}');
      c.planner = Object.assign(c.planner || {}, { chat: [{ id: 'm1', who: 'me', text: 'What can I make with papaya and daikon?', at: '2026-12-15T13:03:43.400Z' }],
        waiting: { id: 'pc', at: '2026-12-15T13:03:43.404Z', text: '' } });
      localStorage.setItem('wl.cook.v1', JSON.stringify(c));
    });
    await page.goto(base + '#home'); await page.reload();
    // 850: Home's Cooking card says so (it sat unseen for days)
    await page.waitForSelector('#ck-home-chat-stale');
    assert.match(await page.textContent('#ck-home-chat-stale'), /didn’t get a reply/);
    await page.click('#ck-home-chat-stale');
    await page.waitForSelector('#ck-chat-wait');
    assert.match(await page.textContent('#ck-chat-wait'), /didn’t come back.*send a new message/);
    const rb = await page.$eval('#ck-chat-retry', (e) => [e.getBoundingClientRect().width, e.getBoundingClientRect().height].map(Math.round));
    assert.ok(rb[0] >= 44 && rb[1] >= 44, 'Ask again is a real button: ' + rb);
    assert.strictEqual(await page.isDisabled('#ck-chat-send'), false, 'Send is not locked');
    await page.fill('#ck-chat-in', 'Any idea for the papaya?');
    await page.click('#ck-chat-send');
    await page.waitForFunction(() => (JSON.parse(window.__drive.content || '{}').requests || []).some((r) => r.task === 'cook-chat'));
    const pl = (await cook()).planner;
    assert.ok(pl.waiting && pl.waiting.id !== 'pc', 'queued for the cloud: ' + JSON.stringify(pl.waiting));
    assert.deepStrictEqual(pl.chat.map((m) => m.who), ['me', 'me']);
    await page.goto(base + '#home');
    await page.waitForSelector('.home-card');
    assert.strictEqual(await page.$('#ck-home-chat-stale'), null, '850: queued for the cloud is not "no reply"');
  });

  await t.step('849: he says meals leave too much: the chat offers Cook ¾ size at once (offline); a row arriving in the background never locks Send on a stale PC wait; the Week page always has it', async () => {
    await page.evaluate(() => {
      const c = JSON.parse(localStorage.getItem('wl.cook.v1') || '{}');
      delete c.prefs;
      c.planner = Object.assign(c.planner || {}, { chat: [{ id: 'm1', who: 'me', text: 'Also don\'t make so many leftovers, we don\'t eat that much. Every time there\'s so much leftovers', at: '2026-12-15T13:03:43.400Z' }],
        waiting: { id: 'pc', at: '2026-12-15T13:03:43.404Z', text: '' } });
      localStorage.setItem('wl.cook.v1', JSON.stringify(c));
    });
    await page.goto(base + '#home'); await page.reload();
    await page.goto(base + '#cook/chat');
    await page.waitForSelector('#ck-chat-smaller [data-ck-smaller="1"]');
    // a row from his assistant arrives while he types: the chat isn't redrawn, and Send must stay usable
    await page.fill('#ck-chat-in', 'and less rice');
    await page.focus('#ck-chat-in');
    await arrive({ 'pantry-add-20261217150000': { task: 'pantry-add', answer: { task: 'pantry-add', items: ['calamansi'] }, at: '2026-12-17T19:00:00.000Z' } });
    await page.waitForFunction(() => (JSON.parse(localStorage.getItem('wl.cook.v1') || '{}').assist || []).some((x) => x.id === 'pantry-add-20261217150000'));
    assert.strictEqual(await page.inputValue('#ck-chat-in'), 'and less rice', 'draft kept');
    assert.strictEqual(await page.isDisabled('#ck-chat-send'), false, 'Send not locked by the background redraw');
    await page.fill('#ck-chat-in', '');
    const b = await page.$eval('#ck-chat-smaller [data-ck-smaller="1"]', (e) => [e.getBoundingClientRect().width, e.getBoundingClientRect().height].map(Math.round));
    assert.ok(b[0] >= 44 && b[1] >= 44, 'tap ' + b);
    await page.click('#ck-chat-smaller [data-ck-smaller="1"]');
    await page.waitForSelector('#ck-chat-smaller [data-ck-smaller="0"]');
    assert.strictEqual((await cook()).prefs.smaller, true);
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.closest('#ck-chat-smaller') && document.activeElement.dataset.ckSmaller), '0', 'focus on the undo');
    assert.match(await page.textContent('#toast'), /Cooking ¾ size/);
    await page.click('#ck-chat-smaller [data-ck-smaller="0"]');
    await page.waitForSelector('#ck-chat-smaller [data-ck-smaller="1"]');
    assert.strictEqual((await cook()).prefs, undefined);
    // not for other messages
    assert.strictEqual(await page.evaluate(() => CookPlan.tooMuchFood('We love leftovers, make extra for lunch')), false);
    // the Week page: within reach even when 684 isn't suggesting it
    await page.goto(base + '#cook/week');
    await page.waitForSelector('#ck-week-setup [data-ck-smaller="1"]');
    assert.match(await page.textContent('#ck-week-setup [data-ck-smaller="1"]'), /Too much food\? Cook ¾ size/);
    await page.click('#ck-week-setup [data-ck-smaller="1"]');
    await page.waitForSelector('#ck-week-setup [data-ck-smaller="0"]');
    assert.strictEqual(await page.$('#ck-week-setup [data-ck-smaller="1"]'), null, 'only the way back once it is on');
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.dataset.ckSmaller), '0');
    await page.click('#ck-week-setup [data-ck-smaller="0"]');
    await page.waitForSelector('#ck-week-setup [data-ck-smaller="1"]');
    for (const [theme, ts] of [['light', 1.3], ['dark', 1.3], ['night', 1.3]]) {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.evaluate(([th, z]) => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: th, textSize: z })); WL.applyLook(); }, [theme, ts]);
      for (const h of ['#cook/week', '#cook/chat']) {
        await page.goto(base + h); await page.waitForSelector(h === '#cook/week' ? '#ck-week-setup [data-ck-smaller="1"]' : '#ck-chat-smaller');
        const r = { over: await A.overflow(page), small: await A.smallTargets(page, h === '#cook/week' ? '#ck-week-setup button' : '#ck-chat-smaller button', { hidden: 'none', round: false }) };
        assert.deepStrictEqual(r, { over: 0, small: [] }, theme + ' ' + h);
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1 })); WL.applyLook(); });
  });

  await t.step('891: a cloud reply nobody queued (cc- row) answers a message whose PC reply never came back: the stale wait and Home\'s "didn\'t get a reply" go', async () => {
    await page.evaluate(() => {
      const c = JSON.parse(localStorage.getItem('wl.cook.v1') || '{}');
      c.planner = Object.assign(c.planner || {}, { chat: [{ id: 'm1', who: 'me', text: 'I have spinach, daikon and papaya to use up.', at: '2026-12-15T13:03:43.400Z' }],
        waiting: { id: 'pc', at: '2026-12-15T13:03:43.404Z', text: '' }, unread: false });
      localStorage.setItem('wl.cook.v1', JSON.stringify(c));
    });
    await page.goto(base + '#cook/week'); await page.reload(); await page.goto(base + '#home');
    await page.waitForSelector('#ck-home-chat-stale');
    await arrive({ 'cc-2026-12-17': { task: 'cook-chat', answer: { reply: 'Sorry this is late: papaya and daikon keep well, spinach first.', chips: ['Plan Christmas week'] }, at: '2026-12-17T19:30:00.000Z' } });
    await page.waitForFunction(() => { const p = (JSON.parse(localStorage.getItem('wl.cook.v1') || '{}').planner || {}); return !p.waiting && (p.chat || []).some((m) => m.who === 'claude' && /papaya/.test(m.text)); });
    await page.goto(base + '#cook/week'); await page.goto(base + '#home');
    await page.waitForSelector('#ck-home-chat');
    assert.strictEqual(await page.$('#ck-home-chat-stale'), null, 'no "didn\'t get a reply" once a reply came');
    await page.click('#ck-home-chat');
    await page.waitForSelector('#ck-chat-chips');
    assert.strictEqual(await page.$('#ck-chat-wait'), null, 'no stale wait box');
    assert.match(await page.textContent('#ck-chat-chips'), /Plan Christmas week/);
  });

  await t.step('853: background assist keeps #ck-say-card checkbox edits intact, and re-checking another sentence does not drop the queued assist row', async () => {
    await arrive({ 'food-log-853': { task: 'food-log', answer: { task: 'food-log', date: '2026-12-17', items: ['mango'] }, at: '2026-12-17T19:01:00.000Z' } });
    await page.waitForFunction(() => (JSON.parse(localStorage.getItem('wl.cook.v1') || '{}').assist || []).some((x) => x.id === 'food-log-853'));
    await page.goto(base + '#cook/say');
    await page.click('[data-assist-check="food-log-853"]');
    await page.waitForSelector('#ck-say-card');
    await page.uncheck('#ck-say-0-child');
    await page.focus('#ck-say-add');
    const beforeCount = (await cook()).assist.length;
    await arrive({ 'pantry-add-853': { task: 'pantry-add', answer: { task: 'pantry-add', items: ['avocado'] }, at: '2026-12-17T19:02:00.000Z' } });
    await page.waitForFunction((n) => (JSON.parse(localStorage.getItem('wl.cook.v1') || '{}').assist || []).length === n + 1, beforeCount);
    assert.strictEqual(await page.isChecked('#ck-say-0-child'), false, 'unchecked checkbox kept across background assist arrival');
    await page.fill('#ck-say-text', 'I had oats for breakfast');
    await page.click('#ck-say-check');
    await page.waitForFunction(() => /oats/i.test((document.getElementById('ck-say-0-text') || {}).value || ''));
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    const assistIds = ((await cook()).assist || []).map((x) => x.id);
    assert.ok(assistIds.includes('food-log-853'), 'untouched assist row kept when adding a manually typed sentence: ' + JSON.stringify(assistIds));
  });

  assert.deepStrictEqual(t.errors, []);
  await t.close('assist');
})().catch((e) => { console.error(e); process.exit(1); });

/* Cooking planner (task 553): Chat with Claude about the week (PC first, the cloud queue when the PC can't be
   reached), who is eating, one-tap meal statuses on the Week page (Mama / Out / Leftovers / Skip / Out all day /
   guests), and the week's nutrition per person (bars + day-by-day squares). */
'use strict';
const assert = require('assert');
const W = require('../../../tests/lib/web.cjs');

const FAKE = `
  (function () {
    function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
    var d = window.__drive = { configured: true, content: ls('test.drive.content') || '', writes: 0 };
    var pc = window.__pc = { asks: [], jobs: {} };
    function est(k, f) { return { kcal: Math.round(k), pro: Math.round(k * f / 4 / 10), carb: Math.round(k * 0.5 / 4), fat: Math.round(k * 0.3 / 9), fib: 6, iron: 3.5, ca: 300, vitc: 30, k: 600, vita: 250, vitd: 3, zinc: 3, b12: 1.2, fol: 120, dha: 150, na: 400 }; }
    function answer(input) {
      var last = input.messages[input.messages.length - 1].text;
      if (/garble/.test(last)) return { nope: 1 };
      if (/just-chat/.test(last)) return { reply: 'Sounds good, no plan changes.' };
      var days = input.week.map(function (w) {
        var x = { date: w.date };
        ['breakfast', 'lunch', 'dinner'].forEach(function (m) {
          if (w[m] && w[m].status !== 'cook') return;
          x[m] = { title: 'Claude ' + m + ' ' + w.date.slice(8), mins: 15, babyNote: 'Soft pieces for {child}', steps: ['Cook it', 'Serve it'],
            ingredients: [{ name: 'eggs', qty: 2, unit: 'pcs', cat: 'dairy' }], nutri: { adult: est(m === 'dinner' ? 650 : 450, 1.2), child: est(m === 'dinner' ? 210 : 160, 1) } };
        });
        x.snack = { title: 'Whole milk (2 cups for {child}), banana', nutri: { adult: est(250, 1), child: est(330, 1) } };
        return x;
      });
      return { reply: 'Got it! Mama cooks Tuesday dinner.\\nHere is a week that covers iron and DHA for {child}.', chips: ['Looks good', 'Party Saturday'],
        people: [{ id: 'me', name: 'You', kind: 'adult-m' }, { id: 'mama', name: 'Mama', kind: 'adult-f' }, { id: 'child', name: '{child}', kind: 'toddler' }],
        marks: [{ date: input.week[1].date, meal: 'dinner', status: 'mama', note: 'sinigang' }],
        plan: { note: 'Fish twice, iron every day.', days: days } };
    }
    window.FCAndroid = {
      pcStatus: function () { return ls('test.pc.unpaired') === '1' ? '{"paired":false}' : '{"paired":true,"host":"192.168.1.20","name":"PC"}'; },
      pcRequest: function (id, op, a, b) {
        Promise.resolve().then(function () {
          if (ls('test.pc.down') === '1') return window.FCPcDone(id, false, "couldn't reach the PC at 192.168.1.20. Is the PC link running there, and the phone on the same Wi-Fi?");
          if (ls('test.pc.old') === '1' && op === 'post' && a === '/v1/ask') { pc.oldAsks = (pc.oldAsks || 0) + 1; return window.FCPcDone(id, false, 'unknown task'); }
          if (op === 'post' && a === '/v1/ask') {
            var body = JSON.parse(b), job = 'j' + pc.asks.length; pc.asks.push(body);
            pc.jobs[job] = body.task === 'cook-chat' ? answer(body.input)
              : body.task === 'cook-shop' ? { checked: '2026-12-09', stores: [{ name: (body.input.stores[0] || {}).name || 'Store A', items: [{ item: 'eggs', buy: '12 pack', price: 4.5 }] }], total: 4.5, why: 'Cheapest at Store A.' }
              : {};
            return window.FCPcDone(id, true, JSON.stringify({ job: job }));
          }
          if (op === 'get' && /^\\/v1\\/job/.test(a)) {
            var j = a.split('id=')[1];
            return window.FCPcDone(id, true, JSON.stringify({ state: 'done', answer: pc.jobs[j] }));
          }
          if (op === 'post' && a === '/v1/activity') return window.FCPcDone(id, true, '{"ok":true}');
          if (op === 'get' && a === '/v1/answers') {
            if (ls('test.pc.offline') === '1') { pc.offlineGetFallbacks = (pc.offlineGetFallbacks || 0) + 1; return window.FCPcDone(id, false, "couldn't reach the PC"); }
            pc.answerGets = (pc.answerGets || 0) + 1; return window.FCPcDone(id, true, JSON.stringify({ answers: window.__pcAnswers || {} }));
          }
          if (op === 'getAll' && a === '/v1/answers' && ls('test.pc.offline') === '1') return window.FCPcDone(id, false, "couldn't reach the PC");
          if (op === 'getAll' && a === '/v1/answers' && ls('test.pc.oldGetAll') === '1') { pc.getAllRejects = (pc.getAllRejects || 0) + 1; return window.FCPcDone(id, false, 'unknown request'); }
          // several paired PCs (getAll): the main one has nothing, the backup has the answers
          if (op === 'getAll' && a === '/v1/answers' && ls('test.pc.multi') === '1') { pc.answerGets = (pc.answerGets || 0) + 1; return window.FCPcDone(id, true, JSON.stringify([{ answers: {} }, { answers: window.__pcAnswers || {} }])); }
          if (op === 'getAll' && a === '/v1/answers' && ls('test.pc.oldapk') === '1') { pc.getAllFails = (pc.getAllFails || 0) + 1; return window.FCPcDone(id, false, 'unknown request'); }
          if (op === 'getAll' && a === '/v1/answers' && ls('test.pc.netfail') === '1') { pc.getAllFails = (pc.getAllFails || 0) + 1; return window.FCPcDone(id, false, 'No PC answered'); }
          window.FCPcDone(id, true, '{}');
        });
      },
      syncStatus: function () { return JSON.stringify({ configured: d.configured, name: 'wellness-sync.json', lastSync: 0, error: '', busy: false }); },
      syncRead: function (id) { Promise.resolve().then(function () { window.FCSyncDone(id, true, d.content); }); },
      syncWrite: function (id, text) { d.writes++; Promise.resolve().then(function () { d.content = text; ls('test.drive.content', text); window.FCSyncDone(id, true, ''); }); }
    };
  })();
`;

(async () => {
  // Monday 7 Dec 2026, 10:00
  const t = await W.open({ time: new Date(2026, 11, 7, 10, 0) });
  const { page, base } = t;
  await page.addInitScript(FAKE);
  await page.goto(base + '#home');
  const cook = () => page.evaluate(() => JSON.parse(localStorage.getItem('wl.cook.v1')));

  await t.step('Chat: starters, a message goes to the PC with the whole week, and the reply plans the week', async () => {
    await page.goto(base + '#cook/chat');
    await page.waitForSelector('#ck-chat-form');
    const chips = await page.$$eval('#ck-chat-chips [data-chat-chip]', (b) => b.map((x) => x.textContent));
    assert.ok(chips.length === 4 && chips.some((c) => /eat more of/.test(c)), chips.join('|'));
    await page.fill('#ck-chat-in', 'It is me, Mama and the baby. Mama cooks Tuesday dinner.');
    await page.click('#ck-chat-send');
    await page.waitForSelector('.ck-claude');
    const asks = await page.evaluate(() => window.__pc.asks.filter((a) => a.task === 'cook-chat'));
    assert.strictEqual(asks.length, 1);
    const inp = asks[0].input;
    assert.strictEqual(inp.week.length, 7); assert.strictEqual(inp.weekStart, '2026-12-07'); assert.strictEqual(inp.today, '2026-12-07');
    assert.ok(inp.messages.length === 1 && /Mama cooks Tuesday/.test(inp.messages[0].text) && inp.messages[0].who === 'him');
    assert.ok(inp.people.some((p) => p.id === 'child' && p.kind === 'toddler'));
    assert.ok(Array.isArray(inp.nutrition) && inp.nutrition.length === 3);
    const txt = await page.textContent('#ck-chat');
    assert.ok(/covers iron and DHA for your daughter/.test(txt) && !txt.includes('{child}'), txt);
    assert.ok(/Updated the week/.test(await page.textContent('#ck-chat-did')));
    assert.deepStrictEqual(await page.$$eval('#ck-chat-chips [data-chat-chip]', (b) => b.map((x) => x.textContent)), ['Looks good', 'Party Saturday']);
    const s = await cook();
    assert.strictEqual(s.plan.days['2026-12-08'].dinner.status, 'mama');
    assert.strictEqual(s.plan.days['2026-12-08'].dinner.note, 'sinigang');
    assert.strictEqual(s.plan.days['2026-12-09'].dinner.title, 'Claude dinner 09');
    assert.ok(s.planner.meals['2026-12-09|dinner'].child.dha === 150);
    assert.ok(/Whole milk/.test(s.planner.days['2026-12-10'].snack.title));
    assert.strictEqual(await page.$eval('#ck-chat-in', (e) => e.value), '');
  });

  await t.step('Week: nutrition bars and day squares per person; Mama and the baby differ', async () => {
    await page.goto(base + '#cook/week');
    await page.waitForSelector('#ck-nutri');
    const who = await page.$$eval('[data-chart-who]', (b) => b.map((x) => x.textContent + ':' + x.getAttribute('aria-pressed')));
    assert.strictEqual(who.length, 3, who.join());
    const bars = await page.$$eval('#ck-nutri [data-pbar]', (b) => b.map((x) => x.dataset.pbar));
    ['kcal', 'pro', 'iron', 'ca', 'vitd', 'dha', 'zinc', 'b12', 'fol', 'vita', 'na'].forEach((k) => assert.ok(bars.includes(k), k));
    const childPct = await page.$eval('[data-pbar="dha"] .ck-pbar-top .meta b', (e) => e.textContent);
    assert.ok(/%/.test(childPct));
    assert.ok(/Mama’s/.test(await page.textContent('#ck-nutri')), 'Mama’s dinner left out');
    assert.strictEqual(await page.$$eval('.ck-heat-row', (r) => r.length), 9);
    await page.click('.ck-heat-row:nth-child(2) .ck-heat-c:nth-child(4)');
    assert.ok(/Wed · Energy: \d+ of \d+ kcal/.test(await page.textContent('#ck-heat-tip')), await page.textContent('#ck-heat-tip'));
    // 559: day squares are keyboard-focusable with accessible names; focus / Enter / Space update #ck-heat-tip
    const heatA11y = await page.$$eval('.ck-heat-c', (cs) => ({
      n: cs.length,
      allFocusable: cs.every((c) => c.getAttribute('tabindex') === '0' && !!c.getAttribute('aria-label'))
    }));
    assert.deepStrictEqual(heatA11y, { n: 56, allFocusable: true });
    await page.focus('.ck-heat-row:nth-child(3) .ck-heat-c:nth-child(5)');
    assert.ok(/Thu · Protein: \d+ of \d+ g/.test(await page.textContent('#ck-heat-tip')), await page.textContent('#ck-heat-tip'));
    await page.evaluate(() => { document.getElementById('ck-heat-tip').textContent = 'reset'; });
    await page.keyboard.press('Enter');
    assert.ok(/Thu · Protein: \d+ of \d+ g/.test(await page.textContent('#ck-heat-tip')), await page.textContent('#ck-heat-tip'));
    await page.focus('.ck-heat-row:nth-child(4) .ck-heat-c:nth-child(6)');
    await page.evaluate(() => { document.getElementById('ck-heat-tip').textContent = 'reset'; });
    await page.keyboard.press('Space');
    assert.ok(/Fri · Iron: /.test(await page.textContent('#ck-heat-tip')), await page.textContent('#ck-heat-tip'));
    await page.click('[data-chart-who="mama"]');
    await page.waitForSelector('[data-chart-who="mama"][aria-pressed="true"]');
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-chart-who')), 'mama');
    assert.strictEqual((await cook()).planner.chartWho, 'mama');
  });

  await t.step('Week: Out all day, leftovers, guests, a note on an outing; the shopping list and chart follow', async () => {
    const before = (await page.evaluate(() => CookCore.shoppingList(JSON.parse(localStorage.getItem('wl.cook.v1')), new Date()))).length;
    await page.click('[data-wk-dayout="2026-12-12"]');
    await page.waitForSelector('[data-wk-dayout="2026-12-12"][aria-pressed="true"]');
    let s = await cook();
    ['breakfast', 'lunch', 'dinner'].forEach((m) => assert.strictEqual(s.plan.days['2026-12-12'][m].status, 'out'));
    assert.strictEqual(await page.$$eval('.ck-heat-out', (c) => c.length), 8, 'out shown in the squares');
    // leftovers of Wednesday's dinner for Thursday lunch
    await page.click('[data-wk-left="2026-12-10|lunch"]');
    await page.waitForSelector('[data-wk-left="2026-12-10|lunch"][aria-pressed="true"]');
    assert.ok((await page.textContent('[data-wk-slot="2026-12-10|lunch"]')).includes('Leftovers: Claude dinner 09'));
    s = await cook();
    assert.strictEqual(s.plan.days['2026-12-10'].lunch.from, '2026-12-09|dinner');
    // going back to cooking puts the planned lunch back
    await page.click('[data-wk-cook="2026-12-10|lunch"]');
    await page.waitForSelector('[data-wk-cook="2026-12-10|lunch"][aria-pressed="true"]');
    assert.strictEqual((await cook()).plan.days['2026-12-10'].lunch.title, 'Claude lunch 10');
    // a guest
    await page.click('[data-wk-guest="2026-12-11|dinner"]');
    await page.waitForSelector('[data-wk-unguest="2026-12-11|dinner"]');
    assert.ok((await page.textContent('[data-wk-slot="2026-12-11|dinner"]')).includes('+1 guest'));
    // 635: How to make it is scaled for the guest too
    assert.ok(/Scaled for:[^(]*\+1 guest \(×[\d.]+\)/.test(await page.textContent('[data-wk-slot="2026-12-11|dinner"]')), await page.textContent('[data-wk-slot="2026-12-11|dinner"]'));
    // out for one meal with a note
    await page.click('[data-wk-out="2026-12-13|lunch"]');
    await page.fill('[data-wk-note="2026-12-13|lunch"]', 'Tita’s birthday');
    await page.click('[data-wk-noteform="2026-12-13|lunch"] button');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('wl.cook.v1')).plan.days['2026-12-13'].lunch.note === 'Tita’s birthday');
    assert.ok((await page.textContent('[data-wk-slot="2026-12-13|lunch"]')).includes('Out / party: Tita’s birthday'));
    const after = (await page.evaluate(() => CookCore.shoppingList(JSON.parse(localStorage.getItem('wl.cook.v1')), new Date()))).length;
    assert.ok(after <= before, 'nothing added to the list by meals out');
    // Mama again turns it back to cooking
    await page.click('[data-wk-mama="2026-12-08|dinner"]');
    await page.waitForSelector('[data-wk-mama="2026-12-08|dinner"][aria-pressed="false"]');
    // the next message tells Claude about it
    const inp = await page.evaluate(() => CookPlan.chatInput(JSON.parse(localStorage.getItem('wl.cook.v1')), new Date()));
    assert.strictEqual(inp.week[5].outAllDay, true);
    assert.strictEqual(inp.week[6].lunch.status, 'out');
    assert.strictEqual(inp.week[4].dinner.guests, 1);
  });

  await t.step('Who is eating: add Lola, she gets her own chart; the baby can’t be renamed', async () => {
    await page.click('#ck-people summary');
    await page.fill('#ck-person-new', 'Lola');
    await page.selectOption('#ck-person-newkind', 'adult-f');
    await page.click('#ck-person-add button');
    await page.waitForSelector('[data-chart-who="lola"]');
    assert.strictEqual(await page.$eval('[data-person-name="child"]', (e) => e.readOnly), true);
    await page.click('[data-person-eats="lola"]');
    await page.waitForFunction(() => !document.querySelector('[data-chart-who="lola"]'));
    await page.click('[data-person-del="lola"]');
    await page.waitForFunction(() => !document.querySelector('[data-person="lola"]'));
  });

  await t.step('Week and Chat fit 320 px at text 1.3, every button at least 44 px tall', async () => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'dark', textSize: 1.3 })); WL.applyLook(); });
    for (const h of ['#cook/week', '#cook/chat']) {
      await page.goto(base + h); await page.waitForTimeout(50);
      const r = await page.evaluate(() => ({
        over: document.documentElement.scrollWidth - window.innerWidth,
        small: Array.from(document.querySelectorAll('#view button, #view .chip, #view .btn, #view .subnav a')).filter((e) => e.offsetParent !== null)
          .map((e) => ({ t: e.textContent.trim().slice(0, 20), h: Math.round(e.getBoundingClientRect().height), w: Math.round(e.getBoundingClientRect().width) })).filter((x) => x.h < 44 || x.w < 44)
      }));
      assert.strictEqual(r.over, 0, h + ' overflows ' + r.over);
      assert.deepStrictEqual(r.small, [], h + ' ' + JSON.stringify(r.small));
    }
    await page.setViewportSize({ width: 360, height: 760 });
  });

  await t.step('Chat: a garbled reply says so; the PC down queues for the cloud, one at a time, and the cloud answer lands', async () => {
    await page.goto(base + '#cook/chat');
    await page.waitForSelector('#ck-chat-form');
    await page.fill('#ck-chat-in', 'garble please');
    await page.click('#ck-chat-send');
    await page.waitForSelector('.ck-claude.ck-err');
    // 564: an error as the last word offers Ask again, which sends the chat again
    await page.waitForSelector('#ck-chat-again');
    const asksBefore = await page.evaluate(() => window.__pc.asks.length);
    // 595: tapped twice quickly (the second tap lands on the old button): one request
    await page.$eval('#ck-chat-again', (b) => { b.click(); b.click(); });
    await page.waitForFunction((n) => window.__pc.asks.length === n + 1, asksBefore);
    await page.waitForTimeout(300);
    assert.strictEqual(await page.evaluate(() => window.__pc.asks.length), asksBefore + 1, 'one request for a double tap');
    await page.waitForFunction(() => document.querySelectorAll('.ck-claude.ck-err').length === 2);
    assert.strictEqual(await page.$$eval('#ck-chat .ck-err-old', (e) => e.length), 0, 'no reply since: nothing folded yet');
    await page.evaluate(() => localStorage.setItem('test.pc.down', '1'));
    await page.fill('#ck-chat-in', 'Party Saturday after all');
    await page.click('#ck-chat-send');
    await page.waitForSelector('#ck-chat-wait');
    assert.ok(/within the hour/.test(await page.textContent('#ck-chat-wait')), await page.textContent('#ck-chat-wait'));
    await page.waitForFunction(() => (JSON.parse(window.__drive.content || '{}').requests || []).some((r) => r.task === 'cook-chat'));
    // a second message while it waits replaces the queued one (it carries the whole chat)
    await page.fill('#ck-chat-in', 'And Lola comes Sunday');
    await page.click('#ck-chat-send');
    await page.waitForFunction(() => { const r = (JSON.parse(window.__drive.content || '{}').requests || []).filter((x) => x.task === 'cook-chat'); return r.length === 1 && r[0].input.messages.some((m) => /Lola comes Sunday/.test(m.text)); });
    const req = (await page.evaluate(() => JSON.parse(window.__drive.content).requests)).find((r) => r.task === 'cook-chat');
    assert.ok(!req.input.messages.some((m) => /garbled/.test(m.text)), 'error lines are not sent');
    await page.evaluate((id) => {
      const f = JSON.parse(window.__drive.content);
      f.answers = { [id]: { task: 'cook-chat', answer: { reply: 'Saturday is a party, so Sunday gets salmon.', marks: [{ date: '2026-12-12', meal: 'day', status: 'out', note: 'party' }] } } };
      window.__drive.content = JSON.stringify(f); return WL.driveSync.sync();
    }, req.id);
    await page.waitForFunction(() => /Sunday gets salmon/.test(document.querySelector('#ck-chat').textContent));
    assert.strictEqual(await page.$('#ck-chat-wait'), null);
    // 564: the two garbled errors before that answer fold away; no Ask again under a good answer
    assert.strictEqual(await page.$$eval('#ck-chat .ck-err-old', (e) => e.length), 2);
    assert.strictEqual(await page.$$eval('#ck-chat .ck-claude.ck-err', (e) => e.length), 0);
    assert.strictEqual(await page.$('#ck-chat-again'), null);
    assert.strictEqual((await cook()).planner.waiting, null);
    await page.evaluate(() => localStorage.removeItem('test.pc.down'));
  });

  await t.step('562: a PC link too old for the chat ("unknown task") sends it to the cloud and says how to update', async () => {
    await page.evaluate(() => localStorage.setItem('test.pc.old', '1'));
    await page.goto(base + '#cook/chat');
    await page.waitForSelector('#ck-chat-form');
    await page.fill('#ck-chat-in', 'Plan my week with me');
    await page.click('#ck-chat-send');
    await page.waitForSelector('#ck-chat-wait');
    const txt = await page.textContent('#ck-chat-wait');
    assert.ok(/older version/.test(txt) && /Set up PC link\.bat/.test(txt) && /^.*This will be answered by the next cloud run/.test(txt), txt);
    assert.ok(!/isn’t answering/.test(txt), 'not "isn’t answering": the PC answered');
    assert.ok(!/unknown task/.test(await page.textContent('#ck-chat')), 'no bare "unknown task" bubble');
    await page.waitForFunction(() => (JSON.parse(window.__drive.content || '{}').requests || []).some((r) => r.task === 'cook-chat' && r.input.messages.some((m) => /Plan my week with me/.test(m.text))));
    assert.strictEqual(await page.evaluate(() => window.__pc.oldAsks), 1);
    // after a reload the note is still there (kept with the waiting request)
    await page.reload(); await page.waitForSelector('#ck-chat-wait');
    assert.ok(/older version/.test(await page.textContent('#ck-chat-wait')));
    await page.click('#ck-chat-wait [data-cloud-cancel]');
    await page.evaluate(() => localStorage.removeItem('test.pc.old'));
    await page.waitForFunction(() => !document.getElementById('ck-chat-wait'));
  });

  await t.step('Chat: an answer the cloud left on the PC arrives through the PC link (Check now)', async () => {
    await page.evaluate(() => localStorage.setItem('test.pc.down', '1'));
    await page.fill('#ck-chat-in', 'What about Sunday lunch?');
    await page.click('#ck-chat-send');
    await page.waitForSelector('#ck-chat-check');
    const req = (await page.evaluate(() => JSON.parse(window.__drive.content).requests)).find((r) => r.task === 'cook-chat');
    await page.evaluate(() => localStorage.removeItem('test.pc.down'));
    await page.evaluate((id) => { window.__pcAnswers = { [id]: { task: 'cook-chat', answer: { reply: 'Sunday lunch: sardine pasta, soft for {child}.' } } }; }, req.id);
    await page.click('#ck-chat-check');
    await page.waitForFunction(() => /sardine pasta/.test(document.querySelector('#ck-chat').textContent));
    assert.strictEqual((await cook()).planner.waiting, null);
    // taken once: the next sync acks it for the cloud run
    assert.ok((await page.evaluate(() => WL.driveSync.acked())).includes(req.id));
  });

  await t.step('A message the scheduled run sends on its own (left on the PC) reaches the chat; Home says so', async () => {
    await page.evaluate(() => localStorage.setItem('test.pc.multi', '1')); // from here: two PCs, the answer on the backup
    await page.goto(base + '#home');
    await page.evaluate(() => { window.__pcAnswers = { 'cc-2026-12-07': { task: 'cook-chat', at: new Date().toISOString(), answer: { reply: 'Good morning! Who is eating this week?', chips: ['Same as last week'] } } }; });
    await page.evaluate(() => WL.pc.pcAnswers(true));
    await page.waitForFunction(() => /Who is eating this week/.test(JSON.stringify(JSON.parse(localStorage.getItem('wl.cook.v1')).planner.chat)));
    assert.strictEqual((await cook()).planner.unread, true);
    await page.reload(); await page.waitForSelector('#ck-home-chat');
    await page.click('#ck-home-chat');
    await page.waitForSelector('#ck-chat-form');
    assert.ok((await page.textContent('#ck-chat')).includes('Who is eating this week?'));
    assert.strictEqual((await cook()).planner.unread, false);
    // taken once only
    await page.evaluate(() => WL.pc.pcAnswers(true));
    const n = (await cook()).planner.chat.filter((m) => /Who is eating this week/.test(m.text)).length;
    assert.strictEqual(n, 1);
  });

  await t.step('569: a leftover slot with no recipe (from a Claude plan) takes Swap, the statuses and the day log without errors', async () => {
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      s.plan.days['2026-12-09'].lunch = { recipeId: null, title: 'Leftover Cantonese chicken with rice', status: 'planned', note: '', leftover: true };
      localStorage.setItem('wl.cook.v1', JSON.stringify(s)); WL.modules.cook.reload();
    });
    const slot = '[data-wk-slot="2026-12-09|lunch"]';
    await page.goto(base + '#cook'); await page.goto(base + '#cook/week'); await page.waitForSelector(slot);
    assert.ok(/Leftover Cantonese chicken/.test(await page.textContent(slot)));
    for (const sel of ['[data-wk-mama]', '[data-wk-cook]', '[data-wk-skip]', '[data-wk-cook]', '[data-wk-swap]']) {
      await page.click(slot + ' ' + sel); await page.waitForTimeout(60);
    }
    const l = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.cook.v1')).plan.days['2026-12-09'].lunch);
    assert.ok(l.recipeId && l.status === 'planned' && !/Cantonese/.test(l.title), JSON.stringify(l));
    await page.click('[data-wk-logday]');
    await page.waitForSelector('#ck-log-daybar');
    assert.deepStrictEqual(t.errors, []);
  });

  await t.step('573: a lunch tapped Leftovers shows the reheat card, not the full recipe scaled again', async () => {
    const slot = '[data-wk-slot="2026-12-10|lunch"]';
    await page.goto(base + '#cook'); await page.goto(base + '#cook/week'); await page.waitForSelector(slot);
    await page.click(slot + ' [data-wk-left]'); await page.waitForTimeout(80);
    const txt = await page.textContent(slot);
    assert.ok(/Reheat/.test(txt) && !/Scaled for|Ingredients:/.test(txt), txt.slice(0, 400));
    await page.click(slot + ' [data-wk-cook]'); await page.waitForTimeout(80);
    assert.ok(!/Reheat/.test(await page.textContent(slot)));
  });

  await t.step('A backup round trip keeps the planner (chat, people, estimates, days out)', async () => {
    const r = await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1')), v = CookCore.validate(JSON.parse(JSON.stringify(s)));
      return { chat: v.planner.chat.length === s.planner.chat.length, people: v.planner.people.length, meals: Object.keys(v.planner.meals).length === Object.keys(s.planner.meals).length,
        out: v.planner.days['2026-12-12'].out, sat: v.plan.days['2026-12-12'].dinner.status };
    });
    assert.deepStrictEqual(r, { chat: true, people: 3, meals: true, out: true, sat: 'out' });
    assert.deepStrictEqual(t.errors, []);
  });

  await t.step('567: untouched past days show as "not counted" until marked Cook or logged', async () => {
    // Advance to Wednesday 9 Dec 2026 on a fresh offline week: Mon 7 & Tue 8 are untouched past days
    await page.clock.setFixedTime(new Date(2026, 11, 9, 10, 0));
    await page.evaluate(() => { localStorage.setItem('wl.cook.v1', JSON.stringify(CookCore.defaults())); WL.modules.cook.reload(); });
    await page.goto(base + '#cook'); await page.goto(base + '#cook/week');
    await page.waitForSelector('#ck-nutri');
    const monTip = await page.$eval('.ck-heat-row:nth-child(2) .ck-heat-c:nth-child(2)', (e) => ({ cls: e.className, heat: e.getAttribute('data-heat'), txt: e.textContent }));
    assert.ok(monTip.cls.includes('ck-heat-none') && /Mon · Energy: not counted/.test(monTip.heat) && monTip.txt === '–', JSON.stringify(monTip));
    assert.ok(/6 earlier, not counted/.test(await page.textContent('#ck-nutri')), await page.textContent('#ck-nutri'));
    assert.strictEqual(await page.getAttribute('[data-wk-cook="2026-12-07|dinner"]', 'aria-pressed'), 'false');
    // Tapping Cook on Monday dinner counts Monday dinner and updates the heatmap square & summary
    await page.click('[data-wk-cook="2026-12-07|dinner"]');
    await page.waitForSelector('[data-wk-cook="2026-12-07|dinner"][aria-pressed="true"]');
    const monAfter = await page.$eval('.ck-heat-row:nth-child(2) .ck-heat-c:nth-child(2)', (e) => ({ cls: e.className, heat: e.getAttribute('data-heat') }));
    assert.ok(!monAfter.cls.includes('ck-heat-none') && /Mon · Energy: \d+ of \d+ kcal/.test(monAfter.heat), JSON.stringify(monAfter));
    assert.ok(/5 earlier, not counted/.test(await page.textContent('#ck-nutri')), await page.textContent('#ck-nutri'));
    // Logging Tuesday breakfast counts Tuesday too
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      CookCore.logMe(s, { date: '2026-12-08', meal: 'breakfast', text: 'Oatmeal' }, new Date());
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
    });
    await page.reload();
    await page.waitForSelector('#ck-nutri');
    const tueAfter = await page.$eval('.ck-heat-row:nth-child(2) .ck-heat-c:nth-child(3)', (e) => ({ cls: e.className, heat: e.getAttribute('data-heat') }));
    assert.ok(!tueAfter.cls.includes('ck-heat-none') && /Tue · Energy: \d+ of \d+ kcal/.test(tueAfter.heat), JSON.stringify(tueAfter));
    assert.ok(/4 earlier, not counted/.test(await page.textContent('#ck-nutri')), await page.textContent('#ck-nutri'));
    assert.deepStrictEqual(t.errors, []);
  });

  await t.step('605: Claude week with "x2" / bracketed / slash names: How to make it (fmtQty) and shopping list agree (one line per food, right amount)', async () => {
    await page.clock.setFixedTime(new Date(2026, 11, 9, 10, 0)); // Wed 9 Dec 2026
    await page.evaluate(() => {
      const now = new Date(2026, 11, 9, 10, 0);
      const s = CookCore.defaults();
      CookCore.ensureWeekPlan(s, now);
      CookPlan.applyChat(s, {
        reply: 'Two easy dinners with salmon, onions, and sitaw.',
        plan: {
          days: [
            {
              date: '2026-12-09',
              dinner: {
                title: 'Garlic salmon & sitaw', mins: 20, steps: ['Cook salmon and beans'],
                ingredients: [
                  { name: 'salmon fillets x2', qty: 2, unit: 'pcs', cat: 'meat' },
                  { name: 'onions (medium)', qty: 1, unit: 'pcs', cat: 'produce' },
                  { name: 'sitaw / long beans', qty: 200, unit: 'g', cat: 'produce' }
                ]
              }
            },
            {
              date: '2026-12-10',
              dinner: {
                title: 'Ginger salmon stir-fry', mins: 20, steps: ['Stir-fry salmon, onion, and long beans'],
                ingredients: [
                  { name: 'salmon fillets', qty: 2, unit: '', cat: 'meat' },
                  { name: 'onion', qty: 2, unit: 'pcs', cat: 'produce' },
                  { name: 'long beans', qty: 150, unit: 'g', cat: 'produce' }
                ]
              }
            }
          ]
        }
      }, now, now.toISOString());
      CookCore.weekDays(now).forEach((d) => {
        if (d < '2026-12-09') return;
        CookCore.MEALS.forEach((m) => {
          if (m === 'dinner' && (d === '2026-12-09' || d === '2026-12-10')) return;
          CookCore.markSlot(s, d, m, 'skipped', '', now);
        });
      });
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
    });
    await page.goto(base + '#cook'); await page.goto(base + '#cook/week');
    await page.waitForSelector('[data-wk-slot="2026-12-09|dinner"] summary');
    await page.click('[data-wk-slot="2026-12-09|dinner"] summary');
    const wedTxt = await page.textContent('[data-wk-slot="2026-12-09|dinner"]');
    assert.ok(wedTxt.includes('2 salmon fillets') && !wedTxt.includes('x2'), 'How to make it cleans x2: ' + wedTxt);
    assert.ok(wedTxt.includes('1 onion (medium)') && wedTxt.includes('200 g sitaw / long beans'), wedTxt);
    await page.click('[data-wk-slot="2026-12-10|dinner"] summary');
    const thuTxt = await page.textContent('[data-wk-slot="2026-12-10|dinner"]');
    assert.ok(thuTxt.includes('2 salmon fillets') && thuTxt.includes('2 onion') && thuTxt.includes('150 g long beans'), thuTxt);
    await page.goto(base + '#cook/pantry');
    await page.waitForSelector('#ck-shop li');
    const shopRows = await page.$$eval('#ck-shop li', (els) => els.map((e) => e.textContent.trim()));
    assert.strictEqual(shopRows.length, 3, 'exactly 3 merged shopping lines: ' + JSON.stringify(shopRows));
    const allShop = shopRows.join(' | ');
    assert.ok(allShop.includes('4 salmon fillets') && !allShop.includes('x2'), 'merged salmon without x2: ' + allShop);
    assert.ok(allShop.includes('3 onions (medium)'), 'merged onions: ' + allShop);
    assert.ok(allShop.includes('350 g sitaw / long beans'), 'merged sitaw / long beans: ' + allShop);
    assert.deepStrictEqual(t.errors, []);
  });

  await t.step('639: older shortened chat messages show (shortened) while the newest 30 stay whole', async () => {
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      s.planner.chat = [];
      const now = new Date('2026-12-09T18:00:00');
      const longTxt = 'plan '.repeat(300).trim();
      for (let i = 0; i < 32; i++) CookPlan.addMessage(s, i % 2 ? 'claude' : 'me', 'm' + i + ' ' + longTxt, new Date(now.getTime() + i * 6e4));
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
    });
    await page.goto(base + '#cook/chat');
    await page.waitForSelector('#ck-chat .ck-cut');
    const cuts = await page.$$eval('#ck-chat .ck-cut', (els) => els.map((e) => e.textContent.trim()));
    assert.deepStrictEqual(cuts, ['(shortened)', '(shortened)']);
    const first = await page.textContent('#ck-chat li:first-child');
    const last = await page.textContent('#ck-chat li:last-child');
    assert.ok(first.includes('(shortened)') && !last.includes('(shortened)'), 'only older messages show (shortened)');
    const cutColors = await page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.color = 'var(--soft)';
      document.body.appendChild(probe);
      const soft = getComputedStyle(probe).color;
      probe.remove();
      const claudeMsg = document.querySelector('#ck-chat .ck-claude');
      const claudeCut = document.querySelector('#ck-chat .ck-claude .ck-cut');
      return {
        soft: soft,
        msgInk: getComputedStyle(claudeMsg).color,
        cutInk: getComputedStyle(claudeCut).color
      };
    });
    assert.strictEqual(cutColors.cutInk, cutColors.soft, 'ck-cut resolves to --soft: ' + JSON.stringify(cutColors));
    assert.notStrictEqual(cutColors.cutInk, cutColors.msgInk, 'ck-cut does not fall back to message ink: ' + JSON.stringify(cutColors));
    assert.deepStrictEqual(t.errors, []);
  });

  await t.step('647: a breakfast Claude gave the day\'s snack food shows only its own ingredients; the rest is on a "for the day" line and the list says snacks', async () => {
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      const now = new Date(), day = CookCore.iso(now);
      CookPlan.applyChat(s, { reply: 'ok', marks: [{ date: day, meal: 'breakfast', status: 'cook' }], plan: { days: [{ date: day, breakfast: { title: 'Scrambled eggs, toast & mandarins', babyNote: 'Mandarin segments cut in half.',
        steps: ['Whisk the eggs with a splash of milk.', 'Melt the butter.', 'Toast the bread.'],
        ingredients: [{ name: 'eggs', qty: 4, unit: 'pcs', cat: 'dairy' }, { name: 'whole-grain bread', qty: 4, unit: 'slices', cat: 'pantry' }, { name: 'butter', qty: 1, unit: 'tbsp', cat: 'dairy' },
          { name: 'mandarins', qty: 2, unit: 'pcs', cat: 'produce' }, { name: 'whole milk', qty: 0.25, unit: 'cups', cat: 'dairy' }, { name: 'cheddar', qty: 30, unit: 'g', cat: 'dairy' }, { name: 'avocados', qty: 1, unit: 'pcs', cat: 'produce' }] } }] } }, now);
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
    });
    await page.goto(base + '#home'); await page.goto(base + '#cook');
    await page.waitForSelector('[data-ck-meal="breakfast"]');
    await page.waitForSelector('[data-ck-meal="breakfast"] .ck-day-extra', { state: 'attached' });
    const card = await page.textContent('[data-ck-meal="breakfast"]');
    const ingLine = card.split('Ingredients:')[1].split('Also on the shopping list')[0];
    assert.ok(/eggs/.test(ingLine) && /mandarins/.test(ingLine) && !/cheddar|avocado/.test(ingLine), ingLine);
    assert.ok(/Also on the shopping list for the day \(snacks, not this dish\):[^.]*cheddar[^.]*avocado/.test(card), card);
    await page.goto(base + '#cook/pantry'); await page.waitForSelector('#ck-shop');
    const shop = await page.textContent('#ck-shop');
    assert.ok(/cheddar[^·]*·[^·]*·\s*for snacks \w{3}/.test(shop) || /cheddar.{0,80}for snacks/.test(shop), shop.slice(0, 800));
    assert.deepStrictEqual(t.errors, []);
  });

  await t.step('645: + guest button is hidden and adds no extra amounts on Leftovers, batch leftover, Mama, Out, and Skip slots', async () => {
    await page.evaluate(() => {
      const now = new Date('2026-12-09T18:00:00');
      const s = CookCore.defaults();
      CookCore.ensureWeekPlan(s, now);
      CookCore.applyAiPlan(s, {
        days: [{
          date: '2026-12-10',
          dinner: { title: 'Garlic chicken', mins: 25, steps: ['Cook chicken'], ingredients: [{ name: 'chicken thighs', qty: 400, unit: 'g', cat: 'meat' }] }
        }]
      }, now, now.toISOString());
      CookCore.weekDays(now).forEach((d) => {
        if (d < '2026-12-09') return;
        CookCore.MEALS.forEach((m) => {
          if (d === '2026-12-10' && m === 'dinner') return;
          CookCore.markSlot(s, d, m, 'skipped', '', now);
        });
      });
      // Also make Friday lunch a batch leftover slot
      s.plan.days['2026-12-11'].lunch = { recipeId: s.plan.days['2026-12-10'].dinner.recipeId, title: 'Garlic chicken', status: 'planned', note: '', leftover: true };
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
    });
    const slot = '[data-wk-slot="2026-12-10|dinner"]';
    const batchLeft = '[data-wk-slot="2026-12-11|lunch"]';
    await page.goto(base + '#cook/week');
    await page.waitForSelector(slot + ' [data-wk-guest]');
    // Batch leftover has no + guest button
    assert.strictEqual(await page.$(batchLeft + ' [data-wk-guest]'), null, 'batch leftover hides + guest');
    // Add 2 guests on Thursday planned dinner -> shopping list scales up (400 g * 2 = 800 g)
    await page.click(slot + ' [data-wk-guest]');
    await page.click(slot + ' [data-wk-guest]');
    await page.waitForFunction((sel) => /\+2 guests/.test(document.querySelector(sel).textContent), slot);
    const shopQty = () => page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      const it = CookCore.shoppingList(s, new Date('2026-12-09T18:00:00')).find((x) => /chicken/i.test(x.name));
      return it ? it.qty : 0;
    });
    assert.strictEqual(await shopQty(), 800, 'planned dinner with +2 guests scales to 800 g');
    // Switch to Mama, Out, Leftovers, Skip -> + guest / - / guest badge hidden, shopping list adds 0, guestsFor === 0
    for (const btn of ['[data-wk-mama]', '[data-wk-out]', '[data-wk-left]', '[data-wk-skip]']) {
      await page.click(slot + ' ' + btn);
      await page.waitForTimeout(50);
      assert.strictEqual(await page.$(slot + ' [data-wk-guest]'), null, btn + ' hides + guest');
      assert.strictEqual(await page.$(slot + ' [data-wk-unguest]'), null, btn + ' hides - guest');
      assert.ok(!/\+2 guests/.test(await page.textContent(slot)), btn + ' hides guest badge');
      assert.strictEqual(await shopQty(), 0, btn + ' adds no shopping list amounts');
      assert.strictEqual(await page.evaluate(() => CookCore.guestsFor(JSON.parse(localStorage.getItem('wl.cook.v1')), '2026-12-10', 'dinner')), 0, btn + ' guestsFor is 0');
    }
    // Switching back to Cook restores + guest
    await page.click(slot + ' [data-wk-cook]');
    await page.waitForSelector(slot + ' [data-wk-guest]');
    assert.deepStrictEqual(t.errors, []);
  });

  await t.step('648: breakfast with "a splash of milk" when snack names milk shows "a splash of whole milk" in dish and 2 cups in the day line', async () => {
    await page.evaluate(() => {
      const s = CookCore.defaults();
      const now = new Date('2026-12-09T18:00:00'), day = CookCore.iso(now);
      CookPlan.applyChat(s, {
        reply: 'ok',
        plan: { days: [{
          date: day,
          breakfast: {
            title: 'Scrambled eggs & toast',
            steps: ['Whisk the eggs with a splash of milk.', 'Toast the bread.'],
            ingredients: [
              { name: 'eggs', qty: 4, unit: 'pcs', cat: 'dairy' },
              { name: 'bread', qty: 4, unit: 'slices', cat: 'pantry' },
              { name: 'whole milk', qty: 2, unit: 'cups', cat: 'dairy' }
            ]
          },
          snack: { title: '{child}: pear slices, whole milk' }
        }] }
      }, now);
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
    });
    await page.goto(base + '#home'); await page.goto(base + '#cook');
    await page.waitForSelector('[data-ck-meal="breakfast"] .ck-day-extra', { state: 'attached' });
    const card = await page.textContent('[data-ck-meal="breakfast"]');
    const ingLine = card.split('Ingredients:')[1].split('Also on the shopping list')[0];
    assert.ok(/a splash of whole milk/.test(ingLine) && !/2 cups whole milk/.test(ingLine), ingLine);
    assert.ok(/Also on the shopping list for the day \(snacks, not this dish\):[^.]*2 cups whole milk/.test(card), card);
    assert.deepStrictEqual(t.errors, []);
  });

  await t.step('650: after a cook-chat answer plans a week, Check prices at my stores shows once stores are set and starts cook-shop in one tap', async () => {
    await page.evaluate(() => {
      const s = CookCore.defaults();
      CookCore.ensureWeekPlan(s, new Date('2026-12-09T18:00:00'));
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
    });
    // Without stores set: planning via chat does NOT show #ck-chat-price
    await page.goto(base + '#cook/chat');
    await page.waitForSelector('#ck-chat-in');
    await page.fill('#ck-chat-in', 'Plan this week for us');
    await page.click('#ck-chat-send');
    await page.waitForSelector('#ck-chat-did');
    assert.strictEqual(await page.$('#ck-chat-price'), null, 'hidden when no stores are configured');
    // Set stores and reload: #ck-chat-price now appears under the planned reply (survives reload)
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      CookShop.setStores(s, [{ name: 'Store A', worth: 0 }]);
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
    });
    await page.reload();
    await page.waitForSelector('#ck-chat-price');
    const h = await page.$eval('#ck-chat-price', (e) => Math.round(e.getBoundingClientRect().height));
    assert.ok(h >= 44, '#ck-chat-price >= 44 px: ' + h);
    // A chat-only reply without a new plan hides #ck-chat-price
    await page.fill('#ck-chat-in', 'just-chat question');
    await page.click('#ck-chat-send');
    await page.waitForFunction(() => /no plan changes/.test(document.querySelector('#ck-chat').textContent));
    assert.strictEqual(await page.$('#ck-chat-price'), null, 'hidden when latest reply did not plan a week');
    // A new planned reply shows #ck-chat-price again, and tapping it runs cook-shop and opens #cook/pantry with results
    await page.fill('#ck-chat-in', 'Plan this week again');
    await page.click('#ck-chat-send');
    await page.waitForSelector('#ck-chat-price');
    await page.click('#ck-chat-price');
    await page.waitForSelector('#ck-price-res');
    assert.strictEqual(await page.evaluate(() => location.hash), '#cook/pantry');
    assert.ok(/Buy it all at Store A · about \$4\.50/.test(await page.textContent('#ck-price-res')));
    assert.ok(await page.evaluate(() => window.__pc.asks.some((a) => a.task === 'cook-shop')), 'cook-shop task fired');
    assert.deepStrictEqual(t.errors, []);
  });
  await t.step('662: pcAnswers falls back to GET on "unknown request" from older APK and skips fallback on real errors', async () => {
    const out = await page.evaluate(async () => {
      localStorage.removeItem('test.pc.multi');
      localStorage.setItem('test.pc.oldapk', '1');
      window.__pcAnswers = { 'cc-662-old': { task: 'cook-chat', at: new Date().toISOString(), answer: { reply: 'Old APK fallback answer.' } } };
      const getsBefore = window.__pc.answerGets || 0;
      const failsBefore = window.__pc.getAllFails || 0;
      const n1 = await WL.pc.pcAnswers(true);
      const getsMid = window.__pc.answerGets || 0;
      const failsMid = window.__pc.getAllFails || 0;

      localStorage.removeItem('test.pc.oldapk');
      localStorage.setItem('test.pc.netfail', '1');
      const n2 = await WL.pc.pcAnswers(true);
      const getsAfter = window.__pc.answerGets || 0;
      const failsAfter = window.__pc.getAllFails || 0;
      localStorage.removeItem('test.pc.netfail');
      return { n1, n2, getsBefore, getsMid, getsAfter, failsBefore, failsMid, failsAfter };
    });
    assert.strictEqual(out.n1, 1, JSON.stringify(out));
    assert.strictEqual(out.failsMid, out.failsBefore + 1, JSON.stringify(out));
    assert.strictEqual(out.getsMid, out.getsBefore + 1, 'falls back to single GET: ' + JSON.stringify(out));
    assert.strictEqual(out.n2, 0, 'real error resolves cleanly to 0: ' + JSON.stringify(out));
    assert.strictEqual(out.failsAfter, out.failsMid + 1, JSON.stringify(out));
    assert.strictEqual(out.getsAfter, out.getsMid, 'real error skips fallback GET: ' + JSON.stringify(out));
  });

  await t.step('664: batch leftover nutrition counts in week chart and marking Mama updates source Cook for N days + shopping list', async () => {
    await page.evaluate(() => {
      const s = CookCore.defaults(), now = new Date('2026-12-09T10:00:00');
      const days = CookCore.weekDays(now);
      CookPlan.applyChat(s, {
        reply: 'Monggo dinner + next-day leftover lunch.',
        plan: { days: [
          {
            date: '2026-12-09',
            dinner: {
              title: 'Ginisang monggo test',
              steps: ['Simmer'],
              ingredients: [{ name: 'mung beans', qty: 200, unit: 'g', cat: 'pantry' }],
              nutri: { adult: { kcal: 500, pro: 30, carb: 60, fat: 14, fib: 10, iron: 4, ca: 100, vitc: 20, k: 700 } }
            }
          },
          { date: '2026-12-10', lunch: { title: 'Leftovers: Ginisang monggo test', leftover: true, steps: ['Reheat'] } }
        ] }
      }, now);
      const keep = ['2026-12-09|dinner', '2026-12-10|lunch'];
      for (const d of days) for (const m of CookCore.MEALS) if (keep.indexOf(d + '|' + m) < 0) CookCore.markSlot(s, d, m, 'skipped', '', now);
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
    });
    await page.goto(base + '#cook/week');
    await page.waitForSelector('[data-wk-slot="2026-12-09|dinner"]');
    assert.ok(/Cook for 2 days/.test(await page.textContent('[data-wk-slot="2026-12-09|dinner"]')));
    const thuKcal = await page.evaluate(() => CookPlan.slotEstimate(JSON.parse(localStorage.getItem('wl.cook.v1')), '2026-12-10', 'lunch', 'adult-m'));
    assert.ok(thuKcal && thuKcal.est.kcal === 500, JSON.stringify(thuKcal));
    const wn = await page.evaluate(() => CookPlan.weekNutrition(JSON.parse(localStorage.getItem('wl.cook.v1')), 'me', new Date('2026-12-07T10:00:00')));
    assert.strictEqual(wn.counted, 2, 'both source and leftover count in week nutrition');
    assert.strictEqual(wn.bars.find((b) => b.key === 'kcal').val, 1000, 'leftover contributes 500 kcal on top of source 500 kcal');
    const qBefore = await page.evaluate(() => CookCore.shoppingList(JSON.parse(localStorage.getItem('wl.cook.v1')), new Date('2026-12-09T10:00:00')).find((x) => x.name === 'mung beans').qty);

    // Tapping Mama on Thursday leftover lunch clears "Cook for 2 days" on Wednesday dinner and halves shopping quantity
    await page.click('[data-wk-mama="2026-12-10|lunch"]');
    await page.waitForFunction(() => !/Cook for 2 days/.test(document.querySelector('[data-wk-slot="2026-12-09|dinner"]').textContent));
    const qAfter = await page.evaluate(() => CookCore.shoppingList(JSON.parse(localStorage.getItem('wl.cook.v1')), new Date('2026-12-09T10:00:00')).find((x) => x.name === 'mung beans').qty);
    assert.strictEqual(qBefore, qAfter * 2, 'shopping quantity halved: ' + qBefore + ' -> ' + qAfter);

    // Tapping Cook back restores "Cook for 2 days"
    await page.click('[data-wk-cook="2026-12-10|lunch"]');
    await page.waitForFunction(() => /Cook for 2 days/.test(document.querySelector('[data-wk-slot="2026-12-09|dinner"]').textContent));
    assert.deepStrictEqual(t.errors, []);
  });

  await t.step('668: in-flight askAiPlan, askPhotoCheck, and #ck-chat-check settling after leaving #cook never overwrite #home', async () => {
    const png1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');
    await page.evaluate(() => {
      window.__origAsk668 = WL.pc.ask;
      window.__held668 = [];
      WL.pc.ask = function (task, inp) {
        if (task === 'cook-plan' || task === 'cook-photo') {
          return new Promise((resolve, reject) => { window.__held668.push({ task, resolve, reject }); });
        }
        return window.__origAsk668.apply(this, arguments);
      };
    });

    // 1. In-flight cook-plan settles (resolve + reject) after navigating away to #home
    await page.goto(base + '#cook/week');
    await page.waitForSelector('#ck-ai-plan');
    await page.click('#ck-ai-plan');
    await page.waitForFunction(() => window.__held668.some((x) => x.task === 'cook-plan'));
    await page.goto(base + '#home');
    await page.waitForSelector('.home-card');
    await page.evaluate(() => { window.__held668.shift().resolve({ bad: true }); });
    await page.waitForTimeout(40);
    assert.strictEqual(await page.evaluate(() => location.hash), '#home');
    assert.ok(await page.$('.home-card'), '#home stays rendered after cook-plan resolve');
    assert.strictEqual(await page.$('#ck-regen'), null, '#cook/week did not overwrite #home on resolve');

    await page.goto(base + '#cook/week');
    await page.waitForSelector('#ck-ai-plan');
    await page.click('#ck-ai-plan');
    await page.waitForFunction(() => window.__held668.some((x) => x.task === 'cook-plan'));
    await page.goto(base + '#home');
    await page.waitForSelector('.home-card');
    await page.evaluate(() => { window.__held668.shift().reject({ message: 'offline error' }); });
    await page.waitForTimeout(40);
    assert.ok(await page.$('.home-card'), '#home stays rendered after cook-plan reject');
    assert.strictEqual(await page.$('#ck-regen'), null, '#cook/week did not overwrite #home on reject');

    // 2. In-flight cook-photo settles (resolve + reject) after navigating away to #home
    await page.goto(base + '#cook/pantry');
    await page.waitForSelector('#ck-photo-in');
    await page.setInputFiles('#ck-photo-in', { name: 'fridge.png', mimeType: 'image/png', buffer: png1x1 });
    await page.waitForFunction(() => window.__held668.some((x) => x.task === 'cook-photo'));
    await page.goto(base + '#home');
    await page.waitForSelector('.home-card');
    await page.evaluate(() => { window.__held668.shift().resolve({ summary: 'Milk', items: [{ name: 'milk', status: 'low' }] }); });
    await page.waitForFunction(() => /Found 1 item/.test((document.getElementById('toast') || {}).textContent || ''));
    assert.ok(await page.$('.home-card'), '#home stays rendered after cook-photo resolve');
    assert.strictEqual(await page.$('#ck-photo-res'), null, '#cook/pantry did not overwrite #home on resolve');

    await page.goto(base + '#cook/pantry');
    await page.waitForSelector('#ck-photo-in');
    await page.setInputFiles('#ck-photo-in', { name: 'fridge2.png', mimeType: 'image/png', buffer: png1x1 });
    await page.waitForFunction(() => window.__held668.some((x) => x.task === 'cook-photo'));
    await page.goto(base + '#home');
    await page.waitForSelector('.home-card');
    await page.evaluate(() => { window.__held668.shift().reject({ message: 'photo failed' }); });
    await page.waitForTimeout(40);
    assert.ok(await page.$('.home-card'), '#home stays rendered after cook-photo reject');
    assert.strictEqual(await page.$('#ck-photo-in'), null, '#cook/pantry did not overwrite #home on reject');

    // 3. In-flight #ck-chat-check settling after navigating away to #home
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      s.planner = Object.assign({ chat: [], waiting: null }, s.planner || {});
      s.planner.waiting = { id: 'q-check-668', at: new Date().toISOString(), text: 'Still checking.' };
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
      window.__origSync668 = WL.driveSync.sync;
      WL.driveSync.sync = () => new Promise((r) => { window.__resolveSync668 = r; });
    });
    await page.goto(base + '#cook/chat');
    await page.waitForSelector('#ck-chat-check');
    await page.click('#ck-chat-check');
    await page.waitForFunction(() => typeof window.__resolveSync668 === 'function');
    await page.goto(base + '#home');
    await page.waitForSelector('.home-card');
    await page.evaluate(() => { window.__resolveSync668(); });
    await page.waitForTimeout(40);
    assert.ok(await page.$('.home-card'), '#home stays rendered after #ck-chat-check settles');
    assert.strictEqual(await page.$('#ck-chat-check'), null, '#cook/chat did not overwrite #home');
    assert.ok(!/No reply yet/.test((await page.textContent('#toast')) || ''), 'no stale toast on #home');
    await page.evaluate(() => { WL.driveSync.sync = window.__origSync668; WL.pc.ask = window.__origAsk668; });
    assert.deepStrictEqual(t.errors, []);
  });

  await t.step('pcAnswers: falls back to GET /v1/answers when old APK rejects getAll as unknown request', async () => {
    const res = await page.evaluate(async () => {
      localStorage.setItem('test.pc.oldGetAll', '1');
      localStorage.setItem('test.pc.multi', '0');
      localStorage.setItem('test.pc.offline', '0');
      window.__pcAnswers = { req_old_1: { task: 'cook-chat', answer: { reply: 'Fallback chat reply' }, at: '2026-12-11T10:00:00Z' } };
      const oldAdded = await WL.pc.pcAnswers(true);
      const chat1 = ((JSON.parse(localStorage.getItem('wl.cook.v1') || '{}').planner || {}).chat || []).map((m) => m.text);

      localStorage.setItem('test.pc.oldGetAll', '0');
      localStorage.setItem('test.pc.multi', '1');
      window.__pcAnswers = { req_multi_1: { task: 'cook-chat', answer: { reply: 'Backup PC chat reply' }, at: '2026-12-11T10:01:00Z' } };
      const multiAdded = await WL.pc.pcAnswers(true);
      const chat2 = ((JSON.parse(localStorage.getItem('wl.cook.v1') || '{}').planner || {}).chat || []).map((m) => m.text);

      localStorage.setItem('test.pc.multi', '0');
      localStorage.setItem('test.pc.offline', '1');
      const offAdded = await WL.pc.pcAnswers(true);

      return {
        oldAdded,
        multiAdded,
        offAdded,
        getAllRejects: window.__pc.getAllRejects || 0,
        answerGets: window.__pc.answerGets || 0,
        offlineGetFallbacks: window.__pc.offlineGetFallbacks || 0,
        hasOld: chat1.includes('Fallback chat reply'),
        hasMulti: chat2.includes('Backup PC chat reply')
      };
    });
    assert.strictEqual(res.oldAdded, 1, 'old APK unknown-request falls back and merges answer');
    assert.strictEqual(res.hasOld, true, 'fallback answer delivered to cook-chat');
    assert.strictEqual(res.getAllRejects, 1, 'getAll was tried once');
    assert.strictEqual(res.multiAdded, 1, 'multi-PC getAll merges backup answer');
    assert.strictEqual(res.hasMulti, true, 'multi-PC backup answer delivered to cook-chat');
    assert.strictEqual(res.offAdded, 0, 'offline PC returns 0 cleanly');
    assert.strictEqual(res.offlineGetFallbacks, 0, 'offline PC does not redundantly probe /v1/answers');
    assert.deepStrictEqual(t.errors, []);
  });

  await t.step('792: Week: a "From the freezer: <dish>" meal says to thaw it the day before; tomorrow\'s and today\'s have the thaw button; thawing keeps the week open and focus on the slot', async () => {
    await page.goto(base + '#cook');
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      s.pantry = (s.pantry || []).filter((x) => !/\(cooked\)$/.test(x.name));
      const fz = (id, name, n) => ({ id, name: name + ' (cooked)', qty: n, unit: 'serving', status: 'plenty', expires: '2027-03-01', cat: 'frozen', added: '2026-12-01T12:00:00.000Z', updated: '2026-12-01T12:00:00.000Z', frozenOn: '2026-12-01' });
      s.pantry.push(fz('wfz1', 'Pork adobo', 2), fz('wfz2', 'Beef stew', 3), fz('wfz3', 'Chicken curry', 2));
      const set = (d, m, title) => { s.plan.days[d] = s.plan.days[d] || {}; s.plan.days[d][m] = { recipeId: null, title, status: 'planned', note: '' }; };
      set('2026-12-09', 'dinner', 'From the freezer: Beef stew');
      set('2026-12-10', 'dinner', 'From the freezer: Pork adobo');
      set('2026-12-12', 'lunch', 'From the freezer: chicken curry');
      set('2026-12-13', 'lunch', 'From the freezer: lasagna'); // not on the shelf
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
    });
    await page.goto(base + '#cook/week');
    await page.waitForSelector('[data-wk-slot="2026-12-10|dinner"] [data-wk-thaw="wfz1"]');
    assert.ok(/move it to the fridge today/.test(await page.textContent('[data-wk-slot="2026-12-10|dinner"] .ck-wk-thaw')));
    assert.ok(/thaw it in the fridge now/.test(await page.textContent('[data-wk-slot="2026-12-09|dinner"] .ck-wk-thaw')));
    assert.ok(await page.$('[data-wk-slot="2026-12-09|dinner"] [data-wk-thaw="wfz2"]'));
    assert.ok(/the day before/.test(await page.textContent('[data-wk-slot="2026-12-12|lunch"] .ck-wk-thaw')));
    assert.strictEqual(await page.$('[data-wk-slot="2026-12-12|lunch"] [data-wk-thaw]'), null, 'no button 3 days ahead');
    assert.strictEqual(await page.$('[data-wk-slot="2026-12-13|lunch"] .ck-wk-thaw'), null, 'nothing when the dish is not in the freezer');
    // 320 px, 1.3x text, night: no overflow, 44 px targets
    await page.setViewportSize({ width: 320, height: 640 });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'night', textSize: 1.3 })); WL.applyLook(); });
    const r = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - window.innerWidth,
      small: Array.from(document.querySelectorAll('[data-wk-thaw]')).map((e) => { const b = e.getBoundingClientRect(); return { w: b.width, h: b.height, right: b.right }; }).filter((x) => x.w < 44 || x.h < 44 || x.right > window.innerWidth + 1) }));
    assert.deepStrictEqual(r, { over: 0, small: [] });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1 })); WL.applyLook(); });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('[data-wk-thaw="wfz1"]');
    await page.waitForFunction(() => /Pork adobo: 2 servings thawing in the fridge/.test(document.getElementById('toast').textContent));
    assert.strictEqual(await page.evaluate(() => location.hash), '#cook/week');
    assert.strictEqual(await page.$('[data-wk-slot="2026-12-10|dinner"] .ck-wk-thaw'), null, 'note gone once thawed');
    assert.ok(await page.evaluate(() => document.activeElement && document.activeElement.matches('[data-wk-swap="2026-12-10|dinner"]')), 'focus on the slot');
    const st = await cook();
    assert.strictEqual(st.pantry.some((x) => x.id === 'wfz1'), false);
    assert.ok(st.planner.cooked.some((c) => c.title === 'Pork adobo' && c.servings === 2 && /^2026-12-09\|thaw\d*$/.test(c.key)), JSON.stringify(st.planner.cooked));
    assert.deepStrictEqual(t.errors, []);
  });

  await t.step('833: Week: 24-26 Dec have the feast\'s Holiday mark (home / someone\'s place / bringing a dish, with a note); at home shows the Noche Buena list from the recipes; 27 Dec is a light day', async () => {
    await page.clock.setFixedTime(new Date(2026, 11, 22, 10, 0)); // Tue 22 Dec 2026
    await page.evaluate(() => { localStorage.setItem('wl.cook.v1', JSON.stringify(CookCore.defaults())); WL.modules.cook.reload(); });
    await page.goto(base + '#cook'); await page.goto(base + '#cook/week');
    await page.waitForSelector('[data-wk-hol="2026-12-24"]');
    const days = await page.$$eval('.ck-holiday', (els) => els.map((e) => e.closest('[data-wk-day]').dataset.wkDay));
    assert.deepStrictEqual(days, ['2026-12-24', '2026-12-25', '2026-12-26']);
    assert.ok(/Light day after Christmas/.test(await page.textContent('[data-wk-day="2026-12-27"]')));
    assert.strictEqual(await page.$('[data-wk-day="2026-12-26"] .ck-light'), null);
    await page.click('[data-wk-hol="2026-12-24"][data-hol="home"]');
    await page.waitForSelector('[data-wk-feast="2026-12-24"]');
    assert.ok(await page.evaluate(() => document.activeElement && document.activeElement.matches('[data-wk-hol="2026-12-24"][data-hol="home"][aria-pressed="true"]')), 'focus stays on the mark');
    // 843: guests for the feast right under the mark (the dinner's guests: the shopping scales)
    assert.ok(/Guests for the feast\?/.test(await page.textContent('[data-wk-day="2026-12-24"] .ck-feast-guests')));
    await page.click('[data-wk-day="2026-12-24"] .ck-feast-guests [data-wk-guest="2026-12-24|dinner"]');
    await page.waitForFunction(() => /Guests for the feast: 1/.test((document.querySelector('[data-wk-day="2026-12-24"] .ck-feast-guests') || {}).textContent || ''));
    await page.click('[data-wk-day="2026-12-24"] .ck-feast-guests [data-wk-guest="2026-12-24|dinner"]');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('wl.cook.v1')).planner.guests['2026-12-24|dinner'] === 2);
    assert.ok(/\+2 guests/.test(await page.textContent('[data-wk-slot="2026-12-24|dinner"]')), 'the dinner says so too');
    const feast = await page.$$eval('[data-wk-feast="2026-12-24"]', (els) => els.map((e) => e.dataset.recipe));
    assert.strictEqual(feast[0], 'pancit'); assert.ok(feast.indexOf('adobo') > 0 && feast.indexOf('arroz-caldo') < 0, feast.join());
    await page.click('[data-wk-feast="2026-12-24"][data-recipe="pancit"]');
    await page.waitForSelector('[data-wk-feast="2026-12-24"][data-recipe="pancit"][aria-pressed="true"]');
    let st = await cook();
    assert.strictEqual(st.plan.days['2026-12-24'].dinner.recipeId, 'pancit');
    assert.deepStrictEqual(st.planner.days['2026-12-24'].holiday, { kind: 'home' });
    // at someone's place on Christmas Day, with a note; tap again clears it and dinner comes back
    await page.click('[data-wk-hol="2026-12-25"][data-hol="out"]');
    await page.waitForSelector('[data-wk-holnote="2026-12-25"]');
    assert.strictEqual(await page.getAttribute('[data-wk-out="2026-12-25|dinner"]', 'aria-pressed'), 'true');
    await page.fill('[data-wk-holnote="2026-12-25"]', 'Tita’s house');
    await page.click('[data-wk-holform="2026-12-25"] button[type="submit"]');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('wl.cook.v1')).plan.days['2026-12-25'].dinner.note === 'Tita’s house');
    st = await cook();
    assert.deepStrictEqual(st.planner.days['2026-12-25'].holiday, { kind: 'out', note: 'Tita’s house' });
    await page.click('[data-wk-hol="2026-12-26"][data-hol="bring"]');
    await page.waitForSelector('[data-wk-holnote="2026-12-26"]');
    await page.fill('[data-wk-holnote="2026-12-26"]', 'leche flan');
    await page.click('[data-wk-holform="2026-12-26"] button[type="submit"]');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('wl.cook.v1')).plan.days['2026-12-26'].dinner.note === 'Bringing: leche flan');
    // 838: one of his recipes to bring: one tap, where it goes is kept, its shopping is on the list
    assert.strictEqual(await page.$('[data-wk-day="2026-12-26"] .ck-bring-shop'), null, 'leche flan is no recipe');
    await page.click('[data-wk-bring="2026-12-26"][data-recipe="pancit"]');
    await page.waitForSelector('[data-wk-bring="2026-12-26"][data-recipe="pancit"][aria-pressed="true"]');
    assert.ok(/Pancit bihon: its shopping is on the list/.test(await page.textContent('[data-wk-day="2026-12-26"] .ck-bring-shop')));
    st = await cook();
    assert.deepStrictEqual(st.planner.days['2026-12-26'].holiday, { kind: 'bring', note: 'Pancit bihon' });
    assert.strictEqual(st.plan.days['2026-12-26'].dinner.note, 'Bringing: Pancit bihon');
    assert.ok(await page.evaluate(() => CookCore.shoppingList(JSON.parse(localStorage.getItem('wl.cook.v1')), new Date()).some((x) => x.meals.some((m) => /Pancit bihon.*\(to bring\)/.test(m)))));
    await page.setViewportSize({ width: 320, height: 640 });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'night', textSize: 1.3 })); WL.applyLook(); });
    const r = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - window.innerWidth,
      small: Array.from(document.querySelectorAll('[data-wk-hol],[data-wk-feast],[data-wk-bring],.ck-feast-guests button,[data-wk-holform] button,[data-wk-holnote]')).map((e) => { const b = e.getBoundingClientRect(); return { t: e.textContent || e.placeholder, w: b.width, h: b.height, right: b.right }; }).filter((x) => x.w < 44 || x.h < 44 || x.right > window.innerWidth + 1) }));
    assert.deepStrictEqual(r, { over: 0, small: [] });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1 })); WL.applyLook(); });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('[data-wk-hol="2026-12-25"][data-hol="out"]');
    await page.waitForSelector('[data-wk-hol="2026-12-25"][data-hol="out"][aria-pressed="false"]');
    st = await cook();
    assert.strictEqual(st.plan.days['2026-12-25'].dinner.status, 'planned');
    assert.strictEqual((st.planner.days['2026-12-25'] || {}).holiday, undefined);
    assert.strictEqual(await page.$('[data-wk-holnote="2026-12-25"]'), null);
    assert.deepStrictEqual(t.errors, []);
  });

  await t.step('834: Week: a dish that left 2+ servings the last two times says "Made smaller (¾)" and its recipe is scaled to ¾ size', async () => {
    await page.clock.setFixedTime(new Date(2026, 11, 16, 10, 0));
    await page.evaluate(() => {
      const s = CookCore.defaults(), now = new Date(2026, 11, 16, 10, 0), ad = CookCore.recipeById(s, 'adobo');
      CookCore.ensureWeekPlan(s, now); CookCore.swapSlot(s, '2026-12-18', 'dinner', 'adobo', now);
      CookPlan.setCooked(s, '2026-12-01', 'dinner', ad.title, 3, now); CookPlan.setCooked(s, '2026-12-08', 'dinner', ad.title, 2, now);
      localStorage.setItem('wl.cook.v1', JSON.stringify(s)); WL.modules.cook.reload();
    });
    await page.goto(base + '#cook'); await page.goto(base + '#cook/week');
    await page.waitForSelector('[data-wk-slot="2026-12-18|dinner"] .ck-smaller-dish');
    assert.ok(/Made smaller \(¾\): had leftovers the last 2 times/.test(await page.textContent('[data-wk-slot="2026-12-18|dinner"] .ck-smaller-dish')));
    assert.ok(/¾ size \(×0\.75\)/.test(await page.textContent('[data-wk-slot="2026-12-18|dinner"] details')), await page.textContent('[data-wk-slot="2026-12-18|dinner"] details'));
    assert.strictEqual(await page.$('[data-wk-slot="2026-12-17|dinner"] .ck-smaller-dish'), null);
    assert.deepStrictEqual(t.errors, []);
  });

  await t.step('842: Week: a "Light day" chip on days ahead (not past days, not 27-30 Dec, not out): quick meals, the line, focus stays; tap again clears; fits 320 px', async () => {
    await page.clock.setFixedTime(new Date(2026, 11, 16, 10, 0));
    await page.evaluate(() => {
      const s = CookCore.defaults(), now = new Date(2026, 11, 16, 10, 0);
      CookCore.ensureWeekPlan(s, now);
      const slow = CookCore.RECIPES.filter((r) => r.meal === 'dinner' && r.mins > 30)[0];
      s.plan.days['2026-12-18'].dinner = { recipeId: slow.id, title: slow.title, status: 'planned', note: '' };
      CookPlan.markDayOut(s, '2026-12-19', true, '', now);
      localStorage.setItem('wl.cook.v1', JSON.stringify(s)); WL.modules.cook.reload();
    });
    await page.goto(base + '#cook'); await page.goto(base + '#cook/week');
    await page.waitForSelector('[data-wk-light="2026-12-18"]');
    assert.strictEqual(await page.$('[data-wk-light="2026-12-15"]'), null, 'not a past day');
    assert.strictEqual(await page.$('[data-wk-light="2026-12-19"]'), null, 'not a day out');
    assert.ok(await page.$('[data-wk-light="2026-12-16"]'), 'today');
    await page.click('[data-wk-light="2026-12-18"]');
    await page.waitForSelector('[data-wk-light="2026-12-18"][aria-pressed="true"]');
    assert.ok(/Light day: leftovers first, then quick meals/.test(await page.textContent('[data-wk-day="2026-12-18"] .ck-light')));
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.dataset.wkLight), '2026-12-18', 'focus stays on the chip');
    let st = await cook();
    assert.strictEqual(st.planner.days['2026-12-18'].light, true);
    assert.ok(await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('wl.cook.v1')); return ['lunch', 'dinner'].every((m) => CookCore.recipeById(s, s.plan.days['2026-12-18'][m].recipeId).mins <= 30); }));
    assert.ok(/Light day: quick meals/.test(await page.textContent('#toast')));
    await page.setViewportSize({ width: 320, height: 640 });
    for (const theme of ['light', 'night']) {
      await page.evaluate((th) => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: th, textSize: 1.3 })); WL.applyLook(); }, theme);
      const r = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - window.innerWidth,
        small: Array.from(document.querySelectorAll('[data-wk-light],[data-wk-dayout]')).map((e) => { const b = e.getBoundingClientRect(); return { t: e.textContent, w: b.width, h: b.height, right: b.right }; }).filter((x) => x.w < 44 || x.h < 44 || x.right > window.innerWidth + 1) }));
      assert.deepStrictEqual(r, { over: 0, small: [] }, theme);
    }
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1 })); WL.applyLook(); });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('[data-wk-light="2026-12-18"]');
    await page.waitForSelector('[data-wk-light="2026-12-18"][aria-pressed="false"]');
    assert.strictEqual(await page.$('[data-wk-day="2026-12-18"] .ck-light'), null);
    st = await cook();
    assert.strictEqual((st.planner.days['2026-12-18'] || {}).light, undefined);
    await page.clock.setFixedTime(new Date(2026, 11, 28, 10, 0));
    await page.evaluate(() => WL.modules.cook.reload());
    await page.goto(base + '#cook'); await page.goto(base + '#cook/week');
    await page.waitForSelector('[data-wk-day="2026-12-28"] .ck-light');
    assert.strictEqual(await page.$('[data-wk-light="2026-12-28"]'), null, '27-30 Dec are light already');
    assert.ok(await page.$('[data-wk-light="2026-12-31"]'));
    assert.deepStrictEqual(t.errors, []);
  });

  await t.close('cooking planner');
})().catch((e) => { console.error(e); process.exit(1); });

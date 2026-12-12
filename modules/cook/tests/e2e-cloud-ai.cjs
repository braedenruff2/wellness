/* Cloud answers for Cooking "Estimate with AI" and the Wisdom blind-spot check (task 405): a request queued while
   the PC can't be reached is answered hours later, after the app restarted and other entries were added. The answer
   must land on the meal / Zoom Out it was asked for, never on the newest one; if that one is gone, say so. */
'use strict';
const assert = require('assert');
const W = require('../../../tests/lib/web.cjs');

const FAKE = `
  (function () {
    function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
    var d = window.__drive = { configured: ls('test.drive.off') !== '1', content: ls('test.drive.content') || '', writes: 0 };
    var pc = window.__pc = { asks: 0 };
    window.FCAndroid = {
      pcStatus: function () { return ls('test.pc.unpaired') === '1' ? '{"paired":false}' : '{"paired":true,"host":"192.168.1.20","name":"PC"}'; },
      pcRequest: function (id, op, a) {
        if (op === 'post' && a === '/v1/ask') pc.asks++;
        Promise.resolve().then(function () { window.FCPcDone(id, false, "couldn't reach the PC at 192.168.1.20. Is the PC link running there, and the phone on the same Wi-Fi?"); });
      },
      syncStatus: function () { return JSON.stringify({ configured: d.configured, name: 'wellness-sync.json', lastSync: 0, error: '', busy: false }); },
      syncRead: function (id) { Promise.resolve().then(function () { window.FCSyncDone(id, true, d.content); }); },
      syncWrite: function (id, text) { d.writes++; Promise.resolve().then(function () { d.content = text; ls('test.drive.content', text); window.FCSyncDone(id, true, ''); }); }
    };
  })();
`;

(async () => {
  const t = await W.open({ time: new Date(2026, 10, 26, 12, 0) });
  const { page, base } = t;
  await page.addInitScript(FAKE);
  await page.goto(base + '#home');
  const file = () => page.evaluate(() => JSON.parse(window.__drive.content || '{}'));
  const reqs = async (task) => ((await file()).requests || []).filter((r) => r.task === task);
  const cloudAnswers = (answers) => page.evaluate((a) => {
    const f = JSON.parse(window.__drive.content); f.answers = Object.assign(f.answers || {}, a); window.__drive.content = JSON.stringify(f);
    return WL.driveSync.sync();
  }, answers);
  const cook = () => page.evaluate(() => JSON.parse(localStorage.getItem('wl.cook.v1')));
  const logMeal = async (text) => {
    await page.fill('#ck-m-text', text); await page.click('#ck-m-save');
    await page.waitForFunction((x) => (JSON.parse(localStorage.getItem('wl.cook.v1')).logs || []).some((l) => l.text === x), text);
    return (await cook()).logs.find((l) => l.text === text).id;
  };
  const ANS = { kcal: 610, pro: 22, carb: 70, fat: 26, fib: 5, iron: 2, ca: 120, vitc: 10, k: 400, breakdown: 'Grandma special: about 610 kcal' };

  await t.step('cooking: the AI estimate asked for lunch (queued, then a restart and a newer dinner) lands on lunch', async () => {
    await page.goto(base + '#cook/log');
    await page.waitForSelector('#ck-m-text');
    const lunch = await logMeal('grandma special casserole');
    await page.click('[data-log-ai="' + lunch + '"]');
    await page.waitForFunction(() => (JSON.parse(window.__drive.content || '{}').requests || []).some((r) => r.task === 'cook-nutri'));
    const r = await reqs('cook-nutri');
    assert.strictEqual(r.length, 1);
    assert.strictEqual(r[0].input.logId, lunch);
    await page.reload(); await page.waitForSelector('#ck-m-text');
    const dinner = await logMeal('leftover mystery bake');
    await cloudAnswers({ [r[0].id]: { task: 'cook-nutri', answer: ANS } });
    await page.waitForFunction((id) => { const l = JSON.parse(localStorage.getItem('wl.cook.v1')).logs.find((x) => x.id === id); return l && l.nutriSource === 'ai'; }, lunch);
    const s = await cook(), L = s.logs.find((l) => l.id === lunch), D = s.logs.find((l) => l.id === dinner);
    assert.strictEqual(L.nutri.kcal, 610, 'lunch got its estimate');
    assert.notStrictEqual(D.nutriSource, 'ai', 'dinner (newest) untouched');
    assert.ok(!D.nutri || D.nutri.kcal !== 610, 'dinner keeps its own numbers');
  });

  await t.step('cooking: an answer for a meal he removed meanwhile is not put on another meal, and says so', async () => {
    const gone = await logMeal('weird stew thing');
    await page.click('[data-log-ai="' + gone + '"]');
    await page.waitForFunction((id) => (JSON.parse(window.__drive.content || '{}').requests || []).some((r) => r.task === 'cook-nutri' && r.input.logId === id), gone);
    const r = (await reqs('cook-nutri')).find((x) => x.input.logId === gone);
    await page.evaluate((id) => { const s = JSON.parse(localStorage.getItem('wl.cook.v1')); s.logs = s.logs.filter((l) => l.id !== id); localStorage.setItem('wl.cook.v1', JSON.stringify(s)); }, gone);
    await page.reload(); await page.waitForSelector('#ck-m-text');
    const before = JSON.stringify((await cook()).logs);
    await cloudAnswers({ [r.id]: { task: 'cook-nutri', answer: ANS } });
    await page.waitForFunction(() => /isn’t in your food log any more/.test(document.getElementById('view').textContent));
    assert.strictEqual(JSON.stringify((await cook()).logs), before, 'no other meal changed');
  });

  await t.step('wisdom: the blind-spot check for an older Zoom Out lands on it, not on the newest', async () => {
    await page.goto(base + '#journal/wisdom/zoom');
    await page.waitForSelector('#w-z-ai');
    await page.fill('#w-z-sit', 'First situation about bedtime.');
    await page.click('#w-z-ai');
    await page.waitForFunction(() => (JSON.parse(window.__drive.content || '{}').requests || []).some((r) => r.task === 'wisdom-check'));
    const r = await reqs('wisdom-check');
    const first = r[0].input.zoomId;
    assert.ok(first);
    await page.reload(); await page.waitForSelector('#w-z-sit');
    // a second, newer Zoom Out saved straight into storage (as the form would)
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.wisdom.v1'));
      WisdomCore.addZoomOut(s, { situation: 'Second, newer situation.' }, new Date());
      localStorage.setItem('wl.wisdom.v1', JSON.stringify(s));
      WL.modules.journal.reload();
    });
    await cloudAnswers({ [r[0].id]: { task: 'wisdom-check', answer: { blindSpots: ['Only one way to see it'], otherSide: 'She is tired too.', reframe: 'A year from now this is small.', nextStep: 'Breathe first.' } } });
    await page.waitForFunction((id) => { const z = JSON.parse(localStorage.getItem('wl.wisdom.v1')).zoomouts.find((x) => x.id === id); return z && JSON.stringify(z).includes('Only one way to see it'); }, first);
    const zs = JSON.parse(await page.evaluate(() => localStorage.getItem('wl.wisdom.v1'))).zoomouts;
    const newer = zs.find((z) => z.id !== first);
    assert.ok(newer && !JSON.stringify(newer).includes('Only one way to see it'), 'newest Zoom Out untouched');
  });

  await t.step('666: Cancel on multiple queued cook-nutri requests drops all of them', async () => {
    await page.goto(base + '#cook/log');
    await page.waitForSelector('#ck-m-text');
    const idA = await logMeal('queued soup a');
    const idB = await logMeal('queued soup b');
    await page.click('[data-log-ai="' + idA + '"]');
    await page.waitForFunction(() => WL.pc.queued('cook-nutri').length === 1);
    await page.click('[data-log-ai="' + idB + '"]');
    await page.waitForFunction(() => WL.pc.queued('cook-nutri').length === 2);
    const ids = await page.evaluate(() => WL.pc.queued('cook-nutri').map((x) => x.id));
    await page.waitForSelector('#ck-nutri-queued [data-cloud-cancel]');
    const attr = await page.getAttribute('#ck-nutri-queued [data-cloud-cancel]', 'data-cloud-cancel');
    assert.deepStrictEqual(attr.split(' ').sort(), ids.slice().sort(), 'cancel carries all queued ids: ' + attr);
    await page.click('#ck-nutri-queued [data-cloud-cancel]');
    await page.waitForFunction(() => !document.getElementById('ck-nutri-queued'));
    assert.strictEqual(await page.evaluate(() => WL.pc.queued('cook-nutri').length), 0, 'all queued cook-nutri cancelled');
  });

  await t.step('667: Cancel on multiple queued wisdom-check requests drops all of them', async () => {
    await page.goto(base + '#journal/wisdom/zoom');
    await page.waitForSelector('#w-z-ai:not([disabled])');
    await page.fill('#w-z-sit', 'First zoom situation to cancel together.');
    await page.click('#w-z-ai');
    await page.waitForFunction(() => WL.pc.queued('wisdom-check').length === 1);
    await page.waitForSelector('#w-z-ai:not([disabled])');
    await page.fill('#w-z-sit', 'Second zoom situation to cancel together.');
    await page.click('#w-z-ai');
    await page.waitForFunction(() => WL.pc.queued('wisdom-check').length === 2);
    const ids = await page.evaluate(() => WL.pc.queued('wisdom-check').map((x) => x.id));
    await page.waitForSelector('#w-z-queued [data-cloud-cancel]');
    const attr = await page.getAttribute('#w-z-queued [data-cloud-cancel]', 'data-cloud-cancel');
    assert.deepStrictEqual(attr.split(' ').sort(), ids.slice().sort(), 'cancel carries all queued ids: ' + attr);
    const label = await page.getAttribute('#w-z-queued [data-cloud-cancel]', 'aria-label');
    assert.ok(label && label.includes('these blind-spot checks'), 'plural cancel aria-label: ' + label);
    await page.click('#w-z-queued [data-cloud-cancel]');
    await page.waitForFunction(() => !document.getElementById('w-z-queued'));
    assert.strictEqual(await page.evaluate(() => WL.pc.queued('wisdom-check').length), 0, 'all queued wisdom-check cancelled');
  });

  await t.step('670: cloud answers arriving while typing or on another sub-tab save data + toast without wiping drafts', async () => {
    // 1. Wisdom: queue wisdom-check, switch to Decisions & type in #w-d-choice -> answer arrives cleanly without yanking or wiping
    await page.goto(base + '#journal/wisdom/zoom');
    await page.waitForSelector('#w-z-sit');
    await page.fill('#w-z-sit', 'Cloud wisdom guard check.');
    await page.click('#w-z-ai');
    await page.waitForFunction(() => WL.pc.queued('wisdom-check').length === 1);
    const wReq = (await reqs('wisdom-check')).slice(-1)[0];
    await page.click('[data-wmode="decisions"]');
    await page.waitForSelector('#w-d-choice');
    await page.fill('#w-d-choice', 'Decision draft in progress');
    await page.focus('#w-d-choice');
    await cloudAnswers({ [wReq.id]: { task: 'wisdom-check', answer: { blindSpots: ['Check 670'], otherSide: 'Calm view', reframe: 'Minor', nextStep: 'Rest' } } });
    await page.waitForFunction(() => /blind-spot check arrived/i.test((document.getElementById('toast') || {}).textContent || ''));
    assert.strictEqual(await page.getAttribute('[data-wmode="decisions"]', 'aria-pressed'), 'true', 'stayed on Decisions');
    assert.strictEqual(await page.inputValue('#w-d-choice'), 'Decision draft in progress', 'Decisions draft kept');
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'w-d-choice', 'focus kept in #w-d-choice');
    assert.strictEqual(await page.evaluate((id) => JSON.stringify(JSON.parse(localStorage.getItem('wl.wisdom.v1')).zoomouts.find((z) => z.id === id)).includes('Check 670'), wReq.input.zoomId), true);

    // 2. Cook: queue cook-nutri, keep unfinished meal text in #ck-m-text -> cloud answer saves estimate without wiping #ck-m-text
    await page.goto(base + '#cook/log');
    await page.waitForSelector('#ck-m-text');
    const lunch670 = await logMeal('670 chicken bowl');
    await page.click('[data-log-ai="' + lunch670 + '"]');
    await page.waitForFunction((id) => (JSON.parse(window.__drive.content || '{}').requests || []).some((r) => r.task === 'cook-nutri' && r.input.logId === id), lunch670);
    const nReq = (await reqs('cook-nutri')).find((x) => x.input.logId === lunch670);
    await page.fill('#ck-m-text', 'Half-typed next snack');
    await page.focus('#ck-m-text');
    await cloudAnswers({ [nReq.id]: { task: 'cook-nutri', answer: ANS } });
    await page.waitForFunction((id) => { const l = JSON.parse(localStorage.getItem('wl.cook.v1')).logs.find((x) => x.id === id); return l && l.nutriSource === 'ai'; }, lunch670);
    assert.strictEqual(await page.inputValue('#ck-m-text'), 'Half-typed next snack', '#ck-m-text draft kept');
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'ck-m-text', 'focus kept in #ck-m-text');

    // 3. Cook chat + cross-tab cook-shop: queue cook-shop + cook-chat, type in #ck-chat-in -> both land in storage + toast without wiping #ck-chat-in
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      CookCore.ensureWeekPlan(s, new Date());
      const days = CookCore.weekDays(new Date());
      CookCore.applyAiPlan(s, { days: [{ date: days[0], dinner: { title: 'Adobo', steps: ['Simmer'], ingredients: [{ name: 'chicken', qty: 500, unit: 'g', cat: 'meat' }] } }] }, new Date());
      CookShop.setStores(s, [{ name: 'Store A', worth: 0 }]);
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
    });
    await page.goto(base + '#cook/pantry');
    await page.waitForSelector('#ck-price');
    await page.click('#ck-price');
    await page.waitForFunction(() => WL.pc.queued('cook-shop').length === 1);
    const sReq = (await reqs('cook-shop')).slice(-1)[0];

    await page.goto(base + '#cook/chat');
    await page.waitForSelector('#ck-chat-in');
    await page.fill('#ck-chat-in', 'Plan Thursday salmon');
    await page.click('#ck-chat-send');
    await page.waitForFunction(() => WL.pc.queued('cook-chat').length === 1);
    const cReq = (await reqs('cook-chat')).slice(-1)[0];
    await page.fill('#ck-chat-in', 'Follow-up draft while waiting');
    await page.focus('#ck-chat-in');
    await cloudAnswers({
      [cReq.id]: { task: 'cook-chat', answer: { reply: 'Thursday salmon planned.' } },
      [sReq.id]: { task: 'cook-shop', answer: { checked: '2026-11-26', stores: [{ name: 'Store A', items: [{ item: 'chicken', buy: '500 g', price: 7.5 }] }], total: 7.5, why: 'Close.' } }
    });
    await page.waitForFunction(() => {
      const st = JSON.parse(localStorage.getItem('wl.cook.v1'));
      return st.planner && (st.planner.chat || []).some((m) => /Thursday salmon planned/.test(m.text)) && st.shop && st.shop.last && st.shop.last.total === 7.5;
    });
    assert.strictEqual(await page.inputValue('#ck-chat-in'), 'Follow-up draft while waiting', '#ck-chat-in draft kept');
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'ck-chat-in', 'focus kept in #ck-chat-in');
    // the reply shows in the conversation while he is still typing (it only reached storage before), and the caret stays at the end
    await page.waitForFunction(() => /Thursday salmon planned/.test((document.getElementById('ck-chat') || {}).textContent || ''));
    assert.strictEqual(await page.evaluate(() => { const e = document.getElementById('ck-chat-in'); return e.selectionStart === e.value.length; }), true, 'caret kept at the end');
    assert.strictEqual(await page.$('#ck-chat-wait'), null, '#ck-chat-wait removed after cloud answer while typing');
    assert.strictEqual(await page.isDisabled('#ck-chat-send'), false, '#ck-chat-send unlocked after cloud answer while typing');
  });

  await t.step('673: skipped redraws restore busy buttons, labels, and remove #ck-chat-wait in Cook', async () => {
    const todayIso = await page.evaluate(() => CookCore.weekDays(new Date())[0]);
    await page.evaluate(() => {
      window.__origPc673 = window.WL.pc;
      window.__held673 = [];
      window.WL.pc = Object.assign({}, window.WL.pc || {}, {
        canAsk: () => true,
        ready: () => true,
        queued: () => [],
        ask: function (task, inp, onSec, meta) {
          return new Promise((resolve, reject) => window.__held673.push({ task, inp, meta, resolve, reject }));
        }
      });
    });
    try {
      // 1. Live PC cook-chat resolving while user writes a follow-up removes #ck-chat-wait and re-enables #ck-chat-send
      await page.goto(base + '#cook/chat');
      await page.waitForSelector('#ck-chat-in');
      await page.fill('#ck-chat-in', 'Live 673 dinner question');
      await page.click('#ck-chat-send');
      await page.waitForFunction(() => window.__held673.some((x) => x.task === 'cook-chat'));
      await page.waitForSelector('#ck-chat-wait');
      assert.strictEqual(await page.isDisabled('#ck-chat-send'), true, '#ck-chat-send disabled while live PC thinks');
      await page.fill('#ck-chat-in', 'Follow-up live draft');
      await page.focus('#ck-chat-in');
      await page.evaluate(() => {
        const i = window.__held673.findIndex((x) => x.task === 'cook-chat');
        window.__held673.splice(i, 1)[0].resolve({ reply: 'Live PC dinner idea.' });
      });
      await page.waitForFunction(() => !document.getElementById('ck-chat-wait'));
      assert.strictEqual(await page.isDisabled('#ck-chat-send'), false, '#ck-chat-send re-enabled after live PC answer while typing');
      assert.strictEqual(await page.inputValue('#ck-chat-in'), 'Follow-up live draft');
      assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'ck-chat-in');
      assert.ok(/Live PC dinner idea/.test(await page.textContent('#ck-chat')), 'the PC reply shows while he types the next message');
      // typing on after the redraw goes on from where he was
      await page.keyboard.type(' too');
      assert.strictEqual(await page.inputValue('#ck-chat-in'), 'Follow-up live draft too');

      // 2. cook-nutri resolving while typing in #ck-m-text unlocks [data-log-ai] and restores 'Estimate with AI'
      await page.goto(base + '#cook/log');
      await page.waitForSelector('[data-log-ai]');
      const logSel = await page.evaluate(() => {
        const b = document.querySelector('[data-log-ai]');
        return '[data-log-ai="' + b.getAttribute('data-log-ai') + '"]';
      });
      await page.click(logSel);
      await page.waitForFunction(() => window.__held673.some((x) => x.task === 'cook-nutri'));
      assert.strictEqual(await page.isDisabled(logSel), true);
      assert.strictEqual((await page.textContent(logSel)).trim(), 'Estimating…');
      await page.fill('#ck-m-text', 'Typing next snack 673');
      await page.focus('#ck-m-text');
      await page.evaluate((ans) => {
        const i = window.__held673.findIndex((x) => x.task === 'cook-nutri');
        window.__held673.splice(i, 1)[0].resolve(ans);
      }, ANS);
      await page.waitForFunction(() => /Updated nutrition estimate/.test((document.getElementById('toast') || {}).textContent || ''));
      assert.strictEqual(await page.isDisabled(logSel), false, '[data-log-ai] re-enabled while typing');
      assert.strictEqual((await page.textContent(logSel)).trim(), 'Estimate with AI', '[data-log-ai] label restored');
      assert.strictEqual(await page.inputValue('#ck-m-text'), 'Typing next snack 673');
      assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'ck-m-text');

      // 3. cook-shop, cook-plan, and cook-photo settling while typing in #ck-p-name restore buttons/labels
      await page.goto(base + '#cook/pantry');
      await page.waitForSelector('#ck-price');
      await page.click('#ck-price');
      await page.waitForFunction(() => window.__held673.some((x) => x.task === 'cook-shop'));
      assert.strictEqual(await page.isDisabled('#ck-price'), true);
      assert.ok(/Checking prices/.test(await page.textContent('#ck-price')));
      await page.fill('#ck-p-name', 'onions');
      await page.focus('#ck-p-name');
      await page.evaluate((d) => {
        const i = window.__held673.findIndex((x) => x.task === 'cook-shop');
        window.__held673.splice(i, 1)[0].resolve({ checked: d, stores: [{ name: 'Store A', items: [{ item: 'chicken', buy: '500 g', price: 7.5 }] }], total: 7.5, why: 'Close.' });
      }, todayIso);
      await page.waitForFunction(() => /Prices are in/.test((document.getElementById('toast') || {}).textContent || ''));
      assert.strictEqual(await page.isDisabled('#ck-price'), false, '#ck-price unlocked while typing');
      assert.strictEqual((await page.textContent('#ck-price')).trim(), 'Check prices again', '#ck-price label restored');
      assert.strictEqual(await page.inputValue('#ck-p-name'), 'onions');

      const png1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');
      await page.setInputFiles('#ck-photo-in', { name: 'fridge.png', mimeType: 'image/png', buffer: png1x1 });
      await page.waitForFunction(() => window.__held673.some((x) => x.task === 'cook-photo'));
      assert.strictEqual((await page.textContent('#ck-photo-lbl')).trim(), 'Checking photo…');
      await page.fill('#ck-p-name', 'onions');
      await page.focus('#ck-p-name');
      await page.evaluate(() => {
        const i = window.__held673.findIndex((x) => x.task === 'cook-photo');
        window.__held673.splice(i, 1)[0].resolve({ summary: 'Carrots spotted.', items: [{ name: 'carrots', qty: 2, unit: 'pcs', status: 'plenty', cat: 'produce', expiresInDays: 5, amount: '2 carrots' }] });
      });
      await page.waitForFunction(() => /Found 1 item/.test((document.getElementById('toast') || {}).textContent || ''));
      assert.strictEqual((await page.textContent('#ck-photo-lbl')).trim(), '📷 Take or pick a photo', '#ck-photo-lbl label restored while typing');
      assert.strictEqual(await page.inputValue('#ck-p-name'), 'onions');
      assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'ck-p-name');

      // 4. cook-plan on #cook/week settling while typing in #ck-person-new unlocks #ck-ai-plan and restores label
      await page.goto(base + '#cook/week');
      await page.waitForSelector('#ck-ai-plan');
      await page.click('#ck-ai-plan');
      await page.waitForFunction(() => window.__held673.some((x) => x.task === 'cook-plan'));
      assert.strictEqual(await page.isDisabled('#ck-ai-plan'), true);
      assert.strictEqual((await page.textContent('#ck-ai-plan')).trim(), 'Asking Claude…');
      await page.click('#ck-people summary');
      await page.fill('#ck-person-new', 'Ate');
      await page.focus('#ck-person-new');
      await page.evaluate((d) => {
        const i = window.__held673.findIndex((x) => x.task === 'cook-plan');
        window.__held673.splice(i, 1)[0].resolve({ days: [{ date: d, dinner: { title: 'Tinolang Manok', steps: ['Simmer'], ingredients: [] } }] });
      }, todayIso);
      await page.waitForFunction(() => /Updated this week/.test((document.getElementById('toast') || {}).textContent || ''));
      assert.strictEqual(await page.isDisabled('#ck-ai-plan'), false, '#ck-ai-plan unlocked while typing');
      assert.strictEqual((await page.textContent('#ck-ai-plan')).trim(), 'Quick plan from Claude', '#ck-ai-plan label restored');
      assert.strictEqual(await page.inputValue('#ck-person-new'), 'Ate');
      assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'ck-person-new');
    } finally {
      await page.evaluate(() => { window.WL.pc = window.__origPc673; });
    }
  });

  await t.step('676: Cancel preserves Wisdom & Cooking drafts; PC->cloud chat fallback while typing updates #ck-chat-wait', async () => {
    // 1. Wisdom Zoom Out drafts survive Cancel
    await page.goto(base + '#journal/wisdom/zoom');
    await page.waitForSelector('#w-z-ai:not([disabled])');
    await page.fill('#w-z-sit', 'Queued situation 676');
    await page.click('#w-z-ai');
    await page.waitForSelector('#w-z-queued [data-cloud-cancel]');
    await page.fill('#w-z-sit', 'Unsaved Zoom situation 676');
    await page.fill('#w-z-assume', 'Unsaved assumption 676');
    await page.fill('#w-z-other', 'Unsaved other view 676');
    await page.fill('#w-z-year', 'Unsaved year view 676');
    await page.fill('#w-z-step', 'Unsaved step 676');
    await page.click('#w-z-queued [data-cloud-cancel]');
    await page.waitForFunction(() => !document.getElementById('w-z-queued'));
    assert.strictEqual(await page.inputValue('#w-z-sit'), 'Unsaved Zoom situation 676');
    assert.strictEqual(await page.inputValue('#w-z-assume'), 'Unsaved assumption 676');
    assert.strictEqual(await page.inputValue('#w-z-other'), 'Unsaved other view 676');
    assert.strictEqual(await page.inputValue('#w-z-year'), 'Unsaved year view 676');
    assert.strictEqual(await page.inputValue('#w-z-step'), 'Unsaved step 676');

    // 2. Cooking chat & pantry drafts survive Cancel (#ck-chat-send re-enables for restored chat draft)
    await page.goto(base + '#cook/chat');
    await page.waitForSelector('#ck-chat-in');
    await page.fill('#ck-chat-in', 'Queued menu chat 676');
    await page.click('#ck-chat-send');
    await page.waitForSelector('#ck-chat-wait [data-cloud-cancel]');
    await page.fill('#ck-chat-in', 'Follow-up dinner question draft 676');
    await page.click('#ck-chat-wait [data-cloud-cancel]');
    await page.waitForFunction(() => !document.getElementById('ck-chat-wait'));
    assert.strictEqual(await page.inputValue('#ck-chat-in'), 'Follow-up dinner question draft 676');
    assert.strictEqual(await page.isDisabled('#ck-chat-send'), false, '#ck-chat-send enabled with restored chat draft');

    await page.goto(base + '#cook/pantry');
    await page.waitForSelector('#ck-price');
    await page.click('#ck-price');
    await page.waitForSelector('#ck-price-queued [data-cloud-cancel]');
    await page.fill('#ck-p-name', 'ginger');
    await page.fill('#ck-p-qty', '50');
    await page.fill('#ck-p-unit', 'g');
    await page.click('#ck-price-queued [data-cloud-cancel]');
    await page.waitForFunction(() => !document.getElementById('ck-price-queued'));
    assert.strictEqual(await page.inputValue('#ck-p-name'), 'ginger');
    assert.strictEqual(await page.inputValue('#ck-p-qty'), '50');
    assert.strictEqual(await page.inputValue('#ck-p-unit'), 'g');

    // 3. Real FCAndroid.pcRequest failing to cloud queue while typing updates #ck-chat-wait in place
    await page.goto(base + '#cook/chat');
    await page.waitForSelector('#ck-chat-in');
    await page.evaluate(() => {
      window.__origPcReq676 = window.FCAndroid.pcRequest;
      window.__heldPcReq676 = [];
      window.FCAndroid.pcRequest = function (id, op, a) {
        window.__heldPcReq676.push({ id, op, a });
      };
    });
    try {
      await page.fill('#ck-chat-in', 'Plan Friday stew');
      await page.click('#ck-chat-send');
      await page.waitForFunction(() => window.__heldPcReq676.length > 0);
      await page.waitForSelector('#ck-chat-wait');
      assert.strictEqual(await page.$('#ck-chat-check'), null, 'live PC thinking has no Check now yet');
      await page.fill('#ck-chat-in', 'Also make it baby-friendly');
      await page.focus('#ck-chat-in');
      await page.evaluate(() => {
        const req = window.__heldPcReq676.shift();
        window.FCPcDone(req.id, false, "couldn't reach the PC");
      });
      await page.waitForSelector('#ck-chat-wait #ck-chat-check');
      await page.waitForSelector('#ck-chat-wait [data-cloud-cancel]');
      assert.ok(/within the hour/.test(await page.textContent('#ck-chat-wait')), await page.textContent('#ck-chat-wait'));
      assert.strictEqual(await page.inputValue('#ck-chat-in'), 'Also make it baby-friendly', 'chat draft preserved');
      assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'ck-chat-in', 'chat focus preserved');
      assert.strictEqual(await page.isDisabled('#ck-chat-send'), false, '#ck-chat-send unlocked once cloud-queued');
      await page.click('#ck-chat-wait [data-cloud-cancel]');
      await page.waitForFunction(() => !document.getElementById('ck-chat-wait'));
      assert.strictEqual(await page.inputValue('#ck-chat-in'), 'Also make it baby-friendly', 'chat draft still preserved after cancel');
    } finally {
      await page.evaluate(() => { window.FCAndroid.pcRequest = window.__origPcReq676; });
    }
  });

  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('cloud AI answers find their entry');
})().catch((e) => { console.error(String(e && e.stack || e).slice(0, 3000)); process.exit(1); });

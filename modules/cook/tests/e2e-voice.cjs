/* 744: "Tell Cooking" (#cook/say): one sentence, typed or said, checked on a card, then into the food log or the
   fridge; Undo; what it can't place goes to the Cooking chat; the Android speech screen (faked) and the sentence
   "Hey Google" hands over (takeHeard). */
'use strict';
const assert = require('assert');
const Wb = require('../../../tests/lib/web.cjs');

(async () => {
  const t = await Wb.open({ time: new Date(2026, 11, 12, 15, 20) }); // Sat 12 Dec, 3:20 pm
  const { page, base } = t;
  const cook = () => page.evaluate(() => JSON.parse(localStorage.getItem('wl.cook.v1') || '{}'));
  const focused = () => page.evaluate(() => document.activeElement && document.activeElement.id);
  // 745/755: 44 px taps, text contrast (3:1 at night, else 4.5:1) and no sideways scroll on the Tell Cooking screen
  const audit = (taps, texts) => page.evaluate(([taps, texts]) => {
    const parse = (c) => { const m = c && c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/); return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null; };
    const lum = (c) => c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const bgOf = (el) => { const layers = []; for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c[3] > 0) { layers.push(c); if (c[3] >= 0.99) break; } }
      let out = [255, 255, 255]; for (let i = layers.length - 1; i >= 0; i--) { const a = layers[i][3]; out = [0, 1, 2].map((k) => layers[i][k] * a + out[k] * (1 - a)); } return out; };
    const min = document.documentElement.dataset.theme === 'night' ? 3 : 4.5;
    const small = [], low = [];
    document.querySelectorAll(taps).forEach((el) => {
      const b = el.getBoundingClientRect(); if (b.width && b.height < 43.5) small.push((el.id || el.textContent.trim()) + ' ' + Math.round(b.height));
    });
    document.querySelectorAll(texts).forEach((el) => {
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return;
      const fg = parse(getComputedStyle(el).color), bg = bgOf(el);
      const la = lum(fg), lb = lum(bg), ratio = (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
      if (ratio < min) low.push(el.tagName + ' "' + el.textContent.trim().slice(0, 20) + '" ' + ratio.toFixed(2));
    });
    return { small, low, over: document.documentElement.scrollWidth - innerWidth };
  }, [taps || '#ck-say-form button, #ck-say-form textarea, #ck-say-card button, #ck-say-card input[type="text"], #ck-say-card select, .ck-say-tick, #ck-say-open, a.link',
    texts || '#ck-say-form *, #ck-say-card *']);

  await t.step('Home and Cooking each have "Tell Cooking"; without the Android mic it is a text box (no Speak)', async () => {
    await page.goto(base + '#home');
    await page.waitForSelector('#ck-home-say');
    assert.strictEqual(await page.getAttribute('#ck-home-say', 'href'), '#cook/say/listen');
    await page.goto(base + '#cook');
    await page.waitForSelector('#ck-say-open');
    await page.click('#ck-say-open');
    await page.waitForSelector('#ck-say-text');
    assert.strictEqual(await page.$('#ck-say-mic'), null);
    assert.strictEqual(await page.$('#ck-say-card'), null);
  });

  await t.step('his sentence -> the card: food log for him and {child}, snack, "half a pear, 2 tbsp yogurt"; Add saves both, Undo takes them back', async () => {
    await page.fill('#ck-say-text', 'We just ate half a pear dipped in yogurt');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-card');
    assert.strictEqual(await page.inputValue('#ck-say-0-text'), 'half a pear, 2 tbsp yogurt');
    assert.strictEqual(await page.isChecked('#ck-say-0-me'), true);
    assert.strictEqual(await page.isChecked('#ck-say-0-child'), true);
    assert.strictEqual(await page.inputValue('#ck-say-0-meal'), 'snack');
    assert.strictEqual(await focused(), 'ck-say-add');
    assert.strictEqual((await cook()).logs.length, 0, 'nothing saved before Add');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    const s = await cook();
    assert.deepStrictEqual(s.logs.map((x) => [x.who, x.meal, x.date, x.text || x.offered]).sort(),
      [['child', 'snack', '2026-12-12', 'half a pear, 2 tbsp yogurt'], ['me', 'snack', '2026-12-12', 'half a pear, 2 tbsp yogurt']]);
    assert.ok(/Food log \(you and your daughter, snack\)/.test(await page.textContent('#ck-say-done')));
    assert.strictEqual(await focused(), 'ck-say-undo');
    assert.strictEqual(await page.inputValue('#ck-say-text'), '', 'ready for the next one');
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => document.getElementById('toast').textContent === 'Undone');
    assert.strictEqual((await cook()).logs.length, 0);
    assert.strictEqual(await page.$('#ck-say-done'), null);
  });

  await t.step('the card is what gets saved: only {child}, lunch, changed words', async () => {
    await page.fill('#ck-say-text', 'we ate rice and egg');
    await page.press('#ck-say-text', 'Enter').catch(() => {});
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-text');
    await page.uncheck('#ck-say-0-me');
    await page.selectOption('#ck-say-0-meal', 'lunch');
    await page.fill('#ck-say-0-text', 'rice, 1 egg');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    assert.deepStrictEqual((await cook()).logs.map((x) => [x.who, x.meal, x.offered]), [['child', 'lunch', 'rice, 1 egg']]);
    // nobody ticked: nothing is added
    await page.fill('#ck-say-text', 'we ate an apple');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-me');
    await page.uncheck('#ck-say-0-me'); await page.uncheck('#ck-say-0-child');
    await page.click('#ck-say-add');
    await page.waitForFunction(() => /Nothing to add/.test(document.getElementById('toast').textContent));
    assert.strictEqual((await cook()).logs.length, 1);
  });

  await t.step('a sentence it can’t place goes to the Cooking chat as he said it (no guess, no Add)', async () => {
    await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', 'what should I make with the radish');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-chat');
    assert.strictEqual(await page.$('#ck-say-add'), null);
    assert.strictEqual(await focused(), 'ck-say-chat');
    await page.click('#ck-say-chat');
    await page.waitForFunction(() => location.hash === '#cook/chat');
    const chat = (await cook()).planner.chat;
    assert.ok(chat.some((m) => m.who === 'me' && m.text === 'what should I make with the radish'), JSON.stringify(chat));
  });

  await t.step('an empty Check says so (alert), not a card', async () => {
    await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', '   ');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-err[role="alert"]');
    assert.strictEqual(await page.$('#ck-say-card'), null);
  });

  await t.step('no sideways scrolling at 320 px with a full card', async () => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', 'we ate rice and egg for lunch and we have 2 bags of spinach, a dozen eggs and a daikon radish that needs using up soon');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-1-2-name');
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(over <= 0, 'overflows by ' + over + 'px');
    await page.click('#ck-say-cancel');
    await page.waitForFunction(() => !document.getElementById('ck-say-card'));
    assert.strictEqual(await focused(), 'ck-say-text');
    await page.setViewportSize({ width: 360, height: 760 });
  });

  await t.step('745: a11y at 320 px, 1.3x text, light / dark / night: 44 px taps, no sideways scroll, text contrast', async () => {
    await page.setViewportSize({ width: 320, height: 700 });
    for (const theme of ['light', 'dark', 'night']) {
      await page.evaluate((th) => localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: th, textSize: 1.3, since: '2026-10-01T12:00:00.000Z' })), theme);
      await page.goto(base + '#cook/say'); await page.reload();
      await page.waitForSelector('#ck-say-text');
      await page.fill('#ck-say-text', 'we ate pierogi for lunch and we have 2 bags of spinach and a radish that needs using up. what now');
      await page.click('#ck-say-check');
      await page.waitForSelector('#ck-say-1-1-soon');
      const r = await audit();
      assert.deepStrictEqual(r, { small: [], low: [], over: 0 }, theme);
    }
    await page.evaluate(() => localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1, since: '2026-10-01T12:00:00.000Z' })));
    await page.setViewportSize({ width: 360, height: 760 });
    await page.goto(base + '#cook/say'); await page.reload();
  });

  // Android: the speech screen (faked) and the sentence from "Hey Google"
  await page.addInitScript(() => {
    window.__listens = [];
    window.FCAndroid = Object.assign(window.FCAndroid || {}, {
      listen: (p) => { window.__listens.push(p); const r = window.__reply || ['', 'nothing']; setTimeout(() => window.FCHeard(r[0], r[1]), 30); },
      takeHeard: () => { const h = window.__heard || ''; window.__heard = ''; return h; }
    });
  });

  await t.step('#cook/say/listen starts the speech screen; the spinach and radish sentence -> fridge card, Use soon on the radish, edits kept', async () => {
    await page.goto(base + '#home');
    await page.reload(); // the fake bridge comes with a fresh page
    await page.waitForSelector('#ck-home-say');
    await page.evaluate(() => { window.__reply = ['We have 2 bags of spinach and a daikon radish that needs to be used up sometime soon', '']; });
    await page.click('#ck-home-say');
    await page.waitForSelector('#ck-say-1-name, #ck-say-0-1-name');
    assert.strictEqual((await page.evaluate(() => window.__listens)).length, 1);
    assert.strictEqual(await page.inputValue('#ck-say-text'), 'We have 2 bags of spinach and a daikon radish that needs to be used up sometime soon');
    assert.strictEqual(await page.inputValue('#ck-say-0-0-name'), 'spinach');
    assert.strictEqual(await page.inputValue('#ck-say-0-0-qty'), '2');
    assert.strictEqual(await page.inputValue('#ck-say-0-0-unit'), 'bag');
    assert.strictEqual(await page.isChecked('#ck-say-0-0-soon'), false);
    assert.strictEqual(await page.inputValue('#ck-say-0-1-name'), 'daikon radish');
    assert.strictEqual(await page.isChecked('#ck-say-0-1-soon'), true);
    await page.fill('#ck-say-0-0-qty', '3');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    const p = (await cook()).pantry;
    const sp = p.find((x) => x.name === 'spinach'), dr = p.find((x) => x.name === 'daikon radish');
    assert.deepStrictEqual([sp.qty, sp.unit, sp.expires], [3, 'bag', '2026-12-16']);
    assert.strictEqual(dr.expires, '2026-12-14');
    await page.goto(base + '#home');
    await page.waitForSelector('#ck-home-say');
    assert.ok(/Use soon: .*daikon radish \(2 d\)/.test(await page.textContent('#ck-home-say >> xpath=ancestor::*[contains(@class,"card")][1]')), 'Home shows it under Use soon');
  });

  await t.step('Speak again from the screen; "didn’t catch that" and cancel', async () => {
    await page.goto(base + '#cook/say');
    await page.waitForSelector('#ck-say-mic');
    await page.evaluate(() => { window.__reply = ['', 'nothing']; });
    await page.click('#ck-say-mic');
    await page.waitForSelector('#ck-say-err');
    assert.ok(/didn’t catch that/.test(await page.textContent('#ck-say-err')));
    await page.evaluate(() => { window.__reply = ['', 'cancel']; });
    await page.click('#ck-say-mic');
    await page.waitForFunction(() => !document.getElementById('ck-say-err') && !document.querySelector('#ck-say-mic[disabled]'));
    await page.evaluate(() => { window.__reply = ['', 'unavailable']; });
    await page.click('#ck-say-mic');
    await page.waitForSelector('#ck-say-err');
    assert.ok(/type it instead/.test(await page.textContent('#ck-say-err')));
  });

  await t.step('#cook/say/heard takes the sentence Android kept once ("Hey Google, tell Wellness ...")', async () => {
    await page.evaluate(() => { window.__heard = 'she ate a banana'; });
    await page.goto(base + '#cook/say/heard');
    await page.waitForSelector('#ck-say-0-text');
    assert.strictEqual(await page.inputValue('#ck-say-0-text'), 'a banana');
    assert.strictEqual(await page.isChecked('#ck-say-0-me'), false);
    assert.strictEqual(await page.isChecked('#ck-say-0-child'), true);
    assert.strictEqual(await page.evaluate(() => window.__heard), '', 'taken once');
    assert.strictEqual((await page.evaluate(() => window.__listens)).length, 4, 'heard text: no speech screen');
  });

  await t.step('a second "Tell Wellness" while that screen is open is handled in place (the hash would not change)', async () => {
    await page.evaluate(() => { window.__heard = 'we have a bag of carrots'; window.FCSayOpen('heard'); });
    await page.waitForFunction(() => (document.getElementById('ck-say-0-0-name') || {}).value === 'carrots');
    assert.strictEqual(await page.evaluate(() => location.hash), '#cook/say/heard');
    await page.evaluate(() => { window.__reply = ['I ate a yogurt', '']; window.FCSayOpen('listen'); });
    await page.waitForFunction(() => location.hash === '#cook/say/listen');
    await page.waitForFunction(() => (document.getElementById('ck-say-0-text') || {}).value === 'a yogurt');
    const n = (await page.evaluate(() => window.__listens)).length;
    await page.evaluate(() => { window.__reply = ['she ate a pear', '']; window.FCSayOpen('listen'); });
    await page.waitForFunction(() => (document.getElementById('ck-say-0-text') || {}).value === 'a pear');
    assert.strictEqual((await page.evaluate(() => window.__listens)).length, n + 1, 'listened again on the same screen');
  });

  await t.step('746: "we ate the leftover tinola" with tinola in the fridge: the card offers a serving of it (ticked, 44 px); Add takes one, Undo puts it back; unticked keeps it', async () => {
    await page.goto(base + '#cook/say');
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      s.planner.cooked = [{ key: '2026-12-11|dinner', title: 'Chicken tinola', servings: 3, made: '2026-12-11', left0: 3 }];
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
    });
    await page.reload();
    const left = async () => (await cook()).planner.cooked.find((c) => c.key === '2026-12-11|dinner').servings;
    const logs0 = (await cook()).logs.length;
    await page.fill('#ck-say-text', 'we ate the leftover tinola');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-cooked');
    assert.strictEqual(await page.isChecked('#ck-say-0-cooked'), true);
    assert.ok(/Take a serving of Chicken tinola from the fridge \(3 left\)/.test(await page.textContent('.ck-say-cooked')));
    const box = await page.evaluate(() => { const r = document.querySelector('.ck-say-cooked').getBoundingClientRect(); return [r.height, document.documentElement.scrollWidth <= innerWidth]; });
    assert.ok(box[0] >= 44 && box[1], JSON.stringify(box));
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    assert.ok(/1 serving of Chicken tinola taken from the fridge/.test(await page.textContent('#ck-say-done')));
    assert.deepStrictEqual([(await cook()).logs.length - logs0, await left()], [2, 2]);
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => document.getElementById('toast').textContent === 'Undone');
    assert.deepStrictEqual([(await cook()).logs.length - logs0, await left()], [0, 3]);
    await page.fill('#ck-say-text', 'I had some of the tinola');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-cooked');
    await page.uncheck('#ck-say-0-cooked');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    assert.ok(!/taken from the fridge/.test(await page.textContent('#ck-say-done')));
    assert.deepStrictEqual([(await cook()).logs.length - logs0, await left()], [1, 3]);
    // 752: "the last of it" takes it off the fridge list (and Undo brings it back)
    await page.fill('#ck-say-text', 'we ate the last of the tinola');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-cooked');
    assert.ok(/That was the last of Chicken tinola/.test(await page.textContent('.ck-say-cooked')));
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    assert.strictEqual(await left(), 0);
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => document.getElementById('toast').textContent === 'Undone');
    assert.strictEqual(await left(), 3);
    // a food that isn't cooked food: no offer
    await page.fill('#ck-say-text', 'we ate an apple');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-text');
    assert.strictEqual(await page.$('#ck-say-0-cooked'), null);
  });

  await t.step('748: "we had the tinola" with tinola as today’s planned dinner: Mark today’s dinner made (ticked); Add marks it made, then "Any left over?" goes to Cooking where Today asks; Undo puts it back', async () => {
    await page.goto(base + '#cook');
    await page.waitForSelector('#ck-say-open');
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      s.planner.cooked = [];
      s.plan.days['2026-12-12'].dinner = { recipeId: 'tinola', title: 'Tinolang manok (chicken & ginger soup)', status: 'planned', note: '' };
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
    });
    await page.goto(base + '#cook/say'); await page.reload();
    const dinner = async () => (await cook()).plan.days['2026-12-12'].dinner;
    const logs0 = (await cook()).logs.length;
    await page.fill('#ck-say-text', 'we had the tinola');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-made');
    assert.strictEqual(await page.isChecked('#ck-say-0-made'), true);
    assert.strictEqual(await page.inputValue('#ck-say-0-meal'), 'dinner', 'under dinner, not a 3 pm snack');
    assert.ok(/Mark today’s dinner \(Tinolang manok/.test(await page.textContent('#ck-say-card')));
    const h = await page.evaluate(() => document.getElementById('ck-say-0-made').closest('label').getBoundingClientRect().height);
    assert.ok(h >= 44, String(h));
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    assert.ok(/dinner: Tinolang manok .* marked made/.test(await page.textContent('#ck-say-done')));
    assert.strictEqual((await dinner()).status, 'made');
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => document.getElementById('toast').textContent === 'Undone');
    assert.deepStrictEqual([(await dinner()).status, (await cook()).logs.length - logs0], ['planned', 0]);
    await page.fill('#ck-say-text', 'we had the tinola');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-made');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-left');
    await page.click('#ck-say-left');
    await page.waitForFunction(() => location.hash === '#cook');
    await page.waitForSelector('[data-ck-left^="dinner|"]');
    // Today doesn't offer to log the dinner a second time
    assert.strictEqual(await page.$('[data-ck-logmeal="dinner"]'), null);
  });

  await t.step('747: "we’re out of milk" -> an "Out of" card; Add sets it Out and the shopping list shows "milk · you ran out"; Undo takes it back', async () => {
    await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', 'we’re out of milk');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-0-name');
    assert.ok(/Out of \(goes on the shopping list\)/.test(await page.textContent('#ck-say-card')));
    assert.strictEqual(await page.inputValue('#ck-say-0-0-name'), 'milk');
    await page.fill('#ck-say-0-0-name', 'whole milk');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    assert.ok(/Out of: whole milk \(on the shopping list\)/.test(await page.textContent('#ck-say-done')));
    const m = (await cook()).pantry.find((x) => x.name === 'whole milk');
    assert.deepStrictEqual([m.status, m.rebuy], ['out', true]);
    await page.goto(base + '#cook/pantry');
    await page.waitForSelector('#ck-shop');
    const row = await page.evaluate(() => [...document.querySelectorAll('#ck-shop li')].map((li) => li.textContent).find((x) => /whole milk/.test(x)) || '');
    assert.ok(/you ran out/.test(row), row);
    await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', 'we ran out of eggs');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-add');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-undo');
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => document.getElementById('toast').textContent === 'Undone');
    assert.ok(!(await cook()).pantry.some((x) => x.name === 'eggs' && x.rebuy));
  });

  await t.step('754: the fridge row of something he ran out of says "on the shopping list"; "Don’t need it" takes it off, "Add to shopping list" puts it back', async () => {
    await page.goto(base + '#cook/pantry');
    await page.waitForSelector('#ck-pantry-list');
    const id = (await cook()).pantry.find((x) => x.name === 'whole milk').id;
    const sel = `[data-prebuy="${id}"]`;
    const shopHas = () => page.evaluate(() => [...document.querySelectorAll('#ck-shop li')].some((li) => /whole milk/.test(li.textContent)));
    assert.strictEqual(await page.getAttribute(sel, 'aria-pressed'), 'true');
    assert.ok(/on the shopping list/.test(await page.evaluate((s) => document.querySelector(s).closest('li').textContent, sel)));
    assert.strictEqual(await shopHas(), true);
    await page.click(sel);
    await page.waitForFunction(() => /off the shopping list/.test(document.getElementById('toast').textContent));
    assert.deepStrictEqual([await page.getAttribute(sel, 'aria-pressed'), await shopHas(), await page.evaluate(() => document.activeElement && document.activeElement.dataset.prebuy)], ['false', false, id]);
    assert.strictEqual((await cook()).pantry.find((x) => x.id === id).rebuy, undefined);
    await page.click(sel);
    await page.waitForFunction(() => /is on the shopping list/.test(document.getElementById('toast').textContent));
    assert.strictEqual(await shopHas(), true);
    // Plenty takes it off (back in stock) and the button goes
    await page.click(`[data-pst="${id}|plenty"]`);
    await page.waitForFunction((s) => !document.querySelector(s), sel);
    assert.strictEqual(await shopHas(), false);
  });

  await t.step('757: "we bought oil" when oil is on the shopping list ticks it off as bought; Undo unticks it', async () => {
    const say = async (txt) => {
      await page.goto(base + '#cook/say');
      await page.fill('#ck-say-text', txt);
      await page.click('#ck-say-check');
      await page.waitForSelector('#ck-say-add');
      await page.click('#ck-say-add');
      await page.waitForSelector('#ck-say-done');
    };
    const oilRow = () => page.evaluate(() => { const li = [...document.querySelectorAll('#ck-shop li')].find((x) => (x.querySelector('b') || {}).textContent === 'oil'); return li ? li.className : null; });
    await say('we ran out of oil');
    await say('we bought oil');
    assert.ok(/Shopping list: oil ticked off as bought/.test(await page.textContent('#ck-say-done')));
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => document.getElementById('toast').textContent === 'Undone');
    await page.goto(base + '#cook/pantry'); await page.waitForSelector('#ck-shop');
    const cls = await oilRow();
    assert.ok(cls != null && !/is-done/.test(cls), String(cls));
    await say('we bought oil');
    await page.goto(base + '#cook/pantry'); await page.waitForSelector('#ck-shop');
    assert.ok(/is-done/.test(await oilRow()), String(await oilRow()));
  });

  await t.step('755: the new Tell Cooking cards (Mark made, Take a serving, Out of, Any left over?) at 320 px, 1.3x text, light / dark / night', async () => {
    await page.setViewportSize({ width: 320, height: 700 });
    for (const theme of ['light', 'dark', 'night']) {
      await page.evaluate((th) => {
        localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: th, textSize: 1.3, since: '2026-10-01T12:00:00.000Z' }));
        const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
        s.planner.cooked = [{ key: '2026-12-11|dinner', title: 'Chicken tinola with a very long name for wrapping', servings: 3, made: '2026-12-11', left0: 3 },
          { key: '2026-12-10|dinner', title: 'Pork adobo', servings: 2, made: '2026-12-10', left0: 2 }];
        s.plan.days['2026-12-12'].dinner = { recipeId: 'tinola', title: 'Tinolang manok (chicken & ginger soup)', status: 'planned', note: '' };
        localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      }, theme);
      await page.goto(base + '#cook/say'); await page.reload();
      await page.waitForSelector('#ck-say-text');
      await page.fill('#ck-say-text', 'we had the tinola and we are out of milk and eggs');
      await page.click('#ck-say-check');
      await page.waitForSelector('#ck-say-0-made');
      assert.ok(await page.$('#ck-say-0-cooked') && await page.$('#ck-say-1-1-name'), 'all three new parts on the card');
      assert.deepStrictEqual(await audit(), { small: [], low: [], over: 0 }, theme + ' card');
      await page.click('#ck-say-add');
      await page.waitForSelector('#ck-say-left');
      assert.deepStrictEqual(await audit('#ck-say-done .btn, #ck-say-done button', '#ck-say-done *'), { small: [], low: [], over: 0 }, theme + ' done');
      await page.click('#ck-say-undo');
      await page.waitForFunction(() => document.getElementById('toast').textContent === 'Undone');
      // 776: the Which dish select (756) and the servings box (759)
      await page.fill('#ck-say-text', 'we had leftovers and we have 2 servings of adobo left');
      await page.click('#ck-say-check');
      await page.waitForSelector('#ck-say-0-dish');
      await page.waitForSelector('#ck-say-1-servings');
      assert.deepStrictEqual(await audit('#ck-say-card button, #ck-say-card input[type="text"], #ck-say-card input[type="number"], #ck-say-card select, .ck-say-tick', '#ck-say-card *'), { small: [], low: [], over: 0 }, theme + ' dish + servings');
    }
    await page.evaluate(() => localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1, since: '2026-10-01T12:00:00.000Z' })));
    await page.setViewportSize({ width: 360, height: 760 });
  });

  await t.step('756: "we had leftovers" with two dishes in the fridge: a "Which dish" choice; the picked one loses a serving', async () => {
    await page.goto(base + '#cook/say');
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      s.planner.cooked = [{ key: '2026-12-11|dinner', title: 'Chicken tinola', servings: 2, made: '2026-12-11', left0: 2 }, { key: '2026-12-12|lunch', title: 'Pork adobo', servings: 3, made: '2026-12-12', left0: 3 }];
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
    });
    await page.reload();
    await page.fill('#ck-say-text', 'we had leftovers');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-dish');
    assert.strictEqual(await page.inputValue('#ck-say-0-dish'), '2026-12-12|lunch', 'newest first');
    await page.selectOption('#ck-say-0-dish', '2026-12-11|dinner');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    const c = (await cook()).planner.cooked;
    assert.deepStrictEqual(c.map((x) => [x.title, x.servings]).sort(), [['Chicken tinola', 1], ['Pork adobo', 3]]);
    assert.ok((await cook()).logs.some((x) => (x.text || x.offered) === 'leftover Chicken tinola'));
    await page.fill('#ck-say-text', 'we had leftovers'); await page.click('#ck-say-check'); await page.waitForSelector('#ck-say-0-dish');
    const h = await page.evaluate(() => document.querySelector('#ck-say-0-dish').getBoundingClientRect().height);
    assert.ok(h >= 44, String(h));
  });

  await t.step('762: "we had rice but she barely touched it" -> "your daughter ate: A few bites" on the card; the choice there is saved', async () => {
    await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', 'we had rice but she barely touched it');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-ate');
    assert.strictEqual(await page.inputValue('#ck-say-0-ate'), 'A few bites');
    assert.strictEqual(await page.inputValue('#ck-say-0-text'), 'rice');
    await page.selectOption('#ck-say-0-ate', 'About half');
    const n0 = (await cook()).logs.length;
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    const logs = (await cook()).logs;
    assert.strictEqual(logs.length, n0 + 2);
    assert.ok(logs.some((x) => x.who === 'child' && x.offered === 'rice' && x.ate === 'About half'));
  });

  await t.step('767: "the spinach went bad so we threw it out" -> a "Thrown out" card; Add takes it off the fridge, Undo puts it back', async () => {
    await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', 'we have a bag of spinach');
    await page.click('#ck-say-check'); await page.waitForSelector('#ck-say-add'); await page.click('#ck-say-add'); await page.waitForSelector('#ck-say-done');
    const has = async () => (await cook()).pantry.some((x) => x.name === 'spinach');
    assert.strictEqual(await has(), true);
    await page.fill('#ck-say-text', 'the spinach went bad so we threw it out');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-0-name');
    assert.ok(/Thrown out \(comes off the fridge list\)/.test(await page.textContent('#ck-say-card')));
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    assert.ok(/Thrown out: spinach/.test(await page.textContent('#ck-say-done')));
    assert.strictEqual(await has(), false);
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => document.getElementById('toast').textContent === 'Undone');
    assert.strictEqual(await has(), true);
  });

  await t.step('786: "I took the chicken out of the freezer" -> an "Out of the freezer to thaw" card; Add moves it to the fridge (2 days), Undo puts it back in the freezer', async () => {
    await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', 'we have frozen chicken thighs');
    await page.click('#ck-say-check'); await page.waitForSelector('#ck-say-add'); await page.click('#ck-say-add'); await page.waitForSelector('#ck-say-done');
    const chick = async () => (await cook()).pantry.find((x) => x.name === 'chicken thighs');
    assert.strictEqual((await chick()).cat, 'frozen');
    await page.fill('#ck-say-text', 'I took the chicken thighs out of the freezer for tomorrow');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-0-name');
    assert.ok(/Out of the freezer to thaw \(use within 2 days\)/.test(await page.textContent('#ck-say-card')));
    assert.strictEqual(await page.inputValue('#ck-say-0-0-name'), 'chicken thighs');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    assert.ok(/Thawing in the fridge: chicken thighs/.test(await page.textContent('#ck-say-done')));
    const th = await chick();
    assert.strictEqual(th.cat, 'meat');
    assert.strictEqual(th.expires, '2026-12-14');
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => document.getElementById('toast').textContent === 'Undone');
    const back = await chick();
    assert.strictEqual(back.cat, 'frozen');
    assert.strictEqual(back.thawed, undefined);
  });

  await t.step('787: cooked food "Freeze" on Today puts the rest in the freezer; "froze 1 serving of the adobo" card with a servings box; Undo', async () => {
    await page.goto(base + '#cook/say');
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      s.planner.cooked = [{ key: '2026-12-11|dinner', title: 'Chicken tinola', servings: 3, made: '2026-12-11', left0: 3 },
        { key: '2026-12-10|dinner', title: 'Pork adobo', servings: 2, made: '2026-12-10', left0: 2 }];
      s.pantry = (s.pantry || []).filter((x) => !/\(cooked\)$/.test(x.name));
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
    });
    await page.reload();
    const frozen = async (n) => (await cook()).pantry.find((x) => x.name === n + ' (cooked)');
    // voice: one serving of the adobo
    await page.fill('#ck-say-text', 'froze 1 serving of the adobo');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-0-servings');
    assert.ok(/Into the freezer/.test(await page.textContent('#ck-say-card')));
    assert.strictEqual(await page.inputValue('#ck-say-0-0-servings'), '1');
    const box = await page.$eval('#ck-say-0-0-servings', (e) => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height }; });
    assert.ok(box.h >= 44 && box.w >= 44, JSON.stringify(box));
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    assert.ok(/Freezer: 1 serving of Pork adobo/.test(await page.textContent('#ck-say-done')));
    assert.strictEqual((await frozen('Pork adobo')).qty, 1);
    assert.strictEqual((await cook()).planner.cooked.find((c) => c.key === '2026-12-10|dinner').servings, 1);
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => document.getElementById('toast').textContent === 'Undone');
    assert.strictEqual(await frozen('Pork adobo'), undefined);
    assert.strictEqual((await cook()).planner.cooked.find((c) => c.key === '2026-12-10|dinner').servings, 2);
    // Today's cooked-food list: Freeze the tinola (all 3)
    await page.goto(base + '#cook');
    await page.waitForSelector('[data-ck-cooked-freeze="2026-12-11|dinner"]');
    await page.click('[data-ck-cooked-freeze="2026-12-11|dinner"]');
    await page.waitForFunction(() => /In the freezer: 3 servings of Chicken tinola/.test(document.getElementById('toast').textContent));
    assert.strictEqual((await frozen('Chicken tinola')).qty, 3);
    assert.strictEqual((await frozen('Chicken tinola')).cat, 'frozen');
    assert.strictEqual(await page.$('[data-ck-cooked="2026-12-11|dinner"]'), null, 'off the cooked list');
    assert.ok(await page.$('[data-ck-cooked-freeze="2026-12-10|dinner"]'), 'adobo still there');
    await page.goto(base + '#cook/pantry');
    await page.waitForSelector('#ck-pantry-list');
    assert.ok(/Chicken tinola \(cooked\)[^]*Frozen 12 Dec/.test(await page.textContent('#ck-pantry-list')));
    // 788: thawing it puts it back on Today's cooked food (3 servings), off the Frozen shelf
    await page.click('[data-pthaw][aria-label*="Chicken tinola"]');
    await page.waitForFunction(() => /Chicken tinola: 3 servings thawing/.test(document.getElementById('toast').textContent));
    assert.strictEqual(await frozen('Chicken tinola'), undefined);
    assert.ok(await page.evaluate(() => document.activeElement && document.activeElement.matches('#ck-pantry-list h3')), 'focus on the list heading');
    await page.goto(base + '#cook');
    await page.waitForSelector('[data-ck-cooked="2026-12-12|thaw"]');
    assert.ok(/Chicken tinola[^]*3 servings/.test(await page.textContent('[data-ck-cooked="2026-12-12|thaw"]')));
  });

  await t.step('790: a "From the freezer: <dish>" meal tomorrow -> a thaw-tonight card on Today; today -> a thaw button on the meal; both thaw it onto the cooked list', async () => {
    await page.goto(base + '#cook');
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      s.pantry = (s.pantry || []).filter((x) => !/\(cooked\)$/.test(x.name));
      s.pantry.push({ id: 'pfz1', name: 'Pork adobo (cooked)', qty: 2, unit: 'serving', status: 'plenty', expires: '2027-03-01', cat: 'frozen', added: '2026-12-01T12:00:00.000Z', updated: '2026-12-01T12:00:00.000Z', frozenOn: '2026-12-01' });
      s.pantry.push({ id: 'pfz2', name: 'Beef stew (cooked)', qty: 3, unit: 'serving', status: 'plenty', expires: '2027-03-01', cat: 'frozen', added: '2026-12-02T12:00:00.000Z', updated: '2026-12-02T12:00:00.000Z', frozenOn: '2026-12-02' });
      s.plan.days['2026-12-13'] = s.plan.days['2026-12-13'] || {};
      s.plan.days['2026-12-13'].dinner = { recipeId: null, title: 'From the freezer: Pork adobo', status: 'planned', note: '' };
      s.plan.days['2026-12-12'].dinner = { recipeId: null, title: 'From the freezer: beef stew', status: 'planned', note: '' };
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
    });
    await page.goto(base + '#cook/log'); await page.goto(base + '#cook');
    await page.waitForSelector('#ck-thaw-dinner [data-ck-thawmeal="pfz1"]');
    assert.ok(/Move Pork adobo to the fridge today/.test(await page.textContent('#ck-thaw-dinner')));
    assert.ok(await page.$('[data-ck-meal="dinner"] [data-ck-thawmeal="pfz2"]'), 'today\'s freezer dinner has a thaw button');
    // 320 px, 1.3x text: no overflow, 44 px targets
    await page.setViewportSize({ width: 320, height: 640 });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'night', textSize: 1.3 })); WL.applyLook(); });
    const r = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - window.innerWidth,
      small: Array.from(document.querySelectorAll('[data-ck-thawmeal]')).map((e) => { const b = e.getBoundingClientRect(); return { w: b.width, h: b.height, right: b.right }; }).filter((x) => x.w < 44 || x.h < 44 || x.right > window.innerWidth + 1) }));
    assert.deepStrictEqual(r, { over: 0, small: [] });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1 })); WL.applyLook(); });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('#ck-thaw-dinner [data-ck-thawmeal="pfz1"]');
    await page.waitForFunction(() => /Pork adobo: 2 servings thawing in the fridge/.test(document.getElementById('toast').textContent));
    assert.strictEqual(await page.$('#ck-thaw-dinner'), null, 'card gone once thawed');
    const st = await cook();
    assert.strictEqual(st.pantry.some((x) => x.id === 'pfz1'), false);
    assert.ok(st.planner.cooked.some((c) => c.title === 'Pork adobo' && c.servings === 2 && /^2026-12-12\|thaw\d*$/.test(c.key)), JSON.stringify(st.planner.cooked));
    await page.click('[data-ck-meal="dinner"] [data-ck-thawmeal="pfz2"]');
    await page.waitForFunction(() => /Beef stew: 3 servings thawing/.test(document.getElementById('toast').textContent));
    assert.strictEqual(await page.$('[data-ck-thawmeal]'), null);
  });

  await t.step('791: Made it on today\'s "From the freezer: <dish>" lunch takes it off the Frozen shelf, asks what\'s left (dish name on the cooked list); Back to plan puts it back', async () => {
    await page.goto(base + '#cook');
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      s.pantry.push({ id: 'pfz3', name: 'Chicken curry (cooked)', qty: 3, unit: 'serving', status: 'plenty', expires: '2027-03-02', cat: 'frozen', added: '2026-12-03T12:00:00.000Z', updated: '2026-12-03T12:00:00.000Z', frozenOn: '2026-12-03' });
      s.plan.days['2026-12-12'].lunch = { recipeId: null, title: 'From the freezer: chicken curry', status: 'planned', note: '' };
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
    });
    await page.goto(base + '#cook/log'); await page.goto(base + '#cook');
    await page.click('[data-ck-made="lunch"]');
    await page.waitForFunction(() => /Made it ✓ Chicken curry is off the Frozen shelf/.test(document.getElementById('toast').textContent));
    let st = await cook();
    assert.strictEqual(st.pantry.some((x) => /curry/i.test(x.name)), false);
    assert.ok(/3 came out of the freezer/.test(await page.textContent('[data-ck-meal="lunch"] .ck-left-ask')));
    await page.click('[data-ck-left="lunch|1"]');
    await page.waitForSelector('[data-ck-cooked="2026-12-12|lunch"]');
    assert.ok(/Chicken curry/.test(await page.textContent('[data-ck-cooked="2026-12-12|lunch"]')));
    assert.ok(!/From the freezer/.test(await page.textContent('[data-ck-cooked="2026-12-12|lunch"]')));
    await page.click('[data-ck-meal="lunch"] [data-ck-reset="lunch"]');
    await page.waitForSelector('[data-ck-made="lunch"]');
    st = await cook();
    const back = st.pantry.find((x) => x.name === 'Chicken curry (cooked)');
    assert.ok(back && back.qty === 3 && back.frozenOn === '2026-12-03' && back.expires === '2027-03-02', JSON.stringify(back));
    assert.strictEqual(st.planner.cooked.some((c) => c.key === '2026-12-12|lunch'), false);
    assert.ok(await page.$('[data-ck-meal="lunch"] [data-ck-thawmeal]'), 'the thaw button is back');
  });

  await t.step('769: "make tinola tomorrow" -> a Plan a meal card (dish, day, meal); Add sets that planner slot; Undo puts it back', async () => {
    const before = (await cook()).plan.days['2026-12-13'] || {};
    await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', 'make tinola tomorrow');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-card fieldset legend');
    assert.strictEqual(await page.textContent('#ck-say-card fieldset legend'), 'Plan a meal');
    assert.strictEqual(await page.inputValue('#ck-say-0-title'), 'Tinolang manok (chicken & ginger soup)');
    assert.strictEqual(await page.inputValue('#ck-say-0-day'), '2026-12-13');
    assert.strictEqual(await page.inputValue('#ck-say-0-slot'), 'dinner');
    // 320 px, 1.3x text, night: nothing overflows
    await page.setViewportSize({ width: 320, height: 640 });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'night', textSize: 1.3 })); WL.applyLook(); });
    assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0);
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1 })); WL.applyLook(); });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.selectOption('#ck-say-0-slot', 'lunch');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    assert.ok(/Tomorrow’s lunch: Tinolang manok/.test(await page.textContent('#ck-say-done')), await page.textContent('#ck-say-done'));
    let st = await cook();
    assert.deepStrictEqual([st.plan.days['2026-12-13'].lunch.recipeId, st.plan.days['2026-12-13'].lunch.status], ['tinola', 'planned']);
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => !document.getElementById('ck-say-done'));
    st = await cook();
    assert.deepStrictEqual(st.plan.days['2026-12-13'].lunch, before.lunch);
    // his own words, changed on the card: a custom meal
    await page.fill('#ck-say-text', "we'll have the pork adobo from the freezer tomorrow night");
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-title');
    await page.fill('#ck-say-0-title', 'Lola’s arroz caldo');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    st = await cook();
    assert.deepStrictEqual([st.plan.days['2026-12-13'].dinner.title, st.plan.days['2026-12-13'].dinner.recipeId], ['Lola’s arroz caldo', null]);
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => !document.getElementById('ck-say-done'));
    assert.deepStrictEqual((await cook()).plan.days['2026-12-13'].dinner, before.dinner);
  });

  await t.step('795: "we\'ll have the leftover pinakbet for lunch tomorrow" -> a Leftovers meal of the cooked dish (card says it takes a serving); Add takes it, Undo gives it back', async () => {
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      s.planner.cooked = (s.planner.cooked || []).filter((c) => c.key !== '2026-12-11|lunch');
      s.planner.cooked.unshift({ key: '2026-12-11|lunch', title: 'Pinakbet', servings: 2, made: '2026-12-11' });
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
    });
    const lunch0 = (await cook()).plan.days['2026-12-13'].lunch;
    await page.goto(base + '#cook/log'); await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', "we'll have the leftover pinakbet for lunch tomorrow");
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-title');
    assert.strictEqual(await page.inputValue('#ck-say-0-title'), 'Leftovers: Pinakbet');
    assert.ok(/Takes 1 of the 2 servings in the fridge/.test(await page.textContent('#ck-say-card')));
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    let st = await cook();
    assert.deepStrictEqual([st.plan.days['2026-12-13'].lunch.status, st.plan.days['2026-12-13'].lunch.from, st.planner.cooked.find((c) => c.key === '2026-12-11|lunch').servings], ['leftovers', '2026-12-11|lunch', 1]);
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => !document.getElementById('ck-say-done'));
    st = await cook();
    assert.deepStrictEqual(st.plan.days['2026-12-13'].lunch, lunch0);
    assert.strictEqual(st.planner.cooked.find((c) => c.key === '2026-12-11|lunch').servings, 2);
  });

  await t.step('796: "Mama\'s making sinigang for dinner tomorrow" -> a Mama cooks card (what she\'s making, day, meal); Add marks that slot Mama cooks; Undo puts it back', async () => {
    const dinner0 = (await cook()).plan.days['2026-12-13'].dinner;
    await page.goto(base + '#cook/log'); await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', "Mama's making sinigang for dinner tomorrow");
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-note');
    assert.strictEqual(await page.textContent('#ck-say-card fieldset legend'), 'Mama cooks');
    assert.strictEqual(await page.inputValue('#ck-say-0-note'), 'Sinigang');
    assert.strictEqual(await page.inputValue('#ck-say-0-day'), '2026-12-13');
    assert.strictEqual(await page.inputValue('#ck-say-0-slot'), 'dinner');
    assert.ok((await page.textContent('#ck-say-card')).includes('Instead of ' + dinner0.title), 'says what it replaces');
    for (const [theme, size] of [['light', 1.3], ['dark', 1.3], ['night', 1.3]]) {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.evaluate(([th, sz]) => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: th, textSize: sz })); WL.applyLook(); }, [theme, size]);
      const a = await audit();
      assert.deepStrictEqual([a.small, a.low, a.over], [[], [], 0], theme);
    }
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1 })); WL.applyLook(); });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.fill('#ck-say-0-note', 'Sinigang na baboy');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    assert.ok(/Tomorrow’s dinner: Mama cooks \(Sinigang na baboy\)/.test(await page.textContent('#ck-say-done')), await page.textContent('#ck-say-done'));
    let st = await cook();
    assert.deepStrictEqual([st.plan.days['2026-12-13'].dinner.status, st.plan.days['2026-12-13'].dinner.note], ['mama', 'Sinigang na baboy']);
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => !document.getElementById('ck-say-done'));
    st = await cook();
    assert.deepStrictEqual(st.plan.days['2026-12-13'].dinner, dinner0);
  });

  await t.step('797: "we\'ll be at a birthday party all day tomorrow" -> an Out or a party card (where, day, All day); Add marks the day out; Undo; a single meal picked on the card', async () => {
    const day0 = (await cook()).plan.days['2026-12-13'];
    await page.goto(base + '#cook/log'); await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', "we'll be at a birthday party all day tomorrow");
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-note');
    assert.strictEqual(await page.textContent('#ck-say-card fieldset legend'), 'Out or a party');
    assert.strictEqual(await page.inputValue('#ck-say-0-note'), 'Birthday party');
    assert.strictEqual(await page.inputValue('#ck-say-0-slot'), 'all');
    await page.setViewportSize({ width: 320, height: 640 });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'night', textSize: 1.3 })); WL.applyLook(); });
    const a = await audit();
    assert.deepStrictEqual([a.small, a.low, a.over], [[], [], 0]);
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1 })); WL.applyLook(); });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    assert.ok(/Tomorrow: out all day \(Birthday party\)/.test(await page.textContent('#ck-say-done')), await page.textContent('#ck-say-done'));
    let st = await cook();
    assert.deepStrictEqual(['breakfast', 'lunch', 'dinner'].map((m) => st.plan.days['2026-12-13'][m].status), ['out', 'out', 'out']);
    assert.deepStrictEqual([st.planner.days['2026-12-13'].out, st.planner.days['2026-12-13'].note], [true, 'Birthday party']);
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => !document.getElementById('ck-say-done'));
    st = await cook();
    assert.deepStrictEqual(st.plan.days['2026-12-13'], day0);
    assert.ok(!(st.planner.days['2026-12-13'] || {}).out);
    // the card's For: just lunch
    await page.fill('#ck-say-text', "we're eating out at jollibee tomorrow");
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-note');
    assert.strictEqual(await page.inputValue('#ck-say-0-note'), 'Jollibee');
    assert.strictEqual(await page.inputValue('#ck-say-0-slot'), 'dinner');
    await page.selectOption('#ck-say-0-slot', 'lunch');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    st = await cook();
    assert.deepStrictEqual([st.plan.days['2026-12-13'].lunch.status, st.plan.days['2026-12-13'].lunch.note, st.plan.days['2026-12-13'].dinner.status], ['out', 'Jollibee', day0.dinner.status]);
    await page.goto(base + '#cook/week');
    await page.waitForSelector('text=Out / party: Jollibee');
    await page.goto(base + '#cook/say');
    await page.waitForSelector('#ck-say-text');
  });

  await t.step('802/803: "I cooked tinola for dinner" with tinola planned: servings box + Mark made; Add marks dinner made and lists the tinola; Undo. A new cooked entry alone ("I made adobo, there\'s 4 servings") is added, not "Nothing to add"', async () => {
    await page.goto(base + '#cook');
    await page.waitForSelector('#ck-say-open');
    const day0 = await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      const d0 = JSON.parse(JSON.stringify(s.plan.days['2026-12-12'].dinner || null));
      s.planner.cooked = [];
      s.plan.days['2026-12-12'].dinner = { recipeId: 'tinola', title: 'Tinolang manok (chicken & ginger soup)', status: 'planned', note: '' };
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      return d0;
    });
    await page.goto(base + '#cook/say'); await page.reload();
    await page.fill('#ck-say-text', 'I cooked tinola for dinner');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-servings');
    assert.strictEqual(await page.textContent('#ck-say-card fieldset legend'), 'Cooked food in the fridge');
    assert.strictEqual(await page.inputValue('#ck-say-0-servings'), '');
    assert.strictEqual(await page.isChecked('#ck-say-0-made'), true);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'night', textSize: 1.3 })); WL.applyLook(); });
    const a = await audit('#ck-say-card button, #ck-say-card input[type="number"], .ck-say-tick', '#ck-say-card *');
    assert.deepStrictEqual([a.small, a.low, a.over], [[], [], 0]);
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1 })); WL.applyLook(); });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.fill('#ck-say-0-servings', '4');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    let st = await cook();
    assert.strictEqual(st.plan.days['2026-12-12'].dinner.status, 'made');
    assert.deepStrictEqual(st.planner.cooked.map((c) => [c.key, c.servings]), [['2026-12-12|dinner', 4]]);
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => !document.getElementById('ck-say-done'));
    st = await cook();
    assert.strictEqual(st.plan.days['2026-12-12'].dinner.status, 'planned');
    assert.deepStrictEqual(st.planner.cooked, []);
    // 803: only a new cooked-food entry
    await page.fill('#ck-say-text', "I made adobo for lunch, there's 4 servings");
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-servings');
    assert.strictEqual(await page.inputValue('#ck-say-0-servings'), '4');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    st = await cook();
    assert.deepStrictEqual(st.planner.cooked.map((c) => [c.key, c.title, c.servings]), [['2026-12-12|lunch', 'Adobo', 4]]);
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => !document.getElementById('ck-say-done'));
    assert.deepStrictEqual((await cook()).planner.cooked, []);
    await page.evaluate((d0) => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      if (d0) s.plan.days['2026-12-12'].dinner = d0; else delete s.plan.days['2026-12-12'].dinner;
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
    }, day0);
    await page.goto(base + '#cook'); await page.goto(base + '#cook/say'); await page.reload();
    await page.waitForSelector('#ck-say-text');
  });

  await t.step('804: "skip dinner tomorrow" -> a Not making it card (day, meal); Add marks it Skip; Undo puts it back', async () => {
    const dinner0 = (await cook()).plan.days['2026-12-13'].dinner;
    await page.goto(base + '#cook/log'); await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', 'skip dinner tomorrow');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-slot');
    assert.strictEqual(await page.textContent('#ck-say-card fieldset legend'), 'Not making it');
    await page.setViewportSize({ width: 320, height: 640 });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'dark', textSize: 1.3 })); WL.applyLook(); });
    const a = await audit();
    assert.deepStrictEqual([a.small, a.low, a.over], [[], [], 0]);
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1 })); WL.applyLook(); });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    assert.strictEqual((await cook()).plan.days['2026-12-13'].dinner.status, 'skipped');
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => !document.getElementById('ck-say-done'));
    assert.deepStrictEqual((await cook()).plan.days['2026-12-13'].dinner, dinner0);
  });

  await t.step('806: the Week page says "Mama cooks" for a day still to come, "Mama cooked" for today and before', async () => {
    const saved = await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      const keep = JSON.stringify({ a: s.plan.days['2026-12-12'].lunch, b: s.plan.days['2026-12-13'].dinner });
      s.plan.days['2026-12-12'].lunch = { recipeId: null, title: '', status: 'mama', note: 'Arroz caldo', marked: true };
      s.plan.days['2026-12-13'].dinner = { recipeId: null, title: '', status: 'mama', note: 'Pancit', marked: true };
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
      return keep;
    });
    await page.goto(base + '#cook/week');
    await page.waitForSelector('[data-wk-slot="2026-12-13|dinner"]');
    assert.ok((await page.textContent('[data-wk-slot="2026-12-13|dinner"]')).includes('Mama cooks: Pancit'));
    assert.ok((await page.textContent('[data-wk-slot="2026-12-12|lunch"]')).includes('Mama cooked: Arroz caldo'));
    await page.evaluate((keep) => {
      const k = JSON.parse(keep), s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      s.plan.days['2026-12-12'].lunch = k.a; s.plan.days['2026-12-13'].dinner = k.b;
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
    }, saved);
    await page.goto(base + '#cook/say');
    await page.waitForSelector('#ck-say-text');
  });

  await t.step('807: "my parents are coming for dinner tomorrow" -> a Guests card (2, editable); Add sets the meal\'s guests; Undo', async () => {
    await page.goto(base + '#cook/log'); await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', 'my parents are coming for dinner tomorrow');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-guests');
    assert.strictEqual(await page.textContent('#ck-say-card fieldset legend'), 'Guests for a meal');
    assert.strictEqual(await page.inputValue('#ck-say-0-guests'), '2');
    await page.setViewportSize({ width: 320, height: 640 });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'night', textSize: 1.3 })); WL.applyLook(); });
    const a = await audit('#ck-say-card button, #ck-say-card input, #ck-say-card select', '#ck-say-card *');
    assert.deepStrictEqual([a.small, a.low, a.over], [[], [], 0]);
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1 })); WL.applyLook(); });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.fill('#ck-say-0-guests', '3');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    assert.strictEqual((await cook()).planner.guests['2026-12-13|dinner'], 3);
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => !document.getElementById('ck-say-done'));
    assert.strictEqual((await cook()).planner.guests['2026-12-13|dinner'], undefined);
  });

  await t.step('809: a day out all day from Tell Cooking: the Week page shows "Out all day ✓" and the note under the day; Today\'s card on that day says Out / party with the note', async () => {
    await page.goto(base + '#cook/log'); await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', "we'll be at a birthday party all day today");
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-slot');
    assert.strictEqual(await page.inputValue('#ck-say-0-slot'), 'all');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    await page.goto(base + '#cook/week');
    await page.waitForSelector('[data-wk-day="2026-12-12"]');
    const day = await page.textContent('[data-wk-day="2026-12-12"]');
    assert.ok(day.includes('Out all day ✓') && day.includes('Birthday party'), day.slice(0, 200));
    await page.goto(base + '#cook');
    await page.waitForSelector('#ck-say-open');
    assert.ok((await page.textContent('#view')).includes('Out / party: Birthday party'), 'Today');
    // back as it was: the Week page's own Out all day toggle
    await page.goto(base + '#cook/week');
    await page.click('[data-wk-dayout="2026-12-12"]');
    await page.waitForFunction(() => document.querySelector('[data-wk-dayout="2026-12-12"]').getAttribute('aria-pressed') === 'false');
    const st = await cook();
    assert.ok(!(st.planner.days['2026-12-12'] || {}).out);
    await page.goto(base + '#cook/say');
    await page.waitForSelector('#ck-say-text');
  });

  await t.step('811: "mama made sinigang for lunch" -> a Mama cooked card (what she made, Yesterday / Today, meal); Add marks today\'s lunch Mama cooked; Undo', async () => {
    const lunch0 = (await cook()).plan.days['2026-12-12'].lunch;
    await page.goto(base + '#cook/log'); await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', 'mama made sinigang for lunch');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-note');
    assert.strictEqual(await page.textContent('#ck-say-card fieldset legend'), 'Mama cooked');
    assert.strictEqual(await page.inputValue('#ck-say-0-note'), 'Sinigang');
    assert.strictEqual(await page.inputValue('#ck-say-0-day'), '2026-12-12');
    assert.strictEqual(await page.inputValue('#ck-say-0-slot'), 'lunch');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    const st = await cook();
    assert.deepStrictEqual([st.plan.days['2026-12-12'].lunch.status, st.plan.days['2026-12-12'].lunch.note], ['mama', 'Sinigang']);
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => !document.getElementById('ck-say-done'));
    assert.deepStrictEqual((await cook()).plan.days['2026-12-12'].lunch, lunch0);
  });

  await t.step('812: "we ordered pizza for lunch" -> an Ate out / takeout card + the pizza food log line; Add sets lunch out (Pizza (takeout)) and logs it; Undo', async () => {
    const st0 = await cook();
    await page.goto(base + '#cook/log'); await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', 'we ordered pizza for lunch');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-note');
    const legends = await page.$$eval('#ck-say-card fieldset legend', (ls) => ls.map((l) => l.textContent));
    assert.strictEqual(legends[0], 'Ate out / takeout');
    assert.strictEqual(await page.inputValue('#ck-say-0-note'), 'Pizza (takeout)');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    const st = await cook();
    assert.deepStrictEqual([st.plan.days['2026-12-12'].lunch.status, st.plan.days['2026-12-12'].lunch.note], ['out', 'Pizza (takeout)']);
    assert.ok(st.logs.length > st0.logs.length);
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => !document.getElementById('ck-say-done'));
    const st2 = await cook();
    assert.deepStrictEqual([st2.plan.days['2026-12-12'].lunch, st2.logs.length], [st0.plan.days['2026-12-12'].lunch, st0.logs.length]);
  });

  await t.step('813: "move tomorrow\'s dinner to tonight" -> a Move a meal card (to Today, dinner; says what goes back); Add swaps them; Undo', async () => {
    const days0 = (await cook()).plan.days;
    await page.goto(base + '#cook/log'); await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', "move tomorrow's dinner to tonight");
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-day');
    assert.strictEqual(await page.textContent('#ck-say-card fieldset legend'), 'Move a meal');
    assert.deepStrictEqual([await page.inputValue('#ck-say-0-day'), await page.inputValue('#ck-say-0-slot')], ['2026-12-12', 'dinner']);
    assert.ok((await page.textContent('#ck-say-card')).includes(days0['2026-12-13'].dinner.title));
    await page.setViewportSize({ width: 320, height: 640 });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'night', textSize: 1.3 })); WL.applyLook(); });
    const a = await audit();
    assert.deepStrictEqual([a.small, a.low, a.over], [[], [], 0]);
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1 })); WL.applyLook(); });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    let st = await cook();
    assert.deepStrictEqual([st.plan.days['2026-12-12'].dinner.title, st.plan.days['2026-12-13'].dinner.title], [days0['2026-12-13'].dinner.title, days0['2026-12-12'].dinner.title]);
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => !document.getElementById('ck-say-done'));
    st = await cook();
    assert.deepStrictEqual([st.plan.days['2026-12-12'].dinner, st.plan.days['2026-12-13'].dinner], [days0['2026-12-12'].dinner, days0['2026-12-13'].dinner]);
  });

  await t.step('764: Recent under Tell Cooking: the sentences added (what each did); tap one to check it again; Undo takes it off', async () => {
    await page.goto(base + '#cook/say');
    await page.waitForSelector('#ck-say-recent');
    // the sentences earlier steps added and kept (the undone ones are off the list)
    const texts = await page.$$eval('#ck-say-recent [data-say-again]', (els) => els.map((e) => e.textContent));
    assert.ok(texts.length >= 1 && texts.length <= 8 && !texts.some((x) => /make tinola tomorrow|leftover pinakbet/.test(x)), JSON.stringify(texts));
    await page.fill('#ck-say-text', 'we ate a banana');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-add');
    assert.strictEqual(await page.$('#ck-say-recent'), null, 'hidden while a card is open');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    assert.ok(/we ate a banana/.test(await page.textContent('#ck-say-recent li')));
    assert.ok(/Food log/.test(await page.textContent('#ck-say-recent li .meta')));
    let st = await cook();
    assert.strictEqual(st.sayRecent[0].text, 'we ate a banana');
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => !document.getElementById('ck-say-done'));
    assert.ok(!/we ate a banana/.test(await page.textContent('#ck-say-recent')), 'undone: off the list');
    // tap one: its card, nothing saved yet
    const n0 = (await cook()).logs.length;
    await page.click('[data-say-again="0"]');
    await page.waitForSelector('#ck-say-card');
    assert.strictEqual((await cook()).logs.length, n0);
    await page.click('#ck-say-cancel');
    // 320 px, 1.3x text, night: no overflow, 44 px targets
    await page.setViewportSize({ width: 320, height: 640 });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'night', textSize: 1.3 })); WL.applyLook(); });
    const r = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - window.innerWidth,
      small: Array.from(document.querySelectorAll('[data-say-again]')).map((e) => { const b = e.getBoundingClientRect(); return { w: b.width, h: b.height, right: b.right }; }).filter((x) => x.w < 44 || x.h < 44 || x.right > window.innerWidth + 1) }));
    assert.deepStrictEqual(r, { over: 0, small: [] });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1 })); WL.applyLook(); });
    await page.setViewportSize({ width: 390, height: 844 });
  });

  await t.step('817: each new card kind leaves a readable line in Recent (what it did), and Undo takes it off again', async () => {
    await page.goto(base + '#cook/say');
    await page.waitForSelector('#ck-say-text');
    for (const [said, did] of [['mama is cooking tomorrow night', /Tomorrow’s dinner: Mama cooks/], ["we're eating out on sunday", /Tomorrow’s dinner: out \/ party/],
      ['skip lunch tomorrow', /Tomorrow’s lunch: not making it/], ["we're having 3 guests for dinner tomorrow", /Tomorrow’s dinner: \+3 guests/],
      ["move tomorrow's dinner to tonight", /Today’s dinner: .+ · Tomorrow’s dinner: /], ['mama made sinigang for lunch', /Today’s lunch: Mama cooked \(Sinigang\)/],
      ['we ordered pizza for lunch', /Today’s lunch: ate out \/ takeout/], ['I made adobo for lunch, there\'s 4 servings', /Cooked food: Adobo, 4 servings left/]]) {
      const st0 = await cook();
      await page.fill('#ck-say-text', said);
      await page.click('#ck-say-check');
      await page.waitForSelector('#ck-say-add');
      await page.click('#ck-say-add');
      await page.waitForSelector('#ck-say-done');
      const li = await page.textContent('#ck-say-recent li');
      assert.ok(li.includes(said.replace(/'/g, '’')) || li.includes(said), said + ' | ' + li);
      assert.ok(did.test(await page.textContent('#ck-say-recent li .meta')), said + ' | ' + (await page.textContent('#ck-say-recent li .meta')));
      await page.click('#ck-say-undo');
      await page.waitForFunction(() => !document.getElementById('ck-say-done'));
      const st = await cook();
      assert.deepStrictEqual([st.plan.days, st.planner.guests, st.planner.cooked, st.logs.length], [st0.plan.days, st0.planner.guests, st0.planner.cooked, st0.logs.length], 'undo: ' + said);
      assert.ok(!(st.sayRecent || []).some((x) => x.text === said), 'off Recent: ' + said);
    }
  });

  await t.step('820: the Mama cooked and Ate out / takeout cards (with the food log line) at 320 px, 1.3x text, light / dark / night', async () => {
    await page.goto(base + '#cook/say');
    await page.waitForSelector('#ck-say-text');
    for (const said of ['mama made sinigang for lunch', 'we ordered pizza for lunch']) {
      await page.fill('#ck-say-text', said);
      await page.click('#ck-say-check');
      await page.waitForSelector('#ck-say-add');
      for (const theme of ['light', 'dark', 'night']) {
        await page.setViewportSize({ width: 320, height: 640 });
        await page.evaluate((th) => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: th, textSize: 1.3 })); WL.applyLook(); }, theme);
        const a = await audit();
        assert.deepStrictEqual([a.small, a.low, a.over], [[], [], 0], said + ' ' + theme);
      }
      await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1 })); WL.applyLook(); });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.click('#ck-say-cancel');
    }
  });

  await t.step('814: "we\'re having 4 guests for dinner tomorrow" when that dinner is Mama\'s: the card says so with "Cook it instead" (ticked, 44 px, 320 px 1.3x night); unticked keeps it Mama\'s; ticked puts it back on the plan; Undo', async () => {
    await page.goto(base + '#cook/say');
    const slot0 = await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      const d = s.plan.days['2026-12-13'].dinner, keep = JSON.parse(JSON.stringify(d));
      Object.assign(d, { status: 'mama', note: 'sinigang', marked: true });
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      return keep;
    });
    await page.reload();
    const ask = async () => {
      await page.fill('#ck-say-text', "we're having 4 guests for dinner tomorrow");
      await page.click('#ck-say-check');
      await page.waitForSelector('#ck-say-0-cookit');
    };
    await ask();
    assert.ok((await page.textContent('#ck-say-card')).includes('Tomorrow’s dinner is Mama’s (sinigang).'));
    assert.strictEqual(await page.isChecked('#ck-say-0-cookit'), true);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'night', textSize: 1.3 })); WL.applyLook(); });
    const a = await audit();
    assert.deepStrictEqual([a.small, a.low, a.over], [[], [], 0]);
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1 })); WL.applyLook(); });
    await page.setViewportSize({ width: 390, height: 844 });
    // unticked: the guests only, the dinner stays Mama's
    await page.uncheck('#ck-say-0-cookit');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    let st = await cook();
    assert.deepStrictEqual([st.plan.days['2026-12-13'].dinner.status, st.planner.guests['2026-12-13|dinner']], ['mama', 4]);
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => !document.getElementById('ck-say-done'));
    // ticked: back on the plan, then Undo makes it Mama's again
    await ask();
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    st = await cook();
    assert.deepStrictEqual([st.plan.days['2026-12-13'].dinner.status, st.plan.days['2026-12-13'].dinner.title, st.planner.guests['2026-12-13|dinner']], ['planned', slot0.title, 4]);
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => !document.getElementById('ck-say-done'));
    st = await cook();
    assert.deepStrictEqual([st.plan.days['2026-12-13'].dinner.status, st.planner.guests['2026-12-13|dinner']], ['mama', undefined]);
    await page.evaluate((keep) => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      s.plan.days['2026-12-13'].dinner = keep;
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
    }, slot0);
    await page.reload();
    await page.waitForSelector('#ck-say-text');
  });

  await t.step('827: "let\'s have tinola this weekend" on a Saturday -> a Plan a meal card on today (Sunday in the day select); not the chat', async () => {
    await page.goto(base + '#cook/say');
    await page.waitForSelector('#ck-say-text');
    await page.fill('#ck-say-text', "let's have tinola this weekend");
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-day');
    assert.strictEqual(await page.inputValue('#ck-say-0-day'), '2026-12-12');
    assert.ok(await page.$('#ck-say-0-day option[value="2026-12-13"]'), 'Sunday to pick');
    await page.click('#ck-say-cancel');
  });

  await t.step('828: "we\'re out of eggs and low on milk" -> an Out of card (eggs) and a Running low card (milk); Undo', async () => {
    await page.goto(base + '#cook/say');
    await page.waitForSelector('#ck-say-text');
    await page.fill('#ck-say-text', "we're out of eggs and low on milk");
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-1-0-name');
    assert.deepStrictEqual([await page.inputValue('#ck-say-0-0-name'), await page.inputValue('#ck-say-1-0-name')], ['eggs', 'milk']);
    assert.strictEqual(await page.$$eval('#ck-say-card fieldset', (f) => f.length), 2);
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-undo');
    await page.click('#ck-say-undo');
    await page.waitForFunction(() => !document.getElementById('ck-say-done'));
  });

  await t.step('829: "we finished the bread" with bread in the fridge -> an Out of card (from the Cooking page\'s fridge list)', async () => {
    await page.goto(base + '#cook/say');
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      s.pantry.push({ id: 'p829', name: 'sourdough bread', qty: 1, unit: '', status: 'plenty', expires: null, cat: 'bakery', added: '2026-12-12', updated: '2026-12-12' });
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
    });
    await page.reload();
    await page.waitForSelector('#ck-say-text');
    await page.fill('#ck-say-text', 'we finished the sourdough bread');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-0-name');
    assert.strictEqual(await page.inputValue('#ck-say-0-0-name'), 'sourdough bread');
    assert.ok(/Out of/.test(await page.textContent('#ck-say-card')));
    await page.click('#ck-say-cancel');
  });

  await t.step('763: the done card\'s Food log button opens the day the lines went in ("yesterday" -> yesterday\'s log; today -> the log)', async () => {
    await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', 'yesterday we had pancit for dinner');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-add');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-log');
    assert.strictEqual(await page.getAttribute('#ck-say-log', 'href'), '#cook/log/2026-12-11');
    await page.click('#ck-say-log');
    await page.waitForFunction(() => location.hash === '#cook/log/2026-12-11');
    await page.waitForFunction(() => /pancit/.test(document.querySelector('main, #view, body').textContent));
    await page.goto(base + '#cook/say');
    await page.fill('#ck-say-text', 'we ate an apple');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-add');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-log');
    assert.strictEqual(await page.getAttribute('#ck-say-log', 'href'), '#cook/log');
  });

  await t.step('759: "we have 2 servings of adobo left" with adobo in the fridge: a servings box (editable); Add sets it', async () => {
    await page.goto(base + '#cook/say');
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      s.planner.cooked = [{ key: '2026-12-11|dinner', title: 'Pork adobo', servings: 4, made: '2026-12-11', left0: 4 }];
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
    });
    await page.reload();
    await page.fill('#ck-say-text', 'we have 2 servings of adobo left');
    await page.click('#ck-say-check');
    await page.waitForSelector('#ck-say-0-servings');
    assert.strictEqual(await page.inputValue('#ck-say-0-servings'), '2');
    await page.fill('#ck-say-0-servings', '1');
    await page.click('#ck-say-add');
    await page.waitForSelector('#ck-say-done');
    assert.strictEqual((await cook()).planner.cooked[0].servings, 1);
  });

  assert.deepStrictEqual(t.errors, []);
  await t.close('voice');
})().catch((e) => { console.error(e); process.exit(1); });

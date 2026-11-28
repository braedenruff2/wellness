/* Task 520: deleting a row with the keyboard (or a screen reader) keeps focus in the list: on the same button of the
   row that took its place, or the one before when it was the last, else the list's own box. Before, every one of
   these redrew the screen and focus fell back to the top of the page. */
'use strict';
const assert = require('assert');
const W = require('./lib/web.cjs');
const { simulate } = require('./lib/year.cjs');
(async () => {
  const DAYS = 10;
  const stores = simulate(DAYS);
  stores['fc.v1'].prayers = [1, 2, 3].map((i) => ({ id: 'p' + i, text: 'Prayer ' + i, at: new Date(2026, 10, 20, 9, i).toISOString(), answered: null, note: '' }));
  stores['wl.cook.v1'].logs = [1, 2, 3].map((i) => ({ id: 'lg' + i, at: new Date(2026, 10, 27, 12, i).toISOString(), date: '2026-11-27', who: 'me', meal: 'lunch', text: 'rice and egg ' + i, portion: 'Regular', tags: [] }));
  const json = Object.fromEntries(Object.entries(stores).map(([k, v]) => [k, JSON.stringify(v)]));
  const t = await W.open({ time: new Date(2026, 10, 27, 18, 0) });
  const { page, base } = t;
  await page.addInitScript((json) => {
    if (sessionStorage.getItem('seeded')) return;
    for (const [k, v] of Object.entries(json)) localStorage.setItem(k, v);
    sessionStorage.setItem('seeded', '1');
  }, json);
  await page.goto(base + '#home'); await page.waitForSelector('.home-card');
  // focus the n-th visible button, press Enter twice (arm, then delete) unless once is enough; report where focus is
  const del = (sel, n, twice) => page.evaluate(([sel, n, twice]) => {
    const vis = () => [...document.querySelectorAll('#view ' + sel)].filter((e) => e.offsetParent !== null);
    const before = vis().length, b = vis()[n];
    if (!b) return { err: 'no button ' + n + ' of ' + before };
    b.focus();
    const press = () => document.activeElement.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    press(); if (twice) press();
    const ae = document.activeElement, all = vis();
    return { before, after: all.length, idx: all.indexOf(ae), tag: ae && ae.tagName, id: ae && ae.id, body: ae === document.body };
  }, [sel, n, twice]);
  const cases = [
    ['#faith/journal', '.del', true], ['#faith/prayers', '.pdel', true], ['#journal', '.del', true],
    ['#cook/log', '.ck-log-del', false], ['#cook/pantry', '[data-pdel]', false]
  ];
  for (const [route, sel, twice] of cases) {
    await t.step(route + ' ' + sel + ': focus stays on the next row\'s button, then the one before at the end', async () => {
      await page.goto(base + route); await page.waitForTimeout(150);
      const r1 = await del(sel, 0, twice);
      assert.ok(!r1.err, r1.err);
      assert.strictEqual(r1.after, r1.before - 1, 'a row went: ' + JSON.stringify(r1));
      assert.strictEqual(r1.idx, 0, 'focus on the row that took its place: ' + JSON.stringify(r1));
      const last = r1.after - 1;
      const r2 = await del(sel, last, twice);
      assert.strictEqual(r2.idx, last - 1, 'the last one: focus on the one before: ' + JSON.stringify(r2));
    });
  }
  await t.step('the last row of a list: focus on the list\'s heading or a button, never a text box (no keyboard popping up)', async () => {
    await page.goto(base + '#cook/log'); await page.waitForTimeout(150);
    const r = await page.evaluate(() => {
      const ae = () => document.activeElement;
      let b; while ((b = [...document.querySelectorAll('#view .ck-log-del')].filter((e) => e.offsetParent !== null)[0])) { b.focus(); b.click(); }
      return { tag: ae().tagName, body: ae() === document.body, text: /^(INPUT|TEXTAREA)$/.test(ae().tagName) };
    });
    assert.ok(!r.body && !r.text, JSON.stringify(r));
    await page.goto(base + '#faith/prayers'); await page.waitForSelector('.pdel');
    const r2 = await page.evaluate(() => {
      let b, n = 0; while ((b = [...document.querySelectorAll('#view .pdel')].filter((e) => e.offsetParent !== null)[0]) && n++ < 50) { b.focus(); b.click(); document.activeElement.click(); }
      const a = document.activeElement; return { id: a.id, tag: a.tagName, body: a === document.body };
    });
    assert.ok(!r2.body && r2.tag !== 'INPUT' && r2.tag !== 'TEXTAREA', JSON.stringify(r2));
  });
  await t.step('535: with a search filter on (#journal), focus goes to the next row the filter still shows', async () => {
    await page.evaluate(() => {
      const st = window.FC.state();
      for (let i = 0; i < 12; i++) st.journal.unshift({ id: 'sx' + i, at: new Date(2026, 10, 26, 8, i).toISOString(), day: null, kind: 'journal', text: (i % 2 ? 'apple ' : 'pear ') + 'entry ' + i });
      window.FC.save();
    });
    await page.goto(base + '#home'); await page.goto(base + '#journal'); await page.waitForSelector('#j-search');
    const r = await page.evaluate(() => {
      const js = document.getElementById('j-search');
      const all = [...document.querySelectorAll('#view .del')].filter((e) => e.offsetParent !== null);
      js.value = 'apple'; js.oninput();
      const vis = () => [...document.querySelectorAll('#view .del')].filter((e) => e.offsetParent !== null);
      const shown = vis().length, b = vis()[0]; b.focus(); b.click(); document.activeElement.click();
      const a = document.activeElement;
      return { all: all.length, shown, after: vis().length, idx: vis().indexOf(a), filter: document.getElementById('j-search').value, visible: a.offsetParent !== null };
    });
    assert.ok(r.shown > 1, JSON.stringify(r));
    assert.strictEqual(r.filter, 'apple', 'the filter stays');
    assert.strictEqual(r.after, r.shown - 1, JSON.stringify(r));
    assert.ok(r.idx === 0 && r.visible, 'on the next shown row: ' + JSON.stringify(r));
  });
  await t.step('#todo: Delete in a task\'s ⋯ sheet: focus on the ⋯ of the task that took its place', async () => {
    await page.goto(base + '#todo'); await page.waitForSelector('[data-more]');
    const r = await page.evaluate(() => {
      const vis = () => [...document.querySelectorAll('#view [data-more]')].filter((e) => e.offsetParent !== null);
      const n = vis().length, b = vis()[1]; b.focus(); b.click();
      const d = document.getElementById('td-del'); d.focus(); d.click(); d.click();
      return { n, after: vis().length, idx: vis().indexOf(document.activeElement) };
    });
    assert.strictEqual(r.after, r.n - 1, JSON.stringify(r));
    assert.strictEqual(r.idx, 1, JSON.stringify(r));
  });
  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('row focus after delete');
})().catch((e) => { console.error(String(e && e.stack || e).slice(0, 3000)); process.exit(1); });

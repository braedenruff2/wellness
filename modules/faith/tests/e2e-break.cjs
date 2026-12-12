/* 734: after days away the Faith day just picks up at the next day: Home's card, Home's today item and the Faith
   page name that day plainly, with no "missed", streak or catch-up wording (he asked not to be marked inconsistent). */
'use strict';
const assert = require('assert');
const Wb = require('../../../tests/lib/web.cjs');
(async () => {
  const t = await Wb.open({ time: new Date(2026, 11, 12, 19, 0) });
  const { page, base } = t;
  const GUILT = /missed|streak|catch up|behind|fell off|days? ago|inconsistent|you skipped/i;
  await page.addInitScript(() => {
    if (localStorage.getItem('fc.v1')) return;
    const done = {}; for (let k = 1; k <= 11; k++) done[k] = '2026-11-' + String(18 + k).padStart(2, '0');
    localStorage.setItem('fc.v1', JSON.stringify({ version: 1, started: '2026-11-18', done, journal: [], prayers: [] }));
  });
  await t.step('11 days after day 11: Home offers day 12 plainly', async () => {
    await page.goto(base + '#home');
    await page.waitForSelector('.home-card[data-module="faith"]');
    const card = await page.textContent('.home-card[data-module="faith"]');
    assert.ok(/Day 12: /.test(card), card);
    assert.ok(!GUILT.test(card), card);
    const li = await page.evaluate(() => { const x = [...document.querySelectorAll('#wl-today li')].find((e) => /Faith/.test(e.textContent)); return x ? x.textContent : ''; });
    assert.ok(/Faith: day 12/.test(li) && !GUILT.test(li), li);
  });
  await t.step('the Faith page opens day 12, nothing about the gap in its own wording', async () => {
    await page.goto(base + '#faith/today');
    await page.waitForSelector('#pray-card');
    const view = await page.textContent('#view');
    const title = await page.evaluate(() => FC.dayTitle(12));
    assert.ok(/Day 12/.test(view) && view.includes(title), view.slice(0, 300));
    const chrome = await page.evaluate(() => [...document.querySelectorAll('#view .meta, #view .ui')].map((e) => e.textContent).join(' | '));
    // "No streaks, no pressure" under the done button is the opposite of guilt: leave it out of the check
    assert.ok(/No streaks/.test(chrome), 'the page says there are no streaks');
    assert.ok(!GUILT.test(chrome.replace(/No streaks[^|]*/g, '')), chrome.slice(0, 600));
  });
  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('faith after a break');
})().catch((e) => { console.error(e); process.exit(1); });

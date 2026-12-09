/* 631: a new week's lessons arrive while the last week isn't finished (week 2 lesson 7 next, week 3 ready):
   Home and the Tagalog card name the next lesson's week and say the new week is ready; the order stays. */
'use strict';
const assert = require('assert');
const Wb = require('../../../tests/lib/web.cjs');
(async () => {
  const t = await Wb.open({ time: new Date(2026, 11, 8, 18, 0) });
  const { page, base } = t;
  await page.goto(base + '#home');
  const packs = await page.evaluate(() => (window.TL_PACKS || []).map((p) => ({ id: p.id, week: p.week, n: p.lessons.length })).sort((a, b) => (a.id < b.id ? -1 : 1)));
  assert.ok(packs.length >= 3, JSON.stringify(packs));

  await t.step('week 2 lesson 7 next, week 3 ready: Home says so, the card too, and the link opens week 2 lesson 7', async () => {
    const [w1, w2, w3] = packs;
    await page.evaluate(([w1id, w2id]) => {
      const done = {};
      (window.TL_PACKS || []).forEach((p) => p.lessons.forEach((l) => {
        if (p.id === w1id || (p.id === w2id && l.day < 7)) done[p.id + '/' + l.day] = '2026-12-01T20:00:00.000Z';
      }));
      localStorage.setItem('wl.tagalog.v1', JSON.stringify({ packs: {}, done, cards: {}, answers: [], reviews: [] }));
    }, [w1.id, w2.id]);
    await page.reload(); await page.waitForSelector('#view');
    await page.waitForTimeout(100);
    const txt = await page.textContent('#view');
    const later = packs.slice(2).length;
    const want = later === 1 ? 'week ' + w3.week + ' is ready' : later + ' new weeks are ready';
    assert.ok(txt.includes('Tagalog: lesson 7 of week ' + w2.week) && txt.includes('(' + want + ')'), txt.slice(0, 600));
    const card = await page.textContent('#tl-card-weeks');
    assert.ok(/^Lesson 7 of week \d+ first, then /.test(card), card);
    const href = await page.evaluate(() => { const a = [...document.querySelectorAll('#view a')].find((x) => /lesson 7 of week/i.test(x.textContent)); return a && a.getAttribute('href'); });
    assert.strictEqual(href, '#tagalog/l/' + w2.id + '/7');
  });

  await t.step('only the newest week left: no "ready" wording', async () => {
    const last = packs[packs.length - 1];
    await page.evaluate((lastId) => {
      const done = {};
      (window.TL_PACKS || []).forEach((p) => p.lessons.forEach((l) => { if (p.id !== lastId) done[p.id + '/' + l.day] = '2026-12-01T20:00:00.000Z'; }));
      localStorage.setItem('wl.tagalog.v1', JSON.stringify({ packs: {}, done, cards: {}, answers: [], reviews: [] }));
    }, last.id);
    await page.reload(); await page.waitForTimeout(100);
    const txt = await page.textContent('#view');
    assert.ok(/Tagalog: lesson 1(?!\d)/.test(txt) && !/ready\)/.test(txt) && !/Tagalog: lesson 1 of week/.test(txt), txt.slice(0, 600));
    assert.strictEqual(await page.$('#tl-card-weeks'), null);
  });

  await t.step('a week that is no longer new (its Wednesday over a week ago): Home stays short, the card still says it', async () => {
    const [w1, w2] = packs;
    await page.clock.setSystemTime(new Date(2026, 11, 12, 18, 0)); // Sat 12 Dec: week 3 (2 Dec) is 10 days old
    await page.evaluate(([w1id, w2id]) => {
      const done = {};
      (window.TL_PACKS || []).forEach((p) => p.lessons.forEach((l) => {
        if (p.id === w1id || (p.id === w2id && l.day < 7)) done[p.id + '/' + l.day] = '2026-12-01T20:00:00.000Z';
      }));
      localStorage.setItem('wl.tagalog.v1', JSON.stringify({ packs: {}, done, cards: {}, answers: [], reviews: [] }));
    }, [w1.id, w2.id]);
    await page.goto(base + '#home'); await page.reload(); await page.waitForTimeout(100);
    const txt = await page.textContent('#view');
    if (packs.every((p) => p.id < '2026-12-05')) {
      assert.ok(/Tagalog: lesson 7(?!\d)/.test(txt) && !/Tagalog: lesson 7 of week/.test(txt), txt.slice(0, 600));
    }
    assert.ok(await page.$('#tl-card-weeks'), 'the card still names the waiting week');
  });

  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('tagalog e2e-weeks');
})().catch((e) => { console.error(String(e && e.stack || e).slice(0, 3000)); process.exit(1); });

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

  await t.step('860: week 2 lesson 7 next on Fri 18 Dec, week 4 (16 Dec) is this week: the card also offers week 4 lesson 1; not once that week is over', async () => {
    const w4 = packs.filter((p) => p.id === '2026-12-16')[0];
    if (!w4) return; // the bundle moved on
    const [w1, w2] = packs;
    const seed = (extra) => page.evaluate(([w1id, w2id, extra]) => {
      const done = {};
      (window.TL_PACKS || []).forEach((p) => p.lessons.forEach((l) => {
        if (p.id === w1id || (p.id === w2id && l.day < 7)) done[p.id + '/' + l.day] = '2026-12-01T20:00:00.000Z';
      }));
      (extra || []).forEach((k) => { done[k] = '2026-12-17T15:00:00.000Z'; });
      localStorage.setItem('wl.tagalog.v1', JSON.stringify({ packs: {}, done, cards: {}, answers: [], reviews: [] }));
    }, [w1.id, w2.id, extra]);
    await page.clock.setSystemTime(new Date(2026, 11, 18, 18, 0));
    await seed([]);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'night', textSize: 1.3 })); });
    await page.goto(base + '#home'); await page.reload(); await page.waitForSelector('#tl-card-thisweek');
    assert.strictEqual(await page.getAttribute('#tl-card-thisweek', 'href'), '#tagalog/l/2026-12-16/1');
    assert.strictEqual((await page.textContent('#tl-card-thisweek')).trim(), 'This week (week 4): lesson 1');
    assert.ok(/^Or start this week’s: Christmas with the family\.$/.test((await page.textContent('#tl-card-thiswk')).trim()), await page.textContent('#tl-card-thiswk'));
    const startHref = await page.evaluate(() => { const a = [...document.querySelectorAll('#view a.btn.primary')].find((x) => x.getAttribute('href').indexOf('#tagalog/l/') === 0); return a && a.getAttribute('href'); });
    assert.strictEqual(startHref, '#tagalog/l/' + w2.id + '/7', 'Start still opens the next lesson in order');
    const bb = await page.locator('#tl-card-thisweek').boundingBox();
    assert.ok(bb.height >= 44 && bb.width >= 44 && bb.x + bb.width <= 320, JSON.stringify(bb));
    assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0);
    // 861: the Tagalog page offers it too
    await page.goto(base + '#tagalog'); await page.waitForSelector('#tl-thisweek-go');
    assert.strictEqual(await page.getAttribute('#tl-thisweek-go', 'href'), '#tagalog/l/2026-12-16/1');
    assert.ok(/Or this week’s: Christmas with the family/.test(await page.textContent('#tl-thisweek')));
    const bb2 = await page.locator('#tl-thisweek-go').boundingBox();
    assert.ok(bb2.height >= 44 && bb2.width >= 44 && bb2.x + bb2.width <= 320, JSON.stringify(bb2));
    assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0);
    await page.goto(base + '#home'); await page.waitForSelector('#tl-card-thisweek');
    // lesson 1 of week 4 done (out of order): the offer moves on to lesson 2; week 2 lesson 7 is still next
    await seed(['2026-12-16/1']);
    await page.reload(); await page.waitForSelector('#tl-card-thisweek');
    assert.strictEqual(await page.getAttribute('#tl-card-thisweek', 'href'), '#tagalog/l/2026-12-16/2');
    // Thu 24 Dec: week 4 is more than a week old: no offer (a newer bundled week, e.g. 23 Dec, is marked done so it
    // isn't offered as this week's instead)
    await seed(['2026-12-16/1'].concat(...packs.filter((p) => p.id > '2026-12-16').map((p) => Array.from({ length: p.n }, (_, d) => p.id + '/' + (d + 1)))));
    await page.clock.setSystemTime(new Date(2026, 11, 24, 18, 0));
    await page.reload(); await page.waitForTimeout(150);
    assert.strictEqual(await page.$('#tl-card-thisweek'), null);
    await page.goto(base + '#tagalog'); await page.waitForTimeout(150);
    assert.strictEqual(await page.$('#tl-thisweek'), null, '861: not on the page either');
    await page.goto(base + '#home');
    // on week 3 lesson 1 (2 Dec) on 18 Dec: 14 days behind: offered; on week 4 itself: not
    await page.clock.setSystemTime(new Date(2026, 11, 18, 18, 0));
    await page.evaluate(() => {
      const done = {};
      (window.TL_PACKS || []).forEach((p) => p.lessons.forEach((l) => { if (p.id < '2026-12-16') done[p.id + '/' + l.day] = '2026-12-10T20:00:00.000Z'; }));
      localStorage.setItem('wl.tagalog.v1', JSON.stringify({ packs: {}, done, cards: {}, answers: [], reviews: [] }));
    });
    await page.reload(); await page.waitForTimeout(150);
    assert.strictEqual(await page.$('#tl-card-thisweek'), null, 'next lesson already in this week');
    await page.setViewportSize({ width: 412, height: 860 });
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1 })); });
  });

  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('tagalog e2e-weeks');
})().catch((e) => { console.error(String(e && e.stack || e).slice(0, 3000)); process.exit(1); });

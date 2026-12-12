/* 723: back after a break. With 3+ days since the last Tagalog and a pile due, Home's card and today item offer
   "5 minutes" (10 review words, the least known first); finishing it counts as today's Tagalog and offers the next
   lesson; the next day Home is back to normal. Not on a sick day; not when he was here yesterday. */
'use strict';
const assert = require('assert');
const Wb = require('../../../tests/lib/web.cjs');
(async () => {
  const t = await Wb.open({ time: new Date(2026, 11, 12, 18, 0) });
  const { page, base } = t;
  const seed = (lastDay) => page.evaluate((last) => {
    const cards = {};
    for (let n = 0; n < 40; n++) cards['salita ' + n] = { en: 'word ' + n, box: n < 4 ? 1 : 3, due: '2026-12-02', seen: 3, right: 3, wrong: 0, from: '2026-11-25/1' };
    localStorage.setItem('wl.tagalog.v1', JSON.stringify({ packs: {}, done: { '2026-11-18/1': new Date(last + 'T20:00:00').toISOString() }, cards, answers: [], reviews: [] }));
    WL.modules.tagalog.reload();
  }, lastDay);
  const card = () => page.textContent('.home-card[data-module="tagalog"]');
  const store = () => page.evaluate(() => JSON.parse(localStorage.getItem('wl.tagalog.v1')));
  await page.goto(base + '#home');

  await t.step('11 days away, 40 due: Home offers 5 minutes (10 words), not the whole pile', async () => {
    await seed('2026-12-01');
    await page.goto(base + '#tagalog'); await page.goto(base + '#home');
    await page.waitForSelector('#tl-card-quick');
    assert.ok(/Back to Tagalog: 5 minutes/.test(await card()), await card());
    assert.ok(/10 review words, the ones you know least first, then Lesson \d+ if you like/.test(await page.textContent('#tl-card-back')), await page.textContent('#tl-card-back'));
    assert.ok(/Tagalog: 5 minutes to get back in \(10 words\)/.test(await page.textContent('#wl-today')), await page.textContent('#wl-today'));
    const h = await page.$eval('#tl-card-quick', (e) => Math.round(e.getBoundingClientRect().height));
    assert.ok(h >= 44, 'tap target ' + h);
  });

  await t.step('729: the Tagalog page offers the same 5 minutes, with the full review one tap away', async () => {
    await page.goto(base + '#tagalog');
    await page.waitForSelector('#tl-back-quick');
    assert.ok(/5 minutes to get back in10 words, the ones you know least first\. 40 due in all: they keep\./.test(await page.textContent('#tl-back')), await page.textContent('#tl-back'));
    assert.strictEqual(await page.getAttribute('#tl-back a.link', 'href'), '#tagalog/review');
    await page.goto(base + '#home');
    await page.waitForSelector('#tl-card-quick');
  });

  await t.step('5 minutes: one round of 10 (box 1 first), then "That\'s today\'s Tagalog" and the next lesson offered', async () => {
    await page.click('#tl-card-quick');
    await page.waitForSelector('#tl-show');
    assert.ok(/^10 words/.test(await page.textContent('#tl-due-line')), await page.textContent('#tl-due-line'));
    assert.ok(/^1 \/ 10/.test(await page.textContent('#tl-card .meta')));
    const seen = [];
    for (let i = 0; i < 10; i++) {
      seen.push((await page.textContent('#tl-card .big')).trim());
      await page.click('#tl-show'); await page.clock.runFor(450);
      await page.click(i === 0 ? '#tl-no' : '#tl-yes');
    }
    assert.ok(seen.slice(0, 4).every((w) => /^salita [0-3]\b/.test(w)), 'least known first: ' + seen.slice(0, 4));
    await page.waitForSelector('#tl-quick-done');
    assert.ok(/5 minutes done: 9 of 10 got\. That’s today’s Tagalog\./.test(await page.textContent('#tl-quick-done')), await page.textContent('#tl-quick-done'));
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'tl-quick-lesson', 'the next lesson under the finger');
    assert.ok(/^If you have time: Lesson \d+$/.test((await page.textContent('#tl-quick-lesson')).trim()));
    assert.ok(/30 more due/.test(await page.textContent('#tl-left')), 'more review stays one tap away');
    assert.strictEqual(await page.getAttribute('#tl-next-round', 'class'), null, 'Another 20 is not the main button here');
    assert.strictEqual((await store()).reviews.length, 10);
  });

  await t.step('Home after it: back in, counts for today; the next day it is a normal day', async () => {
    await page.goto(base + '#home');
    await page.waitForSelector('#tl-card-back');
    assert.ok(/✓ Back in: 5 minutes done/.test(await card()), await card());
    assert.ok(/Tagalog: back in, 5 minutes done/.test(await page.textContent('#wl-today')), await page.textContent('#wl-today'));
    await page.goto(base + '#tagalog');
    await page.waitForSelector('h1');
    assert.strictEqual(await page.$('#tl-back'), null, '729: done: the usual review card on the Tagalog page');
    await page.goto(base + '#home');
    await page.clock.setSystemTime(new Date(2026, 11, 13, 9, 0));
    await page.goto(base + '#tagalog'); await page.goto(base + '#home');
    await page.waitForSelector('.home-card[data-module="tagalog"]');
    assert.strictEqual(await page.$('#tl-card-back'), null, 'he was here yesterday: no back-in card');
    await page.clock.setSystemTime(new Date(2026, 11, 12, 18, 0));
  });

  await t.step('731: after the 5 minutes, "Another 20" is an ordinary round; "Go through again" says nothing about today', async () => {
    await seed('2026-12-01');
    await page.goto(base + '#tagalog/review/quick'); await page.reload();
    await page.waitForSelector('#tl-show');
    for (let i = 0; i < 10; i++) { await page.click('#tl-show'); await page.clock.runFor(450); await page.click(i < 2 ? '#tl-no' : '#tl-yes'); }
    await page.waitForSelector('#tl-quick-done');
    await page.click('#tl-repeat');
    for (let i = 0; i < 2; i++) { await page.click('#tl-show'); await page.clock.runFor(450); await page.click('#tl-yes'); }
    await page.waitForSelector('#tl-again-done');
    assert.strictEqual(await page.$('#tl-quick-done'), null);
    assert.strictEqual(await page.$('#tl-quick-lesson'), null, 'the lesson offer comes once');
    await page.click('#tl-next-round');
    assert.ok(/^Round 2 · 1 \/ 20/.test(await page.textContent('#tl-card .meta')), await page.textContent('#tl-card .meta'));
    for (let i = 0; i < 20; i++) { await page.click('#tl-show'); await page.clock.runFor(450); await page.click('#tl-yes'); }
    await page.waitForSelector('#tl-round-done');
    assert.strictEqual(await page.$('#tl-quick-done'), null, 'round 2 is a normal round');
    assert.strictEqual((await store()).reviews.length, 30, 'Go through again rescheduled nothing');
  });

  await t.step('731: only 6 due: the 5 minutes are those 6, then all done for today', async () => {
    await seed('2026-12-01');
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('wl.tagalog.v1')); Object.keys(s.cards).forEach((k, i) => { if (i >= 6) s.cards[k].due = '2026-12-20'; }); localStorage.setItem('wl.tagalog.v1', JSON.stringify(s)); WL.modules.tagalog.reload(); });
    await page.goto(base + '#home'); await page.reload();
    await page.waitForSelector('#tl-card-back');
    assert.ok(/6 review words/.test(await page.textContent('#tl-card-back')), await page.textContent('#tl-card-back'));
    await page.click('#tl-card-quick');
    await page.waitForSelector('#tl-show');
    assert.ok(/^6 words/.test(await page.textContent('#tl-due-line')));
    for (let i = 0; i < 6; i++) { await page.click('#tl-show'); await page.clock.runFor(450); await page.click('#tl-yes'); }
    await page.waitForSelector('#tl-quick-done');
    assert.ok(/6 of 6 got/.test(await page.textContent('#tl-quick-done')));
    assert.strictEqual(await page.$('#tl-next-round'), null, 'nothing more due');
    await page.goto(base + '#home');
    await page.waitForSelector('#tl-card-back');
    assert.ok(/Back in: 5 minutes done/.test(await card()), 'all that was due counts');
  });

  await t.step('2 days away: the usual card; a sick day: the sick card, not 5 minutes', async () => {
    await seed('2026-12-10');
    await page.goto(base + '#tagalog'); await page.goto(base + '#home');
    await page.waitForSelector('.home-card[data-module="tagalog"]');
    assert.strictEqual(await page.$('#tl-card-quick'), null, '2 days is not a break');
    await seed('2026-12-01');
    await page.evaluate(() => { const m = JSON.parse(localStorage.getItem('wl.me.v1') || '{}'); m.checkins = m.checkins || {}; m.checkins['2026-12-12'] = { sleep: '7 h+', wakes: '0', energy: 'Low', mood: 'OK', day: 'OK', note: 'sick with a cold, staying in bed', at: '2026-12-12T21:00:00.000Z' }; localStorage.setItem('wl.me.v1', JSON.stringify(m)); });
    await page.reload();
    await page.waitForSelector('.home-card[data-module="tagalog"]');
    assert.ok(await page.evaluate(() => !!(window.WLMe && WLMe.unwell && WLMe.unwell())), 'the check-in makes it a sick day');
    assert.strictEqual(await page.$('#tl-card-quick'), null, 'sick: rest first');
  });

  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('tagalog back-after-a-break');
})().catch((e) => { console.error(e); process.exit(1); });

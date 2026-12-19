/* 561: after days away 100+ words can be due at once. Review comes in rounds of 20, the least known first, with
   "Another N" at the end of each round; a "Go through again" between rounds changes nothing, and the next round
   reschedules as usual. */
'use strict';
const assert = require('assert');
const Wb = require('../../../tests/lib/web.cjs');
(async () => {
  const t = await Wb.open();
  const { page, base } = t;
  const seed = () => page.evaluate(() => {
    const cards = {};
    for (let n = 0; n < 45; n++) cards['salita ' + n] = { en: 'word ' + n, box: n < 5 ? 1 : n < 30 ? 4 : 3, due: '2026-11-10', seen: 3, right: 3, wrong: 0, from: '2026-11-04/1' };
    localStorage.setItem('wl.tagalog.v1', JSON.stringify({ packs: {}, done: {}, cards, answers: [], reviews: [] }));
  });
  const reveal = async () => { await page.click('#tl-show'); await page.clock.runFor(450); };
  const store = () => page.evaluate(() => JSON.parse(localStorage.getItem('wl.tagalog.v1')));
  const answer = async (oks) => { const seen = []; for (const ok of oks) { seen.push(await page.textContent('#tl-card .big')); await reveal(); await page.click(ok ? '#tl-yes' : '#tl-no'); } return seen; };
  await page.goto(base + '#home'); await seed();

  await t.step('45 due: the screen says rounds of 20; round 1 is 20 cards, the least known (box 1) first', async () => {
    await page.goto(base + '#tagalog/review'); await page.reload(); await page.waitForSelector('#tl-show');
    assert.ok(/45 due, in rounds of 20/.test(await page.textContent('#tl-due-line')), await page.textContent('#tl-due-line'));
    assert.ok(/^1 \/ 20/.test(await page.textContent('#tl-card .meta')), await page.textContent('#tl-card .meta'));
    const seen = await answer([false].concat(Array(19).fill(true)));
    assert.ok(seen.slice(0, 5).every((w) => /^salita [0-4]\b/.test(w.trim())), 'box-1 words first: ' + seen.slice(0, 5));
    assert.ok(/Round done:<\/b> 19 of 20|Round done: 19 of 20/.test(await page.textContent('#tl-round-done')), await page.textContent('#tl-round-done'));
    assert.ok(/25 more due/.test(await page.textContent('#tl-left')));
    assert.strictEqual((await page.textContent('#tl-next-round')).trim(), 'Another 20');
    // 594: focus on Another 20; a screen reader hears how the round went
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'tl-next-round');
    await page.clock.runFor(100);
    assert.ok(/Round done: 19 of 20 got\. 25 more due\./.test(await page.textContent('#tl-live')), await page.textContent('#tl-live'));
    assert.strictEqual(await page.getAttribute('#tl-live', 'aria-live'), 'polite');
    assert.strictEqual(await page.$('#me-ask, .me-ask'), null, 'no quick question until the last round');
    const s = await store();
    assert.strictEqual(s.reviews.length, 20, 'one review logged per card');
  });

  await t.step('"Go through that one again" between rounds reschedules nothing; the next round still does', async () => {
    const before = await store();
    await page.click('#tl-repeat');
    await page.waitForSelector('#tl-show');
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'tl-show', '674: focus on #tl-show on repeat');
    await answer([true]);
    assert.ok(/1 of 1 this time/.test(await page.textContent('#tl-again-done')));
    assert.strictEqual((await store()).reviews.length, before.reviews.length, 'the repeat logs no review');
    assert.ok(await page.$('#tl-next-round'), 'Another round still offered after the repeat');
    await page.click('#tl-next-round');
    await page.waitForSelector('#tl-show');
    assert.ok(/Round 2 · 1 \/ 20/.test(await page.textContent('#tl-card .meta')), await page.textContent('#tl-card .meta'));
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'tl-show', 'focus on the first card');
    await answer(Array(20).fill(true));
    assert.strictEqual((await store()).reviews.length, 40, 'round 2 rescheduled (not treated as a repeat)');
    assert.strictEqual((await page.textContent('#tl-next-round')).trim(), 'Another 5');
  });

  await t.step('the last round ends with All done; every card moved on', async () => {
    await page.click('#tl-next-round');
    await page.waitForSelector('#tl-show');
    assert.ok(/Round 3 · 1 \/ 5/.test(await page.textContent('#tl-card .meta')));
    await answer(Array(5).fill(true));
    assert.ok(/All done/.test(await page.textContent('#tl-card')));
    assert.strictEqual(await page.$('#tl-next-round'), null);
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'tl-back', 'nothing left: focus on Back');
    await page.clock.runFor(100);
    assert.ok(/All done\. See you tomorrow\./.test(await page.textContent('#tl-live')), await page.textContent('#tl-live'));
    const s = await store();
    const dueLeft = Object.values(s.cards).filter((c) => c.due <= '2026-11-18');
    assert.deepStrictEqual(dueLeft, [], 'nothing due today any more (the missed one is due tomorrow)');
    assert.strictEqual(s.reviews.length, 45);
  });

  await t.step('logging for yesterday: a card missed (due "tomorrow" = today) never comes back in a later round', async () => {
    await seed();
    await page.goto(base + '#home'); await page.goto(base + '#tagalog/review'); await page.reload();
    await page.evaluate(() => WL.setLogDay('2026-11-17'));
    await page.waitForSelector('#tl-show');
    await answer([false, false].concat(Array(18).fill(true)));
    assert.ok(/25 more due/.test(await page.textContent('#tl-left')), await page.textContent('#tl-left'));
    await page.click('#tl-next-round'); await page.waitForSelector('#tl-show');
    const seen2 = await answer(Array(20).fill(true));
    await page.click('#tl-next-round'); await page.waitForSelector('#tl-show');
    const seen3 = await answer(Array(5).fill(true));
    assert.ok(/All done/.test(await page.textContent('#tl-card')), 'ends after 45, no loop');
    assert.strictEqual((await store()).reviews.length, 45, 'each card reviewed once');
    assert.strictEqual(new Set(seen2.concat(seen3)).size, 25);
    await page.evaluate(() => WL.setLogDay(null));
  });

  await t.step('576: sent to the background mid-round and back after midnight: the round goes on, nothing twice, "N more due" from the new day', async () => {
    await page.clock.setSystemTime(new Date(2026, 10, 18, 23, 50));
    await page.evaluate(() => {
      const cards = {};
      for (let n = 0; n < 25; n++) cards['luma ' + n] = { en: 'old ' + n, box: 3, due: '2026-11-10', seen: 3, right: 3, wrong: 0, from: 'x' };
      for (let n = 0; n < 5; n++) cards['bukas ' + n] = { en: 'tomorrow ' + n, box: 4, due: '2026-11-19', seen: 4, right: 4, wrong: 0, from: 'x' };
      localStorage.setItem('wl.tagalog.v1', JSON.stringify({ packs: {}, done: {}, cards, answers: [], reviews: [] }));
    });
    await page.goto(base + '#home'); await page.goto(base + '#tagalog/review'); await page.reload(); await page.waitForSelector('#tl-show');
    assert.ok(/25 due/.test(await page.textContent('#tl-due-line')), await page.textContent('#tl-due-line'));
    const seenA = await answer([false, false].concat(Array(8).fill(true)));
    // away: the app goes to the background, it is past midnight when he comes back
    const vis = (hidden) => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
    await vis(true);
    await page.clock.setSystemTime(new Date(2026, 10, 19, 0, 10));
    await vis(false); await page.clock.runFor(500);
    assert.ok(/^11 \/ 20/.test(await page.textContent('#tl-card .meta')), 'the round goes on: ' + await page.textContent('#tl-card .meta'));
    const seenB = await answer(Array(10).fill(true));
    // left: the 5 old ones not reached yet + the 5 due today (the new day); the 2 missed before midnight (due "tomorrow" = now) were seen
    assert.ok(/10 more due/.test(await page.textContent('#tl-left')), await page.textContent('#tl-left'));
    await page.click('#tl-next-round'); await page.waitForSelector('#tl-show');
    const seenC = await answer(Array(10).fill(true));
    assert.ok(/All done/.test(await page.textContent('#tl-card')), await page.textContent('#tl-card'));
    assert.strictEqual(new Set(seenA.concat(seenB, seenC)).size, 30, 'each card once');
    const s = await store();
    const midnight = new Date(2026, 10, 19, 0, 0).toISOString();
    assert.strictEqual(s.reviews.length, 30, 'one review per card');
    assert.ok(s.reviews.slice(0, 10).every((r) => r.at < midnight) && s.reviews.slice(10).every((r) => r.at >= midnight));
    const missed = Object.entries(s.cards).filter(([, c]) => c.box === 1);
    assert.strictEqual(missed.length, 2);
    assert.ok(missed.every(([, c]) => c.due === '2026-11-19'), 'the missed ones are due the day after they were missed');
    await vis(false);
    await page.clock.setSystemTime(new Date(2026, 10, 18, 10, 0));
  });

  await t.step('584: the app closed by Android and the review started again after midnight: a card missed at 23:55 is not asked again at once', async () => {
    await page.clock.setSystemTime(new Date(2026, 10, 18, 23, 50));
    await page.evaluate(() => {
      localStorage.removeItem('wl.tagalog.sitting');
      const cards = {}; for (let n = 0; n < 3; n++) cards['sandali ' + n] = { en: 'moment ' + n, box: 2, due: '2026-11-10', seen: 2, right: 2, wrong: 0, from: 'x' };
      localStorage.setItem('wl.tagalog.v1', JSON.stringify({ packs: {}, done: {}, cards, answers: [], reviews: [] }));
    });
    await page.goto(base + '#home'); await page.goto(base + '#tagalog/review'); await page.reload(); await page.waitForSelector('#tl-show');
    const first = await answer([false, true]);
    await page.clock.setSystemTime(new Date(2026, 10, 19, 0, 10));
    await page.goto(base + '#home'); await page.reload(); await page.waitForTimeout(100);
    // 592: Home counts the same as the review screen
    assert.ok(/Tagalog: (lesson \d+ \+ )?1 to review/.test(await page.textContent('#view')), (await page.textContent('#view')).slice(0, 400));
    await page.goto(base + '#tagalog'); await page.waitForTimeout(100);
    assert.ok(/\b1\b\s*word to review/.test(await page.textContent('#view')), (await page.textContent('#view')).slice(0, 400));
    await page.goto(base + '#tagalog/review'); await page.waitForSelector('#tl-show');
    assert.ok(/^1 due/.test(await page.textContent('#tl-due-line')), await page.textContent('#tl-due-line'));
    const next = await answer([true]);
    assert.ok(!first.includes(next[0]), 'the one not reached yet: ' + next + ' after ' + first);
    // 591: it stays on this phone: not in a backup (or the Drive sync file, built the same way)
    assert.ok(await page.evaluate(() => !!localStorage.getItem('wl.tagalog.sitting') && !WL.backupText().includes('wl.tagalog.sitting')), 'sitting kept, not backed up');
    assert.ok(/All done/.test(await page.textContent('#tl-card')));
    // hours later it is a new sitting: the missed card is due as planned
    await page.clock.setSystemTime(new Date(2026, 10, 19, 9, 0));
    await page.reload(); await page.waitForSelector('#tl-show');
    assert.ok(/^1 due/.test(await page.textContent('#tl-due-line')), await page.textContent('#tl-due-line'));
    assert.strictEqual((await page.textContent('#tl-card .big')).match(/\d+/)[0], first[0].match(/\d+/)[0], 'the missed one');
    await page.evaluate(() => localStorage.removeItem('wl.tagalog.sitting'));
    await page.clock.setSystemTime(new Date(2026, 10, 18, 10, 0));
  });

  await t.step('626: logging for yesterday, then the app restarted: the card missed (due today) stays out of the restarted review', async () => {
    await page.clock.setSystemTime(new Date(2026, 10, 18, 10, 0));
    await page.evaluate(() => {
      localStorage.removeItem('wl.tagalog.sitting');
      const cards = {}; for (let n = 0; n < 3; n++) cards['kahapon ' + n] = { en: 'yesterday ' + n, box: 2, due: '2026-11-10', seen: 2, right: 2, wrong: 0, from: 'x' };
      localStorage.setItem('wl.tagalog.v1', JSON.stringify({ packs: {}, done: {}, cards, answers: [], reviews: [] }));
    });
    await page.goto(base + '#home'); await page.goto(base + '#tagalog/review'); await page.reload();
    await page.evaluate(() => WL.setLogDay('2026-11-17'));
    await page.waitForSelector('#tl-show');
    const first = await answer([false, true]);
    const missed = Object.entries((await store()).cards).filter(([, c]) => c.box === 1);
    assert.ok(missed.length === 1 && missed[0][1].due === '2026-11-18', 'missed on the log day, due today: ' + JSON.stringify(missed));
    // Android closes the app; the log day (kept in memory only) is gone after the restart
    await page.clock.runFor(60e3);
    await page.reload(); await page.waitForSelector('#tl-show');
    assert.ok(await page.evaluate(() => !WL.logDay()), 'restart logs for today again');
    assert.ok(/^1 due/.test(await page.textContent('#tl-due-line')), await page.textContent('#tl-due-line'));
    const next = await answer([true]);
    assert.ok(!first.includes(next[0]), 'the one not reached yet: ' + next + ' after ' + first);
    assert.ok(/All done/.test(await page.textContent('#tl-card')));
    assert.strictEqual((await store()).reviews.length, 3, 'each card once');
    await page.evaluate(() => localStorage.removeItem('wl.tagalog.sitting'));
  });

  await t.step('568/864: Home says "a short review (20 of 45)" for a big backlog; the Tagalog card says 20 at a time', async () => {
    await seed();
    await page.goto(base + '#home'); await page.reload(); await page.waitForTimeout(100);
    const home = await page.textContent('#view');
    assert.ok(/Tagalog: lesson \d+ \+ a short review \(20 of 45\)/.test(home) && !/45 due/.test(home), home.slice(0, 600));
    // 871: the Tagalog card on Home says the same, not the whole pile
    const cardTxt = await page.textContent('.home-card[data-module="tagalog"]');
    assert.ok(/a short review \(20 of 45\) · /.test(cardTxt) && !/45 words to review/.test(cardTxt), cardTxt);
    await page.goto(base + '#tagalog'); await page.waitForTimeout(100);
    assert.ok(/20 at a time/.test(await page.textContent('#view')));
  });

  await t.step('20 or fewer due: one pass, no round wording', async () => {
    await page.evaluate(() => {
      const cards = {}; for (let n = 0; n < 3; n++) cards['w' + n] = { en: 'e' + n, box: 2, due: '2026-11-10', seen: 1, right: 1, wrong: 0, from: 'x' };
      localStorage.setItem('wl.tagalog.v1', JSON.stringify({ packs: {}, done: {}, cards, answers: [], reviews: [] }));
    });
    await page.goto(base + '#home'); await page.goto(base + '#tagalog/review'); await page.reload(); await page.waitForSelector('#tl-show');
    assert.ok(!/rounds/.test(await page.textContent('#tl-due-line')));
    await answer([true, true, true]);
    assert.ok(/All done/.test(await page.textContent('#tl-card')));
    assert.strictEqual(await page.$('#tl-next-round'), null);
  });

  await t.step('563: Easy (button or key 3) skips a box; not offered when going through missed ones again', async () => {
    await page.evaluate(() => {
      const cards = {}; for (let n = 0; n < 3; n++) cards['e' + n] = { en: 'easy ' + n, box: 2, due: '2026-11-10', seen: 2, right: 2, wrong: 0, from: 'x' };
      localStorage.setItem('wl.tagalog.v1', JSON.stringify({ packs: {}, done: {}, cards, answers: [], reviews: [] }));
    });
    await page.goto(base + '#home'); await page.goto(base + '#tagalog/review'); await page.reload(); await page.waitForSelector('#tl-show');
    await reveal();
    const eb = await page.$('#tl-easy');
    assert.ok(eb, 'Easy offered');
    assert.ok((await eb.boundingBox()).height >= 44, '44 px');
    await page.click('#tl-easy');
    await reveal(); await page.keyboard.press('3');
    await reveal(); await page.click('#tl-no');
    const s = await store();
    assert.deepStrictEqual(Object.values(s.cards).map((c) => c.box).sort(), [1, 4, 4]);
    assert.deepStrictEqual(s.reviews.map((r) => !!r.easy), [true, true, false]);
    await page.click('#tl-repeat'); await page.waitForSelector('#tl-show'); await reveal();
    assert.strictEqual(await page.$('#tl-easy'), null, 'no Easy in a repeat');
  });

  await t.step('615: say-direction cards play Tagalog on Show; Easy, Got it, and Not yet each stop audio before the next card', async () => {
    await page.evaluate(() => {
      localStorage.removeItem('wl.tagalog.sitting');
      const cards = {
        salamat: { en: 'thank you', box: 2, due: '2026-11-10', seen: 2, right: 2, wrong: 0, from: 'x' },
        tubig: { en: 'water', box: 2, due: '2026-11-10', seen: 2, right: 2, wrong: 0, from: 'x' },
        bahay: { en: 'house', box: 2, due: '2026-11-10', seen: 2, right: 2, wrong: 0, from: 'x' }
      };
      localStorage.setItem('wl.tagalog.v1', JSON.stringify({ packs: {}, done: {}, cards, answers: [], reviews: [] }));
    });
    await page.goto(base + '#home'); await page.goto(base + '#tagalog/review'); await page.reload(); await page.waitForSelector('#tl-show');
    for (const btn of ['#tl-easy', '#tl-yes', '#tl-no']) {
      await page.evaluate(() => { window.__spoken = []; window.__cancels = 0; });
      await page.click('#tl-show');
      const spoken = await page.evaluate(() => window.__spoken.slice());
      assert.strictEqual(spoken.length, 1, btn + ': Show spoke the Tagalog word once');
      assert.strictEqual(spoken[0].lang, 'fil-PH');
      const cancelsBefore = await page.evaluate(() => window.__cancels);
      await page.clock.runFor(450);
      await page.click(btn);
      const cancelsAfter = await page.evaluate(() => window.__cancels);
      assert.ok(cancelsAfter > cancelsBefore, btn + ' stopped speech before the next card (' + cancelsBefore + ' -> ' + cancelsAfter + ')');
    }
    assert.ok(/All done/.test(await page.textContent('#tl-card')));
    await page.evaluate(() => localStorage.removeItem('wl.tagalog.sitting'));
  });

  await t.step('580: Not yet / Got it / Easy at 320 px and text 1.3 (light, dark, night): 44 px, no overlap, no overflow', async () => {
    await page.setViewportSize({ width: 320, height: 640 });
    for (const theme of ['light', 'dark', 'night']) {
      await page.evaluate((th) => {
        localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: th, textSize: 1.3, since: '2026-10-01T12:00:00.000Z' }));
        const cards = {}; for (let n = 0; n < 2; n++) cards['Magandang umaga po ' + n] = { en: 'Good morning (to an elder) ' + n, box: 1, due: '2026-11-10', seen: 1, right: 1, wrong: 0, from: 'x' };
        localStorage.setItem('wl.tagalog.v1', JSON.stringify({ packs: {}, done: {}, cards, answers: [], reviews: [] }));
      }, theme);
      await page.goto(base + '#home'); await page.goto(base + '#tagalog/review'); await page.reload(); await page.waitForSelector('#tl-show');
      await reveal();
      const r = await page.evaluate(() => {
        const bs = [...document.querySelectorAll('#tl-btns button')].map((b) => b.getBoundingClientRect());
        const overlap = bs.some((a, i) => bs.some((b, j) => i < j && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom));
        return { n: bs.length, minH: Math.min(...bs.map((b) => b.height)), overlap, over: document.documentElement.scrollWidth - innerWidth };
      });
      assert.deepStrictEqual({ n: r.n, tall: r.minH >= 44, overlap: r.overlap, over: r.over }, { n: 3, tall: true, overlap: false, over: 0 }, theme + ' ' + JSON.stringify(r));
    }
    await page.setViewportSize({ width: 360, height: 760 });
  });

  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('tagalog e2e-rounds');
})().catch((e) => { console.error(String(e && e.stack || e).slice(0, 3000)); process.exit(1); });

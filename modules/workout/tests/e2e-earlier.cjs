/* 900 (his note: "I finished my workout yesterday and didn't record it. I should be able to edit yesterday"): Move offers
   to finish a workout left part way, opens any of the last 7 days to log or edit, fills in the rest like last time (with
   Undo), runs no rest timer for an earlier day, and Progress can add sets to a finished workout. */
'use strict';
const assert = require('assert');
const Wb = require('../../../tests/lib/web.cjs');
const A = require('../../../tests/lib/a11y.cjs');
(async () => {
  const t = await Wb.open({ time: new Date(2026, 10, 24, 10, 49) }); // Tue 24 Nov, the morning after
  const { page, base } = t;
  const at = (d, h, m) => new Date(2026, 10, d, h, m || 0).toISOString();
  const S = (i, ex, n, val, w, a) => ({ i, ex, n, val, w, at: a });
  const old = { id: 'o1', date: '2026-11-19', day: 'B', start: at(19, 18), end: at(19, 19), sets: [
    S(2, 'Reverse Lunges', 1, 13, 15, at(19, 18, 1)), S(3, 'Rear Delt Flys', 1, 14, 10, at(19, 18, 2)), S(2, 'Reverse Lunges', 2, 12, 15, at(19, 18, 3)),
    S(3, 'Rear Delt Flys', 2, 13, 10, at(19, 18, 4)), S(3, 'Rear Delt Flys', 3, 12, 10, at(19, 18, 5)), S(4, 'Dead Bug', 1, 9, null, at(19, 18, 6)), S(4, 'Dead Bug', 2, 8, null, at(19, 18, 7))] };
  const half = { id: 'h1', date: '2026-11-23', day: 'B', start: at(23, 21, 16), end: null, sets: [0, 1, 2].flatMap((k) =>
    [S(0, 'Single Leg RDL', k + 1, 12, 15, at(23, 21, 16 + 6 * k)), S(1, 'Pike Pushups', k + 1, 11, null, at(23, 21, 18 + 6 * k))]) };
  const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('wl.workout.v1')));
  const seed = async (sessions, extra) => {
    await page.goto(base + '#home');
    await page.evaluate((s) => localStorage.setItem('wl.workout.v1', JSON.stringify(s)), Object.assign({ equipment: 'adjustable', weights: {}, sessions, history: [], next: {} }, extra));
    await page.goto(base + '#workout'); await page.reload(); await page.waitForSelector('#ex-0, #wo-done-today');
  };

  await t.step('the morning after: Move says yesterday has 6 of 13 sets; Add the rest opens it', async () => {
    await seed([old, half]);
    assert.match(await page.textContent('#wo-leftopen'), /Yesterday’s workout has 6 of 13 sets logged.*Did you do the rest\?/);
    await page.click('#wo-left-add');
    assert.ok((await page.textContent('#logday')).includes('yesterday'), 'banner: which day');
    assert.strictEqual(await page.$('#wo-leftopen'), null);
    assert.match(await page.textContent('h1'), /Full body B/);
    assert.strictEqual(await page.locator('.ex-done').count(), 2, 'Superset A as logged');
    assert.strictEqual(await page.$('#sessclock'), null);
  });
  await t.step('one set by hand: after the last one, no rest timer; then fill in the rest, Undo, fill in again, fix one', async () => {
    await page.fill('#ex-2 .val', '15'); await page.click('#ex-2 .logbtn');
    assert.ok(await page.isHidden('#restbar'));
    let s = (await state()).sessions[1]; assert.strictEqual(s.sets[6].val, 15);
    assert.ok(s.sets[6].at > s.sets[5].at && s.sets[6].at < at(24, 0));
    await page.click('#wo-fill'); await page.waitForSelector('#wo-unfill');
    assert.strictEqual((await state()).sessions[1].sets.length, 13);
    assert.match(await page.textContent('#wo-pastcard'), /Filled in 6 sets with last time’s numbers/);
    await page.click('#wo-unfill'); assert.strictEqual((await state()).sessions[1].sets.length, 7);
    await page.click('#wo-fill'); await page.waitForSelector('#wo-unfill');
    await page.click('#ex-3 [data-edit="1"]'); await page.fill('#ex-3 .ed-val', '16'); await page.click('#ex-3 .ed-save');
    s = (await state()).sessions[1];
    assert.deepStrictEqual(s.sets.filter((x) => x.i === 3).map((x) => [x.val, x.w]), [[14, 10], [16, 10], [12, 10]]);
    assert.deepStrictEqual(s.sets.filter((x) => x.i === 4).map((x) => x.val), [9, 8]);
  });
  await t.step('Finish: it ends that evening; the day view says so; Back to today shows today, the next day in the rotation', async () => {
    await page.click('#wo-finish'); await page.waitForSelector('#wo-done-today');
    const s = (await state()).sessions; assert.strictEqual(s.length, 2);
    assert.ok(s[1].end > s[1].sets[12].at && s[1].end < at(24, 0), s[1].end);
    assert.match(await page.textContent('h1'), /Monday’s workout ✓/);
    assert.strictEqual(await page.textContent('#wo-reopen'), 'Edit or add sets');
    await page.click('#logday-back'); await page.waitForSelector('#ex-0');
    assert.strictEqual(await page.$('#wo-leftopen'), null); assert.match(await page.textContent('h1'), /Full body C/);
  });
  await t.step('"That’s all I did": the card goes and stays away', async () => {
    await seed([old, half]); await page.click('#wo-left-ok'); assert.strictEqual(await page.$('#wo-leftopen'), null);
    assert.ok((await state()).sessions[1].end); await page.reload(); await page.waitForSelector('#ex-0');
    assert.strictEqual(await page.$('#wo-leftopen'), null);
  });
  await t.step('Log or edit an earlier day: 7 days with what is logged; an empty day filled in; a finished one edited', async () => {
    await seed([old], { rest: { '2026-11-22': { why: 'Busy day', at: at(22, 12) } } });
    assert.strictEqual(await page.$('#wo-leftopen'), null, 'finished: no question');
    await page.click('#wo-earlier summary');
    const rows = await page.$$eval('[data-early]', (b) => b.map((x) => x.textContent.replace(/\s+/g, ' ')));
    assert.strictEqual(rows.length, 7);
    assert.match(rows[0], /^Yesterday Nov 23 · nothing logged/); assert.match(rows[1], /^Sunday Nov 22 · rest day \(busy day\)/); assert.match(rows[4], /^Thursday Nov 19 · Day B, 7 sets/);
    await page.click('[data-early="2026-11-23"]'); await page.click('[data-day="C"]');
    assert.strictEqual(await page.textContent('#wo-fill'), 'I did it all: fill it in like last time');
    await page.click('#wo-fill'); await page.click('#wo-finish');
    let s = await state(); assert.deepStrictEqual([s.sessions[1].date, s.sessions[1].day, s.sessions[1].sets.length], ['2026-11-23', 'C', 15]);
    await page.click('#wo-earlier summary'); await page.click('[data-early="2026-11-19"]');
    await page.click('#wo-reopen'); await page.click('#ex-2 [data-edit="0"]'); await page.fill('#ex-2 .ed-val', '11'); await page.click('#ex-2 .ed-save');
    await page.click('#wo-finish'); s = await state();
    assert.strictEqual(s.sessions[0].sets[0].val, 11); assert.ok(s.sessions[0].end.startsWith(at(19, 18).slice(0, 10)));
    await page.click('#logday-back');
  });
  await t.step('Progress > Fix a past set > Add sets opens that day on Move', async () => {
    await seed([old]); await page.goto(base + '#workout/history'); await page.click('#wo-pastfix summary');
    await page.click('[data-pfadd="o1"]'); await page.waitForSelector('#wo-pastcard');
    assert.match(await page.textContent('#logday'), /Thursday/); assert.ok(await page.$('#wo-finish'));
    await page.click('#wo-finish'); await page.click('#logday-back');
  });
  await t.step('903: the page left open past the 2 hours: a tap logs nothing, it shows today again', async () => {
    await seed([old, half]); await page.click('#wo-left-add'); await page.waitForSelector('#wo-fill');
    const was = JSON.stringify((await state()).sessions);
    await page.clock.fastForward(3 * 3600e3);
    await page.click('#wo-fill'); await page.waitForSelector('#wo-leftopen');
    assert.strictEqual(JSON.stringify((await state()).sessions), was, 'no made-up workout today'); await page.waitForFunction(() => document.getElementById('logday').hidden);
    await page.click('#wo-left-add'); await page.click('#ex-0 [data-edit="0"]'); await page.fill('#ex-0 .ed-val', '9');
    await page.clock.fastForward(3 * 3600e3); await page.press('#ex-0 .ed-val', 'Enter'); await page.waitForSelector('#wo-leftopen');
    assert.strictEqual(JSON.stringify((await state()).sessions), was);
  });
  await t.step('903: Add sets on a finished workout, then Back to today: still finished', async () => {
    await seed([old]); await page.goto(base + '#workout/history'); await page.click('#wo-pastfix summary'); await page.click('[data-pfadd="o1"]');
    await page.waitForSelector('#wo-pastcard'); await page.click('#logday-back'); await page.waitForSelector('#ex-0');
    const s = (await state()).sessions[0]; assert.ok(s.end > old.end && !s.ended, s.end); assert.strictEqual(await page.$('#wo-leftopen'), null);
  });
  await t.step('a11y: 44 px, contrast, no sideways scroll at 320 px / 1.3x, light, dark and night', async () => {
    await seed([old, half]); await page.setViewportSize({ width: 320, height: 700 });
    for (const th of ['light', 'dark', 'night']) {
      await A.auditContainers(page, th, 1.3, ['#wo-leftopen']);
      await page.click('#wo-earlier summary');
      assert.deepStrictEqual(await page.$$eval('#wo-earlier summary, .wo-early', (b) => b.filter((x) => x.getBoundingClientRect().height < 43.5).map((x) => x.textContent)), []);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), th + ': the list fits');
    }
    if (process.env.SHOT) { await page.screenshot({ path: process.env.SHOT + '-a.png' }); }
    await page.click('#wo-left-add'); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-b.png' });
    const small = await page.$$eval('#wo-pastcard button, #wo-earlier summary', (b) => b.filter((x) => x.offsetParent && x.getBoundingClientRect().height < 43.5).map((x) => x.id || x.textContent));
    assert.deepStrictEqual(small, []);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  });
  assert.deepStrictEqual(t.errors, []);
  await t.close('earlier-day');
})().catch((e) => { console.error(e); process.exit(1); });

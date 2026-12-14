/* Weights on the Move screen: Dead Bug with a dumbbell (777). */
'use strict';
const assert = require('assert');
const Wb = require('../../../tests/lib/web.cjs');
(async () => {
  const t = await Wb.open({ time: new Date(2026, 11, 13, 18, 0) });
  const { page, base } = t;
  const setState = (w) => page.evaluate((w) => { localStorage.setItem('wl.workout.v1', JSON.stringify(w)); }, w);
  const at = (d, h) => new Date(2026, 11, d, h, 0).toISOString();
  const dayA = { id: 'a1', date: '2026-12-11', day: 'A', start: at(11, 17), end: at(11, 18), sets: [{ i: 0, ex: 'Bulgarian Split Squats', n: 1, val: 11, w: 15, at: at(11, 17) }] };
  await page.goto(base + '#home');
  await t.step('777: on adjustable dumbbells Day B shows an empty weight box for Dead Bug; the set keeps 10 lb', async () => {
    await setState({ equipment: 'adjustable', weights: {}, sessions: [dayA], history: [], next: { 'Dead Bug': 'hold a dumbbell in your hands overhead' } });
    await page.goto(base + '#workout'); await page.reload();
    await page.waitForSelector('#ex-4');
    assert.strictEqual((await page.textContent('#ex-4 h3')).trim(), 'Dead Bug');
    assert.ok(await page.isVisible('#ex-4 .wt'), 'weight box shown');
    assert.strictEqual(await page.inputValue('#ex-4 .wt'), '', 'empty until he types one');
    await page.fill('#ex-4 .val', '8'); await page.fill('#ex-4 .wt', '10'); await page.click('#ex-4 .logbtn');
    const w = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.workout.v1')));
    const set = w.sessions[w.sessions.length - 1].sets.filter((x) => x.ex === 'Dead Bug')[0];
    assert.strictEqual(set.w, 10);
    assert.strictEqual(await page.inputValue('#ex-4 .wt'), '10', 'next set starts at the same weight');
    // edit a logged Dead Bug set: the weight box is there too
    await page.click('#ex-4 [data-edit="0"]');
    assert.strictEqual(await page.inputValue('#ex-4 .ed-wt'), '10');
    await page.click('#ex-4 .ed-cancel');
  });
  await t.step('777: Progress shows the Dead Bug weight; Setup explains how weights are counted', async () => {
    await page.goto(base + '#workout/history');
    const bug = await page.locator('.wo-ex', { hasText: 'Dead Bug' }).textContent();
    assert.ok(/8 @ 10 lb/.test(bug), bug);
    await page.goto(base + '#workout/settings');
    assert.ok(/one dumbbell, plates only/.test(await page.textContent('#wo-wt-how')));
  });
  await t.step('777: with the fixed 10 lb pair and no weight logged yet, Dead Bug stays bodyweight (no box)', async () => {
    await setState({ equipment: 'fixed10', weights: {}, sessions: [dayA], history: [], next: {} });
    await page.goto(base + '#workout'); await page.reload(); await page.waitForSelector('#ex-4');
    assert.strictEqual(await page.locator('#ex-4 .wt').count(), 0);
  });
  await t.step('no overflow, no errors', async () => {
    await t.noOverflow(['#workout', '#workout/history', '#workout/settings']);
    assert.deepStrictEqual(t.errors, []);
  });
  await t.close('workout weights');
})().catch((e) => { console.error(e); process.exit(1); });

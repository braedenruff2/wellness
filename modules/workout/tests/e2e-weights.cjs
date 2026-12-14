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
  await t.step('778: Setup "Weights in kg": Day A shows 6.8 kg from 15 lb, a set typed as 5 kg is kept and shown as 5 kg', async () => {
    await setState({ equipment: 'adjustable', weights: {}, sessions: [dayA], history: [], next: {} });
    await page.goto(base + '#workout/settings'); await page.reload();
    await page.click('[data-wunit="kg"]');
    assert.strictEqual(await page.getAttribute('[data-wunit="kg"]', 'aria-pressed'), 'true');
    assert.ok(await page.isVisible('[data-wstepkg="auto"]'), 'kg jump chips');
    assert.ok(/usually 2 kg, or 1 kg/.test(await page.textContent('main')), '779: Why this plan in kg');
    for (const sel of ['[data-wunit="kg"]', '[data-wunit="lb"]', '[data-wstepkg="2.5"]']) {
      const b = await page.locator(sel).boundingBox();
      assert.ok(b.height >= 44 && b.width >= 44, sel + ' is a 44 px target: ' + JSON.stringify(b));
    }
    assert.strictEqual(await page.$('[data-wstep="5"]'), null, 'no lb jump chips in kg');
    await page.click('[data-wstepkg="2"]');
    assert.strictEqual(await page.getAttribute('[data-wstepkg="2"]', 'aria-pressed'), 'true');
    // Day B is next (A done on the 11th): the RDL has no weight yet -> 4.5 kg (10 lb) default
    await page.goto(base + '#workout'); await page.waitForSelector('#ex-0 .wt');
    assert.strictEqual(await page.inputValue('#ex-0 .wt'), '4.5');
    assert.ok((await page.textContent('#ex-0 .logrow')).includes('kg'));
    await page.click('[data-day="A"]'); await page.waitForSelector('#ex-0 .wt');
    assert.strictEqual(await page.inputValue('#ex-0 .wt'), '6.8', '15 lb last time');
    assert.ok(/@ 6\.8 kg/.test(await page.textContent('#ex-0 .adv')));
    await page.fill('#ex-0 .val', '10'); await page.fill('#ex-0 .wt', '5'); await page.click('#ex-0 .logbtn');
    const w = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.workout.v1')));
    assert.strictEqual(w.sessions[w.sessions.length - 1].sets[0].w, 11.023, 'kept in lb');
    assert.strictEqual(await page.inputValue('#ex-0 .wt'), '5');
    await page.click('#ex-0 [data-edit="0"]');
    assert.strictEqual(await page.inputValue('#ex-0 .ed-wt'), '5');
    await page.fill('#ex-0 .ed-wt', '6'); await page.click('#ex-0 .ed-save');
    const w2 = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.workout.v1')));
    assert.strictEqual(w2.sessions[w2.sessions.length - 1].sets[0].w, 13.228, 'edited in kg, kept in lb');
    await page.goto(base + '#workout/history');
    const bss = await page.locator('.wo-ex', { hasText: 'Bulgarian Split Squats' }).textContent();
    assert.ok(/10 @ 6 kg/.test(bss), bss);
    assert.ok(/reps × kg/.test(await page.textContent('#wo-chart-card')) || !(await page.$('[data-wo-metric="volume"]')));
  });
  await t.step('778: back to lb shows the same set as 13.2 lb (stored 13.228) and lb everywhere', async () => {
    await page.goto(base + '#workout/settings');
    await page.click('[data-wunit="lb"]');
    assert.ok(await page.isVisible('[data-wstep="auto"]'));
    await page.goto(base + '#workout/history');
    const bss = await page.locator('.wo-ex', { hasText: 'Bulgarian Split Squats' }).textContent();
    assert.ok(/10 @ 13\.2 lb/.test(bss), bss);
    assert.ok(!/ kg/.test(await page.textContent('main')));
  });
  await t.step('no overflow, no errors', async () => {
    await t.noOverflow(['#workout', '#workout/history', '#workout/settings']);
    assert.deepStrictEqual(t.errors, []);
  });
  await t.close('workout weights');
})().catch((e) => { console.error(e); process.exit(1); });

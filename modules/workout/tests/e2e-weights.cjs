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
    assert.ok(/the next weight your plates make/.test(await page.textContent('main')), '779: Why this plan in kg');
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
  await t.step('780: Progress > Fix a past set adds 10 lb to a finished Dead Bug set without reopening the workout', async () => {
    const dayB = { id: 'b1', date: '2026-12-13', day: 'B', start: at(13, 17), end: at(13, 18), sets: [
      { i: 4, ex: 'Dead Bug', n: 1, val: 8, w: null, at: at(13, 17) }, { i: 4, ex: 'Dead Bug', n: 2, val: 3, w: null, at: at(13, 17) }] };
    await setState({ equipment: 'adjustable', weights: {}, sessions: [dayA, dayB], history: [], next: {} });
    await page.goto(base + '#workout/history'); await page.reload();
    await page.click('#wo-pastfix summary');
    const box = '#wo-pastfix .wo-pf[data-ses="b1"]';
    assert.strictEqual(await page.locator(box + ' [data-pfix]').count(), 2);
    await page.click(box + ' [data-pfix="1"]');
    assert.strictEqual(await page.inputValue(box + ' .pf-val'), '3');
    await page.fill(box + ' .pf-wt', '10'); await page.click(box + ' .pf-save');
    assert.ok((await page.textContent('#toast')).includes('Set fixed: 3 @ 10 lb'));
    assert.ok(await page.getAttribute('#wo-pastfix', 'open') !== null, 'stays open after a fix');
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.dataset.pfix), '1', 'focus back on the set');
    const w = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.workout.v1')));
    const b = w.sessions.filter((x) => x.id === 'b1')[0];
    assert.strictEqual(b.sets[1].w, 10); assert.ok(b.end, 'still finished'); assert.strictEqual(w.weights['Dead Bug'], 10);
    assert.ok(/8\/3 @ 10 lb/.test(await page.locator('.wo-ex', { hasText: 'Dead Bug' }).textContent()));
    // Escape cancels; Remove takes a set out
    await page.click(box + ' [data-pfix="0"]'); await page.keyboard.press('Escape');
    assert.ok(await page.isHidden(box + ' .pf-edit'));
    await page.click(box + ' [data-pfix="0"]'); await page.click(box + ' .pf-del');
    assert.strictEqual(await page.textContent(box + ' .pf-del'), 'Tap again to remove', '782: first tap only arms');
    assert.strictEqual(await page.locator(box + ' [data-pfix]').count(), 2);
    await page.clock.runFor(4100);
    assert.strictEqual(await page.textContent(box + ' .pf-del'), 'Remove', '782: disarms after 4 s');
    await page.click(box + ' .pf-del'); await page.click(box + ' .pf-del');
    assert.strictEqual(await page.locator(box + ' [data-pfix]').count(), 1);
    assert.ok((await page.textContent('#toast')).includes('Set removed'));
    for (const sel of [box + ' [data-pfix="0"]', '#wo-pastfix summary']) {
      const bb = await page.locator(sel).boundingBox();
      assert.ok(bb.height >= 44 && bb.width >= 44, sel + ' 44 px: ' + JSON.stringify(bb));
    }
  });
  await t.step('859: rear delt flys 8/6/5 at 10 lb last Day B: advice and chip say 5 lb (his 5 lb step); the chip fills 5 lb and 12 reps', async () => {
    const oldB = { id: 'b0', date: '2026-12-09', day: 'B', start: at(9, 17), end: at(9, 18), sets: [
      { i: 3, ex: 'Rear Delt Flys', n: 1, val: 8, w: 10, at: at(9, 17) }, { i: 3, ex: 'Rear Delt Flys', n: 2, val: 6, w: 10, at: at(9, 17) },
      { i: 3, ex: 'Rear Delt Flys', n: 3, val: 5, w: 10, at: at(9, 17) }, { i: 4, ex: 'Dead Bug', n: 1, val: 5, w: 5, at: at(9, 17) }, { i: 4, ex: 'Dead Bug', n: 2, val: 3, w: 5, at: at(9, 17) }] };
    await setState({ equipment: 'adjustable', weightStep: 5, weights: { 'Rear Delt Flys': 10, 'Dead Bug': 5 }, sessions: [oldB, dayA], history: [], next: {} });
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(base + '#workout'); await page.reload(); await page.waitForSelector('#ex-3');
    assert.strictEqual((await page.textContent('#ex-3 h3')).trim(), 'Rear Delt Flys');
    assert.ok(/Last: 8\/6\/5 @ 10 lb\. Every set was below the range: go down to 5 lb and aim for 12 good reps/.test(await page.textContent('#ex-3 .adv')));
    assert.strictEqual((await page.textContent('#ex-3 [data-stepup]')).trim(), 'Use 5 lb (aim for 12)');
    assert.strictEqual(await page.inputValue('#ex-3 .wt'), '10', 'the box keeps what he used until he picks');
    await page.click('#ex-3 [data-stepup]');
    assert.strictEqual(await page.inputValue('#ex-3 .wt'), '5'); assert.strictEqual(await page.inputValue('#ex-3 .val'), '12');
    assert.ok((await page.textContent('#toast')).includes('Set to 5 lb · aim for 12 reps'));
    // Dead Bug 5/3 holding 5 lb: back to no dumbbell
    assert.ok(/try it without the dumbbell/.test(await page.textContent('#ex-4 .adv')));
    assert.strictEqual((await page.textContent('#ex-4 [data-stepup]')).trim(), 'No dumbbell (aim for 8)');
    await page.click('#ex-4 [data-stepup]');
    assert.strictEqual(await page.inputValue('#ex-4 .wt'), ''); assert.ok((await page.textContent('#toast')).includes('No dumbbell · aim for 8 reps'));
    await page.click('#ex-4 .logbtn');
    const w = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.workout.v1')));
    const set = w.sessions[w.sessions.length - 1].sets.filter((x) => x.ex === 'Dead Bug')[0];
    assert.strictEqual(set.w, null, 'logged without a weight'); assert.strictEqual(set.val, 8);
    assert.strictEqual(await page.locator('#ex-4 [data-stepup]').count(), 0, 'chip gone once a set is logged');
    for (const sel of ['#ex-3 [data-stepup]']) {
      const bb = await page.locator(sel).boundingBox();
      assert.ok(bb.height >= 44 && bb.width >= 44 && bb.x + bb.width <= 320, sel + ' 44 px, inside: ' + JSON.stringify(bb));
    }
    assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0);
    await page.setViewportSize({ width: 412, height: 860 });
  });
  await t.step('bench (on unless he says no) in the cues; weights by his plates, with the pairing note', async () => {
    await setState({ equipment: 'adjustable', unit: 'kg', weights: {}, sessions: [], history: [], next: { Pushups: 'feet on a chair' } });
    await page.goto(base + '#workout/settings'); await page.reload();
    assert.strictEqual(await page.getAttribute('[data-wstepkg="auto"]', 'aria-pressed'), 'true');
    assert.ok(/3, 5, 6, 8, 10, 11, 13 or 16 kg/.test(await page.textContent('#wo-plate-note')));
    assert.strictEqual(await page.getAttribute('[data-bench="1"]', 'aria-pressed'), 'true');
    await page.click('[data-bench="0"]');
    assert.ok(/feet on a chair/.test(await page.textContent('main')) && !/your bench/.test(await page.textContent('main')), 'No bench: a chair again');
    assert.strictEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('wl.workout.v1')).bench), false);
    for (const sel of ['[data-bench="0"]', '[data-bench="1"]', '[data-wstepkg="auto"]']) {
      const bb = await page.locator(sel).boundingBox();
      assert.ok(bb.height >= 44 && bb.width >= 44, sel + ' 44 px: ' + JSON.stringify(bb));
    }
    await page.click('[data-bench="1"]');
    assert.strictEqual(await page.getAttribute('[data-bench="1"]', 'aria-pressed'), 'true');
    assert.ok(/feet on your bench/.test(await page.textContent('main')), 'Setup shows bench label');
    await page.goto(base + '#workout'); await page.waitForSelector('#ex-0');
    const cues = await page.evaluate(() => [...document.querySelectorAll('.ex details p')].map((p) => p.textContent));
    assert.ok(cues[0].includes('Back foot on your bench'), cues[0]);
    assert.ok(cues[1].includes('Now doing: feet on your bench.'), cues[1]);
    assert.ok(cues[2].includes('Hand and knee on your bench'), cues[2]);
    // Canonical stored string in state.next stays unchanged
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.workout.v1')));
    assert.strictEqual(saved.next.Pushups, 'feet on a chair');
    assert.strictEqual(saved.bench, undefined);
  });
  await t.step('variation-aware progress graph, plates-only note, and Fix a past set variation selector', async () => {
    const s1 = { id: 'p1', date: '2026-12-08', day: 'A', start: at(8, 17), end: at(8, 18), sets: [
      { i: 1, ex: 'Pushups', n: 1, val: 18, w: null, at: at(8, 17) },
      { i: 1, ex: 'Pushups', n: 2, val: 20, w: null, at: at(8, 17) }
    ] };
    const s2 = { id: 'p2', date: '2026-12-10', day: 'C', start: at(10, 17), end: at(10, 18), sets: [
      { i: 1, ex: 'Pushups', n: 1, val: 20, w: null, at: at(10, 17) }
    ] };
    const s3 = { id: 'p3', date: '2026-12-12', day: 'A', start: at(12, 17), end: at(12, 18), sets: [
      { i: 0, ex: 'Bulgarian Split Squats', n: 1, val: 12, w: 17.637, at: at(12, 17) },
      { i: 1, ex: 'Pushups', n: 1, val: 6, w: null, at: at(12, 17), mod: 'feet on a chair + close-grip (diamond) pushups' }
    ] };
    await setState({ equipment: 'adjustable', unit: 'kg', age: 35, weights: {}, sessions: [s1, s2, s3], history: [], next: {} });
    await page.goto(base + '#workout/history'); await page.reload();
    await page.waitForSelector('#wo-chart-vars');
    // Line breaks across variation switch (only 1 segment for the two standard points, none to the modified point)
    assert.strictEqual(await page.locator('#wo-ex-svg polyline').count(), 1);
    assert.ok(/standard variation only/i.test(await page.textContent('#wo-bench-note')));
    assert.strictEqual(await page.locator('#wo-ex-svg line[stroke-dasharray]').count(), 0, 'no standard age line when mixed');
    // Filter to Standard -> age norm returns
    await page.locator('[data-wo-var=""]').click();
    assert.strictEqual(await page.locator('#wo-ex-svg line[stroke-dasharray]').count(), 1);
    assert.ok(/Typical 30–39 average: 13–24 reps/.test(await page.textContent('#wo-bench-note')));
    // Weighted move clarifies plates-only assumption on age norm and volume
    await page.selectOption('#wo-chart-ex', 'Bulgarian Split Squats');
    assert.ok(/one dumbbell, plates only/.test(await page.textContent('#wo-bench-note')));
    await page.click('[data-wo-metric="volume"]');
    assert.ok(/one dumbbell, plates only/.test(await page.textContent('#wo-bench-note')));
    // Fix a past set can retroactively change a Pushups set's variation
    await page.click('#wo-pastfix summary');
    const box = '#wo-pastfix .wo-pf[data-ses="p3"]';
    await page.click(box + ' [data-pfix="1"]');
    await page.selectOption(box + ' .pf-mod', 'feet on a chair');
    await page.click(box + ' .pf-save');
    const w = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.workout.v1')));
    assert.strictEqual(w.sessions.find((x) => x.id === 'p3').sets[1].mod, 'feet on a chair');
  });
  await t.step('904: earlier workouts: a guess per workout, one Save, the graph keeps the versions apart (320 px, 1.3x, light/dark/night)', async () => {
    const mk = (d, v) => ({ id: 'q' + d, date: '2026-12-' + String(d).padStart(2, '0'), day: 'A', start: at(d, 17), end: at(d, 18), sets: v.map((x, k) => ({ i: 1, ex: 'Pushups', n: k + 1, val: x, w: null, at: new Date(2026, 11, d, 17, k).toISOString() })) });
    await setState({ equipment: 'adjustable', unit: 'kg', age: 30, weights: {}, history: [], next: { Pushups: 'close-grip (diamond) pushups' }, sessions: [mk(2, [20, 20, 20]), mk(4, [10, 10, 10]), mk(6, [15, 15, 15]), mk(8, [20, 20, 20]), mk(10, [5, 5, 5])] });
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(base + '#workout/history'); await page.reload(); await page.waitForSelector('#wo-tag');
    assert.strictEqual(await page.locator('#wo-tag select').nth(4).evaluate((x) => x.selectedOptions[0].textContent), 'Feet up + diamond');
    for (const th of ['light', 'dark', 'night']) {
      await page.evaluate((x) => { document.documentElement.dataset.theme = x; document.documentElement.style.fontSize = '130%'; }, th);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), th + ': no sideways scroll');
      const small = await page.evaluate(() => [...document.querySelectorAll('#wo-tag select, #wo-tag button, #wo-chart-vars button')].filter((x) => x.getBoundingClientRect().height < 43.5).length);
      assert.strictEqual(small, 0, th + ': 44 px targets');
      if (process.env.SHOTS) await page.locator('#wo-tag').screenshot({ path: process.env.SHOTS + '/tag-' + th + '.png' });
    }
    assert.deepStrictEqual(await page.$$eval('#wo-tag select', (l) => l.map((x) => x.selectedIndex)), [0, 1, 1, 1, 2]);
    await page.locator('#wo-tag select').nth(1).selectOption({ index: 0 }); // he knows better about one of them
    await page.click('[data-wo-var="__all__"]').catch(() => {});
    await page.evaluate(() => WL.modules.workout && document.querySelector('#wo-chart-ex').onchange()); // the graph redrawn meanwhile
    assert.strictEqual(await page.locator('#wo-tag select').nth(1).evaluate((x) => x.selectedIndex), 0, 'his choice is kept');
    await page.click('#wo-tag-save');
    assert.strictEqual(await page.locator('#wo-tag').count(), 0);
    assert.strictEqual(await page.locator('[data-wo-var]').count(), 4, 'All + three versions');
    assert.strictEqual(await page.locator('#wo-ex-svg polyline').count(), 2, 'a line for each run, none down to the diamond one');
    if (process.env.SHOTS) await page.locator('#wo-chart-card').screenshot({ path: process.env.SHOTS + '/chart.png' });
    const w = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.workout.v1')).sessions.map((x) => x.sets[2].mod));
    assert.deepStrictEqual(w, ['', '', 'feet on a chair', 'feet on a chair', 'feet on a chair + close-grip (diamond) pushups']);
    await page.reload(); await page.waitForSelector('#wo-chart-card');
    assert.strictEqual(await page.locator('#wo-tag').count(), 0, 'asked once');
    // fixing the reps of a set whose version isn't recorded doesn't call it standard
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('wl.workout.v1')); s.sessions[4].sets.forEach((x) => { delete x.mod; }); localStorage.setItem('wl.workout.v1', JSON.stringify(s)); });
    await page.reload(); await page.waitForSelector('#wo-pastfix'); await page.click('#wo-pastfix summary');
    await page.click('.wo-pf[data-ses="q10"] [data-pfix="0"]');
    assert.strictEqual(await page.locator('.pf-mod').evaluate((x) => x.selectedOptions[0].textContent), 'Version not recorded');
    await page.fill('.pf-val', '6'); await page.click('.pf-save');
    const q = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.workout.v1')).sessions[4].sets[0]);
    assert.ok(q.val === 6 && !('mod' in q), JSON.stringify(q));
    await page.setViewportSize({ width: 412, height: 860 });
  });
  await t.step('906: a version changed in Fix a past set goes on all sets of that exercise that day, unless unticked', async () => {
    const two = 'feet on a chair + close-grip (diamond) pushups', one = 'feet on a chair';
    const mk = () => ({ id: 'r1', date: '2026-12-12', day: 'A', start: at(12, 17), end: at(12, 18), sets: [0, 1, 2].map((k) => ({ i: 1, ex: 'Pushups', n: k + 1, val: 5, w: null, mod: one, at: new Date(2026, 11, 12, 17, k).toISOString() })) });
    const mods = () => page.evaluate(() => JSON.parse(localStorage.getItem('wl.workout.v1')).sessions[0].sets.map((x) => x.mod));
    for (const [untick, want] of [[false, [two, two, two]], [true, [one, two, one]]]) {
      await setState({ equipment: 'adjustable', unit: 'kg', weights: {}, sessions: [mk()], history: [], next: { Pushups: 'close-grip (diamond) pushups' } });
      await page.goto(base + '#workout/history'); await page.reload(); await page.click('#wo-pastfix summary');
      await page.click('[data-pfix="1"]');
      assert.strictEqual(await page.locator('.pf-all').isVisible(), false, 'only once the version changes');
      await page.selectOption('.pf-mod', two);
      assert.ok(await page.locator('.pf-all').isVisible()); assert.ok(/All 3 sets that day/.test(await page.textContent('.pf-all')));
      if (untick) await page.uncheck('.pf-all input');
      await page.click('.pf-save');
      assert.deepStrictEqual(await mods(), want);
    }
  });
  await t.step('905: Day C offers the bench press; Yes puts it in place of pushups at his press weight; Setup changes it back', async () => {
    const st = { equipment: 'adjustable', unit: 'kg', weights: { 'Overhead Press': 17.637 }, sessions: [], history: [], next: {} };
    await setState(st);
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(base + '#workout'); await page.reload(); await page.waitForSelector('#ex-0');
    assert.strictEqual(await page.locator('#wo-press').count(), 0, 'not on Day A');
    await page.click('[data-day="C"]'); await page.waitForSelector('#wo-press');
    for (const th of ['light', 'dark', 'night']) {
      await page.evaluate((x) => { document.documentElement.dataset.theme = x; document.documentElement.style.fontSize = '130%'; }, th);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), th + ': no sideways scroll');
    }
    for (const id of ['#wo-press-yes', '#wo-press-no']) assert.ok((await page.locator(id).boundingBox()).height >= 44, id);
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/press.png' });
    await page.click('#wo-press-yes');
    assert.strictEqual(await page.locator('#wo-press').count(), 0);
    assert.ok(/Dumbbell Bench Press/.test(await page.textContent('#ex-1 h3')));
    assert.strictEqual(await page.inputValue('#ex-1 .wt'), '8');
    await page.click('#ex-1 .logbtn');
    const set = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.workout.v1')).sessions[0].sets[0]);
    assert.strictEqual(set.ex, 'Dumbbell Bench Press');
    await page.goto(base + '#workout/settings'); await page.waitForSelector('#wo-chest');
    assert.strictEqual(await page.getAttribute('[data-press="1"]', 'aria-pressed'), 'true');
    await page.click('[data-press="0"]');
    await page.goto(base + '#workout'); await page.waitForSelector('#ex-1');
    assert.ok(/Dumbbell Bench Press/.test(await page.textContent('#ex-1 h3')), 'today\'s workout keeps what he logged');
    await setState(Object.assign({}, st, { benchAsked: '2026-12-13' })); await page.reload(); await page.click('[data-day="C"]');
    assert.strictEqual(await page.locator('#wo-press').count(), 0, 'asked once'); assert.ok(/^Pushups/.test(await page.textContent('#ex-1 h3')));
    await page.setViewportSize({ width: 412, height: 860 });
  });
  await t.step('908: asks once which bands he has; Day B gets the band move with its own band picker; Setup changes it', async () => {
    const d = new Date(await page.evaluate(() => Date.now()) - 2 * 864e5), day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const st = { equipment: 'adjustable', unit: 'kg', weights: {}, sessions: [{ id: 'a', date: day, day: 'A', start: d.toISOString(), end: new Date(+d + 9e5).toISOString(), sets: [{ i: 1, ex: 'Pushups', n: 1, val: 12, w: null, mod: '', at: d.toISOString() }] }], history: [], next: {} };
    const ls = () => page.evaluate(() => JSON.parse(localStorage.getItem('wl.workout.v1')));
    const fits = async (what) => { for (const th of ['light', 'dark', 'night']) {
      await page.evaluate((x) => { document.documentElement.dataset.theme = x; document.documentElement.style.fontSize = '130%'; }, th);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), what + ' ' + th + ': no sideways scroll');
    } };
    await setState(st); await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(base + '#workout'); await page.reload(); await page.waitForSelector('#wo-bandask');
    assert.ok(/^Rear Delt Flys/.test(await page.textContent('#ex-3 h3')), await page.textContent('#ex-3 h3')); await fits('ask');
    for (const b of await page.locator('[data-bandkind]').all()) assert.ok((await b.boundingBox()).height >= 44);
    await page.click('[data-bandkind="loops"]');
    assert.strictEqual(await page.locator('#wo-bandask').count(), 0); assert.ok(/^Band Pull-Aparts/.test(await page.textContent('#ex-3 h3')));
    assert.strictEqual(await page.locator('#ex-3 .wt').count(), 0, 'no weight box'); assert.ok((await page.locator('#ex-3 .band').boundingBox()).height >= 44); await fits('picker');
    assert.deepStrictEqual(await page.locator('#ex-3 .band option').allTextContents(), ['Band 1 of 5 (lightest)', 'Band 2 of 5', 'Band 3 of 5', 'Band 4 of 5', 'Band 5 of 5 (heaviest)']);
    if (process.env.SHOTS) await page.locator('#ex-3').screenshot({ path: process.env.SHOTS + '/band.png' });
    await page.selectOption('#ex-3 .band', 'band 2 of 5'); await page.click('#ex-3 .logbtn');
    assert.strictEqual(await page.inputValue('#ex-3 .band'), 'band 2 of 5', 'kept for the next set');
    let set = (await ls()).sessions[1].sets[0]; assert.deepStrictEqual([set.ex, set.mod, set.w, set.i], ['Band Pull-Aparts', 'band 2 of 5', null, 3]);
    await page.click('#wo-finish'); await page.goto(base + '#workout/history'); await page.waitForSelector('#wo-alldays');
    assert.ok(/Band Pull-Aparts.*Band 2 of 5/.test(await page.textContent('.wo-ex[data-ex="Band Pull-Aparts"]')));
    await page.goto(base + '#workout/settings'); await page.waitForSelector('#wo-bands'); await fits('setup');
    assert.strictEqual(await page.getAttribute('[data-bands="loops"]', 'aria-pressed'), 'true');
    assert.strictEqual(await page.locator('[data-hard="Band Pull-Aparts"]').count(), 0, 'the band is picked on the move, not ticked here');
    await page.click('[data-bandmove="down"][data-on="1"]'); assert.strictEqual((await ls()).bandMoves.down, true);
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/setup.png' });
    await page.click('[data-bands=""]'); assert.strictEqual((await ls()).bands, false); assert.strictEqual(await page.locator('[data-bandmove]').count(), 0);
    await setState(st); await page.goto(base + '#workout'); await page.reload(); await page.click('[data-bandkind=""]');
    assert.strictEqual((await ls()).bands, false); await page.reload(); await page.waitForSelector('#ex-0'); assert.strictEqual(await page.locator('#wo-bandask').count(), 0, 'asked once');
    await page.setViewportSize({ width: 412, height: 860 });
  });
  await t.step('910: the band picker keeps the reps he typed; on a page left open overnight a tap never goes to another move', async () => {
    const ls = () => page.evaluate(() => JSON.parse(localStorage.getItem('wl.workout.v1')));
    const p2 = await page.context().newPage(); await p2.clock.install({ time: new Date(2027, 0, 1, 10, 0) });
    await p2.goto(base + '#workout'); await p2.evaluate(() => localStorage.setItem('wl.workout.v1', JSON.stringify({ equipment: 'adjustable', unit: 'kg', bands: 'loops', weights: {}, sessions: [], history: [], next: {} })));
    await p2.reload(); await p2.click('[data-day="B"]');
    await p2.fill('#ex-3 .val', '18'); await p2.selectOption('#ex-3 .band', 'band 2 of 5');
    assert.strictEqual(await p2.inputValue('#ex-3 .val'), '18'); await p2.click('#ex-3 .logbtn');
    let set = (await ls()).sessions[0].sets[0]; assert.deepStrictEqual([set.ex, set.val, set.mod], ['Band Pull-Aparts', 18, 'band 2 of 5']);
    await p2.clock.setSystemTime(new Date(2027, 0, 2, 9, 0));
    await p2.selectOption('#ex-3 .band', 'band 3 of 5');
    assert.deepStrictEqual((await ls()).next, { 'Band Pull-Aparts': 'band 3 of 5' }); assert.ok(/^Hammer Curls/.test(await p2.textContent('#ex-3 h3')), 'the next workout now');
    await p2.clock.setSystemTime(new Date(2027, 0, 1, 11, 0)); await p2.reload(); await p2.waitForSelector('#ex-3 .band');
    await p2.clock.setSystemTime(new Date(2027, 0, 2, 9, 0)); await p2.click('#ex-3 .logbtn');
    assert.strictEqual((await ls()).sessions.reduce((n, x) => n + x.sets.length, 0), 1, 'nothing logged by that tap'); assert.ok(/A new day/.test(await p2.textContent('body')));
    await p2.click('#ex-3 .logbtn'); assert.strictEqual((await ls()).sessions[1].sets[0].ex, 'Hammer Curls');
    await p2.close();
  });
  await t.step('no overflow, no errors', async () => {
    await t.noOverflow(['#workout', '#workout/history', '#workout/settings']);
    assert.deepStrictEqual(t.errors, []);
  });
  await t.close('workout weights');
})().catch((e) => { console.error(e); process.exit(1); });

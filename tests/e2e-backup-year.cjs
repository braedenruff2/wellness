/* A new phone after a year of use: "Save a backup" on the old one, "Restore a backup" on a fresh one, and every saved
   part comes back exactly as it was (each part's validate() must keep everything real data has, not tidy it away). */
'use strict';
const assert = require('assert');
const fs = require('fs');
const W = require('./lib/web.cjs');
const { simulate } = require('./lib/year.cjs');
(async () => {
  const DAYS = 365;
  const stores = simulate(DAYS);
  stores['wl.todo.v1'].tasks.push(...[
    { id: 't1', text: 'Bins', due: '2027-11-18', repeat: 'weekly', at: '19:00', done: null, created: '2027-01-01T10:00:00.000Z' },
    { id: 't2', text: 'Rent', due: '2027-11-30', repeat: 'monthly', mday: 31, at: null, done: null, created: '2027-01-01T10:00:00.000Z' },
    { id: 't3', text: 'Done one', due: '2027-11-10', repeat: null, at: null, done: '2027-11-10T10:00:00.000Z', created: '2027-01-01T10:00:00.000Z', fromRepeat: 't1' }
  ]); // on top of a year of to-dos from simulate(): a month-end repeat and an old done copy
  const end = new Date(2026, 10, 18 + DAYS - 1, 18, 0);
  const t = await W.open({ time: end });
  const { page, base, ctx } = t;
  const json = Object.fromEntries(Object.entries(stores).map(([k, v]) => [k, JSON.stringify(v)]));
  json['wl.shell.v1'] = JSON.stringify({ theme: 'dark', textSize: 1.15, since: '2026-11-18T12:00:00.000Z' });
  await page.goto(base + '#home');
  await page.evaluate((json) => { localStorage.clear(); for (const [k, v] of Object.entries(json)) localStorage.setItem(k, v); }, json);
  await page.reload(); await page.waitForSelector('.home-card');
  const before = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => /^(wl|fc)\./.test(k)).map((k) => [k, localStorage.getItem(k)])));
  let file;
  await t.step('Save a backup with a year of data', async () => {
    await page.goto(base + '#settings'); await page.waitForSelector('#wl-export');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#wl-export')]);
    file = await dl.path();
    const o = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.strictEqual(o.app, 'wellness');
    for (const k of Object.keys(json)) assert.ok(typeof o.stores[k] === 'string', 'in the backup: ' + k);
    console.log('   backup ' + fs.statSync(file).size + ' bytes');
  });
  await t.step('Restore it on a fresh phone: every part back exactly', async () => {
    const p2 = await ctx.newPage();
    p2.on('pageerror', (e) => t.errors.push(String(e)));
    await p2.addInitScript(() => { window.confirm = () => true; });
    await p2.clock.install({ time: end });
    await p2.goto(base + '#settings'); await p2.evaluate(() => localStorage.clear()); await p2.reload(); await p2.waitForSelector('#wl-import');
    await p2.setInputFiles('#wl-import', file);
    await p2.waitForFunction(() => !!localStorage.getItem('wl.tagalog.v1'), null, { timeout: 15000 });
    await p2.waitForTimeout(300);
    const after = await p2.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => /^(wl|fc)\./.test(k)).map((k) => [k, localStorage.getItem(k)])));
    const differ = [];
    for (const k of Object.keys(json)) {
      const a = JSON.parse(before[k]), b = after[k] == null ? null : JSON.parse(after[k]);
      if (k === 'wl.shell.v1') { if (!b || b.theme !== a.theme || b.textSize !== a.textSize || b.since !== a.since) differ.push(k); continue; } // lastBackup is new
      try { assert.deepStrictEqual(b, a); } catch (e) {
        const keys = b && a && typeof a === 'object' ? Object.keys(a).filter((x) => JSON.stringify(a[x]) !== JSON.stringify(b[x])) : ['(whole)'];
        differ.push(k + ' [' + keys.slice(0, 6).join(', ') + ']');
        // say where: the first array item (or value) that differs
        keys.slice(0, 2).forEach((x) => { const A = a[x], B = b && b[x]; if (Array.isArray(A) && Array.isArray(B)) { const i = A.findIndex((v, j) => !require("util").isDeepStrictEqual(v, B[j])); console.log('   ' + k + '.' + x + ' (' + A.length + ' / ' + B.length + ') #' + i + ': ' + JSON.stringify(A[i]) + ' -> ' + JSON.stringify(B[i])); } });
      }
    }
    assert.deepStrictEqual(differ, [], 'parts that came back different');
    const toast = await p2.textContent('body');
    assert.ok(/Backup restored/.test(toast) && !/except/.test(toast), 'no part skipped');
    await p2.close();
  });
  await t.step('453: 730-day compacted wl.calm.v1 + wl.workout.v1 backup restores with identical timesDone, pathStatus, weekStats, bestSet, and archived Move PR card', async () => {
    const CA = require('../app/www/modules/calm/calm-core.js');
    const WK = require('../app/www/modules/workout/workout-core.js');
    const ca = CA.defaults(), wk = WK.defaults();
    ca.settings.aim = 'train'; ca.settings.stage = 'count';
    // Day 0: an exercise ("Pike Pushups") whose ONLY session is > 180 days old so it lives solely in wk.archive.bests
    const d0 = new Date(2026, 10, 18, 9, 0);
    WK.logSet(wk, 'B', 1, 16, null, d0);
    WK.endSession(wk, new Date(2026, 10, 18, 9, 30));
    for (let d = 0; d < 730; d++) {
      const at = (h, m) => new Date(2026, 10, 18 + d, h, m || 0);
      CA.record(ca, 'body', 8, 3, 2, at(20));
      CA.rateSit(CA.record(ca, 'count', 20, null, null, at(6)), 2 + (d % 2), ['Restless']);
      if (d % 2 === 0 && d > 0) {
        WK.logSet(wk, 'A', 0, 12 + (d % 4), d === 10 ? 25 : 15, at(13));
        WK.endSession(wk, at(13, 30));
      }
    }
    const end730 = new Date(2026, 10, 18 + 729, 18, 0);
    assert.ok(ca.archive && ca.archive.byId && ca.archive.byId.count && ca.archive.byId.count.n > 300, 'Calm archive compacted');
    assert.ok(wk.archive && wk.archive.days && wk.archive.days.length > 250 && wk.archive.bests['Pike Pushups'], 'Workout archive compacted');
    const want = {
      timesCount: CA.timesDone(ca, 'count'),
      timesBody: CA.timesDone(ca, 'body'),
      pathStatus: CA.pathStatus(ca, end730),
      weekStats: WK.weekStats(wk, end730),
      bestPike: WK.bestSet(wk, 'Pike Pushups'),
      bestSplit: WK.bestSet(wk, 'Bulgarian Split Squats')
    };
    const pSrc = await ctx.newPage();
    pSrc.on('pageerror', (e) => t.errors.push(String(e)));
    await pSrc.clock.install({ time: end730 });
    await pSrc.goto(base + '#settings');
    await pSrc.evaluate(([caJson, wkJson]) => {
      localStorage.clear();
      localStorage.setItem('wl.calm.v1', caJson);
      localStorage.setItem('wl.workout.v1', wkJson);
    }, [JSON.stringify(ca), JSON.stringify(wk)]);
    await pSrc.reload(); await pSrc.waitForSelector('#wl-export');
    const [dl730] = await Promise.all([pSrc.waitForEvent('download'), pSrc.click('#wl-export')]);
    const file730 = await dl730.path();
    await pSrc.close();

    const pDst = await ctx.newPage();
    pDst.on('pageerror', (e) => t.errors.push(String(e)));
    await pDst.addInitScript(() => { window.confirm = () => true; });
    await pDst.clock.install({ time: end730 });
    await pDst.goto(base + '#settings');
    await pDst.evaluate(() => localStorage.clear());
    await pDst.reload(); await pDst.waitForSelector('#wl-import');
    await pDst.setInputFiles('#wl-import', file730);
    await pDst.waitForFunction(() => !!localStorage.getItem('wl.workout.v1'), null, { timeout: 15000 });
    await pDst.waitForTimeout(200);
    const got = await pDst.evaluate((endMs) => {
      const d = new Date(endMs);
      const ca2 = JSON.parse(localStorage.getItem('wl.calm.v1'));
      const wk2 = JSON.parse(localStorage.getItem('wl.workout.v1'));
      return {
        timesCount: CalmCore.timesDone(ca2, 'count'),
        timesBody: CalmCore.timesDone(ca2, 'body'),
        pathStatus: CalmCore.pathStatus(ca2, d),
        weekStats: WorkoutCore.weekStats(wk2, d),
        bestPike: WorkoutCore.bestSet(wk2, 'Pike Pushups'),
        bestSplit: WorkoutCore.bestSet(wk2, 'Bulgarian Split Squats')
      };
    }, end730.getTime());
    assert.deepStrictEqual(got, want, '730-day compacted backup restored identically');
    await pDst.goto(base + '#workout/history');
    await pDst.waitForSelector('.wo-ex[data-ex="Pike Pushups"]');
    assert.ok((await pDst.textContent('.wo-ex[data-ex="Pike Pushups"]')).includes('16 reps (2026-11-18) · archived'));
    await pDst.close();
  });
  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('backup of a year');
})().catch((e) => { console.error(e); process.exit(1); });

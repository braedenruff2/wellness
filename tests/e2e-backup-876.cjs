/* 876: Settings' backup round trip (WL.backupText -> a fresh phone -> WL.restoreText) keeps the newer data exactly:
   Parenting guides with their read marks and arrival time (858/866/878), a Move session with a long break in it (862),
   a 15-minute workout and today's 15-minute pick (892), and the weekly plan's written time that Move's "Written before
   your last workout" line reads (863). Each store is compared as the app saved it before and after. */
'use strict';
const assert = require('assert');
const W = require('./lib/web.cjs');
(async () => {
  const t = await W.open({ time: new Date(2026, 11, 24, 19, 0) });
  const { page, base } = t;
  await page.goto(base + '#home'); await page.waitForSelector('.home-card');
  const KEYS = ['wl.coach.v1', 'wl.workout.v1', 'wl.me.v1'];
  const snap = () => page.evaluate((keys) => Object.fromEntries(keys.map((k) => [k, JSON.parse(localStorage.getItem(k) || 'null')])), KEYS);
  let before, text;
  await t.step('set up: two guides (one read), a workout with a 2.5 h break, a 15-minute workout + today\'s pick, a weekly plan', async () => {
    await page.evaluate(() => {
      const iso = (d, h, m) => new Date(2026, 11, d, h, m || 0).toISOString();
      const co = JSON.parse(localStorage.getItem('wl.coach.v1') || 'null') || CoachCore.defaults();
      CoachCore.addGuide(co, { id: 'cup', title: 'Cup and sleep', intro: 'Short.', sections: [{ heading: 'Books', items: [{ name: 'One', text: 'Read daily.' }] }] }, new Date(2026, 11, 20, 9));
      CoachCore.addGuide(co, { id: 'walk', title: 'Walks', sections: [{ items: ['Out once a day.'] }] }, new Date(2026, 11, 22, 9));
      CoachCore.markGuideRead(co, 'cup');
      localStorage.setItem('wl.coach.v1', JSON.stringify(co));
      const set = (i, ex, n, val, at, w) => ({ i, ex, n, val, w: w == null ? null : w, at });
      const longBreak = { id: 'lb', date: '2026-12-21', day: 'A', start: iso(21, 9), end: iso(21, 12, 40),
        sets: [set(0, 'Bulgarian Split Squats', 1, 12, iso(21, 9, 5), 15), set(1, 'Pushups', 1, 14, iso(21, 9, 8)), set(0, 'Bulgarian Split Squats', 2, 11, iso(21, 11, 40), 15), set(1, 'Pushups', 2, 12, iso(21, 11, 43))] };
      const quick = { id: 'qk', date: '2026-12-23', day: 'B', start: iso(23, 20, 30), end: iso(23, 20, 47), quick: true,
        sets: [set(0, 'Single Leg RDL', 1, 12, iso(23, 20, 33), 15), set(1, 'Pike Pushups', 1, 10, iso(23, 20, 35))] };
      localStorage.setItem('wl.workout.v1', JSON.stringify({ equipment: 'adjustable', weights: { 'Bulgarian Split Squats': 15 }, sessions: [longBreak, quick], history: [], next: {}, quickDay: '2026-12-24' }));
      const me = JSON.parse(localStorage.getItem('wl.me.v1') || 'null') || { feedback: [], checkins: {} };
      me.plan = { at: iso(20, 8), headline: 'A calm, steady week', parts: { workout: { focus: 'Two short workouts', why: 'Busy week' } }, check: 'Did two fit?' };
      localStorage.setItem('wl.me.v1', JSON.stringify(me));
    });
    await page.reload(); await page.waitForSelector('.home-card');
    await page.goto(base + '#coach'); await page.goto(base + '#workout'); await page.goto(base + '#me'); await page.goto(base + '#home');
    before = await snap();
    assert.strictEqual(before['wl.coach.v1'].guides.length, 2);
    assert.ok(before['wl.coach.v1'].guides.find((g) => g.id === 'cup').read);
    assert.strictEqual(before['wl.workout.v1'].quickDay, '2026-12-24');
    assert.strictEqual(before['wl.me.v1'].plan.at, new Date(2026, 11, 20, 8).toISOString());
    text = await page.evaluate(() => WL.backupText());
  });
  await t.step('a fresh phone: Restore brings every one of them back as it was', async () => {
    await page.evaluate(() => localStorage.clear());
    await page.reload(); await page.waitForSelector('.home-card');
    const bad = await page.evaluate((txt) => WL.restoreText(txt), text);
    assert.deepStrictEqual(bad || [], []);
    await page.reload(); await page.waitForSelector('.home-card');
    await page.goto(base + '#coach'); await page.goto(base + '#workout'); await page.goto(base + '#me'); await page.goto(base + '#home');
    const after = await snap();
    // what these parts hold (a restore may add empty defaults, e.g. me's skipped: {}, which is fine)
    assert.deepStrictEqual(after['wl.coach.v1'].guides, before['wl.coach.v1'].guides, 'guides, read marks, got');
    assert.deepStrictEqual(after['wl.workout.v1'].sessions, before['wl.workout.v1'].sessions, 'sessions incl. the long break and quick');
    assert.strictEqual(after['wl.workout.v1'].quickDay, '2026-12-24');
    assert.deepStrictEqual(after['wl.workout.v1'].weights, before['wl.workout.v1'].weights);
    assert.deepStrictEqual(after['wl.me.v1'].plan, before['wl.me.v1'].plan, 'plan incl. at');
  });
  await t.step('and the app reads them the same: guides (1 new), the 15-minute pick, the long break not counted as training', async () => {
    await page.goto(base + '#coach'); await page.waitForSelector('#co-guides, [href^="#coach/g/"]');
    assert.match(await page.textContent('#view'), /Your guides \(1 new\)/);
    await page.goto(base + '#workout'); await page.waitForSelector('#wo-quick-off');
    const at = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('wl.workout.v1')); return WorkoutCore.activeTime(s.sessions.find((x) => x.id === 'lb')); });
    assert.ok(at.broke && at.secs === 68 * 60, 'the 2.5 h break is left out (8 + 3 + 57 min): ' + JSON.stringify(at));
  });
  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('backup 876');
})().catch((e) => { console.error(String(e && e.stack || e).slice(0, 3000)); process.exit(1); });

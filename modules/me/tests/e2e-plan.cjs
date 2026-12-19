/* The weekly plan in the browser, with a stand-in PC link: Home's button asks Claude (task weekly-plan, with his
   check-ins and answers), the plan shows on Home, on the About you page and on each part's screen, and Calm's
   suggestion follows it. */
'use strict';
const assert = require('assert');
const Wb = require('../../../tests/lib/web.cjs');
const FAKE = `
  (function () {
    var pc = window.__pc = { asks: [], posts: 0 };
    var PLAN = { headline: 'Rest is the priority this week', parts: { calm: { focus: 'Walk with the stroller after lunch', why: 'you rated walks a lot', prefer: ['walk'] },
      workout: { focus: 'Same weights, bottom of the range', why: 'last workout felt too hard' }, home: { focus: 'One nap-time rest a day', why: 'short sleep 4 nights' } }, check: 'When do you feel best?' };
    window.FCAndroid = {
      pcStatus: function () { return '{"paired":true,"host":"192.168.1.20","name":"PC"}'; },
      pcRequest: function (id, op, a, b) {
        var out = '{}';
        if (op === 'post' && a === '/v1/activity') { pc.posts++; out = '{"saved":1}'; }
        else if (op === 'post' && a === '/v1/ask') { pc.asks.push(JSON.parse(b)); out = '{"job":"j1"}'; }
        else if (op === 'get' && a.indexOf('/v1/job') === 0) out = JSON.stringify({ state: 'done', answer: PLAN });
        Promise.resolve().then(function () { window.FCPcDone(id, true, out); });
      }
    };
  })();
`;
(async () => {
  const t = await Wb.open({ time: new Date(2026, 10, 20, 13, 0) });
  const { page, base } = t;
  await page.addInitScript(FAKE);
  await page.goto(base + '#home');
  await page.evaluate(() => localStorage.setItem('wl.me.v1', JSON.stringify({ feedback: [], checkins: { '2026-11-20': { at: '2026-11-20T12:00:00Z', sleep: '6–7 h', wakes: '2', energy: 'OK', mood: 'OK', day: 'Good', note: 'tired' } }, plan: null, skipped: {} })));
  await page.reload();
  await t.step('Home offers the weekly plan; Claude gets his check-ins; the plan shows', async () => {
    await page.click('#me-plan');
    await page.clock.runFor(4000);
    const asks = await page.evaluate(() => window.__pc.asks);
    assert.strictEqual(asks.length, 1); assert.strictEqual(asks[0].task, 'weekly-plan');
    assert.strictEqual(asks[0].input.checkins['2026-11-20'].note, 'tired');
    const txt = await page.textContent('.home-card[data-module="me"]');
    assert.ok(/Rest is the priority/.test(txt) && /nap-time rest/.test(txt), txt);
    assert.ok(!(await page.isVisible('#me-plan')), 'not due again for a week');
  });
  await t.step('each part shows its line of the plan, with why; Calm suggests the planned practice', async () => {
    await page.goto(base + '#calm');
    const c = await page.textContent('#view');
    assert.ok(/This week, for you/.test(c) && /Walk with the stroller/.test(c) && /rated walks/.test(c), c);
    assert.ok(/Mindful walk/.test(await page.textContent('#c-today')));
    await page.goto(base + '#workout');
    assert.ok(/bottom of the range/.test(await page.textContent('#view')));
    await page.goto(base + '#me');
    assert.ok(/When do you feel best/.test(await page.textContent('#view')));
  });
  await t.step('dismissing "This week, for you" hides that part and Home until a newer plan arrives', async () => {
    await page.goto(base + '#calm');
    await page.waitForSelector('.me-plan .me-plan-dismiss');
    await page.click('.me-plan .me-plan-dismiss');
    assert.strictEqual(await page.$('.me-plan'), null, 'dismissed immediately on #calm');
    await page.reload();
    assert.strictEqual(await page.$('.me-plan'), null, 'stays dismissed on #calm after reload');
    // Workout plan line is unaffected until dismissed separately
    await page.goto(base + '#workout');
    assert.ok(await page.$('.me-plan'), 'workout plan line still shown');
    await page.click('.me-plan .me-plan-dismiss');
    assert.strictEqual(await page.$('.me-plan'), null, 'dismissed on #workout');
    // Home weekly plan can also be dismissed
    await page.goto(base + '#home');
    await page.waitForSelector('#me-plan-home .me-plan-dismiss');
    await page.click('#me-plan-home .me-plan-dismiss');
    assert.strictEqual(await page.$('#me-plan-home'), null, 'dismissed on Home');
    await page.reload();
    assert.strictEqual(await page.$('#me-plan-home'), null, 'stays dismissed on Home after reload');
  });
  await t.step('making a plan from #me/checkin (via Home Check-in change link) redraws the page when it arrives', async () => {
    await page.evaluate(() => {
      const m = JSON.parse(localStorage.getItem('wl.me.v1'));
      m.plan = null; delete m.planTried;
      localStorage.setItem('wl.me.v1', JSON.stringify(m));
      window.WL.modules.me.reload();
    });
    await page.goto(base + '#me/checkin'); await page.waitForSelector('#me-plan');
    await page.click('#me-plan');
    await page.clock.runFor(4000);
    const txt = await page.textContent('#view');
    assert.ok(/Rest is the priority/.test(txt) && /When do you feel best/.test(txt), txt);
  });
  await t.step('863: the plan request carries Move\'s advice per exercise; a plan older than his last workout says so on Move', async () => {
    // his Day B: rear delt flys 8/6/5 at 10 lb on adjustable dumbbells (5 lb steps), finished after the plan was made
    const at = (h, m) => new Date(2026, 10, 20, h, m).toISOString();
    const fly = [8, 6, 5].map((v, k) => ({ i: 3, ex: 'Rear Delt Flys', n: k + 1, val: v, w: 10, at: at(11, 10 + k) }));
    const push = [25, 25, 25].map((v, k) => ({ i: 1, ex: 'Pike Pushups', n: k + 1, val: v, w: null, at: at(11, 2 + k) }));
    await page.evaluate((w) => { localStorage.setItem('wl.workout.v1', JSON.stringify(w)); }, { sessions: [{ id: 'sB', date: '2026-11-20', day: 'B', start: at(11, 0), end: at(11, 30), sets: push.concat(fly) }], history: [], equipment: 'adjustable', weightStep: 5, weights: {}, next: {} });
    await page.evaluate(() => { const m = JSON.parse(localStorage.getItem('wl.me.v1')); m.plan = null; delete m.planTried; delete m.planDismissed; localStorage.setItem('wl.me.v1', JSON.stringify(m)); });
    await page.goto(base + '#home'); await page.reload();
    await page.click('#me-plan');
    await page.clock.runFor(4000);
    const asks = await page.evaluate(() => window.__pc.asks.filter((a) => a.task === 'weekly-plan'));
    const mv = asks[asks.length - 1].input.moveAdvice;
    assert.ok(Array.isArray(mv) && mv.length >= 10, JSON.stringify(mv));
    assert.deepStrictEqual(mv.filter((x) => x.ex === 'Rear Delt Flys')[0], { ex: 'Rear Delt Flys', kind: 'down', last: '8/6/5 @ 10 lb', to: '5 lb' });
    assert.strictEqual(mv.filter((x) => x.ex === 'Pike Pushups')[0].kind, 'up');
    assert.strictEqual(mv.filter((x) => x.ex === 'Pushups')[0].kind, 'new');
    assert.ok(!mv.some((x) => x.ex === 'Walk'), 'Walk is optional cardio');
    // the plan was just made (13:00), after the 11:30 workout: no note under it on Move
    await page.goto(base + '#workout');
    await page.waitForSelector('.me-plan');
    assert.ok(/Same weights/.test(await page.textContent('.me-plan')) && !/Written before/.test(await page.textContent('.me-plan')), await page.textContent('.me-plan'));
    // a plan from before that workout (made at 10:00) says so: each exercise's advice is newer
    await page.evaluate(() => { const m = JSON.parse(localStorage.getItem('wl.me.v1')); m.plan.at = new Date(2026, 10, 20, 10, 0).toISOString(); localStorage.setItem('wl.me.v1', JSON.stringify(m)); });
    await page.reload(); await page.waitForSelector('.me-plan');
    assert.ok(/Written before your last workout: where it differs, follow each exercise’s advice below/.test(await page.textContent('.me-plan')), await page.textContent('.me-plan'));
  });
  await t.step('no errors', async () => { await t.noOverflow(['#home', '#calm', '#me', '#workout']); assert.deepStrictEqual(t.errors, []); });
  await t.close('me plan browser');
})().catch((e) => { console.error(e); process.exit(1); });

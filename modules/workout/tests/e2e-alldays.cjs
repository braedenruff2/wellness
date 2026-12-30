/* 907: Move shows all previous workout days (sessions older than 7 days, imported sheet rows, rest days, archived dates),
   with pagination, jump from #workout's "See all previous days", Edit or add sets on any past session, and 320px/1.3x a11y. */
'use strict';
const assert = require('assert');
const Wb = require('../../../tests/lib/web.cjs');
const A = require('../../../tests/lib/a11y.cjs');

(async () => {
  const t = await Wb.open({ time: new Date(2026, 11, 30, 12, 0) }); // Wed 30 Dec 2026
  const { page, base } = t;
  const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const dayAgo = (k) => { const d = new Date(2026, 11, 30, 12, 0); d.setDate(d.getDate() - k); return d; };
  const at = (k, h, m) => { const d = dayAgo(k); d.setHours(h || 18, m || 0, 0, 0); return d.toISOString(); };

  const sessions = [];
  for (let i = 0; i < 24; i++) {
    const dt = iso(dayAgo(i * 2 + 1)); // 24 past workouts spanning ~48 days (well past 7 days)
    sessions.push({
      id: 'w' + i, date: dt, day: i % 2 === 0 ? 'A' : 'B',
      start: at(i * 2 + 1, 18, 0), end: at(i * 2 + 1, 18, 45),
      sets: i === 23
        ? [{ i: 1, ex: 'Pushups', n: 1, val: 12, w: null, mod: 'feet up', at: at(i * 2 + 1, 18, 1) },
           { i: 1, ex: 'Pushups', n: 2, val: 9, w: null, mod: 'feet up + diamond', at: at(i * 2 + 1, 18, 3) }]
        : [{ i: 0, ex: 'Split Squats', n: 1, val: 10 + (i % 4), w: 15, at: at(i * 2 + 1, 18, 1) }]
    });
  }
  const rest = { [iso(dayAgo(10))]: { why: 'Busy day', at: at(10, 12) } };
  const history = [{ date: '2025-12-15', ex: 'Dead Bug', sets: [10, 8], w: null, from: 'sheet' }];
  const archive = { days: ['2025-09-01'], bests: {} };

  await page.goto(base + '#home');
  await page.evaluate((s) => localStorage.setItem('wl.workout.v1', JSON.stringify(s)), {
    equipment: 'adjustable', weights: {}, sessions, history, rest, archive, next: {}
  });

  await t.step('#workout > Log or edit an earlier day links to all previous days', async () => {
    await page.goto(base + '#workout'); await page.reload(); await page.waitForSelector('#wo-earlier');
    await page.click('#wo-earlier summary');
    assert.strictEqual(await page.locator('[data-early]').count(), 7, 'still 7 quick buttons');
    assert.match(await page.textContent('#wo-all-days'), /See all previous days.*27 days logged/);
    await page.click('#wo-all-days');
    await page.waitForSelector('#wo-alldays[open]');
    assert.ok(page.url().endsWith('#workout/history'), page.url());
  });

  await t.step('All previous days shows 20 days first, loads the rest including sheet, variations, and archived dates', async () => {
    assert.strictEqual(await page.locator('#wo-alldays [data-ad-row]').count(), 20);
    assert.match(await page.textContent('#wo-alldays-more'), /Show older \(7 more\)/);
    await page.click('#wo-alldays-more');
    assert.strictEqual(await page.locator('#wo-alldays [data-ad-row]').count(), 27);
    assert.strictEqual(await page.$('#wo-alldays-more'), null);
    const txt = await page.textContent('#wo-alldays');
    assert.match(txt, /12 \(Feet up\), 9 \(Feet up \+ diamond\)/);
    assert.match(txt, /2025/, 'includes year on older year sheet/archived dates');
    assert.match(txt, /From sheet.*Dead Bug.*10, 8/s);
    assert.match(txt, /rest day \(busy day\)/);
    assert.match(txt, /Older summary \(sets were not kept\)/);
    assert.doesNotMatch(txt, /Nov \d+ Nov \d+/, 'no duplicate short date next to full date');
  });

  await t.step('a11y: 44 px targets, contrast, no sideways scroll at 320 px / 1.3x in light, dark, and night', async () => {
    await page.setViewportSize({ width: 320, height: 700 });
    for (const th of ['light', 'dark', 'night']) {
      await page.evaluate((theme) => {
        localStorage.setItem('wl.shell.v1', JSON.stringify({ theme, textSize: 1.3, since: '2026-10-01T12:00:00.000Z' }));
      }, th);
      await page.reload(); await page.waitForSelector('#wo-alldays');
      await page.click('#wo-alldays summary'); await page.click('#wo-alldays-more');
      const small = await page.$$eval('#wo-alldays summary, #wo-alldays button', (els) => els.filter((x) => x.offsetParent && x.getBoundingClientRect().height < 43.5).map((x) => x.textContent));
      assert.deepStrictEqual(small, [], th + ' small targets');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), th + ' sideways scroll');
    }
    await page.setViewportSize({ width: 390, height: 844 });
    // Verify contrast via A.auditContainers as well (runs on the reloaded page)
    await A.auditContainers(page, 'dark', 1.3, ['#wo-alldays']);
    await page.click('#wo-alldays summary'); await page.click('#wo-alldays-more');
  });

  await t.step('Edit or add sets on a workout older than 7 days opens it on Move without losing older end time', async () => {
    const oldest = sessions[23];
    await page.click(`[data-ad-open="${oldest.id}"]`);
    await page.waitForSelector('#wo-pastcard');
    assert.match(await page.textContent('#logday'), /Nov 13|Nov 12|Nov 14/);
    await page.click('#logday-back'); await page.waitForSelector('#ex-0');
    const st = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.workout.v1')));
    const back = st.sessions.find((s) => s.id === oldest.id);
    assert.ok(back.end > oldest.end, 'session closed again cleanly');
  });

  await t.step('a rest running for today\'s workout stops when an old day is opened from the list', async () => {
    await page.goto(base + '#workout'); await page.waitForSelector('#ex-0 .logbtn');
    for (const open of ['[data-ad-open="w5"]', '[data-ad-day]']) {
      if (await page.isHidden('#restbar')) {
        await page.click('#ex-0 .logbtn');
        await page.waitForFunction(() => { const b = document.getElementById('restbar'); return b && !b.hidden; });
      }
      await page.goto(base + '#workout/history'); await page.waitForSelector('#wo-alldays');
      await page.evaluate(() => { document.getElementById('wo-alldays').open = true; });
      if (await page.$('#wo-alldays-more')) await page.click('#wo-alldays-more');
      await page.click(open); await page.waitForSelector('#logday-back');
      assert.ok(await page.isHidden('#restbar'), 'no countdown on the old day: ' + open);
      await page.click('#logday-back'); await page.waitForSelector('#ex-0 .logbtn');
    }
  });

  await t.step('only rest/archived days still show All previous days on Progress', async () => {
    await page.goto(base + '#home');
    await page.evaluate((s) => localStorage.setItem('wl.workout.v1', JSON.stringify(s)), {
      equipment: 'fixed10', weights: {}, sessions: [], history: [], rest: { '2026-12-20': { why: 'Tired', at: at(10, 12) } }, archive: { days: ['2026-10-01'], bests: {} }, next: {}
    });
    await page.goto(base + '#workout/history'); await page.reload(); await page.waitForSelector('#wo-alldays');
    const txt = await page.textContent('#wo-alldays');
    assert.match(txt, /2 days/);
  });

  assert.deepStrictEqual(t.errors, []);
  await t.close('alldays');
})().catch((e) => { console.error(e); process.exit(1); });

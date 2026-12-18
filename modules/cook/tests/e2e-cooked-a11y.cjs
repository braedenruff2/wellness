/* Accessibility + state cleanup tests for 655 (In the fridge #ck-cooked, .ck-left-ask, .meta.ck-soon, and #cook/week status transitions). */
'use strict';
const assert = require('assert');
const W = require('../../../tests/lib/web.cjs');

async function auditContainers(page, theme, ts, selectors, opts) {
  await page.evaluate(([th, size]) => {
    localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: th, textSize: size, since: '2026-10-01T12:00:00.000Z' }));
  }, [theme, ts]);
  await page.reload();
  await page.waitForSelector(selectors[0]);
  const res = await page.evaluate((sels) => {
    function parse(c) {
      const m = c && c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!m) return null;
      return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
    }
    function blend(fg, bg) {
      const a = fg[3];
      return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a)];
    }
    function lum(rgb) {
      return [0, 1, 2].map((i) => {
        const v = rgb[i] / 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    }
    function ratio(a, b) { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); }
    function bgOf(el) {
      let c = parse(getComputedStyle(el).backgroundColor);
      if (c && c[3] >= 0.99) return c;
      let cur = el.parentElement;
      const layers = c && c[3] > 0 ? [c] : [];
      while (cur) {
        const pc = parse(getComputedStyle(cur).backgroundColor);
        if (pc && pc[3] > 0) {
          layers.push(pc);
          if (pc[3] >= 0.99) break;
        }
        cur = cur.parentElement;
      }
      let out = [255, 255, 255];
      for (let i = layers.length - 1; i >= 0; i--) out = blend(layers[i], out);
      return out;
    }
    const minRatio = document.documentElement.dataset.theme === 'night' ? 3 : 4.5;
    const small = [];
    const badContrast = [];
    const missing = [];
    sels.forEach((s) => {
      const root = document.querySelector(s);
      if (!root) { missing.push(s); return; }
      root.querySelectorAll('button, a, input').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return;
        if (r.height < 43.5 || r.width < 43.5) small.push(s + ' ' + el.textContent.trim() + '=' + Math.round(r.width) + 'x' + Math.round(r.height));
      });
      [root].concat(Array.from(root.querySelectorAll('*'))).forEach((el) => {
        const hasDirectText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim());
        if (!hasDirectText) return;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return;
        const fg = parse(getComputedStyle(el).color);
        const bg = bgOf(el);
        const cr = fg ? ratio(blend(fg, bg), bg) : 21;
        if (cr < minRatio) badContrast.push(s + ' "' + el.textContent.trim().slice(0, 30) + '":' + cr.toFixed(2));
      });
    });
    const ov = document.documentElement.scrollWidth - window.innerWidth;
    const soonColors = Array.from(document.querySelectorAll('#ck-cooked .meta.ck-soon')).map((e) => getComputedStyle(e).color);
    const metaEl = document.querySelector('#ck-cooked .meta:not(.ck-soon)');
    const metaColor = metaEl ? getComputedStyle(metaEl).color : '';
    return { missing, small, badContrast, ov, soonColors, metaColor };
  }, selectors);
  assert.deepStrictEqual(res.missing, [], theme + ' missing selectors');
  assert.strictEqual(res.ov, 0, theme + ' overflow: ' + res.ov);
  assert.deepStrictEqual(res.small, [], theme + ' small targets');
  assert.deepStrictEqual(res.badContrast, [], theme + ' bad contrast');
  if (opts && opts.home) return; // Home's list (722): no #ck-cooked on that page
  assert.ok(res.soonColors.length === 2, theme + ' two .meta.ck-soon entries');
  if (res.metaColor) assert.notStrictEqual(res.soonColors[0], res.metaColor, theme + ' .meta.ck-soon has distinct warning color');
}

(async () => {
  // Friday Dec 11, 2026 12:00
  const t = await W.open({ viewport: { width: 320, height: 640 }, time: new Date(2026, 11, 11, 12, 0) });
  const { page, base } = t;
  await page.goto(base + '#home');

  await t.step('#ck-cooked and .ck-left-ask pass 320px/1.3x a11y (light, dark, night) and .meta.ck-soon shows warning color', async () => {
    await page.evaluate(() => {
      const s = CookCore.defaults();
      const now = new Date('2026-12-11T12:00:00');
      CookCore.ensureWeekPlan(s, now);
      localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      WL.modules.cook.reload();
    });
    await page.goto(base + '#cook');
    await page.waitForSelector('[data-ck-meal="lunch"] [data-ck-made]', { timeout: 3000 });
    await page.click('[data-ck-meal="lunch"] [data-ck-made]');
    await page.waitForSelector('.ck-left-ask button', { timeout: 3000 });
    await page.click('.ck-left-ask button:has-text("2")');
    const seeded = await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
      const baseItem = s.planner.cooked[0];
      const makeOld = (key, title, iso) => {
        const c = Object.assign({}, baseItem, { key, title });
        Object.keys(c).forEach((k) => { if (c[k] === '2026-12-11') c[k] = iso; });
        return c;
      };
      s.planner.cooked.push(
        makeOld('2026-12-08|dinner', 'Baked salmon', '2026-12-08'),
        makeOld('2026-12-07|dinner', 'Beef nilaga', '2026-12-07'),
        // 840: thrown out twice lately: the waste line and "Cook it smaller" in the card
        { key: '2026-12-01|dinner', title: 'Tinola', servings: 0, made: '2026-12-01', left0: 2, wasted: 2, goneOn: '2026-12-04' },
        { key: '2026-12-08|lunch', title: 'Tinola', servings: 0, made: '2026-12-08', left0: 2, wasted: 1, goneOn: '2026-12-10' }
      );
      const v = CookCore.validate(s);
      CookCore.markSlot(v, '2026-12-11', 'dinner', 'made', undefined, new Date('2026-12-11T12:00:00'));
      localStorage.setItem('wl.cook.v1', JSON.stringify(v));
      WL.modules.cook.reload();
      return v.planner.cooked;
    });
    assert.strictEqual(seeded.length, 5, 'seeded 3 cooked items + 2 thrown out: ' + JSON.stringify(seeded));
    await page.reload();
    await page.waitForSelector('#ck-cooked', { timeout: 3000 });
    await page.waitForSelector('.ck-left-ask', { timeout: 3000 });
    await page.waitForSelector('#ck-waste-dish [data-ck-dish-smaller="1"]', { timeout: 3000 });
    for (const [theme, ts] of [['light', 1], ['light', 1.3], ['dark', 1.3], ['night', 1.3]]) {
      await auditContainers(page, theme, ts, ['#ck-cooked', '.ck-left-ask', '#ck-waste-dish', '#ck-waste']);
    }
    await page.click('#ck-waste-dish [data-ck-dish-smaller="1"]'); // 840: and its undo
    await page.waitForSelector('#ck-waste-dish [data-ck-dish-smaller="0"]', { timeout: 3000 });
    for (const [theme, ts] of [['light', 1.3], ['night', 1.3]]) await auditContainers(page, theme, ts, ['#ck-waste-dish']);
    assert.deepStrictEqual(t.errors, []);
  });

  await t.step('722: Home\'s cooked-food list passes 320px/1.3x a11y (light, dark, night)', async () => {
    await page.goto(base + '#home');
    await page.waitForSelector('#ck-home-cooked', { timeout: 3000 });
    for (const [theme, ts] of [['light', 1], ['light', 1.3], ['dark', 1.3], ['night', 1.3]]) {
      await auditContainers(page, theme, ts, ['#ck-home-cooked'], { home: true });
    }
    assert.deepStrictEqual(t.errors, []);
  });

  await t.step('Changing a made meal status on #cook/week clears its stale planner.cooked entry', async () => {
    // Save 2 leftovers of today's dinner via the real UI bar (.ck-left-ask), then change dinner to Mama on #cook/week
    await page.goto(base + '#cook');
    await page.waitForSelector('.ck-left-ask button:has-text("2")', { timeout: 3000 });
    await page.click('.ck-left-ask button:has-text("2")');
    const beforeMama = await page.evaluate(() => (JSON.parse(localStorage.getItem('wl.cook.v1')).planner.cooked || []).map((c) => c.key));
    assert.ok(beforeMama.includes('2026-12-11|dinner'), 'leftovers saved from UI: ' + JSON.stringify(beforeMama));
    assert.ok(beforeMama.includes('2026-12-11|lunch'), 'lunch leftovers present before Skip: ' + JSON.stringify(beforeMama));

    await page.goto(base + '#cook/week');
    await page.waitForSelector('[data-wk-mama="2026-12-11|dinner"]', { timeout: 3000 });
    await page.click('[data-wk-mama="2026-12-11|dinner"]');
    const afterMama = await page.evaluate(() => (JSON.parse(localStorage.getItem('wl.cook.v1')).planner.cooked || []).map((c) => c.key));
    assert.ok(!afterMama.includes('2026-12-11|dinner'), '2026-12-11|dinner removed from planner.cooked: ' + JSON.stringify(afterMama));

    // Also test Skip on #cook/week when lunch is already made with leftovers
    await page.waitForSelector('[data-wk-skip="2026-12-11|lunch"]', { timeout: 3000 });
    await page.click('[data-wk-skip="2026-12-11|lunch"]');
    const afterSkip = await page.evaluate(() => (JSON.parse(localStorage.getItem('wl.cook.v1')).planner.cooked || []).map((c) => c.key));
    assert.ok(!afterSkip.includes('2026-12-11|lunch'), '2026-12-11|lunch removed from planner.cooked: ' + JSON.stringify(afterSkip));
    assert.deepStrictEqual(t.errors, []);
  });

  await t.step('695: the leftovers toasts name the meals, are announced (role=status, aria-live), and focus stays put', async () => {
    assert.deepStrictEqual(await page.$eval('#toast', (e) => [e.getAttribute('role'), e.getAttribute('aria-live')]), ['status', 'polite']);
    // Fri 11 Dec noon: lunch (skipped in the step above) back to plan, made, 3 left
    await page.goto(base + '#cook');
    await page.waitForSelector('[data-ck-reset="lunch"]');
    await page.click('[data-ck-reset="lunch"]');
    await page.waitForSelector('[data-ck-made="lunch"]');
    await page.click('[data-ck-made="lunch"]');
    await page.waitForSelector('[data-ck-left="lunch|3"]');
    await page.click('[data-ck-left="lunch|3"]');
    await page.waitForFunction(() => /in the fridge\. .*: leftovers of it/.test(document.getElementById('toast').textContent));
    const t1 = await page.textContent('#toast');
    assert.ok(/(Today’s|Tomorrow’s|Sat|Sun) (lunch|dinner)/.test(t1), t1);
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'ck-cooked', 'focus on the fridge card');
    // Back to plan on that leftovers meal, then Refresh offline plan: the toast names it again, focus stays on the button
    const st = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.cook.v1')));
    const lk = Object.keys(st.plan.days).flatMap((d) => ['lunch', 'dinner'].filter((m) => st.plan.days[d][m] && st.plan.days[d][m].status === 'leftovers' && st.plan.days[d][m].from === '2026-12-11|lunch').map((m) => d + '|' + m))[0];
    assert.ok(lk, 'a leftovers meal was planned');
    await page.goto(base + '#cook/week');
    await page.waitForSelector('[data-wk-cook="' + lk + '"]');
    await page.click('[data-wk-cook="' + lk + '"]'); // back to cooking it: the serving goes back to the fridge
    await page.waitForFunction((k) => { const s = JSON.parse(localStorage.getItem('wl.cook.v1')); const [d, m] = k.split('|'); return s.plan.days[d][m].status === 'planned' && s.planner.cooked.find((c) => c.key === '2026-12-11|lunch').servings === 3; }, lk);
    await page.waitForSelector('#ck-regen');
    await page.evaluate(() => { document.getElementById('toast').textContent = ''; });
    await page.focus('#ck-regen');
    await page.click('#ck-regen');
    await page.waitForFunction(() => /^Refreshed plan: .*: leftovers from the fridge$/.test(document.getElementById('toast').textContent));
    assert.ok(/(Today’s|Tomorrow’s|Sat|Sun) (lunch|dinner)/.test(await page.textContent('#toast')), await page.textContent('#toast'));
    assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'ck-regen', 'focus stays on Refresh');
    assert.deepStrictEqual(t.errors, []);
  });

  await t.step('702: the Week page\'s " · from the fridge" line and Home\'s "From the fridge: just reheat" pass 320px/1.3x contrast', async () => {
    const st = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.cook.v1')));
    const lk = Object.keys(st.plan.days).sort().flatMap((d) => ['lunch', 'dinner'].filter((m) => st.plan.days[d][m] && st.plan.days[d][m].status === 'leftovers' && st.plan.days[d][m].from === '2026-12-11|lunch').map((m) => d + '|' + m))[0];
    assert.ok(lk, 'the refreshed plan has a leftovers meal from the fridge');
    await page.goto(base + '#cook/week');
    const wk = '[data-wk-slot="' + lk + '"] .row > .grow';
    await page.waitForSelector(wk);
    assert.ok(/· from the fridge/.test(await page.textContent(wk)), await page.textContent(wk));
    for (const [theme, ts] of [['light', 1], ['light', 1.3], ['dark', 1.3], ['night', 1.3]]) {
      await auditContainers(page, theme, ts, [wk], { home: true });
    }
    // Home at that meal's time: the card's leftovers line
    const [d, m] = lk.split('|');
    await page.clock.setSystemTime(new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), m === 'lunch' ? 11 : 17, 0));
    await page.goto(base + '#cook'); await page.goto(base + '#home');
    await page.waitForSelector('#ck-home-left');
    assert.ok(/From the fridge: just reheat/.test(await page.textContent('#ck-home-left')), await page.textContent('#ck-home-left'));
    for (const [theme, ts] of [['light', 1], ['light', 1.3], ['dark', 1.3], ['night', 1.3]]) {
      await auditContainers(page, theme, ts, ['#ck-home-left'], { home: true });
    }
    await page.clock.setSystemTime(new Date(2026, 11, 11, 12, 0));
    assert.deepStrictEqual(t.errors, []);
  });

  await t.step('853: Today Mama cooked on a made meal clears its stale planner.cooked entry', async () => {
    await page.goto(base + '#cook');
    await page.waitForSelector('[data-ck-reset="dinner"]', { timeout: 3000 });
    await page.click('[data-ck-reset="dinner"]');
    await page.waitForSelector('[data-ck-made="dinner"]', { timeout: 3000 });
    await page.click('[data-ck-made="dinner"]');
    await page.waitForSelector('[data-ck-left="dinner|2"]', { timeout: 3000 });
    await page.click('[data-ck-left="dinner|2"]');
    await page.waitForFunction(() => (JSON.parse(localStorage.getItem('wl.cook.v1')).planner.cooked || []).some((c) => c.key === '2026-12-11|dinner'));
    await page.click('[data-ck-mama="dinner"]');
    const afterTodayMama = await page.evaluate(() => (JSON.parse(localStorage.getItem('wl.cook.v1')).planner.cooked || []).map((c) => c.key));
    assert.ok(!afterTodayMama.includes('2026-12-11|dinner'), '2026-12-11|dinner removed from planner.cooked: ' + JSON.stringify(afterTodayMama));
    assert.deepStrictEqual(t.errors, []);
  });

  await t.close('cook cooked a11y + cleanup');
})().catch((e) => { console.error(e); process.exit(1); });

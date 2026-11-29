/* Task 506: every tappable row in a list (.list a, a.plain, .list button) on every part's screens is at least 44 px
   tall, at text size 1.0 and 1.3, with 40 days of real-looking data in every store (tests/lib/year.cjs) and every
   <details> opened. One sweep instead of a check per list, so a new list can't slip in with thin rows. */
'use strict';
const assert = require('assert');
const W = require('./lib/web.cjs');
const { simulate } = require('./lib/year.cjs');
const ROUTES = ['#home', '#coach', '#calm', '#calm/all', '#faith/today', '#faith/pray', '#faith/path', '#tagalog',
  '#tagalog/review', '#tagalog/words', '#workout', '#workout/history', '#todo', '#me', '#journal', '#faith/journal', '#cook',
  '#cook/week', '#cook/pantry', '#cook/log', '#settings'];
(async () => {
  const DAYS = 40;
  const stores = simulate(DAYS);
  const json = Object.fromEntries(Object.entries(stores).map(([k, v]) => [k, JSON.stringify(v)]));
  const t = await W.open({ time: new Date(2026, 10, 18 + DAYS - 1, 18, 0) });
  const { page, base } = t;
  await page.addInitScript((json) => {
    if (sessionStorage.getItem('seeded')) return;
    for (const [k, v] of Object.entries(json)) localStorage.setItem(k, v);
    sessionStorage.setItem('seeded', '1');
  }, json);
  await page.goto(base + '#home'); await page.waitForSelector('.home-card');
  for (const ts of [1, 1.3]) {
    await t.step('text size ' + ts + ': list rows on every screen are >= 44 px', async () => {
      await page.evaluate((ts) => localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: ts, since: '2026-11-18T12:00:00.000Z' })), ts);
      await page.goto(base + '#home'); await page.reload(); await page.waitForSelector('.home-card');
      const bad = [];
      let seen = 0;
      for (const r of ROUTES) {
        await page.goto(base + r); await page.waitForTimeout(250);
        await page.evaluate(() => document.querySelectorAll('#view details').forEach((d) => { d.open = true; }));
        await page.waitForTimeout(50);
        const rows = await page.$$eval('#view .list a, #view a.plain, #view .list button', (els) => els.filter((e) => e.offsetParent !== null).map((e) => {
          let p = e, where = '';
          for (let i = 0; i < 3 && p; i++) { where = (p.id ? '#' + p.id : p.tagName.toLowerCase() + (p.classList[0] ? '.' + p.classList[0] : '')) + ' ' + where; p = p.parentElement; }
          return { where: where.trim(), t: (e.textContent || '').trim().slice(0, 30), h: Math.round(e.getBoundingClientRect().height) };
        }));
        seen += rows.length;
        rows.filter((x) => x.h < 44).forEach((x) => bad.push(r + ' ' + x.where + ' "' + x.t + '" ' + x.h + ' px'));
      }
      assert.ok(seen > 500, 'the sweep looked at real lists (' + seen + ' rows)');
      assert.deepStrictEqual(bad.slice(0, 20), []);
    });
  }
  await t.step('551: journal rows at 320 px / text 1.3: Edit and Delete don\'t overlap; the open edit box\'s Save/Cancel are >= 44 px and fit', async () => {
    await page.setViewportSize({ width: 320, height: 640 });
    for (const r of ['#journal', '#faith/journal']) {
      await page.goto(base + r); await page.waitForSelector('#j-list .edit');
      const ov = await page.$$eval('#j-list li', (lis) => lis.slice(0, 15).map((li) => {
        const a = li.querySelector('.edit').getBoundingClientRect(), b = li.querySelector('.del').getBoundingClientRect();
        return a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5;
      }));
      assert.ok(ov.length && ov.every(Boolean), r + ' Edit/Delete overlap: ' + JSON.stringify(ov));
      await page.click('#j-list .edit');
      const bx = await page.$$eval('.wl-edit button, .wl-edit textarea', (els) => els.map((e) => { const q = e.getBoundingClientRect(); return { h: Math.round(q.height), r: Math.round(q.right) }; }));
      assert.ok(bx.every((x) => x.h >= 44 && x.r <= 320), r + ' ' + JSON.stringify(bx));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), r + ': the open edit box overflows');
    }
    await page.setViewportSize({ width: 412, height: 860 });
  });
  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('a11y of list rows');
})().catch((e) => { console.error(String(e && e.stack || e).slice(0, 3000)); process.exit(1); });

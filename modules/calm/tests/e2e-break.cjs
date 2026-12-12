/* 735: after days away Calm offers the next practice or sit as usual: Home's card, Home's today item and the Calm
   page say nothing about missed days, streaks or catching up (short practices and the meditation path alike). */
'use strict';
const assert = require('assert');
const Wb = require('../../../tests/lib/web.cjs');
(async () => {
  const t = await Wb.open({ time: new Date(2026, 11, 12, 19, 0) });
  const { page, base } = t;
  const GUILT = /missed|streak|catch up|behind|fell off|days? ago|inconsistent|you skipped/i;
  const seed = (aim) => page.evaluate((aim) => {
    const s = CalmCore.defaults(); s.settings.aim = aim;
    const id = aim === 'train' ? CalmCore.PATH[0] : 'slow';
    for (let d = 20; d <= 30; d++) s.sessions.push({ id, date: '2026-11-' + d, at: '2026-11-' + d + 'T22:00:00.000Z', mins: aim === 'train' ? 20 : 1 });
    localStorage.setItem('wl.calm.v1', JSON.stringify(s));
    return CalmCore.validate(JSON.parse(JSON.stringify(s))).sessions.length;
  }, aim);
  for (const aim of ['train', 'calm']) {
    await t.step(aim + ': 12 days since the last session, Home and Calm offer the next one plainly', async () => {
      await page.goto(base + '#home'); assert.strictEqual(await seed(aim), 11, 'sessions kept'); await page.reload();
      await page.waitForSelector('.home-card[data-module="calm"]');
      const card = await page.textContent('.home-card[data-module="calm"]');
      assert.ok(/Begin/.test(card), card);
      assert.ok(!GUILT.test(card), card);
      const li = await page.evaluate(() => { const x = [...document.querySelectorAll('#wl-today li')].find((e) => /Calm/.test(e.textContent)); return x ? x.textContent : ''; });
      assert.ok(li && !GUILT.test(li), li);
      await page.goto(base + '#calm');
      await page.waitForSelector('#view h1');
      const chrome = await page.evaluate(() => [...document.querySelectorAll('#view .meta, #view p, #view h1, #view h2, #view h3')].map((e) => e.textContent).join(' | '));
      assert.ok(!GUILT.test(chrome), chrome.slice(0, 600));
    });
  }
  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('calm after a break');
})().catch((e) => { console.error(e); process.exit(1); });

/* Parenting guides (task 858): a cloud run sends a guide nobody asked for (answers row, task coach-guide). It arrives
   through Drive sync even when it is over a week old, shows on Home's Parenting card as new (until read), under
   Parenting > Your guides, and at #coach/g/<id>; it can be removed. */
'use strict';
const assert = require('assert');
const W = require('../../../tests/lib/web.cjs');

const GUIDE = {
  id: 'test-guide', title: 'Test guide: cups and sleep', intro: 'A short guide for testing.',
  sections: [
    { heading: 'Ten books', items: [{ name: 'Book one', text: 'Short real moments count.' }, { name: 'Book two', text: 'Phone-free meals.' }] },
    { heading: 'Cup', intro: 'Nearly there.', items: ['Give bedtime milk in the straw cup before bath.'] }
  ]
};

(async () => {
  const t = await W.open({ time: new Date(2026, 11, 18, 10, 0) });
  const { page, base } = t;
  await t.step('a guide row (10 days old) comes in with Drive sync: kept, toast, new on Home', async () => {
    const at = new Date(2026, 11, 8, 10, 0).toISOString();
    const rows = JSON.stringify({ rows: [{ id: 'guide-test', task: 'coach-guide', raw: JSON.stringify({ task: 'coach-guide', answer: GUIDE }), at }] });
    await page.addInitScript((ans) => {
      window.FCAndroid = {
        pcStatus: () => '{"paired":false}',
        syncStatus: () => JSON.stringify({ configured: true, name: 'wellness-sync.json', lastSync: Date.now(), error: '', busy: false, answersConfigured: true, answersName: 'wellness-answers-doc', answersError: '' }),
        syncRead: (id) => Promise.resolve().then(() => window.FCSyncDone(id, true, '')),
        syncReadAnswers: (id) => Promise.resolve().then(() => window.FCSyncDone(id, true, ans)),
        syncWrite: (id) => Promise.resolve().then(() => window.FCSyncDone(id, true, ''))
      };
    }, rows);
    await page.goto(base + '#home');
    await page.evaluate(() => localStorage.setItem('wl.coach.v1', JSON.stringify({ child: { name: 'Mila', birth: '2025-11-24' }, history: [], current: null, pending: null, teach: {}, autoTried: '2026-12-18' })));
    await page.reload();
    await page.clock.runFor(5000);
    await page.waitForFunction(() => (JSON.parse(localStorage.getItem('wl.coach.v1')).guides || []).length === 1);
    const s = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.coach.v1')));
    assert.strictEqual(s.guides[0].id, 'test-guide');
    await page.goto(base + '#home'); await page.reload(); await page.clock.runFor(2000);
    const line = page.locator('.home-card[data-module="coach"] #co-guide-line');
    assert.strictEqual(await line.count(), 1, 'new guide line on the Parenting card');
    assert.ok((await line.textContent()).includes('Test guide: cups and sleep'));
  });
  await t.step('Read it opens the guide: headings, named items, read mark; Home line gone; listed on #coach', async () => {
    await page.click('#co-guide-line a');
    await page.waitForSelector('#co-guide');
    const text = await page.textContent('#co-guide');
    assert.ok(text.includes('Ten books') && text.includes('Book one:') && text.includes('Phone-free meals.') && text.includes('Give bedtime milk'));
    assert.strictEqual(await page.locator('#co-guide ol li').count(), 2, 'named items numbered');
    assert.strictEqual(await page.locator('#co-guide ul li').count(), 1);
    assert.strictEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('wl.coach.v1')).guides[0].read), true);
    await page.goto(base + '#home');
    assert.strictEqual(await page.locator('#co-guide-line').count(), 0, 'read: no line');
    await page.goto(base + '#coach');
    await page.waitForSelector('#co-guides');
    assert.strictEqual(await page.locator('#co-guides li').count(), 1);
    assert.ok(!(await page.textContent('#co-guides')).includes('new'), 'read: no new mark');
  });
  await t.step('narrow + no overflow', async () => {
    await t.noOverflow(['#home', '#coach', '#coach/g/test-guide']);
  });
  await t.step('865: "Not for me?" on a guide: his reason and note go with the next Parenting request; the link goes', async () => {
    await page.goto(base + '#coach/g/test-guide');
    await page.click('#co-guide-fit [data-me-fit]');
    await page.waitForSelector('#me-sheet');
    await page.click('#me-sheet [data-r="I know this already"]');
    await page.fill('#me-note', 'we already do the cup at bedtime');
    await page.click('#me-send');
    await page.waitForFunction(() => !document.getElementById('me-sheet'));
    const f = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.me.v1')).feedback.filter((x) => x.about === 'cguide:test-guide')[0]);
    assert.ok(f && f.kind === 'notfit' && f.part === 'coach' && f.a.reasons[0] === 'I know this already', JSON.stringify(f));
    await page.reload(); await page.waitForSelector('#co-guide');
    assert.strictEqual(await page.locator('#co-guide-fit [data-me-fit]').count(), 0, 'marked: no second "Not for me?"');
    const notes = await page.evaluate(() => CoachCore.tipNotes(JSON.parse(localStorage.getItem('wl.coach.v1')), JSON.parse(localStorage.getItem('wl.me.v1'))));
    assert.deepStrictEqual(notes.filter((n) => /^Guide he was sent/.test(n.tip)), [{ tip: 'Guide he was sent: Test guide: cups and sleep', notForMe: true, reasons: ['I know this already'], note: 'we already do the cup at bedtime' }]);
    // Settings lists it by its title (a mistaken tap can be undone there)
    await page.goto(base + '#settings');
    assert.ok((await page.textContent('#view')).includes('Test guide: cups and sleep'));
  });
  await t.step('Remove this guide: gone from the list and the store', async () => {
    page.once('dialog', (d) => d.accept());
    await page.goto(base + '#coach/g/test-guide');
    await page.click('#co-guide-del');
    await page.waitForFunction(() => location.hash === '#coach');
    assert.strictEqual(await page.locator('#co-guides').count(), 0);
    assert.strictEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('wl.coach.v1')).guides), undefined);
    await page.goto(base + '#coach/g/test-guide');
    assert.ok((await page.textContent('#view')).includes('isn’t on this phone'));
    assert.deepStrictEqual(t.errors, []);
  });
  await t.close('coach guide browser');
})().catch((e) => { console.error(e); process.exit(1); });

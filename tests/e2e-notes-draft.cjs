/* Note for autopilot (task 334): text typed but not saved comes back the next time the sheet opens (after ✕, Escape,
   or the app being closed mid-typing), with its tag and a "Clear it"; saving it clears the draft. */
'use strict';
const assert = require('assert');
const W = require('./lib/web.cjs');

(async () => {
  const t = await W.open({ time: new Date(2026, 10, 27, 10, 0) });
  const { page, base } = t;
  const openSheet = async () => { await page.click('#wl-bar-note'); await page.waitForSelector('#wl-note-in'); };
  await t.step('typed, then closed with ✕: the text and tag come back', async () => {
    await page.goto(base + '#home'); await page.waitForSelector('#wl-bar-note');
    await openSheet();
    await page.click('[data-ntag="Bug"]');
    await page.fill('#wl-note-in', 'The timer skipped a minute');
    await page.click('#wl-note-x');
    await openSheet();
    assert.strictEqual(await page.inputValue('#wl-note-in'), 'The timer skipped a minute');
    assert.strictEqual(await page.getAttribute('[data-ntag="Bug"]', 'aria-pressed'), 'true');
    assert.ok(await page.isVisible('#wl-note-draft'));
  });
  await t.step('the app closed mid-typing (reload): still there', async () => {
    await page.fill('#wl-note-in', 'The timer skipped a minute in the quiet sit');
    await page.reload(); await page.waitForSelector('#wl-bar-note');
    await openSheet();
    assert.strictEqual(await page.inputValue('#wl-note-in'), 'The timer skipped a minute in the quiet sit');
  });
  await t.step('the draft stays on this phone: not in a backup (or the Drive sync file, built the same way)', async () => {
    const b = await page.evaluate(() => WL.backupText());
    assert.ok(!b.includes('wl.notes.draft') && !b.includes('timer skipped a minute in the quiet sit'), 'draft not in the backup');
  });
  await t.step('Clear it empties the box and the draft', async () => {
    await page.click('#wl-note-clear');
    assert.strictEqual(await page.inputValue('#wl-note-in'), '');
    await page.keyboard.press('Escape');
    await openSheet();
    assert.strictEqual(await page.inputValue('#wl-note-in'), '');
    assert.strictEqual(await page.locator('#wl-note-draft').count(), 0);
  });
  await t.step('saved: the draft is gone', async () => {
    await page.fill('#wl-note-in', 'A new idea');
    await page.click('#wl-note-save');
    await openSheet();
    assert.strictEqual(await page.inputValue('#wl-note-in'), '');
    const notes = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.notes.v1')).notes.map((n) => n.text));
    assert.deepStrictEqual(notes, ['A new idea']);
    await page.keyboard.press('Escape');
  });
  await t.step('510: a long note (emoji, line breaks) saves whole up to 4,000 characters; the box says so near the end', async () => {
    await openSheet();
    const para = 'During the 20-minute sit 🧘 the fan sound was fine.\nThen the bell came early, I think.\n';
    const long = para.repeat(Math.ceil(3700 / para.length)).slice(0, 3700);
    await page.fill('#wl-note-in', long);
    assert.ok(/^\d+ characters left$/.test(await page.textContent('#wl-note-left')), await page.textContent('#wl-note-left'));
    await page.click('#wl-note-save');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.notes.v1')).notes[0].text);
    assert.strictEqual(saved, long.trim(), 'saved whole (it was cut at 1,200 characters)');
    const inBackup = await page.evaluate(() => JSON.parse(JSON.parse(WL.backupText()).stores['wl.notes.v1']).notes[0].text);
    assert.strictEqual(inBackup, long.trim(), 'whole in the backup / sync file');
    await openSheet();
    await page.fill('#wl-note-in', 'y'.repeat(5000));
    assert.strictEqual((await page.inputValue('#wl-note-in')).length, 4000, 'the box stops at 4,000');
    assert.ok(/most one note holds/.test(await page.textContent('#wl-note-left')));
    await page.fill('#wl-note-in', 'short');
    assert.strictEqual(await page.textContent('#wl-note-left'), '', 'no counter for a short note');
    await page.fill('#wl-note-in', '');
    await page.keyboard.press('Escape');
  });
  await t.step('525: in the saved list a long note shows its start and "more"; more shows it all, less folds it', async () => {
    await openSheet();
    await page.click('#wl-note-list summary');
    const li = page.locator('#wl-note-list li').first();
    assert.ok(await li.locator('.wl-note-more').count() === 1, 'the 3,700-character note has more');
    assert.ok((await li.locator('.wl-note-short').textContent()).length <= 302, 'short part');
    assert.ok(await li.locator('.wl-note-full').isHidden());
    await li.locator('.wl-note-more').click();
    assert.ok(await li.locator('.wl-note-full').isVisible());
    assert.strictEqual(await li.locator('.wl-note-more').getAttribute('aria-expanded'), 'true');
    assert.strictEqual((await li.locator('.wl-note-more').textContent()), 'less');
    await li.locator('.wl-note-more').click();
    assert.ok(await li.locator('.wl-note-full').isHidden());
    const short = page.locator('#wl-note-list li').nth(1);
    assert.strictEqual(await short.locator('.wl-note-more').count(), 0, 'a short note has no more');
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.wl-note-more')].every((b) => b.getBoundingClientRect().height >= 44)), '44 px');
    await page.keyboard.press('Escape');
  });
  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('note drafts');
})().catch((e) => { console.error(e); process.exit(1); });

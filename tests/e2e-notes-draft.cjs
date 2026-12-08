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
    // Closing and reopening with a long draft, then clicking Clear it, clears the character-left notice too
    await page.click('#wl-note-x');
    await openSheet();
    assert.ok(/most one note holds/.test(await page.textContent('#wl-note-left')));
    await page.click('#wl-note-clear');
    assert.strictEqual(await page.textContent('#wl-note-left'), '', 'Clear it clears the character counter');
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
  await t.step('531: saved list shows newest 30 then "Show older (N)" (100 a tap, focus on first new row, >= 44 px, gone when all shown)', async () => {
    await page.evaluate(() => {
      const notes = [];
      for (let i = 0; i < 155; i++) {
        notes.push({
          id: 'n' + i,
          at: new Date(Date.UTC(2026, 10, 27, 10, 0) - i * 60000).toISOString(),
          where: '#home',
          tag: 'Idea',
          read: new Date(Date.UTC(2026, 10, 27, 12, 0)).toISOString(),
          text: i === 35 ? ('Older long note #' + i + ' ' + 'word '.repeat(85)) : ('Saved note #' + i)
        });
      }
      localStorage.setItem('wl.notes.v1', JSON.stringify({ notes }));
      WL.notes.reload();
    });
    await openSheet();
    await page.click('#wl-note-list summary');
    assert.strictEqual(await page.locator('#wl-note-ul > li').count(), 30, 'starts with newest 30');
    assert.strictEqual(await page.textContent('#wl-note-older'), 'Show older (125)');
    const olderH = await page.$eval('#wl-note-older', (b) => Math.round(b.getBoundingClientRect().height));
    assert.ok(olderH >= 44, 'Show older height >= 44 px: ' + olderH);

    // First tap (via Enter): loads 100 more -> 130 total, focuses row index 30
    await page.focus('#wl-note-older');
    await page.keyboard.press('Enter');
    assert.strictEqual(await page.locator('#wl-note-ul > li').count(), 130, '100 more loaded');
    assert.strictEqual(await page.textContent('#wl-note-older'), 'Show older (25)');
    const focused1 = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('#wl-note-ul > li')];
      return { idx: rows.indexOf(document.activeElement), text: document.activeElement.textContent };
    });
    assert.strictEqual(focused1.idx, 30, 'focus moved to first newly added row');
    assert.ok(focused1.text.includes('Saved note #30'), focused1.text);

    // "more" works on newly appended long older notes too (index 35)
    const olderLong = page.locator('#wl-note-ul > li').nth(35);
    await olderLong.locator('.wl-note-more').click();
    assert.ok(await olderLong.locator('.wl-note-full').isVisible(), 'more works on appended older note');

    // Second tap: loads remaining 25 -> 155 total, focuses row index 130, button removed
    await page.click('#wl-note-older');
    assert.strictEqual(await page.locator('#wl-note-ul > li').count(), 155, 'all 155 loaded');
    assert.strictEqual(await page.$('#wl-note-older'), null, 'button gone once all shown');
    const focused2 = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('#wl-note-ul > li')];
      return { idx: rows.indexOf(document.activeElement), text: document.activeElement.textContent };
    });
    assert.strictEqual(focused2.idx, 130, 'focus moved to first row of second batch');
    assert.ok(focused2.text.includes('Saved note #130'), focused2.text);

    // Deleting an older note keeps the expanded list open instead of snapping back to 30
    await page.locator('#wl-note-ul > li').nth(40).locator('.wl-note-del').click();
    assert.strictEqual(await page.locator('#wl-note-ul > li').count(), 154, 'kept expanded count after delete');
    await page.keyboard.press('Escape');
  });
  await t.step('547 + 541: Edit a saved note in the sheet (unread again, reply kept); Delete puts focus on the next note\'s Delete', async () => {
    await page.evaluate(() => {
      const st = { notes: [0, 1, 2, 3].map((i) => ({ id: 'e' + i, at: new Date(2026, 10, 26, 9, i).toISOString(), where: '#home', tag: 'Idea', text: 'note ' + i,
        read: new Date(2026, 10, 26, 12).toISOString(), reply: i === 1 ? 'Done in the app.' : undefined })) };
      localStorage.setItem('wl.notes.v1', JSON.stringify(st));
    });
    await page.reload(); await page.waitForSelector('#wl-bar-note');
    await openSheet();
    await page.click('#wl-note-list summary');
    await page.click('.wl-note-edit[data-id="e1"]');
    assert.strictEqual(await page.inputValue('.wl-edit-ta'), 'note 1');
    await page.press('.wl-edit-ta', 'Escape');
    assert.ok(await page.isVisible('#wl-note-in'), 'Escape in the edit box cancels the edit, not the sheet');
    assert.strictEqual(await page.$('.wl-edit'), null);
    // 558: Escape while focused on Save/Cancel inside .wl-edit also cancels only the edit, not the Notes sheet
    await page.click('.wl-note-edit[data-id="e1"]');
    await page.focus('.wl-edit-save');
    await page.keyboard.press('Escape');
    assert.ok(await page.isVisible('#wl-note-in'), 'Escape on Save cancels only the edit, not the sheet');
    assert.strictEqual(await page.$('.wl-edit'), null);
    assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.id), 'e1', 'focus restored to Edit button');
    await page.click('.wl-note-edit[data-id="e1"]');
    await page.fill('.wl-edit-ta', 'note 1, said better');
    await page.click('.wl-edit-save');
    await page.waitForFunction(() => !document.querySelector('.wl-edit'));
    const st = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.notes.v1')).notes.filter((x) => x.id === 'e1')[0]);
    assert.strictEqual(st.text, 'note 1, said better'); assert.ok(!st.read, 'unread again'); assert.strictEqual(st.reply, 'Done in the app.');
    const li = await page.textContent('#wl-note-ul > li:nth-child(2)');
    assert.ok(/edited/.test(li) && /Waiting for the next autopilot run/.test(li) && /said better/.test(li), li);
    assert.ok(await page.isVisible('#wl-note-list'), 'list still open');
    assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.id), 'e1', 'focus back on its Edit');
    // 541: delete the 2nd note (read, so one tap): focus on the note that took its place
    await page.focus('.wl-note-del[data-id="e2"]');
    await page.keyboard.press('Enter');
    assert.strictEqual(await page.evaluate(() => document.activeElement.className + ' ' + document.activeElement.dataset.id), 'link wl-note-del e3');
    await page.focus('.wl-note-del[data-id="e3"]');
    await page.keyboard.press('Enter');
    assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.id), 'e1', 'the last one: the one before');
    await page.keyboard.press('Escape');
  });
  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('note drafts');
})().catch((e) => { console.error(e); process.exit(1); });

/* 546: old journal entries can be edited where they are (Journal and Faith > Journal): Edit turns the text into a box
   with Save / Cancel, Escape cancels, empty text is refused, the entry keeps its day and place and shows "edited",
   a search filter stays on, and the change survives a reload. */
'use strict';
const assert = require('assert');
const path = require('path');
const W = require(path.join(__dirname, '..', '..', '..', 'tests', 'lib', 'web.cjs'));

(async () => {
  const t = await W.open({ time: new Date(2026, 10, 28, 20, 0) });
  const { page, base } = t;
  const at = (d, h) => new Date(2026, 10, d, h, 0).toISOString();
  const fc = {
    done: { 1: '2026-11-19' }, settings: {}, sessions: [],
    prayers: [
      { id: 'p1', at: at(20, 9), text: 'Mom\'s health', answered: null, note: '' },
      { id: 'p2', at: at(19, 9), text: 'a new job', answered: at(26, 9), note: 'it came' }
    ],
    journal: [
      { id: 'e1', at: at(27, 21), day: null, kind: 'journal', text: 'tired but ok' },
      { id: 'e2', at: at(25, 20), day: null, kind: 'awe', text: 'her laugh at the snow' },
      { id: 'e3', at: at(22, 22), day: 3, kind: 'journal', text: 'day three thoughts', dayAnswer: true },
      { id: 'e4', at: at(21, 9), day: null, kind: 'gratitude', text: 'coffee' },
      { id: 'e5', at: at(20, 9), day: null, kind: 'journal', text: 'snow again' },
      { id: 'e6', at: at(19, 9), day: null, kind: 'journal', text: 'first note' }
    ]
  };
  const wis = { zoomouts: [], decisions: [], principles: [{ id: 'w1', at: at(22, 9), date: '2026-11-22', text: 'Slow down at bedtime', context: 'after a rushed night', tag: 'Family' }] };
  await page.addInitScript(([fc, wis]) => {
    if (sessionStorage.getItem('seeded')) return;
    localStorage.setItem('fc.v1', JSON.stringify(fc));
    localStorage.setItem('wl.wisdom.v1', JSON.stringify(wis));
    sessionStorage.setItem('seeded', '1');
  }, [fc, wis]);
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('fc.v1')).journal);

  await t.step('#journal: Edit opens a box with the text; Save changes it, keeps its place, marks it edited', async () => {
    await page.goto(base + '#journal'); await page.waitForSelector('#j-list .edit');
    await page.click('#j-list .edit[data-id="e2"]');
    const ta = '#j-list li:nth-child(2) .wl-edit-ta';
    await page.waitForSelector(ta);
    assert.strictEqual(await page.inputValue(ta), 'her laugh at the snow');
    assert.strictEqual(await page.evaluate(() => document.activeElement.className), 'wl-edit-ta', 'focus in the box');
    await page.fill(ta, 'her laugh at the first snow');
    await page.click('#j-list li:nth-child(2) .wl-edit-save');
    await page.waitForFunction(() => !document.querySelector('.wl-edit'));
    const j = await stored();
    assert.deepStrictEqual(j.map((e) => e.id), ['e1', 'e2', 'e3', 'e4', 'e5', 'e6'], 'same order');
    assert.strictEqual(j[1].text, 'her laugh at the first snow'); assert.strictEqual(j[1].kind, 'awe'); assert.strictEqual(j[1].at, fc.journal[1].at);
    assert.ok(j[1].edited, 'edited time');
    const li = await page.textContent('#j-list li:nth-child(2)');
    assert.ok(li.includes('her laugh at the first snow') && li.includes('edited'), li);
    assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.id + ' ' + document.activeElement.className), 'e2 link edit', 'focus back on its Edit');
  });
  await t.step('Cancel and Escape leave it unchanged; empty text is refused with a plain line', async () => {
    await page.click('#j-list .edit[data-id="e1"]');
    await page.fill('.wl-edit-ta', 'something else');
    await page.click('.wl-edit-cancel');
    assert.strictEqual(await page.$('.wl-edit'), null);
    assert.ok((await page.textContent('#j-list li:nth-child(1)')).includes('tired but ok'));
    assert.ok(await page.isVisible('#j-list .edit[data-id="e1"]'), 'buttons back');
    await page.click('#j-list .edit[data-id="e1"]');
    await page.fill('.wl-edit-ta', 'nope');
    await page.press('.wl-edit-ta', 'Escape');
    assert.strictEqual(await page.$('.wl-edit'), null);
    await page.click('#j-list .edit[data-id="e1"]');
    await page.fill('.wl-edit-ta', '   ');
    await page.click('.wl-edit-save');
    assert.match(await page.textContent('.wl-edit-msg'), /Write something, or use Delete/);
    assert.strictEqual((await stored())[0].text, 'tired but ok');
    await page.click('.wl-edit-cancel');
  });
  await t.step('552: Edit on a second row closes the first box (one at a time)', async () => {
    await page.click('#j-list .edit[data-id="e1"]');
    await page.fill('.wl-edit-ta', 'not kept');
    await page.click('#j-list .edit[data-id="e4"]');
    assert.strictEqual(await page.$$eval('.wl-edit', (b) => b.length), 1);
    assert.strictEqual(await page.inputValue('.wl-edit-ta'), 'coffee');
    assert.ok(await page.isVisible('#j-list .edit[data-id="e1"]'), 'first row back to normal');
    assert.strictEqual(await page.evaluate(() => document.activeElement.className), 'wl-edit-ta');
    await page.click('.wl-edit-cancel');
    assert.strictEqual((await stored())[0].text, 'tired but ok');
  });
  await t.step('with a search on, the filter stays after saving; a Faith day answer edited here shows on its day', async () => {
    await page.fill('#j-search', 'snow');
    assert.match(await page.textContent('#j-found'), /2 found/);
    await page.click('#j-list .edit[data-id="e5"]');
    await page.fill('.wl-edit-ta', 'snow again, deeper');
    await page.click('.wl-edit-save');
    assert.strictEqual(await page.inputValue('#j-search'), 'snow');
    assert.match(await page.textContent('#j-found'), /2 found/);
    assert.strictEqual(await page.isVisible('#j-list .edit[data-id="e1"]'), false, 'still filtered');
    await page.fill('#j-search', '');
    await page.dispatchEvent('#j-search', 'input');
    await page.click('#j-list .edit[data-id="e3"]');
    await page.fill('.wl-edit-ta', 'day three, written again');
    await page.click('.wl-edit-save');
    await page.reload();
    await page.goto(base + '#journal'); await page.waitForSelector('#j-list');
    assert.ok((await page.textContent('#j-list')).includes('day three, written again'), 'kept after reopening');
    assert.strictEqual(await page.evaluate(() => window.FC.state().journal.filter((e) => e.id === 'e3')[0].text), 'day three, written again');
  });
  await t.step('#faith/journal: the same Edit there', async () => {
    await page.goto(base + '#faith/journal'); await page.waitForSelector('#j-list .edit');
    await page.click('#j-list .edit[data-id="e4"]');
    await page.fill('.wl-edit-ta', 'coffee, and a quiet morning');
    await page.click('.wl-edit-save');
    await page.waitForFunction(() => !document.querySelector('.wl-edit'));
    assert.strictEqual((await stored()).filter((e) => e.id === 'e4')[0].text, 'coffee, and a quiet morning');
    assert.ok((await page.textContent('#j-list')).includes('coffee, and a quiet morning'));
    assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.id), 'e4');
  });
  await t.step('548: Prayer list: Edit changes the words, keeps answered state and note; the row buttons step aside meanwhile', async () => {
    await page.goto(base + '#faith/prayers'); await page.waitForSelector('.pedit');
    await page.click('.pedit[data-id="p1"]');
    assert.strictEqual(await page.inputValue('.wl-edit-ta'), 'Mom\'s health');
    assert.strictEqual(await page.isVisible('.answered[data-id="p1"]'), false, 'row buttons hidden while editing');
    await page.fill('.wl-edit-ta', 'Mom\'s health and her surgery');
    await page.click('.wl-edit-save');
    await page.waitForFunction(() => !document.querySelector('.wl-edit'));
    const ps = await page.evaluate(() => JSON.parse(localStorage.getItem('fc.v1')).prayers);
    assert.strictEqual(ps[0].text, 'Mom\'s health and her surgery'); assert.strictEqual(ps[0].answered, null);
    assert.strictEqual(ps[1].note, 'it came', 'the answered one untouched');
    assert.ok((await page.textContent('#p-open-card')).includes('her surgery'));
    assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.id), 'p1');
  });
  await t.step('550: Journal > Wisdom > Principles: Edit changes the words, keeps the tag and context', async () => {
    await page.goto(base + '#journal/wisdom/principles'); await page.waitForSelector('.w-pedit');
    await page.click('.w-pedit[data-id="w1"]');
    assert.strictEqual(await page.inputValue('.wl-edit-ta'), 'Slow down at bedtime');
    await page.fill('.wl-edit-ta', 'Slow down at bedtime, even when late');
    await page.click('.wl-edit-save');
    await page.waitForFunction(() => !document.querySelector('.wl-edit'));
    const p = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.wisdom.v1')).principles[0]);
    assert.strictEqual(p.text, 'Slow down at bedtime, even when late'); assert.strictEqual(p.tag, 'Family'); assert.strictEqual(p.context, 'after a rushed night');
    assert.ok((await page.textContent('#w-p-list')).includes('even when late'));
    assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.id), 'w1');
  });
  await t.step('no errors, nothing overflows (320 px, editing open)', async () => {
    await page.goto(base + '#journal'); await page.waitForSelector('#j-list .edit');
    await t.noOverflow(['#journal', '#faith/journal']);
    await page.setViewportSize({ width: 320, height: 640 });
    for (const r of ['#journal', '#faith/journal']) {
      await page.goto(base + r); await page.waitForSelector('#j-list .edit');
      await page.click('#j-list .edit[data-id="e1"]');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), r + ': overflows with the edit box open');
    }
    assert.deepStrictEqual(t.errors, []);
  });
  await t.close('journal edit browser');
})().catch((e) => { console.error(e); process.exit(1); });

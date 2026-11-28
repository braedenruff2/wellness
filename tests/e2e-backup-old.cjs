/* A backup saved by an older version of the app (before newer settings and fields existed: no walking dark screen,
   no Calm aim or sit settings, no undone rest days, no "missed again" counts, no Settings store at all) restores
   without any part being called unreadable, and the app then works with it. */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const W = require('./lib/web.cjs');
const { simulate } = require('./lib/year.cjs');
(async () => {
  const st = simulate(10);
  const tg = st['wl.tagalog.v1']; delete tg.settings.walkDark; delete tg.reviews; delete tg.packHash;
  Object.values(tg.cards).forEach((c) => { delete c.againMiss; delete c.last; });
  tg.answers.forEach((a) => { delete a.hint; delete a.given; });
  const wk = st['wl.workout.v1']; delete wk.restRemoved; delete wk.sore; delete wk.rest; delete wk.target; delete wk.twoAsked;
  wk.sessions.forEach((s) => { delete s.removed; });
  const ca = st['wl.calm.v1']; ca.settings = { voice: true, rate: 0.9, minutes: 5 };
  ca.sessions.forEach((s) => { delete s.focus; delete s.hind; delete s.quiet; });
  const me = st['wl.me.v1']; delete me.plan; delete me.planTried; delete me.skipped;
  // before 26 Nov there was no Cooking and no "Note for autopilot"
  delete st['wl.cook.v1']; delete st['wl.notes.v1'];
  const stores = Object.fromEntries(Object.entries(st).map(([k, v]) => [k, JSON.stringify(v)]));
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wl-old-')), 'wellness-backup-2026-11-20.json');
  fs.writeFileSync(file, JSON.stringify({ app: 'wellness', exported: '2026-11-20T10:00:00.000Z', stores }, null, 1));
  const t = await W.open({ time: new Date(2026, 10, 28, 18, 0) });
  const { page, base } = t;
  await page.addInitScript(() => {
    window.__confirms = [];
    window.__confirmReply = true;
    window.confirm = (m) => { window.__confirms.push(String(m)); return window.__confirmReply; };
  });
  await t.step('486: restoring an older backup asks first with the backup date; Cancel keeps newer data on the phone', async () => {
    await page.goto(base + '#settings'); await page.waitForSelector('#wl-import');
    // the phone already has Cooking logs and a note from 27 Nov (newer than the 20 Nov backup)
    await page.evaluate(() => {
      localStorage.setItem('wl.cook.v1', JSON.stringify({ pantry: [], plan: null, bought: {}, logs: [{ id: 'lm1', at: '2026-11-27T12:00:00.000Z', date: '2026-11-27', who: 'me', meal: 'lunch', text: 'rice and egg', portion: 'Regular', tags: [] }], aiRecipes: {}, lastPhoto: null }));
      localStorage.setItem('wl.notes.v1', JSON.stringify({ notes: [{ id: 'n1', at: '2026-11-27T12:00:00.000Z', where: '#home', tag: 'Idea', text: 'keep this' }] }));
      localStorage.setItem('wl.me.v1', JSON.stringify({ feedback: [], checkins: { '2026-11-27': { mood: 'Good', at: '2026-11-27T14:00:00.000Z' } }, plan: null, skipped: {} }));
      window.__confirms = []; window.__confirmReply = false; // Cancel first
    });
    await page.reload(); await page.waitForSelector('#wl-import');
    await page.evaluate(() => { window.__confirms = []; window.__confirmReply = false; });
    await page.setInputFiles('#wl-import', file);
    await page.waitForFunction(() => window.__confirms.length === 1);
    const msg = await page.evaluate(() => window.__confirms[0]);
    assert.ok(/^This backup is from .+days after it on this phone will be replaced/.test(msg), 'older-backup warning shown: ' + msg);
    assert.strictEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('wl.me.v1')).checkins['2026-11-27'].mood), 'Good', 'Cancel left phone data untouched');
    assert.strictEqual(await page.evaluate(() => localStorage.getItem('wl.tagalog.v1')), null, 'Cancel did not restore backup');
  });
  await t.step('an older backup restores with nothing called unreadable when confirmed', async () => {
    await page.evaluate(() => { window.__confirms = []; window.__confirmReply = true; });
    await page.setInputFiles('#wl-import', file);
    await page.waitForFunction(() => /Backup restored/.test(document.body.textContent), null, { timeout: 10000 });
    assert.ok(!/except/.test(await page.textContent('body')), await page.textContent('body'));
    for (const k of Object.keys(stores)) assert.ok(await page.evaluate((k) => !!localStorage.getItem(k), k), 'restored: ' + k);
    const t2 = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.tagalog.v1')));
    assert.strictEqual(Object.keys(t2.cards).length, Object.keys(tg.cards).length, 'every Tagalog word kept');
    assert.strictEqual(t2.settings.walkDark, true, 'a newer setting gets its default');
    const ck = await page.evaluate(() => JSON.parse(localStorage.getItem('wl.cook.v1')));
    assert.deepStrictEqual(ck.logs.map((x) => x.text), ['rice and egg'], 'Cooking kept (not in that backup)');
    assert.deepStrictEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('wl.notes.v1')).notes.map((x) => x.text)), ['keep this']);
    // A newer/same-day backup gets the normal confirm prompt (not the older-backup warning)
    const freshFile = path.join(path.dirname(file), 'wellness-backup-2026-11-28.json');
    fs.writeFileSync(freshFile, JSON.stringify({ app: 'wellness', exported: '2026-11-28T17:00:00.000Z', stores: { 'wl.shell.v1': JSON.stringify({ theme: 'light', textSize: 1 }) } }, null, 1));
    await page.evaluate(() => { window.__confirms = []; window.__confirmReply = false; });
    await page.setInputFiles('#wl-import', freshFile);
    await page.waitForFunction(() => window.__confirms.length === 1);
    const msg2 = await page.evaluate(() => window.__confirms[0]);
    assert.ok(!/days after it on this phone will be replaced/.test(msg2), 'same-day backup uses normal prompt: ' + msg2);
  });
  await t.step('the app works with it: Home and each part open without errors', async () => {
    for (const h of ['#home', '#calm', '#workout', '#tagalog', '#tagalog/words', '#faith', '#todo', '#coach', '#me', '#cook', '#cook/week', '#cook/log', '#cook/pantry', '#journal']) {
      await page.goto(base + h); await page.waitForTimeout(80);
      assert.ok((await page.textContent('#view')).trim().length > 20, 'drawn: ' + h);
    }
    assert.deepStrictEqual(t.errors, []);
  });
  await t.close('older backup');

  // Task 501: restore warning edge cases across Halifax (UTC-4) & Manila (UTC+8) timezones and missing `exported`
  const dir501 = fs.mkdtempSync(path.join(os.tmpdir(), 'wl-501-'));
  const writeBk = (name, obj) => { const p = path.join(dir501, name); fs.writeFileSync(p, JSON.stringify(obj, null, 1)); return p; };
  const sampleStores = { 'wl.shell.v1': JSON.stringify({ theme: 'light', textSize: 1 }) };
  // 2026-11-26T02:00:00Z = Nov 25 22:00 in Halifax (older than Nov 26), Nov 26 10:00 in Manila (same day as Nov 26)
  const crossUtcFile = writeBk('cross-utc.json', { app: 'wellness', exported: '2026-11-26T02:00:00.000Z', stores: sampleStores });
  // 2026-11-24T22:00:00Z = Nov 24 18:00 in Halifax, Nov 25 06:00 in Manila
  const olderCrossFile = writeBk('older-cross.json', { app: 'wellness', exported: '2026-11-24T22:00:00.000Z', stores: sampleStores });
  const noExportedFile = writeBk('no-exported.json', { app: 'wellness', stores: sampleStores });
  const sameDayHalifaxFile = writeBk('same-halifax.json', { app: 'wellness', exported: '2026-11-26T14:00:00.000Z', stores: sampleStores });

  async function checkTz(timezoneId, checks) {
    const tzT = await W.open({ time: new Date('2026-11-28T16:00:00.000Z'), timezoneId });
    const { page: p, base: b } = tzT;
    await p.addInitScript(() => {
      window.__confirms = [];
      window.confirm = (m) => { window.__confirms.push(String(m)); return false; };
    });
    await tzT.step('501 (' + timezoneId + '): local-date warning, same-local-day normal prompt, and missing exported normal prompt', async () => {
      await p.goto(b + '#settings'); await p.waitForSelector('#wl-import');
      await p.evaluate(() => {
        localStorage.setItem('wl.me.v1', JSON.stringify({ feedback: [], checkins: { '2026-11-26': { mood: 'Good', at: '2026-11-26T12:00:00.000Z' } }, plan: null, skipped: {} }));
        if (window.WL && WL.modules.me) WL.modules.me.reload();
      });
      async function promptFor(f) {
        const before = await p.evaluate(() => window.__confirms.length);
        await p.setInputFiles('#wl-import', f);
        await p.waitForFunction((n) => window.__confirms.length > n, before);
        return p.evaluate(() => window.__confirms[window.__confirms.length - 1]);
      }
      await checks(p, promptFor);
      assert.deepStrictEqual(tzT.errors, []);
    });
    await tzT.close('501 ' + timezoneId);
  }

  await checkTz('America/Halifax', async (p, promptFor) => {
    const expCross = await p.evaluate(() => new Date('2026-11-26T02:00:00.000Z').toLocaleDateString());
    const expOlder = await p.evaluate(() => new Date('2026-11-24T22:00:00.000Z').toLocaleDateString());
    assert.ok(/\b25\b/.test(expCross), 'Halifax local date for 2026-11-26T02:00Z is day 25: ' + expCross);
    assert.ok(/\b24\b/.test(expOlder), 'Halifax local date for 2026-11-24T22:00Z is day 24: ' + expOlder);

    const mCross = await promptFor(crossUtcFile);
    assert.ok(mCross.includes('This backup is from ' + expCross + '; days after it on this phone will be replaced.'), 'Halifax warns with local Nov 25: ' + mCross);

    const mOlder = await promptFor(olderCrossFile);
    assert.ok(mOlder.includes('This backup is from ' + expOlder + '; days after it on this phone will be replaced.'), 'Halifax warns with local Nov 24: ' + mOlder);

    const mSame = await promptFor(sameDayHalifaxFile);
    assert.strictEqual(mSame, 'Replace what is on this phone with the backup from that file?', 'same local day gets normal prompt');

    const mNone = await promptFor(noExportedFile);
    assert.strictEqual(mNone, 'Replace what is on this phone with the backup from that file?', 'no exported field gets normal prompt');
  });

  await checkTz('Asia/Manila', async (p, promptFor) => {
    const expOlder = await p.evaluate(() => new Date('2026-11-24T22:00:00.000Z').toLocaleDateString());
    assert.ok(/\b25\b/.test(expOlder), 'Manila local date for 2026-11-24T22:00Z is day 25: ' + expOlder);

    // 2026-11-26T02:00Z is Nov 26 10:00 in Manila -> same local day as Nov 26 data -> normal prompt!
    const mCross = await promptFor(crossUtcFile);
    assert.strictEqual(mCross, 'Replace what is on this phone with the backup from that file?', 'Manila same local day gets normal prompt: ' + mCross);

    // 2026-11-24T22:00Z is Nov 25 06:00 in Manila -> older than Nov 26 -> warning shows local Nov 25!
    const mOlder = await promptFor(olderCrossFile);
    assert.ok(mOlder.includes('This backup is from ' + expOlder + '; days after it on this phone will be replaced.'), 'Manila warns with local Nov 25: ' + mOlder);

    const mNone = await promptFor(noExportedFile);
    assert.strictEqual(mNone, 'Replace what is on this phone with the backup from that file?', 'no exported field gets normal prompt');
  });
})().catch((e) => { console.error(e); process.exit(1); });

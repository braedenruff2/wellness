/* Home's Drive sync nudge: until Drive sync and the answers sheet are set up, one card on Home says what they give;
   "Not now" hides it for a week; a recent Drive sync counts as a backup (no backup nudge). */
'use strict';
const assert = require('assert');
const W = require('./lib/web.cjs');

const FAKE_DRIVE = `
  (function () {
    function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
    var d = window.__drive = {
      configured: ls('test.drive.configured') === '1',
      name: 'wellness-sync.json',
      content: ls('test.drive.content') || '',
      reads: 0,
      writes: 0,
      lastSync: +(ls('test.drive.lastSync') || 0),
      error: '',
      failWrite: null,
      failRead: null,
      answersConfigured: ls('test.drive.ansConfigured') === '1',
      answersName: 'wellness-answers',
      answersContent: ls('test.drive.ansContent') || '',
      answersReads: 0,
      answersError: '',
      failAnswers: null,
      restoreContent: '',
      restoreName: 'wellness-sync.json',
      failRestore: null
    };
    window.FCAndroid = {
      syncStatus: function () {
        return JSON.stringify({
          configured: d.configured, name: d.name, lastSync: d.lastSync, error: d.error, busy: false,
          answersConfigured: d.answersConfigured, answersName: d.answersConfigured ? d.answersName : '', answersError: d.answersError
        });
      },
      syncPick: function () {
        d.configured = true;
        ls('test.drive.configured', '1');
        d.error = '';
        Promise.resolve().then(function () { window.FCSyncState && window.FCSyncState(true); });
      },
      syncPickRestore: function () {
        Promise.resolve().then(function () {
          if (d.failRestore) window.FCSyncRestore && window.FCSyncRestore(false, d.failRestore, '');
          else window.FCSyncRestore && window.FCSyncRestore(true, d.restoreContent, d.restoreName);
        });
      },
      syncPickAnswers: function () {
        d.answersConfigured = true;
        ls('test.drive.ansConfigured', '1');
        d.answersError = '';
        Promise.resolve().then(function () { window.FCSyncState && window.FCSyncState(true); });
      },
      syncForgetAnswers: function () {
        d.answersConfigured = false;
        d.answersError = '';
        ls('test.drive.ansConfigured', null);
        Promise.resolve().then(function () { window.FCSyncState && window.FCSyncState(false); });
      },
      syncForget: function () {
        d.configured = false;
        d.answersConfigured = false;
        d.lastSync = 0;
        d.error = '';
        d.answersError = '';
        ls('test.drive.configured', null);
        ls('test.drive.ansConfigured', null);
        ls('test.drive.lastSync', null);
        Promise.resolve().then(function () { window.FCSyncState && window.FCSyncState(false); });
      },
      syncRead: function (id) {
        d.reads++;
        Promise.resolve().then(function () {
          if (d.failRead) { d.error = d.failRead; window.FCSyncDone(id, false, d.failRead); }
          else window.FCSyncDone(id, true, d.content);
        });
      },
      syncReadAnswers: function (id) {
        d.answersReads++;
        Promise.resolve().then(function () {
          if (d.failAnswers) { d.answersError = d.failAnswers; window.FCSyncDone(id, false, d.failAnswers); }
          else { d.answersError = ''; window.FCSyncDone(id, true, d.answersContent); }
        });
      },
      syncWrite: function (id, text) {
        d.writes++;
        Promise.resolve().then(function () {
          if (d.failWrite) { d.error = d.failWrite; window.FCSyncDone(id, false, d.failWrite); }
          else {
            d.content = text; d.lastSync = Date.now(); d.error = '';
            ls('test.drive.content', text);
            ls('test.drive.lastSync', String(d.lastSync));
            window.FCSyncDone(id, true, '');
          }
        });
      }
    };
  })();
`;

(async () => {
  const t = await W.open({ time: new Date(2026, 10, 21, 10, 0) });
  const { page, base } = t;
  await page.addInitScript(FAKE_DRIVE);

  await t.step('not set up: Home shows the sync card (instead of the backup nudge); Set it up opens Settings at the sync card', async () => {
    await page.goto(base + '#home');
    const txt = await page.textContent('#wl-sync-nudge');
    assert.ok(txt.includes('Sync with Google Drive') && txt.includes('answer from the cloud'), txt);
    assert.strictEqual(await page.$('#wl-backup'), null, 'one card, not two');
    await page.click('#wl-sync-nudge-go');
    await page.waitForSelector('#wl-sync-pick');
    assert.strictEqual(await page.evaluate(() => location.hash), '#settings/sync');
  });
  await t.step('Not now hides it for a week, then it comes back', async () => {
    await page.goto(base + '#home');
    await page.click('#wl-sync-later');
    assert.strictEqual(await page.$('#wl-sync-nudge'), null);
    await page.reload();
    assert.strictEqual(await page.$('#wl-sync-nudge'), null, 'still hidden after reopening');
    await page.clock.fastForward(8 * 864e5);
    await page.goto(base + '#settings'); await page.goto(base + '#home');
    assert.ok(await page.$('#wl-sync-nudge'), 'back after a week');
  });
  await t.step('folder chosen but no answers sheet: the card asks for the sheet; with both set it is gone', async () => {
    await page.goto(base + '#settings');
    await page.click('#wl-sync-pick');
    await page.waitForFunction(() => window.__drive.writes >= 1);
    await page.goto(base + '#home');
    const txt = await page.textContent('#wl-sync-nudge');
    assert.ok(txt.includes('Answers sheet: not set') && txt.includes('wellness-answers'), txt);
    // a question waiting for the cloud without the sheet: the card stays even after "Not now", and says so
    await page.click('#wl-sync-later');
    assert.strictEqual(await page.$('#wl-sync-nudge'), null);
    await page.evaluate(() => WL.driveSync.enqueue('advice', { note: 'x' }));
    await page.goto(base + '#settings'); await page.goto(base + '#home');
    const w = await page.textContent('#wl-sync-nudge');
    assert.ok(/1 question is waiting for the cloud/.test(w) && /can’t reach this phone/.test(w), w);
    assert.strictEqual(await page.$('#wl-sync-later'), null, 'no Not now while answers are stuck');
    assert.ok((await page.evaluate(() => WL.pc.queuedText())).includes('choose the answers sheet'));
    await page.goto(base + '#settings');
    assert.ok(/Answers sheet: not set.*\(1 waiting\)/.test(await page.textContent('#wl-sync-ans')));
    await page.click('#wl-sync-ans-pick');
    await page.waitForFunction(() => window.__drive.answersConfigured);
    await page.goto(base + '#home');
    assert.strictEqual(await page.$('#wl-sync-nudge'), null);
    assert.ok(!(await page.evaluate(() => WL.pc.queuedText())).includes('answers sheet'), 'sheet set: the plain line');
    await page.goto(base + '#settings');
    assert.ok(/Answers sheet: wellness-answers/.test(await page.textContent('#wl-sync-ans')));
  });
  await t.step('545: a plain file picked as the answers sheet (wellness-answers.csv): Home and Settings say so; the device block names it', async () => {
    await page.evaluate(() => { window.__drive.answersName = 'wellness-answers.csv'; window.__drive.answersContent = 'id,task,answer-json,at'; });
    await page.evaluate(() => WL.driveSync.sync({ auto: false }));
    await page.goto(base + '#settings'); await page.goto(base + '#home');
    const w = await page.textContent('#wl-sync-nudge');
    assert.ok(/wrong file chosen/.test(w) && w.includes('wellness-answers.csv') && /Google Doc wellness-answers-doc/.test(w) && /1 question is waiting/.test(w), w);
    assert.strictEqual(await page.$('#wl-sync-later'), null, 'a question waits: no Not now');
    await page.click('#wl-sync-nudge-go');
    await page.waitForSelector('#wl-sync-ans-plain');
    assert.ok(/plain file, not the answers Doc/.test(await page.textContent('#wl-sync-ans-plain')));
    const dv = await page.evaluate(() => WL.driveSync.deviceInfo());
    assert.strictEqual(dv.answersName, 'wellness-answers.csv'); assert.strictEqual(dv.answersPlain, true); assert.strictEqual(dv.answersRows, 0);
    const synced = await page.evaluate(() => JSON.parse(window.__drive.content).device);
    assert.strictEqual(synced.answersPlain, true, 'the sync file tells the cloud run'); assert.strictEqual(synced.answersName, 'wellness-answers.csv');
    // the right sheet picked again: no card, no warning, and the row count is the sheet's
    await page.evaluate(() => { window.__drive.answersName = 'wellness-answers'; window.__drive.answersContent = 'id,task,answer-json,at\r\nother-1,advice,"{""text"":""x""}",2026-11-21T09:00:00Z\r\n'; });
    await page.click('#wl-sync-ans-pick');
    await page.evaluate(() => WL.driveSync.sync({ auto: false }));
    await page.goto(base + '#home');
    assert.strictEqual(await page.$('#wl-sync-nudge'), null);
    await page.goto(base + '#settings');
    assert.strictEqual(await page.$('#wl-sync-ans-plain'), null);
    const dv2 = await page.evaluate(() => WL.driveSync.deviceInfo());
    assert.strictEqual(dv2.answersPlain, false); assert.strictEqual(dv2.answersRows, 1);
    // without a waiting question the card has Not now
    // (the earlier step's Not now still holds for a week: clear it)
    await page.evaluate(() => { WL.driveSync.requests().forEach((r) => WL.driveSync.cancelRequest(r.id)); localStorage.setItem('test.drive.ansConfigured', '1'); const sh = JSON.parse(localStorage.getItem('wl.shell.v1')); delete sh.syncLater; localStorage.setItem('wl.shell.v1', JSON.stringify(sh)); });
    await page.reload();
    await page.evaluate(() => { window.__drive.answersName = 'old.json'; });
    await page.goto(base + '#settings'); await page.goto(base + '#home');
    assert.ok(await page.$('#wl-sync-later'), 'nothing waiting: Not now offered');
    await page.evaluate(() => { window.__drive.answersName = 'wellness-answers'; });
  });
  await t.step('854: the old answers Sheet can no longer be read (his phone): Home says the Doc is the fix; Settings too', async () => {
    const OLD = 'Google Drive refused permission to read the answers sheet. Drive offered: application/pdf. Tap Change answers sheet to pick it again.';
    await page.evaluate((m) => { window.__drive.failAnswers = m; }, OLD);
    await page.evaluate(() => WL.driveSync.sync({ auto: false }).catch(() => {}));
    await page.goto(base + '#settings'); await page.goto(base + '#home');
    const w = await page.textContent('#wl-sync-nudge');
    assert.ok(/can’t reach this phone/.test(w) && w.includes('wellness-answers') && /Google Doc wellness-answers-doc/.test(w), w);
    assert.ok(await page.$('#wl-sync-later'), 'nothing waiting: Not now offered');
    assert.strictEqual(await page.$('#wl-backup'), null, 'one card, not two');
    await page.click('#wl-sync-nudge-go');
    await page.waitForSelector('#wl-sync-ans-doc');
    assert.ok(/only through the Google Doc wellness-answers-doc/.test(await page.textContent('#wl-sync-ans-doc')));
    // a question waiting: no Not now, and the card counts it
    await page.evaluate(() => WL.driveSync.enqueue('advice', { note: 'x' }));
    await page.goto(base + '#home');
    assert.ok(/1 question is waiting/.test(await page.textContent('#wl-sync-nudge')));
    assert.strictEqual(await page.$('#wl-sync-later'), null);
    await page.evaluate(() => WL.driveSync.requests().forEach((r) => WL.driveSync.cancelRequest(r.id)));
    // the new error text (APK with 854) names the Doc itself: no second line in Settings
    await page.evaluate(() => { window.__drive.failAnswers = 'Google Drive refused permission to read the answers sheet. Drive offered: application/pdf. Tap Change answers sheet and pick the Google Doc wellness-answers-doc (blue doc icon, in your Wellness folder).'; });
    await page.evaluate(() => WL.driveSync.sync({ auto: false }).catch(() => {}));
    await page.goto(base + '#settings');
    await page.waitForSelector('#wl-sync-ans-err');
    assert.strictEqual(await page.$('#wl-sync-ans-doc'), null);
    // the Doc itself failing once (offline): not this card
    await page.evaluate(() => { window.__drive.answersName = 'wellness-answers-doc'; window.__drive.failAnswers = 'Could not read the answers sheet: timeout'; });
    await page.evaluate(() => WL.driveSync.sync({ auto: false }).catch(() => {}));
    await page.goto(base + '#home');
    assert.strictEqual(await page.$('#wl-sync-nudge'), null, 'the Doc is chosen: no Doc card');
    // 901: the Doc refused: one refusal the day it was last read isn't shown; after 2 days Home asks for it again
    await page.evaluate(() => { window.__drive.failAnswers = null; return WL.driveSync.sync({ auto: false }); });
    const REF = 'Google Drive refused permission to read the answers sheet. Drive offered: application/pdf (permission gone). Tap Change answers sheet and pick the Google Doc wellness-answers-doc (blue doc icon, in your Wellness folder).';
    await page.evaluate((m) => { window.__drive.failAnswers = m; return WL.driveSync.sync({ auto: false }).catch(() => {}); }, REF);
    await page.goto(base + '#settings'); await page.goto(base + '#home');
    assert.strictEqual(await page.$('#wl-sync-nudge'), null, 'read fine earlier today: wait');
    const day = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('wl.sync.v1')); return s.answersReadDay; });
    assert.ok(day);
    await page.clock.fastForward(2 * 864e5);
    await page.evaluate(() => WL.driveSync.sync({ auto: false }).catch(() => {}));
    await page.goto(base + '#settings'); await page.goto(base + '#home');
    const rf = await page.textContent('#wl-sync-nudge');
    assert.ok(/stopped letting the app read wellness-answers-doc \(last read \w+ \d+\)/.test(rf) && /Pick the same Doc once more/.test(rf), rf);
    assert.ok(await page.$eval('#wl-sync-repick', (b) => b.getBoundingClientRect().height >= 43.5));
    const reads = await page.evaluate(() => { window.__drive.failAnswers = null; return window.__drive.answersReads; });
    await page.click('#wl-sync-repick'); // picked again: read at once, the card goes
    await page.waitForFunction((n) => window.__drive.answersReads > n, reads);
    await page.goto(base + '#settings'); await page.goto(base + '#home');
    assert.strictEqual(await page.$('#wl-sync-nudge'), null, 'gone once it reads');
    // the Doc read fine: nothing
    await page.evaluate(() => { window.__drive.failAnswers = null; });
    await page.evaluate(() => WL.driveSync.sync({ auto: false }));
    await page.goto(base + '#settings'); await page.goto(base + '#home');
    assert.strictEqual(await page.$('#wl-sync-nudge'), null);
    // a backup overdue (sync stopped 20 days ago) comes before the Doc card
    await page.evaluate(() => { window.__drive.answersName = 'wellness-answers'; window.__drive.failAnswers = 'Google Drive refused permission to read the answers sheet.'; window.__drive.failWrite = 'Offline'; });
    await page.evaluate(() => WL.driveSync.sync({ auto: false }).catch(() => {}));
    await page.clock.fastForward(20 * 864e5);
    await page.goto(base + '#settings'); await page.goto(base + '#home');
    assert.ok(await page.$('#wl-backup'), 'backup overdue: the backup card');
    assert.strictEqual(await page.$('#wl-sync-nudge'), null, 'not both');
    await page.evaluate(() => { window.__drive.failWrite = null; window.__drive.failAnswers = null; return WL.driveSync.sync({ auto: false }); });
    await page.goto(base + '#settings'); await page.goto(base + '#home');
    assert.strictEqual(await page.$('#wl-backup'), null); assert.strictEqual(await page.$('#wl-sync-nudge'), null);
  });
  await t.step('a recent Drive sync counts as a backup: no backup nudge 20 days on while it syncs', async () => {
    await page.clock.fastForward(20 * 864e5);
    await page.evaluate(() => WL.driveSync.sync());
    await page.goto(base + '#settings'); await page.goto(base + '#home');
    assert.strictEqual(await page.$('#wl-backup'), null);
    await page.evaluate(() => { window.__drive.failWrite = 'Drive refused'; });
    await page.clock.fastForward(15 * 864e5);
    await page.evaluate(() => WL.driveSync.sync().catch(() => {}));
    await page.goto(base + '#settings'); await page.goto(base + '#home');
    assert.ok(await page.$('#wl-backup'), 'sync failing for 15 days: the backup nudge is back');
    const txt = await page.textContent('#wl-backup');
    assert.ok(txt.includes('Drive sync last worked 15 days ago') && !txt.includes('haven’t saved a backup'), txt);
    await page.click('#wl-backup a[href="#settings/sync"]');
    await page.waitForSelector('#wl-sync-pick');
  });
  await t.step('Settings > Sync: failed sync errors clear on next successful sync and Home nudge disappears', async () => {
    // Also fail answers sheet read so both #wl-sync-err and #wl-sync-ans-err show in Settings
    await page.evaluate(() => { window.__drive.failAnswers = 'Sheet export failed'; });
    await page.goto(base + '#settings');
    await page.waitForSelector('#wl-sync-now');
    await page.click('#wl-sync-now');
    await page.waitForSelector('#wl-sync-err');
    await page.waitForSelector('#wl-sync-ans-err');
    assert.ok((await page.textContent('#wl-sync-err')).includes('Drive refused'));
    assert.ok((await page.textContent('#wl-sync-ans-err')).includes('Sheet export failed'));
    // Bridge recovers -> Sync now clears both errors in Settings and clears Home's stale-sync nudge
    await page.evaluate(() => { window.__drive.failWrite = null; window.__drive.failAnswers = null; });
    await page.click('#wl-sync-now');
    await page.waitForFunction(() => !document.getElementById('wl-sync-err') && !document.getElementById('wl-sync-ans-err'));
    assert.strictEqual(await page.$('#wl-sync-err'), null, 'sync error cleared after successful sync');
    assert.strictEqual(await page.$('#wl-sync-ans-err'), null, 'answers error cleared after successful sync');
    await page.goto(base + '#home');
    assert.strictEqual(await page.$('#wl-backup'), null, 'Home backup nudge gone after successful sync');
    assert.strictEqual(await page.$('#wl-sync-nudge'), null, 'Home sync nudge gone');
    // Live clear on Home: if Home is showing #wl-backup after 15 failing days and a sync succeeds, #wl-backup removes live
    await page.evaluate(() => { window.__drive.failWrite = 'Offline'; });
    await page.clock.fastForward(15 * 864e5);
    await page.evaluate(() => WL.driveSync.sync().catch(() => {}));
    await page.goto(base + '#settings'); await page.goto(base + '#home');
    await page.waitForSelector('#wl-backup');
    await page.evaluate(() => { window.__drive.failWrite = null; return WL.driveSync.sync({ auto: false }); });
    await page.waitForFunction(() => !document.getElementById('wl-backup'));
  });
  await t.step('a backup file saved after the last Drive sync: the nudge counts from the backup', async () => {
    await page.evaluate(() => {
      window.__drive.lastSync = Date.now() - 20 * 864e5;
      localStorage.setItem('test.drive.lastSync', String(window.__drive.lastSync));
      const ds = JSON.parse(localStorage.getItem('wl.sync.v1') || '{}');
      ds.lastSync = new Date(window.__drive.lastSync).toISOString();
      localStorage.setItem('wl.sync.v1', JSON.stringify(ds));
      const s = JSON.parse(localStorage.getItem('wl.shell.v1'));
      s.lastBackup = new Date(Date.now() - 14.5 * 864e5).toISOString();
      s.nudged = null;
      localStorage.setItem('wl.shell.v1', JSON.stringify(s));
    });
    await page.reload();
    await page.goto(base + '#home');
    const txt = await page.textContent('#wl-backup');
    assert.ok(txt.includes('Your last backup was 14 days ago') && !txt.includes('Drive sync last worked'), txt);
  });
  await t.step('no errors, nothing overflows', async () => { await t.noOverflow(['#home', '#settings']); assert.deepStrictEqual(t.errors, []); });
  await t.close('drive sync nudge browser');
})().catch((e) => { console.error(e); process.exit(1); });

/* Browser e2e for Google Drive sync (Settings > Sync with Google Drive) using a fake Android SAF bridge. */
'use strict';
const assert = require('assert');
const W = require('./lib/web.cjs');
const A = require('./lib/a11y.cjs');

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
      updateStatus: function () { return JSON.stringify({ version: '0.1.20261127.1924', ready: true, readyName: '0.1.20261128.1915', allowed: false, error: 'install: waiting for a tap (notification)', checked: 0 }); },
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
          else { d.error = ''; window.FCSyncDone(id, true, d.content); } // like Sync.java: Drive answered, old error gone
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
        var finish = function () {
          if (d.failWrite) { if (d.configured) d.error = d.failWrite; window.FCSyncDone(id, false, d.failWrite); }
          else {
            if (d.configured) {
              d.content = text; d.lastSync = Date.now(); d.error = '';
              ls('test.drive.content', text);
              ls('test.drive.lastSync', String(d.lastSync));
            }
            window.FCSyncDone(id, true, '');
          }
        };
        if (d.holdWrite) {
          d.holdWrite = false;
          d.releaseWrite = function () { d.releaseWrite = null; Promise.resolve().then(finish); };
          return;
        }
        Promise.resolve().then(finish);
      }
    };
  })();
`;

(async () => {
  const t = await W.open({ time: new Date(2026, 10, 21, 10, 0) });
  const { page, base } = t;
  await page.addInitScript(FAKE_DRIVE);

  await t.step('Settings shows Drive sync card; choosing folder writes backup JSON + requests', async () => {
    await page.goto(base + '#todo');
    await page.fill('#td-new', 'buy diapers'); await page.press('#td-new', 'Enter');
    await page.goto(base + '#settings');
    await page.waitForSelector('#wl-sync');
    assert.ok((await page.textContent('#wl-sync')).includes('Sync with Google Drive'));
    await page.click('#wl-sync-pick');
    await page.waitForFunction(() => window.__drive.writes === 1);
    const saved = await page.evaluate(() => JSON.parse(window.__drive.content));
    assert.strictEqual(saved.app, 'wellness');
    assert.ok(saved.stores['wl.todo.v1'] && saved.stores['wl.todo.v1'].includes('buy diapers'), 'contains backup data');
    assert.deepStrictEqual(saved.requests, []);
    assert.deepStrictEqual(saved.acked, []);
    assert.ok((await page.textContent('#wl-sync-when')).includes('Last synced:'), await page.textContent('#wl-sync-when'));
  });

  await t.step('auto-sync on background is throttled to 30 min; Sync now bypasses throttle', async () => {
    // 10 min later: FCSaveNow (background) should NOT write again
    await page.clock.fastForward(10 * 60 * 1000);
    await page.evaluate(() => window.FCSaveNow());
    await page.waitForTimeout(50);
    assert.strictEqual(await page.evaluate(() => window.__drive.writes), 1, 'throttled within 30 min');

    // Sync now works immediately
    await page.click('#wl-sync-now');
    await page.waitForFunction(() => window.__drive.writes === 2);

    // 31 min later with nothing changed: the auto-sync reads Drive but leaves the file alone (440: no identical
    // copies in Drive's version history every 30 min)
    await page.clock.fastForward(31 * 60 * 1000);
    const reads0 = await page.evaluate(() => window.__drive.reads);
    await page.evaluate(() => window.FCSaveNow());
    await page.waitForFunction((r) => window.__drive.reads > r, reads0);
    await page.waitForTimeout(100);
    assert.strictEqual(await page.evaluate(() => window.__drive.writes), 2, 'unchanged: no write');
    assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('wl.sync.v1')).lastAuto), 'it still counts as a sync attempt');
    await page.waitForFunction(() => /nothing new to save/.test((document.querySelector('#wl-sync-when') || {}).textContent || ''), null, { timeout: 2000 });

    // 31 min later after something changed (a to-do added): the auto-sync writes
    await page.evaluate(() => { const k = 'wl.todo.v1', v = JSON.parse(localStorage.getItem(k) || '{"tasks":[]}'); v.tasks = v.tasks || []; v.tasks.push({ id: 'x440', text: 'changed', created: new Date().toISOString() }); localStorage.setItem(k, JSON.stringify(v)); });
    await page.clock.fastForward(31 * 60 * 1000);
    await page.evaluate(() => window.FCSaveNow());
    await page.waitForFunction(() => window.__drive.writes === 3);
    await page.waitForFunction(() => !/nothing new/.test((document.querySelector('#wl-sync-when') || {}).textContent || ''), null, { timeout: 2000 });

    // the file changed in Drive (another device, a restore): the next auto-sync writes even with nothing new here
    await page.evaluate(() => { window.__drive.content = window.__drive.content.replace('"requests"', '"requests" '); });
    await page.clock.fastForward(31 * 60 * 1000);
    await page.evaluate(() => window.FCSaveNow());
    await page.waitForFunction(() => window.__drive.writes === 4);
    await page.evaluate(() => { window.__drive.writes = 3; }); // the steps below count from here as before
  });

  await t.step('450: offline, then back with nothing new: the skipped write still clears the old Drive error', async () => {
    const w0 = await page.evaluate(() => window.__drive.writes);
    await page.evaluate(() => { window.__drive.failRead = 'Could not reach Google Drive. Check your connection.'; });
    await page.clock.fastForward(31 * 60 * 1000);
    await page.evaluate(() => window.FCSaveNow());
    await page.waitForSelector('#wl-sync-err');
    await page.evaluate(() => { window.__drive.failRead = null; });
    await page.clock.fastForward(31 * 60 * 1000);
    await page.evaluate(() => window.FCSaveNow());
    await page.waitForFunction(() => !document.querySelector('#wl-sync-err'), null, { timeout: 3000 });
    assert.strictEqual(await page.evaluate(() => window.__drive.writes), w0, 'nothing new: still no write');
    assert.ok(/nothing new to save/.test(await page.textContent('#wl-sync-when')));
  });

  await t.step('reads cloud answers before writing, keeps them until taken, writes acked ids', async () => {
    await page.evaluate(() => {
      WL.driveSync.enqueue('advice', { question: 'sleep tips' }, 'req-42');
      window.__got = [];
      WL.driveSync.onAnswers(function (ans, fresh) { window.__got.push({ ans: ans, fresh: fresh }); });
    });
    await page.click('#wl-sync-now');
    await page.waitForFunction(() => window.__drive.writes === 4);
    const sent = await page.evaluate(() => JSON.parse(window.__drive.content));
    assert.strictEqual(sent.requests.length, 1);
    assert.strictEqual(sent.requests[0].id, 'req-42');
    // 493: the cloud run can see the phone has no answers sheet yet and one request waiting
    assert.strictEqual(sent.device.answersSheet, false, 'no answers sheet chosen yet');
    assert.strictEqual(sent.device.waiting, 1);
    assert.strictEqual(sent.device.answersReadDay, null);
    // 517: and that an update is downloaded but can't install (not allowed), with the last install error
    assert.deepStrictEqual(sent.device.update, { waiting: '0.1.20261128.1915', allowed: false, error: 'install: waiting for a tap (notification)' });
    // 532: a passing update-check error isn't carried (it would change the file every 30 min)
    const dev2 = await page.evaluate(() => { const o = window.FCAndroid.updateStatus; window.FCAndroid.updateStatus = () => JSON.stringify({ version: 'v', ready: false, allowed: true, error: 'GitHub: timeout' }); const d = WL.driveSync.deviceInfo ? WL.driveSync.deviceInfo() : null; window.FCAndroid.updateStatus = o; return d; });
    assert.strictEqual(dev2.update.error, '', 'check errors left out');
    // 890: what the last check saw (name only) and the local day it ran
    const dev3 = await page.evaluate(() => { const o = window.FCAndroid.updateStatus; window.FCAndroid.updateStatus = () => JSON.stringify({ version: 'v', ready: false, allowed: true, error: '', seen: '30507243 0.1.20261219.0603', checked: new Date(2026, 11, 19, 9, 30).getTime() }); const d = WL.driveSync.deviceInfo(); window.FCAndroid.updateStatus = o; return d; });
    assert.strictEqual(dev3.update.seen, '0.1.20261219.0603');
    assert.strictEqual(dev3.update.checkedDay, '2026-12-19');
    assert.ok(!('seen' in sent.device.update) && !('checkedDay' in sent.device.update), 'nothing seen, never checked: left out');
    assert.strictEqual(sent.device.version, '0.1.20261127.1924');

    // Simulate cloud run writing answers into wellness-sync.json
    await page.evaluate(() => {
      const f = JSON.parse(window.__drive.content);
      f.answers = { 'req-42': { at: '2026-11-21T15:00:00Z', answer: { headline: 'Rest first' } } };
      window.__drive.content = JSON.stringify(f);
    });
    await page.click('#wl-sync-now');
    await page.waitForFunction(() => window.__drive.writes === 5);

    const after = await page.evaluate(() => ({
      drive: JSON.parse(window.__drive.content),
      localAns: WL.driveSync.answers(),
      got: window.__got
    }));
    assert.deepStrictEqual(after.drive.acked, ['req-42'], 'acked written to Drive');
    assert.deepStrictEqual(after.drive.requests, [], 'answered request dropped from queue');
    assert.strictEqual(after.localAns['req-42'].answer.headline, 'Rest first', 'kept locally until shown');
    assert.deepStrictEqual(after.got[0].fresh, ['req-42'], 'onAnswers listener notified');
    assert.ok((await page.textContent('#wl-sync-when')).includes('1 cloud answer ready'));

    // Take/consume the answer and verify another sync with stale remote answers does not resurrect it
    const taken = await page.evaluate(() => WL.driveSync.takeAnswer('req-42'));
    assert.strictEqual(taken.answer.headline, 'Rest first');
    await page.evaluate(() => {
      const f = JSON.parse(window.__drive.content);
      f.answers = { 'req-42': { at: '2026-11-21T15:00:00Z', answer: { headline: 'Rest first' } } };
      window.__drive.content = JSON.stringify(f);
    });
    await page.click('#wl-sync-now');
    await page.waitForFunction(() => window.__drive.writes === 6);
    assert.deepStrictEqual(await page.evaluate(() => WL.driveSync.answers()), {}, 'consumed answer stays gone');
  });

  await t.step('provider write refusal shows error plainly while keeping answers already read', async () => {
    await page.evaluate(() => {
      const f = JSON.parse(window.__drive.content);
      f.answers = { 'req-99': { answer: { headline: 'Kept even on write error' } } };
      window.__drive.content = JSON.stringify(f);
      window.__drive.failWrite = "Google Drive's provider refused writes to this file.";
    });
    await page.click('#wl-sync-now');
    await page.waitForSelector('#wl-sync-err');
    const errText = await page.textContent('#wl-sync-err');
    assert.ok(errText.includes('refused writes'), errText);
    assert.strictEqual(await page.evaluate(() => WL.driveSync.peekAnswer('req-99').answer.headline), 'Kept even on write error');
    await page.evaluate(() => { window.__drive.failWrite = null; WL.driveSync.takeAnswer('req-99'); });
    // the next sync that works clears the error line (task 341)
    const w0 = await page.evaluate(() => window.__drive.writes);
    await page.click('#wl-sync-now');
    await page.waitForFunction((w) => window.__drive.writes > w, w0);
    await page.waitForFunction(() => !document.getElementById('wl-sync-err'));
    assert.strictEqual(await page.evaluate(() => WL.driveSync.status().error), '', 'no error kept');
  });

  await t.step('answers Google Sheet (CSV export): reads rows, merges answers + acked, handles Drive export refusal plainly', async () => {
    await page.evaluate(() => {
      WL.driveSync.enqueue('advice', { question: 'evening routine' }, 'req-sheet-1');
      window.__sheetGot = [];
      WL.driveSync.onAnswers(function (ans, fresh) { window.__sheetGot.push({ ans: ans, fresh: fresh }); });
      window.__drive.answersContent = 'id,task,answer-json,at\r\n'
        + 'req-sheet-1,advice,"{""headline"":""Keep evenings quiet"",""points"":[""dim lights""],""next"":""Box breathe""}",2026-11-21T16:00:00Z\r\n';
      localStorage.setItem('test.drive.ansContent', window.__drive.answersContent);
    });
    const writesBefore = await page.evaluate(() => window.__drive.writes);
    await page.click('#wl-sync-ans-pick');
    await page.waitForFunction((n) => window.__drive.writes === n + 1, writesBefore);
    assert.ok((await page.textContent('#wl-sync-ans')).includes('wellness-answers'));
    const after = await page.evaluate(() => ({
      reads: window.__drive.answersReads,
      drive: JSON.parse(window.__drive.content),
      deliveredAdvice: WL.pc.settings().advice,
      got: window.__sheetGot
    }));
    assert.strictEqual(after.reads, 1);
    assert.strictEqual(after.got[0].ans['req-sheet-1'].task, 'advice');
    assert.strictEqual(after.got[0].ans['req-sheet-1'].answer.headline, 'Keep evenings quiet');
    assert.strictEqual(after.deliveredAdvice && after.deliveredAdvice.answer && after.deliveredAdvice.answer.headline, 'Keep evenings quiet', 'delivered through WL.pc to advice');
    assert.ok(after.drive.acked.includes('req-sheet-1'), 'sheet answer id acked in wellness-sync.json');
    assert.strictEqual(after.drive.requests.length, 0, 'answered request removed');
    assert.deepStrictEqual(after.got[0].fresh, ['req-sheet-1']);
    assert.strictEqual(after.drive.device.answersSheet, true, '493: sheet chosen');
    assert.strictEqual(after.drive.device.answersReadDay, '2026-11-21', '493: read fine today (local day)');
    assert.strictEqual(after.drive.device.answersError, '');

    // If Drive refuses CSV export on the answers sheet, show the error plainly while backup still syncs
    await page.evaluate(() => {
      window.__drive.failAnswers = 'Google Drive refused to export the answers sheet as CSV.';
    });
    const w2 = await page.evaluate(() => window.__drive.writes);
    await page.click('#wl-sync-now');
    await page.waitForFunction((n) => window.__drive.writes === n + 1, w2);
    await page.waitForSelector('#wl-sync-ans-err');
    assert.ok((await page.textContent('#wl-sync-ans-err')).includes('refused to export'));
    const dv = await page.evaluate(() => JSON.parse(window.__drive.content).device);
    assert.ok(dv.answersError.includes('refused to export'), '493: the read error reaches the cloud run');
    assert.strictEqual(dv.answersReadDay, '2026-11-21', 'last good read day kept');
    await page.evaluate(() => { window.__drive.failAnswers = null; });
  });

  await t.step('497: the next local day, a good sheet read moves answersReadDay and waiting follows the queue', async () => {
    await page.clock.setSystemTime(new Date(2026, 10, 22, 0, 10));
    const w = await page.evaluate(() => window.__drive.writes);
    await page.click('#wl-sync-now');
    await page.waitForFunction((n) => window.__drive.writes === n + 1, w);
    const dv = await page.evaluate(() => JSON.parse(window.__drive.content).device);
    assert.strictEqual(dv.answersReadDay, '2026-11-22', 'local day after midnight');
    assert.strictEqual(dv.answersError, '', 'the old read error is gone');
    assert.strictEqual(dv.waiting, await page.evaluate(() => WL.driveSync.status().pendingRequests));
    assert.strictEqual(dv.answersSheet, true);
  });

  await t.step('non-auto sync called while a write is in flight coalesces and runs a follow-up sync so queued/cancelled requests are not dropped', async () => {
    const writesBefore = await page.evaluate(() => window.__drive.writes);
    await page.evaluate(() => {
      WL.driveSync.enqueue('advice', { question: 'first' }, 'req-race-1');
      window.__drive.holdWrite = true;
      window.__p1 = WL.driveSync.sync({ auto: false });
    });
    // Wait until the first sync is paused inside syncWrite (stale snapshot has req-race-1 only)
    await page.waitForFunction(() => typeof window.__drive.releaseWrite === 'function');
    // While syncWrite is in flight: cancel req-race-1, enqueue req-race-2, and call sync() twice
    const samePromise = await page.evaluate(() => {
      WL.driveSync.cancelRequest('req-race-1');
      WL.driveSync.enqueue('advice', { question: 'second' }, 'req-race-2');
      const p2 = WL.driveSync.sync({ auto: false });
      const p3 = WL.driveSync.sync({ auto: false });
      window.__pFollow = p2;
      return p2 === p3;
    });
    assert.strictEqual(samePromise, true, 'multiple mid-flight sync calls coalesce into one follow-up');
    // Release the first write and await the follow-up sync
    await page.evaluate(async () => {
      window.__drive.releaseWrite();
      await window.__p1;
      await window.__pFollow;
    });
    const after = await page.evaluate(() => ({
      writes: window.__drive.writes,
      drive: JSON.parse(window.__drive.content)
    }));
    assert.strictEqual(after.writes, writesBefore + 2, 'exactly one follow-up write ran');
    assert.deepStrictEqual(after.drive.requests.map((r) => r.id), ['req-race-2'], 'cancelled req-race-1 is gone and req-race-2 landed');
    // Clean up req-race-2 for later steps
    await page.evaluate(async () => { WL.driveSync.cancelRequest('req-race-2'); await WL.driveSync.sync({ auto: false }); });
  });

  await t.step('auto-sync runs on app open when 30 min have passed; a11y at Larger text size (1.3)', async () => {
    await page.evaluate(() => { localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: null, textSize: 1.3 })); });
    await page.goto('about:blank');
    await page.clock.fastForward(35 * 60 * 1000);
    await page.goto(base + '#settings');
    await page.waitForSelector('#wl-sync');
    await page.clock.runFor(2000);
    await page.waitForFunction(() => window.__drive.writes === 1);
    await t.noOverflow(['#settings']);
    const small = await A.smallTargets(page, '#wl-sync button', { ignore: '.link' });
    assert.deepStrictEqual(small, []);
  });

  await t.step('turning off Drive sync while a write is in flight does not leave a stale error or lastSync behind', async () => {
    await page.evaluate(() => {
      window.__drive.holdWrite = true;
      window.__drive.failWrite = 'Write failed after forget';
      window.__pForget = WL.driveSync.sync({ auto: false });
    });
    await page.waitForFunction(() => typeof window.__drive.releaseWrite === 'function');
    await page.click('#wl-sync-ans-forget');
    await page.waitForFunction(() => !window.__drive.answersConfigured);
    assert.strictEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('wl.sync.v1')).answersReadDay), null, '505: forgetting answers sheet clears stale answersReadDay');
    assert.ok((await page.textContent('#wl-sync')).includes('Choose answers sheet'));
    await page.click('#wl-sync-forget');
    assert.ok((await page.textContent('#wl-sync-forget')).includes('Tap again'));
    await page.clock.runFor(4100);
    assert.strictEqual(await page.textContent('#wl-sync-forget'), 'Turn off Drive sync', '#wl-sync-forget disarms after 4 seconds');
    await page.click('#wl-sync-forget');
    assert.ok((await page.textContent('#wl-sync-forget')).includes('Tap again'), 're-arms after disarming instead of turning off immediately');
    await page.click('#wl-sync-forget');
    await page.waitForFunction(() => !window.__drive.configured);
    const res = await page.evaluate(async () => {
      window.__drive.releaseWrite();
      const r = await window.__pForget;
      window.__drive.failWrite = null;
      window.__drive.error = '';
      return { r, st: WL.driveSync.status(), raw: JSON.parse(localStorage.getItem('wl.sync.v1')) };
    });
    assert.strictEqual(res.r.skipped, true, 'in-flight sync aborted cleanly after forget');
    assert.strictEqual(res.raw.lastError, null, 'no stale lastError written after forget');
    assert.strictEqual(res.raw.lastSync, null, 'no stale lastSync written after forget');
    assert.strictEqual(res.raw.answersReadDay, null, '505: no stale answersReadDay after forget');
    assert.strictEqual(!!res.raw.lastSame, false, '505: lastSame reset after forget');
    assert.strictEqual(!!(await page.$('#wl-sync-err')), false, 'unconfigured card shows no stale error');
    assert.ok((await page.textContent('#wl-sync')).includes('Choose Google Drive folder'));
  });

  await t.step('Restore from Drive (ACTION_OPEN_DOCUMENT) works even before sync is set up, with confirm and validation', async () => {
    // Prepare a Drive wellness-sync.json backup containing a different to-do item
    await page.evaluate(() => {
      window.__drive.restoreContent = JSON.stringify({
        app: 'wellness',
        exported: '2026-11-20T15:00:00Z',
        stores: {
          'wl.todo.v1': JSON.stringify({
            tasks: [{ id: 't1', text: 'restored from Drive', due: '2026-11-21', done: false, repeat: null, remind: null, created: '2026-11-20T15:00:00Z' }]
          })
        },
        requests: [],
        acked: []
      });
      window.__confirmReply = false;
      window.__confirmPrompt = '';
      window.confirm = function (msg) { window.__confirmPrompt = msg; return window.__confirmReply; };
    });

    // 1) Cancelling confirm leaves existing phone data untouched
    await page.click('#wl-sync-restore');
    await page.waitForFunction(() => !!window.__confirmPrompt);
    assert.ok((await page.evaluate(() => window.__confirmPrompt)).includes('wellness-sync.json'));
    assert.ok((await page.evaluate(() => localStorage.getItem('wl.todo.v1'))).includes('buy diapers'), 'cancel kept current data');

    // 2) Corrupt/non-backup file shows error without confirming or overwriting
    await page.evaluate(() => { window.__drive.restoreContent = '{"app":"other"}'; window.__confirmPrompt = ''; });
    await page.click('#wl-sync-restore');
    await page.waitForFunction(() => document.getElementById('toast').textContent.includes('not a backup'));
    assert.strictEqual(await page.evaluate(() => window.__confirmPrompt), '', 'bad file rejected before confirm');

    // 3) Valid wellness-sync.json + confirm accepted restores the app data
    await page.evaluate(() => {
      window.__drive.restoreContent = JSON.stringify({
        app: 'wellness',
        exported: '2026-11-20T15:00:00Z',
        stores: {
          'wl.todo.v1': JSON.stringify({
            tasks: [{ id: 't1', text: 'restored from Drive', due: '2026-11-21', done: false, repeat: null, remind: null, created: '2026-11-20T15:00:00Z' }]
          })
        },
        requests: [],
        acked: []
      });
      window.__confirmReply = true;
    });
    await page.click('#wl-sync-restore');
    await page.waitForFunction(() => (localStorage.getItem('wl.todo.v1') || '').includes('restored from Drive'));
    await page.goto(base + '#todo');
    assert.ok((await page.textContent('#view')).includes('restored from Drive'));
  });

  await t.step('restore while a sync write is on its way: Drive ends up with the restored data, not the old', async () => {
    const backup = (text) => JSON.stringify({ app: 'wellness', exported: '2026-11-21T09:00:00Z', stores: { 'wl.todo.v1': JSON.stringify({ tasks: [{ id: 'r1', text, due: '2026-11-21', done: null, repeat: null, at: null, created: '2026-11-21T09:00:00.000Z' }] }) }, requests: [], acked: [] });
    await page.goto(base + '#settings');
    await page.evaluate(() => { if (!window.__drive.configured) window.FCAndroid.syncPick(); });
    await page.waitForSelector('#wl-sync-now');
    await page.evaluate((b) => {
      window.confirm = () => true;
      localStorage.setItem('wl.todo.v1', JSON.stringify({ tasks: [{ id: 'o1', text: 'old phone task', due: '2026-11-21', done: null, repeat: null, at: null, created: '2026-11-20T09:00:00.000Z' }] }));
      WL.modules.todo.reload();
      window.__drive.holdWrite = true; window.__drive.restoreContent = b;
    }, backup('restored mid-write'));
    await page.click('#wl-sync-now');
    await page.waitForFunction(() => !!window.__drive.releaseWrite);
    const held = await page.evaluate(() => window.__drive.writes);
    await page.click('#wl-sync-restore');
    await page.waitForFunction(() => (localStorage.getItem('wl.todo.v1') || '').includes('restored mid-write'));
    await page.evaluate(() => window.__drive.releaseWrite());
    await page.waitForFunction((h) => window.__drive.writes > h && window.__drive.content.includes('restored mid-write'), held, { timeout: 5000 });
    const c = await page.evaluate(() => window.__drive.content);
    assert.ok(!c.includes('old phone task'), 'the old data was written last');
  });
  await t.step('restore from a backup file with Drive sync on: Drive gets the restored data at once', async () => {
    const w0 = await page.evaluate(() => window.__drive.writes);
    const fs = require('fs'), os = require('os'), path = require('path');
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wl-r-')), 'wellness-backup.json');
    fs.writeFileSync(f, JSON.stringify({ app: 'wellness', exported: '2026-11-21T09:30:00Z', stores: { 'wl.todo.v1': JSON.stringify({ tasks: [{ id: 'f1', text: 'from the backup file', due: '2026-11-21', done: null, repeat: null, at: null, created: '2026-11-21T09:00:00.000Z' }] }) } }));
    await page.goto(base + '#settings'); await page.setInputFiles('#wl-import', f);
    await page.waitForFunction((w) => window.__drive.writes > w && window.__drive.content.includes('from the backup file'), w0, { timeout: 5000 });
  });
  await t.step('491: Restore from Drive warns when Drive backup is older than phone data (Cancel keeps data), and uses normal prompt on an empty phone', async () => {
    const oldDriveBackup = JSON.stringify({
      app: 'wellness',
      exported: '2026-11-20T15:00:00Z',
      stores: {
        'wl.todo.v1': JSON.stringify({
          tasks: [{ id: 'old1', text: 'older Drive backup task', due: '2026-11-20', done: null, repeat: null, at: null, created: '2026-11-20T14:00:00Z' }]
        })
      },
      requests: [],
      acked: []
    });
    await page.goto(base + '#settings');
    await page.evaluate((b) => {
      localStorage.setItem('wl.me.v1', JSON.stringify({ checkins: { '2026-11-22': { mood: 'Good', at: '2026-11-22T00:05:00.000Z' } }, feedback: [], plan: null, skipped: {} }));
      localStorage.setItem('wl.todo.v1', JSON.stringify({ tasks: [{ id: 'new1', text: 'newer phone task', due: '2026-11-22', done: null, repeat: null, at: null, created: '2026-11-22T00:05:00.000Z' }] }));
      if (WL.modules.me) WL.modules.me.reload();
      if (WL.modules.todo) WL.modules.todo.reload();
      window.__drive.restoreContent = b;
      window.__drive.restoreName = 'wellness-sync.json';
      window.__confirmPrompt = '';
      window.__confirmReply = false;
      window.confirm = function (msg) { window.__confirmPrompt = String(msg); return window.__confirmReply; };
    }, oldDriveBackup);

    // Older Drive backup against newer phone data -> warning prompt; Cancel leaves newer data intact
    await page.click('#wl-sync-restore');
    await page.waitForFunction(() => !!window.__confirmPrompt);
    const warnMsg = await page.evaluate(() => window.__confirmPrompt);
    assert.ok(/^This backup is from .+; days after it on this phone will be replaced\. \(wellness-sync\.json\) Restore anyway\?$/.test(warnMsg), 'expected older-backup warning, got: ' + warnMsg);
    assert.ok((await page.evaluate(() => localStorage.getItem('wl.todo.v1'))).includes('newer phone task'), 'Cancel kept newer phone task');
    assert.strictEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('wl.me.v1')).checkins['2026-11-22'].mood), 'Good', 'Cancel kept newer check-in');

    // Empty phone (no saved user data) -> normal Drive restore prompt, no older-backup warning
    await page.evaluate(() => {
      Object.keys(localStorage).forEach((k) => { if (/^(wl|fc)\./.test(k)) localStorage.removeItem(k); });
      Object.keys(WL.modules).forEach((id) => { if (WL.modules[id].reload) WL.modules[id].reload(); });
      window.__confirmPrompt = '';
      window.__confirmReply = true;
    });
    await page.click('#wl-sync-restore');
    await page.waitForFunction(() => !!window.__confirmPrompt);
    const normalMsg = await page.evaluate(() => window.__confirmPrompt);
    assert.ok(/^Replace what is on this phone with the Drive backup from .+ \(wellness-sync\.json\)\?$/.test(normalMsg), 'expected normal Drive prompt on empty phone, got: ' + normalMsg);
    assert.ok(!/days after it on this phone will be replaced/.test(normalMsg), 'empty phone does not show older-backup warning');
    await page.waitForFunction(() => (localStorage.getItem('wl.todo.v1') || '').includes('older Drive backup task'));
  });
  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('drive sync browser');
})().catch((e) => { console.error(e); process.exit(1); });

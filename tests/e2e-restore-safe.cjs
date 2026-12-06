/* Task 509: restoring a damaged backup never leaves the phone half-restored.
   - one part's data is broken JSON (a half-written file): that part is kept as it was and named, the rest restores;
   - the whole file is cut off: a plain message, nothing changed;
   - the phone runs out of space part way through: "Nothing was changed", every part exactly as before
     (before, lsSet failed silently and the toast still said "Backup restored").
   Both from a file (Settings > Restore a backup) and from Google Drive (FCSyncRestore). */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const W = require('./lib/web.cjs');
const { simulate } = require('./lib/year.cjs');
(async () => {
  const backupStores = Object.fromEntries(Object.entries(simulate(6)).map(([k, v]) => [k, JSON.stringify(v)]));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wl-restore-'));
  const write = (name, obj) => { const f = path.join(dir, name); fs.writeFileSync(f, typeof obj === 'string' ? obj : JSON.stringify(obj)); return f; };
  const broken = Object.assign({}, backupStores, { 'wl.todo.v1': backupStores['wl.todo.v1'].slice(0, 20) });
  const brokenFile = write('broken-part.json', { app: 'wellness', exported: '2026-11-28T17:00:00.000Z', stores: broken });
  const goodText = JSON.stringify({ app: 'wellness', exported: '2026-11-28T17:00:00.000Z', stores: backupStores });
  const cutFile = write('cut.json', goodText.slice(0, Math.floor(goodText.length / 2)));
  const goodFile = write('good.json', goodText);
  const t = await W.open({ time: new Date(2026, 10, 28, 18, 0) });
  const { page, base } = t;
  await page.addInitScript(() => {
    window.confirm = () => true;
    window.FCAndroid = Object.assign(window.FCAndroid || {}, {
      syncStatus: () => JSON.stringify({ configured: false, restoreSupported: true }),
      syncPickRestore: () => {}, syncPick: () => {}, syncRead: () => {}, syncWrite: () => {}
    });
  });
  const PHONE = {
    'wl.todo.v1': JSON.stringify({ tasks: [{ id: 'p1', text: 'phone task', due: '2026-11-28', done: null, created: '2026-11-28T10:00:00.000Z', repeat: null, at: null }] }),
    'wl.me.v1': JSON.stringify({ feedback: [], checkins: { '2026-11-28': { mood: 'Good', at: '2026-11-28T14:00:00.000Z' } }, plan: null, skipped: {} })
  };
  const seedPhone = async () => {
    await page.goto(base + '#settings'); await page.waitForSelector('#wl-import');
    await page.evaluate((p) => { localStorage.clear(); for (const [k, v] of Object.entries(p)) localStorage.setItem(k, v); if (window.FC) window.FC.reload(); }, PHONE);
    await page.reload(); await page.waitForSelector('#wl-import');
  };
  const snapshot = () => page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^(wl\.|fc\.)/.test(k)) o[k] = localStorage.getItem(k); } return o; });
  const toastText = () => page.textContent('#toast');

  await t.step('a backup with one part cut off: that part is kept as it was and named; the rest restores', async () => {
    await seedPhone();
    await page.setInputFiles('#wl-import', brokenFile);
    await page.waitForFunction(() => /Backup restored/.test(document.getElementById('toast').textContent));
    assert.ok(/except To.do/i.test(await toastText()), await toastText());
    const s = await snapshot();
    assert.strictEqual(s['wl.todo.v1'], PHONE['wl.todo.v1'], 'To-do kept as it was');
    assert.strictEqual(JSON.parse(s['wl.tagalog.v1']).answers.length, JSON.parse(backupStores['wl.tagalog.v1']).answers.length, 'Tagalog restored');
    await page.goto(base + '#todo'); await page.waitForTimeout(100);
    assert.ok(/phone task/.test(await page.textContent('#view')), 'the to-do list still shows the phone\'s task');
  });

  await t.step('a backup file cut off half way: a plain message, nothing changed', async () => {
    await seedPhone();
    const before = await snapshot();
    await page.setInputFiles('#wl-import', cutFile);
    await page.waitForFunction(() => document.getElementById('toast').textContent.trim().length > 0);
    assert.ok(!/restored/i.test(await toastText()), await toastText());
    assert.deepStrictEqual(await snapshot(), before);
  });

  for (const via of ['file', 'drive']) {
    await t.step(via + ': the phone runs out of space part way through: "Nothing was changed", every part as before', async () => {
      await seedPhone();
      await page.evaluate(() => { localStorage.setItem('wl.calm.v1', JSON.stringify({ sessions: [{ id: 'box', date: '2026-11-28', at: '2026-11-28T12:00:00.000Z', mins: 4 }], settings: {} })); });
      await page.reload(); await page.waitForSelector('#wl-import');
      const before = await snapshot();
      await page.evaluate(() => {
        const real = Storage.prototype.setItem; let n = 0;
        window.__unfull = () => { Storage.prototype.setItem = real; };
        Storage.prototype.setItem = function (k, v) { if (/^(wl\.|fc\.)/.test(k) && ++n === 4) { const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e; } return real.call(this, k, v); };
      });
      if (via === 'file') await page.setInputFiles('#wl-import', goodFile);
      else await page.evaluate((txt) => window.FCSyncRestore(true, txt, 'wellness-sync.json'), goodText);
      await page.waitForFunction(() => /Nothing was changed|restored/.test(document.getElementById('toast').textContent));
      await page.evaluate(() => window.__unfull());
      assert.ok(/Not enough space.*Nothing was changed/.test(await toastText()), await toastText());
      assert.deepStrictEqual(await snapshot(), before, 'every store as it was');
      await page.goto(base + '#todo'); await page.waitForTimeout(100);
      assert.ok(/phone task/.test(await page.textContent('#view')));
    });
  }

  await t.step('an old Faith Companion file with the phone full: "Nothing was changed", Faith as it was', async () => {
    await seedPhone();
    // (FC.reload: Faith saves what it holds when the page unloads, which would put the old data back)
    await page.evaluate(() => { localStorage.setItem('fc.v1', JSON.stringify({ done: { 1: '2026-11-20' }, journal: [], prayers: [], settings: { minutes: 5 } })); window.FC.reload(); });
    await page.reload(); await page.waitForSelector('#wl-import');
    const before = await snapshot();
    const old = write('faith-old.json', { app: 'faith-companion', state: { done: { 1: '2026-11-01', 2: '2026-11-02', 3: '2026-11-03' }, journal: [], prayers: [], settings: { minutes: 10 } } });
    await page.evaluate(() => {
      const real = Storage.prototype.setItem;
      window.__unfull = () => { Storage.prototype.setItem = real; };
      Storage.prototype.setItem = function (k, v) { if (k === 'fc.v1') { const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e; } return real.call(this, k, v); };
    });
    await page.setInputFiles('#wl-import', old);
    await page.waitForFunction(() => /Nothing was changed|restored/.test(document.getElementById('toast').textContent));
    await page.evaluate(() => window.__unfull());
    assert.ok(/Nothing was changed/.test(await toastText()), await toastText());
    assert.deepStrictEqual(await snapshot(), before);
    await page.goto(base + '#faith/path'); await page.waitForTimeout(100);
    assert.deepStrictEqual(await page.evaluate(() => window.FC.state().done), { 1: '2026-11-20' }, 'Faith in memory as it was too');
  });
  await t.step('with space, the same backup restores fully (from Drive)', async () => {
    await seedPhone();
    await page.evaluate((txt) => window.FCSyncRestore(true, txt, 'wellness-sync.json'), goodText);
    await page.waitForFunction(() => /Backup restored/.test(document.getElementById('toast').textContent));
    const s = await snapshot();
    for (const k of Object.keys(backupStores)) assert.ok(s[k], 'restored ' + k);
    assert.ok(!/phone task/.test(s['wl.todo.v1']), 'To-do replaced by the backup');
  });
  await t.step('534: after a restore, Home nudge cards use restored Settings (nudged / syncLater / lastBackup) at once without reload', async () => {
    await seedPhone();
    // Seed overdue backup + no syncLater on the phone so #wl-sync-nudge shows on Home
    await page.evaluate(() => {
      localStorage.setItem('wl.shell.v1', JSON.stringify({ theme: 'light', textSize: 1, since: '2026-11-01T12:00:00.000Z' }));
    });
    await page.reload();
    await page.goto(base + '#home'); await page.waitForSelector('#wl-sync-nudge');
    // Restore a backup whose wl.shell.v1 has syncLater today AND lastBackup today -> Home shows neither nudge without reload
    const freshShell = JSON.stringify({ theme: 'light', textSize: 1, since: '2026-11-01T12:00:00.000Z', lastBackup: '2026-11-28T16:00:00.000Z', syncLater: '2026-11-28T16:00:00.000Z', nudged: '2026-11-28' });
    const freshBackup = JSON.stringify({ app: 'wellness', exported: '2026-11-28T17:00:00.000Z', stores: Object.assign({}, backupStores, { 'wl.shell.v1': freshShell }) });
    await page.goto(base + '#settings'); await page.waitForSelector('#wl-import');
    await page.evaluate((txt) => window.FCSyncRestore(true, txt, 'wellness-sync.json'), freshBackup);
    await page.waitForFunction(() => /Backup restored/.test(document.getElementById('toast').textContent));
    await page.goto(base + '#home'); await page.waitForSelector('#wl-today');
    assert.strictEqual(!!(await page.$('#wl-sync-nudge')), false, 'restored syncLater hides sync nudge without reload');
    assert.strictEqual(!!(await page.$('#wl-backup')), false, 'restored lastBackup hides backup nudge without reload');
    // Now restore a backup with NO syncLater and old lastBackup (20 days ago) -> sync nudge reappears at once without reload
    const oldShell = JSON.stringify({ theme: 'light', textSize: 1, since: '2026-11-01T12:00:00.000Z', lastBackup: '2026-11-05T12:00:00.000Z' });
    const oldBackup = JSON.stringify({ app: 'wellness', exported: '2026-11-28T17:00:00.000Z', stores: Object.assign({}, backupStores, { 'wl.shell.v1': oldShell }) });
    await page.goto(base + '#settings'); await page.waitForSelector('#wl-import');
    await page.evaluate((txt) => window.FCSyncRestore(true, txt, 'wellness-sync.json'), oldBackup);
    await page.waitForFunction(() => /Backup restored/.test(document.getElementById('toast').textContent));
    await page.goto(base + '#home'); await page.waitForSelector('#wl-today');
    assert.strictEqual(!!(await page.$('#wl-sync-nudge')), true, 'restored settings without syncLater brings sync nudge back without reload');
  });
  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('restore safety');
})().catch((e) => { console.error(String(e && e.stack || e).slice(0, 3000)); process.exit(1); });

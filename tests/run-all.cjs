#!/usr/bin/env node
/* Runs every test suite. In the cloud: NODE_PATH=$(npm root -g) node tests/run-all.cjs
   On a PC without Playwright the browser suite is skipped (says so). */
'use strict';
const { spawn } = require('child_process');
const os = require('os');
const path = require('path');
const fs = require('fs');
const ROOT = path.join(__dirname, '..');
// Each module keeps its own tests in modules/<id>/tests/: unit*.cjs (also run in two other time zones),
// e2e*.cjs (need Playwright), anything else plain. Then the shell's own tests here in tests/.
const suites = [];
for (const m of fs.readdirSync(path.join(ROOT, 'modules')).sort()) {
  const dir = path.join('modules', m, 'tests');
  if (!fs.existsSync(path.join(ROOT, dir))) continue;
  for (const f of fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.cjs')).sort()) {
    const name = m + ' ' + f.replace('.cjs', ''), file = path.join(dir, f);
    if (f.startsWith('e2e')) suites.push([name, file, 'playwright']);
    else {
      suites.push([name, file]);
      if (f.startsWith('unit')) {
        suites.push([name + ' (New York time)', file, null, { TZ: 'America/New_York' }]);
        suites.push([name + ' (Manila time)', file, null, { TZ: 'Asia/Manila' }]);
        suites.push([name + ' (Halifax time)', file, null, { TZ: 'America/Halifax' }]); // the owner's zone (DST ends early Nov)
      }
    }
  }
}
const TZ_SHELL = ['sync.cjs', 'cloud-answer.cjs', 'dates.cjs'];
for (const f of fs.readdirSync(__dirname).filter((f) => f.endsWith('.cjs') && f !== 'run-all.cjs').sort()) {
  suites.push(['shell ' + f.replace('.cjs', ''), path.join('tests', f), f.startsWith('e2e') ? 'playwright' : null]);
  // Local-day logic (backup age, newest data day, stuck sheet rows, date helpers) also east and west of UTC (task 507)
  if (TZ_SHELL.includes(f)) {
    suites.push(['shell ' + f.replace('.cjs', '') + ' (Halifax time)', path.join('tests', f), null, { TZ: 'America/Halifax' }]);
    suites.push(['shell ' + f.replace('.cjs', '') + ' (Manila time)', path.join('tests', f), null, { TZ: 'Asia/Manila' }]);
  }
}

function runSuite([name, file, , env]) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    let out = '', err = '', timedOut = false, settled = false;
    const finish = (code) => {
      if (settled) return; settled = true;
      clearTimeout(timer);
      const ok = !timedOut && code === 0;
      const ms = ((Date.now() - t0) / 1000).toFixed(1);
      console.log((ok ? 'PASS ' : 'FAIL ') + name + ' (' + ms + ' s)');
      // 885: speed suites print their timings too, so a slow drift shows in the logs before it fails
      if (ok && /(^|[\\/])(e2e-)?perf\.cjs$/.test(file)) out.split('\n').filter((l) => /\d ms\b/.test(l) && !/^\s*(\.\.|ok) (\d+: |no |each |Home )/.test(l)).slice(0, 24).forEach((l) => console.log('     ' + l.trim()));
      if (!ok) {
        if (timedOut) err += '\n[timed out after 300s]';
        console.log(out.slice(-3000) + err.slice(-3000));
      }
      resolve(ok);
    };
    const child = spawn(process.execPath, [path.join(ROOT, file)], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: Object.assign({}, process.env, env || {})
    });
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => { err += '\n' + (e && e.message || e); finish(1); });
    child.on('close', (code) => finish(code));
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, 300000);
  });
}

(async () => {
  const ready = [], solo = [];
  for (const s of suites) {
    const [name, file, needs] = s;
    if (needs) { try { require.resolve(needs); } catch (e) { console.log('-- ' + name + ': skipped (' + needs + ' not installed)'); continue; } }
    const base = path.basename(file);
    if (base === 'perf.cjs' || base === 'e2e-perf.cjs') solo.push(s);
    else ready.push(s);
  }
  const weight = ([, file]) => {
    const b = path.basename(file);
    if (b === 'e2e-a11y-new.cjs' || b === 'validate-fuzz.cjs' || b === 'storage-size.cjs' || b === 'e2e-short.cjs') return 0;
    if (b.startsWith('e2e') || b === 'pc.cjs' || b === 'java.cjs' || b === 'cloud-answer.cjs') return 1;
    return 2;
  };
  ready.sort((a, b) => weight(a) - weight(b));
  const seq = process.argv.includes('--seq');
  const workers = seq ? 1 : Math.min(2, Math.max(1, os.cpus().length));
  let idx = 0, failed = 0, ran = 0;
  async function worker() {
    while (idx < ready.length) {
      const s = ready[idx++];
      const ok = await runSuite(s);
      ran++;
      if (!ok) failed++;
    }
  }
  await Promise.all(Array.from({ length: Math.min(workers, Math.max(1, ready.length)) }, worker));
  // Run latency/perf suites strictly solo after workers drain so CPU load never skews timing
  for (const s of solo) {
    const ok = await runSuite(s);
    ran++;
    if (!ok) failed++;
  }
  console.log(failed ? failed + ' of ' + ran + ' suites failed' : 'all ' + ran + ' suites passed');
  process.exit(failed ? 1 : 0);
})();

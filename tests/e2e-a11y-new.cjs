/* Accessibility of the newest bits (Move rest days, 2-a-week offer & area filter, Faith prayer search/undo, Calm recent
   sessions, Tagalog review recap, word search & build chips, Parenting search & worked tips, #me-sheet): tap targets
   at least 44 px at text size 1.0 and 1.3, nothing wider than the phone, AA text contrast in light and dark
   (night is dim on purpose: >= 3). */
'use strict';
const assert = require('assert');
const W = require('./lib/web.cjs');
const A = require('./lib/a11y.cjs');
(async () => {
  const t = await W.open({ time: new Date(2026, 10, 23, 10, 0) });
  const { page, base } = t;
  await page.addInitScript(() => {
    window.__drive = {
      configured: true, name: 'wellness-sync.json', lastSync: Date.UTC(2026, 10, 22, 15, 0),
      error: 'Google Drive refused writes', answersConfigured: false, answersName: '',
      answersError: 'Could not read wellness-answers'
    };
    window.__pcPaired = false;
    window.__voice = {
      english: 'nice', tagalog: 'nice', kokoro: 'missing', tagalogVoice: 'missing', downloading: '',
      sid: 0, pcVoice: false, last: 'Phone voice', error: 'Could not reach your PC for the Filipino voice',
      speakers: [{ sid: 0, name: 'Nicole (soft, calm)' }, { sid: 1, name: 'Heart (warm)' }]
    };
    window.__update = {
      version: '0.1.20261124.1648', checked: Date.UTC(2026, 10, 23, 9, 0),
      allowed: false, ready: true, readyName: '0.1.20261125.0700', busy: false, error: 'GitHub timed out earlier'
    };
    window.FCAndroid = {
      pcStatus: () => JSON.stringify(window.__pcs ? { paired: true, host: window.__pcs[0].host, name: window.__pcs[0].name, pcs: window.__pcs }
        : window.__pcPaired ? { paired: true, host: '192.168.1.20', name: 'Home PC' } : { paired: false }),
      pcRequest: (id) => Promise.resolve().then(() => window.FCPcDone && window.FCPcDone(id, false, 'offline')),
      voiceStatus: () => JSON.stringify(window.__voice),
      voiceSet: () => {}, voiceDownload: () => {},
      updateStatus: () => JSON.stringify(window.__update),
      updateCheck: () => {}, updateAllow: () => {}, updateInstall: () => {},
      syncStatus: () => JSON.stringify({
        configured: window.__drive.configured, name: window.__drive.name, lastSync: window.__drive.lastSync,
        error: window.__drive.error, busy: false,
        answersConfigured: window.__drive.answersConfigured, answersName: window.__drive.answersName,
        answersError: window.__drive.answersError
      }),
      syncPick: () => {}, syncPickRestore: () => {}, syncPickAnswers: () => {},
      syncForgetAnswers: () => {}, syncForget: () => {},
      syncRead: (id) => Promise.resolve().then(() => window.FCSyncDone && window.FCSyncDone(id, true, '')),
      syncReadAnswers: (id) => Promise.resolve().then(() => window.FCSyncDone && window.FCSyncDone(id, false, window.__drive.answersError)),
      syncWrite: (id) => Promise.resolve().then(() => window.FCSyncDone && window.FCSyncDone(id, false, window.__drive.error))
    };
  });
  await page.goto(base + '#home');
  const look = (ts, theme) => page.evaluate(([ts, theme]) => localStorage.setItem('wl.shell.v1', JSON.stringify({ theme, textSize: ts, since: '2026-10-01T12:00:00.000Z' })), [ts, theme]);
  const seed = () => page.evaluate(() => {
    localStorage.setItem('wl.workout.v1', JSON.stringify({
      equipment: 'fixed10', weights: {}, history: [], next: {},
      sessions: [{
        id: 's1', date: '2026-11-20', day: 'A', start: '2026-11-20T12:00:00.000Z', end: '2026-11-20T12:25:00.000Z',
        sets: [
          { i: 0, ex: 'Bulgarian Split Squats', n: 1, val: 12, w: 10, at: '2026-11-20T12:05:00.000Z' },
          { i: 1, ex: 'Pushups', n: 1, val: 10, w: null, at: '2026-11-20T12:10:00.000Z' },
          { i: 5, ex: 'Plank', n: 1, val: 50, w: null, at: '2026-11-20T12:18:00.000Z' }
        ]
      }],
      rest: { '2026-11-04': { why: 'Busy day', at: '2026-11-04T12:00:00.000Z' }, '2026-11-11': { why: 'Busy day', at: '2026-11-11T12:00:00.000Z' } }
    }));
    const words = [
      ['salamat', 'thank you', 1, 1], ['tubig', 'water', 1, 1], ['opo', 'yes (polite)', 3, 0],
      ['kumusta', 'how are you', 2, 0], ['mahal', 'love', 3, 0], ['bata', 'child', 2, 0],
      ['nanay', 'mother', 3, 0], ['tatay', 'father', 3, 0], ['kain', 'eat', 1, 0], ['tulog', 'sleep', 2, 0]
    ];
    const cards = {};
    words.forEach(([tl, en, box, wrong]) => {
      cards[tl] = { en, box, due: wrong ? '2026-11-17' : '2026-11-28', seen: 2, right: wrong ? 0 : 2, wrong, from: '2026-11-11/1' };
    });
    localStorage.setItem('wl.tagalog.v1', JSON.stringify({
      packs: {}, done: {}, cards, answers: [], reviews: [],
      source: 'https://raw.githubusercontent.com/braedenruff2/wellness/main/modules/tagalog/packs/',
      lastCheck: '2026-11-23T08:00:00.000Z', settings: { slow: true }
    }));
    localStorage.setItem('wl.todo.v1', JSON.stringify({
      tasks: [
        { id: 't1', text: 'Call dentist', due: '2026-11-20', repeat: null, at: '09:00', done: null, created: '2026-11-18T12:00:00.000Z' },
        { id: 't2', text: 'Send forms', due: '2026-11-21', repeat: null, at: null, done: null, created: '2026-11-18T13:00:00.000Z' },
        { id: 't3', text: 'Order filters', due: '2026-11-22', repeat: null, at: null, done: null, created: '2026-11-18T14:00:00.000Z' },
        { id: 't4', text: 'Take bins out', due: '2026-11-23', repeat: 'weekly', at: '19:00', done: null, created: '2026-11-19T12:00:00.000Z' },
        { id: 't5', text: 'Buy diapers', due: '2026-11-22', repeat: null, at: null, done: '2026-11-22T14:00:00.000Z', created: '2026-11-21T12:00:00.000Z' }
      ]
    }));
    localStorage.setItem('fc.v1', JSON.stringify({
      done: { 1: '2026-11-23' },
      journal: [
        { id: 'j1', at: '2026-11-22T09:00:00.000Z', kind: 'journal', text: 'Quiet morning before everyone woke up.' },
        { id: 'j2', at: '2026-11-21T20:00:00.000Z', kind: 'awe', text: 'Clear stars over the bay on the evening walk.' },
        { id: 'j3', at: '2026-11-20T12:00:00.000Z', kind: 'gratitude', text: 'A warm mug of coffee and a long nap.' },
        { id: 'j4', at: '2026-11-19T18:00:00.000Z', kind: 'journal', text: 'Good talk with family after dinner.' },
        { id: 'j5', at: '2026-11-18T08:00:00.000Z', kind: 'gratitude', text: 'Friends dropping by with soup.' },
        { id: 'j6', at: '2026-11-17T15:00:00.000Z', kind: 'awe', text: 'Her first real belly laugh.' }
      ],
      sessions: [],
      prayers: [
        { id: 'p1', at: '2026-11-18T10:00:00.000Z', text: 'Patience on hard mornings', answered: null },
        { id: 'p2', at: '2026-11-17T10:00:00.000Z', text: 'Safe drive home', answered: '2026-11-20T10:00:00.000Z', note: 'Arrived safely' },
        { id: 'p3', at: '2026-11-16T10:00:00.000Z', text: 'Good sleep tonight', answered: null },
        { id: 'p4', at: '2026-11-15T10:00:00.000Z', text: 'Strength for the week', answered: null },
        { id: 'p5', at: '2026-11-14T10:00:00.000Z', text: 'Peace at dinner', answered: null },
        { id: 'p6', at: '2026-11-13T10:00:00.000Z', text: 'Gratitude for friends', answered: null }
      ],
      settings: { minutes: 5, bell: true, voice: true, rate: 0.9, daily: false }
    }));
    localStorage.setItem('wl.calm.v1', JSON.stringify({
      sessions: [
        { id: 'reset', date: '2026-11-22', mins: 1, before: 4, after: 2, at: '2026-11-22T20:00:00.000Z' },
        { id: 'slow', date: '2026-11-21', mins: 5, before: 3, after: 2, at: '2026-11-21T20:00:00.000Z' }
      ],
      settings: { minutes: 5, voice: true, tick: false }
    }));
    const hist = Array.from({ length: 21 }, (_, i) => ({
      id: 'h' + i, at: new Date(Date.UTC(2026, 10, 12, 12 + i * 11, 0)).toISOString(), skill: 'Staying calm', age: '15 months',
      title: 'Moment ' + (i + 1), scenario: 'Scenario ' + (i + 1), answer: 'My answer',
      result: { score: 8, verdict: 'Steady', good: ['Calm'], improve: [], better: '', why: '', practice: i === 20 ? 'Pause and name the feeling' : '', sources: [] }
    }));
    localStorage.setItem('wl.coach.v1', JSON.stringify({
      child: { name: 'Baby', birth: '2025-08-01', can: [] }, current: null, history: hist, pending: null, realDraft: '', autoTried: '2026-11-23',
      teach: { spoon: 'doing' }, teachAt: { spoon: '2026-10-25' }
    }));
    localStorage.setItem('wl.me.v1', JSON.stringify({
      checkins: {
        '2026-11-19': { at: '2026-11-19T12:00:00.000Z', sleep: '7 h+', wakes: '0', energy: 'Good', mood: 'Good', day: 'Good' },
        '2026-11-20': { at: '2026-11-20T12:00:00.000Z', sleep: '5–6 h', wakes: '2', energy: 'OK', mood: 'OK', day: 'Mixed' },
        '2026-11-21': { at: '2026-11-21T12:00:00.000Z', sleep: '6–7 h', wakes: '1', energy: 'Good', mood: 'Good', day: 'Good' },
        '2026-11-22': { at: '2026-11-22T12:00:00.000Z', sleep: '4–5 h', wakes: '3+', energy: 'Low', mood: 'OK', day: 'Hard', note: 'Teething night' }
      },
      skipped: {},
      plan: { at: '2026-11-22T12:00:00.000Z', headline: 'Steady week', parts: { home: { focus: 'Protect one nap-time rest', why: 'short sleep' } }, check: 'How did your energy feel?' },
      feedback: [
        { id: 'f1', at: '2026-11-22T12:00:00.000Z', date: '2026-11-22', part: 'coach', kind: 'after', about: 'tip:h20', a: { tried: 'It worked' } },
        { id: 'calm/after/slow@a', at: new Date(2026, 10, 21, 14, 0).toISOString(), date: '2026-11-21', part: 'calm', kind: 'after', about: 'slow@a', a: { helped: 'A bit' } },
        { id: 'calm/after/slow@b', at: new Date(2026, 10, 21, 15, 0).toISOString(), date: '2026-11-21', part: 'calm', kind: 'after', about: 'slow@b', a: { helped: 'Not really' } },
        { id: 'calm/after/sleep@r', at: new Date(2026, 10, 22, 22, 20).toISOString(), date: '2026-11-22', part: 'calm', kind: 'after', about: 'sleep@r', a: { helped: 'Not really', block: ['Mind racing'] } }
      ]
    }));
    localStorage.setItem('wl.sync.v1', JSON.stringify({
      requests: [{ id: 'q1', task: 'advice', input: { question: 'How to pace workouts this week?' }, at: '2026-11-23T12:00:00.000Z' }],
      answers: {}, acked: []
    }));
    localStorage.setItem('wl.pc.v1', JSON.stringify({
      sent: {}, lastSync: '2026-11-22T18:00:00.000Z', lastSent: 4,
      lastError: 'PC did not answer', lastErrorAt: '2026-11-23T09:00:00.000Z',
      journalText: false, cloud: { q1: { task: 'advice', at: '2026-11-23T12:00:00.000Z' } }
    }));
    if (window.WL && WL.modules) Object.keys(WL.modules).forEach((k) => { if (WL.modules[k].reload) WL.modules[k].reload(); });
  });
  const small = (sel) => A.smallTargets(page, sel);
  const contrast = (root = '#view') => A.contrast(page, root);
  // SVG chart labels: their colour is `fill`, against the card behind the chart
  const svgContrast = (sel) => A.svgContrast(page, sel);
  async function openBuildExercise() {
    await page.goto(base + '#tagalog/l/2026-11-18/1'); await page.reload(); await page.waitForSelector('#tl-ex');
    for (let step = 0; step < 8; step++) {
      if (await page.locator('#tl-built').count()) break;
      if (await page.locator('#tl-ex .opt').count()) await page.click('#tl-ex .opt');
      else if (await page.locator('#tl-in').count()) { await page.fill('#tl-in', 'opo'); await page.click('#tl-check'); }
      await page.click('#tl-next');
    }
    await page.waitForSelector('#tl-built');
    await page.locator('#tl-ex .word').first().click();
    await page.waitForSelector('#tl-built .built-w');
  }
  for (const ts of [1, 1.3]) {
    await t.step('text size ' + ts + ': Move sore card, rest chips, 2-a-week offer, rest card Undo', async () => {
      await look(ts, 'light'); await seed(); await page.goto(base + '#workout'); await page.reload(); await page.waitForSelector('#wo-two'); await page.waitForSelector('#wo-sore');
      assert.deepStrictEqual(await small('#wo-sore button, #wo-two button'), []);
      await page.click('#wo-rest summary');
      assert.deepStrictEqual(await small('[data-rest]'), []);
      const sh = await page.$eval('#wo-rest summary', (e) => Math.round(e.getBoundingClientRect().height));
      assert.ok(sh >= 44, 'the "Not training today?" opener is easy to tap: ' + sh);
      await page.click('[data-rest="Tired"]');
      assert.deepStrictEqual(await small('#wo-rest button'), []);
      await t.noOverflow(['#workout']);
    });
    await t.step('text size ' + ts + ': Move Progress #wo-4w, #wo-areas & Setup checkboxes', async () => {
      await page.goto(base + '#workout/history'); await page.waitForSelector('#wo-areas'); await page.waitForSelector('#wo-4w'); await page.waitForSelector('#wo-chart-card');
      assert.deepStrictEqual(await small('#wo-areas button, #wo-chart-ex, #wo-chart-card button, #wo-chart-card a, .wo-ex button'), []);
      await t.noOverflow(['#workout/history']);
      await page.goto(base + '#workout/settings'); await page.waitForSelector('[data-hard]'); await page.waitForSelector('#wo-age');
      assert.deepStrictEqual(await small('#wo-age, #wo-age-save, label.row'), []);
      assert.deepStrictEqual(await small('[data-eq], [data-target], label[for="wo-csv"]'), []);
      const hardSideBySide = await page.evaluate(() => Array.from(document.querySelectorAll('[data-hard]')).every((cb) => {
        const sp = cb.nextElementSibling;
        return !!(sp && sp.getBoundingClientRect().left > cb.getBoundingClientRect().left);
      }));
      assert.ok(hardSideBySide, '#workout/settings [data-hard] checkboxes sit beside their label text');
      await t.noOverflow(['#workout/settings']);
    });
    await t.step('text size ' + ts + ': Faith journal tabs/#j-search/.del, #p-search/.p-undo & #faith/settings', async () => {
      await page.goto(base + '#faith/journal'); await page.waitForSelector('#j-search');
      assert.deepStrictEqual(await small('.tabs2 button, #add-entry, #j-search, #j-list .del'), []);
      await t.noOverflow(['#faith/journal']);
      await page.goto(base + '#journal'); await page.waitForSelector('#j-search');
      assert.deepStrictEqual(await small('.tabs2 button, #add-entry, #j-search, #j-list .del, #j-export-text, a[href="#faith/prayers"]'), []);
      await t.noOverflow(['#journal']);
      await page.goto(base + '#faith/prayers'); await page.waitForSelector('#p-search');
      assert.deepStrictEqual(await small('#p-search, .p-undo, .answered, .pdel'), []);
      await t.noOverflow(['#faith/journal/prayers']);
      await page.goto(base + '#faith/settings'); await page.waitForSelector('#fc-export-text');
      assert.deepStrictEqual(await small('[data-set], #test-voice, #fc-export-text, a[href="#settings"]'), []);
      await t.noOverflow(['#faith/settings']);
      await page.goto(base + '#faith/day/2'); await page.waitForSelector('a[href="#faith/path"]');
      assert.deepStrictEqual(await small('a[href="#faith/path"]'), []);
      await t.noOverflow(['#faith/day/2']);
      await page.clock.setSystemTime(new Date(2026, 10, 23, 22, 30));
      await page.goto(base + '#faith/today'); await page.waitForSelector('.done-banner a'); await page.waitForSelector('#fc-ahead');
      assert.deepStrictEqual(await small('.done-banner a'), []);
      await t.noOverflow(['#faith/today']);
      await page.goto(base + '#faith/day/2'); await page.waitForSelector('#fc-short-wrap'); await page.waitForSelector('#fc-short');
      assert.deepStrictEqual(await small('#fc-short-wrap a, #fc-short-wrap button, #pray-card a, #pray-card summary, a[href="#faith/path"]'), []);
      await t.noOverflow(['#faith/day/2']);
      await page.clock.setSystemTime(new Date(2026, 10, 23, 10, 0));
      // Post-day-120 completion screen: Pray now, Read the path, and Walk the path again
      const savedFc = await page.evaluate(() => localStorage.getItem('fc.v1'));
      await page.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('fc.v1'));
        s.done = {}; for (let k = 1; k <= 120; k++) s.done[k] = '2026-11-22';
        localStorage.setItem('fc.v1', JSON.stringify(s));
        if (window.WL && WL.modules.faith) WL.modules.faith.reload();
      });
      await page.goto(base + '#faith/today'); await page.waitForSelector('#fc-post-links'); await page.waitForSelector('#walk-again');
      assert.deepStrictEqual(await small('#fc-post-links a, #walk-again'), []);
      await t.noOverflow(['#faith/today']);
      await page.evaluate((raw) => { localStorage.setItem('fc.v1', raw); if (window.WL && WL.modules.faith) WL.modules.faith.reload(); }, savedFc);
    });
    await t.step('text size ' + ts + ': Calm #c-recent, #c-racing, #c-all-modal, #c-settings, #me-sheet, and session start/after chips', async () => {
      await page.clock.setSystemTime(new Date(2026, 10, 23, 22, 30));
      await page.goto(base + '#calm'); await page.waitForSelector('#c-recent'); await page.waitForSelector('#c-racing'); await page.waitForSelector('#c-all-open'); await page.waitForSelector('#c-settings');
      await page.click('#c-settings summary');
      assert.deepStrictEqual(await small('#c-settings summary, #c-goal button, #c-all-open, #c-recent summary, #c-racing a, a[href="#faith/pray"]'), []);
      await page.click('#c-all-open'); await page.waitForSelector('#c-all-modal');
      assert.deepStrictEqual(await small('#c-all-modal button'), []);
      const allOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(allOverflow <= 2, '#calm #c-all-modal overflow ' + allOverflow + 'px');
      await page.click('#c-all-x');
      await page.click('#c-recent summary');
      await page.click('[data-me-fit]');
      await page.waitForSelector('#me-sheet');
      assert.deepStrictEqual(await small('#me-sheet button, #me-note'), []);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 2, '#calm with #c-recent, #c-racing and #me-sheet overflow ' + overflow + 'px');
      await page.clock.setSystemTime(new Date(2026, 10, 23, 10, 0));
      await page.goto(base + '#calm/s/slow'); await page.waitForSelector('#c-len'); await page.waitForSelector('#c-before');
      assert.deepStrictEqual(await small('#c-len button, #c-before button, #c-pp, #c-end'), []);
      const startOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(startOverflow <= 2, '#calm/s/slow start overflow ' + startOverflow + 'px');
      await page.click('#c-len [data-len="10"]');
      await page.click('#c-before [data-r="4"]');
      await page.click('#c-pp');
      await page.clock.fastForward(10 * 60000 + 2000); await page.clock.runFor(1000);
      await page.waitForSelector('#c-after:not([hidden])');
      assert.deepStrictEqual(await small('#c-after button'), []);
      const afterOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(afterOverflow <= 2, '#calm/s/slow after overflow ' + afterOverflow + 'px');
      await page.click('#c-save');
      await page.waitForSelector('#c-today a.link');
      assert.deepStrictEqual(await small('#c-today a.link, a[href="#faith/pray"]'), []);
      await page.clock.setSystemTime(new Date(2026, 10, 23, 10, 0));
    });
    await t.step('text size ' + ts + ': Tagalog #tl-voice-nudge, review recap, #tl-word-search, and #tl-built .built-w', async () => {
      await page.goto(base + '#tagalog'); await page.waitForSelector('#tl-voice-nudge');
      assert.deepStrictEqual(await small('#tl-voice-nudge a'), []);
      await t.noOverflow(['#tagalog']);
      await page.goto(base + '#tagalog/words'); await page.waitForSelector('#tl-word-search');
      assert.deepStrictEqual(await small('#tl-word-search, #tl-hard button, #tl-all button, #tl-practise-hard'), []);
      await t.noOverflow(['#tagalog/words']);
      await openBuildExercise();
      assert.deepStrictEqual(await small('#tl-built .built-w, #tl-ex .word, #tl-clear, #tl-check'), []);
      const buildOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(buildOverflow <= 2, 'Tagalog build overflow ' + buildOverflow + 'px');
      await page.goto(base + '#tagalog/review'); await page.reload(); await page.waitForSelector('#tl-show');
      for (let n = 0; n < 2; n++) { await page.click('#tl-show'); await page.clock.runFor(450); await page.click('#tl-no'); }
      await page.waitForSelector('#tl-missed');
      assert.deepStrictEqual(await small('#tl-missed button'), []);
      await t.noOverflow(['#tagalog/review']);
      await page.goto(base + '#tagalog/settings'); await page.waitForSelector('#tl-src'); await page.waitForSelector('#tl-slow');
      assert.deepStrictEqual(await small('#tl-src, #tl-save-src, #tl-fetch, #tl-send, #tl-slow'), []);
      await t.noOverflow(['#tagalog/settings']);
    });
    await t.step('text size ' + ts + ': To-do #td-new, #td-move, #td-showdone & #td-sheet controls', async () => {
      await page.goto(base + '#todo'); await page.waitForSelector('#td-new'); await page.waitForSelector('#td-move'); await page.waitForSelector('#td-showdone');
      assert.deepStrictEqual(await small('#td-new, #td-form button, #td-move, #td-showdone, [data-tick], [data-more]'), []);
      await page.click('[data-more="t1"]'); await page.waitForSelector('#td-sheet');
      assert.deepStrictEqual(await small('#td-sheet input, #td-sheet button'), []);
      const tdOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(tdOverflow <= 2, '#todo with #td-sheet overflow ' + tdOverflow + 'px');
      await page.click('#td-cancel');
      await t.noOverflow(['#todo']);
    });
    await t.step('text size ' + ts + ': Parenting #co-can-nudge, #co-cloud, #co-teach-modal, #co-hist-search, #co-hist-more, #co-worked, #coach/setup & #coach/h/:id Back', async () => {
      await page.goto(base + '#coach'); await page.waitForSelector('#co-can-nudge'); await page.waitForSelector('#co-cloud'); await page.waitForSelector('#co-teach-open'); await page.waitForSelector('#co-hist-search'); await page.waitForSelector('#co-worked'); await page.waitForSelector('#co-hist-more');
      assert.deepStrictEqual(await small('#co-can-nudge a, #co-cloud a, a[href="#coach/setup"], #co-teach-open, #co-hist-search, #co-hist-more'), []);
      await page.click('#co-teach-open'); await page.waitForSelector('#co-teach-modal .co-teach-nudge');
      assert.deepStrictEqual(await small('#co-teach button, #co-teach summary'), []);
      const mOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(mOverflow <= 2, '#coach #co-teach-modal overflow ' + mOverflow + 'px');
      await page.click('#co-teach-x');
      await t.noOverflow(['#coach']);
      await page.goto(base + '#coach/setup'); await page.waitForSelector('#co-name'); await page.waitForSelector('#co-birth'); await page.waitForSelector('#co-can'); await page.waitForSelector('#co-can-note'); await page.waitForSelector('#co-save');
      assert.deepStrictEqual(await small('#co-name, #co-birth, #co-can button, #co-can-note, #co-save, a[href="#coach"]'), []);
      await t.noOverflow(['#coach/setup']);
      await page.goto(base + '#coach/h/h20'); await page.waitForSelector('a[href="#coach"]');
      assert.deepStrictEqual(await small('a[href="#coach"]'), []);
      await t.noOverflow(['#coach/h/h20']);
    });
    await t.step('text size ' + ts + ': #me check-in, weekly plan, failed-plan retry & 14-day trend bars', async () => {
      await page.goto(base + '#me'); await page.waitForSelector('#me-ck'); await page.waitForSelector('#me-plan'); await page.waitForSelector('#me-trend');
      assert.deepStrictEqual(await small('#me-ck button, #me-ck-note, #me-plan'), []);
      await t.noOverflow(['#me']);
      // Weekly-plan failed retry state on #me
      await page.evaluate(() => {
        const m = JSON.parse(localStorage.getItem('wl.me.v1'));
        m.plan = null; m.planTried = '2026-11-23';
        localStorage.setItem('wl.me.v1', JSON.stringify(m));
        WL.modules.me.reload();
      });
      await page.goto(base + '#home'); await page.goto(base + '#me');
      await page.waitForSelector('#me-plan-failed'); await page.waitForSelector('#me-plan');
      assert.deepStrictEqual(await small('#me-ck button, #me-ck-note, #me-plan'), []);
      await t.noOverflow(['#me']);
      await seed();
    });
    await t.step('text size ' + ts + ': Settings Voice, App updates, Drive sync errors, Home #wl-sync-nudge & Link unpaired #lk-advice-card', async () => {
      await page.evaluate(() => { window.__update.allowed = false; window.__update.ready = true; });
      await page.goto(base + '#settings'); await page.waitForSelector('#wl-sync-err'); await page.waitForSelector('#wl-sync-ans-err');
      await page.waitForSelector('#wl-voice'); await page.waitForSelector('#wl-update');
      assert.deepStrictEqual(await small('#wl-sync button, #wl-voice button, #wl-sid, #wl-voice label.row, #wl-update button, #view > p a.link'), []);
      const pcvSideBySide = await page.evaluate(() => {
        const cb = document.getElementById('wl-pcv'), sp = cb && cb.nextElementSibling;
        return !!(cb && sp && sp.getBoundingClientRect().left > cb.getBoundingClientRect().left);
      });
      assert.ok(pcvSideBySide, '#wl-pcv checkbox sits beside its label text without wrapping onto a separate line');
      await t.noOverflow(['#settings']);
      await page.evaluate(() => { window.__update.allowed = true; window.FCUpdateState && window.FCUpdateState(); });
      await page.waitForSelector('#wl-install');
      assert.deepStrictEqual(await small('#wl-update button'), []);
      await t.noOverflow(['#settings']);
      await page.evaluate(() => { window.__update.allowed = false; });
      await page.goto(base + '#home'); await page.waitForSelector('#wl-sync-nudge');
      assert.deepStrictEqual(await small('#wl-sync-nudge a, #wl-sync-nudge button'), []);
      await t.noOverflow(['#home']);
      // Also check #wl-sync-nudge with 0 waiting requests (includes the "Not now" link button)
      await page.evaluate(() => { WL.driveSync.cancelRequest('q1'); });
      await page.goto(base + '#settings'); await page.goto(base + '#home'); await page.waitForSelector('#wl-sync-later');
      assert.deepStrictEqual(await small('#wl-sync-nudge a, #wl-sync-nudge button'), []);
      await t.noOverflow(['#home']);
      // Also check #wl-backup nudge on Home (Drive sync stopped 20 days ago, answers sheet configured)
      await page.evaluate(() => {
        window.__drive.answersConfigured = true;
        window.__drive.lastSync = Date.UTC(2026, 10, 1, 12, 0);
      });
      await page.goto(base + '#settings'); await page.goto(base + '#home'); await page.waitForSelector('#wl-backup');
      assert.deepStrictEqual(await small('#wl-backup a'), []);
      await t.noOverflow(['#home']);
      // 854: synced lately, the answers sheet set but unreadable (not the Doc): the Doc card, same tap sizes
      await page.evaluate(() => { window.__drive.lastSync = Date.now(); });
      await page.goto(base + '#settings'); await page.goto(base + '#home');
      await page.waitForSelector('#wl-sync-nudge');
      assert.ok(/wellness-answers-doc/.test(await page.textContent('#wl-sync-nudge')));
      assert.deepStrictEqual(await small('#wl-sync-nudge a, #wl-sync-nudge button'), []);
      await t.noOverflow(['#home']);
      await page.evaluate(() => { window.__drive.answersConfigured = false; window.__drive.lastSync = Date.UTC(2026, 10, 22, 15, 0); });
      // Restore queued request and check unpaired Drive-sync #lk-advice-card on #link
      await page.evaluate(() => { window.__pcPaired = false; WL.driveSync.enqueue('advice', { question: 'How to pace workouts this week?' }, 'q1'); });
      await page.goto(base + '#link'); await page.waitForSelector('#lk-advice-card'); await page.waitForSelector('#lk-queued');
      assert.deepStrictEqual(await small('#lk-advice-card button, #lk-advice-card textarea'), []);
      await t.noOverflow(['#link']);
      // Paired #link controls: #lk-sync, #lk-test, #lk-more, #lk-forget
      await page.evaluate(() => { window.__pcPaired = true; });
      await page.goto(base + '#home'); await page.goto(base + '#link');
      await page.waitForSelector('#lk-sync'); await page.waitForSelector('#lk-test'); await page.waitForSelector('#lk-more'); await page.waitForSelector('#lk-forget');
      assert.deepStrictEqual(await small('#lk-sync, #lk-test, #lk-more, #lk-forget, #lk-advice-card button, label.row'), []);
      const jtSideBySide = await page.evaluate(() => {
        const cb = document.getElementById('lk-jt'), sp = cb && cb.nextElementSibling;
        return !!(cb && sp && sp.getBoundingClientRect().left > cb.getBoundingClientRect().left);
      });
      assert.ok(jtSideBySide, '#lk-jt checkbox sits beside its label text without wrapping');
      await t.noOverflow(['#link']);
      await page.evaluate(() => { window.__pcPaired = false; });
    });
  }
  for (const theme of ['light', 'dark', 'night']) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step(theme + ': text contrast on Move, Progress, Faith prayers, Calm/#me-sheet, Tagalog words/build, Parenting, Settings/Home/Link sync states', async () => {
      await look(1, theme); await seed(); await page.goto(base + '#workout'); await page.reload(); await page.waitForSelector('#wo-two'); await page.waitForSelector('#wo-sore');
      await page.click('#wo-rest summary');
      assert.deepStrictEqual((await contrast('#wo-sore')).filter((x) => x.r < min), [], theme + ' #wo-sore');
      assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' #workout');
      await page.goto(base + '#workout/history'); await page.waitForSelector('#wo-areas'); await page.waitForSelector('#wo-4w');
      assert.deepStrictEqual((await contrast('#wo-4w')).filter((x) => x.r < min), [], theme + ' #wo-4w');
      assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' #workout/history');
      for (const sel of ['#wo-weekly-chart text', '#wo-ex-svg text']) {
        const lbl = await svgContrast(sel);
        if (sel.startsWith('#wo-weekly')) assert.ok(lbl.length >= 8, 'weekly chart has its labels: ' + lbl.length);
        assert.deepStrictEqual(lbl.filter((x) => x.r < min), [], theme + ' ' + sel);
      }
      assert.deepStrictEqual((await contrast('#wo-chart-card')).filter((x) => x.r < min), [], theme + ' #wo-chart-card (incl. #wo-bench-note)');
      // Task 312: age-group benchmark reference line & bracket label on both rep-based (Pushups) and time-based (Plank) graphs
      await page.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('wl.workout.v1'));
        s.age = 34;
        localStorage.setItem('wl.workout.v1', JSON.stringify(s));
        WL.modules.workout.reload();
      });
      await page.goto(base + '#workout'); await page.goto(base + '#workout/history'); await page.waitForSelector('#wo-ex-svg .wo-ref-lbl');
      assert.ok((await page.textContent('#wo-ex-svg .wo-ref-lbl')).includes('Age 30–39 avg: 19 reps'), theme + ' Pushups ref label');
      assert.deepStrictEqual((await svgContrast('#wo-ex-svg text')).filter((x) => x.r < min), [], theme + ' #wo-ex-svg (Pushups with age)');
      assert.deepStrictEqual((await contrast('#wo-chart-card')).filter((x) => x.r < min), [], theme + ' #wo-chart-card (Pushups with age)');
      await page.selectOption('#wo-chart-ex', 'Plank');
      assert.ok((await page.textContent('#wo-ex-svg .wo-ref-lbl')).includes('Age 30–39 avg: 55 sec'), theme + ' Plank ref label');
      assert.deepStrictEqual((await svgContrast('#wo-ex-svg text')).filter((x) => x.r < min), [], theme + ' #wo-ex-svg (Plank with age)');
      assert.deepStrictEqual((await contrast('#wo-chart-card')).filter((x) => x.r < min), [], theme + ' #wo-chart-card (Plank with age)');
      await page.goto(base + '#workout/settings'); await page.waitForSelector('[data-hard]');
      assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' #workout/settings');
      await page.goto(base + '#faith/journal'); await page.waitForSelector('#j-search');
      assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' #faith/journal');
      await page.goto(base + '#journal'); await page.waitForSelector('#j-search');
      assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' #journal');
      await page.evaluate(() => {
        const s = WisdomCore.defaults();
        WisdomCore.addZoomOut(s, { situation: 'He paused before replying.', assuming: 'Tiredness', nextStep: 'Breathe', feedback: { blindSpots: ['Check tone'], reframe: 'Long view' } }, new Date(2026, 10, 23, 10, 0));
        WisdomCore.addDecision(s, { choice: 'Keep a light weekly floor', expect: 'Less burnout', reviewDays: 14 }, new Date(2026, 10, 1, 10, 0));
        WisdomCore.addPrinciple(s, { text: 'Never solve big topics late at night', tag: 'Family' }, new Date(2026, 10, 22, 10, 0));
        WisdomCore.addPrinciple(s, { text: 'Ask one curious question first', tag: 'Parenting' }, new Date(2026, 10, 21, 10, 0));
        localStorage.setItem('wl.wisdom.v1', JSON.stringify(s));
        if (window.WL && WL.modules.journal) WL.modules.journal.reload();
      });
      for (const wh of ['#journal/wisdom/zoom', '#journal/wisdom/decisions', '#journal/wisdom/principles']) {
        await page.goto(base + wh); await page.waitForSelector('#w-modes');
        assert.deepStrictEqual(await small('#w-modes button, #view button'), [], theme + ' ' + wh + ' targets');
        assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' ' + wh);
        await t.noOverflow([wh]);
      }
      await page.goto(base + '#faith/prayers'); await page.waitForSelector('#p-search');
      assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' #faith/prayers');
      await page.goto(base + '#faith/settings'); await page.waitForSelector('#fc-export-text');
      assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' #faith/settings');
      await page.goto(base + '#faith/day/2'); await page.waitForSelector('a[href="#faith/path"]');
      assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' #faith/day/2');
      await page.clock.setSystemTime(new Date(2026, 10, 23, 22, 30));
      await page.goto(base + '#faith/today'); await page.waitForSelector('.done-banner');
      assert.deepStrictEqual((await contrast('.done-banner')).filter((x) => x.r < min), [], theme + ' .done-banner');
      await page.goto(base + '#faith/day/2'); await page.waitForSelector('#fc-short-wrap');
      assert.deepStrictEqual((await contrast('#fc-short-wrap')).filter((x) => x.r < min), [], theme + ' #fc-short-wrap');
      await page.clock.setSystemTime(new Date(2026, 10, 23, 10, 0));
      const savedFc = await page.evaluate(() => localStorage.getItem('fc.v1'));
      await page.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('fc.v1'));
        s.done = {}; for (let k = 1; k <= 120; k++) s.done[k] = '2026-11-22';
        localStorage.setItem('fc.v1', JSON.stringify(s));
        if (window.WL && WL.modules.faith) WL.modules.faith.reload();
      });
      await page.goto(base + '#faith/today'); await page.waitForSelector('#fc-post-links');
      assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' post-day-120 #faith/today');
      await page.evaluate((raw) => { localStorage.setItem('fc.v1', raw); if (window.WL && WL.modules.faith) WL.modules.faith.reload(); }, savedFc);
      await page.clock.setSystemTime(new Date(2026, 10, 23, 22, 30));
      await page.goto(base + '#calm'); await page.waitForSelector('#c-recent'); await page.waitForSelector('#c-racing');
      await page.click('#c-recent summary');
      await page.click('[data-me-fit]'); await page.waitForSelector('#me-sheet');
      assert.deepStrictEqual((await contrast('#c-recent')).filter((x) => x.r < min), [], theme + ' #c-recent');
      assert.deepStrictEqual((await contrast('#c-racing')).filter((x) => x.r < min), [], theme + ' #c-racing');
      assert.deepStrictEqual((await contrast('#me-sheet')).filter((x) => x.r < min), [], theme + ' #me-sheet');
      await page.keyboard.press('Escape');
      await page.click('#c-all-open'); await page.waitForSelector('#c-all-sheet .c-helped');
      assert.ok((await page.textContent('#c-all-sheet .c-helped')).includes('Helped 1 of 2 times'));
      assert.deepStrictEqual((await contrast('#c-all-sheet')).filter((x) => x.r < min), [], theme + ' #c-all-sheet');
      await page.click('#c-all-x');
      await page.clock.setSystemTime(new Date(2026, 10, 23, 10, 0));
      await page.goto(base + '#calm/s/slow'); await page.waitForSelector('#c-len'); await page.waitForSelector('#c-before');
      assert.deepStrictEqual((await contrast('#c-len')).filter((x) => x.r < min), [], theme + ' #c-len');
      assert.deepStrictEqual((await contrast('#c-before')).filter((x) => x.r < min), [], theme + ' #c-before');
      await page.click('#c-len [data-len="3"]');
      await page.click('#c-pp');
      await page.clock.fastForward(3 * 60000 + 2000); await page.clock.runFor(1000);
      await page.waitForSelector('#c-after:not([hidden])');
      assert.deepStrictEqual((await contrast('#c-after')).filter((x) => x.r < min), [], theme + ' #c-after');
      await page.click('#c-save');
      await page.clock.setSystemTime(new Date(2026, 10, 23, 10, 0));
      await page.goto(base + '#tagalog'); await page.waitForSelector('#tl-voice-nudge');
      assert.deepStrictEqual((await contrast('#tl-voice-nudge')).filter((x) => x.r < min), [], theme + ' #tl-voice-nudge');
      await page.goto(base + '#tagalog/words'); await page.waitForSelector('#tl-word-search');
      assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' #tagalog/words');
      await page.goto(base + '#tagalog/settings'); await page.waitForSelector('#tl-src'); await page.waitForSelector('#tl-slow');
      assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' #tagalog/settings');
      await openBuildExercise();
      assert.deepStrictEqual((await contrast('#tl-ex')).filter((x) => x.r < min), [], theme + ' #tl-built');
      await page.goto(base + '#todo'); await page.waitForSelector('#td-new'); await page.waitForSelector('#td-move'); await page.waitForSelector('#td-showdone');
      await page.click('[data-more="t1"]'); await page.waitForSelector('#td-sheet');
      assert.deepStrictEqual((await contrast('#td-sheet')).filter((x) => x.r < min), [], theme + ' #td-sheet');
      assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' #todo');
      await page.goto(base + '#coach'); await page.waitForSelector('#co-can-nudge'); await page.waitForSelector('#co-cloud'); await page.waitForSelector('#co-teach-open'); await page.waitForSelector('#co-hist-search'); await page.waitForSelector('#co-worked');
      assert.deepStrictEqual((await contrast('#co-can-nudge')).filter((x) => x.r < min), [], theme + ' #co-can-nudge');
      assert.deepStrictEqual((await contrast('#co-cloud')).filter((x) => x.r < min), [], theme + ' #co-cloud');
      assert.deepStrictEqual((await contrast('#co-teach-card')).filter((x) => x.r < min), [], theme + ' #co-teach-card');
      await page.click('#co-teach-open'); await page.waitForSelector('#co-teach-modal #co-teach');
      assert.deepStrictEqual((await contrast('#co-teach')).filter((x) => x.r < min), [], theme + ' #co-teach');
      await page.click('#co-teach-x');
      assert.deepStrictEqual((await contrast('#co-worked')).filter((x) => x.r < min), [], theme + ' #co-worked');
      assert.deepStrictEqual((await contrast('#co-hist')).filter((x) => x.r < min), [], theme + ' #co-hist');
      await page.goto(base + '#coach/setup'); await page.waitForSelector('#co-name'); await page.waitForSelector('#co-birth'); await page.waitForSelector('#co-can');
      assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' #coach/setup');
      await page.goto(base + '#coach/h/h20'); await page.waitForSelector('a[href="#coach"]');
      assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' #coach/h/h20');
      await page.goto(base + '#me'); await page.waitForSelector('#me-ck'); await page.waitForSelector('#me-plan'); await page.waitForSelector('#me-trend'); await page.waitForSelector('#me-trend-wakes');
      assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' #me');
      const wakeBarsOk = await page.evaluate((minRatio) => {
        const rgb = (s) => (s.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number);
        const lum = (c) => { c = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
        const card = document.getElementById('me-trend');
        const bgLum = lum(rgb(getComputedStyle(card).backgroundColor));
        const bars = Array.from(document.querySelectorAll('#me-trend-wakes .tb:not(.none)'));
        return bars.length > 0 && bars.every((b) => {
          const bl = lum(rgb(getComputedStyle(b).backgroundColor));
          return (Math.max(bl, bgLum) + 0.05) / (Math.min(bl, bgLum) + 0.05) >= minRatio;
        });
      }, min);
      assert.ok(wakeBarsOk, theme + ' #me-trend-wakes bars contrast >= ' + min);
      await page.evaluate(() => {
        const m = JSON.parse(localStorage.getItem('wl.me.v1'));
        m.plan = null; m.planTried = '2026-11-23';
        localStorage.setItem('wl.me.v1', JSON.stringify(m));
        WL.modules.me.reload();
      });
      await page.goto(base + '#home'); await page.goto(base + '#me');
      await page.waitForSelector('#me-plan-failed');
      assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' #me failed plan');
      await seed();
      await page.evaluate(() => { window.__update.allowed = false; window.__update.ready = true; });
      await page.goto(base + '#settings'); await page.waitForSelector('#wl-sync-err'); await page.waitForSelector('#wl-sync-ans-err');
      await page.waitForSelector('#wl-voice'); await page.waitForSelector('#wl-update');
      assert.deepStrictEqual((await contrast('#wl-voice')).filter((x) => x.r < min), [], theme + ' #wl-voice');
      assert.deepStrictEqual((await contrast('#wl-update')).filter((x) => x.r < min), [], theme + ' #wl-update (allow)');
      await page.evaluate(() => { window.__update.allowed = true; window.FCUpdateState && window.FCUpdateState(); });
      await page.waitForSelector('#wl-install');
      assert.deepStrictEqual((await contrast('#wl-update')).filter((x) => x.r < min), [], theme + ' #wl-update (install)');
      await page.evaluate(() => { window.__update.allowed = false; });
      assert.deepStrictEqual((await contrast('#wl-sync')).filter((x) => x.r < min), [], theme + ' #wl-sync');
      await page.evaluate(() => { window.__drive.configured = false; });
      await page.goto(base + '#home'); await page.goto(base + '#settings'); await page.waitForSelector('#wl-sync-err');
      assert.deepStrictEqual((await contrast('#wl-sync')).filter((x) => x.r < min), [], theme + ' #wl-sync unconfigured');
      await page.evaluate(() => { window.__drive.configured = true; });
      await page.goto(base + '#home'); await page.waitForSelector('#wl-sync-nudge');
      assert.deepStrictEqual((await contrast('#wl-sync-nudge')).filter((x) => x.r < min), [], theme + ' #wl-sync-nudge');
      await page.evaluate(() => {
        window.__drive.answersConfigured = true;
        window.__drive.lastSync = Date.UTC(2026, 10, 1, 12, 0);
      });
      await page.goto(base + '#settings'); await page.goto(base + '#home'); await page.waitForSelector('#wl-backup');
      assert.deepStrictEqual((await contrast('#wl-backup')).filter((x) => x.r < min), [], theme + ' #wl-backup');
      await page.evaluate(() => { window.__drive.answersConfigured = false; window.__drive.lastSync = Date.UTC(2026, 10, 22, 15, 0); });
      await page.evaluate(() => { window.__pcPaired = false; });
      await page.goto(base + '#link'); await page.waitForSelector('#lk-advice-card'); await page.waitForSelector('#lk-queued');
      assert.deepStrictEqual((await contrast('#lk-advice-card')).filter((x) => x.r < min), [], theme + ' #lk-advice-card');
      await page.evaluate(() => { window.__pcPaired = true; });
      await page.goto(base + '#home'); await page.goto(base + '#link');
      await page.waitForSelector('#lk-sync'); await page.waitForSelector('#lk-test'); await page.waitForSelector('#lk-more'); await page.waitForSelector('#lk-forget');
      assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' paired #link');
      await page.evaluate(() => { window.__pcPaired = false; });
    });
  }
  // 25 Nov UI: Tagalog hints (#tl-linker, #tl-alt), review example, Your words scores + Practise these, slow line, Calm #c-flat / .c-helped
  for (const [ts, theme] of [[1, 'light'], [1.3, 'light'], [1, 'dark'], [1, 'night']]) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('25 Nov UI at ' + ts + 'x ' + theme + ': targets, overflow, contrast', async () => {
      await look(ts, theme); await seed();
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      await page.goto(base + '#tagalog/l/2026-11-25/1'); await page.reload(); await page.waitForSelector('#tl-ex');
      assert.deepStrictEqual(await small('.dlg [data-say-slow], .dlg [data-say]'), []);
      await t.noOverflow(['#tagalog/l/2026-11-25/1']);
      await page.click('#tl-ex .opt'); await page.click('#tl-next');
      await page.click('#tl-check'); await page.click('#tl-next');
      await page.fill('#tl-in', 'gusto ko mag-aral ng Tagalog'); await page.click('#tl-check'); await page.waitForSelector('#tl-linker');
      assert.deepStrictEqual(await bad('#tl-fb'), [], theme + ' #tl-linker');
      const o1 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); assert.ok(o1 <= 2, '#tl-linker overflow ' + o1);
      for (let k = 0; k < 12 && !(await page.$('#tl-watch')); k++) {
        if (await page.$('#tl-next')) { await page.click('#tl-next'); continue; }
        if (await page.$('#tl-ex .opt:not(.word)')) await page.click('#tl-ex .opt:not(.word)');
        else if (await page.$('#tl-in')) { await page.fill('#tl-in', 'x'); await page.click('#tl-check'); }
        else await page.click('#tl-check');
      }
      assert.deepStrictEqual(await small('#tl-watch [data-say], #tl-again, #tl-ex a.btn'), []);
      assert.deepStrictEqual(await bad('#tl-watch'), [], theme + ' #tl-watch');
      const o2 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); assert.ok(o2 <= 2, '#tl-watch overflow ' + o2);
      await page.goto(base + '#tagalog'); await page.goto(base + '#tagalog/l/2026-11-18/5'); await page.waitForSelector('#tl-ex');
      await page.click('#tl-ex .opt'); await page.click('#tl-next'); await page.click('#tl-ex .opt'); await page.click('#tl-next');
      await page.fill('#tl-in', 'Masarap ang adobo'); await page.click('#tl-check'); await page.waitForSelector('#tl-alt');
      assert.deepStrictEqual(await bad('#tl-fb'), [], theme + ' #tl-alt');
      await page.evaluate(() => {
        const st = JSON.parse(localStorage.getItem('wl.tagalog.v1') || '{}');
        st.cards = { ngayon: { en: 'now', box: 1, due: '2000-01-01', seen: 5, right: 2, wrong: 3, from: '' }, opo: { en: 'yes', box: 3, due: '2099-01-01', seen: 4, right: 4, wrong: 0, from: '' } };
        localStorage.setItem('wl.tagalog.v1', JSON.stringify(st)); window.WL.modules.tagalog.reload();
      });
      await page.goto(base + '#tagalog/words'); await page.waitForSelector('.tl-score');
      assert.deepStrictEqual(await small('#tl-practise-hard'), []);
      assert.deepStrictEqual(await bad('#tl-hard'), [], theme + ' .tl-score');
      await t.noOverflow(['#tagalog/words']);
      await page.click('#tl-practise-hard'); await page.waitForSelector('#tl-show'); await page.click('#tl-show'); await page.waitForSelector('#tl-example');
      assert.deepStrictEqual(await bad('#tl-card'), [], theme + ' #tl-example');
      assert.deepStrictEqual(await small('#tl-example [data-say], #tl-no, #tl-yes'), []);
      await page.evaluate(() => {
        const me = JSON.parse(localStorage.getItem('wl.me.v1'));
        [20, 21, 22].forEach((d) => me.feedback.push({ id: 'calm/after/ground@x' + d, at: new Date(2026, 10, d, 21, 0).toISOString(), part: 'calm', kind: 'after', about: 'ground@x' + d, a: { helped: 'Not really', block: ['Nothing'] } }));
        localStorage.setItem('wl.me.v1', JSON.stringify(me)); window.WL.modules.me && window.WL.modules.me.reload && window.WL.modules.me.reload();
      });
      await page.goto(base + '#home'); await page.goto(base + '#calm'); await page.reload(); await page.waitForSelector('#c-flat');
      assert.deepStrictEqual(await bad('#c-today'), [], theme + ' #c-flat');
      await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('wl.calm.v1') || '{"sessions":[]}'); c.sessions = (c.sessions || []).filter((x) => x.id !== 'shuffle'); localStorage.setItem('wl.calm.v1', JSON.stringify(c)); });
      await page.clock.setSystemTime(new Date(2026, 10, 23, 22, 30));
      await page.goto(base + '#home'); await page.goto(base + '#calm'); await page.reload(); await page.waitForSelector('#c-today');
      assert.ok(await page.$('#c-how'), 'the shuffle explainer shows at 22:30 with a racing mind'); assert.deepStrictEqual(await bad('#c-today'), [], theme + ' #c-how');
      await page.clock.setSystemTime(new Date(2026, 10, 23, 10, 0));
      await page.click('#c-all-open'); await page.waitForSelector('#c-all-list .c-helped');
      assert.deepStrictEqual(await bad('#c-all-sheet'), [], theme + ' #c-all-sheet .c-helped');
      await page.click('#c-all-x');
      await t.noOverflow(['#calm']);
    });
  }
  // Calm's meditation path: the aim card, the path card (status, tip, move on, stages), a sit's start and after chips
  for (const [ts, theme] of [[1, 'light'], [1.3, 'light'], [1, 'dark'], [1, 'night']]) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('meditation path at ' + ts + 'x ' + theme + ': targets, overflow, contrast', async () => {
      await look(ts, theme); await seed();
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      await page.clock.setSystemTime(new Date(2026, 10, 25, 19, 0));
      await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('wl.calm.v1') || '{"sessions":[]}'); c.settings = Object.assign(c.settings || {}, { aim: null }); localStorage.setItem('wl.calm.v1', JSON.stringify(c)); });
      await page.goto(base + '#home'); await page.goto(base + '#calm'); await page.reload(); await page.waitForSelector('#c-aim');
      await page.click('#c-settings summary');
      assert.deepStrictEqual(await small('#c-aim [data-aim], #c-aim-set [data-aim]'), []);
      assert.deepStrictEqual(await bad('#c-aim'), [], theme + ' #c-aim');
      await t.noOverflow(['#calm']);
      await page.evaluate(() => {
        const c = JSON.parse(localStorage.getItem('wl.calm.v1'));
        c.settings.aim = 'train'; c.settings.stage = 'count';
        for (let d = 16; d <= 17; d++) c.sessions.push({ id: 'count', date: '2026-11-' + d, at: new Date(2026, 10, d, 7).toISOString(), mins: 20, focus: 1, hind: ['Sleepy'] }); // #c-path-when
        for (let d = 18; d <= 23; d++) c.sessions.push({ id: 'count', date: '2026-11-' + d, at: new Date(2026, 10, d, 21).toISOString(), mins: 20, focus: 3, hind: d === 23 ? ['Restless'] : ['Nothing much'] });
        localStorage.setItem('wl.calm.v1', JSON.stringify(c));
        const me = JSON.parse(localStorage.getItem('wl.me.v1')); me.checkins = me.checkins || {};
        me.checkins['2026-11-25'] = { sleep: '4–5 h', wakes: '2', energy: 'OK', mood: 'OK', day: 'OK' }; // #c-rough on the sit screen
        localStorage.setItem('wl.me.v1', JSON.stringify(me));
      });
      await page.goto(base + '#home'); await page.goto(base + '#calm'); await page.reload(); await page.waitForSelector('#c-path-ready'); await page.waitForSelector('#c-path-tip');
      assert.deepStrictEqual(await small('#c-path summary, #c-path [data-stage], #c-stages a, #c-today a.btn'), []);
      assert.deepStrictEqual(await bad('#c-path'), [], theme + ' #c-path');
      assert.ok(await page.$('#c-path-when'), 'the time-of-day line is there to check');
      assert.deepStrictEqual(await bad('#c-today'), [], theme + ' #c-today (path)');
      // task 148: the sit settings (dark screen, soft bell)
      await page.click('#c-settings summary');
      assert.deepStrictEqual(await small('#cdk, #c-iv [data-iv]'), []);
      assert.deepStrictEqual(await bad('#c-settings'), [], theme + ' Calm settings (#cdk, #c-iv)');
      await t.noOverflow(['#calm']);
      await page.goto(base + '#calm/s/open'); await page.waitForSelector('#c-len');
      assert.deepStrictEqual(await small('#c-len [data-len], #c-pp, #c-quiet'), []);
      assert.ok(await page.$('#c-rough'), 'rough-day line shown');
      assert.deepStrictEqual(await bad('#c-rough'), [], theme + ' #c-rough'); // (#c-dark-hint, same .meta style, shows only for the first 3 sits)
      assert.deepStrictEqual(await bad('#c-quiet-row'), [], theme + ' #c-quiet');
      await t.noOverflow(['#calm/s/open']);
      await page.click('#c-pp');
      await page.clock.runFor(11000);
      assert.strictEqual(await page.getAttribute('#c-dark', 'role'), 'button');
      assert.ok(/Tap to show the time/.test(await page.getAttribute('#c-dark', 'aria-label')));
      await page.click('#c-dark'); await page.click('#c-end');
      await page.goto(base + '#calm/s/open'); await page.waitForSelector('#c-len');
      await page.evaluate(() => { document.getElementById('c-after').hidden = false; });
      assert.deepStrictEqual(await small('#c-focus [data-f], #c-hind [data-h], #c-save'), []);
      assert.deepStrictEqual(await bad('#c-after'), [], theme + ' #c-focus/#c-hind');
      const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); assert.ok(o <= 2, 'sit questions overflow ' + o);
    });
  }
  // Task 138: newest 25 Nov cards (#me-working-home, #me-working, #wo-pain, #fc-read-open, #tl-hard-link, #c-recent-avg)
  for (const [ts, theme] of [[1, 'light'], [1.3, 'light'], [1, 'dark'], [1, 'night']]) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('25 Nov cards at ' + ts + 'x ' + theme + ': #me-working-home, #me-working, #wo-pain, #fc-read-open, #tl-hard-link, #c-recent-avg', async () => {
      await look(ts, theme); await seed();
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      await page.clock.setSystemTime(new Date(2026, 10, 23, 10, 0));
      await page.evaluate(() => {
        const me = JSON.parse(localStorage.getItem('wl.me.v1'));
        me.skipped['2026-11-23'] = 1;
        me.feedback.push(
          { id: 'workout/after/p1', at: new Date(2026, 10, 19, 18, 0).toISOString(), part: 'workout', about: 'p1', kind: 'after', a: { hard: 'Just right', pain: 'A little' } },
          { id: 'workout/after/p2', at: new Date(2026, 10, 21, 18, 0).toISOString(), part: 'workout', about: 'p2', kind: 'after', a: { hard: 'Hard', pain: 'A little' } },
          { id: 'faith/after/day:1@late1', at: new Date(2026, 10, 21, 22, 30).toISOString(), part: 'faith', about: 'day:1@late1', kind: 'after', a: { felt: 'Hard to focus' } },
          { id: 'faith/after/day:1@late2', at: new Date(2026, 10, 22, 22, 15).toISOString(), part: 'faith', about: 'day:1@late2', kind: 'after', a: { felt: 'Hard to focus' } }
        );
        localStorage.setItem('wl.me.v1', JSON.stringify(me));
        const fc = JSON.parse(localStorage.getItem('fc.v1'));
        fc.done = { 1: '2026-11-22' };
        localStorage.setItem('fc.v1', JSON.stringify(fc));
        const tl = JSON.parse(localStorage.getItem('wl.tagalog.v1'));
        const card = (en) => ({ en, box: 1, due: '2026-11-17', seen: 1, right: 0, wrong: 1, from: '2026-11-11/1' });
        tl.cards = { salamat: card('thank you'), tubig: card('water'), 'kain na': card('let’s eat') };
        localStorage.setItem('wl.tagalog.v1', JSON.stringify(tl));
        if (window.WL && WL.modules) Object.keys(WL.modules).forEach((k) => { if (WL.modules[k].reload) WL.modules[k].reload(); });
      });
      await page.goto(base + '#home'); await page.reload(); await page.waitForSelector('#me-working-home');
      assert.deepStrictEqual(await small('.home-card[data-module="me"] a, .home-card[data-module="me"] button'), []);
      assert.deepStrictEqual(await bad('.home-card[data-module="me"]'), [], theme + ' #me-working-home');
      await t.noOverflow(['#home']);
      await page.goto(base + '#me'); await page.waitForSelector('#me-working');
      assert.deepStrictEqual(await bad('#me-working'), [], theme + ' #me-working');
      await t.noOverflow(['#me']);
      await page.goto(base + '#workout'); await page.waitForSelector('#wo-pain');
      assert.deepStrictEqual(await small('#wo-pain button'), []);
      assert.deepStrictEqual(await bad('#view'), [], theme + ' #wo-pain');
      await t.noOverflow(['#workout']);
      await page.clock.setSystemTime(new Date(2026, 10, 23, 22, 30));
      await page.goto(base + '#faith/today'); await page.waitForSelector('#fc-read-open[open]');
      assert.deepStrictEqual(await small('#fc-read-open summary'), []);
      assert.deepStrictEqual(await bad('#fc-read-open'), [], theme + ' #fc-read-open');
      await t.noOverflow(['#faith/today']);
      await page.clock.setSystemTime(new Date(2026, 10, 23, 10, 0));
      await page.goto(base + '#calm'); await page.waitForSelector('#c-recent');
      await page.click('#c-recent summary'); await page.waitForSelector('#c-recent-avg');
      assert.deepStrictEqual(await small('#c-recent summary'), []);
      assert.deepStrictEqual(await bad('#c-recent'), [], theme + ' #c-recent-avg');
      const co = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(co <= 2, '#calm #c-recent-avg overflow ' + co);
      await page.goto(base + '#tagalog/review'); await page.reload(); await page.waitForSelector('#tl-show');
      for (let n = 0; n < 3; n++) { await page.click('#tl-show'); await page.clock.runFor(450); await page.click('#tl-no'); }
      await page.waitForSelector('#tl-hard-link');
      assert.deepStrictEqual(await small('#tl-hard-link a, #tl-missed button'), []);
      assert.deepStrictEqual(await bad('#tl-hard-link'), [], theme + ' #tl-hard-link');
      assert.deepStrictEqual(await bad('#tl-card'), [], theme + ' #tl-card recap');
      const to = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(to <= 2, '#tagalog/review #tl-hard-link overflow ' + to);
    });
  }
  // Task 173: Faith Pray now "Dark screen late at night" and the late-night dark cover
  for (const [ts, theme] of [[1, 'light'], [1.3, 'light'], [1, 'dark'], [1, 'night']]) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('faith dark screen at ' + ts + 'x ' + theme + ': #dark-toggle, #fc-dark', async () => {
      await look(ts, theme); await seed();
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      await page.clock.setSystemTime(new Date(2026, 10, 24, 22, 30));
      await page.goto(base + '#home'); await page.goto(base + '#faith/pray'); await page.reload(); await page.waitForSelector('#dark-toggle');
      assert.deepStrictEqual(await small('#dark-toggle, #voice-toggle'), []);
      assert.deepStrictEqual(await bad('.card:has(#dark-toggle)'), [], theme + ' Pray now settings');
      await t.noOverflow(['#faith/pray']);
      await page.goto(base + '#faith/session/day/1'); await page.waitForSelector('#pp');
      await page.click('#pp'); await page.clock.runFor(21000);
      assert.strictEqual(await page.getAttribute('#fc-dark', 'role'), 'button');
      assert.ok(/Tap to see the words/.test(await page.getAttribute('#fc-dark', 'aria-label')));
      await page.click('#fc-dark'); await page.click('#end');
    });
  }
  // Tasks 182 & 207: Home's Move card on a rough day ("Rest today (tired)"), Calm's rough-day card line, and "Check-in ✓ · change" (#me-ci-change)
  for (const [ts, theme] of [[1, 'light'], [1.3, 'light'], [1, 'dark'], [1, 'night']]) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('rough-day Home cards & #me-ci-change at ' + ts + 'x ' + theme + ': #wo-rough-rest, #c-card-rough, #me-ci-change', async () => {
      await look(ts, theme); await seed();
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      await page.clock.setSystemTime(new Date(2026, 10, 24, 8, 0));
      await page.evaluate(() => {
        const me = JSON.parse(localStorage.getItem('wl.me.v1')); me.checkins = me.checkins || {};
        me.checkins['2026-11-24'] = { sleep: 'Under 4 h', wakes: '3+', energy: 'Low', mood: 'OK', day: 'OK' };
        localStorage.setItem('wl.me.v1', JSON.stringify(me));
        const c = JSON.parse(localStorage.getItem('wl.calm.v1') || '{"sessions":[],"settings":{}}'); c.settings = Object.assign(c.settings || {}, { aim: 'train', sitMinutes: 20 });
        c.sessions = (c.sessions || []).filter((x) => x.date !== '2026-11-24'); localStorage.setItem('wl.calm.v1', JSON.stringify(c));
        const w = JSON.parse(localStorage.getItem('wl.workout.v1') || '{}'); if (w.rest) delete w.rest['2026-11-24']; localStorage.setItem('wl.workout.v1', JSON.stringify(w));
      });
      await page.goto(base + '#calm'); await page.goto(base + '#home'); await page.reload(); await page.waitForSelector('#wo-rough-rest'); await page.waitForSelector('#me-ci-change');
      assert.deepStrictEqual(await small('#wo-rough-rest, .home-card[data-module="workout"] .me-fit, #me-ci-change'), []);
      assert.deepStrictEqual(await bad('.home-card[data-module="workout"]'), [], theme + ' Move card');
      assert.deepStrictEqual(await bad('.home-card[data-module="me"]'), [], theme + ' About-you card (#me-ci-change)');
      if (await page.$('#c-card-rough')) assert.deepStrictEqual(await bad('.home-card[data-module="calm"]'), [], theme + ' Calm card');
      await t.noOverflow(['#home']);
    });
  }
  // Task 183: Tagalog review "Go through these again"
  for (const [ts, theme] of [[1, 'light'], [1.3, 'light'], [1, 'dark'], [1, 'night']]) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('review repeat at ' + ts + 'x ' + theme + ': #tl-repeat, #tl-again-done', async () => {
      await look(ts, theme); await seed();
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      await page.evaluate(() => {
        const card = (en) => ({ en, box: 1, due: '2026-11-17', seen: 1, right: 0, wrong: 1, from: '2026-11-11/1' });
        const s = JSON.parse(localStorage.getItem('wl.tagalog.v1') || '{}');
        s.cards = { salamat: card('thank you'), tubig: card('water') }; localStorage.setItem('wl.tagalog.v1', JSON.stringify(s));
      });
      await page.goto(base + '#home'); await page.goto(base + '#tagalog/review'); await page.reload(); await page.waitForSelector('#tl-show');
      for (let n = 0; n < 2; n++) { await page.click('#tl-show'); await page.clock.runFor(450); await page.click('#tl-no'); }
      await page.waitForSelector('#tl-repeat');
      assert.deepStrictEqual(await small('#tl-repeat'), []);
      assert.deepStrictEqual(await bad('#tl-card'), [], theme + ' review end');
      await page.click('#tl-repeat');
      for (let n = 0; n < 2; n++) { await page.click('#tl-show'); await page.clock.runFor(450); await page.click(n ? '#tl-yes' : '#tl-no'); }
      await page.waitForSelector('#tl-again-done');
      assert.deepStrictEqual(await bad('#tl-card'), [], theme + ' #tl-again-done');
      const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); assert.ok(o <= 2, 'overflow ' + o);
    });
  }
  // Task 145: the path's "Back to <stage>" offer
  for (const [ts, theme] of [[1, 'light'], [1.3, 'light'], [1, 'dark'], [1, 'night']]) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('path "back" offer at ' + ts + 'x ' + theme + ': #c-path-back', async () => {
      await look(ts, theme); await seed();
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      await page.clock.setSystemTime(new Date(2026, 10, 25, 19, 0));
      await page.evaluate(() => {
        const c = JSON.parse(localStorage.getItem('wl.calm.v1') || '{"sessions":[],"settings":{}}');
        c.settings = Object.assign(c.settings || {}, { aim: 'train', stage: 'follow' });
        c.sessions = (c.sessions || []).filter((x) => x.id !== 'follow');
        for (let d = 21; d <= 24; d++) c.sessions.push({ id: 'follow', date: '2026-11-' + d, at: new Date(2026, 10, d, 21).toISOString(), mins: 20, focus: 1, hind: ['Sleepy'] });
        localStorage.setItem('wl.calm.v1', JSON.stringify(c));
      });
      await page.goto(base + '#home'); await page.goto(base + '#calm'); await page.reload(); await page.waitForSelector('#c-path-back');
      assert.deepStrictEqual(await small('#c-path-back [data-stage]'), []);
      assert.deepStrictEqual(await bad('#c-path-back'), [], theme + ' #c-path-back');
      await t.noOverflow(['#calm']);
    });
  }
  // Task 220: the verb-form hint (#tl-aspect, the longest hint text) and Your words' "Slips to watch" (#tl-slips)
  for (const [ts, theme] of [[1, 'light'], [1.3, 'light'], [1, 'dark'], [1, 'night']]) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('verb-form hint and slips at ' + ts + 'x ' + theme + ': #tl-aspect, #tl-slips', async () => {
      await look(ts, theme); await seed();
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      await page.goto(base + '#tagalog'); await page.goto(base + '#tagalog/l/2026-11-25/1'); await page.reload(); await page.waitForSelector('#tl-ex');
      await page.click('#tl-ex .opt'); await page.click('#tl-next');
      await page.click('#tl-check'); await page.click('#tl-next');
      await page.fill('#tl-in', 'gusto kong magaaral ng tagalog'); await page.click('#tl-check'); await page.waitForSelector('#tl-aspect');
      assert.deepStrictEqual(await bad('#tl-fb'), [], theme + ' #tl-aspect');
      const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); assert.ok(o <= 2, '#tl-aspect overflow ' + o);
      await page.goto(base + '#tagalog/words'); await page.waitForSelector('#tl-slips');
      assert.deepStrictEqual(await small('#tl-slips [data-say]'), []);
      assert.deepStrictEqual(await bad('#tl-slips'), [], theme + ' #tl-slips');
      await t.noOverflow(['#tagalog/words']);
      // Task 234: "Practise these" (#tl-practise-slips) and the run it starts (#tagalog/slips), and its finish screen
      assert.deepStrictEqual(await small('#tl-practise-slips'), []);
      await page.click('#tl-practise-slips'); await page.waitForSelector('#tl-slip-run #tl-in');
      assert.deepStrictEqual(await small('#tl-slip-run button, #tl-slip-run input'), []);
      assert.deepStrictEqual(await bad('#tl-slip-run'), [], theme + ' #tl-slip-run');
      let o2 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); assert.ok(o2 <= 0, '#tagalog/slips overflow ' + o2);
      await page.fill('#tl-in', 'gusto kong magaaral'); await page.click('#tl-check'); await page.waitForSelector('#tl-fb .no');
      assert.deepStrictEqual(await bad('#tl-fb'), [], theme + ' #tagalog/slips feedback');
      await page.click('#tl-next'); await page.waitForSelector('#tl-again');
      assert.deepStrictEqual(await small('#tl-slip-run a.btn, #tl-slip-run button'), []);
      assert.deepStrictEqual(await bad('#tl-slip-run'), [], theme + ' #tagalog/slips finish');
      o2 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); assert.ok(o2 <= 0, '#tagalog/slips finish overflow ' + o2);
    });
  }
  // Task 226: Home's Calm aim question (#c-aim-home) until it's answered
  for (const [ts, theme] of [[1, 'light'], [1.3, 'light'], [1, 'dark'], [1, 'night']]) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('Calm aim on Home at ' + ts + 'x ' + theme + ': #c-aim-home', async () => {
      await look(ts, theme); await seed();
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      await page.evaluate(() => {
        const c = JSON.parse(localStorage.getItem('wl.calm.v1') || '{"sessions":[],"settings":{}}');
        c.settings = c.settings || {}; delete c.settings.aim; c.sessions = []; localStorage.setItem('wl.calm.v1', JSON.stringify(c));
      });
      await page.goto(base + '#calm'); await page.goto(base + '#home'); await page.reload(); await page.waitForSelector('#c-aim-home');
      assert.deepStrictEqual(await small('#c-aim-home [data-aim], .home-card[data-module="calm"] a.btn'), []);
      assert.deepStrictEqual(await bad('.home-card[data-module="calm"]'), [], theme + ' #c-aim-home');
      await t.noOverflow(['#home']);
    });
  }
  // Task 212: newest 26 Nov UI: #c-path-late (+ Not for me), #c-first-tip, Settings #wl-space / #wl-space-parts, #tl-walkdark
  for (const [ts, theme] of [[1, 'light'], [1.3, 'light'], [1, 'dark'], [1, 'night']]) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('26 Nov UI at ' + ts + 'x ' + theme + ': #c-path-late, #c-first-tip, #wl-space, #tl-walkdark', async () => {
      await look(ts, theme); await seed();
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      await page.clock.setSystemTime(new Date(2026, 11, 3, 12, 0));
      await page.evaluate(() => {
        const c = JSON.parse(localStorage.getItem('wl.calm.v1') || '{"sessions":[],"settings":{}}');
        c.settings = Object.assign(c.settings || {}, { aim: 'train', stage: 'count' }); c.sessions = [];
        localStorage.setItem('wl.calm.v1', JSON.stringify(c));
      });
      // first sit: the tip on the sit screen
      await page.goto(base + '#home'); await page.goto(base + '#calm/s/count'); await page.reload(); await page.waitForSelector('#c-first-tip');
      assert.deepStrictEqual(await bad('.session'), [], theme + ' #c-first-tip');
      await t.noOverflow(['#calm/s/count']);
      // two late sleepy sits: the path card's line and its Not for me
      await page.evaluate(() => {
        const c = JSON.parse(localStorage.getItem('wl.calm.v1'));
        for (const d of [1, 2]) c.sessions.push({ id: 'count', date: '2026-12-0' + d, at: new Date(2026, 11, d, 23, 10).toISOString(), mins: 20, focus: 1, hind: ['Sleepy'] });
        localStorage.setItem('wl.calm.v1', JSON.stringify(c));
        const m = JSON.parse(localStorage.getItem('wl.me.v1') || '{"feedback":[]}'); m.feedback = (m.feedback || []).filter((f) => f.about !== 'path:late'); localStorage.setItem('wl.me.v1', JSON.stringify(m));
      });
      await page.goto(base + '#home'); await page.goto(base + '#calm'); await page.reload(); await page.waitForSelector('#c-path-late');
      assert.deepStrictEqual(await small('#c-path-late button, #c-path-late a'), []);
      assert.deepStrictEqual(await bad('#c-path'), [], theme + ' #c-path-late');
      await t.noOverflow(['#calm']);
      // Settings > Backup: the space line and its parts
      await page.goto(base + '#settings'); await page.waitForSelector('#wl-space');
      await page.evaluate(() => { const d = document.querySelector('#wl-space-parts'); const det = d && d.closest('details'); if (det) det.open = true; });
      assert.deepStrictEqual(await bad('#wl-space'), [], theme + ' #wl-space');
      const sp = await contrast('#wl-space-parts'); assert.deepStrictEqual(sp.filter((x) => x.r < min), [], theme + ' #wl-space-parts');
      assert.deepStrictEqual(await small('#wl-space summary, #wl-space-parts summary'), []);
      await t.noOverflow(['#settings']);
      // Tagalog settings: Dark screen while listening
      await page.goto(base + '#tagalog/settings'); await page.waitForSelector('#tl-walkdark');
      assert.deepStrictEqual(await small('#tl-walkdark'), []);
      assert.deepStrictEqual(await bad('#view'), [], theme + ' #tagalog/settings');
      await t.noOverflow(['#tagalog/settings']);
    });
  }
  // Task 421: 27 Nov UI: Calm sound + volume chips (before and during a sit), "In your own words", #me-words, note replies
  for (const [ts, theme] of [[1, 'light'], [1.3, 'light'], [1, 'dark'], [1, 'night']]) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('27 Nov UI at ' + ts + 'x ' + theme + ': #c-noise-pick(-vol), .me-ask-note, #me-words, .wl-note-reply', async () => {
      await look(ts, theme); await seed();
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      await page.clock.setSystemTime(new Date(2026, 10, 27, 19, 0));
      await page.evaluate(() => {
        const c = JSON.parse(localStorage.getItem('wl.calm.v1') || '{"sessions":[],"settings":{}}');
        c.settings = Object.assign(c.settings || {}, { aim: 'train', stage: 'count', noise: 'brown', noiseVol: 'medium' }); c.sessions = c.sessions || [];
        localStorage.setItem('wl.calm.v1', JSON.stringify(c));
        const m = JSON.parse(localStorage.getItem('wl.me.v1'));
        m.feedback.push({ id: 'faith/after/day:10@z', at: new Date(2026, 10, 27, 18, 0).toISOString(), part: 'faith', kind: 'after', about: 'day:10@z', a: { felt: 'Peaceful' }, note: 'The verse about rest stayed with me all evening, a long note to wrap at 320 px' });
        localStorage.setItem('wl.me.v1', JSON.stringify(m));
        localStorage.setItem('wl.notes.v1', JSON.stringify({ notes: [{ id: 'nr1', at: new Date(2026, 10, 27, 18, 0).toISOString(), where: '#calm/s/count', tag: 'Idea', text: 'The brown noise has a beat', read: new Date(2026, 10, 27, 19, 0).toISOString(), reply: 'Fixed: every sound now loops smoothly; switch it during a sit.' }] }));
        if (window.WL && WL.notes && WL.notes.reload) WL.notes.reload();
      });
      await page.goto(base + '#home'); await page.goto(base + '#calm/s/count'); await page.reload(); await page.waitForSelector('#c-noise-pick-vol');
      assert.deepStrictEqual(await small('#c-noise-pick button, #c-noise-pick-vol button'), [], 'before a sit');
      assert.deepStrictEqual(await bad('#c-noise-row'), [], theme + ' #c-noise-row');
      await t.noOverflow(['#calm/s/count']);
      await page.click('#c-pp'); await page.clock.runFor(2000);
      assert.deepStrictEqual(await small('#c-noise-pick button, #c-noise-pick-vol button'), [], 'during a sit');
      assert.deepStrictEqual(await bad('#c-noise-row'), [], theme + ' #c-noise-row in a sit');
      await page.click('#c-end'); await page.waitForSelector('#c-today');
      await page.evaluate(() => window.WLNoise && WLNoise.stop());
      // a short practice's quick questions with the own-words box
      await page.goto(base + '#calm/s/sigh'); await page.waitForSelector('#c-pp');
      await page.click('#c-pp'); await page.clock.fastForward(62000); await page.clock.runFor(1000);
      await page.waitForSelector('#c-after .me-ask-note');
      assert.deepStrictEqual(await small('#c-after .me-ask-note'), []);
      assert.deepStrictEqual(await bad('#c-after .me-ask'), [], theme + ' .me-ask-note');
      await t.noOverflow(['#calm/s/sigh']);
      await page.click('#c-save');
      // About you: In your own words
      await page.goto(base + '#me'); await page.waitForSelector('#me-words');
      assert.deepStrictEqual(await bad('#me-words'), [], theme + ' #me-words');
      await t.noOverflow(['#me']);
      // the note sheet with an autopilot reply
      await page.goto(base + '#calm'); await page.waitForSelector('[data-wl-note]');
      await page.click('[data-wl-note]'); await page.waitForSelector('#wl-note-sheet');
      await page.click('#wl-note-list summary'); await page.waitForSelector('.wl-note-reply');
      const rc = await page.evaluate(() => { const e = document.querySelector('.wl-note-reply'); const r = e.getBoundingClientRect(); return { w: r.right, vw: document.documentElement.clientWidth }; });
      assert.ok(rc.w <= rc.vw + 1, 'reply fits the screen ' + JSON.stringify(rc));
      assert.deepStrictEqual((await contrast('#wl-note-sheet')).filter((x) => x.r < min), [], theme + ' .wl-note-reply');
      await page.keyboard.press('Escape');
    });
  }
  for (const theme of ['light', 'dark', 'night']) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step(theme + ': Cooking tabs (incl. "What did Mama cook?" & fridge category filter) text contrast, 44 px at 1.3', async () => {
      await look(1.3, theme);
      await page.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('wl.cook.v1') || '{}');
        if (!Array.isArray(s.pantry) || s.pantry.length < 10) {
          const d = new Date(2026, 10, 26, 12, 0);
          const base = CookCore.validate(s) || CookCore.defaults();
          [['Spinach', 'produce'], ['Broccoli', 'produce'], ['Carrots', 'produce'], ['Tomatoes', 'produce'],
            ['Chicken thighs', 'meat'], ['Ground beef', 'meat'], ['Milk', 'dairy'], ['Eggs', 'dairy'],
            ['Rolled oats', 'pantry'], ['Frozen peas', 'frozen']].forEach(([name, cat]) => CookCore.addPantryItem(base, { name, cat, status: 'plenty' }, d));
          localStorage.setItem('wl.cook.v1', JSON.stringify(base));
          if (window.WL && WL.modules.cook) WL.modules.cook.reload();
        }
      });
      await page.goto(base + '#cook'); await page.reload(); await page.waitForSelector('[data-ck-meal]');
      const m = await page.$('[data-ck-mama]');
      if (m) { await m.click(); await page.waitForSelector('.ck-mama-form'); }
      const sk = await page.$('[data-ck-skip]');
      if (sk) { await sk.click(); await page.waitForSelector('[data-ck-reset]'); }
      assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' #cook');
      assert.deepStrictEqual(await small('.ck-mama-form input, .ck-mama-form button, [data-ck-made], [data-ck-mama], [data-ck-mama-pick], [data-ck-skip], [data-ck-logmeal], [data-ck-reset]'), [], theme + ' #cook targets');
      for (const h of ['#cook/week', '#cook/log', '#cook/pantry']) {
        await page.goto(base + h); await page.waitForTimeout(80);
        if (h === '#cook/week') {
          const sum = await page.$('.ck-slot summary');
          if (sum) await sum.click();
          assert.deepStrictEqual(await small('.ck-slot summary, .ck-slot button'), [], theme + ' #cook/week targets');
        }
        if (h === '#cook/log') {
          await page.click('#ck-micro summary');
          await page.click('#ck-tedit summary');
          await page.fill('#ck-m-text', 'peanut butter on toast');
          await page.click('#ck-m-save');
          await page.waitForSelector('[data-log-edit]');
          await page.click('[data-log-edit]');
          assert.deepStrictEqual(await small('#ck-targets button, #ck-targets summary, #ck-c-quick button, #ck-m-quick button, #ck-log-list button'), [], theme + ' #cook/log targets');
          assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' #cook/log expanded');
          assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, theme + ' #cook/log inline edit overflow');
          // Open closable Food Picker modal and verify targets, overflow, and contrast inside modal
          await page.click('#ck-m-pick');
          await page.waitForSelector('#ck-food-modal');
          await page.click('#ck-food-results [data-fadd]');
          await page.waitForSelector('#ck-food-picked');
          await page.click('#ck-cf-add summary');
          assert.deepStrictEqual(await small('#ck-food-modal button, #ck-food-modal summary'), [], theme + ' #ck-food-modal targets');
          assert.deepStrictEqual((await contrast('#ck-food-modal')).filter((x) => x.r < min), [], theme + ' #ck-food-modal contrast');
          assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, theme + ' #ck-food-modal overflow');
          await page.click('#ck-food-close');
          await page.waitForFunction(() => !document.getElementById('ck-food-modal'));
        }
        assert.deepStrictEqual((await contrast()).filter((x) => x.r < min), [], theme + ' ' + h);
      }
      await page.waitForSelector('#ck-pantry-cats');
      assert.deepStrictEqual(await small('#ck-pantry-cats button, #ck-p-quick button'), [], theme + ' #ck-pantry-cats & #ck-p-quick targets');
      await t.noOverflow(['#cook', '#cook/week', '#cook/log', '#cook/pantry']);
    });
  }
  // Task 426: a11y coverage for 415/418/419/423/424 UI (#ck-sick-soup, #ck-sick-card, #c-finish-here, #fc-prev-note/#fc-prev-dismiss, .wl-reply-badge, #me-still-unwell)
  for (const [ts, theme, vw] of [[1, 'light', 360], [1.3, 'light', 320], [1, 'dark', 360], [1, 'night', 320]]) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('426 UI at ' + ts + 'x ' + theme + ' (' + vw + 'px): sick soup/still-unwell, long-pause finish, Faith prev note, reply badges', async () => {
      await page.setViewportSize({ width: vw, height: 760 });
      await look(ts, theme); await seed();
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      const ov = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      await page.clock.setSystemTime(new Date(2026, 10, 28, 10, 0));
      await page.evaluate(() => {
        const m = JSON.parse(localStorage.getItem('wl.me.v1') || '{"feedback":[],"checkins":{}}');
        m.checkins = m.checkins || {};
        m.checkins['2026-11-27'] = { at: '2026-11-27T14:00:00.000Z', sleep: '7 h+', wakes: '0', energy: 'OK', mood: 'OK', day: 'Good', note: 'We are all sick with a sore throat' };
        m.checkins['2026-11-28'] = { at: '2026-11-28T13:00:00.000Z', stillUnwell: 'Yes' };
        m.feedback = (m.feedback || []).concat([{
          id: 'faith/after/day:1@prev', at: '2026-10-10T12:00:00.000Z', part: 'faith', kind: 'after',
          about: 'day:1@prev', a: { felt: 'Peaceful' }, note: 'Quiet gratitude stayed with me through the morning.'
        }]);
        localStorage.setItem('wl.me.v1', JSON.stringify(m));
        const fc = JSON.parse(localStorage.getItem('fc.v1') || '{}');
        fc.round = 2; fc.done = {}; fc.pastRounds = [{ done: { 1: '2026-10-10' }, ended: '2026-11-01' }];
        localStorage.setItem('fc.v1', JSON.stringify(fc));
        const c = JSON.parse(localStorage.getItem('wl.calm.v1') || '{"sessions":[],"settings":{}}');
        c.settings = Object.assign(c.settings || {}, { aim: 'train', stage: 'count', sitMinutes: 20, dark: false });
        localStorage.setItem('wl.calm.v1', JSON.stringify(c));
        localStorage.setItem('wl.notes.v1', JSON.stringify({
          notes: [{ id: 'unseen1', at: '2026-11-27T18:00:00.000Z', where: '#home', tag: 'Idea', text: 'Reply badge check', read: '2026-11-27T19:00:00.000Z', reply: 'Done in the latest build.' }]
        }));
        if (window.WL && WL.notes && WL.notes.reload) WL.notes.reload();
        if (window.WL && WL.modules) Object.keys(WL.modules).forEach((k) => { if (WL.modules[k].reload) WL.modules[k].reload(); });
      });
      // Home: #me-still-unwell, #ck-sick-soup, and unseen .wl-reply-badge on Home button & footer bar
      await page.goto(base + '#home'); await page.reload();
      await page.waitForSelector('#me-still-unwell'); await page.waitForSelector('#ck-sick-soup');
      await page.waitForSelector('#wl-note-open .wl-reply-badge'); await page.waitForSelector('#wl-bar-note .wl-reply-badge');
      assert.deepStrictEqual(await small('#me-still-unwell button, #ck-sick-soup, #wl-note-open, #wl-bar-note'), [], 'Home 426 targets');
      assert.deepStrictEqual(await bad('#me-still-unwell'), [], theme + ' #me-still-unwell');
      assert.deepStrictEqual(await bad('#ck-sick-soup-row'), [], theme + ' #ck-sick-soup');
      assert.deepStrictEqual(await bad('#wl-note-open'), [], theme + ' Home .wl-reply-badge');
      assert.deepStrictEqual(await bad('#wl-bar-note'), [], theme + ' footer .wl-reply-badge');
      assert.ok((await ov()) <= 2, 'Home 426 overflow ' + (await ov()));
      // Note sheet: unseen .wl-reply-badge on #wl-note-list summary
      await page.click('#wl-note-open'); await page.waitForSelector('#wl-note-list .wl-reply-badge');
      assert.deepStrictEqual(await small('#wl-note-list summary'), [], 'sheet summary target');
      assert.deepStrictEqual(await bad('#wl-note-list summary'), [], theme + ' sheet .wl-reply-badge');
      assert.ok((await ov()) <= 2, 'note sheet 426 overflow ' + (await ov()));
      await page.keyboard.press('Escape');
      // Cooking Today: #ck-sick-card
      await page.goto(base + '#cook'); await page.waitForSelector('#ck-sick-card [data-sick-soup]');
      assert.deepStrictEqual(await small('#ck-sick-card [data-sick-soup]'), [], '#ck-sick-card targets');
      assert.deepStrictEqual(await bad('#ck-sick-card'), [], theme + ' #ck-sick-card');
      assert.ok((await ov()) <= 2, '#cook 426 overflow ' + (await ov()));
      // Faith day in round 2+: #fc-prev-note & #fc-prev-dismiss
      await page.goto(base + '#faith/day/1'); await page.waitForSelector('#fc-prev-note'); await page.waitForSelector('#fc-prev-dismiss');
      assert.deepStrictEqual(await small('#fc-prev-dismiss'), [], '#fc-prev-dismiss target');
      assert.deepStrictEqual(await bad('#fc-prev-note'), [], theme + ' #fc-prev-note');
      assert.ok((await ov()) <= 2, '#faith/day/1 426 overflow ' + (await ov()));
      // Calm path sit paused 10+ min: #c-finish-here
      await page.goto(base + '#calm/s/count'); await page.waitForSelector('#c-pp');
      await page.click('#c-pp');
      await page.clock.fastForward(65000);
      await page.click('#c-pp'); // Pause
      await page.clock.fastForward(11 * 60000);
      await page.waitForSelector('#c-long-pause:not([hidden]) #c-finish-here');
      assert.deepStrictEqual(await small('#c-pp, #c-finish-here, #c-end'), [], '#c-finish-here targets');
      assert.deepStrictEqual(await bad('#c-long-pause'), [], theme + ' #c-finish-here');
      assert.ok((await ov()) <= 2, '#calm/s/count 426 overflow ' + (await ov()));
      await page.click('#c-end'); await page.waitForSelector('#c-today');
      await page.evaluate(() => window.WLNoise && WLNoise.stop());
      // Task 452: Journal #j-words (summary, list, Show all) at 320 px / 1.3x and light/dark/night contrast
      await page.evaluate(() => {
        const m = JSON.parse(localStorage.getItem('wl.me.v1') || '{"feedback":[],"checkins":{}}');
        m.feedback = m.feedback || [];
        for (let i = 1; i <= 32; i++) {
          m.feedback.push({
            id: 'faith/after/day:jw' + i, at: new Date(2026, 9, 1 + i, 12, 0).toISOString(),
            part: 'faith', kind: 'after', about: 'day:jw' + i, a: { felt: 'Peaceful' },
            note: 'Quiet own-words reflection number ' + i
          });
        }
        localStorage.setItem('wl.me.v1', JSON.stringify(m));
      });
      await page.goto(base + '#journal'); await page.reload(); await page.waitForSelector('#j-words');
      await page.click('#j-words summary'); await page.waitForSelector('#j-words-all');
      assert.deepStrictEqual(await small('#j-words summary, #j-words-all'), [], '#j-words targets');
      assert.deepStrictEqual(await bad('#j-words'), [], theme + ' #j-words');
      assert.ok((await ov()) <= 2, '#journal #j-words overflow ' + (await ov()));
      await page.click('#j-words-all');
      assert.strictEqual(await page.$('#j-words-all'), null);
      assert.deepStrictEqual(await bad('#j-words'), [], theme + ' #j-words expanded');
      assert.ok((await ov()) <= 2, '#journal #j-words expanded overflow ' + (await ov()));
      // Task 490: #coach Past practice with dated real-advice follow-up (488) and #calm #c-path-tip rotated repeated-obstacle tips (484)
      await page.evaluate(() => {
        const co = JSON.parse(localStorage.getItem('wl.coach.v1') || '{}');
        co.history = (co.history || []).concat([{
          id: 'real-488', kind: 'real', at: '2026-11-19T14:00:00.000Z', age: '15 months',
          title: 'Bedtime stalling and tears', situation: 'She stalls at bedtime every night.',
          advice: { summary: 'Keep the routine predictable.', steps: ['Name the feeling', 'Keep lights dim'], say: ['Time for sleep now.'], avoid: ['Long debates'], why: 'Short calm steps help.', help: 'Check with your doctor if sleep stays very hard.', sources: [] }
        }]);
        localStorage.setItem('wl.coach.v1', JSON.stringify(co));
        const m = JSON.parse(localStorage.getItem('wl.me.v1') || '{"feedback":[],"checkins":{}}');
        m.feedback = (m.feedback || []).concat([{
          id: 'coach/after/real:real-488', at: '2026-11-21T15:00:00.000Z', date: '2026-11-21',
          part: 'coach', kind: 'after', about: 'real:real-488', a: { tried: 'It worked' },
          note: 'Dimming lights early helped right away.'
        }]);
        localStorage.setItem('wl.me.v1', JSON.stringify(m));
        const ca = JSON.parse(localStorage.getItem('wl.calm.v1') || '{"sessions":[],"settings":{}}');
        ca.settings = Object.assign(ca.settings || {}, { aim: 'train', stage: 'count' });
        ca.sessions = [
          { id: 'count', date: '2026-11-25', at: '2026-11-25T15:00:00.000Z', mins: 15, focus: 2, hind: ['Restless'] },
          { id: 'count', date: '2026-11-26', at: '2026-11-26T15:00:00.000Z', mins: 15, focus: 2, hind: ['Restless'] }
        ];
        localStorage.setItem('wl.calm.v1', JSON.stringify(ca));
        if (window.WL && WL.modules) Object.keys(WL.modules).forEach((k) => { if (WL.modules[k].reload) WL.modules[k].reload(); });
      });
      await page.goto(base + '#coach'); await page.waitForSelector('#co-hist-list');
      const histText = await page.textContent('#co-hist-list');
      assert.ok(/your situation · It worked \(Nov 21\)/.test(histText), '488 dated follow-up shown: ' + histText);
      assert.deepStrictEqual(await small('#co-hist-list a, #co-hist-search, #co-hist-more'), [], '#co-hist 488 targets');
      assert.deepStrictEqual(await bad('#co-hist'), [], theme + ' #co-hist 488');
      assert.ok((await ov()) <= 2, '#coach #co-hist 488 overflow ' + (await ov()));
      await page.goto(base + '#calm'); await page.waitForSelector('#c-path-tip');
      const tip2 = await page.textContent('#c-path-tip');
      assert.ok(/^Restless again:/.test(tip2), '484 2nd rotated tip shown: ' + tip2);
      assert.deepStrictEqual(await bad('#c-path'), [], theme + ' #c-path-tip (2nd rotated)');
      assert.ok((await ov()) <= 2, '#calm #c-path-tip (2nd) overflow ' + (await ov()));
      await page.evaluate(() => {
        const ca = JSON.parse(localStorage.getItem('wl.calm.v1'));
        ca.sessions.push({ id: 'count', date: '2026-11-27', at: '2026-11-27T15:00:00.000Z', mins: 15, focus: 2, hind: ['Restless'] });
        localStorage.setItem('wl.calm.v1', JSON.stringify(ca));
        if (window.WL && WL.modules.calm) WL.modules.calm.reload();
      });
      await page.goto(base + '#home'); await page.goto(base + '#calm'); await page.waitForSelector('#c-path-tip');
      const tip3 = await page.textContent('#c-path-tip');
      assert.ok(/^Restless a few sits running:/.test(tip3), '484 3rd rotated tip shown: ' + tip3);
      assert.deepStrictEqual(await bad('#c-path'), [], theme + ' #c-path-tip (3rd rotated)');
      assert.ok((await ov()) <= 2, '#calm #c-path-tip (3rd) overflow ' + (await ov()));
    });
  }
  // Task 553: Cooking week rhythm / planner UI (#ck-week-setup, #ck-people, #ck-nutri with day squares, [data-wk-logday],
  // #ck-log-daybar, #cook/chat) and Move weight-step / step-up chips ([data-wstep], [data-stepup])
  for (const [ts, theme, vw] of [[1, 'light', 360], [1.3, 'light', 320], [1.3, 'dark', 320], [1.3, 'night', 320]]) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('553 UI at ' + ts + 'x ' + theme + ' (' + vw + 'px): Cooking planner & Move weight-step/step-up chips', async () => {
      await page.setViewportSize({ width: vw, height: 760 });
      await look(ts, theme);
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      const ov = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      // Wednesday 9 Dec 2026: past + today + future days in week, adjustable dumbbells active & ready to step up
      await page.clock.setSystemTime(new Date(2026, 11, 9, 10, 0));
      await page.evaluate(() => {
        const now = new Date(2026, 11, 9, 10, 0);
        const ck = CookCore.defaults();
        CookCore.ensureWeekPlan(ck, now);
        const days = CookCore.weekDays(now);
        CookPlan.setPerson(ck, { name: 'Lola', kind: 'adult-f', eats: true });
        CookPlan.markDayOut(ck, days[5], true, 'Family party', now);
        CookPlan.applyChat(ck, {
          reply: 'Here is a simple week covering iron and DHA for {child}.',
          chips: ['Looks good', 'Mama cooks Friday'],
          plan: {
            note: 'Balanced week with salmon and lentils.',
            days: [{
              date: days[2],
              dinner: {
                title: 'Salmon & rice', mins: 20, steps: ['Bake salmon', 'Serve with rice'],
                ingredients: [{ name: 'salmon', qty: 400, unit: 'g', cat: 'meat' }],
                nutri: {
                  adult: { kcal: 620, pro: 42, carb: 55, fat: 22, fib: 6, iron: 3.5, ca: 180, vitc: 28, k: 820, vita: 260, vitd: 10, zinc: 2.5, b12: 3.2, fol: 110, dha: 420, na: 450 },
                  child: { kcal: 240, pro: 16, carb: 22, fat: 9, fib: 3, iron: 1.8, ca: 110, vitc: 15, k: 340, vita: 120, vitd: 4.5, zinc: 1.2, b12: 1.2, fol: 55, dha: 160, na: 120 }
                }
              },
              snack: {
                title: 'Whole milk and banana',
                nutri: {
                  adult: { kcal: 220, pro: 8, carb: 32, fat: 7, fib: 3, iron: 0.5, ca: 280, vitc: 10, k: 500, vita: 90, vitd: 2.5, zinc: 1, b12: 1, fol: 30, dha: 10, na: 100 },
                  child: { kcal: 260, pro: 10, carb: 30, fat: 11, fib: 2, iron: 0.6, ca: 360, vitc: 10, k: 520, vita: 120, vitd: 3.5, zinc: 1.2, b12: 1.2, fol: 30, dha: 15, na: 110 }
                }
              }
            }]
          }
        }, now, now.toISOString());
        localStorage.setItem('wl.cook.v1', JSON.stringify(ck));
        const wk = WorkoutCore.defaults();
        wk.equipment = 'adjustable';
        wk.weightStep = 2.5;
        wk.sessions = [{
          id: 's-step', date: '2026-12-07', day: 'C', start: '2026-12-07T12:00:00.000Z', end: '2026-12-07T12:30:00.000Z',
          sets: [
            { i: 0, ex: 'Bulgarian Split Squats', n: 1, val: 15, w: 10, at: '2026-12-07T12:05:00.000Z' },
            { i: 0, ex: 'Bulgarian Split Squats', n: 2, val: 15, w: 10, at: '2026-12-07T12:08:00.000Z' },
            { i: 0, ex: 'Bulgarian Split Squats', n: 3, val: 15, w: 10, at: '2026-12-07T12:11:00.000Z' }
          ]
        }];
        localStorage.setItem('wl.workout.v1', JSON.stringify(wk));
        if (window.WL && WL.modules) Object.keys(WL.modules).forEach((k) => { if (WL.modules[k].reload) WL.modules[k].reload(); });
      });

      // Cooking Week: #ck-week-setup, #ck-people (open), #ck-nutri (bars + day squares), [data-wk-logday]
      await page.goto(base + '#cook/week'); await page.reload();
      await page.waitForSelector('#ck-week-setup'); await page.waitForSelector('#ck-people'); await page.waitForSelector('#ck-nutri');
      await page.click('#ck-people summary');
      await page.waitForSelector('#ck-person-add');
      await page.click('.ck-heat-row:nth-child(2) .ck-heat-c:nth-child(4)');
      assert.deepStrictEqual(await small('#ck-week-setup button, #ck-people summary, #ck-people input, #ck-people select, #ck-people button, #ck-nutri button, #ck-nutri a.btn, [data-wk-logday], [data-wk-dayout], .ck-st button'), [], theme + ' ' + ts + 'x #cook/week planner targets');
      assert.deepStrictEqual(await bad('#ck-week-setup'), [], theme + ' #ck-week-setup');
      assert.deepStrictEqual(await bad('#ck-people'), [], theme + ' #ck-people');
      assert.deepStrictEqual(await bad('#ck-nutri'), [], theme + ' #ck-nutri');
      assert.ok((await ov()) <= 2, '#cook/week 553 overflow ' + (await ov()));

      // Cooking Log day-override bar (#ck-log-daybar) via [data-wk-logday]
      await page.locator('[data-wk-logday]').first().click();
      await page.waitForSelector('#ck-log-daybar');
      assert.deepStrictEqual(await small('#ck-log-daybar button'), [], theme + ' ' + ts + 'x #ck-log-daybar targets');
      assert.deepStrictEqual(await bad('#ck-log-daybar'), [], theme + ' #ck-log-daybar');
      assert.ok((await ov()) <= 2, '#cook/log daybar 553 overflow ' + (await ov()));

      // Cooking Chat (#cook/chat)
      await page.goto(base + '#cook/chat'); await page.waitForSelector('#ck-chat-form');
      assert.deepStrictEqual(await small('#ck-chat-chips button, #ck-chat-form button, #ck-chat-in'), [], theme + ' ' + ts + 'x #cook/chat targets');
      assert.deepStrictEqual(await bad('#view'), [], theme + ' #cook/chat');
      assert.ok((await ov()) <= 2, '#cook/chat 553 overflow ' + (await ov()));

      // Move Today: [data-stepup] chip
      await page.goto(base + '#workout'); await page.waitForSelector('[data-stepup]');
      assert.deepStrictEqual(await small('[data-stepup]'), [], theme + ' ' + ts + 'x [data-stepup] targets');
      assert.deepStrictEqual(await bad('#ex-0'), [], theme + ' #workout [data-stepup]');
      assert.ok((await ov()) <= 2, '#workout [data-stepup] 553 overflow ' + (await ov()));

      // 867: the step-down chip at its shortest, "No dumbbell" (Day B's Dead Bug, every set below the range with the lightest dumbbell)
      await page.evaluate(() => {
        const st = JSON.parse(localStorage.getItem('wl.workout.v1'));
        const set = (day, date, ex, i, vals, w) => ({ id: 's' + day + date, date, day, start: date + 'T12:00:00.000Z', end: date + 'T12:40:00.000Z', sets: vals.map((v, k) => ({ i, ex, n: k + 1, val: v, w, at: date + 'T12:' + (10 + k) + ':00.000Z' })) });
        st.sessions = [set('B', '2026-12-01', 'Dead Bug', 4, [5, 3], 2.5), set('C', '2026-12-03', 'Pushups', 1, [10], null), set('A', '2026-12-07', 'Pushups', 1, [10], null)];
        localStorage.setItem('wl.workout.v1', JSON.stringify(st));
        WL.modules.workout.reload();
      });
      await page.goto(base + '#workout'); await page.reload(); await page.waitForSelector('#ex-4 [data-stepup][data-down]');
      assert.ok(/^No dumbbell \(aim for \d+\)$/.test((await page.textContent('#ex-4 [data-stepup]')).trim()), await page.textContent('#ex-4 [data-stepup]'));
      assert.deepStrictEqual(await small('#ex-4 [data-stepup]'), [], theme + ' ' + ts + 'x No dumbbell chip target');
      assert.deepStrictEqual(await bad('#ex-4'), [], theme + ' #ex-4 No dumbbell chip');
      assert.ok((await ov()) <= 2, '#workout No dumbbell overflow ' + (await ov()));

      // 880: Move's "This week, for you" with the 863 line (a plan made before his last workout, 7 Dec 12:40)
      await page.evaluate(() => {
        const m = JSON.parse(localStorage.getItem('wl.me.v1') || 'null') || MeCore.defaults();
        m.plan = { at: new Date(2026, 11, 6, 20, 0).toISOString(), headline: 'A steady week', parts: { workout: { focus: 'Keep 10 lb on the rear delt flys and add a rep where you can', why: 'your last two Day B workouts' } }, check: 'What felt easiest?' };
        delete m.planDismissed; localStorage.setItem('wl.me.v1', JSON.stringify(m)); WL.modules.me.reload();
      });
      await page.goto(base + '#workout'); await page.reload(); await page.waitForSelector('.me-plan .me-plan-before');
      assert.ok(/Written before your last workout/.test(await page.textContent('.me-plan')));
      assert.deepStrictEqual(await small('.me-plan button'), [], theme + ' ' + ts + 'x .me-plan targets');
      assert.deepStrictEqual(await bad('.me-plan'), [], theme + ' .me-plan with the 863 line');
      assert.ok((await ov()) <= 2, '#workout .me-plan 880 overflow ' + (await ov()));

      // Move Setup: [data-wstep] weight-jump chips
      await page.goto(base + '#workout/settings'); await page.waitForSelector('[data-wstep]');
      assert.deepStrictEqual(await small('[data-wstep], [data-eq], [data-target]'), [], theme + ' ' + ts + 'x [data-wstep] targets');
      assert.deepStrictEqual(await bad('#view'), [], theme + ' #workout/settings [data-wstep]');
      assert.ok((await ov()) <= 2, '#workout/settings [data-wstep] 553 overflow ' + (await ov()));
    });
  }
  // 869: Parenting guides (858, 865, 866, 872): the guide page's Back / Save as text / Remove row and "Not for me?",
  // and Your guides' links, "(1 new)" and "Save all as text", at 320 px 1.3x in every theme
  for (const [ts, theme, vw] of [[1.3, 'light', 320], [1.3, 'dark', 320], [1.3, 'night', 320]]) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('869 Parenting guides at ' + ts + 'x ' + theme + ' (' + vw + 'px): 44 px, contrast, no overflow', async () => {
      await page.setViewportSize({ width: vw, height: 760 });
      await look(ts, theme);
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      const ov = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      await page.evaluate(() => {
        const co = JSON.parse(localStorage.getItem('wl.coach.v1') || 'null') || CoachCore.defaults();
        co.child = co.child && co.child.birth ? co.child : { name: '{child}', birth: '2025-11-24' };
        co.guides = [CoachCore.cleanGuide({ id: 'a11y-guide', title: 'Time with her, the cup switch and a longer title that wraps', intro: 'A short intro.', at: new Date().toISOString(),
          sections: [{ heading: 'Ten ideas', items: [{ name: 'Books', text: 'Read the same three books every day.' }, { name: 'Walks', text: 'Out once a day.' }] }, { heading: 'Cup', items: ['Straw cup at bedtime.'] }] })];
        localStorage.setItem('wl.coach.v1', JSON.stringify(co));
        WL.modules.coach.reload && WL.modules.coach.reload();
      });
      await page.goto(base + '#coach'); await page.reload(); await page.waitForSelector('#co-guides');
      assert.ok(await page.$('#co-guides-new'), '(1 new) shown');
      assert.deepStrictEqual(await small('#co-guides a, #co-guides-text'), [], theme + ' Your guides targets');
      assert.deepStrictEqual(await bad('#co-guides'), [], theme + ' #co-guides');
      assert.ok((await ov()) <= 2, '#coach guides overflow ' + (await ov()));
      await page.goto(base + '#coach/g/a11y-guide'); await page.waitForSelector('#co-guide-text');
      assert.deepStrictEqual(await small('#co-guide .btn, #co-guide-text, #co-guide-del, #co-guide-fit button'), [], theme + ' guide page targets');
      assert.deepStrictEqual(await bad('#co-guide'), [], theme + ' #co-guide');
      assert.ok((await ov()) <= 2, '#coach/g overflow ' + (await ov()));
    });
  }
  // Task 781: Move kg setting (#wo-unit, [data-wstepkg]) and Progress "Fix a past set" (#wo-pastfix, open edit row)
  for (const [ts, theme, vw] of [[1, 'light', 360], [1.3, 'light', 320], [1.3, 'dark', 320], [1.3, 'night', 320]]) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('781 Move kg + Fix a past set at ' + ts + 'x ' + theme + ' (' + vw + 'px)', async () => {
      await page.setViewportSize({ width: vw, height: 760 });
      await look(ts, theme);
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      const ov = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      await page.clock.setSystemTime(new Date(2026, 11, 14, 10, 0));
      await page.evaluate(() => {
        const wk = WorkoutCore.defaults();
        wk.equipment = 'adjustable'; wk.unit = 'kg';
        wk.sessions = [{ id: 's-kg', date: '2026-12-13', day: 'B', start: '2026-12-13T22:00:00.000Z', end: '2026-12-13T23:00:00.000Z',
          sets: [{ i: 0, ex: 'Single Leg RDL', n: 1, val: 12, w: 15, at: '2026-12-13T22:05:00.000Z' }, { i: 4, ex: 'Dead Bug', n: 1, val: 8, w: null, at: '2026-12-13T22:50:00.000Z' }] }];
        localStorage.setItem('wl.workout.v1', JSON.stringify(wk));
        if (window.WL && WL.modules && WL.modules.workout) WL.modules.workout.reload();
      });
      await page.goto(base + '#workout/settings'); await page.reload(); await page.waitForSelector('#wo-unit');
      assert.deepStrictEqual(await small('[data-wunit], [data-wstepkg]'), [], theme + ' ' + ts + 'x #wo-unit / kg jump targets');
      assert.deepStrictEqual(await bad('#view'), [], theme + ' #workout/settings kg');
      assert.ok((await ov()) <= 2, '#workout/settings kg overflow ' + (await ov()));
      await page.goto(base + '#workout/history'); await page.waitForSelector('#wo-pastfix');
      await page.click('#wo-pastfix summary');
      await page.click('#wo-pastfix [data-pfix="1"]'); await page.waitForSelector('#wo-pastfix .pf-wt');
      assert.deepStrictEqual(await small('#wo-pastfix summary, #wo-pastfix [data-pfix], #wo-pastfix .pf-edit input, #wo-pastfix .pf-edit button'), [], theme + ' ' + ts + 'x #wo-pastfix targets');
      assert.deepStrictEqual(await bad('#wo-pastfix'), [], theme + ' #wo-pastfix');
      assert.ok((await ov()) <= 2, '#workout/history #wo-pastfix overflow ' + (await ov()));
      await page.click('#wo-pastfix .pf-cancel');
    });
  }
  // Task 600: Tagalog review round-end #tl-live and focused "Another N" at 320 px / 1.3x / night (and light/dark): no overflow, visible focus ring, >= 44 px target
  for (const [ts, theme] of [[1.3, 'night'], [1.3, 'light'], [1.3, 'dark']]) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('600 Tagalog review round-end at ' + ts + 'x ' + theme + ' (320px): #tl-live, focused #tl-next-round ring, no overflow', async () => {
      await page.setViewportSize({ width: 320, height: 760 });
      await look(ts, theme);
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      const ov = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      await page.evaluate(() => {
        localStorage.removeItem('wl.tagalog.sitting');
        const cards = {};
        for (let n = 0; n < 25; n++) cards['salita ' + n] = { en: 'word ' + n, box: 2, due: '2026-11-10', seen: 2, right: 2, wrong: 0, from: 'x' };
        localStorage.setItem('wl.tagalog.v1', JSON.stringify({ packs: {}, done: {}, cards, answers: [], reviews: [] }));
        if (window.WL && WL.modules.tagalog) WL.modules.tagalog.reload();
      });
      await page.goto(base + '#home'); await page.goto(base + '#tagalog/review'); await page.reload();
      await page.waitForSelector('#tl-show');
      // Finish the 20-card round via keyboard (Space + 2) so focus-visible matches on the focused "Another 5" button
      for (let i = 0; i < 20; i++) {
        await page.keyboard.press('Space');
        await page.clock.runFor(450);
        await page.keyboard.press('2');
      }
      await page.waitForSelector('#tl-next-round');
      await page.clock.runFor(100);
      const info = await page.evaluate(() => {
        const live = document.getElementById('tl-live');
        const btn = document.getElementById('tl-next-round');
        const cs = btn ? getComputedStyle(btn) : null;
        const cardBg = getComputedStyle(document.getElementById('tl-card')).backgroundColor;
        const rgb = (s) => (s.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number);
        const lum = (c) => { c = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
        const ol = cs ? lum(rgb(cs.outlineColor)) : 0, bl = lum(rgb(cardBg));
        const ringContrast = cs ? (Math.max(ol, bl) + 0.05) / (Math.min(ol, bl) + 0.05) : 0;
        const lr = live ? live.getBoundingClientRect() : null;
        return {
          activeId: document.activeElement && document.activeElement.id,
          liveAttr: live && live.getAttribute('aria-live'),
          liveText: live && live.textContent,
          liveClipped: !!(lr && lr.width <= 1 && lr.height <= 1),
          focusVisible: !!(btn && btn.matches(':focus-visible')),
          outlineStyle: cs && cs.outlineStyle,
          outlineWidth: cs ? parseFloat(cs.outlineWidth) : 0,
          ringContrast: Math.round(ringContrast * 10) / 10
        };
      });
      assert.strictEqual(info.activeId, 'tl-next-round', 'focus moved to Another N: ' + JSON.stringify(info));
      assert.strictEqual(info.liveAttr, 'polite');
      assert.ok(/Round done: 20 of 20 got\. 5 more due\./.test(info.liveText), info.liveText);
      assert.strictEqual(info.liveClipped, true, '#tl-live stays visually clipped (1x1): ' + JSON.stringify(info));
      assert.strictEqual(info.focusVisible, true, 'Another N matches :focus-visible: ' + JSON.stringify(info));
      assert.ok(info.outlineStyle !== 'none' && info.outlineWidth >= 2, 'visible focus ring: ' + JSON.stringify(info));
      assert.ok(info.ringContrast >= min, theme + ' focus ring contrast >= ' + min + ': ' + JSON.stringify(info));
      assert.deepStrictEqual(await small('#tl-next-round, #tl-back'), [], theme + ' #tl-next-round/#tl-back targets');
      assert.deepStrictEqual(await bad('#tl-card'), [], theme + ' #tl-card round-end contrast');
      assert.ok((await ov()) <= 2, theme + ' #tagalog/review round-end overflow ' + (await ov()));
    });
  }
  // Task 618: Settings storage breakdown (#wl-space-parts): wl.notes.draft goes under "App", wl.tagalog.sitting under "Tagalog"
  await t.step('618 Settings #wl-space-parts files wl.notes.draft under App and wl.tagalog.sitting under Tagalog (320px / 1.3x / night)', async () => {
    await page.setViewportSize({ width: 320, height: 760 });
    await look(1.3, 'night');
    const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < 3);
    const ov = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.evaluate(() => {
      Object.keys(localStorage).forEach((k) => { if (/^(wl|fc)\./.test(k) && k !== 'wl.shell.v1') localStorage.removeItem(k); });
      localStorage.setItem('wl.tagalog.sitting', JSON.stringify({ at: Date.now(), k: { pad: 't'.repeat(60000) } }));
      localStorage.setItem('wl.notes.draft', JSON.stringify({ text: 'd'.repeat(40000) }));
    });
    await page.goto(base + '#settings'); await page.reload();
    await page.waitForSelector('#wl-space-parts summary');
    await page.click('#wl-space-parts summary');
    const rows = await page.$$eval('#wl-space-parts li', (els) => els.map((e) => e.textContent.trim()));
    const tlRow = rows.find((r) => /^Tagalog: (\d+)%$/.test(r));
    const appRow = rows.find((r) => /^App: (\d+)%$/.test(r));
    assert.ok(tlRow && parseInt(tlRow.match(/(\d+)/)[1], 10) >= 50, 'wl.tagalog.sitting filed under Tagalog: ' + JSON.stringify(rows));
    assert.ok(appRow && parseInt(appRow.match(/(\d+)/)[1], 10) >= 30, 'wl.notes.draft filed under App: ' + JSON.stringify(rows));
    assert.ok(!rows.some((r) => /Notes/i.test(r)), 'no stray Notes bucket: ' + JSON.stringify(rows));
    assert.deepStrictEqual(await small('#wl-space-parts summary'), [], '#wl-space-parts summary target');
    assert.deepStrictEqual(await bad('#wl-space-parts'), [], 'night #wl-space-parts contrast');
    assert.ok((await ov()) <= 2, '#settings #wl-space-parts overflow ' + (await ov()));
    await page.evaluate(() => { localStorage.removeItem('wl.tagalog.sitting'); localStorage.removeItem('wl.notes.draft'); });
  });
  // Tasks 624 + 628: Cooking shopping list ticks ([data-buy]) and Tagalog review rating buttons at 320 px / 1.3x:
  // 44 px, aria-label Mark bought / Unmark, and a keyboard focus ring that stands out from what's behind it
  const ringInfo = (sel) => page.evaluate((sel) => {
    const el = document.querySelector(sel); if (!el) return null;
    const cs = getComputedStyle(el);
    const rgb = (s) => (s.match(/[\d.]+/g) || [0, 0, 0]).map(Number);
    const lum = (c) => { c = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    let bgEl = el.parentElement, bg = null; // the ring is drawn outside the button: compare with what's behind it
    while (bgEl) { const b = rgb(getComputedStyle(bgEl).backgroundColor); if (b.length < 4 || b[3] > 0) { bg = b; break; } bgEl = bgEl.parentElement; }
    bg = bg || [255, 255, 255];
    const a = lum(rgb(cs.outlineColor)), b = lum(bg);
    return { focusVisible: el.matches(':focus-visible'), style: cs.outlineStyle, width: parseFloat(cs.outlineWidth),
      ring: Math.round((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) * 10) / 10, label: el.getAttribute('aria-label') || '' };
  }, sel);
  for (const theme of ['light', 'dark', 'night']) {
    const min = 3; // WCAG 1.4.11: a focus indicator needs 3:1 against what's next to it
    await t.step('624/628 shopping ticks and review buttons at 1.3x ' + theme + ' (320px): 44 px, labels, focus ring', async () => {
      await page.setViewportSize({ width: 320, height: 760 });
      await look(1.3, theme);
      const ov = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      await page.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('wl.cook.v1') || 'null') || CookCore.defaults();
        const d = new Date(Date.now());
        s.pantry = []; s.bought = {};
        CookCore.applyAiPlan(s, { days: [{ date: CookCore.iso(d), dinner: { title: 'Garlic rice', steps: ['Cook'], ingredients: [{ name: 'garlic', qty: 4, unit: 'clove', cat: 'produce' }, { name: 'jasmine rice', qty: 2, unit: 'cup', cat: 'pantry' }] } }] }, d);
        localStorage.setItem('wl.cook.v1', JSON.stringify(s));
      });
      await page.goto(base + '#home'); await page.goto(base + '#cook/pantry'); await page.reload();
      await page.waitForSelector('#ck-shop [data-buy]');
      assert.deepStrictEqual(await small('#ck-shop [data-buy]'), [], theme + ' [data-buy] targets');
      const labels = await page.$$eval('#ck-shop [data-buy]', (els) => els.map((e) => e.getAttribute('aria-label')));
      assert.ok(labels.length >= 2 && labels.every((l) => /^Mark bought: \S/.test(l)), JSON.stringify(labels));
      await page.keyboard.press('Shift'); // keyboard modality, so focus() shows :focus-visible
      await page.focus('#ck-shop [data-buy="0"]');
      let r = await ringInfo('#ck-shop [data-buy="0"]');
      assert.ok(r.focusVisible && r.style !== 'none' && r.width >= 2, theme + ' tick focus ring ' + JSON.stringify(r));
      assert.ok(r.ring >= min, theme + ' tick focus ring contrast ' + JSON.stringify(r));
      await page.keyboard.press('Enter');
      await page.waitForSelector('#ck-shop li.is-done [data-buy]');
      const done = await page.$eval('#ck-shop li.is-done [data-buy]', (e) => e.getAttribute('aria-label'));
      assert.ok(/^Unmark \S/.test(done), done);
      assert.deepStrictEqual(await small('#ck-shop [data-buy]'), [], theme + ' [data-buy] targets after a tick');
      assert.ok((await ov()) <= 2, theme + ' #cook/pantry overflow ' + (await ov()));

      await page.evaluate(() => {
        localStorage.removeItem('wl.tagalog.sitting');
        const cards = {};
        for (let n = 0; n < 3; n++) cards['salita ' + n] = { en: 'word ' + n, box: 2, due: '2026-11-10', seen: 2, right: 2, wrong: 0, from: 'x' };
        localStorage.setItem('wl.tagalog.v1', JSON.stringify({ packs: {}, done: {}, cards, answers: [], reviews: [] }));
      });
      await page.goto(base + '#home'); await page.goto(base + '#tagalog/review'); await page.reload();
      await page.waitForSelector('#tl-show');
      await page.keyboard.press('Space');
      await page.waitForSelector('#tl-yes');
      assert.deepStrictEqual(await small('#tl-no, #tl-yes, #tl-easy'), [], theme + ' review buttons targets');
      for (const id of ['#tl-no', '#tl-yes', '#tl-easy']) {
        await page.keyboard.press('Shift');
        await page.focus(id);
        r = await ringInfo(id);
        assert.ok(r && r.focusVisible && r.style !== 'none' && r.width >= 2, theme + ' ' + id + ' focus ring ' + JSON.stringify(r));
        assert.ok(r.ring >= min, theme + ' ' + id + ' focus ring contrast ' + JSON.stringify(r));
      }
      assert.ok((await ov()) <= 2, theme + ' #tagalog/review overflow ' + (await ov()));
    });
  }
  // Task 643: Home's longer Tagalog line ("lesson 7 of week N + a short review (20 of 114) (week M is ready)") and
  // #tl-card-weeks at 320 px / 1.3x: wraps cleanly, no overflow, the link stays one >= 44 px target, contrast passes
  for (const theme of ['light', 'dark', 'night']) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('643 Home longer Tagalog line and #tl-card-weeks at 1.3x ' + theme + ' (320px)', async () => {
      await page.setViewportSize({ width: 320, height: 760 });
      await look(1.3, theme);
      const ov = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      const info = await page.evaluate(() => {
        const packs = (window.TL_PACKS || []).slice().sort((a, b) => (a.id < b.id ? -1 : 1));
        const prev = packs[packs.length - 2], latest = packs[packs.length - 1];
        const p = latest.id.slice(0, 10).split('-').map(Number);
        return { prevId: prev.id, prevWeek: prev.week, latestId: latest.id, latestWeek: latest.week, y: p[0], m: p[1], d: p[2] };
      });
      await page.clock.setSystemTime(new Date(info.y, info.m - 1, info.d + 2, 18, 0));
      await page.evaluate(({ prevId, latestId }) => {
        localStorage.removeItem('wl.tagalog.sitting');
        const done = {};
        (window.TL_PACKS || []).forEach((p) => p.lessons.forEach((l) => {
          if (p.id === latestId) return;
          if (p.id === prevId && l.day >= 7) return;
          done[p.id + '/' + l.day] = '2026-11-20T18:00:00.000Z';
        }));
        const cards = {};
        for (let n = 0; n < 114; n++) cards['salita ' + n] = { en: 'word ' + n, box: 1, due: '2026-11-10', seen: 1, right: 1, wrong: 0, from: 'x' };
        // a review yesterday: an ordinary day, not "back after a break" (723 shows 5 minutes instead)
        const y = new Date(Date.now() - 864e5).toISOString();
        localStorage.setItem('wl.tagalog.v1', JSON.stringify({ packs: {}, done, cards, answers: [], reviews: [{ at: y, tl: 'salita 0', right: true, dir: 'meaning' }] }));
        if (window.WL && WL.modules.tagalog) WL.modules.tagalog.reload();
      }, info);
      await page.goto(base + '#home'); await page.reload();
      await page.waitForSelector('#wl-today a');
      await page.waitForSelector('#tl-card-weeks');
      const res = await page.evaluate(() => {
        const card = document.querySelector('#wl-today');
        const links = [...card.querySelectorAll('a')].filter((a) => /Tagalog:/i.test(a.textContent));
        const a = links[0];
        const r = a ? a.getBoundingClientRect() : null, cr = card.getBoundingClientRect();
        const tk = a ? a.querySelector('.tk').getBoundingClientRect() : null;
        const wk = document.querySelector('#tl-card-weeks'), wr = wk.getBoundingClientRect(), wcr = wk.closest('.card').getBoundingClientRect();
        return {
          linkCount: links.length,
          text: a ? a.textContent.trim() : '',
          h: r ? Math.round(r.height) : 0,
          rightOk: r ? r.right <= cr.right + 1 : false,
          tkW: tk ? Math.round(tk.width) : 0,
          wkText: wk.textContent.trim(),
          wkRightOk: wr.right <= wcr.right + 1
        };
      });
      assert.strictEqual(res.linkCount, 1, 'Tagalog line is a single link: ' + JSON.stringify(res));
      assert.ok(res.text.includes('lesson 7 of week ' + info.prevWeek) && res.text.includes('a short review (20 of 114)') && res.text.includes('(week ' + info.latestWeek + ' is ready)'), res.text);
      assert.ok(res.h >= 44, theme + ' Tagalog today link >= 44 px: ' + res.h);
      assert.strictEqual(res.rightOk, true, theme + ' Tagalog today link stays inside #wl-today: ' + JSON.stringify(res));
      assert.ok(res.tkW >= 14, theme + ' .tk checkbox mark does not collapse: ' + JSON.stringify(res));
      assert.ok(res.wkText.includes('Lesson 7 of week ' + info.prevWeek) && res.wkText.includes('week ' + info.latestWeek), res.wkText);
      assert.strictEqual(res.wkRightOk, true, theme + ' #tl-card-weeks stays inside card: ' + JSON.stringify(res));
      assert.deepStrictEqual(await bad('#wl-today'), [], theme + ' #wl-today contrast');
      assert.deepStrictEqual(await bad('#tl-card-weeks'), [], theme + ' #tl-card-weeks contrast');
      assert.ok((await ov()) <= 2, theme + ' #home overflow ' + (await ov()));
    });
  }
  // Task 730 (723/729): Tagalog back after a break: Home's card (offer and done), the Tagalog page's #tl-back and the
  // quick round's end at 320 px / 1.3x in light/dark/night: contrast, >= 44 px targets, no overflow
  for (const theme of ['light', 'dark', 'night']) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('730 Tagalog 5 minutes after a break at 1.3x ' + theme + ' (320px): Home card, #tl-back, quick round end', async () => {
      await page.setViewportSize({ width: 320, height: 760 });
      await look(1.3, theme);
      const ov = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      await page.clock.setSystemTime(new Date(2026, 11, 12, 18, 0));
      await page.evaluate(() => {
        localStorage.removeItem('wl.tagalog.sitting');
        const cards = {};
        for (let n = 0; n < 15; n++) cards['salita ' + n] = { en: 'word ' + n, box: 2, due: '2026-12-02', seen: 2, right: 2, wrong: 0, from: 'x' };
        localStorage.setItem('wl.tagalog.v1', JSON.stringify({ packs: {}, done: { '2026-11-18/1': '2026-12-01T20:00:00.000Z' }, cards, answers: [], reviews: [] }));
        const me = JSON.parse(localStorage.getItem('wl.me.v1') || '{}'); if (me.checkins) delete me.checkins['2026-12-12']; localStorage.setItem('wl.me.v1', JSON.stringify(me));
        if (window.WL && WL.modules.tagalog) WL.modules.tagalog.reload();
      });
      await page.goto(base + '#home'); await page.reload();
      await page.waitForSelector('#tl-card-quick');
      const card = '.home-card[data-module="tagalog"]';
      assert.deepStrictEqual(await bad(card), [], theme + ' Home back card contrast');
      assert.deepStrictEqual(await small(card + ' a'), [], theme + ' Home back card targets');
      assert.ok((await ov()) <= 2, theme + ' #home overflow ' + (await ov()));
      await page.goto(base + '#tagalog');
      await page.waitForSelector('#tl-back');
      assert.deepStrictEqual(await bad('#tl-back'), [], theme + ' #tl-back contrast');
      assert.deepStrictEqual(await small('#tl-back a'), [], theme + ' #tl-back targets');
      assert.ok((await ov()) <= 2, theme + ' #tagalog overflow ' + (await ov()));
      await page.click('#tl-back-quick');
      await page.waitForSelector('#tl-show');
      for (let i = 0; i < 10; i++) { await page.keyboard.press('Space'); await page.clock.runFor(450); await page.keyboard.press('2'); }
      await page.waitForSelector('#tl-quick-done');
      assert.deepStrictEqual(await bad('#tl-card'), [], theme + ' quick round end contrast');
      assert.deepStrictEqual(await small('#tl-card a, #tl-card button'), [], theme + ' quick round end targets');
      assert.ok((await ov()) <= 2, theme + ' quick round overflow ' + (await ov()));
      await page.goto(base + '#home');
      await page.waitForSelector('#tl-card-back');
      assert.ok(/Back in: 5 minutes done/.test(await page.textContent(card)));
      assert.deepStrictEqual(await bad(card), [], theme + ' Home done card contrast');
      assert.deepStrictEqual(await small(card + ' a'), [], theme + ' Home done card targets');
    });
  }
  // Task 656: Cooking "Price this list at my stores" (#ck-stores setup form, priced store results incl. Other,
  // #ck-price-stale, #ck-price-copy) and Copy list (#ck-shop-copy) at 320 px / 1.3x in light/dark/night
  for (const theme of ['light', 'dark', 'night']) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('656 Cooking store prices & Copy list at 1.3x ' + theme + ' (320px): targets, overflow, contrast', async () => {
      await page.setViewportSize({ width: 320, height: 760 });
      await look(1.3, theme);
      const ov = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      // (a) Unconfigured #ck-stores setup form + #ck-shop-copy
      await page.evaluate(() => {
        const s = CookCore.defaults(), d = new Date(Date.now());
        CookCore.ensureWeekPlan(s, d);
        CookCore.applyAiPlan(s, { days: [{ date: CookCore.iso(d), dinner: { title: 'Garlic salmon', steps: ['Cook'], ingredients: [
          { name: 'salmon fillets', qty: 2, unit: 'pcs', cat: 'meat' }, { name: 'spinach', qty: 200, unit: 'g', cat: 'produce' }
        ] } }] }, d);
        localStorage.setItem('wl.cook.v1', JSON.stringify(s));
        if (window.WL && WL.modules.cook) WL.modules.cook.reload();
      });
      await page.goto(base + '#home'); await page.goto(base + '#cook/pantry'); await page.reload();
      await page.waitForSelector('#ck-shop-copy');
      await page.waitForSelector('#ck-stores-form');
      assert.deepStrictEqual(await small('#ck-shop-copy, #ck-stores-form button, #ck-stores-form input'), [], theme + ' #ck-shop-copy & #ck-stores-form targets');
      assert.deepStrictEqual(await bad('#ck-shop'), [], theme + ' #ck-shop contrast');
      assert.deepStrictEqual(await bad('#ck-stores'), [], theme + ' #ck-stores form contrast');
      assert.ok((await ov()) <= 2, theme + ' #cook/pantry setup form overflow ' + (await ov()));
      // (b) Configured #ck-stores with priced results (incl. Other store, sale/est, #ck-price-stale, #ck-price-copy)
      await page.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('wl.cook.v1'));
        const d = new Date(Date.now());
        CookShop.setStores(s, [{ name: 'Store A', worth: 0 }, { name: 'Store B', worth: 20 }]);
        CookShop.applyAnswer(s, {
          checked: CookCore.iso(d),
          stores: [
            { name: 'Store A', subtotal: 12.5, items: [{ item: 'salmon fillets', buy: 'Fresh Atlantic 450 g', price: 12.5, unitPrice: '$27.78/kg', sale: true }] },
            { name: 'Store X', items: [{ item: 'spinach', buy: 'Baby spinach 227 g', price: 3.49, estimate: true }] }
          ],
          total: 15.99,
          options: [{ label: 'all at Store A', total: 15.99 }, { label: 'all at Store B', total: 18.2 }],
          why: 'Store A is cheaper overall.',
          missing: ['sinigang mix']
        }, d, 'stale-key-forces-stale-banner');
        localStorage.setItem('wl.cook.v1', JSON.stringify(s));
        if (window.WL && WL.modules.cook) WL.modules.cook.reload();
      });
      await page.reload();
      await page.waitForSelector('#ck-price-res');
      await page.waitForSelector('#ck-price-stale');
      await page.waitForSelector('#ck-price-copy');
      assert.deepStrictEqual(await small('#ck-stores button'), [], theme + ' #ck-stores result targets');
      assert.deepStrictEqual(await bad('#ck-stores'), [], theme + ' #ck-stores result contrast');
      assert.ok((await ov()) <= 2, theme + ' #cook/pantry priced results overflow ' + (await ov()));
    });
  }
  // Task 658: Cooking "In the fridge, cooked" (#ck-cooked: Had some / Gone / eat-today / past-3-day warning)
  // & post-"Made it" "Any left over?" chips (655), plus #link multi-PC list (#lk-pcs: Make main / Remove / Add a backup PC)
  // at 320 px / 1.3x in light/dark/night
  for (const theme of ['light', 'dark', 'night']) {
    const min = theme === 'night' ? 3 : 4.5;
    await t.step('658 Cooking #ck-cooked, Any left over? chips & #link #lk-pcs at 1.3x ' + theme + ' (320px)', async () => {
      await page.setViewportSize({ width: 320, height: 760 });
      await look(1.3, theme);
      const ov = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      const bad = async (sel) => (await contrast(sel)).filter((x) => x.r < min);
      await page.evaluate(() => {
        const s = CookCore.defaults(), d = new Date(Date.now());
        const tIso = CookCore.iso(d);
        CookCore.ensureWeekPlan(s, d);
        CookCore.applyAiPlan(s, { days: [{ date: tIso, lunch: { title: 'Chicken tinola', steps: ['Simmer'], ingredients: [{ name: 'chicken', qty: 400, unit: 'g', cat: 'meat' }] } }] }, d);
        s.plan.days[tIso].lunch.status = 'made';
        const ago = (n) => { const x = new Date(d.getTime()); x.setDate(x.getDate() - n); return CookCore.iso(x); };
        CookPlan.setCooked(s, ago(0), 'dinner', 'Garlic salmon', 2);
        CookPlan.setCooked(s, ago(3), 'dinner', 'Cantonese chicken', 1);
        CookPlan.setCooked(s, ago(4), 'lunch', 'Old sinigang stew', 3);
        localStorage.setItem('wl.cook.v1', JSON.stringify(s));
        if (window.WL && WL.modules.cook) WL.modules.cook.reload();
      });
      await page.goto(base + '#home'); await page.goto(base + '#cook'); await page.reload();
      await page.waitForSelector('#ck-cooked');
      await page.waitForSelector('.ck-left-ask');
      assert.deepStrictEqual(await small('#ck-cooked button, .ck-left-ask button'), [], theme + ' #ck-cooked & .ck-left-ask targets');
      assert.deepStrictEqual(await bad('#ck-cooked'), [], theme + ' #ck-cooked contrast');
      assert.deepStrictEqual(await bad('.ck-left-ask'), [], theme + ' .ck-left-ask contrast');
      assert.ok((await ov()) <= 2, theme + ' #cook cooked/left-ask overflow ' + (await ov()));
      // Multi-PC list (#lk-pcs) + "Add a backup PC" form (#lk-pair-card)
      await page.evaluate(() => {
        window.__pcs = [{ host: '192.168.1.20', name: 'Home PC' }, { host: '192.168.1.50', name: 'Home Lab' }];
      });
      await page.goto(base + '#home'); await page.goto(base + '#link');
      await page.waitForSelector('#lk-pcs');
      await page.waitForSelector('#lk-add');
      assert.deepStrictEqual(await small('#lk-pcs button, #lk-add, #lk-sync, #lk-test'), [], theme + ' #lk-pcs targets');
      assert.deepStrictEqual(await bad('#lk-pcs'), [], theme + ' #lk-pcs contrast');
      assert.ok((await ov()) <= 2, theme + ' #link multi-PC overflow ' + (await ov()));
      await page.click('#lk-add');
      await page.waitForSelector('#lk-pair-card');
      await page.waitForSelector('#lk-add-cancel');
      assert.deepStrictEqual(await small('#lk-pair-card button, #lk-pair-card input'), [], theme + ' #lk-pair-card backup targets');
      assert.deepStrictEqual(await bad('#lk-pair-card'), [], theme + ' #lk-pair-card backup contrast');
      assert.ok((await ov()) <= 2, theme + ' #link backup PC form overflow ' + (await ov()));
      await page.evaluate(() => { window.__pcs = null; });
    });
  }
  await page.setViewportSize({ width: 360, height: 760 });
  await t.step('no errors', async () => { assert.deepStrictEqual(t.errors, []); });
  await t.close('a11y of new UI');
})().catch((e) => { console.error(String(e && e.stack || e).slice(0, 3000)); process.exit(1); });

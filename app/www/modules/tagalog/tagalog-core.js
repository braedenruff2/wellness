/* Tagalog logic (no DOM): lesson packs (one week of 7 lessons, written each Wednesday by the scheduled Claude run),
   answer checking, spaced review of every word met (Leitner boxes), progress and the weekly summary that the next
   Wednesday's run uses to tailor the following week.
   Storage 'wl.tagalog.v1': { packs:{id: pack} (downloaded), done:{'packId/day': ISO}, cards:{tl:{en, box, due, seen, right, wrong}},
                              answers:[{at, pack, day, ok, prompt}], source, lastCheck } */
(function (root) {
  'use strict';
  var WLD = root.WLDates || require('../../lib/dates.js');
  var INTERVALS = [0, 1, 2, 4, 8, 16, 32]; // days until the next review, by box
  // where new weeks come from (the PC pushes the wellness folder to this GitHub repo; changeable in the app)
  var DEFAULT_SOURCE = 'https://raw.githubusercontent.com/braedenruff2/wellness/main/modules/tagalog/packs/';
  function defaults() { return { packs: {}, done: {}, cards: {}, answers: [], reviews: [], source: DEFAULT_SOURCE, lastCheck: null, settings: { slow: true, walkDark: true } }; }
  var iso = WLD.iso;
  var addDays = WLD.addDays;

  /* Pack format check (used by the build tool, the tests, and before accepting a downloaded pack). */
  /* Authoring checks for a new week (build-packs.cjs refuses a pack that fails them; phones never run these, so a
     week already out stays valid): a prompt like "How do you say 'bottle' in Tagalog?" whose answer is the question
     itself reads as asking for the word (he typed "bote po"): write "Ask an elder how to say 'bottle' in Tagalog". */
  function lintPack(p, checkFn) {
    var e = [], chk = typeof checkFn === 'function' ? checkFn : check;
    // 502: {child} is the only placeholder the phone fills in; {Child}, { child }, {name} would show as typed
    (function walk(v, at) {
      if (typeof v === 'string') {
        (v.match(/\{[^{}]*\}/g) || []).forEach(function (m) { if (m !== '{child}') e.push(at + ': unknown placeholder ' + m + ' (only {child})'); });
      } else if (Array.isArray(v)) v.forEach(function (x, i) { walk(x, at + '[' + i + ']'); });
      else if (v && typeof v === 'object') Object.keys(v).forEach(function (k) { walk(v[k], at ? at + '.' + k : k); });
    })(p, '');
    // 529: the weekly pack's shape (from week 3 on; the first two weeks were written before it): 7 lessons, 6-11 words,
    // a 4-6 line dialogue, one grammar point with examples, a family/culture tip, 5-9 exercises using all four kinds,
    // and every typed answer with an accept list
    if (p && p.week >= 3) {
      if (!p.focus || typeof p.focus !== 'string') e.push('focus missing (one line)');
      if (!Array.isArray(p.lessons) || p.lessons.length !== 7) e.push('a week has 7 lessons');
      ((p && p.lessons) || []).forEach(function (l, i) {
        var w = 'lesson ' + (i + 1) + ': ', n = function (a) { return Array.isArray(a) ? a.length : 0; };
        if (n(l.words) < 6 || n(l.words) > 11) e.push(w + '6-11 words (has ' + n(l.words) + ')');
        if (n(l.dialogue) < 4 || n(l.dialogue) > 6) e.push(w + 'a 4-6 line dialogue (has ' + n(l.dialogue) + ')');
        var g = l.grammar;
        if (!g || !g.title || !g.explain || n(g.examples) < 1) e.push(w + 'one grammar point with title, explain and examples');
        if (typeof l.culture !== 'string' || !l.culture.trim()) e.push(w + 'a family/culture tip');
        var xs = l.exercises || [];
        if (xs.length < 5 || xs.length > 9) e.push(w + '5-9 exercises (has ' + xs.length + ')');
        var kinds = {}; xs.forEach(function (x) { if (x) kinds[x.type] = 1; });
        ['mc', 'listen', 'build', 'type'].forEach(function (k) { if (!kinds[k]) e.push(w + 'no ' + k + ' exercise (mix all four)'); });
        xs.forEach(function (x, j) { if (x && x.type === 'type' && (!Array.isArray(x.accept) || !x.accept.length)) e.push(w + 'exercise ' + (j + 1) + ': a type exercise needs an accept list of reasonable variants'); });
      });
    }
    ((p && p.lessons) || []).forEach(function (l, i) {
      ((l && l.exercises) || []).forEach(function (x, j) {
        if (!x || typeof x.prompt !== 'string' || typeof x.answer !== 'string') return;
        var v = 'lesson ' + (i + 1) + ' exercise ' + (j + 1) + ': ';
        if (/^\s*how do (you|i) say\b/i.test(x.prompt) && /\?\s*$/.test(x.answer)) e.push(v + 'the prompt reads as asking for the word; write "Ask ... how to say \'X\' in Tagalog"');
        if (/\bto an elder\b/i.test(x.prompt) && !/\b(po|ho|opo|oho)\b/i.test(x.answer)) e.push(v + 'an answer to an elder needs po/ho');
        if (x.type === 'type' && /[-‐‑]/.test(x.answer)) {
          // a hyphenated word (mag-aral, araw-araw) must not need the hyphen (485)
          var spaced = x.answer.replace(/[-‐‑]/g, ' ');
          if (!chk(x, spaced)) e.push(v + 'hyphenated answer must pass without the hyphen ("' + spaced + '")');
          var joined = x.answer.replace(/(^|[^A-Za-zÀ-ÿ])([A-Za-z]{1,6})[-‐‑]([aeiouAEIOU][A-Za-zÀ-ÿ]*)/g, function (m, pre, a, b) {
            return b.toLowerCase().indexOf(a.toLowerCase()) === 0 ? m : pre + a + b;
          });
          if (joined !== x.answer && !chk(x, joined)) e.push(v + 'prefix-hyphenated answer must pass joined without the hyphen ("' + joined + '")');
        }
      });
    });
    return e;
  }
  function checkPack(p) {
    var e = [];
    if (!p || typeof p !== 'object') return ['not an object'];
    if (!WLD.isDate(p.id || '')) e.push('id must be a YYYY-MM-DD date');
    if (!p.title) e.push('title missing');
    if (!Array.isArray(p.lessons) || !p.lessons.length) return e.concat('lessons missing');
    p.lessons.forEach(function (l, i) {
      var w = 'lesson ' + (i + 1) + ': ';
      if (l.day !== i + 1) e.push(w + 'day should be ' + (i + 1));
      ['title', 'intro'].forEach(function (k) { if (typeof l[k] !== 'string' || !l[k].trim()) e.push(w + k + ' missing'); });
      if (!Array.isArray(l.words) || l.words.length < 3) e.push(w + 'needs 3+ words');
      (l.words || []).forEach(function (x) { if (!x || !x.tl || !x.en) e.push(w + 'word without tl/en'); });
      var seen = (l.words || []).map(function (x) { return x && norm(x.tl); });
      if (seen.some(function (t, k) { return t && seen.indexOf(t) !== k; })) e.push(w + 'a word is listed twice');
      (l.dialogue || []).forEach(function (x) { if (!x || !x.tl || !x.en) e.push(w + 'dialogue line without tl/en'); });
      if (!Array.isArray(l.exercises) || l.exercises.length < 3) e.push(w + 'needs 3+ exercises');
      (l.exercises || []).forEach(function (x, j) {
        var v = w + 'exercise ' + (j + 1) + ': ';
        if (['mc', 'listen', 'build', 'type'].indexOf(x.type) < 0) { e.push(v + 'unknown type ' + x.type); return; }
        if (typeof x.answer !== 'string' || !x.answer) e.push(v + 'answer missing');
        if ((x.type === 'mc' || x.type === 'listen') && (!Array.isArray(x.options) || x.options.indexOf(x.answer) < 0)) e.push(v + 'options must include the answer');
        if (x.type === 'listen' && !x.say) e.push(v + 'listen needs say');
        if (Array.isArray(x.options)) { var on = x.options.map(norm); if (on.some(function (o, k) { return !o || on.indexOf(o) !== k; })) e.push(v + 'options must be different from each other'); }
        if (x.accept !== undefined && (!Array.isArray(x.accept) || x.accept.some(function (a) { return typeof a !== 'string' || !a.trim(); }))) e.push(v + 'accept must be a list of answers');
        if (x.type === 'build' && (!Array.isArray(x.words) || norm(x.words.slice().sort().join(' ')) !== norm(x.answer.split(/\s+/).sort().join(' ')))) e.push(v + 'build words must be exactly the answer’s words');
        if (x.type !== 'listen' && !x.prompt) e.push(v + 'prompt missing');
        if (x.poOptional !== undefined && (x.poOptional !== true || x.type !== 'type' || !/\b(po|ho)\b/.test(norm(x.answer)))) e.push(v + 'poOptional: only true, on a type exercise whose answer has po');
      });
    });
    return e;
  }

  /* Compare typed answers kindly: case, punctuation, extra spaces, accents a keyboard adds (é, ñ), a hyphen or a space
     ("araw-araw" / "araw araw") and the ho/po variant don't matter. */
  function norm(s) {
    s = String(s || '').toLowerCase();
    if (s.normalize) s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return s.replace(/[’‘`´']/g, "'").replace(/[-‐‑–—_/]/g, ' ').replace(/[.,!?;:"“”…()¿¡]/g, '').replace(/\s+/g, ' ').trim();
  }
  /* norm(), but the hyphen after a prefix before a vowel just goes ("magaral" for "mag-aral", "pagibig" for
     "pag-ibig": a common way to type it), and so do apostrophes ("maam", "yan", "di"). A doubled word keeps its break
     ("araw-araw" is not "arawaraw"). */
  function normJoin(s) {
    return norm(String(s || '').replace(/[’‘`´']/g, '').replace(/(^|[^A-Za-zÀ-ÿ])([A-Za-z]{1,6})[-‐‑]([aeiouAEIOU][A-Za-zÀ-ÿ]*)/g, function (m, pre, a, b) {
      return b.toLowerCase().indexOf(a.toLowerCase()) === 0 ? m : pre + a + b;
    }));
  }
  /* Word shown on a build-exercise bubble: all lowercase with sentence punctuation removed so capitals and
     periods/question marks never give away which word goes first or last. */
  function bubbleWord(w) {
    return String(w || '').toLowerCase().replace(/[.,!?;:"“”‘’…()¿¡]/g, '').trim();
  }
  function check(ex, given) {
    var g = norm(given);
    if (!g) return false;
    var ok = [ex.answer].concat(ex.accept || []).map(norm);
    if (ok.indexOf(g) >= 0 || ok.indexOf(g.replace(/\bho\b/g, 'po')) >= 0) return true;
    var gj = normJoin(given).replace(/\bho\b/g, 'po');
    if ([ex.answer].concat(ex.accept || []).some(function (a) { return /[-‐‑’‘`´']/.test(a) && normJoin(a).replace(/\bho\b/g, 'po') === gj; })) return true;
    // a missing "po"/"ho" only where the lesson marks it optional (poOptional), never by default
    return !!ex.poOptional && ok.map(noPo).indexOf(noPo(g)) >= 0;
  }
  function noPo(s) { return s.replace(/\b(po|ho)\b/g, ' ').replace(/\s+/g, ' ').trim(); }
  /* Right, but in other words than the lesson's own answer (an accepted variant): the lesson's version, to see it too.
     '' when he typed the lesson's answer itself (or it only differs by po/ho, case, accents or punctuation). */
  function altOf(ex, given) {
    if (!ex || ex.type !== 'type' || !check(ex, given)) return '';
    var g = normHo(given), a = normHo(ex.answer);
    var gj = normJoin(given).replace(/\bho\b/g, 'po'), aj = normJoin(ex.answer).replace(/\bho\b/g, 'po');
    return g === a || noPo(g) === noPo(a) || gj === aj || noPo(gj) === noPo(aj) ? '' : ex.answer;
  }
  function normHo(s) { return norm(s).replace(/\bho\b/g, 'po'); }
  /* For word order: a prefix hyphen joins (nag-aaral is one word), so the short words after it are found. */
  function normJoinHo(s) { return normJoin(s).replace(/\bho\b/g, 'po'); }
  function sortedWords(s) { return s ? s.split(' ').sort().join(' ') : ''; }
  /* Right, but without the "po" the answer has: a gentle note (only on poOptional exercises). */
  function missedPo(ex, given) {
    var g = norm(given);
    return !!ex.poOptional && check(ex, given) && !/\b(po|ho)\b/.test(g);
  }
  /* The little words that follow a sentence's first word (pronouns and na, pa, ba, po...): the run of them at index 1+. */
  var PRON = ['ako', 'ka', 'siya', 'kami', 'tayo', 'sila', 'kayo', 'ko', 'mo', 'niya', 'namin', 'natin', 'nila', 'ninyo'];
  var ENC = PRON.concat(['na', 'pa', 'ba', 'po', 'din', 'rin', 'lang', 'daw', 'raw', 'naman', 'nga']);
  var PRON2 = ['ako', 'siya', 'kami', 'tayo', 'sila', 'kayo', 'niya', 'namin', 'natin', 'nila', 'ninyo'];
  var PART1 = ['na', 'pa', 'po', 'ba'];
  /* A one-syllable particle the answer puts before a two-syllable pronoun but the given run puts after it: [particle, pronoun]. */
  function clusterSwap(cc, gc) {
    for (var a = 0; a < cc.length; a++) {
      if (PART1.indexOf(cc[a]) < 0) continue;
      for (var b = a + 1; b < cc.length; b++) {
        if (PRON2.indexOf(cc[b]) < 0) continue;
        var ga = gc.indexOf(cc[a]), gb = gc.indexOf(cc[b]);
        if (ga >= 0 && gb >= 0 && ga > gb) return [cc[a], cc[b]];
      }
    }
    return null;
  }
  function cluster(words) { var out = []; for (var i = 1; i < words.length && ENC.indexOf(words[i]) >= 0; i++) out.push(words[i]); return out; }
  /* Same words as the answer (or an accepted answer) in a different order: a specific word-order hint instead of plain
     wrong, when a short pronoun is out of second place or on an ang/ng/si/ni sentence. */
  function orderHint(ex, given) {
    if (!ex || !ex.answer || ex.type === 'mc' || ex.type === 'listen') return '';
    if (check(ex, given)) return '';
    var g = normJoinHo(given);
    if (!g) return '';
    var gw = g.split(' ');
    if (gw.length < 3) return '';
    var gKey = sortedWords(g), gNoPo = ex.poOptional ? sortedWords(noPo(g)) : '';
    var cands = [ex.answer].concat(ex.accept || []);
    for (var i = 0; i < cands.length; i++) {
      var c = normJoinHo(cands[i]), cw = c.split(' ');
      // short words (siya, ako, kami, ko...) sit right after the first word: "Bakit siya umiiyak?", not "Bakit umiiyak siya?"
      if (cw.length === gw.length && sortedWords(c) === gKey) {
        var pron = cluster(cw).filter(function (w) { return PRON.indexOf(w) >= 0; }), gc = cluster(gw);
        var off = pron.filter(function (w) { return gc.indexOf(w) < 0; })[0];
        if (off) return 'Right words; short words like ' + off + ' go right after the first word: ' + (i === 0 ? ex.answer : cands[i]);
        // inside that run, one-syllable na / pa / po / ba come before ako, siya, kayo...: "Nag-aaral pa po ako", not "pa ako po"
        var swap = clusterSwap(cluster(cw), gc);
        if (swap) return 'Right words; short words like ' + swap[0] + ' come before ' + swap[1] + ': ' + (i === 0 ? ex.answer : cands[i]);
      }
      if (!/\b(ang|ng|si|ni)\b/.test(c)) continue;
      var match = (c.split(' ').length === gw.length && sortedWords(c) === gKey) ||
        (!!ex.poOptional && noPo(c).split(' ').length >= 3 && sortedWords(noPo(c)) === gNoPo);
      if (match) return 'Right words; in Tagalog the doer comes after the verb: ' + (i === 0 ? ex.answer : cands[i]);
    }
    return '';
  }

  /* Linker helpers for linkerHint(): missing -ng / na, extra -ng on a pronoun, or extra -ng after hindi. */
  var LINK_PARTICLES = ['pa', 'na', 'po'];
  function noLinkerMsg(base, afterHindi, show) {
    return 'Almost: no linker here (' + base + ', not ' + base + 'ng' + (afterHindi ? ', after hindi' : '') +
      '). The -ng only links a describing word like palagi or gusto to what follows (palagi siyang masaya): ' + show;
  }
  function missingLinkerIn(cw, gw, show) {
    // -ng joined to the word: same number of words, one differs only by its -ng ending
    if (cw.length === gw.length) {
      var diff = [];
      for (var k = 0; k < cw.length; k++) if (cw[k] !== gw[k]) diff.push(k);
      if (diff.length === 1 && cw[diff[0]] === gw[diff[0]] + 'ng' && gw[diff[0]].length >= 2)
        return 'Almost: add the linker -ng (' + cw[diff[0]] + '): ' + show;
    }
    // na between two words
    if (cw.length === gw.length + 1) {
      for (var j = 1; j < cw.length - 1; j++) {
        if (cw[j] === 'na' && cw.slice(0, j).concat(cw.slice(j + 1)).join(' ') === gw.join(' '))
          return 'Almost: add the linker na (' + cw[j - 1] + ' na ' + cw[j + 1] + '): ' + show;
      }
    }
    return '';
  }
  function extraLinkerIn(cw, gw, show) {
    // an extra -ng on a short word that needs none: "Hindi akong pagod" for "Hindi ako pagod"
    if (cw.length !== gw.length) return '';
    var diff = [];
    for (var k = 0; k < cw.length; k++) if (cw[k] !== gw[k]) diff.push(k);
    if (diff.length !== 1 || gw[diff[0]] !== cw[diff[0]] + 'ng' || PRON.indexOf(cw[diff[0]]) < 0) return '';
    var w0 = cw[diff[0]], prev = cw.slice(0, diff[0]).filter(function (w) { return LINK_PARTICLES.indexOf(w) < 0; }).pop();
    return noLinkerMsg(w0, prev === 'hindi' || prev === 'di', show);
  }
  function hindiExtraLinker(ex, gw) {
    // "hindi akong ..." / "hindi pa siyang ...": after hindi the short word never takes -ng, whatever else differs,
    // when the lesson's answer has hindi (pa/na/po) + that short word
    var hi = gw.indexOf('hindi') >= 0 ? gw.indexOf('hindi') : gw.indexOf('di');
    if (hi < 0) return '';
    var j = hi + 1; while (j < gw.length && LINK_PARTICLES.indexOf(gw[j]) >= 0) j++;
    var gp = gw[j] || '', base = gp.replace(/ng$/, '');
    if (gp === base || PRON.indexOf(base) < 0) return '';
    var ans = normHo(ex.answer).split(' ');
    if (ans.indexOf(base) >= 0 && (ans.indexOf('hindi') >= 0 || ans.indexOf('di') >= 0) && ans.indexOf(gp) < 0)
      return noLinkerMsg(base, true, ex.answer);
    return '';
  }
  /* Right except a missing linker: "gusto ko bumili" for "gusto kong bumili", "apat buwan" for "apat na buwan". */
  function linkerHint(ex, given) {
    if (!ex || !ex.answer || ex.type !== 'type' || check(ex, given)) return '';
    var gw = normHo(given).split(' ').filter(Boolean);
    if (gw.length < 2) return '';
    var cands = [ex.answer].concat(ex.accept || []);
    for (var i = 0; i < cands.length; i++) {
      var cw = normHo(cands[i]).split(' '), show = i === 0 ? ex.answer : cands[i];
      var h = missingLinkerIn(cw, gw, show) || extraLinkerIn(cw, gw, show);
      if (h) return h;
    }
    return hindiExtraLinker(ex, gw);
  }

  /* Right except the verb's repeated syllable (Tagalog's "is doing / will do" form): "gusto kong mag-aaral" for
     "gusto kong mag-aral", or "kumain ako ngayon" for "kumakain ako ngayon". One word differs, by a repeated 1-2
     letter syllable only. */
  var MODALS = ['gusto', 'ayaw', 'ayoko', 'kailangan', 'puwede', 'pwede', 'dapat', 'sana'];
  var VPRE = ['', 'mag', 'nag', 'pag', 'mang', 'nang', 'pang', 'ma', 'na', 'um', 'in', 'i', 'ipa', 'ipag', 'pinag', 'ka', 'maka', 'naka', 'makapag', 'nakapag'];
  function redup(long, short) {
    if (long.length - short.length < 1 || long.length - short.length > 2) return false;
    var L = long.length - short.length;
    for (var k = 0; k + L <= long.length; k++) {
      if (long.slice(0, k) + long.slice(k + L) !== short) continue;
      var ch = long.substr(k, L), before = long.slice(0, k);
      // one letter: only a vowel at the start of the root (a-alis, mag-a-aral, nag-i-isa), never a doubled typo (sallamat)
      if (L === 1) { if (/[aeiou]/.test(ch) && ch === long[k + 1] && VPRE.indexOf(before) >= 0) return true; continue; }
      if (!/^[bcdfghklmnprstvwyz][aeiou]$/.test(ch)) continue;
      // the copied syllable starts the root: at the start or after a prefix (ka-kain, nag-lu-luto, ma-ka-kain)
      if (ch === long.substr(k + L, L) && VPRE.indexOf(before) >= 0) return true;
      // with -um- or -in- it follows the infix's vowel: kuma-ka-in, bumi-bi-li, kina-ka-in, sinu-su-lat
      if (/^[bcdfghklmnprstvwyz](um|in)[aeiou]$/.test(before) && before[3] === ch[1]) return true;
    }
    return false;
  }
  function aspectHint(ex, given) {
    if (!ex || !ex.answer || ex.type !== 'type' || check(ex, given)) return '';
    var gw = normJoin(given).replace(/\bho\b/g, 'po').split(' ').filter(Boolean);
    if (gw.length < 2) return '';
    var cands = [ex.answer].concat(ex.accept || []);
    for (var i = 0; i < cands.length; i++) {
      var cw = normJoin(cands[i]).replace(/\bho\b/g, 'po').split(' '), show = i === 0 ? ex.answer : cands[i];
      if (cw.length !== gw.length) continue;
      var diff = [];
      for (var k = 0; k < cw.length; k++) if (cw[k] !== gw[k]) diff.push(k);
      if (diff.length !== 1) continue;
      var d = diff[0], c = cw[d], g = gw[d], raw = cands[i].replace(/[.,!?;:"“”…()¿¡]/g, '').trim().split(/\s+/), word = (raw.length === cw.length ? raw[d] : c).toLowerCase();
      if (c.length < 4) continue;
      if (redup(g, c)) {
        // the word before may carry its linker: gusto-ng, kailangan-g, puwede-ng
        var trig = cw.slice(0, d).map(function (w) { return MODALS.indexOf(w) >= 0 ? w : MODALS.indexOf(w.replace(/ng$/, '')) >= 0 ? w.replace(/ng$/, '') : w.replace(/g$/, ''); }).filter(function (w) { return MODALS.indexOf(w) >= 0; })[0];
        return 'Almost: ' + (trig ? 'after ' + trig + ' the verb stays plain: ' : 'the verb here is ') + word + ', without the repeated syllable (that means "is doing" or "will do"): ' + show;
      }
      if (redup(c, g)) return 'Almost: the verb here is ' + word + ', with the repeated syllable (it is happening, or will): ' + show;
    }
    return '';
  }

  /* A sentence from the lessons (dialogue line or grammar example) that uses this word, for a word he keeps missing:
     {tl, en} or null. Whole words only; never the word on its own. */
  function exampleFor(packs, tl) {
    var w = ' ' + norm(tl) + ' ';
    if (w.trim().length < 2) return null;
    for (var i = 0; i < (packs || []).length; i++) {
      var ls = (packs[i] && packs[i].lessons) || [];
      for (var j = 0; j < ls.length; j++) {
        var l = ls[j], lines = (l.dialogue || []).concat((l.grammar && l.grammar.examples) || []);
        for (var k = 0; k < lines.length; k++) {
          var x = lines[k]; if (!x || !x.tl || !x.en) continue;
          var t = ' ' + norm(x.tl) + ' ';
          if (t !== w && t.indexOf(w) >= 0) return { tl: x.tl, en: x.en };
        }
      }
    }
    return null;
  }

  /* Which specific hint a wrong answer got: 'pronoun' (short word out of second place), 'order' (ang/ng word order),
     'linker' (missing -ng / na), 'extralinker' (an -ng that isn't wanted: hindi akong), 'aspect', or ''. */
  function hintKind(ex, given) {
    var o = orderHint(ex, given);
    if (o) return /short words like/.test(o) ? 'pronoun' : 'order';
    var lk = linkerHint(ex, given);
    if (lk) return /^Almost: no linker here/.test(lk) ? 'extralinker' : 'linker';
    return aspectHint(ex, given) ? 'aspect' : '';
  }
  var HINT_KINDS = ['order', 'pronoun', 'linker', 'extralinker', 'aspect'];
  /* The specific slips of the last 14 days (answers that got an order / pronoun / linker / verb-form hint), newest
     first, one per exercise, with the lesson's own sentence: [{kind, answer, given, at}], at most n. */
  function slipItems(state, packs, now, n) {
    var nowMs = (now || new Date()).getTime(), since = nowMs - 14 * 864e5, seen = {}, out = [];
    var byId = {}; (packs || []).forEach(function (p) { if (p && p.id) byId[p.id] = p; });
    for (var i = state.answers.length - 1; i >= 0 && out.length < (n || 6); i--) {
      var a = state.answers[i], t = a ? Date.parse(a.at) : NaN;
      if (!a || !a.hint || HINT_KINDS.indexOf(a.hint) < 0 || !(t >= since && t <= nowMs)) continue;
      var key = a.pack + '/' + a.day + '/' + a.prompt; if (seen[key]) continue; seen[key] = 1;
      var p = byId[a.pack], l = p && (p.lessons || []).filter(function (x) { return x.day === a.day; })[0];
      var ex = l && (l.exercises || []).filter(function (e) { return String(e.prompt || e.say || '').slice(0, 120) === a.prompt && e.answer; })[0];
      if (ex) out.push({ kind: a.hint, answer: ex.answer, given: a.given || '', at: a.at, ref: { pack: p, lesson: l, ex: ex } });
    }
    return out;
  }
  /* The short label shown with a slip (Watch for next time, Slips to watch). */
  var HINT_LABEL = { order: 'Word order', pronoun: 'Short words go second', linker: 'Linker', extralinker: 'No linker after hindi', aspect: 'Verb form' };
  function slips(state, packs, now, n) {
    return slipItems(state, packs, now, n).map(function (x) { return { kind: x.kind, answer: x.answer, given: x.given, at: x.at }; });
  }
  /* The exercises behind "Slips to watch", same order, as a practice set ({pack, lesson, ex}). */
  function slipSet(state, packs, now, n) {
    return slipItems(state, packs, now, n).map(function (x) { return x.ref; });
  }
  /* One line per kind for whoever writes next week's lessons from the weekly summary (the PC lesson job, a cloud run). */
  var HINT_ABOUT = {
    order: 'ang/ng word order: the doer (ang) comes after the verb and its object',
    pronoun: 'short words (ako, siya, ko, na, po...) go right after the first word; one-syllable na/pa/po/ba come before ako/siya/kayo (nag-aaral pa po ako)',
    linker: 'a missing linker: -ng after a vowel or n, na otherwise (gusto kong, apat na)',
    extralinker: 'an extra linker: no -ng on the short word after hindi (hindi ako pagod, not hindi akong pagod)',
    aspect: 'verb form: the plain form after gusto/kailangan/puwede vs. the repeated-syllable form for "is doing / will do"'
  };

  function allPacks(state, bundled) {
    var m = {};
    (bundled || []).forEach(function (p) { m[p.id] = p; });
    Object.keys(state.packs || {}).forEach(function (k) { m[k] = state.packs[k]; });
    return Object.keys(m).sort().map(function (k) { return m[k]; });
  }

  /* Today's lesson: the first unfinished lesson, oldest pack first (nothing is ever skipped). */
  function nextLesson(state, packs) {
    for (var i = 0; i < packs.length; i++) for (var j = 0; j < packs[i].lessons.length; j++) {
      if (!state.done[packs[i].id + '/' + packs[i].lessons[j].day]) return { pack: packs[i], lesson: packs[i].lessons[j] };
    }
    return null;
  }

  /* A sick day's "Listen while resting" (460): the lesson he finished last (familiar words, nothing new to learn),
     or the next one when none is done yet; only lessons still in the packs he has. */
  function restLesson(state, packs) {
    var best = null, bestT = -Infinity;
    packs.forEach(function (p) {
      p.lessons.forEach(function (l) {
        var t = Date.parse(state.done[p.id + '/' + l.day]);
        if (t > bestT) { bestT = t; best = { pack: p, lesson: l, done: true }; }
      });
    });
    if (best) return best;
    var nx = nextLesson(state, packs);
    return nx ? { pack: nx.pack, lesson: nx.lesson, done: false } : null;
  }

  /* The hands-free read played to the end (walking, or resting on a sick day): that day counts as practised (467).
     Kept per local day for 60 days. */
  function markListened(state, now) {
    now = now || new Date();
    var d = iso(now), from = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 59)), m = state.listened = state.listened || {};
    m[d] = Math.min(99, (m[d] || 0) + 1);
    Object.keys(m).forEach(function (k) { if (k < from) delete m[k]; });
    return m[d];
  }
  function listenedOn(state, day) { return !!(state.listened && state.listened[day]); }

  /* 723: back after a break. awayDays: whole days since the last Tagalog before today (a lesson, an answer, a review,
     listening), null when there's none yet. From 3 days away Home offers "5 minutes": QUICK review words (the ones he
     knows least) instead of the whole pile; doing them (or all that's due) counts as today's Tagalog. */
  var QUICK = 10, AWAY = 3;
  function awayDays(state, now) {
    var all = Object.keys(state.done || {}).map(function (k) { return state.done[k]; });
    (state.answers || []).forEach(function (a) { if (a && a.at) all.push(a.at); });
    (state.reviews || []).forEach(function (r) { if (r && r.at) all.push(r.at); });
    Object.keys(state.listened || {}).forEach(function (k) { if (WLD.isDate(k)) all.push(k); });
    return WLD.daysSince(all, now); // 736: the shared rule
  }
  /* 864: Home's words for the reviews due. Review goes in rounds of ROUND (review.js), so a big backlog reads as one
     round of it ("a short review (20 of 109)"), never as the whole pile. */
  var ROUND = 20;
  function reviewText(due) { due = Math.max(0, Math.floor(+due) || 0); return due > ROUND ? 'a short review (' + ROUND + ' of ' + due + ')' : due + ' to review'; }
  function reviewsOn(state, day) { return (state.reviews || []).filter(function (r) { return r && !isNaN(new Date(r.at).getTime()) && iso(new Date(r.at)) === day; }).length; }
  function backIn(state, now, due) { var n = reviewsOn(state, iso(now || new Date())); return n >= QUICK || (n > 0 && !due); }

  /* Finishing a lesson puts its words into review (due tomorrow). */
  function finishLesson(state, pack, lesson, now) {
    now = now || new Date();
    var k = pack.id + '/' + lesson.day;
    if (!state.done[k]) state.done[k] = now.toISOString();
    lesson.words.forEach(function (w) {
      if (!state.cards[w.tl]) state.cards[w.tl] = { en: w.en, box: 1, due: addDays(iso(now), 1), seen: 0, right: 0, wrong: 0, from: k };
    });
  }

  /* Words from elsewhere in the app (a Filipino recipe he cooked): new ones join review in box 1, due tomorrow; words
     he already has are left as they are. Returns how many were added. */
  function addWords(state, words, from, now) {
    var t = iso(now || new Date()), n = 0;
    (Array.isArray(words) ? words : []).forEach(function (w) {
      if (!w || typeof w.tl !== 'string' || typeof w.en !== 'string' || !w.tl.trim() || !w.en.trim()) return;
      var k = w.tl.trim().slice(0, 100);
      if (state.cards[k]) return;
      state.cards[k] = { en: w.en.trim().slice(0, 100), box: 1, due: addDays(t, 1), seen: 0, right: 0, wrong: 0, from: String(from || '').slice(0, 60) };
      n++;
    });
    return n;
  }

  /* given: what he typed or picked (kept short), so a wrong answer can be looked at later. */
  function recordAnswer(state, pack, lesson, ex, ok, now, given) {
    var a = { at: (now || new Date()).toISOString(), pack: pack.id, day: lesson.day, ok: !!ok, prompt: String(ex.prompt || ex.say || '').slice(0, 120), type: ex.type };
    if (given != null && String(given).trim()) a.given = String(given).slice(0, 200);
    var hk = ok ? '' : hintKind(ex, given);
    if (hk) a.hint = hk;
    state.answers.push(a);
    if (state.answers.length > 1000) state.answers.splice(0, state.answers.length - 1000);
  }

  function dueCards(state, now) {
    var t = iso(now || new Date());
    return Object.keys(state.cards).filter(function (k) { return state.cards[k].due <= t; })
      .sort(function (a, b) { return state.cards[a].box - state.cards[b].box || (state.cards[a].due < state.cards[b].due ? -1 : 1); });
  }

  /* Which way a review card is asked: a word recognised once (box 2+) is asked the other way round, English first,
     so he practises SAYING it (he understands more Tagalog than he speaks). A miss sends it back to box 1: meaning first. */
  function direction(card) { return card && card.box >= 2 ? 'say' : 'meaning'; }

  /* Review answer: right moves the card up a box (longer wait), wrong sends it back to box 1 (tomorrow). */
  function review(state, tl, right, now, easy) {
    var c = state.cards[tl]; if (!c) return null;
    var t = iso(now || new Date()), dir = direction(c);
    c.seen++;
    // 563: "Easy" (a word known cold) skips a box: it comes back after twice the wait
    if (right) { c.right++; c.box = Math.min(INTERVALS.length - 1, c.box + (easy ? 2 : 1)); }
    else { c.wrong++; c.box = 1; }
    c.due = addDays(t, INTERVALS[c.box]);
    c.last = t;
    if (!Array.isArray(state.reviews)) state.reviews = [];
    var rec = { at: (now || new Date()).toISOString(), tl: tl, right: !!right, dir: dir };
    if (right && easy) rec.easy = true;
    state.reviews.push(rec);
    if (state.reviews.length > 600) state.reviews.splice(0, state.reviews.length - 600);
    return c;
  }

  /* Mixed practice from finished lessons (any time, e.g. while waiting for Wednesday's new week): the exercises he
     got wrong most often first, then the ones he hasn't answered for longest. [{pack, lesson, ex}], at most n. */
  function practiceSet(state, packs, n) {
    var last = {}, wrong = {}, slip = {}, slipAt = {};
    state.answers.forEach(function (a) {
      var k = a.pack + '/' + a.day + '/' + a.prompt;
      var ms = Date.parse(a.at);
      if (!isNaN(ms) && (last[k] == null || ms > last[k])) last[k] = ms;
      if (!a.ok) wrong[k] = (wrong[k] || 0) + 1;
      // a near miss with a specific rule (verb form, linker): worth practising first among equally missed ones,
      // tracked by timestamp so an earlier-day miss logged after newer mastery never resurrects the slip flag
      var isRuleSlip = !a.ok && (a.hint === 'aspect' || a.hint === 'linker' || a.hint === 'extralinker');
      if (isRuleSlip || a.ok) {
        var t = isNaN(ms) ? -Infinity : ms;
        if (slipAt[k] == null || t >= slipAt[k]) {
          slipAt[k] = t;
          if (isRuleSlip) slip[k] = 1; else delete slip[k];
        }
      }
    });
    var pool = [];
    (packs || []).forEach(function (p) {
      ((p && p.lessons) || []).forEach(function (l) {
        if (!state.done[p.id + '/' + l.day]) return;
        (l.exercises || []).forEach(function (ex) {
          var k = p.id + '/' + l.day + '/' + String(ex.prompt || ex.say || '').slice(0, 120);
          pool.push({ pack: p, lesson: l, ex: ex, wrong: wrong[k] || 0, slip: slip[k] || 0, last: last[k] == null ? -Infinity : last[k], order: pool.length });
        });
      });
    });
    pool.sort(function (a, b) { return b.wrong - a.wrong || b.slip - a.slip || (a.last < b.last ? -1 : a.last > b.last ? 1 : a.order - b.order); });
    return pool.slice(0, n || 8).map(function (x) { return { pack: x.pack, lesson: x.lesson, ex: x.ex }; });
  }

  function stats(state, now) {
    now = now || new Date();
    var today = iso(now);
    var from = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6));
    var keys = Object.keys(state.cards);
    var known = keys.filter(function (k) { return state.cards[k].box >= 3; }).length;
    var weekAns = state.answers.filter(function (a) { var d = iso(new Date(a.at)); return d >= from && d <= today; }); // local days, like the rest
    var days = {}; Object.keys(state.done).forEach(function (k) { var d = iso(new Date(state.done[k])); if (d >= from && d <= today) days[d] = 1; });
    weekAns.forEach(function (a) { days[iso(new Date(a.at))] = 1; });
    Object.keys(state.listened || {}).forEach(function (d) { if (d >= from && d <= today) days[d] = 1; });
    // lessons done by the end of that day: an earlier day (Log for an earlier day) doesn't count later lessons
    var doneBy = Object.keys(state.done).filter(function (k) { return iso(new Date(state.done[k])) <= today; }).length;
    return { words: keys.length, known: known, due: dueCards(state, now).length, lessonsDone: doneBy,
      weekLessons: Object.keys(state.done).filter(function (k) { var d = iso(new Date(state.done[k])); return d >= from && d <= today; }).length,
      weekDays: Object.keys(days).length, weekAccuracy: weekAns.length ? weekAns.filter(function (a) { return a.ok; }).length / weekAns.length : null };
  }

  /* Hard words: missed most often (a word still missed when he went through the misses again, card.againMiss,
     counts too; that extra practice never changes its box or due date). */
  function missCount(c) { return (c.wrong || 0) + (c.againMiss || 0); }
  function againMiss(state, k) { var c = state.cards[k]; if (c) c.againMiss = Math.min(999, (c.againMiss || 0) + 1); return c; }
  function weakWords(state, n) {
    return Object.keys(state.cards).filter(function (k) { return missCount(state.cards[k]) > 0; })
      .sort(function (a, b) { var A = state.cards[a], B = state.cards[b]; return (missCount(B) / ((B.seen || 0) + (B.againMiss || 0) || 1)) - (missCount(A) / ((A.seen || 0) + (A.againMiss || 0) || 1)) || missCount(B) - missCount(A); })
      .slice(0, n || 10);
  }

  function advice(state, packs, now) {
    var st = stats(state, now), nx = nextLesson(state, packs);
    if (st.due >= 15) return st.due + ' words are waiting for review. Do those before a new lesson: reviewing is how they stick.';
    if (!st.lessonsDone) return 'Ten minutes a day is plenty. Start with lesson 1, and say every phrase out loud.';
    if (st.weekAccuracy != null && st.weekAccuracy < 0.6) return 'This week was hard (' + Math.round(st.weekAccuracy * 100) + '% right). Redo yesterday’s lesson before moving on.';
    if (!nx) return 'All lessons done. New ones arrive on Wednesday; until then, mixed practice, review, and try a phrase on the family.';
    return st.known + ' words you know well, ' + st.words + ' met so far. Try one new phrase on the family this week.';
  }

  function slipKinds(state, now) {
    var nowMs = (now || new Date()).getTime(), since = nowMs - 14 * 864e5, out = {}, newest = {};
    state.answers.forEach(function (a) {
      var t = Date.parse(a.at); if (!(t >= since && t <= nowMs)) return;
      var k = a.pack + '/' + a.day + '/' + a.prompt;
      if (!newest[k] || t >= newest[k].t) newest[k] = { t: t, ok: a.ok };
    });
    state.answers.forEach(function (a) {
      var t = Date.parse(a.at); if (!(t >= since && t <= nowMs) || a.ok || HINT_KINDS.indexOf(a.hint) < 0) return;
      var o = out[a.hint] = out[a.hint] || { slips: 0, stillWrong: 0, about: HINT_ABOUT[a.hint] || '', _ex: {} };
      o.slips++;
      var k = a.pack + '/' + a.day + '/' + a.prompt;
      if (!o._ex[k]) { o._ex[k] = 1; if (newest[k] && !newest[k].ok) o.stillWrong++; }
    });
    Object.keys(out).forEach(function (k) { delete out[k]._ex; });
    return out;
  }

  /* 644: which week/lesson is next and how many newer weeks wait (for weeklySummary and the PC activity summary). */
  function pace(state, packs) {
    var all = (packs || []).filter(function (p) { return p && Array.isArray(p.lessons) && p.lessons.length; })
      .sort(function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; });
    if (!all.length) return null;
    var done = (state && state.done) || {};
    var nx = nextLesson({ done: done }, all);
    if (!nx) return { allDone: true, weeks: all.length, waiting: 0, waitingWeeks: [] };
    var idx = all.indexOf(nx.pack);
    var later = all.slice(idx + 1).filter(function (p) { return (p.lessons || []).some(function (l) { return !done[p.id + '/' + l.day]; }); });
    return {
      allDone: false,
      nextPack: nx.pack.id,
      nextWeek: nx.pack.week || null,
      nextLesson: nx.lesson.day,
      waiting: later.length,
      waitingWeeks: later.map(function (p) { return p.week || null; }).filter(Boolean)
    };
  }

  /* What the next Wednesday's run reads to tailor the next week (shared through the "Send my week" file). */
  function weeklySummary(state, packs, now) {
    var st = stats(state, now);
    var wrongPrompts = {};
    state.answers.slice(-300).forEach(function (a) { if (!a.ok) wrongPrompts[a.prompt] = (wrongPrompts[a.prompt] || 0) + 1; });
    var out = { app: 'wellness-tagalog-summary', made: (now || new Date()).toISOString(), stats: st,
      lessonsDone: Object.keys(state.done).sort(), weakWords: weakWords(state, 15).map(function (k) { var c = state.cards[k]; return { tl: k, en: c.en, right: c.right, wrong: c.wrong }; }),
      missed: Object.keys(wrongPrompts).sort(function (a, b) { return wrongPrompts[b] - wrongPrompts[a]; }).slice(0, 15),
      // the specific slips the app recognised (word order, a short word out of second place, a missing linker), newest last
      hints: state.answers.slice(-300).filter(function (a) { return a.hint; }).slice(-20).map(function (a) { return { kind: a.hint, about: HINT_ABOUT[a.hint] || '', prompt: a.prompt, given: a.given || '' }; }),
      // per kind over the last 14 days: how many slips, and on how many exercises the newest answer is still wrong
      slipKinds: slipKinds(state, now),
      // days in the last 7 he listened to a lesson hands-free (walking, or resting on a sick day) without typing (478)
      listenedDays: (function () { var n = now || new Date(), from = iso(new Date(n.getFullYear(), n.getMonth(), n.getDate() - 6)), to = iso(n); return Object.keys(state.listened || {}).filter(function (d) { return d >= from && d <= to; }).sort(); })(),
      packs: packs.map(function (p) { return p.id; }),
      pace: pace(state, packs) };
    // 732: back after a break (723): how long he was away and whether today's 5 minutes are done, so next week's
    // lessons and plan start gently instead of a full lesson a day straight away
    var n = now || new Date(), away = awayDays(state, n);
    if (away != null && away >= AWAY) out.back = { awayDays: away, quickDone: backIn(state, n, dueCards(state, n).length) };
    return out;
  }

  /* Claude's check of a typed answer, kept to the fields the app shows (text only, cut to size). */
  function cleanCheck(a) {
    a = a && typeof a === 'object' ? a : {};
    var t = function (v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; }, o = { ok: a.ok === true };
    [['corrected', 300], ['meaning', 300], ['explain', 800], ['tip', 300], ['text', 800]].forEach(function (f) { var v = t(a[f[0]], f[1]); if (v) o[f[0]] = v; });
    return o;
  }

  function validate(s) {
    if (!s || typeof s !== 'object' || typeof s.cards !== 'object' || !s.cards) return null;
    var d = defaults();
    Object.keys(s.done || {}).forEach(function (k) { if (/^\d{4}-\d\d-\d\d\/\d+$/.test(k) && WLD.isDate(k.slice(0, 10)) && !isNaN(new Date(s.done[k]).getTime())) d.done[k] = new Date(s.done[k]).toISOString(); });
    Object.keys(s.cards).forEach(function (k) {
      var c = s.cards[k];
      if (c && typeof c.en === 'string' && WLD.isDate(c.due) && k.length < 120) {
        d.cards[k] = { en: c.en, box: Math.max(0, Math.min(INTERVALS.length - 1, +c.box || 1)), due: c.due, seen: +c.seen || 0, right: +c.right || 0, wrong: +c.wrong || 0, from: String(c.from || '') };
        if (isFinite(+c.againMiss) && +c.againMiss > 0) d.cards[k].againMiss = Math.min(999, Math.floor(+c.againMiss));
        if (WLD.isDate(c.last)) d.cards[k].last = c.last; // the day it was last reviewed (review() sets it)
      }
    });
    (Array.isArray(s.answers) ? s.answers : []).slice(-1000).forEach(function (a) {
      if (!a || isNaN(new Date(a.at).getTime())) return; // a damaged entry is dropped, not the whole Tagalog backup
      var x = { at: new Date(a.at).toISOString(), pack: String(a.pack || ''), day: +a.day || 0, ok: !!a.ok, prompt: String(a.prompt || '').slice(0, 120), type: String(a.type || '') };
      if (typeof a.given === 'string') x.given = a.given.slice(0, 200);
      if (HINT_KINDS.indexOf(a.hint) >= 0) x.hint = a.hint;
      d.answers.push(x);
    });
    (Array.isArray(s.reviews) ? s.reviews : []).slice(-600).forEach(function (r) {
      if (r && typeof r.tl === 'string' && r.tl.length < 120 && !isNaN(new Date(r.at).getTime())) d.reviews.push(Object.assign({ at: new Date(r.at).toISOString(), tl: r.tl, right: !!r.right, dir: r.dir === 'say' ? 'say' : 'meaning' }, r.right && r.easy === true ? { easy: true } : {}));
    });
    Object.keys(s.packs || {}).forEach(function (k) { if (!checkPack(s.packs[k]).length) d.packs[k] = s.packs[k]; });
    if (s.settings && typeof s.settings.slow === 'boolean') d.settings.slow = s.settings.slow;
    if (s.settings && typeof s.settings.walkDark === 'boolean') d.settings.walkDark = s.settings.walkDark;
    if (s.packHash && typeof s.packHash === 'object') Object.keys(s.packHash).forEach(function (k) { if (d.packs[k] && /^[0-9a-f]{12}$/.test(s.packHash[k])) (d.packHash = d.packHash || {})[k] = s.packHash[k]; });
    (Array.isArray(s.checks) ? s.checks : []).slice(-20).forEach(function (c) {
      if (c && !isNaN(new Date(c.at).getTime())) (d.checks = d.checks || []).push({ at: new Date(c.at).toISOString(), prompt: String(c.prompt || '').slice(0, 300), given: String(c.given || '').slice(0, 300), a: cleanCheck(c.a) });
    });
    if (typeof s.source === 'string' && /^https:\/\/raw\.githubusercontent\.com\//.test(s.source)) d.source = s.source;
    if (s.listened && typeof s.listened === 'object') Object.keys(s.listened).filter(function (k) { return WLD.isDate(k) && +s.listened[k] >= 1; }).sort().slice(-60).forEach(function (k) {
      (d.listened = d.listened || {})[k] = Math.min(99, Math.floor(+s.listened[k]));
    });
    return d;
  }

  /* 631: a new week arrived while the last one isn't finished: name the week of the next lesson and what's waiting.
     Home mentions it only while a week is new (its Wednesday in the last 7 days), so a first install with the
     bundled weeks doesn't read as falling behind. (881: moved here from tagalog.js) */
  function weeksAfter(state, all, nx, now) {
    if (!nx) return { n: 0, txt: '' };
    var i = all.indexOf(nx.pack); if (i < 0) return { n: 0, txt: '' };
    var done = (state && state.done) || {};
    var later = all.slice(i + 1).filter(function (p) { return p.lessons.some(function (l) { return !done[p.id + '/' + l.day]; }); });
    if (!later.length) return { n: 0, txt: '' };
    var t = (now || new Date()).getTime(), today = iso(new Date(t)), weekAgo = iso(new Date(t - 7 * 864e5));
    var fresh = later.some(function (p) { return /^\d{4}-\d\d-\d\d/.test(p.id) && p.id.slice(0, 10) <= today && p.id.slice(0, 10) >= weekAgo; });
    return { n: later.length, fresh: fresh, txt: later.length === 1 ? (later[0].week ? 'week ' + later[0].week : 'a new week') + ' is ready' : later.length + ' new weeks are ready' };
  }
  /* 860: the next lesson is two or more weeks behind a week that is new now (its Wednesday in the last 7 days; e.g. week 2
     lesson 7 next while the Christmas week is this week's): this week's first unfinished lesson, offered as well, so
     seasonal lessons can be done in their week. The order stays the default; nothing is marked done. */
  function thisWeekLesson(state, all, nx, now) {
    if (!nx || !/^\d{4}-\d\d-\d\d/.test(nx.pack.id)) return null;
    var done = (state && state.done) || {};
    var t = (now || new Date()).getTime(), today = iso(new Date(t)), weekAgo = iso(new Date(t - 7 * 864e5));
    for (var i = all.length - 1; i >= 0; i--) {
      var p = all[i], d = /^\d{4}-\d\d-\d\d/.test(p.id) ? p.id.slice(0, 10) : '';
      if (!d || d > today || d < weekAgo) continue;
      if (Date.parse(d) - Date.parse(nx.pack.id.slice(0, 10)) < 14 * 864e5) return null;
      for (var j = 0; j < p.lessons.length; j++) if (!done[p.id + '/' + p.lessons[j].day]) return { pack: p, lesson: p.lessons[j] };
      return null;
    }
    return null;
  }

  var api = { weeksAfter: weeksAfter, thisWeekLesson: thisWeekLesson, INTERVALS: INTERVALS, defaults: defaults, cleanCheck: cleanCheck, checkPack: checkPack, lintPack: lintPack, norm: norm, bubbleWord: bubbleWord, check: check, missedPo: missedPo, altOf: altOf, orderHint: orderHint, linkerHint: linkerHint, aspectHint: aspectHint, hintKind: hintKind, HINT_KINDS: HINT_KINDS, HINT_ABOUT: HINT_ABOUT, HINT_LABEL: HINT_LABEL, slips: slips, slipSet: slipSet, exampleFor: exampleFor, allPacks: allPacks, nextLesson: nextLesson, restLesson: restLesson, markListened: markListened, listenedOn: listenedOn, QUICK: QUICK, ROUND: ROUND, reviewText: reviewText, AWAY: AWAY, awayDays: awayDays, reviewsOn: reviewsOn, backIn: backIn,
    finishLesson: finishLesson, recordAnswer: recordAnswer, dueCards: dueCards, direction: direction, practiceSet: practiceSet, review: review, stats: stats, weakWords: weakWords,
    advice: advice, againMiss: againMiss, addWords: addWords, pace: pace, weeklySummary: weeklySummary, validate: validate, iso: iso, addDays: addDays };
  root.TagalogCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);

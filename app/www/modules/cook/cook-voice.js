/* Cooking: one spoken (or typed) sentence into the food log or the fridge (744). "We just ate half a pear dipped in
   yogurt" -> a food log entry for each eater; "we have 2 bags of spinach and a daikon radish that needs to be used up
   soon" -> fridge items, the radish flagged use soon. Offline and pure (no DOM): parse() reads the sentence, apply()
   writes what the confirm card shows, undo() takes it back. What it can't place (no "ate" / "have" in a part of the
   sentence) is returned as `unplaced`, for the Cooking chat to answer instead of a guess. Loaded after cook-core.js. */
(function (root) {
  'use strict';
  function K() { return root.CookCore || (typeof require === 'function' ? require('./cook-core.js') : null); }
  function N() { var k = K(); return k && k.nutri; }
  function Pl() { return root.CookPlan || (typeof require === 'function' ? (function () { try { return require('./cook-plan.js'); } catch (e) { return null; } })() : null); }

  var MAX_TEXT = 400, MAX_ITEMS = 12;
  var NUM_WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, couple: 2, 'a couple': 2, 'a couple of': 2, 'a few': 3, few: 3, dozen: 12, 'a dozen': 12,
    'half a dozen': 6, half: 0.5, 'half a': 0.5, 'half an': 0.5, quarter: 0.25, 'a quarter': 0.25, 'a quarter of': 0.25,
    'a half': 0.5, 'one and a half': 1.5, 'two and a half': 2.5, '½': 0.5, '¼': 0.25, '¾': 0.75 };
  var UNITS = ['bags', 'bag', 'boxes', 'box', 'bunches', 'bunch', 'heads', 'head', 'cans', 'can', 'tins', 'tin', 'packs', 'pack',
    'packets', 'packet', 'cartons', 'carton', 'bottles', 'bottle', 'jars', 'jar', 'loaves', 'loaf', 'containers', 'container',
    'tubs', 'tub', 'blocks', 'block', 'kg', 'kilos', 'kilo', 'g', 'grams', 'lbs', 'lb', 'pounds', 'pound', 'litres', 'liters',
    'litre', 'liter', 'l', 'ml', 'ounces', 'ounce', 'oz', 'cups', 'cup', 'slices', 'slice', 'pieces', 'piece', 'cloves', 'clove', 'stalks', 'stalk'];
  var UNIT_ONE = { bags: 'bag', boxes: 'box', bunches: 'bunch', heads: 'head', cans: 'can', tins: 'tin', packs: 'pack', packets: 'packet',
    cartons: 'carton', bottles: 'bottle', jars: 'jar', loaves: 'loaf', containers: 'container', tubs: 'tub', blocks: 'block',
    kilos: 'kg', kilo: 'kg', grams: 'g', lbs: 'lb', pounds: 'lb', pound: 'lb', litres: 'L', liters: 'L', litre: 'L', liter: 'L', l: 'L',
    ounces: 'oz', ounce: 'oz', cups: 'cup', slices: 'slice', pieces: 'piece', cloves: 'clove', stalks: 'stalk' };
  var UNIT_RE = UNITS.join('|');
  var MEAL_WORDS = { breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner', supper: 'dinner', snack: 'snack', 'a snack': 'snack', brunch: 'breakfast' };

  // "ate" before "have": "we have had" / "we had" is eating; "we have" is the fridge
  var EAT_RE = /\b(?:just\s+)?(ate|eaten|eating|had|have had|'ve had|drank|drunk|finished|snacked on|fed (?:her|him|the baby))\b/;
  var HAVE_RE = /\b(?:still\s+)?(have got|'ve got|have|got|bought|picked up|grabbed|there(?:'s| is| are)|we're out of|stocked up on)\b/;
  var SOON_RE = /\b(?:(?:that|which|it|they|these|those|both|all of (?:it|them))\s+)?(?:needs?|has|have|got)\s+(?:to\s+be\s+|to\s+get\s+|got\s+to\s+be\s+)?us(?:ed|ing)(?:\s+up)?\b|\buse\s+(?:(?:it|them|these|those|that)\s+)?up\b|\bus(?:e|ing)\s+(?:it|them)?\s*soon\b|\bgoing\s+(?:bad|off)\b|\babout\s+to\s+(?:go\s+bad|go\s+off|expire|turn)\b|\bexpir(?:e|es|ing)\s+soon\b|\bbefore\s+(?:it|they)\s+go(?:es)?\s+bad\b/;
  // 747: "we're out of milk", "we ran out of eggs", "we're all out of rice", "we've run out of oil", "no more bread"
  var OUT_RE = /\b(?:(?:we|i)(?:'re|'m| are| am)\s+(?:all\s+|completely\s+|totally\s+|almost\s+|nearly\s+|about\s+)?out\s+of|(?:(?:we|i)(?:'re|'m| are| am)\s+(?:getting\s+|kind\s+of\s+|kinda\s+|a\s+bit\s+|pretty\s+)?|^(?:getting\s+)?)low\s+on|(?:(?:we|i)(?:'ve| have|'re| are|'m| am)?\s+)?(?:just\s+)?(?:ran|run|running)\s+(?:out\s+of|low\s+on)|(?:we|i)\s+used\s+up\s+(?:all\s+)?(?:the|our|my)|(?:there's|there is)\s+no\s+more|^(?:no\s+more|out\s+of))\b/;
  /* 762: how much {child} ate, in the food log's own words (CookCore.CHILD_ATE) */
  var ATE_WORDS = [
    ['Refused / none', /\b(?:refused(?:\s+it)?|(?:did\s*n[o']t|didnt|would\s*n[o']t|wouldnt|won't)\s+(?:eat|touch|want)|none\s+of\s+it|spat\s+(?:it\s+)?out|(?:ate|had|eaten)\s+nothing|nothing\s+at\s+all|not\s+a\s+(?:bite|thing))\b/],
    ['A few bites', /\b(?:a\s+(?:few\s+)?bites?|barely(?:\s+(?:ate|touched|had))?|picked\s+at|only\s+(?:a\s+little|a\s+bit|tasted)|a\s+(?:little|tiny)\s+bit(?:\s+of\s+it)?|a\s+taste)\b/],
    ['About half', /\b(?:(?:about|around|maybe)\s+half|half\s+of\s+(?:it|hers?|her\s+\w+|the\s+\w+))\b/],
    ['All + more', /\b(?:all\s+of\s+it|ate\s+it\s+all|everything|the\s+whole\s+(?:thing|bowl|plate)|cleaned\s+(?:her|the)\s+(?:plate|bowl)|(?:asked\s+for|had|wanted)\s+(?:seconds|more))\b/],
    ['Most of it', /\b(?:most\s+of\s+(?:it|hers?|her\s+\w+|the\s+\w+)|almost\s+all|nearly\s+all)\b/]
  ];
  function childAte(seg) { for (var i = 0; i < ATE_WORDS.length; i++) if (ATE_WORDS[i][1].test(seg)) return ATE_WORDS[i][0]; return null; }
  var CHILD_SUBJ_RE = /^(?:(?:but|and|then|so)\s+)?(?:she|her|the baby|baby|the little one|my daughter|our daughter|bunso)\b/;
  // 767: thrown out / gone bad: off the fridge list (nothing eaten)
  var TOSS_RE = /\b(?:(?:had\s+to\s+)?(?:threw|throw|thrown|tossed|toss|binned|chucked|dumped)\s+(?:out|away)?|got\s+rid\s+of)\b/;
  var BAD_RE = /\b(?:went|has\s+gone|have\s+gone|had\s+gone|is|are|was|were|'s|'re|got|turned|gone)\s+(?:bad|off|moldy|mouldy|rotten|sour|slimy)\b/;
  // 786: out of the freezer to thaw: "I took the chicken out of the freezer", "thawing the pork for tomorrow",
  // "the shrimp is defrosting"
  var THAW_OUT_RE = /\b(?:took|take|taking|got|get|getting|pulled|pull|pulling|moved|move|moving|put)\s+(.+?)\s+(?:out\s+of|from)\s+the\s+freezer\b/;
  var THAW_RE = /\b(?:thaw(?:ing|ed)?|defrost(?:ing|ed)?)\s+(?:out\s+)?(.+)$/;
  var THAWING_RE = /^(?:(?:and|but|so|also)\s+)?(.+?)\s+(?:is|are|'s|'re)\s+(?:thawing|defrosting)\b/;
  // 787: into the freezer: "I put the leftover adobo in the freezer", "froze the rest of the tinola", "froze 2 servings of adobo"
  var FREEZE_IN_RE = /\b(?:put|putting|stuck|stick|popped|pop|moved|move|threw|tossed)\s+(.+?)\s+in(?:to)?\s+the\s+freezer\b/;
  var FREEZE_RE = /\b(?:froze|freeze|freezing)\s+(.+)$/;
  var SUBJ_ALL_RE = /^(?:they|these|those|both|all of (?:it|them)|it all|all)\b/;

  /* 761: text shared from other apps (Share > Tell Wellness): links, emoji, bullets, quotes and several lines */
  function clean(text) {
    return String(text || '').slice(0, 4 * MAX_TEXT).replace(/[‘’]/g, "'").replace(/[“”"]/g, ' ')
      .replace(/\bhttps?:\/\/\S+|\bwww\.\S+/gi, ' ')
      .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{20E3}]/gu, ' ')
      // a list (bullets or "1." at line starts, or " • " inline) is one item after another; other line breaks are spaces
      .replace(/^\s*(?:[•·*>\-–—]+|\d{1,2}[.)])[ \t]+/, '').replace(/\s*[\r\n]+[ \t]*(?:[•·*>\-–—]+|\d{1,2}[.)])[ \t]+/g, ', ')
      .replace(/\s+[•·]\s+/g, ', ').replace(/^[,\s]+|[,\s]+$/g, '')
      .replace(/\b(ate|had|have|got|bought|drank)\s*:\s*/gi, '$1 ')
      .replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
  }
  /* Drops what the assistant hands over around his words: "Hey Google, tell Wellness that ..." */
  function stripWake(t) {
    return t.replace(/^(?:(?:hey|ok|okay)\s+google[,.]?\s*)?(?:(?:tell|ask|log (?:to|in))\s+wellness\s*(?:that\s*)?[,:]?\s*)?(?:wellness[,:]\s*)?/i, '');
  }
  function numOf(w) {
    w = String(w || '').toLowerCase().trim();
    if (NUM_WORDS[w] != null) return NUM_WORDS[w];
    var mix = /^(\d+)\s*([½¼¾])$/.exec(w); if (mix) return +mix[1] + NUM_WORDS[mix[2]];
    var fr = /^(\d+)\/(\d+)$/.exec(w); if (fr) return +fr[2] ? +fr[1] / +fr[2] : null;
    var v = parseFloat(w); return isFinite(v) && v > 0 ? v : null;
  }
  var AMOUNT_RE = new RegExp('^(?:(half a dozen|one and a half|two and a half|a couple of|a couple|a dozen|a quarter of|a quarter|a half|a few|half an|half a|\\d+\\s*[½¼¾]|\\d+/\\d+|\\d+(?:\\.\\d+)?|[½¼¾]|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|couple|few|dozen|half|quarter)\\b\\s*)' +
    '(?:(' + UNIT_RE + ')\\b\\.?\\s*)?(?:of\\s+)?', 'i');

  /* "2 bags of spinach" -> {qty: 2, unit: 'bag', name: 'spinach'}; "a daikon radish" -> {qty: 1, unit: '', name: 'daikon radish'};
     "some milk" -> {qty: null, name: 'milk'}. */
  /* 765: numbers said as words past twelve and mixed amounts, as digits: "fifteen" 15, "thirty two" 32, "1 and a half" 1.5,
     "a dozen and a half" 18, "half a dozen" 6, "2 dozen" 24, "three quarters of a cup" 0.75 cup */
  var TEENS = { thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
  var TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  var ONES = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
  function digits(p) {
    return p
      .replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[\s-](one|two|three|four|five|six|seven|eight|nine))?\b/gi, function (m, t, o) { return String(TENS[t.toLowerCase()] + (o ? ONES[o.toLowerCase()] : 0)); })
      .replace(/\b(thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)\b/gi, function (m, t) { return String(TEENS[t.toLowerCase()]); })
      .replace(/\b(?:a|one)\s+dozen\s+and\s+a\s+half\b/gi, '18')
      .replace(/\b(?:a\s+)?half\s+(?:a\s+)?dozen\b/gi, '6')
      .replace(/\b(\d+)\s+dozen\b/gi, function (m, n) { return String(+n * 12); })
      .replace(/\b(\d+)\s+and\s+a\s+half\b/gi, function (m, n) { return String(+n + 0.5); })
      .replace(/\bthree\s+quarters?\s+(?:of\s+)?(?:an?\s+)?/gi, '0.75 ');
  }
  function amountName(phrase) {
    var p = digits(phrase).replace(/^(?:some|more|lots of|a lot of|a bit of|a little(?: bit of)?|the|our|my|fresh)\s+/i, '')
      .replace(/\s+(?:that|which)(?:\s+(?:are|is|were|was)|'s|'re)\s+(?:really\s+|very\s+|super\s+|just\s+)?(?:ripe|over-?ripe|fresh|new|open(?:ed)?|good|frozen|cooked)\b.*$/i, ''); // "3 avocados that are ripe"
    var m = AMOUNT_RE.exec(p), qty = null, unit = '';
    if (m && m[0].trim()) {
      qty = numOf(m[1]);
      if (m[2]) unit = UNIT_ONE[m[2].toLowerCase()] || m[2].toLowerCase();
      p = p.slice(m[0].length);
      // "a bag of", "half a bag of"
      if (!unit) {
        var u2 = new RegExp('^(?:(an?)\\s+)?(' + UNIT_RE + ')\\b\\s*(?:of\\s+)?', 'i').exec(p);
        if (u2 && u2[2] && /^(?:bags?|boxes?|bunch(?:es)?|heads?|cans?|tins?|packs?|packets?|cartons?|bottles?|jars?|loa(?:f|ves)|containers?|tubs?|blocks?)$/i.test(u2[2])) {
          unit = UNIT_ONE[u2[2].toLowerCase()] || u2[2].toLowerCase(); p = p.slice(u2[0].length);
        }
      }
    }
    p = p.replace(/^(?:the|some|of)\s+/i, '').replace(/\s+(?:left(?: over)?|in the fridge|at home|in the freezer|in the pantry|still)$/i, '')
      .replace(/[\s,.;:!?]+$/, '').trim();
    return { qty: qty, unit: unit, name: p.slice(0, 80) };
  }

  /* Rough fridge shelf for a name the planner doesn't know (the fridge list's own categories). */
  var CAT_WORDS = [
    ['frozen', /\bfrozen\b/],
    ['meat', /\b(?:chicken|beef|pork|steak|ground|mince|lamb|turkey|ham|bacon|sausages?|hot ?dogs?|fish|salmon|tilapia|bangus|tuna steak|shrimps?|prawns?|tofu|thighs?|drumsticks?|wings?|ribs?|liempo|longganisa)\b/],
    ['dairy', /\b(?:milk|yogh?urt|cheese|butter|cream|eggs?|kefir|formula)\b/],
    ['pantry', /\b(?:rice|pasta|spaghetti|noodles|bihon|flour|sugar|oats|oatmeal|cereal|bread|tortillas?|crackers?|beans|lentils|monggo|mung beans|canned|soy sauce|vinegar|oil|peanut butter|honey|jam)\b/]
  ];
  function guessCat(name) {
    var s = String(name || '').toLowerCase();
    for (var i = 0; i < CAT_WORDS.length; i++) if (CAT_WORDS[i][1].test(s)) return CAT_WORDS[i][0];
    return 'produce';
  }

  function soonDays(seg, now) {
    if (/\b(?:today|tonight)\b/.test(seg)) return 0;
    if (/\btomorrow\b/.test(seg)) return 1;
    // "by friday": the days until then (this week's, at most 6)
    var wdn = now instanceof Date && /\b(sun|mon|tues|wednes|thurs|fri|satur)day\b/.exec(seg);
    if (wdn) return (['sun', 'mon', 'tues', 'wednes', 'thurs', 'fri', 'satur'].indexOf(wdn[1]) - now.getDay() + 7) % 7;
    if (/\bthis week\b|\bin a few days\b/.test(seg)) return 3;
    return 2;
  }
  var USE_BY_RE = /^(?:(?:and|so|but|also)\s+)?(?:(?:we|i)\s+(?:really\s+)?(?:need|have|got)\s+to\s+|(?:we|i)(?:'ve|\s+have)\s+got\s+to\s+|(?:we|i)\s+should\s+|let'?s\s+|(?:please\s+)?(?:remember\s+to\s+)?)use\s+(?:up\s+)?(.+?)\s+((?:by|before)\s+.+|soon(?:ish)?\b.*|today\b.*|tonight\b.*|tomorrow\b.*|this\s+week\b.*|in\s+the\s+next\s+.+|first\b.*)$/;
  var USE_UP_RE = /^(?:(?:and|so|but|also)\s+)?(?:(?:we|i)\s+(?:really\s+)?(?:need|have|got)\s+to\s+|(?:we|i)\s+should\s+|let'?s\s+|(?:please\s+)?(?:remember\s+to\s+)?)use\s+up\s+(.+?)()$/; // "we need to use up the chicken": soon
  var EXPIRES_RE = /^(?:(?:and|so|but|also)\s+)?(?:the|our|my)?\s*([a-z][a-z' ,]{1,60}?)\s+(?:expires?|expiring|is\s+good\s+(?:until|till|til)|are\s+good\s+(?:until|till|til)|(?:is|are)\s+best\s+before)\s+((?:on\s+)?(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day|this\s+week|soon)\b.*)$/;
  function stripSoon(s) {
    var m = SOON_RE.exec(s);
    if (!m) return s;
    return s.slice(0, m.index).replace(/\s+(?:that|which|it|they)(?:\s+(?:is|are|was|were|'s|'re))?\s*$/i, '').replace(/[\s,]+$/, '');
  }

  /* The list after the verb: "2 bags of spinach, and a daikon radish" -> ["2 bags of spinach", "a daikon radish"] */
  function splitList(s) {
    return s.split(/\s*,\s*(?:and\s+|plus\s+|&\s+)?|\s+(?:and|plus|&)\s+/i).map(function (x) { return x.trim(); }).filter(Boolean);
  }

  function whoFrom(subject, ctx) {
    var s = ' ' + subject.toLowerCase() + ' ';
    var child = /\s(?:she|her|the baby|baby|my daughter|our daughter|the little one|the kid|my girl|bunso)\s/.test(s) ||
      (ctx.childName && s.indexOf(' ' + ctx.childName.toLowerCase() + ' ') >= 0);
    var me = /\s(?:i|me|myself)\s/.test(s);
    if (/\s(?:we|us|both of us|the two of us)\s/.test(s)) return ctx.weWho.slice();
    var out = [];
    if (me) out.push('me');
    if (child) out.push('child');
    if (/\s(?:and i|and me)\s/.test(s) && out.indexOf('me') < 0) out.unshift('me');
    return out.length ? out : (/\S/.test(subject) && !/^\s*(?:just|then|also|so)?\s*$/.test(subject) && !me && !child && /\s(?:mama|my wife|mom|she|he|they)\s/.test(s) ? [] : ['me']);
  }

  function mealFor(seg, now) { return namedMeal(seg) || timeMeal(now); }
  /* the meal he named ("for lunch", "we had dinner", "this morning"), or null */
  function namedMeal(seg) {
    var m = /\b(?:for|at|with|during)\s+(breakfast|brunch|lunch|dinner|supper|a snack|snack)\b|\b(breakfast|brunch|lunch|dinner|supper)\s+(?:was|is)\b/.exec(seg);
    if (m) return MEAL_WORDS[m[1] || m[2]];
    // "we had lunch: rice and adobo", "I ate breakfast, oatmeal"
    var m2 = /\b(?:had|ate|eaten|finished)\s+(breakfast|brunch|lunch|dinner|supper|a snack)\b/.exec(seg);
    if (m2) return MEAL_WORDS[m2[1]];
    if (/\bas a snack\b|\bsnack(?:ed)?\b/.test(seg)) return 'snack';
    if (/\bthis morning\b/.test(seg)) return 'breakfast';
    if (/\blast night\b|\btonight\b/.test(seg)) return 'dinner';
    return null;
  }
  function timeMeal(now) {
    var h = now.getHours() + now.getMinutes() / 60;
    if (h >= 5 && h < 10.5) return 'breakfast';
    if (h >= 11.5 && h < 14) return 'lunch';
    if (h >= 17 && h < 20.5) return 'dinner';
    return 'snack';
  }
  function dateFor(seg, now) {
    var Kc = K();
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    // 818: "last night" is yesterday's evening all day long; only late at night (from 9 pm) is it taken as tonight
    if (/\byesterday\b/.test(seg) || (/\blast night\b/.test(seg) && now.getHours() < 21)) d.setDate(d.getDate() - 1);
    return Kc.iso(d);
  }

  /* One food the way the food log reads it: "dipped in yogurt" is a spoonful or two, not a bowl. */
  function foodText(part) {
    var dip = /^(?:and\s+)?(?:dipped|dunked|dip)\s+(?:it\s+|them\s+)?(?:in|into)\s+(.+)$/i.exec(part) || /^(?:with\s+)?(?:a (?:little|bit|bit of|dab of|spoon of|spoonful of)|a little bit of|some)\s+(.+?)\s+(?:on top|to dip|for dipping)$/i.exec(part);
    if (dip) return { text: '2 tbsp ' + dip[1].replace(/^(?:some|the|a little|a bit of)\s+/i, ''), dip: true, name: dip[1] };
    var t = part.replace(/^(?:some|the|a bit of|a little(?: bit of)?|a little)\s+/i, function (x) { return /little|bit/.test(x) ? 'a little ' : ''; });
    return { text: t, dip: false, name: amountName(t).name };
  }
  function eatFoods(rest) {
    rest = rest.replace(/^\s*(?:breakfast|brunch|lunch|dinner|supper|a snack)\s*(?:[:,\-–]|of\b|was\b|which was\b)?\s*/i, '')
      .replace(/\b(?:for|at|with|during)\s+(?:breakfast|brunch|lunch|dinner|supper|a snack|snack)\b.*$/i, '')
      .replace(/\b(?:as a snack|this morning|last night|tonight|today|yesterday|just now|earlier|together|for (?:her|him|us|me))\b/gi, '')
      .replace(/(\S)\s+(?:at|over\s+at)\s+(?:a|an|the|my|our|his|her|their|[a-z]+'s|home|work|school|daycare|church)\b.*$/i, '$1') // "pizza at a party": where, not what
      .replace(/\s+(?:before|after)\s+(?:bed(?:time)?|(?:her|his|my|the|a)\s+nap|nap(?:time)?|school|daycare|work|church|(?:my|his|the|a)\s+(?:workout|run|walk|gym\s+session)|the\s+gym)\b.*$/i, '') // "a bottle of milk before bed"
      .replace(/^\s*(?:just|some of the|some)\s+/i, function (x) { return /some/.test(x) ? '' : ''; }).replace(/[\s,.;:!?]+$/, '').trim();
    // "half a pear dipped in yogurt" / "a pear with yogurt" -> two foods
    var parts = [];
    rest.split(/\s*,\s*(?:and\s+|plus\s+)?|\s+(?:and|plus|&)\s+|\s+with\s+|\s+(?=(?:dipped|dunked)\s+(?:in|into)\s)/i).forEach(function (p) {
      p = p.trim(); if (p) parts.push(p);
    });
    var nu = N();
    return parts.slice(0, MAX_ITEMS).map(function (p) {
      var f = foodText(p);
      var known = !!(nu && nu.estimateEntry({ who: 'me', text: f.text }).matched);
      return { text: f.text, dip: f.dip, known: known };
    });
  }

  /* 746: "the leftover tinola" / "some of the adobo" -> the cooked dish in the fridge it names (planner.cooked, servings
     left), or null. Every word he said (after "leftover", "the rest of" ...) must be in the dish's title, or every word of
     the title in what he said; the newest dish wins a tie. */
  var DISH_STOP = { leftover: 1, leftovers: 1, left: 1, over: 1, rest: 1, of: 1, the: 1, some: 1, a: 1, an: 1, and: 1, with: 1,
    our: 1, my: 1, that: 1, this: 1, bit: 1, little: 1, serving: 1, servings: 1, bowl: 1, plate: 1, last: 1, more: 1, from: 1,
    fridge: 1, yesterday: 1, night: 1, s: 1, half: 1, one: 1, two: 1 };
  // 751: one word for the spellings speech writes and recipes use (749's food-list aliases, for dish titles)
  var DISH_SAME = { munggo: 'monggo', mungo: 'monggo', pansit: 'pancit', longaniza: 'longganisa', longanisa: 'longganisa',
    petsay: 'pechay', camote: 'kamote', labanos: 'daikon', sinigang: 'sinigang', adobong: 'adobo', tinolang: 'tinola', ginisang: 'ginisa' };
  function dishWords(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(function (w) { return w && !DISH_STOP[w] && !/^\d+$/.test(w); })
      .map(function (w) { return w.length > 3 ? w.replace(/(?:es|s)$/, function (x) { return /(?:ss|us|is)$/.test(w) ? x : ''; }) : w; })
      .map(function (w) { return DISH_SAME[w] || w; });
  }
  // a staple alone ("we ate rice") names a dish only when he points at it: "the rice", "the leftover chicken"
  var STAPLE = { rice: 1, chicken: 1, pork: 1, beef: 1, fish: 1, egg: 1, bread: 1, noodle: 1, soup: 1, vegetable: 1, veggie: 1,
    salad: 1, pasta: 1, potato: 1, sauce: 1, meat: 1, garlic: 1, fried: 1, white: 1, brown: 1 };
  function pointedAt(said) { return /\b(?:the|leftovers?|left ?over|rest of|that|those)\b/.test(String(said || '')); }
  function leftoverSaid(said) { return /\b(?:leftovers?|left ?over|rest of)\b/.test(String(said || '')); }
  /* does one food he said name the dish `title`? */
  function namesDish(f, title, pointed) {
    var fw = dishWords(f.text), tw = dishWords(title);
    if (!fw.length || !tw.length) return false;
    var plain = fw.every(function (w) { return STAPLE[w]; });
    // Tagalog joins a dish to its words with -ng: "tinolang manok", "adobong baboy" are tinola, adobo
    var same = function (x, y) { return x === y || y === x + 'ng' || x === y + 'ng'; };
    var all = function (a, b) { return a.every(function (w) { return b.some(function (v) { return same(w, v); }); }); };
    return all(tw, fw) || (all(fw, tw) && (pointed || !plain));
  }
  function cookedFor(foods, cooked, said) {
    if (!Array.isArray(cooked) || !cooked.length) return null;
    var best = null, pointed = pointedAt(said);
    (foods || []).forEach(function (f) {
      if (best) return;
      cooked.forEach(function (c) {
        if (!c || !(c.servings > 0) || typeof c.key !== 'string' || !namesDish(f, c.title, pointed)) return;
        if (!best || String(c.made || '') > String(best.made || '')) best = { key: c.key, title: String(c.title || ''), servings: c.servings, made: c.made };
      });
    });
    return best;
  }
  /* 748: today's planned (not yet made) meal the food names: [{meal, title}] in -> {meal, title} or null; the meal he
     named (or the one the time of day gives) wins a tie */
  function plannedFor(foods, planned, meal, said) {
    if (!Array.isArray(planned) || !planned.length || leftoverSaid(said)) return null;
    var pointed = pointedAt(said), hits = planned.filter(function (p) {
      return p && /^(?:breakfast|lunch|dinner)$/.test(p.meal) && String(p.title || '').trim() &&
        (foods || []).some(function (f) { return namesDish(f, p.title, pointed); });
    });
    var pick = hits.filter(function (p) { return p.meal === meal; })[0] || hits[0];
    return pick ? { meal: pick.meal, title: String(pick.title) } : null;
  }

  /* 772: the foods after the verb split where a meal is named: "oatmeal for breakfast and rice for lunch" (the meal after
     its food) or "oatmeal, then for lunch rice and adobo" (before it). [{text, meal}] or null when fewer than two meals. */
  var MEAL_MARK = /(?:\s*,\s*|\s+)(?:(?:and\s+)?then\s+|and\s+)?(?:for|at|during)\s+(breakfast|brunch|lunch|dinner|supper|a snack|snack)\b\s*,?\s*/gi;
  function mealGroups(rest, first) {
    var pieces = [], marks = [], last = 0, m;
    MEAL_MARK.lastIndex = 0;
    while ((m = MEAL_MARK.exec(rest))) { pieces.push(rest.slice(last, m.index)); marks.push(MEAL_WORDS[m[1].toLowerCase()]); last = m.index + m[0].length; }
    pieces.push(rest.slice(last));
    if (marks.length < 1) return null;
    var tidy = function (x) { return String(x || '').replace(/^\s*(?:,|and|then|also)\s+/i, '').replace(/[\s,]+$/, '').trim(); };
    pieces = pieces.map(tidy);
    var meal = pieces.map(function () { return null; });
    if (first) meal[0] = first;
    marks.forEach(function (mk, i) {
      if (pieces[i] && !meal[i]) meal[i] = mk; else meal[i + 1] = mk;
    });
    var out = [];
    pieces.forEach(function (t, i) {
      if (!t) return;
      var mm = meal[i] || (out.length ? out[out.length - 1].meal : null);
      if (out.length && out[out.length - 1].meal === mm) out[out.length - 1].text += ', ' + t; else out.push({ text: t, meal: mm });
    });
    return out.length > 1 ? out : null;
  }

  /* 759: cooked food he says is left: the dish in planner.cooked (servings set), or a meal made today / yesterday (a new
     entry). {kind: 'cooked', title, key, servings, before?, date, meal, isNew} or null (the chat answers instead). */
  function cookedHave(after, ctx) {
    var t = String(after || '').toLowerCase();
    var nm = /\b(\d+(?:\.\d+)?|an?|one|two|three|four|five|six|seven|eight|nine|ten|a couple of|a couple|a few)\s+(?:more\s+)?(?:servings?|portions?|bowls?|plates?|containers?|tubs?)\b/.exec(t);
    var n = nm ? numOf(nm[1]) : null;
    if (n != null) n = Math.max(0, Math.min(20, Math.round(n)));
    var dish = t.replace(/\b(\d+(?:\.\d+)?|an?|one|two|three|four|five|six|seven|eight|nine|ten|a couple of|a couple|a few|about|around|maybe|some|more|still)\b/g, ' ')
      .replace(/\b(?:servings?|portions?|bowls?|plates?|containers?|tubs?|of|left ?over|leftovers?|left|in the fridge|the)\b/g, ' ').replace(/[\s,.]+/g, ' ').trim();
    if (!dish) return null;
    var f = [{ text: dish }];
    var ck = cookedFor(f, (ctx.cooked || []).map(function (c) { return Object.assign({}, c, { servings: 1 }); }), 'the');
    if (ck) {
      var real = (ctx.cooked || []).filter(function (c) { return c.key === ck.key; })[0];
      if (n == null || !real) return null;
      return { kind: 'cooked', key: ck.key, title: ck.title, servings: n, before: real.servings };
    }
    var made = (ctx.made || []).filter(function (m) { return m && m.title && namesDish(f[0], m.title, true); })[0];
    if (!made || n === 0) return null;
    // 775: "some leftover tinola": the entry with the servings left for him to fill in on the card
    if (n == null) return { kind: 'cooked', isNew: true, date: made.date, meal: made.meal, key: made.date + '|' + made.meal, title: made.title, servings: null };
    return { kind: 'cooked', isNew: true, date: made.date, meal: made.meal, key: made.date + '|' + made.meal, title: made.title, servings: n };
  }

  /* Splits a sentence where a new "we/I ... ate/have" starts: "we ate X and we have Y left" -> two parts. */
  function segments(t) {
    var out = [];
    t.split(/[.;!?]+\s*|\s*,?\s+(?:and|then|so|but)\s+(?=(?:(?:we|i)\s+)?(?:froze\b|(?:put|popped|stuck)\s+[a-z' ]{1,40}?\s+in(?:to)?\s+the\s+freezer\b))|(?:\s*,?\s+(?:and|but|also|plus|then|while|whereas)\s+|\s*,\s+)(?=(?:we|i|she|he|they|the baby|baby|mama|there)\b(?:\s+\w+){0,2}\s+(?:ate|had|have|has|got|bought|picked|drank|finished|need|needs|is|are|'s|still|refused|touched|tasted|cleaned|spat|asked|wanted|didn't|wouldn't|won't|barely|hardly|threw|tossed|binned|chucked|dumped|took|pulled|moved|thawed|defrosted)\b)|\s*,?\s+(?:and|but|so|also)\s+(?=(?:the|our|my|all\s+the)\s+[a-z' ]{1,40}?\s+(?:went|has\s+gone|is|are|was|were|got|turned)\s+(?:bad|off|moldy|mouldy|rotten|sour|slimy)\b)|\s*,\s+(?=(?:they|both|these|those|it all)\s+(?:need|needs|have|has|are|is|should|must)\b)|\s*,?\s+(?:and|but|so|also|plus)\s+(?=there(?:'s|\s+is|\s+are|\s+was|\s+were)\s)|\s*,?\s+(?:and|but|also|plus)\s+(?=(?:we|i)(?:'re|'m|'ve| are| am| have| just)?\s+(?:all\s+)?(?:out|ran|run|running)\s)/i)
      .forEach(function (s) {
        s = (s || '').trim(); if (!s) return;
        // "she and I had oatmeal": a part that is only a name or two joins the next ("she" + "I had oatmeal")
        if (out.length && out[out.length - 1].pending) { s = out.pop().text + ' and ' + s; }
        if (/^[a-z']+(?:\s+[a-z']+)?$/.test(s) && !EAT_RE.test(s) && !HAVE_RE.test(s)) { out.push({ pending: true, text: s }); return; }
        out.push(s);
      });
    return out.map(function (x) { return typeof x === 'string' ? x : x.text; });
  }

  /* parse(text, {now, people: the planner's people, childName}) -> {text, actions: [...], unplaced: [...], ok}
     action: {kind: 'ate', who: ['me','child'], meal, date, foods: [{text, dip, known}], text}
             {kind: 'have', items: [{name, qty, unit, cat, soon: days|null}]} */
  /* 769: "for tomorrow's lunch we'll have the adobo", "make tinola tomorrow", "let's cook sinigang on Friday":
     plan that meal (this week only, never over a meal already made). {kind: 'plan', date, meal, title, recipeId,
     dish, days: [{date, label}], prev} or null. A frozen cooked dish (ctx.frozen) said "from the freezer", or with no
     recipe of that name, is planned as "From the freezer: <dish>" (790-792 remind to thaw it). */
  var PLAN_VERB_RE = /(?:^|\b)(?:(?:we|i)(?:'ll|'d| will| would|'re going to| are going to|'re gonna| are gonna|'m going to| am going to|'m gonna| want to| wanna)\s+(?!(?:have|need)\s+to\b|eat\s+out\b|go\b)(?:(?:have|make|cook|eat|do)\s+)?|(?:we|i)(?:'re| are|'m| am)\s+(?:having|making|cooking|doing)\s+|let'?s\s+(?:(?:have|make|cook|eat|do)\s+)?|(?:we|i)\s+plan\s+to\s+(?:have|make|cook|eat|do)\s+|^(?:please\s+)?(?:plan|make|cook)\s+)(?!to\b|out\b|some\s+shopping\b|groceries\b)/;
  var PLAN_WHEN_RE = /\b(?:tomorrow|tonight|today|this\s+(?:morning|evening)|(?:mon|tues|wednes|thurs|fri|satur|sun)day|breakfast|lunch|dinner|supper)\b/;
  var WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  /* 802: "I cooked tinola for dinner", "we made adobo, there's 4 servings", "I just made a big pot of sinigang":
     cooked food for the fridge list ({kind: 'cooked', isNew, servings or null for the card's box}), and when it is
     today's planned lunch/dinner, a "Mark it made" tick (made). null: not sure it's a dish (the chat). */
  var COOKED_RE = /^(?:(?:and|so|then|also)\s+)?(?:we|i)(?:'ve|\s+have)?\s+(?:just\s+|already\s+)?(?:cooked|made|finished\s+(?:cooking|making)|prepared|whipped\s+up)\s+(.+)$/;
  function cookedMade(seg, now, ctx) {
    var m = COOKED_RE.exec(seg);
    if (!m) return null;
    var Kc = K(), rest = m[1];
    var nm = /\b(\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|a couple of|a couple|a few)\s+(?:more\s+)?(?:servings?|portions?|bowls?|plates?|containers?|tubs?)\b/.exec(rest);
    var n = nm ? Math.max(0, Math.min(20, Math.round(numOf(nm[1])))) : null;
    var dish = rest.replace(/\s*(?:,|\b(?:and|so|with|enough)\b)\s*(?:there(?:'s|\s+is|\s+are)|we\s+have|it\s+(?:makes|made)|that's|which\s+is|about|around|\d|for\s+(?:\d|a\s+few|the\s+week))\b.*$/, '')
      .replace(/\b(?:for|at)\s+(?:breakfast|brunch|lunch|dinner|supper)\b|\b(?:tonight|today|yesterday|last\s+night|this\s+(?:morning|afternoon|evening)|just\s+now|earlier)\b/g, ' ')
      .replace(/^\s*(?:a\s+(?:big\s+|huge\s+|large\s+|small\s+)?(?:pot|batch|tray|pan)\s+of|some|the|our|a|an)\s+/, '')
      .replace(/\s+(?:for\s+(?:us|everyone|her|him|them|me))\b.*$/, '').replace(/[\s,.!?]+$/, '').replace(/\s+/g, ' ').trim();
    if (!dish || dish.length < 3 || dish.split(' ').length > 6 ||
      /^(?:it|that|this|something|food|dinner|lunch|breakfast|a\s+mistake|mistakes?|coffee|tea|a\s+list|a\s+plan|plans|the\s+bed|bed|a\s+mess|an?\s+appointment|time|sure|it\s+work)$/.test(dish)) return null;
    var meal = namedMeal(seg), date = dateFor(seg, now);
    if (!meal) meal = /\btonight\b|\blast\s+night\b|\bthis\s+evening\b/.test(seg) ? 'dinner' : now.getHours() < 15 ? 'lunch' : 'dinner';
    if (meal !== 'lunch' && meal !== 'dinner') return null; // the cooked-food list is lunches and dinners
    var f = [{ text: dish }], today = Kc.iso(now);
    var pl = date === today ? plannedFor(f, ctx.planned, meal, seg) : null;
    if (pl && pl.meal !== meal && !namedMeal(seg)) meal = pl.meal;
    if (pl && pl.meal !== meal) pl = null;
    var recipe = (Kc.RECIPES || []).filter(function (r) { return r && r.title && namesDish(f[0], r.title, true); })[0];
    // not a dish it knows, no meal or servings said: the chat
    if (!pl && !recipe && n == null && !namedMeal(seg) && !/\b(?:tonight|last\s+night)\b/.test(seg)) return null;
    var key = date + '|' + meal, exist = (ctx.cooked || []).filter(function (c) { return c && c.key === key; })[0];
    if (exist && n == null && !pl) return null; // already on the list: "N servings left" says how many
    var title = pl ? pl.title : dish.charAt(0).toUpperCase() + dish.slice(1);
    var act = { kind: 'cooked', isNew: !exist, date: date, meal: meal, key: key, title: exist ? exist.title : title, servings: n };
    if (exist) act.before = exist.servings;
    if (pl) { act.made = pl; act.markMade = true; }
    return act;
  }
  /* the day and meal a plan sentence means: {today, wk, date, meal}; null for the past or next week (no plan yet) */
  function planWhen(seg, now) {
    // 821: "next Tuesday" / "next week" is next week's plan (not made yet): the chat, not this week's Tuesday
    if (!PLAN_WHEN_RE.test(seg) || /\b(?:yesterday|last\s+night|ago)\b|\bnext\s+(?:week|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/.test(seg)) return null;
    var Kc = K(), D = root.WLDates || (typeof require === 'function' ? require('../../lib/dates.js') : null);
    var today = Kc.iso(now), wk = Kc.weekDays(now), date = today, h = now.getHours();
    var meal = /\bbreakfast\b|\bthis\s+morning\b/.test(seg) ? 'breakfast' : /\blunch\b/.test(seg) && !/\b(?:dinner|supper|night)\b/.test(seg) ? 'lunch' : 'dinner';
    var wd = new RegExp('\\b(' + WEEKDAYS.join('|') + ')\\b').exec(seg);
    if (/\btomorrow\b/.test(seg)) date = D.addDays(today, 1);
    else if (wd) date = D.addDays(today, (WEEKDAYS.indexOf(wd[1]) - now.getDay() + 7) % 7);
    else if (!/\b(?:today|tonight|this\s+(?:morning|evening))\b/.test(seg) && (meal === 'breakfast' ? h >= 11 : meal === 'lunch' ? h >= 15 : h >= 21)) date = D.addDays(today, 1);
    if (date > wk[6]) return null; // next week's plan isn't made yet: the chat
    return { today: today, wk: wk, date: date, meal: meal };
  }
  /* a dish said after a plan verb, without the when-words */
  function planDish(rest) {
    var dish = rest.replace(/\b(?:from|out of)\s+the\s+freezer\b|\bfrozen\b/g, ' ')
      .replace(/\b(?:for|on|at)\s+(?=(?:tomorrow|tonight|today|this|(?:mon|tues|wednes|thurs|fri|satur|sun)day|breakfast|lunch|dinner|supper)\b)/g, ' ')
      .replace(/\b(?:tomorrow|tonight|today)(?:'s)?\b|\bthis\s+(?:morning|evening)\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day(?:'s)?\b|\b(?:breakfast|lunch|dinner|supper)\b/g, ' ')
      .replace(/\b(?:again|instead|then|please|night|for\s+(?:us|everyone|her|him|them|me)|at\s+home)\b/g, ' ')
      .replace(/\s+/g, ' ').replace(/^(?:the|some|our|a|an)\s+/, '').replace(/[\s,.;:!?]+$/, '').trim();
    return dish.replace(/\s+(?:for|on|at|and|with)$/, '').trim();
  }
  function weekLeft(today, wk) {
    var D = root.WLDates || require('../../lib/dates.js'), days = [];
    for (var d = today; d <= wk[6]; d = D.addDays(d, 1)) days.push({ date: d, label: dayLabel(d, today) });
    return days;
  }
  /* 796: "Mama is cooking tomorrow night", "Mama will cook lunch on Friday", "Mama's making sinigang for dinner
     tomorrow": that slot is Mama cooks (the dish, if named, is its note). {kind: 'plan', status: 'mama', note, ...} */
  var MAMA_PLAN_RE = /\b(?:mama|nanay|lola|grandma|my\s+mom|my\s+mother|mom)(?:'s|\s+is|\s+will|'ll|\s+(?:is|'s)\s+(?:going\s+to|gonna)|\s+(?:wants|offered)\s+to|\s+said\s+she(?:'d|'ll|\s+will|\s+would))?\s+(?:cook(?:s|ing)?|mak(?:e|es|ing)|do(?:es|ing)?|bring(?:s|ing)?)\b/;
  /* 797: "we're eating out on Friday", "no dinner tomorrow, we're at a party", "we'll be at a birthday party all day
     Saturday": that slot (or the whole day) is Out / party, with where / what as its note */
  var EVENT_WORDS = "(?:party|birthday(?:\\s+party)?|wedding|potluck|christening|baptism|reunion|fiesta|barbecue|bbq|celebration|debut)";
  var OUT_EVENT_RE = new RegExp("\\b(?:at|to)\\s+((?:a|an|the|my|our|his|her|their|[a-z]+'s)\\s+(?:[a-z']+\\s+){0,3}?" + EVENT_WORDS + ")\\b");
  var EAT_OUT_RE = /\b(?:eat(?:ing|s)?\s+out|go(?:ing)?\s+out\s+(?:to\s+eat|for\s+(?:breakfast|lunch|dinner|supper|food))|(?:breakfast|lunch|dinner|supper)\s+out\b|eat(?:ing)?\s+at\s+(?:a\s+restaurant|[a-z]+'s)|(?:breakfast|lunch|dinner|supper)\s+(?:over\s+)?at\s+(?!a\b|the\b)[a-z]+'s|go(?:ing)?\s+(?:over\s+)?to\s+(?!a\b|the\b)[a-z]+'s(?:\s+(?:house|place))?\s+for\s+(?:breakfast|lunch|dinner|supper)|take[\s-]?out\b|takeaway\b|order(?:ing)?\s+(?:in|food|takeout|pizza)\b)/;
  var TAKEOUT_RE = /\b(?:take[\s-]?out|takeaway|order(?:ing)?\s+(?:in|food|takeout|pizza))\b/;
  var OUT_PAST_RE = /\b(?:ate|went|were|was|had|ordered|got)\b/;
  // 804: "skip dinner tomorrow", "no dinner tomorrow", "cancel lunch on Friday", "we're not cooking tomorrow": Skip
  var SKIP_PLAN_RE = /^(?:(?:so|and|but|also)\s+)?(?:(?:let's|lets|please|we'll|we\s+will|we're\s+going\s+to|i'll|i\s+will)\s+)?(?:skip(?:ping)?|cancel(?:ling)?|no)\s+(?:the\s+)?(?:(breakfast|lunch|dinner|supper)|cooking)\b|^(?:(?:so|and|but|also)\s+)?(?:we're|we\s+are|i'm|i\s+am|we\s+won't\s+be|i\s+won't\s+be)\s+(?:not\s+)?(?:cooking|making)\s+(?:(breakfast|lunch|dinner|supper)|anything)?/;
  /* 807: "we're having 4 guests for dinner tomorrow", "my parents are coming for lunch on Sunday", "2 friends are coming
     over Friday": that meal's guests (the shopping list scales). {kind: 'plan', status: 'guests', guests: n or null} */
  var GUEST_NUM = "(\\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a\\s+couple(?:\\s+of)?|a\\s+few|some)";
  var GUESTS_RE = new RegExp("\\b(?:(?:we're|we\\s+are|we'll\\s+be|we\\s+will\\s+be|i'm|i\\s+am)\\s+(?:having|hosting)|(?:we\\s+have|we've\\s+got)|hosting)\\s+(?:" + GUEST_NUM + "\\s+)?(?:(?:extra|more)\\s+)?(guests?|people|friends|visitors|company|relatives|family)(?:\\s+over)?\\b|\\b" + GUEST_NUM + "?\\s*(guests?|people|friends|visitors|relatives)\\s+(?:are|will\\s+be|is)\\s+(?:coming|joining)\\b|\\b(?:my|our|his|her)\\s+(parents|in-?laws|mom\\s+and\\s+dad|grandparents|lola\\s+and\\s+lolo|sister|brother|lola|lolo|tita|tito|cousins?|friends?|boss)\\s+(?:is|are|will\\s+be)\\s+(?:coming|joining)\\b");
  // 821: "<guests ...> and making adobo" / ", let's make pancit": the guests part, then the dish after the cooking verb
  var GUEST_DISH_RE = /^(.+?)(?:\s*,\s*(?:and\s+|so\s+)?|\s+(?:and|so)\s+(?:then\s+)?)(?:(?:we're|we\s+are|we'll|we\s+will|i'm|i\s+am|i'll|i\s+will)\s+(?:(?:going\s+to|gonna)\s+)?|let'?s\s+)?(?:making|cooking|serving|having|make|cook|serve|have)\s+(.+)$/;
  var GUEST_WHO = { parents: 2, 'in-laws': 2, inlaws: 2, grandparents: 2, sister: 1, brother: 1, lola: 1, lolo: 1, tita: 1, tito: 1, cousin: 1, friend: 1, boss: 1 };
  function guestsFor(seg, now, ctx) {
    var g = GUESTS_RE.exec(seg);
    if (!g) return null;
    var w = planWhen(seg, now);
    // 819: no day said ("we're having people over"): today's next lunch or dinner (dinner from 1 pm on)
    if (!w && !/\b(?:yesterday|last\s+night|ago|last\s+week|next\s+(?:week|(?:mon|tues|wednes|thurs|fri|satur|sun)day))\b/.test(seg)) {
      var Kn = K();
      w = { today: Kn.iso(now), wk: Kn.weekDays(now), date: Kn.iso(now), meal: now.getHours() < 13 ? 'lunch' : 'dinner' };
      if (now.getHours() >= 21) return null; // too late for a meal today: the chat
    }
    if (!w) return null;
    var word = (g[1] || g[3] || '').replace(/\s+/g, ' '), who = (g[5] || '').replace(/\s+/g, ' ').replace(/^inlaws$/, 'in-laws');
    var n = null;
    if (word && word !== 'some') n = /^a couple/.test(word) ? 2 : word === 'a few' ? 3 : numOf(word);
    else if (who) n = /\band\b/.test(who) ? 2 : GUEST_WHO[who] != null ? GUEST_WHO[who] : null;
    if (n != null) n = Math.max(1, Math.min(30, Math.round(n)));
    var slot = ctx.plan && ctx.plan[w.date] && ctx.plan[w.date][w.meal];
    var act = { kind: 'plan', status: 'guests', date: w.date, meal: w.meal, guests: n, note: who ? 'my ' + who : '', title: 'Guests',
      recipeId: null, dish: '', days: weekLeft(w.today, w.wk), prev: (ctx.guests && ctx.guests[w.date + '|' + w.meal]) || 0, slotTitle: slot && slot.title || '' };
    // 814: that meal is Mama's / out / not made: the card says so and offers to cook it instead (ticked)
    if (slot && /^(?:skipped|out|mama)$/.test(slot.status)) {
      act.blocked = slot.status; act.blockedNote = String(slot.note || '').trim().slice(0, 60); act.cookIt = true;
      act.slotTitle = slot.status !== 'out' && slot.recipeId && slot.title ? slot.title : '';
    }
    return act;
  }
  /* 811: "Mama cooked dinner tonight", "mama made sinigang", "lola brought pancit for lunch yesterday": that meal (today or
     yesterday) was Mama's, with the dish as its note */
  var MAMA_PAST_RE = /\b(?:mama|nanay|lola|grandma|my\s+mom|my\s+mother|mom)\s+(?:just\s+|already\s+)?(?:cooked|made|brought|did|prepared)\b/;
  function mamaPastFor(seg, now, ctx) {
    var m = MAMA_PAST_RE.exec(seg);
    if (!m || /\btomorrow\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\blast\s+(?:week|month|time)\b|\bago\b|\b(?:used\s+to|always|usually|every)\b/.test(seg)) return null;
    var Kc = K(), D = root.WLDates || require('../../lib/dates.js'), today = Kc.iso(now), date = dateFor(seg, now);
    if (date !== today && date !== D.addDays(today, -1)) return null;
    var mm = /\b(?:cooked|made|did|brought|prepared)\s+(breakfast|lunch|dinner|supper)\b/.exec(seg);
    var meal = namedMeal(seg) || (mm && MEAL_WORDS[mm[1]]) || (/\btonight\b|\blast\s+night\b|\bthis\s+evening\b/.test(seg) ? 'dinner' : now.getHours() < 10 ? 'breakfast' : now.getHours() < 15 ? 'lunch' : 'dinner');
    if (meal === 'snack') return null;
    var slot = ctx.plan && ctx.plan[date] && ctx.plan[date][meal];
    if (slot && slot.status === 'made') return null; // he marked it made: the chat sorts it out
    var note = planDish(seg.slice(m.index + m[0].length).replace(/\b(?:for\s+us|us|for\s+(?:all\s+of\s+us|everyone|the\s+family))\b/g, ' ')
      .replace(/\b(?:yesterday|last\s+night|earlier|just\s+now)\b/g, ' '));
    if (!note || note.length < 3 || /^(?:it|that|this|something|food|whatever|the\s+cooking|cooking|again|dinner|lunch)$/.test(note) || note.split(' ').length > 6) note = '';
    note = note ? note.charAt(0).toUpperCase() + note.slice(1) : '';
    var days = [{ date: D.addDays(today, -1), label: 'Yesterday' }, { date: today, label: 'Today' }];
    return { kind: 'plan', status: 'mama', past: true, date: date, meal: meal, note: note, title: 'Mama cooked' + (note ? ': ' + note : ''),
      recipeId: null, dish: note, days: days, prev: slot && slot.title && ['skipped', 'mama', 'out'].indexOf(slot.status) < 0 ? slot.title : '' };
  }
  /* 812: "we ordered pizza tonight", "we got takeout for lunch", "we had jollibee delivered": that meal (today or yesterday)
     was Out / party (Takeout); the food, when named, is a food log line too (parse adds it) */
  var TAKEOUT_PAST_RE = /^(?:(?:and|so|then)\s+)?(?:we|i)\s+(?:just\s+)?(?:ordered|got|picked\s+up|had)\s+(?:some\s+)?(?:(.+?)\s+)?(?:take[\s-]?out|takeaway|delivery|delivered)\b|^(?:(?:and|so|then)\s+)?(?:we|i)\s+(?:just\s+)?ordered\s+(?:in\s+)?(.+)$/;
  function takeoutPastFor(seg, now, ctx) {
    var m = TAKEOUT_PAST_RE.exec(seg);
    if (!m || /\btomorrow\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\blast\s+week\b|\bago\b|\bonline\b|\bfrom\s+amazon\b/.test(seg)) return null;
    var food = String(m[1] || m[2] || '').replace(/\b(?:for\s+(?:breakfast|lunch|dinner|supper)|tonight|today|yesterday|last\s+night|for\s+us|in)\b/g, ' ')
      .replace(/^(?:a|an|some|the)\s+/, '').replace(/\s+/g, ' ').trim();
    if (m[2] && !food) return null;
    if (food && (!/^[a-z' &-]{2,40}$/.test(food) || /\b(?:groceries|grocery|diapers?|wipes|formula|package|parcel|order|stuff|things|supplies|amazon|clothes|toys?|gifts?|presents?)\b/.test(food))) return null;
    var Kc = K(), D = root.WLDates || require('../../lib/dates.js'), today = Kc.iso(now), date = dateFor(seg, now);
    if (date !== today && date !== D.addDays(today, -1)) return null;
    var meal = namedMeal(seg) || (/\btonight\b|\blast\s+night\b/.test(seg) ? 'dinner' : now.getHours() < 15 ? 'lunch' : 'dinner');
    if (meal !== 'lunch' && meal !== 'dinner') return null;
    var slot = ctx.plan && ctx.plan[date] && ctx.plan[date][meal];
    if (slot && slot.status === 'made') return null;
    var note = food ? food.charAt(0).toUpperCase() + food.slice(1) + ' (takeout)' : 'Takeout';
    return { kind: 'plan', status: 'out', past: true, date: date, meal: meal, note: note, title: 'Out / party: ' + note, recipeId: null, dish: note,
      food: food || '', days: [{ date: D.addDays(today, -1), label: 'Yesterday' }, { date: today, label: 'Today' }],
      prev: slot && slot.title && ['skipped', 'mama', 'out'].indexOf(slot.status) < 0 ? slot.title : '' };
  }
  /* 813: "move the tinola to Friday", "move tomorrow's dinner to Friday", "swap tomorrow's dinner with Friday's": the two
     meals trade places (nothing is lost); only planned meals of this week, today on. {kind: 'plan', status: 'move', from, to} */
  var MOVE_RE = /^(?:(?:so|and|also)\s+)?(?:(?:let's|lets|please|can\s+we|we'll|we\s+will|i'll|i\s+will|i\s+want\s+to)\s+)?(?:move|push|shift|swap|switch)\s+(.+?)\s+(?:to|with|and|for)\s+(.+)$/;
  function slotRef(txt, now, ctx, fallbackMeal) {
    var t = String(txt || '').replace(/[.,!?]+$/, '').replace(/^(?:the|our)\s+/, '').trim();
    var Kc = K(), D = root.WLDates || require('../../lib/dates.js'), today = Kc.iso(now), wk = Kc.weekDays(now);
    var wd = new RegExp('\\b(' + WEEKDAYS.join('|') + ')(?:\'s)?\\b').exec(t), date = null;
    if (/\btomorrow(?:'s)?\b/.test(t)) date = D.addDays(today, 1);
    else if (/\b(?:today(?:'s)?|tonight(?:'s)?)\b/.test(t)) date = today;
    else if (wd) date = D.addDays(today, (WEEKDAYS.indexOf(wd[1]) - now.getDay() + 7) % 7);
    var mm = /\b(breakfast|lunch|dinner|supper)\b/.exec(t), meal = mm ? MEAL_WORDS[mm[1]] : /\btonight\b/.test(t) ? 'dinner' : null;
    if (!date && meal && /^(?:breakfast|lunch|dinner|supper)$/.test(t)) date = today; // "move dinner to tomorrow": today's
    if (date) {
      if (date > wk[6]) return null;
      return { date: date, meal: meal || fallbackMeal || 'dinner', byDay: true };
    }
    // a dish on this week's plan, today on: "the tinola"
    var dish = { text: t.replace(/\b(?:meal|dish)\b/g, '').trim() }, hit = null;
    if (!dish.text) return null;
    for (var d = today; d <= wk[6] && !hit; d = D.addDays(d, 1)) {
      ['breakfast', 'lunch', 'dinner'].forEach(function (ml) {
        var sl = ctx.plan && ctx.plan[d] && ctx.plan[d][ml];
        if (!hit && sl && sl.title && (sl.status === 'planned' || sl.status === 'custom') && namesDish(dish, sl.title, true)) hit = { date: d, meal: ml };
      });
    }
    return hit;
  }
  function moveFor(seg, now, ctx) {
    var m = MOVE_RE.exec(seg);
    if (!m) return null;
    var from = slotRef(m[1], now, ctx, null);
    if (!from) return null;
    var to = slotRef(m[2], now, ctx, from.meal);
    if (!to || (to.date === from.date && to.meal === from.meal)) return null;
    var Kc = K(), today = Kc.iso(now), wk = Kc.weekDays(now);
    if (from.date < today || to.date < today) return null;
    var fs = ctx.plan && ctx.plan[from.date] && ctx.plan[from.date][from.meal], ts = ctx.plan && ctx.plan[to.date] && ctx.plan[to.date][to.meal];
    var movable = function (x) { return !x || x.status === 'planned' || x.status === 'custom'; };
    if (!fs || !fs.title || !movable(fs) || !movable(ts) || fs.leftover || ts && ts.leftover) return null; // made / Mama / out / leftovers stay (the chat)
    return { kind: 'plan', status: 'move', date: to.date, meal: to.meal, title: fs.title, recipeId: fs.recipeId || null, dish: fs.title, note: '',
      from: { date: from.date, meal: from.meal, title: fs.title }, toTitle: ts && ts.title || '', days: weekLeft(today, wk), prev: '' };
  }
  function slotStatusFor(seg, now, ctx) {
    var mv = moveFor(seg, now, ctx);
    if (mv) return mv;
    var gu = guestsFor(seg, now, ctx) || mamaPastFor(seg, now, ctx) || takeoutPastFor(seg, now, ctx);
    if (gu) return gu;
    var m = MAMA_PLAN_RE.exec(seg), ev = !m && OUT_EVENT_RE.exec(seg), eo = !m && EAT_OUT_RE.exec(seg);
    var sk = !m && !ev && !eo && SKIP_PLAN_RE.exec(seg);
    if (sk && /^(?:(?:so|and|but|also)\s+)?(?:we're|we\s+are|i'm|i\s+am)\s+(?:cooking|making)\b/.test(seg)) sk = null; // "we're making tinola": a plan, not a skip
    if (sk) {
      var wk2 = planWhen(seg, now);
      if (!wk2) return null;
      var sslot = ctx.plan && ctx.plan[wk2.date] && ctx.plan[wk2.date][wk2.meal];
      if (sslot && sslot.status === 'made') return null;
      return { kind: 'plan', status: 'skipped', date: wk2.date, meal: wk2.meal, note: '', title: 'Not making it', recipeId: null, dish: '',
        days: weekLeft(wk2.today, wk2.wk), prev: sslot && sslot.title && ['skipped', 'mama', 'out'].indexOf(sslot.status) < 0 ? sslot.title : '' };
    }
    if (!m && !ev && !eo) return null;
    if (!m && OUT_PAST_RE.test(seg.replace(/\b(?:we|i)\s+had\s+(?:a|an)\s+(?:party|invite|invitation)\b/, ''))) return null; // "we ate out", "we were at a party"
    var w = planWhen(seg, now);
    if (!w) return null;
    var status = m ? 'mama' : 'out', allDay = !m && /\b(?:all\s+day|the\s+whole\s+day|all\s+of\s+(?:tomorrow|today))\b/.test(seg);
    var slot = ctx.plan && ctx.plan[w.date] && ctx.plan[w.date][w.meal];
    if (!allDay && slot && slot.status === 'made') return null; // already made: nothing to plan
    var note = '', m2;
    if (m) {
      note = planDish(seg.slice(m.index + m[0].length).replace(/\b(?:for\s+us|us|for\s+(?:all\s+of\s+us|everyone|the\s+family))\b/g, ' '));
      if (!note || note.length < 3 || /^(?:it|that|this|something|food|whatever|the\s+cooking|cooking|again)$/.test(note) || note.split(' ').length > 6) note = '';
    } else if (ev) note = ev[1].replace(/^(?:a|an|the)\s+/, '').replace(/^party$/, ''); // "a party" says nothing the status doesn't
    else if (TAKEOUT_RE.test(seg)) note = /\bpizza\b/.test(seg) ? 'Pizza (takeout)' : 'Takeout';
    else if ((m2 = /\b(?:at|to)\s+((?!a\b|the\b)[a-z]+'s)(?:\s+(?:house|place))?\b/.exec(seg))) note = m2[1]; // "dinner at mama's": her place
    else {
      var at = /\beat(?:ing)?\s+(?:out\s+)?at\s+([a-z0-9'& ]{2,30}?)(?=\s+(?:tomorrow|tonight|today|on|for|this|all|with)\b|[,.!?]|$)/.exec(seg);
      if (at && !/^(?:a\s+restaurant|home|the\s+house)$/.test(at[1])) note = at[1].replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }).replace(/'S\b/g, "'s");
    }
    note = note ? note.charAt(0).toUpperCase() + note.slice(1) : '';
    var label = status === 'mama' ? 'Mama cooks' : 'Out / party';
    return { kind: 'plan', status: status, allDay: allDay || undefined, date: w.date, meal: w.meal, note: note, title: label + (note ? ': ' + note : ''),
      recipeId: null, dish: note, days: weekLeft(w.today, w.wk),
      prev: !allDay && slot && slot.title && ['skipped', 'mama', 'out'].indexOf(slot.status) < 0 ? slot.title : '' };
  }
  function planFor(seg, now, ctx) {
    var v = PLAN_VERB_RE.exec(seg), w = v && planWhen(seg, now);
    if (!w) return null;
    var D = root.WLDates || (typeof require === 'function' ? require('../../lib/dates.js') : null);
    var Kc = K(), today = w.today, wk = w.wk, date = w.date, meal = w.meal;
    // the dish: what follows the verb, without the when-words (or before it: "adobo for dinner tomorrow, let's do that")
    var frozen = /\b(?:from|out of)\s+the\s+freezer\b|\bfrozen\b/.test(seg);
    var dish = planDish(seg.slice(v.index + v[0].length));
    // "we're having a party on Saturday", "we're going to mama's for dinner": not a dish: Out / party
    var evd = new RegExp('^(?:a|an|the|my|our)?\\s*(?:[a-z\']+\\s+){0,3}?' + EVENT_WORDS + '$').exec(dish), plc = /^(?:(?:at|to|over\s+at|over\s+to)\s+)?((?!a\b|the\b)[a-z]+'s)(?:\s+(?:house|place))?$/.exec(dish);
    if (evd || plc) {
      var slotE = ctx.plan && ctx.plan[date] && ctx.plan[date][meal];
      if (slotE && slotE.status === 'made') return null;
      var noteE = plc ? plc[1] : dish.replace(/^(?:a|an|the)\s+/, '').replace(/^party$/, '');
      noteE = noteE ? noteE.charAt(0).toUpperCase() + noteE.slice(1) : '';
      return { kind: 'plan', status: 'out', date: date, meal: meal, note: noteE, title: 'Out / party' + (noteE ? ': ' + noteE : ''), recipeId: null, dish: noteE,
        days: weekLeft(today, wk), prev: slotE && slotE.title && ['skipped', 'mama', 'out'].indexOf(slotE.status) < 0 ? slotE.title : '' };
    }
    if (!dish || dish.length < 3 || /^(?:it|that|this|something|food|whatever|leftovers?|out|shopping)$/.test(dish) || dish.split(' ').length > 6) return null;
    // 795: "the leftover adobo": a Leftovers meal of that cooked dish in the fridge (one made at a meal)
    var lo = /^(?:the\s+)?left ?overs?\s+(?:of\s+(?:the\s+|our\s+)?)?(.+)$/.exec(dish) || /^(.+?)\s+left ?overs?$/.exec(dish);
    if (lo) {
      var lw = lo[1].toLowerCase();
      var ck = (ctx.cooked || []).filter(function (c) {
        if (!c || !(c.servings > 0) || !/^\d{4}-\d\d-\d\d\|(?:lunch|dinner)$/.test(c.key) || c.key.split('|')[0] > date) return false;
        var ct = String(c.title || '').toLowerCase();
        return ct.indexOf(lw) >= 0 || lw.indexOf(ct) >= 0;
      })[0];
      var prevL = ctx.plan && ctx.plan[date] && ctx.plan[date][meal];
      if (ck && !(prevL && prevL.status === 'made')) {
        var daysL = [];
        for (var dl = today; dl <= wk[6]; dl = D.addDays(dl, 1)) daysL.push({ date: dl, label: dayLabel(dl, today) });
        return { kind: 'plan', date: date, meal: meal, title: 'Leftovers: ' + ck.title, recipeId: null, dish: dish, days: daysL,
          leftover: { key: ck.key, title: ck.title, servings: ck.servings },
          prev: prevL && prevL.title && prevL.status !== 'skipped' ? (prevL.status === 'leftovers' ? 'Leftovers: ' : '') + prevL.title : '' };
      }
    }
    var want = dish.toLowerCase(), rec = null, fz = null;
    (ctx.frozen || []).forEach(function (n) {
      var x = String(n || '').toLowerCase().replace(/\s+/g, ' ').trim();
      if (!fz && x && (x === want || x.indexOf(want) >= 0 || want.indexOf(x) >= 0)) fz = n;
    });
    if (!frozen || !fz) {
      // a dish's name ("adobo", "tinola"), not one ingredient ("chicken", "salmon": his own words)
      var generic = /^(?:chicken|beef|pork|fish|salmon|tuna|tofu|turkey|shrimp|rice|pasta|noodles|soup|stew|eggs?|veggies|vegetables|spinach|potatoes?|broccoli)$/.test(want);
      var pool = generic ? [] : (Kc.RECIPES || []).filter(function (r) { return r && r.title && (r.id === want.replace(/\s+/g, '-') || r.title.toLowerCase().indexOf(want) >= 0); });
      rec = pool.filter(function (r) { return r.meal === meal; })[0] || pool[0] || null;
    }
    var title = fz && (frozen || !rec) ? 'From the freezer: ' + fz : rec ? rec.title : dish.charAt(0).toUpperCase() + dish.slice(1);
    var prevSlot = ctx.plan && ctx.plan[date] && ctx.plan[date][meal];
    if (prevSlot && prevSlot.status === 'made') return null; // already made: nothing to plan
    var days = [];
    for (var d = today; d <= wk[6]; d = D.addDays(d, 1)) days.push({ date: d, label: dayLabel(d, today) });
    return { kind: 'plan', date: date, meal: meal, title: title, recipeId: fz && (frozen || !rec) ? null : rec ? rec.id : null, dish: dish, days: days,
      prev: prevSlot && prevSlot.title && prevSlot.status !== 'skipped' ? prevSlot.title : '' };
  }
  function dayLabel(date, today) {
    var D = root.WLDates || require('../../lib/dates.js');
    if (date === today) return 'Today';
    if (date === D.addDays(today, 1)) return 'Tomorrow';
    var p = date.split('-');
    return WEEKDAYS[new Date(+p[0], +p[1] - 1, +p[2]).getDay()].replace(/^./, function (c) { return c.toUpperCase(); });
  }

  function parse(text, ctx) {
    ctx = ctx || {};
    var now = ctx.now instanceof Date ? ctx.now : new Date();
    var people = Array.isArray(ctx.people) ? ctx.people : null;
    var weWho = [];
    if (!people || people.some(function (q) { return q && q.id === 'me' && q.eats !== false; })) weWho.push('me');
    if (!people || people.some(function (q) { return q && (q.kind === 'toddler' || q.kind === 'kid' || q.id === 'child') && q.eats !== false; })) weWho.push('child');
    if (!weWho.length) weWho.push('me');
    var c = { childName: String(ctx.childName || '').trim(), weWho: weWho };
    var said = clean(text);
    var t = stripWake(said).toLowerCase();
    var res = { text: said, actions: [], unplaced: [], ok: false };
    var lastHave = null, lastAte = null, carry = null, lastCooked = null; // 802: lastCooked takes a "... and there are 4 servings" after it // 771: the meal / day said once for the whole sentence
    // 797: "no dinner tomorrow, we are at a party": the reason is its own part; it goes with the meal and day before it
    var segs = segments(t).reduce(function (acc, sg) {
      var prev = acc[acc.length - 1];
      // 821: "we have guests tomorrow and we are making adobo": the dish part goes with the guests part
      if (prev && GUESTS_RE.test(prev) && !GUESTS_RE.test(sg) && /^(?:(?:and|so)\s+)?(?:we|i)\s+(?:are|am|will)\s+(?:(?:going\s+to|gonna)\s+)?(?:making|cooking|serving|having|make|cook|serve|have)\s/.test(sg)) { acc[acc.length - 1] = prev + ' and ' + sg; return acc; }
      if (prev && /^(?:no|skip(?:ping)?|not\s+making)\s+(?:breakfast|lunch|dinner|supper)\b/.test(prev) && PLAN_WHEN_RE.test(prev) && !PLAN_WHEN_RE.test(sg) &&
        (OUT_EVENT_RE.test(sg) || EAT_OUT_RE.test(sg))) acc[acc.length - 1] = prev + ', ' + sg;
      else acc.push(sg);
      return acc;
    }, []);
    segs.forEach(function (seg) {
      // 762: "...and she ate most of it", "but she barely touched it": how much she ate of what came just before
      var amt = childAte(seg), childSubj = CHILD_SUBJ_RE.test(seg) || (c.childName && seg.indexOf(c.childName.toLowerCase()) === 0);
      /* one eaten line (744) with its offers: today's planned meal (748), cooked food (746/752/756), how much she ate (762);
         false when it went to the chat. forced: the meal a two-meal sentence named for it (772) */
      function ateLine(foods, who, said, forced) {
          var act = { kind: 'ate', who: who, meal: mealFor(seg, now), date: dateFor(seg, now), foods: foods,
            text: foods.map(function (f) { return f.text; }).join(', ') };
          var ownDay = /\b(?:yesterday|last night|today|this morning|tonight)\b/.test(seg);
          var mealSaid = !!forced || !!namedMeal(seg) || !!(carry && carry.meal);
          if (forced) act.meal = forced;
          else if (carry && !namedMeal(seg) && carry.meal) act.meal = carry.meal;
          if (carry && !ownDay && carry.day) act.date = carry.date;
          carry = { meal: namedMeal(seg) || (carry && carry.meal) || null, day: ownDay || !!(carry && carry.day), date: ownDay ? act.date : carry ? carry.date : act.date };
          // 748: today's planned meal ("we had the tinola"): the card offers "Mark <meal> made" (ticked); the food log
          // line goes under that meal unless he named another
          var pl = act.date === K().iso(now) ? plannedFor(foods, ctx.planned, act.meal, said) : null;
          if (pl) { act.made = pl; act.markMade = true; if (!mealSaid) act.meal = pl.meal; }
          // 746: a dish that's in the fridge as cooked food: the card offers taking a serving of it (ticked, unless it's
          // also today's planned meal and he didn't say leftover: then he most likely made it fresh)
          var amtL = forced ? childAte(said) : amt; // a two-meal sentence: only the part that says it
          if (amtL && who.indexOf('child') >= 0) {
            act.ate = amtL;
            // "she ate a few bites of rice": the food is the rice
            act.foods = foods = foods.map(function (f) { return { text: f.text.replace(/^(?:a\s+(?:few\s+)?bites?|most|half|all|a\s+little(?:\s+bit)?|a\s+bit)\s+of\s+(?:the\s+|her\s+)?/i, ''), dip: f.dip, known: f.known }; });
            act.text = foods.map(function (f) { return f.text; }).join(', ');
            // "she ate everything" with nothing said before: which food isn't known: the chat, not a guess
            if (/^(?:everything|it|all of it|most of it|half of it|seconds|more|nothing|none of it)$/.test(act.text.trim())) { res.unplaced.push(seg); return false; }
          }
          // 797: "we ate out yesterday" / "we had dinner out": no food named (not a food called "out")
          // 808: "she had lunch at daycare", "I had lunch at work": what isn't known, but the meal happened: "<Meal> at <place>"
          var away = /^at\s+(daycare|day\s*care|school|preschool|work|the\s+office|church|camp|the\s+sitter's|(?:her|the)\s+(?:nanny|babysitter)'s)$/.exec(act.text.trim());
          if (away && act.meal) {
            if (!namedMeal(seg) && !forced && !(carry && carry.meal)) act.meal = now.getHours() < 10 ? 'breakfast' : 'lunch'; // daycare / school / work: lunch unless he said
            act.text = act.meal.charAt(0).toUpperCase() + act.meal.slice(1) + ' at ' + away[1].replace(/^day\s*care$/, 'daycare');
            act.foods = foods = [{ text: act.text, dip: false, known: false }];
          } else if (/^(?:out|outside|out\s+(?:at|with)\b.*|at\s+.+|nothing|none|anything|not\s+much|(?:some\s+)?(?:guests?|people|friends|visitors|company)(?:\s+over)?)$/.test(act.text.trim())) { res.unplaced.push(seg); return false; }
          lastAte = act;
          var ck = cookedFor(foods, ctx.cooked, said);
          // 756: just "leftovers": the one cooked dish in the fridge, or a choice of them (newest first)
          if (!ck && foods.length === 1 && /^(?:the\s+|some\s+|our\s+|a\s+few\s+)?left ?overs?$/i.test(foods[0].text) && Array.isArray(ctx.cooked)) {
            var lefts = ctx.cooked.filter(function (c) { return c && c.servings > 0 && typeof c.key === 'string'; })
              .sort(function (x, y) { return String(y.made || '') > String(x.made || '') ? 1 : -1; })
              .map(function (c) { return { key: c.key, title: String(c.title || ''), servings: c.servings, made: c.made }; });
            if (lefts.length) {
              ck = lefts[0];
              if (lefts.length > 1) act.cookedChoices = lefts.slice(0, 8);
              act.text = 'leftover ' + ck.title; act.foods = [{ text: act.text, dip: false, known: foods[0].known }];
            }
          }
          if (ck) {
            act.cooked = ck; act.takeCooked = !pl;
            // 752: "the last of the adobo", "finished the tinola", "the rest of it": all of it is gone
            if (/\b(?:the\s+last\s+of|the\s+rest\s+of|all\s+(?:of\s+)?the|finished(?:\s+off)?)\b/.test(seg) || ck.servings <= 1) act.cookedAll = true;
          }
          res.actions.push(act);
          return true;
      }
      if (amt && childSubj && lastAte) {
        var restFood = seg.replace(CHILD_SUBJ_RE, '').replace(ATE_WORDS.filter(function (w) { return w[0] === amt; })[0][1], ' ')
          .replace(/\b(?:only|just|ate|had|eaten|touched|it|her|hers|any|some|of|the|them|that|those|food|dinner|lunch|breakfast|snack|plate|bowl|really|not|much|then|at all)\b/g, ' ').replace(/[\s,.!]+/g, '');
        if (!restFood) {
          if (lastAte.who.indexOf('child') < 0) lastAte.who.push('child');
          lastAte.ate = amt;
          return;
        }
      }
      // 821: "we're having 4 guests for dinner tomorrow and making adobo": a Guests card and a Plan a meal card (the
      // day and meal said once go to both halves)
      var gsp = GUESTS_RE.test(seg) && GUEST_DISH_RE.exec(seg);
      if (gsp && GUESTS_RE.test(gsp[1]) && !GUESTS_RE.test(gsp[2])) {
        var gDay = /\b(?:tomorrow|tonight|today|this\s+(?:morning|evening)|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/, gMeal = /\b(?:breakfast|lunch|dinner|supper)\b/;
        var gHead = gsp[1], gTail = gsp[2];
        if (!gDay.test(gHead) && gDay.test(gTail)) gHead += ' ' + gDay.exec(gTail)[0];
        if (!gMeal.test(gHead) && gMeal.test(gTail)) gHead += ' for ' + gMeal.exec(gTail)[0];
        var ga = guestsFor(gHead, now, ctx);
        if (ga) {
          if (!gDay.test(gTail) && gDay.test(gHead)) gTail += ' ' + gDay.exec(gHead)[0];
          if (!gMeal.test(gTail)) gTail += ' for ' + ga.meal;
          if (!PLAN_WHEN_RE.test(gTail)) gTail += ' today';
          var gFun = /^(?:something|anything|food|fun|a\s+(?:good|great|nice|fun)\s+time|a\s+blast|a\s+(?:party|celebration|get-?together)|drinks|games|a\s+game\s+night)\b/.test(gsp[2]);
          var gp = gFun ? null : planFor("let's have " + gTail, now, ctx);
          res.actions.push(ga); lastHave = null; lastAte = null; lastCooked = null;
          if (gp && gp.date === ga.date && gp.meal === ga.meal && !gp.status) { ga.slotTitle = gp.title; res.actions.push(gp); }
          else if (!gFun && /\b(?:making|cooking|make|cook)\s+\S+$/.test(seg.slice(0, seg.length - gsp[2].length) + gsp[2].split(' ')[0])) res.unplaced.push(gsp[2]);
          return;
        }
      }
      // 769: a meal to plan ("make tinola tomorrow")
      // 815: "make tinola tomorrow and adobo on friday", "pancit for lunch tomorrow and sinigang for dinner": two meals
      var pv = PLAN_VERB_RE.exec(seg);
      if (pv && !MAMA_PLAN_RE.test(seg)) {
        var pHead = seg.slice(0, pv.index + pv[0].length), pParts = seg.slice(pv.index + pv[0].length).split(/\s*,?\s+and\s+(?:then\s+)?/);
        if (pParts.length === 2 && PLAN_WHEN_RE.test(pParts[0]) && PLAN_WHEN_RE.test(pParts[1])) {
          var dayW = /\b(?:tomorrow|tonight|today|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/, p2 = pParts[1];
          if (!dayW.test(p2) && dayW.test(pParts[0])) p2 += ' ' + dayW.exec(pParts[0])[0];
          var pa1 = planFor(pHead + pParts[0], now, ctx), pa2 = planFor("let's have " + p2, now, ctx);
          if (pa1 && pa2 && !(pa1.date === pa2.date && pa1.meal === pa2.meal)) { res.actions.push(pa1, pa2); lastHave = null; lastAte = null; lastCooked = null; return; }
        }
      }
      var pl = slotStatusFor(seg, now, ctx) || planFor(seg, now, ctx);
      if (pl) {
        res.actions.push(pl); lastHave = null; lastAte = null; lastCooked = null;
        // 812: "we ordered pizza tonight": the pizza in the food log too (who ate it: "we")
        if (pl.status === 'out' && pl.past && pl.food) {
          var tf = eatFoods(pl.food);
          if (tf.length) res.actions.push({ kind: 'ate', who: /^(?:and\s+|so\s+|then\s+)?i\b/.test(seg) ? ['me'] : c.weWho.slice(), meal: pl.meal, date: pl.date, foods: tf,
            text: tf.map(function (f) { return f.text; }).join(', ') });
        }
        return;
      }
      // 802: "I cooked tinola for dinner": cooked food (and today's planned meal made)
      var cmade = cookedMade(seg, now, ctx);
      if (cmade) { res.actions.push(cmade); lastHave = null; lastAte = null; lastCooked = cmade; return; }
      var o = OUT_RE.exec(seg), e = EAT_RE.exec(seg), h = HAVE_RE.exec(seg);
      // 787: into the freezer (cooked food from the fridge list, or a fridge item)
      var fzm = FREEZE_IN_RE.exec(seg) || FREEZE_RE.exec(seg);
      if (fzm && !(e && e.index < fzm.index)) {
        var frzPart = fzm[1].replace(/\b(?:for|so|because|since|before|until|to\s+(?:keep|save|have))\b.*$/, '').replace(/\s+(?:in(?:to)?\s+the\s+freezer|now|today|tonight)$/, '');
        var frzItems = splitList(frzPart).slice(0, MAX_ITEMS).map(function (p) {
          var n = null, q = p.trim(), m;
          if ((m = /^(?:the\s+)?(?:rest|remainder|last)\s+of\s+(?:the\s+|it|them)?/.exec(q))) q = q.slice(m[0].length);
          if ((m = /^(\d+|a|an|one|two|three|four|five|six)\s+(?:servings?|portions?|bowls?|containers?|tubs?|boxes?)\s+of\s+(?:the\s+)?/.exec(q))) {
            n = /^\d+$/.test(m[1]) ? +m[1] : { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }[m[1]]; q = q.slice(m[0].length);
          }
          q = q.replace(/^(?:the\s+|some\s+(?:of\s+the\s+)?|our\s+|all\s+(?:of\s+)?the\s+)?/, '').replace(/^left ?overs?\s+(?:of\s+(?:the\s+)?)?/, '').replace(/^leftover\s+/, '').trim();
          // "froze the rest", "put the leftovers in the freezer": the dish just eaten, or the only one in the fridge
          if (!q || /^(?:it|them|that|those|these|rest|left ?overs?)$/.test(q)) {
            var lc = lastAte && lastAte.cooked ? lastAte.cooked : null;
            var only = (ctx.cooked || []).filter(function (c) { return c && c.servings > 0; });
            if (!lc && only.length === 1) lc = only[0];
            return lc ? { name: lc.title, cooked: { key: lc.key, title: lc.title, servings: lc.servings, made: lc.made }, servings: n, rest: !!(lastAte && lastAte.cooked) } : null;
          }
          var ck = cookedFor([{ text: q }], ctx.cooked, 'the');
          if (ck) return { name: ck.title, cooked: ck, servings: n };
          var an = amountName(q);
          if (!an.name || /^(?:it|them|that|this|some|stuff|food|we|i|something|everything)$/.test(an.name)) return null;
          return { name: an.name.replace(/^frozen\s+/, ''), cooked: null, servings: null };
        }).filter(Boolean);
        if (!frzItems.length) { res.unplaced.push(seg); return; }
        res.actions.push({ kind: 'freeze', items: frzItems });
        lastHave = null; lastAte = null;
        return;
      }
      // 786: out of the freezer to thaw (not "we ate the chicken I thawed")
      var tw = THAW_OUT_RE.exec(seg) || THAW_RE.exec(seg) || THAWING_RE.exec(seg);
      if (tw && !(e && e.index < tw.index)) {
        var thawPart = tw[1].replace(/\b(?:for|in|to|overnight|tonight|today|tomorrow|this\s+morning|in\s+the\s+fridge|so\s+we|so\s+i)\b.*$/, '')
          .replace(/^(?:we|i)\s+(?:have|'ve|got)\s+/, '').replace(/\s+(?:out|thawing|defrosting)$/, '');
        var thawItems = splitList(thawPart).slice(0, MAX_ITEMS).map(function (p) {
          var an = amountName(p.replace(/^(?:frozen|some\s+of\s+the|some)\s+/, ''));
          if (!an.name || /^(?:it|them|that|this|some|stuff|food|we|i|something)$/.test(an.name)) return null;
          return { name: an.name.replace(/^frozen\s+/, ''), cat: guessCat(an.name) };
        }).filter(Boolean);
        if (!thawItems.length) { res.unplaced.push(seg); return; }
        res.actions.push({ kind: 'thaw', items: thawItems });
        lastHave = null; lastAte = null;
        return;
      }
      // 767: "we threw out the spinach", "the milk went bad"
      var tz = TOSS_RE.exec(seg), bz = BAD_RE.exec(seg);
      // "the spinach went bad so we threw it out": the thing is the one that went bad
      if (tz && bz && /^\s*(?:it|them|those|that|these)\b/.test(seg.slice(tz.index + tz[0].length))) tz = null;
      if (tz) bz = null;
      var hadTo = e && e[1] === 'had' && /^had\s+to\s+(?:throw|toss|bin|chuck|dump|get\s+rid)/.test(seg.slice(e.index));
      if ((tz || bz) && !(e && e.index < (tz || bz).index && !hadTo)) {
        var part = tz ? seg.slice(tz.index + tz[0].length) : seg.slice(0, bz.index);
        if (bz) part = part.replace(/^.*\b(?:and|but|so|also)\s+/, '');
        var goneItems = splitList(part.replace(/\b(?:because|cause|since|as)\b.*$/, '').replace(/\b(?:it|they|them)\s+(?:went|was|were)\b.*$/, '')).slice(0, MAX_ITEMS).map(function (p) {
          var an = amountName(p.replace(/\b(?:old|the rest of the|the last of the|all the|some of the)\s+/g, ''));
          if (!an.name || /^(?:it|them|that|this|some|everything|stuff|food|we|i)$/.test(an.name)) return null;
          return { name: an.name };
        }).filter(Boolean);
        if (!goneItems.length) { res.unplaced.push(seg); return; }
        res.actions.push({ kind: 'gone', items: goneItems });
        lastHave = null; lastAte = null;
        return;
      }
      // 747: ran out of something -> the fridge item set to Out, and it goes on the shopping list
      if (o && (!e || o.index < e.index)) {
        var outItems = splitList(seg.slice(o.index + o[0].length).replace(/\b(?:now|today|again|already|too)\b/g, '')).slice(0, MAX_ITEMS).map(function (p) {
          var an = amountName(p);
          if (!an.name || /^(?:it|them|that|this|some|any|everything|stuff|food)$/.test(an.name)) return null;
          return { name: an.name, cat: guessCat(an.name) };
        }).filter(Boolean);
        if (!outItems.length) { res.unplaced.push(seg); return; }
        var outAct = { kind: 'out', items: outItems };
        if (/\brunning\b|\blow\s+on\b|\b(?:almost|nearly|about)\s+out\b/.test(o[0])) outAct.low = true; // "running out of" / "low on": low, still to buy
        res.actions.push(outAct);
        lastHave = null;
        return;
      }
      // "we have had", "we had" -> eating; "we have" / "we got" -> fridge (whichever verb comes first wins)
      if (e && (!h || e.index <= h.index || /^have had|'ve had$/.test(e[1]))) {
        var subject = seg.slice(0, e.index).trim();
        // 772: two meals in one breath: "oatmeal for breakfast and rice for lunch", "oatmeal, then for lunch rice and adobo"
        var groups = mealGroups(seg.slice(e.index + e[0].length), namedMeal(subject));
        if (groups && groups.length > 1) {
          var whoG = whoFrom(subject, c);
          if (!whoG.length) { res.unplaced.push(seg); return; }
          groups.forEach(function (g) {
            var fg = eatFoods(g.text); if (!fg.length) return;
            ateLine(fg, whoG.slice(), g.text, g.meal || null);
          });
          lastHave = null;
          return;
        }
        var foods = eatFoods(seg.slice(e.index + e[0].length));
        if (!foods.length) { res.unplaced.push(seg); return; }
        var who = whoFrom(subject, c);
        if (!who.length) { res.unplaced.push(seg); return; } // someone else ate (Mama, a guest): not his food log
        ateLine(foods, who, seg.slice(e.index + e[0].length));
        lastHave = null;
        return;
      }
      if (h) {
        var after = seg.slice(h.index + h[0].length);
        var allSoon = false;
        // "..., they all need using up" in the same part
        var tail = /,?\s*(?:and\s+)?(?:they|these|those|both|it all|all of (?:it|them))\b.*$/i.exec(after);
        if (tail && SOON_RE.test(tail[0])) { allSoon = soonDays(tail[0]); after = after.slice(0, tail.index); }
        // 805: "..., we need to use them by friday", "and we should use it by tomorrow", ", use them soon"
        var useTail = /\s*,?\s*(?:(?:and|so|but)\s+)?(?:(?:we|i)\s+(?:really\s+)?(?:need|have|got)\s+to\s+|(?:we|i)\s+should\s+|need\s+to\s+|have\s+to\s+|let'?s\s+|gotta\s+)?use\s+(?:up\s+)?(?:it|them|those|these|both|all\s+of\s+(?:it|them))\b(.*)$/i.exec(after);
        if (useTail) { allSoon = soonDays(useTail[1] || '', now); after = after.slice(0, useTail.index); }
        // cooked food ("2 servings left", "leftover adobo") is the cooked-food list's, which the Cooking chat plans: ask
        if (/\b(?:servings?|portions?|leftovers?|left ?over)\b|\b(?:bowls?|plates?|containers?|tubs?)\s+(?:of\s+[a-z' ]{2,40}?\s+)?left\b/.test(after)) {
          // 759: "2 servings of adobo left", "leftover tinola, about 3 bowls": the cooked-food list, when the dish is known
          var ca = cookedHave(after, ctx);
          // "we had sinigang for dinner and there's 3 servings left": no dish named: the one just eaten
          // with a side ("adobo and rice"): the one food that isn't a staple
          var ateDish = lastAte && lastAte.foods.filter(function (f) { return !/^(?:(?:white|brown|garlic|fried|steamed|plain)\s+)?(?:rice|bread|toast|noodles|pasta|salad|veggies|vegetables|water|milk|juice|coffee|tea|soup)$/.test(String(f.text || '').trim()); });
          var justAte = !ca && lastAte && ateDish.length === 1 && !/[a-z]{3,}/.test(after.replace(/\b(?:\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|couple|few|about|around|maybe|some|more|still|servings?|portions?|bowls?|plates?|containers?|tubs?|of|it|left ?over|leftovers?|left|in|the|fridge)\b/g, ' '))
            ? ateDish[0].text.replace(/^(?:the|some|our|leftover)\s+/, '') : '';
          if (justAte) {
            ca = cookedHave(after + ' ' + justAte, ctx);
            if (!ca && !lastAte.cooked && /^(?:lunch|dinner)$/.test(lastAte.meal) && lastAte.date >= K().iso(new Date(now.getTime() - 864e5))) {
              var nj = cookedHave(after + ' ' + justAte, { cooked: [], made: [{ date: lastAte.date, meal: lastAte.meal, title: justAte.charAt(0).toUpperCase() + justAte.slice(1) }] });
              if (nj) ca = nj;
            }
          }
          if (!ca && lastCooked && lastCooked.servings == null) {
            var lcn = /\b(\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|a couple of|a couple|a few)\s+(?:more\s+)?(?:servings?|portions?|bowls?|plates?|containers?|tubs?)\b/.exec(after);
            if (lcn) { lastCooked.servings = Math.max(0, Math.min(20, Math.round(numOf(lcn[1])))); lastCooked = null; return; }
          }
          if (ca) { res.actions.push(ca); lastHave = null; lastAte = null; return; }
          res.unplaced.push(justAte ? seg + ' (the ' + justAte + ')' : seg); return;
        }
        var items = splitList(after).slice(0, MAX_ITEMS).map(function (p) {
          var soon = SOON_RE.test(p) ? soonDays(p + ' ' + seg) : /\b(?:over-?ripe|really\s+ripe|very\s+ripe|that\s+(?:are|is)\s+ripe|ripe)\b/.test(p) ? 2 : null; // 801: ripe: use soon
          var an = amountName(stripSoon(p));
          if (!an.name || /^(?:it|them|that|this|some|any)$/.test(an.name)) return null;
          if (/^(?:(?:extra|more|some)\s+)?(?:guests?|people|friends?|visitors?|company|kids|time|plans?|a\s+party|work|school|daycare|no\s+idea)$/.test(an.name)) return null; // 807: "we have guests" isn't a fridge item
          if (soon == null && allSoon !== false) soon = allSoon;
          // 766: "chicken in the freezer", "frozen peas", "...in the freezer" said once for the list: the Frozen shelf
          var frozen = /\bfrozen\b|\bin\s+the\s+freezer\b/.test(p) ||
            (/\bin\s+the\s+freezer\b/.test(after.slice(after.lastIndexOf(p))) && /^(?:meat|produce)$/.test(guessCat(an.name)));
          return { name: an.name.replace(/^frozen\s+/, ''), qty: an.qty, unit: an.unit, cat: frozen ? 'frozen' : /^(?:can|tin|jar)$/.test(an.unit) ? 'pantry' : guessCat(an.name), soon: frozen ? null : soon };
        }).filter(Boolean);
        if (!items.length) { res.unplaced.push(seg); return; }
        lastAte = null;
        lastHave = { kind: 'have', items: items };
        if (/^(?:bought|picked up|grabbed|stocked up on)$/.test(h[1])) lastHave.bought = true; // 757: may tick the shopping list
        res.actions.push(lastHave);
        return;
      }
      // "they need using up soon" after a fridge part: all of that part's items
      if (lastHave && SUBJ_ALL_RE.test(seg) && SOON_RE.test(seg)) {
        var sd = soonDays(seg);
        lastHave.items.forEach(function (it) { if (it.soon == null) it.soon = sd; });
        return;
      }
      // 801: "we need to use the chicken by friday", "use the spinach soon", "the yogurt expires tomorrow": use soon
      var ub = USE_BY_RE.exec(seg) || EXPIRES_RE.exec(seg) || USE_UP_RE.exec(seg);
      // 805: "we have chicken thighs" then "we need to use them by friday": that part's items
      if (ub && lastHave && /^(?:up\s+)?(?:it|them|those|these|both|all\s+of\s+(?:it|them))(?:\s+up)?$/.test(ub[1].trim())) {
        var ubd = soonDays(ub[2], now);
        lastHave.items.forEach(function (it) { if (it.cat !== 'frozen') it.soon = ubd; });
        return;
      }
      if (ub) {
        var ubItems = splitList(ub[1].replace(/^(?:the|our|my|some|all\s+(?:of\s+)?the)\s+/, '').replace(/\s+up$/, '')).slice(0, MAX_ITEMS).map(function (p) {
          var an = amountName(p.replace(/^(?:the|our|my)\s+/, ''));
          if (!an.name || /^(?:it|them|that|this|they|we|i|some|everything|stuff|food|up|what\s+we\s+have)$/.test(an.name)) return null;
          return { name: an.name, qty: an.qty, unit: an.unit, cat: guessCat(an.name), soon: soonDays(ub[2], now) };
        }).filter(Boolean);
        if (ubItems.length) { lastHave = { kind: 'have', soonOnly: true, items: ubItems }; res.actions.push(lastHave); return; }
      }
      // 768: "the bananas are going bad", "the spinach is about to go off": use those soon (no have-verb needed)
      if (SOON_RE.test(seg) && !SUBJ_ALL_RE.test(seg)) {
        var subj = stripSoon(seg).replace(/\s+(?:is|are|'s|'re|was|were)\s*$/i, '').replace(/^(?:and|but|so|also)\s+/, '');
        var soonItems = splitList(subj).slice(0, MAX_ITEMS).map(function (p) {
          var an = amountName(p);
          if (!an.name || /^(?:it|them|that|this|they|we|i|some|everything|stuff|food)$/.test(an.name) || /^(?:we|i|you|let's|need|have|should|gotta)\b/.test(an.name)) return null; // 805: "we need to (use them up)"
          return { name: an.name, qty: an.qty, unit: an.unit, cat: guessCat(an.name), soon: soonDays(seg) };
        }).filter(Boolean);
        if (soonItems.length) { lastHave = { kind: 'have', soonOnly: true, items: soonItems }; res.actions.push(lastHave); return; }
      }
      res.unplaced.push(seg);
    });
    res.ok = res.actions.length > 0;
    return res;
  }

  /* Writes the parsed actions (as edited on the confirm card) into wl.cook.v1. Returns what undo() needs. */
  function apply(state, res, now) {
    var Kc = K(); now = now || new Date();
    var done = { logs: [], pantry: [], cooked: [], made: [], bought: [], removed: [], at: now.toISOString() };
    (res && res.actions || []).forEach(function (a) {
      if (a.kind === 'ate') {
        var txt = String(a.text || '').trim(); if (!txt) return;
        var n0 = done.logs.length;
        var slot = a.made && a.markMade && state.plan && state.plan.days && state.plan.days[a.date] && state.plan.days[a.date][a.made.meal];
        if (slot && slot.status !== 'planned') slot = null;
        var rid = slot && slot.recipeId && a.meal === a.made.meal ? slot.recipeId : undefined; // so Today's "Log it" sees it logged
        (a.who || []).forEach(function (w) {
          var rec = w === 'child'
            ? Kc.logChild(state, { date: a.date, meal: a.meal, offered: txt, ate: a.ate || 'Most of it', note: '' }, now)
            : Kc.logMe(state, { date: a.date, meal: a.meal, text: txt, portion: a.portion || 'Regular', tags: [], recipeId: rid }, now);
          if (rec) done.logs.push(rec.id);
        });
        // 746: one serving of the cooked dish comes out of the fridge (only when something was logged)
        if (a.cooked && a.takeCooked && done.logs.length > n0) {
          var P = Pl(), c = P && (P.get(state).cooked || []).filter(function (x) { return x && x.key === a.cooked.key; })[0];
          if (c && c.servings > 0) {
            var cb = { key: c.key, before: c.servings };
            if (a.cookedAll && P.goneCooked) {
              // all of it: like the fridge list's "All gone" (Leftovers meals still ahead go back to what was planned)
              cb.days = JSON.parse(JSON.stringify(state.plan && state.plan.days || {}));
              var g = P.goneCooked(state, c.key, now); cb.back = g && g.back || [];
            } else P.eatCooked(state, c.key, 1);
            done.cooked.push(cb);
          }
        }
        // 748: Made it, as Today's button does: the slot is made and the recipe comes out of the fridge
        if (slot && done.logs.length > n0) {
          var slotBefore = JSON.parse(JSON.stringify(slot)), pBefore = {};
          (state.pantry || []).forEach(function (x) { if (x && x.id) pBefore[x.id] = JSON.stringify(x); });
          Kc.markSlot(state, a.date, a.made.meal, 'made', undefined, now);
          var ded = slotBefore.recipeId && !slotBefore.leftover && Kc.deductRecipe ? Kc.deductRecipe(state, slotBefore.recipeId, now) : { updated: [] };
          var changedItems = (state.pantry || []).filter(function (x) { return x && x.id && pBefore[x.id] && pBefore[x.id] !== JSON.stringify(x); })
            .map(function (x) { return JSON.parse(pBefore[x.id]); });
          done.made.push({ date: a.date, meal: a.made.meal, slot: slotBefore, pantry: changedItems, updated: ded.updated });
        }
      } else if (a.kind === 'plan') {
        // 769: the planner slot: a recipe by swapSlot, else the dish as he said it (or "From the freezer: <dish>")
        var ptitle = String(a.title || '').replace(/\s+/g, ' ').trim().slice(0, 120);
        if (!ptitle || !/^\d{4}-\d\d-\d\d$/.test(a.date) || ['breakfast', 'lunch', 'dinner'].indexOf(a.meal) < 0) return;
        Kc.ensureWeekPlan(state, now);
        var pday = state.plan.days[a.date] = state.plan.days[a.date] || {}, pcur = pday[a.meal];
        if (pcur && pcur.status === 'made' && !(a.allDay && a.status === 'out')) return;
        var pbefore = pcur ? JSON.parse(JSON.stringify(pcur)) : null;
        if (a.status === 'move' && a.from) {
          // 813: the two meals trade places (only planned / own meals; a made, Mama, out or leftovers meal stays)
          var fd = state.plan.days[a.from.date] = state.plan.days[a.from.date] || {}, fsl = fd[a.from.meal], tsl = pday[a.meal];
          var mov = function (x) { return !x || ((x.status === 'planned' || x.status === 'custom') && !x.leftover); };
          if (!fsl || !mov(fsl) || !mov(tsl) || (a.from.date === a.date && a.from.meal === a.meal)) return;
          var fBefore = JSON.parse(JSON.stringify(fsl)), tBefore = tsl ? JSON.parse(JSON.stringify(tsl)) : null;
          pday[a.meal] = Object.assign(JSON.parse(JSON.stringify(fsl)), { marked: true });
          if (tBefore) fd[a.from.meal] = Object.assign(JSON.parse(JSON.stringify(tBefore)), { marked: true });
          else delete fd[a.from.meal];
          done.plans = (done.plans || []).concat([{ date: a.from.date, meal: a.from.meal, before: fBefore }, { date: a.date, meal: a.meal, before: tBefore }]);
          return;
        }
        if (a.status === 'guests') {
          // 807: that meal's guests (the shopping list scales); undo puts the old number back
          var Pg = Pl(), gn = Math.max(0, Math.min(30, Math.round(+a.guests) || 0));
          if (!Pg || !gn) return;
          // 814: cook that meal after all (it was Mama's / out / not made): back to the plan, the day's "out all day" off
          var gslot = pday[a.meal];
          if (a.cookIt && gslot && /^(?:skipped|out|mama)$/.test(gslot.status)) {
            var gdo = Pg.get(state).days[a.date], gDayBefore = gdo ? JSON.parse(JSON.stringify(gdo)) : null;
            if (Kc.markSlot(state, a.date, a.meal, 'planned', '', now)) {
              done.plans = (done.plans || []).concat([{ date: a.date, meal: a.meal, before: pbefore }]);
              if (gdo && gdo.out) { delete gdo.out; delete gdo.note; }
              var gdn = Pg.get(state).days[a.date];
              if (JSON.stringify(gdn || null) !== JSON.stringify(gDayBefore)) done.planDays = (done.planDays || []).concat([{ date: a.date, before: gDayBefore }]);
            }
          }
          var gkey = a.date + '|' + a.meal, gbefore = Pg.get(state).guests[gkey] || 0;
          Pg.setGuests(state, a.date, a.meal, gn);
          done.guests = (done.guests || []).concat([{ date: a.date, meal: a.meal, before: gbefore }]);
          return;
        }
        if (a.status === 'mama' || a.status === 'out' || a.status === 'skipped') {
          // 796/797/804: Mama cooks / Out or a party (markSlot gives back a serving a Leftovers meal took); the dish or place is the note
          var snote = String(a.note || '').trim().slice(0, 120), Ps = Pl(), pdo = Ps && Ps.get(state).days[a.date];
          var dayBefore = pdo ? JSON.parse(JSON.stringify(pdo)) : null, entries = [];
          if (a.allDay && a.status === 'out' && Ps) {
            var bs = {};
            ['breakfast', 'lunch', 'dinner'].forEach(function (ml) { bs[ml] = pday[ml] ? JSON.parse(JSON.stringify(pday[ml])) : null; });
            Ps.markDayOut(state, a.date, true, snote, now);
            ['breakfast', 'lunch', 'dinner'].forEach(function (ml) {
              if (JSON.stringify(pday[ml] || null) !== JSON.stringify(bs[ml])) entries.push({ date: a.date, meal: ml, before: bs[ml] });
            });
          } else {
            if (!Kc.markSlot(state, a.date, a.meal, a.status, snote, now)) return;
            entries.push({ date: a.date, meal: a.meal, before: pbefore });
            // a day marked out all day isn't any more once a meal is Mama's (as on the Week page)
            if (a.status !== 'out' && pdo && pdo.out) { delete pdo.out; delete pdo.note; }
          }
          var pdn = Ps && Ps.get(state).days[a.date];
          if (JSON.stringify(pdn || null) !== JSON.stringify(dayBefore)) done.planDays = (done.planDays || []).concat([{ date: a.date, before: dayBefore }]);
          done.plans = (done.plans || []).concat(entries);
          return;
        }
        if (pcur && pcur.status === 'leftovers') Kc.markSlot(state, a.date, a.meal, 'planned', '', now); // gives back a serving it took
        var Pp = Pl(), lc = a.leftover && Pp ? Pp.get(state).cooked.filter(function (x) { return x.key === a.leftover.key && x.servings > 0; })[0] : null;
        if (lc && a.leftover.key.split('|')[0] <= a.date) {
          // 795: a Leftovers meal of that dish: it takes a serving from the fridge (as the Week page's Leftovers does)
          var lk = lc.key.split('|'), srcSlot = state.plan.days[lk[0]] && state.plan.days[lk[0]][lk[1]], base = pday[a.meal] || { recipeId: null, title: '' };
          pday[a.meal] = { recipeId: srcSlot && srcSlot.recipeId || null, title: lc.title, status: 'leftovers', note: '', marked: true, from: lc.key,
            was: { recipeId: base.recipeId || null, title: base.title || '' } };
          if (base.leftover === true) pday[a.meal].was.leftover = true;
          Pp.takeCookedForSlot(state, pday[a.meal]);
        } else if (a.recipeId && Kc.recipeById(state, a.recipeId) && Kc.swapSlot(state, a.date, a.meal, a.recipeId, now)) { /* swapped */ }
        else pday[a.meal] = { recipeId: null, title: ptitle, status: 'planned', note: '', marked: true };
        done.plans = (done.plans || []).concat([{ date: a.date, meal: a.meal, before: pbefore }]);
      } else if (a.kind === 'cooked') {
        var Pc = Pl(); if (!Pc) return;
        // 802: today's planned meal made, as Today's Made it does (the recipe comes out of the fridge)
        var mslot = a.made && a.markMade && state.plan && state.plan.days && state.plan.days[a.date] && state.plan.days[a.date][a.made.meal];
        if (mslot && mslot.status !== 'made') {
          var mBefore = JSON.parse(JSON.stringify(mslot)), mpBefore = {};
          (state.pantry || []).forEach(function (x) { if (x && x.id) mpBefore[x.id] = JSON.stringify(x); });
          Kc.markSlot(state, a.date, a.made.meal, 'made', undefined, now);
          var mded = mBefore.recipeId && !mBefore.leftover && Kc.deductRecipe ? Kc.deductRecipe(state, mBefore.recipeId, now) : { updated: [] };
          var mchanged = (state.pantry || []).filter(function (x) { return x && x.id && mpBefore[x.id] && mpBefore[x.id] !== JSON.stringify(x); })
            .map(function (x) { return JSON.parse(mpBefore[x.id]); });
          done.made.push({ date: a.date, meal: a.made.meal, slot: mBefore, pantry: mchanged, updated: mded.updated });
        }
        if (a.servings == null && !a.isNew) return; // nothing said about what's left
        var n = Math.max(0, Math.min(20, Math.round(+a.servings) || 0));
        var c0 = (Pc.get(state).cooked || []).filter(function (x) { return x && x.key === a.key; })[0];
        if (c0) { done.cooked.push({ key: c0.key, before: c0.servings }); c0.servings = n; }
        else if (a.isNew && n > 0) { Pc.setCooked(state, a.date, a.meal, a.title, n, now); done.cookedNew = (done.cookedNew || []).concat([a.key]); }
      } else if (a.kind === 'gone') {
        (a.items || []).forEach(function (it) {
          var name = String(it && it.name || '').trim(); if (!name) return;
          var list = state.pantry || [];
          var i = list.findIndex(function (x) { return x && normName(x.name) === normName(name); });
          if (i < 0) i = list.findIndex(function (x) { return x && Kc.sameFood && Kc.sameFood(x.name, name); });
          if (i >= 0) { done.removed.push({ item: list[i], index: i }); list.splice(i, 1); return; }
          // a cooked dish that went bad: all of it off the cooked-food list
          var P = Pl(), ck = P && P.cookedList ? cookedFor([{ text: name }], P.cookedList(state, now), 'the') : null;
          if (ck && P.goneCooked) {
            var cb = { key: ck.key, before: ck.servings, days: JSON.parse(JSON.stringify(state.plan && state.plan.days || {})) };
            P.goneCooked(state, ck.key, now); done.cooked.push(cb);
          }
        });
      } else if (a.kind === 'freeze') {
        // 787: cooked food -> CookPlan.freezeCooked (a Frozen shelf "<dish> (cooked)"); anything else onto the Frozen shelf
        (a.items || []).forEach(function (it) {
          var name = String(it && it.name || '').trim().slice(0, 80); if (!name) return;
          var P = Pl(), list = state.pantry || [];
          if (it.cooked && P && P.freezeCooked) {
            var c0 = (P.get(state).cooked || []).filter(function (x) { return x && x.key === it.cooked.key; })[0];
            if (!c0 || !(c0.servings > 0)) return;
            var fname = normName((String(c0.title || 'Cooked food').trim() + ' (cooked)').slice(0, 80));
            var prev = list.filter(function (x) { return x && normName(x.name) === fname; })[0];
            var cb = { key: c0.key, before: c0.servings, days: JSON.parse(JSON.stringify(state.plan && state.plan.days || {})) };
            var pb = prev ? JSON.parse(JSON.stringify(prev)) : null;
            var f = P.freezeCooked(state, c0.key, it.servings, now);
            if (!f) return;
            done.cooked.push(cb);
            done.pantry.push({ id: f.item.id, before: pb && pb.id === f.item.id ? pb : null });
            return;
          }
          var old = list.filter(function (x) { return x && x.cat !== 'frozen' && normName(x.name) === normName(name); })[0] ||
            list.filter(function (x) { return x && x.cat !== 'frozen' && Kc.sameFood && Kc.sameFood(x.name, name); })[0];
          if (old) {
            done.pantry.push({ id: old.id, before: JSON.parse(JSON.stringify(old)) });
            old.cat = 'frozen'; old.frozenOn = Kc.iso(now); old.expires = Kc.iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 90));
            if (old.status === 'out') old.status = 'plenty';
            delete old.thawed; old.updated = now.toISOString();
            return;
          }
          var had = list.filter(function (x) { return x && x.cat === 'frozen' && normName(x.name) === normName(name); })[0];
          var hb = had ? JSON.parse(JSON.stringify(had)) : null;
          var rec = Kc.addPantryItem(state, { name: name, cat: 'frozen', expiresInDays: 90 }, now);
          if (rec) done.pantry.push({ id: rec.id, before: hb });
        });
      } else if (a.kind === 'thaw') {
        // 786: the frozen item goes to its fridge shelf with a 2-day eat-by (770); one not on the Frozen shelf is added
        // (or its date moves closer) as thawing
        (a.items || []).forEach(function (it) {
          var name = String(it && it.name || '').trim().slice(0, 80); if (!name) return;
          var cat = guessCat(name), list = state.pantry || [];
          var pick = function (f) { return list.filter(function (x) { return x && f(x) && normName(x.name) === normName(name); })[0] ||
            list.filter(function (x) { return x && f(x) && Kc.sameFood && Kc.sameFood(x.name, name); })[0]; };
          var fz = pick(function (x) { return x.cat === 'frozen' && x.status !== 'out'; });
          // 788: "took the adobo out of the freezer": a frozen "Pork adobo (cooked)" back on the cooked-food list
          var P8 = Pl();
          if (!fz && P8 && P8.isCookedFrozen) {
            var fc = list.filter(function (x) { return P8.isCookedFrozen(x) && x.status !== 'out'; });
            var hit = cookedFor([{ text: name }], fc.map(function (x) { return { key: x.id, title: x.name.replace(/ \(cooked\)$/, ''), servings: 1, made: x.frozenOn || '' }; }), 'the');
            if (hit) fz = fc.filter(function (x) { return x.id === hit.key; })[0];
          }
          if (fz && P8 && P8.isCookedFrozen && P8.isCookedFrozen(fz)) {
            var tc = P8.thawCooked(state, fz.id, now);
            if (tc) { done.removed.push({ item: tc.item, index: tc.index }); done.cookedNew = (done.cookedNew || []).concat([tc.key]); }
            return;
          }
          if (fz) {
            var b0 = JSON.parse(JSON.stringify(fz));
            if (Kc.thawPantryItem(state, fz.id, cat === 'frozen' ? 'produce' : cat, now)) done.pantry.push({ id: fz.id, before: b0 });
            return;
          }
          var old = pick(function (x) { return x.cat !== 'frozen'; });
          var before = old ? JSON.parse(JSON.stringify(old)) : null, by = Kc.iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2));
          var rec = old || Kc.addPantryItem(state, { name: name, cat: cat === 'frozen' ? 'produce' : cat, expiresInDays: 2 }, now);
          if (!rec) return;
          if (old) { if (!rec.expires || rec.expires > by) rec.expires = by; if (rec.status === 'out') rec.status = 'plenty'; rec.updated = now.toISOString(); }
          done.pantry.push({ id: rec.id, before: before });
        });
      } else if (a.kind === 'out') {
        (a.items || []).forEach(function (it) {
          var name = String(it && it.name || '').trim().slice(0, 80); if (!name) return;
          var old = (state.pantry || []).filter(function (x) { return x && normName(x.name) === normName(name); })[0] ||
            (state.pantry || []).filter(function (x) { return x && Kc.sameFood && Kc.sameFood(x.name, name); })[0];
          var before = old ? JSON.parse(JSON.stringify(old)) : null;
          var rec = old || Kc.addPantryItem(state, { name: name, cat: it.cat, status: a.low ? 'low' : 'out', expires: null }, now);
          if (!rec) return;
          if (a.low) { if (rec.status !== 'out') rec.status = 'low'; } else { rec.status = 'out'; if (rec.qty != null) rec.qty = 0; rec.expires = null; }
          rec.rebuy = true; rec.updated = now.toISOString();
          done.pantry.push({ id: rec.id, before: before });
        });
      } else if (a.kind === 'have') {
        // 757: "we bought milk": a line on this week's shopping list is ticked bought (as on the list, so it unticks)
        var shop = a.bought && Kc.shoppingList && Kc.toggleBought ? Kc.shoppingList(state, now).filter(function (x) { return !x.bought; }) : [];
        (a.items || []).forEach(function (it) {
          if (!it || !String(it.name || '').trim()) return;
          var line = shop.filter(function (x) { return Kc.sameFood(x.name, it.name); })[0];
          if (line && it.soon == null) {
            // what he said he bought ("2 bags of spinach") goes in the fridge, not the list's recipe amount
            var b = { name: line.name, names: line.names, qty: it.qty != null ? it.qty : line.qty, unit: it.qty != null ? it.unit : line.unit, cat: line.cat, shelfDays: line.shelfDays };
            Kc.toggleBought(state, b, now);
            shop.splice(shop.indexOf(line), 1);
            done.bought.push(b);
            return;
          }
          var old = (state.pantry || []).filter(function (x) { return x && normName(x.name) === normName(it.name); })[0];
          if (!old && a.soonOnly) old = (state.pantry || []).filter(function (x) { return x && Kc.sameFood && Kc.sameFood(x.name, it.name); })[0];
          var before = old ? JSON.parse(JSON.stringify(old)) : null;
          // 768: only "use soon" said: an item already in the fridge keeps its amount and status, just the date moves
          if (old && a.soonOnly && it.soon != null) {
            var by = Kc.iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + it.soon));
            if (!old.expires || old.expires > by) old.expires = by; // never later than it already was
            old.updated = now.toISOString();
            done.pantry.push({ id: old.id, before: before });
            return;
          }
          var rec = Kc.addPantryItem(state, {
            name: it.name, qty: it.qty, unit: it.unit, cat: it.cat, status: 'plenty',
            expiresInDays: it.soon != null ? it.soon : it.cat === 'frozen' ? 90 : undefined // 766: the freezer keeps
          }, now);
          if (rec) done.pantry.push({ id: rec.id, before: before });
        });
      }
    });
    return done;
  }

  // the same name test addPantryItem uses to update an item instead of adding a second one
  function normName(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim(); }

  function undo(state, done) {
    if (!done || !state) return false;
    var Kc = K(), changed = false, P0 = Pl();
    // 757: untick what it ticked on the shopping list (that also takes back what the tick put in the fridge)
    (done.bought || []).slice().reverse().forEach(function (b) { if (Kc.toggleBought(state, b, new Date(done.at)) === false) changed = true; });
    // 769: planned meals go back to what they were (a leftovers meal takes its serving again)
    (done.plans || []).slice().reverse().forEach(function (pp) {
      var day = state.plan && state.plan.days && state.plan.days[pp.date];
      if (!day) return;
      if (day[pp.meal] && day[pp.meal].cookedTaken && P0 && P0.releaseCookedForSlot) P0.releaseCookedForSlot(state, day[pp.meal]); // 795
      if (!pp.before) delete day[pp.meal];
      else {
        var b = JSON.parse(JSON.stringify(pp.before)), took = b.cookedTaken; delete b.cookedTaken;
        day[pp.meal] = b;
        if (took && P0 && P0.takeCookedForSlot) P0.takeCookedForSlot(state, b);
      }
      changed = true;
    });
    // 807: guests back to what they were
    (done.guests || []).slice().reverse().forEach(function (g) { if (P0) { P0.setGuests(state, g.date, g.meal, g.before); changed = true; } });
    // 797: the planner's day as it was (out all day and its note)
    (done.planDays || []).slice().reverse().forEach(function (pd) {
      if (!P0) return;
      var days = P0.get(state).days;
      if (pd.before) days[pd.date] = JSON.parse(JSON.stringify(pd.before)); else delete days[pd.date];
      changed = true;
    });
    (done.made || []).slice().reverse().forEach(function (m) {
      var day = state.plan && state.plan.days && state.plan.days[m.date];
      // 791: a "From the freezer" meal: the dish goes back on the Frozen shelf / thawing list
      if (day && day[m.meal] && day[m.meal].thawed && P0 && P0.unmadeFromFreezer) P0.unmadeFromFreezer(state, m.date, m.meal, new Date(done.at));
      if (day) { day[m.meal] = m.slot; changed = true; }
      (m.pantry || []).forEach(function (old) {
        var i = (state.pantry || []).findIndex(function (x) { return x && x.id === old.id; });
        if (i >= 0) state.pantry[i] = old;
      });
      // what he said was left of it goes too (as Back to plan does)
      if (P0 && P0.dropCooked) P0.dropCooked(state, m.date + '|' + m.meal);
    });
    (done.logs || []).forEach(function (id) { if (Kc.removeLog(state, id)) changed = true; });
    // 767: what was thrown out goes back where it was
    (done.removed || []).slice().reverse().forEach(function (r) {
      if (!state.pantry) state.pantry = [];
      if (state.pantry.some(function (x) { return x && x.id === r.item.id; })) return;
      state.pantry.splice(Math.min(r.index, state.pantry.length), 0, r.item); changed = true;
    });
    (done.pantry || []).slice().reverse().forEach(function (p) {
      var i = (state.pantry || []).findIndex(function (x) { return x && x.id === p.id; });
      if (i < 0) return;
      if (p.before) state.pantry[i] = p.before; else state.pantry.splice(i, 1);
      changed = true;
    });
    var P = Pl();
    (done.cookedNew || []).forEach(function (k) { if (P && P.dropCooked(state, k)) changed = true; });
    // 787: newest change first, so two changes to one dish (a serving eaten, then the rest frozen) end where it started
    (done.cooked || []).slice().reverse().forEach(function (x) {
      var c = P && (P.get(state).cooked || []).filter(function (y) { return y && y.key === x.key; })[0];
      if (c && c.servings !== x.before) { c.servings = x.before; changed = true; }
      if (x.days && state.plan) { state.plan.days = x.days; changed = true; }
    });
    return changed;
  }

  /* Plain lines for the confirm card and the toast: "Food log (you and {child}, snack): half a pear, 2 tbsp yogurt" */
  function describe(res, names) {
    names = names || {};
    var me = names.me || 'you', child = names.child || '{child}';
    var lines = [];
    (res && res.actions || []).forEach(function (a) {
      if (a.kind === 'ate') {
        var who = a.who.map(function (w) { return w === 'child' ? child : me; }).join(' and ');
        lines.push('Food log (' + who + ', ' + a.meal + '): ' + a.text);
        if (a.made && a.markMade) lines.push('Today’s ' + a.made.meal + ': ' + a.made.title + ' marked made');
        if (a.cooked && a.takeCooked) lines.push(a.cookedAll ? 'Cooked food: ' + a.cooked.title + ' all eaten, off the fridge list' : 'Cooked food: 1 serving of ' + a.cooked.title + ' taken from the fridge');
      } else if (a.kind === 'plan' && a.status === 'move') {
        var lab = function (d) { var x = (a.days || []).filter(function (y) { return y.date === d; })[0]; return x ? x.label : d; };
        lines.push(lab(a.date) + '’s ' + a.meal + ': ' + a.from.title);
        lines.push(lab(a.from.date) + '’s ' + a.from.meal + ': ' + (a.toTitle || 'open'));
      } else if (a.kind === 'plan' && a.status === 'guests') {
        var dlg = (a.days || []).filter(function (x) { return x.date === a.date; })[0];
        lines.push((dlg ? dlg.label : a.date) + '’s ' + a.meal + ': ' + (a.guests == null ? 'guests (how many?)' : '+' + a.guests + ' guest' + (a.guests === 1 ? '' : 's')) +
          (a.note ? ' (' + a.note + ')' : '') + (a.blocked && a.cookIt ? ', cooking it instead of ' + (a.blocked === 'mama' ? 'Mama' : a.blocked === 'out' ? 'eating out' : 'skipping it') : '') +
          (a.slotTitle ? ', ' + a.slotTitle + ' for more' : ''));
      } else if (a.kind === 'plan' && a.status === 'skipped') {
        var dls = (a.days || []).filter(function (x) { return x.date === a.date; })[0];
        lines.push((dls ? dls.label : a.date) + '’s ' + a.meal + ': not making it' + (a.prev ? ' (was ' + a.prev + ')' : ''));
      } else if (a.kind === 'plan' && (a.status === 'mama' || a.status === 'out')) {
        var dlm = (a.days || []).filter(function (x) { return x.date === a.date; })[0], dlab = dlm ? dlm.label : a.date;
        lines.push((a.allDay ? dlab + ': out all day' : dlab + '’s ' + a.meal + ': ' + (a.status === 'mama' ? 'Mama cooks' : 'out / party')) +
          (a.note ? ' (' + a.note + ')' : '') + (a.prev ? ', instead of ' + a.prev : ''));
        if (a.past) lines[lines.length - 1] = lines[lines.length - 1].replace(': Mama cooks', ': Mama cooked').replace(': out / party', ': ate out / takeout');
      } else if (a.kind === 'plan') {
        var dl = (a.days || []).filter(function (x) { return x.date === a.date; })[0];
        lines.push((dl ? dl.label : a.date) + '’s ' + a.meal + ': ' + a.title + (a.prev && a.prev !== a.title ? ' (instead of ' + a.prev + ')' : ''));
      } else if (a.kind === 'cooked') {
        if (a.made && a.markMade) lines.push('Today’s ' + a.made.meal + ': ' + a.made.title + ' marked made');
        lines.push('Cooked food: ' + a.title + (a.servings == null ? ' (how many servings?)' : ', ' + a.servings + ' serving' + (a.servings === 1 ? '' : 's') + ' left'));
      } else if (a.kind === 'freeze') {
        lines.push('Freezer: ' + a.items.map(function (it) {
          if (!it.cooked) return it.name;
          var n = it.servings != null && it.servings < it.cooked.servings ? it.servings : null;
          return n ? n + ' serving' + (n === 1 ? '' : 's') + ' of ' + it.cooked.title : 'the rest of the ' + it.cooked.title + ' (off the cooked food list)';
        }).join(', '));
      } else if (a.kind === 'thaw') {
        lines.push('Thawing in the fridge: ' + a.items.map(function (it) { return it.name; }).join(', ') + ' (use within 2 days)');
      } else if (a.kind === 'gone') {
        lines.push('Thrown out: ' + a.items.map(function (it) { return it.name; }).join(', ') + ' (off the fridge list)');
      } else if (a.kind === 'out') {
        lines.push((a.low ? 'Running low on: ' : 'Out of: ') + a.items.map(function (it) { return it.name; }).join(', ') + ' (on the shopping list)');
      } else if (a.kind === 'have') {
        lines.push('Fridge: ' + a.items.map(function (it) {
          var amt = it.qty != null ? (Kc_fmt(it.qty) + ' ' + (it.unit ? unitWord(it.unit, it.qty) + ' of ' : '')) : '';
          return amt + it.name + (it.soon != null ? ' (use ' + (it.soon === 0 ? 'today' : it.soon === 1 ? 'by tomorrow' : 'soon') + ')' : '');
        }).join(', '));
      }
    });
    return lines;
  }
  function unitWord(u, q) {
    if (!(q > 1) || /^(?:kg|g|lb|L|ml|oz)$/.test(u)) return u;
    if (u === 'loaf') return 'loaves';
    return /(?:x|ch|sh)$/.test(u) ? u + 'es' : u + 's';
  }
  function Kc_fmt(q) {
    if (q === 0.5) return '½'; if (q === 0.25) return '¼'; if (q === 0.75) return '¾';
    return String(Math.round(q * 100) / 100);
  }

  /* 764: the last 8 sentences added (newest first) with what each did; Undo takes its one off */
  function addRecent(state, text, lines, now) {
    var t = clean(text).replace(/\s+/g, ' ').trim().slice(0, 400);
    if (!state || !t) return null;
    var at = (now || new Date()).toISOString(), list = Array.isArray(state.sayRecent) ? state.sayRecent : [];
    list = list.filter(function (x) { return x && String(x.text).toLowerCase() !== t.toLowerCase(); });
    list.unshift({ text: t, at: at, did: (lines || []).slice(0, 4).map(function (l) { return String(l).slice(0, 160); }) });
    state.sayRecent = list.slice(0, 8);
    return at;
  }
  function dropRecent(state, at) {
    if (!state || !Array.isArray(state.sayRecent) || !at) return false;
    var n = state.sayRecent.length;
    state.sayRecent = state.sayRecent.filter(function (x) { return x && x.at !== at; });
    return state.sayRecent.length !== n;
  }
  function recentHtml(list) {
    if (!Array.isArray(list) || !list.length) return '';
    return '<div class="card ui" id="ck-say-recent"><h2 class="meta" style="margin:0 0 6px;font-size:1em">Recent (tap one to say it again)</h2><ul class="plain" style="list-style:none;margin:0;padding:0">' +
      list.slice(0, 8).map(function (x, i) {
        return '<li style="margin:0 0 8px"><button type="button" class="link" data-say-again="' + i + '" style="text-align:left">“' + esc(x.text) + '”</button>' +
          (x.did && x.did.length ? '<div class="meta">' + esc(x.did.join(' · ')) + '</div>' : '') + '</li>';
      }).join('') + '</ul></div>';
  }

  /* 810: the Day and meal selects of a plan card (#ck-say-<i>-day / -slot); withAll: an "All day" choice (797) */
  /* 814: why a guests meal isn't being cooked now ("Tomorrow's dinner is Mama's (sinigang).") */
  function blockedText(a) {
    var dl = (a.days || []).filter(function (x) { return x.date === a.date; })[0], when = (dl ? dl.label : a.date) + '’s ' + a.meal;
    var n = a.blockedNote ? ' (' + a.blockedNote + ')' : '';
    return a.blocked === 'mama' ? when + ' is Mama’s' + n + '.' : a.blocked === 'out' ? when + ' is out' + n + '.' : when + ' was set to not making it.';
  }
  function daySlotHtml(i, a, mealLabel, withAll, gap) {
    return '<div class="row" style="gap:12px;flex-wrap:wrap' + (gap ? ';margin-top:6px' : '') + '">' +
      '<label for="ck-say-' + i + '-day" class="meta">Day</label><select id="ck-say-' + i + '-day">' +
      (a.days || []).map(function (x) { return '<option value="' + esc(x.date) + '"' + (x.date === a.date ? ' selected' : '') + '>' + esc(x.label) + '</option>'; }).join('') + '</select>' +
      '<label for="ck-say-' + i + '-slot" class="meta">' + mealLabel + '</label><select id="ck-say-' + i + '-slot">' +
      MEAL_OPTS.slice(0, 3).map(function (m) { return '<option value="' + m[0] + '"' + (!(withAll && a.allDay) && a.meal === m[0] ? ' selected' : '') + '>' + m[1] + '</option>'; }).join('') +
      (withAll ? '<option value="all"' + (a.allDay ? ' selected' : '') + '>All day</option>' : '') + '</select></div>';
  }

  /* ---- the capture screen (#cook/say): sentence in, confirm card out ---- */
  function esc(s) { return root.WL && root.WL.esc ? root.WL.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var MEAL_OPTS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['snack', 'Snack']];
  /* ctx: {text, res (parsed, as edited), done: {lines}, mic: bool, listening: bool, childLabel, error} */
  function sayHtml(ctx) {
    var h = '<p class="ui" style="margin:0 0 8px"><a class="link" href="#cook">‹ Cooking</a></p><h1>Tell Cooking</h1>' +
      '<p class="meta ui">One sentence, said or typed: what you ate (“we just ate half a pear dipped in yogurt”) or what you have ' +
      '(“we have 2 bags of spinach and a daikon radish that needs using up soon”). You check it before anything is saved.</p>';
    if (ctx.done) {
      h += '<div class="card ui" id="ck-say-done" role="status"><p style="margin:0 0 6px"><b>Added</b></p>' +
        ctx.done.lines.map(function (l) { return '<p class="meta" style="margin:0 0 4px">' + esc(l) + '</p>'; }).join('') +
        '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px"><button type="button" class="btn" id="ck-say-undo">Undo</button>' +
        (ctx.done.undo && ctx.done.undo.made && ctx.done.undo.made.length ? '<a class="btn" href="#cook" id="ck-say-left">Any left over?</a>' : '') +
        '<a class="btn" id="ck-say-log" href="#cook/log' + (ctx.done.date && ctx.done.date !== ctx.today ? '/' + esc(ctx.done.date) : '') + '">Food log</a><a class="btn" href="#cook/pantry">Fridge</a></div></div>';
    }
    h += '<form id="ck-say-form" class="card ui" autocomplete="off"><label for="ck-say-text" class="meta">What happened</label>' +
      '<textarea id="ck-say-text" rows="2" maxlength="400" style="width:100%">' + esc(ctx.text || '') + '</textarea>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px">' +
      (ctx.mic ? '<button type="button" class="btn primary" id="ck-say-mic"' + (ctx.listening ? ' disabled aria-busy="true"' : '') + '>' + (ctx.listening ? '🎤 Listening…' : '🎤 Speak') + '</button>' : '') +
      '<button type="submit" class="btn' + (ctx.mic ? '' : ' primary') + '" id="ck-say-check">Check</button></div>' +
      (ctx.error ? '<p class="meta" id="ck-say-err" role="alert" style="margin:6px 0 0">' + esc(ctx.error) + '</p>' : '') + '</form>';
    var res = ctx.res;
    if (!res) return h + recentHtml(ctx.recent);
    var child = ctx.childLabel ? ctx.childLabel() : 'your daughter';
    h += '<div class="card ui" id="ck-say-card" aria-labelledby="ck-say-card-h"><h2 id="ck-say-card-h" style="margin-top:0">Check before saving</h2>';
    res.actions.forEach(function (a, i) {
      if (a.kind === 'ate') {
        var unknown = a.foods.filter(function (f) { return !f.known; }).map(function (f) { return f.text; });
        h += '<fieldset class="ck-say-act" data-say-act="' + i + '"><legend>Food log</legend>' +
          '<label for="ck-say-' + i + '-text" class="meta">Ate</label><input id="ck-say-' + i + '-text" type="text" maxlength="300" value="' + esc(a.text) + '" style="width:100%">' +
          '<div class="row" style="gap:12px;flex-wrap:wrap;margin-top:6px">' +
          '<label class="ck-say-tick"><input type="checkbox" id="ck-say-' + i + '-me"' + (a.who.indexOf('me') >= 0 ? ' checked' : '') + '> You</label>' +
          '<label class="ck-say-tick"><input type="checkbox" id="ck-say-' + i + '-child"' + (a.who.indexOf('child') >= 0 ? ' checked' : '') + '> ' + esc(child) + '</label>' +
          '<label for="ck-say-' + i + '-meal" class="meta">Meal</label><select id="ck-say-' + i + '-meal">' +
          MEAL_OPTS.map(function (m) { return '<option value="' + m[0] + '"' + (a.meal === m[0] ? ' selected' : '') + '>' + m[1] + '</option>'; }).join('') + '</select>' +
          (a.date !== ctx.today ? '<span class="meta">' + esc(a.date) + '</span>' : '') + '</div>' +
          // 762: how much she ate (the food log's own choices)
          '<div class="row" style="gap:12px;flex-wrap:wrap;margin-top:6px"><label for="ck-say-' + i + '-ate" class="meta">' + esc(child) + ' ate</label><select id="ck-say-' + i + '-ate">' +
            ((K() && K().CHILD_ATE) || ['Most of it']).map(function (x) { return '<option' + ((a.ate || 'Most of it') === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></div>' +
          (a.made ? '<label class="ck-say-tick ck-say-cooked"><input type="checkbox" id="ck-say-' + i + '-made"' + (a.markMade ? ' checked' : '') + '> Mark today’s ' +
            esc(a.made.meal) + ' (' + esc(a.made.title) + ') made</label>' : '') +
          (a.cookedChoices ? '<label for="ck-say-' + i + '-dish" class="meta">Which dish</label><select id="ck-say-' + i + '-dish">' +
            a.cookedChoices.map(function (c) { return '<option value="' + esc(c.key) + '"' + (c.key === a.cooked.key ? ' selected' : '') + '>' + esc(c.title) + ' (' + c.servings + ' left)</option>'; }).join('') + '</select>' : '') +
          (a.cooked ? '<label class="ck-say-tick ck-say-cooked"><input type="checkbox" id="ck-say-' + i + '-cooked"' + (a.takeCooked ? ' checked' : '') + '> ' + (a.cookedAll ? 'That was the last of ' + esc(a.cooked.title) + ': take it off the fridge list (' + a.cooked.servings + ' left)' : 'Take a serving of ' +
            esc(a.cooked.title) + ' from the fridge (' + a.cooked.servings + ' left)') + '</label>' : '') +
          (unknown.length ? '<p class="meta" style="margin:6px 0 0">Not in the food list: ' + esc(unknown.join(', ')) + '. It’s saved as you said it; the food log can estimate it later.</p>' : '') +
          '</fieldset>';
      } else if (a.kind === 'plan' && a.status === 'move') {
        // 813: move a planned meal: to which day and meal (the meal there takes its place)
        var fl = (a.days || []).filter(function (y) { return y.date === a.from.date; })[0];
        h += '<fieldset class="ck-say-act" data-say-act="' + i + '"><legend>Move a meal</legend>' +
          '<p style="margin:0 0 6px"><b>' + esc(a.from.title) + '</b> <span class="meta">(' + esc((fl ? fl.label : a.from.date) + ', ' + a.from.meal) + ')</span></p>' +
          '<p class="meta" style="margin:0">Move it to</p>' + daySlotHtml(i, a, 'Meal', false, false) +
          '<p class="meta" style="margin:6px 0 0">' + (a.toTitle ? esc(a.toTitle) + ' goes to ' + esc(fl ? fl.label : a.from.date) + '’s ' + esc(a.from.meal) + ' instead.' : 'Nothing was planned there.') + '</p>' +
          '</fieldset>';
      } else if (a.kind === 'plan' && a.status === 'guests') {
        // 807: how many guests, the day and the meal
        h += '<fieldset class="ck-say-act" data-say-act="' + i + '"><legend>Guests for a meal</legend>' +
          '<label for="ck-say-' + i + '-guests">Guests' + (a.note ? ' (' + esc(a.note) + ')' : '') + '</label>' +
          '<input id="ck-say-' + i + '-guests" type="number" inputmode="numeric" min="1" max="30" step="1" value="' + (a.guests != null ? esc(a.guests) : '') + '"' + (a.guests == null ? ' placeholder="how many?"' : '') + ' style="width:7em">' +
          daySlotHtml(i, a, 'Meal', false, true) +
          (a.blocked ? '<p class="meta" style="margin:6px 0 0">' + esc(blockedText(a)) + '</p>' +
            '<label class="ck-say-tick"><input type="checkbox" id="ck-say-' + i + '-cookit"' + (a.cookIt ? ' checked' : '') + '> Cook it instead (back to the plan)</label>' : '') +
          (a.slotTitle ? '<p class="meta" style="margin:6px 0 0">' + esc(a.slotTitle) + ': the shopping list adds enough for them</p>' : '') +
          '</fieldset>';
      } else if (a.kind === 'plan' && a.status === 'skipped') {
        // 804: not making that meal: the day and the meal
        h += '<fieldset class="ck-say-act" data-say-act="' + i + '"><legend>Not making it</legend>' +
          daySlotHtml(i, a, 'Meal', false, false) +
          (a.prev ? '<p class="meta" style="margin:6px 0 0">' + esc(a.prev) + ' comes off the plan and the shopping list</p>' : '') +
          '</fieldset>';
      } else if (a.kind === 'plan' && (a.status === 'mama' || a.status === 'out')) {
        // 796/797: Mama cooks / Out or a party: what she's making or where (optional), the day and the meal (or all day)
        var isMama = a.status === 'mama';
        h += '<fieldset class="ck-say-act" data-say-act="' + i + '"><legend>' + (isMama ? (a.past ? 'Mama cooked' : 'Mama cooks') : a.past ? 'Ate out / takeout' : 'Out or a party') + '</legend>' +
          '<label for="ck-say-' + i + '-note" class="meta">' + (isMama ? (a.past ? 'What she made (optional)' : 'What she’s making (optional)') : 'Where / what (optional)') + '</label><input id="ck-say-' + i + '-note" type="text" maxlength="120" value="' + esc(a.note || '') + '" style="width:100%">' +
          daySlotHtml(i, a, 'For', !isMama, true) +
          (a.prev ? '<p class="meta" style="margin:6px 0 0">Instead of ' + esc(a.prev) + (a.past ? '' : ' (it comes off the shopping list)') + '</p>' : '') +
          (a.past && isMama ? '<p class="meta" style="margin:6px 0 0">Then “Log to food log” on that meal in Cooking puts it in your food log.</p>' : '') +
          '</fieldset>';
      } else if (a.kind === 'plan') {
        h += '<fieldset class="ck-say-act" data-say-act="' + i + '"><legend>Plan a meal</legend>' +
          '<label for="ck-say-' + i + '-title" class="meta">Meal</label><input id="ck-say-' + i + '-title" type="text" maxlength="120" value="' + esc(a.title) + '" style="width:100%">' +
          daySlotHtml(i, a, 'For', false, true) +
          (a.prev && a.prev !== a.title ? '<p class="meta" style="margin:6px 0 0">Instead of ' + esc(a.prev) + '</p>' : '') +
          (/^From the freezer: /.test(a.title) ? '<p class="meta" style="margin:6px 0 0">From your freezer: Cooking reminds you to thaw it the day before.</p>' : '') +
          (a.leftover ? '<p class="meta" style="margin:6px 0 0">Takes 1 of the ' + a.leftover.servings + ' serving' + (a.leftover.servings === 1 ? '' : 's') + ' in the fridge.</p>' : '') +
          '</fieldset>';
      } else if (a.kind === 'cooked') {
        h += '<fieldset class="ck-say-act" data-say-act="' + i + '"><legend>Cooked food in the fridge</legend>' +
          '<label for="ck-say-' + i + '-servings">' + esc(a.title) + ': servings left</label>' +
          '<input id="ck-say-' + i + '-servings" type="number" inputmode="numeric" min="0" max="20" step="1" value="' + (a.servings != null ? esc(a.servings) : '') + '"' + (a.servings == null ? ' placeholder="how many?"' : '') + ' style="width:7em">' +
          (a.made ? '<label class="ck-say-tick ck-say-cooked"><input type="checkbox" id="ck-say-' + i + '-made"' + (a.markMade ? ' checked' : '') + '> Mark today’s ' + esc(a.made.meal) + ' (' + esc(a.made.title) + ') made</label>' : '') +
          '</fieldset>';
      } else if (a.kind === 'freeze') {
        h += '<fieldset class="ck-say-act" data-say-act="' + i + '"><legend>Into the freezer</legend>';
        a.items.forEach(function (it, j) {
          var id = 'ck-say-' + i + '-' + j;
          if (it.cooked) {
            h += '<div class="ck-say-item"><label for="' + id + '-servings">' + esc(it.cooked.title) + ' (cooked): servings to freeze, of ' + it.cooked.servings + '</label>' +
              '<input id="' + id + '-servings" type="number" inputmode="numeric" min="1" max="' + it.cooked.servings + '" step="1" value="' + (it.servings != null ? Math.min(it.servings, it.cooked.servings) : it.cooked.servings) + '"></div>';
          } else {
            h += '<div class="ck-say-item"><input id="' + id + '-name" aria-label="Item to freeze" type="text" maxlength="80" value="' + esc(it.name) + '"></div>';
          }
        });
        h += '</fieldset>';
      } else if (a.kind === 'thaw') {
        h += '<fieldset class="ck-say-act" data-say-act="' + i + '"><legend>Out of the freezer to thaw (use within 2 days)</legend>';
        a.items.forEach(function (it, j) {
          h += '<div class="ck-say-item"><input id="ck-say-' + i + '-' + j + '-name" aria-label="Item to thaw" type="text" maxlength="80" value="' + esc(it.name) + '"></div>';
        });
        h += '</fieldset>';
      } else if (a.kind === 'gone') {
        h += '<fieldset class="ck-say-act" data-say-act="' + i + '"><legend>Thrown out (comes off the fridge list)</legend>';
        a.items.forEach(function (it, j) {
          h += '<div class="ck-say-item"><input id="ck-say-' + i + '-' + j + '-name" aria-label="Item thrown out" type="text" maxlength="80" value="' + esc(it.name) + '"></div>';
        });
        h += '</fieldset>';
      } else if (a.kind === 'out') {
        h += '<fieldset class="ck-say-act" data-say-act="' + i + '"><legend>' + (a.low ? 'Running low on' : 'Out of') + ' (goes on the shopping list)</legend>';
        a.items.forEach(function (it, j) {
          h += '<div class="ck-say-item"><input id="ck-say-' + i + '-' + j + '-name" aria-label="Item you ran out of" type="text" maxlength="80" value="' + esc(it.name) + '"></div>';
        });
        h += '</fieldset>';
      } else {
        h += '<fieldset class="ck-say-act" data-say-act="' + i + '"><legend>Fridge</legend>';
        a.items.forEach(function (it, j) {
          var id = 'ck-say-' + i + '-' + j;
          h += '<div class="ck-say-item">' +
            '<input id="' + id + '-name" aria-label="Item" type="text" maxlength="80" value="' + esc(it.name) + '">' +
            '<input id="' + id + '-qty" aria-label="Amount" type="text" inputmode="decimal" size="3" value="' + (it.qty != null ? esc(it.qty) : '') + '" placeholder="amt">' +
            '<input id="' + id + '-unit" aria-label="Unit" type="text" size="5" maxlength="20" value="' + esc(it.unit || '') + '" placeholder="unit">' +
            '<label class="ck-say-tick"><input type="checkbox" id="' + id + '-soon"' + (it.soon != null ? ' checked' : '') + '> Use soon</label></div>';
        });
        h += '</fieldset>';
      }
    });
    if (res.unplaced.length) {
      h += '<div id="ck-say-unplaced"><p class="meta" style="margin:6px 0">' + (res.actions.length ? 'Not sure what to do with: ' : 'I couldn’t place that as food eaten or food you have: ') +
        res.unplaced.map(function (u) { return '“' + esc(u) + '”'; }).join(', ') + '</p>' +
        '<button type="button" class="btn" id="ck-say-chat">Ask the Cooking chat' + (res.actions.length ? ' about that part' : '') + '</button></div>';
    }
    if (res.actions.length) h += '<div class="row" style="gap:8px;margin-top:10px"><button type="button" class="btn primary" id="ck-say-add">Add</button><button type="button" class="btn" id="ck-say-cancel">Cancel</button></div>';
    return h + '</div>';
  }

  /* Reads the confirm card's fields back into the parsed result (what apply() writes). */
  function readCard(res, el) {
    function v(id) { var x = el.querySelector('#' + id); return x ? x.value : ''; }
    function on(id) { var x = el.querySelector('#' + id); return !!(x && x.checked); }
    var out = { text: res.text, unplaced: res.unplaced.slice(), actions: [] };
    res.actions.forEach(function (a, i) {
      if (a.kind === 'ate') {
        var who = []; if (on('ck-say-' + i + '-me')) who.push('me'); if (on('ck-say-' + i + '-child')) who.push('child');
        var meal = v('ck-say-' + i + '-meal');
        var o = Object.assign({}, a, { text: v('ck-say-' + i + '-text').trim(), who: who, meal: /^(?:breakfast|lunch|dinner|snack)$/.test(meal) ? meal : a.meal });
        if (a.cooked) o.takeCooked = on('ck-say-' + i + '-cooked');
        var ateV = v('ck-say-' + i + '-ate'), CA = (K() && K().CHILD_ATE) || [];
        if (CA.indexOf(ateV) >= 0) o.ate = ateV;
        if (a.cookedChoices) {
          var pick = a.cookedChoices.filter(function (c) { return c.key === v('ck-say-' + i + '-dish'); })[0];
          if (pick && pick.key !== a.cooked.key) {
            o.cooked = pick;
            if (o.text === 'leftover ' + a.cooked.title) o.text = 'leftover ' + pick.title; // the log names the dish he picked
          }
        }
        if (a.made) o.markMade = on('ck-say-' + i + '-made');
        out.actions.push(o);
      } else if (a.kind === 'plan' && a.status === 'move') {
        var vd = v('ck-say-' + i + '-day'), vm = v('ck-say-' + i + '-slot');
        out.actions.push(Object.assign({}, a, { date: (a.days || []).some(function (x) { return x.date === vd; }) ? vd : a.date,
          meal: /^(?:breakfast|lunch|dinner)$/.test(vm) ? vm : a.meal }));
      } else if (a.kind === 'plan' && a.status === 'guests') {
        var graw = String(v('ck-say-' + i + '-guests') || '').trim(), gv = Math.round(+graw), gd = v('ck-say-' + i + '-day'), gm = v('ck-say-' + i + '-slot');
        out.actions.push(Object.assign({}, a, { guests: graw !== '' && gv >= 1 && gv <= 30 ? gv : a.guests, cookIt: a.blocked ? on('ck-say-' + i + '-cookit') : a.cookIt,
          date: (a.days || []).some(function (x) { return x.date === gd; }) ? gd : a.date,
          meal: /^(?:breakfast|lunch|dinner)$/.test(gm) ? gm : a.meal }));
      } else if (a.kind === 'plan' && a.status === 'skipped') {
        var sd2 = v('ck-say-' + i + '-day'), sm2 = v('ck-say-' + i + '-slot');
        var so = Object.assign({}, a, { date: (a.days || []).some(function (x) { return x.date === sd2; }) ? sd2 : a.date,
          meal: /^(?:breakfast|lunch|dinner)$/.test(sm2) ? sm2 : a.meal });
        if (so.date !== a.date || so.meal !== a.meal) so.prev = '';
        out.actions.push(so);
      } else if (a.kind === 'plan' && (a.status === 'mama' || a.status === 'out')) {
        var mn = v('ck-say-' + i + '-note').replace(/\s+/g, ' ').trim().slice(0, 120), md = v('ck-say-' + i + '-day'), mm = v('ck-say-' + i + '-slot');
        var mall = a.status === 'out' && mm === 'all';
        var mo = Object.assign({}, a, { note: mn, title: (a.status === 'mama' ? (a.past ? 'Mama cooked' : 'Mama cooks') : 'Out / party') + (mn ? ': ' + mn : ''), allDay: mall || undefined,
          date: (a.days || []).some(function (x) { return x.date === md; }) ? md : a.date,
          meal: /^(?:breakfast|lunch|dinner)$/.test(mm) ? mm : a.meal });
        if (mo.date !== a.date || mo.meal !== a.meal || mall) mo.prev = '';
        out.actions.push(mo);
      } else if (a.kind === 'plan') {
        var pt = v('ck-say-' + i + '-title').replace(/\s+/g, ' ').trim(), pd = v('ck-say-' + i + '-day'), pm = v('ck-say-' + i + '-slot');
        if (!pt) return;
        var po = Object.assign({}, a, { title: pt.slice(0, 120),
          date: (a.days || []).some(function (x) { return x.date === pd; }) ? pd : a.date,
          meal: /^(?:breakfast|lunch|dinner)$/.test(pm) ? pm : a.meal });
        if (pt !== a.title) { po.recipeId = null; delete po.leftover; } // his own words: a custom meal
        if (po.date !== a.date || po.meal !== a.meal) po.prev = '';
        out.actions.push(po);
      } else if (a.kind === 'cooked') {
        var raw = String(v('ck-say-' + i + '-servings') || '').trim(), sv = Math.round(+raw);
        var co = Object.assign({}, a, { servings: raw !== '' && sv >= 0 && sv <= 20 ? sv : a.servings });
        if (a.made) co.markMade = on('ck-say-' + i + '-made'); // 802
        out.actions.push(co);
      } else if (a.kind === 'freeze') {
        out.actions.push({ kind: 'freeze', items: a.items.map(function (it, j) {
          var id = 'ck-say-' + i + '-' + j;
          if (it.cooked) {
            var raw = String(v(id + '-servings') || '').trim(), sv = Math.round(+raw);
            if (raw !== '' && !(sv >= 1)) return null; // 0 servings: nothing to freeze
            return Object.assign({}, it, { servings: raw !== '' && sv >= 1 ? Math.min(sv, it.cooked.servings) : it.servings });
          }
          var nm = v(id + '-name').trim();
          return nm ? { name: nm, cooked: null, servings: null } : null;
        }).filter(Boolean) });
      } else if (a.kind === 'thaw') {
        out.actions.push({ kind: 'thaw', items: a.items.map(function (it, j) { var nm = v('ck-say-' + i + '-' + j + '-name').trim(); return { name: nm, cat: guessCat(nm) }; }).filter(function (it) { return it.name; }) });
      } else if (a.kind === 'gone') {
        out.actions.push({ kind: 'gone', items: a.items.map(function (it, j) { return { name: v('ck-say-' + i + '-' + j + '-name').trim() }; }).filter(function (it) { return it.name; }) });
      } else if (a.kind === 'out') {
        out.actions.push({ kind: 'out', low: !!a.low, items: a.items.map(function (it, j) {
          var nm = v('ck-say-' + i + '-' + j + '-name').trim();
          return { name: nm, cat: guessCat(nm) === 'produce' ? it.cat : guessCat(nm) };
        }).filter(function (it) { return it.name; }) });
      } else {
        out.actions.push({ kind: 'have', bought: a.bought || undefined, soonOnly: a.soonOnly || undefined, items: a.items.map(function (it, j) {
          var id = 'ck-say-' + i + '-' + j, q = numOf(v(id + '-qty'));
          return { name: v(id + '-name').trim(), qty: q, unit: v(id + '-unit').trim(), // 786: "frozen chicken" stays on the Frozen shelf (766)
            cat: it.cat === 'frozen' || guessCat(v(id + '-name')) === 'produce' ? it.cat : guessCat(v(id + '-name')),
            soon: on(id + '-soon') ? (it.soon != null ? it.soon : 2) : null };
        }).filter(function (it) { return it.name; }) });
      }
    });
    return out;
  }

  /* did apply() change anything? (every list it records into) */
  function added(done) {
    if (!done) return false;
    return Object.keys(done).some(function (k) { return Array.isArray(done[k]) && done[k].length > 0; });
  }

  var api = { parse: parse, apply: apply, undo: undo, describe: describe, added: added, amountName: amountName, guessCat: guessCat, segments: segments,
    sayHtml: sayHtml, readCard: readCard, addRecent: addRecent, dropRecent: dropRecent };
  root.CookVoice = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);

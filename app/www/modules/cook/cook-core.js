/* Cooking & family nutrition logic (no DOM). Storage key: 'wl.cook.v1'.
   Built for a beginner cook with a baby nearby and another family member who sometimes cooks too:
   - Offline-first beginner recipe library & 7-day meal plan (boosts expiring fridge items & Move workout days)
   - Flexible daily slots: Planned / Made it ✓ (auto-deducts pantry) / Mama cooked / Custom
   - Food logs for both him (what he ate + rough portion/tags) and {child} (Offered vs. Actually ate)
   - Fridge/pantry with spoilage urgency ("Use soon") + auto shopping list + photo-scan merge.
   General everyday food & fitness guidance only — never medical or paediatric nutrition advice. */
(function (root) {
  'use strict';
  var WLD = root.WLDates || require('../../lib/dates.js');
  var CN = root.CookNutri || (typeof require === 'function' ? require('./cook-nutri.js') : null);
  var iso = WLD.iso, addDays = WLD.addDays, isDate = WLD.isDate;

  var MEALS = ['breakfast', 'lunch', 'dinner'];
  var ALL_MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];
  var MEAL_LABEL = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };
  var PORTIONS = ['Small', 'Regular', 'Large'];
  var ME_TAGS = ['High protein', 'Veggies', 'Workout fuel', 'Mama cooked'];
  var CHILD_ATE = ['Refused / none', 'A few bites', 'About half', 'Most of it', 'All + more'];
  var CATS = ['produce', 'meat', 'dairy', 'pantry', 'frozen'];
  var CAT_LABEL = { produce: 'Produce', meat: 'Meat & protein', dairy: 'Dairy & eggs', pantry: 'Pantry & grains', frozen: 'Frozen' };
  var STATUS = ['plenty', 'low', 'out'];

  /* Default shelf life in days when an item is added or bought without a specific expiry date. */
  var DEFAULT_SHELF = {
    spinach: 4, lettuce: 5, berries: 4, avocado: 4, banana: 5, broccoli: 5, tomato: 5, cucumber: 6,
    mushroom: 4, cilantro: 5, 'green onion': 6, carrot: 14, onion: 21, garlic: 21, potato: 14, 'sweet potato': 14,
    chicken: 3, beef: 3, pork: 3, salmon: 2, fish: 2, shrimp: 2, tofu: 6,
    milk: 7, yogurt: 10, cheese: 14, eggs: 21, butter: 30, bread: 5, tortilla: 14
  };
  var CAT_SHELF = { produce: 5, meat: 3, dairy: 10, pantry: 90, frozen: 90 };

  function guessShelfDays(name, cat) {
    var s = String(name || '').toLowerCase();
    for (var k in DEFAULT_SHELF) if (s.indexOf(k) >= 0) return DEFAULT_SHELF[k];
    return CAT_SHELF[cat] || 14;
  }

  /* Beginner-friendly everyday recipes (general nutrition only, no medical claims).
     Uses {child} placeholder so personal names stay strictly on the phone via WLPersonal. */
  var RECIPES = [
    {
      id: 'eggs-toast', title: 'Soft scrambled eggs, spinach & toast', meal: 'breakfast', mins: 10, effort: 'quick',
      protein: '~24 g protein', workoutFit: true,
      babyNote: 'Scramble a plain portion for {child} until the egg is cooked through (no runny bits), with finely chopped wilted spinach, before adding salt; serve warm with soft toast strips.',
      tip: 'Use medium-low heat and stir slowly. Take {child}’s portion when it is fully set; yours can come off the heat while it still looks slightly glossy.',
      ingredients: [
        { name: 'eggs', qty: 3, unit: 'pcs', cat: 'dairy', shelfDays: 21 },
        { name: 'spinach', qty: 2, unit: 'cups', cat: 'produce', shelfDays: 4 },
        { name: 'bread', qty: 2, unit: 'slices', cat: 'pantry', shelfDays: 5 },
        { name: 'butter', qty: 1, unit: 'tbsp', cat: 'dairy', shelfDays: 30 }
      ],
      steps: [
        'Crack 3 eggs into a bowl, add a splash of water or milk, and beat with a fork until smooth.',
        'Put the toast in the toaster. Melt butter in a non-stick pan over medium-low heat.',
        'Toss in the spinach for 45 seconds until wilted, then pour in the eggs.',
        'Push gently from the edges toward the centre with a spatula for 2–3 minutes until softly set.',
        'Pull out {child}’s unsalted portion first, then season yours with salt and pepper.'
      ]
    },
    {
      id: 'oatmeal-pb', title: 'Warm protein oatmeal with banana & peanut butter', meal: 'breakfast', mins: 8, effort: 'quick',
      protein: '~22 g protein', workoutFit: true,
      babyNote: 'Thin {child}’s bowl with extra milk or water and swirl in a small amount of smooth peanut butter (never thick globs) plus mashed banana.',
      tip: 'Stir in peanut butter and yogurt after turning off the heat so the oats stay creamy instead of sticky.',
      ingredients: [
        { name: 'rolled oats', qty: 1, unit: 'cup', cat: 'pantry', shelfDays: 180 },
        { name: 'milk', qty: 1.5, unit: 'cups', cat: 'dairy', shelfDays: 7 },
        { name: 'banana', qty: 1, unit: 'pcs', cat: 'produce', shelfDays: 5 },
        { name: 'peanut butter', qty: 2, unit: 'tbsp', cat: 'pantry', shelfDays: 120 },
        { name: 'greek yogurt', qty: 0.5, unit: 'cup', cat: 'dairy', shelfDays: 10 }
      ],
      steps: [
        'Combine oats and milk (or half milk, half water) in a small pot over medium heat.',
        'Simmer gently for 5 minutes, stirring now and then so the bottom doesn’t stick.',
        'Slice or mash the banana right in the pot during the last minute.',
        'Turn off heat, scoop {child}’s portion into a cool bowl, and stir peanut butter and Greek yogurt into both.'
      ]
    },
    {
      id: 'yogurt-bowl', title: 'Greek yogurt bowl with berries & oats', meal: 'breakfast', mins: 4, effort: 'quick',
      protein: '~25 g protein', workoutFit: true,
      babyNote: 'Use plain full-fat yogurt and lightly smash or quarter berries for {child} (skip honey if under 12 months).',
      tip: 'No stove needed — great for mornings after a rough night.',
      ingredients: [
        { name: 'greek yogurt', qty: 1.5, unit: 'cups', cat: 'dairy', shelfDays: 10 },
        { name: 'berries', qty: 1, unit: 'cup', cat: 'produce', shelfDays: 4 },
        { name: 'rolled oats', qty: 0.25, unit: 'cup', cat: 'pantry', shelfDays: 180 },
        { name: 'peanut butter', qty: 1, unit: 'tbsp', cat: 'pantry', shelfDays: 120 }
      ],
      steps: [
        'Scoop plain Greek yogurt into a bowl.',
        'Rinse berries and lightly smash a few for {child}.',
        'Top with berries, rolled oats (or granola), and a drizzle of peanut butter.'
      ]
    },
    {
      id: 'egg-wrap', title: 'Quick egg, cheese & avocado wrap', meal: 'breakfast', mins: 10, effort: 'quick',
      protein: '~26 g protein', workoutFit: true,
      babyNote: 'Give {child} scrambled egg cooked until firm, mashed avocado, and small torn pieces of warm tortilla.',
      tip: 'Warm the tortilla for 15 seconds in the pan or microwave so it folds without cracking.',
      ingredients: [
        { name: 'eggs', qty: 3, unit: 'pcs', cat: 'dairy', shelfDays: 21 },
        { name: 'tortilla', qty: 2, unit: 'pcs', cat: 'pantry', shelfDays: 14 },
        { name: 'avocado', qty: 0.5, unit: 'pcs', cat: 'produce', shelfDays: 4 },
        { name: 'cheese', qty: 0.25, unit: 'cup', cat: 'dairy', shelfDays: 14 }
      ],
      steps: [
        'Scramble 3 eggs in a lightly oiled pan over medium-low heat.',
        'Sprinkle grated cheese on top in the last 30 seconds so it melts.',
        'Warm tortillas briefly, mash avocado down the centre, add eggs, and roll up.'
      ]
    },
    {
      id: 'tuna-rice', title: '10-minute tuna, avocado & cucumber rice bowl', meal: 'lunch', mins: 10, effort: 'quick',
      protein: '~34 g protein', workoutFit: true,
      babyNote: 'Mix plain drained light tuna with mashed avocado and soft rice for {child} before adding soy sauce or mayo; peel the cucumber and cut hers into thin strips or tiny dice.',
      tip: 'Use leftover cooked rice (warm it with a splash of water covered for 60 seconds so it steams soft again).',
      ingredients: [
        { name: 'canned tuna', qty: 2, unit: 'cans', cat: 'pantry', shelfDays: 365 },
        { name: 'rice', qty: 1.5, unit: 'cups', cat: 'pantry', shelfDays: 180 },
        { name: 'avocado', qty: 0.5, unit: 'pcs', cat: 'produce', shelfDays: 4 },
        { name: 'cucumber', qty: 0.5, unit: 'pcs', cat: 'produce', shelfDays: 6 },
        { name: 'soy sauce', qty: 1, unit: 'tbsp', cat: 'pantry', shelfDays: 180 }
      ],
      steps: [
        'Warm cooked rice in a bowl (or cook rice ahead in a batch).',
        'Drain tuna well and flake it with a fork. Dice cucumber and slice avocado.',
        'Set aside a small unsalted tuna-avocado-rice scoop for {child}.',
        'Top your bowl with soy sauce (and a little mayo or sesame oil if you have it) and mix.'
      ]
    },
    {
      id: 'chicken-wrap', title: 'Easy pan chicken & crunchy veggie wraps', meal: 'lunch', mins: 15, effort: 'easy',
      protein: '~36 g protein', workoutFit: true,
      babyNote: 'Shred a few moist, tender pieces of cooked chicken with mashed avocado or yogurt for {child}.',
      tip: 'Cut chicken into bite-size strips BEFORE cooking — it cooks evenly in 5–6 minutes with no guesswork.',
      ingredients: [
        { name: 'chicken thighs', qty: 300, unit: 'g', cat: 'meat', shelfDays: 3 },
        { name: 'tortilla', qty: 2, unit: 'pcs', cat: 'pantry', shelfDays: 14 },
        { name: 'spinach', qty: 1, unit: 'cup', cat: 'produce', shelfDays: 4 },
        { name: 'tomato', qty: 1, unit: 'pcs', cat: 'produce', shelfDays: 5 },
        { name: 'greek yogurt', qty: 2, unit: 'tbsp', cat: 'dairy', shelfDays: 10 }
      ],
      steps: [
        'Slice chicken into thin strips and pat dry with a paper towel. Toss with garlic powder and pepper.',
        'Heat 1 tbsp oil in a pan over medium-high heat until shimmering (~2 min).',
        'Cook chicken strips 5–7 minutes, turning once, until golden and completely white inside (no pink).',
        'Spread Greek yogurt on warm tortillas, add spinach, diced tomato, and chicken, then roll up.'
      ]
    },
    {
      id: 'lentil-soup', title: 'One-pot red lentil & carrot soup', meal: 'lunch', mins: 25, effort: 'batch',
      protein: '~22 g protein', workoutFit: false,
      babyNote: 'Naturally soft and easy to spoon or dip toast into — pull out {child}’s bowl before final salting.',
      tip: 'Red lentils break down on their own in 15 minutes — no soaking and no blender needed. Makes great leftovers.',
      ingredients: [
        { name: 'red lentils', qty: 1, unit: 'cup', cat: 'pantry', shelfDays: 180 },
        { name: 'carrot', qty: 2, unit: 'pcs', cat: 'produce', shelfDays: 14 },
        { name: 'onion', qty: 1, unit: 'pcs', cat: 'produce', shelfDays: 21 },
        { name: 'garlic', qty: 2, unit: 'cloves', cat: 'produce', shelfDays: 21 },
        { name: 'low-sodium chicken broth', qty: 4, unit: 'cups', cat: 'pantry', shelfDays: 180 }
      ],
      steps: [
        'Rinse lentils under cold water until the water runs mostly clear. Dice onion, carrots, and garlic.',
        'Heat 1 tbsp oil in a pot over medium heat. Cook onion and carrots 4 minutes until softened, then add garlic for 30 seconds.',
        'Add lentils and low-sodium broth (or water; regular broth is salty for {child}), bring to a boil, then lower to a gentle simmer for 15–18 minutes until thick and soft.',
        'Scoop {child}’s portion first, then season yours with salt, pepper, and a squeeze of lemon if handy.'
      ]
    },
    {
      id: 'egg-fried-rice', title: 'Quick veggie & egg fried rice', meal: 'lunch', mins: 15, effort: 'easy',
      protein: '~24 g protein', workoutFit: true,
      babyNote: 'Scoop out a soft egg-and-veggie rice portion for {child} before adding soy sauce.',
      tip: 'Cold day-old rice fries best because the grains stay separate instead of clumping.',
      ingredients: [
        { name: 'rice', qty: 2, unit: 'cups', cat: 'pantry', shelfDays: 180 },
        { name: 'eggs', qty: 3, unit: 'pcs', cat: 'dairy', shelfDays: 21 },
        { name: 'frozen peas', qty: 1, unit: 'cup', cat: 'frozen', shelfDays: 90 },
        { name: 'carrot', qty: 1, unit: 'pcs', cat: 'produce', shelfDays: 14 },
        { name: 'soy sauce', qty: 2, unit: 'tbsp', cat: 'pantry', shelfDays: 180 }
      ],
      steps: [
        'Finely dice carrot. Heat 1 tbsp oil in a wide pan over medium-high heat and cook carrot + peas 3 minutes.',
        'Push veggies to one side, crack eggs into the empty side, and scramble until just set.',
        'Add rice and stir everything together for 3–4 minutes until hot.',
        'Take out {child}’s portion, then drizzle soy sauce around the hot pan edges and toss.'
      ]
    },
    {
      id: 'sheet-chicken', title: 'Sheet-pan garlic chicken, broccoli & sweet potato', meal: 'dinner', mins: 35, effort: 'easy',
      protein: '~42 g protein', workoutFit: true,
      babyNote: 'Roast a few extra-soft sweet potato strips and broccoli florets on one corner with just olive oil (no salt) for {child}.',
      tip: 'Line the tray with parchment paper for 10-second cleanup, and cut sweet potatoes into small even cubes so everything finishes together.',
      ingredients: [
        { name: 'chicken thighs', qty: 500, unit: 'g', cat: 'meat', shelfDays: 3 },
        { name: 'broccoli', qty: 1, unit: 'head', cat: 'produce', shelfDays: 5 },
        { name: 'sweet potato', qty: 2, unit: 'pcs', cat: 'produce', shelfDays: 14 },
        { name: 'garlic', qty: 3, unit: 'cloves', cat: 'produce', shelfDays: 21 },
        { name: 'olive oil', qty: 2, unit: 'tbsp', cat: 'pantry', shelfDays: 180 }
      ],
      steps: [
        'Heat oven to 400°F (200°C). Line a baking sheet with parchment.',
        'Cut sweet potatoes into 1-inch cubes and broccoli into bite-size florets. Toss with olive oil and minced garlic.',
        'Put chicken thighs and sweet potatoes on the tray (keep an unsalted corner for {child}). Roast 15 minutes.',
        'Add broccoli to the tray and roast another 15 minutes until chicken is golden and cooked through (no pink, juices clear) and sweet potato is fork-tender.'
      ]
    },
    {
      id: 'beef-broccoli', title: 'One-pan ground beef, broccoli & rice', meal: 'dinner', mins: 20, effort: 'quick',
      protein: '~40 g protein', workoutFit: true,
      babyNote: 'Set aside soft steamed broccoli florets and finely crumbled unsalted beef + rice for {child} before adding soy sauce.',
      tip: 'Let ground beef sit undisturbed in the hot pan for 2 minutes before breaking it up so it gets tasty browned edges.',
      ingredients: [
        { name: 'ground beef', qty: 450, unit: 'g', cat: 'meat', shelfDays: 3 },
        { name: 'broccoli', qty: 1, unit: 'head', cat: 'produce', shelfDays: 5 },
        { name: 'rice', qty: 1.5, unit: 'cups', cat: 'pantry', shelfDays: 180 },
        { name: 'garlic', qty: 3, unit: 'cloves', cat: 'produce', shelfDays: 21 },
        { name: 'soy sauce', qty: 2, unit: 'tbsp', cat: 'pantry', shelfDays: 180 }
      ],
      steps: [
        'Start rice in a pot or rice cooker first (1 cup rice + 1.5–2 cups water).',
        'Brown ground beef in a large skillet over medium-high heat for 6–7 minutes, breaking it into small crumbles. Spoon off excess grease.',
        'Add minced garlic, chopped broccoli, and 3 tbsp water; cover for 3–4 minutes until broccoli is bright green and tender.',
        'Take out {child}’s plain portion, then stir soy sauce (and a touch of ginger or pepper) into the pan and serve over rice.'
      ]
    },
    {
      id: 'salmon-tray', title: '20-minute baked salmon, spinach & potatoes', meal: 'dinner', mins: 25, effort: 'easy',
      protein: '~38 g protein', workoutFit: true,
      babyNote: 'Flake a small piece of plain cooked salmon carefully (double-check for pin bones) with soft mashed potato for {child}.',
      tip: 'Salmon is done the moment it flakes easily with a fork in the thickest part — about 12–14 minutes at 400°F.',
      ingredients: [
        { name: 'salmon', qty: 400, unit: 'g', cat: 'meat', shelfDays: 2 },
        { name: 'potato', qty: 3, unit: 'pcs', cat: 'produce', shelfDays: 14 },
        { name: 'spinach', qty: 3, unit: 'cups', cat: 'produce', shelfDays: 4 },
        { name: 'olive oil', qty: 2, unit: 'tbsp', cat: 'pantry', shelfDays: 180 },
        { name: 'garlic', qty: 2, unit: 'cloves', cat: 'produce', shelfDays: 21 }
      ],
      steps: [
        'Heat oven to 400°F (200°C). Dice potatoes small, toss with 1 tbsp oil, and roast 12 minutes first.',
        'Place salmon fillets on the tray, rub with olive oil and garlic (leave a plain corner for {child}), and bake 12–14 minutes until flaky.',
        'Wilt spinach in a warm pan with a splash of water for 1 minute right before serving.'
      ]
    },
    {
      id: 'pasta-meat', title: 'Easy turkey or beef tomato pasta with hidden spinach', meal: 'dinner', mins: 25, effort: 'batch',
      protein: '~36 g protein', workoutFit: true,
      babyNote: 'Cook a few pasta pieces 2 minutes extra so they are very soft for {child}, with finely chopped spinach and low-salt tomato sauce.',
      tip: 'Save half a mug of the starchy pasta water before draining — a splash helps the sauce cling smoothly.',
      ingredients: [
        { name: 'pasta', qty: 300, unit: 'g', cat: 'pantry', shelfDays: 365 },
        { name: 'ground beef', qty: 400, unit: 'g', cat: 'meat', shelfDays: 3 },
        { name: 'tomato sauce', qty: 2, unit: 'cups', cat: 'pantry', shelfDays: 180 },
        { name: 'spinach', qty: 2, unit: 'cups', cat: 'produce', shelfDays: 4 },
        { name: 'onion', qty: 1, unit: 'pcs', cat: 'produce', shelfDays: 21 }
      ],
      steps: [
        'Bring a big pot of water to a boil and cook pasta according to the box (usually 9–11 min).',
        'Meanwhile, brown onion and ground beef in a skillet for 6–7 minutes.',
        'Stir in tomato sauce and chopped spinach; simmer 5 minutes until spinach wilts.',
        'Drain pasta, toss with the sauce, and pull out {child}’s soft portion before adding parmesan or extra salt.'
      ]
    },
    {
      id: 'chicken-stirfry', title: 'Garlic chicken & mushroom rice skillet', meal: 'dinner', mins: 22, effort: 'easy',
      protein: '~38 g protein', workoutFit: true,
      babyNote: 'Finely chop soft cooked mushrooms and tender chicken strips with rice for {child} before adding soy sauce.',
      tip: 'Don’t crowd the mushrooms — give them 4 minutes untouched so they brown instead of getting soggy.',
      ingredients: [
        { name: 'chicken thighs', qty: 450, unit: 'g', cat: 'meat', shelfDays: 3 },
        { name: 'mushroom', qty: 200, unit: 'g', cat: 'produce', shelfDays: 4 },
        { name: 'rice', qty: 1.5, unit: 'cups', cat: 'pantry', shelfDays: 180 },
        { name: 'garlic', qty: 3, unit: 'cloves', cat: 'produce', shelfDays: 21 },
        { name: 'soy sauce', qty: 2, unit: 'tbsp', cat: 'pantry', shelfDays: 180 }
      ],
      steps: [
        'Cook rice first (or use leftover rice). Slice chicken and mushrooms.',
        'Heat 1 tbsp oil over medium-high heat and cook chicken 6 minutes until golden; set aside on a plate.',
        'Cook sliced mushrooms in the same pan 4–5 minutes until browned, then add garlic for 30 seconds.',
        'Return chicken to the pan, pull out {child}’s unsalted scoop, then toss with soy sauce and serve over rice.'
      ]
    },
    {
      id: 'tofu-veggie', title: 'Crispy pan tofu, sweet potato & greens bowl', meal: 'dinner', mins: 25, effort: 'easy',
      protein: '~26 g protein', workoutFit: false,
      babyNote: 'Soft cubes of lightly pan-seared unsalted tofu and mashed sweet potato are easy for {child} to pick up.',
      tip: 'Press tofu gently between paper towels for 2 minutes first — removing surface water makes it crisp right up.',
      ingredients: [
        { name: 'tofu', qty: 350, unit: 'g', cat: 'meat', shelfDays: 6 },
        { name: 'sweet potato', qty: 2, unit: 'pcs', cat: 'produce', shelfDays: 14 },
        { name: 'spinach', qty: 2, unit: 'cups', cat: 'produce', shelfDays: 4 },
        { name: 'rice', qty: 1, unit: 'cup', cat: 'pantry', shelfDays: 180 },
        { name: 'soy sauce', qty: 2, unit: 'tbsp', cat: 'pantry', shelfDays: 180 }
      ],
      steps: [
        'Cube tofu and pat dry. Microwave or boil diced sweet potato 8 minutes until tender.',
        'Pan-fry tofu in 1 tbsp oil over medium heat 3–4 minutes per side until lightly golden.',
        'Toss in spinach for 1 minute to wilt, take out {child}’s plain portion, then finish with soy sauce over rice.'
      ]
    },
    {
      id: 'snack-yogurt', title: 'Greek yogurt, banana & peanut butter', meal: 'snack', mins: 2, effort: 'quick',
      protein: '~18 g protein', workoutFit: true,
      babyNote: 'Serve plain yogurt with mashed banana and a thin swirl of smooth peanut butter for {child}.',
      tip: 'Great post-workout snack when dinner is still an hour away.',
      ingredients: [
        { name: 'greek yogurt', qty: 1, unit: 'cup', cat: 'dairy', shelfDays: 10 },
        { name: 'banana', qty: 1, unit: 'pcs', cat: 'produce', shelfDays: 5 },
        { name: 'peanut butter', qty: 1, unit: 'tbsp', cat: 'pantry', shelfDays: 120 }
      ],
      steps: ['Scoop yogurt into a bowl, slice banana on top, and swirl in peanut butter.']
    },
    {
      id: 'snack-eggs', title: 'Hard-boiled eggs & cucumber slices', meal: 'snack', mins: 12, effort: 'batch',
      protein: '~14 g protein', workoutFit: true,
      babyNote: 'Mash boiled egg yolk + white with a little yogurt or avocado for {child} so it isn’t dry; peel her cucumber and cut it into thin strips or tiny dice (round slices are a choking risk).',
      tip: 'Boil 6 eggs at once on Sunday and keep them in the fridge for 5 days of grab-and-go protein.',
      ingredients: [
        { name: 'eggs', qty: 2, unit: 'pcs', cat: 'dairy', shelfDays: 21 },
        { name: 'cucumber', qty: 0.5, unit: 'pcs', cat: 'produce', shelfDays: 6 }
      ],
      steps: [
        'Place eggs in a pot, cover with water, bring to a boil, then turn off heat, cover, and wait 10 minutes.',
        'Run under cold water for 2 minutes so they peel easily; slice cucumber alongside.'
      ]
    },
    // Filipino family dishes (everyday home versions, beginner steps)
    {
      id: 'tinola', title: 'Tinolang manok (chicken & ginger soup)', meal: 'dinner', mins: 35, effort: 'easy', filipino: true,
      words: [{ tl: 'manok', en: 'chicken' }, { tl: 'luya', en: 'ginger' }, { tl: 'sayote', en: 'chayote' }, { tl: 'malunggay', en: 'moringa leaves' }, { tl: 'sabaw', en: 'soup, broth' }, { tl: 'patis', en: 'fish sauce' }],
      protein: '~30 g protein', workoutFit: true,
      babyNote: 'Ladle {child}’s bowl before adding fish sauce: shred her chicken off the bone, mash the soft chayote, and leave out the ginger slices.',
      tip: 'Cook the ginger and garlic until they smell strong before the chicken goes in; that is where the flavour comes from.',
      ingredients: [
        { name: 'chicken thighs', qty: 5, unit: 'pcs', cat: 'meat', shelfDays: 3 },
        { name: 'ginger', qty: 1, unit: 'thumb', cat: 'produce', shelfDays: 21 },
        { name: 'onion', qty: 1, unit: 'pcs', cat: 'produce', shelfDays: 21 },
        { name: 'garlic', qty: 3, unit: 'cloves', cat: 'produce', shelfDays: 21 },
        { name: 'chayote', qty: 1, unit: 'pcs', cat: 'produce', shelfDays: 14 },
        { name: 'spinach', qty: 2, unit: 'cups', cat: 'produce', shelfDays: 4 },
        { name: 'fish sauce', qty: 1, unit: 'tbsp', cat: 'pantry', shelfDays: 365 }
      ],
      steps: [
        'Slice the ginger into thin coins, dice the onion and crush the garlic. Peel the chayote (sayote) and cut it into wedges.',
        'Heat 1 tbsp oil in a pot over medium heat. Cook ginger, onion and garlic for 2 minutes until they smell strong.',
        'Add the chicken and stir for 5 minutes until the outside turns white.',
        'Pour in 5 cups of water, bring to a boil, then simmer covered for 20 minutes.',
        'Add the chayote and simmer 5–8 minutes until a fork slides in easily. Stir in the spinach (or malunggay leaves) for the last minute.',
        'Take {child}’s portion out first, then season the pot with fish sauce (patis) and pepper to taste.'
      ]
    },
    {
      id: 'arroz-caldo', title: 'Arroz caldo (chicken rice porridge)', meal: 'breakfast', mins: 40, effort: 'batch', filipino: true,
      words: [{ tl: 'lugaw', en: 'rice porridge' }, { tl: 'bigas', en: 'uncooked rice' }, { tl: 'itlog', en: 'egg' }, { tl: 'bawang', en: 'garlic' }, { tl: 'luya', en: 'ginger' }],
      protein: '~22 g protein', workoutFit: false,
      babyNote: 'Arroz caldo is soft enough for {child} as it is: take her bowl before the fish sauce, shred the chicken finely, and pick out the ginger.',
      tip: 'Keep stirring now and then once it thickens so the rice doesn’t stick to the bottom. It thickens more as it cools: add hot water to loosen leftovers.',
      ingredients: [
        { name: 'rice', qty: 1, unit: 'cup', cat: 'pantry', shelfDays: 365 },
        { name: 'chicken thighs', qty: 3, unit: 'pcs', cat: 'meat', shelfDays: 3 },
        { name: 'ginger', qty: 1, unit: 'thumb', cat: 'produce', shelfDays: 21 },
        { name: 'onion', qty: 1, unit: 'pcs', cat: 'produce', shelfDays: 21 },
        { name: 'garlic', qty: 4, unit: 'cloves', cat: 'produce', shelfDays: 21 },
        { name: 'eggs', qty: 2, unit: 'pcs', cat: 'dairy', shelfDays: 21 },
        { name: 'fish sauce', qty: 1, unit: 'tbsp', cat: 'pantry', shelfDays: 365 }
      ],
      steps: [
        'Hard-boil the eggs (10 minutes in boiling water), then cool and peel them. Rinse the rice once.',
        'Heat 1 tbsp oil in a pot. Cook sliced ginger, diced onion and half the garlic for 2 minutes.',
        'Add the chicken and stir for 5 minutes, then add the rice and stir for 1 minute.',
        'Pour in 7 cups of water, bring to a boil, then simmer on low for 25–30 minutes, stirring now and then, until the rice is soft and thick.',
        'Meanwhile fry the rest of the garlic in a little oil until golden, for the top.',
        'Take {child}’s bowl out, then season the pot with fish sauce. Serve yours with halved eggs and fried garlic on top.'
      ]
    },
    {
      id: 'monggo', title: 'Ginisang monggo (mung bean stew)', meal: 'lunch', mins: 45, effort: 'batch', filipino: true,
      words: [{ tl: 'monggo', en: 'mung beans' }, { tl: 'kamatis', en: 'tomato' }, { tl: 'sibuyas', en: 'onion' }, { tl: 'bawang', en: 'garlic' }, { tl: 'ginisa', en: 'sautéed' }],
      protein: '~20 g protein', workoutFit: true,
      babyNote: 'The beans cook down soft and mashable: take {child}’s portion before the fish sauce and mash it a little with a fork.',
      tip: 'Mung beans need no soaking; they are done when they split open and turn creamy.',
      ingredients: [
        { name: 'mung beans', qty: 1, unit: 'cup', cat: 'pantry', shelfDays: 365 },
        { name: 'onion', qty: 1, unit: 'pcs', cat: 'produce', shelfDays: 21 },
        { name: 'garlic', qty: 3, unit: 'cloves', cat: 'produce', shelfDays: 21 },
        { name: 'tomato', qty: 2, unit: 'pcs', cat: 'produce', shelfDays: 5 },
        { name: 'spinach', qty: 2, unit: 'cups', cat: 'produce', shelfDays: 4 },
        { name: 'fish sauce', qty: 1, unit: 'tbsp', cat: 'pantry', shelfDays: 365 }
      ],
      steps: [
        'Rinse the mung beans, then simmer them in 5 cups of water for 30–35 minutes until they split and soften.',
        'In a pan, cook diced onion, garlic and chopped tomatoes in 1 tbsp oil for 4 minutes until soft.',
        'Stir the onion mix into the beans and simmer 5 more minutes. Add water if it gets too thick.',
        'Stir in the spinach (or malunggay) for the last minute.',
        'Take {child}’s portion out, then season the pot with fish sauce and pepper.'
      ]
    },
    {
      id: 'sinigang', title: 'Sinigang na baboy (sour pork soup)', meal: 'dinner', mins: 60, effort: 'batch', filipino: true,
      words: [{ tl: 'baboy', en: 'pork' }, { tl: 'maasim', en: 'sour' }, { tl: 'sampalok', en: 'tamarind' }, { tl: 'labanos', en: 'radish' }, { tl: 'sitaw', en: 'string beans' }, { tl: 'kangkong', en: 'water spinach' }],
      protein: '~28 g protein', workoutFit: true,
      babyNote: 'Take out soft pork and radish for {child} before the sour mix and fish sauce go in (the mix is salty), and cut them small.',
      tip: 'Simmer the pork low and slow until it is tender; the vegetables go in only at the end so they stay bright.',
      ingredients: [
        { name: 'pork shoulder', qty: 500, unit: 'g', cat: 'meat', shelfDays: 3 },
        { name: 'tomato', qty: 2, unit: 'pcs', cat: 'produce', shelfDays: 5 },
        { name: 'onion', qty: 1, unit: 'pcs', cat: 'produce', shelfDays: 21 },
        { name: 'radish', qty: 1, unit: 'pcs', cat: 'produce', shelfDays: 10 },
        { name: 'green beans', qty: 1, unit: 'cup', cat: 'produce', shelfDays: 5 },
        { name: 'kangkong', qty: 1, unit: 'bunch', cat: 'produce', shelfDays: 3 },
        { name: 'tamarind soup mix', qty: 1, unit: 'pack', cat: 'pantry', shelfDays: 365 },
        { name: 'fish sauce', qty: 1, unit: 'tbsp', cat: 'pantry', shelfDays: 365 }
      ],
      steps: [
        'Cut the pork into bite-size cubes. Quarter the tomatoes and onion; slice the radish (labanos) into rounds; cut the green beans short.',
        'Put the pork, tomatoes and onion in a pot with 8 cups of water. Bring to a boil and skim off the foam.',
        'Simmer covered on low for 40–45 minutes until the pork is tender.',
        'Add the radish and cook 5 minutes, then the green beans for 3 minutes.',
        'Take {child}’s portion out now. Then stir in the tamarind soup mix, add the kangkong (or spinach) for 1 minute, and season with fish sauce to taste.'
      ]
    },
    {
      id: 'adobo', title: 'Chicken adobo (adobong manok)', meal: 'dinner', mins: 45, effort: 'easy', filipino: true,
      words: [{ tl: 'manok', en: 'chicken' }, { tl: 'toyo', en: 'soy sauce' }, { tl: 'suka', en: 'vinegar' }, { tl: 'dahon ng laurel', en: 'bay leaves' }, { tl: 'paminta', en: 'pepper' }, { tl: 'kanin', en: 'cooked rice' }],
      protein: '~32 g protein', workoutFit: true,
      babyNote: 'Adobo sauce is salty: give {child} a little shredded chicken with plenty of plain rice, and only a spoon of the sauce.',
      tip: 'Let the vinegar boil for a few minutes before you stir it in; it softens the sharp smell.',
      ingredients: [
        { name: 'chicken thighs', qty: 5, unit: 'pcs', cat: 'meat', shelfDays: 3 },
        { name: 'garlic', qty: 6, unit: 'cloves', cat: 'produce', shelfDays: 21 },
        { name: 'soy sauce', qty: 0.33, unit: 'cup', cat: 'pantry', shelfDays: 365 },
        { name: 'vinegar', qty: 0.33, unit: 'cup', cat: 'pantry', shelfDays: 365 },
        { name: 'bay leaves', qty: 3, unit: 'pcs', cat: 'pantry', shelfDays: 365 },
        { name: 'rice', qty: 1.5, unit: 'cups', cat: 'pantry', shelfDays: 365 }
      ],
      steps: [
        'Start the rice. Crush the garlic.',
        'Brown the chicken in 1 tbsp oil, skin side down, for 5 minutes. Add the garlic for 1 minute.',
        'Add the soy sauce, the vinegar, the bay leaves, a few peppercorns or ground pepper, and 1 cup of water. Let it boil 3 minutes without stirring.',
        'Cover and simmer on low for 25–30 minutes, turning the chicken once, until it is cooked through and tender.',
        'Take the lid off and simmer 5 more minutes so the sauce thickens. Take out the bay leaves and serve over rice.'
      ]
    },
    {
      id: 'pancit', title: 'Pancit bihon (rice noodles with chicken & vegetables)', meal: 'lunch', mins: 30, effort: 'easy', filipino: true,
      words: [{ tl: 'bihon', en: 'thin rice noodles' }, { tl: 'repolyo', en: 'cabbage' }, { tl: 'karot', en: 'carrot' }, { tl: 'manok', en: 'chicken' }, { tl: 'kalamansi', en: 'calamansi lime' }],
      protein: '~24 g protein', workoutFit: true,
      babyNote: 'Cut {child}’s noodles short with kitchen scissors (long noodles are hard for her to manage) and take her portion before the last soy sauce.',
      tip: 'Soak the noodles in warm water first; in the pan they only need to drink up the broth.',
      ingredients: [
        { name: 'rice noodles', qty: 250, unit: 'g', cat: 'pantry', shelfDays: 365 },
        { name: 'chicken thighs', qty: 2, unit: 'pcs', cat: 'meat', shelfDays: 3 },
        { name: 'cabbage', qty: 2, unit: 'cups', cat: 'produce', shelfDays: 14 },
        { name: 'carrot', qty: 1, unit: 'pcs', cat: 'produce', shelfDays: 14 },
        { name: 'onion', qty: 1, unit: 'pcs', cat: 'produce', shelfDays: 21 },
        { name: 'garlic', qty: 3, unit: 'cloves', cat: 'produce', shelfDays: 21 },
        { name: 'low-sodium chicken broth', qty: 2, unit: 'cups', cat: 'pantry', shelfDays: 180 },
        { name: 'soy sauce', qty: 2, unit: 'tbsp', cat: 'pantry', shelfDays: 365 }
      ],
      steps: [
        'Soak the rice noodles (bihon) in warm water for 10 minutes, then drain. Slice the chicken thin; shred the cabbage; cut the carrot into thin sticks.',
        'Cook onion and garlic in 1 tbsp oil for 2 minutes, add the chicken and cook 5 minutes until white all through.',
        'Add the carrot and cabbage and stir for 2 minutes.',
        'Pour in the broth and 1 tbsp soy sauce, bring to a boil, then add the noodles and toss for 3–4 minutes until the liquid is soaked up.',
        'Take {child}’s portion out, then season the rest with the last soy sauce and a squeeze of calamansi or lemon.'
      ]
    }
  ];

  var RECIPE_BY = {};
  RECIPES.forEach(function (r) { RECIPE_BY[r.id] = r; });
  var SOUP_IDS = ['tinola', 'arroz-caldo', 'lentil-soup'];
  var SOUP_SHORT = { 'tinola': 'Tinola soup', 'arroz-caldo': 'Arroz caldo', 'lentil-soup': 'Red lentil soup' };
  var SERVING_MODES = ['2+baby', '3+baby'];
  var GAP_TIPS = {
    kcal: 'Add hearty carbs or healthy fats (rice, oats, avocado, peanut butter, olive oil).',
    pro:  'Add eggs, chicken, tuna, salmon, Greek yogurt, lentils, or tofu.',
    carb: 'Add rice, oats, sweet potato, pasta, fruit, or whole-grain toast.',
    fat:  'Add avocado, peanut butter, olive oil, salmon, or full-fat yogurt.',
    fib:  'Add rolled oats, red lentils, monggo, broccoli, berries, or leafy greens.',
    iron: 'Add spinach, red lentils, monggo, beef, or fortified oats.',
    ca:   'Add Greek yogurt, milk, cheddar cheese, firm tofu, or leafy greens.',
    vitc: 'Add broccoli, tomatoes, berries, cabbage, or calamansi / citrus.',
    k:    'Add banana, sweet potato, potato, avocado, spinach, or lentils.'
  };

  function servingMode(state) {
    // who's eating (the planner's people, Week › Who's eating) decides it once he has set them; else the old setting
    var pl = state && state.planner;
    if (pl && Array.isArray(pl.people) && pl.people.length) {
      var adults = pl.people.filter(function (p) { return p && p.eats !== false && /^(adult-m|adult-f|teen)$/.test(p.kind); }).length;
      return adults >= 3 ? '3+baby' : '2+baby';
    }
    return state && state.prefs && state.prefs.servings === '3+baby' ? '3+baby' : '2+baby';
  }
  // 684: "cook smaller" (he chose it after dinners kept leaving 2+ servings): every planned meal at about 3/4
  var SMALLER = 0.75;
  function cookSmaller(state) { return !!(state && state.prefs && state.prefs.smaller === true); }
  function servingScale(state) {
    return (servingMode(state) === '3+baby' ? 1.5 : 1) * (cookSmaller(state) ? SMALLER : 1);
  }
  /* 834: portions that learn: a planned dish whose last two times cooked both had 2+ servings left over ("Any left
     over?") is cooked at 3/4 (that meal only; not when the whole plan is already smaller, and not a batch or leftovers
     meal). Worked out from the fridge list each time, so a time with nothing left brings it back to full size. */
  function dishSmaller(state, slot) {
    if (!slot || slot.status !== 'planned' || slot.leftover || slot.cookDays > 1 || cookSmaller(state)) return false;
    var t = norm(String(slot.title || '').replace(/^Leftovers:\s*/i, ''));
    var cooked = state && state.planner && Array.isArray(state.planner.cooked) ? state.planner.cooked : [];
    if (!t) return false;
    if (dishChosenSmaller(state, slot.title)) return true; // 840: he tapped "Cook it smaller" for this dish
    var last = cooked.filter(function (c) { return c && typeof c.left0 === 'number' && isDate(c.made) && norm(String(c.title || '')) === t; })
      .sort(function (a, b) { return a.made < b.made ? 1 : a.made > b.made ? -1 : 0; }).slice(0, 2);
    return last.length === 2 && last.every(function (c) { return c.left0 >= 2; });
  }
  // 840: dishes he chose to cook at 3/4 (planner.smallerDishes, from the fridge card's "Cook it smaller")
  function dishChosenSmaller(state, title) {
    var t = norm(String(title || '').replace(/^Leftovers:\s*/i, ''));
    var l = state && state.planner && Array.isArray(state.planner.smallerDishes) ? state.planner.smallerDishes : [];
    return !!t && l.some(function (x) { return norm(x) === t; });
  }
  function batchMode(state) {
    return !!(state && state.prefs && state.prefs.batch);
  }
  function setPrefs(state, patch) {
    if (!state || !patch || typeof patch !== 'object') return;
    var cur = { servings: servingMode(state), batch: batchMode(state) };
    if (cookSmaller(state)) cur.smaller = true;
    if (SERVING_MODES.indexOf(patch.servings) >= 0) cur.servings = patch.servings;
    if (typeof patch.batch === 'boolean') cur.batch = patch.batch;
    if (patch.smaller === true) cur.smaller = true; else if (patch.smaller === false) delete cur.smaller;
    if (cur.servings === '2+baby' && !cur.batch && !cur.smaller) delete state.prefs;
    else state.prefs = cur;
  }
  function addPlanChat(state, role, text, now) {
    if (!state || !state.plan || (role !== 'user' && role !== 'ai')) return null;
    var msg = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 500);
    if (!msg) return null;
    if (!Array.isArray(state.plan.chat)) state.plan.chat = [];
    var rec = { role: role, text: msg, at: (now || new Date()).toISOString() };
    state.plan.chat.push(rec);
    if (state.plan.chat.length > 10) state.plan.chat = state.plan.chat.slice(-10);
    return rec;
  }
  function clearPlanChat(state) {
    if (state && state.plan) delete state.plan.chat;
  }

  function defaults() {
    return {
      pantry: [],      // {id, name, qty, unit, status:'plenty'|'low'|'out', expires:YYYY-MM-DD|null, cat, added, updated}
      plan: { week: null, days: {}, note: '', source: 'offline', updated: null },
      bought: {},      // weekKey -> { normName: true }
      logs: [],        // {id, at, date, who:'me'|'child', meal, text, portion?, tags?, offered?, ate?, note?}
      aiRecipes: {},   // id -> {id, title, meal, mins, protein, babyNote, tip, ingredients, steps}
      lastPhoto: null  // {at, summary, items:[...]}
    };
  }

  var idSeq = 0;
  function newId(pfx, now) { return (pfx || 'c') + (now ? now.getTime() : Date.now()).toString(36) + '-' + (++idSeq); }
  function norm(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function stem(s) {
    var w = norm(s);
    if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
    if (w.endsWith('es') && w.length > 4) return w.slice(0, -2);
    if (w.endsWith('s') && w.length > 3 && !w.endsWith('ss')) return w.slice(0, -1);
    return w;
  }
  /* An amount as a person reads it on a recipe or a shop list (557): whole counts for things you count (rounded up:
     4.5 eggs -> 5), no "pcs" ("1 egg", "6 bananas"), kg / L from 1000 g / ml, kitchen fractions for cups and spoons
     ("¾ cup", "1½ cups"), cups of milk also in litres. Returns the text before the name, the name (singular for one
     piece) and the whole line. Display only: the stored qty stays as it was. */
  var COUNT_UNITS = { pcs: '', pc: '', piece: '', pieces: '', '': '', whole: '', clove: 'clove', cloves: 'clove', slice: 'slice', slices: 'slice',
    head: 'head', heads: 'head', can: 'can', cans: 'can', tin: 'tin', tins: 'tin', jar: 'jar', jars: 'jar', pack: 'pack', packs: 'pack',
    packet: 'packet', packets: 'packet', bag: 'bag', bags: 'bag', bunch: 'bunch', bunches: 'bunch', box: 'box', boxes: 'box', bottle: 'bottle', bottles: 'bottle',
    carton: 'carton', cartons: 'carton', loaf: 'loaf', loaves: 'loaf', stalk: 'stalk', stalks: 'stalk', sprig: 'sprig', sprigs: 'sprig', thumb: 'thumb', thumbs: 'thumb' };
  var SPOON_UNITS = { cup: 'cup', cups: 'cup', c: 'cup', tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp', tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp' };
  var FRAC = [[0, ''], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'], [1, '']];
  var SPOON_TSP = { cup: 48, tbsp: 3, tsp: 1 };
  var LB_UNITS = { lb: 1, lbs: 1, pound: 1, pounds: 1 }, OZ_UNITS = { oz: 1, ounce: 1, ounces: 1 };
  // q rounded to the nearest 1/steps (4: quarters, 2: halves) as "1½"; never 0
  function quarterText(q, steps) {
    var r = Math.max(1 / steps, Math.round(q * steps) / steps), whole = Math.floor(r + 1e-9), part = Math.round((r - whole) * 4);
    return (whole ? String(whole) : '') + ['', '¼', '½', '¾'][part];
  }
  function plural(u) { return /(ch|sh|x|s)$/.test(u) ? u + 'es' : u.replace(/f$/, 've') + 's'; }
  function singular(name) {
    // the food word before a comma or bracket: "onions (medium)" -> "onion (medium)", "sweet potatoes" -> "sweet potato"
    var m = /^([^,(]*?)(\s*[,(].*)?$/.exec(String(name || '')), head = m[1], rest = m[2] || '';
    var w = /(\S+)$/.exec(head);
    if (!w) return name;
    var word = w[1], one = word;
    if (/(us|ss|is)$|molasses$/i.test(word)) one = word; // hummus, asparagus, couscous, molasses: not plurals
    else if (/(lea|loa|hal)ves$/i.test(word)) one = word.slice(0, -3) + 'f';
    else if (/ies$/i.test(word) && word.length > 4) one = word.slice(0, -3) + 'y';
    else if (/(tomato|potato|mango|avocado)es$/i.test(word)) one = word.slice(0, -2);
    else if (/(ches|shes|xes|sses)$/i.test(word)) one = word.slice(0, -2);
    else if (/[^s]s$/i.test(word) && word.length > 3) one = word.slice(0, -1);
    return head.slice(0, head.length - word.length) + one + rest;
  }
  function trimNum(n, dp) { var f = Math.pow(10, dp); return String(Math.round(n * f) / f); }
  function fracText(q) {
    var whole = Math.floor(q + 1e-9), part = q - whole, best = FRAC[0], d = 9;
    FRAC.forEach(function (f) { if (Math.abs(part - f[0]) < d) { d = Math.abs(part - f[0]); best = f; } });
    if (best[0] === 1) { whole++; best = FRAC[0]; }
    if (!whole && !best[1]) best = FRAC[1]; // a pinch of something is still ¼, never 0
    return { text: (whole ? String(whole) : '') + best[1], value: whole + best[0] };
  }
  function fmtQty(qty, unit, name, opts) {
    var q = +qty, u = String(unit || '').trim(), lu = u.toLowerCase(), nm = String(name || '');
    if (!(q > 0) || !isFinite(q)) return { amount: '', name: nm, text: nm };
    // 578: a name Claude wrote with its amount in it ("2 medium carrots", "1 can tuna") isn't counted twice;
    // 581: but "2% milk", "3.25% milk", "5-spice powder" start with a grade, not an amount ("2-3 carrots" is one)
    if (/^\s*(\d+(?:[.,\/]\d+)?(?![\d.,\/]|\s*%|-[a-z])|[¼½¾⅓⅔]|a |an |one |two |three |half )/i.test(nm)) return { amount: '', name: nm, text: nm };
    // 605: strip trailing "x2" / "(x2)" when we already have a computed amount, so neither recipes nor the shop list print "4 salmon fillets x2"
    // 629: only an x after a space or '(' ("Weetabix 2" / "Chex 3" keep their names)
    var stripped = nm.replace(/(?:\s+\(?|\()\s*[x×]\s*\d{1,3}\s*\)?\s*$/i, '').trim();
    if (stripped) nm = stripped;
    var amount, note = '';
    if (Object.prototype.hasOwnProperty.call(COUNT_UNITS, lu)) {
      // what's in the fridge is as it is (half a cabbage); recipes and the shop list round up to whole ones
      var n = opts && opts.exact ? Math.round(q * 100) / 100 : Math.max(1, Math.ceil(q - 0.05)), one = COUNT_UNITS[lu];
      if (!one) { if (n === 1) nm = singular(nm); amount = String(n); }
      else amount = n + ' ' + (n === 1 ? one : plural(one));
    } else if (lu === 'g' || lu === 'ml') {
      var big = lu === 'g' ? 'kg' : 'L';
      var small = q < 20 ? Math.max(1, Math.round(q)) : q < 100 ? Math.round(q / 5) * 5 : Math.round(q / 10) * 10;
      if (q >= 1000 || small >= 1000) amount = trimNum(q / 1000, q >= 10000 ? 0 : (Math.round(q / 10) % 10 ? 2 : 1)) + ' ' + big;
      else amount = small + ' ' + lu;
    } else if (LB_UNITS[lu] || OZ_UNITS[lu]) {
      // 630: pounds and ounces as a shop list says them: 16 oz -> 1 lb, 0.5 lb -> ½ lb, 2 lbs -> 2 lb
      var oz = LB_UNITS[lu] ? q * 16 : q;
      if (opts && opts.exact) amount = trimNum(q, 2) + ' ' + (LB_UNITS[lu] ? 'lb' : 'oz');
      else if (oz >= 16 - 1e-9 || (LB_UNITS[lu] && oz >= 4)) amount = quarterText(oz / 16, 4) + ' lb';
      else amount = Math.max(1, Math.round(oz)) + ' oz';
    } else if (lu === 'kg' || lu === 'l') {
      amount = trimNum(q, 2) + ' ' + u;
    } else if (SPOON_UNITS[lu] && !(opts && opts.exact) && (SPOON_UNITS[lu] !== 'cup' || q < 0.25)) {
      // 634: small spoon amounts in the spoon you'd use: ⅓ tbsp -> 1 tsp, 3 tsp -> 1 tbsp, a scaled 0.1 tsp -> a pinch
      var tsp = q * SPOON_TSP[SPOON_UNITS[lu]];
      if (tsp < 0.2) { amount = 'a pinch'; return { amount: amount, name: nm, text: 'a pinch of ' + nm }; }
      if (tsp < 3 - 1e-9) amount = quarterText(tsp, 4) + ' tsp';
      else amount = quarterText(tsp / 3, 2) + ' tbsp';
    } else if (SPOON_UNITS[lu]) {
      var su = SPOON_UNITS[lu], ft = fracText(q), many = ft.value > 1 && su === 'cup';
      amount = ft.text + ' ' + (many ? 'cups' : su);
      if (su === 'cup' && q >= 4 && /milk/i.test(nm)) note = ' (about ' + trimNum(q * 0.24, 1) + ' L)';
    } else {
      amount = trimNum(q, 2) + (u ? ' ' + u : '');
    }
    return { amount: amount, name: nm + note, text: amount + ' ' + nm + note };
  }
  var CUTS = ['thighs', 'breasts', 'drumsticks', 'wings', 'legs', 'fillets', 'mince', 'strips', 'pieces', 'chunks', 'cubes', 'florets', 'leaves', 'slices', 'steaks', 'boneless', 'skinless', 'cloves', 'bulbs', 'heads', 'cans', 'tins', 'jars', 'packs', 'bags', 'bunches', 'shoulder', 'belly', 'loin', 'tenderloin', 'chops', 'ribs'].map(stem);
  var CUT_SET = {};
  CUTS.forEach(function (w) { CUT_SET[w] = true; });
  // a word before a food that makes it a different food: peanut butter, sweet potato, oat milk, cream cheese, bell
  // pepper, egg noodles (but "sweet onion", "corn tortillas", "baking potatoes" are still onion, tortilla, potato)
  var OTHER_FOOD = { butter: ['peanut', 'almond', 'cashew', 'nut', 'apple', 'cocoa', 'shea'], milk: ['oat', 'soy', 'rice', 'almond', 'coconut', 'cashew'],
    potato: ['sweet'], cheese: ['cream'], cream: ['sour', 'ice'], pepper: ['bell', 'chili', 'chilli', 'hot', 'sweet'], noodle: ['egg', 'rice'],
    onion: ['green', 'spring'], water: ['coconut'],
    flour: ['corn', 'rice', 'almond', 'coconut'], sugar: ['icing'], sauce: ['fish', 'soy', 'oyster', 'hot', 'tomato'] };
  var OTHER_FOOD_SET = {};
  Object.keys(OTHER_FOOD).forEach(function (k) {
    var m = OTHER_FOOD_SET[k] = {};
    OTHER_FOOD[k].forEach(function (w) { m[w] = true; });
  });
  // the names a food goes by: "sitaw / long beans" is either; "patis (fish sauce)" is also fish sauce (585)
  // 593: the shopping list compares every ingredient with every fridge item: names are worked out once per text
  var namesCache = {}, namesCount = 0;
  function foodNames(x) {
    var str = String(x || '');
    if (Object.prototype.hasOwnProperty.call(namesCache, str)) return namesCache[str];
    if (++namesCount > 3000) { namesCache = {}; namesCount = 1; }
    return (namesCache[str] = foodNamesOf(str));
  }
  // 851: the same food under another name (from his fridge list: "daikon" is sinigang's radish, "spaghetti" is pasta)
  var FOOD_ALIAS = { daikon: 'radish', 'daikon radish': 'radish', labanos: 'radish', 'white radish': 'radish',
    spaghetti: 'pasta', spaghettini: 'pasta', penne: 'pasta', macaroni: 'pasta', 'elbow macaroni': 'pasta', fusilli: 'pasta',
    rotini: 'pasta', linguine: 'pasta', fettuccine: 'pasta', rigatoni: 'pasta', sayote: 'chayote', pechay: 'bok choy' };
  function foodNamesOf(str) {
    // "onion, diced" / "garlic (minced)" / "tomatoes - diced" / "salmon fillets x2" are onion, garlic, tomato, salmon
    var head = str.split(/[,(]|\s[-–—]\s/)[0].replace(/\s+[x×]\s*\d+\s*$/i, '');
    var main = head.split('/').map(function (w) { return w.trim(); }).filter(Boolean);
    var br = [];
    if (str.indexOf('(') >= 0) str.replace(/\(([^()]*)\)/g, function (_, w) { w.split('/').forEach(function (v) { if (v.trim()) br.push(v.trim()); }); return ''; });
    if (!main.length) main = [head];
    // 851: an alias counts like a name in brackets ("daikon" is also "radish"), so it matches the other's main name only
    for (var mi = 0; mi < main.length; mi++) {
      var nw = nameWords(main[mi]);
      var al = FOOD_ALIAS[nw.n] || FOOD_ALIAS[nw.s];
      if (al && br.indexOf(al) < 0) br.push(al);
    }
    return { main: main, other: br };
  }
  function sameFood(a, b) {
    if (a === b) return true;
    var fa = foodNames(a), fb = foodNames(b), am = fa.main, ao = fa.other, bm = fb.main, bo = fb.other;
    // a name in brackets only matches the other's main name, so "salt (optional)" and "pepper (optional)" stay apart
    for (var i = 0; i < am.length; i++) {
      var x = am[i];
      for (var j = 0; j < bm.length; j++) if (sameName(x, bm[j])) return true;
      for (var k = 0; k < bo.length; k++) if (sameName(x, bo[k])) return true;
    }
    for (var m = 0; m < ao.length; m++) {
      var y = ao[m];
      for (var n = 0; n < bm.length; n++) if (sameName(y, bm[n])) return true;
    }
    return false;
  }
  var wordCache = {}, wordCount = 0;
  function nameWords(x) { // {n: normalised, s: its stem, w: its words' stems}, once per text
    if (Object.prototype.hasOwnProperty.call(wordCache, x)) return wordCache[x];
    if (++wordCount > 3000) { wordCache = {}; wordCount = 1; }
    var n = norm(x);
    return (wordCache[x] = { n: n, s: stem(n), w: n ? n.split(' ').map(stem) : [] });
  }
  function sameName(a, b) {
    if (a === b) return true;
    var A = nameWords(a), B = nameWords(b), na = A.n, nb = B.n;
    if (!na || !nb) return false;
    if (na === nb || A.s === B.s) return true;
    // whole words: the shorter name inside the longer one, with only describing words before it ("red lentils",
    // "ground beef", "boneless chicken") and only a cut or part after it ("chicken thighs", "broccoli florets"). So
    // "peanut butter" is not butter, "sweet potato" not potato, "chicken broth" not chicken, "tomato sauce" not tomato.
    var wa = A.w, wb = B.w;
    var lng = wa.length >= wb.length ? wa : wb, sht = lng === wa ? wb : wa, n = sht.length;
    // blueberries, strawberries ... are berries
    if (n === 1 && (sht[0] === 'berry' && /berry$/.test(lng[lng.length - 1]) || lng.length === 1 && lng[0] === 'berry' && /berry$/.test(sht[0]))) return true;
    if (lng.length === n) return false;
    var head = sht[n - 1], other = OTHER_FOOD_SET[head];
    for (var i = 0; i + n <= lng.length; i++) {
      var eq = true;
      for (var k = 0; k < n; k++) if (lng[i + k] !== sht[k]) { eq = false; break; }
      if (!eq) continue;
      if (other) {
        var bad = false;
        for (var bi = 0; bi < i; bi++) if (other[lng[bi]]) { bad = true; break; }
        if (bad) continue;
      }
      var cutsOk = true;
      for (var ai = i + n; ai < lng.length; ai++) if (!CUT_SET[lng[ai]]) { cutsOk = false; break; }
      if (cutsOk) return true;
    }
    return false;
  }

  function weekStartDate(now) {
    now = now || new Date();
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  }
  function weekDays(now) {
    var ws = weekStartDate(now), out = [];
    for (var i = 0; i < 7; i++) out.push(iso(new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + i)));
    return out;
  }

  function recipeById(state, id) {
    if (!id) return null;
    if (RECIPE_BY[id]) return RECIPE_BY[id];
    if (state && state.aiRecipes && state.aiRecipes[id]) return state.aiRecipes[id];
    return null;
  }

  /* ---- Fridge & pantry ---- */
  function daysUntilExpiry(item, now) {
    if (!item || !isDate(item.expires)) return null;
    var t = iso(now || new Date());
    var a = item.expires.split('-'), b = t.split('-');
    return Math.round((Date.UTC(+a[0], +a[1] - 1, +a[2]) - Date.UTC(+b[0], +b[1] - 1, +b[2])) / 864e5);
  }

  function addPantryItem(state, item, now) {
    now = now || new Date();
    var name = String(item && item.name || '').trim().slice(0, 80);
    if (!name) return null;
    var cat = CATS.indexOf(item.cat) >= 0 ? item.cat : 'produce';
    var qty = item.qty != null && item.qty !== '' && isFinite(+item.qty) && +item.qty > 0 ? Math.round(+item.qty * 100) / 100 : null;
    var unit = String(item.unit || '').trim().slice(0, 20);
    var status = STATUS.indexOf(item.status) >= 0 ? item.status : 'plenty';
    var expires = null;
    if (isDate(item.expires)) expires = item.expires;
    else if (item.expiresInDays != null && isFinite(+item.expiresInDays) && +item.expiresInDays >= 0) {
      expires = addDays(iso(now), Math.min(365, Math.round(+item.expiresInDays)));
    } else if (item.expires !== null) {
      var sd = guessShelfDays(name, cat);
      if (sd <= 30) expires = addDays(iso(now), sd);
    }
    var ts = now.toISOString();
    // update existing item if same normalized name exists
    var existing = (state.pantry || []).filter(function (x) { return norm(x.name) === norm(name); })[0];
    if (existing) {
      if (qty != null) existing.qty = qty;
      if (unit) existing.unit = unit;
      existing.status = status;
      if (status !== 'out') delete existing.rebuy; // 747: back in stock
      if (expires !== null) existing.expires = expires;
      if (cat === 'frozen' && existing.cat !== 'frozen') existing.frozenOn = iso(now); // 770: into the freezer today
      if (cat !== 'frozen') delete existing.frozenOn;
      delete existing.thawed;
      existing.cat = cat;
      existing.updated = ts;
      return existing;
    }
    var rec = { id: newId('p', now), name: name, qty: qty, unit: unit, status: status, expires: expires, cat: cat, added: ts, updated: ts };
    state.pantry.push(rec);
    if (state.pantry.length > 150) state.pantry.splice(0, state.pantry.length - 150);
    return rec;
  }

  function updatePantryStatus(state, id, status, now) {
    if (STATUS.indexOf(status) < 0) return null;
    var it = (state.pantry || []).filter(function (x) { return x.id === id; })[0];
    if (!it) return null;
    it.status = status;
    if (status === 'out') it.qty = 0;
    if (status === 'plenty') delete it.rebuy; // 747: back in stock, off the shopping list
    it.updated = (now || new Date()).toISOString();
    return it;
  }
  /* 770: "Move to fridge to thaw": a frozen item goes to its fridge shelf (cat, e.g. CookVoice.guessCat) with a 2-day
     eat-by; what it was is kept so "Back in the freezer" can undo it the same day. */
  function thawPantryItem(state, id, cat, now) {
    now = now || new Date();
    var it = (state.pantry || []).filter(function (x) { return x && x.id === id; })[0];
    if (!it || it.cat !== 'frozen') return null;
    it.thawed = { on: iso(now), exp: isDate(it.expires) ? it.expires : null, fo: frozenOn(it) };
    it.cat = CATS.indexOf(cat) >= 0 && cat !== 'frozen' ? cat : 'produce';
    it.expires = addDays(iso(now), 2);
    delete it.frozenOn;
    it.updated = now.toISOString();
    return it;
  }
  function refreezePantryItem(state, id, now) {
    var it = (state.pantry || []).filter(function (x) { return x && x.id === id; })[0];
    if (!it || !it.thawed) return null;
    it.cat = 'frozen';
    it.expires = it.thawed.exp;
    if (it.thawed.fo) it.frozenOn = it.thawed.fo;
    delete it.thawed;
    it.updated = (now || new Date()).toISOString();
    return it;
  }
  /* 754: an Out or Low item on the shopping list or not ("Add to shopping list" / "Don't need it") */
  function setRebuy(state, id, on, now) {
    var it = (state.pantry || []).filter(function (x) { return x && x.id === id; })[0];
    if (!it || (on && it.status === 'plenty')) return null;
    if (on) it.rebuy = true; else delete it.rebuy;
    it.updated = (now || new Date()).toISOString();
    return it;
  }

  function removePantryItem(state, id) {
    var n0 = (state.pantry || []).length;
    state.pantry = (state.pantry || []).filter(function (x) { return x.id !== id; });
    return state.pantry.length !== n0;
  }

  /* Active (not 'out') pantry items sorted by soonest expiry first. */
  function expiringSoon(state, now, maxDays) {
    maxDays = maxDays == null ? 4 : maxDays;
    return (state.pantry || []).filter(function (x) {
      if (!x || x.status === 'out') return false;
      var d = daysUntilExpiry(x, now);
      return d != null && d <= maxDays;
    }).map(function (x) {
      return { item: x, daysLeft: daysUntilExpiry(x, now) };
    }).sort(function (a, b) { return a.daysLeft - b.daysLeft || (a.item.name < b.item.name ? -1 : 1); });
  }

  /* 770: the day an item went into the freezer (set when it goes back in; else the day it was added). */
  function frozenOn(item) {
    if (!item) return null;
    if (isDate(item.frozenOn)) return item.frozenOn;
    var t = item.added ? new Date(item.added) : null;
    return t && !isNaN(t) ? iso(t) : null;
  }
  /* 770: Frozen shelf: frozen items come after the fridge's dated ones, oldest frozen first (eat those first), not by
     an eat-by countdown. */
  function sortedPantry(state, now) {
    return (state.pantry || []).slice().sort(function (a, b) {
      var ao = a.status === 'out' ? 1 : 0, bo = b.status === 'out' ? 1 : 0;
      if (ao !== bo) return ao - bo;
      var fa = a.cat === 'frozen' ? 1 : 0, fb = b.cat === 'frozen' ? 1 : 0;
      if (fa !== fb) return fa - fb;
      if (fa) {
        var oa = frozenOn(a) || '9999', ob = frozenOn(b) || '9999';
        if (oa !== ob) return oa < ob ? -1 : 1;
        return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
      }
      var da = daysUntilExpiry(a, now), db = daysUntilExpiry(b, now);
      var sa = da == null ? 9999 : da, sb = db == null ? 9999 : db;
      return sa - sb || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    });
  }

  /* Match recipes against soon-to-spoil fridge items so perishables get used fast. */
  function matchExpiring(state, now, max) {
    var soon = expiringSoon(state, now, 5);
    if (!soon.length) return [];
    return RECIPES.map(function (r) {
      var hits = [];
      (r.ingredients || []).forEach(function (ing) {
        soon.forEach(function (s) {
          if (sameFood(ing.name, s.item.name) && hits.indexOf(s.item.name) < 0) hits.push(s.item.name);
        });
      });
      return { recipe: r, hits: hits, score: hits.length };
    }).filter(function (x) { return x.score > 0; })
      .sort(function (a, b) { return b.score - a.score || a.recipe.mins - b.recipe.mins; })
      .slice(0, max || 4);
  }

  /* Deduct a recipe's ingredients from state.pantry when he marks a meal "Made it ✓".
     Returns { updated: [{ name, before, after }] } so the UI can show what changed. */
  function deductRecipe(state, recipeId, now) {
    var r = recipeById(state, recipeId);
    if (!r || !Array.isArray(r.ingredients)) return { updated: [] };
    var ts = (now || new Date()).toISOString(), updated = [];
    r.ingredients.forEach(function (ing) {
      var p = (state.pantry || []).filter(function (x) { return x && x.status !== 'out' && sameFood(x.name, ing.name); })[0];
      if (!p) return;
      var before = p.qty != null ? (p.qty + (p.unit ? ' ' + p.unit : '')) : p.status;
      if (p.qty != null && ing.qty > 0 && (!p.unit || !ing.unit || stem(p.unit) === stem(ing.unit))) {
        var left = Math.max(0, Math.round((p.qty - ing.qty) * 100) / 100);
        p.qty = left;
        if (left <= 0) p.status = 'out';
        else if (left <= ing.qty) p.status = 'low';
      } else {
        p.status = p.status === 'plenty' ? 'low' : 'out';
      }
      p.updated = ts;
      var after = p.status === 'out' ? 'used up' : (p.qty != null ? (p.qty + (p.unit ? ' ' + p.unit : '') + (p.status === 'low' ? ' (low)' : '')) : p.status);
      updated.push({ name: p.name, before: before, after: after });
    });
    return { updated: updated };
  }

  /* Merge AI photo-scan items into pantry (non-destructive: updates matched items, adds new ones). */
  function applyPhotoScan(state, items, now) {
    now = now || new Date();
    var added = 0, updated = 0;
    (Array.isArray(items) ? items : []).forEach(function (x) {
      if (!x || typeof x.name !== 'string' || !x.name.trim()) return;
      var existed = (state.pantry || []).some(function (p) { return norm(p.name) === norm(x.name); });
      var rec = addPantryItem(state, {
        name: x.name,
        qty: x.qty,
        unit: x.unit || '',
        status: STATUS.indexOf(x.status) >= 0 ? x.status : 'plenty',
        cat: CATS.indexOf(x.cat) >= 0 ? x.cat : 'produce',
        expiresInDays: x.expiresInDays != null && isFinite(+x.expiresInDays) ? +x.expiresInDays : undefined
      }, now);
      if (rec) { if (existed) updated++; else added++; }
    });
    return { added: added, updated: updated };
  }

  /* ---- Weekly meal plan ---- */
  /* 833: 27-30 Dec, after the Christmas feast: lunch and dinner are kept light (leftovers first, then quick meals). */
  function lightDay(d) { var md = String(d || '').slice(5); return isDate(d) && md >= '12-27' && md <= '12-30'; }
  /* 842: or a day he marked "Light day" on the Week page (planner.days[d].light) */
  function isLightDay(state, d) {
    var pd = state && state.planner && state.planner.days && state.planner.days[d];
    return lightDay(d) || !!(pd && pd.light === true);
  }
  /* 842: a day just marked light: its planned lunch and dinner (not one he marked, a batch, leftovers or Claude's own
     recipe) become quick meals (30 min or less; 20 or less first), unless they already are. Returns how many changed. */
  function lightenDay(state, d) {
    var days = state && state.plan && state.plan.days, day = days && days[d], n = 0;
    if (!day) return 0;
    var used = {};
    Object.keys(days).forEach(function (x) { MEALS.forEach(function (m) { var s = days[x] && days[x][m]; if (s && s.recipeId) used[s.recipeId] = (used[s.recipeId] || 0) + 1; }); });
    ['lunch', 'dinner'].forEach(function (meal) {
      var cur = day[meal];
      if (!cur || cur.status !== 'planned' || cur.marked || cur.leftover || cur.cookDays > 1 || /^ai-/.test(cur.recipeId || '')) return;
      var r = recipeById(state, cur.recipeId);
      if (r && r.mins <= 30) { cur.light = true; return; }
      var pool = RECIPES.filter(function (x) { return x.meal === meal && x.mins <= 30; });
      if (!pool.length) return;
      pool.sort(function (a, b) { return scoreRecipe(b, [], false, used, true) - scoreRecipe(a, [], false, used, true) || RECIPES.indexOf(a) - RECIPES.indexOf(b); });
      var pick = pool[0];
      used[pick.id] = (used[pick.id] || 0) + 1;
      day[meal] = { recipeId: pick.id, title: pick.title, status: 'planned', note: '', light: true };
      n++;
    });
    return n;
  }
  function scoreRecipe(r, soonNames, wantProtein, usedCounts, light) {
    var s = 0;
    if (light) s += (r.mins <= 20 ? 3 : 0) - (r.mins > 30 ? 8 : 0);
    (r.ingredients || []).forEach(function (ing) {
      soonNames.forEach(function (n, idx) {
        if (sameFood(ing.name, n)) s += (idx < 2 ? 6 : 4); // soonest-expiring items win strongest boost
      });
    });
    if (wantProtein && r.workoutFit) s += 3;
    if (wantProtein && r.mins >= 45) s -= 4; // a workout day is no day for an hour at the stove
    s -= (usedCounts[r.id] || 0) * 5; // encourage variety across the week
    return s;
  }

  /* Ensure the current Mon-Sun week has a beginner-friendly plan (preserving made/mama/custom slots). */
  function ensureWeekPlan(state, now, opts) {
    now = now || new Date();
    opts = opts || {};
    var days = weekDays(now), wk = days[0];
    // an earlier week (a log day in the past, a clock set back) never replaces the week already planned
    if (state.plan && isDate(state.plan.week) && state.plan.week > wk) return state.plan;
    var fresh = !state.plan || state.plan.week !== wk;
    if (fresh) {
      state.plan = { week: wk, days: {}, note: '', source: 'offline', updated: now.toISOString() };
    }
    var soonNames = expiringSoon(state, now, 4).map(function (x) { return x.item.name; });
    var used = {};
    days.forEach(function (d) {
      var slot = state.plan.days[d];
      if (!slot) return;
      MEALS.forEach(function (m) { if (slot[m] && slot[m].recipeId) used[slot[m].recipeId] = (used[slot[m].recipeId] || 0) + 1; });
    });
    var todayIso = iso(now), p0 = wk.split('-'), weekNo = Math.round(Date.UTC(+p0[0], +p0[1] - 1, +p0[2]) / (7 * 864e5)); // a different order each week
    var useBatch = batchMode(state);
    if (useBatch) {
      // Multi-day batch cooking: cook 3 dinners (Mon-Wed, Thu-Fri, Sat-Sun) and 3 lunches (Mon-Tue, Wed-Thu, Fri-Sun),
      // mixing Filipino family dishes with everyday non-Filipino meals so Mama gets familiar dishes without Filipino-only.
      var blocks = { dinner: [[0, 3], [3, 2], [5, 2]], lunch: [[0, 2], [2, 2], [4, 3]] };
      ['dinner', 'lunch'].forEach(function (meal) {
        var filPool = RECIPES.filter(function (r) { return r.meal === meal && r.filipino; });
        var otherPool = RECIPES.filter(function (r) { return r.meal === meal && !r.filipino; });
        var allPool = RECIPES.filter(function (r) { return r.meal === meal; });
        blocks[meal].forEach(function (blk, bIdx) {
          var startIdx = blk[0], len = blk[1], startDay = days[startIdx];
          var curStart = state.plan.days[startDay] && state.plan.days[startDay][meal];
          var keepStart = curStart && (!opts.force || KEEP_ON_REFRESH.indexOf(curStart.status) >= 0);
          var pick = null;
          if (!keepStart) {
            // Mix: first block Filipino (for Mama), second non-Filipino, third alternates by week
            var wantFil = bIdx === 0 || (bIdx === 2 && weekNo % 2 === 1);
            var pool = (wantFil && filPool.length ? filPool : otherPool.length ? otherPool : allPool).slice();
            pool.sort(function (a, b) {
              var sa = scoreRecipe(a, startDay >= todayIso ? soonNames : [], startIdx === 0 || startIdx === 2 || startIdx === 4, used);
              var sb = scoreRecipe(b, startDay >= todayIso ? soonNames : [], startIdx === 0 || startIdx === 2 || startIdx === 4, used);
              return sb - sa || ((RECIPES.indexOf(a) + bIdx + weekNo) % pool.length) - ((RECIPES.indexOf(b) + bIdx + weekNo) % pool.length);
            });
            pick = pool[0];
            used[pick.id] = (used[pick.id] || 0) + 1;
          }
          for (var k = 0; k < len; k++) {
            var d = days[startIdx + k];
            var cur = state.plan.days[d] = state.plan.days[d] || {};
            if (cur[meal] && (!opts.force || KEEP_ON_REFRESH.indexOf(cur[meal].status) >= 0)) continue;
            if (!pick) {
              var baseSlot = state.plan.days[startDay] && state.plan.days[startDay][meal];
              pick = (baseSlot && recipeById(state, baseSlot.recipeId)) || allPool[(weekNo + bIdx) % allPool.length];
            }
            if (k === 0) cur[meal] = { recipeId: pick.id, title: pick.title, status: 'planned', note: '', cookDays: len };
            else cur[meal] = { recipeId: pick.id, title: 'Leftovers: ' + pick.title, status: 'planned', note: '', leftover: true };
          }
        });
      });
    }
    days.forEach(function (d, dayIdx) {
      var cur = state.plan.days[d] = state.plan.days[d] || {};
      var workoutDay = Array.isArray(opts.workoutDays) ? opts.workoutDays.indexOf(dayIdx) >= 0 : (dayIdx === 0 || dayIdx === 2 || dayIdx === 4);
      var boostSoon = d >= todayIso && d <= addDays(todayIso, 2);
      MEALS.forEach(function (meal) {
        if (useBatch && meal !== 'breakfast' && cur[meal]) return;
        if (cur[meal] && (!opts.force || KEEP_ON_REFRESH.indexOf(cur[meal].status) >= 0)) return;
        var pool = RECIPES.filter(function (r) { return r.meal === meal; });
        var light = meal !== 'breakfast' && isLightDay(state, d); // 842
        pool.sort(function (a, b) {
          var sa = scoreRecipe(a, boostSoon ? soonNames : [], workoutDay, used, light);
          var sb = scoreRecipe(b, boostSoon ? soonNames : [], workoutDay, used, light);
          return sb - sa || ((RECIPES.indexOf(a) + dayIdx + weekNo) % pool.length) - ((RECIPES.indexOf(b) + dayIdx + weekNo) % pool.length);
        });
        var pick = pool[0];
        used[pick.id] = (used[pick.id] || 0) + 1;
        cur[meal] = { recipeId: pick.id, title: pick.title, status: 'planned', note: '' };
        if (light) cur[meal].light = true;
      });
    });
    if (opts.force) { state.plan.source = 'offline'; state.plan.updated = now.toISOString(); }
    // 833: a new week starts with the cooked food still in the fridge (Sunday's dinner, the Christmas feast) on its
    // first lunches and dinners, as making a dish does (682); before this it waited for the next dish made
    if (fresh && state.planner && Array.isArray(state.planner.cooked) && state.planner.cooked.some(function (c) { return c && c.servings > 0; })) {
      var CP = planMod(); if (CP && CP.planCookedFirst) CP.planCookedFirst(state, now);
    }
    return state.plan;
  }

  /* Slot statuses: planned (we cook it), made, mama (Mama cooks), custom, skipped, out (eating out / a party with
     food), leftovers (an earlier meal again: its recipe is kept as `from`, so its food still counts). */
  var SLOT_STATUS = ['planned', 'made', 'mama', 'custom', 'skipped', 'out', 'leftovers'];
  var KEEP_ON_REFRESH = ['made', 'mama', 'custom', 'skipped', 'out', 'leftovers'];
  /* The lunch or dinner before date|meal (back to a week) that was cooked at home (planned or made, with a title): what leftovers are. */
  /* 569: leftovers come from a lunch or dinner at most 3 days earlier (cooked food keeps 3-4 days in the fridge):
     with the days before marked Mama / out / skipped it used to reach back a whole week. */
  // 793: a "From the freezer: <dish>" meal is that dish (as it was on the Frozen shelf when made) in the food log and
  // in leftovers of it; any other meal: its title
  function dishTitle(slot) {
    var t = String(slot && slot.title || ''), m = /^from the freezer:\s*(.+)$/i.exec(t.trim());
    if (!m) return t;
    return slot.thawed && slot.thawed.title || m[1].replace(/\s*\(cooked\)$/i, '').trim();
  }
  function leftoversFrom(state, date, meal) {
    var days = (state.plan && state.plan.days) || {}, d = date, mi = MEALS.indexOf(meal), found = [];
    var pm = state.planner && state.planner.meals || {};
    for (var guard = 0; guard < 4; guard++) {
      for (var i = mi - 1; i >= 1; i--) {   // a lunch or dinner before it (breakfast isn't leftovers)
        var m = days[d] && days[d][MEALS[i]];
        if (m && (m.status === 'planned' || m.status === 'made') && m.title) found.push({ recipeId: m.recipeId || null, title: dishTitle(m).replace(/^Leftovers:\s*/i, ''), date: d, meal: MEALS[i],
          // 574: a meal he marked made, or one Claude planned with him, really happened more likely than an offline-plan
          // meal from before he started planning the week
          sure: m.status === 'made' || /^ai-/.test(m.recipeId || '') || !!pm[d + '|' + MEALS[i]] });
      }
      d = addDays(d, -1); mi = MEALS.length;
      if (!days[d]) break;
    }
    var pick = found.filter(function (x) { return x.sure; })[0] || found[0];
    if (!pick) return null;
    delete pick.sure;
    return pick;
  }
  function planMod() {
    return root.CookPlan || (typeof require === 'function' ? (function () { try { return require('./cook-plan.js'); } catch (e) { return null; } })() : null);
  }
  function isBatchActive(slot) {
    return !!(slot && slot.leftover && slot.recipeId && (slot.status === 'planned' || slot.status === 'made'));
  }
  function adjustSourceCookDays(state, date, meal, recipeId, delta) {
    if (!delta || !recipeId || (meal !== 'lunch' && meal !== 'dinner')) return;
    var days = weekDays(new Date(date + 'T12:00:00')), order = [];
    days.forEach(function (d) { ['lunch', 'dinner'].forEach(function (m) { order.push(d + '|' + m); }); });
    var at = order.indexOf(date + '|' + meal);
    if (at <= 0) return;
    for (var i = at - 1; i >= 0 && i >= at - 6; i--) {
      var k = order[i].split('|'), day = state.plan.days[k[0]], src = day && day[k[1]];
      if (!src || src.leftover || src.recipeId !== recipeId) continue;
      var cur = src.cookDays > 1 ? src.cookDays : 1;
      var next = Math.min(4, Math.max(1, cur + delta));
      if (next > 1) src.cookDays = next;
      else delete src.cookDays;
      break;
    }
  }
  function markSlot(state, date, meal, status, note, now) {
    if (!isDate(date) || MEALS.indexOf(meal) < 0) return null;
    if (SLOT_STATUS.indexOf(status) < 0) return null;
    ensureWeekPlan(state, now);
    var day = state.plan.days[date] = state.plan.days[date] || {};
    var cur = day[meal] || { recipeId: null, title: '', status: 'planned', note: '' };
    var wasBatch = isBatchActive(cur), prevId = cur.recipeId;
    // leaving leftovers restores any fridge serving it took and goes back to what was planned before it
    if (cur.status === 'leftovers' && status !== 'leftovers') {
      if (cur.cookedTaken) {
        var CPr = planMod(); if (CPr && CPr.releaseCookedForSlot) CPr.releaseCookedForSlot(state, cur);
      }
      if (cur.was) { cur.recipeId = cur.was.recipeId; cur.title = cur.was.title; if (cur.was.leftover === true) cur.leftover = true; }
    }
    if (status !== 'leftovers') { delete cur.was; delete cur.from; delete cur.cookedTaken; }
    if (status === 'leftovers' && cur.status !== 'leftovers') {
      var src = leftoversFrom(state, date, meal);
      if (!src) return null;
      cur.was = { recipeId: cur.recipeId || null, title: cur.title || '' };
      if (cur.leftover === true) cur.was.leftover = true; // 711: Cook goes back to it
      cur.recipeId = src.recipeId; cur.title = src.title; cur.from = src.date + '|' + src.meal;
      if (cur.from && state.planner && Array.isArray(state.planner.cooked) && state.planner.cooked.length) {
        var CPt = planMod(); if (CPt && CPt.takeCookedForSlot) CPt.takeCookedForSlot(state, cur);
      }
    }
    // 791: a "From the freezer" meal made takes the dish (Frozen shelf or thawed); not made after all puts it back
    var wasMade = cur.status === 'made', CPz = wasMade !== (status === 'made') ? planMod() : null;
    if (wasMade && CPz && CPz.unmadeFromFreezer) CPz.unmadeFromFreezer(state, date, meal, now);
    cur.status = status;
    cur.marked = true;
    if (note !== undefined) cur.note = String(note || '').trim().slice(0, 200);
    if (status === 'custom' && cur.note) { cur.title = cur.note; cur.recipeId = null; }
    day[meal] = cur;
    if (!wasMade && status === 'made' && CPz && CPz.madeFromFreezer) CPz.madeFromFreezer(state, date, meal, now);
    var nowBatch = isBatchActive(cur);
    if (wasBatch && !nowBatch) adjustSourceCookDays(state, date, meal, prevId, -1);
    else if (!wasBatch && nowBatch) adjustSourceCookDays(state, date, meal, cur.recipeId, 1);
    return cur;
  }

  function swapSlot(state, date, meal, recipeId, now) {
    if (!isDate(date) || MEALS.indexOf(meal) < 0) return null;
    ensureWeekPlan(state, now);
    var day = state.plan.days[date] = state.plan.days[date] || {};
    var cur = day[meal];
    var wasBatch = isBatchActive(cur), prevId = cur && cur.recipeId;
    var pool = RECIPES.filter(function (r) { return r.meal === meal; });
    var pick = recipeId ? recipeById(state, recipeId) : null;
    if (!pick) {
      var idx = cur && cur.recipeId ? pool.findIndex(function (r) { return r.id === cur.recipeId; }) : -1;
      pick = pool[(idx + 1) % pool.length];
    }
    if (cur && cur.status === 'leftovers' && cur.cookedTaken) {
      var CPs = planMod(); if (CPs && CPs.releaseCookedForSlot) CPs.releaseCookedForSlot(state, cur);
    }
    day[meal] = { recipeId: pick.id, title: pick.title, status: 'planned', note: '', marked: true };
    if (wasBatch) adjustSourceCookDays(state, date, meal, prevId, -1);
    return day[meal];
  }

  /* Undo of a sick-day soup swap: puts the slot back exactly as it was (recipe, status, note), only while the slot
     still holds the soup it was swapped to. prev is the slot object as it was before the swap (a copy). */
  function restoreSlot(state, date, meal, prev, swappedTo) {
    var day = state && state.plan && state.plan.days && state.plan.days[date];
    if (!day || !prev || MEALS.indexOf(meal) < 0 || !day[meal] || day[meal].recipeId !== swappedTo || day[meal].status !== 'planned') return null;
    day[meal] = JSON.parse(JSON.stringify(prev));
    return day[meal];
  }

  /* Sick-day soup offer: find the next planned dinner (today, or tomorrow within this week if today's dinner is already
     done/Mama/skipped) that isn't already a soup, and suggest an existing comforting soup (Tinola, Arroz caldo, lentil). */
  function sickSoupOffer(state, now) {
    now = now || new Date();
    var days = state && state.plan && state.plan.days;
    if (!days) return null;
    var tIso = iso(now), tomIso = addDays(tIso, 1);
    var targetDate = null, isTomorrow = false;
    var td = days[tIso] && days[tIso].dinner;
    if (td && td.status === 'planned') {
      if (SOUP_IDS.indexOf(td.recipeId) >= 0) return null;
      targetDate = tIso;
    } else {
      var tm = days[tomIso] && days[tomIso].dinner;
      if (!tm || tm.status !== 'planned' || SOUP_IDS.indexOf(tm.recipeId) >= 0) return null;
      targetDate = tomIso; isTomorrow = true;
    }
    var soups = SOUP_IDS.map(function (id) { return RECIPE_BY[id]; }).filter(Boolean);
    if (!soups.length) return null;
    // avoid repeating a soup already planned/made today or yesterday
    var yIso = addDays(tIso, -1), recent = {};
    [yIso, tIso].forEach(function (d) {
      var row = days[d]; if (!row) return;
      MEALS.forEach(function (m) { if (row[m] && row[m].recipeId) recent[row[m].recipeId] = 1; });
    });
    var pick = soups.filter(function (r) { return !recent[r.id]; })[0] || soups[0];
    return {
      date: targetDate, meal: 'dinner', isTomorrow: isTomorrow,
      recipe: pick, shortName: SOUP_SHORT[pick.id] || pick.title,
      soups: soups.map(function (r) { return { id: r.id, title: r.title, shortName: SOUP_SHORT[r.id] || r.title }; })
    };
  }

  function usableMeal(m) {
    return (typeof m === 'string' && !!m.trim()) || (!!m && typeof m === 'object' && typeof m.title === 'string' && !!m.title.trim());
  }

  /* Apply an AI weekly meal plan (from cook-plan task), preserving already made / mama-cooked slots.
     Only accepts meals whose dates fall within the current week (weekDays(now)) so a stale cloud answer
     arriving after Monday never writes last week's dates into this week's plan or falsely reports success. */
  /* 654: a real Claude week (11 Dec) left 8 extra servings in the fridge: its "Leftovers: Tinola" lunch was a meal of
     its own (bought and cooked again) while the dinner it came from wasn't made bigger for it. A leftovers meal now
     points at the same dish cooked at most 3 days before it (lunch / dinner, this week, still at home), takes its
     recipe, and that dish is cooked for it: cookDays = 1 + its leftovers meals (at most 4). A leftovers meal with no
     such dish (food already in the fridge) keeps its own card and adds nothing to the shopping list. */
  var LEFTOVER_TITLE = /^\s*left[\s-]?overs?\s*[:\-–—]\s*/i; // "Leftovers: X" (not "Leftover chicken fried rice", a new dish)
  function linkLeftovers(state, days, touched) {
    if (!touched.length) return;
    var order = [];
    days.forEach(function (d) { ['lunch', 'dinner'].forEach(function (m) { order.push(d + '|' + m); }); });
    var slotAt = function (key) { var k = key.split('|'), day = state.plan.days[k[0]]; return day && day[k[1]]; };
    var bump = {};
    touched.forEach(function (t) {
      var slot = slotAt(t.date + '|' + t.meal); if (!slot || !slot.leftover) return;
      var want = norm(slot.title.replace(LEFTOVER_TITLE, ''));
      if (!want) return;
      var at = order.indexOf(t.date + '|' + t.meal);
      for (var i = at - 1; i >= 0 && i >= at - 6; i--) { // up to 3 days back
        var src = slotAt(order[i]);
        if (!src || src.leftover || (src.status !== 'planned' && src.status !== 'made')) continue;
        var have = norm(src.title);
        if (!have || (have !== want && have.indexOf(want) !== 0 && want.indexOf(have) !== 0)) continue;
        if (src.recipeId) slot.recipeId = src.recipeId;
        if (src.status === 'planned' && src.recipeId) bump[order[i]] = i;
        // 710: a dish already made with servings in the fridge list: this meal eats one of them (like planCookedFirst)
        var CPl = src.status === 'made' && planMod(), ck = order[i];
        var fr = CPl && state.planner && Array.isArray(state.planner.cooked) && state.planner.cooked.filter(function (c) { return c.key === ck && c.servings > 0; })[0];
        if (fr) {
          // 711: was = Claude's own leftovers meal, so Cook / Back to plan go back to it (nothing bought), not to cooking X again
          var lo = { recipeId: slot.recipeId || null, title: slot.title.replace(LEFTOVER_TITLE, '') || fr.title, status: 'leftovers', note: '', from: ck,
            was: { recipeId: slot.recipeId || null, title: slot.title, leftover: true } };
          if (CPl.takeCookedForSlot(state, lo)) state.plan.days[t.date][t.meal] = lo;
        }
        break;
      }
    });
    // the dish is cooked for itself + every leftovers meal of it in the 3 days after (this plan's and earlier ones)
    Object.keys(bump).forEach(function (key) {
      var src = slotAt(key), i = bump[key], meals = 1;
      for (var j = i + 1; j < order.length && j <= i + 6; j++) { var o = slotAt(order[j]); if (o && o.leftover && o.status === 'planned' && o.recipeId === src.recipeId) meals++; }
      src.cookDays = Math.min(4, Math.max(src.cookDays > 1 ? src.cookDays : 1, meals));
    });
  }
  function applyAiPlan(state, ans, now, askedAt) {
    if (!ans || typeof ans !== 'object' || !Array.isArray(ans.days)) return false;
    now = now || new Date();
    var days = weekDays(now);
    // a day without a date is taken as this week's day by its place in the list only when the plan was asked for
    // this week (a cloud answer to last week's request would otherwise land on this week's days)
    var asked = askedAt != null ? new Date(askedAt) : null;
    var byIndex = !asked || isNaN(asked.getTime()) || weekDays(asked)[0] === days[0];
    if (state.plan && isDate(state.plan.week) && state.plan.week > days[0]) return false;
    var valid = [];
    ans.days.forEach(function (d, idx) {
      if (!d || typeof d !== 'object') return;
      var date = isDate(d.date) ? d.date : byIndex ? days[idx] : null;
      if (!date || days.indexOf(date) < 0) return;
      if (!MEALS.some(function (meal) { return usableMeal(d[meal]); })) return;
      valid.push({ date: date, day: d });
    });
    if (!valid.length) return false;
    ensureWeekPlan(state, now);
    var touched = []; // 654: the leftovers meals this plan set
    valid.forEach(function (entry) {
      var date = entry.date, d = entry.day;
      var curDay = state.plan.days[date] = state.plan.days[date] || {};
      MEALS.forEach(function (meal) {
        var m = d[meal];
        if (!usableMeal(m)) return;
        if (curDay[meal] && KEEP_ON_REFRESH.indexOf(curDay[meal].status) >= 0 && curDay[meal].status !== 'custom') return;
        if (typeof m === 'string' && m.trim()) {
          curDay[meal] = { recipeId: null, title: m.trim().slice(0, 120), status: 'planned', note: '' };
          return;
        }
        if (typeof m === 'object' && typeof m.title === 'string' && m.title.trim()) {
          var rid = typeof m.recipeId === 'string' && RECIPE_BY[m.recipeId] ? m.recipeId : null;
          if (!rid && Array.isArray(m.steps) && m.steps.length) {
            rid = 'ai-' + date + '-' + meal;
            state.aiRecipes[rid] = {
              id: rid, title: m.title.trim().slice(0, 120), meal: meal,
              mins: Math.max(5, Math.min(120, Math.round(+m.mins || 20))),
              protein: typeof m.protein === 'string' ? m.protein.slice(0, 40) : '',
              babyNote: typeof m.babyNote === 'string' ? m.babyNote.slice(0, 300) : '',
              tip: typeof m.tip === 'string' ? m.tip.slice(0, 300) : '',
              ingredients: (Array.isArray(m.ingredients) ? m.ingredients : []).slice(0, 15).map(function (x) {
                var rawName, rawQty, rawUnit, rawCat;
                if (typeof x === 'string') { rawName = x; rawQty = null; rawUnit = ''; rawCat = 'produce'; }
                else if (x && typeof x === 'object') { rawName = String(x.name || ''); rawQty = isFinite(+x.qty) && +x.qty > 0 ? +x.qty : null; rawUnit = String(x.unit || ''); rawCat = x.cat; }
                else return null;
                rawName = rawName.trim().slice(0, 60);
                // 605: "salmon fillets x2" / "eggs (x4)" -> clean name, using the trailing count when no qty was given
                var xm = /^(.*?\S)(?:\s+\(?|\()\s*[x×]\s*(\d{1,3})\s*\)?$/i.exec(rawName);
                // 629: {name: "salmon fillets x2", qty: 1} means two fillets (the x count wins over a bare 1)
                if (xm) { rawName = xm[1].trim(); if (rawQty == null || rawQty === 1) rawQty = +xm[2] || rawQty; }
                if (!rawName) return null;
                return { name: rawName, qty: rawQty != null ? rawQty : 1, unit: rawUnit.slice(0, 20), cat: CATS.indexOf(rawCat) >= 0 ? rawCat : 'produce' };
              }).filter(Boolean),
              steps: m.steps.filter(function (s) { return typeof s === 'string' && s.trim(); }).slice(0, 10).map(function (s) { return s.trim().slice(0, 300); })
            };
            var aw = cleanWords(m.words); if (aw.length) state.aiRecipes[rid].words = aw;
          }
          var slotObj = { recipeId: rid, title: m.title.trim().slice(0, 120), status: 'planned', note: typeof m.note === 'string' ? m.note.trim().slice(0, 200) : '' };
          // 654: "Leftovers: <dish>" is food already cooked (linked to its dish below), never a meal to shop for again
          if (m.leftover === true || LEFTOVER_TITLE.test(slotObj.title)) { slotObj.leftover = true; touched.push({ date: date, meal: meal }); }
          else if (isFinite(+m.cookDays) && Math.round(+m.cookDays) >= 2 && Math.round(+m.cookDays) <= 4) slotObj.cookDays = Math.round(+m.cookDays);
          curDay[meal] = slotObj;
        }
      });
    });
    linkLeftovers(state, days, touched);
    if (typeof ans.note === 'string') state.plan.note = ans.note.trim().slice(0, 600);
    var replyTxt = typeof ans.reply === 'string' && ans.reply.trim() ? ans.reply.trim() : (Array.isArray(state.plan.chat) && state.plan.chat.length && typeof ans.note === 'string' ? ans.note.trim() : '');
    if (replyTxt) addPlanChat(state, 'ai', replyTxt, now);
    state.plan.source = 'ai';
    state.plan.updated = now.toISOString();
    pruneAi(state);
    return true;
  }

  /* AI recipes kept: the ones the plan uses, then the newest (ids ai-<YYYY-MM-DD>-<meal>), at most 40, so a year of
     weekly AI plans doesn't fill the phone (the same rule validate() uses on a restore). */
  function aiKeep(plan, recipes) {
    var inPlan = {};
    Object.keys((plan && plan.days) || {}).forEach(function (day) { MEALS.forEach(function (m) { var x = plan.days[day] && plan.days[day][m]; if (x && x.recipeId) inPlan[x.recipeId] = 1; }); });
    return Object.keys(recipes || {}).sort(function (a, b) { return (inPlan[b] || 0) - (inPlan[a] || 0) || (a < b ? 1 : a > b ? -1 : 0); }).slice(0, 40);
  }
  function pruneAi(state) {
    if (!state.aiRecipes) return;
    var keep = {}; aiKeep(state.plan, state.aiRecipes).forEach(function (k) { keep[k] = 1; });
    Object.keys(state.aiRecipes).forEach(function (k) { if (!keep[k]) delete state.aiRecipes[k]; });
  }

  /* ---- Shopping list for the remaining planned meals this week ---- */
  /* What kind of amount a unit is, so amounts of one food add up only with their own kind: pieces (pcs / piece /
     none), a counted unit (clove, can...), a spoon or cup, grams (g, kg), millilitres (ml, L), or anything else. */
  function unitClass(unit) {
    var lu = String(unit || '').trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(COUNT_UNITS, lu)) return { cls: 'n:' + COUNT_UNITS[lu], unit: COUNT_UNITS[lu] ? plural(COUNT_UNITS[lu]) : '', factor: 1 };
    if (SPOON_UNITS[lu] && SPOON_UNITS[lu] !== 'cup') return { cls: 's:tsp', unit: 'tsp', factor: SPOON_TSP[SPOON_UNITS[lu]] };
    if (SPOON_UNITS[lu]) return { cls: 's:cup', unit: 'cups', factor: 1 };
    if (lu === 'g' || lu === 'gram' || lu === 'grams') return { cls: 'g', unit: 'g', factor: 1 };
    if (lu === 'kg') return { cls: 'g', unit: 'g', factor: 1000 };
    if (lu === 'ml') return { cls: 'ml', unit: 'ml', factor: 1 };
    // 630/634: lb and oz add up as ounces; tbsp and tsp as teaspoons (fmtQty shows them as lb / tbsp again)
    if (LB_UNITS[lu]) return { cls: 'oz', unit: 'oz', factor: 16 };
    if (OZ_UNITS[lu]) return { cls: 'oz', unit: 'oz', factor: 1 };
    if (lu === 'l' || lu === 'litre' || lu === 'liter' || lu === 'litres' || lu === 'liters') return { cls: 'ml', unit: 'ml', factor: 1000 };
    return { cls: 'x:' + stem(lu), unit: String(unit || '').trim(), factor: 1 };
  }
  // 647: Claude sometimes lists the day's other food (the toddler's snacks: cheese, pear, avocado, milk) under a meal's
  // ingredients. In a Claude recipe, an ingredient the dish never names (title, steps, notes) is kept apart as "for the
  // day's snacks": still bought, but not shown as part of the dish. Built-in recipes are left as written.
  var DESCRIBE = { plain: 1, whole: 1, fresh: 1, frozen: 1, large: 1, medium: 1, small: 1, ripe: 1, smooth: 1, quick: 1, green: 1,
    red: 1, yellow: 1, lean: 1, boneless: 1, skinless: 1, low: 1, light: 1, dark: 1, extra: 1, virgin: 1, ground: 1, unsalted: 1, salted: 1, grain: 1, soft: 1, hard: 1, firm: 1 };
  // 648: check if a day's snack title names the same food as an ingredient (ignoring leading amounts/labels)
  function snackNamesFood(snackTitle, ingName) {
    if (!snackTitle || typeof snackTitle !== 'string') return false;
    var cleaned = snackTitle.replace(/^[^:]{1,24}:\s*/, '');
    return cleaned.split(/[,;+•·()&]|\band\b|\bwith\b/i).some(function (part) {
      var p = part.trim().replace(/^\d+(?:[.,\/]\d+)?\s*(?:cups?|tbsp|tsp|oz|lbs?|g|kg|ml|l|pcs?|pieces?|slices?)?\s+/i, '').trim();
      return p ? sameFood(p, ingName) : false;
    });
  }
  // 648: true when every mention of the food in dish text is preceded by "splash of" / "a little" / "drizzle of"
  var SPLASH_PHRASE = /(?:^|\s)(?:(?:a\s+)?(?:(?:small|tiny|light|quick)\s+)?(?:splash|drizzle|dash|touch|pinch)\s+of|a\s+little(?:\s+bit)?(?:\s+of)?|little\s+bit\s+of)\s*$/;
  function onlySplashMention(normText, ingName) {
    var fn = foodNames(ingName), names = fn.main.concat(fn.other);
    var headSet = {}, ingWords = {};
    names.forEach(function (n) {
      var ws = norm(n).split(' ').filter(Boolean); if (!ws.length) return;
      ws.forEach(function (w) { ingWords[w] = 1; ingWords[stem(w)] = 1; });
      var h = ws[ws.length - 1];
      headSet[h] = 1; headSet[stem(h)] = 1;
    });
    var tokens = normText ? normText.split(' ') : [], hits = 0;
    for (var i = 0; i < tokens.length; i++) {
      var tok = tokens[i];
      if (!headSet[tok] && !headSet[stem(tok)]) continue;
      hits++;
      // allow up to 2 describing/ingredient words between the splash phrase and the food noun (e.g. "a splash of whole milk")
      var k = i - 1, skipped = 0;
      while (k >= 0 && skipped < 2 && (DESCRIBE[tokens[k]] || ingWords[tokens[k]] || ingWords[stem(tokens[k])])) { k--; skipped++; }
      var before = tokens.slice(Math.max(0, k - 5), k + 1).join(' ');
      if (!SPLASH_PHRASE.test(before)) return false;
    }
    return hits > 0;
  }
  var splitCache = {};
  function dishSplit(r, snackTitle) {
    var all = (r && r.ingredients) || [];
    if (!r || !/^ai-/.test(String(r.id || '')) || !Array.isArray(r.steps) || !r.steps.length || !all.length) return { dish: all, extra: [] };
    var snTxt = typeof snackTitle === 'string' ? snackTitle.trim() : '';
    var text = [r.title, r.note, r.babyNote, r.tip].concat(r.steps).filter(function (x) { return typeof x === 'string'; }).join(' ');
    var ck = text + '\u0001' + snTxt + '\u0001' + all.map(function (x) { return x.name; }).join('|');
    if (splitCache[r.id] && splitCache[r.id].k === ck) return splitCache[r.id].v;
    var normText = norm(text);
    var seen = {}; normText.split(' ').forEach(function (w) { if (w) { seen[w] = 1; seen[stem(w)] = 1; } });
    var dish = [], extra = [];
    all.forEach(function (ing) {
      var fn = foodNames(ing.name), names = fn.main.concat(fn.other);
      var named = names.some(function (n) {
        var ws = norm(n).split(' ').filter(Boolean); if (!ws.length) return false;
        var cand = [ws[ws.length - 1]]; if (!DESCRIBE[ws[0]]) cand.push(ws[0]);
        return cand.some(function (w) { return seen[w] || seen[stem(w)]; });
      });
      if (named && snTxt && snackNamesFood(snTxt, ing.name) && onlySplashMention(normText, ing.name)) {
        dish.push(Object.assign({}, ing, { splash: true }));
        extra.push(ing);
      } else {
        (named ? dish : extra).push(ing);
      }
    });
    var v = dish.length ? { dish: dish, extra: extra } : { dish: all, extra: [] };
    splitCache[r.id] = { k: ck, v: v };
    return v;
  }
  // 641: a shopping-list line: a spoonful of something (under 1 tbsp: salt, cumin, baking soda) is just its name, since
  // you buy the jar, not the teaspoon; everything else as fmtQty says it
  function shopText(item) {
    if (!item || !(item.qty > 0)) return item ? item.name : '';
    var lu = String(item.unit || '').trim().toLowerCase(), su = SPOON_UNITS[lu];
    if (su && su !== 'cup' && item.qty * SPOON_TSP[su] < 3 - 1e-9) return item.name;
    return fmtQty(item.qty, item.unit, item.name).text;
  }
  // 635: a guest for one meal (Week > "+ guest") eats like one more adult: recipes are for 2 adults + baby (3 + baby
  // is x1.5), so a guest adds half a recipe, once (not for every day of a batch)
  var GUEST_SHARE = 0.5;
  var DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function guestsFor(state, date, meal) {
    var slot = state && state.plan && state.plan.days && state.plan.days[date] && state.plan.days[date][meal];
    if (slot && (slot.leftover || slot.status === 'leftovers' || slot.status === 'mama' || slot.status === 'out' || slot.status === 'skipped')) return 0;
    var g = state && state.planner && state.planner.guests, n = g && typeof g === 'object' ? Math.round(+g[date + '|' + meal]) : 0;
    return n > 0 && n <= 30 ? n : 0;
  }
  function shoppingList(state, now) {
    now = now || new Date();
    ensureWeekPlan(state, now);
    var days = weekDays(now), todayIso = iso(now), wk = days[0];
    var boughtMap = (state.bought && state.bought[wk]) || {};
    var need = {}, alias = {};
    var scale = servingScale(state);
    days.forEach(function (d) {
      if (d < todayIso) return;
      var slot = state.plan.days[d]; if (!slot) return;
      var pd = state.planner && state.planner.days && state.planner.days[d], sn = pd && pd.snack;
      var snTitle = sn && sn.title || '';
      MEALS.forEach(function (meal) {
        var m = slot[meal];
        if (!m || m.status !== 'planned' || m.leftover || !m.recipeId) return;
        var r = recipeById(state, m.recipeId); if (!r) return;
        var mult = scale * (m.cookDays > 1 ? m.cookDays : 1) * (dishSmaller(state, m) ? SMALLER : 1) + GUEST_SHARE * guestsFor(state, d, meal);
        var extraOf = dishSplit(r, snTitle).extra;
        (r.ingredients || []).forEach(function (ing) {
          add(ing, mult, extraOf.indexOf(ing) >= 0 ? snackLabel(d) : r.title); // 647/648: the day's snack food Claude put under a meal
        });
      });
      // 838: a dish we bring to the feast (Holiday mark "Bringing a dish") that is one of the recipes: its shopping, made
      // party-size (twice a family batch)
      var hol = pd && pd.holiday, CPb = hol && hol.kind === 'bring' && hol.note ? planMod() : null, brR = CPb && CPb.bringRecipe ? CPb.bringRecipe(state, hol.note) : null;
      if (brR) (brR.ingredients || []).forEach(function (ing) { add(ing, 2 * scale, brR.title + ' (to bring)'); });
      // 647: the day's snacks Claude planned with their own shopping (for {child}: as given, not scaled for the adults)
      if (sn && Array.isArray(sn.ingredients)) sn.ingredients.forEach(function (ing) { add(ing, 1, snackLabel(d)); });
    });
    var keys = Object.keys(need), lines = new Array(keys.length);
    for (var ki = 0; ki < keys.length; ki++) lines[ki] = need[keys[ki]];
    var pantry = state.pantry || [];
    // 747: what he said he ran out of ("we're out of milk") is bought again, planned for or not (it stays, ticked,
    // once bought this week so the tick can be undone)
    for (var pi = 0; pi < pantry.length; pi++) {
      var p = pantry[pi];
      if (!p || !p.name) continue;
      var bf = p.boughtFor, boughtNow = bf && bf.wk === wk && bf.before && bf.before.rebuy;
      if (!(p.rebuy && (p.status === 'out' || p.status === 'low')) && !boughtNow) continue;
      var hit = null;
      for (var li = 0; li < lines.length; li++) if (sameFood(lines[li].name, p.name)) { hit = lines[li]; break; }
      if (hit) { hit.out = true; continue; }
      var nm = foodNames(p.name).main.map(function (n) { return nameWords(n).w.join(' '); }).filter(Boolean);
      var okKey = 'out|' + norm(p.name);
      var outLine = { key: norm(p.name), name: p.name, qty: 0, unit: '', cat: CATS.indexOf(p.cat) >= 0 ? p.cat : 'pantry',
        shelfDays: guessShelfDays(p.name, p.cat), meals: [], names: nm.slice(0, 1), out: true };
      if (!need[okKey]) lines.push(outLine);
      else lines[lines.indexOf(need[okKey])] = outLine;
      need[okKey] = outLine;
    }
    function snackLabel(d) { return 'snacks ' + DAY_SHORT[new Date(d + 'T12:00:00').getDay()]; }
    function add(ing, mult, forWhat) {
          var base = norm(ing.name); if (!base) return;
          // 599: one food written differently by two recipes ("onions (medium)" / "onion", "eggs" / "egg", "sitaw / long
          // beans" / "long beans") is one line: lines are found by the food's names, singular, without brackets
          var names = foodNames(ing.name).main.map(function (n) { return nameWords(n).w.join(' '); }).filter(Boolean);
          var canon = names[0] || base;
          for (var ni = 0; ni < names.length; ni++) if (need[names[ni]] || alias[names[ni]]) { canon = alias[names[ni]] || names[ni]; break; }
          names.forEach(function (n) { if (n !== canon && !need[n]) alias[n] = canon; });
          // 566: one food in "pcs" in one recipe and no unit in another, cup/cups, 500 g + 1 kg: one line; a different
          // kind of amount (2 cups spinach + 300 g spinach) gets its own line instead of being dropped or mixed in
          var u = unitClass(ing.unit), key = canon;
          if (need[key] && need[key].uclass !== u.cls) key = canon + '|' + u.cls;
          if (!need[key]) need[key] = { key: base, name: ing.name, qty: 0, unit: u.unit, uclass: u.cls, cat: ing.cat || 'pantry', shelfDays: ing.shelfDays || guessShelfDays(ing.name, ing.cat), meals: [], names: [] };
          // 607: every name this line goes by, so a tick stays whichever recipe's name comes first
          names.forEach(function (n) { if (need[key].names.indexOf(n) < 0) need[key].names.push(n); });
          if (ing.qty > 0) need[key].qty = Math.round((need[key].qty + ing.qty * u.factor * mult) * 100) / 100;
          if (need[key].meals.indexOf(forWhat) < 0) need[key].meals.push(forWhat);
    }
    var out = [];
    for (var oi = 0; oi < lines.length; oi++) {
      var x = lines[oi]; delete x.uclass;
      var k = x.key, have = null;
      for (var pj = 0; pj < pantry.length; pj++) {
        var px = pantry[pj];
        if (px && sameFood(px.name, x.name)) { have = px; break; }
      }
      x.haveStatus = have ? have.status : 'none';
      if (x.out && !x.meals.length) x.onlyOut = true;
      x.bought = !!boughtMap[k];
      if (!x.bought) for (var xi = 0; xi < x.names.length; xi++) if (boughtMap['=' + x.names[xi]]) { x.bought = true; break; }
      // skip items already plenty in pantry (unless he just ticked them bought this week so he can undo)
      if (x.haveStatus !== 'plenty' || x.bought) out.push(x);
    }
    return out.sort(function (a, b) {
      return (a.bought ? 1 : 0) - (b.bought ? 1 : 0) || CATS.indexOf(a.cat) - CATS.indexOf(b.cat) || (a.name < b.name ? -1 : 1);
    });
  }

  // 640: plain-text shopping list grouped by aisle/category (unbought items only) for pasting anywhere
  function shoppingListText(list) {
    var todo = (Array.isArray(list) ? list : []).filter(function (x) { return x && !x.bought; });
    if (!todo.length) return '';
    var groups = {}, order = [];
    CATS.forEach(function (c) { groups[c] = []; });
    todo.forEach(function (x) {
      var c = x.cat && Object.prototype.hasOwnProperty.call(groups, x.cat) ? x.cat : (x.cat || 'pantry');
      if (!groups[c]) { groups[c] = []; order.push(c); }
      var qtyTxt = shopText(x);
      groups[c].push('- ' + qtyTxt + (x.haveStatus === 'low' ? ' (running low)' : x.onlyOut ? ' (ran out)' : ''));
    });
    return CATS.concat(order).filter(function (c) { return groups[c] && groups[c].length; }).map(function (c) {
      return (CAT_LABEL[c] || c) + '\n' + groups[c].join('\n');
    }).join('\n\n');
  }

  function toggleBought(state, item, now) {
    now = now || new Date();
    var wk = weekDays(now)[0];
    if (!state.bought || typeof state.bought !== 'object') state.bought = {};
    var m = state.bought[wk] = state.bought[wk] || {};
    var key = norm(item.name);
    // 607: ticked by the food's names ('=onion'), so the tick stays when another recipe's spelling comes first;
    // older ticks (by the exact name) still count and are cleared with it
    var names = Array.isArray(item.names) && item.names.length ? item.names : [foodNames(item.name).main[0]].map(function (n) { return nameWords(n).w.join(' '); }).filter(Boolean);
    var on = !!m[key] || names.some(function (n) { return !!m['=' + n]; });
    if (on) {
      delete m[key]; names.forEach(function (n) { delete m['=' + n]; });
      // 613/627: unticking also undoes what the tick put in the fridge (even if another recipe's spelling now comes
      // first, while leaving a fridge item he renamed himself untouched)
      var p = (state.pantry || []).filter(function (x) {
        if (!x || !x.boughtFor || x.boughtFor.wk !== wk) return false;
        if (x.boughtFor.name && norm(x.name) !== norm(x.boughtFor.name)) return false;
        return norm(x.name) === key || (Array.isArray(x.boughtFor.names) && x.boughtFor.names.some(function (n) { return names.indexOf(n) >= 0; }));
      })[0];
      // ...unless he changed that fridge item since (then it's his)
      if (p && p.boughtFor.at && p.updated !== p.boughtFor.at) { delete p.boughtFor; p = null; }
      if (p) {
        var b = p.boughtFor.before;
        if (!b) state.pantry.splice(state.pantry.indexOf(p), 1);
        else { p.status = b.status; p.qty = b.qty; p.unit = b.unit; p.expires = b.expires; if (b.rebuy) p.rebuy = true; delete p.boughtFor; }
      }
      return false;
    }
    var was = (state.pantry || []).filter(function (x) { return x && norm(x.name) === key; })[0]
      || (state.pantry || []).filter(function (x) { return x && sameFood(x.name, item.name); })[0];
    var before = was ? { status: was.status, qty: was.qty, unit: was.unit, expires: was.expires } : null;
    if (before && was.rebuy) before.rebuy = true;
    if (names.length) names.forEach(function (n) { m['=' + n] = true; }); else m[key] = true;
    var wks = Object.keys(state.bought).sort();
    while (wks.length > 4) delete state.bought[wks.shift()];
    // Automatically add/replenish in fridge/pantry with smart default shelf life so tracking is zero extra work
    var added = addPantryItem(state, {
      name: was ? was.name : item.name,
      qty: item.qty > 0 ? item.qty : null,
      unit: item.unit || '',
      status: 'plenty',
      cat: item.cat || 'produce',
      expiresInDays: item.shelfDays <= 30 ? item.shelfDays : undefined
    }, now);
    if (added) added.boughtFor = { wk: wk, at: added.updated, name: added.name, names: names.slice(0, 6), before: before };
    return true;
  }

  /* ---- Food logs (Me & {child}) ---- */
  function insertLog(state, rec) {
    if (!Array.isArray(state.logs)) state.logs = [];
    var rDate = rec.date || '', rMs = Date.parse(rec.at);
    var idx = 0;
    while (idx < state.logs.length) {
      var cur = state.logs[idx];
      if (!cur) { idx++; continue; }
      var cDate = cur.date || '';
      if (rDate > cDate) break;
      if (rDate === cDate) {
        var cMs = Date.parse(cur.at);
        if (isNaN(cMs) || (!isNaN(rMs) && rMs >= cMs)) break;
      }
      idx++;
    }
    state.logs.splice(idx, 0, rec);
    if (state.logs.length > 400) state.logs.length = 400;
  }

  function applyLogNutriMeta(rec, data) {
    if (!CN || !data || !data.nutri) return;
    var cn = CN.cleanNutri(data.nutri);
    if (!cn) return;
    rec.nutri = cn;
    if (data.nutriExact) rec.nutriExact = true;
    if (typeof data.nutriNote === 'string' && data.nutriNote.trim()) rec.nutriNote = data.nutriNote.trim().slice(0, 220);
    if (data.nutriSource === 'ai' || data.nutriSource === 'manual' || data.nutriSource === 'picker') rec.nutriSource = data.nutriSource;
  }

  function logMe(state, data, now) {
    now = now || new Date();
    var text = String(data && data.text || '').trim().slice(0, 300);
    if (!text) return null;
    var meal = ALL_MEALS.indexOf(data.meal) >= 0 ? data.meal : 'dinner';
    var portion = PORTIONS.indexOf(data.portion) >= 0 ? data.portion : 'Regular';
    var tags = (Array.isArray(data.tags) ? data.tags : []).filter(function (t) { return ME_TAGS.indexOf(t) >= 0; }).slice(0, 4);
    var rec = { id: newId('lm', now), at: now.toISOString(), date: isDate(data.date) ? data.date : iso(now), who: 'me', meal: meal, text: text, portion: portion, tags: tags };
    if (data.recipeId && typeof data.recipeId === 'string') rec.recipeId = data.recipeId.slice(0, 60);
    applyLogNutriMeta(rec, data);
    insertLog(state, rec);
    return rec;
  }

  /* What a day's meal slot means as food, for the food log: { text, recipeId?, tags } or null. A "Not making" slot is
     nothing; a Mama-cooked one is what she made (or "Mama’s cooking"), never the recipe that was planned. */
  function slotFood(state, date, meal) {
    var slot = state && state.plan && state.plan.days && state.plan.days[date] && state.plan.days[date][meal];
    if (!slot || slot.status === 'skipped') return null;
    if (slot.status === 'mama') return { text: slot.note || 'Mama’s cooking', tags: ['Mama cooked'] };
    if (slot.status === 'out') return { text: slot.note || 'Ate out', tags: [] };
    if (!slot.title) return null;
    // 697: a Leftovers meal is the earlier dish again: logged as that dish (its recipe gives the numbers)
    return { text: dishTitle(slot), recipeId: (slot.status === 'made' || slot.status === 'leftovers') && slot.recipeId ? slot.recipeId : undefined, tags: [] };
  }
  /* His food log already has this slot's meal (same day, meal and text): "Log to food log" adds it once. */
  function slotLogged(state, date, meal) {
    var f = slotFood(state, date, meal);
    if (!f) return false;
    var t = f.text.toLowerCase();
    // 748: or logged in his own words with that recipe (Tell Cooking: "we had the tinola")
    return (state.logs || []).some(function (x) { return x && x.who === 'me' && x.date === date && x.meal === meal && (String(x.text || '').toLowerCase() === t || (f.recipeId && x.recipeId === f.recipeId)); });
  }
  function logChild(state, data, now) {
    now = now || new Date();
    var offered = String(data && data.offered || '').trim().slice(0, 300);
    if (!offered) return null;
    var meal = ALL_MEALS.indexOf(data.meal) >= 0 ? data.meal : 'lunch';
    var ate = CHILD_ATE.indexOf(data.ate) >= 0 ? data.ate : 'About half';
    var note = String(data.note || '').trim().slice(0, 200);
    var rec = { id: newId('lc', now), at: now.toISOString(), date: isDate(data.date) ? data.date : iso(now), who: 'child', meal: meal, offered: offered, ate: ate, note: note };
    if (data.recipeId && typeof data.recipeId === 'string') rec.recipeId = data.recipeId.slice(0, 60);
    applyLogNutriMeta(rec, data);
    insertLog(state, rec);
    return rec;
  }

  /* Update (or clear) explicit nutrition numbers on an existing food log entry (manual edit or AI estimate). */
  function updateLogNutri(state, id, nutri, opts) {
    if (!state || !Array.isArray(state.logs) || !id) return null;
    opts = opts || {};
    for (var i = 0; i < state.logs.length; i++) {
      var x = state.logs[i];
      if (!x || x.id !== id) continue;
      if (nutri == null) {
        delete x.nutri; delete x.nutriExact; delete x.nutriNote; delete x.nutriSource;
        return x;
      }
      // an AI reply is checked for sense; numbers he types need calories or a macro (not only old micros)
      var cn = !CN ? null : opts.source === 'ai' ? CN.plausibleAi(nutri) : CN.cleanNutri(nutri);
      if (!cn) return null;
      if (opts.source === 'manual' && !(cn.kcal > 0 || cn.pro > 0 || cn.carb > 0 || cn.fat > 0)) return null;
      x.nutri = cn;
      if (opts.exact !== false) x.nutriExact = true; else delete x.nutriExact;
      if (typeof opts.note === 'string' && opts.note.trim()) x.nutriNote = opts.note.trim().slice(0, 220); else delete x.nutriNote;
      if (opts.source === 'ai' || opts.source === 'manual' || opts.source === 'picker') x.nutriSource = opts.source; else delete x.nutriSource;
      return x;
    }
    return null;
  }

  /* Custom user-saved foods (for 1-tap logging of household staples & Mama's dishes). */
  function addCustomFood(state, item, now) {
    if (!CN || !item || typeof item.name !== 'string' || !item.name.trim()) return null;
    var nutri = CN.cleanNutri(item.nutri || item);
    if (!nutri) return null;
    if (!Array.isArray(state.customFoods)) state.customFoods = [];
    var name = item.name.trim().slice(0, 80);
    var serving = String(item.serving || '1 serving').trim().slice(0, 40) || '1 serving';
    // the same food again (case and spaces aside) updates it; "Milk 2" and "Milk 2%", or two non-Latin names, are two foods
    var key = function (v) { v = String(v || ''); if (v.normalize) v = v.normalize('NFC'); return v.toLowerCase().replace(/\s+/g, ' ').trim(); };
    var k = key(name);
    var existing = state.customFoods.filter(function (x) { return x && key(x.name) === k; })[0];
    if (existing) { existing.name = name; existing.serving = serving; existing.nutri = nutri; return existing; }
    var rec = { id: newId('cf', now || new Date()), name: name, serving: serving, nutri: nutri };
    state.customFoods.unshift(rec);
    if (state.customFoods.length > 60) state.customFoods.length = 60;
    return rec;
  }

  function removeCustomFood(state, id) {
    if (!Array.isArray(state.customFoods)) return false;
    var n0 = state.customFoods.length;
    state.customFoods = state.customFoods.filter(function (x) { return x && x.id !== id; });
    if (!state.customFoods.length) delete state.customFoods;
    return (state.customFoods ? state.customFoods.length : 0) !== n0;
  }

  /* Customizable daily targets for 'me' or 'child' (falls back to general everyday reference defaults). */
  function setTargets(state, who, vals) {
    if (!CN || (who !== 'me' && who !== 'child')) return null;
    if (!state.targets || typeof state.targets !== 'object') state.targets = {};
    state.targets[who] = CN.cleanTargets(vals, who);
    return state.targets[who];
  }

  function resetTargets(state, who) {
    if (!state || !state.targets || typeof state.targets !== 'object') return;
    if (who === 'me' || who === 'child') delete state.targets[who];
    if (!Object.keys(state.targets).length) delete state.targets;
  }

  function dailyNutrition(state, who, now, opts) {
    if (!CN) return null;
    now = now || new Date();
    var dateIso = typeof now === 'string' && isDate(now) ? now : iso(now);
    return CN.dailyNutrition(state, who, dateIso, Object.assign({ addDays: addDays, recipes: RECIPES }, opts || {}));
  }

  /* Estimated daily-average macro & micro breakdown across the current planned week, with glaring-gap detection (< 65%).
     General everyday nutrition overview only — never medical or paediatric advice. */
  function weekPlanNutrition(state, now, who) {
    if (!CN) return null;
    now = now || new Date();
    who = who === 'child' ? 'child' : 'me';
    ensureWeekPlan(state, now);
    var days = weekDays(now), targets = CN.cleanTargets(state && state.targets && state.targets[who], who);
    var totals = CN.zeroNutri(), daysPlanned = 0, mealsCounted = 0, unmatched = 0;
    days.forEach(function (d) {
      var row = state.plan && state.plan.days && state.plan.days[d];
      if (!row) return;
      var dayHit = false;
      MEALS.forEach(function (meal) {
        var m = row[meal];
        if (!m || m.status === 'skipped' || m.status === 'out') return;
        var rawTitle = m.status === 'mama' ? (m.note || '') : String(m.title || '').replace(/^Leftovers:\s*/i, '');
        var entry = who === 'child'
          ? { who: 'child', recipeId: m.status === 'mama' ? null : m.recipeId, offered: rawTitle, ate: 'Most of it' }
          : { who: 'me', recipeId: m.status === 'mama' ? null : m.recipeId, text: rawTitle, portion: 'Regular' };
        var est = CN.estimateEntry(entry, state.customFoods, RECIPES);
        if (!est.matched && m.recipeId) {
          var r = recipeById(state, m.recipeId);
          if (r && Array.isArray(r.ingredients) && r.ingredients.length) {
            var ingText = r.ingredients.map(function (x) { return x.name; }).join(', ');
            est = CN.estimateEntry(who === 'child' ? { who: 'child', offered: ingText, ate: 'Most of it' } : { who: 'me', text: ingText, portion: 'Regular' }, state.customFoods, RECIPES);
          }
        }
        if (est.matched) {
          CN.addNutri(totals, est.nutri, 1);
          mealsCounted++;
          dayHit = true;
        } else if (rawTitle.trim()) {
          unmatched++;
        }
      });
      if (dayHit) daysPlanned++;
    });
    var div = Math.max(1, daysPlanned);
    var avg = CN.zeroNutri();
    CN.addNutri(avg, totals, 1 / div);
    var rounded = CN.roundNutri(avg);
    var bars = CN.NUTRI_KEYS.map(function (k) {
      var val = rounded[k], tgt = targets[k], pct = tgt > 0 ? Math.round(100 * val / tgt) : 0;
      return { key: k, label: CN.NUTRI_META[k].label, unit: CN.NUTRI_META[k].unit, val: val, target: tgt, pct: pct };
    });
    var gaps = bars.filter(function (b) { return daysPlanned > 0 && b.pct < 65; })
      .sort(function (a, b) { return a.pct - b.pct; })
      .map(function (b) {
        return { key: b.key, label: b.label, pct: b.pct, val: b.val, target: b.target, unit: b.unit, fix: GAP_TIPS[b.key] || '' };
      });
    var summary = gaps.length
      ? gaps.map(function (g) { return g.label + ' (' + g.pct + '%)'; }).join(', ')
      : '';
    return { who: who, daysPlanned: daysPlanned, mealsCounted: mealsCounted, unmatched: unmatched, totals: rounded, targets: targets, bars: bars, gaps: gaps, summary: summary };
  }

  function removeLog(state, id) {
    var n0 = (state.logs || []).length;
    state.logs = (state.logs || []).filter(function (x) { return x && x.id !== id; });
    return state.logs.length !== n0;
  }

  function dayLogs(state, date) {
    return (state.logs || []).filter(function (x) { return x && x.date === date; });
  }

  /* Summary of what {child} ate well vs. refused in the last 14 days (for quick recall & meal planning). */
  function childSummary(state, now) {
    now = now || new Date();
    var to = iso(now), from = addDays(to, -13);
    var recent = (state.logs || []).filter(function (x) { return x && x.who === 'child' && x.date >= from && x.date <= to; });
    var liked = [], refused = [];
    recent.forEach(function (x) {
      if ((x.ate === 'Most of it' || x.ate === 'All + more') && liked.indexOf(x.offered) < 0) liked.push(x.offered);
      else if (x.ate === 'Refused / none' && refused.indexOf(x.offered) < 0) refused.push(x.offered);
    });
    return { count: recent.length, liked: liked.slice(0, 8), refused: refused.slice(0, 6) };
  }

  function validate(s) {
    if (!s || typeof s !== 'object') return null;
    var d = defaults();
    (Array.isArray(s.pantry) ? s.pantry : []).slice(0, 150).forEach(function (x) {
      if (!x || typeof x.name !== 'string' || !x.name.trim()) return;
      d.pantry.push({
        id: String(x.id || newId('p')).slice(0, 40),
        name: x.name.trim().slice(0, 80),
        qty: typeof x.qty === 'number' && isFinite(x.qty) && x.qty >= 0 ? x.qty : null,
        unit: typeof x.unit === 'string' ? x.unit.slice(0, 20) : '',
        status: STATUS.indexOf(x.status) >= 0 ? x.status : 'plenty',
        expires: isDate(x.expires) ? x.expires : null,
        cat: CATS.indexOf(x.cat) >= 0 ? x.cat : 'produce',
        added: typeof x.added === 'string' && !isNaN(Date.parse(x.added)) ? x.added : new Date().toISOString(),
        updated: typeof x.updated === 'string' && !isNaN(Date.parse(x.updated)) ? x.updated : new Date().toISOString()
      });
      if (x.rebuy === true) d.pantry[d.pantry.length - 1].rebuy = true; // 747: ran out, on the shopping list
      if (isDate(x.frozenOn)) d.pantry[d.pantry.length - 1].frozenOn = x.frozenOn; // 770
      if (x.thawed && typeof x.thawed === 'object' && isDate(x.thawed.on)) {
        d.pantry[d.pantry.length - 1].thawed = { on: x.thawed.on, exp: isDate(x.thawed.exp) ? x.thawed.exp : null, fo: isDate(x.thawed.fo) ? x.thawed.fo : null };
      }
      // 613/627: what a shopping-list tick changed, so unticking can put it back
      var bf = x.boughtFor;
      if (bf && typeof bf === 'object' && isDate(bf.wk)) {
        var bb = bf.before && typeof bf.before === 'object' ? bf.before : null;
        var bfo = { wk: bf.wk, at: typeof bf.at === 'string' ? bf.at.slice(0, 30) : null, before: bb ? { status: STATUS.indexOf(bb.status) >= 0 ? bb.status : 'plenty',
          qty: typeof bb.qty === 'number' && isFinite(bb.qty) && bb.qty >= 0 ? bb.qty : null, unit: typeof bb.unit === 'string' ? bb.unit.slice(0, 20) : '',
          expires: isDate(bb.expires) ? bb.expires : null } : null };
        if (bfo.before && bb.rebuy === true) bfo.before.rebuy = true;
        if (typeof bf.name === 'string' && bf.name.trim()) bfo.name = bf.name.trim().slice(0, 80);
        if (Array.isArray(bf.names)) {
          var bns = bf.names.filter(function (n) { return typeof n === 'string' && n.trim(); }).map(function (n) { return n.trim().slice(0, 60); }).slice(0, 6);
          if (bns.length) bfo.names = bns;
        }
        d.pantry[d.pantry.length - 1].boughtFor = bfo;
      }
    });
    if (s.plan && typeof s.plan === 'object' && isDate(s.plan.week)) {
      d.plan.week = s.plan.week;
      d.plan.note = typeof s.plan.note === 'string' ? s.plan.note.slice(0, 600) : '';
      d.plan.source = s.plan.source === 'ai' ? 'ai' : 'offline';
      d.plan.updated = typeof s.plan.updated === 'string' && !isNaN(Date.parse(s.plan.updated)) ? s.plan.updated : null;
      if (Array.isArray(s.plan.chat)) {
        var ch = s.plan.chat.filter(function (x) { return x && (x.role === 'user' || x.role === 'ai') && typeof x.text === 'string' && x.text.trim(); })
          .slice(-10).map(function (x) {
            return { role: x.role, text: x.text.replace(/\s+/g, ' ').trim().slice(0, 500), at: typeof x.at === 'string' && !isNaN(Date.parse(x.at)) ? x.at : new Date().toISOString() };
          });
        if (ch.length) d.plan.chat = ch;
      }
      if (s.plan.days && typeof s.plan.days === 'object') {
        Object.keys(s.plan.days).forEach(function (day) {
          if (!isDate(day) || !s.plan.days[day] || typeof s.plan.days[day] !== 'object') return;
          d.plan.days[day] = {};
          MEALS.forEach(function (meal) {
            var m = s.plan.days[day][meal];
            if (!m || typeof m !== 'object') return;
            var rec = {
              recipeId: typeof m.recipeId === 'string' ? m.recipeId.slice(0, 60) : null,
              title: typeof m.title === 'string' ? m.title.slice(0, 120) : '',
              status: SLOT_STATUS.indexOf(m.status) >= 0 ? m.status : 'planned',
              note: typeof m.note === 'string' ? m.note.slice(0, 200) : ''
            };
            if (m.marked === true) rec.marked = true;
            if (m.light === true) rec.light = true; // 833
            if (m.leftover === true) rec.leftover = true;
            else if (typeof m.cookDays === 'number' && isFinite(m.cookDays) && Math.round(m.cookDays) >= 2 && Math.round(m.cookDays) <= 4) rec.cookDays = Math.round(m.cookDays);
            // 791: what a made "From the freezer" meal took (so Back to plan can put it back)
            var tz = m.thawed;
            if (rec.status === 'made' && tz && typeof tz === 'object' && (tz.from === 'fridge' || tz.from === 'freezer') && typeof tz.title === 'string' && tz.title.trim()) {
              var tn = Math.round(+tz.n);
              rec.thawed = { from: tz.from, n: tn >= 1 && tn <= 20 ? tn : 1, title: tz.title.replace(/\s+/g, ' ').trim().slice(0, 80) };
              ['made', 'frozenOn', 'expires'].forEach(function (f) { if (isDate(tz[f])) rec.thawed[f] = tz[f]; });
            }
            if (rec.status === 'leftovers') {
              if (typeof m.from === 'string' && /^\d{4}-\d\d-\d\d\|(breakfast|lunch|dinner)$/.test(m.from)) rec.from = m.from;
              if (m.cookedTaken === true) rec.cookedTaken = true;
              if (m.was && typeof m.was === 'object') { rec.was = { recipeId: typeof m.was.recipeId === 'string' ? m.was.recipeId.slice(0, 60) : null, title: typeof m.was.title === 'string' ? m.was.title.slice(0, 120) : '' }; if (m.was.leftover === true) rec.was.leftover = true; }
            }
            d.plan.days[day][meal] = rec;
          });
        });
      }
    }
    if (s.prefs && typeof s.prefs === 'object') {
      var sv = SERVING_MODES.indexOf(s.prefs.servings) >= 0 ? s.prefs.servings : '2+baby';
      var bt = s.prefs.batch === true;
      if (sv !== '2+baby' || bt || s.prefs.smaller === true) d.prefs = { servings: sv, batch: bt };
      if (s.prefs.smaller === true) d.prefs.smaller = true;
    }
    if (s.bought && typeof s.bought === 'object') {
      Object.keys(s.bought).sort().slice(-4).forEach(function (wk) {
        if (!isDate(wk) || !s.bought[wk] || typeof s.bought[wk] !== 'object') return;
        d.bought[wk] = {};
        Object.keys(s.bought[wk]).slice(0, 100).forEach(function (k) { if (s.bought[wk][k]) d.bought[wk][k] = true; });
      });
    }
    (Array.isArray(s.logs) ? s.logs : []).slice(0, 400).forEach(function (x) {
      if (!x || !isDate(x.date) || isNaN(Date.parse(x.at))) return;
      if (x.who === 'child' && typeof x.offered === 'string' && x.offered.trim()) {
        var cRec = {
          id: String(x.id || newId('lc')).slice(0, 40), at: new Date(x.at).toISOString(), date: x.date, who: 'child',
          meal: ALL_MEALS.indexOf(x.meal) >= 0 ? x.meal : 'lunch',
          offered: x.offered.trim().slice(0, 300),
          ate: CHILD_ATE.indexOf(x.ate) >= 0 ? x.ate : 'About half',
          note: typeof x.note === 'string' ? x.note.trim().slice(0, 200) : ''
        };
        if (typeof x.recipeId === 'string' && x.recipeId) cRec.recipeId = x.recipeId.slice(0, 60);
        applyLogNutriMeta(cRec, x);
        d.logs.push(cRec);
      } else if (x.who === 'me' && typeof x.text === 'string' && x.text.trim()) {
        var mRec = {
          id: String(x.id || newId('lm')).slice(0, 40), at: new Date(x.at).toISOString(), date: x.date, who: 'me',
          meal: ALL_MEALS.indexOf(x.meal) >= 0 ? x.meal : 'dinner',
          text: x.text.trim().slice(0, 300),
          portion: PORTIONS.indexOf(x.portion) >= 0 ? x.portion : 'Regular',
          tags: (Array.isArray(x.tags) ? x.tags : []).filter(function (t) { return ME_TAGS.indexOf(t) >= 0; }).slice(0, 4)
        };
        if (typeof x.recipeId === 'string' && x.recipeId) mRec.recipeId = x.recipeId.slice(0, 60);
        applyLogNutriMeta(mRec, x);
        d.logs.push(mRec);
      }
    });
    if (s.aiRecipes && typeof s.aiRecipes === 'object') {
      // the ones this plan uses first, then the newest, so a restore keeps this week's
      aiKeep(d.plan, s.aiRecipes).forEach(function (k) {
        var r = s.aiRecipes[k];
        if (!r || typeof r.title !== 'string' || !r.title.trim()) return;
        d.aiRecipes[k] = {
          id: String(k).slice(0, 60), title: r.title.slice(0, 120), meal: MEALS.indexOf(r.meal) >= 0 ? r.meal : 'dinner',
          mins: Math.max(5, Math.min(120, Math.round(+r.mins || 20))),
          protein: typeof r.protein === 'string' ? r.protein.slice(0, 40) : '',
          babyNote: typeof r.babyNote === 'string' ? r.babyNote.slice(0, 300) : '',
          tip: typeof r.tip === 'string' ? r.tip.slice(0, 300) : '',
          ingredients: (Array.isArray(r.ingredients) ? r.ingredients : []).slice(0, 15).map(function (x) {
            if (!x || typeof x !== 'object') return null;
            return { name: String(x.name || '').slice(0, 60), qty: isFinite(+x.qty) && +x.qty > 0 ? +x.qty : 1, unit: String(x.unit || '').slice(0, 20), cat: CATS.indexOf(x.cat) >= 0 ? x.cat : 'produce' };
          }).filter(function (x) { return x && x.name; }),
          steps: (Array.isArray(r.steps) ? r.steps : []).filter(function (st) { return typeof st === 'string' && st.trim(); }).slice(0, 10).map(function (st) { return st.trim().slice(0, 300); })
        };
        var vw = cleanWords(r.words); if (vw.length) d.aiRecipes[k].words = vw;
      });
    }
    if (s.lastPhoto && typeof s.lastPhoto === 'object') {
      var pi = cleanPhotoItems(s.lastPhoto.items);
      if (pi.length) d.lastPhoto = { at: typeof s.lastPhoto.at === 'string' && !isNaN(Date.parse(s.lastPhoto.at)) ? s.lastPhoto.at : new Date().toISOString(), summary: String(s.lastPhoto.summary || '').slice(0, 300), items: pi };
    }
    // 764: Tell Cooking's last sentences (what each did), on the phone only
    if (Array.isArray(s.sayRecent)) {
      var sr = [];
      s.sayRecent.forEach(function (x) {
        if (sr.length >= 8 || !x || typeof x.text !== 'string' || !x.text.trim() || typeof x.at !== 'string' || isNaN(Date.parse(x.at))) return;
        sr.push({ text: x.text.replace(/\s+/g, ' ').trim().slice(0, 400), at: new Date(x.at).toISOString(),
          did: (Array.isArray(x.did) ? x.did : []).filter(function (l) { return typeof l === 'string' && l.trim(); }).slice(0, 4).map(function (l) { return l.trim().slice(0, 160); }) });
      });
      if (sr.length) d.sayRecent = sr;
    }
    // 847: what his Google assistant logged, waiting for him to check it on Tell Cooking
    if (Array.isArray(s.assist)) {
      var as = [];
      s.assist.forEach(function (x) {
        if (as.length >= 10 || !x || typeof x.id !== 'string' || !x.id || (x.kind !== 'food-log' && x.kind !== 'pantry-add') || typeof x.date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(x.date)) return;
        var its = (Array.isArray(x.items) ? x.items : []).filter(function (t) { return typeof t === 'string' && t.trim(); }).slice(0, 12).map(function (t) { return t.trim().slice(0, 80); });
        if (!its.length) return;
        as.push({ id: x.id.slice(0, 80), kind: x.kind, date: x.date, items: its, note: typeof x.note === 'string' ? x.note.slice(0, 200) : '', at: typeof x.at === 'string' && !isNaN(Date.parse(x.at)) ? x.at : new Date().toISOString() });
      });
      if (as.length) d.assist = as;
    }
    if (CN && Array.isArray(s.customFoods)) {
      var cfs = [];
      s.customFoods.slice(0, 60).forEach(function (cf) {
        if (!cf || typeof cf.name !== 'string' || !cf.name.trim()) return;
        var nu = CN.cleanNutri(cf.nutri);
        if (!nu) return;
        cfs.push({ id: String(cf.id || newId('cf')).slice(0, 40), name: cf.name.trim().slice(0, 80), serving: String(cf.serving || '1 serving').trim().slice(0, 40) || '1 serving', nutri: nu });
      });
      if (cfs.length) d.customFoods = cfs;
    }
    var CP = root.CookPlan || (typeof require === 'function' ? (function () { try { return require('./cook-plan.js'); } catch (e) { return null; } })() : null);
    if (CP && s.planner && typeof s.planner === 'object') { var pl = CP.validate(s.planner); if (pl) d.planner = pl; }
    // 701: a Leftovers meal marked as holding a serving of a dish the fridge list no longer has (pruned, dropped, or a
    // backup from another day) holds nothing: clear the mark so "from the fridge" and the saved count stay true
    if (d.plan && d.plan.days) {
      var ckKeys = {}; ((d.planner && d.planner.cooked) || []).forEach(function (c) { ckKeys[c.key] = 1; });
      Object.keys(d.plan.days).forEach(function (dd) {
        var row = d.plan.days[dd]; if (!row) return;
        MEALS.forEach(function (m) { var x = row[m]; if (x && x.cookedTaken && !ckKeys[x.from]) delete x.cookedTaken; });
      });
    }
    // the stores he prices the list at and the last answer (cook-shop)
    var CSh = root.CookShop || (typeof require === 'function' ? (function () { try { return require('./cook-shop.js'); } catch (e) { return null; } })() : null);
    if (CSh && s.shop && typeof s.shop === 'object') { var shp = CSh.validate(s.shop); if (shp) d.shop = shp; }
    if (CN && s.targets && typeof s.targets === 'object') {
      var tg = {};
      ['me', 'child'].forEach(function (w) {
        if (s.targets[w] && typeof s.targets[w] === 'object') tg[w] = CN.cleanTargets(s.targets[w], w);
      });
      if (Object.keys(tg).length) d.targets = tg;
    }
    return d;
  }

  /* A dish's Tagalog words from an AI plan: [{tl, en}], letters and spaces only, at most 8. */
  function cleanWords(ws) {
    return (Array.isArray(ws) ? ws : []).filter(function (w) {
      return w && typeof w.tl === 'string' && typeof w.en === 'string' && /^[a-zA-ZñÑ' -]{2,40}$/.test(w.tl.trim()) && w.en.trim();
    }).slice(0, 8).map(function (w) { return { tl: w.tl.trim().toLowerCase(), en: w.en.trim().slice(0, 40) }; });
  }

  /* A fridge-photo answer's items, only what the app can show and add: [{name, qty, unit, status, cat, expiresInDays}]. */
  function cleanPhotoItems(items) {
    return (Array.isArray(items) ? items : []).filter(function (x) { return x && typeof x.name === 'string' && x.name.trim(); }).slice(0, 20).map(function (x) {
      var o = { name: x.name.trim().slice(0, 80) };
      if (x.qty != null && x.qty !== '' && isFinite(+x.qty) && +x.qty > 0) o.qty = Math.round(+x.qty * 100) / 100;
      if (typeof x.unit === 'string' && x.unit.trim()) o.unit = x.unit.trim().slice(0, 20);
      if (typeof x.amount === 'string' && x.amount.trim()) o.amount = x.amount.trim().slice(0, 80);
      // 597: a count or size Claude put in the name ("eggs (x12)", "12 eggs", "milk 2L", "chicken 1.5 kg") moves out of it
      // (kept as the amount when none was given), so the fridge row reads "eggs" and matches the shopping list;
      // "2% milk" and "5-spice powder" stay as they are
      var nm = o.name, m;
      if ((m = nm.match(/^(.*?\S)\s*\(?\s*[x×]\s*(\d{1,3})\s*\)?$/i))) { nm = m[1]; if (o.qty == null) o.qty = +m[2]; }
      else if ((m = nm.match(/^(½|¼|¾|1\/2|1\/4|3\/4)\s*(?![\d%])([a-z].*\S)$/i)) && m[2].length >= 3 && !/^(g|kg|ml|l|lb|lbs|oz|cups?|tbsp|tsp)\b/i.test(m[2])) { nm = m[2]; if (o.qty == null) o.qty = { '½': 0.5, '1/2': 0.5, '¼': 0.25, '1/4': 0.25, '¾': 0.75, '3/4': 0.75 }[m[1]]; }
      else if ((m = nm.match(/^(\d{1,3})\s+(?![\d%])(.*\S)$/)) && m[2].length >= 3 && !/^(g|kg|ml|l|lb|lbs|oz|cups?|tbsp|tsp)\b/i.test(m[2])) { nm = m[2]; if (o.qty == null) o.qty = +m[1]; }
      if ((m = nm.match(/^(.*?\S)\s+(\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l|lb|lbs|oz))$/i))) { nm = m[1]; if (!o.amount && o.qty == null) o.amount = m[2]; }
      if (nm.trim()) o.name = nm.trim();
      if (STATUS.indexOf(x.status) >= 0) o.status = x.status;
      if (CATS.indexOf(x.cat) >= 0) o.cat = x.cat;
      if (x.expiresInDays != null && x.expiresInDays !== '' && isFinite(+x.expiresInDays) && +x.expiresInDays >= 0) o.expiresInDays = Math.min(365, Math.round(+x.expiresInDays));
      return o;
    });
  }

  var api = {
    MEALS: MEALS, ALL_MEALS: ALL_MEALS, MEAL_LABEL: MEAL_LABEL, PORTIONS: PORTIONS, ME_TAGS: ME_TAGS,
    CHILD_ATE: CHILD_ATE, CATS: CATS, CAT_LABEL: CAT_LABEL, STATUS: STATUS, RECIPES: RECIPES,
    SERVING_MODES: SERVING_MODES, servingMode: servingMode, servingScale: servingScale, cookSmaller: cookSmaller, dishSmaller: dishSmaller, dishChosenSmaller: dishChosenSmaller, SMALLER: SMALLER, batchMode: batchMode, setPrefs: setPrefs,
    addPlanChat: addPlanChat, clearPlanChat: clearPlanChat, weekPlanNutrition: weekPlanNutrition,
    defaults: defaults, iso: iso, weekDays: weekDays, recipeById: recipeById, guessShelfDays: guessShelfDays,
    daysUntilExpiry: daysUntilExpiry, addPantryItem: addPantryItem, updatePantryStatus: updatePantryStatus, setRebuy: setRebuy,
    removePantryItem: removePantryItem, expiringSoon: expiringSoon, sortedPantry: sortedPantry,
    frozenOn: frozenOn, thawPantryItem: thawPantryItem, refreezePantryItem: refreezePantryItem,
    matchExpiring: matchExpiring, deductRecipe: deductRecipe, applyPhotoScan: applyPhotoScan,
    ensureWeekPlan: ensureWeekPlan, lightDay: lightDay, isLightDay: isLightDay, lightenDay: lightenDay, markSlot: markSlot, SLOT_STATUS: SLOT_STATUS, leftoversFrom: leftoversFrom, swapSlot: swapSlot, restoreSlot: restoreSlot, sickSoupOffer: sickSoupOffer, SOUP_IDS: SOUP_IDS, applyAiPlan: applyAiPlan,
    shoppingList: shoppingList, shoppingListText: shoppingListText, toggleBought: toggleBought, guestsFor: guestsFor, GUEST_SHARE: GUEST_SHARE, shopText: shopText, dishSplit: dishSplit,
    logMe: logMe, logChild: logChild, updateLogNutri: updateLogNutri, removeLog: removeLog, dayLogs: dayLogs, childSummary: childSummary,
    addCustomFood: addCustomFood, removeCustomFood: removeCustomFood, setTargets: setTargets, resetTargets: resetTargets,
    dailyNutrition: dailyNutrition, nutri: CN, slotFood: slotFood, dishTitle: dishTitle, slotLogged: slotLogged,
    sameFood: sameFood, fmtQty: fmtQty, cleanPhotoItems: cleanPhotoItems, validate: validate
  };
  root.CookCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);

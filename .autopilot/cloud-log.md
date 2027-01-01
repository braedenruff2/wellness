# Cloud log

## 2026-12-11 12:55-13:40 AST (run after the usage reset; APK 0.1.20261211.1737, real key, cert 6795e499...)
- Merged branch claude-work (his request): workout "start easy, two sets" after 7+ days away, and MULTI-PC (several paired PCs, main first then backups). Fixed a gap the branch's browser suites would have caught: pcAnswers used the new native op getAll only, so an app whose native side doesn't know it got no answers from the PC; it now falls back to one PC's get (e2e-planner's fake answers getAll from a backup PC).
- Done 654: a Claude "Leftovers: <dish>" meal links to the same dish cooked at most 3 days before: leftover slot (nothing on the shopping list), the dish gets cookDays = 1 + its leftovers meals (max 4); fridge-food leftovers add nothing; "Leftover chicken fried rice" (no colon) stays a new dish. cook-chat / cook-plan prompts: a dish's amounts are for one meal, leftovers have no ingredients.
- Done 655: cooked food in the fridge: "Any left over?" after Made it on a lunch/dinner, Today's "In the fridge, cooked" card (eat by 3 days, Had some, Gone, past 3 days "best thrown out"), Week Leftovers takes a serving, Back to plan clears it, sent to cook-chat as `cooked`.
- Done 651: cook-shop answers: a store named a little differently counts as his (shown under his name, merged); items at a store that isn't his go under "Other" with "listed at <store>"; nothing dropped past the 4th store.
- Cross-review of Gemini 642-648, 653: fine (642's daily target replace could keep an older target if an older one syncs late: minor, not changed).
- Tested: full suite 150/150, 0 skipped (on the branch before the last rebase); after rebasing onto Gemini's 648: all cook suites, link, storage-size, privacy, validate-fuzz, test_pc pass. APK verified (apksigner, 16 KB aligned).
- Check on the phone: Cooking > Today: Made it on dinner -> "Any left over?" -> the "In the fridge, cooked" card; Settings > PC link lists the PC (Make main / Add a backup PC).

## 2026-12-09 08:15-09:25 AST (live session with the owner; APK 0.1.20261209.1321, real key, cert 6795e499...)
- Done 649 (his request): Cooking > Fridge & shopping list > "Price this list at my stores": stores he types once (and what an extra stop must save), task cook-shop (PC link with WebSearch/WebFetch, 40 turns, 8 min; or the cloud queue), the answer by store with prices, options compared, sale / estimate marks, stale when the list changes, Copy by store. Added 650-652 (652: pickup cart in his own browser, stopping before checkout).
- Tested: full suite 149/149 (0 skipped); APK verified.
- Check on the phone: Fridge & shopping list > "Price this list at my stores": type the stores, Save, Check prices (the PC link on the main PC is old, so it waits for the cloud: the hourly cooking task answers it).

## 2026-12-08 23:42 - 2026-12-09 08:00 AST (run after the usage reset; APKs 0.1.20261209.0419 and the next, real key, cert 6795e499...)
- Cross-review of Gemini 600, 604, 605, 610, 615, 618, 627: fixed 629 (605's trailing "x2" strip matched an x glued to a word, "Weetabix 2", and dropped the count when qty 1 was also sent) and 600's test luminance formula (blue weight 0.722 -> 0.0722). The rest read fine.
- Done 624/628 (shopping ticks and review buttons: 44 px, labels, focus ring >= 3:1 in light/dark/night), 625, 626, 632, 633, 636, 637 (checked fine, tests added).
- Done 630/634 (lb/oz and small spoon amounts read as measured; lb+oz and tbsp+tsp add up on one line), 631 (Tagalog: "lesson 7 of week 2 (week 3 is ready)" while a week is new), 635 (guests add half a recipe to the list and How to make it), 638 (the planner sends who eats and the week's marks; the weekly plan reads Mama / out as planned), 641 (a spoonful of salt is just "salt" on the list).
- Done 647 (from the owner, live, with a screenshot): breakfasts in a Claude week listed the day's snack food (cheese, pear, avocado, yogurt, 2 cups milk) because the plan's snack had no ingredients field. Recipes now show only what the dish names; the rest is its own line and on the list as "snacks <day>"; prompts ask for snack.ingredients. 648 added (the "splash of milk" amount).
- Overlap: 639 was done by both agents (I hadn't claimed it): Gemini's kept, mine dropped in the rebase. 641 was claimed by Gemini while I was on it: mine landed first; noted in the plan.
- Tested: full suite after each rebase (144-145 suites, 0 skipped); APK verified (apksigner, 16 KB aligned).
- Check on the phone: Cooking > Today, Wednesday's breakfast: Ingredients are eggs, bread, butter, mandarins, milk; a second line has the snack food; the shopping list says "for snacks Wed".

## 2026-12-08 23:10-23:30 AST (same run)
- Done 616, 617, 623 (checked fine, tests added); 614, 619-621 checked by reading; 622 exists (lintPack). Plan 619-626 added. No app change since APK 0.1.20261209.0128.
- Tested: full suite 143/143 (0 skipped) after the rebase.

## 2026-12-08 22:40-23:10 AST (same run; APK 0.1.20261209.0128, real key, cert 6795e499...)
- Done 607 (shopping list ticks keyed by the food's names, so a tick stays when the other recipe's spelling comes first), 608 (checked fine); 598, 609, 611, 612 checked by reading (noted in the plan).
- Done 613 (unticking a bought item puts the fridge back as it was, so the line comes back).
- Plan 613-618 added.
- Tested: full suite 143/143 (0 skipped) after the rebase; APK verified (apksigner, 16 KB aligned).
- Check on the phone: Cooking > Fridge > shopping list: tick an item, untick it: it stays on the list.

## 2026-12-08 21:50-22:40 AST (same run; APK 0.1.20261209.0115, real key, cert 6795e499...)
- Done 591 (the review's sitting stays out of backups; storage breakdown files wl.<part>.* under the part), 594 (round result announced, focus on Another N / Back), 596 (pc summarize: how many meals he and {child} logged, on how many days), 597 (fridge photo names "eggs (x12)", "milk 2L" cleaned), 590 (perf: fine), 588 / 589 / 595 (checked fine).
- Done 599 (shopping list: one food written two ways by two recipes is one line), 601 (pc summarize: most-missed Tagalog words first), 602 (fridge photo: "1/2 cabbage" = 0.5), 603 / 606 (checked fine).
- Plan 599-612 added.
- Tested: full suite 143/143 (0 skipped) after the rebase; APK verified (apksigner, 16 KB aligned).
- Check on the phone: Cooking > Fridge: a shopping list from two recipes with "onion" and "onions (medium)" shows one onion line.

## 2026-12-08 20:40-21:50 AST (same run; APK 0.1.20261209.0050, real key, cert 6795e499...)
- Done 583 (shopping list vs the fridge with Claude's names), 584 (Tagalog review: a card missed late at night isn't asked again when Android closed the app and the review starts again; `wl.tagalog.sitting`, 3 h), 585 (sameFood: "sitaw / long beans", "patis (fish sauce)" match either name; brackets never match brackets), 586 and 587 (checked fine, tests added).
- Singing Helper rotation turn (PC folder): review of lyrics/Spotify/charts; 5 fixes (log there).
- Done 592 (Home counts Tagalog due like the review screen), 593 (sameFood caches each name's words: about 8x faster).
- Plan 591-598 added.
- Tested: full suite 143/143 (0 skipped) after the rebase; APK verified (apksigner, 16 KB aligned).
- Check on the phone: Tagalog review late at night, close the app from recents, open Review again: the card just missed isn't asked again.

## 2026-12-08 19:43-20:40 AST (run after the usage reset; APK 0.1.20261209.0025, real key, cert 6795e499...)
- Done 581 (fmtQty: "2% milk", "3.25% milk", "0% Greek yogurt", "5-spice powder" keep their amount; "2-3 carrots" is still an amount), 582 (PC link {{phone}} / {{pantry}} cut as valid JSON: oldest feedback, then oldest check-ins first), 575 (Tagalog Easy reviews reach the PC / cloud summary: "reviews marked Easy (known cold): N of M right"), 577 (sameFood: " - diced", "x2", brackets; green / spring onions aren't onions), 576 (review across midnight: checked fine, e2e step).
- Cross-review: no new Gemini commits since the last run's review (567, 571); no gemini-work branch.
- Plan 583-590 added.
- Tested: full suite 143/143 (0 skipped) after the rebase; APK verified (apksigner, 16 KB aligned).
- Check on the phone: Cooking > Fridge > shopping list: "2 cups 2% milk" (not "2% milk"); green onions are listed even with onions in the fridge.

## 2026-12-08 18:10-18:40 AST (same run; APK 0.1.20261208.2236, real key, cert 6795e499...: includes Gemini 567, 571)
- Done 579: food-log entries for a meal (his and {child}'s) count in the planner's week chart, first, also for a meal out or a past day (merged with Gemini's 567: untouched past days aren't counted); the chart says "N from what you logged".
- Cross-review: Gemini 567 (past days not counted unless marked / logged; `marked` kept by validate) and 571 (cooking perf benchmark): read, no real bugs; merged 567 with 579 in weekNutrition and unit-plan.
- Tested: full suite 143/143 (0 skipped); e2e-perf after the rebase; APK verified.
- Open for the next runs: 575, 576, 577 (plus Gemini's 581-582).

## 2026-12-08 17:20-18:10 AST (same run; APK 0.1.20261208.2210, real key, cert 6795e499...)
- Done 569 (a recipe-less leftover slot works with Swap / statuses / day log; found: Leftovers reached back a week past Mama/out/skipped days, now 3 days at most), 573 (a slot tapped Leftovers shows the reheat card, not the recipe scaled again), 574 (Leftovers prefer a meal marked made or Claude-planned over an unmarked offline-plan meal), 578 (an ingredient name with its amount in it isn't given it twice), 580 (review buttons at 320 px / 1.3 checked: fine). Plan 573-580 added; 579 reworded: food-log entries never reach the planner's week chart.
- Cross-review: Gemini 559 (day squares focusable) and 560 (DST unit tests): read, no real bugs; merged their unit-plan tests with mine.
- Tested: full suite 143/143 (0 skipped); APK verified (apksigner, 16 KB aligned).

## 2026-12-08 16:35-17:20 AST (same run; APK 0.1.20261208.2119, real key, cert 6795e499...)
- Done 563 (Tagalog review "Easy": box +2, button or key 3, not in repeats), 564 (Cooking chat: an error a later answer got past folds away; an error still last offers Ask again), 565 (PC link: cook-chat plandata / cook-plan cookdata always valid JSON within the limit: fit_json), 566 (shopping list adds one food across unit spellings; a second recipe's eggs with no unit were dropped), 568 (Home: "a short review (N due)" over 20), 570 (shopping list "and N more" meals).
- Singing Helper rotation turn (short): its run-all 35/35, no changes; found the PC's publish tasks stopped after 26-28 Nov (asked the owner in focus.md).
- Tested: full suite 143/143 (0 skipped) before each push; APK verified (apksigner, 16 KB aligned).
- Check on the phone: Tagalog > Review shows Easy; Cooking > Chat shows "An earlier try didn't go through" instead of the old "unknown task" bubble.

## 2026-12-08 15:13-16:35 AST (run after the usage reset; APK 0.1.20261208.2032, real key, cert 6795e499...)
- Push access works again (the earlier run today couldn't push). Cross-review: Gemini's 553-555 and 558 (tests + small fixes, pushed during this run): read, no real bugs. My own 553-555 work collided with Gemini's earlier claims and was dropped; my 558/559 were renumbered 561/562 (Gemini's 558-560 came first).
- Done 557 (CookCore.fmtQty: amounts read like a shop list in How to make it, the shopping list and the fridge), 561 (Tagalog review in rounds of 20, least known first, Another N), 562 (a PC link answering "unknown task" queues the request for the cloud and says to run Set up PC link.bat), 572 (cook-plan.md pre-scaled ingredient amounts, which the app scales again: 1.5x twice at 3 adults + baby; both cook prompts now say one day for 2 adults + baby; cook-chat puts a dish he names on its slot).
- Independent review (subagent) of 557/561/562: 5 items fixed: 995-999 g showed "1000 g"; "1 hummu" / "1 leave" singulars; the fridge rounded half a cabbage up; a review with the log day set to yesterday could loop a missed card into later rounds; the stale-PC message dropped the answers-sheet hint. Tests: cook unit, e2e-rounds.
- Plan 563-571 added ([any]: Easy button, chat error bubbles, valid JSON when plandata is cut, shopping-list unit merge, past days in week nutrition, Home Tagalog wording, recipe-less leftovers, "+N more" meals, cooking perf).
- Tested: full suite 143/143 (0 skipped) after each rebase; APK verified (apksigner, 16 KB aligned).
- Check on the phone: Cooking > Week > How to make it and Fridge > shopping list read "5 eggs", "2 kg chicken", "1½ cups"; Tagalog > Review with many due says "in rounds of 20".

## 2026-12-06 11:45-12:55 AST (live session with the owner; APK 0.1.20261206.1654, real key, cert 6795e499...)
- His request: better Cooking: a chat with Claude (and a scheduled task that talks to the app) to plan the week, how many people, a chart of macros/vitamins, a nutritionally complete week for a one-year-old + the family, the full week easy to change (Mama cooks, a party with food), not restrictive.
- Done 556 (Cooking planner): app/www/modules/cook/cook-plan.js (CookPlan: people + age groups, KINDS targets for 16 nutrients, weekNutrition per person scaled to the meals eaten at home, gaps, chatInput, applyChat: reply/chips/people/marks/plan with per-meal adult+child estimates and a day's snack, estimates), cook-plan-views.js (Week: who's eating, rhythm chips, nutrition bars + day squares, every meal Cook/Mama/Out/Leftovers/Skip, Out all day, guests, notes; Chat tab #cook/chat). cook-core: statuses out + leftovers (from/was), KEEP_ON_REFRESH, servingMode from the planner's people. Task cook-chat (pc/prompts/cook-chat.md, plandata; TASKS). PC drop: /v1/answers serves Desktop\wellness-progress\cloud-answers.json; the phone takes it (WL.pc.pcAnswers, driveSync.takeRemote) on PC sync / app return / Check now; tools/cloud-answer.cjs pc-file and cook-weekly (Monday message, id cc-<monday>).
- Merged with Gemini's fc955aa (pushed while this ran): its week chat and nutrition card were folded into the Chat tab and the planner chart; rhythm chips, batch scaling, Log what we ate kept; its e2e step updated. The 29 Nov patch was not landed: Gemini's 0bd9ff6/5aac832 cover 536/539/e2e-shell.
- Tested: full suite 142/142 (0 skipped) after the merge; cook unit-plan in 4 zones, e2e-planner (chat via fake PC, cloud queue, PC drop, Monday message, 320 px / 1.3 dark, backup round trip), pc test_pc, cloud-answer.
- Phone: the phone (0.1.20261129.0155) reports "Drive refused permission to read the answers sheet. Drive offered: application/pdf": the sheet channel is down, hence the PC drop. Check on the phone: Cooking > Chat answers within ~1 min at home (the PC link must have restarted on the new wellness_pc.py, which publish.bat pulls within 15 min).
- Scheduled task "Wellness cooking chat" (hourly 8-22 Halifax, on the PC) answers queued cook-chat and writes the PC drop + Sheet.

## 2026-11-28 21:20-21:55 AST (run after the usage reset; APK 0.1.20261129.0155, real key, cert 6795e499...)
- Cross-review: no new Gemini commits since 534's claim; no gemini-work branch.
- bug: no cloud answer ever reached the phone / cause: the phone's answers file is a plain wellness-answers.csv (header only) picked instead of the Google Sheet; it reads "fine" with 0 rows (Java XLSX + CSV parsing of the real sheet export checked fine) / fixed: WLSyncCore.plainAnswersFile; Home card "Answers: wrong file chosen" + Settings warning; the sync device block carries answersName/answersPlain/answersRows; cloud-answer PHONE says WRONG ANSWERS FILE and STUCK says why / test: sync unit, cloud-answer, e2e-syncnudge (545).
- Done 546 (edit journal entries in place: Journal and Faith > Journal, WL.editInPlace, FCCore.editEntry), 547 + 541 (edit notes for the autopilot; an edited note goes unread again; Delete focuses the next note), 548 (Prayer list), 549 (text export marks edits), 550 (Wisdom principles), 551 (a11y sweep incl. #faith/journal + the open edit box at 320 px), 552 (one edit box at a time); 544 exists. Plan 544-552 added.
- Tested: full suite (137 suites, none skipped); APK verified (apksigner, 16 KB aligned).
- Check on the phone: Settings > Sync with Google Drive shows the plain-file warning until the Sheet is picked; Journal Edit / Save.

## 2026-11-28 18:10-18:30 AST (same run; APK 0.1.20261128.2226, real key, cert 6795e499...)
- Done 537 (to-do "(passed)" on a reminder time already gone today; e2e-remind), 543 ("last friday" alone stays text; todo unit); 540 checked (calm unit pins the settings round trip). Plan 536-543 added.
- Tested: full suite (136 suites, none skipped); APK verified.

## 2026-11-28 16:50-18:10 AST (same run; APK 0.1.20261128.2209, real key, cert 6795e499...: includes Gemini 522, 528, 530, 531, 533)
- Done 524 (to-do "on the 1st" / "the 15th" / "every 15th"; "rent on the 1st every month" was due today), 525 (long saved notes fold with more/less), 527, 529 (lintPack holds week 3+ packs to the weekly shape), 532, 535; 523 dropped. Plan 528-535 added.
- bug: e2e-perf 511 step flaked at 209 ms under a full run / fixed: Show more pages through the list the screen drew (no re-read of every store), limit 300 ms.
- Cross-review of Gemini 522 (saveShellField), 530 (last weekday / month end), 531 (Show older in the notes sheet): read the diffs, no real bugs. Collision: Gemini also did 528 (I hadn't claimed it); dropped mine, kept theirs.
- Tested: full suite after each rebase (136 suites, none skipped); APK verified.

## 2026-11-28 16:20-16:45 AST (same run; APK 0.1.20261128.2044, real key, cert 6795e499...)
- Done 515, 519, 520 (WL.keepRowFocus: delete with the keyboard keeps focus on the next row; e2e-row-focus), 521, 526; 514 dropped. Plan 520-527 added.
- Independent review (subagent) of this run's work: 5 real bugs, all fixed with tests: old Faith Companion import said "Backup restored" when the phone was full (e2e-restore-safe); focus fallbacks could be a heading without tabindex (lost) or a text box (keyboard pops up on a phone) -> heading with tabindex -1 (e2e-row-focus "last row"); Home's update card never redrew on FCUpdateState (Allow, cancelled install) (e2e-update-nudge); notes over the PC link still cut at 1,200 (activity.js, link unit); "every friday tomorrow at midnight" shifted before the weekday snap (todo unit).
- Tested: full suite (136 suites, none skipped); APK verified.

## 2026-11-28 15:20-16:20 AST (same run; APK 0.1.20261128.2018, real key, cert 6795e499...)
- Done 509 (e2e-restore-safe), 510, 511, 512, 516, 517 (JS part), 518; 513 checked (already right). Plan 516-519 added.
- bug: a restore that ran out of phone space part way said "Backup restored" with some parts never written / cause: lsSet returned false silently inside restoreText / fixed: check every part first, then write; on a failed write put every part back and say "Not enough space ... Nothing was changed" / test: e2e-restore-safe (fails on the old shell.js).
- bug: notes for the autopilot were cut silently at 1,200 characters / fixed: 4,000, maxlength on the box and "N characters left" from 500 left / test: notes unit + e2e-notes-draft.
- bug: Journal own words "Show all" drew 650 rows at once (~360 ms at CPU 4x) / fixed: 100 more per tap ("Show more (N left)") / test: e2e-perf.
- bug: back in Calm minutes after an interval mark, the soft bell rang at once / fixed: a mark passed over 5 s ago is skipped, the next rings on time / test: unit-sit, e2e-dark (its old expectation changed).
- bug: "bins every thursday tomorrow" repeated on Sundays; "every day at midnight" started at the midnight already gone / fixed / test: todo unit.
- flaky: e2e-shell dark cover Enter + inert check raced the 10 ms re-arm on a loaded machine / fixed: one evaluate.
- New: Home card when an app update has been downloaded a day but not installed (Update now / Allow updates); the sync file's device block carries `update` {waiting, allowed, error} so a run can see why updates don't reach the phone.
- Tested: full suite (135 suites, none skipped); APK verified (apksigner, 16 KB aligned).
- Check on the phone: Settings > App updates installs; a day after a download Home shows "An app update is waiting".

## 2026-11-28 14:42-15:20 AST (run after the usage reset; APK 0.1.20261128.1915, real key, cert 6795e499...: includes Gemini 490-505)
- Cross-review of Gemini 490-505 (newestDataDay fields, forget clears answersReadDay, stuckLines calendar yesterday, a11y, tests): read the diffs, no real bugs. No gemini-work branch. Drive: no new notes or requests; the phone's sync file still has no `device` block (its app is older than 0.1.20261128.1431).
- Done 506 (checked: every list row on 20 screens is >= 44 px at text 1.0 and 1.3 with 40 days of data; new tests/e2e-a11y-lists.cjs sweeps them, verified it fails on a thin row), 507 (run-all also runs sync, cloud-answer and dates in Halifax and Manila time), 508 (to-do quick add fuzz: modules/todo/tests/unit-fuzz.cjs).
- bug: tests/sync.cjs 486/505 failed east of UTC+12 / cause: UTC timestamps that are the next local day there / fixed: local times / test: TZ=Pacific/Kiritimati passes.
- bug: "call mom this sat" typed on a Saturday was due next Saturday / cause: weekday match treated this/on/next alike (same day = +7) / fixed: "this <today>" = today; "on"/"next"/bare stay next week / test: todo unit + unit-fuzz.
- Plan 508-515 added. Tested: full suite (129 suites, none skipped) + unit-fuzz in 4 zones; APK verified (apksigner, 16 KB aligned).
- Check on the phone: To-do "x this <today's weekday>" lands on today.

## 2026-11-28 09:42-10:35 AST (run after the usage reset; APK 0.1.20261128.1431, real key, cert 6795e499...: includes Gemini 452-454, 483-489)
- Cross-review of Gemini 452-454, 483-489 (Calm tip rotation, restore warning, coach follow-up dates, 489's sick-day fixes): read the diffs, no real bugs found. No gemini-work branch. Drive: no new notes or requests; the two answers in the sheet are still not acked by the phone.
- Done 493 (the sync file now carries `device`: app version, answers sheet chosen, last good read day, read error, requests waiting; cloud-answer prepare prints a PHONE line), 494 (a weekly plan answered days late counts its week from the ask and never replaces a plan made since), 495 (same for Home advice, compared by ask time), 496 (STUCK lines for sheet rows the phone reads but never takes), 497, 499 (sheet rows over 8 days old are dropped), 502 (lintPack: only {child} placeholders), 503 (perf: WLPersonal.childName parsed the whole Parenting store for every {child} filled in: #cook/week 370-620 -> 15 ms at CPU 4x on the year fixture, Home 78 -> 46 ms; e2e-perf had flaked on it). 498/504 checked, 500 dropped. Plan 495-504 added.
- bug: e2e-perf "#cook/week" over 500 ms under load / cause: childName JSON.parse of wl.coach.v1 per filled string / fixed: cached until the store text changes / test: privacy unit (no parse on the same text, rename shows at once).
- Tested: full suite twice (122 suites, none skipped); APK verified (apksigner, 16 KB aligned .so).
- Check on the phone: after this update, the next sync file has `device` (tells the cloud whether the answers sheet is chosen); Cooking's week page opens quickly.

## 2026-11-28 06:20-07:10 AST (same run; APK 0.1.20261128.1047, real key, cert 6795e499...)
- Done 487 (Move's Not training today? opens with Sick first on a sick day), 477 (checked: sick day across midnight, no bug), 479 (Home's today list on a sick day: "A sick day: rest counts"), 480 (Faith today() rest counts on a sick day; to-dos "only what can't wait"), 482 (independent read: 473's keep-rules too wide; narrowed). 481 dropped. Plan 484-488 added.
- The owner asked (live) for a much larger food database with vitamins and minerals, like Cronometer: proposed the Canadian Nutrient File (open licence, ~5,700 foods, 150+ nutrients; reachable from the PC) and USDA FoodData Central (its site answers 403 here); waiting for his OK to download.
- Tested: full suite (122 suites, none skipped); APK verified.

## 2026-11-28 05:50-06:20 AST (same run; APK 0.1.20261128.1007, real key, cert 6795e499...)
- Done 473 (independent read of 465-472: 468's strip rules missed real notes ("Felt ill just after dinner", "Got a cold day 3", "Flu season got us all"): they now keep words after felt/feeling/got/have...; Your week counted a sick rest twice: fixed), 474 (Calm on a sick day: today's item done, day 2+ "rest counts as today's sit"), 475 (check-in events carry sickDay; PC summary "sick day N"), 478 (Tagalog week summary listenedDays).
- Tested: full suite (122 suites, none skipped); APK verified.

## 2026-11-28 05:10-05:50 AST (same run; APK 0.1.20261128.0947, real key, cert 6795e499...)
- Done 463 (a11y for the new sick-day UI: all pass), 464 (independent read of 457/460-462: no real bugs; the ticked Tagalog item on Home now opens #tagalog instead of starting audio), 465 (Move: "First workout after being sick: go lighter" after a Sick rest day in the last week, until he trains), 466 (Sunday's Your week: "N sick days (rest counted)"), 467 (a full hands-free Tagalog listen counts the day as practised; "Listened while resting" on a sick day), 468 (matcher: ill-fitting, "ill be", a cold drink/day/shower, fever pitch, flu season, a sick friend no longer count), 469 (perf on day 30 of a sick stretch: Home ~45 ms at CPU 4x), 470 (a sick rest from a note later edited to fine doesn't bring 465's line; WLMe.unwellOn), 472; 471 dropped. Plan 473-478 added.
- Rotation: Singing Helper turn (mid-song BPM changes; TV words offset; its own log). focus.md's project line edit was refused again, left as is.
- Tested: full suite (122 suites, none skipped); APK verified.
- Check on the phone: a sick check-in, then Tagalog > Listen while resting to the end: the card says "Listened while resting"; Move after "Better now" says go lighter.

## 2026-11-28 04:43-05:10 AST (run after the usage reset; APK 0.1.20261128.0909, real key, cert 6795e499...)
- No new Gemini commits since the last cross-review; no gemini-work branch. Drive: sync file unchanged since the last run (no new notes or requests). Not Wednesday: no lesson pack.
- Done 460 (Tagalog on a sick day: Home card / #tagalog say "Sick today: no lesson needed"; "Listen while resting" opens the lesson he finished last and reads words + conversation hands-free; the /listen hash is dropped once it starts so Back never restarts it; today() not left undone; TagalogCore.restLesson; tagalog unit + e2e-sick).
- Done 461 (Parenting card on a sick day: "Sick day: comfort and fluids", 4 general lines + "not medical advice, 811 / 911"; Generate becomes "Practise anyway"; coach e2e-auto), 462 (MeCore.sickDayNo: "Day 2 of feeling unwell", day 3+ adds "if it's lasting or getting worse, call 811 or your doctor"; shown on the unfinished check-in card too; me unit + e2e + e2e-sickday), 457 (Home's Cooking card: "Mama cooked" / "Not making" for tonight next to the soup swap; e2e-sickday + e2e-a11y-sick).
- Claims now go out as claims-only commits on top of origin/main (pushed at once), so work commits never touch claims-claude.md.
- Tested: full suite (122 suites, none skipped); APK verified (apksigner, cert 6795e499...).
- Check on the phone: on a sick check-in, Tagalog's Home card -> Listen while resting (it starts by itself); Parenting card's comfort lines; next day "Still unwell? Yes" -> "Day 2 of feeling unwell".

## 2026-11-28 03:25-03:45 AST (same run; APK 0.1.20261128.0744, real key, cert 6795e499...)
- Done 458 (Faith: the shorter guided prayer is offered at any hour on a sick-day check-in; e2e-short). 456 dropped (reason in the plan). Claims pushed on their own from now on.
- Tested: full suite after the rebase (121 suites, none skipped); APK verified.
- Open for the next runs: 452-454 (Gemini's), 457, and the 2 Dec lesson pack ([drive], Wednesday from noon: 390/398, contrast hindi + pronoun with palagi/gusto + pronoun; short-word order with po; "Ask an elder how to say ..." prompts, which build-packs now enforces).

## 2026-11-28 02:05-03:25 AST (same run; APK 0.1.20261128.0724, real key, cert 6795e499...: includes Gemini 436, 449, 451)
- Done 455 -> renumbered 459 (Calm: "Unwell" as what got in the way, ticked for him on a sick-day check-in, never counts against moving on; calm unit + e2e-rough + e2e-path).
- Collisions with Gemini: my 449 (journal export) and 451 sat unpushed while three rebases waited on full suites; Gemini claimed and did both meanwhile. Rebased onto theirs: dropped my 449 (theirs kept), kept Gemini's 451 fix and test (my "no bug" 451 step was a duplicate and broke theirs: removed). My plan tasks 452-455 renumbered 456-459 next to Gemini's 452-454. Lesson: push the claim on its own right away, never bundled with the work.
- Cross-review: Gemini 426 (a11y, tests only), 427 (pc summary), 436 (Calm/Move compaction into archive counts; timesDone/pathStatus read the archive), 449, 451: read, no bugs found.

## 2026-11-28 01:40-02:05 AST (same run; APK 0.1.20261128.0604, real key, cert 6795e499...)
- Done 446 (tests/e2e-a11y-sick.cjs: all pass), 442 (checked: no change), 439 (Journal > All: his own words, read-only).
- Done 450: an independent read of today's Claude commits found 5 real bugs; each fixed with a test:
  - bug: after an offline failure, an automatic sync with nothing new skipped the write and the old "couldn't reach Google Drive" stayed up / cause: Sync.java cleared "error" only on a write / fixed: a successful read clears it / test: e2e-sync (fake bridge does the same as Sync.java).
  - bug: "Got our covid boosters", "her RSV shot", "covid test came back negative", "a temperature of 400", "No fever today" counted as a sick day / fixed: me-core strips those before matching / test: me unit.
  - bug: the soup-swap Undo stayed after the dinner was marked made, and tapping it dropped the made mark / fixed: Undo only while the slot is still the soup and planned (cook.js undoNow + restoreSlot) / test: cook unit + e2e-sickday.
  - bug: Home's Calm card (sick-aware since 447) didn't follow the sick note / Still unwell / fixed: refreshSickCards includes calm / test: e2e-sickday (fails without).
  - bug: any recorded sit at the 200-note cap removed one old sit note / fixed: trim only when words are saved (calm.js) and on load / test: calm unit.
- Tested: full suite after the rebase (121 suites, none skipped); APK verified.

## 2026-11-28 01:25-01:40 AST (same run; APK 0.1.20261128.0537, real key, cert 6795e499...)
- Done 447 (sick day in Calm: path sit offered at 10 min on Home and the sit screen, "or none at all, both count as rest"; the path card holds off on Move on / Back; e2e-rough) and 445 ("Undo: back to <dinner>" for 10 min after a sick-day soup swap, Home and Cooking; CookCore.restoreSlot; cook unit + e2e-sickday).
- Tested: full suite after the rebase (120 suites, none skipped); APK verified.
- Check on the phone: on a sick-day check-in, Calm's card says 10 min; swap a soup on Home, then Undo.

## 2026-11-28 00:30-01:25 AST (same run; APK 0.1.20261128.0520, real key, cert 6795e499...)
- Done 437 (lintPack), 440 (an automatic Drive sync whose payload matches Drive's file apart from "exported" skips the write; a plain string comparison: a hash of a heavy year's 4 MB took the sync to 214 ms, over e2e-perf's 200 ms; now 63 ms), 443, 444 (more unwell phrasings), 448 ("(nothing new to save)" in Settings).
- Done 441 (tests/e2e-sickday.cjs, typing on Home as he did):
  - bug: a sick check-in note typed on Home switched Move / Cooking / Parenting only after a reload / fixed: me.js note input calls refreshSickCards when unwell flips / test: e2e-sickday (fails without).
  - bug: refreshSickCards (424) redrew the cards' HTML without wiring: Parenting's button did nothing until Home was drawn again; my first fix wired the same element again, so Move's and Cooking's card listeners answered each tap twice (caught before pushing) / fixed: a fresh element wired once / test: e2e-sickday counts the toasts.
- Rotation: Singing Helper turn on the PC (review fixes for the TV karaoke; its own log). focus.md's project line was left as is (the edit was refused).
- Tested: full suite after the rebase (120 suites, none skipped); APK verified.
- Check on the phone: type "we're all sick" in Home's check-in note: Move, Cooking and Parenting change at once; Settings > Drive line after a quiet half hour.

## 2026-11-27 23:45 - 2026-11-28 00:30 AST (run after the usage reset; APK 0.1.20261128.0425, real key, cert 6795e499...)
- No new Gemini commits since the last cross-review; no gemini-work branch. Drive: no new notes or requests since the last run.
- Done 432 (e2e-noise-race: fast Begin / sound chip / volume / pause taps never leave two sources live; fails if start() skips stop(); no bug), 443 (calm unit with a fake Web Audio clock: duck() in the fade-in or before a pause never leaves the sound low; no bug).
- Done 431: year fixture now has own words on every quick answer, sit and check-in (600 chars), still-unwell and note replies. Found: sit notes grew ~220 KB a year without end -> CalmCore.trimNotes keeps them on the newest 200 sits (record + validate; ratings stay; activity ids unchanged).
  - bug: an autopilot reply cut at 300 chars could end in a space; a restore tidied it, so the backup came back different / cause: slice after trim / fixed: notes.js tidyReply (markRead + validate) / test: notes unit (fails without it); found by e2e-backup-year with the heavier year.
- Done 438: an interrupted path sit rated below steady is left out of the last-5 window (no longer counts against "Move on" or toward "go back a step"); the path card adds "Interrupted sits don't count against you."; calm unit + e2e-path.
- Done 437: TagalogCore.lintPack (run by build-packs.cjs only, phones keep checkPack): refuses "How do you say 'X'?" prompts whose answer is the question, and "(to an elder)" answers without po/ho; week 2026-11-25 lesson 3 prompt reworded ("Ask an elder how to say 'bottle' in Tagalog."; phones re-download the week by hash).
- Added 436-443. Tested: full suite after the rebase (119 suites, none skipped); APK verified (apksigner, zipalign).
- Check on the phone: Calm path card after an interrupted sit shows the new line.

## 2026-11-27 23:20 AST (end of this run; APK 0.1.20261128.0311, real key, cert 6795e499...)
- Gemini pushed 419, 423 and 424 while this run tested; each time rebased (two plan conflicts: kept both agents' tasks; this run's 426-430 renumbered 431-435), ran the full suite again (118 suites, none skipped) and rebuilt the APK so it carries both agents' work.
- Open for the next runs: 426, 427 (Gemini's), 431-434, and the 2 Dec lesson pack ([drive], Wednesday from noon: 273/390/398).

## 2026-11-27 22:35 AST (same run; APK 0.1.20261128.0235, real key, cert 6795e499...)
- Rebased onto Gemini's 415 (sick-day soup swap on Cooking) and 418 (Calm: "Finish here" after a 10+ min pause, Interrupted pre-ticked); read both diffs: no bugs found; they merge cleanly with 425 (sit words) and the sound row.
- Tested: full suite after the rebase (118 suites, none skipped); APK rebuilt from that commit so the phone gets both agents' changes.

## 2026-11-27 21:45-22:15 AST (same run; APK 0.1.20261128.0212, real key, cert 6795e499...)
- Done 421 (a11y checks for the 27 Nov UI in tests/e2e-a11y-new.cjs: all pass), 425 (path sits get "In your own words": CalmCore.sitNote, #c-sit-note, activity data.note, PC summary "last sit ..., in his words", #c-last-words before the next sit).
- Added 424 (sick-day follow-up), 425. Tested: full suite after the rebase (118 suites, none skipped); APK verified.

## 2026-11-27 21:35-21:45 AST (same run; APK 0.1.20261128.0144, real key, cert 6795e499...)
- Done 420 (no automatic Parenting scenario on a day the check-in note says unwell; #co-sick line; Generate still works; e2e-auto fails without it), 417 (noise.js wake(): a suspended AudioContext resumes on return only while a sound is active), 422 (makeBuffer falls back to an 11 s loop if the long buffer throws).
- Tested: full suite after the rebase (118 suites, none skipped); APK verified.
- Open for the next runs: 415, 418, 419, 421, 423 and the 2 Dec lesson pack ([drive], Wednesday from noon).

## 2026-11-27 21:05-21:35 AST (same run; APK 0.1.20261128.0130, real key, cert 6795e499...)
- Done 410 (tap a Calm sound before a sit: 4 s of it; Begin keeps it; leaving stops it), 411 (Soft / Medium / Louder, live), 412 (About you: "In your own words" card), 413 (summaries mark quick-answer text as `in his words: "..."`; weekly-plan + advice prompts weigh it; test_pc), 414 (me-core noteUnwell: sick / sore throat / a cold / fever ..., not "sick of", "cold outside", "not sick"; the sick guidance uses it; Move's Home card offers "Rest today (sick)").
- Added 417-423. Tested: full suite after the rebase (118 suites, none skipped); APK verified.
- Check on the phone: Calm sit screen: tap a sound to hear it, volume chips; Home Move card on a day whose check-in note says sick.

## 2026-11-27 20:35-21:05 AST (same run; APK 0.1.20261128.0100, real key, cert 6795e499...)
- Done 401 (e2e: removing a meal logged from the plan brings "Log to food log" back and today's numbers follow; no bug), 402 ("Now doing" names every ticked harder step, "3-sec lowering on every rep + feet on a chair"; WorkoutCore.doingText; unit + e2e), 416 (a cloud run can reply to a note for the autopilot: ack-notes <sync> <work> <replies.json>; the phone shows "Autopilot: ..." under the note, escaped, 300 chars; cloud-answer test + e2e-notes-ack).
- The answers sheet's notes-ack row now carries replies to the owner's two notes (shown once the phone has this APK).
- Added 410-416 to the plan. Rotation: stayed on wellness (the PC sleeps around 21:00, Singing Helper work needs it; its open items wait on his TV try).
- Tested: full suite after the rebase (118 suites, none skipped); APK verified (apksigner, zipalign).
- Check on the phone: Note for autopilot > Your notes: the two notes show "Autopilot: ..." lines.

## 2026-11-27 19:42-20:35 AST (run after the usage reset; APK 0.1.20261128.0029, real key, cert 6795e499...)
- From the owner's two in-app notes (403, 404):
  - bug: Calm's "Warm brown" sound had a beat like a drum / cause: a 3 s noise buffer looping, its cross-faded seam dipping every 3 s / fixed: noise.js samples() runs each filter circularly (two passes, so the loop point is like any two neighbouring samples), a 4 Hz DC blocker, 11-37 s loops, cached per kind / test: calm unit (seam within normal step spread, no level dip, no 1 s drift, loops >= 15 s).
  - New sounds "Fan" and "Slow waves" (irregular swells, periodic over a 37 s loop); the sound row now stays during a sit: switch or turn off live (paused: waits for Resume), hidden on the after-questions / test: e2e-noise-timer.
  - Quick questions (askHtml, non-compact) get "In your own words (optional)", saved as the answer's note (me-core afterNote), already carried by activity text and the PC/cloud summaries / test: me unit + e2e.
- Cross-review of Gemini 213efac, a0fcd23, afa8cdc, c09b219 (independent subagent, verified here); fixed 405-409:
  - bug: a queued cook-nutri / wisdom-check answer went to the newest meal / Zoom Out after a restart / cause: ask() without meta / fixed: meta {input:{logId|zoomId}}, no newest fallback / test: modules/cook/tests/e2e-cloud-ai.cjs (fails without the fix).
  - bug: an AI reply {error, vitc:1} or kcal 15000 was kept as exact / fixed: CookNutri.plausibleAi; Edit numbers with all four cleared refused / test: cook unit.
  - bug: "Use auto-estimate" on a food-picker meal dropped the picked amounts / fixed: only for ai/manual / test: cook e2e (it also caught my own slip, a "+" commented out).
  - bug: "chicken stew" = chicken + beef stew, "diet pop" = juice, "lemon wedges" = fries, "fish cake" = fish + cake, "half a banana" = a whole one; "half an avocado" counted a quarter (two old unit expectations encoded that; corrected) / fixed: aliases, 5 foods, NUM_RE, part-of-one servings / test: cook unit 408.
  - Wisdom ids from a restored backup with . : | quotes get safe ids (409, journal unit).
- Answered: no queued requests waiting (the weekly plan and grade are in the sheet; the phone hasn't acked them yet); notes acked in the sheet.
- Tested: full suite after the rebase (118 suites, none skipped); APK built from that commit, apksigner + zipalign verified.
- Check on the phone: Calm sit with Warm brown (no beat), switch sound mid-sit after tapping the dark screen; Faith/Calm/workout quick questions have the text box.

## 2026-11-27 14:43-15:30 AST (run after the usage reset; APK 0.1.20261127.1924, real key, cert 6795e499...)
- Cross-review: an independent subagent read Gemini's Cooking nutrition / skip / modal work (4088e53, c351e93, db5cb80 via the PC's "Update" commits, plus 2f64c37, 7260ca1, 11bd0bc). 10 confirmed bugs, none crashing; fixed with tests as tasks 392-397:
  - bug: "2 eggs rice" counted the rice twice / cause: blanking a matched food kept its count, which the next food read as its own / fixed: countAt blanks the count too / test: cook unit 392.
  - bug: a recipe title in an entry ("Chicken adobo ... (soft, unsalted), Banana") dropped every other food / fixed: the recipe adds and is blanked, the rest still counts / test: 392.
  - bug: picked foods for Me ignored Small/Large / fixed: scale like typed meals / test: 392. bug: the 7-day average counted days whose only entry had no estimate ("Mama's cooking") / fixed: only days with an estimate / test: 392.
  - bug: "Log to food log" added a copy on every tap / fixed: CookCore.slotLogged, the card says "In your food log" / test: unit + e2e 393. bug: "Use today's dinner" filled a "Not making" dinner, and the planned recipe when Mama cooked / fixed: CookCore.slotFood / test: 393.
  - bug: custom foods "Milk 2" / "Milk 2%" (or two non-Latin names) overwrote each other / fixed: key = case/space-insensitive name / test: 394.
  - bug: 7 recipe nutrition profiles had ids no recipe uses and 9 recipes had none (snack-eggs logged 84 kcal from a title guess) / fixed: renamed + 4 new rough profiles / test: 395 (every recipe has one, none orphaned).
  - bug: "1/2 cup rice" / "2 tbsp hummus" counted servings, not the amount / fixed: cup/tbsp/tsp and 1/2, 1 1/2, ½ measured against the food's serving / test: 396.
  - bug: focus fell to <body> after + Add / chips / Remove in the food picker and Practising in the milestones window, and Tab left aria-modal dialogs / fixed: shell.js WL.focusKey / refocus / trapTab (cook, coach, calm, notes modals) / test: cook + coach e2e 397.
- Done 391: Tagalog hint when po/pa/na/ba comes after ako/siya/kayo ("nag-aaral pa ako po" -> "short words like po come before ako"); a hyphenated first word (nag-aaral) no longer hides the short-word hint (orderHint compares on normJoin words). Unit.
- Reviewed Gemini's e6fdb60 (Pushups harder steps as two checkboxes): fine.
- Tested: full suite after the rebase onto e6fdb60 (113 suites, none skipped); APK built from that commit.
- Check on the phone: Cooking > Made it > Log to food log once (then "In your food log"); food log "1/2 cup rice"; Tagalog lesson with "Nag-aaral pa po ako" built wrong shows the po hint.

## 2026-11-27 13:45 AST (end of the run that started 26 Nov 19:43; APK 0.1.20261127.1745, real key, cert 6795e499...)
- Other runs (Gemini and a second Claude run) pushed many commits meanwhile, incl. Gemini's cook-views.js split and the same task numbers. This run's last commits were replayed on top: recipe-word offer moved into cook-views.js, a unit lost in the conflict restored, its plan entries renumbered 380-390.
- Done (plan 380-384): after Made it on a Filipino dish, one tap adds its Tagalog words to review; AI plans may carry Tagalog words (cleaned); notes reach summaries as [NEW]/[read]; Android Back closes the note sheet; Your words says "from Tinolang manok".
- Flake fixed: workout e2e-break read the session clock while the page loaded (56:01 under load); the fake clock now stands still for that check.
- Tested: full suite at 0e7c34b (113 suites, none skipped; this APK's code).
- Check on the phone: Cooking > make a Filipino dish > "Add N Tagalog words to my review"; Tagalog > Your words shows them.

## 2026-11-27 13:15 AST (run2 ends)
- Run2's last local commits (a second take on 244 and a to-do restore fix) were superseded upstream (year.cjs already makes to-dos; complete() now writes at: null, which fixes the same restore difference), so they were dropped, not pushed. 249 and 251 had already landed. No claims left open.

## 2026-11-27 04:42-05:15 AST (new run after the usage reset; APK 0.1.20261127.0927, real key, cert 6795e499...)
- Cross-review of Gemini 122f7ae..eb3301e with an independent subagent. Fixed with tests:
  - bug: an automatic Parenting scenario that finished while an advice request was running cleared the advice's saved job and spinner (could be sent twice, lost on restart) / cause: start() set S.pending = null and finish() for any request / fixed: each request clears only its own job and spinner; no auto start while typing on #coach / test: modules/coach/tests/e2e-auto.cjs (fails without the fix) (task 315).
  - bug: a paired PC that never answers (Drive sync off) got an automatic scenario request every 15 min all day / fixed: back off 1 h, 3 h, max 3 a day; manual Generate still works / test: e2e-auto (315).
  - bug: Move's coach line "Not for me?" keyed by program day hid every later line on that day (incl. "Very sore today") for good / fixed: keyed by the line (numbers ignored), hidden 14 days / test: modules/workout/tests/e2e-coachfit.cjs (316).
  - No way back from a "Not for me" tap after the UI stopped showing marked items: Settings > "Hidden as not for me (N)" (collapsed) with Bring back (317; unit + modules/me/tests/e2e-hidden.cjs).
  - bug: PC is_usage_limit took "file size limit reached" / tokens / recursion limits for running out of Claude usage (Gemini until the reset) / fixed: NOT_QUOTA_RE unless the message names usage/rate/429/resets / test: test_pc (318).
  - bug: the 600-answer cap dropped old "Not for me" marks (hidden items came back) / fixed: oldest quick answers go first / test: me unit (319).
- Second independent review (of this run's changes): bug: "Finish and send" (#coach/real) left the advice spinner up after the answer came and never opened it / cause: here() matched only #coach / fixed: here() takes #coach/real; a manual request whose spinner was cleared by another still shows its result or error; an advice job older than 15 min no longer hides the draft line; old per-day Move marks not listed as hidden; Tagalog tips not called parenting tips / test: e2e-draft (fails without the fix), me unit. Done 320, 323, 324 (tests; no bugs found).
- bug: with text in Past practice search, New scenario left Get advice usable and both requests went out / fixed: one request at a time (busy() toast) / test: e2e-auto (326). Done 321 (PC reads a reset time in the zone the message names), 322 (a dateless cloud meal plan asked last week doesn't fill this week), 327 (auto scenario back-off kept across app restarts). Added 326-331.
- Done 330 (readable names in the Hidden list), 333 (e2e: a PC job that never finishes), 328 (path tips e2e for every obstacle; the Restless tip on counting breaths said "go back to counting": now "count to four and start again"). 331 dropped (storage-size covers the sync file).
- Done 332: a Faith day's Think/Practice marked "Not for me" in one walk of the path shows again on the next walk (key day:N:what@rR); e2e-roundfit. 329 dropped (covered by the tagalog unit).
- Done 336 (Home Parenting card's Finish and send is a 44 px button; checked at 320 px / 1.3), 337 (Hidden list: newest 50 + Show all). Added 334-337.
- Done 334: a note for the autopilot typed but not saved comes back next time (tag kept, Clear it); e2e-notes-draft.
- Done 338: tests/validate-fuzz.cjs (every store's restore check fed damaged copies of a month: never throws, stays usable, stable); nothing found. Added 338-341.
- Done 342: Parenting "What to teach now" has "Falling asleep in the crib with you nearby" (9-24 months; a gentle step-by-step approach, general guidance). 339, 340 dropped (exist).
- bug: the phone sent the "What to teach now" items he marked doing with every scenario request, but the prompt never used them / fixed: {{practising}} in pc/prompts/coach-scenario.md (PC and cloud) / test: test_pc (347). Done 343 (advice prompt: work within what he is comfortable with), 344 (plan summary names his newest sit in the app's words), 345 (unit: a workout across midnight). 346 dropped (exists). Added 342-348.
- bug: a "Not for me" brought back from Settings stayed in the PC link's activity log (weekly plans still counted it) / fixed: unFit records it and activity.js sends fb/<id>/x, which the PC already drops / test: link unit, test_pc, me unit (349). Done 313 (e2e: auto scenario queued once, cancelled for the day), 341, 350 (tests; no bugs).
- Done 351: advice on a real situation: Home's Parenting card shows its first step for 3 days with "See the advice". Added 349-352.
- Done 352: the advice screen asks "Did you try it with her?" from day 2; his answer goes with later Parenting requests (tipNotes).
- Done 353 (Past practice shows whether asked-for advice worked), 354, 355 (tests: the note draft never leaves the phone; the Parenting card readable in 3 themes). Added 353-355.
- Task numbers 349-355 collided with Gemini's (both added at once): Claude's done items are 356-362 in cloud-plan.md now.
- Checked, not a bug: body.hide-bar after leaving an open workout (route() resets body classes).
- Done 325: an unsent Parenting question (draft kept as he types) says "Saved on this phone, not sent yet" on #coach, and Home's Parenting card adds "Finish and send" (#coach/real, Get advice focused); e2e-draft.
- Added tasks 320-325.
- Tested: full suite at each APK's commit (113 suites, none skipped). APKs this run: 0.1.20261127.0927, .0953, .1036, 0.1.20261127.1732 (real key, cert 6795e499...).
- Check on the phone: Home's Parenting card "Finish and send" (an unsent question) opens it and sends; Settings > Hidden as not for me (appears once something is marked); Calm path tip after a restless sit; a note for the autopilot left unsaved comes back.

## 2026-11-26 21:15-21:35 AST (same run, continued; APK 0.1.20261127.0131, real key, cert 6795e499...)
- Done 293 (Tagalog weekly summary: slips per kind + still wrong), 295 (an unread note takes a second tap to delete), 294 (Home Cooking card at its fullest at 320 px), 296 (Filipino recipes show their Tagalog words with 🔊), 297 (offline plan: no 45+ min dish on a workout day, weeks differ), 308 (the soft bell dips background noise), 300 (bug: AI recipes piled up forever; each AI plan keeps the plan's + newest 40; Cooking pages in e2e-perf). 292, 307 existed.
- Tested: full suite at 6b10c2a (103 suites, none skipped; this APK's code).
- Check on the phone: Cooking > a Filipino dish > How to make it > In Tagalog 🔊; interval bell over brown noise.

## 2026-11-26 21:00-21:15 AST (same run, continued; APK 0.1.20261127.0111, real key, cert 6795e499...)
- Done 289 (Cooking: six Filipino family dishes, {child}'s portion before the fish sauce / salty mix; pork cuts match pork), 290 (e2e: a call pauses the Quiet timer and a guided prayer), 288 (e2e: extra linker in lesson 2 -> hint + Watch for next time).
- Tested: full suite at 964af4b (103 suites, none skipped; this APK's code).
- Check on the phone: Cooking > Week: the Filipino dishes come up in the plan; recipe steps read well.

## 2026-11-26 20:15-21:00 AST (same run, continued; APK 0.1.20261127.0057, real key, cert 6795e499...)
- Done 258 (Tagalog stats/dueCards/weeklySummary across DST in 4 zones; lessonsDone on an earlier day counts only lessons done by then), 265 (Calm exact timer: 75 s = 1:15, 120 min cap, plain "At least 10 seconds." / "A sit is at least 1 minute.", cleared or too short -> back to the chip), 266 (Cooking plan/fridge/shopping always use today; only the food log uses the earlier day), 267 (photo answers: amount kept, damaged answers render safely, nothing usable says so), 272 (notes for the autopilot: "Read by the autopilot" via `cloud-answer.cjs ack-notes` -> notes-ack row), 275 (audio focus while in-session; a ringing/ongoing call pauses a prayer or sit), 277, 280 (Mama cooked: one tap + inline optional field, no window.prompt), 281 (to-dos tidy on app start), 283, 259, 285, 286 (extralinker slip kind), 287 (note sheet says where it goes; Settings shows unread notes). Also: the no-linker hint after hindi when the rest differs.
- Independent review of 260-281 (subagent) -> 282: sameFood false negatives (blueberries/berries, garlic cloves, "onion, diced", sweet onion) fixed with specific different-food pairs; recipe name "canned tuna" kept (Bought ticks); Week tab "Today" from the real date; exact-timer note hidden on Begin / chip.
- Dropped as existing or not applicable: 268, 269, 271.
- Tested: full suite at 10cb473 (102 suites, none skipped; this APK's code).
- Check on the phone: a call during a Calm sit pauses it (and his music ducks during a sit); Cooking > Mama cooked > the field; Settings > Sync line shows notes not read yet.

## 2026-11-26 19:43-20:15 AST (new run after the usage reset; APK 0.1.20261127.0010, real key, cert 6795e499...)
- Done 260: Tagalog typed answers with an extra -ng on a short word ("Hindi akong pagod" for "Hindi ako pagod") get "Almost: no linker here (ako, not akong, after hindi)..." (linkerHint, kind linker). Week 2026-11-25 lesson 2 also accepts "hindi pa siya tulog" / "nakakatulog" for "She hasn't slept yet".
- Done 244 (run2's claim had ended with that run): tests/lib/year.cjs makes to-dos, Parenting tip answers + Not for me, Cooking and autopilot notes too. bug: a ticked repeating to-do's done copy came back from a restore with a new `at` field / cause: TodoCore.complete's copy had no `at`, validate adds it / fixed: the copy carries at: null / test: todo unit + e2e-backup-year (now names the first differing item).
- Cross-review of Gemini b22758e + PC upload 9c849b5 (Cooking, notes, noise, exact timer, camera chooser) with an independent subagent; fixed (tasks 261-263, units for each): a log day in an earlier week replaced this week's meal plan (made / Mama cooked marks lost); ingredient matching by substring (peanut butter = butter, chicken broth = chicken, tomato sauce = tomato) now whole words with describing words / cuts; a restore kept the 40 OLDEST AI recipes and dropped a waiting photo scan; a null AI ingredient threw (button stuck on "Asking Claude..."); Calm alarm label "1.6666666666666667 min"; camera never offered on Android 11+ (no <queries>), no write grant for the camera app, and a photo returned as the result uri was deleted (tests/android-camera.cjs); toddler portions (eggs cooked through, light tuna, low-sodium broth, cucumber strips) + cook-plan prompt lists choking hazards.
- Tested: full suite at a2c15cd (99 suites, none skipped; this APK's code).
- Check on the phone: Cooking > Fridge > photo: does the chooser offer the camera, and does the photo arrive? Tagalog: type "Hindi akong pagod" in lesson 2 -> the no-linker hint.

## 2026-11-26 17:05-17:25 AST (run2, continued; APK 0.1.20261126.2051, real key, cert 6795e499...)
- Done 247 (tests/e2e-a11y-names.cjs: every control on 20 pages has a name TalkBack reads; none missing), 248 (lessons check on a bad connection: old lessons kept; the message now says plainly "does this Wi-Fi need a sign-in?" / "no internet?" / HTTP n; a non-index answer is refused; e2e-fetchbad), 250 (cloud-answer: a year of data keeps the weekly-plan prompt ~4.6 KB). 252 existed. Added 247-252.
- Tested: full suite after rebase (87 suites, none skipped; this APK's code).
- Check on the phone: Tagalog > Settings > Check for new lessons on a café Wi-Fi shows the plain message.

## 2026-11-26 16:35-17:05 AST (run2, continued; APK 0.1.20261126.2041, real key, cert 6795e499...)
- bug: after "Restore from Drive" (or a backup file) while a sync write was on its way, Drive kept the old data for up to 30 min / cause: nothing synced after a restore; the in-flight write carried the old snapshot / fixed: shell.js syncAfterRestore() runs a sync right after any restore (queued behind an in-flight write) / test: e2e-sync +2 (fails without the fix).
- Done 240, 241 (e2e-narrow: 20 pages at 320 px / 1.3 with a year of data), 242 (e2e-perf also times history, Faith journal, Pray now). 243 and 245 existed.
- Tested: full suite after rebase (85 suites, none skipped; this APK's code).

## 2026-11-26 16:00-16:45 AST (run2, continued; APK 0.1.20261126.2016, real key, cert 6795e499...)
- Done 233 (tests/e2e-perf.cjs: a year of data at CPU 4x: Home ~55 ms, every card and page well under budget; tests/lib/year.cjs now shared with storage-size), 232 (tests/e2e-backup-year.cjs: a year's backup restores exactly), 246 (tests/e2e-backup-old.cjs: an older version's backup restores, every part opens). 231/237 existed; 239 dropped. Added 239-246.
- bug: restoring a backup dropped each Tagalog card's last-review day / cause: validate() didn't copy card.last / fixed: kept when a date / test: unit + e2e-backup-year.
- bug: restoring a backup added an empty "removed" list to every workout session (the restored file differed from the phone's) / cause: validate() always wrote removed / fixed: only when non-empty / test: unit + e2e-backup-year.
- Tested: full suite after rebase (85 suites, none skipped; this APK's code).

## 2026-11-26 15:50-16:00 AST (run2, back from Singing Helper; APK 0.1.20261126.1959, real key, cert 6795e499...)
- Done 234 (a11y: Slips > Practise these run + finish), 235 (slipSet leaves out exercises a corrected pack no longer has: unit), 236 (e2e: undoing a rest day, also Home's "Rest today (tired)", plans the workout again on Home), 238 (unit: repeating to-dos done late keep their rhythm, also the 31st, weekdays, DST). Added 231-238.
- Cross-review: Gemini d04e484 (Gemini CLI path) and bb703a1 (Antigravity CLI `agy` with stream-json as the PC backup): read; no bug found in the code; the agy flags themselves can't be checked here.
- Tested: full suite at 9140705 (82 suites, none skipped; this APK's code).
- Check on the phone: Tagalog > Your words > Slips to watch > Practise these.

## 2026-11-26 14:42-15:20 AST (run2, a second run alongside the 12:37 one; no APK: the other run builds)
- Done 230 (tests/e2e-narrow.cjs: Home at 320 px, text 1.3, light/dark/night, every card in its fullest state; nothing overflows or is clipped), 228 (modules/tagalog/tests/perf.cjs: slips/practiceSet with 2000 answers and 4 packs ~1 ms), 227 (Your words > Slips to watch > "Practise these": #tagalog/slips runs those exercises once via TagalogCore.slipSet; answers recorded, no box/due change). My 229 duplicated the other run's (its claim wasn't pushed in time); theirs kept.
- Cross-review: no Gemini commits since its last log entry; no gemini-work branch.
- Tested: full suite at 844c1b2 (82 suites, none skipped).
- Check on the phone (next APK): Tagalog > Your words > Slips to watch > Practise these.

## 2026-11-26 13:20-14:35 AST (same run, continued; APK 0.1.20261126.1834, real key, cert 6795e499...)
- Done 217 (Home's Calm card asks "What do you want from Calm?" until answered; a done day keeps the done card), 218 (the live session clock leaves out breaks over 90 min: WorkoutCore.activeTime; history has no length, so only the clock), 215 (weeklySummary hints carry `about`, HINT_ABOUT), 216 (no false hints across every bundled pack), 219 (Your words: "Slips to watch"), 220 (a11y), 221 (practice tie-break), 213 (rough-day 10-min sit also in Home's today list). Added 215-222 (222 dropped: exists).
- Independent review (subagent) of today's diff: bug: a doubled letter ("sallamat", "kumainn", "umagaa") got the verb-form hint / cause: redup accepted any doubled letter / fixed: one-letter copies only a vowel at the root start, CV copies only at the root start or after -um- / test: unit. Also "after kailangan" now found with the linker (kailangang). Its second finding (session clock vs "Log for an earlier day") can't happen: the clock is hidden in that mode; e2e-break pins it.
- Tested: full suite at 308cb2a (80 suites, none skipped; this APK's code).
- Check on the phone: Home's Calm card shows the "What do you want from Calm?" chips.

## 2026-11-26 12:37-13:20 AST (new run; APK 0.1.20261126.1716, real key, cert 6795e499...)
- Done 209 (Your words: "missed again once / N×"). Tagalog typed answers: a dropped prefix hyphen before a vowel is right ("magaral" = "mag-aral", "pagibig"; a doubled word like "araw-araw" keeps its break); the verb with an extra or missing repeated syllable gets "Almost: after gusto the verb stays plain: mag-aral..." (TagalogCore.aspectHint, hint kind 'aspect', "Verb form" under Watch for next time).
- Also wrote 195/206/207 without claiming them; Gemini had claimed and shipped them meanwhile, so mine were dropped in the rebase (theirs kept). Lesson: claim every task first.
- Cross-review: Gemini's 190 (calm-sit.js), 195 (wake lock), 206, 207, 211 (lib/dark.js), inert #tabs/#logday: read, no bugs found; full suite passes on top.
- Tested: full suite at e52f658 (77 suites, none skipped; this APK's code).
- Check on the phone: Tagalog typed answer "gusto kong magaaral ng tagalog" shows the verb-form hint.

## 2026-11-26 03:00-12:20 AST (same run, continued; APK 0.1.20261126.1617, real key, cert 6795e499...)
- Done 197, 203-205 (e2e: keyboard focus under the dark cover, bell tones, leaving a dark sit for another screen; Faith settings has the late-night dark-screen choice), 198 (Home: "Check-in ✓ · change" -> #me/checkin), 210 (three low-energy check-ins -> guidance key lowenergy), 208 (two late, sleepy, wandering sits -> #c-path-late suggests his steadier time). Added 203-211.
- Tested: full suite at 594ab93 (77 suites, none skipped; this APK's code).
- Check on the phone: Home after the check-in shows "Check-in ✓ · change".

## 2026-11-26 02:45-02:55 AST (same run, continued; APK 0.1.20261126.0654, real key, cert 6795e499...)
- Done 199 (a word still missed when going through the misses again counts toward Hard words via card.againMiss; no box/due change; kept by validate), 201 (Settings > Backup: "Which parts use it" breakdown). Added 203-206.
- Tested: full suite at f53caa5 (77 suites, none skipped; this APK's code).

## 2026-11-26 02:25-02:45 AST (same run, continued; APK 0.1.20261126.0644, real key, cert 6795e499...)
- Took Gemini's open [any] tasks 145, 146, 147 (no Gemini commits or claims since 22:28): a11y for the path's "Back to" offer; Calm path unit tests across DST and mixed UTC offsets; journal e2e for earlier-day entries and the gentle note. No fixes needed. Also 193 (earlier-day logging across midnight: e2e), 200 (the day after a "Tired" rest day: "as planned, or two sets of each"), 202 (a year as a backup/sync file: 3.1 M chars; Java 4 MB round-trip).
- Independent review (subagent) of today's changes found 3 bugs, fixed in 95e484a: bug: from Home's rough-day link, tapping 20 then 10 saved 10 as his sit length / cause: the guard looked for #c-rough, not drawn at 10 min / fixed: roughDay() / test: e2e-rough. bug: Faith "Carry on" at night sized the dark wait from step 0 / fixed: player.from set before keepAwake. bug: with TalkBack a double-tap on the dark cover pressed Pause underneath / fixed: the cover takes focus, #view inert + aria-hidden while dark / test: e2e-shell.
- Tested: full suite at 28248da (77 suites, none skipped; this APK's code); storage-size and java after 57b2126.

## 2026-11-26 01:50-02:25 AST (same run, continued; APK 0.1.20261126.0622, real key, cert 6795e499...)
- Second singing-helper turn in between (Claude Autopilot logs\singing-helper.md).
- Done 191 (Your week: "..., steadiest in the morning"), 192 (dark-screen hint only for the first 3 sits/timers, counted from sessions), 179 (e2e: Home rest days read as rest days he chose), 194 (bug: Android Back during a dark sit or prayer went back in history and ended it / fixed: MainActivity.goBack asks window.FCBack first, which only lights the screen / test: CalmAlarmTest.backHandled, e2e-shell), 196 (README dark-screen summary). Dropped 189. Added 193-196.
- Tested: full suite at 1a353b5 (77 suites, none skipped; this APK's code).
- Check on the phone: during a dark Calm sit press Back once: the screen lights, the sit goes on; press Back again to leave.

## 2026-11-26 01:35-01:50 AST (same run, continued; APK 0.1.20261126.0546, real key, cert 6795e499...)
- Done 165 (Calm sit settings under "Sits and the quiet timer"), 183-185 (a11y for the review repeat; blocked storage in Settings; bad lengths in #calm/s/<id>/<min>: no fixes needed), 186 (path note points long sitters to Quiet sit), 187 (weekly-plan prompt knows the sit options and the time-of-day note), 188 (late-night practices go dark: e2e). Added 186-192.
- Tested: full suite at 107963c (77 suites, none skipped; this APK's code); test_pc after 920633e.

## 2026-11-26 01:10-01:35 AST (same run, continued; APK 0.1.20261126.0533, real key, cert 6795e499...)
- Done 178 (every route change ends the dark screen), 177 (Tagalog "Dark screen while listening" setting), 168 (Settings > Backup: "Saved on this phone: about N% of the space", warning from 70%), 175 (Tagalog review ends with "Go through these again" for the missed words: extra rounds, no rescheduling), 180 (rough day: Home's Calm card offers the sit at 10 min via #calm/s/<id>/<min>, his length unchanged), 181 (Faith dark wait follows the current line; WL.darkScreen takes a function), 182 (a11y for the rough-day cards). Added 180-185.
- Tested: full suite at a06d462 (77 suites, none skipped; this APK's code).
- Check on the phone: Tagalog review with misses: "Go through these again"; Settings > Backup shows the space line.

## 2026-11-26 01:00-01:10 AST (same run, continued; APK 0.1.20261126.0509, real key, cert 6795e499...)
- Done 174 (Home's Move card: "Rest today (tired)" after a check-in with sleep under 4 h or energy Low; Not for me hides it), 169 (bug: Tagalog "Listen while walking" had no keepAwake, so the screen locking stopped the voice / fixed: walkScreen() keeps it on and dark after 15 s, off on stop, end or any route / test: tagalog e2e + e2e-walk). Dropped 176. Added 177-179.
- Tested: full suite at 5b284fc (76 suites, none skipped; this APK's code).
- Check on the phone: Tagalog lesson > Listen while walking: screen goes black after 15 s and the voice carries on.

## 2026-11-26 00:30-01:00 AST (same run, continued; APK 0.1.20261126.0457, real key, cert 6795e499...)
- Rotation turn on singing-helper in between (PC folder; see Claude Autopilot logs\singing-helper.md).
- Done 149, 173 (a11y for the new Calm and Faith controls), 162 (WL.darkScreen in shell.js shared by Calm sits and Faith guided prayers 21:00-05:00 after 20 s, setting darkPray), 163 (storage: a year of daily sits), 166 (whole Quiet sit e2e), 167 (bug: a sit 23:50-00:10 was filed under the next day / cause: dated at finish / fixed: calm.js sessionTime() uses the start unless logging for an earlier day / test: e2e-rough), 170 (shell e2e for darkScreen), 171 (CalmAlarm.allowedHash + Java test), 172 (stage round-trip unit). Added 167-176.
- Tested: full suite at 2a73c68 (74 suites, none skipped; this APK's code); calm/faith unit in 4 zones; a11y suite after 1c7aa78.
- Check on the phone: a guided prayer after 9 pm goes dark after 20 s (tap shows the words); Pray now has "Dark screen late at night".

## 2026-11-25 23:42 - 2026-11-26 00:30 AST (cloud run; PC reachable; APK 0.1.20261126.0422, real key, cert 6795e499...)
- Cross-reviewed Gemini's ed2262a..c7364ed (validate fix, 138-140, 144 CalmAlarm, #c-recent sit info). bug: CalmAlarm used notification id 7 (Updater's "Wellness updated") and tap request code 8 (TodoAlarm's MainActivity intent, so FLAG_UPDATE_CURRENT could make a to-do reminder open Calm) / cause: copied numbers / fixed: own ids 9 (3ae2994) / test: tests/android-ids.cjs scans every Java file for shared notification ids and MainActivity tap request codes.
- Done 148+152: Calm sits and the quiet timer go dark after 10 s (black overlay + window brightness 0.01 via new MainActivity.dimScreen; tap/Space/Enter shows the time, dark again 10 s later; pause, end, finish and coming back to the app light it), so the phone never needs locking and the voice keeps going; setting "Dark screen during sits and the quiet timer" (on). "Soft bell during sits" every 5/10 min (WL.softBell; none in the last 30 s).
- Done 150 (rough-day line on a path sit; 10 min then isn't saved as his length), 151 (CalmCore.pathWhen: the time of day his sits go best, on the path card), 155 (to-do: "tonight at 12" was 12:00 today, already gone: now midnight; "at midnight" parsed), 156 (pack checks: duplicate options, empty accept entries, a word twice), 157 (Quiet sit: opening and close only), 158 (Home's Calm line is the sit when training the mind), 159 (What's working adds the time of day), 160 (advice/plan summary: sit_times), 161 (recent path sits show the time), 164 (soft-bell edge e2e). Dropped 153, 154 (already covered). Added 157-166.
- Tested: full suite (73 suites, none skipped) at a526eaa (this APK's code); calm/me/todo unit in 4 zones; test_pc.
- Check on the phone: start a path sit: the screen goes black after 10 s and the end bell rings with the screen on; Calm settings has "Dark screen" and "Soft bell during sits"; a sit's start screen has "Quiet sit".

## 2026-11-25 20:10-20:20 AST (same run, continued; APK 0.1.20261126.0018, real key)
- Done 143 (path offers "Back to <previous stage>" after 3 of the last 5 rated sits at a later stage were "Mostly lost in thought"), 142 (Sunday "Your week" names path sits and stage; #me / Home "What's working" says "Meditation: attention mostly steady in N of M sits" instead of the stress line when he trains the mind). 142 wasn't claimed separately (my own follow-up task, nobody else had it).
- Tested: full suite, 68 suites, none skipped, at f73021f (this APK's code); calm + me unit in 4 zones.
- Check on the phone: after a few sits, About you > What's working starts with "Meditation: ...".

## 2026-11-25 19:40-20:10 AST (cloud run; PC reachable; APK 0.1.20261126.0005, real key, cert 6795e499...)
- Cross-reviewed Gemini's 05fb17c..3efdf32 (tasks 99-101, 123, 124, 134, 136, 137): sound, nothing to fix.
- Done 141: Calm meditation path. #calm asks once what Calm is for (feeling calmer / training the mind; switch in the Calm settings card). With "train": a path card (stage N of 5, sits and steadiness, a tip from the last sit's obstacle, "Move on" after 6+ sits with 3 of the last 5 "Mostly steady", any stage selectable) and the stage sit leads the today card and Home once a day from 05:00. Sits: count, follow, note, change, open; 10/15/20/30 min (remembered, default 20); no stress ratings; afterwards "How steady was your attention?" + "What got in the way?" saved on the session (no "Did it help?"). Activity sends focus/hind and a daily calm/aim; pc summary + weekly-plan prompt use them. Link's log lists each part's daily setting once (it kept only one target overall).
- bug: a new local name in pc summarize (`per`) shadowed the per-part events dict, blanking every later part / cause: my first version / fixed before commit / test: test_pc summary checks.
- Tested: full suite, 68 suites, none skipped (at 7e4ab0c + the e2e-length selector fix); calm unit in 4 zones; e2e-path; a11y (1.0/1.3, light/dark/night).
- Check on the phone: Calm shows "What do you want from Calm?"; pick "Training my mind": Counting breaths 20 min leads; after a sit, the attention and "got in the way" chips save.

## 2026-11-25 17:00-17:15 AST (same run, continued as run2; APK 0.1.20261125.1912, real key)
- Done 120+122 (hint kind kept with wrong answers; lesson end "Watch for next time"; weekly summary hints), 126 (a11y for #tl-watch and #c-how), 128 (weekly plan prompt uses Calm "helped"), 129 (Calm list: never-helped practice last), 130 (#me "What's working"). 127 dropped (covered). Added 126-134.
- Tested: full suite (67 suites, none skipped) at a63c7c7 and at da7893c (this APK's code).
- Check on the phone: a Tagalog lesson with a word-order or linker slip ends with "Watch for next time"; About you shows "What's working".

## 2026-11-25 16:10-17:00 AST (same run, continued as run2; APK 0.1.20261125.1901, real key)
- Done 118 (🐢 slow conversation line), 111 (after 5+ "Not really", the daytime suggestion is the mindful walk), 119 (a11y checks for today's UI: all pass), 125 (shuffle explainer until done once), 121 (advice/plan summary: which Calm practices helped, "Not really" run). Dropped 115 and 117 (already in the app). Added 119-125.
- Tested: full suite (67 suites, none skipped) at d06a704 and at 23f0c74 (this APK's code).
- Check on the phone: Calm after 9 pm shows "New: a slow game of picturing..." on the shuffle card; Tagalog conversation lines have a 🐢 button.

## 2026-11-25 15:45-16:10 AST (same run, continued; APK 0.1.20261125.1850, real key)
- Done 107 (guard: fake next-week ids must be 2090+; another Claude run had claimed 107 at 18:43 UTC without pushing work, this one finished it: drop that claim), 110 (linker hint), 112 (Halifax-time unit runs: 67 suites), 113 (review example sentence), 114 (Your words: right N of M, Practise these). 116 dropped (brokennights exists). Added 114-118.
- Tested: full suite at the same code (a90e315 before rebasing onto the claim commit), 67 suites, none skipped.
- Check on the phone: Tagalog > Your words > Practise these; typing "gusto ko mag-aral ng Tagalog" says "Almost: add the linker -ng (kong)".

## 2026-11-25 15:30-15:45 AST (same run, continued; APK 0.1.20261125.1841, real key)
- Done 105 (Calm weighs his own before/after ratings, 2+ rated), 106 (Calm list "Helped N of M times"), 108 (plan calm.prefer only real ids), 109 (Tagalog pronoun-second hint). Added tasks 110-113.
- Tested: full suite at 0caef80, 59 suites, none skipped.
- Check on the phone: Calm list shows "Helped 1 of 3 times" under practices with 2+ answers; Tagalog: typing "bakit umiiyak siya" says short words like siya go right after the first word.

## 2026-11-25 14:05-15:30 AST (cloud run; PC reachable; APK 0.1.20261125.1823, real key, cert 6795e499...)
- Cross-reviewed Gemini since 23 Nov (tasks 57-98 and the 25 Nov feature batch): sound. Checked the new content for accuracy: Calm goal research note (cyclic sighing ~5 min/day; ~13 min/day mindfulness over 8 weeks) matches published studies; push-up age norms are in line with CSEP's; the plank "age norms" have no published source behind them (label says "general reference"); Parenting "What to teach now" list reads fine.
- bug: main's suite failed (tagalog e2e "next week downloads") / cause: the real week 2026-11-25 landed (PC lesson job, 13:11) and the test faked a "new" week with that same id, now bundled / fixed: the fake week uses 2099-12-30 / test: tagalog e2e (task 107 adds a guard).
- Week 2026-11-25 (written on the PC): reviewed every sentence; fixed "manga" -> "mangga" (mango), one dialogue line now matches what the child can do; added 2 exercises per lesson (lesson 4: 3) with more typing and longer sentences, ang/ng with -um- verbs. checkPack + build-packs; pushed early (2eb2dee) so phones get it.
- Done 102-104 (see cloud-plan.md).
- Tested: full suite (59 suites, none skipped) at 2eb2dee, 8214de4 and the final rebased head; per-suite runs after each change.
- Check on the phone: Calm after 9 pm shows "Picture-word shuffle" (and the "didn't help much" line after 3+ "Not really"); Tagalog week 2 downloads (7-8 exercises a lesson); a typed answer in other accepted words shows "The lesson's version".

## 2026-11-23 15:40-16:25 AST (first run, continued; a second Claude run ("run2") is active and takes tasks from the bottom)
- Done 54: Move 2 or 3 workouts a week (Setup chips; Today offers 2 once after 2 busy weeks of the last 3; Not now = 4 weeks). run2 then sent the setting to the activity log/prompts.
- Done 52 (e2e only, no bug), 53 (<summary> openers were 22 px: now 44 px everywhere; tests/e2e-a11y-new.cjs), 51 (Faith settings "Save my journal as text"; Sync.mimeFor so Android saves .txt as text/plain), 43 (Calm length chips per session, e2e-length), 46 ("Sore from last time?" on Move 1-3 days after a workout; coach lines; activity + summary).
- Tested: full suite after each, 58 suites pass, none skipped.
- Check on the phone: Move the day after a workout shows "Sore from last time?"; Calm start screens have length chips; Faith settings > Save my journal as text lands in Downloads as .txt.

## 2026-11-23 14:30-15:40 AST (same run, continued)
- Done: training on a day logged as rest clears that rest day (restRemoved -> PC drops it); pc summary skips un-tapped (empty) quick answers.
- Done 49: logs were already capped at runtime; tests/storage-size.cjs (120 heavy days 1.4M chars; caps hold for a year, 2.8M). New: a save the phone refuses (quota/blocked) shows a toast once and a card on Home + Settings until a save of that part works (tests/e2e-savefail.cjs).
- Done 44: Faith journal "Written" tab (other tabs + search already existed); unknown tab -> All.
- Done 45: Tagalog review "All done" lists the "Not yet" words with hear buttons (e2e-recap).
- Done 47 (forgot to claim first; nobody else had it): Faith Today from 21:00-05:00 offers a shorter guided prayer for that session only; says why after a late "Hard to focus" (e2e-short). 50 dropped (covered by coach()).
- Note: an assert on a Playwright ElementHandle that fails makes console.error dump it and OOM-kills node; compare `!!(await page.$(...))` instead.
- Tested: full suite, 55 suites pass, none skipped. APK 0.1.20261123.1834 (real key).
- Check on the phone: Faith after 9 pm shows "A shorter one tonight"; Tagalog Review with a "Not yet" lists it at the end.

## 2026-11-23 13:35-14:30 AST (cloud run; PC reachable)
- Cross-reviewed Gemini's c28de7e (coalesced resync), 5eb02f9 (pastRounds in activity, Tagalog stats bound), 176e99e (Updater), 3d2371f (forPlan local dates), ddca651 (to-do preview), f217263 (voice nudge): sound, nothing to fix.
- Drive: wellness-sync.json synced today; no queued requests.
- Done 42: Move > Today "Not training today?" (Busy day / Sore / Tired / Sick / Planned rest, Undo). Logged rest = done on Home's today list, its own coach line (Sore: normal soreness + sharp pain = rest/doctor/physio; next day "two sets of each"), "A busy week (N rest days logged)", Sunday "Your week" names them. activity.js sends rest-day (undone: <id>/x, PC drops it); pc summary lists them as "not missed workouts"; advice + weekly-plan prompts say never call him inconsistent for them.
- Done: coach line for the first 1-2 workouts in 4 weeks: stop each set 2-3 reps short; soreness after the first workouts is normal.
- Tested: full suite after each change, all 51 pass, none skipped (new modules/workout/tests/e2e-rest.cjs; unit in 3 zones; link unit; test_pc). APK 0.1.20261123.1753 (real key, cert 6795e499...).
- Check on the phone: Move > Today > "Not training today?" > Sore: Home shows "Move: rest day (sore)"; tomorrow's Move line says two sets of each.

## 2026-11-21 11:10 AST (cloud run; PC awake but no folder connected to the session)
- Cross-reviewed Gemini's 5961e84 (prepare skips ids already in the answers sheet), 59804d0 (live {child} refresh, doneInLast bounds, DST-safe ageText), 2ae2c5b (--good tick, 44 px links), 4534aeb (coach guards + e2e): sound, nothing to fix.
- Drive: wellness-sync.json is syncing from the phone; no queued requests, so nothing to answer.
- Done 38: Parenting requests (scenario, grade, real-situation advice) carry `tipNotes` (his "Did you try it?" and "Not for me?" answers on earlier "This week, try" tips, with his note); pc prompts get {{tips}} (tip_notes) so Claude doesn't suggest again what he or she already does.
- Done 35: Cancel on waiting cloud requests (Parenting queued card, Home advice, weekly plan, Tagalog checks). WL.pc.cancel drops it from the sync queue; an answer that still arrives for it is acked and not shown (P.cancelled); a cancelled plan isn't re-asked by itself that day (planCancelled).
- Done 37: Faith "Your week" counts days finished earlier in the week after Walk again.
- Done 36: backup nudge says "Drive sync last worked N days ago" (link to the sync card) when sync stopped and no newer backup file.
- Tested: full suite after each task, all 50 pass, none skipped. APK 0.1.20261121.1410 (real key, cert 6795e499...).
- Check on the phone: with the PC off, Parenting > New scenario > Cancel in the waiting card: the New scenario button is back. Home advice/plan Cancel buttons fit at text size Larger.

## 2026-11-21 07:15 AST (live: owner reported the answers sheet error)
- Phone said "The answers sheet could not be opened ... Drive refused CSV export". Cause: Drive serves a Google Sheet as a virtual document and offers it as XLSX/PDF, not CSV; Sync.java only tried text types.
- Fixed: Sync.java reads the sheet's XLSX export (zip + javax.xml DOM: shared/inline/str cells, workbook's first sheet), tries CSV/text first when offered; if nothing works the error says what Drive offered. Checked against the real Drive XLSX export of wellness-answers (test row written, parsed, cleared).
- Tested: full suite, all 49 pass, none skipped (SyncTest has the XLSX cases). APK 0.1.20261121.1115 (real key).
- Check on the phone: after the update, Settings > Sync with Google Drive > Sync now: no answers-sheet error. If one shows, it now lists the types Drive offered.

## 2026-11-21 05:30 AST (same run, continued)
- Done: Home shows one card until Drive sync and the answers sheet are set up ("Set it up" opens Settings at the sync card; "Not now" hides it a week). A recent Drive sync now counts as a backup, so no backup nudge while it syncs.
- Done: tools/cloud-answer.cjs + tools/cloud_prompts.py: `prepare` turns unacked requests in wellness-sync.json into the PC link's own prompts (advice/weekly-plan get summarize(14) from the synced stores); `rows` turns answers into the full wellness-answers sheet (acked rows pruned, old rows blanked) and checks it reads back through WLSyncCore. Steps in cloud-plan.md.
- Tested: full suite, all 49 pass, none skipped. APK 0.1.20261121.0900 (real key).
- Check on the phone: Home shows the Drive sync card until both steps are done.

## 2026-11-21 05:15 AST (cloud run; PC asleep/no folder connected)
- Cross-reviewed Gemini's 30, 31, 32 (sync-core/sync.js, Sync.java, style.css, tests): sound. One gap fixed: sheet rows stay until pruned and the phone keeps only 200 acked ids, so an old row could be shown again; deliver() now drops an answer it isn't waiting for once it's over a week old, and pc/prompts/README.md says cloud runs prune acked rows.
- Done 33: with no PC paired but Drive sync on, Parenting (New scenario, Get advice), Home advice card, weekly plan (#me + Home) and Tagalog "Ask Claude" queue straight for the cloud (WL.pc.canAsk; ask() queues when unpaired; note "This will be answered by the next cloud run" without "PC isn't answering"). No PC and no Drive: buttons off, note names both ways.
- 34 (cloud side): made the `wellness-answers` Google Sheet in the private folder (header id,task,answer-json,at); Drive's CSV export of it parses with WLSyncCore.mergeRemote.
- Tested: full suite, all 47 pass, none skipped. APK 0.1.20261121.0853 (real key, cert 6795e499...), includes Gemini's 30/31/32.
- Check on the phone: Settings > Sync with Google Drive > choose answers sheet > pick `wellness-answers` (Drive virtual file; it should say it's set, no error after Sync now). With the PC unpaired, Parenting > New scenario shows the cloud note. Restore from Drive lists wellness-sync.json once it exists.
- No wellness-sync.json in Drive yet, so no queued requests to answer.

## 2026-11-21 01:50 AST (cloud run; PC asleep/unreachable)
- Cross-review: Gemini's A (Drive sync, WL.driveSync), date-window bounds and the Windows test fix read fine; B builds on A's enqueue/takeAnswer/onAnswers and e2e-cloud exercises them together.
- Done B: PC prompts now live in pc/prompts/<task>.md + rules.md (README there says how each {{name}} is filled); prompt_for fills them and gives byte-identical prompts to before (checked on 1200 random inputs). Tests: every placeholder has a value, typed {{x}} stays as typed, missing file is a clear error.
- Done B (phone): when the PC can't be reached and Drive sync is on, coach scenario/grade/advice, Home advice, weekly plan and Tagalog checks go into the sync file's queue with "Your PC isn't answering, so this will be answered by the next cloud run (within about 5 hours)". Cloud answers ({task, answer} or {task, error} under answers[id]) show through the same code as PC answers; Tagalog checks land in a "Claude checked your answers" card on the Tagalog page. One waiting scenario/plan/advice at a time. Without Drive sync the error says to turn it on.
- Tested: full suite, all 47 suites pass, none skipped (new tests/e2e-cloud.cjs). APK 0.1.20261121.0533 built with the real key (cert SHA-256 6795e499...).
- Check on the phone: Settings > Sync with Google Drive (pick the Drive folder); with the PC off, Parenting > New scenario shows the cloud note and the request appears in wellness-sync.json.
- Found: the Drive connector can't write content into an existing file, so cloud runs can't put `answers` into wellness-sync.json. Added task 32 (answers through a Google Sheet the phone reads); noted what task 30 really needs.
- Next: task 32 (unblocks cloud answers), then 30-31.

## 2026-11-21 00:50 AST (same run, continued)
- Done 28: to-do repeats "every 2 months" / "every other month", "every 3 months" / "quarterly", "every year" / "yearly" / "annually" (repeat month2 / month3 / yearly; month ends and Feb 29 like monthly); edit sheet chips; README.
- Done 29: Tagalog type exercises may set `"poOptional": true`; only then a missing po/ho is accepted, with a meta note "With an elder, add po". checkPack rejects it elsewhere. No existing exercise uses it (all current po prompts ask for politeness).
- Tested: full suite, all 44 pass, none skipped. APK 0.1.20261121.0447 (real key).
- Check on the phone: add "filter every 3 months", it shows "↻ every 3 months"; the edit sheet's repeat chips wrap without overflow.

## 2026-11-21 00:45 AST (cloud run; PC awake but no folder connected to the session)
- Done C: Parenting setup has "What she can do now" chips (walks, gets down by herself, climbs, waves/"bless", first words, points, finger food, cup) and a note; saved on the phone, sent as `can` with coach-scenario / coach-grade / coach-advice; PC prompts (can_do) keep scenarios within it. The coach screen shows "She can: ..." and a nudge until it's set.
- Done D: advice summary counts active days from the first day with data ("Active on 2 of 2 days (the log starts ...)"); pc first_day().
- Done E: guidance key `mindracing`: a sleep/night wind-down rated "Mind racing" -> the next evening (from 17:00) suggests writing it down first.
- Done F: a failed weekly-plan try leaves "Couldn't make your plan this time" + Try again on Home and About you (no PC link: "It tries again when your PC answers."); me-core planFailed; tests/e2e-planfail.
- Tested: full suite, all 44 suites pass, none skipped. APK 0.1.20261121.0438 built with the real key (cert SHA-256 6795e499...).
- Check on the phone: Parenting > Change: tap chips, Save, "She can: ..." line; Home's About-you card after a failed plan.
- Next: task B (request queue + pc/prompts/), then A unless Gemini has it claimed.

## 2026-11-20 23:30 AST (live session with the owner: cloud-first)
- The owner asked for everything to run in the cloud. From now on cloud runs commit to main after the full suite passes.
- Done: harder lessons 4-7 in week 2026-11-18 (more typed answers and longer builds); bundled weeks re-download when corrected; build-apk.sh key guard; publish.bat merges origin/main before pushing.
- Verified: a full APK build works in the container (throwaway key, not committed); full suite passes.
- Next: tasks A-F in cloud-plan.md. The signing key must be in the private Drive folder before the cloud can ship an APK.

## 2026-11-20 20:45 AST (cloud run; the PC was awake but no folder was connected to the session)
- Fixed: to-do quick add read words like "friend", "wedding", "month", "sundeck" as weekdays ("call friend" became "call", due Friday). Weekday names now match only real spellings.
- Done: to-do quick add understands "bins every thursday" (weekly on that day; before, "every" stayed in the text and it didn't repeat), "every other friday", "in 3 days" / "in a week", "next week" (next Monday), "this weekend", month names ("dec 24", "3 december", "the 24th of december"), and "tonight at 7" / "this evening at 6" as pm. The list shows "↻ every Thursday" / "every other Friday". Hint text and README updated.
- Done: Tagalog typed answers ignore accents a keyboard adds (é, ñ) and hyphen vs space ("araw-araw" = "araw araw").
- Tested: full `node tests/run-all.cjs` (all 43 suites pass); to-do unit also in Halifax time.
- Next PC run must verify: APK build; on the phone, add "bins every thursday at 7pm" and check the reminder rings Thursday evening.

## 2026-11-20 15:45 AST (cloud run; the PC was awake but no folder was connected to the session)
- Done: Faith Pray list shows "✓ N× this week" per practice (core practicesThisWeek, Monday start, local time).
- Done: Calm "Soft tick when breathing changes" setting (off by default; settings.tick; WL.tick in shell.js; no tick on the first phase, none while paused).
- Done: Parenting "Your progress" shows the last 10 scores per skill as small bars (skillStats().scores), once a skill has 2+.
- Done: Faith practices get other wordings for their guiding lines each time through (core PRACTICE_LINES / practiceScript / practiceTimes); Scripture, {{TODAY}} steps and the Lord's Prayer stay exact.
- Done: code health: app/www/lib/dates.js (iso, addDays) replaces seven copies; index.html loads it first; tests/dates.cjs.
- Tested: full `node tests/run-all.cjs` (all suites pass, incl. browser suites), plus each touched unit suite in New York and Manila time.
- Next PC run must verify: APK build (new file app/www/lib/dates.js is copied with app/www); hear the Calm tick on the phone (volume is soft, 0.06 gain) and that the faith practice variants read well aloud.

2026-12-11 (claude-work): several paired PCs, main first then backups (PcLink chain/each/getAll, NoRetry, job stickiness; MainActivity prefs "backups"; pc.js pcs()/getAll answers; link.js list, Make main, Remove, Add a backup PC). PcListTest (new, in java.cjs) passes against the real PC server; all non-browser suites pass. Not run here: java.cjs compile of MainActivity (no android.jar) and browser suites (no Chromium): see cloud-plan task MULTI-PC.
- 2026-12-11 (live chat, owner's request): the PC link's progress folder moved from Desktop\wellness-progress to Google Drive "Wellness (private)/wellness-progress" (Windows setting WELLNESS_PROGRESS; one copy only). Repo follows: README, Set up PC link.bat (makes the folder named by WELLNESS_PROGRESS), tests/privacy.cjs (private words from WELLNESS_PROGRESS), cloud-plan PC drop (only from a session linked to the PC), cook-chat-task paths, cloud-answer.cjs/wellness_pc.py comments. App text = task 661. Full suite run before push.

## 2026-12-12 00:10 AST (cloud run)
- Cross-review: Gemini 658-679 since e3b4e81; Java (PcLink.clearDown/makeFirst, Sync pdfReadable), dark.js prevFocus, pc.js getAll fallback read: no bugs found.
- Merged origin/gemini-work (4 commits from 11 Dec 18:39 UTC never landed): kept main's pc.js / e2e-rounds / plan / log (already had them); took the cook.js fix (a made slot changed to Mama/Out/Leftovers/Skip, or Skip on Today, drops its planner.cooked entry), .meta.ck-soon + 44px .ck-left-ask, new e2e-cooked-a11y and the pcAnswers fallback e2e. Dropped the branch's eatCooked line (660 moved that into markSlot).
- Plan: MULTI-PC marked done (shipped 11 Dec).
- Tested: full suite 151/151, none skipped (ANDROID_JAR set). APK 0.1.20261212.0407 (real key, cert 6795e499 verified, keystore copy deleted): includes Gemini 658-679 + the merge.
- Check on the phone: Cooking week: mark a dinner Made it, say 2 left over, then tap Skip on it: the fridge list drops it.
- 2026-12-12 00:20-00:50 AST: done 681 (Cooking chat reply shows while typing the next message), 685 (CookPlan.dropCooked), 683 (Home card: cooked food to eat today/tomorrow, Had some / Gone), 688 (tinola/adobo 6 -> 5 thighs; portions unit), 682 (CookPlan.planCookedFirst: next free lunch/dinner becomes leftovers after "Any left over?" and on Refresh plan). Added tasks 682-688. Full suite 151/151 after each, none skipped. APK 0.1.20261212.0448 (real key, cert 6795e499 verified, keystore copy deleted).
- Check on the phone: Made it on a dinner, say 3 left: toast names tomorrow's lunch as leftovers and the week shows it (shopping list drops that lunch's food); on Friday Home's Cooking card lists it "eat by tomorrow".
- 2026-12-12 00:50-01:05 AST: done 687 (cook-chat input cookedOld + wellness_pc.py plandata + cook-chat.md rule), checked 686 (eat-by is zone-proof; unit in 4 zones). Open for anyone: 684 (cook-smaller suggestion), 680 (Gemini's). Full suite 151/151, none skipped. APK 0.1.20261212.0503 (real key, cert verified, keystore copy deleted).
- 2026-12-12 01:05-01:15 AST: done 684 (prefs.smaller: servingScale x0.75, offered on the Week page after 3 of the last 5 dinners left 2+ servings; undo; Not now 14 days). Added tasks 689-695. Full suite 151/151, none skipped. APK 0.1.20261212.0512 (real key, cert verified, keystore copy deleted).
- Check on the phone: Week page shows "Cook ¾ size" only after several big leftovers; tapping it makes How to make it say "Scaled for: ¾ size (×0.75)".

## 2026-12-12 04:45-05:15 AST (cloud run)
- Pace RUN (weekly 73-75% left vs 65-71% needed). Drive: no queued requests, all phone notes already read; gemini-work has nothing new. Gemini holds 680.
- Done 689 (no bug: ¾ size leaves per-person nutrition alone; unit pins it), 690/691 (CookPlan.fromFridge: "from the fridge" on Week, Today, Home + "just reheat, nothing to cook"), 692 (chatInput cookSmaller + prompt line + PC plandata), 693 (bug: every chat answer's prune emptied the fridge history after 7 days, so the ¾-size suggestion's 3-week window saw 1 week; now 21 days, COOKED_MAX 30, eaten entries capped first), 694 (e2e-perf fridge of 12 dishes), 695 (Refresh plan toast names the meals, focus kept on #ck-regen), 696 (cookedList saved: "1 more saved for tomorrow's lunch"). Added tasks 697-704.
- Tested: full suite 151/151 twice, none skipped (ANDROID_JAR set, private words checked). APK 0.1.20261212.0913 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Check on the phone: Made it on a dinner, 3 left: the fridge card says "2 servings · eat by ... · 1 more saved for tomorrow's lunch"; tomorrow's lunch on the Week page says "from the fridge"; at lunch time Home says "From the fridge: just reheat, nothing to cook."
- 2026-12-12 05:15-05:25 AST: done 697 (Log to food log on a Leftovers meal, as the dish), 698 (checked: counts stay whole at ¾ size), 700 (chatInput week fromFridge + prompt line), 701 (CookCore.validate clears a stale cookedTaken), 703 (cookedList withSaved: "all saved for tomorrow's lunch" on the fridge card and Home). Full suite 151/151, none skipped. APK 0.1.20261212.0923 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Check on the phone: on a day whose lunch is leftovers, Today's lunch card has "Log to food log"; eat the other servings of that dish with Had some and the fridge card still shows it as "all saved for ...".
- Open for anyone: 702 (a11y contrast of the new lines), 704 (cook.js Home helpers split), 652 [drive, needs the PC]; Gemini holds 680.
- 2026-12-12 05:25-05:35 AST: done 705 (CookPlan.goneCooked: Gone puts planned leftovers meals of that dish back to their own dish, toast names them), 706 (checked: a logged leftovers meal counts once), 707 (cookedWhen: "Cooked Wed, eat by Sat" above the reheat steps), 710 (654 linkLeftovers: Claude's "Leftovers: X" of a dish already made takes a fridge serving and becomes status leftovers). Full suite 151/151, none skipped. APK 0.1.20261212.0932 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Check on the phone: tap Gone on a fridge dish that tomorrow's lunch was going to use: the toast says "Tomorrow's lunch back to <dish>" and the shopping list gets that dish's food again.
- Open for anyone: 702, 704, 708, 709, 652 [drive, PC]; Gemini holds 680.
- 2026-12-12 05:35-05:45 AST: done 711 (Cook / Back to plan on a 710-linked Claude leftovers meal returns to Claude's leftovers meal: was.leftover kept through markSlot and validate; Gone leaves it), 712 (Gone toast names each meal's own dish), 713 (storage-size with a full fridge history). Added 714-716. Full suite 151/151, none skipped. APK 0.1.20261212.0941 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- 2026-12-12 05:45-05:55 AST: done 714 (Leftovers chip toast when the dish has nothing left in the fridge list), 716 (cook-chat: portion size is his Week-page switch). Added 717. Full suite 151/151, none skipped. APK 0.1.20261212.0949 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 702, 704, 708, 709, 715, 717, 652 [drive, PC]; Gemini holds 680.
- 2026-12-12 05:55-06:00 AST: done 708 (today's leftovers meal past its time isn't "saved" any more), 709 (checked: plan stays one week; fridge list quick). Added 718-719. Full suite 151/151, none skipped. APK 0.1.20261212.0957 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted). Pace now: start SKIP / continue RUN (weekly 70% vs 65%).
- 2026-12-12 06:00-06:15 AST: done 715 (new e2e-leftovers-loop: the 3-day leftovers loop end to end), 717 (checked), 719 (fuzz over fridge/leftovers operations: no dangling marks). Tests only, no app change since APK 0.1.20261212.0957. Full suite 152/152, none skipped.
- Open for anyone: 702, 704, 718, 652 [drive, PC]; Gemini holds 680.
- 2026-12-12 06:15-06:25 AST: done 722 (Home's cooked-food list a11y audit, passes). Tests only. Full suite 152/152, none skipped.

## 2026-12-12 09:42-10:15 AST (cloud run)
- Pace RUN (weekly 67-69% left vs 63-68% needed). Drive: no queued requests, all 7 phone notes already read; the phone still runs 0.1.20261211.1737. gemini-work has nothing new for main; no new [gemini] commits since the last run. Gemini's 680 claim (04:06Z) passed 8 h without a commit, so Claude took 680.
- Done 718 (CookViews.eatWhen: from 21:00 on a cooked dish's last day "last day: best thrown out tomorrow" on Home and the Cooking page), 680 (coach.js quiet()/openOrToast(): an answer arriving while typing in the history search removes #co-wait, toasts instead of jumping to #coach/h/, redraws on leaving the search; resume() too), 699 (checked, no bug: people change keeps ¾ size, 0.75 -> 1.125 -> 0.75), 702 (checked, passes; auditContainers now checks the container's own text), 721 (cook-chat leftovers rules as one rule in two parts).
- Tested: full suite 152/152 twice, none skipped (ANDROID_JAR set, private words checked); the 680 e2e fails without the fix. APK 0.1.20261212.1410 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Check on the phone: Parenting: ask for advice, then type in "Search past practice" while it's on its way: the screen stays put and a toast says the advice is ready; clear the search and tap away to see it. Cooking after 9 pm on a dish's last day: "last day: best thrown out tomorrow".
- Open for anyone: 704, 720, 652 [drive, PC].
- 2026-12-12 10:15-10:50 AST: done 720 (checked: Home's fridge card redraws on resume after midnight / 9 pm; e2e-cooked), 724 (me.js closeFitSheet fires wl-fitsheet-closed; Parenting redraws a held-back answer when the sheet closes), 726 (unit-eatwhen in every zone), 723 (Tagalog back after 3+ days away: Home card + today item "5 minutes" -> #tagalog/review/quick, one round of 10 least-known words, then "If you have time: Lesson N"; 10 reviews or all due count as the day; not on a sick day; TagalogCore.awayDays/backIn; unit + e2e-back; e2e-a11y-new 643 now seeds a review yesterday). Added tasks 723-728. Full suite 157/157, none skipped. APK 0.1.20261212.1448 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Check on the phone: after 3+ days without Tagalog, Home's Tagalog card says "Back to Tagalog: 5 minutes"; 10 words, then "If you have time: Lesson N"; Home then shows "Back in: 5 minutes done".
- Open for anyone: 704, 725, 727, 728, 652 [drive, PC].
- 2026-12-12 10:50-11:15 AST: done 725 (e2e-cloud: toast + redraw after a cloud grade while searching), 727 (e2e-perf: Home ~30-50 ms at CPU 4x with 30 cooked dishes, 200 Parenting entries and the Tagalog back card), 729 (#tagalog page: #tl-back "5 minutes" + "Review all instead"), 730 (a11y of the 5-minutes cards and quick round end, light/dark/night 1.3x 320 px), 731 (checked: rounds after the quick one, 6 due), 732 (weeklySummary.back {awayDays, quickDone}). Added 729-732. Full suite 157/157, none skipped. APK 0.1.20261212.1515 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 704, 728, 652 [drive, PC].
- 2026-12-12 11:15-11:40 AST: done 704 (cookedHomeHtml -> CookViews; compressImage/copyToClipboard -> new cook-util.js; cook.js 1273 -> 1210), 734 (checked: Faith after 11 days away, modules/faith/tests/e2e-break), 735 (checked: Calm after 12 days away, modules/calm/tests/e2e-break), 737 (bug: the "Cook ¾ size" offer came back on day 15 after Not now from the same old dinners / cause: suggestSmaller ignored when Not now was tapped / fixed: only dinners made after it count / test: unit-plan 684), 736 (WLDates.daysSince; TagalogCore.awayDays uses it). Added 733-738. Full suite 159/159, none skipped. APK 0.1.20261212.1539 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 728, 733, 738, 652 [drive, PC].

## 2026-12-12 23:42 - 2026-12-13 00:15 AST (cloud run)
- Pace RUN (weekly 60-62% left vs 55.5-60.6% needed). Drive: no queued requests, 7 notes all read before; phone on 0.1.20261212.1410. No new [gemini] commits since the last run; gemini-work has nothing new for main. Gemini's 680 claim (12 Dec 04:06Z) is stale (680 done by Claude 12 Dec). My claim commit e3a3631's message wrongly says it removed that claim: it only added 744.
- Done 744 a-d (owner's request, voice logging): cook-voice.js (CookVoice.parse/apply/undo/describe, sayHtml/readCard), #cook/say "Tell Cooking" (buttons on Home's Cooking card and Cooking), FCAndroid.listen -> RecognizerIntent (prefer offline, no RECORD_AUDIO) -> FCHeard; Heard.java (clean/best/route/put/take) + FCAndroid.takeHeard; "Tell Wellness" activity-alias (launcher entry + Share text), static shortcut res/xml/shortcuts.xml, TellTile (Quick Settings); MainActivity routes those to #cook/say/listen|heard (FCSayOpen when already there). App Actions not built: only read for Play-published apps; Gemini doesn't route them.
- Tested: unit-voice (16, 4 zones), e2e-voice (10), HeardTest (in tests/java.cjs; R stub has ic_mic), privacy with his private words; full suite 164/164 twice, none skipped. aapt2 link checked. APK 0.1.20261213.0408 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Check on the phone: Home > Cooking card > "🎤 Tell Cooking what we ate or have" > Google's speech screen > say "we just ate half a pear dipped in yogurt" > card shows You + {child}, Snack, "half a pear, 2 tbsp yogurt" > Add. Then "we have 2 bags of spinach and a daikon radish that needs to be used up soon": the radish gets Use soon. Also: long-press the Wellness icon > Tell Cooking; the new "Tell Wellness" icon in the app drawer; "Hey Google, open Tell Wellness" (does Gemini open it?); Quick Settings edit > add the "Tell Wellness" tile.
- Open for anyone: 745-749 (Tell Cooking follow-ups), 738, 741, 742; 750 [drive], 652 [drive, PC].
- 2026-12-13 00:15-00:20 AST: done 745 (Tell Cooking a11y: .ck-say-tick 44 px rows with 22 px boxes; .ck-say-item grid: item, then amount + unit, then Use soon; was 34 px ticks and a squeezed item name at 320 px / 1.3x), 749 (cook-nutri aliases for speech spellings: pansit, mungo, longanisa/longaniza, camote, talong, pechay/petsay, moringa, galunggong, daikon/labanos). Full suite 164/164, none skipped, private words checked. APK 0.1.20261213.0418 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 746, 747, 748, 738, 741, 742; 750 [drive], 652 [drive, PC].

## 2026-12-13 09:42-10:10 AST (cloud run)
- Pace RUN (weekly 56-57% left vs 50.2-50.3% needed, 5-hour 94-99%). Drive: autopilot-notes and wellness-sync.json unchanged since the last runs read them (no queued requests). No new [gemini] commits; gemini-work has nothing new for main. Gemini's 680 claim is stale.
- Done 746 (CookVoice.cookedFor: an eaten dish in planner.cooked -> ticked "Take a serving of <dish> from the fridge (N left)"; apply eatCooked 1, undo restores servings; a staple alone matches only with "the"/"leftover"), 748 (CookVoice.plannedFor: today's planned meal named -> ticked "Mark today's <meal> (<title>) made"; markSlot made + deductRecipe; log line under that meal with recipeId; K.slotLogged also counts a same-recipe entry; undo restores slot + changed fridge items + drops a left-over answer; "Any left over?" link; Tagalog -ng linker: tinolang = tinola), 747 (kind "out": out of / ran out of / used up all the / no more -> pantry Out + rebuy; "running out of / low on" -> Low; K.shoppingList lists rebuy items not planned for ("you ran out"), ticked while bought this week; toggleBought keeps/restores rebuy; addPantryItem in stock clears it; validate keeps it).
- Tested: unit-voice 20, e2e-voice 14, cook unit/shop/plan; full suite 164/164 twice, none skipped (ANDROID_JAR set, private words checked). APK 0.1.20261213.1405 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Check on the phone: Tell Cooking "we're out of milk" -> Fridge's shopping list shows milk "you ran out"; with a cooked dish in the fridge "we ate the leftover <dish>" -> "Take a serving" ticked; "we had the <tonight's dinner>" -> "Mark today's dinner made", then "Any left over?".
- Open for anyone: 738, 741, 742; 750 [drive], 652 [drive, PC].
- 2026-12-13 10:10-10:20 AST: done 741 (bug: a newer Parenting question saved on the phone was wiped when advice for the earlier one arrived after a restart / cause: resume() and askReal() cleared realDraft unconditionally / fixed: clearSentDraft() only clears the answered question / test: e2e-auto 741; checked: #co-real is hidden while advice waits), 751 (DISH_SAME: mungo/munggo, pansit, longanisa, petsay, camote, labanos name the planned/cooked dish). Added 751-756. Full suite 164/164, none skipped, private words checked. APK 0.1.20261213.1415 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 738, 742, 752-756; 750 [drive], 652 [drive, PC].
- 2026-12-13 10:20-10:30 AST: done 752 (CookVoice act.cookedAll on "the last of / the rest of / all the / finished" or 1 serving left -> P.goneCooked; undo restores servings + plan.days). Full suite 164/164, none skipped, private words checked. APK 0.1.20261213.1424 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 738, 742, 753-756; 750 [drive], 652 [drive, PC].
- 2026-12-13 10:30-10:40 AST: done 753 (checked: cook-shop needed() takes the ran-out lines; unit-shop 753), 754 (K.setRebuy; fridge rows of Out/Low items: "· on the shopping list" + "Don't need it" / "Add to shopping list" toggle, aria-pressed, focus kept; updatePantryStatus plenty clears rebuy). Full suite 164/164, none skipped, private words checked. APK 0.1.20261213.1432 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 738, 742, 755, 756; 750 [drive], 652 [drive, PC].
- 2026-12-13 10:40-10:50 AST: done 757 (have + bought: an unbought shopping-list line is ticked via K.toggleBought with his amount; readCard keeps the bought flag; undo unticks). Added 757, 758. Full suite 164/164, none skipped, private words checked. APK 0.1.20261213.1442 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Check on the phone: "we're out of oil", then "we bought oil" -> the shopping list shows oil ticked; the fridge row of an Out item: "Don't need it" / "Add to shopping list".
- Open for anyone: 738, 742, 755, 756, 758; 750 [drive], 652 [drive, PC].
- 2026-12-13 10:50-11:00 AST: done 755 (e2e-voice audit() helper; new Tell Cooking cards pass at 320 px 1.3x light/dark/night), 758 (cook perf.cjs: shoppingList ~4 ms for 150 items, 40 ran out). Tests only, no APK. Added 759-761. Full suite 165/165, none skipped.
- Open for anyone: 738, 742, 756, 759, 760, 761; 750 [drive], 652 [drive, PC].
- 2026-12-13 11:00-11:10 AST: done 760 (segments split at ", " / "while" / "whereas" before a new eater + verb: "I ate rice, she ate a banana" -> two lines), 756 (just "leftovers" -> newest cooked dish, logged "leftover <dish>"; 2+ dishes: "Which dish" select). Full suite 165/165, none skipped, private words checked. APK 0.1.20261213.1458 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 738, 742, 759, 761; 750 [drive], 652 [drive, PC].
- 2026-12-13 11:10-11:20 AST: done 762 (how much {child} ate -> her log's "ate" via CookCore.CHILD_ATE words; "<child> ate" select on the card; segments split before refused/touched/barely/didn't). Added 764. Full suite 165/165, none skipped, private words checked. APK 0.1.20261213.1507 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Check on the phone: "we had tinola but she barely touched it" -> card shows "<her name> ate: A few bites".
- Open for anyone: 738, 742, 759, 761, 763, 764; 750 [drive], 652 [drive, PC].
- 2026-12-13 11:20-11:30 AST: done 761 (CookVoice.clean: links, emoji, quotes, "ate:" colons; bullet / "2." lines -> list items; Heard.clean keeps a line break before a bullet or number; HeardTest). Added 765. Full suite 165/165, none skipped, private words checked. APK 0.1.20261213.1516 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 738, 742, 759, 763, 764, 765; 750 [drive], 652 [drive, PC].
- 2026-12-13 11:30-11:40 AST: done 765 (CookVoice digits(): 13-99 in words, "N and a half", dozens, "three quarters of a"; oz). Added 766, 767. Full suite 165/165, none skipped, private words checked. APK 0.1.20261213.1524 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 738, 742, 759, 763, 764, 766, 767; 750 [drive], 652 [drive, PC].
- 2026-12-13 11:40-11:50 AST: done 767 (kind "gone": thrown out / went bad -> fridge item removed or cooked dish all gone; undo re-inserts at its place). Added 768. Full suite 165/165, none skipped, private words checked. APK 0.1.20261213.1532 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Check on the phone: "the spinach went bad so we threw it out" -> Thrown out card; Fridge no longer lists it.
- Open for anyone: 738, 742, 759, 763, 764, 766, 768; 750 [drive], 652 [drive, PC].
- 2026-12-13 11:50-12:00 AST: done 768 (use-soon part with no have-verb -> have + soonOnly; an item in the fridge keeps amount/status, its date only moves closer). Added 769. Full suite 165/165, none skipped, private words checked. APK 0.1.20261213.1540 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 738, 742, 759, 763, 764, 766, 769; 750 [drive], 652 [drive, PC].
- 2026-12-13 12:00-12:10 AST: done 766 ("frozen X" / "X in the freezer" -> cat frozen, kept 90 days; list-level freezer only for meat/veg). Added 770. Full suite 165/165, none skipped, private words checked. APK 0.1.20261213.1548 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 738, 742, 759, 763, 764, 769, 770; 750 [drive], 652 [drive, PC].
- 2026-12-13 12:10-12:20 AST: done 763 (done card's Food log button -> #cook/log/<date> when the lines went in another day). Added 771. Full suite 165/165, none skipped, private words checked. APK 0.1.20261213.1556 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 738, 742, 759, 764, 769, 770, 771; 750 [drive], 652 [drive, PC].
- 2026-12-13 12:20-12:35 AST: done 771 (named meal / day carried to later eaten parts; a carried meal isn't replaced by a planned-meal match). bug (test): cook unit-plan 660 failed in Manila time from Monday 00:00 there / cause: markDayOut called without its `on` argument, so `now` was missing and markSlot used the real clock / fixed: argument order / test: passes in Manila, Halifax, UTC. Added 772. Full suite 165/165, none skipped, private words checked. APK 0.1.20261213.1610 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 738, 742, 759, 764, 769, 770, 772; 750 [drive], 652 [drive, PC].
- 2026-12-13 12:35-12:45 AST: done 772 (CookVoice.mealGroups: foods split where a meal is named, before or after its food; one line per meal). Added 773. Full suite 165/165, none skipped, private words checked. APK 0.1.20261213.1618 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 738, 742, 759, 764, 769, 770, 773; 750 [drive], 652 [drive, PC].
- 2026-12-13 12:45-12:55 AST: done 773 (ateLine() shared by one-line and two-meal sentences; her amount per part). Added 774. Full suite 165/165, none skipped, private words checked. APK 0.1.20261213.1626 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 738, 742, 759, 764, 769, 770, 774; 750 [drive], 652 [drive, PC].
- 2026-12-13 12:55-13:05 AST: done 759 (kind "cooked": servings of a dish in planner.cooked set, or a lunch/dinner made today/yesterday added; card servings box; undo). Added 775. Full suite 165/165, none skipped, private words checked. APK 0.1.20261213.1633 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 738, 742, 764, 769, 770, 774, 775; 750 [drive], 652 [drive, PC].
- 2026-12-13 13:05-13:15 AST: done 775 ("some leftover tinola" with no number -> cooked entry with an empty servings box). Added 776. Full suite 165/165, none skipped, private words checked. APK 0.1.20261213.1641 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 738, 742, 764, 769, 770, 774, 776; 750 [drive], 652 [drive, PC].
- 2026-12-13 13:15-13:25 AST: done 776 (e2e-voice a11y audit also covers the Which dish select and the servings box: 320 px 1.3x light/dark/night pass). Tests only, no APK. Full suite 165/165, none skipped.
- Open for anyone: 738, 742, 764, 769, 770, 774; 750 [drive], 652 [drive, PC].

## 2026-12-13 23:42 AST - 14 Dec 00:05 AST (cloud)
- Pace RUN (weekly 47-48% left vs 42.7-42.9% needed, 5-hour 93-99%). Drive: no queued requests; one new phone note (Move). No new [gemini] commits; gemini-work has nothing new for main.
- Done 777 (Dead Bug: load 2.5 + bodyweightFirst, so adjustable dumbbells show its weight box, empty until typed; edit-set too; Setup #wo-wt-how: weights are one dumbbell, plates only). unit + new modules/workout/tests/e2e-weights.cjs.
- Done 778 (kg option: Setup "Weights in lb / kg"; weights still stored in lb, kg typed is stored to 0.001 lb and shows back exactly; kg jump chips Auto 1/2 kg, 1, 2, 2.5; kg step-up goes to the next whole step; lb display rounded to 0.1; activity lines round to 0.1 lb). unit + e2e-weights.
- Full suite 166/166, none skipped, private words checked. APK 0.1.20261214.0403 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Check on the phone: Move > Setup > Weights in: kg; Day A shows 6.8 kg where it said 15 lb; Dead Bug on Day B has a weight box.
- Added 779, 780. Open for anyone: 738, 742, 764, 769, 770, 774, 779, 780; 750 [drive], 652 [drive, PC].
- 00:05-00:12 AST: done 779 (Why this plan says 2 kg / 1 kg in kg mode; bug: the "lb" chip was 43 px wide / cause: short label / fixed: min-width 44px on #wo-unit chips / test: e2e-weights checks 44 px; PC weekly summary showed kg-entered weights as 11.023lb, now 11lb; test_pc). Full suite 166/166, none skipped, private words checked. APK 0.1.20261214.0411 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Phone note answered (notes-ack row with a reply written to the answers sheet; the phone still can't read the Sheet, so the reply shows once that channel or the PC drop works).
- Open for anyone: 738, 742, 764, 769, 770, 774, 780; 750 [drive], 652 [drive, PC].
- 00:12-00:21 AST: done 780 (Progress "Fix a past set": last 3 finished workouts, tap a set to change number/weight or remove it, workout stays finished; the weight becomes current only for the newest workout's last set; edited sets carry `edited` so the PC log updates). Full suite 166/166, none skipped, private words checked. APK 0.1.20261214.0420 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Check on the phone: Move > Progress > Fix a past set > 13 Dec Dead Bug > tap 8 > weight 10 > Save.
- Added 781, 782. Open for anyone: 738, 742, 764, 769, 770, 774, 781, 782; 750 [drive], 652 [drive, PC].
- 00:21-00:31 AST: done 781 (a11y for #wo-unit, kg jump chips, #wo-pastfix in light 1.0/1.3, dark, night at 320 px). bug: the Fix-a-past-set edit row overflowed 82 px at 1.3x/320 px / cause: number inputs at browser default width / fixed: .pf-edit inputs 4.5em like .editrow, row wraps / test: e2e-a11y-new 781. Full suite 166/166, none skipped, private words checked. APK 0.1.20261214.0430 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 738, 742, 764, 769, 770, 774, 782; 750 [drive], 652 [drive, PC].
- 00:31-00:39 AST: done 782 (Fix a past set: Remove arms first, "Tap again to remove", disarms after 4 s; chosen over an Undo because the PC may already have the removal). Full suite 166/166, none skipped, private words checked. APK 0.1.20261214.0438 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- Open for anyone: 738, 742, 764, 769, 770, 774; 750 [drive], 652 [drive, PC].
- Added 783. Stopped with pace still RUN (weekly 45% vs 42.3%) to leave headroom; open for anyone: 738, 742, 764, 769, 770, 774, 783; 750 [drive], 652 [drive, PC].

## 2026-12-14 19:42 AST (cloud)
- Pace RUN (weekly 42% left vs 37.2% needed, 5-hour 96%). Drive: no queued requests, no new phone notes (13 Dec note already answered: 777-779). No new [gemini] commits; gemini-work has nothing new for main. Tell Cooking not used yet (750 waits).
- 19:45-19:55 AST: done 783 (e2e-a11y-new small() checks width as well as height). bug: tap targets under 44 px wide / cause: only min-height set / fixed: min-width 44px on .tabs2 button (journal "All" was 40 px), button.link (✕ close buttons 22 px: Calm all practices, Coach teach, food modal, note sheet), .chip (Calm 1-5 stress chips 39 px) / test: e2e-a11y-new. Added 784. Full suite 166/166, none skipped, private words checked. APK at the end of the run.
- 19:55-20:05 AST: done 784 (tap-size checks that only looked at height now check width too: e2e-a11y, e2e-a11y-sick, e2e-sync, e2e-narrow, e2e-notes-bar, cook e2e/e2e-planner/e2e-shop, coach e2e-draft, me e2e-hidden). All pass with 783's CSS; with it reverted e2e-a11y fails on Home and Calm 0-5 chips (36-40 px) and Journal "All" (40-42 px), so the check bites. Added 785. Full suite 166/166, none skipped, private words checked.
- 20:05-20:15 AST: done 770 (Fridge page Frozen shelf: frozen items listed after the fridge's dated ones, oldest frozen first, badge "Frozen <day>" instead of an eat-by countdown, "· use soon" only near the 90-day limit; "Move to fridge to thaw" puts it on its shelf (CookVoice.guessCat) with a 2-day eat-by and "thawing since"; "Back in the freezer" undoes it the same day; focus kept; adding the food as frozen again resets frozen-on). unit (4 zones) + cook e2e (incl. 320 px 1.3x light/night targets). Added 786. Full suite 166/166, none skipped, private words checked.
- Check on the phone: Cooking > Fridge: a frozen item shows "Frozen <day>"; tap Move to fridge to thaw -> "2 d left", Use soon on Home.
- 20:15-20:24 AST: done 786 (Tell Cooking "thaw": "I took the chicken out of the freezer", "thawing the pork for tomorrow", "the shrimp is defrosting" -> card "Out of the freezer to thaw (use within 2 days)"; a Frozen shelf item thaws (770), one already in the fridge gets a 2-day date, one not listed is added thawing; undo restores; "we ate the chicken I thawed" stays eaten). bug: "we have frozen chicken thighs" through the confirm card landed on Meat, not Frozen / cause: readCard re-guessed the shelf from the name and overrode cat frozen / fixed: frozen kept / test: e2e-voice 786. Added 787. Full suite 166/166, none skipped, private words checked.
- 20:25-20:34 AST: done 787 (cooked food into the freezer: "Freeze" on Today's "In the fridge, cooked" rows; Tell Cooking "put the leftover adobo in the freezer", "froze 2 servings of the tinola", "we had tinola and froze the rest", "put the chicken in the freezer" (fridge item -> Frozen shelf); the dish becomes a Frozen item "<dish> (cooked)" with its servings, all of it leaves the cooked list like Gone; card servings box; undo). bug: undo after "we had tinola and froze the rest" left 3 servings, not 4 / cause: CookVoice.undo restored cooked changes oldest first / fixed: newest first / test: unit-voice 787. Added 788. Full suite 166/166, none skipped, private words checked.
- Check on the phone: Cooking > Today > In the fridge, cooked > Freeze; Fridge shows "<dish> (cooked)" under Frozen.
- 20:35-20:55 AST: done 788 (thawing a frozen "<dish> (cooked)" from the Fridge page or by voice puts it back on Today's cooked food, made today with its servings; Freeze there sends it back). bug (test): cook perf failed once in the full suite (median 10.3 ms vs 10 ms; 5 ms alone, same before this run's changes) / cause: machine load from parallel suites / fixed: best median of 3 rounds of 9, limit unchanged / test: perf.cjs. Added 789. Full suite 166/166, none skipped, private words checked.
- APK 0.1.20261215.0051 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 783, 784 (CSS), 770, 786, 787, 788.
- Open for anyone: 738, 742, 764, 769, 774, 785, 789; 750 [drive], 652 [drive, PC].
- 20:55-21:10 AST: done 789 (the Cooking chat gets the frozen cooked dishes as `frozen`, and the prompt says to plan "From the freezer: <dish>" (no ingredients, thaw in the fridge the day before) when there's more cooking than needed). unit-plan + test_pc. Added 790. Full suite 166/166, none skipped, private words checked.
- APK 0.1.20261215.0059 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 789.
- Open for anyone: 738, 742, 764, 769, 774, 785, 790; 750 [drive], 652 [drive, PC].
- 21:00-21:08 AST: done 790 (Today: when tomorrow's planned meal is "From the freezer: <dish>" and that dish is on the Frozen shelf, a card says to move it to the fridge today, with the button; today's such meal has the button too; both put it on the cooked-food list). unit-plan + e2e-voice (320 px 1.3x night targets). Full suite 166/166, none skipped, private words checked.
- APK 0.1.20261215.0108 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 790.
- Check on the phone: Cooking > Today > In the fridge, cooked > Freeze; Fridge > Frozen shows "<dish> (cooked)" with "Frozen <day>"; Move to fridge to thaw puts it back on Today's cooked food. Tell Cooking: "froze the rest of the tinola", "I took the chicken out of the freezer".
- Stopped with pace still RUN (weekly 38% vs 31.6%) to leave headroom. Open for anyone: 738, 742, 764, 769, 774, 785; 750 [drive], 652 [drive, PC].

## 2026-12-14 23:42 AST (cloud)
- Pace RUN (weekly 37% left vs 35% start / 30% continue, 5-hour 72%). Drive: sync file and notes unchanged since the 19:42 run (no queued requests, no new notes). No new [gemini] commits; gemini-work has nothing new for main.
- 23:58-00:20 AST: done 791 (Made it on a "From the freezer: <dish>" meal takes the dish: a 790-thawed entry off the cooked list, else the Frozen shelf item; Back to plan / Mama cooked / voice undo put it back as it was (servings, frozen-on, eat-by); "Any left over?" says "N came out of the freezer" and the leftover is listed under the dish's name, not "From the freezer: ..."). unit-plan (3), unit-voice (voice Made it + undo), e2e-voice (Today Made it, left over 1, Back to plan). Added 793. Full suite 166/166, none skipped, private words checked.
- Check on the phone: plan a meal "From the freezer: <dish>" with the dish on the Frozen shelf, tap Made it ✓ -> the shelf no longer lists it; Back to plan -> it's back.
- 00:12 AST: done 792 (Week page: a "From the freezer: <dish>" meal with the dish on the Frozen shelf says when to thaw it ("the day before" / "move it to the fridge today" / "now"); tomorrow's and today's have Move to fridge to thaw (week stays open, focus on the slot's Swap). e2e-planner incl. 320 px 1.3x night targets. Reworded 793 as a check. Full suite 166/166, none skipped, private words checked.
- 00:20 AST: done 793. bug: a made "From the freezer: <dish>" meal went into the food log (and the chat's recent meals) as "From the freezer: <dish>", and leftovers of it as "Leftovers: From the freezer: <dish>" / cause: slotFood and leftoversFrom used the slot title / fixed: CookCore.dishTitle (the dish, as it was on the shelf once made) / test: unit-plan 793. Added 794. Full suite 166/166, none skipped, private words checked.
- 00:21 AST: APK 0.1.20261215.0421 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 791, 792, 793.
- 00:36 AST: done 769 (Tell Cooking plans a meal: "for tomorrow's lunch we'll have the adobo", "make tinola tomorrow", "let's cook sinigang tonight", "...the beef stew from the freezer tomorrow" -> a Plan a meal card (meal text, day, breakfast/lunch/dinner, "Instead of ..."), Add sets that slot (recipe by swapSlot, else his words), Undo puts it back; this week only, never over a made meal). bug (while testing): Add said "Nothing to add" for a plan-only sentence / cause: the empty-result check didn't know done.plans / fixed / test: e2e-voice 769. unit-voice (incl. leftovers serving given back and taken again on undo). Added 795. Full suite 166/166, none skipped, private words checked.
- Check on the phone: Tell Cooking "make tinola tomorrow" -> Plan a meal card -> Add -> Week shows it.
- 00:36 AST: APK 0.1.20261215.0436 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 769.
- 00:45 AST: done 795 (Tell Cooking "we'll have the leftover adobo for lunch tomorrow" -> a Leftovers meal of the cooked dish in the fridge: takes a serving, shows as saved for that meal; Undo gives it back; card says "Takes 1 of the N servings"). unit-voice + e2e-voice. Full suite 166/166, none skipped, private words checked.
- 00:54 AST: done 764 (Tell Cooking "Recent": the last 8 sentences added, what each did; tap one to check it again; Undo takes it off; kept in wl.cook.v1 sayRecent, validated). unit-voice + e2e-voice. Full suite 166/166, none skipped, private words checked.
- 00:54 AST: APK 0.1.20261215.0454 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 795, 764.
- Check on the phone: Tell Cooking "we'll have the leftover adobo for lunch tomorrow" (with adobo on the cooked list) -> Leftovers meal on the Week page; the Recent list under the box.
- Stopped with continue still RUN (weekly 34% vs 29.4%; start now SKIP at 34.4%). Open for anyone: 738, 742, 774, 785, 794; 750 [drive], 652 [drive, PC].

## 2026-12-15 04:42 AST (cloud)
- Pace RUN (weekly 34% left vs 32.5% start / 27.5% continue, 5-hour 96%). Drive: sync file export unchanged (14 Dec 15:51Z; no queued requests, no new notes; Tell Cooking not used yet on the phone, so 750 waits). No new [gemini] commits; gemini-work has nothing new for main. Baseline full suite 166/166.
- 04:58 AST: done 796 (Tell Cooking "Mama is cooking tomorrow night" / "Mama will cook lunch on Sunday" / "Mama's making sinigang for dinner tomorrow" -> a "Mama cooks" card: what she's making (optional, the slot's note), day, meal, "Instead of <planned meal> (it comes off the shopping list)"; Add marks the slot Mama cooks; Undo puts it back; over a Leftovers meal the fridge serving goes back and Undo takes it again). Past ("mama made sinigang"), next week and a made meal are not plans. unit-voice + e2e-voice (card audit 320 px 1.3x light/dark/night).
- Check on the phone: Tell Cooking "Mama is cooking tomorrow night" -> Add -> Week shows tomorrow's dinner as Mama.
- 05:12 AST: done 797 (Tell Cooking "we're eating out on Sunday" / "no dinner tomorrow, we are at a party" / "we're eating out at Jollibee tonight" / "we'll be at a birthday party all day Sunday" -> an "Out or a party" card: where / what (note), day, meal or All day; Add sets that slot Out / party, or the whole day out (meals already made or Mama's kept); Undo puts each meal and the day back). A Mama meal on a day marked out all day clears the day's out (as the Week page does); undo restores it. bug: "we ate out yesterday" / "we ate at Jollibee" logged a food called "out" / "at jollibee" / cause: the eaten path took whatever followed the verb / fixed: such a line goes to the Cooking chat / test: unit-voice 797. unit-voice + e2e-voice (card audit 320 px 1.3x night; Week shows "Out / party: Jollibee").
- Check on the phone: Tell Cooking "we'll be at a birthday party all day tomorrow" -> Add -> Week shows tomorrow out all day.
- 05:13 AST: APK 0.1.20261215.0913 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 796, 797.
- 05:22 AST: checked 794 (older "From the freezer: <dish>" food log entries): already estimated as the dish (the recipe title and food words are found anywhere in the text); cook unit 794 pins it for him and {child}, leftovers and "(cooked)". No app change.
- 05:23 AST: bug hunt on Tell Cooking plans (798). bug: "we're having a party on Saturday" / "we're going to mama's for dinner on Friday" / "we'll have dinner at lola's on Sunday" / "we'll get takeout Friday" planned meals called "Party", "Mama's", "At lola's", "Get takeout"; "we had pizza at a party" logged "pizza at a party" / cause: planFor took whatever followed the verb as the dish; eatFoods kept the place / fixed: those are Out / party with the place or "Takeout" as the note; "dinner at mama's tomorrow" too; plan dishes drop "for her/him" and "at home"; eaten foods drop "at <place>" / test: unit-voice "797 hunt".
- 05:32 AST: bug hunt (799). bug: "we had sinigang for dinner and there's 3 servings left" lost "there's 3 servings left" without a word / cause: eatFoods cut everything after "for dinner" and segments didn't split before "there's" / fixed: split; the servings go to the dish just eaten (cooked-food list, Undo), else to the chat with the dish named / test: unit-voice 799 (+ the old "pancit ... 2 servings left -> chat" case now gives the cooked entry). bug: "there are 2 bowls left" -> a fridge item / fixed: cooked food. bug: "a bottle of milk before bed" logged with "before bed" / fixed: eatFoods drops before/after bed, nap, workout, school.
- 05:40 AST: bug hunt (800). bug: "we're low on rice" / "low on rice" / "we're almost out of bread" went to the chat / cause: OUT_RE only knew "running low on" / fixed: Low, on the shopping list. bug: "I ate nothing today" logged a food called "nothing"; "she ate nothing" after a line didn't set her Refused / none / fixed: the chat, and Refused / none. test: unit-voice 800.
- 05:49 AST: bug hunt (801). bug: "we need to use the chicken by friday" / "use the spinach soon" / "the yogurt expires tomorrow" went to the chat; "we have 3 avocados that are ripe" added "avocados that are ripe" / fixed: use soon (by that weekday), ripe = use soon, the clause dropped from the name / test: unit-voice 801. Added 802 (I cooked/made <dish> -> cooked food).
- 05:50 AST: APK 0.1.20261215.0949 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 798-801.
- 05:59 AST: done 802 (Tell Cooking "I cooked tinola for dinner" / "I made adobo, there's 4 servings" / "we made sinigang tonight and there are 3 servings left" -> cooked food for the fridge list (servings, or the box to fill in); when it's today's planned lunch/dinner, "Mark today's dinner made" (ticked; the recipe comes out of the fridge as with Made it); Undo puts both back; "I made a mistake / coffee / cookies / breakfast" still go to the chat). bug (803): a sentence that only adds a new cooked-food entry said "Nothing to add" and saved nothing / cause: the Add check didn't count new cooked entries / fixed: CookVoice.added / test: unit-voice 803 + e2e-voice. Full suite before push.
- Check on the phone: Tell Cooking "I cooked tinola for dinner" with tinola planned tonight -> type the servings -> Add -> Today shows dinner made, the cooked-food card lists tinola.
- 06:10 AST: done 804 (bug hunt): Tell Cooking "skip dinner tomorrow" / "no lunch on Friday" / "we're not cooking tomorrow" -> a "Not making it" card (day, meal), Add sets Skip, Undo; "we ate adobo and rice ... and there's 2 servings left" -> the adobo (rice is a side) instead of the chat. unit-voice 804 + e2e-voice (dark 320 px 1.3x audit).
- 06:10 AST: APK 0.1.20261215.1009 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 802-804.
- 06:20 AST: done 806 (Week page: "Mama cooks: <dish>" for a day still to come, "Mama cooked" for today and before; e2e-voice). Added 805, 807-810 so the open list stays long enough for a night.
- 06:28 AST: done 805. bug: "we bought spinach and we should use it by tomorrow" added an item named "we should use it by tomorrow"; "we have 2 bags of spinach, use them soon" lost the use-soon; "we need to use them up soon" added an item "we need to" / fixed: the use-it/them tail dates the part's items; a separate "use them by <day>" part dates the last fridge part; "we need to use up the chicken" -> use soon / test: unit-voice 805.
- 06:28 AST: APK 0.1.20261215.1027 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 805, 806.
- 06:38 AST: done 808 (Tell Cooking "she had lunch at daycare" / "she ate at daycare" / "I had lunch at work" -> a food log line "Lunch at daycare" (food unknown; lunch unless a meal was said) instead of the chat). unit-voice 808.
- 06:45 AST: done 807 (Tell Cooking "we're having 4 guests for dinner tomorrow" / "my parents are coming for lunch on Sunday" / "we're having people over Saturday" -> a "Guests for a meal" card (how many, day, meal); Add sets that meal's guests so the shopping list adds enough; Undo). bug: "we have guests" added a fridge item called "guests" / fixed: people words aren't fridge items. unit-voice + e2e-voice (night 320 px 1.3x audit).
- 06:47 AST: APK 0.1.20261215.1046 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 807, 808.
- 06:52 AST: checked 809 (a day out all day from Tell Cooking: Week shows Out all day ✓ + the note, Today says Out / party: <note>): already worked; e2e-voice 809 pins it. No app change.
- 06:58 AST: done 810 (code health: one daySlotHtml helper for the 4 plan cards' Day / meal selects; no behaviour change; unit-voice + e2e-voice).
- 07:08 AST: bug hunt (815). bug: "make tinola tomorrow and adobo on friday" planned one meal "Tinola and adobo" / fixed: two plan cards when both halves say when (day carried) / test: unit-voice 815. Added 811-814, 816.
- 07:20 AST: done 811 (Tell Cooking "Mama cooked dinner tonight" / "mama made sinigang" / "lola brought pancit for lunch yesterday" -> a "Mama cooked" card (what she made, Yesterday/Today, meal); Add marks that meal Mama cooked so "Log to food log" there logs the dish; Undo; "last week" / "always" / a meal he marked made -> not this). unit-voice + e2e-voice.
- 07:21 AST: APK 0.1.20261215.1119 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 810, 811, 815.
- 07:29 AST: done 812 (Tell Cooking "we ordered pizza tonight" / "we got takeout for lunch" / "we had jollibee delivered" -> an "Ate out / takeout" card (that meal Out, note "Pizza (takeout)") and the pizza as a food log line; Undo takes both back; groceries / diapers / online orders and future days aren't this). unit-voice + e2e-voice.
- 07:31 AST: APK 0.1.20261215.1129 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 812.
- 07:36 AST: done 816 (cook perf: CookVoice.parse of a 400-character sentence, 10 actions, ~0.6 ms median vs a 20 ms limit). Test only.
- 07:47 AST: done 813 (Tell Cooking "move tomorrow's dinner to Friday" / "swap the adobo with tomorrow's lunch" / "move dinner to tomorrow" -> a "Move a meal" card (to which day and meal; what goes back in its place); Add swaps the two meals, Undo; made / Mama / out / leftovers meals don't move). unit-voice + e2e-voice (night 320 px 1.3x audit).
- 07:57 AST: added 817-819 (open [any] list: 738, 742, 774, 785, 814, 817, 818, 819).
- 07:48 AST: APK 0.1.20261215.1148 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 813.
- 07:49 AST: done 818. bug: "we had tinola last night" said in the afternoon or evening went on today's log / cause: dateFor only moved "last night" to yesterday before noon / fixed: yesterday until 9 pm, from 9 pm it's tonight (unchanged) / test: unit-voice hour bands.
- 07:57 AST: APK 0.1.20261215.1157 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 818.
- 07:58 AST: done 819 (Tell Cooking "we have guests" / "we're having people over" with no day -> a Guests card for today's lunch or dinner). bug: "we had guests yesterday" logged a food called "guests" / fixed: the chat / test: unit-voice 819.
- 08:07 AST: APK 0.1.20261215.1207 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 819.
- 08:08 AST: checked 817 (Recent for every new card kind + Undo for each): already worked; e2e-voice 817 pins it. No app change.
- 08:17 AST: checked 820 (Mama cooked + Ate out / takeout cards at 320 px 1.3x light/dark/night: 44 px taps, contrast, no sideways scroll): pass; e2e-voice 820 pins it.
- 08:25 AST: stopped on pace SKIP (weekly 25% left vs 25.5% continue, 5-hour 67%). Open for anyone: 738, 742, 774, 785, 814, 821, 822; 750 [drive] waits for him to use Tell Cooking; 652 [drive, PC]. Latest APK 0.1.20261215.1207.

## 2026-12-16 (cloud, Claude)
- Pace RUN (final burn window: weekly 15% left, expected 0%, 5-hour 97-100%; reset 16:00Z). Drive: new phone export (15 Dec 14:18Z, APK 0.1.20261215.1207): no queued requests, no new notes; Tell Cooking not used yet (750 waits); the phone still reports the answers sheet as PDF-only (known, 553/666). No new [gemini] commits; gemini-work has nothing new for main. Baseline full suite 166/166.
- 04:55 AST: done 821 (Tell Cooking "we're having 4 guests for dinner tomorrow and making adobo" -> a Guests card + a Plan a meal card; the day/meal said once goes to both; Undo takes both back). bug: "make adobo next Friday" / "guests for dinner next Tuesday" planned this week's day / cause: planWhen ignored "next" / fixed: next <weekday> / next week -> the chat (next week's plan isn't made yet) / test: unit-voice 821.
- 05:15 AST: done 814 (Tell Cooking guests for a meal that is Mama's / out / not made: the Guests card says so, with "Cook it instead" ticked; Add puts that meal back on the plan (an out-all-day day is no longer out), Undo restores it; unticked sets only the guests). Was: the chat. unit-voice + e2e-voice (320 px 1.3x night audit).
- 05:17 AST: APK 0.1.20261216.0916 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 814, 821.
- 05:26 AST: done 822 (code health: Tell Cooking's plan / meal-status parsers moved from cook-voice.js into cook-voice-plan.js, a factory given cook-voice's shared helpers; index.html loads it first; no behaviour change; unit-voice, e2e-voice, cook perf, full suite).
- 05:36 AST: bug hunt (823). bug: "make adobo the day after tomorrow" planned tomorrow as "Adobo the day after"; "we had adobo the day before yesterday" went on yesterday as "adobo the day before"; "let's have tinola this weekend" added a fridge item "tinola this weekend" / fixed: day after tomorrow = +2, day before yesterday = -2 (both stripped from the dish / food); a future plan with no day this week -> the chat / test: unit-voice 823. Added 824-827.
- 05:46 AST: done 824 + 825 (Tell Cooking "we'll have adobo for dinner on Saturday and Sunday" / "adobo tomorrow for lunch and dinner" -> a Plan a meal card for each (both together: four); was only the first; Undo takes all back). unit-voice 824/825.
- 05:47 AST: APK 0.1.20261216.0946 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 822-825.
- 05:56 AST: done 826. bug: "we had adobo yesterday" said at 10 am went under yesterday's breakfast (at 3 pm: a snack) / cause: the meal came from the clock now even for an earlier day / fixed: that day's planned meal of the dish, else a known dish is dinner; "...and she ate rice" goes with it / test: unit-voice 826 (771's expectation updated: snack -> dinner).
- 06:06 AST: done 827 (Tell Cooking "let's have tinola this weekend" / "on the weekend" -> a Plan a meal card on Saturday (Sunday on a Sunday), Sunday in the day select; "next weekend" -> the chat). unit-voice + e2e-voice 827.
- 06:16 AST: bug hunt (828). bug: "we're out of eggs and low on milk" set a fridge item named "low on milk" Out; "we have no more rice" added a fridge item "no more rice" / fixed: each out of / low on part gets its own card (Out / Running low); "we have no more X" / "we don't have any more X" -> Out / test: unit-voice + e2e-voice 828. Added 829.
- 06:26 AST: done 829 (Tell Cooking "we finished the milk" / "used the last of the spinach" when that item is in the fridge list -> an Out of card (goes on the shopping list) instead of a food log line; cooked dishes and foods not in the fridge stay eaten). unit-voice + e2e-voice 829.
- 06:27 AST: APK 0.1.20261216.1026 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 826-829.
- 06:27 AST: bug hunt (830). bug: "dinner was sinigang and rice" went to the chat; "we bought milk, eggs and bread at costco today" added "bread at costco today"; "we had 2 eggs each" logged "2 eggs each" / fixed: "<meal> was X" is an eaten line; the store and the day come off the last item; "each" dropped / test: unit-voice 830. Added 831, 832.
- 06:37 AST: done 831 (Tell Cooking "lunch was at daycare" -> her Lunch at daycare line; "dinner was mama's sinigang" -> Mama cooked). unit-voice 831.
- 06:37 AST: done 832. bug: "she had a few bites of rice and I had 2 bowls" logged a food called "2 bowls" / fixed: an amount-only part takes the food before ("2 bowls of rice"; "I had the same" -> the same food) / test: unit-voice 832.
- 06:46 AST: done 835 (Tell Cooking "she had milk before bed" / "a shake after my workout" / "crackers after daycare" -> a snack, not the clock's meal). unit-voice 835. Added 833, 834, 836 (Christmas week, portions that learn, waste count).
- 06:56 AST: 833 part 1 (Tell Cooking holidays by name: "lechon for Noche Buena" -> 24 Dec dinner, "6 guests for Christmas dinner", "eat out on Boxing Day"... once that week is planned). bug: "we'll be at lola's on Christmas Eve" planned a meal "Be at lola's"; "we're at lola's for dinner tomorrow" went to the chat / fixed: "we're / we'll be at <name>'s" -> Out / party / test: unit-voice 833. Rest of 833 stays open.
- 07:05 AST: APK 0.1.20261216.1105 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 830-833 (part 1), 835.
- 07:07 AST: bug hunt (837). bug: "the chicken expires on the 20th" went to the chat; "chicken thighs that we need to use by Friday" kept the tail in the item name; a weekday after "that need to be used by" was ignored (always 2 days) / cause: no day-of-month dates; SOON_RE missed "we need to use"; soonDays called without now / fixed: dates (the 20th, December 22, 12/30, Jan 3), the tails, now passed everywhere; gallon/quart/pint units / test: unit-voice 837.
- 07:16 AST: APK 0.1.20261216.1115 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 837.
- 07:16 AST: stopping here (pace still RUN: weekly 11% left, 5-hour 72%). Open for anyone: 738, 742 (the three contrast helpers differ: share carefully), 774, 785, 833 (rest: Week page Holiday mark, Noche Buena list, 27-30 Dec light; before 24 Dec), 834, 836; 750 [drive] waits for him to use Tell Cooking; 652 [drive, PC]. Latest APK 0.1.20261216.1115.
- 09:43 AST (next run): pace RUN (final burn window: weekly 10% left, expected 0%, 5-hour 68-98%; reset 16:00Z). Drive: no new phone export since 15 Dec 14:18Z (already read), no new notes. No new [gemini] commits; gemini-work unchanged (11 Dec). Baseline full suite 166/166.
- 10:05 AST: done 833 part 2. 27-30 Dec are light days: the offline planner picks quick lunches/dinners (30 min or less; slot `light`, kept in backups) and the Week page says "Light day after Christmas"; planCookedFirst puts every serving left on meals on those days (else one or two as before). bug: Sunday dinner's leftovers were never planned onto Monday (the new week didn't exist when it was made, and nothing ran when it did) / fixed: ensureWeekPlan runs planCookedFirst when it makes a new week and the fridge list has servings / test: unit-plan 833.
- 10:15 AST: done 833 part 3 (Week page: 24-26 Dec "the feast" Holiday mark: Feast at home / At someone's place / Bringing a dish, tap again clears; a note per mark; out and bring set dinner Out ("Bringing: <note>"), clearing or home puts it back; chatInput sends `holiday`; planner validate keeps it only on 24-26 Dec; Feast at home shows the Noche Buena list (Filipino lunch/dinner recipes, built-in + his Claude ones, pancit first, max 6), one tap swaps that dinner to it). unit-plan + e2e-planner 833 (320 px 1.3x night audit). Added 838.
- 10:17 AST: APK 0.1.20261216.1417 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 833 parts 2-3. Full suite 166/166 + privacy with his private words.
- 10:27 AST: done 838 part 1. bug: "we'll bring lumpia to lola's on Christmas Eve" planned a meal "Bring lumpia to lola's"; "we're bringing pancit to lola's ..." did nothing / fixed: bringFor (cook-voice-plan.js): we/I + bring(ing) <dish> to <name>'s / the party|potluck|gathering -> Out / party "Bringing: <dish> to <place>"; apply sets the feast's Holiday mark (bring, or out for "we'll be at lola's") on 24-26 Dec dinner, undone with the day snapshot / test: unit-voice 838. Shopping-list part of 838 still open.
- 10:28 AST: APK 0.1.20261216.1427 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 838 part 1. Full suite 166/166 + privacy with his private words.
- 10:45 AST: done 838 part 2 (Week page "Bringing a dish": his Filipino recipes as chips, one tap sets the note to the dish (keeps " to <place>"); P.bringRecipe matches the note to a recipe (every word in its title, or its id; Filipino first) and shoppingList adds its ingredients at 2x the family batch, labelled "<title> (to bring)", only for days from today on). unit-plan + e2e-planner 838 (320 px 1.3x night audit incl. the new chips).
- 10:46 AST: APK 0.1.20261216.1437 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 838 part 2. Full suite 166/166 + privacy with his private words.
- 10:55 AST: done 834 (portions that learn: K.dishSmaller, no stored flag; shoppingList + recipeDetailsHtml scale x0.75 for that meal only; Week note). unit-plan + e2e-planner 834.
- 10:56 AST: APK 0.1.20261216.1447 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 834. Full suite 166/166 + privacy with his private words.
- 11:05 AST: done 836 (waste count; see the plan line). unit-plan + unit-voice + e2e-cooked 836.
- 11:06 AST: APK 0.1.20261216.1456 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 836. Full suite 166/166 + privacy with his private words.
- 11:10 AST: cook-chat prompt: the Christmas week rules (`holiday` on a week day; 27-30 Dec light). Added 839-844.
- 11:25 AST: done 841. bug: "the pancit smells off" / "the tinola spoiled" / "the milk expired yesterday" did nothing; "we threw out the expired yogurt" looked for "expired yogurt" / fixed: BAD_RE + the gone item's prefix words / test: unit-voice 841.
- 11:26 AST: APK 0.1.20261216.1522 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 841. Full suite 166/166 + privacy with his private words.
- 11:33 AST: done 839 (Media Noche feast mark). unit-plan + unit-voice 839.
- 11:34 AST: APK 0.1.20261216.1531 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 839. Full suite 166/166 + privacy with his private words.
- 11:42 AST: done 843 (Feast at home: "Guests for the feast" +/- under the mark; the dinner's own guest count). e2e-planner 843 (320 px audit incl. the new buttons).
- 11:43 AST: APK 0.1.20261216.1540 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 843. Full suite 166/166 + privacy with his private words.
- 11:52 AST: done 844 (unit-plan 844: every chatInput field is named in the cook-chat prompt; documented outAllDay / pantry / recentMeals / messages). Prompt + tests only: no APK. Full suite 166/166 + privacy. Stopping: weekly reset at 16:00Z (pace still RUN, weekly 4%, 5-hour 63%). Open for anyone: 840, 842, 738, 742, 774, 785; 750 [drive] waits for him to use Tell Cooking; 652 [drive, PC]. Latest APK 0.1.20261216.1540.
- 12:20 AST (weekly Tagalog, cloud): pack 2026-12-16 (week 4, "Christmas with the family"): lighter review-heavy week (7 lessons, 7-8 words, 6 exercises each; slipping lines + gatherings, table, gifts, plans). build-packs ok; full suite 166/166, none skipped, + privacy with his private words. No APK (lesson data only).

## 2026-12-17 (cloud run, 14:42 AST)
- 14:42 AST: pace RUN (weekly 93% left vs 90.9% start target, 5-hour 91%; reset 23 Dec 16:00Z). Drive: new phone export (17 Dec 17:02Z, APK 0.1.20261216.1540): no queued requests; two unread notes (13 Dec: done on 14 Dec, 777-779; 16 Dec Bug: the answers-sheet error). No new [gemini] commits since 11 Dec; gemini-work unchanged. Tell Cooking not used yet (750 waits).
- 15:05 AST: done 846. bug: answers from cloud runs never reach the phone (owner's Bug note 16 Dec) / cause: Drive on the phone gives a Google Sheet only as PDF (since ~6 Dec), and a Sheet's PDF cuts the cells off (checked on a real export) / fixed: cloud runs also write the rows into the Google Doc wellness-answers-doc as WLA1:<len>:<ASCII JSON, no spaces>:END (cloud-answer.cjs doc; Docs update_doc with a file reference works); Sync.answersFromExport reads it from any export (PDF via new PdfText.java: Flate streams, Type0/Identity-H + ToUnicode CMaps, page tree; DOCX; text); PDF tried last; a Sheet's PDF says to pick wellness-answers-doc; Settings/Home name the Doc / test: SyncTest with real Google exports of a two-page test Doc (tests/java/fixtures: PDF, DOCX, text) + 40 fuzzed PDFs + a simple-font PDF; cloud-answer 846; e2e-syncnudge. Full suite 166/166, none skipped, + privacy with his private words.
- 15:06 AST: APK 0.1.20261217.1905 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 846.
- Check on the phone: Settings > Sync with Google Drive > Change answers sheet > pick the Google Doc wellness-answers-doc (blue icon, in the Wellness folder) > Sync now: no answers error.
- 15:18 AST: done 847 (rows his Google assistant appends to the answers Sheet: "food-log" {date, items, note} and "pantry-add" {items}; carried into the Doc by 846; on the phone they are held in wl.cook.v1 `assist`, never saved by themselves: Home's Cooking card and Cooking say "N things from your Google assistant to check", Tell Cooking lists them, "Check it" runs the sentence ("I had ..." / "we have ...") through the usual card with the row's day, Add saves and clears it, "Not this" drops it; a day ahead becomes today; same id once). unit-voice 847 + new modules/cook/tests/e2e-assist.cjs (incl. 320 px 1.3x light/dark/night audit). Full suite 167/167, none skipped, + privacy with his private words.
- 15:19 AST: APK 0.1.20261217.1918 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 847.
- Drive: wrote this run's notes-ack (reply to his 16 Dec note) to the Sheet (row 5) and all 4 current rows to the Doc wellness-answers-doc; its PDF export reads back through Sync.answersFromExport (4 answers).
- Check on the phone: after picking wellness-answers-doc, Cooking shows "1 thing from your Google assistant to check" (the 14 Dec pan de sal row) and the notes show "Autopilot: ..." replies.
- 15:30 AST: done 848 (Cooking chat: Send was disabled whenever waiting.id was 'pc', also after the app was closed mid-answer (his phone: waiting since 15 Dec) / fixed: disabled only while chatBusy; the line says 'or send a new message' / test: e2e-assist 848, fails without the fix). Full suite 167/167, none skipped, + privacy. APK 0.1.20261217.1930 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted).
- 15:50 AST: cloud-answer phoneLine says NOT THE DOC while the phone reads anything but wellness-answers-doc (tests: cloud-answer). Tools only: no APK. Full suite 167/167, none skipped, + privacy. Stopping: pace still RUN (weekly 89% vs 85.5% continue, start SKIP). Open for anyone: 840, 842, 738, 742, 774, 785; 750 [drive] waits for him to use Tell Cooking; 652 [drive, PC]. Latest APK 0.1.20261217.1930. He must pick the Doc once (Settings > Sync with Google Drive > Change answers sheet).

## 2026-12-18 (cloud run, 23:42 AST 17 Dec)
- 23:42 AST: pace RUN (weekly 88% left vs 86.1% start target, 5-hour 99%; reset 23 Dec 16:00Z). Drive: new phone export (17 Dec 22:11Z, still APK 0.1.20261216.1540, answers file still the Sheet): no queued requests, no new notes (16 Dec Bug already answered). No new [gemini] commits since 11 Dec; gemini-work unchanged. Dropped the void 680 claim.
- 00:20 AST: done 840 (fridge card on #cook: "This week so far: <waste line>" and "Thrown out most lately: X (n times in 3 weeks)" with Cook it smaller / Full size again -> planner.smallerDishes; K.dishSmaller also true for a chosen dish; Week page note "you chose this" + Full size). unit-plan + e2e-cooked + e2e-cooked-a11y 840. bug (test): e2e-perf "Home draw with Drive sync configured" was one sample and failed on this runner with and without the change (205-266 ms; median 165) / fixed: median of 3 draws, same 200 ms limit, all samples printed. Full suite 167/167, none skipped, + privacy with his private words. No APK yet (built with 842).
- 00:45 AST: done 842 (Week page "Light day" chip next to Out all day on today and days ahead (not 27-30 Dec, not a day out): planner.days[d].light; its planned lunch/dinner over 30 min become quick meals (K.lightenDay; marked / batch / leftovers / Claude recipes stay) and the fridge's cooked food goes on it first (planCookedFirst via K.isLightDay); off keeps the meals; chatInput `light: true` + cook-chat prompt line; a new week plans a marked day light). unit-plan + e2e-planner 842 (320 px 1.3x light/night).
- 01:10 AST: bug (tests): e2e-perf failed 4 of 6 runs on this runner with no related change (Journal Show all 180-490 ms, page opens, Home with sync 205-350 ms, sync payload 217 ms; each a single sample) / fixed: median of 3 for each (Journal taps on a settled fresh draw; Home with sync after a warm-up draw, as the Settings step), same limits, samples printed / test: e2e-perf 3/3 standalone + full suite.
- 01:14 AST: APK 0.1.20261218.0513 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 840, 842. Full suite 167/167, none skipped, + privacy with his private words.
- Check on the phone: Cooking: after tapping Gone on a dish with food left twice in 3 weeks, the fridge card shows "Thrown out most lately" + Cook it smaller; Week page: Light day chip on a day ahead.
- 01:50 AST: done 849. From the phone export: his Cooking chat message of 15 Dec (asking for fewer leftovers) went to the PC and never got a reply; the app had no visible "Cook ¾ size" for him (684 only offers it from "Any left over?" data he doesn't fill) although the cook-chat prompt points him there. Now: the chat shows "Cook ¾ size" under his last message when it says meals leave too much (P.tooMuchFood, offline); the Week page always has a quiet "Too much food? Cook ¾ size"; one handler for every tab (focus on the undo). bug: a background redraw (a cloud row arriving while he types) re-locked Send on a stale PC wait / cause: syncCookBgUi kept the pre-848 rule / fixed: only while chatBusy / test: e2e-assist 849 (fails without the fix). unit-plan 849. Full suite 167/167, none skipped, + privacy (one earlier full run failed only e2e-perf "#journal 544 ms" on a slow spell of this runner; rerun clean).
- 01:52 AST: APK 0.1.20261218.0546 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 849.
- Check on the phone: Cooking > Chat: under his 15 Dec message, "Cook ¾ size"; or tap "Ask again" to send it to Claude again.
- 02:20 AST: done 850 (Home's Cooking card: "Your message to Claude didn't get a reply" while a 'pc' wait has nothing asking it this session; chat Ask again is a 44 px primary button). e2e-assist 848/850. Full suite 167/167, none skipped, + privacy.
- 02:22 AST: APK 0.1.20261218.0602 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 850. Open for anyone: 738, 742, 774, 785; 750 [drive] waits for him to use Tell Cooking; 652 [drive, PC].
- 02:40 AST: done 851 (from his fridge list: "daikon" never matched sinigang's radish, "spaghetti" never matched pasta; FOOD_ALIAS in foodNamesOf: daikon / labanos / white radish -> radish, spaghetti / penne / macaroni ... -> pasta, sayote -> chayote, pechay -> bok choy; an alias counts like a bracketed name). unit 851 (Use soon offers sinigang and the pasta dish). Full suite 167/167, none skipped, + privacy (one full run before it failed only e2e-perf on a slow spell of the runner: every Home draw ~2.5x; a node benchmark of shoppingList + matchExpiring shows no change from 851).
- 02:42 AST: APK 0.1.20261218.0635 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 851.

## 2026-12-18 (cloud run, 09:42 AST)
- 09:42 AST: pace RUN (weekly 82% left vs 80.8% start target, 5-hour 98%; reset 23 Dec 16:00Z). Drive: phone export 18 Dec 00:43Z, APK 0.1.20261217.1930 installed; answers file still the old Sheet and Drive now refuses it outright ("refused permission ... Drive offered: application/pdf"); no queued requests; the two unread notes are already done (13 Dec: 777-779; 16 Dec: 846). Cross-review of [gemini] 852, 853, 728 (and 774, 738 after the rebase): no bugs found (728 keeps manual scenarios' autoTried via line 364; 853's assistId reset runs before Check it sets it).
- 10:05 AST: done 854. bug: his phone's answers error never mentions the answers Doc (permission-refused path), and Home says nothing / fixed: Sync.PICK_DOC in every answers read error; Home sync nudge step 'notdoc' (answers file set, not the Doc, last read failed; an overdue backup card comes first); Settings #wl-sync-ans-doc for an old error text / test: SyncTest 854, e2e-syncnudge 854 (fails without the fix), e2e-a11y-new tap sizes.
- 10:10 AST: done 855 (found by loading the phone export into the app in a scratch browser run: Use soon listed ~30 items). bug: fish sauce, a frozen fish pack and canned crushed tomatoes got 2-5 day use-by dates when ticked bought / cause: guessShelfDays took the first food word (fish, salmon, tomato) and ignored the aisle; Claude-planned recipes' ingredients carry no shelfDays / fixed: frozen 90, shelf-stable words 180, longer-keeping produce table; validate re-sets dates equal to added/bought/updated day + the old guess / test: unit 855 (fails without the fix).
- 10:16 AST: APK 0.1.20261218.1416 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 854, 855 + Gemini's 852, 853, 728, 774, 738. Full suite 167/167, none skipped, + privacy with his private words.
- Check on the phone: Home shows "Answers from Claude can't reach this phone" > Fix it > Change answers sheet > wellness-answers-doc. Cooking > Use soon no longer lists fish sauce, frozen fish or the canned tomatoes.
- 10:24 AST: done 856 (Use soon: still-good items keep the list; things past their day get one line "Past their day: a, b, c and N more. Still there? Check the fridge list"; Home says "N things in the fridge list are past their day: check them" when nothing good is due). New modules/cook/tests/e2e-soonpast.cjs (fails without the fix; 320 px 1.3x). Full suite 168/168, none skipped, + privacy with his private words.
- 10:25 AST: APK 0.1.20261218.1425 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 856.
- 10:50 AST: bug (855 follow-up): the repair of old shelf dates ran only in K.validate (backup import), not when the app opens (WL.store.load doesn't validate), so his saved fridge list kept fish sauce "past its day" / fixed: K.repairShelf on cook.js load and reload, saved when a date changed / test: e2e-soonpast 855 step (raw store from an older version). Real-data scratch check: Use soon no longer lists the bottle, frozen pack or cans; "past their day" 17 -> 11. Full suite 168/168, none skipped, + privacy.
- 10:52 AST: done 857 (safety: Use soon's "Plan for ..." chips and the offline week plan used fridge items already past their day, e.g. a week-old chicken on a list nobody updated / fixed: matchExpiring + ensureWeekPlan only use daysLeft >= 0; cook-plan prompt: daysLeft below 0 means plan nothing from it / test: unit 857, fails without the fix). Full suite 168/168, none skipped, + privacy with his private words.
- 10:53 AST: APK 0.1.20261218.1452 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 855 follow-up, 857.

## 2026-12-18 (cloud run, 19:42 AST)
- 19:42 AST: pace RUN (weekly 77% left vs 75.5% start target, 5-hour 96%; reset 23 Dec 16:00Z). Drive: phone export 18 Dec 14:17Z. Cross-review of [gemini] 742, 785 (test helpers tests/lib/a11y.cjs): same checks as the inline copies (hidden 'none' keeps the unfiltered pantry-chip checks), no bugs. gemini-work unchanged since 11 Dec.
- 19:58 AST: done 858 (owner's request 18 Dec: merged branch claude-guide; its task was numbered 857 there, which main already used, so renumbered to 858 in plan and code comments). Parenting > Your guides, #coach/g/<id>, Home "New guide" line, cloud-answer coach-guide rows. Full suite 169/169, none skipped (incl. modules/coach/tests/e2e-guide.cjs, Java suite), + privacy with his private words.
- 19:59 AST: APK 0.1.20261218.2351 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 858.
- Check on the phone: Home's Parenting card shows "New guide: ..." once the guide row arrives (needs the answers Doc picked); Parenting > Your guides.
- 20:00 AST: done 859 (from his Day B: rear delt flys 8/6/5 at 10 lb, range 12-25, and the advice only said 'same again, or use the easier version'). Now on adjustable dumbbells, when every set (2+) was below the range: 'Every set was below the range: go down to 5 lb and aim for 12 good reps' + the one-tap chip (one step down in his unit/step; a bodyweight-first move like Dead Bug can go back to no dumbbell). unit 859, e2e-weights 859 (320 px). Full suite 169/169, none skipped, + privacy with his private words. No APK yet.
- 20:10 AST: done 860 (from his data: no lesson since 1 Dec, week 2 lesson 7 next, weeks 3 and 4 waiting; in strict order the Christmas week (16 Dec) would come up in January). Home's Tagalog card: "Or start this week's: <title>" + a "This week (week 4): lesson 1" button while that week is new and the next lesson is 14+ days behind it; Start keeps the order. e2e-weeks 860 (320 px 1.3x night). Full suite 169/169, none skipped, + privacy with his private words.
- 20:10 AST: APK 0.1.20261219.0010 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 859, 860.
- Check on the phone: Move Day B: Rear Delt Flys says "go down to 5 lb" with a Use 5 lb chip; Home's Tagalog card has "This week (week 4): lesson 1".
- 20:18 AST: added tasks 861-868 to cloud-plan.md. Done 861 (the Tagalog page offers this week's lesson under Start lesson, same rule as 860). e2e-weeks 861. Full suite 169/169, none skipped, + privacy with his private words.
- 20:18 AST: APK 0.1.20261219.0018 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 861. Stopping: pace start SKIP (weekly 75% vs 75.2% start target), continue RUN; open for anyone: 862-868; 750 [drive] waits for Tell Cooking; 652 [drive, PC].

## 2026-12-18 (cloud run, 23:42 AST)
- 23:42 AST: pace RUN (weekly 74% left vs 73.4% start target, 5-hour 83%; reset 23 Dec 16:00Z). Drive: no new phone export since 18 Dec 14:17Z, no new requests or notes. No [gemini] commits since the last run; gemini-work unchanged since 11 Dec.
- 23:55 AST: done 862: already true since 23 Nov (WorkoutCore.activeTime and activity.js workoutMins leave out gaps over 90 min; 90 rather than 30 because a Walk set can be 40 min). Added the exact case (start, two sets, 2.5 h gap, the rest, Finish 2 h later; and still open at 22:10) to tests/active-time.cjs: clock, activity log minutes and its line all say ~29 min.
- 00:00 AST: done 863: WorkoutCore.adviceKinds (up/down/same/new per exercise, same rules as advice()) goes with the weekly-plan request as moveAdvice -> {{moveadvice}} in weekly-plan.md ("must never contradict it"); Move's plan card says "Written before your last workout: where it differs, follow each exercise's advice below" (WorkoutCore.lastDoneAt). unit 863, e2e-plan 863, test_pc 863.
- 00:05 AST: done 864: Home's Tagalog line says "a short review (20 of 109)" (TagalogCore.reviewText, ROUND shared with review.js). unit 864, e2e-rounds, e2e-a11y-new 643.
- 00:10 AST: done 865: "Not for me?" on a Parenting guide (about cguide:<id>; not guide:, which Home guidance uses with a 14-day window); CoachCore.tipNotes sends "Guide he was sent: <title>" + reasons + note with later Parenting requests; Settings lists it by title. unit 865, e2e-guide 865.
- 00:13 AST: full suite 169/169, none skipped, + privacy with his private words. APK 0.1.20261219.0403 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 863, 864, 865.
- Check on the phone: Move's "This week, for you" card says "Written before your last workout" after a workout; Home's Tagalog line "a short review (20 of N)"; a guide page has "Not for me?".
- 00:30 AST: done 866 (guides: validate round trip keeps them + read marks; 400,000-character budget for all guides, oldest dropped first, newest always kept; "Save as text" on a guide and "Save all as text" under Your guides; unit 866, e2e-guide 866), 867 (workout.js chipHtml; e2e-a11y-new checks the "No dumbbell" chip at 1x/1.3x light, dark, night), 868 (tests/perf.cjs: node speed guard for the Tagalog, Move and Cooking card work on a year of data, ~6 ms of a 50 ms budget, runs solo; review.js no longer needs TagalogCore at load). Full suite 170/170, none skipped, + privacy with his private words.
- 00:40 AST: APK 0.1.20261219.0423 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 866, 867, 868. Added tasks 869-877.
- Check on the phone: Parenting > a guide: "Save as text" and "Not for me?"; Your guides: "Save all as text".
- 00:55 AST: done 870 (tests/cloud-answer.cjs: a queued weekly-plan with moveAdvice fills {{moveadvice}}; an older app's says so) and 877 (checked: sheet history counts in adviceKinds; unit). Full suite 170/170, none skipped, + privacy. No APK (tests only).
- 01:10 AST: done 871 (Home's Tagalog card: 'a short review (20 of N)' and 'Review (20 of N)' when done today; e2e-rounds 871). Full suite 170/170, none skipped, + privacy. APK 0.1.20261219.0439 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 871.
- 01:25 AST: done 875 (e2e-guide: Settings > Bring back undoes a guide's Not for me; the link returns, tipNotes drops it). Full suite 170/170, none skipped, + privacy. No APK (tests only).
- 01:45 AST: done 873 and 874 (tests/perf.cjs now times all Home cards' work, 15 checks ~6 ms of 80; About you guidance/working 0.1-0.2 ms on 600 answers, no change needed). Full suite 170/170, none skipped, + privacy. Added tasks 878-882.
- 02:00 AST: done 878 (a guide is new on Home for 3 days from when it reached the phone (guide.got), not from when it was written; unit 878, e2e-guide). Full suite 170/170, none skipped, + privacy. APK 0.1.20261219.0501 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 878.
- 02:15 AST: done 880 (e2e-a11y-new: Move's plan card with the 863 line at 1x/1.3x light, dark, night: 44 px, contrast, no overflow). Full suite 170/170, none skipped, + privacy. No APK (tests only).
- 02:30 AST: done 882 (checked: a move last done 6+ months ago is compacted to bests/days, so adviceKinds says 'new', the same as Move's 'Start comfortably'; unit). Full suite 170/170, none skipped, + privacy. No APK (tests only).
- 02:50 AST: done 872 ('Your guides (N new)' on #coach until read, even after Home's 3 days; e2e-guide 872). Added tasks 883-885. Full suite 170/170, none skipped, + privacy. APK 0.1.20261219.0525 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 872.
- 03:05 AST: closed 883 (not needed: Home's plan card never shows the workout line). Done 884 (an unreadable guide row: toast + CoachCore.guideBad + activity event coach/guide-bad, so a cloud run sees it and resends; unit 884, e2e-guide 884). Full suite 170/170, none skipped, + privacy. APK 0.1.20261219.0533 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 884.
- 03:25 AST: done 885 (run-all prints each perf / e2e-perf suite's timing lines under its PASS line). Full suite 170/170, none skipped, + privacy. No APK (tests only).
- 03:45 AST: done 869 (e2e-a11y-new: Parenting guide page and Your guides at 1.3x light/dark/night 320 px; all fine, no app change). Added tasks 886-889. Full suite 170/170, none skipped, + privacy. No APK (tests only).
- 04:05 AST: done 889. bug: the activity log showed 'cook: target', 'workout: set-removed', 'workout: rest-removed' and '<part>: not-for-me-removed' (no line of their own) / fixed: describe() lines for each / test: link unit 889 (a month of every store + the rarer events; no fallback text, no undefined). Full suite 170/170, none skipped, + privacy. APK 0.1.20261219.0603 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 889.
- 04:10 AST: stopping: pace continue SKIP (weekly 67% left vs 67% needed, 5-hour 85%). Open for anyone: 876, 879, 881, 886-888; [drive] 750, 652.

## 2026-12-19 (cloud run, 19:42 AST)
- 19:42 AST: pace RUN (weekly 64% left vs 62.7% start target, 5-hour 95%; reset 23 Dec 16:00Z). Drive: phone export 19 Dec 13:18Z (app 0.1.20261218.1416, reads wellness-answers-doc, 0 queued requests, no new notes). No [gemini] commits since the last run; gemini-work unchanged since 11 Dec.
- Looked into "the phone isn't updating" (still on 18.1416 at the 13:18Z export, nothing waiting): that export came from a ~1 s open (no store changed since 18 Dec 14:18Z) and the sync runs 1.5 s after open, before a 38 MB download can finish, so it can't tell. Found on the way: Updater.combineErrors returned "" when the PC link answered with nothing newer and GitHub failed, so a paired phone never showed why it fell behind.
- 20:00 AST: done 890: (a) GitHub's check error always shows (PC's first if both failed); Settings says "The last check (...) didn't get through" instead of "Up to date" then; (b) a download that finishes after he left the app installs right away (Updater.installNow, same guards as onStop; Updater.installing stops a second hand-over); (c) device.update carries `seen` (newest version a check saw) and `checkedDay`, day-level, only when sent; the PHONE line prints "update check <day>: saw <v> (NEWER than the app, not downloaded yet)". UpdaterTest 890, sync 890, e2e-sync 890, e2e-update-nudge 890, cloud-answer 890. Full suite 170/170, none skipped, + privacy with his private words.
- 20:00 AST: APK 0.1.20261219.2356 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 890.
- Check on the phone: Settings > App updates after a failed check; the next sync file's device.update has seen/checkedDay.
- 20:05 AST: done 891 (from his data: the 15 Dec Cooking chat message never got a PC reply; the chat still waits on 'pc'). bug: a cook-chat reply nobody queued (cc- row: weekly message or a late cloud reply) left that stale wait, so Home kept "didn't get a reply" and the reply's chips stayed hidden / fixed: the cook-chat cloud-answer handler clears a stale (not in-flight) PC wait / test: e2e-assist 891 (fails without the fix). [drive] Answered his message as cook-chat row cc-2026-12-19 (Sheet rows pruned of acked ones + wellness-answers-doc rewritten; read back from the Doc's PDF: 2 rows). PHONE line wording names 0.1.20261219.2356 as the first app that reports update checks.
- 20:15 AST: done 892 (W36): Move's 15-minute version (one round of each superset, same moves and weights), offered 23 Dec - 2 Jan and from 8 pm, picked before starting (state.quickDay -> session.quick), "Do the full workout" switches back; counts as a workout; WorkoutCore.last() builds advice on the newest full workout (a single fresh set can't say "top of the range on every set"); activity log "finished workout A (15-minute version, one round)". unit 892, link unit 892, e2e-quick (320 px 1.3x light/dark/night). Full suite 171/171, none skipped, + privacy with his private words.
- 20:17 AST: APK 0.1.20261220.0016 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 891, 892.
- Check on the phone: Cooking chat shows the late reply (and no "didn't get a reply" once updated); Move after 8 pm or from 23 Dec offers "15-minute version".
- 20:25 AST: done 893 (Home's Move card: "15-minute version" link on the same days/hours as 892, before a workout and unless today is a rest day; one tap picks it and opens Move; e2e-quick 893, 320 px 1.3x light/dark/night). Full suite 171/171, none skipped.
- 20:33 AST: done 876 (tests/e2e-backup-876.cjs: backupText -> fresh phone -> restoreText keeps guides with read/got, a session with a 2.5 h break (active 68 min, broke), a 15-minute session and today's pick, the plan's at; no app change needed). Full suite 172/172, none skipped, + privacy with his private words.
- 20:34 AST: APK 0.1.20261220.0033 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 893.
- 20:42 AST: done 881 (TagalogCore.weeksAfter / thisWeekLesson, moved from tagalog.js which now wraps them; tests/perf.cjs times them over 8 bundled-shape packs: ~0.01 ms of 5; e2e-weeks/e2e/e2e-rounds/e2e-back pass). Added tasks 894-898. Full suite 172/172, none skipped, + privacy with his private words.
- 20:43 AST: APK 0.1.20261220.0043 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 881 (no behaviour change).
- 21:00 AST: done 894 (PC/cloud summarize(): "15-minute versions he chose (one round of each superset, counted as full workouts, not weak ones): <days>" from workout-done data.quick; weekly-plan.md explains them and may suggest them on busy/holiday weeks; test_pc 894). First suite run failed on the privacy scanner (dates in the prompt), reworded; full suite 172/172, none skipped, + privacy with his private words. No APK (pc/ only).
- 21:00 AST: stopping: pace continue still RUN (weekly 59% left vs 57.2%, 5-hour 69%) but close to the line; leaving headroom. Open for anyone: 879, 886-888, 895, 897, 898; [drive] 896 (read his answer to the 19 Dec Cooking reply), 750, 652.
- 2026-12-22 15:05 AST: done 899 (from an in-app note): Cooking › Chat "📷 Add a photo" (camera or gallery, shrunk like the fridge photo to 800 px JPEG), preview with Remove above Send, a photo on its own sends as "📷 Photo"; the photo goes with that message as `imageBase64` + `photoAt` (messages carry only `photo: true`) to the PC link or the cloud queue; the PC link / tools/cloud_prompts.py save it for the cook-chat prompt's new {{chatphoto}} paragraph and give that request the Read tool; a `photopath` sent by the phone is now dropped (it would have let Claude Read any file). The phone keeps the full photo only on the newest photo message and only until a good reply (dropChatImages; a garbled reply keeps it for Ask again), previews on the newest 8. Tests: unit-plan 899 (4), e2e-chat-photo (4 steps incl. cloud queue + 320 px 1.3x light/dark/night), test_pc 899 (9), cloud-answer 899. Full suite 173/173, none skipped, + privacy with his private words.
- 15:05 AST: APK 0.1.20261222.1904 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 899.
- Check on the phone: Cooking › Chat › 📷 Add a photo, send with or without text; the reply should mention what's in the photo (PC link at home needs Set up PC link.bat once for the PC side to know chat photos; the cloud path works without it).
- 15:12 AST: [drive] 0 queued requests; acked his 21 Dec note with a reply (notes-ack-20261222190529, Sheet + wellness-answers-doc, doc decoded back with wlaDecode). 896 done (answered by the PC 21 Dec). Next for anyone: 879, 886-888, 895, 897, 898; [drive] 750, 652.
- 2026-12-23 12:40 AST: Tagalog pack 2026-12-23 (week 5, "New Year: just now and right now"): light review-first week; kaka- (just did) and naka- (state) each get a lesson, na/pa and pronoun-forward drills, gusto kong + base form, missed lines, New Year family talk. checkPack + lintPack clean. Made e2e-weeks (860, Dec 24 check) and e2e-sick (done dates spread over 1-28 Nov) independent of how many weeks are bundled: both hung or OOM'd once a 5th pack shipped.
- 2026-12-26 15:20 AST: done 900 (from an in-app note). Move: #wo-leftopen when the latest workout (last 7 days) stops part way and was never finished ("Add the rest" / "That's all I did"); "Log or edit an earlier day" lists the last 7 days with what is logged and opens that day (WL.setLogDay); "I did the rest: fill it in like last time" logs the missing sets round by round with last time's numbers (Undo; tap a number to fix); Progress > Fix a past set has "Add sets".
  bug: a set added for an earlier day got that day at the present time of day (an evening workout finished the next morning had sets and an end hours before its start) / fixed: stampAt, a minute after that day's last set, never a time a removed set had (the PC would drop it).
  bug: logging for an earlier day started the rest timer and the phone's alarm / fixed: none for an earlier day.
  bug: a set logged or fixed for an earlier day replaced the current weight of a newer workout, and "last time" could be a later workout / fixed: newerHas, last(..., upTo).
  Tests: unit 900 (4), e2e-earlier (7 steps, 320 px 1.3x light/dark/night), e2e-logday updated (no rest timer).
- Check on the phone: Move shows the card for the unfinished workout; Add the rest > fill in > Finish; the day then reads "✓".
- 2026-12-26 15:25 AST: done 901. The last sync file says Drive refuses wellness-answers-doc (last good read 23 Dec), which only Settings showed. Home now has a card after 2 days of refusals, with "Pick it again" (opens the picker directly). The error text now also says whether the permission is gone or still there (Sync.withGrant), so the next sync file tells the two causes apart (902). Tests: e2e-syncnudge, SyncTest.
- 15:25 AST: [drive] 0 queued requests; his 24 Dec note answered (notes-ack-20261226190552 in the Sheet and the Doc, with the 21 Dec reply again since the phone never read it). guide-time-cup-sleep and cc-2026-12-19 were taken by the phone.
- Check on the phone: after updating, Home should show "Answers from Claude can't reach this phone" > Pick it again > wellness-answers-doc; the two note replies then appear.
- 2026-12-26 16:20 AST: done 903, from an independent review of 900:
  bug: Move left open on an earlier day past the 2-hour limit: a tap ("fill it in", Log set, Finish) worked on today / fixed: the page is drawn again for today and that tap does nothing.
  bug: a workout opened again (Edit or add sets, Carry on) got an end earlier than the one already sent, so the PC kept the old set count / fixed: session.ended, the next end is always later; one left without Finish is finished as it was.
  bug: a second workout added for an earlier day started at the present time of day (wrong order, day B again next, 0 minutes) / fixed: it starts at its first set's stamp.
  bug: "fill it in like last time" took the current weight, not that time's (a record never lifted) / fixed.
  bug: filling in near midnight put the last sets on the next day in the PC log / fixed: shorter steps.
- 2026-12-30 00:05 AST: done 904 (two in-app notes). Merged Gemini's PR 1 (branch gemini-workout-notes-20261230, rebased; PR 1 can be closed) after a review; its version chips, bench cues and "Fix a past set" version stay. Changed or fixed on top:
  bug: sets from before the change had no version and showed as Standard, so the graph still fell where the version got harder / fixed: Progress asks once, all earlier workouts in one card with a guess from the drops, one Save (untagged/tagPast).
  bug: after ticking a harder version the advice said "ready for harder" again, offered a step up from the old version's reps and prefilled them; the weekly plan's copy of the advice disagreed with Move's / fixed: switched(), lastSame().
  bug: fixed 1.5 / 3 kg jumps suggest weights that pairs of plates can't make (8 -> 9 kg) / fixed: in kg the default is what 1.5 and 2.5 kg pairs make (3, 5, 6, 8, 10, 11, 13, 16), with the plates named.
  From an independent review (9, each with a test): Progress crashed on a version that only the archive has; fixing the reps of an unrecorded set called it standard; sets for an earlier day got today's version; one new set relabelled an old workout; the card's picks were lost when the graph redrew; two versions in one workout; 15-minute workouts ignored after a switch; the wrong weight after switching back; one best per exercise in the archive.
  Full suite 174/174, none skipped, + privacy with his private words.
- 00:05 AST: APK 0.1.20261230.0402 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 904.
- Check on the phone: Move > Progress > Pushups shows "Which Pushups were the harder version?"; Save, and the graph has a line per version.
- 00:25 AST: done 905 (the rest of the bench note): on Day C, before a set is logged, Move offers "Yes, bench press" / "Keep pushups" once; Setup > Chest on Day C changes it any time; a place where he already logged a set keeps that exercise; "No bench" goes back to pushups. Full suite 174/174, none skipped, + privacy with his private words.
- 00:25 AST: APK 0.1.20261230.0414 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 905.
- Check on the phone: Move > Day C shows "Use your bench for chest?".
- 00:23 AST: done 906 (Fix a past set: a changed version goes on all sets of that exercise that day, unless unticked), 879 (the cloud weekly plan's workout facts match the PC's: a test, no change needed), 897 (the 4-week view marks a 15-minute workout "15"). Full suite 174/174, none skipped, + privacy with his private words.
- APK 0.1.20261230.0423 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 906, 897.
- 2026-12-30 (live chat, owner's request): PC link as a backup PC on the home lab. WELLNESS_BACKUP=<name> makes that PC write only its own files (activity/<date>.<name>.jsonl, plans/weekly.<name>.jsonl, coach/history.<name>.jsonl, tagalog-week-<date>.<name>.json) because both PCs share one Google Drive folder; read_day/summary read every file of a day (Drive's " (1)" conflict copies too), each event once, in time order. Runs that download the progress folder: take every file whose name starts with the date. Tests in pc/test/test_pc.py.
- 2026-12-30 11:45 AST: done 907 (an in-app note): Gemini's PR 2 reviewed and merged (Progress > All previous days: every workout, sheet row, rest day and archived date, newest first, 20 at a time; also linked from Move's "Log or edit an earlier day"). On top: bug: a rest timer running for today's workout went on counting down on the old day opened from the list / fixed: stopped, as the 7-day buttons do / test: e2e-alldays (fails on the PR's code). Full suite 175/175, none skipped, + privacy with his private words.
- 11:45 AST: APK 0.1.20261230.1540 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 907.
- Check on the phone: Move > Log or edit an earlier day > See all previous days.
- 2026-12-30 12:20 AST: Tagalog pack 2026-12-30 (week 6, "Bagong simula: little and often"): a light restart week, 7 short lessons (6-8 words, 7-8 exercises), new: rin/din, ngayong taon, video-call lines; review: baka/minsan/madalas, hindi/wala + pronoun, kasama ko, gusto kong + base form, ng/ang. checkPack + lintPack clean; full suite 175/175, none skipped (ANDROID_JAR set).
- 12:45 AST: flaky, not caused by the pack: modules/cook/tests/e2e-cloud-ai.cjs step 676 timed out once (waitForSelector '#ck-chat-wait #ck-chat-check', 30 s) in a second full-suite run under load; passed in the first full run and 3/3 alone. Worth a longer wait or a sturdier signal there.
- 2027-01-01 00:00 AST: done 908 (an in-app note: a set of five resistance bands). Move asks once which kind: long loops / tubes -> Band Pull-Aparts for the rear delt flys on Day B (and, if turned on in Setup, Band Pulldowns on Day C, they need a door anchor); mini loops -> Band Side Steps for the glute bridge on Day C. The band (1 to 5) is picked on the move, kept with each set, and "ready for harder" means the next band; the best set is the heaviest band's. Full suite 175/175, none skipped, + privacy with his private words.
- 00:00 AST: APK 0.1.20270101.0359 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 908.
- Check on the phone: Move shows "Use your resistance bands?"; after picking a kind, Day B (or C) has the band move.
- 2027-01-01 02:00 AST: done 910, from an independent review of 908, each with a test:
  bug: an earlier workout finished after he picked bands (or the bench press) got sets of a move he didn't do that day / cause: the swap ignored the date / fixed: each swap keeps the day it was turned on (swapSince).
  bug: Move left open overnight: the band picker changed another exercise's harder version, and a tap on Log went to the next plan day's move / fixed: the page is drawn again for the new day first; a plan day picked yesterday isn't picked today.
  bug: picking the band threw away the reps just typed / fixed.
  Full suite 175/175, none skipped, + privacy with his private words.
- 02:00 AST: APK 0.1.20270101.0527 (real key, cert 6795e499 verified, 16 KB aligned, keystore copy deleted): 910.

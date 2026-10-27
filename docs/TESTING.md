# NFL Blitz verification matrix

Thirty-six completed runtime launches are recorded; fresh normal test 37 is underway.
Test 35 reached halftime,
declined the unlock offer, returned to the main menu and exited through Exit Game.
Focused tests 27–33 visibly reached the main menu and Play Now team selection.
Test 33 first reached the Saints stadium presentation, then stopped before
kickoff. Test 34 first reached kickoff setup/HUD, then stopped before a kick
or return could be verified. Test 35 passes that callback and reaches live
offense/defense, tackles, a safety, possession changes, pause/resume and the
second quarter and halftime statistics (NE 18 / GB 0).
Test 36 now completes a match. In test 35, Continue from halftime opened the
Unlock Full Game prompt instead of quarter three. The local runtime defaults
to license mask zero; that is not proof the supplied package is incomplete.
That test applied no entitlement override or licensing-data modification.
After full-version ownership was confirmed, the ignored local configuration was
set to license_mask = 1 at the owner's request. Normal test 36 now passes
halftime and completes all four quarters/postgame; original game files remain unchanged.
Building or registering functions does not establish gameplay compatibility.

## Completed normal-build test 36

Normal executable: 111,109 registrations, no supplemental mappings. Play Now:
Bills at Buccaneers, four two-minute quarters, local owned-copy license_mask = 1.
The controlled player is largely idle; this is not a verified CPU-versus-CPU
configuration. No cheats or gameplay-clock modifications were used.

| Checkpoint | Result |
| --- | --- |
| First quarter | Completed; BUF 9 / TB 0 on the end-of-quarter panel |
| Halftime and Continue | BUF 20 / TB 0 (9/11 versus 0/0); Continue passes without an unlock prompt |
| Third and fourth quarters | Quarter three completed at BUF 31 / TB 0; quarter four completed at 49 / 0 |
| Final score and postgame | GAME STATS: BUF 49 / TB 0; quarter scores 9/11/11/18 versus 0/0/0/0, no overtime. Continue returns to the main menu; Exit Game closes normally without an unlock prompt |

Final statistics show CPU passing 28/35 for 418 yards, six first downs and
680 total yards. Controlled TB remains 0/0 passing and -95 total yards. This
confirms match progression, not successful user-controlled passing. The normal
executable hash remains unchanged after the match. Fresh launch 37 uses the
same executable and local settings; another completed match is not yet counted.

Pause > Help and Options > Controls opens successfully. Both offensive and
defensive BLITZ-layout tabs were viewed; no configuration change was made.
A/Space hikes, B/Backspace passes. Exiting the guide and Resume Game worked.
How To Play, Audio Settings and Credits were listed but not entered.

## Active normal-build test 37

Same executable, stable runtime pair, local settings and disabled iteration
options as test 36. Fresh title/Start, main menu, Cardinals/Chargers team
selection, optional-code panel, loading, Chargers stadium, kickoff and live
first-quarter play are verified. Tutorial dismissal was required again after
restart; tutorial-preference persistence is not established.

At 1:50, pause testing reproduced the BLITZ offense diagram without changing
configuration. How To Play opens its cover, contents and selected section
(page 10); Back returns. Audio Settings shows all seven levels at 100 and exits
without changes. Credits render and scroll; Back returns, but the roll was not
watched to its end. Instant Replay opens; playback advances and D-pad camera
selection changes the view. Rewind/fast-forward and rotation inputs were
exercised without enough evidence to establish precise operation. Exit returns
to pause and Resume Game preserves the match; live play then reaches ARI 2 /
SD 0 at 1:41. This is not yet a second completed match.

Some match/replay jersey names and numbers appear incomplete or distorted.
Their accuracy and cause need a reference comparison; no rendering fix is
claimed from this observation.

## Performance and texture checks, tests 38–39

Test 38 used the normal executable and stable runtime pair with
`readback_resolve = "full"`. The player reported severe gameplay slowdown and
corrupted jersey names/numbers. The session exited normally.

Test 39 changes only resolve readback to `none`; the executable, runtime DLLs
and game files are unchanged. The player reports full-speed gameplay, good
controls and working achievement unlocks. The log also records an achievement
unlock. These are player observations, not a measured FPS result or a verified
additional complete match. The tracked configuration now preserves `none` as
the performance baseline.

Remaining visual defects: intermittent main-menu text corruption and severely
distorted jersey names/numbers. Disabling resolve readback does not fix them.
Further comparisons must preserve this baseline and isolate one setting or
code change at a time. No visual-correctness fix is claimed yet.

The player reports that jersey names/numbers become correct in extreme
close-ups but corrupt at the normal gameplay camera distance. This makes mip
layout/sampling a stronger lead than a blanket render-distance or asset-import
change. The following external evidence was reviewed on 2026-10-26:

- [ReXGlue issue 543](https://github.com/rexglue/rexglue-sdk/issues/543)
  reports incorrect distant jersey digits in NFL Head Coach 09: non-base
  stacked-texture mip storage needs the array layer count padded to four.
  It includes a reporter-tested correction, but remains open with no comments.
- [Xenia Canary's array/volume mip-layout fix](https://github.com/xenia-canary/xenia-canary/commit/bc6b7a020295a7af21f5919c1d08e6054dc4fcd1)
  implements that layer padding, along with separate volume-layout corrections.
  The local SDK source at 7c2666d still advances mip offsets by the unpadded
  `layout.array_size` in `src/graphics/pipeline/texture/util.cpp:417`.
- [Madden 10's compatibility update](https://github.com/xenia-canary/game-compatibility/issues/289#issuecomment-5836409028)
  reports fixed jerseys on c9c8e48; the corresponding
  [Madden 11 update](https://github.com/xenia-canary/game-compatibility/issues/294#issuecomment-5836561550)
  reports mostly fixed jerseys with single-digit corruption remaining.
  Both mention fast resolve readback for sideline rendering; neither establishes
  that full resolve readback fixes jersey mip layout.
- [A later packed-tail fix](https://github.com/xenia-canary/xenia-canary/commit/344fca75880f96e6629e98323984f5d2ebd26640)
  corrects base-address selection and 2x1 packed offsets. It is a separate lead
  for small textures, not proof of the intermittent menu-text cause.

Next validation: inspect the affected Blitz texture dimensions, layer count,
selected mip levels and source offsets; compare a narrowly scoped local
layout correction against the unchanged fast baseline. Keep ordinary 2D,
cube and volume cases separate. No SDK/DLL swap, live patch or additional
inputs were applied while the player continued testing. Other projects and
the shared SDK remain untouched.

## Isolated texture-layout comparison, tests 40–41

The working test-39 executable, configuration and stable DLL pair are preserved
under ignored `out/mipmap-sdk/working-backup/`. Test 39 was closed normally for
the approved comparison in quarter four (IND 24 / CHI 24, 1:26); it is not
counted as a second complete match.

A private SDK checkout at 7c2666d with only the recorded input patches was built
first, then rebuilt with `patches/rexglue/0003-texture-mip-layout.patch`.
The shared SDK and other projects were not modified. The initial dependency
build uses 692 steps; applying the texture patch requires only 15 incremental
steps. No game code regeneration or game executable rebuild was required.

The synthetic probe calls each actual runtime DLL's exported layout function.
The original working DLL and rebuilt unpatched DLL both pass 156 baseline
checks; the patched DLL passes 156 corrected-layout checks. Both negative
controls reject the opposite layout. This proves the selected DLL contains the
layout change, not that the game is visually correct.

Test 40 (rebuilt unpatched pair) reaches title, main menu, Steelers/Eagles team
selection, stadium, kickoff/return, tutorials and live first-quarter offense.
At 1:51 and 0/0, jersey digits remain incomplete/wrong from the standard camera,
while the stadium close-up shows readable numbers. It exits normally through
window close for the next comparison. This is not a complete-match test.

Comparison DLL SHA-256 values:

| Variant | Runtime | Renderer |
| --- | --- | --- |
| Rebuilt unpatched, test 40 | F67AF061909A44D739FD6601818DBE28E6F44D56C331226AD8A9F97F8B749A3C | AB12187955526DD3AEB15B3DCB1E6D5A31A45BC2326F61D9C406104A52200B9E |
| Patched, test 41 | 44CEC5D54123742F1EA42193C2EC367BE80E947DF6BA9238C7A9B6E67E389108 | D217B9967C74E5F69715A292A43102FCC29DF80F9D9B55DF63017966133A36FF |

Test 41 starts with the patched pair. The executable hash remains
`A3C836AD075F4DCF1D3A2B243CA2AC92FB19E8162F72C550BE29E8CD874484C0`;
the private config hash remains
`1F317377D8A505A630A5322CEEC111E3AA69DC95489B1D877CC01435E0A106F4`.
Both iteration options remain off and readback remains `none`.
The process module list confirms both DLLs are loaded from the Blitz build
folder, not the shared installation.

Test 41 reaches main menu, team selection, Browns/49ers kickoff and live
first-quarter play. At 1:47 and 0/0, the normal gameplay camera shows readable
49ers names and numbers, including SMITH 11 and linemen 74, 59 and 76, replacing
the incomplete/wrong digits seen before correction. This is a positive initial
visual result, not an identical-team/identical-frame capture or an all-uniform
accuracy claim. Pause opens at 1:24, CLE 2 / SF 0; menu labels render cleanly.
Instant Replay opens at that checkpoint. Browns numbers 82, 73, 12, 79, 40 and
16 are legible in the replay view, and zoom inputs visibly change the distance
without the former digit corruption in the inspected views. Camera-switch
input was exercised without establishing a distinct preset. The attempted
replay-exit input was refused because user input was detected; it was not
retried. The patched game is left open for hands-on verification, without
claiming that this replay-exit attempt reached pause.

Some text was incomplete in an earlier tutorial capture. Intermittent menu/UI
text corruption is not considered fixed; distinguish animation frames from
persistent corruption before assigning a cause. Single-digit jerseys, all teams,
all camera distances, measured FPS and a complete match on the rebuilt pair
still need separate validation. The original complete-game gate remains 1/3.

The project test runner passes 329 checks. Generated-code validation still
reports 352 files and 111,109 registrations; all 368 reviewed manual extents
also pass. These checks do not replace the visual/runtime comparisons above.

## Overall coverage

| Area | Status |
| --- | --- |
| Original package import | Eight files verified; all data-block SHA-1 checks pass |
| Native generation/build | Normal executable 36 compiled/linked in 189.42 seconds: 352 parts, 111,109 registrations, 368 checked manual bodies with exact independent SDK matches; no supplemental mappings. Fresh normal startup, menu, full match and postgame verified once; repeatability pending |
| Runtime initialization | D3D12, function table, SDL input, isolated cache and guest graphics interrupt initialized; launch 11 also initializes the audio endpoint, without audible-audio verification |
| Early runtime stops | Launches 1–16: 833DAF08, 82BABAF0, 82BACFD0, 835F4F18, 83553290, 82BDA350, 82C6F7C8, 83553280, 82EB7F60, 82D642B8, 82D5D1B8, 830CCF80, 830CBE68, 823E0318, 830B7CA8, 836541A8; all now normal-generated. Normal launch 17: 828E8EC8. Focused tests 18–22 pass earlier supplemental repairs, then stop on 833598C0, 830C6FA8, 8346B008, 830CC5C0, 830CCAA8 respectively |
| Intro/title/main menu | Rating screen, animated title/Press Start and main menu visibly observed; Return advanced to the main menu in focused test 27 |
| Team selection and match setup | Reproduced in focused tests 27–35 and normal test 36. Animated 3D players and jersey numbers are visible. Space followed by Return advances the matchup; no pregame code was entered |
| Stadium presentation | First visible in test 33: Saints field markings, entering players, crowd, flames/smoke and animated camera pan. Space was exercised; session exited before kickoff on 830116C0, LR 8302E3E8 |
| Kickoff setup and HUD | Test 34 passes that stop and reaches Packers/Chargers kickoff formation, GB 0 / SD 0, 2:00 clock, player-one indicator and turbo HUD. Exits on 82BAB8A0 before a kick or return is verified |
| Kickoff and live play | Normal test 36 reproduces BUF/TB kickoff/return, live offense/defense, tackles/sacks, CPU passes and possession changes through all four quarters. Input resumed after control availability was confirmed. Successful user-controlled passing remains unverified |
| Scoring | Normal test 36 reproduces safeties and visibly awards a CPU touchdown at 0:17 in quarter two, BUF 17 / TB 0, with presentation/effects and automatic replay. Later score 18 and subsequent kickoff are consistent with an extra point; conversion animation was not captured |
| Quarter transitions | Normal test 36 completes all four quarters, including Continue past halftime and final statistics |
| Complete offline game and postgame | One normal-build Play Now match completed: BUF 49 / TB 0. Final statistics, Continue to main menu and normal Exit Game verified; repeatability 1/3 |
| Pause and controls | Return opens the pause menu at 1:18 in the first quarter; Resume Game/Space returns to play. A/Space confirms and snaps; Y/P dismisses tutorials. Movement/pass inputs exercised; precise responsiveness not yet measured. Declining halftime unlock returns to the main menu; Exit Game then presents another unlock offer, and declining exits the process |
| Other offline modes and submenus | Controls/offense and defense viewed; test 37 adds How To Play navigation, unchanged audio defaults, scrolling credits and partial interactive replay. Other game modes remain untested; see MODE-COVERAGE.md |
| Save, exit, restart and load | Normal Exit Game after test 36 and fresh launch 37 verified; save/load persistence untested |
| Audio, visual accuracy and measured performance | Not yet tested |
| Clean rebuild and portable installation | Not yet tested |
| Online/account/purchase workflows | Excluded from initial testing |
| Android and replacement renderer | Deferred |

Require three consecutive fresh offline launches with completed gameplay before
expanding mode coverage. Record full-match results separately, including settings,
all quarters, final score and postgame transitions. Keep unentered, blocked and
partially tested paths explicit. Other games' results do not count.

Current complete-game gate: 1/3 (normal test 36 only). Launches 1–24 exited naturally before a game screen
could be captured. Focused test 25 visibly reached the animated title and Press
Start; Return was injected, then the process exited on `82417480`. Test 26 also
rendered the rating screen and title, then exited on `82BAFBA8` after Return.
Test 27 then passed those stops, reached the main menu and entered Play Now team
selection. Team confirmation was exercised, but the next step stopped on
`82F58878`. Test 28 passed that stop and reached the pregame code screen, then
exited naturally on `82A247C8`, LR `82362D14`, before on-field play. The last
attempted input's delivery is unknown; it was not blindly retried. No complete
gameplay coverage is counted. The rating
animation was captured mid-transition; visual fidelity and performance are not
validated. Online sign-in, purchases and other games were not touched.

Test 29 passed `82A247C8`, reached the visible loading-tips screen for
Packers/Giants, then exited on `82A247A0`, LR `826AF968`. Test 30 restored all
eight independently constructor-proven adjustors from that object's five
adjacent tables. It reproduced the menu and 49ers/Packers team selection,
advanced through the optional code panel without a code, then exited during
loading on `829D7510`, LR `829B9158`. No game was forcibly closed; no on-field
gameplay or complete match is counted.

The consolidated normal evidence report verifies 165 curated tables, 33 individual pointer
proofs, six dynamic forwarding proofs and one constructed callback proof, with
zero missing reviewed entries and zero unresolved ledger entries in that inventory.
This is not global callback coverage. A separately verified 38-slot menu interface
adds a 166th table with fifteen original adjustors pending normal generation,
currently covered by the checked small-emitter selection. Five additional
match-object tables bring report 020 to 171 tables, 23 missing reviewed small
originals and zero unresolved entries. Report 021 adds three further tables,
bringing the curated inventory to 174 tables and 32 missing small originals,
all explicitly covered by the checked small selection. Constructor-proven SDK
entry definitions are separate identity proofs, not claims of complete callback
coverage. All 383 checks pass:
328 runner tests, 43 generated-code checks and twelve synthetic native-emitter
checks. All 223 normal manual extents pass the independent control-flow guard.

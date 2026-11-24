# Mode and menu coverage

An opened page is not proof that every action on it works. Visible but unentered
items remain untested. Complete-game results and binary evidence are in
[TESTING.md](TESTING.md) and the [bring-up record](development/bringup.md).

## Observed and exercised

| Path | Coverage |
| --- | --- |
| Title > Start > Main menu | Reproduced; including normal build 36 |
| Main menu > Play Now > Team Select | Team/side confirmation and Ready transition exercised |
| Play Now > Pregame code panel | Advanced without entering a code |
| Play Now > Loading > Stadium presentation | Rendered; presentation advance exercised |
| Match > Kickoff > Live offense/defense | All four quarters completed in normal test 36; not controlled-passing proof |
| Match > Halftime Stats > Continue | Normal test 36 passes into quarter three without the earlier trial prompt |
| Match > Pause > Resume Game | Opened and resumed successfully |
| Pause > Help and Options | Opened; four items listed |
| Help and Options > Controls > Offense | BLITZ layout displayed; no configuration change |
| Controls > Defense | RB/keyboard 3 changes the displayed tab; exit/back works |
| Help and Options > How To Play | Test 37: cover, contents, section selection/page 10 and exit verified; not every page inspected |
| Help and Options > Audio Settings | Test 37: all seven levels display 100; exited without changing values. Audible output unverified |
| Help and Options > Credits | Test 37: original text renders and scrolls; Back returns. Full credits completion untested |
| Pause > Instant Replay | Test 37: viewer opens, playback advances and D-pad camera selection changes the view; exit and match resume work. Trigger scrubbing/free rotation not established |
| Touchdown > Automatic replay | Rendered; this does not verify the interactive replay menu |
| Full match > Game Stats > Continue | Test 36: BUF 49 / TB 0, all four quarter scores displayed; Continue returns to main menu |
| Main menu > Exit Game | Test 36: normal exit with no unlock prompt; fresh launch 37 succeeds. Test 35 required declining its trial offer |
| Trial > Unlock Full Game offer > Not Right Now | Both halftime and exit-time offers declined in test 35; no purchase/account interaction |

## Visible but not entered or completed

| Item | Remaining work |
| --- | --- |
| Main menu > Blitz Gauntlet | Mode startup, ladder, matches, bosses and persistent progress |
| Main menu > Blitz Battles | Menu observed only; online/account workflows excluded from initial testing |
| Instant Replay > Detailed controls | Precise rewind/fast-forward, free rotation, movement, zoom and hide controls |
| Pause > Leaderboards | Unentered; online workflow excluded |
| Pause > Achievements | Open/read-only display and local unlock/persistence behavior |
| Pause > Quit Game | Selection/confirmation and safe return to main menu |
| How To Play > Remaining pages | Full forward/backward paging and all sections |
| Audio Settings > Changes/persistence | Slider changes, saved levels and audible effects untested |
| Credits > End of roll | Full completion/automatic return untested |
| Complete-game repeatability | One of three fresh complete-match runs passed; further runs pending |
| Save/load persistence | Fresh restart verified, but no persistence claim yet |
| Local co-op / additional controllers | Not tested; no multi-controller compatibility claim |

## Expected areas not yet verified in this build

EA's [original manual](https://eaassets-a.akamaihd.net/eahelp/manuals/nfl-blitz-manuals_Microsoft%20XBOX360.pdf)
also describes Blitz Teams, Battle Boards, Elite League, Blitz Store and Gallery.
Their presence in the manual is not evidence that they work in this build.
Account, matchmaking, online currency and purchase paths are outside the initial
offline verification scope; do not classify them as passing or exercise transactions.

Android support and renderer replacement remain deferred until the Windows
gameplay and offline-mode baseline is verified.

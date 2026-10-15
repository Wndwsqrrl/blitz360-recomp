# NFL Blitz bring-up record

## Initial setup and import

Separate checkout: `F:\blitz360-recomp`, remote
`https://github.com/Wndwsqrrl/blitz360-recomp.git`. The remote was empty.
Exclusions, text attributes and license texts came from `F:\nhl3on3-recomp`,
not the unrelated `F:\nhl` folder. Local commit checks and the owner identity
were carried over from the Madden project. No game files are tracked.

The archive contains one read-only LIVE STFS package for title `58411235`,
display name NFL Blitz. Package size: 1,943,834,624 bytes; SHA-256:
`DB1604CC5CBCFCBAFE7DBA365491221D08360CD9F054660857B6AD4106BD2109`.
All eight files imported successfully, totaling 1,932,329,796 bytes. All data
blocks passed SHA-1 verification; each file was SHA-256 fingerprinted.
`default.xex`: 26,398,720 bytes; SHA-256:
`B4178FD47670DB5213FBFF0768E2D4DA862FF4C0CCB2692AF34B18C90C62AE5F`.
The smaller download does not imply a proportionally smaller executable.

Import uses a fresh staging directory with safe names, bounds, parent/chain
cycle detection, allocation overlap checks and exact lengths. Package signatures
are not verified; licensing metadata is not changed. Original files are preserved.

Generated-code guard: all 43 synthetic checks pass. Initial SDK setup uses the
installed Windows x64 ReXGlue 0.10.0.3 development build without rebuilding or
modifying the shared SDK. No other project's source, game or saves are modified.

## Offline inspection and first generation pass

The independent inspection helper loaded the image without executing guest code.
Image base `82000000`, size 27,066,368; entry `8232CBE8`; title `58411235`, media
`7F8CF583`, revision 0.0.0.1, PE timestamp 2011-11-28 22:34:41 UTC.
Loaded-image SHA-256:
`BE5BA9E1A00B7A7DFE479A6EB2ADB87A4ABA44EAABBD026FE34EC7F538122627`.
The authoritative PE exception directory contains 70,131 valid PDATA entries.
Wholly unmapped discardable non-executable `.XBLD`/`.reloc` tails are recorded
with zero mapped bytes; neither is read or scanned. Live section overruns remain
errors, with synthetic positive/negative tests for this distinction.

The first analysis failed on 33 unresolved direct branch targets after 236.3
seconds, before C++ generation or a game executable. All 33 original extents were
reviewed together and entered in `config/default-functions.toml`: getters, setters,
three complete atomic retry loops, direct tails to PDATA `82D67048`, one return-only
entry and a complete tagged conditional body through `83687F60`. No fabricated
returns or skipped initialization were substituted. The second analysis took
216.8 seconds and exposed four more identical table-index getters. A title-wide
scan found fourteen total, all with original read-only references and incoming
direct branches. The other six were added together, including two not yet
reported as failures. There are now 39 reviewed entries; a third analysis is running.

The third pass completed generation in 222.4 seconds, producing 109,876 actual
registrations. The guard then rejected one unresolved conditional branch in
the incorrectly isolated interior `8347AA68`. Read-only slot `8221E0B0` proves
the real entry is `8347AA20`, between actual registered `834837C8/8347AA90`.
The complete original 108-byte search/count body retains its backward fallback
and all paths through final blr `8347AA88`; it is bounded explicitly rather than
removing the generated fatal check. There are now 40 reviewed default entries.

All 121 missing startup callbacks were reviewed together: 118 exact six-word
tails to actual registered `8353F910` and three exact nine-word halfword-copy
initializers. The original startup loop, table slots, mapped data addresses,
preceding terminals, complete non-PDATA extents and absence of registered
interiors were checked. This is registration evidence, not execution coverage.

Independent post-import rereading verifies all eight destination SHA-256 values.
Every build now checks all file lengths and the exact XEX fingerprint against
`config/game-revision.json`. Six synthetic revision-guard tests also pass,
bringing the tool checks to 26 runner tests plus 43 generated-code checks.

The first normal build's fourth generation pass completed in 325.7 seconds
(235 written, 476 unchanged). Generated-code validation now passes 352 parts
and 109,997 actual registrations, with zero missing startup-table entries.
The real `8347AA20` body is registered and the erroneous interior `8347AA68`
is no longer registered separately. Its emitted loop, fallback and backward
conditional exit were reviewed. Compilation is in progress; no game has booted.

The proven batch reviewer and evidence tests were reused without importing
another game's addresses or inventory. Explicit pointer-only mode permits an
empty constructed-table list without inventing table evidence; two added tests
keep implicit, malformed or mixed mode claims rejected. All 183 evidence tests
pass, making 209 runner tests plus 43 generated-code checks (252 total).
The first read-only review proposes 38 original helpers from 883 candidates:
16 return-only, six zero returns, three field getters, two float getters, five
dynamic object-vtable tails, four constant returns and two byte getters. All
original words, reference slots, neighbors and following boundaries were
reviewed. These proposals have not yet been added to the build.

All generated and host sources compiled. The initial normal build stopped at
linking after 676.86 seconds because the installed runtime lacks the imported
`XUsbcamGetState` and `XUsbcamSetConfig` exports. Export-table inspection confirmed
their absence. The established disconnected-camera compatibility implementations
were added to the host target, without changing shared SDK files or game logic.
This does not implement camera hardware support. The incremental link is pending.

The incremental build linked successfully in 10.81 seconds. Both comparison
DLL hashes matched: runtime
`7458867D8A4DED76CFA3D60B9DC99FC591DB031AC15215AF072E39A63805C7F4`, GPU
`ED5B496C67F4AA70C30B8075DB23F8782CF6986D63D6BEE0EF64D067A3049883`.
The 126,095,360-byte executable SHA-256 is
`A981D25FA23364FEA1BBA8BC33A1E901EC76D392CC8280801805C70689E480FF`.

Launch 1 initialized RTX 2080 SUPER/D3D12, function registration, SDL input,
title shader storage and isolated cache at `Documents/blitz360/cache/title`.
No targetable game window was returned before the process exited naturally on
`833DAF08`, LR `82D0A66C`, CTR `833DAF08`, r3 `BFA6DBE0`, r4 `BF9EEEC0`.
No game input was sent and no intro/menu/gameplay observation is counted.

The original 32-byte argument-receiver/null-guard/virtual-60 tail is referenced
at read-only `82212CC4` between actual `833DC648/833DC718`, with preceding bctr,
no PDATA or registered interiors. A title-wide exact-family scan found no other
unregistered match. Preserve the full conditional return and dynamic tail; the
separate following return-only entry at `833DAF28` is not absorbed.
This repair and all 38 reviewed batch proposals are selected for the next normal
build, with 33 pointer proofs and five dynamic forwarding proofs in the inventory.

That normal rebuild completed in 311.02 seconds, including 257.8 seconds for
generation (43 written, 668 unchanged). The guard passes 352 parts and 110,036
registrations. Evidence report 002 has zero missing entries. Reviewed emitted
bodies preserve the repaired null guard, old-receiver arguments, field loads,
signed constant construction, CTR and indirect dispatch. Both DLL hashes match.
The 126,098,432-byte executable SHA-256 is
`AA7DA1AE27C7C780A54800872941264E1104BD858EBBD333139B3C6E1B165024`.

Launch 2 passed the first stop but exited naturally on `82BABAF0`, LR `8364E0C8`,
CTR `82BABAF0`, r3 `BFA6D5C0`, r4 `BF5BBC50`, before a targetable screen. No game
input or menu coverage is counted. Its original member+4, zero-r5, virtual+12
forwarder is installed directly by registered PDATA constructor
`82BABB08..82BABBC8`. Exact window `82BABB70..82BABBA0` builds it and registered
companion `82BABAC8`, preserves read-only argument `8214CD88` and loads r7 fresh
from member+40 at `82BABB9C` before the slot+36 store. The proof is distinct from
the older r8 installation, with full opcode/dataflow/overlap and negative tests.

The checked local iteration path built this one original helper in 14.69 seconds
without reanalyzing the normal module. Its emitted loads, zero argument, CTR and
dynamic tail were reviewed. Both DLL hashes match. The 126,103,552-byte executable
SHA-256 is `5D697CBF9ECE1D7D4AFDF3430F435BB21B65FE0C8864BBCFCF1A4E4AF1702642`.
Fast launch 3 passed that stop and installed guest graphics interrupt `8231AE08`,
then exited on `82BACFD0`, LR `83558A58`, CTR `82BACFD0`, r3 `BF24B570`,
r4 `BF9EA2C0`. No targetable game screen or input was observed.

The exact virtual+28 tail and two related flag/argument/virtual+24 helpers
`82BACFA8/82BACFE0` have original references in the same read-only pointer lists,
preceding/final bctr, complete non-PDATA extents and no registered interiors.
All three and the constructed helper are now selected for one normal rebuild;
the supplemental selection is empty. These are original helpers, not bypasses.
All 313 tool checks pass: 270 runner tests plus 43 generated-code checks.

The next normal rebuild completed in 271.27 seconds, including 241.9 seconds
generation (8 written, 703 unchanged). It passes 352 parts and 110,040 normal
registrations, with no supplemental callbacks enabled. Evidence report 003
has zero missing entries. The folded member-zero and dynamic-tail bodies were
reviewed. Both DLL hashes match. The 126,099,456-byte normal executable SHA-256
is `7D245610D01E1D972D683FCE11E53C1DD3BB3BCDA8D24881938B1CC96502AFE0`.

Normal launch 4 passed earlier stops and installed the graphics interrupt,
then exited on `835F4F18`, LR `835F3300`, CTR `835F4F18`, r3 `BF9C5EF0`,
r4 `822293AC`, before a targetable game screen. The exact eight-byte r3+376
getter belongs to the independently proven 82-slot profile interface
`[8223D9D0,8223DB18)`. Registered PDATA constructor `835F4F28..835F50EC`
installs its base at object+0 in window `835F4F3C..835F4F50`; the end contains
non-code word `25732025`. All other 81 slots are actual registered entries.
The leaf follows bctr, has no PDATA/interior overlap and ends at actual `835F4F20`.

The checked getter emitter preserves only the original 64-bit r3 addition and
return. Three positive/negative tests cover changed register, offset, terminal,
missing boundary and altered report metadata. All 316 tool checks pass: 273
runner tests and 43 generated-code checks. Fast build completed in 14.33 seconds,
with 110,040 normal entries plus one checked original getter. Both DLLs match.
The 126,105,088-byte executable SHA-256 is
`FE2BD6019E89ED93727F15B4E356E112D0BA94DE164E260510C97EBBBBE58751`.

Fast launch 5 passed that stop and exited on `83553290`, LR `83559BA4`,
CTR `83553290`, r3 `BF9DAE60`, r4 `BF9EA4C0`, before a targetable game screen.
Its original 16-byte r12/r11 virtual+4 tail has preceding bctr, no PDATA or
registered interiors and actual following `835532A0`. The same address is built
as a callback argument in registered code `83559CA0..83559CB4` and passed to
registered installer `83559B38`. Both it and the tested profile getter are now
selected for normal generation; the supplemental selection is empty.

The consolidated normal build completed in 314.71 seconds, including 260.6
seconds generation (6 written, 705 unchanged). It passes 352 source parts and
110,042 actual registrations. Evidence report 004 verifies one 82-slot table,
33 individual pointers, five dynamic forwarders and one constructed callback,
with zero missing entries in that reviewed inventory. This is not a claim of
complete game callback coverage. The fast guard passes with an empty selection
and `BLITZ360_FAST_CALLBACKS=OFF`; all 316 tool checks pass. Reviewed emitted
normal bodies retain original r3+376 arithmetic and the r12/r11/virtual+4 tail.

Both comparison DLL hashes matched again. The 126,099,968-byte normal executable
SHA-256 is `C3AD721002A1C82441793034212668982A18FD15498E8D9AB1CF545505E42BC4`.
Normal launch 6 passed previous stops and installed the guest graphics interrupt,
then exited naturally on `82BDA350`, LR `82BB27EC`, CTR `82BDA350`, r3 `BF9EBD10`,
r4 `8215C6B0`, before a targetable game screen was returned. This is the current
startup blocker. It has not yet been restored or runtime-tested.

## Baseline handoff

The normal build contains all accepted repairs; the local supplemental selection
is empty. Six startup attempts and their exact binary baselines are recorded,
including two checked fast repairs that passed their prior stops. No game input,
intro/title/main-menu, gameplay, audible audio or save/load coverage is claimed.
No executable or original game asset is distributed. Release preparation,
Android support and renderer replacement remain deferred until gameplay testing.

Startup routine PDATA `8232D1A0..8232D280` contains the original loop at
`8232D220..8232D260`, calling nonzero/non-FFFFFFFF table entries from
`[83870010,83872CF0)`. This identifies real initializer entries for a later grouped
registration review; the table was derived from this image, not copied addresses.

Current tool results: eight synthetic importer tests, twelve callback-audit tests
and 43 generated-code checks pass. These do not establish runtime compatibility.

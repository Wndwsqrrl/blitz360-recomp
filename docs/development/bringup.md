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

## Runtime-service batch review

Launch 6's stop belongs to a second independently proven interface. Registered
PDATA constructor `82C2D038` installs `[82164798,8216488C)` at object+0 in exact
window `82C2D044..82C2D05C`. Its 61 slots terminate at an original zero word.
All 30 missing entries were reviewed together: 28 exact tagged virtual tails
through +48/+52, one original member+40 getter, and one original eight-word
global tagged +52 tail. The table, source fingerprints, instruction families,
preceding terminals, complete non-PDATA extents, registered dispatch slots and
absence of registered interiors pass independent validation in report 005.
No game behavior was replaced or startup skipped.

The evidence checker admits only the reviewed +52 variants alongside its existing
tagged forms. Two positive/negative tests retain register, slot and unlinked-tail
checks. All 318 tool checks pass (275 runner tests plus 43 generated-code checks).
All 30 originals are selected together for normal generation, not the supplemental
iteration path.

The normal rebuild completed in 310.82 seconds, including 241.7 seconds of
generation (34 written, 677 unchanged). All 30 new callbacks are registered;
the guard passes 352 parts and 110,072 registrations. Evidence report 006 has
zero missing reviewed entries. Emitted samples preserve both virtual offsets,
the tag constants, global load, member getter and runtime indirect-call checks.
Both DLL hashes match. The 126,107,648-byte executable SHA-256 is
`D5ABDA374E1DEDDCBD022B61B50FA9B2D4A30A215BD05FEBA6F62F283886F84E`.

Normal launch 7 passed the prior stop, initialized the guest graphics interrupt,
then exited naturally on `82C6F7C8`, LR `82C6F5F4`, CTR `82C6F7C8`, r3
`BF9974F4`, r4 `776F7369`. No targetable game screen or input was observed.
The complete original 24-byte helper constructs the tag, compares r4, returns
on mismatch, otherwise adjusts r3 by -12 and tails to registered `82C6DD00`.
Its read-only pointer at `8216F0E8` is installed at object+12 by registered
PDATA `82C6F650` in `82C6F65C..82C6F680`. Boundaries, no PDATA/interior overlap
and following actual `82C6F7E0` were checked. A title-wide exact-family scan
found no second unregistered match. No conditional path is truncated.

Second read-only batch report 002 found one newly eligible original virtual+208
tail, `82367FF8`, at pointer `8200EB5C` between actual `82367FE8/8244F4A0`,
ending at actual `82368008`. Its exact four words, preceding terminal, non-PDATA
extent and combined inventory pass report 007. Both repairs are selected for
the next normal rebuild; supplemental callbacks remain off.

## Broad constructed-table review

The preceding normal rebuild completed in 418.24 seconds, including 362.0
seconds generation (7 written, 704 unchanged). It passes 352 source parts and
110,074 registrations; report 008 has no missing reviewed entries. The emitted
tag guard preserves the original signed comparison, mismatch return, -12
adjustment and tail to `82C6DD00`. Both DLL hashes match. The 126,107,648-byte
executable SHA-256 is
`54763C5874AF6E217F7AF3CB2DEC03345800C2B05F5EC85DB701B9F41BD98C80`.

Normal launch 8 passed that stop, then exited naturally on `83553280`, LR
`83559ABC`, CTR `83553280`, r3 `BF9EAC10`, r4 `000002F7`, before a targetable
game screen. Its exact four-word r12/r11 virtual+0 tail precedes actual
`83553290`, follows bctr and has no PDATA or registered interiors. Registered
PDATA `83559D50` constructs it as r4 at `83559D90..83559DA0` and passes it to
registered installer `83559A68`. No live vtable destination is inferred.

A broader read-only constructor search identified 8,318 possible table bases.
Each proposal was independently passed through the existing fingerprint,
registered-PDATA owner, constant dataflow, read-only table, adjacent constructed
table/non-code boundary, exact body and overlap checks. Unknown instruction
families, clobbered object bases and unregistered direct destinations were rejected.
Repeated references to the same callback set were removed. The selected combined
inventory has 136 additional tables proving 522 distinct original missing helpers.
No proposal edits the original game or becomes a trusted registration neighbor.

Accepted families: 427 receiver adjustors, 60 argument adjustors, 17 member-load
tails, two member-zero virtual tails, one carry/argument/member virtual tail,
one tag/argument virtual tail, two direct tails, five constant-pointer getters,
one global direct tail, one field getter, one global virtual tail, one embedded
member virtual tail, one array iterator, one count/link exchange and one complete
conditional sentinel prefix ending at an independent registered continuation.
These are original instructions, not fabricated stubs. Exact proof windows and
leaf addresses are retained in `config/table-evidence.json`; source extents are
in `config/constructed-functions.toml`. Evidence report 009 validates all 138
tables together. The 522 helpers and launch 8 repair are rebuilding normally;
supplemental callbacks remain off. No runtime coverage is claimed for this batch.

## Allocation and code-constructed forwarding batch

The large normal rebuild completed in 488.31 seconds, including 267.7 seconds
generation (437 written, 274 unchanged). It passes 352 source parts and 110,597
registrations. Report 010 verifies zero missing callbacks in all 138 curated
tables, 33 pointer proofs, six dynamic proofs and one constructed proof. The
supplemental guard passes empty selection. Emitted samples retain receiver and
argument adjustment, carry arithmetic, dynamic forwarding and both sentinel
paths. Third read-only batch report 003 has zero new eligible proposals from
405 remaining heuristic candidates; this is not complete callback coverage.

Both DLL hashes match. The 126,138,880-byte executable SHA-256 is
`7515B514A600C7A1DE8C76FFC1BC49F90C20B8306E51EC061D15622A6255FEFF`.
Normal launch 9 passed `83553280`, then exited naturally on `82EB7F60`, LR
`836272E8`, CTR `82EB7F60`, r3 `00027100`, r4 `A9EA01A8`. No targetable game
screen, input or gameplay was observed. All 318 tool checks still pass.

The full exact allocation/free families were reviewed together: nine 48-byte
allocation wrappers and eleven 32-byte free wrappers. Original registered pool
constructors build the callbacks in r9/r10 and pass both to registered
`8362E670`. Example complete window `82EB8C70..82EB8CA8` constructs
`82EB7F60/82EB7F90`. Installer code `8362E700..8362E714` stores nonzero r9/r10
into object+20/+24. Preserve old r3/r4, member loads, zero arguments, r6=1,
dynamic allocator/vtable loads, CTR and tail dispatch. Every exact original
body follows bctr and has no PDATA or actual registration interior.

Eleven additional original four-word r12/r11 virtual+0/+4 tails were also
reviewed. Each address is explicitly constructed by registered original code;
exact owner/window/call locations are retained beside its source extent in
`config/runtime-functions.toml`. Two callbacks are selected by an original
branch before a common installer call; two are passed in r7 rather than r4.
No live destination is inferred. These are manual original-code proofs, not
new table-inventory or supplemental-emitter coverage. All 31 repairs are
selected for the next normal rebuild.

## Complete conditional body and companion adjustors

The allocation/forwarding rebuild completed in 391.47 seconds, including 315.5
seconds generation (35 written, 676 unchanged), and passes 352 source parts
with 110,628 registrations. Report 011 has no missing reviewed entries; emitted
allocation code retains original old arguments, member loads, constants and CTR.
All eight extracted files were independently rehashed and still match their
revision manifest. Both DLL hashes match. The 126,148,096-byte executable SHA-256
is `FF26912737413B7FA7776061692F8DA9A5F9D59995D083FCC126A9F45172DBFC`.

Normal launch 10 passed the allocation stop, then exited naturally on
`82D642B8`, LR `82D63F90`, CTR `82D642B8`, r3 `BB1D9594`, r4 `00000000`,
before a targetable game screen. Read-only slot `82180C08` lies between actual
`82D6C098/82D64208`. The complete original body is 54 words/216 bytes through
final bctr `82D6438C`, ending at actual PDATA `82D64390`. All conditional and
direct branches stay inside the body. Preserve state/member tests, r4 count
accumulation, tag `1337F001` and all four virtual+28 exits, not just the earlier
tails at `82D6431C/82D64358/82D64378`. No PDATA or registered interior overlaps.

The same 29-slot interface `[82180BA0,82180C14)` has eighteen missing exact
eight-byte -4 receiver adjustors. Every tail destination is already registered;
all preceding instructions are unlinked tails and all extents are non-PDATA with
no registered interiors. Registered constructor `82D64390` stores the literal
table base at object+4 in `82D643A0..82D643B4`; the table has an original zero
end boundary. All nineteen originals are selected for one normal rebuild.
The long body is manually reviewed original-code evidence, not a newly admitted
generic leaf or supplemental-emitter family.

The preceding nineteen-helper rebuild completed in 335.03 seconds, including
268.2 seconds generation (41 written, 670 unchanged). It passes 352 source
parts and 110,647 registrations. The emitted long body preserves all four
tails and each original conditional path. Report 012 verifies the eighteen
adjustors in the independently constructed 29-slot state interface alongside
the prior inventory: 139 tables, zero missing reviewed entries. The long
state/count body remains separate manual evidence, not a generic leaf claim.

Both DLL hashes match. The 126,150,144-byte executable SHA-256 is
`14CC10D98E1EA751725F5E75DE738BD0368E43BEA2A3DA678E8273AE10394BD8`.
Normal launch 11 passed the preceding stop and initialized a two-channel,
48 kHz audio endpoint, then exited naturally on `82D5D1B8`, LR `82D5D670`,
CTR `82D5D1B8`, r3 `BB1D21F4`, r4 `00008000`. Audio-endpoint initialization
is not audible-audio verification. No targetable game screen was returned.

The new exact original state/count helper is 22 words/88 bytes, ending at bctr
`82D5D20C`. Its three conditional branches remain inside the complete body.
Preserve counter/member loads, additions, tag `1337F001`, member+140 receiver,
virtual+28 and CTR dispatch. Original read-only references `821808A8`,
`821809C8`, `82180B68` have actual registered neighbors `82D5BF48/82D5D0A8`.
The 29-slot table `[82180840,821808B4)` also proves sixteen exact -4 receiver
tails with actual registered destinations, preceding terminals and no PDATA or
registered interiors. Its base is stored at object+4 by registered `82D5D228`
in `82D5D238..82D5D24C`; original end word is zero. Independent next helper
`82D5D210` is included in this companion batch. All seventeen originals are
selected for the next normal rebuild.

The seventeen-helper rebuild completed in 343.52 seconds, including 278.5
seconds generation (37 written, 674 unchanged), and passes 352 parts/110,664
registrations. Report 013 checks sixteen original adjustors in the second
29-slot pool-state interface; the combined 140-table inventory has zero missing
reviewed entries. The emitted state helper preserves all three branches and
its complete tail. Both DLL hashes match. The 126,151,680-byte executable
SHA-256 is `B04CF4FF6ADBECAE1A92DE80CC8F47C97C4696691E039E8DADDB9A9CE2F2CBA1`.

Normal launch 12 passed `82D5D1B8`, initialized the audio endpoint and briefly
exposed a window handle. Capture failed with no screenshot targets as the process
exited naturally on `830CCF80`, LR `830CE7A8`, CTR `830CCF80`, r3 `A89FD2C0`,
r4 `BB4A547C`. No screen, input, audible audio or gameplay coverage is counted.
The original eight-byte -16 receiver tail goes to actual `830CCE00`; reference
`821F9DF4` has actual neighbors `830CCB78/830CCF78`. Related original -16
argument tail `830CCF88` goes to actual `830CCF18`, with reference `821F9E0C`
between actual `830CCF70/830CCDF8`. Both follow unlinked tails, have no PDATA
or registered interiors, and end as a pair at actual `830CCF90`. Both are
selected for the next normal rebuild.

The adjustment-pair rebuild completed in 360.11 seconds, including 302.6
seconds generation (8 written, 703 unchanged), with 352 parts and 110,666
registrations. Its completion was recovered after the preceding usage window
ended. Both runtime DLL hashes were verified and restaged before testing.
The 126,151,680-byte executable SHA-256 is
`4AF752A737902D4364F1BDBAECF8E008CA88680DF13D14BCF01B1E05ADBB5677`.
Normal launch 13 passed the adjustment pair, initialized audio and loaded one
stored graphics pipeline, then exited naturally on `830CBE68`, LR `830CE858`,
CTR `830CBE68`, r3 `A89FD2A0`, r4 `BB4A5478`, without a capturable game screen.
No rendering, sound, menu or gameplay observation is inferred from cache logs.

## Explicit partial table reviews

The grouped checker can now retain an exact `unreviewed_leaves` ledger for a
constructor-verified table. All table bounds, original slot values, registered
PDATA constructor/dataflow, end boundary and accepted exact leaf checks remain
required. An unresolved entry is never a reviewed callback, registration,
dispatch destination or emitted implementation. Missing, duplicate, invented,
overlapping or stale ledger claims fail validation. Unknown entries remain
visible as a separate count; zero missing reviewed entries is not full coverage.
Six synthetic evidence tests and one supplemental-selection test pass, bringing
the tool total to 325 (282 runner tests plus 43 generated-code checks).
The read-only broader proposal search is in progress; no new proposals are
registered merely because the search finds an address.

The completed search retained 25 constructor-verified tables proving 72 supported
original helpers, while explicitly leaving 54 entries unresolved. Launch 13's
complete -16 receiver/argument forwarding pair `830CBE68/830CBE70` was reviewed
separately. These 74 originals were restored together in normal generation.

The rebuild completed in 510.90 seconds, including 389.6 seconds generation
(142 written, 569 unchanged), and passed 352 parts/110,740 registrations.
Both runtime DLL hashes matched after staging. The 126,156,288-byte executable
SHA-256 is `932553DDDD522F7F510E35D472113CA35228078A2DFADC18EBCEB09E2D0F53EE`.
Launch 14 initialized audio, remained live for about sixteen seconds, then exited
naturally on `823E0318`, LR `830C33D4`, r3 `A9E9FDD0`, r4 `A9E940E8`.
No targetable game screen or input was observed.

## Full original-body review

The 54 unresolved table entries were individually reviewed, alongside four
original direct-tail destinations and launch 14's eight-byte r4-to-r3 tail to
actual `82AA5FF8`. Complete loops, conditional exits, original constants,
memory operations and dynamic dispatch were retained. In particular, the
172-byte record loop `82748728` excludes its zero padding, and the 252-byte
state routine `82D647D8` excludes the next independent return routine.
All 59 source extents and independent entry evidence are recorded in
`config/manual-functions.toml`.

A separate control-flow extent checker verifies every reachable original word,
including conditional-return fallthrough and backward branches. Truncated
extents, unreachable trailing words, unresolved external targets, interior
registrations and overlaps fail. Twelve synthetic tests bring the full tool
suite to 337 checks (294 runner tests plus 43 generated-code checks).
Entry provenance remains a separate original-code review requirement.

Normal generation completed in 496.42 seconds, including 392.2 seconds generation
(78 written, 633 unchanged), and passed 352 parts/110,799 registrations. All 59
manual extents passed. The previously unresolved entries were independently
confirmed actually registered, then explicitly removed from their ledgers.
Evidence report 016 has 165 curated tables, zero missing reviewed callbacks
and zero unresolved ledger entries; it does not claim global coverage.

Both runtime DLL hashes matched after staging. The 126,170,112-byte executable
SHA-256 is `F949A03F25FB5563440FCAC153281F42B1376F2987144BC20A7B4B42910A7FA2`.
Launch 15 initialized audio and exited naturally on `830B7CA8`, LR `830B7640`,
CTR `830B7CA8`, r3 `A9E9C128`, r4 `00000000`, before a capturable game screen.
No rendering, audible audio or gameplay coverage is inferred.

The next selected original routine is the complete 55-word/220-byte packed-record
loop `830B7CA8..830B7D84`, excluding its following zero padding. Preserve its
initial conditional return, packing shifts, indexed stores and backward branch.
Its original read-only pointer `821F8920` has actual registered neighbors
`830B1A70/830B7B60`; the next actual PDATA entry is `830B7D88`.
Six independently referenced original signed-integer return methods are also
selected: `8237DBB0`, `823AF858`, `82494B30`, `82495C98`, `826688F8`, `8353F260`.
These preserve the original constants, not fabricated fallback behavior.

That rebuild completed in 463.49 seconds, including 402.7 seconds generation
(11 written, 700 unchanged). It passed 352 parts/110,806 registrations and all
66 manual extents. Report 017 retains zero missing reviewed and zero unresolved
entries in the curated inventory. Emitted packed-record code preserves its
conditional return, both packing paths, carry effects, stores and backward loop.
Both runtime DLL hashes matched after staging. The 126,171,648-byte executable
SHA-256 is `725DB02FBB48F587F668BF5961E7F572AE66472AB5509DF5744E4429788D85DB`.

Launch 16 passed `830B7CA8`, initialized audio, then exited naturally on
`836541A8`, LR `8365298C`, CTR `836541A8`, r3 `7064E8C0`, r4 `FFFFFFFF`.
The registered original caller `83652938` loads an opcode byte, indexes a callback
array obtained through member+40/member+140 and calls through CTR. This is actual
runtime entry evidence; no static pointer/table proof is invented. The complete
67-word/268-byte decode routine ends with blr at `836542B0`, excludes zero padding
`836542B4`, and precedes actual PDATA `836542B8`. Its byte-decoding backward loop,
stack/count updates and halfword stores remain intact in the next selected repair.
No capturable screen, game input, audible sound or gameplay was observed.

Normal generation of the decoder completed in 425.3 seconds (five outputs
written, 706 unchanged). All 67 manual extents and 352 parts/110,807 registrations
passed; report 018 retained zero missing reviewed and unresolved entries.
The initial link encountered an executable file lock during an overlapping hash
check; after that check completed, the cached retry linked in 16.15 seconds
without repeating analysis. Subsequent staging occurs only after linking exits.
Both runtime DLL hashes matched. The 126,172,672-byte normal executable SHA-256
is `1EF6E53E43C82C4EA03FC22D1DB4EF4E06CD292E1AE960F52C2BB76F73F9520A`.

Normal launch 17 passed the decoder, then exited on `828E8EC8`, LR `8282CC98`.
Its four original instructions load the receiver's -4 offset, subtract it,
adjust by -16 and tail to actual `828E95E0`. Read-only references `820A6CF8`
and `820A7438` each have two immediate actual registered neighbors. Preceding
unlinked tail and following actual `828E8ED8` establish the complete 16-byte body.
A briefly returned window handle could not be captured before the process exited.

## Focused SDK-emitter iteration

A repository-local CLI links the existing compatible SDK codegen library without
modifying or rebuilding that SDK. Its normalized emitted bodies exactly matched
all 67 normal-generated manual extents, including loops, conditional exits and
external tails. A packed-record emission took 0.23 seconds. The opt-in wrapper
retains fingerprints, independent pointer or recorded runtime entry evidence,
complete original control flow, actual normal external targets and boundaries.
It cannot replace a normal mapping or use proposals as reference neighbors.
Source and negative tests are in `config/focused-callbacks.cjs` and
`config/test-focused-callbacks.cjs`; limitations are in `config/focused-callbacks.md`.

Focused test 18 built in 17.45 seconds: 110,807 normal mappings plus the one
checked original receiver helper. Both runtime DLL hashes matched. Executable:
126,178,304 bytes, SHA-256
`D6E8C20514C0E90CE92CC638EE5FF37FFED214CAF4BCF6C59115E0142879D061`.
It passed that stop, then exited on `833598C0`, LR `83358AE8`.

The complete 52-byte original stream helper aligns the cursor to four bytes,
advances it, reads the original indexed/member arguments and tails to actual
`83350390`. It starts at the prior PDATA end, follows an unlinked branch and
excludes zero padding before actual `833598F8`. Its fingerprinted runtime log
proves the entry; actual PDATA caller `83358990` contains bctrl at `83358AE4`.
No invented static pointer reference is recorded.

Focused test 19 built in 14.73 seconds with both originals. Both DLL hashes
matched. Executable: 126,178,304 bytes, SHA-256
`F04B7AF73B0F531CCE20C6E615351710BAA43FBEDD33028B2BB6FC5A0F06F68A`.
It passed the stream helper, then exited on `830C6FA8`, LR `82FB6BA0`.
The original three-word member+12/member+36 getter has read-only reference
`821F9B54` between actual `830C6F98/830C6FB8`; its following original padding
and next actual entry establish its complete 12-byte extent. A full exact-family
scan found no second missing entry meeting all independent reference checks.

Focused test 20 built in 16.62 seconds with three originals. Both DLL hashes
matched. Executable: 126,178,304 bytes, SHA-256
`AFC33390CFAE855EE375DBCE349034A70415CF636A3697D8767F7ACEE7C01DCB`.
It passed the getter, then exited on `8346B008`, LR `83629760`.
Its complete 28-byte allocator forwarding helper preserves the r5 receiver,
zero r5 argument, vtable+12 and dynamic CTR tail, excluding zero padding before
actual `8346B028`. Original registered constructor `8346CD10` also constructs
the address in r6 at `8346CD54` and passes it to actual installer `8362BED8`.

The recorded LR comes from original BL `8362975C` to actual `83626BC8`, which
tails to actual `8362B8F8`; the latter has the original indirect bctr at
`8362B924`. These unlinked tails preserve LR. Runtime entry proof now also
admits an original relative BL to an actual normal registered destination at
LR minus 4, without claiming that direct BL itself targeted the fatal address.
New negative tests reject missing, unlinked or absolute destinations.
The linked-call tests also caught an overly strict displacement calculation;
masking the LK flag restores the correct aligned target in both the extent
checker and focused emitter. No wrong target had been accepted or emitted.
All 354 tool checks pass (311 runner tests plus 43 generated-code checks).

Tests 17–20 all exited naturally. No capturable game screen, game input,
audible audio, menus, saves or gameplay is counted. Focused repairs still
require consolidated normal generation and normal-build runtime testing.

Focused test 21 built in 15.10 seconds with four originals. Both DLL hashes
matched. Executable: 126,178,816 bytes, SHA-256
`7A9A70ED2F26FB2C06DAB391FA4293BDB2BAAE5BB1BDC1733DEC48158C3C0AFA`.
It passed the allocator helper, then exited on `830CC5C0`, LR `830CEA70`.
Original receiver/argument -16 tails `830CC5C0/830CC5C8` have separate read-only
references `821F9C84/821F9C9C`, each between two actual normal registered
neighbors, and actual destinations `830CC440/830CC558`. Their adjacent complete
eight-byte extents end as a pair at actual `830CC5D0`.

Adjacent selected boundaries now require the following entry's own independent
reference/runtime proof before either body is accepted. Such selected entries
cannot become reference neighbors or external destinations. Two new negative
and positive tests bring the tool total to 356 (313 runner plus 43 generated).
Focused test 22 built in 15.77 seconds with six originals. Both DLL hashes matched.
Executable: 126,178,816 bytes, SHA-256
`BC5C6A0364B001DE44E98899460462E1ACA6D4C8CD85D8318A6DC7327CEB41A0`.
It passed the pair, then exited on `830CCAA8`, LR `830CEB90`, without a capturable
screen. No game input, menu, audible sound or gameplay coverage is counted.

A read-only full-extent proposal pass identified 144 missing original bodies
with separate read-only references, two immediate actual normal neighbors,
preceding terminals, complete non-PDATA control flow and actual following
boundaries/destinations. No first-return truncation or speculative neighbor is
used. All 144 emitted successfully with exact instruction coverage and no
placeholders. Original instruction listings and emitted vector, carry, trap,
conditional-return and loop paths were inspected. Three overlap the six already
selected originals, leaving 147 distinct combined bodies/899 instructions.
The combined evidence/control-flow check passes without overlapping extents.
This batch includes test 22's stop and is selected for focused testing; it is
not yet normal-generated or claimed as runtime-covered.

The 147-body focused build completed in 86.90 seconds. Both runtime DLL hashes
matched. Executable: 126,202,368 bytes, SHA-256
`AFBEA27E2C84ED638241826A81EFC6A859EBDA7E8660AB87A18D3786AB6B744C`.
Test 23 passed `830CCAA8`, then exited on adjacent companion `830CC828`, LR
`830CEB00`. A transient window handle again could not be captured before exit.
Nine remaining exact receiver/argument -16 companions were independently
read-only referenced and jointly validated, bringing the review to 156 bodies.

All 156 original extents were folded into normal generation; the focused
selection was cleared. Their source SHA-256/reference/runtime evidence is
retained in `config/focused-reviewed.json`. The normal rebuild completed in
566.26 seconds, including 354.5 seconds generation (235 written, 476 unchanged).
It passes 352 parts/110,964 actual registrations, all 223 manual extents and
report 019's curated inventory with zero missing reviewed/unresolved entries.
Both runtime DLL hashes matched. The 126,200,832-byte normal executable SHA-256
is `C7EA7F066C8E571247F50314BFA702157F5FF64BECEB6D4F0A8FB7A5D0A5FA85`.

Normal test 24 passed the forwarding batch, then exited on `82981908`, LR
`833BB1E4`. The complete original 16-byte helper moves r4/r5/r6 to r3/r4/r5,
then tails to actual `82CB9C90`, ending at actual PDATA `82981918` after a
preceding unlinked tail. Its entry is proved by the fingerprinted runtime
failure and actual PDATA caller `833BB128`'s bctrl at `833BB1E0`. A read-only
reference exists at `820F415C`, but its following word is text, so no two-neighbor
static proof is invented. It is selected for the next focused test.

The focused CLI now emits bounded batches without repeated process/image setup.
A 156-body emission took 0.26 seconds and matched all 147 preceding bodies.
After the normal rebuild, all 223 manual bodies were independently re-emitted
and matched normal output exactly. An experimental private instruction-builder
preflight was withdrawn after inconsistent synthetic results, before any game
test used it. The public emitter path instead rejects the SDK's undecoded
`.long`/`.word` markers and unimplemented output. Its twelve synthetic native
checks passed three consecutive runs. All 371 checks pass: 316 runner tests,
43 generated-code checks and twelve native-emitter checks. These do not
establish menu or gameplay compatibility. All 24 game launches exited naturally
without a capturable game screen; gameplay gate remains 0/3.

## Visible title, main menu and team selection

Focused build 25 completed in 16.25 seconds with the original argument forwarder.
Both runtime DLL hashes matched. Executable: 126,205,952 bytes, SHA-256
`2F124754E534A94AD39E8211D7D491DFCCEB8E0D3407F0BDFD9AB51E9DD23143`.
This test produced the first capturable animated title and Press Start prompt.
Return was injected; the transition then exited on `82417480`, LR `83380C98`.
Title rendering is observed, not inferred from cache logs. Audible audio is not
verified by endpoint initialization or a screenshot.

The original 38-slot interface `[8202A5A8,8202A640)` is installed at object+32
by actual PDATA constructor `82418FE8`, window `82419000..82419020`, using r31
whose original `mr r31,r3` is at `82418FFC` before the proof window. The original
adjacent table `8202A640` is independently installed at object+0 in
`82418FF8..82419018`. The strict object-base-clobber guard was not relaxed.
All fifteen missing helpers are exact -32 receiver/argument tails to actual
normal destinations. Their combined constructor, table, opcode and extent
proof passes; the checked small emitter preserves the original adjustments.

The focused wrapper can now merge its SDK output with the separately verified
small-emitter output. Every missing reviewed inventory entry must be covered
by that small selection; mappings cannot overlap or replace normal entries.
Focused build 26 completed in 51.19 seconds with one SDK body plus fifteen
small originals. Both DLL hashes matched. Executable: 126,206,464 bytes, SHA-256
`9E707966A3CB441C1BCF733EBA0295F12A0416DE45E63627C65906FA934122A2`.
The rating screen and title were captured. After Return, it passed `82417480`
and exited on `82BAFBA8`, LR `82C3EAAC`.

The complete 32-byte original UI forwarding body preserves member+12,
receiver+12, r4=4, read-only argument `82150174`, virtual+0 and CTR tail.
Its runtime entry is proven by actual PDATA caller `82C3E7C8` and original
bctrl `82C3EAA8`; read-only pointer `82157A34` also has two actual neighbors.
The following original getter `82BAFBC8` is not independently registered and
was not fabricated as a mapping. A runtime-proven entry may close at its full
unconditional terminal while every original CFG path remains closed; conditional
return truncation and unresolved continuations still fail. Two additional
tests cover that distinction. All 375 checks pass: 320 runner, 43 generated-code
and twelve native-emitter checks.

Focused build 27 completed in 13.53 seconds with two SDK bodies plus fifteen
small originals. Both DLL hashes matched. Executable: 126,206,464 bytes, SHA-256
`04E499ECECC79E27C4A1820CA559B58A42ADE8E207E5CAA336C3224140C20759`.
The rating screen and title were captured; Return then visibly reached the main
menu with Play Now selected, alongside Exit Game and Blitz Gauntlet. Space
selected Play Now and reached Team Select with Patriots versus Packers, animated
3D players, visible jersey numbers and player-one/controller indicators.
One team-confirmation Space press was exercised. A later input/refresh failed
as the process exited naturally on `82F58878`, LR `82F6BEF0`, before on-field play.
The last input's delivery is unknown and was not blindly retried.

The next selected original body is the complete 32-byte conditional member+16
forwarder at `82F58878`, through bctr `82F58894`, excluding independent trailing
blr `82F58898` and zero padding. Preserve its initial conditional return and
entire virtual+8 fallthrough. Actual runtime caller `82F6BE80` has bctrl at
`82F6BEEC`; read-only slot `821EA528` also has two actual normal neighbors.
It is selected for focused testing, not claimed as working yet. Main-menu and
team-selection coverage does not establish complete gameplay, saves, audio,
performance, other modes or the three-complete-game gate; that gate remains 0/3.

Focused build 28 completed in 13.86 seconds with three SDK bodies plus fifteen
checked small originals. Both runtime DLL hashes matched. Executable:
126,207,488 bytes, SHA-256
`7278763AD7E51919AB8981CCF16B4E746B3D754EA3E45230D82444540D2E8472`.
It reproduced the title, main menu and Play Now selection on a fresh launch.
Team Select displayed Giants versus Steelers. Return advanced to the optional
pregame code panel; no code was entered. A subsequent attempted input reported
no foreground process as the game exited naturally on `82A247C8`, LR `82362D14`,
CTR `82A247C8`, r3/r4 `A88815D4`, before on-field play. Its delivery is unknown.

Initial read-only inspection shows original words `3863FD9C/4BFFFF64` at that
entry: receiver -612 and an unlinked tail. Original pointer `820F5CB8` does not
have two actual normal neighbors. Actual runtime caller PDATA `82362CE0..82362D34`
contains bctrl at `82362D10`. The following `82A247D0` is also unregistered;
`82A247D8` is actual registered. No new hint or replacement was added for this
stop. This is the next investigation point, not a verified repair.

The usage counter reached 100% after this inspection, so testing stopped.
No build is left active and no game process was forcibly closed. The current
tested executable remains the focused build above; eighteen originals still
require normal-generation consolidation and a fresh normal-build runtime test.
Main menu/team selection are observed in two focused launches, not three
completed games. Full matches, other modes, save/load, audible sound, measured
performance and portable-install verification remain untested. No new commit,
tag, release or remote write was made during this continuation.

## Match-loading continuation — 2026-10-19

Focused build 29 added the original eight-byte callback `82A247C8` with its
fingerprinted launch-28 runtime entry proof. Its receiver adjustment is -612,
followed by an unlinked tail to actual normal registration `82A24730`.
Build time: 61.54 seconds. Both baseline runtime DLL hashes matched. Executable:
126,207,488 bytes, SHA-256
`4C94C1898D5FE65CF54F33C5FACA09B3AA96A2D938465F76D107528945CDB6D2`.

The fresh launch again displayed the animated title, main menu and Play Now
team selection, this time Packers versus Giants. Space followed by Return
advanced the matchup; Return alone had not visibly advanced the initial team
selection observation. The optional code panel was observed without entering
a code. Return advanced to the visible match-loading tips screen. The game
then exited naturally on `82A247A0`, LR `826AF968`, CTR `82A247A0`, before any
on-field view. Actual PDATA caller is `826AF788..826AF994`.

Original constructor stores establish five adjacent table ranges between
`820F5C98` and `820F5D48`, containing eight omitted original adjustors:
`82A24798/A0/A8/B0/B8/C0/C8/D0`. Exact proofs are recorded in table-evidence.json;
the final end is the separately constructed table `820F5D48`. These are not
heuristic pointer runs. All eight preserve their original eight-byte receiver
adjustment and unlinked tail to actual normal `82A24730` or `82A24758`.
The constructor checker now tracks only the exact original
`rlwinm r8,r11,0,0,30` word, including unknown-input and object-base-clobber
rejection. The exact -616 receiver adjustor is separately admitted; neighboring
unapproved displacements and branch forms remain rejected. Two synthetic tests
cover the added constructor instruction. Evidence report 020 validates 171
tables with 23 missing reviewed small originals and no unresolved entries.

The small selection covers all 23; the prior native `82A247C8` selection was
removed to prevent overlap. Three SDK bodies remain alongside them, for 26
supplemental originals pending normal consolidation. This is prepared for the
next focused test, not a claim that match loading or gameplay now succeeds.

One native-emitter synthetic check initially returned empty output with status
zero. The wrapper refuses incomplete emission. Three subsequent complete runs
passed all twelve native checks; the transient cause remains undiagnosed.
Shared SDK files and other games were not modified. No remote write or commit
was made. The complete-game gate remains 0/3.

Focused build 30 completed in 56.96 seconds with three SDK bodies plus 23
checked small originals. Both baseline DLL hashes matched. Executable:
126,207,488 bytes, SHA-256
`139EFFD2B9EEE4F5E1D3B6E2309196F5434825D0724E1C4FD894A585EA80CD05`.
The fresh launch visibly reproduced the title, main menu, Play Now team
selection (49ers/Packers) and optional code panel. Space then Return advanced
the matchup; Return continued without a code. It passed both prior callbacks,
then exited naturally during loading on `829D7510`, LR `829B9158`.
Actual PDATA caller `829B90A8..829B9188` contains bctrl at `829B9154`.
The omitted body is another exact eight-byte -128 receiver adjustor with
unlinked tail to actual normal `829B5EA0`; next entry `829D7518` is actual.
All 377 checks pass (322 runner, 43 generated-code and twelve native-emitter).
The separate 223-body normal extent guard passes. On-field play remains
unverified, and the complete-game gate remains 0/3.

Read-only constructor review of the next failure establishes three further
tables `[820EBF58,820EBFC0)`, `[820EBFC0,820EBFEC)` and
`[820EBFEC,820EC028)`. Actual constructors `8297F8B0` and `82994AB0` provide
their stored addresses and independently constructed adjacent ends. The chosen
windows preserve already-established r31; clobber rejection is unchanged.
All nine missing entries are exact eight-byte receiver/argument adjustors with
actual normal tail destinations: `8298C178`, `8298C1E8`, `8298C2D0`, `8298C590`,
`8298CDF0`, `829D7180`, `829D7358`, `829D74C0`, `829D7510`.
Evidence report 021 validates 174 curated tables, 32 missing reviewed small
originals and zero unresolved entries. The focused selection covers those 32
plus three SDK-emitted originals, with no duplicate native `829D7510` mapping.
A single-body intermediate build was linked but never launched; it is not an
additional runtime test. The grouped build is the next test candidate.

Focused build 31 completed in 14.32 seconds with three SDK bodies and 32 checked
small originals. Executable: 126,207,488 bytes, SHA-256
`948A0EE4450116E4506C8F27F4DDEC368C7BB12178B99AC76EF9B48B7CBD07CB`.
Both DLL hashes matched. It reproduced the title, main menu, Play Now and
Patriots/Texans team selection, then advanced through the optional code panel
without entering a code. The loading screen continued cycling tips, passed
`829D7510`, then exited naturally on `82EF53F8`, LR `82A66E4C`, before on-field play.

The selected original `82EF53F8` is a complete 28-byte null-checked virtual+4
forwarder with r4=1. Preserve its conditional early return and full CTR-tail
fallthrough through `82EF5410`; do not absorb independent blr `82EF5414`.
Actual PDATA caller `82A66E08..82A66E94` contains bctrl at `82A66E48`.
Read-only slot `821D8C50` also has actual neighbors `82EF6750/82EF5458`.
The runtime entry proof permits its exact unconditional terminal even though
the following independent return word is not registered. Build 32 completed in
65.01 seconds, with four SDK bodies plus 32 small originals. Both baseline DLL
hashes matched. Executable: 126,208,000 bytes, SHA-256
`53EE686B7BFE441BF9BBE8F11C175F0838C7E6D9283E3D598A88FD42251BEFED`.

A read-only grouped review found four more exact eight-byte adjustors in two
constructor-backed tables at `820F5824/820F5844`, using original constructor
`82A24478`. They remain proposals in ignored report 003; no active selection
or normal hint was added for them. Sixty-five other candidate tables were
rejected because at least one callback did not match a complete approved
original-body pattern. No unsupported callback was accepted.

Test 32 reproduced the title/main menu, Play Now and Steelers/49ers setup,
then reached loading without a code. It passed `82EF53F8` and exited naturally
on `83222180`, LR `82FB14F4`. Actual PDATA caller `82FB13F0..82FB1544` contains
bctrl at `82FB14F0`. The full original 24-byte body loads r5 from the member
pointer at r4+816, offset 12, and forwards through receiver virtual+64.
The adjacent original `83222198/832221B0` bodies are also 24 bytes, forwarding
through virtual+68/+72. No member loads or original indirect checks are removed.

Actual PDATA constructor `833119D0`, window `83313F24..83313F40`, installs the
19-slot table `[8208F0D0,8208F11C)` at object+0; its end is non-code data.
The focused checker can now reuse the strict table validator for entry identity
without claiming any body from that evidence. Its separate table definition
requires an empty reviewed-body list and the complete unresolved-entry ledger.
Selected entries still require individual body fingerprints, complete CFGs,
preceding terminals, actual or separately proven following boundaries, and only
actual normal external branch destinations. Constructor-proven entries never
become reference neighbors or external destinations for other proposals.
Six new synthetic tests cover this distinction and rejection cases. All 383
checks pass: 328 runner tests, 43 generated-code checks and twelve native checks.

Focused build 33 contains seven SDK bodies plus 32 checked small originals.
It completed in 14.66 seconds. Both DLL hashes matched. Executable:
126,208,512 bytes, SHA-256
`8C2804228DFB99881A1A9E69ED7CF78CBD62E3DC99C4799BB59E3149D5C40C22`.
An earlier single-forwarder intermediate link was not launched.

Ignored proposal report 004 applies those same independent constructor-entry
and exact full-body checks in a batch. It proves 105 further bodies across 45
tables, totaling 2,284 original bytes, sizes 8–80. All 105 plus the seven active
bodies passed SDK emission and exact instruction-coverage validation. Two
candidate extents were rejected for unreachable trailing/embedded words; one
was rejected for lacking a preceding terminal. No manifest or active selection
was changed by the proposal tool. These proposals are not runtime coverage.

Test 33 reproduced the title/main menu and Play Now (Steelers/Saints). The
optional code screen advanced without entering a code. The first actual
on-field view was captured: Saints field markings, stadium/crowd, entering
players, flames and smoke, followed by an animated stadium camera pan. Space
was exercised to advance the presentation. The session then exited naturally
before kickoff on `830116C0`, LR `8302E3E8`, CTR `830116C0`.
This proves stadium presentation rendering, not live controls or a completed game.

The new stop is already one of report 004's constructor-proven originals:
24 bytes, member+8/receiver+48 followed by virtual+8 forwarding. Its exact
body hash matches the independently captured launch-33 diagnosis. Actual PDATA
caller `8302E1E8..8302E458` contains bctrl at `8302E3E4`; read-only reference
`821EFA38` also has actual neighbors `830116A8/83011560`.
All 105 checked proposals were added to the focused selection together,
including the four prior eight-byte proposals. The next candidate therefore
has 112 SDK bodies plus 32 checked small originals. All still require normal
consolidation and a fresh normal-build test; no completed-game gate is counted.

Focused build 34 completed in 44.01 seconds. The combined guard verifies 112
SDK-emitted originals plus 32 checked small originals without replacing any of
110,964 normal registrations. Both baseline DLL hashes matched. Executable:
126,230,016 bytes, SHA-256
`185B33F507E1D0563B2EE3C70AE5FA20377FBE4F07DB90EAAFCEA960D3D05138`.
Normal consolidation remains required for all 144 supplemental originals.

Test 34 reproduced the title, main menu and Packers/Chargers Play Now setup.
It passed `830116C0`, visibly rendered the Chargers stadium and player intro,
and reached the kickoff lineup with scoreboard GB 0 / SD 0, clock 2:00,
player-one indicator and turbo meter. Space advanced the presentation. Before
a kick/return could be verified, it exited naturally on `82BAB8A0`, LR `83648B54`.
The screenshot establishes kickoff setup and HUD rendering, not a completed
kickoff, live controls or a completed game. The game gate remains 0/3.

The next original body is 24 bytes: member+4 receiver, r5=0 and virtual+12 tail.
Actual PDATA caller `83648AF0..83648C04` contains bctrl at `83648B50`.
The following `82BAB8B8` and companion `82BAB878` are actual normal entries.
Original constructor `82BAB8B8` also installs this callback at member+36 in
`82BAB928..82BAB95C`. Its source instruction sequence is preserved. It is
selected with the fingerprinted launch-34 runtime proof for the next build;
no default-return substitute or gameplay skip was introduced.

Focused build 35 completed in 20.94 seconds with 113 SDK bodies plus 32 checked
small originals. Both baseline DLL hashes matched. Executable:
126,230,016 bytes, SHA-256
`93B2424708CAC3B4F673E286C6E57AEBF918C8722853AAE7D5DD19DB70F4E447`.
The 145-original normal-consolidation batch has been applied to manual hints.
The 113 SDK entry/fingerprint proofs were archived, bringing that archive to
269 distinct entries. Both active supplemental selections are empty. Normal
source generation is underway with both iteration options disabled; the running
executable and DLLs remain untouched. Fresh normal-build validation is pending.

Test 35 reproduced Patriots/Packers setup and progressed beyond the prior
kickoff stop. It reached the offensive ball-carrier tutorial, dismissed with
Space, then the play-calling grid at 1:51 in the first quarter, 1st-and-30,
ball on the 1. UTB Deep was highlighted/confirmed. The quarterback tutorial
was dismissed; a live snap, defensive rush and end-zone sack completed.
The game awarded a safety, visibly updating NE 2 / GB 0 at 1:42.
Backspace/pass inputs were attempted but the observed result was a sack;
successful user passing is not claimed.

The defensive tutorial was dismissed using P (the runtime's Y mapping).
The session continued through the safety-kick/possession transition, CPU
rushing, further tackles/sacks and possession changes. Return opened the
pause menu at 1:18; Resume Game/Space returned to live play. Instant Replay,
Quit Game and part of the leaderboard/options carousel were visible but not
entered. This is not yet a full mode/submenu audit.

F3 opened the runtime Debug overlay; its panel had no FPS value. It was closed
with F3, without changing settings. No measured frame rate is claimed. No game
or other title was forcibly closed. The current live test is still underway;
the full-game gate remains 0/3, with no postgame result yet.

Later observations verify continued scoring (NE 5, then 7, then 9) and the
transition into the second quarter: NE 9 / GB 0 at 1:22, then 1:16.
Not every intervening scoring play was captured, so those scores do not prove
specific touchdown/field-goal paths. The controlled player was largely idle;
timed play selection and other CPU players continued the match. This is not a
verified CPU-versus-CPU configuration or a measured performance test. Source
generation runs concurrently, so frame-rate benchmarking must be done separately.

At 0:41 in quarter two, a field-goal attempt showed the original NO GOOD
presentation and resumed play. At 0:07, the scoreboard showed NE 15 / GB 0
and PAT play selection. The actual touchdown animation was not captured.
Another attempted pass ended in a six-yard QB sack; successful user passing
is still unverified.

Test 35 reached the full HALFTIME STATS screen without another fatal stop:
NE 18 / GB 0, quarter scores 7/11 versus 0/0. Possession times were 2:09/1:51;
the CPU Patriots' passing ledger showed 14/16 for 118 yards. The controlled
Packers ledger showed 0/0 attempts, confirming that earlier attempted inputs
did not establish successful throws. Space/Continue was exercised. This proves
two-quarter progression and halftime statistics, not a completed match.

Continue opened UNLOCK THE COMPLETE NFL BLITZ, offering Unlock Full Game Now
or Not Right Now, rather than quarter three. Local SDK XamContentGetLicenseMask
returns its license_mask setting, whose default is zero; blitz360.toml contains
no override. This is a likely entitlement/configuration limitation, not proof
that the original package lacks the full assets or a new callback crash.
Full-version ownership/entitlement clarification was requested. No license
mask, original licensing bytes or purchase/account state was changed. Not Right
Now was selected and confirmed. The full-game gate remains 0/3.

Declining the halftime offer returned to the main menu. Exit Game was selected
with A/Space; a second unlock offer appeared. Not Right Now was selected and
confirmed, after which no Blitz process/window remained. No forced process
termination was used. This completes launch 35, but not a complete match.

Normal source generation completed successfully in 791.58 seconds including
configuration/input verification (SDK reported 787.0 seconds). It wrote 195
files, left 516 unchanged and deleted none. Validation reports 352 source parts,
111,109 registrations and all 368 manual bodies passing the full-extent guard.
Evidence report 022 verifies 174 curated tables, 33 individual pointer proofs,
six dynamic proofs and one constructed callback, with zero missing reviewed
entries and zero unresolved ledger entries. Seven independent native-emission
batches exactly matched all 368 normal generated bodies; no differences.

The tested executable remains focused build 35, SHA-256
`93B2424708CAC3B4F673E286C6E57AEBF918C8722853AAE7D5DD19DB70F4E447`.
No executable relink or DLL replacement occurred during the live session.
Both iteration options are now OFF and both active selections empty; accepted
entry proofs are archived. The next normal build must compile/link the new
source, restage the documented verified runtime pair, then receive fresh runtime
testing. Normal-generated source validation alone does not meet that gate.
No new commit, push, release, asset publication or licensing change was made.

The full-version owner subsequently confirmed ownership and requested the local
runtime flag. Only ignored out/build/win-amd64-release/blitz360.toml was changed
to license_mask = 1. Original package/XEX licensing bytes remain unchanged;
there was no purchase/account interaction or entitlement file publication.
The normal executable rebuild is now underway with both supplemental options
OFF. Full-version mode and third-quarter progression still require runtime
verification; the local setting alone does not prove them.

The normal executable rebuilt successfully in 189.42 seconds. It contains
111,109 normal registrations and no supplemental mappings; both options are
OFF. All 383 checks passed again. Both known-working runtime DLL hashes were
verified before and after staging. Executable: 126,227,968 bytes, SHA-256
`A3C836AD075F4DCF1D3A2B243CA2AC92FB19E8162F72C550BE29E8CD874484C0`.
Configure/post-link copies the repository's default settings over the build
copy, so the owned-copy local flag was reapplied and read back only after linking.
Launch 36 is the first fresh normal runtime test of this consolidation.

Launch 36 reproduced title/Start, main menu, Bills/Buccaneers team selection,
optional pregame panel/loading, stadium presentation, kickoff and live play.
The ball-carrier tutorial was dismissed individually with Space. Kickoff return
and an offensive snap were observed at BUF 0 / TB 0, 1:52 in quarter one.
Two later attempted inputs were refused because outside input was detected;
their delivery is not claimed. Button injection was suspended and control
availability was requested; observation-only testing continued.

The next observation reached the defensive tutorial (Turbo RT / Dive A).
It requires dismissal before further progression. Because control availability
has not yet been clarified after the two outside-input warnings, no further
buttons were sent. Blitz remains open; no build is running. All eight source
file lengths and SHA-256 hashes were rechecked successfully after launch.

Control availability was subsequently confirmed. A fresh window observation
still showed the defensive tutorial; P/Y successfully dismissed it. Normal
test 36 resumed with BUF 2 / TB 0, 1:41 in quarter one and defensive play
selection. This is continued normal-build gameplay evidence; later quarters
and the full-version halftime transition remain pending.

At BUF 7 / TB 0, 0:09 in quarter one, Return paused the normal build.
The pause carousel showed Resume Game, Instant Replay, Leaderboards,
Achievements, Help and Options and Quit Game. Help and Options was entered;
it lists Controls, How To Play, Audio Settings and Credits. Controls opened
successfully with the current BLITZ layout. Offense maps A to hike/hurdle,
B to pass/spin/change player, X to lateral and Y to hurdle/catch. The defensive
tab was viewed using RB/keyboard 3. Backspace/B exits the control guide.
No control configuration was changed. Earlier A passing attempts are not
passing proof; B/Backspace remains the correct pass mapping in this layout.

The normal build finished quarter one at BUF 9 / TB 0 and entered quarter two.
At 0:17 in quarter two, a CPU touchdown was directly observed: BUF 17 / TB 0,
end-zone tackle, TOUCHDOWN presentation and flames/spark effects. This is new
touchdown-path evidence; it does not establish user-controlled passing.

A later observation shows BUF 18 / TB 0 and the subsequent kickoff/return,
consistent with the conversion adding one point. The conversion animation was
not directly captured. Read-only source review of the license query caller
82395EA0 (call 82395F18 through thunk 82DA81B0) confirms a successful query masks
the returned value with 1 and compares it to 1. The configured value therefore
matches the game's explicit bit-zero test. No game code was modified for this.

Read-only proposal recheck 005 against the new normal registrations produced
zero additional accepted callbacks. Three remaining candidates still fail the
existing extent/boundary checks; none was selected or emitted. This is not a
claim of complete global callback coverage.

Normal test 36 reached HALFTIME STATS at BUF 20 / TB 0, quarter scores 9/11
versus 0/0. CPU passing was 13/16 for 179 yards; controlled TB remained 0/0.
Space/Continue advanced without an unlock/purchase prompt. The next observation
verified live third-quarter play at 1:54, BUF 20 / TB 0. This establishes that
the local owned-copy setting passes the prior trial cutoff on a normal build.
The complete-match gate remains 0/3 until all four quarters and postgame finish.

Normal test 36 subsequently completed quarter three at BUF 31 / TB 0 and
entered live fourth-quarter play at 1:55 without an unlock prompt or runtime
stop. The final score and postgame transition remain pending; the complete-game
gate is still 0/3.

Normal test 36 completed all four quarters and displayed GAME STATS: BUF 49 /
TB 0, quarter scores 9/11/11/18 versus 0/0/0/0, no overtime. CPU passing was
28/35 for 418 yards; controlled TB was 0/0, with -95 total yards. Continue
returned to the functional main menu. Exit Game then closed the process normally
without an unlock prompt. No source, executable or DLL was changed during this
match. The post-exit executable SHA-256 still matches
`A3C836AD075F4DCF1D3A2B243CA2AC92FB19E8162F72C550BE29E8CD874484C0`.
The complete-game gate is now 1/3, not a full playability or release approval.
Fresh normal launch 37 began with the same executable, both iteration options
OFF and the same ignored local setting. Save/load, audible audio, measured
performance, controlled passing and other modes remain unverified.

Repository candidate-file checks found 75 text/source/notice files, no original
game/build/runtime paths or prohibited wording, and no whitespace errors.
No commit, push or release was made.

Fresh normal test 37 reproduced title/Start, main menu, Cardinals/Chargers team
selection, pregame/loading, the Chargers stadium, kickoff and live play.
The tutorial appeared after restart and was dismissed with Y/P; preference
persistence is not assumed. At 1:50, the unchanged control diagram again showed
BLITZ with A/hike and B/pass. How To Play cover, contents selection and section
jump to page 10 rendered; Back returned. Audio Settings displayed seven levels
at 100 and was exited unchanged. Credits rendered and scrolled; Back worked,
but full completion was not tested. Interactive Instant Replay opened, playback
advanced and D-pad camera selection visibly changed the view. Trigger scrubbing
and free rotation are not proven. Replay exit and Resume Game preserved the
match, which continued to ARI 2 / SD 0 at 1:41 in quarter one.
Some match/replay jersey lettering/numbers appeared incomplete or distorted;
reference comparison and cause remain pending. Complete-game gate remains 1/3.

## Initial baseline handoff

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

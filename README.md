# NFL Blitz (Xbox 360) recompilation

Experimental Windows x64 recompilation of NFL Blitz (2012), built with
[ReXGlue](https://github.com/rexglue/rexglue-sdk). Development work, not a finished
player release. Supply game files from your own copy.

This repository follows the NHL recomp and Madden layouts. Original game data,
packages, executables, generated game C++, binaries, logs, captures and saves
remain local and are not published.

## Current status

- Separate project and default user-data identity: `blitz360`.
- All eight package files extracted, length-checked and SHA-256 fingerprinted.
  Every imported data block passed its STFS SHA-1 check.
- Read-only importer refuses existing destinations, unsafe paths, invalid
  allocations and corrupt data. It does not change licensing metadata.
- Generated-code validation and offline inspection tools adapted from Madden.
- All entries in the reviewed CRT initializer table are registered. This does
  not establish complete startup or runtime coverage.
- Read-only grouped callback review preserves strict original-code proofs and
  avoids adding unverified heuristic candidates.
- Windows builds link and initialize D3D12, SDL input, isolated title cache and
  the guest graphics interrupt. Launch 11 also initializes the audio endpoint;
  audible audio is not verified.
- Visibly verified: animated title, main menu, Play Now team selection, stadium
  presentation, kickoff, live offense/defense, tackles/sacks, possession changes,
  safety and CPU touchdown scoring, automatic replay, pause/resume and both
  in-game control-guide tabs. User-controlled passing remains unverified.
- Normal test 36 completes all four quarters: Bills 49 / Buccaneers 0. Final
  statistics render and Continue returns to the main menu; Exit Game closes
  normally. An owned-copy local full-version setting passes
  the trial cutoff seen in test 35 with the runtime's default license mask zero.
  Original licensing metadata and purchase/account state were not changed;
  the local setting is not published as a project default. This largely idle
  controlled-player run is not CPU-versus-CPU or responsive-passing proof.
  Repeatability is 1/3; audible audio, measured performance and saves remain
  unverified.
- Latest completed normal build: 352 source parts, 111,109 registrations and no
  supplemental callbacks. All 368 manual bodies pass extent checks and exactly
  match independent SDK emission in seven batches. Both supplemental selections
  are empty and both iteration options are disabled.
  Fresh normal test 36 completes Bills/Buccaneers gameplay and postgame.
  Further fresh complete-match runs remain pending.
- Resolve readback is now disabled: hands-on test 39 reports full-speed play,
  good controls and achievement unlocks, without a measured FPS result.
  An isolated texture-mipmap correction in test 41 makes observed jersey names
  and numbers readable at the gameplay camera distance. All teams, single-digit
  jerseys and complete matches on that rebuilt runtime pair remain unverified;
  intermittent menu/UI text corruption is still under investigation.
- All 329 runner checks, twelve native-emitter checks and 156 texture-layout
  checks pass. A separate original-body control-flow check guards
  manually reviewed extents against truncation and invalid external targets.
  Supported small-callback test builds took about 14 seconds; the focused SDK
  path's first native build took 17.45 seconds. Accepted fixes must be folded
  back into normal generation before normal-build validation.

See [BUILDING.md](BUILDING.md), [test coverage](docs/TESTING.md),
[mode/menu coverage](docs/MODE-COVERAGE.md) and the
[bring-up record](docs/bringup.md) for evidence and limitations.

## Priorities

First establish repeatable startup, responsive menus, reliable controls and
complete offline games. Then verify each available offline mode, persistent
save/load, audio, rendering, performance and a portable installation.
Do not count an untested path as working or publish a player release merely
because the executable builds. Online sign-in and purchases are not exercised.

Android support and replacement of Xbox GPU compatibility are later projects,
after the Windows gameplay baseline. The current rendering path still uses
ReXGlue's Xbox GPU compatibility backend.

## Layout

```text
src/                Native host application
config/             Import, inspection and validation tools
game/source/        Local XBLA package; ignored
game/extracted/     Local extracted game files; ignored
generated/          Local generated game code; SDK build glue only is tracked
out/                Local builds and diagnostics; ignored
launcher/           Future portable import/launch interface
patches/rexglue/    Reproducible compatibility patches when required
dist/licenses/      Preserved third-party notices
docs/               Test coverage and development evidence
```

## Credits and license

Built on ReXGlue, including code derived from Xenia. Project structure and
reusable tools come from the NHL recomp and Madden projects.
See [LICENSE](LICENSE) and [THIRD_PARTY.md](THIRD_PARTY.md).
The repository license does not cover NFL Blitz or its game assets.
This project is not affiliated with Electronic Arts or the NFL.

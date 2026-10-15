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
  the guest graphics interrupt. Early startup callback repairs are ongoing.
- No targetable game screen, menu, gameplay, audible audio or saves have been
  verified. No playable session is established.
- Latest normal build: 352 source parts, 110,042 registrations, no supplemental
  callbacks. Launch 6 passes earlier repairs, then stops on missing `82BDA350`.
- All 316 tool checks pass. Supported local callback test builds took about
  14 seconds; accepted fixes are folded back into normal generation.

See [BUILDING.md](BUILDING.md), [test coverage](docs/TESTING.md) and the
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

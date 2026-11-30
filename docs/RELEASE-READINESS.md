# Private Windows x64 test build

Readiness audit: 2026-11-05. Target selected by the owner: a private Windows
x64 test build. No release archive has been produced by this audit.

Rebuild completed on 2026-11-05. The patched Windows x64 Release executable is
`out/build/win-amd64-release/blitz360.exe`. The normal generation and build
passed; both callback iteration modes are OFF. All 368 manual bodies exactly
match independent SDK emission in seven batches. All 156 texture-layout checks
and twelve native-emitter checks pass. A subsequent unchanged build performs
only the two input/code validation checks. Gameplay on this new candidate has
not yet been tested; the historical completed-match results belong to older
binaries. Exact candidate hashes are recorded in TESTING.md and the ignored
`out/release-sdk/candidate-receipt.json`.

## Verified on this machine

- Working tree was clean at project commit `b322f32` before this checklist.
- All 329 Node tooling tests pass, with no failures or skipped tests.
- `node config/verify-game.cjs --full` passes: all eight extracted files match
  their recorded sizes and SHA-256 hashes.
- Visual Studio 2022 Community's x64 environment, LLVM Clang, CMake and the
  Visual Studio bundled Ninja are present. Clang and Ninja require PATH setup.
- An installed ReXGlue SDK exists at
  `D:/recomp-work/rexglue-sdk/out/install/win-amd64`.

## Initial rebuild gap (resolved)

At the initial audit this checkout had no `generated/default` directory and no
project `out/` directory. The previously recorded executable and patched runtime
pair were absent from their documented project paths. Historical runtime results in
TESTING.md are evidence for those earlier binaries, not the current SDK.

The shared SDK checkout is at `c94f5ebdcb3c9d1a460ca48e04f9758448f8d518`
with local modifications. The documented Blitz baseline is
`7c2666d8a20bfa464480e21350c562c6ead9e335`, which is not available as an object
in that checkout. The installed code generator identifies itself as
`0.10.0.0-dev.unknown`. Its runtime/renderer hashes differ from test 41.

Current installed binary SHA-256 hashes, recorded for identification only:

| File | SHA-256 |
| --- | --- |
| rexglue.exe | 64E5018764D9340D4C6B839C00E8A960E0CA02110184F9D2510E4E7B8DD0678D |
| rexruntime.dll | 432F6C0AF52562EEB871A3BCAC35F91DEC7706E81F945E1A8AB6E3027A983953 |
| rexgpu-xenos.dll | 7D05EFA1953D419A1FF236A2D382C1F6BD5D5CBE1610E7766F727D782D57D36D |

The replacement uses a private SDK at c94f5eb with the five recorded patches;
see patches/rexglue/README.md. The shared SDK's source and binaries were preserved.
Normal game code was regenerated, validated, compiled and fingerprinted with
both iteration options OFF. The staged runtime/renderer hashes match the
private SDK installation.

## Candidate acceptance

- [x] Reproducible SDK source revision, patch set and build instructions.
- [x] Normal generation, generated-code checks and successful release build.
- [ ] Three consecutive fresh launches with complete matches and postgame.
      The historical gate is 1/3; rerun this gate on the new candidate.
- [ ] Hands-on passing, movement, tackling and pause/resume with the intended
      keyboard/controller setup.
- [ ] Audible music, commentary and effects; audio settings persist on restart.
- [ ] Save/progress persistence and restart behavior.
- [ ] Jersey and menu text inspection, including single-digit jerseys.
- [ ] Measured performance with recorded CPU, GPU, driver and resolution.
- [ ] Portable installation on another Windows PC without development tools.
- [ ] Document tested modes, unsupported modes and known defects.
- [x] Package exact runtime dependencies, notices and corresponding source/build
      materials; review against the actual binaries as THIRD_PARTY.md requires.
      2026-11-10: `dumpbin /dependents` shows only Windows system DLLs plus
      MSVCP140, MSVCP140_ATOMIC_WAIT, VCRUNTIME140 and VCRUNTIME140_1; SDL and
      FFmpeg are static. Dynamically loaded d3d12, D3D12Core, D3DCompiler_47
      and dxilconv ship with Windows; dxcompiler.dll is absent here and was not
      needed for the main menu or gameplay.
- [x] Inspect the archive contents and publish a checksum. Package
      `private-test-1`: 30 files, 41,244,358 bytes, SHA-256
      `944490FE45546DCD48A4201176223A95E39CCC2F44E089E876373CDBBCFB8D93`.
      Expand-Archive extracts it; the binaries match the receipt and the bundled
      checker rejects an empty game folder and accepts the owner's files.
      Rebuild the package if the candidate changes.

## Packaging and owner input

Use a portable test ZIP as the initial package, built with
`config/package-portable.cjs` (see BUILDING.md). The launcher is currently a
placeholder; the package includes the command-line importer (needs Node.js)
and a dependency-free PowerShell game-file checker. Testers supply their own matching game data.
Keep original game files, generated game C++, private settings, saves, caches,
logs and SDK development files out of the test archive.

Owner help needed: hands-on gameplay, controller and audio checks; and a second
Windows PC or tester for portable installation verification. The old working-build
backup is no longer needed for rebuilding this candidate. Distribution audience and version naming
can be finalized after a candidate passes the checks above.

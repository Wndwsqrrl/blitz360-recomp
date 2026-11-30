# ReXGlue development baseline

Code generation uses installed SDK `0.10.0.3-dev.g7c2666d`, source commit
`7c2666d8a20bfa464480e21350c562c6ead9e335`. The unsigned vector-pack alias fix
is already included; do not apply the older NHL vector-pack patch again.

The reusable input-lock and optional keyboard-pulse patches were carried over
from the Madden project. For a clean SDK checkout at the recorded commit:

```powershell
git apply <blitz-repo>/patches/rexglue/0001-input-system-lock.patch
git apply <blitz-repo>/patches/rexglue/0002-input-pulse.patch
```

Rebuild/install the SDK following its build instructions. The isolated runtime
and renderer rebuild below is verified; a clean SDK installation and end-to-end
consumer build remain unverified. During bring-up, keep exact runtime/GPU
binary hashes in the test record; installed experimental binaries and established
comparison binaries must not be silently treated as the same baseline.

No SDK files are changed by the project setup. Do not copy game-specific callback
addresses, startup patches or diagnostic paths from another game. New diagnostics
belong under this project's ignored `out/` directory.

## Project-side runtime overrides

`src/achievements_ui.cpp` defines `__imp__XamShowAchievementsUI` in the game
executable. The SDK exports that function from `rexruntime.dll` only as a
logging stub; a definition in the executable's own objects takes precedence
over the import library, so no SDK patch or code regeneration is needed. The
override opens the SDK achievements overlay by dispatching the
`bind_achievements` key (F7 by default), so the game's request and F7 share
one overlay instance. While it is open the overlay broadcasts `XN_SYS_UI`
(0x9) on and then off, as the SDK's XAM dialogs do.

The same file wraps `__imp__XamInputGetState` and
`__imp__XamInputGetKeystrokeEx`: each forwards to the SDK export of the same
name, found with `GetProcAddress` in rexruntime.dll, then filters the result.
While the overlay is open the game sees no controller input, and a fresh A or
B press closes the overlay; held buttons stay hidden until released so the
opening or closing press does not reach the game.

## November 2026 rebuild candidate

The historical `7c2666d8a20bfa464480e21350c562c6ead9e335` object could not be
fetched from upstream on 2026-11-05 (`not our ref`). A new private build uses
the locally available upstream v0.10.0 source commit
`c94f5ebdcb3c9d1a460ca48e04f9758448f8d518`, with patches 0001 through 0005
applied in order. All five apply cleanly to that commit.
This is a new candidate and needs fresh runtime verification; the historical
test-41 results do not establish compatibility of this new build.

`0004-vector-pack-alias.patch` preserves the unsigned vector-pack correction
found in the shared development checkout. Unlike the historical SDK baseline,
the clean c94f5eb source needs this patch: `vpkuhus` and `vpkuwus` must read all
source elements before writing the destination when vector registers alias.
Keep this patch with the SDK source used for regeneration.

`0005-preserve-manifest-stamp.patch` avoids rewriting an already-current
`sdk_version` line. The unpatched CLI changes the input manifest's timestamp
after code generation, causing Ninja to schedule codegen again. With the patch,
an unchanged consumer build runs only input and generated-code validation,
without generation, compilation or linking. The candidate executable is
unchanged by this build-tool correction.

The candidate's private source, build and installation are under ignored
`out/release-sdk/`. Submodules use the exact gitlink revisions from c94f5eb.
On Windows checkouts without native symlinks, libmspack's tracked links under
`cabextract/mspack` must be materialized from their in-repository targets before
building; the link text itself is not compilable C source. This does not require
changes to the shared SDK.

Configure this candidate in an x64 Visual Studio developer shell with Clang and
Ninja on PATH. From the Blitz repository root, with source and dependencies
prepared as above:

```powershell
cmake -S out/release-sdk/source -B out/release-sdk/build -G Ninja `
  -DCMAKE_BUILD_TYPE=Release -DCMAKE_C_COMPILER=clang -DCMAKE_CXX_COMPILER=clang++ `
  -DCMAKE_C_FLAGS=-march=x86-64-v2 -DCMAKE_CXX_FLAGS=-march=x86-64-v2 `
  "-DCMAKE_INSTALL_PREFIX=$PWD/out/release-sdk/install" `
  -DREXGLUE_BUILD_TESTS=OFF -DREXGLUE_USE_VULKAN=OFF
cmake --build out/release-sdk/build --parallel 3
cmake --install out/release-sdk/build
```

Both CPU flags are required when configuring directly instead of using the
SDK's Windows preset. The SDK install automatically adds its prefix to CMake's
user package registry; this rebuild removed only the newly created private
prefix entry afterward and uses an explicit `CMAKE_PREFIX_PATH` for consumers.

The private SDK compiled successfully with Clang 23.1.3. Its patched runtime
passes all 156 synthetic texture-layout checks, and its focused emitter passes
all twelve synthetic CLI checks. Neither result establishes gameplay behavior.

## Isolated texture-layout comparison

`0003-texture-mip-layout.patch` is the ReXGlue adaptation of Xenia Canary's
[guest texture-layout corrections](https://github.com/xenia-canary/xenia-canary/pull/1243)
by goldislead, as carried in
[Madden NFL 08 Recompiled](https://github.com/anishchandra24/MaddenNFL08-Recompiled/blob/2e3bc1a680b2fa65e04d6e8312a11d5b4ad7cd49/patches/texture_mip_layout.patch).
It changes mip storage padding for stacked arrays, volume mip depth, packed
volume offsets and tiled 3D address bounds. It does not modify game assets,
gameplay timing or license settings. The SDK/Xenia BSD 3-Clause notices remain
applicable; see [the preserved notice](../../dist/licenses/ReXGlue.txt).

Build and test this patch in a private SDK checkout, not the shared installation.
Use the pinned revision and input patches above for both comparison variants.
Save an unpatched runtime/renderer pair, then apply patch 0003 and rebuild the
same targets (`rexruntime` and `rexgpu-xenos`). Never mix a newly built runtime
with an unrelated plugin or stage either DLL while Blitz is running.

The local comparison uses ignored `out/mipmap-sdk/` for source, dependencies,
build files and rollback copies. No new game code generation is required.
Keep `readback_resolve = "none"` and the game executable unchanged between
variants. Preserve private settings and original game files.

[The synthetic probe](../../config/tools/texture-layout-probe/README.md) checks
the layout implementation exported by each actual runtime DLL. Its passing
results do not establish visual correctness in the game. Record launch results
and remaining defects separately in [TESTING.md](../../docs/TESTING.md).

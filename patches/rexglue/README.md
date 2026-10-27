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

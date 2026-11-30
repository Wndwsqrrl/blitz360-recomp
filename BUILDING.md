# Building NFL Blitz

The Windows x64 private candidate has been rebuilt successfully. See the
[testing record](docs/TESTING.md) for the latest startup and gameplay evidence
and the [baseline release notes](docs/BASELINE.md) for remaining validation.

## Requirements

Git, Node.js, Visual Studio with C++/Clang, CMake 3.25+, Ninja, an installed
ReXGlue 0.10.0 SDK with the documented compatible patches, and your game files.
7-Zip is needed only when your package is compressed.
See [the SDK baseline](patches/rexglue/README.md) for patch order.

The November 2026 private rebuild uses a different pinned SDK revision because
the historical commit could not be fetched. Follow
[the rebuild candidate notes](patches/rexglue/README.md#november-2026-rebuild-candidate)
for that revision and its five patches, including the vector-pack fix required
before code generation. Historical runtime results must be rechecked on the
new candidate.

## Import

Place the XBLA package under ignored `game/source/`. The importer accepts only
read-only LIVE/PIRS STFS packages, not mutable CON packages, SVOD or disc ISOs.
It does not change content licenses or verify the package signature.

```powershell
node config/extract-stfs.cjs --list '<package>'
node config/extract-stfs.cjs --extract '<package>' game/extracted.partial
```

Use a new staging directory. Every extracted file is length-checked, SHA-256
fingerprinted and checked against its STFS data-block SHA-1 values. Promote the
staging directory to `game/extracted/` only after a successful complete import;
never merge it over an existing installation. The recorded revision contains
`default.xex`, `ArcadeInfo.xml` and six `.ast` archives, without a separate DLL.
All assets remain local.

## Generate and build

In a Visual Studio x64 developer shell with Clang, CMake and Ninja on PATH:

```powershell
& '<sdk-install>/bin/rexglue.exe' codegen blitz360_manifest.toml
cmake --preset win-amd64-release '-DCMAKE_PREFIX_PATH=<sdk-install>' -DBLITZ360_FAST_CALLBACKS=OFF -DBLITZ360_FOCUSED_CALLBACKS=OFF
cmake --build --preset win-amd64-release --parallel 3
```

The build validates generated bodies and actual registrations before compiling.
Unresolved control-flow placeholders are errors, not substitutes for working
game code. Game-specific addresses must come from this image, not another title.

## Run and verify

Output: `out/build/win-amd64-release/blitz360.exe`. The app searches parent
directories for `game/extracted/default.xex`, or accepts a complete `game/`
beside the executable. `--game_data_root=<folder>` overrides that search.
The distinct app identity isolates default preferences, cache and saves.
`blitz360.toml` is copied next to the executable; graphics and 250 ms keyboard
polling settings are provisional compatibility defaults.

Configure/post-link staging can replace that build-local settings file. Recheck
personal overrides after each build, while the game is closed. Normal test 36
uses `license_mask = 1` only in the ignored build-local file for the owner's
full-version copy; the tracked configuration retains the runtime default.
This does not transfer an entitlement, modify the package or verify ownership.

The isolated mipmap comparison is described in
[the SDK patch notes](patches/rexglue/README.md#isolated-texture-layout-comparison).
A normal game link stages DLLs from the selected SDK and can replace a manually
staged comparison pair. While Blitz is closed, re-stage both validated patched
DLLs together after such a build, or use a separately installed patched SDK.
Do not overwrite the shared SDK. Preserve the rollback pair and verify current
DLL hashes against the testing record before attributing a visual result to the
patch. Synthetic layout checks are documented with the
[runtime probe](config/tools/texture-layout-probe/README.md).

Initial controls: Enter = Start, Space = A, Backspace = B, W/S/A/D = left stick,
L = X, P = Y, E/Q = right/left trigger. Physical controllers require separate
validation. A title screen is not menu or gameplay verification.
In the observed BLITZ layout, A/Space hikes and B/Backspace passes; A is not the
pass button. Pause > Help and Options > Controls shows both offensive and
defensive mappings. Passing responsiveness still needs hands-on verification.

```powershell
node --test config/test-extract-stfs.cjs
node --test config/test-verify-game.cjs config/test-audit-callbacks.cjs
node --test config/test-validate-table-evidence.cjs
node --test config/test-fast-callbacks.cjs
node --test config/test-check-manual-functions.cjs
node --test config/test-focused-callbacks.cjs
node --test config/test-package-portable.cjs
node config/test-check-generated.cjs
node config/verify-game.cjs --full
```

## Portable test package

```powershell
node config/package-portable.cjs --label <name>
```

Defaults: build `out/build/win-amd64-release`, receipt
`out/release-sdk/candidate-receipt.json`, output `out/package`. The packager
refuses binaries whose size or SHA-256 differ from the receipt, iteration or
failed builds, and existing output. It stages the tracked `blitz360.toml` (never
the build-local file with personal overrides), the four imported Visual C++
runtime DLLs app-local from Visual Studio's redistributable folder, the license
notices (without the launcher-only .NET notices), tester instructions and
`SOURCE.txt` from `dist/package/`, a read-only game-file checker and the
importer. Game data, generated code, logs, caches and saves are never staged.
It writes `SHA256SUMS.txt` inside the package, a deterministic ZIP and a
`.zip.sha256` file beside it. The binaries otherwise import only Windows
10/11 system DLLs; D3D12 and the shader compiler DLLs load from System32.

See [offline inspection](config/tools/README.md). Never publish decoded images,
game source, original data, user saves or development binaries in this repo.

Each build checks all expected file lengths and the exact XEX SHA-256 against
`config/game-revision.json`. The optional `--full` check rereads every asset hash.
Different revisions require fresh inspection and callback evidence.
See [callback review](config/CALLBACK-AUDIT.md) for read-only batch proposals.
After offline inspection and normal generation, also run
`node config/check-manual-functions.cjs` to check the fingerprinted, manually
reviewed original extents. This separate check requires the local decoded image;
it does not establish entry-point provenance or replace runtime testing.
The opt-in [checked local iteration path](config/fast-callbacks.md) is available
for supported small repairs; normal generation is required before validation.
The [focused SDK emitter](config/focused-callbacks.md) additionally supports
explicit complete original bodies with independent entry evidence. Both paths
are off by default and mutually exclusive.
Its optional native CLI checks require the locally built emitter; they use
synthetic temporary fixtures only, not game code.

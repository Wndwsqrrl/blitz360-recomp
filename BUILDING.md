# Building NFL Blitz

Windows x64 development workflow. A clean rebuild and playable session remain
unverified until recorded in the testing matrix.

## Requirements

Git, Node.js, Visual Studio with C++/Clang, CMake 3.25+, Ninja, an installed
ReXGlue 0.10.0 SDK with the documented compatible patches, and your game files.
7-Zip is needed only when your package is compressed.
See [the SDK baseline](patches/rexglue/README.md) for patch order.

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
cmake --preset win-amd64-release '-DCMAKE_PREFIX_PATH=<sdk-install>' -DBLITZ360_FAST_CALLBACKS=OFF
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

Initial controls: Enter = Start, Space = A, Backspace = B, W/S/A/D = left stick,
L = X, P = Y, E/Q = right/left trigger. Physical controllers require separate
validation. A title screen is not menu or gameplay verification.

```powershell
node --test config/test-extract-stfs.cjs
node --test config/test-verify-game.cjs config/test-audit-callbacks.cjs
node --test config/test-validate-table-evidence.cjs
node --test config/test-fast-callbacks.cjs
node config/test-check-generated.cjs
node config/verify-game.cjs --full
```

See [offline inspection](config/tools/README.md). Never publish decoded images,
game source, original data, user saves or development binaries in this repo.

Each build checks all expected file lengths and the exact XEX SHA-256 against
`config/game-revision.json`. The optional `--full` check rereads every asset hash.
Different revisions require fresh inspection and callback evidence.
See [callback review](config/CALLBACK-AUDIT.md) for read-only batch proposals.
The opt-in [checked local iteration path](config/fast-callbacks.md) is available
for supported small repairs; normal generation is required before validation.

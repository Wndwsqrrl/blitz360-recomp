# Building

Windows 10/11 x64. The build needs your own copy of the game: the recompiler reads its
`default.xex`, which is why there is no CI.

## Requirements

- Visual Studio 2022 or newer with the **Desktop development with C++** workload and
  **C++ Clang Compiler for Windows**. CMake 3.25+ and Ninja come with Visual Studio.
- Git and Node.js (the build checks the game files and the generated code with Node scripts).
- .NET 8 SDK or newer (for the launcher only).
- Your NFL Blitz XBLA package (title ID `58411235`).

Run all build commands from an **x64 Native Tools / Developer PowerShell** for Visual Studio,
with Clang on `PATH`, e.g. `$env:PATH = "C:\Program Files\LLVM\bin;$env:PATH"`.

## 1. Build the ReXGlue SDK

The port is built against ReXGlue `c94f5ebdcb3c9d1a460ca48e04f9758448f8d518` (v0.10.0) with
the five patches in [patches/rexglue](patches/rexglue/README.md), applied in order:

```
git clone --recursive https://github.com/rexglue/rexglue-sdk.git
cd rexglue-sdk
git checkout c94f5ebdcb3c9d1a460ca48e04f9758448f8d518
git submodule update --init --recursive
git apply <this-repo>/patches/rexglue/0001-input-system-lock.patch
git apply <this-repo>/patches/rexglue/0002-input-pulse.patch
git apply <this-repo>/patches/rexglue/0003-texture-mip-layout.patch
git apply <this-repo>/patches/rexglue/0004-vector-pack-alias.patch
git apply <this-repo>/patches/rexglue/0005-preserve-manifest-stamp.patch
```

Then configure, build and install it as described in
[patches/rexglue/README.md](patches/rexglue/README.md#november-2026-rebuild-candidate)
(Clang, Ninja, `-march=x86-64-v2`). Patch 0003 fixes garbled jersey numbers; 0004 must be
applied before generating code.

**Symlinks:** some SDK submodules contain symlinks (e.g. `thirdparty/libmspack`). If Git has
`core.symlinks=false` (the Windows default without Developer Mode), they check out as one-line
text files and the build fails on files such as `lzxd.c`. Enable Developer Mode and clone with
`git -c core.symlinks=true clone ...`, or replace each such file with a copy of its target.

## 2. Add the game files

Unpack the XBLA package so that `default.xex` ends up at `game/extracted/default.xex`. The
`game/` folder is ignored by Git. Either use the launcher (step 5) and copy its `game` folder,
or the included importer, which checks every data block of the package:

```
node config/extract-stfs.cjs --extract "<package>" game/extracted.partial
```

Rename `game/extracted.partial` to `game/extracted` once it succeeds. Every build checks the
files' sizes and the XEX hash against [config/game-revision.json](config/game-revision.json);
`node config/verify-game.cjs --full` checks every file's hash. Other revisions of the game are
not supported.

## 3. Build the game

```
cmake --preset win-amd64-release "-DCMAKE_PREFIX_PATH=<sdk-install>"
cmake --build --preset win-amd64-release
```

The first build runs the recompiler, which writes about 370 MB of C++ to `generated/default/`,
then compiles it, which takes about 15 minutes. The result is
`out/build/win-amd64-release/blitz360.exe` with its DLLs and `blitz360.toml`. It finds
`game/extracted` on its own; pass `--game_data_root=<folder>` to use another copy.

Every build copies the tracked `blitz360.toml` next to the executable, replacing local edits
there; keep personal settings (such as `d3d12_adapter`) in a separate file and copy them back.

## 4. Run the checks

```
node --test config/test-extract-stfs.cjs config/test-verify-game.cjs config/test-audit-callbacks.cjs config/test-validate-table-evidence.cjs config/test-fast-callbacks.cjs config/test-check-manual-functions.cjs config/test-focused-callbacks.cjs config/test-package-portable.cjs
node config/test-check-generated.cjs
```

## 5. Build the launcher

```
dotnet publish launcher -c Release -r win-x64 --self-contained -p:PublishSingleFile=true -p:EnableCompressionInSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -o out/launcher
```

`out/launcher/NFL Blitz Launcher.exe` unpacks a package (or copies an extracted folder) into a
`game` folder next to itself and checks all eight files' SHA-256 against the supported revision
before it replaces an existing setup. `--prepare --game=<package or folder>` does the same
without a window, printing `progress <0..1> <text>` lines, for
[RecompLauncher](https://recomplauncher.com).

## 6. Assemble a release

Record the build in a receipt (the format is in `config/package-portable.cjs`: SDK commit,
patches, compiler and each binary's size and SHA-256), commit everything, then:

```
node config/package-portable.cjs --version v0.1.0 --receipt <candidate-receipt.json>
```

This writes `out/release/blitz360-recomp-v0.1.0-win64.zip` and its `.sha256`. The ZIP holds
one `blitz360/` folder with:

- `blitz360.exe`, `rexruntime.dll`, `rexgpu-xenos.dll` (refused unless they match the receipt)
- `NFL Blitz Launcher.exe`
- the tracked `blitz360.toml`, never the build-local copy
- `recomplauncher.json`, `README.txt` and `SOURCE.txt` from `dist/`
- the four Visual C++ runtime DLLs the binaries import, copied app-local
- `licenses/` (from `dist/licenses/`, plus `LICENSE` as `licenses/blitz360.txt`)
- `SHA256SUMS.txt` for every file

It refuses uncommitted tracked changes, so `SOURCE.txt` always names the shipped source.
Nothing from `game/` or `generated/` is ever included. `rexruntime.dll` contains FFmpeg and
libmspack under the LGPL 2.1; see [THIRD_PARTY.md](THIRD_PARTY.md).

## What's in this repository

| Path | Purpose |
|---|---|
| `blitz360_manifest.toml` | ReXGlue project manifest: which XEX to recompile, and the function lists below |
| `config/*-functions.toml` | Functions the recompiler's analysis misses, each with recorded evidence |
| `blitz360.toml` | Runtime settings, copied next to the executable |
| `src/` | The app class, the achievements overlay hook, timer setup and missing kernel exports |
| `launcher/` | The launcher (C#, .NET 8) |
| `config/` | Game revision, importer, packager, and the generation and evidence checks |
| `patches/rexglue/` | Fixes the port needs in ReXGlue |
| `dist/` | Player README, RecompLauncher manifest and license texts shipped with releases |
| `docs/` | Test record, mode coverage and development history |

The recompiler's generated C++ (`generated/default/`) is built locally and never committed.

## Advanced: callback evidence and iteration

Game-specific function entries must come from this image, never another title. See
[callback review](config/CALLBACK-AUDIT.md) for read-only batch proposals and
[offline inspection](config/tools/README.md). After generation,
`node config/check-manual-functions.cjs` checks the manually reviewed function extents against
the decoded image. Two opt-in iteration paths, the
[checked local iteration path](config/fast-callbacks.md) and the
[focused SDK emitter](config/focused-callbacks.md), are off by default and mutually exclusive;
a normal build is required before any result counts.

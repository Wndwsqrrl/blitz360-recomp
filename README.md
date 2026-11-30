# NFL Blitz Recomp

<p align="center">
  <img src="launcher/assets/blitz-logo.png" alt="NFL Blitz" width="520"><br>
  <sub>NFL Blitz logo © 2012 Electronic Arts. NFL and EA SPORTS marks are the property of their owners.</sub>
</p>

<p align="center">
  <a href="https://github.com/Wndwsqrrl/blitz360-recomp/releases/latest"><img src="https://img.shields.io/github/v/release/Wndwsqrrl/blitz360-recomp?include_prereleases&style=for-the-badge&label=Download&logo=windows&logoColor=white&color=c8202c" alt="Download"></a>
  <a href="https://github.com/Wndwsqrrl/blitz360-recomp/releases"><img src="https://img.shields.io/github/downloads/Wndwsqrrl/blitz360-recomp/total?style=for-the-badge&label=downloads&color=c8202c" alt="Downloads"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-c8202c?style=for-the-badge" alt="License: MIT"></a>
</p>

<p align="center">
  <a href="https://recomplauncher.com/game/blitz360-recomp"><picture><source media="(prefers-color-scheme: dark)" srcset="https://recomplauncher.com/assets/press/launcher/badge-light.svg"><img alt="Get it on RecompLauncher" src="https://recomplauncher.com/assets/press/launcher/badge-dark.svg" height="48"></picture></a>
</p>

A native Windows PC port of the Xbox 360 arcade football game **NFL Blitz** (Xbox Live Arcade,
2012), made by **static recompilation** with [ReXGlue](#acknowledgements): the original PowerPC
game code is translated ahead of time into C++ and compiled into a native x64 program that runs
on a Xenia-derived runtime. No emulator is involved. You supply the game data from your own copy.

| Game | Title ID | Status |
|------|----------|--------|
| **NFL Blitz** | `58411235` | ▶️ Playable: menus to full Play Now matches, achievements, keyboard or controller |

> ⚠️ **v0.1.0 is the first release.** Full exhibition matches play from kickoff to the final
> stats, but expect rough edges; see [Known issues](#known-issues).

## Screenshots

<p align="center">
  <img src="docs/images/launcher.png" alt="The launcher" width="640"><br>
  <sub>The launcher sets the game up from your copy and keeps your display settings.</sub>
</p>

## Contents

- [Quick start](#quick-start) · [What's in the download](#whats-in-the-download) · [Requirements](#requirements)
- [Getting your game files](#getting-your-game-files) · [Controls](#controls) · [Launcher](#launcher)
- [Achievements](#achievements) · [Reporting issues](#reporting-issues) · [Known issues](#known-issues)
- [Building from source](#building-from-source) · [Repository layout](#repository-layout)
- [Acknowledgements](#acknowledgements) · [Legal](#legal)

---

## Quick start

1. **Download** `blitz360-recomp-v0.1.0-win64.zip` from
   [Releases](https://github.com/Wndwsqrrl/blitz360-recomp/releases) and unzip it anywhere.
2. **Get your game file.** Put your NFL Blitz Xbox Live Arcade package next to the
   `blitz360` folder (see [Getting your game files](#getting-your-game-files)).
3. **Run `NFL Blitz Launcher.exe`** and select **▶ PLAY**. The first time, it unpacks your
   package and checks every file against the version this port was made from.
4. Play.

Prefer a launcher that handles everything?
[RecompLauncher](https://recomplauncher.com/game/blitz360-recomp) installs and sets it up for you.

## What's in the download

- **Included:** the launcher, the recompiled game (`blitz360.exe`) with the ReXGlue runtime
  (`rexruntime.dll`, `rexgpu-xenos.dll`), its settings file (`blitz360.toml`), the Visual C++
  runtime it needs, and license notices.
- **Not included:** any game data. Players, stadiums, textures, audio, commentary and everything
  else the game loads come from your own copy. The executable does nothing without it.

## Requirements

- Windows 10 or 11, 64-bit
- A CPU with SSE4.2 (Intel Core 1st gen or newer, AMD FX or newer, any Ryzen)
- A Direct3D 12 graphics card
  - **Laptops with two GPUs:** the game asks for the high-performance (discrete) GPU. If it
    still runs on the built-in one, pick your graphics card in the launcher.
- About 2.1 GB of disk space (release plus your unpacked game)
- Your own copy of NFL Blitz for Xbox 360 (below)

## Getting your game files

NFL Blitz is an Xbox Live Arcade package (STFS). Copy it from your Xbox 360's storage: it is the
file with a long hex name inside a `58411235\000D0000\` folder, under `Content\`:

```
Content\<profile or 0000000000000000>\58411235\000D0000\<long hex name>
```

Give the launcher that file, the folder it is in, or a folder you have already extracted with
`default.xex` in it. The port was recompiled from the **World** XBLA release; the launcher
checks all eight game files and tells you which one differs if your copy is another version or
damaged.

## Controls

An Xbox controller works as on the console (it has had less testing than the keyboard). On the
keyboard:

| Xbox pad | Keyboard | | Xbox pad | Keyboard |
|----------|----------|-|----------|----------|
| Start | Enter | | Left stick | W A S D |
| A (hike, confirm) | Space | | X | L |
| B (pass, back) | Backspace | | Y | P |
| RT / LT | E / Q | | Achievements | F7 |

In a match, **Pause → Help and Options → Controls** shows the full play controls.

## Launcher

`NFL Blitz Launcher.exe` gets you playing:

- **Setup:** unpacks your package (or copies an extracted folder) into a `game` folder and
  checks every file. A failed or cancelled setup never touches a working one.
- **Options:** fullscreen or windowed, V-Sync, graphics card (listed by name) and rendering
  scale. They are passed to the game when it starts and remembered next to the launcher.
- **Open logs** and **Open saves** for bug reports and backups.

Details are in [launcher/README.md](launcher/README.md).

## Achievements

Achievements are tracked locally. Open the list with **Achievements** in the
pause menu or **F7** at any time; close it with **A**, **B** or **F7**. Unlocks are saved to
`Documents\blitz360\achievements\`.

## Reporting issues

Found a crash, a freeze, a graphics problem or anything else that seems wrong? Please report it
on the [Issues page](https://github.com/Wndwsqrrl/blitz360-recomp/issues). Check the
[Known issues](#known-issues) first.

1. **Reproduce it if you can**, then close the game.
2. In the launcher, click **Open logs**.
3. **Open a new issue** and include:
   - what you were doing when it happened (menu, teams, quarter...),
   - what you expected and what happened instead (a screenshot or short clip helps),
   - whether it happens every time,
   - your Windows version, CPU, graphics card and driver,
   - the newest log file, attached.

Logs can contain your Windows user name in file paths; edit it out if you like. Please don't
attach game files to an issue.

## Known issues

### Graphics

- **Some menu text can appear broken** now and then.
- **Higher rendering scale (2×) is experimental:** it can stutter and flash black around the
  turbo meter. Native is recommended.

### Modes, online and saves

- **Play Now is the tested mode.** Blitz Gauntlet and the other offline modes have not been
  tested yet.
- **No online play.** Blitz Battles, leaderboards and the store need Xbox Live and EA servers
  that no longer exist.
- **Saves** are written to `Documents\blitz360\` and have had little testing beyond normal play.

### Windows

- **"Windows protected your PC":** the launcher and game aren't code-signed, so SmartScreen
  warns about them. Click **More info**, then **Run anyway**.

## Building from source

You need:

- The [ReXGlue SDK](#acknowledgements) v0.10.0 (commit `c94f5eb`) with the five patches in
  [`patches/rexglue/`](patches/rexglue/README.md) applied. Build and install it.
- Visual Studio 2022 or newer with Clang/LLVM, CMake and Ninja; Node.js; the .NET 8 SDK for the
  launcher
- Your own copy of the game, extracted to `game\extracted\` (git-ignored)

From a Visual Studio developer shell:

```powershell
cmake --preset win-amd64-release "-DCMAKE_PREFIX_PATH=<sdk-install>"
cmake --build --preset win-amd64-release
```

The first build recompiles the game code (PowerPC to C++) into `generated\`, which is never
committed, then compiles it. Full instructions, the launcher build and release packaging are in
[BUILDING.md](BUILDING.md); test results and development history are in [docs](docs/README.md).

## Repository layout

```
src/              The app: achievements overlay, timer, GPU preference, missing kernel exports
config/           Game revision, function lists with evidence, importer, packager and checks
launcher/         NFL Blitz Launcher (C#, .NET 8)
patches/rexglue/  Patches to the ReXGlue SDK this project needs
dist/             Player README, RecompLauncher manifest and license texts for releases
docs/             Test record, mode coverage, release notes and development history
```

## Acknowledgements

- **ReXGlue**: the static PowerPC-to-C++ recompiler and runtime this project is built on.
- **[Xenia](https://xenia.jp/)** (Ben Vanik and contributors): the kernel, GPU (Xenos) and XMA
  audio implementations the runtime derives from, under the BSD license.
- The [3 on 3 NHL Arcade](https://github.com/Wndwsqrrl/3on3NHL-recomp) and Madden ports, which
  this project's structure, setup and tools come from.
- **EA Sports** and **Midway**: the original *NFL Blitz*.

## Legal

This is an unofficial fan project for preservation and research. It is **not affiliated with,
endorsed by or sponsored by** Electronic Arts, the National Football League, the NFL Players
Association or Microsoft.

The release executable contains program code automatically recompiled from the game's original
`default.xex`. It contains **no game data**: graphics, models, audio, commentary and text are
loaded from the copy you supply, and the executable does nothing without it. To use this
project you need your own legally obtained copy of the game. The source repository contains no
game code or data. If you are a rights holder with a concern, please open an issue.

NFL Blitz, the NFL shield, team names and logos, and EA SPORTS are the property of their
respective owners.

This project's own code (the recompilation configuration, launcher, tools and SDK patches) is
released under the [MIT License](LICENSE). It builds on BSD-licensed code from Xenia and the
ReXGlue runtime, which remain under their own licenses.

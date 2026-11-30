# NFL Blitz – PC Port

[![Latest release](https://img.shields.io/github/v/release/Wndwsqrrl/blitz360-recomp?label=release&include_prereleases)](https://github.com/Wndwsqrrl/blitz360-recomp/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Wndwsqrrl/blitz360-recomp/total)](https://github.com/Wndwsqrrl/blitz360-recomp/releases)
[![License: MIT](https://img.shields.io/github/license/Wndwsqrrl/blitz360-recomp)](LICENSE)
![Platform: Windows x64](https://img.shields.io/badge/platform-Windows%20x64-blue)

<a href="https://recomplauncher.com/game/blitz360-recomp"><picture><source media="(prefers-color-scheme: dark)" srcset="https://recomplauncher.com/assets/press/launcher/badge-light.svg"><img alt="Get it on RecompLauncher" src="https://recomplauncher.com/assets/press/launcher/badge-dark.svg" height="48"></picture></a>

A native PC port of **NFL Blitz** (Xbox 360, Xbox Live Arcade, 2012), made by statically
recompiling the original PowerPC executable to C++ with
[ReXGlue](https://github.com/rexglue/rexglue-sdk). No emulator at runtime.

> **Early release.** Offline Play Now matches are the tested path. See
> [what works](#features) and [known issues](#known-issues).

## Quick start

You need your own copy of the game's Xbox Live Arcade package (title ID `58411235`).
This repository and its releases contain **no game data**.

1. Download the [latest release](https://github.com/Wndwsqrrl/blitz360-recomp/releases/latest)
   and unzip it.
2. Put your XBLA package next to it: the file inside `58411235\000D0000\`, or the whole
   `58411235` folder.
3. Run `NFL Blitz Launcher.exe`, click **Set up game**, then **Play**.

Setup unpacks the package and checks every file against the one supported version of the
game, so a damaged copy or a different version is caught before you play.
[RecompLauncher](https://recomplauncher.com/game/blitz360-recomp) can do all of this for you.

## System requirements

| | |
|---|---|
| OS | Windows 10 or 11, 64-bit |
| CPU | x86-64 with SSE4.2 (Intel Core 1st gen / 2008 or newer, AMD FX / 2011 or newer, any Ryzen); AVX not needed |
| GPU | Direct3D 12 support |
| Memory | 4 GB RAM |
| Disk | About 2.1 GB (release plus unpacked game) |
| Game | Your own NFL Blitz XBLA package |

Tested on an NVIDIA GeForce RTX 4050 Laptop GPU.

## Features

| | Status |
|---|---|
| Title, menus, team select and stadium intros | ✅ |
| Full Play Now matches: kickoffs, scoring, halftime, final stats | ✅ |
| Pause menu: controls, How To Play, audio settings, credits, instant replay | ✅ |
| Achievements (pause menu item and **F7** overlay, saved between sessions) | ✅ |
| Readable jersey names and numbers | ✅ |
| Launcher that sets the game up and checks your copy | ✅ |
| Keyboard controls | ✅ |
| Xbox controllers | 🚧 less tested |
| Blitz Gauntlet and other modes | 🚧 not fully tested |
| Higher internal resolution | 🚧 stutters, turbo-meter flashing |
| Online play, leaderboards, store | ❌ not available |

## Controls

Xbox controllers work as on the console. On the keyboard:

| Key | Button | | Key | Button |
|---|---|---|---|---|
| Enter | Start / pause | | W A S D | Left stick |
| Space | A (hike, confirm) | | L | X |
| Backspace | B (pass, back) | | P | Y |
| E / Q | Right / left trigger | | F7 | Achievements |

In a match, **Pause > Help and Options > Controls** shows the full play controls.

## Known issues

- Some menu text can appear broken now and then.
- Higher internal resolution (`draw_resolution_scale_x/y`) causes stutters and black
  flashing around the turbo meter. Use the default 1×.
- Online features (Blitz Battles, leaderboards, the store) need Xbox Live and EA servers
  that are gone.

## Troubleshooting

**"Windows protected your PC" when starting the launcher or game.** The executables aren't
code-signed, so Windows SmartScreen warns about them. Click **More info**, then **Run anyway**.

**The game runs slowly on a laptop.** It may be on the built-in graphics chip. The log's
first lines name the graphics card in use. Add `d3d12_adapter = 1` to `blitz360.toml`
(or pick **Second** under Graphics card in RecompLauncher).

**Setup says the copy is not the supported version.** The port is built for one revision
of the game; an update, another region or a damaged file will not work. The message names
the file that differs.

**Where things are kept.** Settings: `blitz360.toml` next to the game (command-line flags
override it). Achievements, saves and shader cache: `Documents\blitz360\`. Logs: the `logs`
folder next to the game.

## Building

See [BUILDING.md](BUILDING.md). The build needs the ReXGlue SDK with the fixes in
[patches/rexglue](patches/rexglue/README.md), and your own copy of the game. Test results
and development history are in [docs](docs/README.md).

## Credits

Built on [ReXGlue](https://github.com/rexglue/rexglue-sdk), which includes code derived from
the [Xenia](https://xenia.jp) Xbox 360 emulator. The launcher and project structure come from
the [3 on 3 NHL Arcade](https://github.com/Wndwsqrrl/3on3NHL-recomp) and Madden ports.
Third-party software is listed in [THIRD_PARTY.md](THIRD_PARTY.md).

## License

MIT for the code in this repository; see [LICENSE](LICENSE). NFL Blitz and all of its assets
are the property of Electronic Arts. This project is not affiliated with or endorsed by EA or
the NFL.

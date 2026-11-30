# Launcher

`NFL Blitz Launcher.exe` (C#, .NET 8, Windows Forms) sets the game up from the player's own
copy and starts it. It is adapted from the
[3 on 3 NHL Arcade launcher](https://github.com/Wndwsqrrl/3on3NHL-recomp/tree/main/launcher).

## Setup

**Set up game** (or `--prepare --game=<input>`) accepts:

- the XBLA package: the file inside `58411235\000D0000\`;
- a folder containing it: searched up to four levels deep for a package with title ID
  `58411235`;
- an already extracted folder with `default.xex`: only the eight files of the supported
  revision are copied.

The files are unpacked or copied into `game.partial`, then every one is checked by size and
SHA-256 against [config/game-revision.json](../config/game-revision.json), which is embedded in
the launcher. Only then does `game.partial` replace `game`, so a failed, cancelled or wrong copy
never breaks a working setup. `game.source` records which copy `game` came from; running setup
again with the same copy finishes at once.

## `--prepare` for RecompLauncher

Windowless; prints `progress <0..1> <text>` lines and exits with:

| Code | Meaning |
|---|---|
| 0 | Set up, or already set up from this copy |
| 1 | Unexpected error |
| 2 | No `--game` given |
| 3 | Not an Xbox 360 package, not NFL Blitz, or no package found in the folder |
| 4 | Unpacked, but a file is missing or does not match the supported revision |

[dist/recomplauncher.json](../dist/recomplauncher.json) tells RecompLauncher to run it and then
start `blitz360.exe --user_data_root={data}`.

## Files

| File | Purpose |
|---|---|
| `GameSetup.cs` | Unpack or copy, verify, and swap in the `game` folder; shared by both modes |
| `StfsPackage.cs` | Reads files out of an Xbox 360 STFS package (from the NHL launcher) |
| `LauncherForm.cs` | The window: package path, Set up game, Play |
| `Prepare.cs` | `--prepare` mode |

Build it with the `dotnet publish` command in [BUILDING.md](../BUILDING.md#5-build-the-launcher).

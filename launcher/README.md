# Launcher

`NFL Blitz Launcher.exe` (C#, .NET 8, Windows Forms) sets the game up from the player's own
copy, keeps their display choices and starts the game. Setup comes from the
[3 on 3 NHL Arcade launcher](https://github.com/Wndwsqrrl/3on3NHL-recomp/tree/main/launcher);
the window follows the Pro Yakyuu Spirits 3 launcher.

![The launcher](../docs/images/launcher.png)

## Window

- **Your game:** the XBLA package (the file inside `58411235\000D0000\`), the folder holding
  it (searched four levels deep), or an already extracted folder with `default.xex`. A package
  next to the launcher is found on its own.
- **Display**, **V-Sync**, **Graphics card** and **Rendering scale** become game flags:
  `--fullscreen=false`, `--vsync=false`, `--d3d12_adapter=<n>` and
  `--draw_resolution_scale_x/y=2`. Choices at their defaults add nothing, so `blitz360.toml`
  applies. Graphics cards are listed by name in DXGI order, the same index the game uses.
- **▶ PLAY** sets the game up first when needed (first run, or a different copy), with
  progress and **Cancel setup**, then starts it and watches it: Play is disabled while the
  game runs, and a non-zero exit is reported with a pointer to the logs.
- **Open logs** opens `logs\` next to the game; **Open saves** opens `Documents\blitz360\`.
- Choices are remembered in `launcher-settings.json` next to the launcher (the release is
  portable).

## Setup

The files are unpacked or copied into `game.partial`, then every one is checked by size and
SHA-256 against [config/game-revision.json](../config/game-revision.json), which is embedded in
the launcher. Only then does `game.partial` replace `game`, so a failed, cancelled or wrong copy
never breaks a working setup. `game.source` records which copy `game` came from; setting up
again from the same copy finishes at once.

## Command line

| Command | Purpose |
|---|---|
| `--prepare --game=<input>` | Windowless setup for [RecompLauncher](https://recomplauncher.com); prints `progress <0..1> <text>` lines |
| `--list-gpus` | Prints each graphics card's `d3d12_adapter` index and name |
| `--test-cancel <input>` | Starts a setup, cancels it part-way and checks nothing is left behind (exit 0 = passed) |
| `--preview <png>` | Renders the window to an image without showing it |

`--prepare` exit codes:

| Code | Meaning |
|---|---|
| 0 | Set up, or already set up from this copy |
| 1 | Unexpected error |
| 2 | No `--game` given |
| 3 | Not an Xbox 360 package, not NFL Blitz, or no package found in the folder |
| 4 | Unpacked, but a file is missing or does not match the supported revision |

[dist/recomplauncher.json](../dist/recomplauncher.json) tells RecompLauncher to run `--prepare`
and then start `blitz360.exe --user_data_root={data}` with its own display settings.

## Files

| File | Purpose |
|---|---|
| `LauncherForm.cs` | The window |
| `BrandHeader.cs` | The title banner |
| `GameSetup.cs` | Unpack or copy, verify, and swap in the `game` folder; shared by the window and `--prepare` |
| `StfsPackage.cs` | Reads files out of an Xbox 360 STFS package (from the NHL launcher) |
| `GraphicsAdapters.cs` | Lists graphics cards through DXGI |
| `LauncherSettings.cs` | Remembered choices and the game flags they produce |
| `Prepare.cs` | `--prepare` mode |
| `assets/blitz-logo.png` | The game's title logo with its background removed; see `assets/NOTICE.txt` |

Build it with the `dotnet publish` command in [BUILDING.md](../BUILDING.md#5-build-the-launcher).

# Third-party software

Built with [ReXGlue](https://github.com/rexglue/rexglue-sdk), including code derived from
Xenia. License texts are in [dist/licenses](dist/licenses) and ship in every release's
`licenses` folder.

| Component | Where | License |
|---|---|---|
| ReXGlue, Xenia-derived code | `rexruntime.dll`, `rexgpu-xenos.dll`, `blitz360.exe` | BSD 3-Clause |
| FFmpeg | statically in `rexruntime.dll` | LGPL 2.1 |
| libmspack | statically in `rexruntime.dll` | LGPL 2.1 |
| SDL 3 | statically in `rexruntime.dll` | zlib |
| Dear ImGui, spdlog, fmt, o1heap, toml++, SIMDe | in the runtime | MIT |
| xxHash | in the runtime | BSD 2-Clause |
| UTF8-CPP | in the runtime | Boost |
| .NET runtime | bundled in `NFL Blitz Launcher.exe` (self-contained) | MIT, with the notices in `dotnet-ThirdPartyNotices.txt` |
| Microsoft Visual C++ runtime | `msvcp140*.dll`, `vcruntime140*.dll` | Microsoft Visual Studio redistribution terms; redistributed unmodified |

## LGPL components

`rexruntime.dll` contains FFmpeg and libmspack. To use modified versions, rebuild
`rexruntime.dll` from the ReXGlue source named in the release's `SOURCE.txt` (SDK commit,
patches in [patches/rexglue](patches/rexglue/README.md) and compiler), following
[BUILDING.md](BUILDING.md), and replace the DLL in the release folder; `blitz360.exe` loads it
dynamically.

## Game

NFL Blitz, its original executable and its assets belong to Electronic Arts. Releases contain
neither the original executable nor any game data; `blitz360.exe` is the native recompilation,
and players supply their own copy of the game, which the launcher checks and unpacks locally.

# Release readiness

Checklist for publishing a release. Evidence for each item is in [TESTING.md](TESTING.md).
Any change to `blitz360.exe` or the runtime DLLs restarts the gameplay checks, so freeze the
candidate first.

## v0.1.0

Built from ReXGlue `c94f5eb` with patches 0001–0005 (the historical `7c2666d` SDK commit can
no longer be fetched). Generated game code is identical to the November 5 candidate.

**Build and package**

- [x] Reproducible SDK revision, patch set and build instructions ([BUILDING.md](../BUILDING.md)).
- [x] Normal generation, generated-code checks and Release build, iteration options off.
- [x] Runtime dependencies audited: only Windows 10/11 system DLLs plus the four Visual C++
      runtime DLLs, which ship app-local. D3D12, D3D12Core, D3DCompiler_47 and dxilconv
      load from System32.
- [x] Launcher: unpacks or copies the game, checks all eight files' SHA-256, keeps an
      existing setup on failure; `--prepare` exit codes for RecompLauncher. Tested on the
      real package, its folder, an extracted folder, a re-run, a non-package file and a
      damaged copy.
- [x] Release layout, notices, `SOURCE.txt` and checksums from `config/package-portable.cjs`.
- [ ] Release ZIP built from the frozen candidate and committed source, contents inspected.

**Gameplay on the frozen candidate**

- [ ] Three consecutive fresh launches, each a complete Play Now match through final stats
      and back to the main menu. An earlier build passed once (test 36); this candidate: 0/3.
- [ ] Hands-on passing, movement, tackling and pause/resume, keyboard and controller.
- [x] Achievements: pause menu item opens the overlay, A/B/F7 close it; unlocks written to
      `Documents\blitz360\achievements`.
- [ ] Audible music, commentary and effects; audio settings kept after a restart.
- [ ] Saved data kept after a restart (the game writes a `PROFILE-BLITZ` save).
- [ ] Jersey numbers (including single digits) on several teams; menu text frequency.
- [ ] Loading time with the 1 ms timer; rough FPS with CPU, GPU, driver and resolution.

**Installation**

- [ ] Fresh install from the ZIP on a second Windows PC without development tools:
      launcher setup, Play, and a match.
- [ ] RecompLauncher: setup through `--prepare`, start, Saves and Logs buttons.

## Decisions

- The release follows the other recomp projects: it ships `blitz360.exe` and
  `license_mask = 1` (full version instead of the trial, which stops at halftime) in the
  tracked settings. Players supply their own copy of the game; no game data ships.
- Play Now is the supported mode; the README lists the others as not fully tested.

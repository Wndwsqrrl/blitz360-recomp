NFL Blitz (Xbox 360) recompilation - private Windows test build
Build: {{LABEL}} ({{DATE}})

This is an experimental, unofficial test build for invited testers. It is not a
finished release. It contains no game data: you must supply files from your own
copy of NFL Blitz (Xbox Live Arcade, 2012). This project is not affiliated with
Electronic Arts or the NFL.

REQUIREMENTS
  - Windows 10 or 11, 64-bit
  - A DirectX 12 graphics card with current drivers
  - A 64-bit CPU with SSE4.2 (any Intel/AMD CPU from roughly 2011 onward)
  - About 2 GB free disk space for the game files

  Everything else is included. If Windows reports a missing MSVCP140 or
  VCRUNTIME140 DLL anyway, install Microsoft's "Visual C++ Redistributable
  for Visual Studio 2015-2022 (x64)".

1. ADD YOUR GAME FILES
  Put these eight files directly in the "game" folder next to blitz360.exe:

    default.xex          ArcadeInfo.xml
    qkl_boot.ast         qkl_fe2ig.ast       qkl_interface.ast
    qkl_misc.ast         qkl_ram.ast         qkl_stream.ast

  If you only have the original XBLA package file, it can be unpacked with the
  included importer, which needs Node.js (https://nodejs.org) installed. Open a
  terminal in this folder and run:

    node tools\extract-stfs.cjs --extract "C:\path\to\your\package" game-import

  Then move the eight files from "game-import" into "game".

2. CHECK THE FILES
  Double-click Verify-GameFiles.cmd. It checks the size and SHA-256 of all
  eight files against the one game revision this build supports. Other
  revisions will not work. The check reads ~2 GB and can take a minute.

3. PLAY
  Run blitz360.exe.

  Keyboard: Enter = Start/pause    Space = A (hike, confirm)
            Backspace = B (pass, back)    W/A/S/D = move
            L = X    P = Y    E / Q = right / left trigger
  An Xbox-compatible controller should also work, but has had less testing.
  In-game, Pause > Help and Options > Controls shows the play controls.

  Achievements: choosing Achievements in the game, or pressing F7 at any
  time, opens the achievements list. Close it with A or B (Space or
  Backspace on the keyboard) or F7. The game ignores other input while it
  is open.
  Unlocks are saved automatically.

SETTINGS
  blitz360.toml next to the exe holds the settings. On laptops with two
  graphics chips, if the game runs on the integrated GPU, add a line
      d3d12_adapter = 1
  (0 is the first adapter Windows lists, 1 the second.) Close the game before
  editing the file.

WHERE THINGS ARE KEPT
  Logs:          logs\ next to blitz360.exe
  Cache/saves:   Documents\blitz360\
  Deleting the folder removes the program. Documents\blitz360 can be deleted
  separately to reset the cache and saved data.

KNOWN ISSUES IN THIS BUILD
  - Some menu/UI text can appear broken intermittently.
  - Play Now (exhibition) is the tested mode. Blitz Gauntlet and other modes
    have not been verified. Online features, leaderboards and purchases are not
    supported; do not use them.
  - Save/progress persistence and multiple controllers are not yet verified.
  - Expect occasional crashes or exits. Performance has not been measured.

REPORTING RESULTS
  Please report: your CPU, GPU, driver version and Windows version; what you
  did; what happened; and attach the newest file from the logs folder.
  Useful findings: whether a full match finishes to the postgame stats, whether
  music, commentary and effects are audible, whether passing feels responsive,
  any visual problems (jersey numbers, text), slowdowns and crashes.

LICENSES AND SOURCE
  See the licenses folder and SOURCE.txt. SHA256SUMS.txt lists every file
  in this package. Executable SHA-256: {{EXE_SHA256}}

NFL Blitz - PC port ({{VERSION}})
=================================

This is a native PC port of NFL Blitz (Xbox 360, Xbox Live Arcade, 2012). It contains no
game data: you need your own copy of the game's Xbox Live Arcade package.

Setup
-----
1. Unzip this folder anywhere.
2. Put your XBLA package next to it. That is the file inside
   58411235\000D0000\ (its name is a long string of letters and digits).
   You can copy the whole "58411235" folder in, or pick the file with Browse.
3. Run "NFL Blitz Launcher.exe" and click PLAY. The first time, it checks the
   package is NFL Blitz, unpacks it into a "game" folder and checks every file
   against the supported version of the game. You can cancel at any time.
4. Afterwards PLAY starts the game straight away. You can also start blitz360.exe
   directly.

You can also add this folder to RecompLauncher, which does the same setup for you.

Controls
--------
Xbox controllers work. Keyboard:
  Enter = Start/pause    Space = A (hike, confirm)    Backspace = B (pass, back)
  W/A/S/D = move    L = X    P = Y    E / Q = right / left trigger
In a match, Pause > Help and Options > Controls shows the play controls.

Achievements
------------
Choose Achievements in the pause menu, or press F7, to see them. Close the list with
A or B (Space or Backspace) or F7. Unlocks are saved automatically.

Settings
--------
The launcher sets fullscreen or windowed, V-Sync, the graphics card and the
rendering scale, and remembers them. On a laptop with two graphics chips, if the
game runs slowly, choose your faster graphics card there.
blitz360.toml next to the game holds the other settings; command-line flags
override it.

Where things are kept
---------------------
Logs: the logs folder next to the game. Achievements, saves and the shader cache:
Documents\blitz360\.

Known issues
------------
- Play Now (exhibition) is the tested mode. Blitz Gauntlet and the other modes have
  not been fully tested. Online play, leaderboards and the store are not available.
- Some menu text can appear broken now and then.
- Higher internal resolution (draw_resolution_scale_x/y) causes stutters and black
  flashes around the turbo meter.
- Windows SmartScreen may warn that the launcher or game is unrecognized, because the
  files are not code-signed. Click "More info", then "Run anyway".

Reporting a problem: include your Windows version, CPU, graphics card and driver, what
you did and what happened, and the newest file from the logs folder.

Licenses are in the licenses folder; SOURCE.txt says what this build was made from.
Game executable SHA-256: {{EXE_SHA256}}
This project is not affiliated with or endorsed by Electronic Arts or the NFL.

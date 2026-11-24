# NFL Blitz Recompiled

An experimental Windows x64 recompilation of NFL Blitz (2012) for Xbox 360,
built with [ReXGlue](https://github.com/rexglue/rexglue-sdk). You need the
supported Xbox Live Arcade game files from your own copy.

## Baseline prerelease

The proposed `v0.1.0-baseline` prerelease focuses on offline Play Now at 1×
internal resolution and 60 Hz guest timing. The baseline includes the jersey
mipmap fix and keeps GPU resolve readback disabled to avoid the slowdown seen
with full readback.

- An earlier Windows build completed all four quarters, showed final statistics,
  and returned to the main menu. The newer candidate has reached the main menu
  and still needs a full match on the exact build selected for packaging.
- The mipmap fix made jersey names and numbers readable in the gameplay and
  replay views tested. Intermittent menu text corruption remains open.
- Upscaling is in development. The 2× test showed stutters and intermittent
  black flashing around the turbo meter. Higher refresh rates are experimental,
  with 120/144 FPS still unverified.
- Other modes, controller coverage, audio, save persistence, and installation on
  a second Windows PC need more testing. Online play is outside this baseline.

The baseline is currently in private testing. See the
[baseline release notes](docs/BASELINE.md) and [test record](docs/TESTING.md)
for the candidate and its validation status.

## Build from source

Follow the [Windows build guide](BUILDING.md) to import and verify the supported
XBLA package, prepare the pinned SDK, and generate and build the executable.
The Release executable is created at `out/build/win-amd64-release/blitz360.exe`.

Game packages, extracted assets, generated game code, local builds, and test
archives stay in ignored directories. Keep personal settings, logs, caches,
and saves local.

## Repository layout

```text
BUILDING.md         Windows import and build instructions
src/                Native host application
config/             Game revision manifest, importer, codegen inputs and checks
patches/rexglue/    SDK compatibility patches and version notes
docs/               Release readiness, testing and development history
dist/licenses/      Third-party license notices
launcher/           Placeholder for a future launcher
game/               Local XBLA package and extracted files (ignored)
generated/          Local generated code (only build glue is tracked)
out/                Local builds, diagnostics and test packages (ignored)
```

See the [documentation index](docs/README.md) for setup, testing and release work.

## Credits and license

Built on ReXGlue, including code derived from Xenia. Project structure and
reusable tools come from the NHL recomp and Madden projects. The project license
covers this repository's own work. NFL Blitz and its game assets retain their
original rights. This project is unaffiliated with Electronic Arts or the NFL.
See the [project license](LICENSE) and [third-party notices](THIRD_PARTY.md).

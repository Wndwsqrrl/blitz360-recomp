# Third-party software

Built with [ReXGlue](https://github.com/rexglue/rexglue-sdk), including code derived
from Xenia. Preserved license texts are in [dist/licenses](dist/licenses).
The private portable test package (`config/package-portable.cjs`) ships these
notices, `SOURCE.txt` with the exact SDK commit, patches and compiler, and the
app-local Microsoft Visual C++ runtime DLLs the binaries import. No public player
release has been produced.

The SDK includes FFmpeg and libmspack (LGPL), SDL (zlib), Dear ImGui, spdlog,
fmt, o1heap, toml++, SIMDe (MIT), xxHash (BSD), and UTF8-CPP (Boost).
Inherited .NET notices are retained for potential launcher work; a .NET
launcher is not implemented here.

FFmpeg/libmspack replacement and relinking requirements, exact dependency
revisions, SDK patches and runtime source/build instructions must accompany
any distributed package. Preserved notices alone do not establish completeness.
Original game assets and executables are not distributed here.

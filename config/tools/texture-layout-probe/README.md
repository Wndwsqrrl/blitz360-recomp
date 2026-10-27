# Runtime texture-layout probe

Windows x64 diagnostic using synthetic dimensions only; no game data or graphics
device is needed. It explicitly loads the selected runtime DLL and calls its
exported texture-layout function. The export signature is pinned to ReXGlue
0.10.0.3-dev.g7c2666d; an absent export or loader failure is an error, not a pass.

In a Visual Studio x64 developer shell with Clang and the installed SDK headers:

```powershell
clang++ -std=c++23 -O2 -march=x86-64-v2 -DNDEBUG -DREX_PLATFORM_WINDOWS=1 -I '<sdk-install>/include' config/tools/texture-layout-probe/main.cpp -o out/texture-layout-probe.exe
out/texture-layout-probe.exe '<absolute-unpatched-runtime-dll>' baseline
out/texture-layout-probe.exe '<absolute-patched-runtime-dll>' patched
```

The DLL's dependencies must be available beside it or in Windows' normal safe
loader paths. Exit 0 means all checks pass, 1 is a layout mismatch and 2 is a
usage/loader/ABI error. As a negative control, the old runtime must fail when
given `patched`; do not treat that intentional mismatch as an installation error.

There are 156 checks covering RGBA8 and BC2 stacked arrays with 1, 2, 3, 4, 5,
6, 8, 10, 12, 14, 15 and 38 layers, logical layer counts, mip residency extents,
unchanged cube-face spacing and shrinking volume mip depth. A concrete five-layer
128x256 case checks level-two/packed-tail offsets against
[ReXGlue issue 543](https://github.com/rexglue/rexglue-sdk/issues/543):
`0x28000/0x32000` before correction, `0x40000/0x50000` afterward.

This does not validate all tiled-address bounds, texture contents, shaders,
in-game camera distances or performance. Those require separate runtime tests.

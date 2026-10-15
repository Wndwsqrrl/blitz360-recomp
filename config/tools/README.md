# Offline XEX inspection

Optional Windows console helper, independent of the game executable and generated
game code. It uses the installed ReXGlue runtime in tool mode, then loads the
image directly through `XexModule`. It never calls a game entrypoint, DLL attach,
title launch or GPU backend. It does not alter shared SDK source or source game
files, and does not use the title-specific runtime image-dump mechanism.

Build separately in an x64 developer shell with the SDK package on the prefix
path. The helper was built with Windows x64 Clang 22.1.3 and the installed SDK:

```powershell
cmake -S F:/blitz360-recomp/config/tools -B F:/blitz360-recomp/out/build/inspection-tools -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_COMPILER=clang++ -DCMAKE_PREFIX_PATH=F:/tools/rexglue-pr/out/install/win-amd64
cmake --build F:/blitz360-recomp/out/build/inspection-tools
```

Use an explicitly supplied absolute XEX path and a **new directory** under this
project's ignored `out/`. The output parent must already exist. For example:

```powershell
& F:/blitz360-recomp/out/build/inspection-tools/blitz360_dump_xex.exe F:/blitz360-recomp/game/extracted/default.xex F:/blitz360-recomp/out/inspect-default-001
```

The helper refuses an existing output directory, symlink or file. Inside the
new directory it exclusively creates `loaded-image.bin` and `metadata.json`.
Failures leave any partial new output in place; retry with a different name.

The binary is the decoded image laid out at its guest virtual addresses, with
variable imports patched by the SDK. Its file offset zero corresponds to the
reported image base; other file offsets are guest RVAs. It is not the original
on-disc XEX or a distributable PC executable. The JSON records image/code metadata
and PE sections, and gets PDATA location from the authoritative PE exception data
directory rather than assuming the `.pdata` section address is correct. It does
not reuse another title's addresses, callback hints or launch marker.

The XEX's mapped image size is authoritative. A discardable, non-executable PE
section may declare a larger virtual extent than is present in that image. In
that case the helper warns and records both `virtual_size` and the bounded
`mapped_size`, plus `truncated_to_loaded_image`; it never reads the unmapped
tail. Executable and non-discardable section overruns remain hard errors, as do
exception-directory overruns. This follows the PE meaning of
[`IMAGE_SCN_MEM_DISCARDABLE`](https://learn.microsoft.com/en-us/windows/win32/debug/pe-format),
not a general allowance to ignore corrupt live sections. The helper was also
load-tested against this project's `default.xex` without guest execution.

Use only locally owned, trusted game files. The SDK loader is not a sandbox for
malicious binaries. Input and loaded-image sizes are limited to 512 MiB. These
decoded files contain proprietary game material and must remain local/ignored.

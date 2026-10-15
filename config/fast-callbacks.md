# Checked local iteration

The default is `BLITZ360_FAST_CALLBACKS=OFF`. Normal generated builds remain the
verification and distribution path. This opt-in tool reuses the existing normal
module while compiling a small supplemental source file for supported repairs.

It requires the matching XEX, inspection image/metadata, evidence inventory and
actual generated registrations. Select only reviewed missing original callbacks
in `config/fast-callbacks.json`, then:

```powershell
node config/fast-callbacks.cjs
cmake --preset win-amd64-release -DBLITZ360_FAST_CALLBACKS=ON
cmake --build --preset win-amd64-release --parallel 3
```

The complete original evidence checks and generated-code guard run before the
emitter. Changed instructions, stale fingerprints, unsupported patterns,
duplicate/already generated entries and incomplete missing coverage fail closed.
Generated supplemental code stays ignored. Merged mappings live for the app's
entire lifetime and cannot replace original normal mappings.

The first supported repair was the exact six-word member+4, zero-r5,
virtual+12 tail installed in member+40/slot+36 by the original constructor.
Its independent thirteen-word installation proof includes both immediate
function addresses, a safe read-only argument, an actual registered companion,
the full registered PDATA owner and a freshly loaded r7 receiver immediately
before the callback store. Other register/window shapes do not match it.

The exact `addi r3,r3,376; blr` getter is also supported, with independently
constructed table evidence and an actual registered following boundary. Changed
registers, offsets, terminals or reported adjustments are rejected. The emitter
preserves the original 64-bit addition and does not add memory access or calls.

After testing, add accepted function extents to the normal include, empty the
supplemental selection and build with `-DBLITZ360_FAST_CALLBACKS=OFF`. Inspect the
normal emitted bodies and repeat runtime tests. A fast-only result is not a
verified normal player build, and neither build type proves gameplay by itself.

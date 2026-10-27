# Focused original-body testing

Opt-in development builds only. This path asks the same compatible ReXGlue
function emitter to translate a bounded original body without repeating global
discovery. It does not interpret guest code, skip missing logic, replace a normal
registration or establish gameplay coverage. All accepted repairs must later be
folded into normal manifest generation and tested again with both iteration
options disabled.

The local emitter was compared against 67 normal-generated original bodies:
all normalized C++ bodies matched exactly, including complete loops, conditional
returns and external tails. Generation of one packed-record body took about
0.23 seconds; the first focused native build took 17.45 seconds. These are local
measurements, not guaranteed build or gameplay performance.

After the consolidated rebuild, all 223 reviewed normal bodies matched exactly.
The batched CLI emitted 156 bodies in about 0.26 seconds, matching all 147 bodies
from the preceding individual-emission batch. Batches are bounded to 64 functions
and a conservative argument length; each returned body is validated before any
generated output is written. Undecoded `.long`/`.word` comments and unimplemented
instruction markers fail closed. Twelve synthetic native CLI checks cover calls,
batch output, invalid/unsupported instructions, bounds, duplicate/overlapping
extents and invalid symbols. No guest instructions are executed by these checks.

## Prerequisites and build

A compatible Release SDK build must already provide `rexcodegen.lib`; the
installed SDK alone may not include it. Do not modify or rebuild a shared SDK.
Build this repository's small CLI in its own ignored output directory:

```powershell
cmake -S config/tools/focused-codegen -B out/focused-codegen/build -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_COMPILER=clang++ '-DCMAKE_PREFIX_PATH=<sdk-install>' '-DREXGLUE_CODEGEN_LIBRARY=<existing-compatible-rexcodegen.lib>'
cmake --build out/focused-codegen/build --parallel 1
```

The wrapper requires the local offline image/metadata, exact game fingerprints,
a valid normal generated baseline and a validated curated inventory. Every
missing reviewed inventory entry must be independently covered by the checked
small-emitter selection; SDK-emitted bodies cannot substitute for that evidence.
The two proven outputs are merged without duplicate or replacement mappings.
Each explicit selection requires a complete original extent and body SHA-256,
plus one of three independent entry proofs:

- An original read-only pointer with two immediate actual normal-registered code
  neighbors. Writable, executable and discardable reference storage is refused.
- A fingerprinted local fatal log identifying the exact target, LR and CTR,
  with an actual normal-registered PDATA caller and original call at LR minus 4:
  either bctrl or relative BL to an actual normal-registered destination. Original
  unlinked tail chains preserve the initial BL's LR; the fatal target is not
  misrepresented as that direct BL destination.
  This is runtime entry evidence, not an invented static table claim. Logs stay
  ignored and are required only when opting into that local selection.
- A source-bound constructor table proof, reused from the curated evidence
  validator. It requires an actual normal PDATA constructor, original constant
  dataflow and store, read-only non-code storage, exact slot count, independent
  end boundary and complete unresolved-entry ledger. The selected target must
  occupy the declared original slot. The table uses an empty reviewed-body list:
  this proves entry identity only, not any callback implementation. Every selected
  body still needs its own fingerprint, full extent and control-flow checks.
  Other unresolved entries in that separate proof are not registered or treated
  as accepted game logic. The active small-callback inventory must still have
  zero unresolved entries and full selection coverage.

The separate extent guard checks complete reachability, branches and loops,
preceding terminals, executable non-PDATA bounds, no interior registrations or
overlaps, and actual normal external destinations. A following actual entry or
separately proven selected entry is required, optionally after one original
zero-padding word. For an actual runtime-dispatched entry, a complete original
unconditional terminal can also close the extent before an unregistered following
function; every control-flow path must still close, with no conditional-return
truncation or unresolved external continuation. Every selected entry must independently pass its own normal
reference-neighbor, constructed-table or recorded-runtime proof first. Selected proposals
never become trusted neighbors or external dispatch destinations for each other.
Emission errors, placeholders, wrong symbols and missing instruction coverage
are rejected. Supplemental mappings are merged for the application lifetime and
cannot replace a normal mapping.

```powershell
node --test config/test-focused-callbacks.cjs
node config/check-focused-native.cjs '<local-emitter.exe>'
cmake --preset win-amd64-release '-DCMAKE_PREFIX_PATH=<sdk-install>' -DBLITZ360_FAST_CALLBACKS=OFF -DBLITZ360_FOCUSED_CALLBACKS=ON '-DBLITZ360_FOCUSED_EMITTER=<local-emitter.exe>'
cmake --build --preset win-amd64-release --parallel 3
```

Preserve a normal baseline and independently review emitted code before testing.
Do not change the selection, manifest or original extents during an active build.
Never launch or stage runtime files before linking completes. Validate the
documented runtime DLL hashes after every link. Keep tests scoped to this title.

After incorporating the accepted source hints, clear the focused selection and
rebuild with `BLITZ360_FAST_CALLBACKS=OFF` and `BLITZ360_FOCUSED_CALLBACKS=OFF`.
Recheck normal emitted bodies, actual registrations and runtime results; focused
test outcomes alone do not satisfy the normal-build release gate.

# Callback review

All game addresses must be derived from the fingerprinted NFL Blitz image.
Keep original game behavior, complete conditional paths and runtime indirect-call
checks. A heuristic data-word scan is not sufficient evidence for registration.

The startup include records entries in the original initializer loop's bounded
table. Default-function repairs record original direct-call targets and the
complete table-referenced search/count body. These are not copied Madden addresses.

## Read-only grouped review

After offline inspection and normal generation:

```powershell
node config/review-callback-batches.cjs --source game/extracted/default.xex --image out/inspect-default-001/loaded-image.bin --metadata out/inspect-default-001/metadata.json --inventory config/table-evidence.json --register generated/default/blitz360_register.cpp --report out/callback-batch-review-001.json
```

Use a new report filename for each run. Reports remain ignored. The reviewer
does not edit the inventory, manifest, generated code or original data.

Accepted proposals require a matching source/image fingerprint, a reviewed exact
instruction family, a real preceding terminal, complete executable non-PDATA
extent, no registered or reviewed interior, an actual registered following entry
(at most one original zero padding word), and two immediate actual registered
neighbors around an original read-only pointer reference. Proposals never become
trusted neighbors for other proposals. The combined proposed inventory is
validated again. Unsupported or incomplete candidates are left out.

Families include original return-only/zero/constant bodies and simple field,
byte or float getters, plus three explicitly reviewed dynamic forwarding shapes.
Original return-only bodies are preserved, not substituted for missing logic.
Dynamic forwarding proves the helper's instructions, not the live vtable target.
Normal code generation remains required after accepting a batch.

The initial inventory used explicit pointer-only mode without invented table
boundaries. The current inventory independently proves the 82-slot profile
interface and the 61-slot runtime-service interface from their registered
constructors and non-code end boundaries. The latter groups 30 original missing
helpers instead of waiting for each to fail separately. Pointer-only
mode is disabled for constructed-table claims. The subsequent broad review adds
136 independently checked tables for 522 distinct original helpers; constructor
windows, boundaries and leaf lists remain explicit in the inventory. Repeated
callback sets and unsupported candidates are excluded. These entries use normal
generation and still require runtime testing. Missing or implicit empty-table
mode and mixed claims fail validation. All original pointer, instruction, storage,
overlap and target checks remain in force.

Additional tools:

```powershell
node config/audit-callbacks.cjs --image out/inspect-default-001/loaded-image.bin --metadata out/inspect-default-001/metadata.json --register generated/default --report out/callback-audit-001.json
node --test config/test-audit-callbacks.cjs config/test-validate-table-evidence.cjs
```

Function declarations are not actual registrations. Inspect emitted bodies and
run separate gameplay tests after every accepted repair. Neither a clean evidence
report nor a successful build establishes that a menu, mode or match works.

## Explicit unresolved ledger

When a constructed table is only partially reviewed, `unreviewed_leaves` must
list exactly every still-missing entry not in `reviewed_leaves`. They are reported
separately and never treated as accepted implementations, generated registrations
or trusted destinations. All original constructor, storage, table-slot, extent,
instruction and registered-target requirements remain unchanged for accepted
helpers. A missing, duplicate, invented or stale ledger fails. Actual registration
of a previously unresolved entry requires an explicit ledger update.

Supplemental selection cannot emit an unresolved entry: only independently
validated reviewed callbacks qualify. Keep both missing-reviewed and unreviewed
counts visible; neither gives global runtime or gameplay coverage.

## Manually reviewed original bodies

`manual-functions.toml` records complete original extents with their independent
entry references and boundaries. These are not additional generic leaf families.
After normal generation and offline inspection, run:

```powershell
node config/check-manual-functions.cjs
node --test config/test-check-manual-functions.cjs
```

The checker verifies source/image fingerprints, actual registrations, executable
non-PDATA extents, no interior registrations or overlaps, preceding terminals,
and every reachable original instruction. It follows internal branches and loops,
requires actual registered external destinations, and rejects truncated
fallthrough, reachable zero words and unreachable trailing words. Conditional
returns do not end the whole function. Unsupported branch forms fail closed.
This checks extent/control-flow consistency, not the independent source evidence
that establishes each function entry. No code is emitted or replaced.

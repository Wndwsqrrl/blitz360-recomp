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
interface from its registered constructor and non-code end boundary. Pointer-only
mode is disabled for that constructed-table claim. Missing or implicit empty-table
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

# ReXGlue development baseline

Code generation uses installed SDK `0.10.0.3-dev.g7c2666d`, source commit
`7c2666d8a20bfa464480e21350c562c6ead9e335`. The unsigned vector-pack alias fix
is already included; do not apply the older NHL vector-pack patch again.

The reusable input-lock and optional keyboard-pulse patches were carried over
from the Madden project. For a clean SDK checkout at the recorded commit:

```powershell
git apply <blitz-repo>/patches/rexglue/0001-input-system-lock.patch
git apply <blitz-repo>/patches/rexglue/0002-input-pulse.patch
```

Rebuild/install the SDK following its build instructions. A clean SDK rebuild
for this project is not yet verified. During bring-up, keep exact runtime/GPU
binary hashes in the test record; installed experimental binaries and established
comparison binaries must not be silently treated as the same baseline.

No SDK files are changed by the project setup. Do not copy game-specific callback
addresses, startup patches or diagnostic paths from another game. New diagnostics
belong under this project's ignored `out/` directory.

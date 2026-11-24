# Baseline prerelease

The proposed `v0.1.0-baseline` is an experimental Windows x64 prerelease for
offline Play Now. Use 1× internal resolution, 60 Hz guest timing, and the jersey
mipmap correction. Testers supply the supported XBLA game files from their own
copy.

The earlier development build completed a match and returned to the main menu.
Before publishing the baseline package, run a complete match and postgame on the
selected binaries, verify portable setup on a second Windows PC, and check the
packaged dependencies and notices. See the [test record](TESTING.md) and
[third-party notices](../THIRD_PARTY.md).

Intermittent menu text corruption is still under investigation. Upscaling is in
development following stutters and turbo-meter flashing at 2×. Higher refresh
testing and 120/144 FPS validation are still pending.

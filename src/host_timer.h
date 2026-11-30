// Host timer resolution for guest sleeps and timed waits.
#pragma once

namespace blitz360 {

// The runtime maps guest sleeps and wait timeouts onto Windows millisecond
// sleeps. Without a raised timer resolution each one rounds up to the default
// ~15.6 ms tick. Returns true when the 1 ms resolution was granted.
bool BeginHighResolutionTimer();
void EndHighResolutionTimer();

}  // namespace blitz360

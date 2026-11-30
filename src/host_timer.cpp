#include "host_timer.h"

#ifdef _WIN32
#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#include <timeapi.h>
#endif

namespace blitz360 {
namespace {
bool g_active = false;
}

bool BeginHighResolutionTimer() {
#ifdef _WIN32
  if (!g_active) g_active = timeBeginPeriod(1) == TIMERR_NOERROR;
#endif
  return g_active;
}

void EndHighResolutionTimer() {
#ifdef _WIN32
  if (g_active) timeEndPeriod(1);
#endif
  g_active = false;
}

}  // namespace blitz360

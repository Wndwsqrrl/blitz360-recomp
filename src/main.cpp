// blitz360 - ReXGlue Recompiled Project

#include "generated/default/blitz360_init.h"

#include "blitz360_app.h"

REX_DEFINE_APP(blitz360, Blitz360App::Create)

#if defined(_WIN32)
// Ask hybrid-graphics laptops to run the game on the discrete GPU instead of
// the integrated one. If the log still names the integrated GPU, choose the
// adapter by index with d3d12_adapter (1 is usually the discrete GPU).
extern "C" {
__declspec(dllexport) unsigned long NvOptimusEnablement = 1;
__declspec(dllexport) int AmdPowerXpressRequestHighPerformance = 1;
}
#endif

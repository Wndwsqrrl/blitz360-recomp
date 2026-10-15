// The supplied executable imports USB camera exports absent from the installed
// runtime. Preserve the established disconnected-camera compatibility behavior.
#include <rex/hook.h>
#include <rex/types.h>

namespace blitz360 {
rex::u32 XUsbcamGetState_entry() { return 0; }
}
REX_EXPORT(__imp__XUsbcamGetState, blitz360::XUsbcamGetState_entry)
REX_EXPORT_STUB_RETURN(__imp__XUsbcamSetConfig, 0)

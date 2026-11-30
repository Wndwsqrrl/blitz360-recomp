// Project definitions of three XAM exports; each takes precedence over the
// runtime DLL's import of the same name.
//
// XamShowAchievementsUI is only a logging stub in the SDK, so the game's
// Achievements item did nothing. It now opens the SDK achievements overlay.
// Like the console guide, the call returns immediately.
//
// XamInputGetState and XamInputGetKeystrokeEx forward to the SDK's own
// implementations in rexruntime.dll. While the overlay is open they hide
// controller input from the game, and a fresh A or B press closes the overlay.
// The buttons held when it opens or closes stay hidden until released, so the
// press that opened it cannot close it at once, and the press that closes it
// cannot select Achievements again or back out of the pause menu.
#include "achievements_ui.h"

#include <atomic>
#include <chrono>
#include <cstring>
#include <mutex>
#include <utility>

#include <rex/hook.h>
#include <rex/input/input.h>
#include <rex/logging.h>
#include <rex/system/xtypes.h>
#include <rex/types.h>

#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>

// The SDK's X_ERROR_* macros name X_RESULT unqualified.
using rex::X_RESULT;

namespace blitz360 {
namespace {

constexpr std::uint16_t kButtonA = 0x1000;  // XINPUT_GAMEPAD_A
constexpr std::uint16_t kButtonB = 0x2000;  // XINPUT_GAMEPAD_B
constexpr std::uint16_t kCloseButtons = kButtonA | kButtonB;
constexpr std::uint16_t kVkPadA = 0x5800;   // VK_PAD_A
constexpr std::uint16_t kVkPadB = 0x5801;   // VK_PAD_B
constexpr std::uint16_t kKeystrokeKeyDown = 0x0001;
constexpr std::uint16_t kKeystrokeKeyUp = 0x0002;
constexpr std::uint16_t kKeystrokeRepeat = 0x0004;
// Keystroke events this soon after opening belong to the press that opened it.
constexpr auto kKeystrokeArmDelay = std::chrono::milliseconds(300);

std::mutex g_hooks_mutex;
AchievementsUiHooks g_hooks;

std::atomic<bool> g_open{false};
std::atomic<bool> g_armed{false};          // A/B released since the overlay opened.
std::atomic<bool> g_close_requested{false};
std::atomic<std::uint16_t> g_hidden{0};    // Buttons hidden from the game until released.
std::atomic<std::int64_t> g_opened_at{0};  // steady_clock ticks.

using RawFunc = void (*)(PPCContext&, uint8_t*);

RawFunc LoadRuntimeExport(const char* name) {
  HMODULE runtime = GetModuleHandleW(L"rexruntime.dll");
  auto* func = runtime ? reinterpret_cast<RawFunc>(GetProcAddress(runtime, name)) : nullptr;
  if (!func) REXLOG_ERROR("Cannot find {} in rexruntime.dll", name);
  return func;
}

RawFunc RuntimeGetState() {
  static RawFunc func = LoadRuntimeExport("__imp__XamInputGetState");
  return func;
}
RawFunc RuntimeGetKeystrokeEx() {
  static RawFunc func = LoadRuntimeExport("__imp__XamInputGetKeystrokeEx");
  return func;
}

void RequestClose() {
  if (g_close_requested.exchange(true)) return;
  std::function<void()> close;
  {
    std::lock_guard lock(g_hooks_mutex);
    close = g_hooks.close;
  }
  if (close) close();
}

bool KeystrokesArmed() {
  const auto now = std::chrono::steady_clock::now().time_since_epoch().count();
  return now - g_opened_at.load() >= std::chrono::duration_cast<std::chrono::steady_clock::duration>(kKeystrokeArmDelay).count();
}

// Applied to every successful XamInputGetState result the game receives.
void FilterState(rex::input::X_INPUT_STATE& state) {
  const std::uint16_t buttons = state.gamepad.buttons;
  if (g_open) {
    if (!(buttons & kCloseButtons)) {
      g_armed = true;
    } else if (g_armed) {
      g_hidden |= buttons & kCloseButtons;
      RequestClose();
    }
    std::memset(&state.gamepad, 0, sizeof(state.gamepad));  // The guide owns input.
    return;
  }
  const std::uint16_t hidden = g_hidden.load();
  if (!hidden) return;
  const std::uint16_t still_held = buttons & hidden;
  if (still_held != hidden) g_hidden &= still_held;
  state.gamepad.buttons = static_cast<std::uint16_t>(buttons & ~still_held);
}

}  // namespace

void SetAchievementsUiHooks(AchievementsUiHooks hooks) {
  std::lock_guard lock(g_hooks_mutex);
  g_hooks = std::move(hooks);
}

void SetAchievementsOverlayOpen(bool open) {
  if (open) {
    g_opened_at = std::chrono::steady_clock::now().time_since_epoch().count();
    g_armed = false;
    g_close_requested = false;
    g_hidden = kCloseButtons;  // Keep hiding the opening press after it closes, too.
  }
  g_open = open;
}

rex::u32 XamShowAchievementsUI_entry(rex::u32 user_index, rex::u32 flags) {
  std::function<bool(std::uint32_t)> show;
  {
    std::lock_guard lock(g_hooks_mutex);
    show = g_hooks.show;
  }
  if (g_open) {
    // Reached only if the game saw a press while the overlay was up: treat a
    // second selection of Achievements as a toggle.
    RequestClose();
  } else if (show && show(user_index)) {
    REXLOG_INFO("XamShowAchievementsUI({}, {:#x}): opening achievements overlay", user_index, flags);
  } else {
    REXLOG_WARN("XamShowAchievementsUI({}, {:#x}): achievements overlay unavailable", user_index, flags);
  }
  return X_ERROR_SUCCESS;  // The request was accepted, as on the console.
}

}  // namespace blitz360

REX_EXPORT(__imp__XamShowAchievementsUI, blitz360::XamShowAchievementsUI_entry)

// XamInputGetState(user_index, flags, X_INPUT_STATE* state)
extern "C" REX_FUNC(__imp__XamInputGetState) {
  const uint32_t state_ptr = ctx.r5.u32;
  auto original = blitz360::RuntimeGetState();
  if (!original) {
    ctx.r3.u64 = X_ERROR_DEVICE_NOT_CONNECTED;
    return;
  }
  original(ctx, base);
  if (ctx.r3.u32 == X_ERROR_SUCCESS && state_ptr) {
    blitz360::FilterState(*reinterpret_cast<rex::input::X_INPUT_STATE*>(base + state_ptr));
  }
}
static rex::ppc::detail::PPCFuncRegistrar _ppc_reg___imp__XamInputGetState("__imp__XamInputGetState",
                                                                           &__imp__XamInputGetState);

// XamInputGetKeystrokeEx(user_index_ptr, flags, X_INPUT_KEYSTROKE* keystroke)
extern "C" REX_FUNC(__imp__XamInputGetKeystrokeEx) {
  const uint32_t keystroke_ptr = ctx.r5.u32;
  auto original = blitz360::RuntimeGetKeystrokeEx();
  if (!original) {
    ctx.r3.u64 = X_ERROR_DEVICE_NOT_CONNECTED;
    return;
  }
  original(ctx, base);
  if (ctx.r3.u32 != X_ERROR_SUCCESS || !keystroke_ptr) return;
  auto& keystroke = *reinterpret_cast<rex::input::X_INPUT_KEYSTROKE*>(base + keystroke_ptr);
  const std::uint16_t vk = keystroke.virtual_key, flags = keystroke.flags;
  const std::uint16_t button = vk == blitz360::kVkPadA ? blitz360::kButtonA
                               : vk == blitz360::kVkPadB ? blitz360::kButtonB : 0;
  if (!blitz360::g_open) {
    // After closing, drop repeats and the release of the button that closed it.
    if (button && (blitz360::g_hidden & button) && (flags & (blitz360::kKeystrokeRepeat | blitz360::kKeystrokeKeyUp))) {
      if (flags & blitz360::kKeystrokeKeyUp) blitz360::g_hidden &= static_cast<std::uint16_t>(~button);
      std::memset(&keystroke, 0, sizeof(keystroke));
      ctx.r3.u64 = X_ERROR_EMPTY;
    }
    return;
  }
  if (button && (flags & blitz360::kKeystrokeKeyDown) && !(flags & blitz360::kKeystrokeRepeat) &&
      blitz360::KeystrokesArmed()) {
    blitz360::g_hidden |= blitz360::kCloseButtons;
    blitz360::RequestClose();
  }
  std::memset(&keystroke, 0, sizeof(keystroke));  // The guide owns input.
  ctx.r3.u64 = X_ERROR_EMPTY;
}
static rex::ppc::detail::PPCFuncRegistrar _ppc_reg___imp__XamInputGetKeystrokeEx(
    "__imp__XamInputGetKeystrokeEx", &__imp__XamInputGetKeystrokeEx);

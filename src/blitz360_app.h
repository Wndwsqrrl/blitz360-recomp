// blitz360 - ReXGlue Recompiled Project
//
// Customize your app by overriding virtual hooks from rex::ReXApp.

#pragma once

#include <rex/rex_app.h>
#include <atomic>
#include <filesystem>
#include <functional>
#include <system_error>
#include <utility>
#include <rex/cvar.h>
#include <rex/filesystem.h>
#include <rex/filesystem/devices/host_path_device.h>
#include <rex/filesystem/vfs.h>
#include <rex/logging.h>
#include <rex/system/kernel_state.h>
#include <rex/ui/keybinds.h>
#include <rex/ui/overlay/achievements_overlay.h>
#include <rex/ui/ui_event.h>
#include "achievements_ui.h"
#include "host_timer.h"
#if defined(BLITZ360_FAST_CALLBACKS)
#include "fast_callbacks.h"
#endif

REXCVAR_DEFINE_BOOL(blitz360_cache, false, "NFL Blitz",
                   "Mount a writable title cache for compatibility testing");
REXCVAR_DEFINE_BOOL(blitz360_high_resolution_timer, true, "NFL Blitz",
                   "Request 1 ms Windows timer resolution so short guest sleeps do not round up to ~15.6 ms");

// The SDK achievements overlay, made to behave like the console guide page the
// game asks for: while open, the game is told the system UI is showing
// (XN_SYS_UI) and its controller input is held back; A or B closes it (see
// achievements_ui.cpp), as does the bind key.
class Blitz360AchievementsDialog : public rex::ui::AchievementsOverlayDialog {
 public:
  Blitz360AchievementsDialog(rex::ui::ImGuiDrawer* imgui_drawer, rex::ui::ImmediateDrawer* immediate_drawer,
                             rex::Runtime* runtime, rex::system::AchievementManager* achievements,
                             std::atomic<bool>& open)
      : AchievementsOverlayDialog(imgui_drawer, immediate_drawer, runtime, achievements),
        kernel_state_(runtime->kernel_state()), open_(open) {
    open_ = true;
    blitz360::SetAchievementsOverlayOpen(true);
    if (kernel_state_) kernel_state_->BroadcastNotification(kXnSysUi, 1);
  }
  ~Blitz360AchievementsDialog() override {
    if (kernel_state_) kernel_state_->BroadcastNotification(kXnSysUi, 0);
    blitz360::SetAchievementsOverlayOpen(false);
    open_ = false;
  }

 private:
  static constexpr rex::u32 kXnSysUi = 0x9;
  rex::system::KernelState* kernel_state_;
  std::atomic<bool>& open_;
};

class Blitz360App : public rex::ReXApp {
 public:
  using rex::ReXApp::ReXApp;

  static std::unique_ptr<rex::ui::WindowedApp> Create(
      rex::ui::WindowedAppContext& ctx) {
#if defined(BLITZ360_FAST_CALLBACKS)
    return std::unique_ptr<Blitz360App>(new Blitz360App(ctx, "blitz360", Blitz360FastImageConfig(PPCImageConfig)));
#else
    return std::unique_ptr<Blitz360App>(new Blitz360App(ctx, "blitz360", PPCImageConfig));
#endif
  }

  void OnPreSetup(rex::RuntimeConfig& config) override {
#if defined(BLITZ360_FAST_CALLBACKS)
    REXLOG_WARN("Local callback iteration enabled; normal-build verification remains required");
#endif
    if (config.gpu_plugin.empty()) config.gpu_plugin = "xenos";
    if (!REXCVAR_GET(blitz360_high_resolution_timer)) {
      REXLOG_INFO("Host timer resolution left at the system default");
    } else if (blitz360::BeginHighResolutionTimer()) {
      REXLOG_INFO("Host timer resolution set to 1 ms");
    } else {
      REXLOG_WARN("Host timer resolution request was refused");
    }
  }
  void OnConfigurePaths(rex::PathConfig& paths) override {
    if (!paths.game_data_root.empty()) return;
    const auto exe = rex::filesystem::GetExecutableFolder();
    if (std::filesystem::exists(exe / "game" / "default.xex")) {
      paths.game_data_root = exe / "game"; return;
    }
    for (auto dir = exe; dir.has_parent_path() && dir != dir.parent_path(); dir = dir.parent_path()) {
      if (std::filesystem::exists(dir / "game" / "extracted" / "default.xex")) {
        paths.game_data_root = dir / "game" / "extracted"; return;
      }
    }
  }
  void OnPostSetup() override {
    if (!REXCVAR_GET(blitz360_cache)) return;
    const auto user = runtime()->user_data_root();
    const auto cache = user.empty() ? rex::filesystem::GetExecutableFolder() / "cache" / "blitz360"
                                    : user / "cache" / "title";
    std::error_code error;
    std::filesystem::create_directories(cache, error);
    if (error) { REXLOG_ERROR("Cannot create NFL Blitz title cache: {}", error.message()); return; }
    auto* vfs = runtime()->file_system();
    const std::string mount = "\\Device\\Blitz360Cache";
    auto device = std::make_unique<rex::filesystem::HostPathDevice>(mount, cache, false);
    if (device->Initialize() && vfs->RegisterDevice(std::move(device))) {
      vfs->RegisterSymbolicLink("cache:", mount);
      REXLOG_INFO("Mounted NFL Blitz title cache at {}", cache.string());
    } else { REXLOG_ERROR("Failed to mount NFL Blitz title cache"); }
  }

  void OnCreateDialogs(rex::ui::ImGuiDrawer* drawer) override {
    (void)drawer;
    blitz360::SetAchievementsUiHooks({
        .show = [this](std::uint32_t) { return SetAchievementsOverlay(true); },
        .close = [this] { SetAchievementsOverlay(false); },
    });
  }
  void OnShutdown() override {
    blitz360::SetAchievementsUiHooks({});
    blitz360::EndHighResolutionTimer();
  }

  std::unique_ptr<rex::ui::ImGuiDialog> CreateAchievementsOverlay() override {
    if (!runtime() || !runtime()->kernel_state() || !imgui_drawer() || !immediate_drawer()) return nullptr;
    return std::make_unique<Blitz360AchievementsDialog>(imgui_drawer(), immediate_drawer(), runtime(),
                                                        &achievements(), achievements_open_);
  }

 private:
  // The SDK owns the overlay and toggles it only through its bind, so dispatch
  // that bind's current key. The game request and the key then share a single
  // overlay instance. Safe to call from any thread.
  bool SetAchievementsOverlay(bool open) {
    if (achievements_open_ == open) return true;
    return app_context().CallInUIThreadDeferred([this, open] {
      if (achievements_open_ == open || !window()) return;
      const auto key = rex::ui::ParseVirtualKey(rex::cvar::GetFlagByName("bind_achievements"));
      if (key == rex::ui::VirtualKey::kNone) {
        REXLOG_WARN("bind_achievements has no usable key; cannot toggle the achievements overlay");
        return;
      }
      rex::ui::KeyEvent event(window(), key, 1, false, false, false, false, false);
      rex::ui::ProcessKeyEvent(event);
    });
  }

  std::atomic<bool> achievements_open_{false};
};

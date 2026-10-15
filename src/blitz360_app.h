// blitz360 - ReXGlue Recompiled Project
//
// Customize your app by overriding virtual hooks from rex::ReXApp.

#pragma once

#include <rex/rex_app.h>
#include <filesystem>
#include <system_error>
#include <rex/cvar.h>
#include <rex/filesystem.h>
#include <rex/filesystem/devices/host_path_device.h>
#include <rex/filesystem/vfs.h>
#include <rex/logging.h>
#if defined(BLITZ360_FAST_CALLBACKS)
#include "fast_callbacks.h"
#endif

REXCVAR_DEFINE_BOOL(blitz360_cache, false, "NFL Blitz",
                   "Mount a writable title cache for compatibility testing");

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
};

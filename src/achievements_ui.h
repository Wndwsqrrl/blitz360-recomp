// Routes the game's system-guide achievements request to the host app and,
// while the overlay is open, keeps controller input away from the game the way
// the console guide does.
#pragma once

#include <cstdint>
#include <functional>

namespace blitz360 {

struct AchievementsUiHooks {
  // Runs on the guest thread that called XamShowAchievementsUI. Returns true
  // when the overlay is shown or has been scheduled to show.
  std::function<bool(std::uint32_t user_index)> show;
  // Runs on a guest input thread when A or B is pressed while the overlay is
  // open. Must only schedule the close.
  std::function<void()> close;
};

// Install the hooks once the UI exists; pass empty hooks during shutdown.
void SetAchievementsUiHooks(AchievementsUiHooks hooks);

// Called by the overlay when it is created and destroyed (UI thread).
void SetAchievementsOverlayOpen(bool open);

}  // namespace blitz360

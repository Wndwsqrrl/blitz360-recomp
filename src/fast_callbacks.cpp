#include "generated/default/blitz360_init.h"
#include "fast_callbacks.h"

#include <stdexcept>
#include <unordered_set>
#include <vector>

#if defined(BLITZ360_FOCUSED_CALLBACKS)
#include "generated/focused/focused_callbacks.inc"
#else
#include "generated/fast/fast_callbacks.inc"
#endif

rex::PPCImageInfo Blitz360FastImageConfig(const rex::PPCImageInfo& original) {
  // Own the merged mappings for the entire app lifetime. Never replace a
  // generated mapping or alter the original generated configuration.
  static const auto mappings = [&original] {
    std::vector<PPCFuncMapping> result;
    std::unordered_set<size_t> addresses;
    for (const auto* entry = original.func_mappings; entry && entry->guest; ++entry) {
      if (!entry->host || !addresses.insert(entry->guest).second) {
        throw std::runtime_error("Invalid generated callback mapping");
      }
      result.push_back(*entry);
    }
    if (result.empty()) throw std::runtime_error("Missing generated callback mappings");
    for (const auto& entry : kFastCallbackMappings) {
      if (!entry.guest) break;
      if (!entry.host || !addresses.insert(entry.guest).second) {
        throw std::runtime_error("Fast callback would replace an existing mapping");
      }
      result.push_back(entry);
    }
    result.push_back({0, nullptr});
    return result;
  }();
  auto config = original;
  config.func_mappings = mappings.data();
  return config;
}

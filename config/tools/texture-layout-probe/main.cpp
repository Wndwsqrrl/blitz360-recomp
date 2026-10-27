// Synthetic layout checks against an explicitly selected runtime DLL.
// No game data, graphics device, guest execution or installation is required.
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <rex/graphics/pipeline/texture/util.h>
#include <algorithm>
#include <cstdint>
#include <iostream>
#include <stdexcept>
#include <string>

namespace {
using namespace rex::graphics;
using Layout = texture_util::TextureGuestLayout;
using LayoutFn = decltype(&texture_util::GetGuestTextureLayout);
unsigned checks = 0;
void Check(bool ok, const std::string& message) {
  ++checks;
  if (!ok) throw std::runtime_error(message);
}
uint32_t Align4(uint32_t value) { return (value + 3u) & ~3u; }
void CheckMipChain(const Layout& layout, uint32_t stored_layers) {
  uint32_t offset = 0;
  uint32_t extent = 0;
  const auto last = std::min(layout.max_level, layout.packed_level);
  for (uint32_t level = 1; level <= last; ++level) {
    Check(layout.mip_offsets_bytes[level] == offset,
          "Unexpected mip offset at level " + std::to_string(level));
    extent = std::max(extent, offset + layout.mips[level].level_data_extent_bytes);
    offset += layout.mips[level].array_slice_stride_bytes * stored_layers;
  }
  Check(layout.mips_total_extent_bytes == extent, "Mip residency extent is inconsistent");
}
}

int wmain(int argc, wchar_t** argv) {
  if (argc != 3 || (std::wstring(argv[2]) != L"baseline" &&
                    std::wstring(argv[2]) != L"patched")) {
    std::cerr << "Usage: texture-layout-probe <absolute-runtime-dll> baseline|patched\n";
    return 2;
  }
  const bool patched = std::wstring(argv[2]) == L"patched";
  HMODULE module = LoadLibraryExW(argv[1], nullptr,
      LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR | LOAD_LIBRARY_SEARCH_DEFAULT_DIRS);
  if (!module) {
    std::cerr << "Cannot load selected runtime; Windows error " << GetLastError() << '\n';
    return 2;
  }
  const auto get_layout = reinterpret_cast<LayoutFn>(GetProcAddress(module,
      "?GetGuestTextureLayout@texture_util@graphics@rex@@YA?AUTextureGuestLayout@123@W4DataDimension@xenos@23@IIII_NW4TextureFormat@623@11I@Z"));
  if (!get_layout) {
    std::cerr << "Selected runtime does not expose the expected layout ABI\n";
    FreeLibrary(module);
    return 2;
  }
  int result = 0;
  try {
    for (const uint32_t layers : {1u, 2u, 3u, 4u, 5u, 6u, 8u, 10u, 12u, 14u, 15u, 38u}) {
      for (const auto format : {xenos::TextureFormat::k_8_8_8_8,
                                xenos::TextureFormat::k_DXT2_3}) {
        const auto layout = get_layout(xenos::DataDimension::k2DOrStacked,
            8, 256, 256, layers, true, format, true, true, 8);
        Check(layout.array_size == layers, "Storage padding changed the logical layer count");
        CheckMipChain(layout, patched && layers > 1 ? Align4(layers) : layers);
      }
    }
    // Concrete five-layer example documented in ReXGlue issue 543.
    const auto five = get_layout(xenos::DataDimension::k2DOrStacked,
        4, 128, 256, 5, true, xenos::TextureFormat::k_8_8_8_8, true, true, 8);
    Check(five.mip_offsets_bytes[1] == 0, "First mip must start at zero");
    Check(five.mip_offsets_bytes[2] == (patched ? 0x40000u : 0x28000u),
          "Five-layer level-two offset does not match the selected variant");
    Check(five.mip_offsets_bytes[3] == (patched ? 0x50000u : 0x32000u),
          "Five-layer packed-tail offset does not match the selected variant");
    std::cout << "Five-layer mip offsets: " << std::hex
              << five.mip_offsets_bytes[1] << ' ' << five.mip_offsets_bytes[2]
              << ' ' << five.mip_offsets_bytes[3] << std::dec << '\n';
    // Cube faces must not inherit the 2D stacked-array padding rule.
    const auto cube = get_layout(xenos::DataDimension::kCube,
        8, 256, 256, 6, true, xenos::TextureFormat::k_DXT2_3, true, true, 8);
    Check(cube.array_size == 6, "Cube face count changed");
    CheckMipChain(cube, 6);
    // Volume mip depth shrinks independently of the array-layer count.
    const auto volume = get_layout(xenos::DataDimension::k3D,
        4, 128, 128, 16, true, xenos::TextureFormat::k_8_8_8_8, true, true, 7);
    for (uint32_t level = 1; level <= volume.packed_level; ++level) {
      const auto& mip = volume.mips[level];
      const auto depth = patched ? Align4(std::max(16u >> level, 1u)) : 16u;
      const auto stride = mip.row_pitch_bytes * mip.z_slice_stride_block_rows * depth;
      Check(mip.array_slice_stride_bytes == ((stride + 4095u) & ~4095u),
            "Unexpected volume depth stride");
    }
    std::cout << checks << " synthetic checks passed ("
              << (patched ? "patched" : "baseline") << ")\n";
  } catch (const std::exception& error) {
    std::cerr << "FAIL after " << checks << " checks: " << error.what() << '\n';
    result = 1;
  }
  FreeLibrary(module);
  return result;
}

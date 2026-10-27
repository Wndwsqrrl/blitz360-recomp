// Development CLI only: emits explicit original extents to stdout.
// It does not supply entry provenance, register code, or change game files.
#include <rex/codegen/codegen_context.h>
#include <rex/codegen/test_support.h>
#include <fstream>
#include <iostream>
#include <iterator>
#include <map>
#include <stdexcept>
#include <string>
#include <vector>

namespace {
uint32_t ParseInteger(const std::string& text) {
  std::size_t end = 0;
  const auto value = std::stoull(text, &end, 0);
  if (end != text.size() || value > UINT32_MAX)
    throw std::runtime_error("Invalid integer");
  return static_cast<uint32_t>(value);
}
struct Extent { uint32_t start, size; };
void AddTarget(rex::codegen::CodegenContext& ctx, const std::string& spec) {
  const auto split = spec.find('=');
  if (split == std::string::npos) throw std::runtime_error("Invalid target");
  const auto address = ParseInteger(spec.substr(0, split));
  const auto name = spec.substr(split + 1);
  if (address % 4 || name.empty() || name.find_first_not_of(
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_") != std::string::npos ||
      (name[0] >= '0' && name[0] <= '9'))
    throw std::runtime_error("Invalid target symbol");
  if (const auto* existing = ctx.graph.getFunction(address)) {
    if (existing->name() != name) throw std::runtime_error("Conflicting target names");
  } else ctx.graph.addFunction(address, 4, rex::codegen::FunctionAuthority::CONFIG, name, true);
}
}

int main(int argc, char** argv) {
  try {
    if (argc < 5) throw std::runtime_error("Expected IMAGE BASE START SIZE [TARGET=NAME ...]");
    const bool batch = std::string(argv[1]) == "--batch";
    const auto base = ParseInteger(argv[batch ? 3 : 2]);
    std::ifstream input(argv[batch ? 2 : 1], std::ios::binary);
    if (!input) throw std::runtime_error("Cannot read image");
    input.seekg(0, std::ios::end);
    if (input.tellg() <= 0 || input.tellg() > 128 * 1024 * 1024)
      throw std::runtime_error("Unbounded image");
    input.seekg(0);
    std::vector<uint8_t> image(std::istreambuf_iterator<char>(input), {});
    if (uint64_t(base) + image.size() > uint64_t(UINT32_MAX) + 1)
      throw std::runtime_error("Image range overflow");
    rex::codegen::TestModule module;
    module.Load(base, image.data(), image.size());
    auto ctx = rex::codegen::CodegenContext::Create(
        rex::codegen::BinaryView::fromModule(module), {});
    std::vector<Extent> extents;
    if (batch) {
      for (int n = 4; n < argc; ++n) {
        const std::string spec = argv[n];
        const auto first = spec.find(':'), second = spec.find(':', first == std::string::npos ? first : first + 1);
        if (first == std::string::npos) throw std::runtime_error("Invalid batch extent");
        extents.push_back({ParseInteger(spec.substr(0, first)),
            ParseInteger(spec.substr(first + 1, second == std::string::npos ? second : second - first - 1))});
        if (second != std::string::npos) {
          std::size_t position = second + 1;
          do {
            const auto comma = spec.find(',', position);
            AddTarget(ctx, spec.substr(position, comma == std::string::npos ? comma : comma - position));
            if (comma == std::string::npos) break;
            position = comma + 1;
          } while (true);
        }
      }
    } else {
      extents.push_back({ParseInteger(argv[3]), ParseInteger(argv[4])});
      for (int n = 5; n < argc; ++n) AddTarget(ctx, argv[n]);
    }
    if (extents.empty() || extents.size() > 256) throw std::runtime_error("Invalid batch size");
    std::map<uint32_t, uint32_t> ranges;
    for (const auto& [start, size] : extents) {
      if (!size || size > 4096 || start % 4 || size % 4 || start < base ||
          uint64_t(start - base) + size > image.size() || ctx.graph.getFunction(start))
        throw std::runtime_error("Invalid bounded extent or dependency overlap");
      for (const auto& [other, length] : ranges)
        if (uint64_t(start) < uint64_t(other) + length && uint64_t(other) < uint64_t(start) + size)
          throw std::runtime_error("Overlapping batch extents");
      ranges.emplace(start, size);
      auto* function = ctx.graph.addFunction(start, size, rex::codegen::FunctionAuthority::CONFIG, true);
      function->discover({{start, size}}, {}, {});
    }
    std::string output;
    for (const auto& [start, size] : extents) {
      auto* function = ctx.graph.getFunction(start);
      for (uint32_t offset = 0; offset < size; offset += 4) {
      const auto* p = image.data() + start - base + offset;
      const uint32_t word = uint32_t(p[0]) << 24 | uint32_t(p[1]) << 16 |
          uint32_t(p[2]) << 8 | p[3];
      const auto op = word >> 26;
      if (op != 18 && op != 16) continue;
      if (word & 2) throw std::runtime_error("Unsupported absolute branch");
      const auto displacement = op == 18 ? (int32_t(word << 6) >> 6) & ~3 :
          int32_t(int16_t(word & 0xFFFC));
      const uint32_t pc = start + offset, target = pc + displacement;
      if (target >= start && target < start + size) continue;
      auto* destination = ctx.graph.getFunction(target);
      if (!destination) throw std::runtime_error("Missing external target");
      if (word & 1) ctx.graph.addCallToFunction(start, pc,
          rex::codegen::CallTarget::function(destination));
      else ctx.graph.addTailCallToFunction(start, pc,
          rex::codegen::CallTarget::function(destination));
      }
      function->seal();
      rex::codegen::EmitContext emit{ctx.binary(), ctx.Config(), ctx.graph, 0, nullptr};
      const auto code = function->emitCpp(emit);
      if (code.find("REX_FATAL") != std::string::npos ||
          code.find("STUB:") != std::string::npos || code.find("UNIMPLEMENTED") != std::string::npos ||
          code.find("// .long") != std::string::npos || code.find("// .word") != std::string::npos)
        throw std::runtime_error("Incomplete emission");
      output += code;
    }
    std::cout << output;
    return 0;
  } catch (const std::exception& error) {
    std::cerr << error.what() << '\n';
    return 1;
  }
}

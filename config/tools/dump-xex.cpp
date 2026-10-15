// Offline inspection of a user-supplied XEX image. No guest code is executed.

#include <Windows.h>

#include <algorithm>
#include <cstdint>
#include <cwchar>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>
#include <string>
#include <system_error>
#include <vector>

#include <rex/kernel/init.h>
#include <rex/logging.h>
#include <rex/runtime.h>
#include <rex/system/xex_module.h>

namespace fs = std::filesystem;

namespace {

constexpr uint64_t kMaximumInputSize = 512ull * 1024 * 1024;

std::string Utf8(const fs::path& path) {
  const auto value = path.generic_u8string();
  return {reinterpret_cast<const char*>(value.data()), value.size()};
}

std::string Hex(uint32_t value) {
  std::ostringstream text;
  text << "0x" << std::hex << std::uppercase << std::setw(8)
       << std::setfill('0') << value;
  return text.str();
}

std::string JsonString(const std::string& value) {
  std::ostringstream text;
  text << '"';
  for (const unsigned char c : value) {
    switch (c) {
      case '"': text << "\\\""; break;
      case '\\': text << "\\\\"; break;
      case '\n': text << "\\n"; break;
      case '\r': text << "\\r"; break;
      case '\t': text << "\\t"; break;
      default:
        if (c < 0x20) {
          text << "\\u" << std::hex << std::setw(4) << std::setfill('0')
               << unsigned(c) << std::dec;
        } else {
          text << char(c);
        }
    }
  }
  text << '"';
  return text.str();
}

bool IsWithin(const fs::path& candidate, const fs::path& directory) {
  auto part = candidate.begin();
  for (const auto& expected : directory) {
    if (part == candidate.end() ||
        _wcsicmp(part->native().c_str(), expected.native().c_str()) != 0) {
      return false;
    }
    ++part;
  }
  return true;
}

fs::path ValidateOutputDirectory(const fs::path& requested) {
  if (!requested.is_absolute()) {
    throw std::runtime_error("Output directory must be an explicit absolute path.");
  }
  const auto leaf = requested.filename();
  if (leaf.empty() || leaf == L"." || leaf == L"..") {
    throw std::runtime_error("Output must name a new directory, not a parent/root.");
  }
  const auto project = fs::canonical(fs::path(BLITZ360_TOOL_PROJECT_ROOT));
  const auto out = fs::canonical(project / "out");
  if (!IsWithin(out, project)) {
    throw std::runtime_error("Project out/ resolves outside the project.");
  }
  const auto parent = fs::canonical(requested.parent_path());
  if (!IsWithin(parent, out)) {
    throw std::runtime_error("Output directory must be inside this project's ignored out/.");
  }
  const auto output = parent / leaf;
  // Reject symlinks, including dangling links, as well as ordinary files/dirs.
  std::error_code error;
  const auto status = fs::symlink_status(output, error);
  if (error && error != std::errc::no_such_file_or_directory) {
    throw std::runtime_error("Cannot inspect output path: " + error.message());
  }
  if (status.type() != fs::file_type::not_found) {
    throw std::runtime_error("Output already exists; choose a new directory.");
  }
  return output;
}

class ExclusiveFile {
 public:
  explicit ExclusiveFile(const fs::path& path) {
    handle_ = CreateFileW(path.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_NEW,
                          FILE_ATTRIBUTE_NORMAL, nullptr);
    if (handle_ == INVALID_HANDLE_VALUE) {
      throw std::runtime_error("Cannot create new output file: " + Utf8(path) +
                               " (Win32 error " + std::to_string(GetLastError()) + ")");
    }
  }
  ~ExclusiveFile() { CloseHandle(handle_); }
  ExclusiveFile(const ExclusiveFile&) = delete;
  ExclusiveFile& operator=(const ExclusiveFile&) = delete;

  void Write(const void* data, size_t size) {
    const auto* bytes = static_cast<const uint8_t*>(data);
    while (size) {
      const DWORD count = static_cast<DWORD>(std::min<size_t>(size, 1024 * 1024));
      DWORD written = 0;
      if (!WriteFile(handle_, bytes, count, &written, nullptr) || written != count) {
        throw std::runtime_error("Output write failed; partial new outputs are retained.");
      }
      bytes += written;
      size -= written;
    }
    if (!FlushFileBuffers(handle_)) {
      throw std::runtime_error("Output flush failed; partial new outputs are retained.");
    }
  }

 private:
  HANDLE handle_ = INVALID_HANDLE_VALUE;
};

struct LoggingSession {
  LoggingSession() {
    rex::InitLoggingEarly();
    rex::LogConfig config;
    config.log_to_console = true;
    config.log_file = nullptr;
    rex::InitLogging(config);
  }
  ~LoggingSession() { rex::ShutdownLogging(); }
};

int Inspect(const fs::path& requested_input, const fs::path& requested_output) {
  if (!requested_input.is_absolute()) {
    throw std::runtime_error("Input XEX must be an explicit absolute path.");
  }
  const auto input = fs::canonical(requested_input);
  if (!fs::is_regular_file(input)) {
    throw std::runtime_error("Input is not a regular file.");
  }
  const auto output = ValidateOutputDirectory(requested_output);
  const auto input_size = fs::file_size(input);
  if (input_size < 4 || input_size > kMaximumInputSize) {
    throw std::runtime_error("Input size is outside the supported 4-byte to 512-MiB range.");
  }
  std::vector<uint8_t> source(static_cast<size_t>(input_size));
  std::ifstream source_file(input, std::ios::binary);
  if (!source_file.read(reinterpret_cast<char*>(source.data()),
                        static_cast<std::streamsize>(source.size()))) {
    throw std::runtime_error("Could not read the complete source XEX.");
  }
  if (source[0] != 'X' || source[1] != 'E' || source[2] != 'X' ||
      (source[3] != '1' && source[3] != '2')) {
    throw std::runtime_error("Input does not have an XEX1/XEX2 signature.");
  }

  // No GPU/audio/input factories, title launch, module entrypoint, or DLL attach.
  rex::Runtime runtime(input.parent_path(), output, {}, output);
  const auto setup = runtime.Setup(rex::RuntimeConfig{
      .kernel_init = rex::kernel::InitializeKernel,
      .tool_mode = true,
  });
  if (setup != static_cast<rex::X_STATUS>(0)) {
    throw std::runtime_error("Tool-mode runtime setup failed: " + Hex(setup));
  }

  // Direct image loading avoids title-specific UserModule loader side effects.
  rex::runtime::XexModule module(runtime.function_dispatcher(), runtime.kernel_state());
  if (!module.Load(Utf8(input.filename()), Utf8(input), source.data(), source.size()) ||
      !module.LoadContinue()) {
    throw std::runtime_error("SDK could not load/decrypt the XEX image.");
  }

  const uint32_t base = module.base_address();
  const uint32_t size = module.image_size();
  const uint64_t image_end = uint64_t(base) + size;
  if (!base || !size || size > kMaximumInputSize || image_end > (1ull << 32)) {
    throw std::runtime_error("Loaded image has an unsupported address/size range.");
  }
  const uint32_t pdata_rva = module.exception_directory_rva();
  const uint32_t pdata_size = module.exception_directory_size();
  if (uint64_t(pdata_rva) + pdata_size > size) {
    throw std::runtime_error("Exception directory extends beyond the loaded image.");
  }

  std::ostringstream metadata;
  metadata << "{\n  \"schema_version\": 1,\n  \"source_path\": "
           << JsonString(Utf8(input)) << ",\n  \"source_size\": " << input_size
           << ",\n  \"dump_layout\": \"loaded guest image; file offsets are guest RVAs\",\n"
           << "  \"variable_imports_patched\": true,\n  \"guest_code_executed\": false,\n"
           << "  \"image_base\": " << JsonString(Hex(base))
           << ",\n  \"image_size\": " << size
           << ",\n  \"entry_point\": " << JsonString(Hex(module.entry_point()))
           << ",\n  \"pe_timestamp\": " << module.pe_time_date_stamp()
           << ",\n  \"export_table_address\": " << JsonString(Hex(module.export_table_address()));
  if (const auto* execution = module.opt_execution_info()) {
    metadata << ",\n  \"title_id\": " << JsonString(Hex(execution->title_id))
             << ",\n  \"media_id\": " << JsonString(Hex(execution->media_id));
  }
  metadata << ",\n  \"pdata\": {\n    \"rva\": " << JsonString(Hex(pdata_rva))
           << ",\n    \"address\": " << JsonString(Hex(module.exception_directory_address()))
           << ",\n    \"size\": " << pdata_size
           << ",\n    \"source\": \"PE exception data directory, not .pdata section RVA\"\n  },\n"
           << "  \"sections\": [\n";
  bool first = true;
  for (const auto& section : module.pe_sections()) {
    const uint64_t declared_end = uint64_t(section.address) + section.size;
    const bool truncated = declared_end > image_end;
    const bool discardable_noncode = (section.flags & 0x02000000u) != 0 &&
                                     (section.flags & 0x20000000u) == 0;
    if (section.address < base || (truncated && !discardable_noncode)) {
      throw std::runtime_error("PE section extends beyond the loaded image: name=" +
                               std::string(section.name) + " base=" + Hex(base) +
                               " image_size=" + Hex(size) + " address=" +
                               Hex(section.address) + " virtual_size=" + Hex(section.size) +
                               " characteristics=" + Hex(section.flags) +
                               " raw_offset=" + Hex(section.raw_address) +
                               " raw_size=" + Hex(section.raw_size));
    }
    const uint32_t mapped_size = section.address >= image_end ? 0 :
        static_cast<uint32_t>(std::min<uint64_t>(section.size, image_end - section.address));
    if (truncated) {
      std::cerr << "Discardable non-code section " << section.name
                << " declares " << Hex(section.size) << " bytes; only "
                << Hex(mapped_size) << " bytes are in the loaded XEX image.\n";
    }
    if (!first) metadata << ",\n";
    first = false;
    metadata << "    {\"name\": " << JsonString(section.name)
             << ", \"address\": " << JsonString(Hex(section.address))
             << ", \"rva\": " << JsonString(Hex(section.address - base))
             << ", \"virtual_size\": " << section.size
             << ", \"mapped_size\": " << mapped_size
             << ", \"truncated_to_loaded_image\": " << (truncated ? "true" : "false")
             << ", \"characteristics\": " << JsonString(Hex(section.flags))
             << ", \"raw_file_offset\": " << section.raw_address
             << ", \"raw_size\": " << section.raw_size << "}";
  }
  metadata << "\n  ]\n}\n";
  const auto text = metadata.str();

  // Creation is exclusive. Do not merge into or overwrite an existing dump.
  if (!fs::create_directory(output)) {
    throw std::runtime_error("Output appeared during inspection; refusing to overwrite it.");
  }
  if (fs::canonical(output.parent_path()) != output.parent_path() ||
      fs::canonical(output) != output || fs::is_symlink(output)) {
    throw std::runtime_error("Output path changed during inspection; refusing to write.");
  }
  {
    ExclusiveFile image_file(output / "loaded-image.bin");
    image_file.Write(runtime.memory()->TranslateVirtual(base), size);
  }
  {
    ExclusiveFile metadata_file(output / "metadata.json");
    metadata_file.Write(text.data(), text.size());
  }
  std::cout << text << "\nImage: " << Utf8(output / "loaded-image.bin")
            << "\nMetadata: " << Utf8(output / "metadata.json") << '\n';
  return 0;
}

}  // namespace

int wmain(int argc, wchar_t** argv) {
  if (argc != 3) {
    std::cerr << "Usage: blitz360_dump_xex <absolute-input.xex> <new-absolute-out-directory>\n"
              << "Loads/decrypts locally without executing gameplay; never overwrites outputs.\n";
    return 2;
  }
  try {
    LoggingSession logging;
    return Inspect(fs::path(argv[1]), fs::path(argv[2]));
  } catch (const std::exception& error) {
    std::cerr << "Inspection failed: " << error.what() << '\n';
    return 1;
  }
}

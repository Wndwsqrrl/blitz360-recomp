cmake_minimum_required(VERSION 3.25)
project(blitz_focused_codegen LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 23)
find_package(rexglue 0.10.0 REQUIRED CONFIG)
set(REXGLUE_CODEGEN_LIBRARY "" CACHE FILEPATH "Existing compatible Release rexcodegen static library")
if(NOT EXISTS "${REXGLUE_CODEGEN_LIBRARY}")
    message(FATAL_ERROR "Set REXGLUE_CODEGEN_LIBRARY to an existing compatible SDK build library. Do not rebuild a shared SDK.")
endif()
add_executable(blitz_focused_codegen main.cpp)
target_link_libraries(blitz_focused_codegen PRIVATE
    "${REXGLUE_CODEGEN_LIBRARY}" rex::runtime rex::disasm rex::xxhash)
add_custom_command(TARGET blitz_focused_codegen POST_BUILD
    COMMAND ${CMAKE_COMMAND} -E copy_if_different
        $<TARGET_FILE:rex::runtime> $<TARGET_FILE_DIR:blitz_focused_codegen>
    VERBATIM)

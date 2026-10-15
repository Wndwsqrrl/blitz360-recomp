cmake_minimum_required(VERSION 3.25)
project(blitz360_inspection_tools LANGUAGES CXX)

if(NOT WIN32)
    message(FATAL_ERROR "This inspection helper currently requires Windows.")
endif()

set(CMAKE_CXX_STANDARD 23)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
find_package(rexglue 0.10.0 REQUIRED CONFIG)

# Independent of the game target and generated guest code.
add_executable(blitz360_dump_xex dump-xex.cpp)
target_link_libraries(blitz360_dump_xex PRIVATE rex::runtime)
rexglue_apply_target_settings(blitz360_dump_xex)

get_filename_component(BLITZ360_TOOL_PROJECT_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/../.." ABSOLUTE)
target_compile_definitions(blitz360_dump_xex PRIVATE
    BLITZ360_TOOL_PROJECT_ROOT="${BLITZ360_TOOL_PROJECT_ROOT}")

# The helper only needs the installed runtime, not a GPU plugin or game DLL.
add_custom_command(TARGET blitz360_dump_xex POST_BUILD
    COMMAND ${CMAKE_COMMAND} -E copy_if_different
        "$<TARGET_FILE:rex::runtime>" "$<TARGET_FILE_DIR:blitz360_dump_xex>"
    VERBATIM)

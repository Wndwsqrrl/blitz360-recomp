# blitz360 - ReXGlue Recompiled Project
#
# SDK boilerplate lives in generated/rexglue.cmake.

cmake_minimum_required(VERSION 3.25)
project(blitz360 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 23)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

# Conservative baseline carried over from the sports projects.
string(REPLACE "-O3" "-O2" CMAKE_CXX_FLAGS_RELEASE "${CMAKE_CXX_FLAGS_RELEASE}")

include(generated/rexglue.cmake)

# Sources
set(BLITZ360_SOURCES
    src/main.cpp
    # Opens the SDK achievements overlay from the game's Achievements item.
    src/achievements_ui.cpp
    # 1 ms Windows timer resolution for guest sleeps (blitz360_high_resolution_timer).
    src/host_timer.cpp
)

# Both exports are imported by this revision but absent from the installed SDK.
option(BLITZ360_VISION_COMPAT "Supply disconnected USB camera compatibility exports" ON)
if(BLITZ360_VISION_COMPAT)
    list(APPEND BLITZ360_SOURCES src/kernel_stubs.cpp)
endif()

if(WIN32)
    add_executable(blitz360 WIN32 ${BLITZ360_SOURCES})
else()
    add_executable(blitz360 ${BLITZ360_SOURCES})
endif()

rexglue_setup_target(blitz360 GPU_PLUGINS xenos)
if(WIN32)
    target_link_libraries(blitz360 PRIVATE winmm)
endif()

find_program(BLITZ360_NODE_EXECUTABLE NAMES node REQUIRED)
add_custom_target(blitz360_verify_inputs
    COMMAND ${BLITZ360_NODE_EXECUTABLE} config/verify-game.cjs
    WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR}
    VERBATIM)
add_dependencies(blitz360_codegen blitz360_verify_inputs)
option(BLITZ360_FAST_CALLBACKS "Enable checked local callback iteration" OFF)
option(BLITZ360_FOCUSED_CALLBACKS "Enable checked SDK original-body iteration" OFF)
set(BLITZ360_FOCUSED_EMITTER "" CACHE FILEPATH "Local compatible focused emitter executable")
if(BLITZ360_FAST_CALLBACKS AND BLITZ360_FOCUSED_CALLBACKS)
    message(FATAL_ERROR "Select only one local iteration path.")
endif()
if(BLITZ360_FOCUSED_CALLBACKS)
    if(NOT EXISTS "${BLITZ360_FOCUSED_EMITTER}")
        message(FATAL_ERROR "Build the compatible local focused emitter first.")
    endif()
    set(BLITZ360_CODEGEN_CHECK config/focused-callbacks.cjs --emit "${BLITZ360_FOCUSED_EMITTER}")
    set(BLITZ360_FAST_OUTPUT "${CMAKE_CURRENT_SOURCE_DIR}/generated/focused/focused_callbacks.inc")
    target_sources(blitz360 PRIVATE src/fast_callbacks.cpp)
    target_compile_definitions(blitz360 PRIVATE BLITZ360_FAST_CALLBACKS=1 BLITZ360_FOCUSED_CALLBACKS=1)
    message(WARNING "Focused local iteration enabled; normal-build verification remains required.")
elseif(BLITZ360_FAST_CALLBACKS)
    set(BLITZ360_CODEGEN_CHECK config/fast-callbacks.cjs --emit)
    set(BLITZ360_FAST_OUTPUT "${CMAKE_CURRENT_SOURCE_DIR}/generated/fast/fast_callbacks.inc")
    target_sources(blitz360 PRIVATE src/fast_callbacks.cpp)
    target_compile_definitions(blitz360 PRIVATE BLITZ360_FAST_CALLBACKS=1)
    message(WARNING "Local callback iteration enabled; normal-build verification remains required.")
else()
    set(BLITZ360_CODEGEN_CHECK config/check-generated.cjs generated/default)
endif()
add_custom_target(blitz360_validate_codegen
    COMMAND ${BLITZ360_NODE_EXECUTABLE} ${BLITZ360_CODEGEN_CHECK}
    BYPRODUCTS ${BLITZ360_FAST_OUTPUT}
    WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR}
    DEPENDS blitz360_codegen
    VERBATIM)
add_dependencies(blitz360 blitz360_validate_codegen)
if(TARGET blitz360_recomp)
    add_dependencies(blitz360_recomp blitz360_validate_codegen)
endif()
configure_file(blitz360.toml blitz360.toml COPYONLY)
add_custom_command(TARGET blitz360 POST_BUILD
    COMMAND ${CMAKE_COMMAND} -E copy_if_different
        ${CMAKE_CURRENT_SOURCE_DIR}/blitz360.toml
        $<TARGET_FILE_DIR:blitz360>/blitz360.toml
    VERBATIM)

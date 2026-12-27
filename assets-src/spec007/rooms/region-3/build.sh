#!/bin/sh
# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Run at repository root. Always reopen in a new, script-disabled Blender.
set -eu
case "${1-}" in W09|W10|W11|W12) ;; *) echo 'Usage: sh build.sh W09|W10|W11|W12 [--draft]' >&2; exit 2;; esac
blender=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
export OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=2 VECLIB_MAXIMUM_THREADS=2
base=assets-src/spec007/rooms
run_blender() {
    "$blender" --background --factory-startup --disable-autoexec --offline-mode -noaudio \
        --threads 2 --python-exit-code 1 --python "$@"
}
run_blender "$base/region-3/forest.py" -- "$1"
run_blender "$base/stage/export.py" -- "$@"

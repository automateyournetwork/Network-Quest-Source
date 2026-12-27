# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Build one editable Forest stage in background Blender. See README.md."""
from pathlib import Path
import sys
here = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path[:0] = [str(here), str(here.parent / 'stage')]

from carving import room, mounts, recorded, save
if room == 'W09':
    from starlight import observatory
    observatory()
elif room == 'W10':
    from cork import council
    council()
elif room == 'W11':
    from ridge import valley
    valley()
elif room == 'W12':
    from lapis import temples
    temples()
assert recorded == set(mounts), sorted(recorded ^ set(mounts))
save(samples=20, world={
    'W09':(.16,.24,.41), 'W10':(.32,.39,.39),
    'W11':(.36,.46,.54), 'W12':(.46,.36,.27)
}[room])

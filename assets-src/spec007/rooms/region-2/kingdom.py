# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Offline assembly of the Kingdom's three moving dioramas. CC BY 4.0 artwork.
Launch with -- W06, W07 or W08. See README.md for the two separate processes.
"""
from pathlib import Path
import sys

here = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path[:0] = [str(here), str(here.parent/'stage')]

from atelier import name, save, mounts, recorded

if name == 'W06':
    from stone import road
    road()
elif name == 'W07':
    from bend import creek
    creek()
elif name == 'W08':
    from minuet import ballroom
    ballroom()
assert recorded == set(mounts), sorted(recorded ^ set(mounts))
save(samples=20)

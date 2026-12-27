// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { hallStops } from './hall-stops.mjs'
import { mountRoad } from '../../../../src/app/wilderness/W06.ts'
export const roadStops = [...hallStops,
  ['spec007:W06', [mountRoad, 'Stone Road', {
    inventory: 'A tether reel keeps Gary’s test on its own path.',
    notebook: 'Use the drawbridge for the current readings and stale attempts.',
    compendium: 'Biff listens to the adjacent peer.',
    party: 'The Black Hole awaits a fair hearing.',
  }]],
]

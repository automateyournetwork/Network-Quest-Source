// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { roadStops } from './road-stops.mjs'
import { mountCreek } from '../../../../src/app/wilderness/W07.ts'
export const kingdomStops = [...roadStops,
  ['spec007:W07', [mountCreek, 'Crooked Creek', {
    inventory: 'A paddle turns a single round at a time.',
    notebook: 'Use Ripley to review the count and stale attempts.',
    compendium: 'Ripley passes on distances without a mask.',
    party: 'Count Downula keeps TTL candles for each probe.',
  }]],
]

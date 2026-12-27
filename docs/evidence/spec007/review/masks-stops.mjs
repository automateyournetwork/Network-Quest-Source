// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { kingdomStops } from './kingdom-stops.mjs'
import { mountMasquerade } from '../../../../src/app/wilderness/W08.ts'
export const masksStops = [...kingdomStops,
  ['spec007:W08', [mountMasquerade, 'Masquerade', {
    inventory: 'A domino mask cutter and an invitation fan.',
    notebook: 'Read the prince’s failed attempts and both walks.',
    compendium: 'Summy folds a pair of adjoining networks.',
    party: 'Photon lights the dance floor.',
  }]],
]

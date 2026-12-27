// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import {councilStops} from './council-stops.mjs'
import {mountPass,passTools} from '../../../../src/app/wilderness/W11.ts'
import {mountParliament,parliamentTools} from '../../../../src/app/wilderness/W14.ts'
import {mountMinistry,ministryTools} from '../../../../src/app/wilderness/W15.ts'
import {mountConcert,concertTools} from '../../../../src/app/wilderness/W16.ts'
import {mountPassage,passageTools} from '../../../../src/app/wilderness/W17.ts'
import {mountGates,gatesTools} from '../../../../src/app/wilderness/W19.ts'
export const dominionStops=[...councilStops,
  ['spec007:W11',[mountPass,'DUALity',passTools]],
  ['spec007:W14',[mountParliament,'Parliament',parliamentTools]],
  ['spec007:W15',[mountMinistry,'Ministry',ministryTools]],
  ['spec007:W16',[mountConcert,'Forest of Echoes',concertTools]],
  ['spec007:W17',[mountPassage,'The Labyrinth',passageTools]],
  ['spec007:W19',[mountGates,'The Gates',gatesTools]],
].sort(([a],[b])=>a.localeCompare(b))

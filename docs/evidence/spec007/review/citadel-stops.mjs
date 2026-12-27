// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import {ferryStops} from './ferry-stops.mjs'
import {lanternStop} from './lantern-stops.mjs'
import {mountExpress,expressTools} from '../../../../src/app/wilderness/W18.ts'
import {mountCrystal,crystalTools} from '../../../../src/app/wilderness/W22.ts'

export const citadelStops=[...ferryStops,
  ['spec007:W18',[mountExpress,'Label Express',expressTools]],lanternStop,
  ['spec007:W22',[mountCrystal,'Crystal Citadel',crystalTools]]]
  .sort(([a],[b])=>a.localeCompare(b))

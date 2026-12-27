// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import {masksStops} from './masks-stops.mjs'
import {mountObservatory, observatoryTools} from '../../../../src/app/wilderness/W09.ts'
import {mountCouncil, councilTools} from '../../../../src/app/wilderness/W10.ts'
import {mountTemples} from '../../../../src/app/wilderness/W12.ts'
import {mountBazaar, bazaarTools} from '../../../../src/app/wilderness/W13.ts'
export const councilStops=[...masksStops,
  ['spec007:W09',[mountObservatory,'Observatory',observatoryTools,'The Observatory']],
  ['spec007:W10',[mountCouncil,'Council',councilTools]],
  ['spec007:W12',[mountTemples,'Lost Temples',{
    inventory:'The rubbing press can lift a copy of each carving.',
    notebook:'Use Isidora to review the route and stale attempts.',
    compendium:'Isidora the Ibis separates the area address from the system ID.',
    party:'The Sphinx can lose her outside connections and keep a local neighbour.',
  }]],
  ['spec007:W13',[mountBazaar,'Bazaar',bazaarTools]],
]

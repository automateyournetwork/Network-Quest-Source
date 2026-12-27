// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Synthetic observations from the technical review. Never infer account authority.
import assert from 'node:assert/strict'
import { paths } from './hearing-paths.mjs'

const accordKey = 'spec007:EW-B1'
const verdictKey = 'spec007:EW-B2'
const invitation = 'spec007:item-quartermasters-invitation'

/** Rewind a complete example to the two reviews, retaining earlier realms.
 * Deliberately leave travel and all subsequent work outside the W09 slot. */
export function *choicePairs() {
  for (const { label, image: verdict } of paths()) {
    const hearing = structuredClone(verdict)
    const chapter = hearing.episodes.spec007
    const run = chapter.activeRun
    const segment = run.activeSegment
    run.safeState = 'safe-preparation'
    assert.equal(hearing.outcomeHistory.pop().operationId, segment.choices[verdictKey].operationId)
    segment.choices[verdictKey] = null
    segment.journal.evidence = segment.journal.evidence.filter(row => row.stepId !== 'bundles')
    chapter.collection.itemIds = chapter.collection.itemIds.filter(id => id !== invitation)

    const accord = structuredClone(hearing)
    const earlier = accord.episodes.spec007
    const at = earlier.activeRun
    const current = at.activeSegment
    const journal = current.journal
    at.roomId = 'spec007:W09'
    at.safePositionId = 'spec007:W09.entry'
    at.safeState = 'stable-exploration'
    journal.mapRoomIds = journal.mapRoomIds.filter(id => id <= at.roomId)
    journal.discoveryIds = []
    journal.completedQuestIds = []
    journal.evidence = journal.evidence.filter(row => journal.mapRoomIds.includes(row.roomId))
    const ids = new Set(journal.evidence.map(row => row.id))
    current.proofs = Object.fromEntries(Object.entries(current.proofs).filter(([, id]) => ids.has(id)))
    assert.equal(current.choices[accordKey].proofId, current.proofs['spec007:O09'])
    earlier.collection = { itemIds: [], recruits: [], compendiumIds: [] }
    accord.player.activeAllyIds = []
    const unsigned = structuredClone(accord)
    unsigned.episodes.spec007.activeRun.activeSegment.choices[accordKey] = null

    for (const state of [unsigned, accord, hearing]) {
      assert.deepEqual(state.episodes.spec001, verdict.episodes.spec001)
      assert.deepEqual(state.episodes.spec002, verdict.episodes.spec002)
      assert.deepEqual(state.notebook, verdict.notebook)
      assert.deepEqual(state.episodes.spec007.activeRun.origin, run.origin)
      assert.equal(state.episodes.spec007.activeRun.activeSegment.segmentId, segment.segmentId)
    }
    yield { label, unsigned, accord, hearing, verdict }
  }
}

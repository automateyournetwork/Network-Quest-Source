// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disposable independent stress inputs. Repeat whole expeditions while retaining city references.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const seed = JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json'))
export function extended(retirements) {
  assert(Number.isInteger(retirements) && retirements > 0)
  const copy = structuredClone(seed)
  const ledger = copy.episodes.spec007
  const source = ledger.activeRun
  for (let i = 1; i < retirements; i++) {
    const prev = ledger.activeRun
    const replacement = i.toString(16).padStart(6, '0')
    const current = JSON.parse(JSON.stringify(source, (key, v) =>
      typeof v === 'string' && v.startsWith('00000056-') ? 'a7' + replacement + v.slice(8) : v))
    current.origin = structuredClone(source.origin)
    current.replay.fromRunId = prev.runId
    current.replay.fromSegmentId = prev.activeSegment.segmentId
    ledger.archivedRuns.push(prev)
    ledger.activeRun = current
    for (const segment of [...current.archivedSegments, current.activeSegment]) {
      copy.outcomeHistory.push({ episodeId: 'spec007', runId: current.runId,
        segmentId: segment.segmentId, operationId: segment.choices['spec007:EW-B2'].operationId })
    }
  }
  assert.equal(ledger.archivedRuns.length, retirements)
  assert.equal(copy.outcomeHistory.filter(h => h.episodeId === 'spec007').length, retirements * 2 + 1)
  return copy
}
export function *largeExamples() {
  for (const size of [1, 2, 3, 4, 8, 16, 32, 64, 75]) {
    const image = extended(size)
    yield { size, kind: 'original', bytes: Buffer.from(JSON.stringify(image)), expected: true }
    if ([1, 4, 75].includes(size)) {
      const mixed = structuredClone(image)
      const run = mixed.episodes.spec007.activeRun
      const early = mixed.episodes.spec007.archivedRuns[0]
      const other = early.activeSegment.proofs['spec007:O17']
      run.activeSegment.choices['spec007:EW-B2'].proofIds[16] = other
      run.activeSegment.proofs['spec007:O17'] = other
      yield { size, kind: 'borrowed', bytes: Buffer.from(JSON.stringify(mixed)), expected: false }
    }
  }
}

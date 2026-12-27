// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// A safe harbor visit needs open roads. It never signs a verdict on its own.
import { readFileSync } from 'node:fs'
import { paths } from './hearing-paths.mjs'

const subject = n => 'spec007:O' + String(n).padStart(2, '0')
const seat = n => subject(n).replace(':O', ':W')
const ticket = n => 'spec007:X' + n
const accord = 'spec007:EW-B1'
const verdict = 'spec007:EW-B2'
const invitation = 'spec007:item-quartermasters-invitation'
const middle = [1, 3, 4, 5, 7, 8, 9]
const walk = [...middle, 10, 12, 13, 15, 17, 18, 19, 20, 22, 23, 24]
const gates = [4, 8, 17, 18, 23]

function clearChoices(segment, requested, rooms) {
  const keep = new Set(requested.map(subject))
  if (keep.has(subject(4))) keep.add(ticket(1))
  if (keep.has(subject(3))) keep.add(ticket(2))
  if (!keep.has(subject(9))) {
    segment.choices[accord] = null
    for (const n of [10, 11, 15, 22]) keep.delete(subject(n))
  }
  segment.choices[verdict] = null
  const { journal } = segment
  journal.evidence = journal.evidence.filter(row => keep.has(row.subjectId))
  journal.mapRoomIds = rooms.map(seat)
  journal.assistance = []
  journal.hypotheses = []
  journal.personalNotes = ''
  journal.discoveryIds = []
  for (const key of Object.keys(segment.proofs)) if (!keep.has(key)) delete segment.proofs[key]
}

function resetRewards(image) {
  image.player.activeAllyIds = []
  const bag = image.episodes.spec007.collection
  bag.itemIds = []
  bag.recruits = []
  bag.compendiumIds = []
  image.outcomeHistory = image.outcomeHistory.filter(row => row.episodeId !== 'spec007')
}

export function *exploration() {
  const forms = Array.from(paths()).filter(({label}) => label.startsWith('minimum/') && label.endsWith('/E4/core'))
  const unsigned = structuredClone(forms[0].image)
  const run = unsigned.episodes.spec007.activeRun
  run.safeState = 'stable-exploration'
  clearChoices(run.activeSegment, gates, walk)
  resetRewards(unsigned)
  yield {name: 'unsigned/docket', image: unsigned, expected: true}
  for (const i of [18, 23]) {
    const away = structuredClone(unsigned)
    const path = away.episodes.spec007.activeRun
    path.roomId = seat(i)
    path.safePositionId = seat(i) + '.entry'
    yield {name: 'unsigned/exit-' + i, image: away, expected: true}
  }
  const gifted = structuredClone(unsigned)
  gifted.episodes.spec007.collection.itemIds = [invitation]
  yield {name: 'unsigned/invitation', image: gifted, expected: false}
  for (const {label, image} of forms) {
    for (let i = 1; i <= 23; i++) {
      const view = structuredClone(image)
      const active = view.episodes.spec007.activeRun
      const list = Array.from({ length: 23 }, (_, j) => j + 1)
      active.safeState = 'stable-exploration'
      clearChoices(active.activeSegment, list.filter(q => q !== i), [...list, 24])
      resetRewards(view)
      yield {name: label + '/explore-' + i, image: view, expected: !gates.includes(i)}
    }
  }

  const replay = JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-replayed.json'))
  const w = replay.episodes.spec007
  w.activeRun = w.archivedRuns.pop()
  const early = w.activeRun.archivedSegments[0]
  const returned = w.activeRun.activeSegment
  const fresh = early.journal.evidence.find(e => e.subjectId === subject(2))
  clearChoices(early, [4, 8, 9], middle)
  clearChoices(returned, [4, 8], [9])
  resetRewards(replay)
  yield {name: 'unsigned/return-to-W09', image: replay, expected: true}
  const back = structuredClone(replay)
  const visit = back.episodes.spec007.activeRun
  visit.roomId = seat(2)
  visit.safePositionId = seat(2) + '.entry'
  visit.activeSegment.journal.mapRoomIds.push(seat(2))
  visit.activeSegment.journal.evidence.push(fresh)
  visit.activeSegment.proofs[subject(2)] = fresh.id
  yield {name: 'unsigned/fill-gap-after-W09', image: back, expected: true}
  const invented = structuredClone(replay)
  invented.episodes.spec007.activeRun.activeSegment.proofs[subject(2)] = fresh.id
  yield {name: 'unsigned/claim-unearned-retention', image: invented, expected: false}
}

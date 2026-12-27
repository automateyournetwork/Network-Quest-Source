// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Technical review only. Assemble independent examples from recorded sample observations.
// No account, signer, authority, production imports or writes. Never ship with the game.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const sample = name => JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'))
const w = image => image.episodes.spec007
const live = image => w(image).activeRun
const b1 = 'spec007:EW-B1', b2 = 'spec007:EW-B2'

const full = sample('maximum')
const returnTrip = sample('returned')
const linkStatic = w(full).archivedRuns[0].activeSegment
const dualDynamic = live(full).archivedSegments[0]
const linkBoth = live(full).activeSegment
const linkClosed = live(returnTrip).archivedSegments[0]
const source = [undefined, linkStatic, dualDynamic, linkBoth, linkClosed]
const ends = [1, 2, 3, 4]
const routes = ['minimum', 'postern', 'returned', 'archive', 'compact']
function nonessential(row) {
  return /^spec007:X[34578]$/.test(row.subjectId)
}

function compose(route, accord, end, stations) {
  const image = sample(route)
  const run = live(image)
  const original = run.activeSegment
  const isLink = accord === 'Link-State'
  const copied = structuredClone(isLink ? linkStatic : dualDynamic)
  const terminal = structuredClone(source[end])
  const record = copied.choices[b1]
  const closing = terminal.choices[b2]
  const rows = copied.journal.evidence
    .filter(row => !['spec007:O24', 'spec007:lead-great-crossing'].includes(row.subjectId))
    .filter(row => stations || !nonessential(row))
  const assignment = rows.find(row => row.stepId === (isLink ? 'abr-summary' : 'stub-summary'))
  const courier = route === 'returned'
  const letter = run.origin.kind === 'direct' ? 'supplied' : run.origin.letter ?? 'original'
  for (const row of rows) {
    // Compare every origin as loan-station fieldwork. A loan has no effect on the city.
    if (row.route === 'visit') {
      row.route = 'loan'
      row.sourceRoomId = row.roomId
    }
    if (row.stepId === 'register') row.fields.letter = letter
    if (row.subjectId === 'spec007:O06') row.fields.spareRoad = run.origin.kind === 'IC-E1'
  }
  if (courier) {
    const courierRows = linkClosed.journal.evidence.filter(row => row.subjectId === 'spec007:O05')
    const index = rows.findIndex(row => row.subjectId === 'spec007:O05')
    const size = rows.filter(row => row.subjectId === 'spec007:O05').length
    assert.equal(courierRows.length, size + 1)
    rows.splice(index, size, ...structuredClone(courierRows))
  }
  if (end === 3) {
    const tunnel = linkBoth.journal.evidence.filter(row => row.subjectId === 'spec007:X6')
    assert.equal(tunnel.length, 2)
    rows.splice(rows.findIndex(row => row.subjectId === 'spec007:O23'), 0, ...structuredClone(tunnel))
  }
  copied.proofs = Object.fromEntries(rows.filter(row => row.kind === 'proof').map(row => [row.subjectId, row.id]))
  const allProofs = Array.from({ length: 23 }, (_, i) => copied.proofs['spec007:O' + String(i + 1).padStart(2, '0')])
  assert.equal(new Set(allProofs).size, 23)
  assert.ok(allProofs.every(Boolean))
  const tickets = end === 3 ? [1, 2, 6] : [1, 2]
  closing.ticketIds = Object.fromEntries(tickets.map(i => ['spec007:X' + i, copied.proofs['spec007:X' + i]]))
  closing.proofIds = allProofs
  closing.accordOperationId = record.operationId
  closing.assignmentId = assignment.id
  const hearing = terminal.journal.evidence.filter(row =>
    ['spec007:O24', 'spec007:lead-great-crossing'].includes(row.subjectId))
  for (const row of hearing) {
    if (row.stepId === 'bound') row.basisIds = [copied.proofs['spec007:O23']]
    if (row.stepId === 'dynamic') row.fields = structuredClone((isLink ? linkBoth : dualDynamic)
      .journal.evidence.find(s => s.stepId === 'dynamic').fields)
    if (row.stepId === 'letter6') row.fields.igp = rows.find(s => s.subjectId === 'spec007:O22').fields.backbone
  }
  copied.journal.evidence = [...rows, ...hearing]
  copied.segmentId = original.segmentId
  copied.choices[b2] = closing
  run.activeSegment = copied
  run.archivedSegments = []
  run.roomId = 'spec007:W24'
  run.safePositionId = run.roomId + '.entry'
  run.safeState = 'safe-continue'
  w(image).collection = structuredClone(w(end === 3 ? full : returnTrip).collection)
  image.player.activeAllyIds = structuredClone(returnTrip.player.activeAllyIds)
  if (!stations) {
    copied.journal.discoveryIds = []
    w(image).collection.compendiumIds = w(image).collection.compendiumIds.slice(0, 1)
    const stationAwards = ['spectacles-of-broadcast-domains', 'cloak-of-overlay-vision',
      'ancient-serial-compass', 'flute-of-selective-delivery']
    w(image).collection.itemIds = w(image).collection.itemIds
      .filter(id => !stationAwards.some(name => id === 'spec007:item-' + name))
  }
  image.outcomeHistory = image.outcomeHistory.filter(entry => entry.episodeId !== 'spec007')
  image.outcomeHistory.push({ episodeId: 'spec007', runId: run.runId, segmentId: copied.segmentId, operationId: closing.operationId })
  return image
}

export function *paths() {
  for (const route of routes) for (const accord of ['Link-State', 'DUAL']) for (const end of ends) {
    for (const stations of [false, true]) {
      const label = [route, accord, 'E' + end, stations ? 'stations' : 'core'].join('/')
      yield { label, image: compose(route, accord, end, stations) }
    }
  }
}

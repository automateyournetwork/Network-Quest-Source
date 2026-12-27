// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { samples } from './earlier-wire.ts'
import visits from '../../../../tests/fixtures/spec007/T052/records.json' with { type: 'json' }

// Locally authored structural and semantic controls. A few historical city
// shapes can pass the old policy yet have no valid Wilderness translation.
export function *policyControls() {
  const inputs = new Map(samples)
  for (const [name, row] of Object.entries(visits)) {
    inputs.set('guest-' + name, Buffer.from(JSON.stringify(row)))
  }
  for (const [name, data] of inputs) {
    const source = JSON.parse(data.toString('utf8'))
    const version = source.saveSchemaVersion as 1 | 2
    function row(label: string, state: typeof source) {
      return { label: name + ' ' + label, bytes: Buffer.from(JSON.stringify(state)), valid: false, version }
    }

    const original = version === 1 ? source.world : source.episodes.spec001
    function world(label: string, fields: Record<string, unknown>) {
      const changed = { ...original, ...fields }
      const copy = version === 1 ? { ...source, world: changed }
        : { ...source, episodes: { ...source.episodes, spec001: changed } }
      return row(label, copy)
    }

    yield world('unknown R-room', { roomId: 'spec001:R92' })
    yield world('wrong stable entry', { position: { safePositionId: 'spec001:R08.entry' } })
    yield world('wrong chapter objective', { completedObjectiveIds: ['spec007:O01'] })
    yield world('unknown quest', { completedQuestIds: ['spec001:QUEST-lost-quest'] })
    yield world('unknown flag', { flags: { 'spec001:FLAG-undeclared': true } })
    yield row('unknown notebook fact', { ...source, notebook: { ...source.notebook, factIds: ['spec001:FACT-nonexistent'] } })
    yield row('map for future room', { ...source, notebook: { ...source.notebook, mapRoomIds: ['spec001:R98'] } })
    const party = { activeAllyIds: ['spec007:CHAR-atlas-the-antlered-moose'] }
    const missingItem = { inventory: [{ itemId: 'spec007:item-great-atlas', quantity: 1 }] }
    if (version === 1) {
      yield {
        label: name + ' repeated version member',
        bytes: Buffer.from('{"saveSchemaVers\\u0069on":1,' + JSON.stringify(source).slice(1)),
        version, valid: false, historicallyPermitted: true,
      }
      yield world('unrecruited helper', party)
      yield world('future equipment', missingItem)
      continue
    }

    yield row('unrecruited helper', { ...source, player: { ...source.player, ...party } })
    yield row('future equipment', { ...source, player: { ...source.player, ...missingItem } })
    const city = source.episodes.spec002
    function setCity(label: string, fields: Record<string, unknown>) {
      return row(label, { ...source, episodes: { ...source.episodes, spec002: {
        ...city, activeRun: { ...city.activeRun, ...fields },
      } } })
    }
    const run = city.activeRun
    if (run.journal.mapRoomIds.length) {
      yield {
        ...setCity('unknown run item', { issuedInventory: [
          ...run.issuedInventory, { itemId: 'spec002:ITEM-unknown-survey', quantity: 1 },
        ] }),
        historicallyPermitted: true,
      }
    }
    yield setCity('wrong city anchor', { safePositionId: 'spec002:C07.entry' })
    yield {
      ...setCity('unknown city objective', { completedObjectiveIds: [...run.completedObjectiveIds, 'spec002:O99'] }),
      historicallyPermitted: true,
    }
    yield setCity('unvisited unknown room', { journal: { ...run.journal, mapRoomIds: ['spec002:C97'] } })
    yield row('direct city marker mismatch', { ...source, entry: source.entry === 'direct' ? undefined : 'direct' })
    const verdict = run.choices['IC-B2']
    if (verdict !== null) {
      const changed = { ...verdict, operationId: run.choices['IC-B1'].operationId }
      yield setCity('duplicate signing operation', { choices: { ...run.choices, 'IC-B2': changed } })
      yield row('missing outcome record', { ...source, outcomeHistory: source.outcomeHistory.slice(0, -1) })
    }
    if (city.archivedRuns.length) {
      yield setCity('retired run ID', { runId: city.archivedRuns[0].runId })
    }
  }
}

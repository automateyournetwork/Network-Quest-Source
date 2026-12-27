// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Local review of connected rooms in one in-memory campaign.
// All modules are bundled locally. No persistence, services or issued account.
import { createIntroductionRuntime } from '../../../../src/app/adventure.ts'
import { loadIntroductionContent } from '../../../../src/app/content.ts'
import { mountPostern } from '../../../../src/app/wilderness/W01.ts'
import { mountValley } from '../../../../src/app/wilderness/W02.ts'
import { mountGatehouse } from '../../../../src/app/wilderness/W03.ts'
import { openGuestRegister, stageGuestRestart } from '../../../../src/app/wilderness/expedition.ts'
import { createWildernessAccess } from '../../../../src/state/wilderness/access.ts'
import { createDiscoveryJournal } from '../../../../src/state/wilderness/discoveries.ts'
import { appendDiscoveries, withDiscoveries } from '../../../../src/app/wilderness/discoveries.ts'
import { createWildernessParty } from '../../../../src/state/wilderness/party.ts'
import { showWildernessItems } from '../../../../src/ui/wilderness/items.ts'
import { openWildernessParty } from '../../../../src/ui/wilderness/party.ts'
import { inspectRoads, wildernessMap } from '../../../../src/state/wilderness/gates.ts'
import { createWildernessAtlas } from '../../../../src/ui/wilderness/atlas.ts'
import { mountGuestFieldwork } from '../../../../tests/e2e/support/wilderness/mount.ts'
import { createCampaignNotebook } from '../../../../src/app/wilderness/campaign-notebook.ts'

export function openWalk(extra = [], arrival = null) {
  const root = document.querySelector('main')
  const stops = new Map([
    ['spec007:W01', [mountPostern, 'Postern']],
    ['spec007:W02', [mountValley, 'Four Numbers']],
    ['spec007:W03', [mountGatehouse, 'Gatehouse']],
    ...extra,
  ])
  let source = { snapshot: null, activity: null, runtime: createIntroductionRuntime() }
  const rights = () => ({ episode3: extra.length > 0 })
  const access = createWildernessAccess(() => source, rights)
  const host = {
    current: () => source.snapshot, access,
    replace(expected, next) {
      if (source.snapshot !== expected) return false
      // A binding decision can change the safe activity at the same anchor.
      source = { ...source, snapshot: next, activity: next.episodes.spec007.activeRun.safeState }
      return true
    },
  }
  let retire = () => {}
  const name = id => id.slice(-3) + ' · ' + wildernessMap.room(id).name

  function roads({ ctx }, opener) {
    const run = source.snapshot.episodes.spec007.activeRun
    const { rooms, roomId } = inspectRoads(run)
    const { proofs,choices } = run.activeSegment
    const panel = document.createElement('div')
    function line(copy) {
      const p = document.createElement('p')
      p.textContent = copy
      panel.append(p)
    }
    line((extra.length ? 'Local rehearsal · sample access · ' : 'Guest walk · ') + name(roomId))
    const completed=id=>id==='spec007:W24'
      ?!!choices['spec007:EW-B2']:Object.hasOwn(proofs, wildernessMap.room(id).objectiveId)
    line('Completed puzzles · ' + ([...stops.keys()].filter(completed).map(name).join(', ') || 'No completed puzzles yet'))
    line('Leaving a room clears unfinished work. Completed puzzles stay in this tab until you reload.')
    const atlas = createWildernessAtlas(document, {
      travel: access.travel, current: () => source,
      async load(to, signal) { return !signal.aborted && stops.has(to.roomId) ? to : 'failed' },
      install,
    })
    for (const exit of rooms.find(place => place.roomId === roomId).exits) {
      if (!stops.has(exit.roomId)) {
        line(name(exit.roomId) + ' is beyond this preview.')
        if (!exit.gate.open) line(exit.gate.message)
        continue
      }
      if (!exit.gate.open) {
        line(name(exit.roomId) + ' · ' + exit.gate.message)
        continue
      }
      const go = document.createElement('button')
      go.type = 'button'
      go.textContent = 'Walk to ' + name(exit.roomId)
      go.style.cssText = 'min-height:44px;margin:0 .6em .5em 0;max-width:100%;white-space:normal'
      go.onclick = () => travel({ kind: 'walk', roomId: exit.roomId })
      panel.append(go)
    }
    panel.append(atlas.element)
    ctx.open('Walk or use the Atlas', panel, opener, atlas.dispose)
  }
  function mount(container, field, roomId, fail) {
    const [play, compactTitle, toolText, title = wildernessMap.room(roomId).name] = stops.get(roomId)
    const notebook = createCampaignNotebook(field, roomId === 'spec007:W03'
      ? 'Use the loan cart to check the two tables.' : toolText?.notebook)
    const party = createWildernessParty(notebook.field)
    const journal = createDiscoveryJournal(party.field)
    let dispose
    const room = { id: roomId.slice(-3), title, compactTitle,
      mount(ctx) {
        try { dispose = withDiscoveries(ctx, journal, scene => play(scene, journal.field)) }
        catch (error) { if (fail) fail(); else throw error }
      } }
    if (room.id === 'W03') room.toolText = {
      inventory: 'The loan cart carries the switch book and host book.',
      compendium: 'The virtual router keeps its address when the active gateway changes.',
      party: 'Ask the ARP Seal how to read the host book.',
      notebook: 'Use the loan cart to check the two tables.',
    }
    if (toolText) room.toolText = toolText
    const cleanup = mountGuestFieldwork(container, [room], room, {
      inventory: (_, pane, clue) => showWildernessItems(pane, party.inventory(), clue),
      compendium: (_, pane) => appendDiscoveries(pane, journal),
      party: ({ctx}, opener) => openWildernessParty(ctx, opener, party),
      door: roads, ...notebook.tools,
      ...(fail && { error: fail }),
      ...(stops.has('spec007:W09') && { register: ({ctx}, opener) =>
        openGuestRegister(ctx, opener, { current: () => source, access, rights, stage }) }),
    })
    // Reuse the guest Game menu's optional door action for the walking review.
    const button = [...container.querySelectorAll('button')].find(b => b.textContent === 'Postern door')
    if (!button) throw Error('Review menu unavailable')
    button.textContent = 'Walk or use the Atlas'
    return {
      activate() { dispose?.mounted?.(root); if (fail) cleanup.activate() },
      discard() { dispose?.(); journal.dispose(); party.dispose(); notebook.dispose(); cleanup() },
    }
  }
  function install(snapshot, destination) {
    retire()
    source = { snapshot, activity: destination.activity }
    const scene = mount(root, host, destination.roomId)
    retire = scene.discard
    scene.activate()
  }
  function stage(snapshot, destination) {
    if (!stops.has(destination.roomId)) return null
    return stageGuestRestart(snapshot, destination, { root, host, rights, mount, publish(dispose) {
      retire()
      source = { snapshot, activity: destination.activity }
      retire = dispose
    } })
  }
  function travel(request) {
    const trip = access.travel.begin(request)
    if (!trip.ok) throw Error(trip.reason)
    const arrived = trip.finish(stops.has(trip.destination.roomId) ? trip.destination : 'failed')
    if (!arrived.ok) throw Error(arrived.reason)
    install(arrived.snapshot, arrived.destination)
  }
  if (arrival) {
    const run = arrival.episodes.spec007.activeRun
    if (!stops.has(run.roomId)) throw Error('Missing starting room in the review')
    install(arrival, {roomId:run.roomId,activity:run.safeState})
  } else {
    travel({ kind: 'start', registry: loadIntroductionContent().registry,
      first: { runId: crypto.randomUUID(), segmentId: crypto.randomUUID() } })
  }

  window.addEventListener("pagehide", event => { if (!event.persisted) retire() })
  return () => source.snapshot
}

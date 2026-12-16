// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { episodeNavigationEntries } from '../../src/app/content';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { returnFromCustoms } from '../../src/app/iron-threshold';
import { cityDirections, cityExits, crewAccess, station, wilderness } from '../../src/state/city-walk';
import { createNavigation } from '../../src/state/navigation';
import { captureOutcomeContext } from '../../src/state/outcomes';
import type { CampaignState, CityRun } from '../../src/state/types';
import { guidance } from '../../src/ui/city-passages';
import { campaignChoiceIssue } from '../../src/services/campaign-choice-policy';
import { checkCityWorld } from '../../tools/check-city-world';
import policy from '../../src/services/campaign-policy.generated.json';
import authored from '../../content/spec002/world.json';
import example from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import { classify, gate } from './iron-threshold-fixture';
import { registry, world } from './outcome-fixture';

// Independent transcription of the 14 streets in spec.md. An episode door, a
// rehearsal span and the distant Postern road must never add a fifteenth.
const pairs = ['01-02','02-03','03-04','03-05','04-06','05-06','06-07','06-08','07-09','08-09','09-10','09-11','10-11','11-12'];
const id = (n: string) => 'spec002:C' + n;
const full = structuredClone(example);
full.player.activeAllyIds[0] = full.episodes.spec002.activeRun.recruits[0]!.characterId;
const original = full as unknown as CampaignState;
const ledger = original.episodes.spec002;
const signed = ledger.activeRun;
const recognized = { adventureId: original.adventureId, activeRun: signed, archivedRuns: ledger.archivedRuns };
const unsigned: CityRun = {
  ...signed, choices: { 'IC-B1': null, 'IC-B2': null }, issuedInventory: [], completedQuestIds: [],
  safeState: 'stable-exploration', completedObjectiveIds: signed.completedObjectiveIds.slice(0,2),
};
function at(n: string, run = unsigned): CityRun {
  return { ...run, roomId: id(n), safePositionId: id(n) + '.entry' };
}
function guest(activeRun: CityRun) {
  return createGuestCityVisit({ ...original, episodes: { ...original.episodes, spec002: { ...ledger, activeRun } } });
}

describe('T071 · city walks', () => {
  it('accepts the authored graph and rejects missing, duplicate, relabelled and misplaced records', () => {
    checkCityWorld();
    for (const mutate of [
      (a: typeof authored) => a.rooms.pop(),
      (a: typeof authored) => a.rooms.push(a.rooms[0]!),
      (a: typeof authored) => { a.rooms[0]!.name = a.rooms[1]!.name; },
      (a: typeof authored) => a.walkEdges.pop(),
      (a: typeof authored) => a.walkEdges.push(a.walkEdges[0]!),
      (a: typeof authored) => { a.walkEdges[1]!.requires = 'spec002:O02'; },
      (a: typeof authored) => { a.walkEdges[4]!.to = id('09'); },
      (a: typeof authored) => { a.charters['courier-escort'].roomId = id('07'); },
      (a: typeof authored) => { a.charters['span-works'].questId = 'other'; },
      (a: typeof authored) => { a.door.from = 'spec001:R11'; },
      (a: typeof authored) => { a.boundary.roomId = id('11'); },
    ]) {
      const bad = structuredClone(authored);
      mutate(bad);
      expect(() => checkCityWorld(bad)).toThrow();
    }
    expect(() => station('spec001:R12')).toThrow();
    expect(wilderness).toMatchObject({ roomId: id('12'), name: 'Endless Wilderness' });
  });

  it('admits exactly the 28 directed walks, even before a crew or hearing, with no automatic teaching credit', () => {
    const numbers = Array.from({ length: 12 }, (_, i) => String(i+1).padStart(2,'0'));
    const graph = pairs.map(pair => pair.split('-'));
    for (const n of numbers) {
      const start = at(n);
      const expected = graph.filter(pair=>pair.includes(n)).flat().filter(peer=>peer!==n).map(id);
      expect(cityExits(start).map(exit=>exit.destination.id)).toEqual(expected);
      expect(Reflect.get(policy.walkNeighbors,start.roomId)).toEqual(expected);
      for (const peer of numbers) {
        const visit = guest(start);
        const before = visit.capture(), instruments = visit.instruments;
        expect(visit.walk(id(peer))).toBe(expected.includes(id(peer)));
        expect(visit.roomId).toBe(expected.includes(id(peer)) ? id(peer) : id(n));
        expect(visit.instruments).toBe(instruments);
        const after = visit.capture();
        expect(after.episodes.spec002.activeRun).toEqual(at(visit.roomId.slice(-2), before.episodes.spec002.activeRun));
        expect(after.outcomeHistory).toBe(before.outcomeHistory);
        expect(after.episodes.spec001).toBe(before.episodes.spec001);
      }
    }
  });

  it('asks for O01 at the stairs and O02 at either outward district exit only', () => {
    for (const [from, to, required] of [['02','03',1], ['03','04',2], ['03','05',2]] as const) {
      const early = { ...at(from), completedObjectiveIds: unsigned.completedObjectiveIds.slice(0, required-1) };
      expect(cityExits(early).find(e => e.destination.id===id(to))?.needs).toBe('spec002:O0'+required);
      expect(cityDirections(early,id(to))).toBeNull();
      expect(guest(early).walk(id(to))).toBe(false);
      expect(guest(at(from)).walk(id(to))).toBe(true);
      expect(guest(at(to,early)).walk(id(from))).toBe(true);
    }
    const first = guest(at('03'));
    for (const room of ['04','06','07','09','11','12']) expect(first.walk(id(room))).toBe(true);
    expect(first.ledger.activeRun.completedObjectiveIds).toEqual(['spec002:O01','spec002:O02']);
    expect(guidance(first.ledger.activeRun)).toHaveLength(5);
    for (const missing of ['04','05','06','07','09']) {
      expect(guidance(first.ledger.activeRun).some(line=>line.endsWith(station(id(missing)).name))).toBe(true);
    }
    expect(first.walk('spec003:R01')).toBe(false);
  });

  it('preserves both signatures across the optional detours and back to Customs', () => {
    const visit = guest(signed);
    for (const room of ['11','10','09','08','06','05','03','02','01']) {
      expect(visit.walk(id(room))).toBe(true);
      expect(visit.ledger.activeRun.choices).toBe(signed.choices);
      expect(campaignChoiceIssue(visit.capture(),recognized)).toBeNull();
    }
  });

  it('rejects a forged internal balcony walk while the dedicated Customs return succeeds', () => {
    const { f, outcomes } = classify('copper', 'permanent');
    const dismissal = outcomes.prepareDismissal(f.state(), captureOutcomeContext(f.state())!);
    if (!dismissal.ok) throw new Error(dismissal.reason);
    expect(outcomes.commit(f.store, dismissal.change).ok).toBe(true);
    const before = f.state(), arrived = gate(before).city;
    if (!arrived) throw new Error('Expected an admitted balcony');
    const visit = createGuestCityVisit(arrived);
    expect(visit.roomId).toBe(id('01'));
    expect(visit.walk('spec001:R12')).toBe(false);
    expect(visit.capture().episodeId).toBe('spec002');
    const navigation = createNavigation({ registry, world, entries: episodeNavigationEntries(registry, world) });
    const returned = returnFromCustoms({ ...before, runtime: { ...before.runtime, activity: { kind: 'city-exploration' } } }, visit.capture(), navigation);
    expect(returned?.runtime.game?.world.roomId).toBe('spec001:R12');
    expect(returned?.runtime.game?.ironCity?.activeRun.runId).toBe(visit.ledger.activeRun.runId);
  });

  it.each(['span-works','courier-escort'] as const)('limits the special order and Hall action to active %s', option => {
    const crew = authored.charters[option];
    const run = { ...unsigned, choices: { 'IC-B1': { ...signed.choices['IC-B1']!, option }, 'IC-B2': null },
      completedObjectiveIds: signed.completedObjectiveIds.slice(0,5) };
    for (const room of ['04','07','11']) {
      const here = at(room,run);
      expect(crewAccess(here)?.job).toBe(here.roomId===crew.roomId ? crew.job : null);
      expect(crewAccess(here)?.hallAction).toBeNull();
      expect(crewAccess(at(room))).toBeNull();
      expect(cityExits(here)).toEqual(cityExits(at(room)));
    }
    const finished = { ...run, completedQuestIds: [crew.questId] };
    expect(crewAccess({ ...finished, roomId: crew.roomId })?.job).toBeNull();
    const hall = at('11', { ...finished, completedObjectiveIds: signed.completedObjectiveIds.slice(0,6) });
    expect(crewAccess(hall)?.hallAction).toBeNull();
    const ready = { ...hall, issuedInventory: signed.issuedInventory };
    expect(crewAccess(ready)?.hallAction).toBe(crew.action);
    expect(crewAccess({ ...ready, completedQuestIds: [] })?.hallAction).toBeNull();
    expect(crewAccess({ ...ready, completedObjectiveIds: run.completedObjectiveIds })?.hallAction).toBeNull();
    expect(crewAccess({ ...ready, choices: { ...ready.choices, 'IC-B2': signed.choices['IC-B2'] } })?.hallAction).toBeNull();
    expect(crewAccess(guest(at('11')).ledger.activeRun)).toBeNull();
  });
});

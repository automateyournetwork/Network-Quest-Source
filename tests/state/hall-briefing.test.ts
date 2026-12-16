// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import catalog from '../../content/spec002/catalog.json';
import hall from '../../content/spec002/rooms/C11.json';
import world from '../../content/spec002/world.json';
import example from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import { validateEpisodeCatalog } from '../../src/content/registry';
import { hallBriefing } from '../../src/state/hall-briefing';
import type { CityRun } from '../../src/state/types';
import { validateTopologies } from '../../tools/validate-content';
import events from '../fixtures/spec002/tree-events.json';

const end = example.episodes.spec002.activeRun;
function open(option: keyof typeof world.charters): CityRun {
  const run = structuredClone(end) as unknown as CityRun;
  return { ...run, roomId:hall.id, completedQuestIds:[world.charters[option].questId],
    completedObjectiveIds:run.completedObjectiveIds.slice(0,6),
    choices:{ 'IC-B1':{ ...end.choices['IC-B1'], option }, 'IC-B2':null } };
}

describe('Hall of Echoes · sealed briefing', () => {
  it.each(['span-works','courier-escort'] as const)('opens only the active %s order alongside isolation', option => {
    const run = open(option), before = structuredClone(run);
    const reading = hallBriefing(run)!;
    expect(reading.action).toBe(option === 'span-works' ? 'Install the replacement span' : 'Retest the surviving path');
    expect(reading.text).toEqual(hall.crews[option]);
    expect(hall.isolation).toBe('Isolate the segment');
    expect(hall.repairs).toEqual(['Reassign C3 to access VLAN 10.','Move the messenger lead to spare C4 on VLAN 10.']);
    expect(hallBriefing(run)).toEqual(reading);
    expect(run).toEqual(before);
    for (const change of [
      { roomId:'spec002:C09' }, { issuedInventory:[] }, { completedObjectiveIds:run.completedObjectiveIds.slice(0,5) },
      { completedQuestIds:[world.charters[option === 'span-works' ? 'courier-escort' : 'span-works'].questId] },
      { choices:{ 'IC-B1':null, 'IC-B2':null } },
      { choices:{ ...run.choices,'IC-B2':{ ...end.choices['IC-B2'], option:option === 'span-works' ? 'IC-E1' : 'IC-E2' } } },
      { choices:{ ...run.choices,'IC-B2':{ ...end.choices['IC-B2'], option:'IC-E3',repair:null } } },
    ]) expect(hallBriefing({ ...run, ...change })).toBeUndefined();
  });

  it('settles the six VLAN 10 ends without importing a rehearsal receipt', () => {
    const { tree, topology } = hallBriefing(open('span-works'))!;
    const episode = validateEpisodeCatalog([{ manifest:catalog }]);
    if (!episode.ok) throw new Error('Expected city catalog');
    expect(validateTopologies([topology],episode.registry)).toEqual([]);
    expect(tree).toMatchObject({ vid:10, confirmed:false, traffic:null, root:'Alder' });
    expect(Object.fromEntries(tree.leaves.map(p => [p.id,[p.end.role,p.end.state]]))).toEqual(events.linkLoss.settled.ends);
    expect(tree.leaves.filter(p => !p.up).map(p => p.id)).toEqual(['A2','C1']);
    expect(tree.leaves.find(p => p.id === 'C2')).toMatchObject({ peerId:'B2',transits:true,bridge:{rootCost:8} });
  });

  it('classifies a cold untagged request on C3, learns once and observes a single copy at C5', () => {
    const { ask, comparisonCopies, topology } = hallBriefing(open('courier-escort'))!;
    const ports = topology.devices.flatMap(d => d.ports).filter(p => p.membership.mode === 'access');
    expect(Object.fromEntries(ports.map(p => [p.id,p.membership.dataVlanId]))).toEqual({
      'spec002:C3':'spec002:VLAN-20', 'spec002:C5':'spec002:VLAN-20',
      'spec002:A3':'spec002:VLAN-10', 'spec002:C4':'spec002:VLAN-10',
    });
    expect(ask.capture?.length).toBe(64);
    expect(ask.reception?.outcome).toBe('accept');
    expect([...ask.capture!.slice(0,14)]).toEqual([255,255,255,255,255,255,2,0,0,0,16,49,8,6]);
    expect([...ask.capture!.slice(20,42)]).toEqual([0,1,2,0,0,0,16,49,192,0,2,31,0,0,0,0,0,0,192,0,2,1]);
    expect([...ask.capture!.slice(60)]).toEqual([0x69,0x72,0xa9,0xce]);
    expect(ask.databaseBefore.rows).toEqual([]);
    expect(ask.databaseAfter.rows).toEqual([{ kind:'dynamic',mac:'02:00:00:00:10:31',portId:'spec002:C3',vid:20,lastSeenTick:1 }]);
    expect(ask.excluded).toMatchObject({ 'spec002:C2':'outside-vlan', 'spec002:C4':'no-physical-link' });
    expect(ask.egress.map(e => e.portId)).toEqual(['spec002:C5']);
    expect(comparisonCopies).toBe(1);
    expect(hall.stations.gateway.mac).toBe('02:00:00:00:10:01');
    expect(hall.stations.comparison.mac).toBe('02:00:00:00:20:35');
  });
});

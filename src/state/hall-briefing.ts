// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import hall from '../../content/spec002/rooms/C11.json' with { type: 'json' };
import layouts from '../../content/spec002/topologies.json' with { type: 'json' };
import profile from '../../content/spec002/canopy-tree.json' with { type: 'json' };
import type { scenarioTopology } from '../content/schema-types.generated';
import { receiveEthernetFrame } from '../domain/ethernet-integrity';
import { createForwardingDatabase, type IngressState } from '../domain/forwarding-database';
import { replayLinkTrace } from '../domain/link-trace';
import { readCanopy, shortId, type CanopyReading } from './canopy-reading';
import { crewAccess } from './city-walk';
import type { AccessRepair } from './city-signature';
import type { CityRun } from './types';

const { stations } = hall;
const source = layouts.find(t => t.id === profile.topologyId) as scenarioTopology;
const id = (short: string) => 'spec002:' + short;
const vlan = (vid: number) => id('VLAN-' + vid);

/** Each repair sets the whole pair. Moving to the spare leaves an empty C3
 * with its original access assignment. C5 stays on the comparison district. */
export function hallStations(repair: AccessRepair | null) {
  const { messenger, spare } = stations;
  if (repair === null) return stations;
  if (repair !== 'port-reassignment' && repair !== 'spare-jack') throw Error('Unknown Hall jack setting.');
  const moved = repair === 'spare-jack';
  return { ...stations,
    messenger: { ...messenger, vid:spare.vid, port:moved ? spare.port : messenger.port },
    spare: moved ? { ...spare, name:'Vacant', port:messenger.port, vid:messenger.vid } : spare,
  };
}

/** Start from the settled surviving spans. Only the trunk identities are
 * shared with the rehearsal. Every Hall jack, host and address table is new. */
export function hallWiring(tree: CanopyReading, repair: AccessRepair | null) {
  const jacks = hallStations(repair);
  const live = tree.leaves.filter(p => p.up);
  const trunks = new Map(live.map(p => [p.end.portId, p.end.state]));
  const topology: scenarioTopology = {
    id: id('TOPOLOGY-hearing'), roomId: hall.id, observationPortIds: [],
    vlans: [...source.vlans, { id: vlan(20), vid: 20 }],
    devices: source.devices.filter(d => d.kind === 'bridge').map(d => ({
      ...d, ports: d.ports.filter(p => trunks.has(p.id)),
    })),
    links: source.links.filter(l => l.ends.every(p => trunks.has(p))),
  };
  for (const { bridge, port, vid, mac } of Object.values(jacks)) {
    const jack = id(port), nic = jack + '-nic';
    topology.devices.find(d => d.id === id(bridge))!.ports.push({
      id: jack, medium: 'copper', membership: { mode:'access', dataVlanId:vlan(vid) },
    });
    topology.observationPortIds.push(jack);
    if (!mac) continue; // The spare is present, with no lead.
    topology.devices.push({ id: jack + '-host', kind:'host',
      ports: [{ id:nic, medium:'copper', membership:{ mode:'endpoint' } }] });
    topology.links.push({ id: jack + '-drop', medium:'copper', ends:[jack,nic] });
  }
  const bridges = topology.devices.filter(d => d.kind === 'bridge').map(d => {
    const database = createForwardingDatabase(d.id,0,300);
    if (database.kind === 'authoring-error') throw new Error(database.reason);
    const states: Record<string, Record<string, IngressState>> = {};
    for (const p of d.ports) {
      const data = p.membership.dataVlanId;
      const state = data ? 'forwarding' : trunks.get(p.id);
      if (!state || !topology.links.some(l => l.ends.includes(p.id))) continue;
      (states[data ?? tree.vlanId] ??= {})[p.id] = state;
    }
    return { database, states };
  });
  const capture = Uint8Array.from(hall.requestHex.split(' '), pair => parseInt(pair,16));
  return { topology, bridges, capture, jacks };
}

function openingRequest(tree: CanopyReading) {
  const { topology, bridges, capture } = hallWiring(tree,null);
  const request = replayLinkTrace({ topology, bridges, profileId: hall.profileId, caseId:hall.caseId,
    frameProfile:'quay', attempt:tree.attempt, configurationRevision:tree.revision }, [
    { kind:'receive', tick:1, stepId:'misfiled-request', ingressPortId:id(stations.messenger.port), captureFcs:'included', capture },
  ]);
  if (request.kind === 'authoring-error') throw new Error(request.reason);
  const ask = request.steps[0]!;
  // A transmitted copy by itself is insufficient. Check the wire at C5.
  const copy = ask.egress[0];
  if (!copy || ask.egress.length !== 1 || shortId(copy.portId) !== stations.comparison.port) {
    throw new Error('Expected only the comparison jack on the opening request');
  }
  const reception = receiveEthernetFrame(copy.capture, 'included', 'quay');
  if (reception.kind !== 'reception' || reception.outcome !== 'accept' ||
      copy.capture.length !== capture.length || !capture.every((b,i) => b === copy.capture[i])) {
    throw new Error('Invalid comparison copy');
  }
  return { topology, ask, comparisonCopies: ask.egress.length };
}

/** A reading of the uncorrected station. There is no city visit writer,
 * repair, choice, receipt, signature or objective transition here. */
export function hallBriefing(run: CityRun) {
  const crew = crewAccess(run);
  if (!crew?.hallAction || (crew.option !== 'span-works' && crew.option !== 'courier-escort')) return;
  const tree = readCanopy('span',2,run.attempt);
  return { crew, text: hall.crews[crew.option], action:crew.hallAction, tree, ...openingRequest(tree) };
}

export type HallBriefing = NonNullable<ReturnType<typeof hallBriefing>>;

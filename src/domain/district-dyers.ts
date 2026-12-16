// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import room from '../../content/spec002/rooms/C05.json';
import maps from '../../content/spec002/topologies.json';
import type { scenarioTopology } from '../content/schema-types.generated';
import { pressSpecimen } from './customs-ticket';
import { createForwardingDatabase } from './forwarding-database';
import { replayLinkTrace } from './link-trace';
import { formatMacAddress } from './mac-address';

export type Jack = 'desk' | 'office';
export interface DyeRack {
  /** The jack carrying the lead and the jack assigned 20 are independent. */
  readonly lead: Jack;
  readonly twenty: Jack;
}

const stationPorts = ['desk', 'office', 'registry'] as const;
const district = room.districts;
const port = (side: string, jack: string) => 'spec002:' + side + '-' + jack;
const hex = (value: Uint8Array) => Array.from(value, n => n.toString(16).padStart(2, '0')).join(' ');

export function jackVid(rack: DyeRack, jack: Jack) {
  return jack === rack.twenty ? district.desk : district.office;
}

/** Fit the six station taps on the declared span. A jack swap moves the
 * sender's physical link. The other two districts retain live test stations. */
export function districtTopology(rack: DyeRack) {
  const map = structuredClone(maps.find(t => t.id === 'spec002:TOPOLOGY-tagbridge')) as scenarioTopology;
  map.id = 'spec002:TOPOLOGY-dyers';
  map.roomId = room.id;
  map.observationPortIds = [];
  for (const side of ['west','east']) {
    const bridge = map.devices.find(d => d.id === port(side,'bridge'))!;
    const span = bridge.ports.find(p => p.id === port(side,'span'))!;
    const lead = side === 'west' ? rack.lead : 'desk';
    bridge.ports = [span];
    if (side === 'west') map.links.find(l => l.id === port(side,'drop'))!.ends = ['spec002:sender-nic', port(side,lead)];
    map.observationPortIds.push(span.id);
    for (const jack of stationPorts) {
      const id = port(side,jack);
      const vid = side === 'west' && jack !== 'registry' ? jackVid(rack,jack) : district[jack];
      bridge.ports.push({ id, medium:'copper', membership:{ mode:'access', dataVlanId:'spec002:VLAN-' + vid } });
      map.observationPortIds.push(id);
      if (jack === lead) continue;
      const nic = id + '-nic';
      map.devices.push({ id:id + '-station', kind:'host', ports:[{ id:nic, medium:'copper', membership:{ mode:'endpoint' } }] });
      map.links.push({ id:id + '-drop', ends:[id,nic], medium:'copper' });
    }
  }
  return map;
}

/** Each pull sends one real Foundry letter with independent empty tables.
 * East can read only the exact copy West emitted. */
export function dyeLetter(rack: DyeRack, attempt: number, configurationRevision: number) {
  const topology = districtTopology(rack);
  const bridges = topology.devices.filter(device => device.kind === 'bridge').map(device => {
    const database = createForwardingDatabase(device.id, 0, 10);
    if (database.kind === 'authoring-error') throw new Error(database.reason);
    const states = Object.fromEntries(topology.vlans.map(vlan => [vlan.id,
      Object.fromEntries(device.ports.map(p => [p.id, 'forwarding' as const]))]));
    return { database, states };
  });
  const trace = replayLinkTrace({ topology, bridges, attempt, configurationRevision,
    profileId:room.profileId, caseId:'spec002:dyers-' + rack.twenty + '-' + rack.lead }, [
    { kind:'receive', stepId:'west-rack', tick:1, ingressPortId:port('west',rack.lead),
      capture:pressSpecimen('intact'), captureFcs:'included' },
    { kind:'receive-copy', stepId:'east-reel', tick:2, fromStepId:'west-rack', egressPortId:port('west','span') },
  ]);
  if (trace.kind === 'authoring-error') throw new Error(trace.reason);
  const west = trace.steps[0]!, east = trace.steps[1]!;
  const copies = (side: 'west' | 'east', jack: string) => (side === 'west' ? west : east)
    .egress.filter(copy => copy.portId === port(side,jack)).length;
  const counters = {
    westDesk:copies('west','desk'), westOffice:copies('west','office'), westRegistry:copies('west','registry'),
    eastDesk:copies('east','desk'), eastOffice:copies('east','office'), eastRegistry:copies('east','registry'),
  };
  const frame = west.capture!, span = east.capture!, output = east.egress[0]!.capture;
  const fields = {
    ...rack, ...counters,
    source:formatMacAddress(frame.subarray(6,12)), destination:formatMacAddress(frame.subarray(0,6)),
    ingressPortId:west.ingressPortId, admitVid:west.classifiedVlan!.vid, eastVid:east.classifiedVlan!.vid,
    before:west.databaseBefore.rows, after:west.databaseAfter.rows,
    eastBefore:east.databaseBefore.rows, eastAfter:east.databaseAfter.rows,
    observedEgress:west.egress.map(e => e.portId), eastEgress:east.egress.map(e => e.portId),
    switchedAt:west.observerId, forwardedAt:east.observerId,
    accessOctets:frame.length, etherType:hex(frame.subarray(12,14)), packet:hex(west.payload!),
    accessFcs:hex(frame.slice(-4)), spanTag:hex(span.subarray(12,16)), spanOctets:span.length, spanFcs:hex(span.slice(-4)),
    outputOctets:output.length, outputType:hex(output.subarray(12,14)), outputFcs:hex(output.slice(-4)),
  };
  const delivered = fields.admitVid === district.desk && fields.eastVid === district.desk &&
    counters.eastDesk === 1 && counters.eastOffice === 0 && counters.eastRegistry === 0 && west.egress.length === 1;
  return { trace, fields, delivered };
}

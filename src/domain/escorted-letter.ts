// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import quay from '../../content/spec002/rooms/C04.json' with { type: 'json' };
import profile from '../../content/spec002/canopy-tree.json' with { type: 'json' };
import outages from '../../content/spec002/canopy-outages.json' with { type: 'json' };
import layouts from '../../content/spec002/topologies.json' with { type: 'json' };
import type { scenarioTopology } from '../content/schema-types.generated';
import { receiveEthernetFrame } from './ethernet-integrity';
import { createForwardingDatabase } from './forwarding-database';
import { replayLinkTrace, type LinkTraceAction } from './link-trace';
import { resolveQuayDelivery } from './neighbor-resolution';
import { readCanopyOutage } from './tree-events';

const source = layouts.find(t => t.id === profile.topologyId) as scenarioTopology;
const loss = outages.find(o => o.change.kind === 'link')!;

/** The courier takes the working Quay pair, never the Hall messenger.
 * Use the actual ask, answer and directed letter from the cold Quay press.
 * For this relay the two stations terminate a new copy of the surviving
 * line on its dedicated jacks. All three bridges start with empty tables. */
export function escortLetter(attempt: number) {
  const press = resolveQuayDelivery({ ...quay.letters.remote, decision:'via-gateway', caseId:'spec002:gateway-miss',
    attempt, configurationRevision:quay.revision, initialCache:[], targetAddressAssigned:true });
  if (press.kind === 'authoring-error') throw new Error(press.reason);
  const reply = press.trace[1]?.wire, envelope = press.trace[2]?.wire;
  if (!reply || !('arp' in reply) || !envelope || !('ip' in envelope) || reply.arp.operation !== 2 ||
      reply.arp.senderProtocol !== press.nextHop || reply.arp.senderHardware !== envelope.ethernet.dst ||
      press.receipt?.observer !== 'gateway') throw new Error('Missing working Quay pair');

  const live = readCanopyOutage(source, profile, loss, 2, attempt);
  if (live.kind === 'authoring-error') throw new Error(live.reason);
  const ends = new Map(live.ends.filter(e => !live.downEnds.includes(e.portId)).map(e => [e.portId, e.state]));
  const topology: scenarioTopology = { ...source, roomId:quay.id, observationPortIds:[],
    devices:source.devices.filter(d => d.kind === 'bridge').map(d => ({ ...d, ports:d.ports.filter(p => ends.has(p.id)) })),
    links:source.links.filter(l => l.ends.every(p => ends.has(p))) };
  for (const { bridgeId, portId } of [loss.requester, loss.responder]) {
    const nic = portId + '-nic';
    topology.devices.find(d => d.id === bridgeId)!.ports.push({
      id:portId, medium:'copper', membership:{ mode:'access', dataVlanId:profile.vlanId },
    });
    topology.devices.push({ id:portId + '-station', kind:'host',
      ports:[{ id:nic, medium:'copper', membership:{ mode:'endpoint' } }] });
    topology.links.push({ id:portId + '-drop', medium:'copper', ends:[portId,nic] });
    ends.set(portId, 'forwarding');
  }
  const bridges = topology.devices.filter(d => d.kind === 'bridge').map(d => {
    const database = createForwardingDatabase(d.id, 0, 300);
    if (database.kind === 'authoring-error') throw new Error(database.reason);
    const ports = Object.fromEntries(d.ports.map(p => [p.id, ends.get(p.id)!]));
    return { database, states:{ [profile.vlanId]:ports } };
  });
  const scenario = { topology, bridges, profileId:'spec002:C04-escort-v1', caseId:loss.caseId,
    frameProfile:'quay' as const, configurationRevision:live.configurationRevision, attempt };
  const actions: LinkTraceAction[] = [];
  const trips = press.trace.map(({ bridge }, i) => {
    const from = i === 1 ? loss.responder : loss.requester;
    const to = i === 1 ? loss.requester : loss.responder;
    const capture = bridge.capture!;
    const start = actions.length;
    actions.push({ kind:'receive', stepId:bridge.stepId, tick:bridge.tick, ingressPortId:from.portId, captureFcs:'included', capture });
    for (let crossing = 0; crossing < bridges.length; crossing++) {
      const path = replayLinkTrace(scenario, actions);
      if (path.kind === 'authoring-error') throw new Error(path.reason);
      const last = path.steps.at(-1)!, copy = last.egress[0];
      if (last.egress.length !== 1 || !copy) throw new Error('The escort lost its single surviving route');
      if (copy.portId === to.portId) {
        const rx = receiveEthernetFrame(copy.capture, 'included', 'quay');
        if (rx.kind !== 'reception' || rx.outcome !== 'accept' || copy.capture.length !== capture.length ||
            !capture.every((b,n) => b === copy.capture[n])) throw new Error('The Quay copy failed at the far jack');
        return { receivedAt:copy.portId, steps:path.steps.slice(start), capture:copy.capture };
      }
      actions.push({ kind:'receive-copy', stepId:bridge.stepId + '-' + crossing, tick:bridge.tick,
        fromStepId:last.stepId, egressPortId:copy.portId });
    }
    throw new Error('The escort did not reach its local addressee');
  });
  return { press, trips, reply:reply.arp, envelope, revision:live.configurationRevision };
}

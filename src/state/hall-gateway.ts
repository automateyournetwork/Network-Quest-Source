// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import hall from '../../content/spec002/rooms/C11.json' with { type: 'json' };
import { ethernetFcs, receiveEthernetFrame } from '../domain/ethernet-integrity';
import { replayLinkTrace, type LinkTraceAction, type LinkTraceStep } from '../domain/link-trace';
import { encodeNeighborFrame } from '../domain/neighbor-resolution';
import { shortId, type CanopyReading } from './canopy-reading';
import type { AccessRepair } from './city-signature';
import { hallWiring } from './hall-briefing';

const { messenger, gateway, comparison } = hall.stations;
const id = (p: string) => 'spec002:' + p;
const hex = (bytes: Uint8Array) => [...bytes].map(v => v.toString(16).padStart(2,'0')).join(' ');
const mac = (value: string) => value.split(':').map(v => parseInt(v,16));
const ip = (value: string) => value.split('.').map(Number);

/** The gateway answers the observed ordinary Ethernet/IPv4 request only.
 * No useful mapping comes from sight of a cable or a forwarded copy. */
function answer(request: Uint8Array) {
  const target = mac(gateway.mac), requester = mac(messenger.mac);
  const fields = [255,255,255,255,255,255,...requester,8,6,0,1,8,0,6,4,0,1,
    ...requester,...ip(messenger.address)];
  if (!fields.every((v,i) => request[i] === v) || !ip(gateway.address).every((v,i) => request[38+i] === v)) {
    throw Error('Unexpected requester, target or ARP format at A3.');
  }
  const reply = new Uint8Array(64);
  reply.set([...requester,...target,8,6,0,1,8,0,6,4,0,2,...target,...ip(gateway.address),...requester,...ip(messenger.address)]);
  reply.set(ethernetFcs(reply.subarray(0,60)),60);
  return reply;
}

/** A new cold trial on the specified settled tree. All endpoint taps inspect
 * actual emitted octets. Follow even broadcast copies off the gateway path.
 * An intact A–C therefore also records the discard on the alternate branch. */
function openCircuit(tree: CanopyReading, repair: AccessRepair | null, revision: number) {
  if (tree.exercise !== 'span' || tree.vid !== 10 || !tree.root || (tree.step !== 0 && tree.step !== 2)) {
    throw Error('Select an intact or settled Hall tree before testing.');
  }
  const { topology, bridges, capture, jacks } = hallWiring(tree,repair);
  const scenario = { profileId:hall.profileId, caseId:'spec002:gateway-check', frameProfile:'quay',
    configurationRevision:revision, attempt:tree.attempt, topology, bridges } as const;
  const actions: LinkTraceAction[] = [];
  const steps: LinkTraceStep[] = [];
  const ingress = jacks.messenger.port;

  function follow(label: string, port: string, wire: Uint8Array) {
    const queue: { action: LinkTraceAction; legs: string[] }[] = [{
      action:{kind:'receive', ingressPortId:id(port), capture:wire, captureFcs:'included',
        stepId:label, tick:actions.length+1}, legs:[],
    }];
    const taps = new Map<string,{ legs:string[]; bytes:Uint8Array }>();
    const crossed = new Set<string>();
    for (const { action, legs } of queue) {
      actions.push({ ...action, tick:actions.length+1 });
      const trace = replayLinkTrace(scenario,actions);
      if (trace.kind === 'authoring-error') throw Error(trace.reason);
      const step = trace.steps.at(-1)!;
      steps.push(step);
      if (step.reception?.outcome !== 'accept' || step.classifiedVlan?.vid !== jacks.messenger.vid) {
        throw Error('Unexpected Hall frame integrity or classification.');
      }
      for (const copy of step.egress) {
        if (crossed.has(copy.portId)) throw Error('Repeated Hall egress on a settled tree.');
        crossed.add(copy.portId);
        const next = [...legs,shortId(step.ingressPortId!) + ' → ' + shortId(copy.portId)];
        if (topology.observationPortIds.includes(copy.portId)) {
          const read = receiveEthernetFrame(copy.capture,'included','quay');
          if (read.kind !== 'reception' || read.outcome !== 'accept' ||
            copy.capture.length !== wire.length || !wire.every((v,i) => copy.capture[i] === v)) {
            throw Error('Unexpected endpoint copy at ' + copy.portId);
          }
          taps.set(shortId(copy.portId),{legs:next,bytes:copy.capture});
        } else {
          queue.push({action:{kind:'receive-copy', stepId:label+'-'+shortId(copy.portId), tick:0,
            fromStepId:step.stepId, egressPortId:copy.portId},legs:next});
        }
      }
    }
    return taps;
  }

  const heard = follow('request',ingress,capture);
  const atGateway = heard.get(gateway.port);
  const reply = atGateway && answer(atGateway.bytes);
  const sent = steps.length;
  const addressed = reply && follow('answer',gateway.port,reply);
  const delivered = addressed?.get(ingress);
  const vlan20Copies = Number(heard.has(comparison.port));
  const vid = steps[0]!.classifiedVlan!.vid;
  const directed = !!delivered && addressed?.size === 1 && steps.slice(sent).every(s =>
    s.events.includes('forward-unicast') && s.egress.length === 1);
  const excluded = vid === gateway.vid && vlan20Copies === 0 && steps[0]!.excluded[id(comparison.port)] === 'outside-vlan';
  if (heard.size !== 1 || (repair ? !directed || !excluded : atGateway || !vlan20Copies)) {
    throw Error('Inconsistent local delivery controls.');
  }
  const fields = {
    repair, ingress, vid, vlan20Copies, excluded, treeStep:tree.step, gatewayRequest:!!atGateway,
    gatewayReply:directed, receivedAt:delivered ? ingress : null,
    sender:messenger.mac, targetIp:gateway.address, gateway:delivered ? gateway.mac : null,
    requestHex:hex(capture), replyHex:delivered ? hex(delivered.bytes) : null,
    out:(atGateway ?? heard.get(comparison.port))!.legs, back:delivered?.legs ?? [],
    frames:steps.map(s => ({tick:s.tick, from:shortId(s.ingressPortId!), vid:s.classifiedVlan!.vid,
      sent:s.egress.map(p => shortId(p.portId)).join(', '), action:s.events.at(-1)!, phase:s.tick<=sent?'request':'reply'})),
  };
  return { fields, steps, topology, follow, delivered };
}

export function testHallGateway(tree: CanopyReading, repair: AccessRepair | null, revision: number) {
  const { fields, steps, topology } = openCircuit(tree,repair,revision);
  return { fields, steps, topology };
}

/** A fresh ARP exchange supplies this frame's destination. Only a matching
 * data frame at the local gateway earns a receipt. No router is simulated. */
export function deliverToGateway(tree: CanopyReading, repair: AccessRepair, revision: number,
  letter: { destinationIp: string; nextHop: string }) {
  const { fields, steps, follow, delivered } = openCircuit(tree,repair,revision);
  if (!delivered || !fields.gatewayReply || !fields.excluded || fields.targetIp !== letter.nextHop) return null;
  const macAt = (bytes: Uint8Array, i: number) => hex(bytes.subarray(i,i+6)).replaceAll(' ',':');
  const resolved = macAt(delivered.bytes,22);
  if (resolved !== macAt(delivered.bytes,6) || resolved !== gateway.mac) return null;
  const data = encodeNeighborFrame({
    ethernet:{ type:'0x0800', src:messenger.mac, dst:resolved },
    ip:{ src:messenger.address, dst:letter.destinationIp },
  });
  const copies = follow('letter',fields.ingress,data), received = copies.get(gateway.port);
  if (!received || copies.size !== 1 || macAt(received.bytes,0) !== gateway.mac) return null;
  return { tick:steps.length, ingress:fields.ingress, vlan:fields.vid, gatewayMac:resolved,
    nextHop:letter.nextHop, remoteIp:received.bytes.subarray(30,34).join('.'), lastHop:gateway.port,
    route:received.legs, frame:hex(received.bytes) };
}
export type GatewayTest = ReturnType<typeof testHallGateway>;

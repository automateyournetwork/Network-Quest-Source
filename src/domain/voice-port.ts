// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import exhibit from '../../content/spec002/exhibits/voice-port.json';
import { pressSpecimen } from './customs-ticket';
import { districtTopology } from './district-dyers';
import { ethernetFcs } from './ethernet-integrity';
import { createForwardingDatabase } from './forwarding-database';
import { replayLinkTrace, type LinkTraceAction } from './link-trace';
import { inspectLetter } from './tagbridge';

export type PhoneLetter = keyof typeof exhibit.letters;
const id = (key: string) => 'spec002:' + key;
const local = (port: string) => port.replace(/^spec002:/,'');
const office = id('west-office');

/** Only the bench owns this rack. The player's Dyers assignment and
 * Tagbridge swatch stay where they left them, even during the plain control. */
export function fitPhone(letter: PhoneLetter) {
  if (!Object.hasOwn(exhibit.letters,letter)) throw new Error('Unknown phone letter.');
  const card = exhibit.letters[letter];
  const setup = exhibit.configurations[card.setup as keyof typeof exhibit.configurations];
  const topology = districtTopology({ lead:'office', twenty:'desk' });
  const jack = topology.devices.flatMap(d => d.ports).find(p => p.id === office)!;
  const dataVlanId = id('VLAN-' + setup.dataVid);
  jack.membership = setup.voiceVid === null ? { mode:'access', dataVlanId }
    : { mode:'voice-access', dataVlanId, voiceVlanId:id('VLAN-' + setup.voiceVid) };
  return { topology, card, setup };
}

/** Start with the Foundry specimen. An optional C-tag belongs between the
 * addresses and type. Recompute the FCS over the actual outgoing bytes. */
function specimen(tag: typeof exhibit.letters[PhoneLetter]['tag']) {
  const plain = pressSpecimen('intact');
  if (!tag) return plain;
  const capture = new Uint8Array(plain.length + 4);
  capture.set(plain.subarray(0,12));
  const header = new DataView(capture.buffer);
  header.setUint16(12,0x8100);
  header.setUint16(14,tag.pcp << 13 | tag.dei << 12 | tag.vid);
  capture.set(plain.subarray(12,-4),16);
  capture.set(ethernetFcs(capture.subarray(0,-4)),capture.length-4);
  return capture;
}

export function sendPhoneLetter(letter: PhoneLetter, attempt: number) {
  const { topology, card, setup } = fitPhone(letter);
  const bridges = topology.devices.filter(d => d.kind === 'bridge').map(bridge => {
    const database = createForwardingDatabase(bridge.id,0,10);
    if (database.kind === 'authoring-error') throw new Error(database.reason);
    const states = Object.fromEntries(topology.vlans.map(vlan => [vlan.id,
      Object.fromEntries(bridge.ports.map(p => [p.id,'forwarding' as const]))]));
    return { database, states };
  });
  const scenario = { profileId:exhibit.profileId, caseId:id(letter), configurationRevision:setup.revision,
    topology, bridges, attempt };
  const first: LinkTraceAction = { kind:'receive', stepId:'station-in', tick:1, ingressPortId:id(card.port),
    capture:specimen(card.tag), captureFcs:'included' };
  let trace = replayLinkTrace(scenario,[first]);
  if (trace.kind === 'authoring-error') throw new Error(trace.reason);
  // A rejected local sample produces no span copy and no second receive.
  const transit = trace.steps[0]!.egress.find(edge => edge.portId.endsWith('-span'));
  if (transit) {
    trace = replayLinkTrace(scenario,[first,{ kind:'receive-copy', stepId:'span-in', tick:2,
      fromStepId:first.stepId, egressPortId:transit.portId }]);
    if (trace.kind === 'authoring-error') throw new Error(trace.reason);
  }
  const taps = trace.steps.flatMap(step => [
    { port:local(step.ingressPortId!), direction:'in', frame:inspectLetter(step.capture!) },
    ...step.egress.map(copy => ({ port:local(copy.portId), direction:'out', frame:inspectLetter(copy.capture) })),
  ]);
  const copies = ['west','east'].flatMap(side => ['desk','office','registry'].map(jack =>
    taps.filter(tap => tap.direction === 'out' && tap.port === side + '-' + jack).length));
  return { trace, taps, copies, office:taps.find(t => t.port === local(office))!,
    span:taps.find(t => t.direction === 'out' && t.port.endsWith('-span')) ?? null };
}
export type PhoneReading = ReturnType<typeof sendPhoneLetter>;

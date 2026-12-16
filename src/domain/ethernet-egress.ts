// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { scenarioTopology } from '../content/schema-types.generated.ts';
import { selectOrdinaryEgress } from './bridge-forwarding.ts';
import type { CaptureFcs, FrameProfile } from './ethernet-frame.ts';
import { ethernetFcs } from './ethernet-integrity.ts';
import { stepForwardingDatabase, type ForwardingDatabase, type VlanPortStates } from './forwarding-database.ts';
import { admitVlanFrame } from './vlan-port.ts';

interface Receive {
  readonly ingressPortId: string;
  readonly tick: number;
  readonly capture: Uint8Array;
  readonly captureFcs: CaptureFcs;
}

type Admitted = Extract<ReturnType<typeof admitVlanFrame>, { kind: 'admitted' }>;

function encodeCopy(source: Uint8Array, admission: Admitted, tagged: boolean) {
  const inputTypeOffset = admission.wireTag ? 16 : 12;
  const outputTypeOffset = tagged ? 16 : 12;
  const typeAndBody = source.subarray(inputTypeOffset, admission.reception.frame.protectedOctets);
  // Removing a tag from a minimum-size frame can require up to four more padding octets.
  const protectedLength = Math.max(60, outputTypeOffset + typeAndBody.length);
  const image = new Uint8Array(protectedLength + 4);
  image.set(source.subarray(0, 12));
  if (tagged) {
    const { pcp = 0, dei = 0 } = admission.wireTag ?? {};
    const header = new DataView(image.buffer);
    header.setUint16(12, 0x8100);
    header.setUint16(14, (pcp << 13) | (dei << 12) | admission.vid);
  }
  image.set(typeAndBody, outputTypeOffset);
  image.set(ethernetFcs(image.subarray(0, protectedLength)), protectedLength);
  return image;
}

/** Receive a single ordinary frame on a validated, unbundled topology. Each selected physical
 * egress gets its own full capture. The caller can deliver that copy to the far port as a new step.
 */
export function forwardEthernetFrame(
  topology: scenarioTopology, database: ForwardingDatabase, states: VlanPortStates, receive: Receive, profile: FrameProfile = 'foundry',
) {
  const admission = admitVlanFrame(topology, receive.ingressPortId, receive.capture, receive.captureFcs, profile);
  if (admission.kind === 'authoring-error') return admission;
  const learning = stepForwardingDatabase(topology, database, receive.tick, states, admission);
  if (learning.kind === 'authoring-error') return learning;
  const selection = selectOrdinaryEgress(topology, learning.database, admission, states);
  if (selection.kind === 'authoring-error') return selection;

  const copies: { portId: string; capture: Uint8Array }[] = [];
  if (admission.kind === 'admitted' && selection.egress.length) {
    const bridge = topology.devices.find(device => device.id === admission.bridgeId)!;
    for (const portId of selection.egress) {
      const { membership } = bridge.ports.find(port => port.id === portId)!;
      if (membership.mode === 'voice-access' && membership.voiceVlanId === membership.dataVlanId) {
        return {
          kind: 'authoring-error',
          reason: `The voice and data VLAN coincide at ${portId}. This egress profile needs a wire policy to distinguish them.`,
        } as const;
      }
      const tagged = membership.mode === 'trunk'
        ? membership.tagNative === true || membership.nativeVlanId !== admission.vlanId
        : membership.mode === 'voice-access' && membership.voiceVlanId === admission.vlanId;
      copies.push({ portId, capture: encodeCopy(receive.capture, admission, tagged) });
    }
  }
  return { kind: 'bridge-receive', admission, learning, selection, copies } as const;
}

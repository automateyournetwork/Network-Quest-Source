// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { cityPortMembership, scenarioTopology } from '../content/schema-types.generated.ts';
import type { CaptureFcs, FrameProfile } from './ethernet-frame.ts';
import { receiveEthernetFrame } from './ethernet-integrity.ts';

interface WireTag {
  readonly vid: number;
  readonly pcp: number;
  readonly dei: number;
}

type Vlan = scenarioTopology['vlans'][number];

function admit(vlan: Vlan, reason: string) {
  return { kind: 'admitted', vlanId: vlan.id, vid: vlan.vid, reason } as const;
}

function reject(code: 'tag-on-plain-access' | 'not-configured-voice-vid' | 'vid-omitted-on-ingress', reason: string) {
  return { kind: 'rejected', code, reason } as const;
}

function classify(membership: cityPortMembership, vlans: readonly Vlan[], tag: WireTag | null) {
  if (tag && (tag.vid === 0 || tag.vid === 4095)) {
    return { kind: 'authoring-error', reason: `VID ${tag.vid} is outside the ordinary VLAN tags in this exercise.` } as const;
  }

  if (membership.mode === 'trunk') {
    if (!tag && membership.tagNative) {
      return { kind: 'authoring-error', reason: 'This exercise defines untagged trunk reception only for the untagged-native profile.' } as const;
    }
    // T017 resolves every configured identity. An arriving VID can still be outside the allowed set.
    const native = vlans.find(vlan => vlan.id === membership.nativeVlanId)!;
    const vlan = tag ? vlans.find(row => row.vid === tag.vid) : native;
    const reading = tag ? `The tag carries VID ${tag.vid}` : `Untagged traffic maps to local native VLAN ${native.vid}`;
    if (!vlan || !membership.allowedVlanIds!.includes(vlan.id)) {
      return reject('vid-omitted-on-ingress', `${reading}. This trunk excludes that VLAN from its allowed list.`);
    }
    return admit(vlan, `${reading}. This trunk allows VLAN ${vlan.vid}.`);
  }

  if (membership.mode !== 'access' && membership.mode !== 'voice-access') {
    return { kind: 'authoring-error', reason: 'This exercise requires an access or trunk ingress on a bridge.' } as const;
  }
  if (!tag) {
    const data = vlans.find(vlan => vlan.id === membership.dataVlanId)!;
    return admit(data, `This access port assigns untagged traffic to its data VLAN ${data.vid}.`);
  }
  if (membership.mode === 'access') {
    return reject('tag-on-plain-access', `The frame carries VID ${tag.vid}. This plain access port admits only untagged data.`);
  }
  const voice = vlans.find(vlan => vlan.id === membership.voiceVlanId)!;
  if (tag.vid !== voice.vid) {
    return reject('not-configured-voice-vid', `The frame carries VID ${tag.vid}. This phone-facing port admits tagged voice on VID ${voice.vid}.`);
  }
  return admit(voice, `The tag matches the configured voice VLAN ${voice.vid} on this phone-facing port.`);
}

/** Receive one ordinary DL04 capture at an available physical ingress in a T017-validated topology.
 * Only an admitted result supplies the local VLAN for subsequent learning and forwarding.
 */
export function admitVlanFrame(topology: scenarioTopology, ingressPortId: string, capture: Uint8Array, captureFcs: CaptureFcs, profile: FrameProfile = 'foundry') {
  for (const bridge of topology.devices) {
    const port = bridge.ports.find(candidate => candidate.id === ingressPortId);
    if (!port) continue;
    if (bridge.kind !== 'bridge') {
      return { kind: 'authoring-error', ingressPortId, reason: `Port ${ingressPortId} belongs to a ${bridge.kind}. Select a bridge ingress.` } as const;
    }
    const observer = { bridgeId: bridge.id, ingressPortId };
    const reception = receiveEthernetFrame(capture, captureFcs, profile);
    if (reception.kind === 'authoring-error' || reception.outcome !== 'accept') {
      return { ...observer, ...reception };
    }

    const field = reception.frame.fields.find(candidate => candidate.id === 'tci');
    let wireTag: WireTag | null = null;
    if (field) {
      const tci = new DataView(capture.buffer, capture.byteOffset, capture.byteLength).getUint16(field.offset);
      wireTag = { vid: tci & 0x0fff, pcp: tci >>> 13, dei: (tci >>> 12) & 1 };
    }
    return { ...observer, reception, wireTag, ...classify(port.membership, topology.vlans, wireTag) };
  }
  return { kind: 'authoring-error', code: 'unknown-ingress', ingressPortId, reason: `No physical port ${ingressPortId} exists in this topology.` } as const;
}

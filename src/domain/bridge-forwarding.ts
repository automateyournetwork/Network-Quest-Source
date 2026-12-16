// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { cityPortMembership, scenarioTopology } from '../content/schema-types.generated.ts';
import { resolveForwardingBridge, resolveLinkedIngress, type ForwardingDatabase, type VlanPortStates } from './forwarding-database.ts';
import { parseMacAddress } from './mac-address.ts';
import type { admitVlanFrame } from './vlan-port.ts';

export type { VlanPortStates } from './forwarding-database.ts';
type Exclusion = 'ingress' | 'no-physical-link' | 'outside-vlan' | 'learning' | 'discarding' | 'not-destination-port';

function carries(membership: cityPortMembership, vlanId: string) {
  if (membership.mode === 'trunk') return membership.allowedVlanIds!.includes(vlanId);
  return membership.dataVlanId === vlanId || membership.voiceVlanId === vlanId;
}

function error(reason: string) {
  return { kind: 'authoring-error', reason } as const;
}

/** DL03 ordinary data in a validated, unbundled topology. Each listed link is up.
 * Supply the FDB after the receive step (expiry and source learning) and the
 * port states for that same step. Selection is read-only, including on a hit.
 */
export function selectOrdinaryEgress(
  topology: scenarioTopology, database: ForwardingDatabase, admission: ReturnType<typeof admitVlanFrame>,
  states: VlanPortStates,
) {
  if (admission.kind === 'authoring-error') return error(admission.reason);
  const { bridgeId, ingressPortId } = admission;
  if (bridgeId !== database.bridgeId) return error('Select the FDB owned by the receiving bridge.');
  const bridge = resolveForwardingBridge(topology, database, states);
  if (bridge.kind === 'authoring-error') return bridge;
  const ingress = resolveLinkedIngress(topology, bridge, ingressPortId);
  if ('reason' in ingress) return ingress;

  const egress: string[] = [];
  const excluded: Record<string, Exclusion> = {};
  const empty = { kind: 'egress', egress, excluded, copyDestination: null } as const;
  if (admission.kind === 'rejected') return { ...empty, decision: admission.code };
  if (admission.kind === 'reception') {
    return { ...empty, decision: admission.outcome === 'drop' ? 'drop-bad-fcs' : 'integrity-unobserved' } as const;
  }

  const { vlanId, vid } = admission;
  if (!carries(ingress.membership, vlanId) || !topology.vlans.some(vlan => vlan.id === vlanId && vlan.vid === vid)) {
    return error('The admission must identify its receiving port and VLAN in the current topology.');
  }
  if (bridge.bundles?.length) return error('Bundle forwarding needs the logical port and its operational membership.');

  const destination = admission.reception.frame.fields.find(field => field.id === 'destination')!.value;
  const { addressClass } = parseMacAddress(destination, 'destination');
  if (addressClass === 'multicast') return error('Group traffic requires a separate control or multicast profile.');

  const vlanStates = states[vlanId];
  const ingressState = vlanStates?.[ingressPortId];
  if (ingressState === 'learning') return { ...empty, decision: 'withhold-learning-ingress' } as const;
  if (ingressState === 'discarding') return { ...empty, decision: 'discard-ingress' } as const;
  if (ingressState !== 'forwarding') return error(`Declare the state of ${ingressPortId} in VLAN ${vid}.`);

  const hit = addressClass === 'individual'
    ? database.rows.find(row => row.vid === vid && row.mac === destination)
    : undefined;

  const connectedPorts = new Set(topology.links.flatMap(link => link.ends));
  for (const { id, membership } of bridge.ports) {
    if (id === ingressPortId) excluded[id] = 'ingress';
    else if (!connectedPorts.has(id)) excluded[id] = 'no-physical-link';
    else if (!carries(membership, vlanId)) excluded[id] = 'outside-vlan';
    else {
      const state = vlanStates?.[id];
      if (state === 'learning' || state === 'discarding') excluded[id] = state;
      else if (state !== 'forwarding') return error(`Declare the state of ${id} in VLAN ${vid}.`);
      else if (hit && id !== hit.portId) excluded[id] = 'not-destination-port';
      else egress.push(id);
    }
  }

  const result = { kind: 'egress', egress, excluded, copyDestination: egress.length ? destination : null } as const;
  if (addressClass === 'broadcast') return { ...result, decision: 'flood-broadcast' } as const;
  if (!hit) return { ...result, decision: 'flood-unknown-unicast' } as const;
  if (hit.portId === ingressPortId) return { ...result, decision: 'filter-same-ingress' } as const;
  return { ...result, decision: egress.length ? 'forward-unicast' : 'filter-ineligible-destination' } as const;
}

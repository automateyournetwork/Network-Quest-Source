// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

/** Decoded identifiers from one validated VLAN instance. The bridge priority
 * includes its system ID extension and the MAC is in canonical octet order. */
interface BridgeId {
  readonly priority: number;
  readonly mac: string;
}
interface PortId {
  readonly priority: number;
  readonly number: number;
}

export interface RootPortCandidate {
  readonly rootBid: BridgeId;
  readonly totalRootCost: number;
  readonly senderBid: BridgeId;
  readonly senderPortId: PortId;
  readonly receiverPortId: PortId;
}

export function compareBridgeIds(left: BridgeId, right: BridgeId) {
  return left.priority - right.priority || (left.mac < right.mac ? -1 : left.mac > right.mac ? 1 : 0);
}

function comparePortIds(left: PortId, right: PortId) {
  return left.priority - right.priority || left.number - right.number;
}

/** Lower wins. A complete tie has no deciding field. */
export function compareRootPortCandidates(left: RootPortCandidate, right: RootPortCandidate) {
  const fields: [keyof RootPortCandidate, number][] = [
    ['rootBid', compareBridgeIds(left.rootBid, right.rootBid)],
    ['totalRootCost', left.totalRootCost - right.totalRootCost],
    ['senderBid', compareBridgeIds(left.senderBid, right.senderBid)],
    ['senderPortId', comparePortIds(left.senderPortId, right.senderPortId)],
    ['receiverPortId', comparePortIds(left.receiverPortId, right.receiverPortId)],
  ];
  for (const [decidingField, difference] of fields) {
    if (difference !== 0) return { decidingField, order: Math.sign(difference) };
  }
  return { decidingField: null, order: 0 };
}

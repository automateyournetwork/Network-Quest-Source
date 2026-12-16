// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import quest from '../../content/spec002/quests/neighbor-delivery.json';

type Advertisement = (typeof quest.records)[keyof typeof quest.records];
type Slip = (typeof quest.cases)[number];
type Reading = Advertisement & { key: string; ageSec: number; remainingSec: number };
export type Delivery = Slip & {
  readings: Reading[];
  expired: string[];
  lead: Reading | undefined;
};
export type Label = { expired: string; local: string; remote: string };

/** DL10 · one retained advertisement per listed interface, at most one current
 * lead for the addressee and one rejection. An empty page is a valid reading.
 * A missing page, impossible clock or unsupported question is a content error. */
export function readDelivery(slip: Slip, deck = quest): Delivery | null {
  if (deck.profile !== 'spec002:neighbor-delivery-v1' || deck.revision !== 1 || deck.observer !== 'Exchange'
    || !deck.records || !Array.isArray(slip.records) || !['Canopy','Quay'].includes(slip.target)
    || !Number.isSafeInteger(slip.atSec) || slip.atSec < 0) return null;
  const readings: Reading[] = [];
  for (const key of slip.records) {
    if (typeof key !== 'string' || !Object.hasOwn(deck.records,key)) return null;
    const ad = deck.records[key as keyof typeof deck.records];
    if (!ad || !['CDP','LLDP'].includes(ad.protocol) || !['Canopy','Quay'].includes(ad.neighborId)
      || !/^brass-[236]$/.test(ad.localPort) || !/^(?:leaf-7|bell-[15])$/.test(ad.remotePort)
      || !Number.isSafeInteger(ad.lastReceivedSec) || ad.lastReceivedSec < 0 || ad.lastReceivedSec > slip.atSec
      || !Number.isSafeInteger(ad.holdSecAtReceipt) || ad.holdSecAtReceipt <= 0
      || readings.some(row => row.localPort === ad.localPort)) return null;
    const ageSec = slip.atSec - ad.lastReceivedSec;
    readings.push({ ...ad, key, ageSec, remainingSec:Math.max(0,ad.holdSecAtReceipt - ageSec) });
  }
  const expired = readings.filter(row => !row.remainingSec).map(row => row.key);
  const leads = readings.filter(row => row.remainingSec && row.neighborId === slip.target);
  if (leads.length > 1 || expired.length > 1) return null;
  return { ...slip, readings, expired, lead:leads[0] };
}

export function checkLabel(card: Delivery, { expired, local, remote }: Label) {
  if (!expired) return 'Choose an expired lead or None.';
  if (expired !== (card.expired[0] ?? 'none')) {
    const row = card.readings.find(r => r.key === expired);
    if (row) return row.localPort + ' still has ' + row.remainingSec + ' s left. Keep that lead.';
    return expired === 'none' ? 'At zero seconds left a lead goes into history. Check both age and lifetime.'
      : 'Only set aside a lead on this slip. Read the local port.';
  }
  if (!local) return 'Choose the Exchange port or hold the parcel.';
  if (local === 'hold') {
    if (card.lead) return 'A current advertisement names the addressee. Read its two ports together.';
    if (!remote) return 'Choose a reason to hold the parcel.';
    if (remote === 'cable-removed') return 'The register records advertisements. A silent neighbor may still be connected.';
    if (remote !== 'insufficient-evidence') return 'These pages contain no delivery receipt. What do we actually know?';
    return null;
  }
  const selected = card.readings.find(r => r.localPort === local);
  if (!selected) return 'No advertisement on this slip uses that port. Hold the parcel if there is no current match.';
  if (!selected.remainingSec) return local + ' has expired. Look for another current match or hold the parcel.';
  if (selected.neighborId !== card.target) return local + ' names ' + selected.neighborId + '. Read the name on the parcel again.';
  if (!remote) return 'Choose the neighbor port on the same line.';
  if (remote !== selected.remotePort) return 'That remote port does not match ' + local + '. Follow one advertisement across the page.';
  return null;
}

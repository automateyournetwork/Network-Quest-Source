// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import practices from '../../content/spec002/minigames/practices.json' with { type: 'json' };
import { parseMacAddress } from '../domain/mac-address';
import { crossLetter, fitLoom, type CrossingResult } from '../domain/tagbridge';
import { readCanopy, shortId } from './canopy-reading';

export type Practice = 'sort' | 'loom' | 'choir';
export const classes = ['Universal individual', 'Local individual', 'Multicast', 'Broadcast'] as const;
export const wireLabels = { plain:'Untagged', '10':'Tag 10', '20':'Tag 20', '99':'Tag 99', none:'No frame' } as const;
export const orders = ['C1 before C2', 'C2 before C1'] as const;

function stamp({ field, mac }: typeof practices.sort.cases[number]) {
  if (field !== 'source' && field !== 'destination') throw Error('Missing MAC field.');
  const reading = parseMacAddress(mac, field);
  if (reading.verdict !== 'valid') throw Error('Invalid MAC specimen.');
  const { canonical, addressClass, ulBit } = reading;
  const first = canonical.slice(0,2);
  const bits = parseInt(first,16).toString(2).padStart(8,'0');
  const answer = addressClass === 'broadcast' ? classes[3] : addressClass === 'multicast' ? classes[2] : classes[ulBit];
  const reason = addressClass === 'broadcast' ? 'All 48 bits are 1. This special group destination addresses everyone in the broadcast domain.'
    : addressClass === 'multicast' ? 'The rightmost bit is 1, so this is a group destination. The six octets are not all ff.'
    : 'The rightmost bit is 0, so this is an individual address. The next bit is ' + ulBit
      + (ulBit ? ' for local use. This mark alone cannot identify a vendor or a person.' : ' for universal administration. This example is reserved for documentation.');
  return { kind:'sort' as const, field, mac:canonical, first, bits, answer,
    evidence:answer + '. ' + first + ' reads ' + bits + ' in binary. ' + reason };
}

function wire(view: CrossingResult['span']): keyof typeof wireLabels {
  if (!view) return 'none';
  if (!view.tag) return 'plain';
  if (view.vid === 10 || view.vid === 20 || view.vid === 99) return String(view.vid) as '10' | '20' | '99';
  throw Error('Unsupported tag.');
}

function shuttle(trial: string) {
  if (trial !== 'swatch' && trial !== 'omit' && trial !== 'receiver' && trial !== 'control' && trial !== 'native')
    throw Error('Missing loom setting.');
  const loom = fitLoom(trial);
  const { west, east } = loom;
  const jack = west.access.find(a => a.portId === loom.ingress);
  const crossing = crossLetter(loom,1);
  if (!jack || !crossing || !east.access.some(a => a.vid === jack.vid) || west.tagged || east.tagged) throw Error('Missing access reading.');
  const { access, span, landing } = crossing;
  const answer = [wire(access),wire(span),wire(landing)];
  const district = jack.vid;
  const observation = answer.map(key => wireLabels[key]).join(' → ') + '. ';
  const reason = !span ? 'West omits ' + district + ' and sends nothing onto the trunk. East sees no arrival.'
    : !landing ? 'West sends tag ' + span.vid + '. East excludes that district and drops the frame before learning.'
    : span.tag ? 'West adds ' + span.tag + ' for VLAN ' + span.vid + '. East accepts that tag and removes it for the access link.'
    : 'The untagged frame is present. Both ends use native ' + west.native + ', so East files it on ' + east.native + ' and sends an untagged copy.';
  return { kind:'loom' as const, district, west, east, jack:shortId(jack.portId).slice('west-'.length),
    answer, evidence:observation + reason };
}

function leaves(snapshot: string) {
  if (snapshot !== 'span' && snapshot !== 'crossed') throw Error('Missing BPDU snapshot.');
  const reading = readCanopy(snapshot,0);
  const comparison = reading.comparisons.find(c => c.bridgeId === 'spec002:C');
  function heard(id: 'C1' | 'C2') {
    const leaf = reading.leaves.find(l => l.id === id && l.received && !l.prior);
    const source = reading.leaves.find(l => l.id === leaf?.peerId);
    if (!leaf || !source) throw Error('Missing designated report.');
    return { ...leaf.report, id, from:leaf.peerId, sender:source.name, local:leaf.end.protocolPortId,
      add:leaf.end.receivingCost };
  }
  const c1 = heard('C1'), c2 = heard('C2');
  if (!comparison || (comparison.decidingField !== 'totalRootCost' && comparison.decidingField !== 'senderPortId')
    || c1.rootBid !== c2.rootBid || reading.vid !== 10) throw Error('Unknown comparison.');
  const first = shortId(comparison.selectedPortId);
  const answer = first === 'C1' ? orders[0] : orders[1];
  const reason = comparison.decidingField === 'totalRootCost'
    ? 'C1 costs ' + c1.advertisedCost + ' + ' + c1.add + ' = ' + c1.costViaReceiver
      + '. C2 costs ' + c2.advertisedCost + ' + ' + c2.add + ' = ' + c2.costViaReceiver + '. The lower total wins.'
    : 'Both paths cost ' + c1.costViaReceiver + ' with the same root and sender. ' + c2.from + ' (' + c2.senderPortId
      + ') beats ' + c1.from + ' (' + c1.senderPortId + ') before Cedar compares its own port IDs.';
  return { kind:'choir' as const, snapshot, reports:[c1,c2] as const, root:c1.rootBid, answer,
    evidence:answer + '. ' + reason + ' ' + first + ' becomes the root port. This comparison proves no delivery.' };
}

export type PracticeTurn = ReturnType<typeof stamp | typeof shuttle | typeof leaves>;

/** Each tray is a fresh copy of a reviewed exercise. There is deliberately
 * no active run, ticket, objective, companion, clock or write callback here. */
export function practiceTray(kind: Practice, source = practices) {
  try {
    const desk = source[kind];
    if (desk.roomId !== practices[kind].roomId || !desk.method.trim() || !desk.line.trim() || !desk.finish.trim())
      throw Error('Missing practice instructions.');
    const turns = kind === 'sort' ? source.sort.cases.map(stamp)
      : kind === 'loom' ? source.loom.cases.map(shuttle) : source.choir.cases.map(leaves);
    if (turns.length !== { sort:4, loom:5, choir:2 }[kind] ||
      new Set(turns.map(t => String(t.answer))).size !== turns.length) throw Error('Incomplete practice tray.');
    return { ok:true as const, turns };
  } catch {
    return { ok:false as const, message:'Practice unavailable. A specimen needs repair. Exit to keep exploring. No answer was recorded.' };
  }
}

export function comparePractice(turn: PracticeTurn, prediction: string[]) {
  const expected = turn.kind === 'loom' ? turn.answer : [turn.answer];
  const matches = prediction.length === expected.length && expected.every((value,i) => prediction[i] === value);
  return { matches, evidence:turn.evidence };
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import quest from '../../content/spec002/quests/protection-desk.json';
import { parseMacAddress } from './mac-address';

type Deck = typeof quest;
type Admission = Deck['admission'];
type Inspection = Deck['inspection'];
type InspectionSlip = Omit<Inspection['cases'][number],'bindings'|'acls'> & {
  bindings: string[];
  acls: string[] | null;
};
type Witnesses = Deck['witnesses'];
export type Finding = Record<string,string>;

function individual(address: unknown) {
  const reading = parseMacAddress(address,'source');
  return reading.verdict === 'valid' ? reading.canonical : null;
}
function sampleIp(value: string) {
  const host = /^192\.0\.2\.([1-9]\d{0,2})$/.exec(value)?.[1];
  return !!host && Number(host) < 255;
}
function clock(value: number) {
  return Number.isSafeInteger(value) && value >= 0;
}
function row<T extends object>(table: T, key: string) {
  return table && typeof key === 'string' && Object.hasOwn(table,key) ? table[key as keyof T] : undefined;
}

// These exhibits describe two independent ports, never a combined admission rule.
export function readAdmission(slip: Admission['cases'][number], source = quest.admission) {
  if (source.profile !== 'spec002:protection-desk-admission-v1' || source.observer !== 'Hall' || source.vid !== 20 ||
      source.mode !== 'restrict' || source.limit !== 1 || source.securePort !== 'stamp-1' ||
      source.controlledPort !== 'seal-2' || source.access !== 'single-host' ||
      !Array.isArray(slip.secureMacs) || slip.secureMacs.length !== source.limit) return null;
  const mac = individual(source.frameSource), listed = individual(slip.secureMacs[0]);
  if (!mac || !listed) return null;
  const session = slip.session;
  const admission = session === null ? 'insufficient-evidence' : session === 'authenticated-authorized' ? 'admitted'
    : session === 'authenticating-unauthorized' ? 'withheld' : null;
  if (!admission) return null;
  return { kind:'admission' as const, id:slip.id, title:slip.title, speech:slip.speech,
    profile:source.profile, tick:0, mac, listed, session,
    answer:{ source:mac === listed ? 'permitted' : 'drop-restrict-port-up',
      ordinaryDataAtControlledPort:admission, person:'unestablished' } };
}

function inspectionResult(trust: string, policyMissing: boolean, permit: boolean, current: boolean, assignment?: string) {
  if (trust === 'trusted') return { disposition:'pass-without-inspection', basis:'ingress-trust', response:'record-trust' };
  if (policyMissing) return { disposition:'insufficient-evidence', basis:'acl-page-unavailable', response:'request-vlan-acl' };
  if (permit || current) return { disposition:'permit', basis:permit ? 'pressPermit' : 'press', response:'record-local-check' };
  return { disposition:'drop', basis:'no-applicable-permit', response:assignment === 'approved-static'
    ? 'request-approved-policy' : assignment === 'dhcp-client' ? 'request-binding' : 'request-asset-ticket' };
}

/** One VLAN-bound permit entry at most. An observed miss falls through to
 * snooping. An explicit null is an unavailable policy page. A dangling
 * reference is a content error, never an observed empty page or a drop. */
export function readInspection(slip: InspectionSlip, source = quest.inspection) {
  const { arp, atSec } = source;
  if (source.profile !== 'spec002:protection-desk-dai-v1' || source.observer !== 'Hall' || !clock(atSec) ||
      !arp || arp.ingress !== 'stamp-1' || arp.vid !== 20 || arp.senderIp !== '192.0.2.20' ||
      !['trusted','untrusted'].includes(slip.trust) || !Array.isArray(slip.bindings) || slip.bindings.length > 1 ||
      !(slip.acls === null || Array.isArray(slip.acls) && slip.acls.length <= 1)) return null;
  const mac = individual(arp.senderMac);
  if (!mac) return null;
  const ticket = slip.inventory === null ? undefined : row(source.inventory,slip.inventory);
  if (slip.inventory !== null && (!ticket || ticket.asset !== 'Press' || ticket.ip !== arp.senderIp ||
      individual(ticket.mac) !== mac || ticket.port !== arp.ingress || ticket.vid !== arp.vid ||
      !['approved-static','dhcp-client'].includes(ticket.assignment))) return null;
  const binding = row(source.bindingRows,slip.bindings[0]!);
  const acl = row(source.aclRows,slip.acls?.[0]!);
  if (slip.bindings.length && (!binding || !clock(binding.expiresSec) || !individual(binding.mac) ||
      !['stamp-1','east-2'].includes(binding.port) || ![10,20].includes(binding.vid) || !sampleIp(binding.ip))) return null;
  if (slip.acls?.length && (!acl || ![10,20].includes(acl.appliedVid) || !sampleIp(acl.permitIp) ||
      !individual(acl.permitMac))) return null;
  const permit = !!acl && acl.appliedVid === arp.vid && acl.permitIp === arp.senderIp && individual(acl.permitMac) === mac;
  const current = !!binding && binding.expiresSec > atSec && binding.vid === arp.vid &&
    binding.ip === arp.senderIp && binding.port === arp.ingress && individual(binding.mac) === mac;
  return { kind:'inspection' as const, id:slip.id, title:slip.title, speech:slip.speech,
    profile:source.profile, tick:atSec, arp, ticket, acl, binding, trust:slip.trust, missing:slip.acls === null,
    answer:inspectionResult(slip.trust, slip.acls === null, permit, current, ticket?.assignment) };
}

export function readWitnesses(source: Witnesses = quest.witnesses) {
  const { tap, fdb, cache, counters } = source.records ?? {};
  if (source.profile !== 'spec002:inspector-observer-v1' || !tap || !fdb || !cache || !counters ||
      tap.direction !== 'ingress-mirror' || tap.observer !== 'Hall' || tap.port !== 'stamp-1' ||
      tap.vid !== 20 || tap.senderIp !== '192.0.2.20' || !individual(tap.senderMac) || tap.frame !== 'arp-17' ||
      fdb.kind !== 'dynamic' || fdb.observer !== tap.observer || fdb.vid !== tap.vid || fdb.port !== tap.port ||
      individual(fdb.mac) !== individual(tap.senderMac) || cache.observer !== 'Quay' || cache.port !== 'slip-1' ||
      cache.vid !== tap.vid || cache.ip !== tap.senderIp || !individual(cache.mac) ||
      individual(cache.mac) === individual(tap.senderMac) || counters.field !== 'inputErrors' ||
      counters.port !== tap.port || counters.observer !== tap.observer ||
      ![cache.sec,tap.sec,fdb.sec,counters.startSec,counters.endSec,counters.start,counters.end].every(clock) ||
      cache.sec >= tap.sec || counters.startSec >= tap.sec || tap.sec >= fdb.sec || fdb.sec >= counters.endSec ||
      counters.end < counters.start) return null;
  const delta = counters.end - counters.start;
  return { kind:'witnesses' as const, id:source.id, title:source.title, speech:source.speech,
    profile:source.profile, tick:counters.endSec, records:source.records,
    observations:{
      senderClaim:[tap.observer,tap.port,tap.frame,tap.senderIp,tap.senderMac],
      learnedLocation:[fdb.observer,fdb.vid,fdb.mac,fdb.port],
      historicalMapping:[cache.observer,cache.port,cache.sec,cache.ip,cache.mac],
      inputErrorDelta:delta, person:'unestablished', destinationReceipt:'unobserved', cause:'insufficient-evidence',
    },
    answer:{ trail:'tap-fdb-cache', inputErrorDelta:String(delta), destinationReceipt:'unobserved', cause:'insufficient-evidence' } };
}

export function protectionFiles(deck = quest) {
  if (deck.revision !== 1 || deck.roomId !== 'spec002:C11' || deck.source !== 'DL10' ||
      deck.platform !== 'Cisco Catalyst 9400 · IOS XE 17.14.x' || !deck.witnesses ||
      !Array.isArray(deck.admission?.cases) || deck.admission.cases.length !== 4 ||
      !Array.isArray(deck.inspection?.cases) || deck.inspection.cases.length !== 9) return [];
  const cards = [...deck.admission.cases.map(c => c && readAdmission(c,deck.admission)),
    ...deck.inspection.cases.map(c => c && readInspection(c,deck.inspection)), readWitnesses(deck.witnesses)];
  const supported = cards.filter(c=>c!=null);
  if (supported.length !== cards.length || new Set(supported.map(c=>c.id)).size !== cards.length ||
      supported.some(c=>!c || typeof c.id !== 'string' || !/^[a-z][a-z0-9-]{0,43}$/.test(c.id) || !c.title || !c.speech)) return [];
  return supported;
}
export type ProtectionFile = ReturnType<typeof protectionFiles>[number];

export function correction(card: ProtectionFile, answer: Finding): string | null {
  if (card.kind === 'admission') {
    if (answer['source'] !== card.answer.source) return 'Check stamp-1. Its list is full. In restrict mode an unlisted source loses the frame while the port stays up.';
    if (answer['ordinaryDataAtControlledPort'] !== card.answer.ordinaryDataAtControlledPort)
      return 'Read the 802.1X session at seal-2 separately. Pending and missing mean different things.';
    if (answer['person'] !== card.answer.person) return 'A MAC identifies an interface here. Neither slip names the person using it.';
  } else if (card.kind === 'inspection') {
    if (answer['disposition'] !== card.answer.disposition || answer['basis'] !== card.answer.basis) {
      if (card.trust === 'trusted') return 'Read the trust mark first. This entrance bypasses the local inspection.';
      if (card.missing) return 'The torn page could hold a permit. An empty lease register alone cannot settle this case.';
      if (card.acl) return 'Compare the VLAN on the ARP permit with the VLAN on the incoming claim. A different district’s seal cannot authorize this one.';
      if (card.binding) return 'Compare the IP, MAC, VLAN, port and expiry on the lease with this arrival. All must match.';
      return 'The asset ticket describes the Press. The switch checks the applicable ARP permit and current binding. Read both registers.';
    }
    if (answer['response'] !== card.answer.response) return 'Choose what to record or request. A missing ticket leaves the address assignment open even when the switch decision is clear.';
  } else {
    if (answer['trail'] !== card.answer.trail) return 'Compare both Hall records with the earlier Quay cache. Look at the last MAC octet and the time.';
    if (answer['inputErrorDelta'] !== card.answer.inputErrorDelta) return 'Subtract the first input error count from the last.';
    if (answer['destinationReceipt'] !== card.answer.destinationReceipt) return 'The mirror copied an arrival at the Hall. Where would you look for a receipt at the Quay?';
    if (answer['cause'] !== card.answer.cause) return 'The counter covers an interval. It names neither a frame nor the person who sent it.';
  }
  return null;
}

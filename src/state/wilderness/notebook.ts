// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { families, type evaluateFences } from '../../domain/network/fences.ts';
import type { TranscriptStep } from '../../domain/network/transcript.ts';

export type GuestRoomId = 'W01' | 'W02' | 'W05';
export type SurveyResult = ReturnType<typeof evaluateFences>['residual'];
export type FieldSource = TranscriptStep | SurveyResult;

/** One change released by a room. Inspections, guesses and assistance never enter this log. */
export interface GuestEntry {
  readonly attempt: number;
  readonly configuration: string;
  readonly profile: string;
  readonly observer: string;
  readonly family: 'ipv4' | 'ipv6';
  readonly kind: 'observed' | 'failed' | 'retry' | 'proof';
  readonly caption: string;
  readonly objective?: 'spec007:O01' | 'spec007:O02' | 'spec007:O05';
}

// G1 subset of the catalog, T028 names and the approved bidirectional walking map.
// The guest menu can open W05 independently. It creates no W02–W05 path.
export const fieldSites = {
  W01: { name: 'The Outer Postern', region: 'I · Borderlands', exits: ['W02', 'W03'],
    profile: 'spec007:postern-v1', configuration: 'spec007:outer-postern', observer: 'Gary', vrf: 'default',
    objective: 'spec007:O01', task: 'Hand the letter across Gary’s counter.' },
  W02: { name: 'The Valley of Four Numbers', region: 'I · Borderlands', exits: ['W01', 'W03'],
    profile: 'spec007:fences-v1', configuration: 'spec007:great-land-dispute', observer: 'Maskwell', vrf: 'valley',
    objective: 'spec007:O02', task: 'Settle the Great Land Dispute.' },
  W05: { name: 'The Hall of Living Maps', region: 'II · Cartographer’s Kingdom', exits: ['W04', 'W06', 'W07'],
    profile: 'spec007:hall-v1', configuration: 'base', observer: 'R5', vrf: 'HALL',
    objective: 'spec007:O05', task: 'Win the Routing Tribunal.' },
} as const;

/** A compact extract of a released observation. No future steps or prepared traffic. */
function readFieldMark(id: GuestRoomId, entry: GuestEntry, source: FieldSource) {
  const site = fieldSites[id];
  if (entry.kind === 'retry' || entry.observer !== site.observer || entry.family !== 'ipv4'
    || entry.profile !== site.profile) return;
  if ('plan' in source) {
    if (id !== 'W02' || entry.kind !== 'proof' || entry.objective !== site.objective
      || entry.configuration !== site.configuration || source.attempt !== entry.attempt
      || source.proof !== site.objective || !source.plan) return;
    const plots = families.map(family => Object.freeze({ family, prefix: source.plan[family] }));
    return Object.freeze({ kind: 'survey' as const, plots: Object.freeze(plots) });
  }
  const { room, family, observer, profile, configuration, attempt, vrf, atMs, event, after, wire } = source;
  if (source.leg !== 'forward' || room !== 'spec007:' + id || family !== entry.family || observer !== entry.observer
    || profile !== entry.profile || configuration !== entry.configuration || attempt !== entry.attempt || vrf !== site.vrf) return;
  const stamp = { step: source.id, atMs, vrf };
  if ((event.type === 'arp.learned' || event.type === 'arp.hit') && id === 'W01' && entry.kind === 'observed') {
    return Object.freeze({ ...stamp, kind: 'neighbour' as const, port: event.interface, nextHop: event.ip, mac: event.mac });
  }
  const { selection, packet, tables } = after;
  if (event.type !== 'ethernet.sent' || after.status !== 'sent' || wire?.protocol !== 'ipv4'
    || packet?.family !== 'ipv4' || !selection || !tables) return;
  const installed = tables.rib.installed.find(route => route.route === selection.entry.route);
  if (!installed) return;
  return Object.freeze({ ...stamp, kind: 'send' as const, port: selection.entry.interface, nextHop: selection.immediate,
    mac: wire.dst, prefix: selection.prefix, via: installed.source, source: packet.header.source,
    destination: packet.header.destination, ttl: packet.header.ttl });
}

export type FieldMark = NonNullable<ReturnType<typeof readFieldMark>>;
export type GuestObservation = GuestEntry & { readonly room: `spec007:${GuestRoomId}`; readonly mark?: FieldMark };

/** The host owns the room identity. A mismatched sample can never supply a map mark. */
export function fieldObservation(id: GuestRoomId, entry: GuestEntry, source?: FieldSource): GuestObservation {
  const mark = source && readFieldMark(id, entry, source);
  const { attempt, configuration, profile, observer, family, kind, caption, objective } = entry;
  return Object.freeze({ room: `spec007:${id}` as const, attempt, configuration, profile, observer, family, kind, caption,
    ...(objective && { objective }), ...(mark && { mark }) });
}

function validSource(id: GuestRoomId, entry: GuestObservation) {
  const site = fieldSites[id];
  return entry.family === 'ipv4' && entry.profile === site.profile
    && (entry.observer === site.observer || id === 'W01' && (entry.observer === 'Messenger' || entry.observer === 'Seal'))
    && (entry.configuration === site.configuration || id === 'W05' && entry.configuration === 'unequal')
    && Number.isSafeInteger(entry.attempt) && entry.attempt >= 1;
}

/** Monotone per room. Replaying an older event cannot make that attempt current again.
 * Multiple witnesses (the messenger, Gary and the Seal) can share the same trial. */
export function readFieldBook(visited: readonly GuestRoomId[], entries: readonly GuestObservation[]) {
  const places = (Object.keys(fieldSites) as GuestRoomId[]).filter(id => visited.includes(id));
  const notes = entries.map((entry, i) => {
    const id = places.find(room => entry.room === 'spec007:' + room);
    return { entry, id, number: i + 1 };
  });
  const active = new Map<GuestRoomId, GuestObservation>();
  for (const { entry, id } of notes) {
    if (!id || !validSource(id, entry)) continue;
    const previous = active.get(id);
    if (!previous || entry.attempt > previous.attempt
      || entry.attempt === previous.attempt && entry.kind === 'retry') active.set(id, entry);
  }
  const history = Object.freeze(notes.map(({ id, entry, number }) => {
    const trial = id && active.get(id);
    const current = !!trial && validSource(id, entry) && trial.attempt === entry.attempt
      && trial.configuration === entry.configuration && trial.profile === entry.profile && trial.family === entry.family;
    const site = id && fieldSites[id];
    const proof = current && site && entry.kind === 'proof' && entry.objective === site.objective
      && entry.observer === site.observer && entry.configuration === site.configuration
      && entry.mark?.kind === (id === 'W02' ? 'survey' : 'send') ? site.objective : null;
    return Object.freeze({ entry, number, current, proof });
  }));
  const pages = Object.freeze(places.map(id => {
    const records = history.filter(note => note.entry.room === 'spec007:' + id);
    const current = records.filter(note => note.current);
    const proof = current.find(note => note.proof)?.proof ?? null;
    const seen = new Set<string>();
    const marks = current.filter(({ entry: { mark } }) => {
      if (!mark) return false;
      const key = mark.kind === 'survey' ? mark.kind : mark.step;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return Object.freeze({ id, site: fieldSites[id], proof, records: Object.freeze(records),
      latest: current.at(-1), marks: Object.freeze(marks) });
  }));
  return Object.freeze({ history, pages });
}

export type FieldBook = ReturnType<typeof readFieldBook>;
export type FieldPage = FieldBook['pages'][number];

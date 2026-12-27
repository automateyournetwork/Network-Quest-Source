// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import fieldHints from '../../../content/spec007/field-hints.json' with { type: 'json' };
import hints from '../../../content/spec007/hints.json' with { type: 'json' };
import { evaluateFences, families, farms, type Farm, type Layout, type Plan } from '../../domain/network/fences.ts';
import { formatIpv4Address, parseIpv4Prefix } from '../../domain/network/ipv4.ts';
import type { FieldHintRoom, HintPage } from '../../state/wilderness/hints.ts';
import type { Counter } from './postern-trial.ts';
import type { HallResult, HallTrial } from './hall-trial.ts';

type Postern = { room: 'W01'; state: Counter; envelopePage: number; archive?: 'copy' | 'example' };
type Valley = { room: 'W02'; step: 'fences' | 'quilt' | 'cottage' | 'bridge'; attempt: number;
  fences: Readonly<Plan>; family: Farm; layout: Layout | undefined };
type Hall = { room: 'W05'; trial: HallTrial; page: number; phase: 'board' | 'send' | 'report' | 'prepared';
  result: HallResult; courier: boolean };
export type HintSource = Readonly<Postern | Valley | Hall | { room: FieldHintRoom; attempt: number; revision?: number }>;

type Text = Pick<HintPage, 'title' | 'method' | 'worked' | 'answer'>;
type Slots = Readonly<Record<string, string | number>>;

/** Incomplete writing is never a learner mistake. Only interpolate known values as text. */
function page(room: HintSource['room'], attempt: number, stage: string, text: Text, slots: Slots): HintPage | null {
  if (!Number.isSafeInteger(attempt) || attempt < 1 || !text) return null;
  function fill(line: string) {
    return typeof line === 'string' ? line.replace(/\{(\w+)\}/g, (raw, name: string) =>
      Object.hasOwn(slots, name) ? String(slots[name]) : raw).trim() : '';
  }
  const title = fill(text.title), method = fill(text.method), worked = fill(text.worked), answer = fill(text.answer);
  if ([title, method, worked, answer].some(line => !line || /[{}]/.test(line))) return null;
  return Object.freeze({ room, attempt, stage, title, method, worked, answer });
}

function counterPage({ state, envelopePage, archive }: Postern) {
  const { phase, errors, trial } = state;
  const { letter: { header }, near, far, route, firstFrame, lastFrame, forwarded } = trial;
  const stages = ['arrival', 'departure', 'endpoints', 'ttl'] as const;
  const error = errors[0];
  const stage = phase === 'failed' && error ? ({
    sender: 'register', gateway: 'register', nextHop: 'seal', arrivingDestinationMac: 'arrival',
    departingSourceMac: 'departure', departingDestinationMac: 'departure',
    sourceIp: 'endpoints', destinationIp: 'endpoints', ttl: 'ttl',
  } as const)[error] : phase === 'waiting' || phase === 'inspected' ? 'register'
    : phase === 'opened' || phase === 'refused' ? 'seal' : phase === 'proven' ? 'ttl' : stages[envelopePage];
  if (!stage) return null;
  const writing = archive && stage === 'register' ? {
    ...hints.W01.register,
    method: 'Separate the old city record from the new field exercise. ' + hints.W01.register.method,
    worked: 'The Postern is sealed. A prior service stamp cannot prove a new crossing. ' + hints.W01.register.worked,
    answer: (archive === 'copy' ? 'Choose prior service only for the old stamp.' : 'Leave the old receipt blank.') +
      ' Select the fresh isolated test and separate the records. ' + hints.W01.register.answer,
  } : hints.W01[stage];
  return page('W01', trial.attempt, stage, writing, {
    source: header.source, destination: header.destination, near: near.prefix, gateway: near.address,
    far: far.prefix, local: far.address, nextHop: route.immediate, port: route.entry.interface,
    oldSource: firstFrame.src, oldDestination: firstFrame.dst, newSource: lastFrame.src,
    newDestination: lastFrame.dst, before: header.ttl, after: forwarded.header.ttl,
  });
}

/** NW02 v1 has sixteen ways to halve the valley among the four farms.
 * Offer one that preserves the most existing plots. Keep the bridge where
 * possible, including a /28 that leaves no land. Only inspect the suggestion. */
function examplePlan(fences: Readonly<Plan>, attempt: number) {
  const draft = families.map(name => parseIpv4Prefix(fences[name]));
  const bridge = draft.at(-1)!;
  let best = -1, suggestion: Plan | undefined;
  for (let sides = 0; sides < 16; sides++) {
    let first = 0;
    const plan = {} as Plan;
    for (const [i, farm] of farms.entries()) {
      const half = 128 >> i;
      const upper = (sides & (1 << i)) !== 0;
      plan[farm] = '10.20.0.' + (first + (upper ? half : 0)) + '/' + (25 + i);
      if (!upper) first += half;
    }
    const keep = bridge.outcome === 'accepted' && bridge.length >= 28 && bridge.length <= 31
      && bridge.address.startsWith('10.20.0.') && bridge.octets[3] >= first && bridge.octets[3] < first + 16;
    plan.Bridge = keep ? bridge.network : '10.20.0.' + first + '/30';
    const matches = draft.filter((block, i) => block.outcome === 'accepted' && block.network === plan[families[i]!]).length;
    if (matches > best) { best = matches; suggestion = plan; }
  }
  if (!suggestion) return null;
  const check = evaluateFences({ type: 'inspect-plan', fences: suggestion }, attempt);
  return check.outcome === 'observed' ? suggestion : null;
}

function surveyPage({ step, attempt, family, layout, fences }: Valley) {
  const writing = hints.W02;
  if (step === 'fences') {
    const suggestion = examplePlan(fences, attempt);
    return suggestion && page('W02', attempt, step, writing.fences, suggestion);
  }
  if (!layout) return null;
  const row = layout.rows[family];
  const bridge = layout.rows.Bridge.prefix;
  const plot = parseIpv4Prefix(step === 'cottage' ? row.prefix : bridge);
  if (plot.outcome !== 'accepted') return null;
  const size = plot.last - plot.first + 1;
  if (step === 'quilt') {
    return page('W02', attempt, step, layout.unused.length ? writing.quilt : writing.full,
      { bridge, size, unused: layout.unused.join(', ') });
  }
  if (step === 'cottage') {
    return page('W02', attempt, step + '-' + family, writing.cottage, {
      family, farm: row.prefix, base: plot.address, size, offset: size - 1, host: row.usable[0],
      lastHost: row.usable[1], broadcast: row.directedBroadcast!,
    });
  }
  return page('W02', attempt, step, writing.bridge, {
    bridge, pair: plot.address + '/31', west: plot.address, east: formatIpv4Address(plot.first + 1)!,
  });
}

function boardFault(reason: string | null) {
  switch (reason) {
    case 'static-beats-ebgp-same-prefix': case 'compare-sources-by-distance': return 'ada';
    case 'missing-equal-cost-member': case 'incomparable-protocol-metrics': return 'eels';
    case 'wrong-connected-prefix': case 'wrong-connected-rewrite': return 'adjacency';
    // The same reason can arise on a repeated send. Only a first send checks the witnesses.
    case 'stable-pair-cannot-alternate': return 'eels';
  }
}

function hearingPage({ trial, phase, page: witness, result, courier }: Hall) {
  const { attempt, runs, configuration } = trial;
  const writing = hints.W05;
  const sent = result.sent.length;
  const board = phase === 'board' ? (['ada', 'eels', 'adjacency'] as const)[witness]
    : phase === 'report' && sent === 1 ? boardFault(result.reason) : undefined;
  if (phase === 'board' && !board) return null;
  // A report describes the last send or a courier held before dispatch.
  const index = phase === 'report' ? Math.max(0, sent - 1) : sent;
  const run = runs[board ? 1 : index];
  if (!run) return null;
  const { selection, envelope, packet } = run;
  const stage = board ?? (configuration === 'unequal' ? 'practice' : phase === 'prepared' ? 'release'
    : courier && index === 0 ? 'courier' : packet === 'outer' || packet === 'away' ? packet : 'pair');
  return page('W05', attempt, board ?? stage + '-' + (index + 1), writing[stage], {
    number: index + 1, source: selection.source, destination: selection.destination,
    nextHop: selection.immediate, port: envelope.interface, envelope: envelope.id, connected: envelope.connected,
  });
}

/** A read-only snapshot of the current question. Never dispatch or observe from a hint. */
export function hintPage(source: HintSource | undefined): HintPage | null {
  if (!source) return null;
  switch (source.room) {
    case 'W01': return counterPage(source);
    case 'W02': return surveyPage(source);
    case 'W05': return hearingPage(source);
    default: {
      const row = Object.hasOwn(fieldHints, source.room) && fieldHints[source.room];
      return row && row.stage ? page(source.room, source.attempt, row.stage, row, {}) : null;
    }
  }
}

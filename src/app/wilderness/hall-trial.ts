// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readWildernessScenario } from '../../content/wilderness-scenario.ts';
import { lookupAdjacency } from '../../domain/network/adjacency.ts';
import { deriveFib, selectFib } from '../../domain/network/fib.ts';
import { buildNetworkFrame } from '../../domain/network/frame.ts';
import { parseIpv4Prefix } from '../../domain/network/ipv4.ts';
import { buildIpv4Packet } from '../../domain/network/ipv4-header.ts';
import { settleRib } from '../../domain/network/rib.ts';
import { recordTranscript, type Transcript } from '../../domain/network/transcript.ts';
import type { GuestContext } from './guest-room.ts';
import { hallScene, petitions, type HallConfiguration, type Petition } from './hall-scene.ts';

const order: readonly Petition[] = Object.freeze(['letter', 'outer', 'away', 'letter', 'partner', 'partner']);
const practice: readonly Petition[] = Object.freeze(['letter']);

function invalid(reason: string) {
  return { outcome: 'authoring-error', recoverable: true, reason } as const;
}

function network(input: unknown) {
  const parsed = parseIpv4Prefix(input);
  return parsed.outcome === 'accepted' ? parsed.network : undefined;
}

// Only these two settled tables have corresponding dialogue, evidence and controls.
// Accept their rows in any order. A mismatched exercise must never fail a learner.
function sameRows<T extends object>(actual: readonly T[], expected: readonly T[]) {
  return actual.length === expected.length && expected.every(row => actual.some(item =>
    Object.keys(row).length === Object.keys(item).length && Object.keys(row).every(key =>
      key === 'prefix' ? network(item[key as keyof T]) === network(row[key as keyof T])
        : item[key as keyof T] === row[key as keyof T])));
}

/** Preflight the complete trial without disclosing any wire observation to the player. */
export function prepareHall(attempt = 1, configuration: HallConfiguration = 'base', input: unknown = hallScene(configuration)) {
  const check = readWildernessScenario(input);
  if (check.outcome !== 'accepted') {
    const issue = check.issues[0];
    if (issue?.path.endsWith('/vrf')) return invalid('missing-vrf');
    if (issue?.path.endsWith('/maxNextHopLookups')) return invalid('missing-termination-rule');
    if (issue?.path.endsWith('/interface')) return invalid('dangling-interface');
    return invalid(issue?.message === 'invalid-pair-member' || issue?.message === 'unmapped-pair'
      ? issue.message : 'invalid-scenario');
  }
  const { scenario, snapshot, context } = check;
  const expected = hallScene(configuration), model = expected.snapshots[0]!, inputs = model.forwarding!;
  const forwarding = snapshot.forwarding;
  if (!context || !forwarding || (configuration !== 'base' && configuration !== 'unequal')
    || scenario.roomId !== 'spec007:W05' || scenario.id !== expected.id || scenario.profileId !== expected.profileId
    || scenario.scope !== expected.scope || scenario.atMs !== 0 || snapshot.node !== 'R5' || snapshot.vrf !== 'HALL'
    || !expected.allowedActions.every(a => scenario.allowedActions.includes(a))
    || !expected.allowedObservations.every(a => scenario.allowedObservations.includes(a))
    || forwarding.maxNextHopLookups !== inputs.maxNextHopLookups || forwarding.ospfMaximumPaths !== inputs.ospfMaximumPaths
    || !sameRows(snapshot.interfaces, model.interfaces) || !sameRows(forwarding.candidates, inputs.candidates)
    || !sameRows(forwarding.pairs, inputs.pairs) || !sameRows(forwarding.packets, inputs.packets)
    || !sameRows(forwarding.cache, inputs.cache)) return invalid('conflicting-hall-profile');

  const { router } = context;
  const rib = settleRib(router);
  if (rib.outcome !== 'accepted') return invalid(rib.reason);
  const fib = deriveFib(rib);
  const rack = [];
  for (const port of Object.values(router.interfaces)) {
    const selected = selectFib(fib, { source: port.address, destination: port.peer });
    if (selected.outcome !== 'selected') return invalid('missing-connected-link');
    const result = lookupAdjacency(router, selected, context.cache, 0);
    if (result.outcome !== 'hit') return invalid('missing-rewrite');
    rack.push(Object.freeze({ id: 'a' + port.peer.split('.').at(-1), ...result.rewrite, connected: selected.prefix }));
  }

  const schedule = configuration === 'base' ? order : practice;
  const runs = [];
  for (const [index, packet] of schedule.entries()) {
    const { source, destination, identification, ingress } = petitions[packet];
    const port = router.interfaces[ingress];
    if (!port?.peerMac) return invalid('missing-ingress');
    const ip = buildIpv4Packet({ source, destination, identification, ttl: 62, protocol: 17,
      payload: Uint8Array.of(0x9c, 0x40, 0x9c, 0x41, 0, 10, 0, 0, 0x4e, 0x51) });
    if (ip.outcome !== 'accepted') return invalid(ip.reason);
    const frame = buildNetworkFrame({ src: port.peerMac, dst: port.mac, protocol: 'ipv4', payload: ip.bytes });
    if (frame.outcome !== 'accepted') return invalid(frame.reason);
    const atMs = index + 1;
    const record = recordTranscript({ ...context, atMs, ingress, frame: frame.bytes, room: scenario.roomId,
      id: ['hall', configuration, attempt, atMs].join('-'), attempt, profile: scenario.profileId, configuration });
    if (record.outcome !== 'recorded') return invalid(record.reason);
    const end = record.steps.at(-1);
    const selection = end?.after.selection;
    const envelope = rack.find(row => row.nextHop === selection?.immediate);
    if (!selection || !envelope || end?.event.type !== 'ethernet.sent' || end.wire?.protocol !== 'ipv4'
      || envelope.dst !== end.wire.dst || envelope.src !== end.wire.src) return invalid('incomplete-send');
    runs.push(Object.freeze({ record, selection, envelope, packet }));
  }
  const tables = runs[0]!.record.steps.at(-1)!.after.tables!;
  return Object.freeze({ outcome: 'prepared', attempt, configuration, profile: scenario.profileId,
    candidates: router.candidates, pairs: forwarding.pairs, ...tables, rack: Object.freeze(rack),
    runs: Object.freeze(runs) } as const);
}

export type HallTrial = Extract<ReturnType<typeof prepareHall>, { outcome: 'prepared' }>;
export interface HallBoard {
  readonly winner: string;
  readonly sourceReason: string;
  readonly members: readonly string[];
  readonly memberReason: string;
  readonly resolve: string;
  readonly connected: string;
  readonly adjacency: string;
  readonly stability: string;
}

export type HallStep =
  | { readonly type: 'predict-send' | 'prepare'; readonly packet: Petition; readonly prefix: string | null;
      readonly route: string | null; readonly reason: string; readonly adjacency?: string }
  | { readonly type: 'release'; readonly packet: 'letter' }
  | { readonly type: 'change'; readonly withdraw: readonly string[]; readonly offer: readonly string[] };

export type HallAction = { readonly type: 'inspect' }
  | { readonly type: 'tribunal'; readonly board: HallBoard; readonly steps: readonly HallStep[] }
  | { readonly type: 'station'; readonly steps: readonly HallStep[] };

function checkBoard(trial: HallTrial, board: HallBoard) {
  const { selection: focus } = trial.runs[0]!;
  const { selection: wide, envelope } = trial.runs[1]!;
  if (board.winner !== wide.entry.route) return 'static-beats-ebgp-same-prefix';
  if (board.sourceReason !== 'lower-distance-same-prefix') return 'compare-sources-by-distance';
  if (board.members.length !== focus.members.length
    || !focus.members.every(row => board.members.includes(row.route))) return 'missing-equal-cost-member';
  if (board.memberReason !== 'equal-cost-same-ospf-class') return 'incomparable-protocol-metrics';
  if (board.stability !== 'same-pair-same-path') return 'stable-pair-cannot-alternate';
  if (board.resolve !== wide.immediate || network(board.connected) !== envelope.connected) return 'wrong-connected-prefix';
  if (board.adjacency !== envelope.id) return 'wrong-connected-rewrite';
  return null;
}

function checkPrediction(run: HallTrial['runs'][number], step: Extract<HallStep, { type: 'predict-send' | 'prepare' }>,
  changed: boolean, repeated: boolean) {
  const { selection, envelope, packet } = run;
  const path = selection.entry.route === step.route && selection.prefix === network(step.prefix);
  if (changed) {
    return path && step.adjacency === envelope.id && step.reason === 'lower-ospf-cost' ? null : 'cost-removes-member';
  }
  if (packet === 'away') return path && step.reason === 'only-default-matches' ? null : 'default-is-installed';
  if (packet === 'outer') return path && step.reason === 'outside-more-specific' ? null : 'destination-outside-prefix';
  if (!path) {
    if (step.reason === 'lowest-distance') return 'distance-does-not-override-longer-prefix';
    if (network(step.prefix) !== selection.prefix) return 'selection-requires-longest-installed-prefix';
    return repeated ? 'stable-pair-cannot-alternate' : 'wrong-pinned-member';
  }
  return step.reason === 'longest-installed-prefix' ? null : 'selection-requires-longest-installed-prefix';
}

export interface HallResult {
  readonly outcome: 'observed' | 'prepared' | 'accepted' | 'rejected';
  readonly proof: 'spec007:O05' | null;
  readonly reason: string | null;
  readonly dispatch: 'held' | 'released' | null;
  readonly sent: readonly Petition[];
  readonly records: readonly Transcript[];
}

/** Evaluate a staged prefix of the hearing. The room commits only the newly observed send.
 * A held courier never transmits. Ordinary predictions observe the real hop, even on failure. */
export function evaluateHall(trial: HallTrial, action: HallAction, origin: GuestContext['origin'] = 'direct'): HallResult {
  const changed = trial.configuration === 'unequal';
  let dispatch: HallResult['dispatch'] = null;
  const sent: Petition[] = [], records: Transcript[] = [];
  function result(outcome: HallResult['outcome'], reason: string | null = null): HallResult {
    return Object.freeze({ outcome, reason, dispatch, sent: Object.freeze(sent), records: Object.freeze(records),
      proof: outcome === 'accepted' && !changed ? 'spec007:O05' : null });
  }
  if (action.type === 'inspect') return result('observed');
  if (changed !== (action.type === 'station')) return result('rejected', 'wrong-hearing');
  const steps = [...action.steps];
  if (changed) {
    const edit = steps.shift();
    if (edit?.type !== 'change' || edit.withdraw.length !== 1 || edit.withdraw[0] !== 'left'
      || edit.offer.length !== 1 || edit.offer[0] !== 'slow') return result('rejected', 'wrong-hearing');
  } else if (origin === 'IC-E2') {
    dispatch = 'held';
    const prepare = steps.shift();
    if (prepare?.type !== 'prepare' || prepare.packet !== 'letter') return result('rejected', 'prepare-envelope-before-release');
    const first = trial.runs[0]!;
    const fault = checkPrediction(first, prepare, false, false);
    if (fault || prepare.adjacency !== first.envelope.id) return result('rejected', fault ?? 'wrong-rewrite-for-pinned-pair');
    if (!steps.length) return result('prepared');
    if (steps[0]?.type !== 'release' || steps[0].packet !== 'letter') return result('rejected', 'prepare-envelope-before-release');
    steps[0] = { ...prepare, type: 'predict-send' };
    dispatch = 'released';
  }
  for (const [index, step] of steps.entries()) {
    const run = trial.runs[index];
    if (!run || step.type !== 'predict-send' || step.packet !== run.packet) return result('rejected', 'wrong-hearing');
    const repeated = sent.includes(run.packet);
    sent.push(run.packet);
    records.push(run.record);
    const board = index === 0 && action.type === 'tribunal' ? checkBoard(trial, action.board) : null;
    const fault = board ?? checkPrediction(run, step, changed, repeated);
    if (fault) return result('rejected', fault);
  }
  return result(sent.length === trial.runs.length ? 'accepted' : 'observed');
}

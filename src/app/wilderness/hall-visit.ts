// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import type { WildernessRun } from '../../state/wilderness/campaign-types.ts';
import { beginFieldwork, type FieldReading, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { evaluateHall, prepareHall, type HallBoard, type HallResult, type HallStep, type HallTrial } from './hall-trial.ts';

// Only an admitted ruling can reopen the six rides. A return may point to
// evidence filed in an older segment. Match the original transcript keys.
function review(run: WildernessRun, trial: HallTrial): HallResult | null {
  const id = run.activeSegment.proofs['spec007:O05'];
  const courier = run.origin.kind === 'IC-E2';
  for (const { journal } of [run.activeSegment, ...run.archivedSegments]) {
    const proof = journal.evidence.find(e => sameId(e.id, id));
    if (!proof) continue;
    const sends = proof.basisIds.slice(Number(courier));
    if (sends.length !== trial.runs.length || !trial.runs.every(({ record }, i) =>
      journal.evidence.some(e => sameId(e.id, sends[i]) && e.stepId === record.steps.at(-1)!.id))) return null;
    return Object.freeze({ outcome: 'accepted', proof: 'spec007:O05', dispatch: courier ? 'released' : null,
      reason: null, sent: Object.freeze(trial.runs.map(r => r.packet)), records: Object.freeze(trial.runs.map(r => r.record)) });
  }
  return null;
}

/** Only the existing trial judges a hearing. Collect each newly released
 * frame once, then admit the entire proof in a single in-memory change. */
export function hallVisit(host: FieldworkHost, campaign: Pick<FieldworkHost, 'current'> = host) {
  const room = 'spec007:W05', objective = 'spec007:O05';
  const work = beginFieldwork(host, room);
  if (!work.ok) return null;
  const first = prepareHall(work.attempt);
  if (first.outcome !== 'prepared') return null;
  const previous = work.completed ? review(work.run, first) : null;
  if (work.completed && !previous) return null;
  const { submit, run, snapshot } = work;
  const image = host.current();
  const origin = run.origin.kind === 'dead-letter' ? 'IC-E3' : run.origin.kind;
  let proofId = run.activeSegment.proofs[objective];
  let trial: HallTrial = first, result = previous ?? evaluateHall(first, { type: 'inspect' });
  let retired = false, board: HallBoard | null = null;
  let steps: HallStep[] = [], rows: FieldReading[] = [];
  function atDesk() {
    const play = host.access.play;
    return !retired && play?.roomId === room && play.objectiveId === objective;
  }
  function active() {
    return !result.proof && host.current() === image && atDesk() && agrees(image, snapshot);
  }

  function advance(choices: HallBoard | null, step: HallStep) {
    if (!active() || result.outcome === 'rejected' || result.outcome === 'accepted') return null;
    const base = trial.configuration === 'base';
    if (base && !board) {
      if (!choices) return null;
      board = { ...choices, members: [...choices.members] };
    }
    const moves = [...steps, { ...step }];
    const next = evaluateHall(trial, base ? { type: 'tribunal', board: board!, steps: moves }
      : { type: 'station', steps: moves }, origin);
    if (base && next.outcome === 'prepared' && step.type === 'prepare') {
      const envelope = trial.rack.find(row => row.id === step.adjacency);
      if (!envelope || !step.prefix) return null;
      rows.push({ stepId: 'courier.prepared', kind: 'observed', fields: {
        destination: trial.runs[0]!.selection.destination, prefix: step.prefix,
        nextHop: envelope.nextHop, src: envelope.src, dst: envelope.dst,
      } });
    }
    if (next.proof && (!base || !board || next.records.length !== result.records.length + 1)) return null;
    if (base && next.records.length > result.records.length) {
      const last = next.records.at(-1)!.steps.at(-1)!;
      const { selection, packet } = last.after;
      if (last.event.type !== 'ethernet.sent' || !selection || packet?.family !== 'ipv4' || last.wire?.protocol !== 'ipv4') return null;
      const send: FieldReading = { stepId: last.id, kind: 'observed', fields: {
        source: selection.source, destination: selection.destination, prefix: selection.prefix,
        nextHop: selection.immediate, mac: last.wire.dst, port: selection.entry.interface, ttl: packet.header.ttl,
      } };
      if (next.proof && board) {
        const { winner, members, connected } = board;
        const selected = trial.rib.installed.find(row => row.route === winner);
        if (!selected) return null;
        const observed = [...rows, send];
        const ruling: FieldReading = { stepId: 'tribunal', kind: 'proof', basis: observed.map(r => r.stepId),
          fields: { source: selected.source, equalPaths: members, connected } };
        const filed = submit([...observed, ruling], trial.attempt);
        if (!filed.ok) return null;
        proofId = filed.snapshot.episodes.spec007.activeRun!.activeSegment.proofs[objective];
      } else rows.push(send);
    }
    steps = moves;
    result = next;
    return result;
  }

  function retry(changed: boolean) {
    if (!active() || (result.outcome !== 'rejected' && trial.configuration === 'base')) return null;
    const next = prepareHall(trial.attempt + 1, changed ? 'unequal' : 'base');
    if (next.outcome !== 'prepared') return null;
    trial = next;
    result = evaluateHall(trial, { type: 'inspect' });
    steps = changed ? [{ type: 'change', withdraw: ['left'], offer: ['slow'] }] : [];
    board = null;
    rows = [];
    return trial;
  }
  return Object.freeze({ origin, get trial() { return trial; }, get result() { return result; },
    advance, retry,
    get dispatchSource() {
      if (origin !== 'IC-E2') return null;
      if (!proofId) return active() ? image : null;
      // Atlas travel and a harbor verdict replace the image. A cached desk
      // may reopen only this expedition's original letter and earned ruling.
      const current = campaign.current(), live = current?.episodes.spec007.activeRun;
      if (!current || live?.roomId !== room || !atDesk()) return null;
      return sameId(current.adventureId, snapshot.adventureId) && sameId(live.runId, run.runId)
        && agrees(live.origin, run.origin) && sameId(live.activeSegment.segmentId, run.activeSegment.segmentId)
        && sameId(live.activeSegment.proofs[objective], proofId) ? current : null;
    },
    dispose() { retired = true; } });
}

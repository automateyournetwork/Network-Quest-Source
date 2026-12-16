// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import room from '../../content/spec002/rooms/C09.json' with { type: 'json' };
import policy from '../services/campaign-policy.generated.json' with { type: 'json' };
import { readCanopy, shortId, type CanopyReading, type Leaf } from './canopy-reading';
import { courtProof } from './root-court';
import type { CityObservation } from './exchange-journal';
import type { CityRun } from './types';

const rule = policy.dispatchReceipt;
export interface CanopyPrediction {
  ends: Partial<Record<Leaf, string>>;
  quiet: string;
  via: string;
  next: string;
  cost: string;
}

export const mark = ({ end }: CanopyReading['leaves'][number]) => end.role + ' / ' + end.state;

/** The tabletop rehearsal owns no receipt. A new field test begins at step 0
 * and follows the same trace through the room or the equivalent port table.
 * Never accept a caller's reading, attempt, later pin or reply flag. */
export function createCanopyTest(current: () => CityRun | null, file: (reading: CityObservation) => void) {
  let view: CanopyReading | null = null;
  let startedAt = -1;
  const signed = (run: CityRun) => !!run.choices['IC-B1'];
  const earned = (run: CityRun) => run.completedObjectiveIds.includes(room.objectiveId);
  function needsDistricts() {
    const run = current();
    return !!run && !signed(run) && earned(run) &&
      !policy.hearingDocket.prerequisites.every(id => run.completedObjectiveIds.includes(id));
  }
  function gate() {
    const run = current();
    if (!run || run.roomId !== room.id || signed(run)) return 'This shift is closed. The rehearsal remains open.';
    if (needsDistricts()) return 'Your field test is filed. Finish the other stamps before the crew leaves.';
    if (!earned(run) && !courtProof(run.journal.evidence)) return 'First weigh both hearings at the Root Court. Take Exits, then the Crown lift.';
    return '';
  }
  function start(prediction: CanopyPrediction) {
    const reason = gate();
    if (reason) return reason;
    if (view) return 'Finish the current test or return to rehearsal first.';
    const run = current()!;
    const previous = run.journal.evidence.some(e => e.profileId === rule.profileId && e.attempt === run.attempt);
    const attempt = run.attempt + (previous ? 1 : 0);
    const intact = readCanopy('span',0,attempt);
    const settled = readCanopy('span',2,attempt);
    const wrong = intact.leaves.find(leaf => prediction.ends[leaf.id] !== mark(leaf));
    if (wrong) return 'Check ' + wrong.id + ' in the intact port table. Mark its role and its state.';
    if (prediction.quiet !== 'reports') return 'C2 has carrier. Check its BPDU and the rule for ordinary letters.';
    const via = settled.leaves.find(leaf => leaf.id === prediction.via && leaf.name === 'Cedar');
    if (!via?.up || via.end.portId !== via.bridge.rootPort) return 'Which Cedar end still hears a way to Alder after the loss?';
    if (prediction.next !== mark(via)) return 'Check the job of the surviving end after the bridges agree.';
    if (prediction.cost !== String(via.bridge.rootCost)) return 'Add Cedar’s receiving cost to the value advertised by Birch.';
    startedAt = run.attempt;
    view = intact;
    return '';
  }
  function move(delta: number) {
    if (!view || ![-1,1].includes(delta) || view.step + delta < 0 || view.step + delta > rule.tick) return null;
    if (current()?.attempt !== startedAt || gate()) { view = null; return null; }
    view = readCanopy('span',view.step + delta,view.attempt);
    return view;
  }
  function confirm(answer: string) {
    const run = current();
    if (!run || gate() || startedAt !== run.attempt) return 'This test is no longer current. Return to rehearsal.';
    const receipt = view?.traffic?.reply?.receipt, probe = view?.traffic?.probe.receipt;
    if (!view?.confirmed || !receipt || !probe || view.step !== rule.tick || view.revision !== rule.configurationRevision) {
      return 'Wait for the matching letter to arrive back at Cedar. Use Step.';
    }
    if (answer !== 'reply') return 'An elected route and an outbound probe both leave the return unconfirmed.';
    const next = view.leaves.find(l => l.id === 'C2')!;
    const before = readCanopy('span',0,view.attempt);
    const path = (hops: readonly { ingress:string; egress:string }[]) =>
      hops.map(h => shortId(h.ingress) + ' → ' + shortId(h.egress));
    file({ ...rule, id:crypto.randomUUID(), attempt:view.attempt, stale:false, staleReason:null,
      fields:{ rootCost:next.bridge.rootCost, returnReceived:view.confirmed, court: courtProof(run.journal.evidence) ?? [],
        vlan:view.vid, marks:before.leaves.map(l => l.id + ' ' + mark(l)), quiet:'reports', via:next.id, next:mark(next),
        probeId:probe.message, replyId:receipt.message, receivedAt:receipt.receivedAt,
        out:path(view.traffic!.probe.hops), back:path(view.traffic!.reply!.hops) } });
    view = null;
    return '';
  }
  return { gate, needsDistricts, start, move, confirm, cancel() { view = null; },
    get reading() { return view; },
    get receipt() {
      const run = current();
      return run && earned(run) ? [...run.journal.evidence].reverse().find(e => e.profileId === rule.profileId &&
        e.caseId === rule.caseId && e.stepId === rule.stepId && !e.stale && !e.staleReason) : undefined;
    } };
}
export type CanopyTest = ReturnType<typeof createCanopyTest>;

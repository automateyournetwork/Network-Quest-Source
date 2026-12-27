// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { SAVE_BODY_BYTES } from '../../services/campaign-parts.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../city-outcomes.ts';
import type { WildernessAccord, WildernessSnapshot } from './campaign-types.ts';
import { backsDecision, command, decisionBase, type AccordAccount, type AccordRequest, type Base, type Decisions } from './binding.ts';
export type { AccordAccount, AccordRequest } from './binding.ts';
import type { FieldworkHost } from './fieldwork.ts';
import { admitWildernessCampaign } from './postern.ts';

const action = 'spec007:EW-B1', objective = 'spec007:O09', room = 'spec007:W09';
type Option = WildernessAccord['option'];
export interface AccordWarning {
  readonly account: boolean;
  readonly option: Option;
}
interface Review {
  readonly warning: AccordWarning;
  readonly original: WildernessSnapshot;
  readonly snapshot: WildernessSnapshot;
  readonly session: Base | null;
}
interface Pending {
  readonly review: Review;
  readonly proposal: WildernessSnapshot;
  readonly request: AccordRequest;
}
type Result = 'blocked' | 'signed' | 'unconfirmed' | 'superseded' | 'conflict' | 'rejected' | 'too-large';

function propose(snapshot: WildernessSnapshot, option: Option, operationId: string) {
  const ledger = snapshot.episodes.spec007, run = ledger.activeRun!, segment = run.activeSegment;
  const signature: WildernessAccord = { operationId, warningVersion:1, option, proofId:segment.proofs[objective]! };
  const activeSegment = { ...segment, choices:{ ...segment.choices,[action]:signature } };
  const spec007 = { ...ledger, activeRun:{ ...run,activeSegment } };
  return admitWildernessCampaign({ ...snapshot, episodes:{ ...snapshot.episodes,spec007 } });
}

function acknowledged({ proposal,request,review }: Pending, body: unknown) {
  const run = proposal.episodes.spec007.activeRun!;
  const { segmentId,choices } = run.activeSegment;
  return agrees(body, { operationId:request.operationId, action, adventureId:proposal.adventureId,
    runId:run.runId, segmentId, signature:choices[action], revision:review.session!.revision });
}

// A Return can retire a valid receipt without changing the save revision.
// An unsaved O09 may be missing from the slot. Keep the original local
// reading and require the server to name it in the current signature.
function stillActive({ proposal,review }: Pending, decisions: Decisions) {
  const run = proposal.episodes.spec007.activeRun!;
  const { segmentId,choices } = run.activeSegment;
  const proof = choices[action]!.proofId.toLowerCase();
  return decisions.revision === review.session!.revision && decisions.adventureId === proposal.adventureId &&
    decisions.active?.runId === run.runId && decisions.active.segmentId === segmentId &&
    agrees(decisions.active.choices,choices) && !!decisions.staleObservations &&
    !Object.hasOwn(decisions.staleObservations,proof);
}

/** One W09 visit. The warning is single use. No change to the account
 * save or to local preparation while the separate decision is in doubt. */
export function createAccord(host: FieldworkHost, canOffer: () => boolean, account?: AccordAccount) {
  let open: Review | null = null;
  let pending: Pending | null = null;
  let disposed = false;
  let status: Result | 'idle' | 'sending' = 'idle';

  function current(original: WildernessSnapshot) {
    if (disposed || host.current() !== original || !canOffer()) return false;
    const play = host.access.play;
    return play?.roomId === room && play.objectiveId === objective && play.bindingId === action;
  }
  function unchanged(review: Review) {
    return current(review.original) && agrees(review.original,review.snapshot)
      && agrees(decisionBase(account, review.snapshot), review.session);
  }
  function review(option: Option) {
    if (open || status !== 'idle' || (option !== 'Link-State' && option !== 'DUAL')) return null;
    const original = host.current();
    if (!original || !current(original)) return null;
    const snapshot = admitWildernessCampaign(original);
    const run = snapshot?.episodes.spec007.activeRun;
    if (!snapshot || snapshot.episodeId !== 'spec007' || run?.roomId !== room) return null;
    const { choices,proofs,journal } = run.activeSegment;
    if (choices[action] || !journal.evidence.some(row => sameId(row.id,proofs[objective]) &&
      row.subjectId === objective && row.stepId === 'field-09' && row.kind === 'proof' &&
      row.roomId === room && row.scope === 'core' && row.staleReason === null)) return null;
    const session = decisionBase(account, snapshot);
    if (session === undefined) return null;
    const warning = Object.freeze({ option,account:!!session });
    open = { warning,original,snapshot,session };
    return warning;
  }

  async function send(operation: Pending): Promise<Result> {
    status = 'sending';
    const { review,request,proposal } = operation;
    let response;
    try { response = await account!.submit(request); }
    catch { response = null; }
    if (!unchanged(review)) return status = 'superseded';
    if (response?.status === 409 || response?.status === 412) return status = 'conflict';
    if (response && [400,401,403,413,422].includes(response.status)) return status = 'rejected';
    if (response?.status !== 200 || !acknowledged(operation,response.body) || !response.decisions) {
      return status = 'unconfirmed';
    }
    if (!stillActive(operation,response.decisions)) return status = 'superseded';
    pending = null;
    return status = host.replace(review.original,proposal) ? 'signed' : 'superseded';
  }

  async function confirm(warning: AccordWarning): Promise<Result> {
    if (!open || open.warning !== warning) return 'blocked';
    const accepted = open;
    open = null;
    if (!unchanged(accepted)) return status = 'blocked';
    const proposal = propose(accepted.snapshot,warning.option,crypto.randomUUID());
    if (!proposal || !unchanged(accepted)) return status = 'blocked';
    if (!accepted.session) return status = host.replace(accepted.original,proposal) ? 'signed' : 'blocked';
    const request = command(proposal,accepted.session,action);
    if (new TextEncoder().encode(request.body).length > SAVE_BODY_BYTES) return status = 'too-large';
    pending = { review:accepted,proposal,request };
    return send(pending);
  }

  return Object.freeze({
    review, confirm,
    get status() { return status; },
    get backed() { return backsDecision(account); },
    get cityUpdateNeeded() { return !!account?.cityUpdateNeeded?.(); },
    cancel(warning: AccordWarning) { if (open?.warning === warning) open = null; },
    async retry(): Promise<Result> {
      if (!pending || status !== 'unconfirmed') return 'blocked';
      if (!unchanged(pending.review)) return status = 'superseded';
      return send(pending);
    },
    dispose() { disposed = true; open = pending = null; },
  });
}
export type Accord = ReturnType<typeof createAccord>;

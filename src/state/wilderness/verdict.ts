// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { IncidentPlan } from '../../domain/network/incident.ts';
import { freeze } from '../../domain/network/incident-routing.ts';
import { same } from '../../domain/network/trace-model.ts';
import { SAVE_BODY_BYTES } from '../../services/campaign-parts.ts';
import { agrees } from '../city-outcomes.ts';
import { backsDecision, command, decisionBase, type AccordAccount, type AccordRequest, type Base, type Decisions } from './binding.ts';
import type { WildernessSnapshot } from './campaign-types.ts';
import type { FieldworkHost } from './fieldwork.ts';
import { admitWildernessCampaign } from './postern.ts';
import { verdictDocket, verdictWarning, type VerdictOption } from './verdict-docket.ts';
import { rehearseHearing, type VerdictControls, type VerdictReport, type VerdictTrial } from './verdict-hearing.ts';
import { proposeVerdict } from './verdict-record.ts';

export { verdictDocket, titles as verdictTitles, type VerdictOption } from './verdict-docket.ts';
export { reports as verdictReports, type VerdictControls, type VerdictReport, type VerdictTrial } from './verdict-hearing.ts';
export type VerdictWarning = ReturnType<typeof verdictWarning>;

const action = 'spec007:EW-B2', room = 'spec007:W24', objective = 'spec007:O24';
interface Review {
  warning: VerdictWarning;
  session: Base | null;
  trial: VerdictTrial;
}
interface Pending {
  session: Base;
  proposal: WildernessSnapshot;
  request: AccordRequest;
}
type Result = 'blocked' | 'signed' | 'unconfirmed' | 'superseded' | 'conflict' | 'rejected' | 'too-large';

function acknowledged({ proposal, request, session }: Pending, body: unknown) {
  const run = proposal.episodes.spec007.activeRun!;
  const { segmentId, choices } = run.activeSegment;
  return agrees(body, { operationId: request.operationId, action, adventureId: proposal.adventureId, runId: run.runId,
    segmentId, signature: choices[action], revision: session.revision });
}

// The slot need not yet contain O24 or the latest fieldwork. Current
// protected decisions must agree and cannot have retired its witnesses.
function stillActive({ proposal, session }: Pending, decisions: Decisions) {
  const run = proposal.episodes.spec007.activeRun!;
  const { segmentId, choices } = run.activeSegment;
  const stale = decisions.staleObservations;
  return decisions.revision === session.revision && decisions.adventureId === proposal.adventureId
    && decisions.active?.runId === run.runId && decisions.active.segmentId === segmentId
    && agrees(decisions.active.choices, choices) && !!stale && !Array.isArray(stale) && typeof stale === 'object'
    && [run.activeSegment, ...run.archivedSegments].every(segment =>
      segment.journal.evidence.every(row =>
        !!row.staleReason || !Object.hasOwn(stale, row.id.toLowerCase())));
}

/** A single W24 visit. Trials and reports stay in preparation. Only a fresh,
 * explicit activation of the separate warning may request a signature. */
export function createVerdict(host: FieldworkHost, canOffer: () => boolean, account?: AccordAccount) {
  const original = host.current();
  const image = original && admitWildernessCampaign(original);
  const run = image?.episodes.spec007.activeRun;
  const previous = run?.activeSegment.journal.evidence.filter(row => row.subjectId === objective).at(-1);
  let attempt = previous?.attempt ?? 0;
  let configurationRevision = previous?.configurationRevision ?? 0;
  let setup: { plan: IncidentPlan; controls: VerdictControls } | null = null;
  const history: { attempt: number; configurationRevision: number; reason: 'configuration' | 'retry';
    readings: VerdictTrial['readings'] }[] = [];
  let trial: VerdictTrial | null = null;
  let open: Review | null = null;
  let pending: Pending | null = null;
  let status: Result | 'idle' | 'sending' = 'idle';
  let disposed = false;

  function current() {
    if (disposed || !image || image.episodeId !== 'spec007' || run?.roomId !== room ||
      host.current() !== original || !agrees(original, image)) return false;
    const play = host.access.play;
    return play?.roomId === room && play.objectiveId === objective && play.bindingId === action;
  }
  function unchanged(session: Base | null) {
    return current() && canOffer() && agrees(decisionBase(account, image!), session);
  }
  function retire(reason: 'configuration' | 'retry') {
    if (status !== 'idle') return;
    if (trial) {
      history.push(Object.freeze({ attempt, configurationRevision, reason, readings: trial.readings }));
      if (reason === 'configuration') configurationRevision++;
    }
    trial = open = null;
  }
  function rehearse(plan: IncidentPlan, controls: VerdictControls = {}) {
    if (status !== 'idle' || !current() || !run) return null;
    const next = rehearseHearing(run, plan, controls);
    retire(next && same({ plan, controls }, setup) ? 'retry' : 'configuration');
    if (next) {
      attempt++;
      setup = structuredClone({ plan, controls });
    }
    return trial = next;
  }
  function report(fields: VerdictReport) {
    if (status !== 'idle' || !current() || !trial?.report) return false;
    open = null;
    const valid = same(fields, trial.report);
    trial = freeze({ ...trial, eligible: valid && trial.complete ? ['spec007:EW-E4'] : [] });
    return valid;
  }
  function review(option: VerdictOption) {
    if (open || status !== 'idle' || !trial?.eligible.includes(option) || !image || !current() || !canOffer()) return null;
    const session = decisionBase(account, image);
    if (session === undefined) return null;
    const warning = verdictWarning(option, !!session, option === 'spec007:EW-E1' && !trial.incident.filtered);
    open = { warning, session, trial };
    return warning;
  }
  async function send(operation: Pending): Promise<Result> {
    status = 'sending';
    let response;
    try { response = await account!.submit(operation.request); }
    catch { response = null; }
    if (!unchanged(operation.session)) return status = 'superseded';
    if (response?.status === 409 || response?.status === 412) return status = 'conflict';
    if (response && [400,401,403,413,422].includes(response.status)) return status = 'rejected';
    if (response?.status !== 200 || !acknowledged(operation, response.body) || !response.decisions) {
      return status = 'unconfirmed';
    }
    if (!stillActive(operation, response.decisions)) return status = 'superseded';
    pending = null;
    return status = host.replace(original!, operation.proposal) ? 'signed' : 'superseded';
  }
  async function confirm(warning: VerdictWarning, activation: { readonly detail: number; readonly repeat: boolean }): Promise<Result> {
    if (!open || open.warning !== warning || !original || !image || activation?.repeat !== false
      || (activation.detail !== 0 && activation.detail !== 1)) return 'blocked';
    const accepted = open;
    open = null;
    if (trial !== accepted.trial || !unchanged(accepted.session)) return status = 'blocked';
    const proposal = proposeVerdict(image, trial, warning.option, attempt, configurationRevision);
    if (!proposal || !unchanged(accepted.session)) return status = 'blocked';
    const { session } = accepted;
    if (!session) return status = host.replace(original, proposal) ? 'signed' : 'blocked';
    const request = command(proposal, session, action);
    if (new TextEncoder().encode(request.body).length > SAVE_BODY_BYTES) return status = 'too-large';
    pending = { session, request, proposal };
    return send(pending);
  }

  return Object.freeze({
    docket: () => current() && run ? verdictDocket(run) : null,
    rehearse, report, reset() { retire('configuration'); }, review, confirm,
    cancel(warning: VerdictWarning) { if (open?.warning === warning) open = null; },
    get status() { return status; },
    get trial() { return trial; },
    get revision() { return configurationRevision; },
    get hintAttempt() { return trial || run?.activeSegment.choices[action] ? Math.max(1, attempt) : attempt + 1; },
    get stale() { return Object.freeze([...history]); },
    get backed() { return backsDecision(account); },
    get cityUpdateNeeded() { return !!account?.cityUpdateNeeded?.(); },
    async retry(): Promise<Result> {
      if (!pending || status !== 'unconfirmed') return 'blocked';
      if (!unchanged(pending.session)) return status = 'superseded';
      return send(pending);
    },
    dispose() { disposed = true; trial = open = pending = null; },
  });
}
export type Verdict = ReturnType<typeof createVerdict>;

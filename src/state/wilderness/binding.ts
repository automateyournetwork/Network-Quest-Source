// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { WildernessSnapshot } from './campaign-types.ts';

// T068 accepts the same session and proof envelope at W09 and W24.
export interface Base {
  readonly generation: number;
  readonly revision: number;
  readonly adventureId: string;
  /** Digest of the exact saved bytes for T068's reference form. */
  readonly base?: string;
  /** Include confirmed station evidence with a decision receipt. */
  readonly attachProof?: true;
}
export interface AccordRequest {
  readonly generation: number;
  readonly operationId: string;
  readonly body: string;
}
// Read from T068's protected restore, never supplied by the candidate.
export interface Decisions {
  readonly revision: number;
  readonly adventureId: string;
  readonly active: { readonly runId: string; readonly segmentId: string; readonly choices: unknown };
  readonly staleObservations: Readonly<Record<string,string>>;
}
export interface AccordAccount {
  /** Re-evaluate the binding on every review. The first explicit save may
   * bind an adventure without remounting the Observatory or the Harbor. */
  boundToTab?(): boolean;
  cityUpdateNeeded?(): boolean;
  /** Current backed session and reconciled slot only. A missing account
   * or stale adventure is never permission to switch to guest play. */
  current(): Base | null;
  /** Fence generation before sending. Resolve with the parsed response
   * after refreshing the active session, rights and decision history.
   * An old operation receipt cannot by itself establish current ownership. */
  submit(request: AccordRequest): Promise<{ status: number; body: unknown; decisions?: Decisions | null }>;
}

export function readBase(account: AccordAccount, image: WildernessSnapshot) {
  try {
    const session = account.current();
    if (!session || session.adventureId !== image.adventureId ||
      !Number.isSafeInteger(session.generation) || session.generation < 0 ||
      !Number.isSafeInteger(session.revision) || session.revision < 1 ||
      (session.base !== undefined && !/^[0-9a-f]{64}$/.test(session.base))) return null;
    const { generation,revision,adventureId,base } = session;
    return { generation,revision,adventureId,...(base && { base }), ...(session.attachProof && { attachProof: true as const }) };
  } catch { return null; }
}

export function backsDecision(account?: AccordAccount): account is AccordAccount {
  return !!account && (account.boundToTab?.() ?? true);
}

/** null is deliberately local play. An unavailable bound account must
 * invalidate the warning, even if its last session was also unavailable. */
export function decisionBase(account: AccordAccount | undefined, image: WildernessSnapshot) {
  return backsDecision(account) ? (readBase(account, image) ?? undefined) : null;
}

/** The bounded station submission contains no notebook or archived run. */
export function stationProof(image: WildernessSnapshot) {
  const { activeRun,collection } = image.episodes.spec007;
  const { runId,roomId,safePositionId,safeState,activeSegment } = activeRun!;
  const { segmentId,choices,proofs,journal:{ mapRoomIds,evidence } } = activeSegment;
  const signed = choices['spec007:EW-B2'];
  const outcome = signed ? image.outcomeHistory.find(event => event.episodeId === 'spec007'
    && event.operationId === signed.operationId) : null;
  return { adventureId:image.adventureId, runId,segmentId,roomId,safePositionId,safeState,
    choices,proofs,mapRoomIds,evidence,collection,outcome };
}

export function command(image: WildernessSnapshot, session: Base, action: 'spec007:EW-B1' | 'spec007:EW-B2'): AccordRequest {
  const { generation, revision, base, attachProof } = session;
  const { choices } = image.episodes.spec007.activeRun!.activeSegment;
  const proof = base ? stationProof(image) : image;
  const body = JSON.stringify({ confirmed:true, revision,action,base,proof,attachProof });
  return Object.freeze({ generation, operationId:choices[action]!.operationId, body });
}

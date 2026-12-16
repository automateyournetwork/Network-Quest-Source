// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { CityRun } from './types';

const assignments = [
  { option: 'span-works', name: 'Span Works', destination: 'Root Court (C07)',
    order: 'The ARP Seal leaves without you. Meet the Root Bailiff and seal the work order for a replacement span. The crew will install it at the Hall.',
    closure: 'The courier escort and One Good Branch will close for this run.' },
  { option: 'courier-escort', name: 'Courier Escort', destination: 'Seal’s Quay (C04)',
    order: 'The Root Court releases the Span Works crew for this run. Escort the ARP Seal’s priority dispatch from the working quay station. Find its gateway MAC address and collect the signed receipt.',
    closure: 'The replacement job and The Quiet Crown will close.' },
] as const;

export type CrewJob = typeof assignments[number];

/** A rehearsal has no place in this decision. Both proposals must pass the
 * campaign's signature checks against the active run's actual O05 reading. */
export function prepareDispatch(run: CityRun, eligible: (option: CrewJob['option']) => boolean) {
  const signed = run.choices['IC-B1'];
  if (signed) {
    const job = assignments.find(job => job.option === signed.option);
    return job ? { kind: 'signed', job } as const : null;
  }
  if (!run.completedObjectiveIds.includes('spec002:O05')) return null;
  if (!assignments.every(job => eligible(job.option))) return { kind: 'retest' } as const;
  return { kind: 'ready', assignments } as const;
}

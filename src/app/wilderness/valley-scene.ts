// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readWildernessScenario, type WildernessScenario } from '../../content/wilderness-scenario.ts';
import { evaluateFences, valleyAllocation } from '../../domain/network/fences.ts';

// The occupation of the land is a learner proposal, distinct from the families' fixed needs.
export const valleyScene: WildernessScenario = {
  schemaVersion: 1, id: 'spec007:great-land-dispute', roomId: 'spec007:W02', modelId: 'spec007:NW02', modelVersion: 1,
  profileId: 'spec007:fences-v1', profileVersion: 1, scope: 'core', observer: 'surveyor', atMs: 0,
  allowedActions: ['inspect-plan', 'submit-plan'],
  allowedObservations: ['layout.shown', 'cottage.shown', 'bridge31.shown', 'submission.rejected', 'proof.recorded'],
  snapshots: [{ id: 'surveyor', node: 'Maskwell', vrf: 'valley', family: 'ipv4', interfaces: [] }],
  links: [],
  allocation: { parents: [...valleyAllocation.parents], links: valleyAllocation.links.map(link => ({ ...link })) },
};

export function prepareValley(input: unknown = valleyScene) {
  const checked = readWildernessScenario(input);
  if (checked.outcome === 'authoring-error') return checked;
  const { scenario, snapshot } = checked;
  if (scenario.roomId !== 'spec007:W02' || scenario.scope !== 'core' || snapshot.node !== 'Maskwell'
    || snapshot.vrf !== 'valley' || snapshot.family !== 'ipv4' || !scenario.allocation
    || !['inspect-plan', 'submit-plan'].every(action => scenario.allowedActions.includes(action))
    || !['layout.shown', 'cottage.shown', 'bridge31.shown', 'submission.rejected', 'proof.recorded']
      .every(event => scenario.allowedObservations.includes(event))
    || evaluateFences({ type: 'open-exercise' }, 1, scenario.allocation).outcome === 'authoring-error') {
    return { outcome: 'authoring-error', recoverable: true, reason: 'invalid-valley-exercise' } as const;
  }
  return { outcome: 'prepared', scenario, allocation: scenario.allocation, observer: snapshot.node } as const;
}

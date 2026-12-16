// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import underworld from '../../content/spec001/world.json' with { type: 'json' };
import type { FlagId, ObjectiveId, Route } from '../domain/types';
import type { OutcomeEvent, WorldState } from './types';
import type { RepairPlanId } from './repair-plan';

export const repairFlags = Object.freeze({
  selected: 'spec001:FLAG-repair-selected' as FlagId,
  duration: 'spec001:FLAG-repair-duration' as FlagId,
  executed: 'spec001:FLAG-repair-executed' as FlagId,
  classification: 'spec001:FLAG-repair-classification' as FlagId,
});
export const repairPlans: readonly { readonly id: RepairPlanId; readonly route: Route | null; readonly label: string }[] = Object.freeze([
  { id: 'copper-section', route: 'copper', label: 'Copper replacement — 95 m' }, { id: 'copper-alternate', route: 'copper', label: 'Copper alternate — 100 m' },
  { id: 'fiber-A', route: 'fiber', label: 'Fiber path A — 8 dB loss' }, { id: 'fiber-B', route: 'fiber', label: 'Fiber path B — 9 dB loss' },
  { id: 'radio-A', route: 'radio', label: 'Radio path A — 25 dB SNR' }, { id: 'radio-B', route: 'radio', label: 'Radio path B — 20 dB SNR' },
  { id: 'shutdown', route: null, label: 'Deliberate isolation — service unresolved' },
]);

/** Read the completed intervention. Final classification makes its old meter readings stale. */
export function ironThresholdHandover(world: Pick<WorldState, 'route' | 'flags' | 'attemptId' | 'completedObjectiveIds'>,
  history: readonly OutcomeEvent[]): OutcomeEvent | undefined {
  const plan = repairPlans.find(p => p.id === world.flags[repairFlags.executed]);
  if (!plan?.route || plan.route !== world.route) return;
  const branch = underworld.branches.find(row => row.id === plan.route);
  const common = ['spec001:O01', 'spec001:O02', 'spec001:O09', 'spec001:O10', 'spec001:O11', 'spec001:O12'];
  if (!branch || ![...common, ...branch.objectiveIds].every(id => world.completedObjectiveIds.includes(id as ObjectiveId))) return;
  const events = history.filter(event => event.attemptId.toLowerCase() === world.attemptId.toLowerCase());
  const event = events[0];
  if (events.length !== 1 || !event || event.route !== plan.route) return;
  const classification = world.flags[repairFlags.classification];
  if (world.flags[repairFlags.duration] !== classification) return;
  if (event.outcome === 'E01' && classification === 'permanent' && event.caveatIds.length === 0) return event;
  if (event.outcome === 'E02' && classification === 'temporary' && event.caveatIds.length === 1
    && String(event.caveatIds[0]) === 'spec001:FACT-repair-maintenance') return event;
}

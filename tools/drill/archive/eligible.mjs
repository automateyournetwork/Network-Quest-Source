import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
const example = JSON.parse(readFileSync((process.env.NQ_REPO ?? process.cwd()) + '/specs/001-physical-layer-underworld/contracts/examples/save-v1.json', 'utf8'));
// A durable Underworld finish that the shipped handover rule (src/state/repair-handover.ts) accepts:
// a permanent copper repair classified permanent, O12 done, one E01 event for the same attempt, standing at the R12 entry.
export function eligibleSave(label = 'staged returning player') {
  const s = structuredClone(example);
  s.adventureId = randomUUID();
  const attempt = s.world.attemptId;
  Object.assign(s.world, {
    roomId: 'spec001:R12', position: { safePositionId: 'spec001:R12.entry' }, configurationRevision: 4, route: 'copper',
    completedObjectiveIds: ['spec001:O01', 'spec001:O02', 'spec001:O03', 'spec001:O04', 'spec001:O09', 'spec001:O10', 'spec001:O11', 'spec001:O12'],
    flags: { 'spec001:FLAG-repair-selected': 'copper-section', 'spec001:FLAG-repair-duration': 'permanent',
      'spec001:FLAG-repair-executed': 'copper-section', 'spec001:FLAG-repair-classification': 'permanent' },
  });
  s.safeState = 'stable-exploration';
  s.notebook.personalNotes = label;
  s.outcomeHistory = [{ id: randomUUID(), outcome: 'E01', attemptId: attempt, route: 'copper', caveatIds: [] }];
  return s;
}
export const ineligibleSave = () => { const s = eligibleSave('E03 only'); s.outcomeHistory[0].outcome = 'E03'; s.outcomeHistory[0].route = null; return s; };

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { SaveContentPolicy } from '../../services/save-validator';
import { SaveReader, type SaveMigration } from '../save-migrations';
import prereleasePolicy from './spec001-0.9.1.json' with { type: 'json' };
import releasedPolicy from './spec001-1.0.0.json' with { type: 'json' };

// The 0.9.1 catalog is hypothetical. The 1.0.0 policy is the policies[0]
// entry from the spec001-1.0.0 release. Both belong to the v1 reader.
const measurementNotice = 'Your observations remain in the notebook. Take new measurements to verify the current setup.';
const migration: SaveMigration = {
  fromVersion: '0.9.1',
  toVersion: '1.0.0',
  renamedIds: {
    'spec001:R12-balcony': 'spec001:R12',
    'spec001:ITEM-field-case': 'spec001:ITEM-inspection-kit',
    'spec001:EFFECT-classify-bypass': 'spec001:EFFECT-repair-classify-temporary',
    'spec001:FACT-bypass-followup': 'spec001:FACT-repair-maintenance',
  },
  relocatedPositions: {
    'spec001:R12.signal-ledge': {
      roomId: 'spec001:R12', safePositionId: 'spec001:R12.entry',
      explanation: `The old signal ledge was removed. Resume at the Iron Threshold entrance. ${measurementNotice}`,
    },
    'spec001:R01.instrument-bench': {
      roomId: 'spec001:R01', safePositionId: 'spec001:R01.entry',
      explanation: `The old instrument bench was removed. Resume at the Arrival Lift entrance. ${measurementNotice}`,
    },
  },
  changesConfiguration: 'on-relocation',
  explanation: 'Your inventory, notebook and adventure history carry forward.',
};

export function createSpec001SaveReader(): SaveReader {
  return new SaveReader({
    currentContentVersion: migration.toVersion,
    readPolicies: [prereleasePolicy as SaveContentPolicy, releasedPolicy as SaveContentPolicy],
    migrations: [migration],
  });
}

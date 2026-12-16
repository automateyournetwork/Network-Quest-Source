// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import hints from '../../content/spec002/hints.json';
import type { hint } from '../content/schema-types.generated';
import type { HintLevel } from './types';

export const exchangeHintLevels = [
  { key: 'method', level: 1, label: 'Method' },
  { key: 'workedStep', level: 2, label: 'Worked step' },
  { key: 'solution', level: 3, label: 'Answer' },
] as const;

type Level = (typeof exchangeHintLevels)[number];
interface HintUse {
  readonly roomId: string;
  readonly objectiveId: string;
  readonly hintId: string;
  readonly level: HintLevel;
  readonly attempt: number;
}

/** One assistance journal for this guest's Exchange visits and retries. */
export function createExchangeAssistance(retained: readonly HintUse[] = []) {
  const history = [...retained];
  return {
    get history(): readonly HintUse[] { return structuredClone(history); },
    reveal(key: Level['key'], attempt: number) {
      const record: hint = hints[key];
      if (!history.some(use => use.attempt === attempt && use.hintId === record.id)) {
        const { level } = exchangeHintLevels.find(item => item.key === key)!;
        history.push({ roomId: hints.roomId, objectiveId: hints.objectiveId, hintId: record.id, level, attempt });
      }
      return record.text;
    },
  };
}

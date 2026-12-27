// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type fieldHints from '../../../content/spec007/field-hints.json';
import type { GuestRoomId } from './notebook.ts';

export const levels = ['method', 'worked', 'answer'] as const;
export type HintLevel = typeof levels[number];

export type FieldHintRoom = Exclude<keyof typeof fieldHints, 'copyright'>;
export type HintRoom = GuestRoomId | FieldHintRoom;

interface Question {
  readonly room: HintRoom;
  readonly stage: string;
  readonly title: string;
  readonly attempt: number;
}

export type HintPage = Question & Readonly<Record<HintLevel, string>>;
export type Assistance = Question & { readonly level: HintLevel };

/** Only explicit disclosures for this exact question open the next level. */
export function canReadHint(history: readonly Assistance[], page: HintPage, level: HintLevel) {
  const index = levels.indexOf(level);
  return index >= 0 && levels.slice(0, index).every(previous => history.some(entry => entry.room === page.room
    && entry.stage === page.stage && entry.attempt === page.attempt && entry.level === previous));
}

/** Keep the first disclosure of each level. Rereading never advances the journal.
 * There is no room action, observation, or proof in an assistance record. */
export function readHint(history: readonly Assistance[], page: HintPage, level: HintLevel, confirmed = false) {
  if (!canReadHint(history, page, level) || (level === 'answer' && !confirmed)) return null;
  const { room, stage, title, attempt } = page;
  const seen = history.some(entry => entry.room === room && entry.stage === stage
    && entry.attempt === attempt && entry.level === level);
  const entry = Object.freeze({ room, stage, title, attempt, level });
  return { text: page[level], history: seen ? history : Object.freeze([...history, entry]) };
}

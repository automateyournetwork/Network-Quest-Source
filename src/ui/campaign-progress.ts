// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { CityLedger, OutcomeEvent } from '../state/types';

const choiceNames: Readonly<Record<string, string>> = {
  'span-works': 'Span Works', 'courier-escort': 'Courier Escort',
  'IC-E1': 'IC-E1 · The Quiet Crown', 'IC-E2': 'IC-E2 · One Good Branch', 'IC-E3': 'IC-E3 · The Closed Postern',
};

export function choiceLabel(option?: string) {
  return option && choiceNames[option];
}

/** Display only. The slot and the in-memory adventure each supply their own progress. */
export function campaignProgress(roomId: string, history: readonly OutcomeEvent[], city?: CityLedger) {
  const physical = history.at(-1);
  const handover = physical ? ` Last physical outcome ${physical.outcome}${physical.route ? ' (' + physical.route + ')' : ''}.` : '';
  const underworld = `Underworld at ${roomId}.${handover}`;
  if (!city || !city.activeRun.journal.mapRoomIds.length) return underworld + ' Iron City unvisited.';
  const run = city.activeRun;
  const dispatch = choiceLabel(run.choices['IC-B1']?.option) ?? 'unassigned';
  const verdict = choiceLabel(run.choices['IC-B2']?.option) ?? 'unsigned';
  return `${underworld} Iron City at ${run.roomId}. Dispatch · ${dispatch}. Verdict · ${verdict}. Earlier runs · ${city.archivedRuns.length}.`;
}

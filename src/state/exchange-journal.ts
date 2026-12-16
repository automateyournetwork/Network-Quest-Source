// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { createExchangeNotebook } from './notebook';
import type { CityJournal } from './types';

type LiveNotebook = ReturnType<typeof createExchangeNotebook>;
export type CityObservation = CityJournal['evidence'][number];

/** A retained receipt contains just the fields the player kept. It cannot supply a live trace. */
export function withExchangeHistory(live: LiveNotebook, roomId: string, journal: CityJournal, plates: () => CityObservation[] = () => []) {
  const savedReceipts = () => [...journal.evidence, ...plates()].filter(e => e.roomId === roomId).map(observation => ({
    key: observation.id.toLowerCase(), context: observation, step: observation, saved: observation,
  }));
  const savedNotes = journal.hypotheses.filter(note => note.roomId === roomId).map(note => ({
    text: note.text, context: note, nextIndex: note.nextIndex, ...(note.assessment && {
      result: { interpretation: note.assessment.interpretation, receiptKey: note.assessment.evidenceId.toLowerCase() },
    }),
  }));
  return {
    get draft() { return live.draft; }, set draft(value: string) { live.draft = value; },
    get comparisonKey() { return live.comparisonKey; }, set comparisonKey(value: string) { live.comparisonKey = value; },
    receipts() { return [...savedReceipts(), ...live.receipts()]; },
    get hypotheses(): LiveNotebook['hypotheses'] { return [...savedNotes, ...live.hypotheses]; },
    pin(text: string) { return journal.hypotheses.length + live.hypotheses.length < 64 && live.pin(text); },
    assess(index: number, receiptKey: string, interpretation: 'supports' | 'contradicts') {
      return index >= savedNotes.length && live.assess(index - savedNotes.length, receiptKey, interpretation);
    },
  };
}
export type ExchangeNotebook = ReturnType<typeof withExchangeHistory>;

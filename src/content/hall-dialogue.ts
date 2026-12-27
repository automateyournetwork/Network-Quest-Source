// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { HallPlace } from '../app/wilderness/W05.ts';

// Keys match T028's paired character and portrait IDs. Keep the production brief out of the client.
export const hallCast = {
  'professor-ribbit': 'Professor Ribbit',
  'lady-ada': 'Lady Ada',
  fibber: 'Fibber',
  metrick: 'Metrick',
  'the-identical-eels': 'The Identical Eels',
  'adjacent-annie': 'Adjacent Annie',
  recursey: 'Recursey',
  longshot: 'Longshot',
  'the-last-courier': 'The Last Courier',
  'echo-the-bat': 'Echo the Bat',
} as const;
export type HallLine = Readonly<{
  id: string;
  speaker: keyof typeof hallCast;
  caption: string;
  audition?: true;
}>;
export type HallTopic = Readonly<{ question: string; origin?: 'IC-E2'; lines: readonly HallLine[] }>;
type Counter = Readonly<{ title: string; welcome: HallLine; topics: readonly HallTopic[] }>;
type Script = Readonly<{
  copyright: string;
  roomId: 'spec007:W05';
  ruleId: 'spec007:NW05';
  counters: Readonly<Record<HallPlace, Counter>>;
}>;

const leads = {
  rib: 'professor-ribbit', fib: 'fibber', rack: 'adjacent-annie', desk: 'longshot', press: 'echo-the-bat',
} as const satisfies Record<HallPlace, HallLine['speaker']>;

function record(value: unknown, keys: string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).every(key => keys.includes(key));
}
const text = (value: unknown): value is string => typeof value === 'string' && !!value.trim();

/** Validate the whole script before mounting. An origin-specific line may only be a
 * Courier exchange at the desk. No actions, rewards or unreviewed branch keys. */
export function isHallDialogue(input: unknown): input is Script {
  if (!record(input, ['copyright', 'roomId', 'ruleId', 'counters'])
    || !text(input['copyright']) || input['roomId'] !== 'spec007:W05' || input['ruleId'] !== 'spec007:NW05'
    || !record(input['counters'], Object.keys(leads))) return false;
  const ids = new Set<string>(), cast = new Set<string>();

  function line(value: unknown, courier: boolean): value is HallLine {
    if (!record(value, ['id', 'speaker', 'caption', 'audition'])) return false;
    const { id, speaker, caption } = value;
    if (!text(id) || !/^spec007:LINE-W05-[a-z]+(?:-[a-z]+)*$/.test(id) || ids.has(id)
      || !text(speaker) || !Object.hasOwn(hallCast, speaker) || (speaker === 'the-last-courier') !== courier
      || !text(caption) || ('audition' in value && value['audition'] !== true)) return false;
    ids.add(id);
    cast.add(speaker);
    return true;
  }

  for (const [place, lead] of Object.entries(leads)) {
    const part = input['counters'][place];
    if (!record(part, ['title', 'welcome', 'topics']) || !text(part['title'])
      || !line(part['welcome'], false) || part['welcome'].speaker !== lead
      || !Array.isArray(part['topics'])) return false;
    const questions = new Set<string>();
    let open = false;
    for (const topic of part['topics']) {
      if (!record(topic, ['question', 'origin', 'lines'])) return false;
      const courier = 'origin' in topic;
      if (courier && (place !== 'desk' || topic['origin'] !== 'IC-E2')) return false;
      const question = topic['question'], lines = topic['lines'];
      if (!text(question) || questions.has(question) || !Array.isArray(lines) || !lines.length
        || !lines.every(item => line(item, courier))) return false;
      questions.add(question);
      if (!courier) open = true;
    }
    if (!open) return false;
  }
  return cast.size === Object.keys(hallCast).length;
}

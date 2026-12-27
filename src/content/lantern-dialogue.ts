// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { LanternPlace } from '../app/wilderness/W21.ts';

// T028 reserves three new portraits and keeps the returning Seal in Iron City's credits.
const seal = 'arp-seal', nadia = 'nadia-the-narwhal';
const raymond = 'raymond-the-ra-anglerfish', slaac = 'slaac-the-self-dressing-sloth';
export const lanternCast = {
  [seal]: 'The ARP Seal', [nadia]: 'Nadia the Narwhal',
  [raymond]: 'Raymond the RA anglerfish', [slaac]: 'Slaac the Self-Dressing Sloth',
} as const;
type Speaker = keyof typeof lanternCast;
const leads = {
  dock: seal, shoal: nadia, shell: nadia, buoy: raymond, canopy: raymond, sewing: slaac, mirror: slaac,
} as const satisfies Record<LanternPlace, Speaker>;

export function lanternPortrait(speaker: Speaker) {
  return speaker === seal ? 'spec002:ASSET-PORTRAIT-arp-seal' : 'spec007:PORTRAIT-' + speaker;
}
export type LanternLine = Readonly<{ id: string; speaker: Speaker; caption: string; audition?: true }>;
export type LanternTopic = Readonly<{ question: string; after?: 'friends.joined'; lines: readonly LanternLine[] }>;
type Scene = Readonly<{
  title: string; welcome: LanternLine; joined?: LanternLine; topics: readonly LanternTopic[];
}>;
type Script = Readonly<{
  copyright: string; roomId: 'spec007:W21'; ruleId: 'spec007:NW21';
  places: Readonly<Record<LanternPlace, Scene>>;
}>;

function record(value: unknown, keys: string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).every(key => keys.includes(key));
}
const text = (value: unknown): value is string => typeof value === 'string' && !!value.trim();

/** Validate all branches before opening any of them. The closing exchange
 * belongs to the dock. Speech cannot supply the event that makes it available. */
export function isLanternDialogue(input: unknown): input is Script {
  if (!record(input, ['copyright', 'roomId', 'ruleId', 'places']) || !text(input['copyright'])
    || input['roomId'] !== 'spec007:W21' || input['ruleId'] !== 'spec007:NW21'
    || !record(input['places'], Object.keys(leads))) return false;
  const ids = new Set<string>();
  function line(value: unknown, joined = false): value is LanternLine {
    if (!record(value, ['id', 'speaker', 'caption', 'audition'])) return false;
    const { id, speaker, caption } = value;
    if (!text(id) || !/^spec007:LINE-W21-[a-z]+(?:-[a-z]+)*$/.test(id) || ids.has(id)
      || id.startsWith('spec007:LINE-W21-joined-') !== joined
      || !text(speaker) || !Object.hasOwn(lanternCast, speaker) || !text(caption)
      || ('audition' in value && value['audition'] !== true)) return false;
    ids.add(id);
    return true;
  }
  for (const [place, lead] of Object.entries(leads)) {
    const part = input['places'][place];
    if (!record(part, ['title', 'welcome', 'topics', 'joined']) || !text(part['title'])
      || !line(part['welcome']) || part['welcome'].speaker !== lead || !Array.isArray(part['topics'])) return false;
    if (place === 'dock') {
      if (!line(part['joined'], true) || part['joined'].speaker !== seal) return false;
    } else if ('joined' in part) return false;
    const questions = new Set<string>();
    let ordinary = 0, joined = 0;
    for (const topic of part['topics']) {
      if (!record(topic, ['question', 'lines', 'after'])) return false;
      const { lines, question } = topic;
      if (!text(question) || questions.has(question) || !Array.isArray(lines) || !lines.length
        || !lines.every(item => line(item, 'after' in topic))) return false;
      questions.add(question);
      if ('after' in topic) {
        if (place !== 'dock' || topic['after'] !== 'friends.joined') return false;
        const speakers = new Set(lines.map(turn => turn.speaker));
        if (speakers.size !== 2 || !speakers.has(nadia) || !speakers.has(seal)) return false;
        joined++;
      } else ordinary++;
    }
    if (!ordinary || (place === 'dock' && joined !== 1)) return false;
  }
  return true;
}

export function lanternConversation(script: Script, place: LanternPlace, hasJoined: boolean) {
  const part = script.places[place];
  const together = place === 'dock' && hasJoined;
  return {
    title: part.title,
    greeting: together && part.joined ? part.joined : part.welcome,
    opening: together ? part.welcome : null,
    topics: part.topics.filter(topic => !topic.after || together),
  };
}

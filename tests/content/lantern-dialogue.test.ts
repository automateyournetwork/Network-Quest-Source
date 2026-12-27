// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { isLanternDialogue, lanternCast, lanternConversation, lanternPortrait } from '../../src/content/lantern-dialogue.ts';
import writing from '../../content/spec007/dialogue/W21.json' with { type: 'json' };
import roster from '../../content/spec007/production.json' with { type: 'json' };
import deck from '../fixtures/spec007/T023/cases.json' with { type: 'json' };

describe('T086 · The Retirement of the ARP Seal', () => {
  it('binds the speakers and portraits to their own T028 IDs and the NW21 profile', () => {
    expect(isLanternDialogue(writing)).toBe(true);
    const room = roster.rooms.find(row => row.id === writing.roomId)!;
    expect(room.ruleId).toBe(writing.ruleId);
    expect(deck.profiles.lanterns.room).toBe(room.id);
    const portraits = roster.portraits.filter(p => p.production === 'G3' && p.roomId === room.id);
    expect(portraits).toHaveLength(3);
    expect(Object.keys(lanternCast)).toHaveLength(4);
    for (const key of Object.keys(lanternCast) as (keyof typeof lanternCast)[]) {
      const role = roster.characters.find(c => c.id === (key === 'arp-seal' ? 'spec002' : 'spec007') + ':CHAR-' + key)!;
      expect(role.roomIds).toContain(room.id);
      expect(lanternCast[key]).toBe(role.name);
      expect(lanternPortrait(key)).toBe(key === 'arp-seal'
        ? role.returning!.portraitId : portraits.find(p => p.characterId === role.id)!.id);
    }
  });

  it('keeps three opening questions and the chair until the real friendship event', () => {
    if (!isLanternDialogue(writing)) throw Error('invalid script');
    const before = lanternConversation(writing, 'dock', false);
    expect(before.greeting.caption).toContain('beach chair');
    expect(before.topics).toHaveLength(3);
    const lines = before.topics.flatMap(t => t.lines);
    expect(lines.find(l => l.caption.includes('handful of glowing fish'))?.speaker).toBe('arp-seal');
    expect(lines.map(l => l.caption).join(' ')).toContain('Only from the Dominion');
    const after = lanternConversation(writing, 'dock', true);
    expect(after.greeting).toEqual(writing.places.dock.joined);
    expect(after.opening).toEqual(before.greeting);
    expect(after.topics.slice(0, 3)).toEqual(before.topics);
    expect(after.topics.at(-1)!.lines.at(-1)!.caption).toContain('Compare Neighbours');
    expect(lanternConversation(writing, 'dock', false)).toEqual(before);
    for (const key of ['shoal', 'shell', 'buoy', 'canopy', 'sewing', 'mirror'] as const) {
      expect(lanternConversation(writing, key, true)).toEqual(lanternConversation(writing, key, false));
    }
    const all = Object.values(writing.places).flatMap(p => [p.welcome, ...p.topics.flatMap(t => t.lines)]);
    all.push(writing.places.dock.joined);
    expect(all).toHaveLength(40);
    expect(all.filter(l => 'audition' in l)).toHaveLength(7);
    for (const l of all) expect(l.caption).not.toMatch(/::|33:33:|[\dA-Fa-f]{2}:[\dA-Fa-f]{2}:|\b\d+\.\d+\.\d+\.\d+\b/);
  });

  const faults: [string, (data: typeof writing.places) => void][] = [
    ['missing place', p => { Reflect.deleteProperty(p, 'shoal'); }],
    ['extra place', p => { Object.assign(p, { stranger: p.dock }); }],
    ['unknown cast', p => { p.sewing.welcome.speaker = 'toString'; }],
    ['wrong lead', p => { p.canopy.welcome.speaker = 'arp-seal'; }],
    ['same line twice', p => { p.mirror.welcome.id = p.dock.welcome.id; }],
    ['blank caption', p => { p.sewing.welcome.caption = '   '; }],
    ['missing joined welcome', p => { Reflect.deleteProperty(p.dock, 'joined'); }],
    ['mixed greetings', p => { [p.dock.welcome, p.dock.joined] = [p.dock.joined, p.dock.welcome]; }],
    ['non-dock joined branch', p => { Object.assign(p.buoy, { joined: p.dock.joined }); }],
    ['unknown story gate', p => { p.dock.topics.at(-1)!.after = 'arp.learned'; }],
    ['missing friendship', p => { p.dock.topics.pop(); }],
    ['premature friendship', p => { delete p.dock.topics.at(-1)!.after; }],
    ['moved friendship gate', p => {
      delete p.dock.topics.at(-1)!.after;
      p.dock.topics[2]!.after = 'friends.joined';
    }],
    ['joined line on an open topic', p => {
      p.dock.topics[2]!.lines.push(p.dock.topics.at(-1)!.lines.pop()!);
    }],
    ['extra participant in the friendship', p => { p.dock.topics.at(-1)!.lines[0]!.speaker = 'raymond-the-ra-anglerfish'; }],
    ['question without lines', p => { p.buoy.topics[0]!.lines.length = 0; }],
    ['duplicate question', p => { p.dock.topics[0]!.question = p.dock.topics[1]!.question; }],
    ['no ordinary questions', p => { p.dock.topics.splice(0, 3); }],
    ['invented award', p => { Object.assign(p.dock.topics[1]!, { grant: 'spec007:O21' }); }],
    ['action in a line', p => { Object.assign(p.canopy.welcome, { submit: true }); }],
    ['malformed audition marker', p => { p.dock.welcome.audition = false; }],
  ];
  it.each(faults)('refuses %s', (_, mutate) => {
    const data = structuredClone(writing);
    mutate(data.places);
    expect(isLanternDialogue(data)).toBe(false);
  });
});

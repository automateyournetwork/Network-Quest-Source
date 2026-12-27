// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { hallCast, isHallDialogue } from '../../src/content/hall-dialogue.ts';
import writing from '../../content/spec007/dialogue/W05.json' with { type: 'json' };
import roster from '../../content/spec007/production.json' with { type: 'json' };
import deck from '../fixtures/spec007/T012/cases.json' with { type: 'json' };

describe('T085 · Witnesses at the Routing Tribunal', () => {
  it('binds all ten Hall voices to the declared names, room, profile and planned portrait keys', () => {
    expect(isHallDialogue(writing)).toBe(true);
    const room = roster.rooms.find(row => row.id === writing.roomId)!;
    expect(room.ruleId).toEqual(writing.ruleId);
    expect(deck.profiles.hall.room).toEqual(room.id);
    const targets = roster.portraits.filter(row => row.production === 'G3' && row.roomId === room.id);
    expect(targets).toHaveLength(10);
    expect(Object.keys(hallCast)).toHaveLength(targets.length);
    for (const [key, name] of Object.entries(hallCast)) {
      const record = roster.characters.find(row => row.id === 'spec007:CHAR-' + key)!;
      expect(record.name).toEqual(name);
      expect(record.roomIds).toContain(room.id);
      expect(targets.find(p => p.characterId === record.id)?.id).toEqual('spec007:PORTRAIT-' + key);
    }
  });

  it('keeps the hearing independent of the courier, with stable, captioned lines for later auditions', () => {
    const topics = Object.values(writing.counters).flatMap(row => row.topics);
    const letters = topics.filter(t => 'origin' in t);
    expect(letters).toHaveLength(1);
    expect(letters[0]!.lines.every(line => line.speaker === 'the-last-courier')).toBe(true);
    const publicLines = topics.filter(t => !('origin' in t)).flatMap(t => t.lines);
    expect(new Set(publicLines.map(line => line.speaker))).toEqual(
      new Set(Object.keys(hallCast).filter(id => id !== 'the-last-courier')));
    const lines = Object.values(writing.counters).flatMap(part => [part.welcome, ...part.topics.flatMap(t => t.lines)]);
    expect(lines).toHaveLength(35);
    expect(new Set(lines.filter(l => 'audition' in l && l.audition).map(l => l.speaker))).toEqual(new Set([
      'professor-ribbit', 'lady-ada', 'fibber', 'metrick', 'adjacent-annie', 'longshot', 'echo-the-bat',
    ]));
    // An open question teaches the method. None hands over the trial addresses or completed route choices.
    for (const { caption } of lines) expect(caption).not.toMatch(/\b(?:\d+\.){3}\d+|G[iI]\d\/|\/[0-9]{1,2}\b/);
  });

  const faults: [string, (data: typeof writing.counters) => void][] = [
    ['unknown speaker', d => { d.rib.welcome.speaker = 'toString'; }],
    ['wrong desk lead', d => { d.desk.welcome.speaker = 'fibber'; }],
    ['missing rack', d => { Reflect.deleteProperty(d, 'rack'); }],
    ['unreachable expert', d => { d.rack.topics.pop(); }],
    ['duplicate line ID', d => { d.press.welcome.id = d.rib.welcome.id; }],
    ['blank caption', d => { d.fib.welcome.caption = '   '; }],
    ['duplicate question', d => { d.fib.topics.push(d.fib.topics[0]!); }],
    ['empty reply', d => { d.rib.topics[0]!.lines.length = 0; }],
    ['unexpected reward', d => { Object.assign(d.desk.topics[0]!, { proof: 'spec007:O05' }); }],
    ['unexpected line action', d => { Object.assign(d.rack.welcome, { release: true }); }],
    ['silent audition', d => { d.fib.welcome.audition = false; }],
    ['courier at direct start', d => { delete d.desk.topics.at(-1)!.origin; }],
    ['courier at another origin', d => { d.desk.topics.at(-1)!.origin = 'IC-E1'; }],
    ['courier at another counter', d => { d.rib.topics.push(d.desk.topics.pop()!); }],
    ['ordinary witness behind handover', d => { d.desk.topics[0]!.origin = 'IC-E2'; }],
  ];
  it.each(faults)('refuses %s before play', (_, mutate) => {
    const data = structuredClone(writing);
    mutate(data.counters);
    expect(isHallDialogue(data)).toBe(false);
  });
});

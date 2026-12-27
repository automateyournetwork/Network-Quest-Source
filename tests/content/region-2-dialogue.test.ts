// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import w06 from '../../content/spec007/dialogue/W06.json' with { type: 'json' };
import w07 from '../../content/spec007/dialogue/W07.json' with { type: 'json' };
import w08 from '../../content/spec007/dialogue/W08.json' with { type: 'json' };
import inventory from '../../assets-src/spec007/inventory.json' with { type: 'json' };
import roster from '../../content/spec007/production.json' with { type: 'json' };

interface Line { id: string; speaker: string; caption: string; after?: { key: string; values: string[] } }
const scripts: { roomId: string; ruleId: string; lines: Line[] }[] = [w06, w07, w08];
const all = scripts.flatMap(s => s.lines);

// W05 keeps its issued script and test. A line here waits while any open
// question in its room still asks what it states.
const gated: Record<string, [string, string[]]> = {
  'W06-probe-path': ['phase', ['wait', 'remove', 'restore', 'report', 'proven']],
  'W06-discard': ['phase', ['proven']], 'W06-return': ['phase', ['proven']],
  'W07-reverse': ['phase', ['proven']], 'W07-shore': ['phase', ['proven']],
  'W08-reply': ['phase', ['proven']],
};

describe('T192 · Region II voice scripts', () => {
  it.each(scripts)('matches the reserved lines of $roomId in order', script => {
    const room = roster.rooms.find(r => r.id === script.roomId)!;
    expect(script.ruleId).toBe(room.ruleId);
    const reserved = inventory.assets.filter(a => a.class === 'voice' && a.roomId === script.roomId);
    expect(reserved).toHaveLength(script.roomId === 'spec007:W06' ? 5 : 4);
    expect(script.lines.map(l => [l.id, l.speaker])).toEqual(reserved.map(a => [a.lineId, a.speaker]));
  });

  it('keeps every caption unique, short and free of addresses', () => {
    expect(new Set(all.map(l => l.id)).size).toBe(13);
    expect(new Set(all.map(l => l.caption)).size).toBe(13);
    for (const { caption } of all) {
      expect(caption).toBe(caption.trim());
      expect(caption.length).toBeGreaterThanOrEqual(60);
      expect(caption.length).toBeLessThanOrEqual(160);
      expect(caption).toMatch(/[.?!]$/);
      expect(caption).not.toMatch(/(?:\d+\.){3}\d+|\/\d|"|'/i);
    }
  });

  it('holds each line about a result until the question is settled', () => {
    const found = Object.fromEntries(all.flatMap(l => l.after ? [[l.id.slice(13), [l.after.key, l.after.values]]] : []));
    expect(found).toEqual(gated);
  });

  it('gives no answer in a line that may play at once', () => {
    const answers = /probe|echo|BFD|install|reserve|Null0|discard|longe(?:r|st)|tie|\bhops?\b|sixteen|fifteen|infinity|unreachable|poison|split|withdraw|authenticat|mismatch|multicast|broadcast|refuse|filter|passive|automatic|version (?:one|two|1|2)/i;
    for (const line of all) if (!line.after) expect(line.caption).not.toMatch(answers);
  });
});

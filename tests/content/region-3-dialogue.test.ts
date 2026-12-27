// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import w09 from '../../content/spec007/dialogue/W09.json' with { type: 'json' };
import w10 from '../../content/spec007/dialogue/W10.json' with { type: 'json' };
import w11 from '../../content/spec007/dialogue/W11.json' with { type: 'json' };
import w12 from '../../content/spec007/dialogue/W12.json' with { type: 'json' };
import inventory from '../../assets-src/spec007/inventory.json' with { type: 'json' };
import roster from '../../content/spec007/production.json' with { type: 'json' };

interface Line { id: string; speaker: string; caption: string; after?: { key: string; values: string[] } }
const scripts: { roomId: string; ruleId: string; lines: Line[] }[] = [w09, w10, w11, w12];
const all = scripts.flatMap(s => s.lines);

// A line about a result waits while any open question in its room still asks
// what it states. The two W09 lines and W12-exit-loss follow an event.
const gated: Record<string, [string, string[]]> = {
  'W09-cut': ['cut', ['true']], 'W09-revisit': ['accord', ['Link-State', 'DUAL']],
  'W10-unused': ['phase', ['proven']],
  'W12-exit-loss': ['east', ['true']],
  'W12-record': ['released', ['true']], 'W12-alternate': ['released', ['true']],
};

describe('T192 · Region III voice scripts', () => {
  it.each(scripts)('matches the reserved lines of $roomId in order', script => {
    const room = roster.rooms.find(r => r.id === script.roomId)!;
    expect(script.ruleId).toBe(room.ruleId);
    const reserved = inventory.assets.filter(a => a.class === 'voice' && a.roomId === script.roomId);
    expect(reserved).toHaveLength(5);
    expect(script.lines.map(l => [l.id, l.speaker])).toEqual(reserved.map(a => [a.lineId, a.speaker]));
  });

  it('keeps every caption unique, short and free of addresses', () => {
    expect(new Set(all.map(l => l.id)).size).toBe(20);
    expect(new Set(all.map(l => l.caption)).size).toBe(20);
    for (const { caption } of all) {
      expect(caption).toBe(caption.trim());
      expect(caption.length).toBeGreaterThanOrEqual(60);
      expect(caption.length).toBeLessThanOrEqual(170);
      expect(caption).toMatch(/[.?!]$/);
      expect(caption).not.toMatch(/\d|"|'/);
    }
  });

  it('holds each line about a result until the question is settled', () => {
    const found = Object.fromEntries(all.flatMap(l => l.after ? [[l.id.slice(13), [l.after.key, l.after.values]]] : []));
    expect(found).toEqual(gated);
  });

  it('gives no answer in a line that may play at once', () => {
    const answers: Record<string, RegExp> = {
      W09: /\bareas?\b|mismatch|2-way|two-way|MTU|equal|\btie|both (?:paths|routes|branches)|loopback|multipath/i,
      W10: /priority|router ID|Bruno|\bR[123]\b|preempt|promot|default|external|Null0|discard|\bgaps?\b|type \w+|translat/i,
      W11: /\b[XYZ]\b|strict|equal|below|feasib|successor|variance|share|\bstubs?\b|summary|Null0|receipt|acknowledg|active|stuck|passive/i,
      W12: /private|49|same area|selector|header|LLC|attached|\bGate\b|\bWest\b|default|neighbour|DIS\b|pseudonode|priority/i,
    };
    for (const { roomId, lines } of scripts) for (const line of lines) {
      if (!line.after) expect(line.caption, line.id).not.toMatch(answers[roomId.slice(-3)]!);
    }
  });
});

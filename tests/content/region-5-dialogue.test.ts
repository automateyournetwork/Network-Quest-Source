// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import w17 from '../../content/spec007/dialogue/W17.json' with { type: 'json' };
import w18 from '../../content/spec007/dialogue/W18.json' with { type: 'json' };
import w19 from '../../content/spec007/dialogue/W19.json' with { type: 'json' };
import w20 from '../../content/spec007/dialogue/W20.json' with { type: 'json' };
import inventory from '../../assets-src/spec007/inventory.json' with { type: 'json' };
import roster from '../../content/spec007/production.json' with { type: 'json' };

interface Line { id: string; speaker: string; caption: string; after?: { key: string; values: string[] } }
const scripts: { roomId: string; ruleId: string; lines: Line[] }[] = [w17, w18, w19, w20];
const all = scripts.flatMap(s => s.lines);

// A line waits while a filed question in its room still asks what it states.
// W18 judges every answer in one run, so its lines wait for a good run.
const delivered = ['compare', 'proven'];
const gated: Record<string, [string, string[]]> = {
  'W17-readable': ['sample', ['true']], 'W17-overhead': ['sample', ['true']], 'W17-fit': ['open', ['true']],
  'W18-outer': ['phase', delivered], 'W18-pop': ['phase', delivered], 'W18-tenant': ['phase', delivered],
  'W19-double': ['open', ['true']], 'W19-restore': ['open', ['true']], 'W20-cross': ['free', ['true']],
};

describe('T192 · W17 to W20 voice scripts', () => {
  it.each(scripts)('matches the reserved lines of $roomId in order', script => {
    const room = roster.rooms.find(r => r.id === script.roomId)!;
    expect(script.ruleId).toBe(room.ruleId);
    const reserved = inventory.assets.filter(a => a.class === 'voice' && a.roomId === script.roomId);
    expect(reserved).toHaveLength(5);
    expect(script.lines.map(l => [l.id, l.speaker])).toEqual(reserved.map(a => [a.lineId, a.speaker]));
  });

  it('keeps every caption unique and short, with one example address', () => {
    expect(new Set(all.map(l => l.id)).size).toBe(20);
    expect(new Set(all.map(l => l.caption)).size).toBe(20);
    for (const { id, caption } of all) {
      expect(caption).toBe(caption.trim());
      expect(caption.length).toBeGreaterThanOrEqual(60);
      expect(caption.length).toBeLessThanOrEqual(140);
      expect(caption).toMatch(/[.?!]$/);
      // The example is not one of the six stones, nor a choice at any station.
      const words = id.endsWith('W19-hextets') ? caption.replace('2001:db8::6', '') : caption;
      expect(words).not.toMatch(/\d|"|'/);
    }
  });

  it('holds each line about a result until the question is settled', () => {
    const found = Object.fromEntries(all.flatMap(l => l.after ? [[l.id.slice(13), [l.after.key, l.after.values]]] : []));
    expect(found).toEqual(gated);
  });

  it('gives no answer in a line that may play at once', () => {
    const answers = /private|confiden|readab|exposed|filter|too (?:big|large)|bytes|thousand|forty|fifty|\bRDs?\b|\bRTs?\b|distinguish|target|swap|\bpop\b|implicit|service|transport|receiving|\bbase\b|valid|leftmost|longest|compress|same bits|flip|ff ?fe|global|unique local|multicast|anycast|broadcast|loopback|unspecified|initiali[sz]|destination|assign|cost|zone|eth\d|tower [AB]\b|only one of/i;
    for (const line of all) if (!line.after) expect(line.caption).not.toMatch(answers);
  });

  it('never tells a station what it always asks', () => {
    const always = /seventy-six|hides? the|service label|alone|stays? on (?:the|this) (?:host|link)|cannot receive|lower|all six/i;
    for (const { caption } of all) expect(caption).not.toMatch(always);
  });
});

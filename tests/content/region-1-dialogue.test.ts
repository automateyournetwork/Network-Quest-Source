// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import w01 from '../../content/spec007/dialogue/W01.json' with { type: 'json' };
import w02 from '../../content/spec007/dialogue/W02.json' with { type: 'json' };
import w03 from '../../content/spec007/dialogue/W03.json' with { type: 'json' };
import w04 from '../../content/spec007/dialogue/W04.json' with { type: 'json' };
import inventory from '../../assets-src/spec007/inventory.json' with { type: 'json' };
import roster from '../../content/spec007/production.json' with { type: 'json' };

interface Line { id: string; speaker: string; caption: string; after?: { key: string; values: string[] } }
const scripts: { roomId: string; ruleId: string; lines: Line[] }[] = [w01, w02, w03, w04];
const all = scripts.flatMap(s => s.lines);

// A line waits while any open question still asks what it states, even when
// the room has printed the fact before. These values mean it is settled.
const gated: Record<string, [string, string[]]> = {
  'W01-remote': ['phase', ['resolved', 'proven']], 'W01-candle': ['phase', ['proven']], 'W01-forward': ['phase', ['proven']],
  'W02-split': ['phase', ['quilt', 'cottage', 'bridge', 'settled']], 'W02-span': ['phase', ['settled']], 'W02-settle': ['phase', ['settled']],
  'W03-takeover': ['moves', ['1', '2']], 'W03-mapping': ['x2', ['true']], 'W03-move': ['x2', ['true']],
  'W04-light': ['carrier', ['true']], 'W04-vlan': ['carrier', ['true']], 'W04-helper': ['phase', ['proven']],
};

describe('T192 · Region I voice scripts', () => {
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
      expect(caption.length).toBeLessThanOrEqual(160);
      expect(caption).toMatch(/[.?!]$/);
      expect(caption).not.toMatch(/(?:\d+\.){3}\d+|\/\d|[0-9a-f]{4}[.:][0-9a-f]{4}|"|'/i);
    }
  });

  it('holds each line about a result until the question is settled', () => {
    const found = Object.fromEntries(all.flatMap(l => l.after ? [[l.id.slice(13), [l.after.key, l.after.values]]] : []));
    expect(found).toEqual(gated);
  });

  it('gives no answer in a line that may play at once', () => {
    const answers = /broadcast|virtual MAC|TTL|unchanged|preempt|helper|giaddr|binding|access list|next hop|p[12]\b|ten seconds|take the gate|beyond/i;
    for (const line of all) if (!line.after) expect(line.caption).not.toMatch(answers);
  });
});

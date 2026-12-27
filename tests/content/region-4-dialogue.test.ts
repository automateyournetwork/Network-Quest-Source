// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import w13 from '../../content/spec007/dialogue/W13.json' with { type: 'json' };
import w14 from '../../content/spec007/dialogue/W14.json' with { type: 'json' };
import w15 from '../../content/spec007/dialogue/W15.json' with { type: 'json' };
import w16 from '../../content/spec007/dialogue/W16.json' with { type: 'json' };
import inventory from '../../assets-src/spec007/inventory.json' with { type: 'json' };
import roster from '../../content/spec007/production.json' with { type: 'json' };

interface Line { id: string; speaker: string; caption: string; after?: { key: string; values: string[] } }
const scripts: { roomId: string; ruleId: string; lines: Line[] }[] = [w13, w14, w15, w16];
const all = scripts.flatMap(s => s.lines);

// A line waits while any open question in its room still asks what it states.
// W15 and W16 judge every answer at the last step, so their lines wait for it.
const repaired = ['inherit', 'resolve', 'loop', 'compare', 'proven'], voted = ['origins', 'compare', 'proven'];
const gated: Record<string, [string, string[]]> = {
  'W13-hello': ['phase', repaired], 'W13-terms': ['phase', repaired], 'W13-policy': ['phase', ['compare', 'proven']],
  'W13-home': ['phase', ['proven']],
  'W14-treaty': ['phase', voted], 'W14-change': ['phase', voted], 'W14-check': ['phase', ['proven']],
  'W15-cuff': ['phase', ['compare', 'proven']], 'W15-tag': ['phase', ['compare', 'proven']], 'W15-library': ['phase', ['proven']],
  'W16-tree': ['filed', ['true']], 'W16-direction': ['filed', ['true']], 'W16-audience': ['ticket', ['true']],
};

describe('T192 · Region IV voice scripts', () => {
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
      expect(caption).not.toMatch(/\d|"|'/);
    }
  });

  it('holds each line about a result until the question is settled', () => {
    const found = Object.fromEntries(all.flatMap(l => l.after ? [[l.id.slice(13), [l.after.key, l.after.values]]] : []));
    expect(found).toEqual(gated);
  });

  it('gives no answer in a line that may play at once', () => {
    const answers = /reject|expect|Idle|Established|reachab|loop|prefer|weight|short|longe|flag|Valid|NotFound|separate|table|permit|deny|translat|slip|\btag|strict|loose|canal|\bMACs?\b|envelope|thirty|router|port|\btree|\broot|west|north|east\b|echo|quer(?:y|ier)|report/i;
    for (const line of all) if (!line.after) expect(line.caption).not.toMatch(answers);
  });
});

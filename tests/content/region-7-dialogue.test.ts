// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import w22 from '../../content/spec007/dialogue/W22.json' with { type: 'json' };
import w23 from '../../content/spec007/dialogue/W23.json' with { type: 'json' };
import w24 from '../../content/spec007/dialogue/W24.json' with { type: 'json' };
import inventory from '../../assets-src/spec007/inventory.json' with { type: 'json' };
import roster from '../../content/spec007/production.json' with { type: 'json' };

// W21 speaks issued lines from the room's own Talk. lantern-dialogue.test.ts holds them.
interface Line { id: string; speaker: string; caption: string; after?: { key: string; values: string[] } }
const scripts: { roomId: string; ruleId: string; lines: Line[] }[] = [w22, w23, w24];
const all = scripts.flatMap(s => s.lines);
const sizes: Record<string, number> = { 'spec007:W22': 3, 'spec007:W23': 3, 'spec007:W24': 7 };

// No W24 line plays before a signature. Each verdict has its own words, and
// the bundles wait for any signature.
const gated: Record<string, [string, string[]]> = {
  'W23-translate': ['joined', ['true']],
  'W24-long-road-home': ['verdict', ['road']], 'W24-living-wilderness': ['verdict', ['living']],
  'W24-master-of-two-worlds': ['verdict', ['worlds']], 'W24-responsible-closure': ['verdict', ['closure']],
  'W24-delivery-log': ['verdict', ['road', 'living', 'worlds']], 'W24-closure-log': ['verdict', ['closure']],
  'W24-missing-bundle': ['signed', ['true']],
};

describe('T192 · voice scripts for W22 to W24', () => {
  it.each(scripts)('matches the reserved lines of $roomId in order', script => {
    const room = roster.rooms.find(r => r.id === script.roomId)!;
    expect(script.ruleId).toBe(room.ruleId);
    const reserved = inventory.assets.filter(a => a.class === 'voice' && a.roomId === script.roomId);
    expect(reserved).toHaveLength(sizes[script.roomId]!);
    expect(script.lines.map(l => [l.id, l.speaker])).toEqual(reserved.map(a => [a.lineId, a.speaker]));
  });

  it('keeps every caption unique, short and free of addresses', () => {
    expect(new Set(all.map(l => l.id)).size).toBe(13);
    expect(new Set(all.map(l => l.caption)).size).toBe(13);
    for (const { caption } of all) {
      expect(caption).toBe(caption.trim());
      expect(caption.length).toBeGreaterThanOrEqual(60);
      expect(caption.length).toBeLessThanOrEqual(145);
      expect(caption).toMatch(/[.?!]$/);
      expect(caption.replace(/IPv[46]/g, '')).not.toMatch(/\d|"|'/);
    }
  });

  it('holds each line about a result until the question is settled', () => {
    const found = Object.fromEntries(all.flatMap(l => l.after ? [[l.id.slice(13), [l.after.key, l.after.values]]] : []));
    expect(found).toEqual(gated);
  });

  it('gives no answer in a line that may play at once', () => {
    const answers = /router|exit|link-local|global|\bID\b|equal|\btie|both paths|report|feasib|distance|\bquer|fragment|\bsource|\bdrop|too big|filter|block|quot|bind|\bport|native|translat|prefix|clamp/i;
    for (const line of all) if (!line.after) expect(line.caption).not.toMatch(answers);
  });

  it('gives each verdict three lines, true of what that verdict proves', () => {
    const heard = (verdict: string) => w24.lines.filter(l => l.after.values.includes(verdict) || l.after.key === 'signed').map(l => l.id.slice(17));
    expect(heard('road')).toEqual(['long-road-home', 'delivery-log', 'missing-bundle']);
    expect(heard('living')).toEqual(['living-wilderness', 'delivery-log', 'missing-bundle']);
    expect(heard('worlds')).toEqual(['master-of-two-worlds', 'delivery-log', 'missing-bundle']);
    expect(heard('closure')).toEqual(['responsible-closure', 'closure-log', 'missing-bundle']);
    // A closure proves no delivery. X7 stays open after any signature.
    for (const line of w24.lines) {
      if (line.after.values.includes('closure')) expect(line.caption).not.toMatch(/arrived|answer|landed|got there|came home/i);
      expect(line.caption).not.toMatch(/\bping|listen|service|\bport\b|denied/i);
    }
  });
});

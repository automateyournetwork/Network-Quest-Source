// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import roster from '../../../content/spec007/production.json' with { type: 'json' };
import book from '../../../content/spec007/practices.json' with { type: 'json' };
import hall from '../../fixtures/spec007/T012/cases.json' with { type: 'json' };
import road from '../../fixtures/spec007/T013/cases.json' with { type: 'json' };
import rip from '../../fixtures/spec007/T014/cases.json' with { type: 'json' };
import { catapult } from '../../../src/app/wilderness/hall-practice.ts';
import { escapement } from '../../../src/app/wilderness/road-practice.ts';
import { paddle } from '../../../src/app/wilderness/creek-practice.ts';
import { foldingTable } from '../../../src/app/wilderness/masquerade-practice.ts';
import type { PracticePage } from '../../../src/app/wilderness/practice.ts';

function read(page: PracticePage | null, ...moves: string[]) {
  for (const move of moves) {
    const next = page?.actions?.[move];
    expect(next, move).toBeDefined();
    page = next!;
  }
  return [page!.heading, ...(page!.strip ?? []), ...page!.lines].join(' ');
}

describe('T152 · Cartographer’s Kingdom', () => {
  const rooms = ['W05', 'W06', 'W07', 'W08'] as const;
  const decks = [hall, road, rip, rip];
  const factories = [catapult, escapement, paddle, foldingTable];
  it.each(rooms)('%s keeps the exact T028 prop and activity with NW case references', room => {
    const i = rooms.indexOf(room);
    const { id, ruleId, props, practice } = roster.rooms[i + 4]!;
    const item = book.rooms[room];
    expect(item).toMatchObject({ ...practice, roomId: id, ruleId,
      prop: props.find(prop => prop.id === practice.propId)!.name });
    expect(new Set(item.cases).size).toBeGreaterThan(1);
    for (const key of item.cases) {
      const row = decks[i]!.cases.find(c => c.id === key);
      expect('spec007:' + row?.model).toBe(ruleId);
      expect(row!.sources.length).toBeGreaterThan(0);
    }
  });

  it.each(rooms)('%s starts fresh and only exposes a finite tree of readings and actions', room => {
    function check(page: PracticePage, depth = 0) {
      expect(depth).toBeLessThan(6);
      expect(Object.keys(page).every(k => ['heading','strip','lines','actions'].includes(k))).toBe(true);
      expect(page.lines.length).toBeGreaterThan(0);
      for (const text of [page.heading, ...page.lines, ...(page.strip ?? []), ...Object.keys(page.actions ?? {})]) {
        expect(text.trim()).not.toMatch(/^$|undefined|\bnull\b|\[object/);
      }
      for (const child of Object.values(page.actions ?? {})) check(child, depth + 1);
    }
    const open = factories[rooms.indexOf(room)]!;
    const first = open()!;
    check(first);
    expect(open()).toStrictEqual(first);
    expect(open()).not.toBe(first);
  });

  it('releases three practice copies by installed prefix and never reports a reply', () => {
    const first = catapult();
    const moves: string[] = [];
    const path = hall.cases.find(c => c.id === 'NW05.pass')!.action.steps!.slice(0, 3);
    expect(path).toHaveLength(3);
    for (const step of path) {
      const target = step.prefix!;
      const receipt = read(first, ...moves, target);
      expect(receipt).toContain(target + ' via ');
      for (const other of path) if (other.prefix !== target) {
        const feedback = read(first, ...moves, other.prefix!);
        expect(feedback).toContain('Arm held');
        expect(feedback).toContain(target);
      }
      moves.push(target);
    }
    const result = read(first, ...moves);
    for (const hop of ['203.0.113.10','203.0.113.6','203.0.113.14']) expect(result).toContain(hop);
    expect(result).toContain('No reply');
    expect(read(first, moves[1]!)).toContain('administrative distance');
  });

  it('uses the last accepted BFD control and separates the far cut at the 299/300 boundary', () => {
    const start = escapement();
    expect(read(start, 'Down at 301 ms')).toContain('0 ms');
    const second = 'Down at 300 ms';
    for (const choice of ['Still up','Down at 300 ms']) {
      const result = read(start, second, choice);
      for (const name of ['NW06.bfd.expiry','NW06.bfd.far']) {
        const events = road.cases.find(c => c.id === name)!.expected.events;
        for (const e of events) if (e.type === 'bfd.sample' && 'session' in e) {
          expect(result).toContain(e.at + ' ms · ' + e.session);
        }
      }
      expect(result).toContain('254 ms');
      expect(result).toContain('554 ms');
    }
  });

  it('moves the BFD deadline after a fresh control even when the receive and transmit intervals swap', () => {
    const start = escapement(), branch = 'Catch a later heartbeat';
    const { initial, expected } = road.cases.find(c => c.id === 'NW06.bfd.last-control')!;
    const challenge = read(start, branch);
    expect(challenge).toContain(initial.faultAt + ' ms');
    expect(challenge).toContain(initial.validControls!.at(-1) + ' ms');
    const expiry = expected.events.find(e => e.type === 'bfd.down')!;
    for (const choice of ['Down at 390 ms', 'Down at 395 ms']) {
      const result = read(start, branch, choice);
      expect(result).toContain('389 ms · up');
      expect(result).toContain(expiry.at + ' ms · down');
    }
  });

  it('turns the first complete round in deck order, distinguishing poison reverse from withdrawal', () => {
    const copy = paddle();
    const moves: string[] = [];
    for (const [step, id] of [
      ['Turn without a guard','NW07.count'], ['Try omission','NW07.omit.event'], ['Try poison reverse','NW07.reverse.event'],
    ] as const) {
      moves.push(step);
      const reading = read(copy, ...moves);
      const turn = rip.cases.find(c => c.id === id)!.expected.events[1]!;
      if (!('messages' in turn)) throw Error('Missing RIP exchange');
      expect(turn.messages).toHaveLength(4);
      let last = -1;
      for (const m of turn.messages!) {
        const label = m.direction[0] + ' → ' + m.direction[1] + ' · ' + (m.sent ?? 'omitted');
        const offset = reading.indexOf(label);
        expect(offset).toBeGreaterThan(last);
        last = offset;
      }
    }
    expect(read(copy, ...moves, 'B → C at 16')).toContain('poison reverse');
    expect(read(copy, ...moves, 'C → B at 16')).toContain('B withdraws');
  });

  it('compares both original masks, the major boundary and the exact R announcement', () => {
    const copy = foldingTable();
    const auto = 'Compare automatic folding';
    for (const [id, steps] of [
      ['NW08.components', []], ['NW08.summary-admitted', [auto]], ['NW08.manual', [auto, '172.16.2.0/23']],
    ] as const) {
      const wire = rip.cases.find(c => c.id === id)!.expected.events.find(e =>
        e.type === 'update.sent' && 'direction' in e && e.direction === 'RL');
      if (!wire || !('entries' in wire) || wire.version !== 2) throw Error('Missing RIPv2 update');
      const value = read(copy, ...steps);
      for (const e of wire.entries!) {
        if (!('mask' in e)) throw Error('Missing RIPv2 mask');
        expect(value).toContain(e.address);
        expect(value).toContain(e.mask);
      }
    }
    const broad = read(copy, auto, '172.16.0.0/16');
    expect(broad).toContain('172.16.1.0/24');
    expect(broad).toContain('172.16.2.0/23');
  });
});

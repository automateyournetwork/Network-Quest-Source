// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import roster from '../../../content/spec007/production.json' with { type: 'json' };
import book from '../../../content/spec007/practices.json' with { type: 'json' };
import post from '../../fixtures/spec007/T008/cases.json' with { type: 'json' };
import valley from '../../fixtures/spec007/T009/cases.json' with { type: 'json' };
import gate from '../../fixtures/spec007/T010/cases.json' with { type: 'json' };
import bridge from '../../fixtures/spec007/T011/cases.json' with { type: 'json' };
import { paddingComb } from '../../../src/app/wilderness/postern-practice.ts';
import { plumbBob } from '../../../src/app/wilderness/valley-practice.ts';
import { pennon } from '../../../src/app/wilderness/gatehouse-practice.ts';
import { hoist } from '../../../src/app/wilderness/bridge-practice.ts';
import type { PracticePage } from '../../../src/app/wilderness/practice.ts';

function read(page: PracticePage | null, ...moves: string[]) {
  for (const move of moves) {
    const available = page?.actions;
    expect(Object.keys(available ?? {})).toContain(move);
    page = available![move]!;
  }
  return [page!.heading, ...(page!.strip ?? []), ...page!.lines].join(' ');
}

describe('T152 · Borderlands practice copies', () => {
  const rooms = ['W01','W02','W03','W04'] as const;
  const decks = [post, valley, gate, bridge];
  const start = [paddingComb, plumbBob, pennon, hoist];
  it.each(rooms)('%s keeps the approved prop, action, model and case references', id => {
    const i = rooms.indexOf(id);
    const { practice, props, id: roomId, ruleId } = roster.rooms[i]!;
    expect(book.rooms[id]).toMatchObject({ ...practice, roomId, ruleId,
      prop: props.find(p => p.id === practice.propId)!.name });
    expect(book.rooms[id].cases.length).toBeGreaterThan(1);
    for (const key of book.rooms[id].cases) expect(decks[i]!.cases.some(row => row.id === key)).toBe(true);
  });
  it.each(rooms)('%s starts afresh and every branch ends in evidence, with no writable state', id => {
    function inspect(page: PracticePage, depth: number) {
      expect(depth).toBeLessThan(8);
      expect(page.heading.trim().length).toBeGreaterThan(0);
      expect(page.lines.join(' ')).not.toMatch(/undefined|\bnull\b/);
      expect(page.lines.length).toBeGreaterThan(0);
      if (page.actions) {
        expect(Object.keys(page.actions).length).toBeGreaterThan(0);
        for (const child of Object.values(page.actions)) inspect(child, depth + 1);
      }
    }
    const open = start[rooms.indexOf(id)]!;
    const first = open()!;
    inspect(first, 0);
    expect(open()).toStrictEqual(first);
    expect(open()).not.toBe(first);
  });

  it('uses the NW01 arrival and excludes Ethernet padding from IPv4', () => {
    const a = post.cases.find(c => c.id === 'NW01.two-frames')!.expected.events[0]!;
    if (!('totalLength' in a && 'padding' in a && 'payloadHex' in a)) throw Error('Missing frame comparison');
    for (const move of ['Peel off the zero padding', 'Keep all 46 bytes']) {
      const result = read(paddingComb(), move);
      expect(result).toContain(a.totalLength + ' bytes');
      expect(result).toContain(a.padding + ' zero bytes');
      expect(result).toContain(a.payloadHex);
      expect(result).toContain('00 1e');
    }
  });

  it('moves both bridge endpoints and computes both exact sets of free blocks', () => {
    const initial = valley.cases.find(c => c.id === 'NW02.plan.pair')!.action;
    const moved = valley.cases.find(c => c.id === 'NW02.plan.endpoint255')!.action;
    const copy = plumbBob();
    expect(read(copy)).toContain(initial.unused!.join(', '));
    expect(read(copy, 'Set the first peg at .253')).toContain('10.20.0.252/31');
    const step = 'Set the first peg at .254';
    for (const ip of moved.bridge31!.endpoints) expect(read(copy, step)).toContain(ip);
    for (const guess of ['Mark the old plot free', 'Keep the old plot fenced']) {
      expect(read(copy, step, guess)).toContain(moved.unused!.join(', '));
    }
    expect(read(copy)).toContain(initial.fences!.Bridge);
  });

  it.each([['off','NW03.gate.no-preempt'], ['on','NW03.gate.loan']])('shows the HSRP return with preemption %s', (mode, id) => {
    const { residual } = gate.cases.find(c => c.id === id)!.expected;
    const step = 'Turn preemption ' + mode;
    expect(read(pennon(), step)).toContain('12,500 ms');
    for (const pick of ['Henry', 'Harriet']) {
      const result = read(pennon(), step, pick);
      expect(result).toContain('33,000 ms · ' + residual.active + ' is Active');
      expect(result).toContain(residual.virtualRows![0]!.mac + ' → ' + residual.virtualRows![0]!.port);
      expect(result).toContain(residual.standby + ' becomes Standby');
    }
  });

  it('steps DORA and separates the OFFER, old lease and new binding', () => {
    const stopped = bridge.cases.find(c => c.id === 'NW04.claim.offer')!.expected.residual.currentSample!;
    const complete = bridge.cases.find(c => c.id === 'NW04.order.fth')!.expected.residual.currentSample!;
    const actions = ['Lift DISCOVER', 'Lift OFFER', 'Lift REQUEST', 'Lift ACK'];
    const copy = hoist();
    expect(read(copy, actions[0]!)).toContain('giaddr 10.40.0.1');
    const offer = read(copy, ...actions.slice(0, 2));
    expect(offer).toContain(stopped.pendingOffer);
    expect(offer).toContain('no fresh binding');
    expect(read(copy, ...actions.slice(0, 3))).toContain('192.0.2.9');
    expect(read(copy, 'Skip to lease book')).toEqual(read(copy, ...actions));
    for (const row of complete.serverBindings) {
      const result = read(copy, ...actions, row.ip);
      const fresh = complete.serverBindings[1]!;
      expect(result).toContain(fresh.ip);
      expect(result).toContain(fresh.mac);
      expect(result).toContain(String(fresh.expiresAtS));
    }
  });
});

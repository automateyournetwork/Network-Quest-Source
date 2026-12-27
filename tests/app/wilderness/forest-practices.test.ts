// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import roster from '../../../content/spec007/production.json' with { type: 'json' };
import book from '../../../content/spec007/practices.json' with { type: 'json' };
import ospf from '../../fixtures/spec007/T015/cases.json' with { type: 'json' };
import pass from '../../fixtures/spec007/T016/cases.json' with { type: 'json' };
import temples from '../../fixtures/spec007/T017/cases.json' with { type: 'json' };
import { silverThread } from '../../../src/app/wilderness/observatory-practice.ts';
import { seatsInWaiting } from '../../../src/app/wilderness/council-practice.ts';
import { altitudeCord } from '../../../src/app/wilderness/pass-practice.ts';
import { tabletRubbing } from '../../../src/app/wilderness/temples-practice.ts';
import type { PracticePage } from '../../../src/app/wilderness/practice.ts';

function read(page: PracticePage | null, ...moves: string[]) {
  for (const move of moves) {
    const next = page?.actions?.[move];
    expect(next, move).toBeDefined();
    page = next!;
  }
  return [page!.heading, ...(page!.strip ?? []), ...page!.lines].join(' ');
}

describe('T152 · Forest practices', () => {
  const rooms = ['W09','W10','W11','W12'] as const;
  const decks = [ospf, ospf, pass, temples];
  const factories = [silverThread, seatsInWaiting, altitudeCord, tabletRubbing];
  it.each(rooms)('%s preserves the T028 anchor and cites independent examples of success and failure', room => {
    const i = rooms.indexOf(room);
    const { id, ruleId, props, practice } = roster.rooms[i + 8]!;
    const item = book.rooms[room];
    expect(item).toMatchObject({ ...practice, roomId: id, ruleId,
      prop: props.find(prop => prop.id === practice.propId)!.name });
    const outcomes = item.cases.map(key => {
      const row = decks[i]!.cases.find(c => c.id === key);
      expect('spec007:' + row?.model).toBe(ruleId);
      expect(row!.sources.length).toBeGreaterThan(0);
      return row!.expected.outcome;
    });
    expect(outcomes).toEqual(expect.arrayContaining(['accepted','rejected']));
  });

  it.each(rooms)('%s restarts independently and exposes only a finite set of choices and readings', room => {
    const open = factories[rooms.indexOf(room)]!;
    const first = open()!;
    function inspect(page: PracticePage, depth = 0) {
      expect(depth).toBeLessThan(6);
      expect(Object.keys(page).every(k => ['heading','strip','lines','actions'].includes(k))).toBe(true);
      expect(page.lines.length).toBeGreaterThan(0);
      for (const text of [page.heading, ...page.lines, ...(page.strip ?? []), ...Object.keys(page.actions ?? {})]) {
        expect(text.trim()).not.toMatch(/^$|undefined|\bnull\b|\[object/);
      }
      for (const child of Object.values(page.actions ?? {})) inspect(child, depth + 1);
    }
    inspect(first);
    expect(open()).toStrictEqual(first);
    expect(open()).not.toBe(first);
  });

  it('removes C–B in both directions, retires the old shortcut and keeps both equal branches to D', () => {
    const tree = silverThread(), cut = 'Pull C–B', rebuild = 'B costs 10';
    const { before, after } = ospf.cases.find(c => c.id === 'NW09.spf.both')!.action;
    const earlier = read(tree), later = read(tree, cut, rebuild, 'Keep both branches');
    for (const [map, text] of [[before!, earlier],[after!, later]] as const) {
      if (!map.costs || !map.pathsToD) throw Error('Missing SPF map');
      for (const [r, cost] of Object.entries(map.costs)) expect(text).toContain(r + ' · ' + cost);
      for (const path of map.pathsToD) expect(text).toContain([...path].join(' → '));
    }
    expect(later).not.toContain('A → C → B');
    expect(later).toContain('ECMP');
    expect(read(tree, cut, 'B costs 8')).toContain('A → C → B');
    for (const wrong of ['Only via B','Only via E','Directly from C']) {
      const note = read(tree, cut, rebuild, wrong);
      expect(note).toContain('A → B → D');
      expect(note).toContain('A → C → E → D');
      expect(note).toContain('14');
    }
  });

  it('traces both vacancies on a local election. Late priority cannot preempt or skip the backup', () => {
    const seats = seatsInWaiting(), admit = 'Admit Bruno', wait = 'Keep both seated';
    const { action } = ospf.cases.find(c => c.id === 'NW10.election.timeline')!;
    const trace = read(seats, admit, wait, 'Promote R2', 'Follow the second vacancy');
    for (const [i, pair] of action.drThenBdr!.entries()) {
      expect(trace).toContain(action.atS![i] + ' s · DR ' + pair[0] + ' · backup ' + pair[1]);
    }
    expect(read(seats, admit, 'Seat Bruno now')).toContain('62 s · DR R3 · backup R2');
    const vacancy = read(seats, admit, wait);
    for (const at of [70,71,110]) expect(vacancy).toContain(at + ' s');
    expect(read(seats, admit, wait, 'Promote Bruno')).toContain('112 s · DR R2 · backup Bruno');
    expect(trace).toContain('priority 0');
  });

  it('compares the historical minimum with the report alone, then checks the separate sharing window', () => {
    const cord = altitudeCord();
    const wrong = read(cord, 'Y and Z');
    expect(wrong).toContain('30 = 30');
    expect(wrong).toContain('loop');
    for (const [id, steps] of [
      ['NW11.pass.strict', []], ['NW11.pass.beyond', ['Y only']],
    ] as const) {
      const events = pass.cases.find(c => c.id === id)!.expected.events;
      const event = events.find(e => e.type === 'topology.compared');
      if (!event || !('rows' in event) || !event.rows || !('fd' in event)) throw Error('Missing topology');
      const text = read(cord, ...steps);
      expect(text).toContain('FD ' + event.fd);
      for (const row of event.rows) {
        if (!('link' in row)) throw Error('Missing approach cost');
        expect(text).toContain(row.via + ' · ' + row.rd + ' + ' + row.link + ' = ' + row.cd);
      }
    }
    for (const choice of ['Share with Z', 'Keep Z in reserve']) {
      const result = read(cord, 'Y only', choice);
      expect(result).toContain('20 < 30');
      expect(result).toContain('61');
      expect(result).toContain('60');
      expect(result).toContain('X and Y');
    }
  });

  it('reveals the nested size, advertised values and exact LLC envelope from the T017 capture', () => {
    const sample = tabletRubbing(), area = 'Area 49.0001';
    const fixture = temples.cases.find(c => c.id === 'NW12.tlv.decode')!;
    const bytes = fixture.initial.frameHex!.toUpperCase().match(/../g)!;
    expect(read(sample)).toContain(bytes.slice(46,50).join(' '));
    expect(read(sample, 'Area 03.4900.01')).toContain('three bytes');
    const next = read(sample, area);
    expect(next).toContain(bytes[52]);
    expect(next).toContain(bytes.slice(55,59).join(' '));
    for (const choice of ['An IPv4 header', 'LLC carries IS-IS']) {
      const result = read(sample, area, choice);
      expect(result).toContain(bytes.slice(12,14).join(' '));
      expect(result).toContain(bytes.slice(14,17).join(' '));
      expect(result).toContain('45 bytes');
      expect(result).toContain('42 bytes');
      expect(result).toContain('192.0.2.12');
      expect(result).toContain('No IP header');
    }
  });

  it('refuses the truncated Hello even with a valid FCS, without a learner verdict', () => {
    const broken = temples.cases.find(c => c.id === 'NW12.llc.truncated')!.initial;
    expect(tabletRubbing({ frameHex: broken.frameHex! })).toBeNull();
    expect(tabletRubbing()).not.toBeNull();
  });
});

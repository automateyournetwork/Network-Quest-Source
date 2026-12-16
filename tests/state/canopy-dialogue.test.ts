// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import script from '../../content/spec002/dialogue/canopy.json';
import { canopyExchange } from '../../src/state/canopy-dialogue';
import { lastStep, readCanopy, type CanopyCase, type Leaf } from '../../src/state/canopy-reading';

const text = (exercise: CanopyCase, step: number, port: Leaf = 'C2') =>
  canopyExchange(readCanopy(exercise, step), port).map(c => c.text).join(' ');

describe('C09 speaking bowl', () => {
  it('performs the authored parts without moving a leaf, losing a caption or changing the rehearsal', () => {
    const spoken = new Set<string>();
    let count = 0;
    for (const exercise of ['span', 'root', 'crossed', 'vlan'] as const) {
      for (let n = 0; n <= lastStep(exercise); n++) {
        const view = readCanopy(exercise, n, 3);
        const snapshot = structuredClone(view);
        for (const { id } of view.leaves) {
          const lines = canopyExchange(view, id);
          expect(lines.map(c => c.speaker)).toEqual(['tree', 'switchmaster', 'tree', 'switchmaster', 'tree']);
          expect(lines.map(c => c.id)).toContain(script.id + '-reports');
          expect(lines.map(c => c.id)).toContain(script.id + '-witness');
          for (const line of lines) {
            expect(line.text.length).toBeGreaterThan(30);
            expect(line.text).not.toMatch(/[{}]|undefined|null|NaN|spec002:/);
            expect(line.name).toBe(script.speakers[line.speaker]);
            const source = script.lines[line.id.slice(script.id.length + 1) as keyof typeof script.lines];
            expect(line.fixed).toBe(!source.words.includes('{'));
            spoken.add(line.id);
          }
          expect(canopyExchange(view, id)).toEqual(lines);
          count++;
        }
        expect(view).toEqual(snapshot);
      }
    }
    expect(count).toBe(80);
    const denied = { ...readCanopy('span', 4), confirmed: false };
    const last = canopyExchange(denied, 'C2').at(-1)!;
    expect(last.text).toContain('missing a match');
    spoken.add(last.id);
    expect(spoken).toEqual(new Set(Object.keys(script.lines).map(name => script.id + '-' + name)));
    expect(() => canopyExchange(readCanopy('crossed', 0), 'B1')).toThrow('Unknown port');
  });

  it('keeps the narrator out of the election and prices the received alternate, including the receiving cost', () => {
    const quiet = text('span', 0);
    expect(quiet).toContain('If I were dead, who would be listening?');
    expect(quiet).toContain('Cedar still hears Birch at C2');
    expect(quiet).toContain('Bridge Protocol Data Units');
    expect(quiet).toContain('Each bridge compares');
    expect(quiet).toContain('I get no vote');
    expect(quiet).toContain('If I were dead, who would be listening?');
    expect(quiet).toContain('Cedar reaches Alder through C1 at cost 4');
    expect(quiet).toContain('At C2 it hears a cost of 4 and adds 4. That makes 8');
    expect(text('span', 0, 'B2')).toContain('C2 discards ordinary frames');
    expect(text('span', 0, 'A2')).toContain('from A2 to C1');
  });

  it('separates last reports, local power, a settled path, outbound receipt and a current reply', () => {
    expect(text('span', 1)).toContain('earlier report ran from B2 to C2');
    expect(text('span', 2, 'C1')).toContain('No carrier at C1');
    expect(text('span', 2, 'C1')).toContain('Cedar reaches Alder through C2 at cost 8');
    expect(text('root', 1, 'A1')).toContain('Alder’s bowl has gone silent');
    expect(text('root', 2, 'B1')).toContain('Birch has the lowest bridge ID');
    expect(text('root', 2)).toContain('Cedar reaches Birch through C2 at cost 4');
    for (const outage of ['span', 'root'] as const) {
      for (let step = 0; step < 4; step++) expect(text(outage, step)).not.toContain('seal at C3');
      expect(text(outage, 2)).toContain('wants proof');
      expect(text(outage, 3)).toContain('reached ' + (outage === 'span' ? 'A3' : 'B3'));
      expect(text(outage, 4)).toContain('seal at C3 matches');
    }
    expect(text('span', 4)).toContain('Alder → Birch → Cedar');
    expect(text('root', 4)).toContain('Birch → Cedar');
  });

  it('changes speakers’ evidence with the VLAN and reads the crossed sender tie in the correct order', () => {
    expect(text('vlan', 0)).toContain('through C1 at cost 4');
    expect(text('vlan', 1)).toContain('Cedar has the lowest bridge ID');
    expect(text('vlan', 1, 'B1')).toContain('Birch reaches Cedar through B2');
    expect(text('crossed', 0)).toContain('Two spans, one neighbor');
    expect(text('crossed', 1)).toContain('lower sending port ID, A1, at C2');
    expect(text('crossed', 1)).toContain('sending ports before its own');
  });
});

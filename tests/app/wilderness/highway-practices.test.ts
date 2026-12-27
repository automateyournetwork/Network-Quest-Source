// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import roster from '../../../content/spec007/production.json' with { type: 'json' };
import book from '../../../content/spec007/practices.json' with { type: 'json' };
import overlays from '../../fixtures/spec007/T021/cases.json' with { type: 'json' };
import addresses from '../../fixtures/spec007/T022/cases.json' with { type: 'json' };
import { mindTheRoof } from '../../../src/app/wilderness/passage-practice.ts';
import { lastTag } from '../../../src/app/wilderness/express-practice.ts';
import { runestoneReading } from '../../../src/app/wilderness/gates-practice.ts';
import { twoPiers } from '../../../src/app/wilderness/kingdoms-practice.ts';
import type { PracticePage } from '../../../src/app/wilderness/practice.ts';

const overlay = (id: string) => overlays.cases.find(c => c.id === id)!;
const address = (id: string) => addresses.cases.find(c => c.id === id)!;
function after(page: PracticePage | null, ...steps: string[]) {
  for (const step of steps) {
    page = page?.actions?.[step] ?? null;
    if (!page) throw Error('Missing option ' + step);
  }
  if (!page) throw Error('Missing practice');
  return { ...page, copy:[page.heading,...page.strip ?? [],...page.lines].join(' ') };
}

describe('T152 · Hidden Highways and first two Dominion stations', () => {
  const rooms = ['W17','W18','W19','W20'] as const;
  it.each(rooms)('%s uses its T028 anchor and the corresponding reviewed exercises', room => {
    const i = rooms.indexOf(room);
    const { id, ruleId, practice, props } = roster.rooms[16 + i]!;
    const item = book.rooms[room];
    expect(item).toMatchObject({ ...practice, roomId:id, ruleId, prop:props.find(p => p.id === practice.propId)!.name });
    expect(new Set(item.cases).size).toBe(item.cases.length);
    const deck = i < 2 ? overlays : addresses;
    const outcomes = item.cases.map(key => {
      const row = deck.cases.find(c => c.id === key);
      expect('spec007:' + row?.model).toBe(ruleId);
      expect(row!.sources.length).toBeGreaterThan(0);
      return row!.expected.outcome;
    });
    expect(outcomes).toEqual(expect.arrayContaining(['accepted','rejected']));
  });

  it.each(rooms)('%s has the complete finite set of read-only paths and restarts on fresh pages', room => {
    const i = rooms.indexOf(room);
    const open = [mindTheRoof,lastTag,runestoneReading,twoPiers][i]!;
    const first = open()!;
    function leaves(step: PracticePage, depth = 0): number {
      expect(depth).toBeLessThan(4);
      expect(Object.keys(step).every(k => ['heading','strip','lines','actions'].includes(k))).toBe(true);
      expect(step.lines.length).toBeGreaterThan(0);
      for (const part of [step.heading, ...step.lines, ...step.strip ?? [], ...Object.keys(step.actions ?? {})]) {
        expect(part.trim()).not.toMatch(/^$|undefined|\bnull\b(?! 3| \(3\))|\[object/);
      }
      if (!step.actions) return 1;
      const children = Object.values(step.actions);
      expect(children.length).toBeGreaterThan(1);
      return children.reduce((n, child) => n + leaves(child,depth + 1),0);
    }
    expect(leaves(first)).toBe([4,5,4,4][i]);
    expect(open()).toStrictEqual(first);
    expect(open()).not.toBe(first);
  });

  it('shows the GRE ceiling, the unfitted request and the actual ICMP return path', () => {
    const start = mindTheRoof(), fit = '1476 bytes', notice = 'ICMP 3/4 · MTU 1476';
    const [small,full] = overlay('NW17.mtu.fit').expected.events;
    const [,drop,generated] = overlay('NW17.mtu.excess').expected.events;
    const [,blocked,,filter] = overlay('NW17.mtu.black-hole').expected.events;
    if (!small || !('outerBytes' in small && 'innerBytes' in small) ||
        !full || !('innerBytes' in full && 'outerBytes' in full) ||
        !drop || !('innerBytes' in drop && 'at' in drop) ||
        !generated || !('icmpType' in generated && 'code' in generated && 'nextHopMtu' in generated) ||
        !blocked || !('innerBytes' in blocked) || !filter || !('at' in filter)) throw Error('Incomplete probe deck');
    expect(after(start).copy).toContain(small.innerBytes + '-byte packet needs ' + small.outerBytes);
    for (const label of [fit,'1477 bytes']) {
      expect(after(start,label).copy).toContain(full.innerBytes + ' + 24 = ' + full.outerBytes);
    }
    for (const label of [notice,'Delivered']) {
      const page = after(start,fit,label);
      expect(page.copy).toContain(drop.innerBytes + ' + 24 would need 1501');
      expect(page.copy).toContain(drop.at + ' drops the packet');
      expect(page.copy).toContain('type ' + generated.icmpType + ', code ' + generated.code);
      expect(page.copy).toContain('limit of ' + generated.nextHopMtu);
    }
    for (const label of ['No reply','ICMP reaches the sender']) {
      const page = after(start,fit,notice,label);
      expect(page.copy).toContain(blocked.innerBytes + ' bytes · dropped');
      expect(page.copy).toContain('ICMP stopped at ' + filter.at);
      expect(page.copy).toContain('learns no new limit');
    }
  });

  it('follows the second customer from W through the recorded label stacks to E', () => {
    const start = lastTag(), pushed = '160 above 402', swapped = '240 above 402';
    const leg = overlay('NW18.express.through').expected.events.slice(9,14);
    const [push,swap,php,service,arrival] = leg;
    expect(push).toMatchObject({ type:'labels.pushed', at:'W', pushOrder:[402,160] });
    expect(swap).toMatchObject({ type:'label.swapped', at:'Pine', ipLookup:false });
    expect(php).toMatchObject({ type:'transport.popped', at:'Ridge', advertised:3, stack:[[402,0,1,61]] });
    expect(service).toMatchObject({ type:'service.popped', inLabel:402, vrf:'BLUE' });
    expect(arrival).toMatchObject({ type:'village.reached', port:'E-blue' });
    expect(after(start,'402 above 160').copy).toContain('Pine expects 160');
    expect(after(start,pushed).copy).toContain('pushes 402 then 160');
    for (const choice of [swapped,'160 above 240']) {
      expect(after(start,pushed,choice).copy).toContain('replaces 160 with 240 and keeps 402');
    }
    for (const label of ['3 above 402','No labels','402 alone']) {
      const page = after(start,pushed,swapped,label);
      expect(page.copy).toContain('implicit null 3');
      expect(page.copy).toContain('Only the service label 402');
    }
    const result = after(start,pushed,swapped,'402 alone');
    expect(result.strip).toEqual(['W · 160 above 402','Pine · 240 above 402','Ridge · 402 alone']);
    expect(result.copy).toContain('10.1.1.10 on E-blue');
    expect(result.copy).toContain('61 left');
    expect(after(start,pushed,swapped,'3 above 402').copy).toContain('never appears');
    expect(after(start,pushed,swapped,'No labels').copy).toContain('tell BLUE from RED');
  });

  it('distinguishes visible zeros, legal noncanonical spelling and different IPv6 bits', () => {
    const start = runestoneReading(), right = 'Two hidden groups';
    const { initial, expected } = address('NW19.render.part');
    const input = expected.events[0]!;
    if (!('text' in initial && 'expanded' in input && 'canonical' in input)) throw Error('Incomplete inscription');
    expect(after(start).copy).toContain(initial.text);
    expect(after(start,'Three hidden groups').copy).toContain('nine groups');
    expect(after(start,right).strip).toEqual(input.expanded.split(':'));
    for (const [id,reason] of [['part','All 128 bits match'],['leading','valid input'],['wrong-bits','changes one bit']]) {
      const { action } = address('NW19.render.' + id);
      if (!('answer' in action)) throw Error('Missing rendering');
      const result = after(start,right,action.answer);
      expect(result.copy).toContain(reason);
      expect(result.copy).toContain(input.canonical);
    }
  });

  it('matches the two piers, including omitted, wrong and equivalent local zones', () => {
    const start = twoPiers();
    function label(id: string) {
      const { action } = address('NW20.zone.' + id);
      if (!('literal' in action)) throw Error('Missing peer');
      return action.literal;
    }
    const ferry = label('reef');
    expect(after(start,label('omitted')).strip).toEqual(['R.west','Ferry.jetty']);
    expect(after(start,ferry).copy).toContain('%eth1 selects Ferry.jetty');
    expect(after(start,ferry,label('wrong')).copy).toContain('still selects Ferry.jetty');
    for (const id of ['west','number']) {
      const value = label(id), page = after(start,ferry,value);
      expect(page.strip).toEqual([value + ' → eth0','eth0 → R.west']);
      expect(page.copy).toContain('without the zone');
    }
  });

  it('withholds decisions for malformed or mismatched practice copies', () => {
    expect(mindTheRoof(overlay('NW17.mtu.no-df').initial)).toBeNull();
    expect(mindTheRoof(overlay('NW17.mtu.excess').initial)).toBeNull();
    expect(lastTag(241)).toBeNull();
    expect(lastTag(401)).toBeNull();
    expect(runestoneReading(address('NW19.invalid.reference').initial)).toBeNull();
    expect(runestoneReading(address('NW19.render.case').initial)).toBeNull();
    expect(twoPiers({ eth0:'R.west' })).toBeNull();
    expect(twoPiers({ eth0:'Ferry.jetty', eth1:'R.west' })).toBeNull();
  });
});

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import book from '../../../content/spec007/practices.json' with { type: 'json' };
import roster from '../../../content/spec007/production.json' with { type: 'json' };
import lanterns from '../../fixtures/spec007/T023/cases.json' with { type: 'json' };
import bridges from '../../fixtures/spec007/T024/cases.json' with { type: 'json' };
import traces from '../../fixtures/spec007/T025/cases.json' with { type: 'json' };
import { unfinishedSleeve } from '../../../src/app/wilderness/lantern-practice.ts';
import { rightCleat } from '../../../src/app/wilderness/crystal-practice.ts';
import { followBinding } from '../../../src/app/wilderness/universes-practice.ts';
import { oneMissingSound } from '../../../src/app/wilderness/harbor-practice.ts';
import type { PracticePage } from '../../../src/app/wilderness/practice.ts';

interface PaperCase {
  id: string;
  model: string;
  sources: unknown[];
  expected: { outcome: string };
}

it('T152 · all 24 stations match T028 and cite independent positive and negative model cases', () => {
  const rows = Object.values(book.rooms);
  expect(Object.keys(book.rooms)).toEqual(roster.rooms.map(r => r.id.slice(8)));
  for (const key of ['roomId', 'ruleId', 'id', 'title', 'propId', 'prompt'] as const) {
    expect(new Set(rows.map(r => r[key])).size).toBe(24);
  }
  const cases = new Map<string, PaperCase>();
  for (let n = 8; n <= 25; n++) {
    const path = 'tests/fixtures/spec007/T' + String(n).padStart(3,'0') + '/cases.json';
    const deck: { cases: PaperCase[] } = JSON.parse(readFileSync(path, 'utf8'));
    for (const sample of deck.cases) cases.set(sample.id, sample);
  }
  for (const [i, row] of rows.entries()) {
    const { id, ruleId, practice, props } = roster.rooms[i]!;
    expect(row).toMatchObject({ ...practice, roomId:id, ruleId, prop:props.find(p => p.id === practice.propId)!.name });
    expect(row.entry).toMatch(/^(Look at|Use) .+/);
    expect(new Set(row.cases).size).toBe(row.cases.length);
    const outcomes = row.cases.map(key => {
      const sample = cases.get(key);
      expect('spec007:' + sample?.model).toBe(ruleId);
      expect(sample!.sources.length).toBeGreaterThan(0);
      return sample!.expected.outcome;
    });
    expect(outcomes).toEqual(expect.arrayContaining(['accepted','rejected']));
  }
});

function after(initial: PracticePage | null, ...choices: string[]) {
  let page = initial;
  for (const name of choices) page = page?.actions?.[name] ?? null;
  if (!page) throw Error('Missing practice or choice ' + choices.join(' → '));
  return { ...page, copy:[page.heading,...page.strip ?? [],...page.lines].join(' ') };
}

it.each([
  ['W21',unfinishedSleeve,3], ['W22',rightCleat,5], ['W23',followBinding,4], ['W24',oneMissingSound,3],
] as const)('%s offers a fresh finite practice containing only text and choices', (_id, start, count) => {
  function countPaths(page: PracticePage, depth = 0): number {
    expect(depth).toBeLessThan(4);
    expect(Object.keys(page).every(k => ['heading','strip','lines','actions'].includes(k))).toBe(true);
    expect(page.lines.length).toBeGreaterThan(0);
    for (const s of [page.heading,...page.strip ?? [],...page.lines,...Object.keys(page.actions ?? {})]) {
      expect(s.trim()).not.toMatch(/^$|undefined|\bnull\b|\[object/);
    }
    return page.actions ? Object.values(page.actions).reduce((n,child) => n + countPaths(child,depth+1),0) : 1;
  }
  const first = start()!;
  expect(countPaths(first)).toBe(count);
  expect(start()).not.toBe(first);
  expect(start()).toStrictEqual(first);
});

it('W21 compares the two T023 calls, the last millisecond and the duplicate announcement', () => {
  const start = unfinishedSleeve();
  const records = lanterns.evidence.frames;
  const ordinary = records['ns.lookup'], test = records['ns.dad'];
  expect(ordinary.icmpv6.options).toHaveLength(1);
  expect(test.icmpv6.options).toHaveLength(0);
  expect(start?.strip).toEqual([
    'Ordinary lookup · ' + ordinary.ipv6.src + ' → ' + ordinary.ipv6.dst + ' · source link address included',
    'Duplicate check · ' + test.ipv6.src + ' → ' + test.ipv6.dst + ' · no source link address option',
  ]);
  const finding = (name: string) => lanterns.cases.find(c => c.id === 'NW21.dad.' + name)!.expected.events.at(-1);
  const wait = 'Wait through 1200 ms';
  expect(finding('early')).toMatchObject({ atMs:1199, state:'tentative', usable:false, accepted:false });
  expect(after(start,'Wear it at 1199 ms').copy).toContain('tentative until 1200 ms');
  expect(finding('clear')).toMatchObject({ atMs:1200, state:'preferred', usable:true });
  expect(after(start,wait).copy).toContain('address becomes preferred');
  for (const [name,choice] of [['duplicate','Leave it unassigned'],['claimed','Wear the duplicate']] as const) {
    expect(finding(name)).toMatchObject({ atMs:210, state:'duplicate', usable:false, accepted:name === 'duplicate' });
    const finish = after(start,wait,choice);
    expect(finish.copy).toContain('210 ms another host advertises the full address ' + test.icmpv6.target);
    expect(finish.copy).toContain('all nodes (' + records['na.duplicate'].ipv6.dst + ')');
    expect(finish.copy).toContain('leave that address unassigned');
  }
});

const sample = (id: string) => bridges.cases.find(c => c.id === id)!;
it('W22 keeps both valid spellings and diagnoses the refused default and wrong specific independently', () => {
  const start = rightCleat();
  const missing = sample('NW22.static.missing').expected.events.at(-1)!;
  if (!('candidates' in missing)) throw Error('Missing exit diagram');
  expect(after(start,'Omit the exit').copy).toContain(missing.candidates.join(' and '));
  for (const name of ['zones','long']) {
    const { action, expected } = sample('NW22.static.' + name);
    if (!('routes' in action)) throw Error('Missing static routes');
    const one = 'Gi0/1 · ' + action.routes[0]!.via;
    expect(after(start,one).copy).toContain('same 128 bits');
    const final = after(start,one,'Gi0/2 · fe80::2');
    expect(final.strip).toEqual(expected.events.slice(2).map(row => {
      if (!('match' in row && 'destination' in row && 'peer' in row)) throw Error('Missing lookup');
      return [row.destination,row.match.prefix,row.match.interface,row.peer].join(' → ');
    }));
    expect(after(start,one,'Gi0/1 · fe80::2').strip).toEqual(['2001:db8:22:f::7 → 2001:db8:22:f::/64','Gi0/1 → Spire']);
  }
});

it('W23 reads T024’s two translated clients and the native request and reply in opposite directions', () => {
  const start = followBinding(), select = 'b23 · port 40023';
  const { bib, sessions, delivered } = sample('NW23.bridge.permuted').expected.residual as {
    bib: { id:string; outside:(string|number)[]; inside:(string|number)[] }[];
    sessions: { id:string; dst4:(string|number)[] }[]; delivered: { dst:(string|number)[] };
  };
  expect(start?.strip).toEqual(bib.map(b => b.id + ' · ' + b.outside.join(' port ') + ' ↔ ' + b.inside.join(' port ')));
  expect(after(start).copy).toContain(sessions[1]!.dst4.join(' port ') + ' → ' + bib[1]!.outside.join(' port '));
  expect(after(start,'b17 · port 40017').copy).toContain('belongs to ' + bib[0]!.inside.join(' port '));
  expect(after(start,select).copy).toContain('returns it to ' + delivered.dst.join(' port '));
  expect(after(start,select).copy).toContain('match session ' + sessions[1]!.id);
  const direct = sample('NW23.native.direct').expected.events;
  expect(direct).toMatchObject([{type:'dns.answer',aaaa:[]},{type:'native.request'},{type:'native.reply'}]);
  for (const choice of ['Require NAT64','Try native IPv6','Take native IPv4']) {
    const trip = after(start,select,choice);
    expect(trip.strip).toEqual(direct.slice(1).map((e,i) => {
      if (!('src' in e && 'dst' in e)) throw Error('Missing native packet');
      return (i ? 'Reply' : 'Request') + ' · ' + e.src + ' → ' + e.dst;
    }));
  }
});

const trace = (id:string) => traces.cases.find(c => c.id === 'NW24.' + id)!;
it('W24 distinguishes timeout from loss using only M’s trace and the separate denial log', () => {
  const start = oneMissingSound(), cautious = 'Insufficient evidence';
  for (const [i,name] of ['filtered','rate','confirmed'].entries()) {
    const { expected } = trace('silent.' + name);
    const page = after(start,...Array<string>(i).fill(cautious));
    if (!('sourceTrace' in expected.residual)) throw Error('Missing source trace');
    const { sourceTrace } = expected.residual;
    expect(page.strip).toHaveLength(3);
    for (const [index,row] of sourceTrace.entries()) {
      expect(page.strip?.[index]).toContain(row.limit + ' · ' + row.response);
      if ('waitMs' in row) expect(page.strip?.[index]).toContain('waited ' + row.waitMs + ' ms');
    }
    expect(page.copy).not.toMatch(/quiet-ridge|closed-pass|denials/);
  }
  expect(after(start,'Hop two is down').copy).toContain('Port Unreachable');
  expect(after(start,cautious,'A rule denied the probe').copy).toContain('Echo Reply');
  const log = trace('silent.confirmed').expected.events.find(e => e.type === 'rule.record');
  expect(log).toMatchObject({ observer:'L', rule:'closed-pass', denies:2, probes:[2,3] });
  expect(after(start,cautious,cautious,'Read the filter log').strip).toEqual(['L · closed-pass','2 denials · probes 2 and 3']);
});

it('withholds learner feedback on malformed and mismatched copies in every room', () => {
  expect(unfinishedSleeve('ff02::1')).toBeNull();
  expect(unfinishedSleeve('2001:db8:21::100:10')).toBeNull();
  expect(rightCleat(sample('NW22.static.v4').initial)).toBeNull();
  expect(rightCleat(sample('NW22.static.card').initial)).toBeNull();
  expect(followBinding(sample('NW23.bridge.collision').initial)).toBeNull();
  expect(followBinding(sample('NW23.bridge.both').initial)).toBeNull();
  expect(oneMissingSound(trace('invalid.observer').initial)).toBeNull();
  expect(oneMissingSound(trace('silent.confirmed').initial)).toBeNull();
});

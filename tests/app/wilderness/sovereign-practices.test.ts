// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import roster from '../../../content/spec007/production.json' with { type: 'json' };
import book from '../../../content/spec007/practices.json' with { type: 'json' };
import bgp from '../../fixtures/spec007/T018/cases.json' with { type: 'json' };
import policy from '../../fixtures/spec007/T019/cases.json' with { type: 'json' };
import multicast from '../../fixtures/spec007/T020/cases.json' with { type: 'json' };
import { openingCeremony } from '../../../src/app/wilderness/bazaar-practice.ts';
import { parliamentDebate } from '../../../src/app/wilderness/parliament-practice.ts';
import { passportOffice } from '../../../src/app/wilderness/ministry-practice.ts';
import { backwardBaton } from '../../../src/app/wilderness/concert-practice.ts';
import type { PracticePage } from '../../../src/app/wilderness/practice.ts';

function read(page: PracticePage | null, ...moves: string[]) {
  for (const move of moves) {
    const next = page?.actions?.[move];
    expect(next, move).toBeDefined();
    page = next!;
  }
  return [page!.heading, ...(page!.strip ?? []), ...page!.lines].join(' ');
}

describe('T152 · Sovereign Realms', () => {
  const rooms = ['W13','W14','W15','W16'] as const;
  const decks = [bgp, bgp, policy, multicast];
  const factories = [openingCeremony, parliamentDebate, passportOffice, backwardBaton];
  it.each(rooms)('%s preserves the roster, with sourced positive and negative cases', room => {
    const i = rooms.indexOf(room);
    const { id, ruleId, practice, props } = roster.rooms[12 + i]!;
    const item = book.rooms[room];
    expect(item).toMatchObject({ ...practice, roomId:id, ruleId,
      prop:props.find(p => p.id === practice.propId)!.name });
    expect(new Set(item.cases).size).toBe(item.cases.length);
    const outcomes = item.cases.map(key => {
      const row = decks[i]!.cases.find(c => c.id === key);
      expect('spec007:' + row?.model).toBe(ruleId);
      expect(row!.sources.length).toBeGreaterThan(0);
      return row!.expected.outcome;
    });
    expect(outcomes).toEqual(expect.arrayContaining(['accepted','rejected']));
  });

  it.each(rooms)('%s returns a finite, repeatable, text-only exercise without state or submissions', room => {
    const open = factories[rooms.indexOf(room)]!;
    const first = open()!;
    function inspect(page: PracticePage, depth = 0) {
      expect(depth).toBeLessThan(5);
      expect(Object.keys(page).every(k => ['heading','strip','lines','actions'].includes(k))).toBe(true);
      expect(page.lines.length).toBeGreaterThan(0);
      for (const text of [page.heading, ...page.lines, ...(page.strip ?? []), ...Object.keys(page.actions ?? {})])
        expect(text.trim()).not.toMatch(/^$|undefined|\bnull\b|\[object/);
      for (const child of Object.values(page.actions ?? {})) inspect(child, depth + 1);
    }
    inspect(first);
    expect(open()).toStrictEqual(first);
    expect(open()).not.toBe(first);
  });

  it('locates B’s rejection of A before the queued KEEPALIVE and separates a later transport loss', () => {
    const ceremony = openingCeremony(), failed = 'A’s OPEN';
    const refusal = bgp.cases.find(c => c.id === 'NW13.session.bad-peer')!.expected.events
      .find(e => e.type === 'NOTIFICATION.sent')!;
    if (!('receivedAs' in refusal && 'expectedAs' in refusal && 'code' in refusal && 'subcode' in refusal))
      throw Error('Missing Bad Peer AS notification');
    const retry = bgp.cases.find(c => c.id === 'NW13.session.retry')!.expected.events.filter(e => 'atS' in e);
    const first = read(ceremony);
    expect(first).toContain('AS ' + refusal.receivedAs);
    expect(first).toContain('AS ' + refusal.expectedAs);
    for (const choice of ['B’s OPEN', 'A’s KEEPALIVE', failed]) {
      const text = read(ceremony, choice);
      expect(text).toContain('NOTIFICATION ' + refusal.code + '/' + refusal.subcode);
      expect(text).toContain('Bad Peer AS');
      expect(text).toContain('Idle');
    }
    expect(read(ceremony, 'B’s OPEN')).toContain('A accepted B’s OPEN');
    expect(read(ceremony, 'A’s KEEPALIVE')).toContain('discarded');
    for (const choice of ['Bad Peer AS','Lost connection']) {
      const result = read(ceremony, failed, choice);
      expect(result).toContain('No OPEN arrived');
      expect(result).toContain(retry.find(e => e.type === 'transport.failed')!.atS + ' s · Active');
      expect(result).toContain(retry.filter(e => e.type === 'attempt.started')[1]!.atS + ' s · Connect');
      expect(result).toContain(retry.find(e => e.type === 'KEEPALIVE.received')!.atS + ' s · Established');
    }
    expect(openingCeremony(bgp.cases.find(c => c.id === 'NW13.session.incomplete')!.initial)).toBeNull();
  });

  it('stops at the first decisive comparison and distinguishes a skipped MED from a tie', () => {
    const debate = parliamentDebate(), coin = 'P by Weight', treaty = 'Q by LOCAL_PREF';
    for (const [example, moves, label] of [
      ['NW14.step.weight', [], 'Weight'],
      ['NW14.treaty.prefer', [coin], 'LOCAL_PREF'],
      ['NW14.step.skip-med', [coin,treaty], 'MED'],
    ] as const) {
      const c = bgp.cases.find(c => c.id === example)!;
      for (const p of c.initial.paths!) {
        const value = label === 'Weight' ? p.weight : label === 'LOCAL_PREF' ? p.localPref : p.med;
        expect(read(debate, ...moves)).toContain(p.id + ' · ' + label + ' ' + value);
      }
    }
    expect(read(debate, treaty)).toContain('Weight comes first');
    expect(read(debate, coin, 'P by AS_PATH')).toContain('The treaty still applies');
    for (const choice of ['U by MED','V by eBGP']) {
      const result = read(debate, coin, treaty, choice);
      expect(result).toContain('Skip MED');
      expect(result).toContain('64500');
      expect(result).toContain('64497');
      expect(result).toContain('eBGP');
    }
    expect(read(debate, coin, treaty, 'V by eBGP')).toContain('V takes the floor');
  });

  it.each(['Link-State','DUAL',null] as const)('tests both legal ACL moves and both replies under %s', accord => {
    const office = passportOffice(accord);
    const denied = read(office, 'Renumber only');
    expect(denied).toContain('100 · deny');
    expect(denied).toContain('No replies');
    expect(denied).not.toContain('203.0.113.');
    const profile = accord === 'DUAL' ? 'dual' : 'link';
    const sample = policy.cases.find(c => c.id === 'NW15.library.' + profile + '-rose')!.expected.residual;
    for (const [move,id] of [['Move permit to 90','move-permit'],['Move deny to 120','move-deny']] as const) {
      const last = policy.cases.find(c => c.id === 'NW15.scroll.' + id)!.expected.events
        .filter(e => e.type === 'acl.checked').at(-1)!;
      if (!('seq' in last && 'verdict' in last)) throw Error('Missing first match');
      const sent = read(office, move);
      expect(sent).toContain(last.seq + ' · ' + last.verdict);
      for (const row of sample.live!) expect(sent).toContain(row.vrf + ' · ' + row.insideGlobal.join(':'));
      expect(read(office, move, 'BLUE then RED')).toContain('Check the global addresses');
      expect(read(office, move, 'Local address only')).toContain('both borrowers');
      for (const choice of ['BLUE then RED','Local address only','RED then BLUE']) {
        const text = read(office, move, choice);
        for (const row of sample.delivered!) {
          expect(text).toContain(row.vrf + ' via ' + row.link);
          expect(text).toContain(row.dst.join(':'));
          expect(text).toContain(row.src.join(':'));
        }
        expect(text).toContain('implicit deny');
      }
    }
    expect(office).toStrictEqual(passportOffice());
  });

  it('follows the RP and source in sequence, with east and late west both dropped', () => {
    const song = backwardBaton(), shared = 'Point west', source = 'Point north';
    const sample = multicast.cases.find(c => c.id === 'NW16.concert.whole')!;
    expect(read(song, source)).toContain('Rupert is west');
    expect(read(song, shared, shared)).toContain('The root changed');
    expect(read(song, shared, source, 'Forward the late copy')).toContain('West is stale');
    const score = read(song, shared, source, 'Drop the late copy');
    for (const e of sample.expected.events) {
      if (e.type === 'tree.selected') {
        if (!('reversePath' in e) || !e.reversePath) throw Error('Missing reverse path');
        expect(score).toContain(e.reversePath.join(' → '));
      }
      if (e.type.startsWith('rpf.')) {
        if (!('arrival' in e)) throw Error('Missing incoming interface');
        expect(score).toContain(e.ms + ' ms · ' + e.arrival + ' · ' + (e.type === 'rpf.accepted' ? 'forward' : 'drop'));
      }
    }
    expect(score).toContain('14 ms · west · drop');
    expect(backwardBaton({ ...sample.initial, schedule:sample.initial.schedule!.slice(0,-1) })).toBeNull();
  });
});

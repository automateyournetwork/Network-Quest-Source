// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import practices from '../../content/spec002/minigames/practices.json';
import { comparePractice, practiceTray, type Practice, type PracticeTurn } from '../../src/state/city-practices';
import mac from '../fixtures/spec002/mac-learning.json';
import vlan from '../fixtures/spec002/vlan-trunks.json';
import tree from '../fixtures/spec002/tree-stable.json';
import events from '../fixtures/spec002/tree-events.json';

function open(kind: Practice) {
  const tray = practiceTray(kind);
  if (!tray.ok) throw Error(tray.message);
  return tray.turns;
}

function check(turn: PracticeTurn, correct: string[], wrong: string[]) {
  const copy = structuredClone(turn);
  const result = comparePractice(turn,wrong);
  expect(result.matches).toBe(false);
  expect(result.evidence.length).toBeGreaterThan(40);
  expect(comparePractice(turn,[]).matches).toBe(false);
  expect(comparePractice(turn,[...correct,'extra']).matches).toBe(false);
  expect(comparePractice(turn,correct)).toEqual({matches:true,evidence:result.evidence});
  expect(turn).toEqual(copy);
}

describe('IC-A04 · untimed paper copies', () => {
  it('sorts by the actual field and six octets, including the same suffix and the all-ones boundary', () => {
    const turns = open('sort');
    const deck = ['local-same-last-octet','canonical','multicast','broadcast'];
    expect(turns).toHaveLength(deck.length);
    for (const [i,turn] of turns.entries()) {
      if (turn.kind !== 'sort') throw Error('Missing stamp.');
      const sample = mac.macCases.find(c => c.id === deck[i])!;
      expect([turn.field,turn.mac]).toEqual([sample.field,sample.canonical]);
      expect(turn.bits).toBe(['00000010','00000000','00000001','11111111'][i]);
      const label = sample.addressClass === 'individual' ? (sample.ulBit ? 'Local individual' : 'Universal individual')
        : sample.addressClass === 'broadcast' ? 'Broadcast' : 'Multicast';
      check(turn,[label],[i < 2 ? 'Broadcast' : 'Universal individual']);
      expect(turn.evidence).toContain(turn.bits);
    }
  });
  it('keeps the two equivalent notation examples equivalent', () => {
    for (const id of ['hyphen-upper','dotted-mixed']) {
      const alternate = structuredClone(practices);
      alternate.sort.cases[1]!.mac = mac.macCases.find(c => c.id === id)!.input;
      expect(practiceTray('sort',alternate)).toEqual(practiceTray('sort'));
    }
  });
  it('predicts each physical tap, including a withheld span, east rejection, working control and native 99', () => {
    const turns = open('loom');
    const deck = ['allowed-20','omitted-at-receiver','omitted-20','still-allowed-10','native-99'];
    expect(turns).toHaveLength(deck.length);
    const label = (wire?: string) => wire?.replace('tag','') ?? 'none';
    for (const [i,turn] of turns.entries()) {
      if (turn.kind !== 'loom') throw Error('Missing loom.');
      const sample = vlan.cases.find(c => c.id === deck[i])!;
      expect(sample.send?.port).toBe('west-' + turn.jack);
      expect(sample.hops![0]!.admitVid).toBe(turn.district);
      const expected = [sample.send!.wire,label(sample.hops![1]?.wire),
        label(Object.values<string>(sample.hops![1]?.tx ?? {})[0])];
      expect(turn.west.native).toBe(99);
      expect(turn.east.native).toBe(99);
      expect(turn.west.allowed.includes(20)).toBe(i < 2 || i === 4);
      expect(turn.east.allowed.includes(20)).toBe(i === 0 || i === 4);
      for (let j=0;j<3;j++) {
        const wrong = expected.slice();
        wrong[j] = expected[j] === 'none' ? 'plain' : 'none';
        check(turn,expected,wrong);
      }
    }
  });
  it('orders the two stable reports on total cost and the crossed reports on the sending port', () => {
    const [intact,crossed] = open('choir');
    if (intact?.kind !== 'choir' || crossed?.kind !== 'choir') throw Error('Missing leaves.');
    const stable = tree.settledTree;
    for (const leaf of intact.reports) {
      const sample = stable.reports.find(r => r.to === leaf.id)!;
      expect(leaf).toMatchObject({...sample,to:'spec002:' + leaf.id, local:stable.ends[leaf.id].portId});
    }
    const first = stable.bridges.C.rootPort;
    expect(first).toBe('C1');
    check(intact,[first+' before C2'],['C2 before C1']);
    expect(intact.evidence).toContain('4 + 4 = 8');
    const tie = events.crossedPorts;
    for (const leaf of crossed.reports) {
      const {sender,receiver,receiverPortId,...fields} = tie.initial.reportsAtCedar.find(r => r.receiver === leaf.id)!;
      expect(leaf).toMatchObject({...fields,from:sender,id:receiver,local:receiverPortId,costViaReceiver:4});
    }
    check(crossed,[tie.compare.winner+' before C1'],['C1 before C2']);
    expect(crossed.evidence).toContain('A1 (128.1) beats A2 (128.2)');
  });
  it.each(['sort','loom','choir'] as const)('%s rejects invalid trays without grading, then reopens fresh', kind => {
    const bad = structuredClone(practices);
    const original = open(kind);
    bad.sort.cases[0]!.mac = 'ff:ff:ff:ff:ff:ff';
    bad.loom.cases[0] = 'inspect';
    bad.choir.cases[0] = 'root';
    expect(practiceTray(kind,bad)).toMatchObject({ok:false,message:expect.stringContaining('No answer was recorded')});
    const duplicate = structuredClone(practices);
    duplicate[kind].cases.copyWithin(0,1,2);
    expect(practiceTray(kind,duplicate).ok).toBe(false);
    expect(open(kind)).toEqual(original);
  });
});

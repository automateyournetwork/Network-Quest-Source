// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { advanceCounter, beginCounter, comparePostern, preparePostern, type Counter, type EnvelopePrediction }
  from '../../../src/app/wilderness/postern-trial.ts';
import { posternScene } from '../../../src/app/wilderness/postern-scene.ts';
import { replayStep } from '../../../src/domain/network/transcript.ts';
import deck from '../../fixtures/spec007/T008/cases.json' with { type: 'json' };

const card = (name: string) => deck.cases.find(row => row.id === 'NW01.' + name)!;
const prediction = (name: string): EnvelopePrediction =>
  card(name).action.steps!.find(step => step.type === 'prepare-envelope')!.prediction!;
const bytes = (hex: string) => [...Buffer.from(hex.replaceAll(' ', ''), 'hex')];
function handOver(name: string) {
  const role = card(name).action.steps![0]!;
  if (!('sender' in role && role.sender && 'gateway' in role && role.gateway)) throw Error(name);
  return { type: 'hand-over', sender: role.sender, gateway: role.gateway } as const;
}
const hand = handOver('direct');
const good = { type: 'dispatch', prediction: prediction('direct') } as const;
const resolve = { type: 'resolve', nextHop: card('direct').initial.peer!.ip } as const;

function trial(attempt = 1, scene = posternScene) {
  const result = preparePostern(attempt, scene);
  if (result.outcome !== 'prepared') throw Error(result.reason);
  return result;
}
function open(t = trial()) {
  return advanceCounter(advanceCounter(beginCounter(t), { type: 'look' }), hand);
}
function resolveNeighbor(state = open()) {
  return advanceCounter(advanceCounter(state, { type: 'ask-remote' }), resolve);
}
function finish(state: Counter, name: string) {
  return advanceCounter(state, { type: 'dispatch', prediction: prediction(name) });
}

describe('W01 · guest at the Outer Postern', () => {
  it('preserves the frozen T008 letter, both envelopes and separate ARP exchange', () => {
    const before = structuredClone(posternScene);
    const t = trial(), { frames } = deck.evidence;
    expect(posternScene).toEqual(before);
    expect(t.firstFrame.bytes).toEqual(bytes(frames.arrival));
    expect(t.letter.bytes).toHaveLength(30);
    expect(t.letter.payload.slice(-2)).toEqual([0x4e, 0x51]);
    expect(t.letter.header).toMatchObject({ ttl: 64, checksum: '8e74' });
    expect(t.forwarded.header).toMatchObject({ ttl: 63, checksum: '8f74' });
    expect(t.forwarded.payload).toEqual(t.letter.payload);
    expect(t.record.steps.filter(s => s.wire?.protocol === 'arp').map(s => s.wire!.bytes))
      .toEqual([bytes(frames.farRequest), bytes(frames.farReply)]);
    expect(t.lastFrame.bytes).toEqual(bytes(frames.departure));
    expect(t.record.steps[t.sent]!.after.status).toBe('sent');
    expect(Object.isFrozen(t.record.steps)).toBe(true);
  });

  it('holds every send at the refusal until the player asks about the far host', () => {
    const pending = beginCounter(trial());
    expect(advanceCounter(pending, hand)).toBe(pending);
    const opened = open(pending.trial);
    expect(opened).toMatchObject({ phase: 'opened', maxIndex: 12 });
    expect(opened.trial.record.steps[opened.maxIndex!]!.slotAfter).toBe('seal.refused');
    expect(advanceCounter(opened, resolve)).toBe(opened);
    expect(advanceCounter(opened, good)).toBe(opened);
    const refused = advanceCounter(opened, { type: 'ask-remote' });
    expect(refused).toMatchObject({ phase: 'refused', maxIndex: 12 });
    expect(advanceCounter(refused, good)).toBe(refused);
    const resolved = advanceCounter(refused, resolve);
    expect(resolved).toMatchObject({ phase: 'resolved', maxIndex: 16 });
    expect(resolved.trial.record.steps[resolved.maxIndex!]!.event.type).toBe('arp.learned');
    const proven = advanceCounter(resolved, good);
    expect(proven).toMatchObject({ phase: 'proven', maxIndex: 18, errors: [] });
    expect(advanceCounter(proven, good)).toBe(proven);
    for (let i = proven.maxIndex!; i >= 0; i--) expect(replayStep(proven.trial.record, i)?.attempt).toBe(1);
    expect(proven.phase).toBe('proven');
  });

  it.each(['wrong-sender', 'wrong-gateway'])('identifies a Blank Atlas %s before Gary receives a frame', name => {
    const inspected = advanceCounter(beginCounter(trial()), { type: 'look' });
    const result = advanceCounter(inspected, handOver(name));
    expect(result).toMatchObject({ phase: 'failed', maxIndex: null, errors: [name.slice(6)] });
  });

  it.each(['198.51.100.7', '203.0.113.1'])('keeps %s off the outgoing wire and starts a fresh retest', nextHop => {
    const refused = advanceCounter(open(), { type: 'ask-remote' });
    const stopped = advanceCounter(refused, { type: 'resolve', nextHop });
    expect(stopped).toMatchObject({ phase: 'failed', maxIndex: 12, errors: ['nextHop'] });
    const history = stopped.trial.record.steps.slice(0, stopped.maxIndex! + 1);
    expect(history.flatMap(s => s.event.type.startsWith('arp.') ? [s.event] : [])).toEqual([]);
    expect(advanceCounter(stopped, resolve)).toBe(stopped);
    expect(advanceCounter(stopped, good)).toBe(stopped);
    const fresh = trial(2);
    expect(fresh.record.id).not.toEqual(stopped.trial.record.id);
    expect(fresh.record.steps[fresh.slot]!.after.tables!.cache).toEqual([]);
    expect(fresh.record.steps.every(s => s.attempt === 2)).toBe(true);
    expect(finish(resolveNeighbor(open(fresh)), 'retry')).toMatchObject({ phase: 'proven', maxIndex: 18 });
    expect(stopped.phase).toBe('failed');
  });

  it.each([
    ['wrong-arrival', 'arrivingDestinationMac'], ['remote-mac', 'departingDestinationMac'],
    ['old-source', 'departingSourceMac'], ['source-nat', 'sourceIp'],
    ['next-hop-ip', 'destinationIp'], ['ttl-kept', 'ttl'],
  ] as const)('shows Gary’s actual result without credit for %s', (name, field) => {
    const prepared = resolveNeighbor();
    const failed = finish(prepared, name);
    expect(failed).toMatchObject({ phase: 'failed', errors: [field], maxIndex: 18 });
    expect(prepared.phase).toBe('resolved');
    expect(advanceCounter(failed, good)).toBe(failed);
  });

  it('compares six octets for each MAC and accepts a warm link without inventing another request', () => {
    const scene = structuredClone(posternScene);
    const warm = card('warm').initial;
    scene.atMs = warm.atMs;
    scene.snapshots[0]!.forwarding!.cache = structuredClone(warm.arp!);
    const t = trial(1, scene);
    expect(t.binding.type).toBe('arp.hit');
    expect(t.record.steps.some(s => s.wire?.protocol === 'arp')).toBe(false);
    expect(t.lastFrame.bytes).toEqual(bytes(deck.evidence.frames.departure));
    expect(finish(resolveNeighbor(open(t)), 'courier').phase).toBe('proven');
    const answer = { ...good.prediction, arrivingDestinationMac: '0200.0000.1001', departingDestinationMac: '02-00-00-00-30-02' };
    const copy = structuredClone(answer);
    expect(comparePostern(t, answer)).toEqual([]);
    expect(answer).toEqual(copy);
    expect(comparePostern(t, { ...answer, departingSourceMac: '02:00' })).toEqual(['departingSourceMac']);
  });

  it.each(['length-conflict', 'historical-40', 'route-absent', 'rewrite-absent'])('withholds %s before play', name => {
    const { initial, expected } = card(name);
    const scene = structuredClone(posternScene), snapshot = scene.snapshots[0]!;
    if (!initial.route) snapshot.forwarding!.candidates.pop();
    if (!initial.peer) delete snapshot.interfaces[1]!.peerMac;
    const frame = Uint8Array.from(bytes(deck.evidence.frames[initial.frameRef as keyof typeof deck.evidence.frames]));
    const before = structuredClone(scene);
    expect(preparePostern(1, scene, frame, initial.declaredIpBytes)).toEqual({
      outcome: 'authoring-error', reason: expected.reason, recoverable: true,
    });
    expect(scene).toEqual(before);
  });

  it('rejects a different scope, source, peer, observer or attempt before it can affect a learner', () => {
    for (const edit of [
      (scene: typeof posternScene) => { scene.scope = 'station'; },
      (scene: typeof posternScene) => { scene.snapshots[0]!.forwarding!.packets[0]!.source = '192.0.2.35'; },
      (scene: typeof posternScene) => { scene.snapshots[0]!.interfaces[1]!.peerMac = '02:00:00:00:30:04'; },
      (scene: typeof posternScene) => { scene.snapshots[0]!.node = 'Other'; },
    ]) {
      const scene = structuredClone(posternScene);
      edit(scene);
      expect(preparePostern(1, scene).outcome).toBe('authoring-error');
    }
    expect(preparePostern(0).outcome).toBe('authoring-error');
  });
});

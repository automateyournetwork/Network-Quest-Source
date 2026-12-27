// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lanternJoined, lanternVisit } from '../../../src/app/wilderness/lantern-visit.ts';
import { lanternTeaching, runLanternTrial } from '../../../src/domain/network/ndp.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { wildernessAtlasView } from '../../../src/ui/wilderness/atlas.ts';
import { throughPortal } from './gates-campaign.ts';
import { kingdomsHost, toKingdoms } from './kingdoms-campaign.ts';
import { toPass } from './pass-campaign.ts';
import { passageHost } from './passage-campaign.ts';
import { game, segment } from './road-campaign.ts';

const room = 'spec007:W21', objective = 'spec007:O21';
const characterId = 'spec007:CHAR-nadia-the-narwhal', page = 'spec007:COMPENDIUM-nadia-the-narwhal';
const prediction = { seal: 'IPv4-ARP-broadcast', nadia: 'IPv6-NS', group: 'ff02:0:0:0:0:1:ffcd:1234',
  mac: '33:33:FF:CD:12:34', reply: 'unicast-NA', address: 'autonomous-prefix-after-DAD', dhcpv6: 'other', defaultSource: 'RA' };
const ask = { type: 'teach-seal', trial: 'solicited', prediction } as const;
const initial = { ...lanternTeaching('solicited'), otherOwner: '2001:db8:21::ffcd:1234' };
const fields = { group: 'ff02::1:ffcd:1234', mac: '33:33:ff:cd:12:34', reply: 'unicast-NA',
  dad: 'clear', slaac: '2001:db8:21::10', dhcpv6: 'other', defaultRouter: 'fe80::1' };
const rows = (s: WildernessSnapshot) => segment(s).journal.evidence.filter(e => e.subjectId === objective);

function arrive(source?: Parameters<typeof kingdomsHost>[0]) {
  const h = kingdomsHost(source);
  h.move('W21');
  return h;
}

describe('T137 · The Retirement of the ARP Seal', () => {
  it('keeps the Dominion gate, both local roads and free exploration independent of O19, O20 and O21', () => {
    const locked = passageHost();
    expect(() => locked.move('W19')).toThrow(/O17/);
    expect(lanternVisit(locked)).toBeNull();
    const h = arrive(), before = h.current();
    const roads = () => wildernessAtlasView(h.current())!.rooms.find(r => r.roomId === room)!.exits.map(e => [e.roomId, e.gate.open]);
    const exits = [['spec007:W20', true], ['spec007:W22', true]];
    expect(roads()).toEqual(exits);
    expect(lanternJoined(h)).toBe(false);
    const v = lanternVisit(h)!;
    const result = v.predict(initial, ask)!;
    expect(result.events).toContainEqual(expect.objectContaining({ type: 'ns.ignored', observer: 'D', responded: false }));
    expect(result.events.at(-1)).toMatchObject({ type: 'friends.joined', companion: 'Nadia', ability: 'Compare Neighbours' });
    expect(v.finish(structuredClone(result))).toBe(false);
    expect(v.finish(runLanternTrial(initial, ask))).toBe(false);
    expect(v.predict(initial, ask)).toBeNull();
    expect(h.current()).toBe(before);
    expect(v.finish(result)).toBe(true);
    const after = h.current();
    expect(v.finish(result)).toBe(false);
    expect(lanternJoined(h)).toBe(true);
    expect(h.state.installs).toBe(4);
    expect(rows(after)).toMatchObject([{ roomId: room, subjectId: objective, layer: 3, family: 'ipv6', route: 'field',
      modelId: 'spec007:NW21', scope: 'core', stepId: 'field-21', fields, attempt: 1, kind: 'proof' }]);
    expect(segment(after).proofs).toEqual({ ...segment(before).proofs, [objective]: rows(after)[0]!.id });
    expect(after.episodes.spec007.collection).toEqual({ ...before.episodes.spec007.collection,
      recruits: [{ characterId, level: 1, abilityIds: [], progressFlags: [] }], compendiumIds: [page] });
    expect(roads()).toEqual(exits);
    v.dispose();
    h.move('W22');
    h.move('W20');
    h.move('W21', 'atlas');
    const back = lanternVisit(h)!;
    expect(back.proof).toEqual(rows(after)[0]);
    expect(back.predict(initial, ask)).toBeNull();
    expect(back.finish(result)).toBe(false);
    expect(rows(h.current())).toEqual(rows(after));
    expect(h.state.installs).toBe(4);
  });
  it.each(Object.keys(prediction))('withholds the comparison for a wrong %s and accepts a fresh periodic trial', key => {
    const h = arrive(), v = lanternVisit(h)!, before = h.current();
    const bad = v.predict(initial, { ...ask, prediction: { ...prediction, [key]: 'incorrect' } })!;
    expect(bad.outcome).toBe('rejected');
    expect(bad.events.at(-1)).toMatchObject({ type: 'teaching.checked', accepted: false });
    expect(v.finish(bad)).toBe(false);
    expect(v.predict(initial, ask)).toBeNull();
    expect(h.current()).toBe(before);
    const result = v.predict({ ...lanternTeaching('periodic'), attempt: 2 }, { ...ask, trial: 'periodic' })!;
    expect(result.outcome).toBe('accepted');
    expect(v.finish(result)).toBe(true);
    expect(rows(h.current())).toMatchObject([{ attempt: 2, fields }]);
  });
  it('rejects optional exercises, inspection and malformed trials without spending the attempt', () => {
    const h = arrive(), v = lanternVisit(h)!, before = h.current();
    expect(v.predict(initial, { type: 'look', recording: 'periodic' })).toBeNull();
    expect(v.predict(initial, { type: 'predict-dad', state: 'duplicate' })).toBeNull();
    expect(v.predict({ ...initial, target: '::' }, ask)).toBeNull();
    expect(v.predict({ ...initial, attempt: 3 }, ask)).toBeNull();
    expect(v.predict({ ...initial, recording: 'solicited' }, ask)).toBeNull();
    expect(h.current()).toBe(before);
    expect(v.predict(initial, ask)?.outcome).toBe('accepted');
  });
  it.each(['access', 'moved', 'pending', 'replaced', 'edited', 'refused', 'disposed'])('fences %s at the verdict', reason => {
    const h = arrive();
    h.state.snapshot = structuredClone(h.current());
    const v = lanternVisit(h)!, result = v.predict(initial, ask)!;
    if (reason === 'access') h.state.allowed = false;
    if (reason === 'moved') h.move('W20');
    if (reason === 'pending') expect(h.access.travel.begin({ kind: 'walk', roomId: 'spec007:W22' }).ok).toBe(true);
    if (reason === 'replaced') h.state.snapshot = structuredClone(h.current());
    if (reason === 'edited') Object.assign(segment(h.current()).journal, { personalNotes: 'changed' });
    if (reason === 'refused') h.state.refuse = true;
    if (reason === 'disposed') v.dispose();
    expect(v.finish(result)).toBe(false);
    expect(rows(h.current())).toEqual([]);
    expect(h.current().episodes.spec007.collection.recruits).toEqual([]);
    expect(h.state.installs).toBe(3);
  });
  it('can resume a cancelled departure and retry a refused installation without duplicating a discovery', () => {
    const h = arrive();
    h.state.snapshot = structuredClone(h.current());
    const before = h.current();
    Object.assign(before.episodes.spec007.collection, { compendiumIds: [page] });
    const v = lanternVisit(h)!;
    expect(v.joined).toBe(false);
    const result = v.predict(initial, ask)!;
    const trip = h.access.travel.begin({ kind: 'walk', roomId: 'spec007:W20' });
    if (!trip.ok) throw Error(trip.reason);
    expect(v.finish(result)).toBe(false);
    expect(trip.finish('cancelled')).toMatchObject({ ok: false, reason: 'cancelled' });
    h.state.refuse = true;
    expect(v.finish(result)).toBe(false);
    expect(h.current()).toBe(before);
    expect(v.proof).toBeNull();
    h.state.refuse = false;
    expect(v.finish(result)).toBe(true);
    expect(v.proof).toBe(rows(h.current())[0]);
    expect(v.finish(result)).toBe(false);
    expect(h.current().episodes.spec007.collection.compendiumIds).toEqual([page]);
    expect(h.current().episodes.spec007.collection.recruits).toHaveLength(1);
    expect(h.state.installs).toBe(4);
  });
  it.each(['return', 'replay'] as const)('keeps Nadia and the comparison on %s but requires new fieldwork', async kind => {
    const h = await toPass(kind === 'return' ? 'Link-State' : 'DUAL');
    for (const id of ['W12', 'W13', 'W15', 'W17']) h.move(id);
    toKingdoms(throughPortal(h)).move('W21');
    const v = lanternVisit(h)!, result = v.predict(initial, ask)!;
    expect(v.finish(result)).toBe(true);
    const s = h.current(), activity = worldLocation(s)!.safeState;
    const replay = previewWildernessReplay(s, activity, kind);
    if (!replay.ok) throw Error(replay.reason);
    expect(replay.retired).toContain(objective);
    const next = replay.decide(s, activity, { kind: 'confirm', operationId: crypto.randomUUID(), segmentId: crypto.randomUUID(),
      ...(kind === 'replay' && { runId: crypto.randomUUID() }) });
    if (!next.ok) throw Error(next.reason);
    const again = kind === 'return' ? game(next.snapshot) : passageHost(next.snapshot);
    if (kind === 'return') again.move('W17', 'atlas');
    expect(() => again.move('W19', 'atlas')).toThrow(kind === 'return' ? /O17/ : /on foot/);
    expect(() => again.move('W19')).toThrow(/O17/);
    toKingdoms(throughPortal(again)).move('W21');
    expect(lanternJoined(again)).toBe(true);
    const fresh = lanternVisit(again)!;
    expect(fresh.proof).toBeNull();
    expect(fresh.finish(result)).toBe(false);
    expect(rows(again.current())).toEqual([]);
    expect(fresh.finish(fresh.predict(initial, ask)!)).toBe(true);
    expect(rows(again.current())[0]!.id).not.toBe(rows(s)[0]!.id);
    expect(again.current().episodes.spec007.collection).toEqual(s.episodes.spec007.collection);
  });
  it('checks earned images and tampering on four origins through the native TS and PHP readers', () => {
    const archive = JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-archive.json', 'utf8'));
    const images: WildernessSnapshot[] = [];
    for (const source of [undefined, 'span', 'courier', archive]) {
      const h = arrive(source), before = h.current(), v = lanternVisit(h)!;
      expect(v.finish(v.predict(initial, ask)!)).toBe(true);
      const earned = h.current();
      expect(earned.episodes.spec001).toEqual(before.episodes.spec001);
      expect(earned.episodes.spec002).toEqual(before.episodes.spec002);
      expect(earned.player).toEqual(before.player);
      expect(earned.outcomeHistory).toEqual(before.outcomeHistory);
      expect(segment(earned).choices).toEqual(segment(before).choices);
      images.push(earned);
    }
    for (const earned of images.slice()) {
      for (const changes of [{ group: 'ff02::1' }, { mac: '33:33:00:00:00:01' }, { reply: 'multicast-NA' },
        { dad: 'duplicate' }, { slaac: '2001:db8:21::11' }, { dhcpv6: 'managed' }, { defaultRouter: 'fe80::2' }, { extra: 1 }]) {
        const copy = structuredClone(earned);
        Object.assign(rows(copy)[0]!.fields, changes);
        images.push(copy);
      }
      for (const patch of [{ family: 'ipv4' }, { scope: 'station' }, { stepId: 'field-20' }, { roomId: 'spec007:W22' },
        { subjectId: 'spec007:O20' }, { staleReason: 'retry' }]) {
        const copy = structuredClone(earned);
        Object.assign(rows(copy)[0]!, patch);
        images.push(copy);
      }
      const orphan = structuredClone(earned), noPage = structuredClone(earned), duplicate = structuredClone(earned);
      Object.assign(segment(orphan).journal, { evidence: segment(orphan).journal.evidence.filter(e => e.subjectId !== objective) });
      Reflect.deleteProperty(segment(orphan).proofs, objective);
      Object.assign(noPage.episodes.spec007.collection, { compendiumIds: [] });
      const { recruits } = duplicate.episodes.spec007.collection;
      Object.assign(duplicate.episodes.spec007.collection, { recruits: [...recruits, ...recruits] });
      images.push(orphan, noPage, duplicate);
    }
    const reader = createWildernessImageReader(), bytes = images.map(s => Buffer.from(JSON.stringify(s)));
    const codes = bytes.map(row => {
      const read = reader.readNative(row);
      return read.status === 'invalid' ? read.code : read.status;
    });
    expect(codes.slice(0, 4)).toEqual(Array(4).fill('ready'));
    expect(codes.slice(4)).not.toContain('ready');
    const out = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d', 'auto_prepend_file=', '-d', 'auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'], { input: bytes.map(row => row.toString('base64')).join('\n') + '\n',
      encoding: 'utf8', env: { LANG: 'C', LC_ALL: 'C' }, timeout: 30_000 });
    expect(out.trim().split('\n').map(line => JSON.parse(line)[0])).toEqual(codes);
  }, 35_000);
});

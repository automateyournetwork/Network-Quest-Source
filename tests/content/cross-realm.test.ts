// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import { expect, it } from 'vitest';
import physicalSources from '../../content/spec001/sources.json';
import cityCatalog from '../../content/spec002/catalog.json';
import baseline from '../../docs/evidence/spec002/T002/baseline.json';
import { createIntroductionRuntime, startIntroduction } from '../../src/app/adventure';
import { episodeNavigationEntries, loadIntroductionContent } from '../../src/app/content';
import { evaluateCopper, type CopperProfile } from '../../src/domain/copper';
import { evaluateOptics, type OpticalProfile } from '../../src/domain/optics';
import { evaluateRadio, type RadioProfile } from '../../src/domain/radio';
import { receiveEthernetFrame } from '../../src/domain/ethernet-integrity';
import type { ActionId, DomainAction, ObjectiveId, RoomId, WorldVersion } from '../../src/domain/types';
import { createNavigation } from '../../src/state/navigation';
import deck from '../fixtures/spec002/cross-realm.json';
import octets from '../fixtures/spec002/ethernet-octets.json';
import operations from '../fixtures/spec002/lacp-wlan.json';

const tickets = { X1: deck.X1, X2: deck.X2, X3: deck.X3 };
const { X1, X2, X3 } = tickets;
type Snapshot = (typeof X1.snapshots | typeof X2.snapshots | typeof X3.snapshots)[number];
const root = new URL('../../', import.meta.url);
const scenarios = Object.values(tickets).flatMap(t => (t.snapshots as Snapshot[]).map(s => ({ ticket: t.id, ...s })));
function lookup<T>(records: Record<string, T>, key: string): T {
  if (!Object.hasOwn(records, key)) throw new Error('Unknown fixture reference ' + key);
  return records[key]!;
}
function snapshot(ticket: string, id: string): Snapshot {
  const result = lookup(tickets, ticket).snapshots.find(s => s.id === id);
  if (!result) throw new Error('Unknown snapshot ' + ticket + '/' + id);
  return result;
}

it('binds the answers to the baseline, DL01/08/09 and the accepted octet and local-delivery decks', () => {
  expect(Object.keys(deck.inputs)).toHaveLength(5);
  for (const [path, digest] of Object.entries(deck.inputs)) {
    expect(createHash('sha256').update(readFileSync(new URL(path, root))).digest('hex'), path).toBe(digest);
  }
  expect(Object.values(tickets).map(t => [t.id, t.rule, t.required])).toEqual([
    ['spec002:X1', 'DL01', true], ['spec002:X2', 'DL08', false], ['spec002:X3', 'DL09', false],
  ]);
  for (const ticket of Object.values(tickets)) {
    expect(new Set(ticket.snapshots.map(s => s.id)).size).toBe(ticket.snapshots.length);
    expect(ticket.profile.startsWith(ticket.id + '-')).toBe(true);
  }
  expect([X1.physicalStation.room, X1.cityStation.room, X2.physicalStation.room, X2.cityStation.room,
    X3.pathStation.room, X3.physicalStation.room, X3.cityStation.room]).toEqual([
    'spec002:C01', 'spec002:C02', 'spec001:R06', 'spec002:C10', 'spec001:R07', 'spec001:R08', 'spec002:C08',
  ]);
  expect(new Set(scenarios.map(s => s.physical))).toEqual(new Set(Object.keys(deck.physicalReadings)));
});

it.each(scenarios)('$ticket/$id returns the scoped L1 reading at the supplied revision', s => {
  const reading = lookup(deck.physicalReadings, s.physical);
  const profile = physicalSources.profiles.find(p => p.id === reading.profile);
  expect(profile?.kind).toBe('fictional-teaching-profile');
  const attempt = 'attempt' in s ? s.attempt : deck.observationProtocol.attempt;
  const version = { attemptId: attempt ?? deck.observationProtocol.attempt, configurationRevision: s.revision } as WorldVersion;
  function measure<K extends string>(kind: K): DomainAction<{ kind: K }> {
    return { actionId: s.id as ActionId, expectedVersion: version, input: { kind } };
  }
  function checkReading() {
    if ('lengthM' in reading) {
      return evaluateCopper({ kind: 'copper-path', profile: profile as CopperProfile,
        compatible: reading.compatible, lengths: [{ unit: 'm', value: reading.lengthM }],
        requiredConductors: reading.requiredConductors }, measure('test-path'), version);
    }
    if ('receiveDbm' in reading) {
      const { sensitivity, maximumReceive, requiredMargin, inclusiveBounds } = (profile as OpticalProfile).parameters;
      const result = evaluateOptics({ kind: 'optical-receive-range', sensitivity, maximumReceive, requiredMargin,
        inclusiveBounds, compatible: reading.compatible, receive: { unit: 'dBm', value: reading.receiveDbm } },
      measure('measure-optics'), version);
      const observation = result.observations[0];
      expect(observation?.kind === 'optical-power' ? observation.margin.value : null).toBe(reading.expected.marginDb);
      return result;
    }
    const result = evaluateRadio({ kind: 'radio-link', profile: profile as RadioProfile,
      viablePath: reading.viablePath, settingsCompatible: reading.settingsCompatible,
      signal: { value: reading.signalDbm, unit: 'dBm' }, noise: { value: reading.noiseDbm, unit: 'dBm' } },
    measure('measure-link'), version);
    const observation = result.observations[0];
    expect(observation && 'snr' in observation ? observation.snr.value : null).toBe(reading.expected.snrDb);
    return result;
  }
  const result = checkReading();
  expect(result).toMatchObject({ status: reading.expected.pass ? 'correct' : 'incorrect', reasonCode: reading.expected.reason,
    acceptedEffects: [], observations: [{ version, wholeRouteProven: false }] });
});

it.each(X1.snapshots)('X1/$id distinguishes absent reception, integrity and O01 proof', s => {
  const integrity = s.send.map(id => {
    const capture = octets.cases.find(c => c.id === id)!;
    const bytes = Buffer.from(capture.captureHex.join('').replaceAll(' ', ''), 'hex');
    expect(bytes.length).toBe(64);
    expect(bytes.subarray(42, 44).toString('ascii')).toBe('NQ');
    if (!s.carrier) return 'no-reception';
    const calculated = crc32(bytes.subarray(0, -4));
    const verdict = calculated === bytes.readUInt32LE(60) ? 'accept' : 'drop';
    expect(receiveEthernetFrame(bytes, 'included')).toMatchObject({ outcome: verdict });
    return verdict;
  });
  expect(s.expected.integrity).toEqual(integrity);
  if (!s.carrier) {
    expect(s.expected.ticket).toBe('link-down');
  } else {
    expect(lookup(deck.physicalReadings, s.physical).expected.pass).toBe(true);
    const witnessed = s.send.map((id, i) => [id, integrity[i]]);
    const intact = witnessed.some(([id, verdict]) => id === 'c02-good' && verdict === 'accept');
    const damaged = witnessed.some(([id, verdict]) => id === 'c02-corrupt-pad' && verdict === 'drop');
    expect(s.expected.ticket).toBe(intact && damaged ? 'complete' : intact ? 'damaged-control-missing' : 'intact-receipt-missing');
  }
});

it.each(X2.snapshots)('X2/$id follows F2 across eligible members and checks the ticket against the optical reading', s => {
  const { lacp } = operations;
  const m2 = !s.m2Carrier ? 'no-carrier' : s.m2AccessVid !== lacp.requirements.accessVid ? 'wrong-local-vid' : 'eligible';
  const eligible = m2 === 'eligible' ? ['m1', 'm2'] : ['m1'];
  const up = eligible.length >= (s.minimum ?? 1);
  const carrying = up ? eligible : [];
  const f2 = lacp.frames.find(frame => frame.id === 'F2')!;
  const member = up ? carrying[parseInt(f2.src.slice(-2), 16) % carrying.length]! : null;
  const reading = lookup(deck.physicalReadings, s.physical);
  expect(reading.profile).toBe('spec001:PROFILE-OPTICAL');
  let ticket = 'repaired';
  if (!up) ticket = 'below-minimum';
  else if (reading.expected.reason === 'incompatible-profiles') ticket = 'degraded-incompatible-optics';
  else if (!reading.expected.pass) ticket = member === 'm2' ? 'delivered-reserve-unmet' : 'degraded-optical-reserve';
  else if (m2 !== 'eligible') ticket = 'degraded-member-excluded';
  expect(s.expected).toEqual({ m2, carrying, po7: up ? 'up' : 'down', egressF2: member,
    receipt: up ? 'desk/F2' : null, ticket });
});

it.each(X3.snapshots)('X3/$id distinguishes an archived association from a current air exchange and desk receipt', s => {
  expect(X3.station).toBe(operations.wlan.station);
  expect(X3.bssid).toBe(operations.wlan.beacons.find(b => b.radio === 'west')!.bssid);
  const reading = lookup(deck.physicalReadings, s.physical);
  expect(reading.profile).toBe('spec001:PROFILE-RADIO');
  if (s.registerRevision !== s.revision) {
    expect(X3.snapshots.some(prior => prior.tick < s.tick && prior.revision === s.registerRevision
      && prior.registerRevision === prior.revision && prior.rowPresent)).toBe(true);
  }
  const association = s.registerRevision !== s.revision ? 'historical-only' : s.rowPresent ? 'current-admitted' : 'absent';
  const radioAck = reading.expected.pass && association === 'current-admitted';
  const wireVid = radioAck ? s.policyVid : null;
  const delivered = wireVid === operations.wlan.desk.accessVid;
  let ticket = 'local-delivery';
  if (!reading.expected.pass) ticket = 'radio-delivery-unproved';
  else if (association === 'absent') ticket = 'station-unassociated';
  else if (!delivered) ticket = 'wrong-wlan-mapping';
  expect(s.expected).toEqual({ association, radioAck, wireVid, receipt: delivered ? 'desk/W1' : null, ticket });
});

it('retains the independent failing controls for each layer and O01 requires both frames', () => {
  expect(X1.snapshots.map(s => s.expected.ticket)).toContain('link-down');
  expect(X1.snapshots.map(s => s.expected.ticket)).toContain('intact-receipt-missing');
  expect(X1.snapshots.map(s => s.expected.ticket)).toContain('damaged-control-missing');
  expect(X2.snapshots.map(s => s.expected.ticket).sort()).toEqual(['below-minimum', 'degraded-incompatible-optics',
    'degraded-member-excluded', 'degraded-optical-reserve', 'delivered-reserve-unmet', 'repaired']);
  expect(X3.snapshots.map(s => s.expected.ticket)).toEqual([
    'wrong-wlan-mapping', 'local-delivery', 'radio-delivery-unproved', 'station-unassociated', 'local-delivery',
  ]);
  expect(X1.snapshots.find(s => s.id === 'twins')?.expected.ticket).toBe('complete');
  expect(X1.snapshots.find(s => s.id === 'fiber-retest')?.expected.ticket).toBe('complete');
});

it.each(deck.changes)('$ticket/$before → $after retains both old readings and requires two new observations', change => {
  const before = snapshot(change.ticket, change.before);
  const after = snapshot(change.ticket, change.after);
  expect(change.reason.trim()).not.toBe('');
  expect(after.revision).toBeGreaterThan(before.revision);
  expect(after.tick).toBeGreaterThan(before.tick + 5);
  const versions = { before, after };
  const pairs = deck.retestExpectations.pairs;
  expect(new Set(pairs.map(p => p.physicalFrom + '/' + p.cityFrom))).toEqual(new Set(['before/before', 'before/after', 'after/before', 'after/after']));
  for (const pair of pairs) {
    const stale = [];
    if (lookup(versions, pair.physicalFrom).revision !== after.revision) stale.push('L1');
    if (lookup(versions, pair.cityFrom).revision !== after.revision) stale.push('L2');
    expect(pair.staleLayers).toEqual(stale);
    expect(pair.report).toBe(stale.length ? 'retest-required' : 'use-current-verdict');
  }
});

it('includes medium, port assignment, bundle threshold, WLAN mapping, wrong-ticket and prior-attempt controls', () => {
  const changes = deck.changes.map(c => [c.ticket, c.before, c.after]);
  for (const edge of [['X1', 'twins', 'fiber-retest'], ['X2', 'misassigned', 'rejoined'],
    ['X2', 'misassigned', 'two-required'], ['X3', 'wrong-district', 'mapped']]) expect(changes).toContainEqual(edge);
  const controls = deck.retestExpectations.identityControls;
  expect(controls.map(c => c.expected)).toEqual(['wrong-ticket', 'previous-attempt']);
  for (const c of controls) {
    const records = [c.current, c.physicalFrom, c.cityFrom].map(ref => {
      const [ticket, id] = ref.split('/');
      return { ticket, revision: snapshot(ticket!, id!).revision };
    });
    expect(new Set(records.map(r => r.revision)).size).toBe(1);
    const foreign = records.some(r => r.ticket !== records[0]!.ticket);
    expect(c.expected).toBe(foreign ? 'wrong-ticket' : c.newAttempt ? 'previous-attempt' : 'current');
  }
});

const { registry, world } = loadIntroductionContent();
const entries = episodeNavigationEntries(registry, world);
const nav = createNavigation({ registry, world, entries });
const routeObjectives = { copper: 'spec001:O04', fiber: 'spec001:O06', radio: 'spec001:O08' };

it('maps the six eligible origin histories to Customs and both optional access modes', () => {
  expect(deck.entry.routes).toEqual(Object.keys(routeObjectives));
  expect(deck.entry.eligibleOutcomes).toEqual([{ id: 'E01', carryCaveats: [] },
    { id: 'E02', carryCaveats: ['spec001:FACT-repair-maintenance'] }]);
  expect(baseline.saveIdsByKind.caveat).toContain(deck.entry.eligibleOutcomes[1]!.carryCaveats[0]);
  expect(deck.entry.requiredCompletion).toBe('spec001:O12');
  expect(baseline.futureDoors[0]?.roomId).toBe(deck.entry.start);
  expect(deck.entry.arrival).toBe('spec002:C01');
  expect(deck.optionalAccess.paths.map(p => [p.ticket, p.mode])).toEqual([
    ['X2', 'guest-loan'], ['X2', 'local-station'], ['X3', 'guest-loan'], ['X3', 'local-station'],
  ]);
});

it.each(deck.optionalAccess.paths)('$ticket/$mode reaches the specified observation stations from every successful branch', path => {
  const t = lookup(tickets, path.ticket);
  const cityWalk = lookup(deck.optionalAccess.cityWalkFromCustoms, path.ticket);
  expect(cityWalk[0]).toBe(deck.entry.arrival);
  expect(cityWalk.at(-1)).toBe(t.cityStation.room);
  const spec = readFileSync(new URL('specs/002-data-link-iron-city/spec.md', root), 'utf8');
  const walkMap = spec.split('**Internal walk edges, bidirectional:** ')[1]!.split('.')[0]!;
  for (const [i, room] of cityWalk.entries()) {
    expect(cityCatalog.entries).toContainEqual({ id: room, kind: 'room' });
    if (i) expect(walkMap.split(', ')).toContain(cityWalk[i - 1]!.slice(-3) + '–' + room.slice(-3));
  }
  expect([path.issueAt, path.l2Room]).toEqual([t.cityStation.room, t.cityStation.room]);
  expect(snapshot(path.ticket, path.exercise).expected.ticket).toBe(path.ticket === 'X2' ? 'repaired' : 'local-delivery');
  if (path.mode === 'local-station') {
    expect(path.underworldWalk).toEqual([]);
    expect(path.l1Rooms).toEqual([path.issueAt]);
    return;
  }
  expect(path.l1Rooms).toEqual(path.ticket === 'X2' ? ['spec001:R06'] : ['spec001:R07', 'spec001:R08']);
  expect(path.underworldWalk[0]).toBe(deck.entry.start);
  expect(path.underworldWalk.slice(-path.l1Rooms.length)).toEqual(path.l1Rooms);
  const guest = startIntroduction(createIntroductionRuntime(), registry).game!;
  for (const branch of Object.values(routeObjectives)) {
    const completedObjectiveIds = [branch, 'spec001:O10', 'spec001:O11', deck.entry.requiredCompletion] as ObjectiveId[];
    const walk = [...path.underworldWalk, 'spec001:R11', deck.entry.start];
    for (let i = 0; i < walk.length - 1; i++) {
      const from = entries.find(entry => entry.roomId === walk[i])!;
      const to = walk[i + 1] as RoomId;
      const visitor = { ...guest.world, roomId: from.roomId, position: { safePositionId: from.safePositionId }, completedObjectiveIds };
      expect(nav.resolve(visitor, to, from.activity)).toMatchObject({ ok: true, destination: { roomId: to } });
    }
  }
});

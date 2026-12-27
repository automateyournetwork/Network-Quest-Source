// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import roster from '../../../content/spec007/production.json' with { type: 'json' };
import book from '../../../content/spec007/discoveries.json' with { type: 'json' };
import { expressVisit } from '../../../src/app/wilderness/express-visit.ts';
import { passageVisit } from '../../../src/app/wilderness/passage-visit.ts';
import { universesVisit } from '../../../src/app/wilderness/universes-visit.ts';
import type { ExpressAction } from '../../../src/domain/network/mpls.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { createDiscoveryJournal, type DiscoveryJournal } from '../../../src/state/wilderness/discoveries.ts';
import { createWildernessParty } from '../../../src/state/wilderness/party.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { throughPortal } from '../../app/wilderness/gates-campaign.ts';
import { passageHost } from '../../app/wilderness/passage-campaign.ts';
import { game, segment } from '../../app/wilderness/road-campaign.ts';
import { solveUniverses } from '../../app/wilderness/universes-campaign.ts';
import deck from '../../fixtures/spec007/T021/cases.json' with { type: 'json' };

const all = roster.discoveries;
const finds = all.slice(24);
type Find = typeof all[number];
const ids = (s: WildernessSnapshot) => segment(s).journal.discoveryIds;
const pages = (s: WildernessSnapshot) => s.episodes.spec007.collection.compendiumIds;
const claim = (journal: DiscoveryJournal, { trigger }: Find) =>
  journal.discover(trigger.verb.toLowerCase(), trigger.targetId, trigger.action);
const expectedFinds = (before: WildernessSnapshot, earned: Find[]) => {
  const expected = structuredClone(before);
  Object.assign(segment(expected).journal, {discoveryIds: earned.map(f => f.id)});
  Object.assign(expected.episodes.spec007.collection, {
    compendiumIds: [...new Set([...pages(before), ...earned.map(f => f.compendiumId)])],
  });
  return expected;
};

describe('T154 · Complete G0 roster', () => {
  it('places one per room plus two more per region through VI, in production order', () => {
    expect(book.discoveries).toHaveLength(36);
    expect(book.discoveries.slice(24).map(d => d.station)).toEqual(['', '', 'Montgomery', 'Vex',
      'runestones', 'Andi’s mirrors', 'Listening shoal', 'Angler’s announcement canopy',
      'identity cube', 'MTU prism', 'answer well', 'Count Downula']);
    expect(book.discoveries.map(({ target, character, station, clue, reply, ...item }) => {
      const room = roster.rooms.find(r => r.id === item.roomId)!;
      const prop = room.props.find(p => p.id === item.trigger.targetId);
      const person = roster.characters.find(c => c.id === item.trigger.targetId);
      expect(target).toBe(prop?.name ?? person?.name);
      expect(character).toBe(roster.characters.find(c => c.compendiumId === item.compendiumId)!.name);
      expect(station || target).toBeTruthy();
      expect(clue.trim()).toBeTruthy();
      expect(clue).not.toContain(item.fact);
      expect(reply.trim()).toBeTruthy();
      expect(item.optional).toBe(true);
      return item;
    })).toEqual(all);
    for (const key of ['id','title','clue','reply'] as const)
      expect(new Set(book.discoveries.map(d => d[key])).size).toBe(36);
    expect(new Set(book.discoveries.map(d => d.trigger.targetId)).size).toBe(36);
    for (const { id } of roster.regions) {
      const rooms = roster.rooms.filter(room => room.region === id);
      const counts = rooms.map(room => book.discoveries.filter(d => d.roomId === room.id).length);
      expect(counts.every(n => n >= 1)).toBe(true);
      expect(counts.reduce((sum, n) => sum + n, 0)).toBe(rooms.length + (id === 'VII' ? 0 : 2));
    }
  });
});

// A guest can reach the harbor without an Accord. Use only the actual travel
// proofs, including the O18 and O23 pair. Every test starts with a fresh host.
const opening = game().current();
const journey = passageHost(opening);
const starts = new Map<string, WildernessSnapshot>();
const record = () => starts.set(journey.current().episodes.spec007.activeRun!.roomId, journey.current());
record();
journey.move('W18');
record();
const ride = expressVisit(journey)!;
const route = deck.cases.find(c => c.id === 'NW18.express.through')!.action as Extract<ExpressAction,{type:'run'}>;
ride.advance(route, ride.state);
if (ride.advance('file', ride.state)?.phase !== 'proven') throw Error('Missing O18');
ride.dispose();
journey.move('W17');
throughPortal(journey);
record();
for (const room of ['W20','W21','W22','W23']) {
  journey.move(room);
  record();
}
const bridge = universesVisit(journey)!;
solveUniverses(bridge);
if (bridge.advance('file', bridge.state)?.phase !== 'proven') throw Error('Missing O23');
bridge.dispose();
journey.move('W24');
record();

const signed: {label: string; image: WildernessSnapshot}[] = JSON.parse(execFileSync(process.execPath,
  ['--input-type=module', '--eval', `
    import { paths } from './docs/evidence/spec007/review/hearing-paths.mjs';
    console.log(JSON.stringify([...paths()].filter(x => x.label.endsWith('/core'))));
  `], { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }));

function collect(image: WildernessSnapshot, order: Find[], skip = false) {
  const h = game(image);
  for (const roomId of new Set(order.map(f => f.roomId))) {
    if (h.current().episodes.spec007.activeRun?.roomId !== roomId) h.move(roomId.slice(8), 'atlas');
    if (skip) continue;
    const journal = createDiscoveryJournal(h);
    for (const item of order.filter(f => f.roomId === roomId)) expect(claim(journal, item)).toBe(true);
    journal.dispose();
  }
  if (h.current().episodes.spec007.activeRun?.roomId !== 'spec007:W24') h.move('W24', 'atlas');
  return h.current();
}

describe('T154 · Hidden Highways, Hexadecimal Dominion and Edge of the World', () => {
  it('reaches the early harbor with every discovery skipped', () => {
    const s = starts.get('spec007:W24')!;
    expect(ids(s)).toEqual([]);
    expect(Object.keys(segment(s).proofs).sort()).toEqual(['O04','O08','O17','O18','O23','X1'].map(k => 'spec007:' + k));
    expect(segment(s).choices['spec007:EW-B1']).toBeNull();
    expect(segment(s).choices['spec007:EW-B2']).toBeNull();
  });

  it.each(finds)('allows $title alone with just its exact trigger, room and active authority', item => {
    const h = game(starts.get(item.roomId)!);
    const journal = createDiscoveryJournal(h), before = h.current();
    const {verb, targetId, action} = item.trigger;
    expect(journal.local().map(d => d.id)).toEqual(finds.filter(f => f.roomId === item.roomId).map(f => f.id));
    expect(journal.pages()).toEqual([]);
    for (const wrong of ['walk','look','talk','use'].filter(v => v !== verb.toLowerCase()))
      expect(journal.discover(wrong, targetId, action)).toBe(false);
    for (const other of all.filter(f => f !== item)) {
      expect(journal.discover(verb.toLowerCase(), other.trigger.targetId, action)).toBe(false);
      expect(journal.discover(verb.toLowerCase(), targetId, other.trigger.action)).toBe(false);
      if (item.roomId !== other.roomId) expect(claim(journal, other)).toBe(false);
    }
    h.state.refuse = true;
    expect(claim(journal, item)).toBe(false);
    expect(h.current()).toBe(before);
    expect(journal.pages()).toEqual([]);
    h.state.refuse = false;
    expect(claim(journal, item)).toBe(true);
    expect(h.current()).toEqual(expectedFinds(before, [item]));
    expect(claim(journal, item)).toBe(true);
    expect(h.state.installs).toBe(1);
    const fresh = createDiscoveryJournal(game(h.current()));
    expect(fresh.pages()).toMatchObject([{item:{id:item.id}, current:true, historical:false}]);
    h.state.allowed = false;
    expect(h.access.visit(item.roomId)).toBe(true);
    expect(claim(journal, item)).toBe(false);
    expect(journal.pages()).toBeNull();
    fresh.dispose();
    expect(claim(fresh, item)).toBe(false);
  });

  it('keeps the tunnel trial, party and both finds on Gregory’s single page through filing', () => {
    const h = game(starts.get('spec007:W17')!), party = createWildernessParty(h);
    const journal = createDiscoveryJournal(party.field), v = passageVisit(journal.field)!;
    v.advance({type:'send',bytes:1400}, v.state);
    expect(claim(journal, finds[1]!)).toBe(true);
    expect(party.choose(['spec001:CH03'])).toBe(true);
    expect(journal.pages()?.map(p => p.item.id)).toEqual([finds[1]!.id]);
    v.advance({type:'explain',greExposesContents:true,requiresConfidentiality:true,portalProtocol:41}, v.state);
    expect(claim(journal, finds[0]!)).toBe(true);
    expect(v.advance('file',v.state)?.phase).toBe('proven');
    expect(segment(h.current()).proofs['spec007:O17']).toBeTruthy();
    expect(ids(h.current())).toEqual([finds[1]!.id, finds[0]!.id]);
    expect(pages(h.current()).filter(p => p === finds[0]!.compendiumId)).toHaveLength(1);
    expect(party.active()).toEqual(['spec001:CH03']);
    h.move('W19');
    expect(claim(journal, finds[0]!)).toBe(false);
    expect(createDiscoveryJournal(h).pages()?.map(p => p.item.id)).toEqual(finds.slice(0,2).map(f => f.id));
  });

  it.each(signed)('retains all 36 without changing the signed $label campaign', ({ image }) => {
    expect(signed).toHaveLength(40);
    const order = [...all].reverse();
    // Traveling away from a signed verdict changes the safe activity.
    // Compare two identical round trips so only the finds can differ.
    const skipped = collect(image, order, true);
    expect(ids(skipped)).toEqual([]);
    expect(skipped.episodes.spec007.activeRun!.safeState).toBe('stable-exploration');
    const collected = collect(image, order);
    expect(collected).toEqual(expectedFinds(skipped, order));
    expect(createDiscoveryJournal(game(collected)).pages()?.map(p => p.item.id)).toEqual(all.map(f => f.id));
  });

  it.each(['return','replay'] as const)('keeps the full book as history after %s without granting new credit', kind => {
    const image = collect(signed.find(x => x.label === 'minimum/DUAL/E3/core')!.image, all);
    const activity = worldLocation(image)!.safeState;
    const preview = previewWildernessReplay(image, activity, kind);
    if (!preview.ok) throw Error(preview.reason);
    const next = preview.decide(image, activity, {kind:'confirm',operationId:crypto.randomUUID(),
      segmentId:crypto.randomUUID(), ...(kind === 'replay' && {runId:crypto.randomUUID()})});
    if (!next.ok) throw Error(next.reason);
    const fresh = game(next.snapshot), journal = createDiscoveryJournal(fresh);
    expect(ids(fresh.current())).toEqual([]);
    expect(journal.pages()).toMatchObject(all.map(f => ({item:{id:f.id}, current:false, historical:true})));
    for (const item of finds) expect(claim(journal, item)).toBe(false);
    const local = all[kind === 'return' ? 12 : 0]!;
    expect(claim(journal, local)).toBe(true);
    expect(journal.pages()?.filter(p => p.current && p.historical).map(p => p.item.id)).toEqual([local.id]);
    expect(pages(fresh.current())).toEqual(pages(image));
    expect(segment(fresh.current()).proofs).toEqual(segment(next.snapshot).proofs);
    expect(segment(fresh.current()).choices['spec007:EW-B1']).toBeNull();
  });

  it('checks the complete book and all final finds against the native client and PHP readers', () => {
    const images = [collect(signed[0]!.image, all)];
    for (const item of finds) {
      const h = game(starts.get(item.roomId)!);
      expect(claim(createDiscoveryJournal(h), item)).toBe(true);
      const duplicate = structuredClone(h.current()), wrong = structuredClone(h.current());
      const unseen = structuredClone(opening);
      Object.assign(segment(duplicate).journal, {discoveryIds: [item.id, item.id]});
      Object.assign(wrong.episodes.spec007.collection, {compendiumIds: [all[0]!.compendiumId]});
      Object.assign(segment(unseen).journal, {discoveryIds: [item.id]});
      Object.assign(unseen.episodes.spec007.collection, {compendiumIds: [item.compendiumId]});
      images.push(h.current(), duplicate, wrong, unseen);
    }
    const reader = createWildernessImageReader(), bytes = images.map(s => Buffer.from(JSON.stringify(s)));
    const expected = ['ready', ...Array(12).fill(['ready', 'invalid', 'invalid', 'invalid']).flat()];
    expect(bytes.map(b => reader.readNative(b).status)).toEqual(expected);
    const output = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d','auto_prepend_file=','-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'], { input: bytes.map(b => b.toString('base64')).join('\n') + '\n',
      encoding:'utf8', env:{ LANG:'C', LC_ALL:'C' }, timeout:30_000 });
    expect(output.trim().split('\n').map(line => JSON.parse(line)[0] === 'ready')).toEqual(expected.map(s => s === 'ready'));
  });
});

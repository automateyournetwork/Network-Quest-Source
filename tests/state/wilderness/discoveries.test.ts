// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import roster from '../../../content/spec007/production.json' with { type: 'json' };
import book from '../../../content/spec007/discoveries.json' with { type: 'json' };
import { bridgeVisit } from '../../../src/app/wilderness/bridge-visit.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { createDiscoveryJournal } from '../../../src/state/wilderness/discoveries.ts';
import { createWildernessParty } from '../../../src/state/wilderness/party.ts';
import { createQuestJournal } from '../../../src/state/wilderness/quest-journal.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { game, segment } from '../../app/wilderness/road-campaign.ts';

const first = roster.discoveries.slice(0, 12);
const signed: { label: string; image: WildernessSnapshot }[] = JSON.parse(execFileSync(process.execPath,
  ['--input-type=module', '--eval', `
    import { paths } from './docs/evidence/spec007/review/hearing-paths.mjs';
    console.log(JSON.stringify([...paths()].filter(x => x.label.endsWith('/core'))));
  `], { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }));
const pages = (s: WildernessSnapshot) => s.episodes.spec007.collection.compendiumIds;
const ids = (s: WildernessSnapshot) => segment(s).journal.discoveryIds;
const find = (journal: ReturnType<typeof createDiscoveryJournal>, index: number) => {
  const { verb, targetId, action } = first[index]!.trigger;
  return journal.discover(verb.toLowerCase(), targetId, action);
};

// Build the same immutable direct-start fixture once. Each visit still gets
// an independent host, access controller, route and installation history.
const opening = game().current();
function arrive(roomId: string) {
  const h = game(opening);
  const room = roomId.slice(8);
  if (room <= 'W03') {
    h.state.allowed = false;
    if (room !== 'W01') h.move(room);
  } else if (room === 'W04') {
    h.move('W03');
    h.move('W04');
  } else {
    h.arrive();
    if (room === 'W05' || room === 'W07') h.move('W05');
    if (room === 'W07' || room === 'W08') h.move(room);
  }
  return h;
}

describe('T154 · the first twelve hidden discoveries', () => {
  it('places the exact frozen secondary actions, facts, sources and destinations in order', () => {
    expect(book.discoveries.slice(0, 12).map(({ target, clue, reply, character, station, ...row }) => {
      const cast = roster.characters.find(c => c.compendiumId === row.compendiumId)!;
      const room = roster.rooms.find(r => r.id === row.roomId)!;
      const prop = room.props.find(p => p.id === row.trigger.targetId);
      expect(target).toBe(prop?.name ?? roster.characters.find(c => c.id === row.trigger.targetId)?.name);
      expect(character).toBe(cast.name);
      expect(clue).toBeTruthy();
      expect(typeof station).toBe("string");
      expect(reply).toBeTruthy();
      expect(clue).not.toContain(row.fact);
      return row;
    })).toEqual(first);
    expect(new Set(book.discoveries.map(d => d.id)).size).toBe(book.discoveries.length);
  });

  it.each(first)('requires the specific trigger for $title and never adds a proof', item => {
    const host = arrive(item.roomId), before = host.current();
    const journal = createDiscoveryJournal(host);
    const {verb, targetId, action} = item.trigger;
    expect(journal.local().map(d => d.id)).toEqual(first.filter(d => d.roomId === item.roomId).map(d => d.id));
    expect(journal.pages()).toEqual([]);
    for (const alternative of ['walk', 'look', 'talk', 'use'].filter(v => v !== verb.toLowerCase()))
      expect(journal.discover(alternative, targetId, action)).toBe(false);
    expect(journal.discover(verb.toLowerCase(), 'constructor', action)).toBe(false);
    expect(journal.discover(verb.toLowerCase(), targetId, '')).toBe(false);
    for (const [i,other] of first.entries()) if (other.roomId !== item.roomId) expect(find(journal, i)).toBe(false);
    expect(host.current()).toBe(before);
    expect(find(journal, first.indexOf(item))).toBe(true);
    const expected = structuredClone(before);
    Object.assign(segment(expected).journal, {discoveryIds:[item.id]});
    Object.assign(expected.episodes.spec007.collection, {compendiumIds:[item.compendiumId]});
    expect(host.current()).toEqual(expected);
    const after = host.current();
    expect(find(journal, first.indexOf(item))).toBe(true);
    expect(host.current()).toBe(after);
    expect(createDiscoveryJournal(game(after)).pages()).toMatchObject([{item:{id:item.id}, current:true, historical:false}]);
  });

  it('keeps both discoveries on one page across a quest, party swaps and the X1 proof', () => {
    const h = arrive('spec007:W04'), party = createWildernessParty(h);
    const journal = createDiscoveryJournal(party.field), quests = createQuestJournal(journal.field, 'spec007:W04');
    const bridge = bridgeVisit(quests.field)!;
    for (const change of ['trunk','helper','fiber'] as const) bridge.repair(change, bridge.state);
    expect(find(journal, 5)).toBe(true);
    expect(journal.pages()?.map(p => p.item.id)).toEqual([first[5]!.id]);
    expect(party.choose(['spec001:CH03'])).toBe(true);
    expect(quests.complete('spec007:SQ01')).toBe(true);
    for (const layer of [1,2,3] as const) bridge.observe(layer, bridge.state);
    expect(find(journal, 4)).toBe(true);
    expect(bridge.file('repaired', bridge.state)?.phase).toBe('proven');
    expect(party.choose([])).toBe(true);
    expect(segment(h.current()).proofs['spec007:X1']).toBeTruthy();
    expect(segment(h.current()).journal.completedQuestIds).toEqual(['spec007:SQ01']);
    expect(ids(h.current())).toEqual([first[5]!.id,first[4]!.id]);
    expect(pages(h.current()).filter(id => id === first[4]!.compendiumId)).toHaveLength(1);
    h.move('W05');
    h.move('W04','atlas');
    expect(createDiscoveryJournal(h).pages()).toHaveLength(2);
  });

  it('uses an existing companion page without disclosing the discovery or recruiting a guide', () => {
    const h = arrive('spec007:W06'), party = createWildernessParty(h);
    const journal = createDiscoveryJournal(party.field), before = h.current();
    expect(pages(before)).toContain(first[9]!.compendiumId);
    expect(journal.pages()).toEqual([]);
    expect(find(journal, 9)).toBe(true);
    expect(h.current().episodes.spec007.collection).toEqual(before.episodes.spec007.collection);
    expect(segment(h.current()).proofs).toEqual(segment(before).proofs);
  });

  it.each(['disposed','access','scenic','other','edited','moved','pending','refused'])('fences %s changes', reason => {
    const h = arrive('spec007:W04');
    if (reason === 'edited') h.state.snapshot = structuredClone(h.current());
    const journal = createDiscoveryJournal(h);
    if (reason === 'disposed') journal.dispose();
    if (reason === 'access') h.state.allowed = false;
    if (reason === 'scenic') { h.state.allowed = false; expect(h.access.visit('spec007:W04')).toBe(true); }
    if (reason === 'other') h.state.snapshot = structuredClone(h.current());
    if (reason === 'edited') Object.assign(segment(h.current()).journal, {personalNotes:'Other notes'});
    if (reason === 'moved') h.move('W03');
    if (reason === 'pending') expect(h.access.travel.begin({kind:'walk', roomId:'spec007:W03'}).ok).toBe(true);
    if (reason === 'refused') h.state.refuse = true;
    const image = h.current();
    expect(find(journal, 4)).toBe(false);
    expect(h.current()).toBe(image);
    expect(ids(image)).toEqual([]);
    if (reason === 'refused') {
      h.state.refuse = false;
      expect(find(journal, 4)).toBe(true);
    } else {
      expect(journal.field.current()).toBeNull();
      expect(journal.local()).toEqual([]);
      expect(journal.pages()).toBeNull();
    }
  });

  it('refuses a trial that tries to supply or drop discoveries', () => {
    const h = game(opening), journal = createDiscoveryJournal(h), field = journal.field;
    const before = field.current()!;
    expect(find(journal, 0)).toBe(true);
    expect(field.replace(before, h.current())).toBe(false);
    expect(field.current()).toBe(before);
    const fresh = createDiscoveryJournal(h).field;
    expect(fresh.replace(fresh.current()!, before)).toBe(false);
    expect(ids(h.current())).toEqual([first[0]!.id]);
  });

  it.each(signed)('keeps all signed choices and earlier episodes during $label visits', ({ image }) => {
    expect(signed).toHaveLength(40);
    const h = game(image);
    expect(ids(image)).toEqual([]);
    for (const room of new Set(first.map(item => item.roomId))) {
      h.move(room.slice(8), 'atlas');
      const journal = createDiscoveryJournal(h);
      for (const [i, item] of first.entries()) if (item.roomId === room) expect(find(journal, i)).toBe(true);
      journal.dispose();
    }
    const expected = structuredClone(segment(image));
    Object.assign(expected.journal, { discoveryIds: first.map(item => item.id) });
    expect(segment(h.current())).toEqual(expected);
    expect(h.current().outcomeHistory).toEqual(image.outcomeHistory);
    expect(h.current().episodes.spec001).toEqual(image.episodes.spec001);
    expect(h.current().episodes.spec002).toEqual(image.episodes.spec002);
    expect(h.current().player).toEqual(image.player);
    expect(createDiscoveryJournal(h).pages()).toHaveLength(first.length);
    expect(pages(h.current())).toEqual([...new Set([...pages(image), ...first.map(item => item.compendiumId)])]);
  });

  it.each(['return','replay'] as const)('labels journal history through %s and does not restore proof credit', kind => {
    const journey = structuredClone(signed.find(x => x.label === 'minimum/Link-State/E3/core')!.image);
    Object.assign(segment(journey).journal,{discoveryIds:[first[0]!.id]});
    Object.assign(journey.episodes.spec007.collection,{compendiumIds:[...new Set([...pages(journey),first[0]!.compendiumId])]});
    const activity = worldLocation(journey)!.safeState;
    const preview = previewWildernessReplay(journey, activity, kind);
    if (!preview.ok) throw Error(preview.reason);
    const result = preview.decide(journey, activity, {kind:'confirm',operationId:crypto.randomUUID(),segmentId:crypto.randomUUID(),
      ...(kind==='replay' && {runId:crypto.randomUUID()})});
    if (!result.ok) throw Error(result.reason);
    const h = game(result.snapshot), journal = createDiscoveryJournal(h);
    expect(journal.pages()).toMatchObject([{item:{id:first[0]!.id}, current:false, historical:true}]);
    expect(ids(h.current())).toEqual([]);
    expect(segment(h.current()).proofs).toEqual(segment(result.snapshot).proofs);
    if (kind === 'replay') {
      expect(find(journal, 0)).toBe(true);
      expect(journal.pages()).toMatchObject([{item:{id:first[0]!.id}, current:true, historical:true}]);
      expect(pages(h.current())).toEqual(pages(journey));
      expect(segment(h.current()).proofs).toEqual({});
    }
  });

  it('both native readers require unique finds, matching visits and compendium pages', () => {
    const images = [];
    for (const [i,item] of first.entries()) {
      const h = arrive(item.roomId);
      expect(find(createDiscoveryJournal(h), i)).toBe(true);
      const duplicate = structuredClone(h.current()), missing = structuredClone(h.current());
      Object.assign(segment(duplicate).journal, {discoveryIds:[item.id, item.id]});
      Object.assign(missing.episodes.spec007.collection,{compendiumIds:[]});
      images.push(h.current(), duplicate, missing);
    }
    const wrong = structuredClone(opening);
    Object.assign(segment(wrong).journal,{discoveryIds:[first[2]!.id]});
    Object.assign(wrong.episodes.spec007.collection,{compendiumIds:[first[2]!.compendiumId]});
    images.push(wrong);
    const reader = createWildernessImageReader(), bytes = images.map(s => Buffer.from(JSON.stringify(s)));
    const statuses = bytes.map(b => reader.readNative(b).status);
    expect(statuses).toEqual([...Array(12).fill(['ready','invalid','invalid']).flat(),'invalid']);
    const output = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d','auto_prepend_file=','-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'], { input: bytes.map(b => b.toString('base64')).join('\n') + '\n',
      encoding:'utf8', env:{ LANG:'C', LC_ALL:'C' }, timeout:30_000 });
    expect(output.trim().split('\n').map(line => JSON.parse(line)[0] === 'ready')).toEqual(statuses.map(s => s === 'ready'));
  });
});

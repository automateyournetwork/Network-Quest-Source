// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import roster from '../../../content/spec007/production.json' with { type: 'json' };
import book from '../../../content/spec007/discoveries.json' with { type: 'json' };
import { observatoryVisit, type WebForecast } from '../../../src/app/wilderness/observatory-visit.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { createDiscoveryJournal, type DiscoveryJournal } from '../../../src/state/wilderness/discoveries.ts';
import { createWildernessParty } from '../../../src/state/wilderness/party.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { toCanopy } from '../../app/wilderness/observatory-campaign.ts';
import { game, segment } from '../../app/wilderness/road-campaign.ts';
import ospf from '../../fixtures/spec007/T015/cases.json' with { type: 'json' };

const finds = roster.discoveries.slice(12, 24);
const pages = (s: WildernessSnapshot) => s.episodes.spec007.collection.compendiumIds;
const ids = (s: WildernessSnapshot) => segment(s).journal.discoveryIds;
const claim = (journal: DiscoveryJournal, { trigger }: typeof finds[number]) =>
  journal.discover(trigger.verb.toLowerCase(), trigger.targetId, trigger.action);

// Earn the two road gates normally. Visit both branches before signing.
// Give each independent test a new host for its own immutable starting image.
const opening = game().current();
const journey = toCanopy(opening);
const starts = new Map<string, WildernessSnapshot>();
for (const room of ['W09', 'W10', 'W12', 'W11', 'W12', 'W13', 'W14', 'W16', 'W15']) {
  if (room !== 'W09') journey.move(room);
  starts.set('spec007:' + room, journey.current());
}
const signed: {label: string; image: WildernessSnapshot}[] = JSON.parse(execFileSync(process.execPath,
  ['--input-type=module', '--eval', `
    import { paths } from './docs/evidence/spec007/review/hearing-paths.mjs';
    console.log(JSON.stringify([...paths()].filter(x => x.label.endsWith('/core'))));
  `], { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }));

describe('T154 · the Forest and Sovereign Realms discoveries', () => {
  it('preserves the twelve G0 entries in manifest order, with the original targets and readers', () => {
    const entries = book.discoveries.slice(12, 24);
    expect(entries.map(d => d.station)).toEqual(['', '', 'Dora', '', 'Eddie', 'deep carving chisel',
      'sand bowls', '', '', 'mirror', 'villages', 'alias organ']);
    expect(entries.map(({target, character, station, clue, reply, ...item}) => {
      const place = roster.rooms.find(r => r.id === item.roomId)!;
      const prop = place.props.find(p => p.id === item.trigger.targetId);
      const person = roster.characters.find(c => c.id === item.trigger.targetId);
      expect(target).toBe(prop?.name ?? person?.name);
      expect(character).toBe(roster.characters.find(c => c.compendiumId === item.compendiumId)!.name);
      expect(clue.trim()).not.toBe('');
      expect(clue).not.toContain(item.fact);
      expect(reply.trim()).not.toBe('');
      expect(reply).not.toBe(clue);
      expect(item.optional).toBe(true);
      expect(station || target).toBeTruthy();
      return item;
    })).toEqual(finds);
    expect(new Set(entries.map(d => d.trigger.targetId)).size).toBe(12);
    expect(new Set(entries.map(d => d.reply)).size).toBe(12);
  });

  it.each(finds)('admits only the exact action for $title and changes only its journal and page', item => {
    const h = game(starts.get(item.roomId)!);
    const journal = createDiscoveryJournal(h), before = h.current();
    const {verb, targetId, action} = item.trigger;
    expect(journal.local().map(d => d.id)).toEqual(finds.filter(f => f.roomId === item.roomId).map(f => f.id));
    expect(journal.pages()).toEqual([]);
    for (const wrong of ['walk', 'look', 'talk', 'use'].filter(v => v !== verb.toLowerCase()))
      expect(journal.discover(wrong, targetId, action)).toBe(false);
    for (const other of finds.filter(f => f !== item)) {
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
    const expected = structuredClone(before);
    Object.assign(segment(expected).journal, { discoveryIds: [item.id] });
    Object.assign(expected.episodes.spec007.collection, { compendiumIds: [...pages(before), item.compendiumId] });
    expect(h.current()).toEqual(expected);
    expect(claim(journal, item)).toBe(true);
    expect(h.state.installs).toBe(1);
    const fresh = createDiscoveryJournal(game(h.current()));
    expect(fresh.pages()).toMatchObject([{item:{id:item.id}, current:true, historical:false}]);
    h.state.allowed = false;
    expect(h.access.visit(item.roomId)).toBe(true);
    expect(claim(journal, item)).toBe(false);
    expect(journal.pages()).toBeNull();
  });

  it.each(['Link-State', 'DUAL'] as const)('keeps both W09 finds through a real O09 and %s signature', async option => {
    const h = game(starts.get('spec007:W09')!), party = createWildernessParty(h);
    const journal = createDiscoveryJournal(party.field), web = observatoryVisit(journal.field)!;
    const prediction = ospf.cases.find(c => c.id === 'NW09.spf.both')!.action as WebForecast;
    web.advance('inspect', web.state);
    expect(claim(journal, finds[1]!)).toBe(true);
    expect(party.choose(['spec001:CH03'])).toBe(true);
    expect(web.accord.review(option)).toBeNull();
    for (const step of [prediction,'trace','cut','rebuild','file'] as const) web.advance(step, web.state);
    const verified = segment(h.current());
    expect(verified.proofs['spec007:O09']).toBeTruthy();
    const warning = web.accord.review(option)!;
    expect(warning.account).toBe(false);
    web.accord.cancel(warning);
    expect(claim(journal, finds[0]!)).toBe(true);
    expect(await web.accord.confirm(warning)).toBe('blocked');
    expect(await web.accord.confirm(web.accord.review(option)!)).toBe('signed');
    expect(segment(h.current()).choices['spec007:EW-B1']).toMatchObject({option, proofId: verified.proofs['spec007:O09']});
    expect(segment(h.current()).journal.evidence).toEqual(verified.journal.evidence);
    expect(ids(h.current())).toEqual([finds[1]!.id, finds[0]!.id]);
    expect(party.active()).toEqual(['spec001:CH03']);
    h.move(option === 'DUAL' ? 'W11' : 'W10');
    expect(claim(journal, finds[0]!)).toBe(false);
    h.move('W09', 'atlas');
    expect(createDiscoveryJournal(h).pages()?.map(p => p.item.id)).toEqual(finds.slice(0, 2).map(x => x.id));
  });

  it.each(signed)('combines both batches without disturbing the signed $label record', ({image}) => {
    expect(signed).toHaveLength(40);
    const h = game(image), all = roster.discoveries.slice(0, 24);
    const order = [...all].reverse();
    for (const room of new Set(order.map(f => f.roomId))) {
      h.move(room.slice(8), 'atlas');
      const journal = createDiscoveryJournal(h);
      for (const item of order.filter(f => f.roomId === room)) expect(claim(journal, item)).toBe(true);
      journal.dispose();
    }
    const expected = structuredClone(segment(image));
    Object.assign(expected.journal, {discoveryIds: order.map(f => f.id)});
    expect(segment(h.current())).toEqual(expected);
    expect(h.current().outcomeHistory).toEqual(image.outcomeHistory);
    expect(h.current().episodes.spec001).toEqual(image.episodes.spec001);
    expect(h.current().episodes.spec002).toEqual(image.episodes.spec002);
    expect(h.current().player).toEqual(image.player);
    expect(pages(h.current())).toEqual([...new Set([...pages(image), ...order.map(f => f.compendiumId)])]);
    expect(createDiscoveryJournal(h).pages()?.map(p => p.item.id)).toEqual(all.map(f => f.id));
  });

  it.each(['return','replay'] as const)('keeps all twelve as history after %s without renewing proof', kind => {
    const h = game(signed.find(x => x.label === 'minimum/DUAL/E3/core')!.image);
    for (const room of starts.keys()) {
      h.move(room.slice(8), 'atlas');
      const book = createDiscoveryJournal(h);
      for (const item of finds.filter(f => f.roomId === room)) expect(claim(book, item)).toBe(true);
    }
    h.move('W24','atlas');
    const image = h.current(), activity = worldLocation(image)!.safeState;
    const preview = previewWildernessReplay(image, activity, kind);
    if (!preview.ok) throw Error(preview.reason);
    const next = preview.decide(image, activity, {kind:'confirm',operationId:crypto.randomUUID(),
      segmentId:crypto.randomUUID(), ...(kind === 'replay' && {runId:crypto.randomUUID()})});
    if (!next.ok) throw Error(next.reason);
    const fresh = game(next.snapshot), journal = createDiscoveryJournal(fresh);
    expect(ids(fresh.current())).toEqual([]);
    expect(journal.pages()).toMatchObject(finds.map(f => ({item:{id:f.id}, current:false, historical:true})));
    expect(claim(journal, finds[0]!)).toBe(kind === 'return');
    expect(journal.pages()?.filter(p => p.current).map(p => p.item.id)).toEqual(kind === 'return' ? [finds[0]!.id] : []);
    expect(pages(fresh.current())).toEqual(pages(image));
    expect(segment(fresh.current()).proofs).toEqual(segment(next.snapshot).proofs);
    expect(segment(fresh.current()).choices['spec007:EW-B1']).toBeNull();
  });

  it('agrees in both native readers on all twelve, duplicate, mismatched page and unvisited controls', () => {
    const images: WildernessSnapshot[] = [];
    for (const item of finds) {
      const h = game(starts.get(item.roomId)!);
      expect(claim(createDiscoveryJournal(h), item)).toBe(true);
      const duplicate = structuredClone(h.current()), wrong = structuredClone(h.current());
      const unseen = structuredClone(opening);
      Object.assign(segment(duplicate).journal, {discoveryIds: [item.id, item.id]});
      Object.assign(wrong.episodes.spec007.collection, {compendiumIds: [roster.discoveries[0]!.compendiumId]});
      Object.assign(segment(unseen).journal, {discoveryIds: [item.id]});
      Object.assign(unseen.episodes.spec007.collection, {compendiumIds: [item.compendiumId]});
      images.push(h.current(), duplicate, wrong, unseen);
    }
    const reader = createWildernessImageReader(), bytes = images.map(s => Buffer.from(JSON.stringify(s)));
    const expected = Array(12).fill(['ready', 'invalid', 'invalid', 'invalid']).flat();
    expect(bytes.map(b => reader.readNative(b).status)).toEqual(expected);
    const output = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d','auto_prepend_file=','-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'], { input: bytes.map(b => b.toString('base64')).join('\n') + '\n',
      encoding:'utf8', env:{ LANG:'C', LC_ALL:'C' }, timeout:30_000 });
    expect(output.trim().split('\n').map(line => JSON.parse(line)[0] === 'ready')).toEqual(expected.map(s => s === 'ready'));
  });
});

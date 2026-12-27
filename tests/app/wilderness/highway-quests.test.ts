// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import roster from '../../../content/spec007/production.json' with { type: 'json' };
import book from '../../../content/spec007/quests.json' with { type: 'json' };
import parliament from '../../fixtures/spec007/T018/cases.json' with { type: 'json' };
import ministry from '../../fixtures/spec007/T019/cases.json' with { type: 'json' };
import passage from '../../fixtures/spec007/T021/cases.json' with { type: 'json' };

import maximum from '../../../specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json' with { type: 'json' };
import type { QuestPage } from '../../../src/app/wilderness/quest.ts';
import { parasol, stickers } from '../../../src/app/wilderness/parliament-quests.ts';
import { pulley } from '../../../src/app/wilderness/ministry-quest.ts';
import { teleport } from '../../../src/app/wilderness/passage-quest.ts';
import { parliamentVisit } from '../../../src/app/wilderness/parliament-visit.ts';
import { ministryVisit } from '../../../src/app/wilderness/ministry-visit.ts';
import { passageVisit } from '../../../src/app/wilderness/passage-visit.ts';
import type { BgpAction } from '../../../src/domain/network/bgp.ts';
import type { SeparationPlan } from '../../../src/domain/network/policy.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { createDiscoveryJournal } from '../../../src/state/wilderness/discoveries.ts';
import { createWildernessParty } from '../../../src/state/wilderness/party.ts';
import { createQuestJournal } from '../../../src/state/wilderness/quest-journal.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { beginX6 } from '../../../src/state/wilderness/tickets/X6.ts';
import { toBazaar } from './bazaar-campaign.ts';
import { city, game, segment } from './road-campaign.ts';
import { universesHost } from './universes-campaign.ts';

const completed = (s: WildernessSnapshot) => segment(s).journal.completedQuestIds;
const crabs = 'spec007:SQ13', patch = 'spec007:SQ14', scroll = 'spec007:SQ15', gecko = 'spec007:SQ16';
const entries = Object.values(book.quests).slice(12);

function mount(host: ReturnType<typeof game>) {
  const party = createWildernessParty(host), discovery = createDiscoveryJournal(party.field);
  const quests = createQuestJournal(discovery.field, host.current().episodes.spec007.activeRun!.roomId);
  function find() {
    const { id, trigger } = discovery.local()[0]!;
    expect(discovery.discover(trigger.verb.toLowerCase(), trigger.targetId, trigger.action)).toBe(true);
    return id;
  }
  return { quests, party, find };
}
function play(page: QuestPage | null, steps: string[]) {
  const text: string[] = [];
  for (const move of [...steps, null]) {
    if (!page) throw Error('Missing step on ' + steps.join(' / '));
    text.push(page.heading, ...page.lines);
    if (move !== null) page = page.actions?.[move]?.() ?? null;
  }
  return text.join(' ');
}
function inspect(page: QuestPage | null, steps: string[] = []): string[][] {
  if (!page || steps.length > 2) throw Error('Missing end on ' + steps.join(' / '));
  const actions = Object.entries(page.actions ?? {});
  for (const line of [page.heading, ...page.lines, ...Object.keys(page.actions ?? {})])
    expect(line.trim()).not.toMatch(/^$|undefined|\bnull\b|\[object/);
  expect(page.lines.length).toBeGreaterThan(0);
  if (actions.length) {
    expect(page.complete).toBeUndefined();
    return actions.flatMap(([move,next]) => inspect(next(), [...steps,move]));
  }
  if (page.complete) return [steps];
  expect(page.heading).toMatch(/^(Returned by claw|Just a sticker|A higher vote|The scroll comes back|The arrow points astray)$/);
  return [];
}
function checkReaders(images: WildernessSnapshot[], expected: boolean[]) {
  const reader = createWildernessImageReader(), bytes = images.map(image => Buffer.from(JSON.stringify(image)));
  const codes = bytes.map(data => {
    const read = reader.readNative(data);
    return read.status === 'invalid' ? read.code : read.status;
  });
  expect(codes.map(code => code === 'ready')).toEqual(expected);
  const result = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d','auto_prepend_file=','-d','auto_append_file=',
    'tests/state/wilderness/campaign-parity.php'], { input: bytes.map(data => data.toString('base64')).join('\n') + '\n',
    encoding:'utf8', env:{ LANG:'C', LC_ALL:'C' }, timeout:30_000 });
  expect(result.trim().split('\n').map(line => JSON.parse(line)[0])).toEqual(codes);
}

describe('T153 · Sovereign Realms and Hidden Highways', () => {
  it.each(roster.sideQuests.slice(12))('$id keeps the reviewed station, prop and technical examples', quest => {
    const item = entries.find(row => row.id === quest.id)!;
    expect(item).toMatchObject(quest);
    const room = roster.rooms.find(r => r.id === item.roomId)!;
    expect(room.ruleId).toBe(item.ruleId);
    expect(room.props.find(p => p.id === item.propId)?.name).toBe(item.prop);
    expect(roster.characters.find(c => c.id === item.hostId)?.name).toBe(item.host);
    const examples = [...parliament.cases, ...ministry.cases, ...passage.cases].filter(c => item.cases.includes(c.id));
    expect(examples).toHaveLength(item.cases.length);
    expect(examples.every(row => 'spec007:' + row.model === item.ruleId && row.sources.length)).toBe(true);
    expect(new Set(examples.map(row => row.expected.outcome))).toEqual(new Set(['accepted','rejected']));
  });

  it('keeps member 64501 under the canopy and removes the confederation segment on export', () => {
    const route = ['West · 64501', 'Canopy · 64503'];
    expect(inspect(parasol())).toEqual([route]);
    const cases = parliament.cases.filter(c => c.variant === 'confederation');
    expect(cases).toHaveLength(2);
    for (const item of cases) {
      const [inside,outside] = item.expected.events;
      expect(inside).toMatchObject({ peerAs:64501, confedSequence:[64501] });
      expect(outside).toMatchObject({ peerAs:64503, confedSequence:[], asSequence:[64503,64498] });
    }
    for (const seal of ['Canopy · 64503','East · 64502']) {
      const trace = play(parasol(),[route[0]!,seal]);
      expect(trace).toContain('member AS 64501');
      expect(trace).toContain('AS_PATH 64503 64498');
    }
  });

  it('holds Q’s tag fixed while policy changes the first decisive comparison', () => {
    const route = ['P by length','Q by preference'];
    expect(inspect(stickers())).toEqual([route]);
    const trace = play(stickers(), route);
    const cases = parliament.cases.filter(c => c.id.startsWith('NW14.community.'));
    expect(cases).toHaveLength(3);
    for (const item of cases) {
      const [rule] = item.expected.events;
      if (!rule || !('tag' in rule) || !('localPref' in rule)) throw Error('Missing community record');
      expect(trace).toContain('Community ' + rule.tag + (rule.matched ? ' matched' : ' had no matching rule')
        + '. LOCAL_PREF ' + rule.localPref);
    }
    expect(play(stickers(), ['Q by sticker'])).toContain('P’s shorter AS path wins');
    expect(play(stickers(), ['P by length','P by length'])).toContain('before path length');
    expect(trace).toContain('Delivery is still untested');
  });

  it.each(['Link-State','DUAL',null] as const)('stops at the return offer and requires the correct tag for %s', accord => {
    const tag = accord === 'DUAL' ? 88 : 77, other = tag === 77 ? 88 : 77;
    const route = ['Return offered','Deny tag ' + tag];
    expect(inspect(pulley(accord))).toEqual([route]);
    const cases = ministry.cases.filter(c => c.profile === 'Rita' &&
      c.initial.accord === (accord ?? 'Link-State') && !c.id.endsWith('-accord'));
    expect(cases).toHaveLength(4);
    for (const item of cases) {
      const end = item.expected.events[2]!;
      const steps = item.id.endsWith('tag-alone') ? ['Return offered','Rely on the tag alone']
        : item.id.endsWith('wrong-filter') ? ['Return offered','Deny tag ' + other] : route;
      const scene = play(pulley(accord), steps);
      if (!('target' in end) || !('denyTag' in end) || !('tag' in end)) throw Error('Missing offer');
      expect(scene).toContain('Tag · ' + (end.tag ?? 'none') + '. Deny tag · ' + (end.denyTag ?? 'none') +
        '. Return to ' + end.target + (end.type === 'feedback.suppressed' ? ' suppressed.' : ' offered.'));
      expect(end).toMatchObject({ stop:true });
      if (item.expected.outcome === 'rejected') expect(scene).toContain('A later loop is still unproven');
      if (!accord) expect(scene).toContain('Unsigned · Link-State example only');
    }
    expect(play(pulley(accord), ['Return blocked'])).toContain('ink that washed off');
  });

  it('carries both inner endpoints toward one egress locator by name or address', () => {
    const routes = ['Exit router','203.0.113.2'].flatMap(first =>
      ['Same exit','203.0.113.2'].map(last => [first,last]));
    expect(inspect(teleport())).toEqual(routes);
    const cases = passage.cases.filter(c => c.id.startsWith('NW17.lisp.'));
    expect(cases).toHaveLength(3);
    for (const item of cases) {
      const addresses = item.expected.events[1];
      if (!addresses || !('inner' in addresses) || !('outer' in addresses) ||
        !Array.isArray(addresses.inner) || !Array.isArray(addresses.outer)) throw Error('No LISP pair');
      for (const route of item.expected.outcome === 'accepted' ? routes : [['Endpoint · 10.18.0.7']]) {
        const trace = play(teleport(), route);
        expect(trace).toContain('Inner endpoints · ' + addresses.inner.join(' → '));
        expect(trace).toContain('Outer locators · ' + addresses.outer.join(' → '));
      }
    }
  });

  it.each(['Link-State','DUAL',null] as const)('keeps optional work apart from all three trials with %s', async accord => {
    const host = await toBazaar(accord, accord === 'DUAL' ? city('courier') : accord ? city('span') : undefined);
    const start = host.current(), original = segment(start);
    const order = accord === 'DUAL' ? [patch, crabs] : [crabs, patch];
    host.move('W14');
    const hall = mount(host), vote = parliamentVisit(hall.quests.field)!;
    const action = (name: string) => structuredClone(parliament.cases.find(c => c.id === 'NW14.' + name)!.action) as BgpAction;
    vote.advance('inspect', vote.state);
    const failed = vote.advance(action('treaty.shortest'), vote.state)!;
    expect(failed.phase).toBe('failed');
    expect(hall.quests.complete(order[0]!)).toBe(true);
    const first = hall.find();
    expect(hall.party.choose(['spec001:CH03'])).toBe(true);
    expect(vote.state).toBe(failed);
    expect(segment(host.current()).proofs).toEqual(original.proofs);
    for (const step of ['retry','inspect',action('treaty.prefer')] as const) vote.advance(step, vote.state);
    expect(vote.state.phase).toBe('remove');
    expect(hall.quests.complete(order[1]!)).toBe(true);
    expect(segment(host.current()).proofs).toEqual(original.proofs);
    for (const step of [action('treaty.removed'),action('origin.table'),'file'] as const) vote.advance(step, vote.state);
    expect(vote.state).toMatchObject({ phase:'proven', attempt:2 });
    const voted = segment(host.current()).proofs;
    host.move('W13');
    host.move('W15');
    expect(hall.quests.field.current()).toBeNull();
    const library = mount(host), books = ministryVisit(library.quests.field)!;
    const row = ministry.cases[accord === 'DUAL' ? 4 : 0]!;
    const { compareReverse, redistribute, setTag, denyTag, predictReplies, ...plan } = structuredClone(row.action) as SeparationPlan;
    if (accord) {
      books.advance('inspect',books.state);
      books.advance({ type:'prepare', form:row.initial.form as 'named' | 'numbered',
        plan:{ ...plan,type:'trace-library' }, predictReplies },books.state);
    }
    const waiting = books.state;
    const second = library.find();
    expect(library.quests.complete(scroll)).toBe(true);
    expect(books.state).toBe(waiting);
    expect(segment(host.current()).proofs).toEqual(voted);
    if (accord) {
      expect(waiting.phase).toBe('relay');
      books.advance({ type:'relay', compareReverse, redistribute, tag:setTag !== null, denyTag }, books.state);
      expect(books.advance('file',books.state)).toMatchObject({ phase:'proven', fields:{ tag:setTag, redistribute } });
    } else expect(books.state.phase).toBe('unsigned');
    const returned = segment(host.current()).proofs;
    host.move('W17');
    const tunnel = mount(host), gregory = passageVisit(tunnel.quests.field)!;
    const letter = gregory.advance({ type:'send', bytes:1476 }, gregory.state)!;
    expect(letter.phase).toBe('song');
    expect(tunnel.quests.complete(gecko)).toBe(true);
    const third = tunnel.find();
    expect(gregory.state).toBe(letter);
    expect(segment(host.current()).proofs).toEqual(returned);
    expect(() => host.move('W19')).toThrow(/O17/);
    gregory.advance({ type:'explain',greExposesContents:true,requiresConfidentiality:true,portalProtocol:41 },letter);
    expect(gregory.advance('file',gregory.state)?.phase).toBe('proven');
    const after = host.current(), result = segment(after);
    expect(completed(after)).toEqual([...order,scroll,gecko]);
    expect(result.journal.discoveryIds).toEqual([first,second,third]);
    expect(result.choices).toEqual(original.choices);
    expect(result.proofs['spec007:O14']).toBeTruthy();
    expect(!!result.proofs['spec007:O15']).toBe(!!accord);
    expect(result.proofs['spec007:O17']).toBeTruthy();
    expect(result.proofs['spec007:X6']).toBeUndefined();
    expect(after.player.activeAllyIds).toEqual(['spec001:CH03']);
    expect(after.episodes.spec001).toEqual(start.episodes.spec001);
    expect(after.episodes.spec002).toEqual(start.episodes.spec002);
    expect(after.outcomeHistory).toEqual(start.outcomeHistory);
    host.move('W19');
    host.move('W17');
    expect(tunnel.quests.field.current()).toBeNull();
    expect(mount(host).quests.completed(gecko)).toBe(true);
    checkReaders([after], [true]);
  });

  it('retains the first X6 measurement through Lizzie and requires evidence both ways to file', async () => {
    const host = await universesHost('DUAL');
    host.move('W17','atlas');
    const station = mount(host), messenger = beginX6(station.quests.field)!;
    const initial = segment(host.current()).proofs;
    expect(initial['spec007:O17']).toBeTruthy();
    const first = messenger.advance({ type:'start',scope:'core',route:'loan',remedy:'MTU' }, messenger.state)!;
    expect(first.phase).toBe('diagnose');
    expect(station.quests.complete(gecko)).toBe(true);
    const find = station.find();
    expect(messenger.state).toBe(first);
    expect(segment(host.current()).proofs).toEqual(initial);
    for (const move of [{ type:'diagnose',finding:'filtered-feedback' },{ type:'test',limits:[1476,1476] },'reverse',
      'cross',{ type:'diagnose',finding:'correlated-ptb' },{ type:'test',limits:[1476,1476] },'reverse'] as const) {
      const pending = messenger.state;
      expect(messenger.advance('file',pending)).toBe(pending);
      expect(segment(host.current()).proofs).toEqual(initial);
      expect(messenger.advance(move,pending)).toBeTruthy();
    }
    expect(messenger.advance('file',messenger.state)?.phase).toBe('proven');
    expect(segment(host.current()).proofs['spec007:X6']).toBeTruthy();
    expect(completed(host.current())).toEqual([gecko]);
    expect(segment(host.current()).journal.discoveryIds).toEqual([find]);
    checkReaders([host.current()], [true]);
  });

  it.each(['revoked','pending','departed','edited','replaced','disposed','refused'])(
    'blocks a stale or unavailable W17 journal when %s', async issue => {
      const host = await toBazaar('DUAL');
      host.move('W15'); host.move('W17');
      host.state.snapshot = structuredClone(host.current());
      const quests = createQuestJournal(host,'spec007:W17'), trial = passageVisit(quests.field)!;
      const state = trial.advance({ type:'send',bytes:1400 },trial.state)!;
      const installs = host.state.installs;
      if (issue === 'revoked') host.state.allowed = false;
      if (issue === 'pending') expect(host.access.travel.begin({ kind:'walk', roomId:'spec007:W15' }).ok).toBe(true);
      if (issue === 'departed') { host.move('W15'); host.move('W17'); }
      if (issue === 'edited') Object.assign(segment(host.current()).choices['spec007:EW-B1']!, { option:'Link-State' });
      if (issue === 'replaced') host.state.snapshot = structuredClone(host.current());
      if (issue === 'disposed') quests.dispose();
      if (issue === 'refused') host.state.refuse = true;
      expect(quests.complete(gecko)).toBe(false);
      expect(completed(host.current())).toEqual([]);
      expect(host.state.installs).toBe(installs);
      if (issue === 'refused') {
        host.state.refuse = false;
        expect(quests.complete(gecko)).toBe(true);
        expect(trial.state).toBe(state);
      } else {
        expect(quests.field.current()).toBeNull();
        expect(trial.advance({ type:'explain',greExposesContents:true,requiresConfidentiality:true,portalProtocol:41 },state)).toBeNull();
      }
    });

  it('limits each write to an admitted room and checks both readers against duplicate and unvisited IDs', async () => {
    const images: WildernessSnapshot[] = [];
    for (const item of entries) {
      const host = await toBazaar('Link-State');
      if (item.roomId === 'spec007:W17') host.move('W15');
      host.move(item.roomId.slice(8));
      const { quests } = mount(host);
      const expected = structuredClone(host.current());
      Object.assign(segment(expected).journal,{ completedQuestIds:[item.id] });
      for (const other of roster.sideQuests.filter(q => q.roomId !== item.roomId))
        expect(quests.complete(other.id)).toBe(false);
      expect(quests.complete(item.id)).toBe(true);
      const after = host.current();
      expect(after).toEqual(expected);
      expect(quests.complete(item.id)).toBe(true);
      const prior = quests.field.current()!, forged = structuredClone(prior);
      Object.assign(segment(forged).journal, { completedQuestIds:[item.id] });
      expect(quests.field.replace(prior,forged)).toBe(false);
      expect(host.current()).toBe(after);
      images.push(after);
      for (const bad of [[item.id,item.id], [item.roomId === 'spec007:W17' ? crabs : gecko]]) {
        const copy = structuredClone(after);
        Object.assign(segment(copy).journal,{ completedQuestIds:bad });
        images.push(copy);
      }
    }
    checkReaders(images, Array(4).fill([true,false,false]).flat());
  });
});

describe('T153 · all 16 side quests', () => {
  it('matches the complete frozen roster in order with distinct hosts and props', () => {
    expect(roster.sideQuests).toHaveLength(16);
    const entries = Object.entries(book.quests);
    expect(entries).toHaveLength(16);
    for (const [i,[key,item]] of entries.entries()) {
      expect(item).toMatchObject({ ...roster.sideQuests[i], id:'spec007:' + key });
      expect(item.entry).toMatch(/^(Talk to |Look at |Use )/);
      expect(item.cases.length).toBeGreaterThan(1);
      expect(item.cases.every(id => 'spec007:' + id.split('.')[0] === item.ruleId)).toBe(true);
    }
    for (const field of ['id','title','hostId','propId','prompt'] as const)
      expect(new Set(entries.map(([,item]) => item[field])).size).toBe(16);
  });

  it.each(['return','replay'] as const)('preserves all 16 quests only in the archived segment on %s', kind => {
    const host = game(maximum as unknown as WildernessSnapshot), original = host.current();
    const order = Object.values(book.quests);
    if (kind === 'replay') order.reverse();
    expect(completed(original)).toEqual([]);
    for (const item of order) {
      host.move(item.roomId.slice(8),'atlas');
      const { quests } = mount(host);
      expect(quests.complete(item.id)).toBe(true);
      quests.dispose();
    }
    const image = host.current(), here = worldLocation(image)!.safeState;
    expect(completed(image)).toEqual(order.map(q => q.id));
    expect(segment(image).choices).toEqual(segment(original).choices);
    expect(segment(image).proofs).toEqual(segment(original).proofs);
    expect(segment(image).journal.evidence).toEqual(segment(original).journal.evidence);
    expect(image.outcomeHistory).toEqual(original.outcomeHistory);
    const preview = previewWildernessReplay(image, here, kind);
    if (!preview.ok) throw Error(preview.reason);
    const result = preview.decide(image,here,{ kind:'confirm', operationId:crypto.randomUUID(),
      segmentId:crypto.randomUUID(), ...(kind === 'replay' && { runId:crypto.randomUUID() }) });
    if (!result.ok) throw Error(result.reason);
    const ledger = result.snapshot.episodes.spec007;
    const previous = kind === 'return' ? ledger.activeRun!.archivedSegments.at(-1) : ledger.archivedRuns.at(-1)?.activeSegment;
    expect(previous).toEqual(segment(image));
    expect(completed(result.snapshot)).toEqual([]);
    checkReaders([image,result.snapshot], [true,true]);
  });
});

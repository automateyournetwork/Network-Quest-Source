// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import book from '../../../content/spec007/quests.json' with { type: 'json' };
import roster from '../../../content/spec007/production.json' with { type: 'json' };
import hearing from '../../../specs/007-network-endless-wilderness/contracts/examples/campaign-hearing.json' with { type: 'json' };
import maximum from '../../../specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json' with { type: 'json' };
import returned from '../../../specs/007-network-endless-wilderness/contracts/examples/campaign-returned.json' with { type: 'json' };
import { eelShuffle, nestedDolls } from '../../../src/app/wilderness/hall-quests.ts';
import { heartbeat } from '../../../src/app/wilderness/road-quest.ts';
import { passivePond } from '../../../src/app/wilderness/masquerade-quest.ts';
import type { QuestPage } from '../../../src/app/wilderness/quest.ts';
import { hallVisit } from '../../../src/app/wilderness/hall-visit.ts';
import type { HallAction } from '../../../src/app/wilderness/hall-trial.ts';
import { roadVisit, type RoadAction } from '../../../src/app/wilderness/road-visit.ts';
import { masqueradeVisit } from '../../../src/app/wilderness/masquerade-visit.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { createDiscoveryJournal } from '../../../src/state/wilderness/discoveries.ts';
import { createWildernessParty } from '../../../src/state/wilderness/party.ts';
import { createQuestJournal } from '../../../src/state/wilderness/quest-journal.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { beginX8 } from '../../../src/state/wilderness/tickets/X8.ts';
import hall from '../../fixtures/spec007/T012/cases.json' with { type: 'json' };
import road from '../../fixtures/spec007/T013/cases.json' with { type: 'json' };
import rip from '../../fixtures/spec007/T014/cases.json' with { type: 'json' };
import { city, game, segment } from './road-campaign.ts';

const ids = ['spec007:SQ05', 'spec007:SQ06', 'spec007:SQ07', 'spec007:SQ08'] as const;
const [eels,dolls,biff,pond] = ids;
const entries = Object.values(book.quests).slice(4, 8);
const factories = [eelShuffle, nestedDolls, heartbeat, passivePond];
const turn = ['Open the first doll', 'Open the second doll', 'Open the third doll'];
const lift = ['Lower both grates · Passive', 'R’s pond · 172.16.2.0/24'];
const paths = [
  ['Change the sender to .32','Change the destination to .8'].map(step => ['Left ferry', step, 'No, pairs can share']),
  [[...turn, 'The neighbour · .6', 'Use the /25']],
  ['Set 390 ms','Set 0.390 seconds'].map(step => ['Three teeth · 300 ms', step, 'Session up']),
  ['Leave from L','Leave from R'].map(step => [...lift, step, 'Check the return']),
];
function journey(page: QuestPage | null, ...moves: string[]) {
  const text = [];
  for (const key of [...moves, null]) {
    if (!page) throw Error('Unavailable reading');
    text.push(page.heading, ...page.lines);
    if (key !== null) page = page.actions?.[key]?.() ?? null;
  }
  return text.join(' ');
}
const completed = (snapshot: WildernessSnapshot) => segment(snapshot).journal.completedQuestIds;
const direct = game().current();
function arrive(room: string, snapshot = direct) {
  const host = game(snapshot);
  host.arrive();
  if (room !== 'W06') host.move(room);
  const party = createWildernessParty(host), discoveries = createDiscoveryJournal(party.field);
  const quests = createQuestJournal(discoveries.field, 'spec007:' + room);
  function find() {
    const { id, trigger } = discoveries.local()[0]!;
    expect(discoveries.discover(trigger.verb.toLowerCase(), trigger.targetId, trigger.action)).toBe(true);
    return id;
  }
  return { host, party, quests, find, field: quests.field };
}

describe('T153 · Cartographer’s Kingdom', () => {
  it.each(ids)('%s keeps its name, room, host, prop, NW rule and reviewed cases', id => {
    const i = ids.indexOf(id), item = entries[i]!;
    expect(item).toMatchObject({ ...roster.sideQuests[4 + i], id });
    const room = roster.rooms.find(r => r.id === item.roomId)!;
    expect(room.ruleId).toBe(item.ruleId);
    expect(room.props.find(p => p.id === item.propId)?.name).toBe(item.prop);
    expect(roster.characters.find(c => c.id === item.hostId)?.name).toBe(item.host);
    const examples = [...hall.cases,...road.cases,...rip.cases].filter(c => item.cases.includes(c.id));
    expect(examples).toHaveLength(item.cases.length);
    expect(examples.every(row => 'spec007:' + row.model === item.ruleId && row.sources.length)).toBe(true);
    expect(new Set(examples.map(row => row.expected.outcome))).toEqual(new Set(['accepted','rejected']));
  });
  it.each(ids)('%s has no completion through an observation or incorrect answer', id => {
    const i = ids.indexOf(id), success: string[][] = [];
    function explore(page: QuestPage | null, path: string[]) {
      if (!page || path.length > 6) throw Error('Unreachable end after ' + path.join(' / '));
      const labels = Object.keys(page.actions ?? {});
      for (const line of [page.heading,...page.lines,...labels]) expect(line.trim()).not.toMatch(/^$|undefined|\bnull\b|\[object/);
      if (page.complete) {
        expect(labels).toHaveLength(0);
        success.push(path);
      }
      for (const label of labels) explore(page.actions![label]!(), [...path, label]);
    }
    explore(factories[i]!(), []);
    expect(success).toEqual(paths[i]);
  });
  it('shows the four assigned host pairs, including an alternate source, destination and collision', () => {
    const paths = journey(eelShuffle(), 'Left ferry');
    for (const row of hall.cases.filter(c => ['NW05.pass','NW05.collision'].includes(c.id))) {
      const events = row.expected.events;
      for (const e of events) {
        if (e.type !== 'fib.selected' || !('memberKey' in e) || !e.memberKey) continue;
        const hop = events.find(h => h.atMs === e.atMs && h.type === 'next-hop.resolved');
        if (!hop || !('immediate' in hop)) throw Error('Missing terminal');
        expect(paths).toContain(e.memberKey.join(' → ') + ' via ' + hop.immediate);
      }
    }
    expect(journey(eelShuffle(), 'Left ferry', 'Change the sender to .33')).toContain('share an exit');
  });
  it('traces all three lookups and gives the outer host route no weight after a cycle', () => {
    const steps = journey(nestedDolls(), ...turn, 'The neighbour · .6', 'Use the /25');
    const nested = hall.cases.find(c => c.id === 'NW05.restore-inner')!;
    const frame = nested.expected.events.find(e => e.type === 'frame.sent')!;
    if (!('dst' in frame)) throw Error('Missing rewrite');
    expect(steps).toContain(frame.dst);
    expect(steps).toContain('198.51.100.7/32 → 192.0.2.88 → 192.0.2.89 → 203.0.113.6');
    expect(steps).toContain('192.0.2.88 → 192.0.2.89 → 192.0.2.88');
    expect(steps).toContain('198.51.100.0/25 via 203.0.113.10');
    expect(steps).toContain('IP destination stays 198.51.100.7');
  });
  it('reads each BFD boundary and the fresh deadline after far loss', () => {
    const clock = journey(heartbeat(), ...paths[2]![0]!);
    for (const name of ['expiry','last-control','far']) {
      const { expected } = road.cases.find(c => c.id === 'NW06.bfd.' + name)!;
      for (const event of expected.events) if (event.type === 'bfd.sample' && 'session' in event)
        expect(clock).toContain(event.at + ' ms · ' + event.session);
    }
    expect(clock).toContain('254 ms');
    expect(clock).toContain('554 ms');
    expect(clock).toContain('reverse interval');
    expect(journey(heartbeat(), 'Three teeth · 300 ms', 'Set 395 ms')).toContain('95 ms never starts');
  });
  it.each(['L', 'R'])('checks both passive interfaces, transit export and both walks from %s', start => {
    const text = journey(passivePond(), ...lift, 'Leave from ' + start, 'Check the return');
    const { expected } = rip.cases.find(c => c.id === 'NW08.passive')!;
    for (const e of expected.events) {
      if (e.type === 'host.silent' && 'interface' in e) expect(text).toContain(e.interface + ' · Connected · RIP silent');
      if (e.type === 'route.walk' && 'source' in e) expect(text).toContain(e.source + ' → ' + e.destination);
      if (e.type === 'update.sent' && 'direction' in e && e.direction === 'RL')
        expect(text).toContain('from ' + e.source + ' to ' + e.destination);
    }
    expect(text.indexOf('172.16.1.10 →')).toBe(start === 'L' ? text.indexOf('172.16.1.10') : text.lastIndexOf('172.16.1.10'));
  });

  it.each(entries)('adds only $id in its room and refuses re-entry through a stale view', item => {
    const { host, quests } = arrive(item.roomId.slice(8));
    const previous = host.current(), next = structuredClone(previous);
    Object.assign(segment(next).journal, { completedQuestIds: [item.id] });
    host.state.refuse = true;
    expect(quests.complete(item.id)).toBe(false);
    expect(host.current()).toBe(previous);
    host.state.refuse = false;
    expect(quests.complete('spec007:SQ01')).toBe(false);
    expect(quests.complete(item.id)).toBe(true);
    const after = host.current();
    expect(after).toEqual(next);
    expect(quests.complete(item.id)).toBe(true);
    expect(host.current()).toBe(after);
    host.state.allowed = false;
    expect(quests.completed(item.id)).toBe(false);
    expect(quests.complete(item.id)).toBe(false);
    host.state.allowed = true;
    host.state.snapshot = structuredClone(after);
    expect(quests.complete(item.id)).toBe(false);
    expect(quests.field.current()).toBeNull();
    expect(createQuestJournal(host, item.roomId).completed(item.id)).toBe(true);
  });

  it.each([['W05','O05',eels],['W06','O06',biff]] as const)(
    'reopens only the earned %s dispatch on return while the old quest journal stays closed', (room, proof, quest) => {
      const host = game((room === 'W05' ? returned : maximum) as unknown as WildernessSnapshot);
      host.move(room, 'atlas');
      const journal = createQuestJournal(host, 'spec007:' + room);
      let substitute: WildernessSnapshot | undefined;
      const campaign = { current: () => substitute ?? host.current() };
      const desk = (room === 'W05' ? hallVisit : roadVisit)(journal.field, campaign)!;
      expect(desk.dispatchSource).toBe(host.current());
      const earned = segment(host.current()).proofs['spec007:' + proof];
      expect(earned).toBeTruthy();
      host.move('W04', 'atlas');
      expect(desk.dispatchSource).toBeNull();
      host.move(room, 'atlas');
      const current = host.current();
      expect(segment(current).proofs['spec007:' + proof]).toBe(earned);
      expect(journal.field.current()).toBeNull();
      expect(journal.complete(quest)).toBe(false);
      expect(journal.field.replace(current, current)).toBe(false);
      expect(desk.dispatchSource).toBe(current);
      // Keep access live to isolate the independent checks on the read-only source.
      for (const change of ['adventure','run','origin','segment','proof','room']) {
        substitute = structuredClone(current);
        const run = substitute.episodes.spec007.activeRun!;
        if (change === 'adventure') Object.assign(substitute, { adventureId: crypto.randomUUID() });
        if (change === 'run') Object.assign(run, { runId: crypto.randomUUID() });
        if (change === 'origin') Object.assign(run.origin, { leadId: crypto.randomUUID() });
        if (change === 'segment') Object.assign(run.activeSegment, { segmentId: crypto.randomUUID() });
        if (change === 'proof') Object.assign(run.activeSegment.proofs, { ['spec007:' + proof]: crypto.randomUUID() });
        if (change === 'room') Object.assign(run, { roomId: 'spec007:W04' });
        expect(desk.dispatchSource, change).toBeNull();
      }
      substitute = undefined;
      host.state.allowed = false;
      expect(desk.dispatchSource).toBeNull();
      host.state.allowed = true;
      expect(desk.dispatchSource).toBe(current);
      desk.dispose();
      expect(desk.dispatchSource).toBeNull();
      expect(host.state.installs).toBe(0);
    });

  it.each([['W05','courier'],['W06','span']] as const)(
    'never falls back to the live %s campaign for an unfinished trial', (room, source) => {
      const host = game(city(source));
      host.arrive();
      if (room === 'W05') host.move(room);
      const journal = createQuestJournal(host, 'spec007:' + room);
      const desk = (room === 'W05' ? hallVisit : roadVisit)(journal.field,host)!;
      expect(desk.dispatchSource).toBeTruthy();
      host.state.snapshot = structuredClone(host.current());
      expect(journal.field.current()).toBeNull();
      expect(desk.dispatchSource).toBeNull();
    });

  it.each([[eels,dolls],[dolls,eels]] as const)('keeps the IC-E2 envelope through %s and %s, a find and a crew switch', (a,b) => {
    const { host, quests, field, find, party } = arrive('W05', city('courier'));
    const trial = hallVisit(field)!;
    const { board, steps } = hall.cases.find(c => c.id === 'NW05.courier')!.action as Extract<HallAction, { type: 'tribunal' }>;
    expect(trial.advance(board, steps[0]!)?.outcome).toBe('prepared');
    const before = trial.result;
    expect(quests.complete(a)).toBe(true);
    const seen = find();
    expect(party.choose(['spec001:CH03'])).toBe(true);
    expect(trial.result).toBe(before);
    expect(trial.dispatchSource).toBeTruthy();
    for (const step of steps.slice(1)) expect(trial.advance(board, step)).toBeTruthy();
    expect(trial.result.proof).toBe('spec007:O05');
    expect(quests.complete(b)).toBe(true);
    expect(trial.dispatchSource).toBeTruthy();
    const proof = segment(host.current()).proofs['spec007:O05'];
    expect(proof).toBeTruthy();
    expect(completed(host.current())).toEqual([a,b]);
    expect(segment(host.current()).journal.discoveryIds).toEqual([seen]);
    expect(host.current().player.activeAllyIds).toEqual(['spec001:CH03']);
    host.move('W07');
    expect(quests.complete(a)).toBe(false);
    host.move('W05');
    expect(hallVisit(host)?.result.proof).toBe('spec007:O05');
    expect(segment(host.current()).proofs['spec007:O05']).toBe(proof);
    expect(completed(host.current())).toEqual([a,b]);
  });

  it('retains the IC-E1 failure and fresh attempt after Biff’s discovery and quest', () => {
    const { host, quests, field, find } = arrive('W06', city('span'));
    const visit = roadVisit(field)!;
    const act = (action: RoadAction) => visit.advance(action, visit.state);
    act({ phase: 'pin', pin: 'host' });
    act({ phase: 'cut' });
    const seen = find();
    expect(act({ phase: 'detector', observation: 'single-hop-bfd' })?.phase).toBe('failed');
    const failed = visit.state;
    expect(quests.complete(biff)).toBe(true);
    expect(visit.state).toBe(failed);
    expect(visit.retry(visit.state)?.stale[0]?.events).toEqual(failed.events);
    expect(segment(host.current()).proofs['spec007:O06']).toBeUndefined();
    const steps: RoadAction[] = [
      { phase: 'pin', pin: 'policy' }, { phase: 'cut' }, { phase: 'detector', observation: 'primary-echo' },
      { phase: 'attach', share: false }, { phase: 'repair', primary: 'unverified' }, { phase: 'wait', installed: 'B10' },
      { phase: 'remove' }, { phase: 'restore' }, { phase: 'report', before: 'Primary', detour: 'Spare',
        restored: 'Primary', child: 'deliver', unused: 'discard' },
    ];
    for (const step of steps) expect(act(step)).toBeTruthy();
    expect(visit.state.phase).toBe('proven');
    expect(visit.dispatchSource).toBeTruthy();
    expect(completed(host.current())).toEqual([biff]);
    expect(segment(host.current()).journal.discoveryIds).toEqual([seen]);
    expect(segment(host.current()).proofs['spec007:X8']).toBeUndefined();
  });

  it('uses the same X8 witness after SQ07 without giving O06', () => {
    const { host, quests, field, find } = arrive('W06');
    const ticket = beginX8(field)!;
    ticket.advance({ type: 'test', circuit: 'intact', route: 'loan' }, ticket.state);
    ticket.advance('carrier',ticket.state);
    const copper = ticket.state.station;
    expect(copper).toBeTruthy();
    expect(quests.complete(biff)).toBe(true);
    const seen = find();
    expect(ticket.state.station).toBe(copper);
    for (const step of ['lcp','ipcp','compare',{ type: 'file', ip: '203.0.113.30', mtu: 1492 }] as const)
      expect(ticket.advance(step, ticket.state)).toBeTruthy();
    expect(ticket.state.phase).toBe('proven');
    expect(segment(host.current()).proofs['spec007:O06']).toBeUndefined();
    expect(segment(host.current()).proofs['spec007:X8']).toBeTruthy();
    expect(completed(host.current())).toEqual([biff]);
    expect(segment(host.current()).journal.discoveryIds).toEqual([seen]);
  });

  it('keeps the staged v2 edit and both walks, leaving W09 closed until the real proof', () => {
    const { host, quests, field, find } = arrive('W08');
    const visit = masqueradeVisit(field)!;
    for (const step of ['unfold','summary','masks','v2'] as const) visit.advance(step, visit.state);
    const original = visit.state;
    expect(quests.complete(pond)).toBe(true);
    const seen = find();
    expect(visit.state).toBe(original);
    expect(visit.state.edits).toEqual(['v2']);
    for (const step of ['no-auto','match-LR',{ type: 'retest', identify: 't60.LR', diagnosis: 'authentication-mismatch' },
      'R-to-L','L-to-R'] as const) visit.advance(step, visit.state);
    expect(() => host.move('W09')).toThrow(/O08/);
    expect(visit.advance('file', visit.state)?.phase).toBe('proven');
    host.move('W09');
    expect(completed(host.current())).toEqual([pond]);
    expect(segment(host.current()).journal.discoveryIds).toEqual([seen]);
  });

  it.each(['return','replay'] as const)('archives all four quest IDs on %s without carrying them to the new segment', kind => {
    const host = game(hearing as unknown as WildernessSnapshot);
    const before = segment(host.current());
    for (const item of entries) {
      host.move(item.roomId.slice(8),'atlas');
      const quests = createQuestJournal(host,item.roomId);
      expect(quests.complete(item.id)).toBe(true);
      quests.dispose();
    }
    const image = host.current(), activity = worldLocation(image)!.safeState;
    expect(completed(image)).toEqual(ids);
    expect(segment(image).proofs).toEqual(before.proofs);
    expect(segment(image).choices).toEqual(before.choices);
    const preview = previewWildernessReplay(image, activity, kind);
    if (!preview.ok) throw Error(preview.reason);
    const result = preview.decide(image, activity, { kind: 'confirm', operationId: crypto.randomUUID(),
      segmentId: crypto.randomUUID(), ...(kind === 'replay' && { runId: crypto.randomUUID() }) });
    if (!result.ok) throw Error(result.reason);
    const ledger = result.snapshot.episodes.spec007;
    const previous = kind === 'return' ? ledger.activeRun!.archivedSegments.at(-1) : ledger.archivedRuns.at(-1)?.activeSegment;
    expect(previous?.journal.completedQuestIds).toEqual(ids);
    expect(completed(result.snapshot)).toEqual([]);
  });

  it('both native readers admit completions and reject duplicate and unvisited IDs', () => {
    const images = [];
    for (const item of entries) {
      const { host, quests } = arrive(item.roomId.slice(8));
      expect(quests.complete(item.id)).toBe(true);
      images.push(host.current());
      for (const invalid of [[item.id,item.id],['spec007:SQ09']]) {
        const copy = structuredClone(host.current());
        Object.assign(segment(copy).journal, { completedQuestIds: invalid });
        images.push(copy);
      }
    }
    const reader = createWildernessImageReader(), bytes = images.map(image => Buffer.from(JSON.stringify(image)));
    const statuses = bytes.map(data => reader.readNative(data).status);
    expect(statuses).toEqual(Array(4).fill(['ready','invalid','invalid']).flat());
    const result = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d','auto_prepend_file=','-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'], { input: bytes.map(data => data.toString('base64')).join('\n') + '\n',
      encoding: 'utf8', env: { LANG: 'C', LC_ALL: 'C' }, timeout: 30_000 });
    expect(result.trim().split('\n').map(line => JSON.parse(line)[0] === 'ready')).toEqual(statuses.map(s => s === 'ready'));
  });
});

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import book from '../../../content/spec007/quests.json' with { type: 'json' };
import roster from '../../../content/spec007/production.json' with { type: 'json' };
import { lostLease } from '../../../src/app/wilderness/bridge-quest.ts';
import { proxyImposter } from '../../../src/app/wilderness/postern-quest.ts';
import { cidrRelay, pennyCensus } from '../../../src/app/wilderness/valley-quests.ts';
import type { QuestPage } from '../../../src/app/wilderness/quest.ts';
import { bridgeVisit } from '../../../src/app/wilderness/bridge-visit.ts';
import { posternVisit } from '../../../src/app/wilderness/postern-visit.ts';
import { valleyVisit } from '../../../src/app/wilderness/valley-visit.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { createWildernessAccess } from '../../../src/state/wilderness/access.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { createQuestJournal } from '../../../src/state/wilderness/quest-journal.ts';
import { worldLocation } from '../../../src/state/wilderness/run.ts';
import { exactSummary, specialRange } from '../../../src/domain/network/address-stations.ts';
import proxy from '../../fixtures/spec007/T008/cases.json' with { type: 'json' };
import valley from '../../fixtures/spec007/T009/cases.json' with { type: 'json' };
import bridge from '../../fixtures/spec007/T011/cases.json' with { type: 'json' };

const segment = (s: WildernessSnapshot) => s.episodes.spec007.activeRun!.activeSegment;
const completed = (s: WildernessSnapshot) => segment(s).journal.completedQuestIds;
const survey = valley.cases.find(c => c.id === 'NW02.plan.classic')!.action;
const w01 = 'spec007:W01', w02 = 'spec007:W02', w04 = 'spec007:W04';
const [lease, imposter, slash, census] = ['spec007:SQ01','spec007:SQ02','spec007:SQ03','spec007:SQ04'] as const;
function game(room: string) {
  const snapshot: WildernessSnapshot = JSON.parse(readFileSync(
    'specs/007-network-endless-wilderness/contracts/examples/campaign-minimum.json', 'utf8'));
  const state = { snapshot, installs: 0, paid: room === w04, conflict: false };
  const access = createWildernessAccess(() => ({ snapshot: state.snapshot, activity: worldLocation(state.snapshot)!.safeState }),
    () => ({ episode3: state.paid }));
  function move(roomId: string) {
    const trip = access.travel.begin({ kind: 'walk', roomId });
    if (!trip.ok) throw Error(trip.reason);
    const arrival = trip.finish(trip.destination);
    if (!arrival.ok) throw Error(arrival.reason);
    state.snapshot = arrival.snapshot;
  }
  if (room === w04) move('spec007:W03');
  if (room !== w01) move(room);
  const host = { state, move, access, current: () => state.snapshot,
    replace(expected: WildernessSnapshot, next: WildernessSnapshot) {
      if (state.conflict || expected !== state.snapshot) return false;
      state.snapshot = next;
      state.installs++;
      return true;
    },
  };
  return { host, quests: createQuestJournal(host, room) };
}

describe('T153 · four Borderlands side quests', () => {
  it('matches T028 in order, including the actual room, character, prop, rule and reviewed cases', () => {
    const tasks = Object.values(book.quests).slice(0, 4);
    expect(tasks).toHaveLength(4);
    const cases = [...proxy.cases, ...valley.cases, ...bridge.cases];
    tasks.forEach((row, i) => {
      expect(row).toMatchObject(roster.sideQuests[i]!);
      expect(row.id).toBe('spec007:SQ0' + (i + 1));
      const room = roster.rooms.find(r => r.id === row.roomId)!;
      expect(room.ruleId).toBe(row.ruleId);
      expect(room.props.find(p => p.id === row.propId)?.name).toBe(row.prop);
      expect(roster.characters.find(c => c.id === row.hostId)?.name).toBe(row.host);
      expect(row.cases.map(id => cases.find(c => c.id === id)?.model)).toEqual(row.cases.map(() => row.ruleId.slice(8)));
      expect(row.cases.length).toBeGreaterThan(1);
    });
  });
  it.each(valley.cases.filter(c => c.id.startsWith('NW02.summary.')))('checks $id under the exact union rule', row => {
    const { members } = row.initial;
    const summary = exactSummary(members!, row.action.prefix!);
    expect(summary).toMatchObject(row.expected.events[0]!);
    const issue = row.expected.events[1]!;
    expect(summary?.issue).toBe('reason' in issue ? issue.reason : null);
  });
  it('refuses gaps, overlaps, misalignment and unsupported addresses before making a decision', () => {
    expect(exactSummary(['10.20.0.0/26','10.20.0.128/26'], '10.20.0.0/24')).toBeNull();
    expect(exactSummary(['10.20.0.0/26','10.20.0.0/26'], '10.20.0.0/26')).toBeNull();
    expect(exactSummary(['10.20.0.64/26','10.20.0.128/26'], '10.20.0.0/24')).toBeNull();
    expect(specialRange('172.32.0.1')).toBeNull();
    expect(specialRange('192.0.2.31')).toBeNull();
    expect(specialRange('invalid')).toBeNull();
  });
  it.each(valley.cases.filter(c => c.id.startsWith('NW02.ranges.')))('checks $id by IPv4 block membership', row => {
    const rows = row.initial.addresses!.map(specialRange);
    expect({ type: 'ranges.shown', rows }).toEqual(row.expected.events[0]);
    const answers = row.action.purposes as Record<string,string>;
    expect(rows.every(r => r && r.purpose === answers[r.address])).toBe(row.expected.outcome === 'accepted');
  });
  it('a missing reading, inspection or wrong answer cannot end an exercise successfully', () => {
    // Follow each path, including the optional proxy-off stop and both
    // equivalent correct labels. The census has a local retry at every seed.
    function endings(page: QuestPage | null, passed: string[] = [], path = ''): string[] {
      if (!page) throw Error('Unexpected missing reading at ' + path);
      if (page.complete) passed.push(path);
      for (const [name, follow] of Object.entries(page.actions ?? {})) {
        if (name !== 'Try this seed again') endings(follow(), passed, path + '/' + name);
      }
      return passed;
    }
    expect(endings(lostLease())).toEqual([
      '/Read the server slips/Router · 10.40.0.1/120 min and 60 min',
      '/Read the server slips/Router · 10.40.0.1/7,200 s and 3,600 s',
    ]);
    expect(endings(proxyImposter())).toEqual([
      '/Unhook Proxy ARP/Pull the proxy string/Gary’s near foot/Ask for 10.20.0.1',
      '/Pull the proxy string/Gary’s near foot/Ask for 10.20.0.1',
    ]);
    expect(endings(cidrRelay())).toEqual([
      '/Cut a /25 sign/Pass the sign/Cut the bridge sign',
      '/Use mask 255.255.255.128/Pass the sign/Cut the bridge sign',
    ]);
    expect(endings(pennyCensus())).toEqual(['/Shared/RFC 1918/Loopback/RFC 1918/Link-local/RFC 1918']);
  });
  it.each([[w04,lease],[w01,imposter],[w02,slash],[w02,census]] as const)('changes only the journal for %s · %s', (room, id) => {
    const { host, quests } = game(room);
    const before = host.current(), expected = structuredClone(before);
    Object.assign(segment(expected).journal, { completedQuestIds: [id] });
    expect(quests.complete('spec007:SQ05')).toBe(false);
    expect(quests.complete('unknown')).toBe(false);
    expect(quests.complete(id)).toBe(true);
    expect(quests.complete(id)).toBe(true);
    expect(host.state.installs).toBe(1);
    expect(completed(before)).toEqual([]);
    expect(host.current()).toEqual(expected);
    quests.dispose();
    expect(createQuestJournal(host, room).completed(id)).toBe(true);
  });
  it('preserves an unfinished Postern dispatch through a side quest, failed attempt and Retry', () => {
    const { host, quests } = game(w01);
    const visit = posternVisit(quests.field)!;
    const play = (example: string) => {
      visit.advance({ type: 'look' });
      visit.advance({ type: 'hand-over', sender: '192.0.2.31', gateway: '192.0.2.1' });
      expect(quests.complete(imposter)).toBe(true);
      visit.advance({ type: 'ask-remote' });
      visit.advance({ type: 'resolve', nextHop: '203.0.113.2' });
      const prediction = proxy.cases.find(c => c.id === example)!.action.steps!.find(s => s.type === 'prepare-envelope')!.prediction!;
      return visit.advance({ type: 'dispatch', prediction });
    };
    expect(play('NW01.ttl-kept')?.phase).toBe('failed');
    expect(visit.retry()?.phase).toBe('waiting');
    expect(play('NW01.direct')?.phase).toBe('proven');
    expect(completed(host.current())).toEqual([imposter]);
    expect(segment(host.current()).proofs['spec007:O01']).toBeTruthy();
  });
  it.each([[slash,census],[census,slash]] as const)('can earn %s before and %s after the survey, then walk back', (first, second) => {
    const { host, quests } = game(w02);
    const visit = valleyVisit(quests.field)!;
    expect(quests.complete(first)).toBe(true);
    expect(visit.grade(survey, 1)?.outcome).toBe('accepted');
    expect(quests.complete(second)).toBe(true);
    host.move(w01);
    host.move(w02);
    expect(completed(host.current())).toEqual([first,second]);
    expect(valleyVisit(host)!.settlement).toBeTruthy();
  });
  it('keeps the X1 observations and eligibility across a quest completion', () => {
    const { host, quests } = game(w04);
    const visit = bridgeVisit(quests.field)!;
    for (const name of ['fiber','trunk','helper'] as const) visit.repair(name, visit.state);
    visit.observe(1, visit.state);
    expect(quests.complete(lease)).toBe(true);
    expect(host.access.travel.begin({ kind: 'walk', roomId: 'spec007:W05' }).ok).toBe(false);
    visit.observe(2, visit.state);
    visit.observe(3, visit.state);
    expect(visit.file('repaired', visit.state)?.phase).toBe('proven');
    expect(completed(host.current())).toEqual([lease]);
    expect(Object.keys(segment(host.current()).proofs)).toEqual(['spec007:X1','spec007:O04']);
  });
  it.each(['disposed','moved','pending','conflict','revoked','replaced','mutated'])('fences off %s fieldwork', fault => {
    const { host, quests } = game(w04);
    if (fault === 'disposed') quests.dispose();
    if (fault === 'moved') host.move('spec007:W03');
    if (fault === 'pending') expect(host.access.travel.begin({ kind: 'walk', roomId: 'spec007:W03' }).ok).toBe(true);
    if (fault === 'conflict') host.state.conflict = true;
    if (fault === 'revoked') host.state.paid = false;
    if (fault === 'replaced') host.state.snapshot = structuredClone(host.current());
    if (fault === 'mutated') {
      host.state.snapshot = structuredClone(host.current());
      const current = createQuestJournal(host, w04);
      Object.assign(segment(host.current()).journal, { personalNotes: 'Newer work' });
      expect(current.complete(lease)).toBe(false);
    }
    expect(quests.complete(lease)).toBe(false);
    expect(host.state.installs).toBe(0);
  });
  it('will not carry progress into a different room or through another writer after a completion', () => {
    const { host, quests } = game(w02);
    const visit = valleyVisit(quests.field)!;
    expect(quests.complete(slash)).toBe(true);
    host.state.snapshot = structuredClone(host.current());
    expect(quests.complete(census)).toBe(false);
    expect(visit.grade(survey, 1)).toBeNull();
    expect(completed(host.current())).toEqual([slash]);
    expect(host.state.installs).toBe(1);
    host.move(w01);
    expect(quests.complete(imposter)).toBe(false);
  });
  it('checks station access against the actual installed image even during a quest', () => {
    const { host, quests } = game(w04);
    const original = quests.field.current()!;
    expect(quests.complete(lease)).toBe(true);
    const source = 'spec001:R11';
    expect(quests.field.access.canVisitStation?.(original, source)).toBe(false);
    const withVisits = createQuestJournal({ ...host, access: {
      get play() { return host.access.play; },
      canVisitStation: (expected, room) => expected === host.current() && room === source,
    } }, w04);
    expect(withVisits.field.access.canVisitStation?.(original, source)).toBe(false);
    expect(withVisits.field.access.canVisitStation?.(withVisits.field.current()!, source)).toBe(true);
    host.state.paid = false;
    expect(withVisits.field.current()).toBeNull();
  });
  it('keeps native TS and PHP readers in agreement on completions, duplicate IDs and unvisited rooms', () => {
    const images = [];
    for (const [room, id] of [[w01,imposter],[w02,slash],[w02,census],[w04,lease]] as const) {
      const { host, quests } = game(room);
      expect(quests.complete(id)).toBe(true);
      images.push(host.current());
      for (const ids of [[id, id], ['spec007:SQ05']]) {
        const wrong = structuredClone(host.current());
        Object.assign(segment(wrong).journal, { completedQuestIds: ids });
        images.push(wrong);
      }
    }
    const reader = createWildernessImageReader(), bytes = images.map(s => Buffer.from(JSON.stringify(s)));
    const statuses = bytes.map(b => reader.readNative(b).status);
    expect(statuses).toEqual(Array(4).fill(['ready','invalid','invalid']).flat());
    const output = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d','auto_prepend_file=','-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'], { input: bytes.map(b => b.toString('base64')).join('\n') + '\n',
      encoding: 'utf8', env: { LANG: 'C', LC_ALL: 'C' }, timeout: 30_000 });
    expect(output.trim().split('\n').map(line => JSON.parse(line)[0] === 'ready')).toEqual(statuses.map(s => s === 'ready'));
  });
});

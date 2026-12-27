// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-T072 · Local gameplay rights, signed history and the one test slot.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createWildernessImageReader } from '../../src/state/migrations/wilderness-campaign.ts';
import { campaignRoomAccess, createWildernessAccess, type WildernessRights } from '../../src/state/wilderness/access.ts';
import type { WildernessSnapshot } from '../../src/state/wilderness/campaign-types.ts';
import { worldLocation } from '../../src/state/wilderness/run.ts';
import type { TravelRequest } from '../../src/state/wilderness/transition.ts';

type Image = WildernessSnapshot;
const run = (image: Image) => image.episodes.spec007.activeRun!;
const segment = (image: Image) => run(image).activeSegment;
const sample = (name: string): Image =>
  JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const all = { episode1: true, episode2: true, episode3: true };
const losses = [
  { label: 'Underworld', rights: { ...all, episode1: false } },
  { label: 'Iron City', rights: { ...all, episode2: false } },
  { label: 'both', rights: { episode1: false, episode2: false, episode3: true } },
];
const reader = createWildernessImageReader();
const read = (image: Image) => reader.readNative(Buffer.from(JSON.stringify(image)));
const atlas = (roomId: string) => ({ kind: 'atlas', roomId } as const);
const accord = 'spec007:EW-B1', verdict = 'spec007:EW-B2';

function host(image: Image, rights: WildernessRights) {
  const access = createWildernessAccess(() => ({ snapshot: image, activity: worldLocation(image)!.safeState }), () => rights);
  return {
    access,
    get image() { return image; },
    update(next: WildernessRights) { rights = next; },
    arrive(request: TravelRequest) {
      const load = access.travel.begin(request);
      if (!load.ok) throw Error(load.message);
      const arrival = load.finish(load.destination);
      if (!arrival.ok) throw Error(arrival.message);
      image = arrival.snapshot;
    },
  };
}

// Run the actual T068 services with their local migration, synthetic grant and disposable database.
// A signature is not a manual save. GET and the overlay must agree after explicit publication.
function roundTrip(initial: Image, manual: Image, decisions: Record<string, Image> = {}, invalid: Image[] = [], rebound?: Image) {
  const child = spawnSync(process.env['NQ_PHP_BIN'] ?? 'php', [
    '-d', 'auto_prepend_file=', '-d', 'auto_append_file=', '-d', 'error_reporting=-1',
    'docs/evidence/spec007/T072/roundtrip.php', '--synthetic',
  ], { input: JSON.stringify({ initial, decisions, manual, invalid, rebound }), encoding: 'utf8',
    env: { LANG: 'C', LC_ALL: 'C' }, timeout: 30_000 });
  if (child.error) throw child.error;
  expect(child.status, child.stderr).toBe(0);
  expect(child.stderr).toBe('');
  const result = JSON.parse(child.stdout);
  const active = { choices: segment(manual).choices, segmentId: segment(manual).segmentId,
    runId: run(manual).runId, origin: run(manual).origin };
  expect(result).toMatchObject({ signatures: Object.keys(decisions).length ? Object.values(active.choices) : [],
    prior: active, revision: 2, etag: '"save-2"', summary: { revision: 2, roomId: run(manual).roomId },
    restored: { active: { ...active, roomId: run(manual).roomId }, changes: [], missingObservationIds: [] } });
  expect(result.changes.map((change: { action: string }) => change.action)).toEqual(Object.keys(decisions));
  expect(JSON.stringify(result.snapshot)).toBe(JSON.stringify(manual));
  const restored = read(result.snapshot);
  if (restored.status !== 'ready') throw Error(restored.status);
  expect(restored.canReplace || restored.canAutosave).toBe(false);
  return restored.snapshot;
}

// Paid ticket stops from the cross-realm quest table. C03 and R03 remain free.
const stops = [
  ['spec007:W03', 'spec002:C05', 'episode2'],
  ['spec007:W04', 'spec001:R11', 'episode1'],
  ['spec007:W04', 'spec001:R06', 'episode1'],
  ['spec007:W04', 'spec002:C06', 'episode2'],
] as const;

describe('T072 · changed rights do not rewrite a completed expedition', () => {
  it.each(losses)('keeps prior visits, replay and signed choices after losing $label', ({ rights }) => {
    const source = sample('maximum');
    const h = host(source, all);
    expect(run(source).archivedSegments.length).toBeGreaterThan(0);
    expect(source.episodes.spec007.archivedRuns.length).toBeGreaterThan(0);
    expect(segment(source).journal.evidence.some(row => row.route === 'visit')).toBe(true);
    h.update(rights);
    for (const [room, stop, grant] of stops) {
      if (h.access.play?.roomId !== room) h.arrive(atlas(room));
      const before = JSON.stringify(h.image);
      expect(campaignRoomAccess(stop, rights)).toBe(rights[grant] ? 'play' : 'scenic');
      expect(h.access.visit(stop)).toBe(!rights[grant]);
      if (!rights[grant]) {
        expect(h.access.scenic).toBe(stop);
        expect(h.access.visit('spec002:C12')).toBe(false);
        h.update(all);
        expect(h.access.play).toBeNull();
        expect(h.access.canRequestSave).toBe(false);
        expect(h.access.travel.begin(atlas('spec007:W01'))).toMatchObject({ ok: false, reason: 'access' });
        h.access.leave();
        expect(h.access.visit(stop)).toBe(false);
        h.update(rights);
      }
      expect(h.access.canRequestSave).toBe(true);
      expect(JSON.stringify(h.image)).toBe(before);
    }
    for (const [room, stop] of [['W03','spec002:C03'], ['W06','spec001:R03'], ['W16','spec002:C03']] as const) {
      h.arrive(atlas('spec007:' + room));
      expect(campaignRoomAccess(stop, rights)).toBe('play');
      expect(h.access.visit(stop)).toBe(false);
    }
    // A local loan can teach the same lesson, but it cannot replace
    // the source of an already recorded visit under the same ID.
    const rebound = structuredClone(h.image);
    const membership = segment(rebound).journal.evidence.find(e => e.subjectId === 'spec007:X5')!;
    expect(membership).toMatchObject({ route: 'visit', sourceRoomId: 'spec002:C03' });
    Object.assign(membership, { route: 'loan', sourceRoomId: 'spec007:W16' });
    expect(read(rebound).status).toBe('ready');
    const restored = roundTrip(source, h.image, {}, [], rebound);
    // These Atlas journeys really happened. The Atlas knew these three
    // rooms from the previous segment, and now marks them in this one.
    const current = segment(source);
    const mapRoomIds = [...current.journal.mapRoomIds, 'spec007:W03', 'spec007:W04', 'spec007:W06'];
    const expected = { ...source, episodes: { ...source.episodes, spec007: { ...source.episodes.spec007, activeRun: {
      ...run(source), roomId: 'spec007:W16', safePositionId: 'spec007:W16.entry', safeState: 'stable-exploration',
      activeSegment: { ...current, journal: { ...current.journal, mapRoomIds } },
    } } } };
    expect(restored).toEqual(expected);
    const fresh = host(restored, rights);
    fresh.arrive({ kind: 'resume' });
    expect(fresh.access.play?.roomId).toBe('spec007:W16');
    expect(fresh.access.canRequestSave).toBe(true);
  });

  it('revokes a pending C12 crossing and requires fresh travel after regaining Level 2', () => {
    const h = host(sample('postern'), all);
    const before = JSON.stringify(h.image);
    const crossing = h.access.travel.begin({ kind: 'return' });
    if (!crossing.ok) throw Error(crossing.message);
    h.update({ episode3: true });
    expect(crossing.finish(crossing.destination)).toMatchObject({ ok: false, reason: 'access' });
    expect(h.access.visit('spec002:C12')).toBe(true);
    expect(h.access.play).toBeNull();
    expect(h.access.canRequestSave).toBe(false);
    h.access.leave();
    expect(JSON.stringify(h.image)).toBe(before);
    h.update({ episode2: true, episode3: true });
    expect(crossing.finish(crossing.destination)).toMatchObject({ ok: false, reason: 'settled' });
    h.arrive({ kind: 'return' });
    expect(h.image.episodeId).toBe('spec002');
    h.arrive({ kind: 'postern' });
    expect(JSON.stringify(h.image)).toBe(before);
  });
});

// Independent technical review transcripts supplied to the client and PHP readers.
interface Story { label: string; unsigned: Image; accord: Image; verdict: Image }
const { choicePairs }: { choicePairs(): Iterable<Story> } =
  await import(new URL('../../docs/evidence/spec007/review/choice-pairs.mjs', import.meta.url).href);
const stories = new Map(Array.from(choicePairs(), pair => [pair.label, pair]));
const routes = ['returned/DUAL/E3/stations', 'postern/Link-State/E3/stations', 'archive/DUAL/E3/stations'];

function checkLoans(image: Image) {
  const { evidence } = segment(image).journal;
  expect(evidence.filter(e => e.route === 'visit')).toEqual([]);
  const loans = evidence.filter(e => e.route === 'loan');
  expect(loans.every(e => e.roomId === e.sourceRoomId)).toBe(true);
  expect(loans.map(e => [e.roomId, e.stepId, e.layer])).toEqual([
    ['spec007:W03', 'gratuitous-reply', 2], ['spec007:W03', 'islands', 3],
    ['spec007:W04', 'span', 1], ['spec007:W04', 'meter', 1], ['spec007:W04', 'trunk', 2],
    ['spec007:W06', 'ppp', 3], ['spec007:W16', 'membership', 3],
  ]);
  const row = (step: string) => evidence.find(e => e.stepId === step)!;
  const proof = (ticket: number) => evidence.find(e => e.id === segment(image).proofs['spec007:X' + ticket])!;
  expect(row('span').fields).toEqual({ carrier: true });
  expect(row('meter').fields).toEqual({ receiveDbm: -12, reserveDb: 2 });
  expect(row('trunk').fields).toMatchObject({ vlan: 40, allowed: true, macLearned: true, gatewayARP: true });
  expect(proof(1).basisIds).toEqual(['span', 'meter', 'trunk'].map(step => row(step).id));
  expect(proof(1).fields).toMatchObject({ exchange: ['Discover', 'Offer', 'Request', 'ACK'], binding: '10.40.0.31' });
  expect(row('gratuitous-reply').fields).toEqual({ group: 30, mac: '0000.0c07.ac1e', ports: ['p1', 'p2'] });
  expect(proof(2).basisIds).toEqual([row('gratuitous-reply').id]);
  expect(proof(2).fields).toEqual({ before: '0000.0c07.ac1e', after: '0000.0c07.ac1e', active: 'Harriet' });
  expect(proof(3).fields).toEqual({ vlan: 30, arp: 'resolved', ttl: 64 });
  expect(proof(5).fields).toEqual({ atExpiry: ['router'], renewed: ['audience', 'router'] });
  expect(proof(8).fields).toEqual({ lcp: 'opened', ipcp: '203.0.113.30', pppoeMtu: 1492 });
  // X4, X6 and X7 have no earlier room. X6 must retain both families for E3.
  for (const ticket of [4, 6, 7]) expect(proof(ticket).route).toBe('field');
  expect(proof(6).basisIds).toEqual([row('tunnel-v4').id]);
  expect(segment(image).choices[verdict]?.ticketIds['spec007:X6']).toBe(proof(6).id);
}

function counterexamples(image: Image) {
  return Object.entries({
    trunk: { allowed: false }, 'gratuitous-reply': { ports: ['p1', 'p1'] }, islands: { arp: 'unanswered' },
    membership: { renewed: ['router'] }, ppp: { pppoeMtu: 1500 },
  }).map(([step, change]) => {
    const bad = structuredClone(image);
    const row = segment(bad).journal.evidence.find(e => e.route === 'loan' && e.stepId === step)!;
    Object.assign(row.fields, change);
    expect(read(bad), step).toMatchObject({ status: 'invalid', code: 'measurement' });
    return bad;
  });
}

describe('T072 · the eight tickets without a dependency on earlier purchases', () => {
  it.each(losses.map((loss, index) => ({ ...loss, route: routes[index]! })))(
    'preserves loan evidence and signs on Level 3 after losing $label', ({ rights, route }) => {
      const story = stories.get(route)!;
      const first = host(story.unsigned, all);
      first.update(rights);
      expect(first.access.play?.bindingId).toBe(accord);
      expect(first.access.canRequestSave).toBe(true);
      const h = host(story.verdict, rights);
      expect(h.access.play?.bindingId).toBe(verdict);
      checkLoans(h.image);
      for (const [room, ids] of [['W03', ['X2','X3']], ['W04', ['X1']], ['W06', ['X8']],
        ['W15', []], ['W18', []], ['W17', []], ['W23', []], ['W24', []], ['W16', ['X5']]] as const) {
        h.arrive(atlas('spec007:' + room));
        expect(h.access.play?.loanIds).toEqual(ids.map(id => 'spec007:' + id));
        expect(h.access.canRequestSave).toBe(true);
      }
      const invalid = rights.episode1 || rights.episode2 ? [] : counterexamples(h.image);
      const restored = roundTrip(first.image, h.image, { [accord]: story.accord, [verdict]: story.verdict }, invalid);
      expect(restored.episodes.spec001).toEqual(story.unsigned.episodes.spec001);
      expect(restored.episodes.spec002).toEqual(story.unsigned.episodes.spec002);
      expect(restored.notebook).toEqual(story.unsigned.notebook);
      expect(segment(restored)).toEqual(segment(story.verdict));
      checkLoans(restored);
      const fresh = host(restored, rights);
      fresh.arrive({ kind: 'resume' });
      expect(fresh.access.play?.loanIds).toEqual(['spec007:X5']);
      expect(fresh.access.canRequestSave).toBe(true);
    });
});

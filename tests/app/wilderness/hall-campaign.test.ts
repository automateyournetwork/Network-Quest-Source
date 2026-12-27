// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hallVisit } from '../../../src/app/wilderness/hall-visit.ts';
import type { HallAction } from '../../../src/app/wilderness/hall-trial.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { readDispatch } from '../../../src/state/wilderness/dispatch.ts';
import { wildernessAtlasView } from '../../../src/ui/wilderness/atlas.ts';
import deck from '../../fixtures/spec007/T012/cases.json' with { type: 'json' };
import { campaign, courierStart, read, rows, segment } from './hall-campaign.ts';

type Game = ReturnType<typeof campaign>;
type Hearing = Extract<HallAction, { type: 'tribunal' }>;
const reader = createWildernessImageReader();
const core = deck.cases.filter(c => c.scope === 'core' && c.kind !== 'authoring-error' && c.action.type === 'tribunal');
const action = (id: string) => core.find(c => c.id === 'NW05.' + id)!.action as Hearing;
const pass = action('pass');
const sample = (name: string) => read(JSON.parse(readFileSync(
  'specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8')));
function arrive(source?: WildernessSnapshot) {
  const game = campaign(source);
  game.bridge();
  return game;
}
function open(game: Game) {
  const visit = hallVisit(game);
  if (!visit) throw Error('Unexpected Hall refusal');
  return visit;
}
function play(visit: ReturnType<typeof open>, hearing: Hearing) {
  for (const step of hearing.steps) {
    const result = visit.advance(hearing.board, step);
    if (!result) throw Error('Unexpected step refusal');
    if (result.outcome === 'rejected') break;
  }
  return visit.result;
}
const mark = (game: Game) => wildernessAtlasView(game.current())?.marks.find(m => m.roomId === 'spec007:W05');

describe('T157 · The Last Courier', () => {
  const courier = action('courier');
  it('keeps the C12 source but leaves O05 outstanding through refusal, preparation and release', () => {
    const game = arrive(courierStart()), before = game.current(), visit = open(game);
    const { origin, runId } = before.episodes.spec007.activeRun!;
    const page = () => readDispatch(visit.dispatchSource!)!.current;
    expect(page()).toMatchObject({ runId, origin, fieldwork: { objectiveId: 'spec007:O05', proofId: null } });
    expect(visit.advance(courier.board, courier.steps[1]!)).toMatchObject({ dispatch: 'held', sent: [] });
    expect(visit.dispatchSource).toBe(before);
    visit.retry(false);
    expect(visit.advance(courier.board, courier.steps[0]!)).toMatchObject({ outcome: 'prepared', sent: [] });
    expect(page().fieldwork.proofId).toBeNull();
    expect(visit.advance(courier.board, courier.steps[1]!)).toMatchObject({ dispatch: 'released', sent: ['letter'] });
    expect(visit.dispatchSource).toBe(before);
    expect(play(visit, { ...courier, steps: courier.steps.slice(2) }).proof).toBe('spec007:O05');
    const proofId = rows(game.current()).at(-1)!.id;
    expect(visit.dispatchSource).toBe(game.current());
    expect(page()).toMatchObject({ runId, origin, fieldwork: { proofId }, accord: null, verdict: null });
    game.move('walk', 'W07');
    expect(visit.dispatchSource).toBeNull();
    game.move('atlas', 'W05');
    expect(page().fieldwork.proofId).toBe(proofId);
    game.state.allowed = false;
    expect(visit.dispatchSource).toBeNull();
    game.state.allowed = true;
    visit.dispose();
    expect(visit.dispatchSource).toBeNull();
    expect(game.state.installs).toBe(1);
  });
  it('keeps the retained preparation and old report separate after Return to the Observatory', () => {
    const game = campaign(sample('returned'));
    game.move('atlas', 'W05');
    const visit = open(game), page = readDispatch(visit.dispatchSource!)!;
    expect(page.current).toMatchObject({ segmentNumber: 2, accord: null, verdict: null });
    expect(page.history[0]).toMatchObject({ segmentNumber: 1, verdict: { option: 'spec007:EW-E4' },
      fieldwork: { proofId: segment(game.current()).proofs['spec007:O05'] } });
    expect(visit.advance(courier.board, courier.steps[1]!)).toBeNull();
    expect(game.state.installs).toBe(0);
  });
  it('refuses a switched image during preparation and a substituted receipt after filing', () => {
    const game = arrive(courierStart()), visit = open(game);
    visit.advance(courier.board, courier.steps[0]!);
    game.state.snapshot = arrive(courierStart()).current();
    expect(visit.dispatchSource).toBeNull();
    expect(visit.advance(courier.board, courier.steps[1]!)).toBeNull();
    const fresh = open(game);
    play(fresh, courier);
    const earned = game.current();
    for (const field of ['adventure', 'run', 'segment', 'proof', 'origin']) {
      const copy = structuredClone(earned), run = copy.episodes.spec007.activeRun!;
      if (field === 'adventure') Object.assign(copy, { adventureId: sample('minimum').adventureId });
      if (field === 'run') Object.assign(run, { runId: crypto.randomUUID() });
      if (field === 'segment') Object.assign(run.activeSegment, { segmentId: crypto.randomUUID() });
      if (field === 'proof') {
        const id = crypto.randomUUID();
        Object.assign(rows(copy).at(-1)!, { id });
        Object.assign(run.activeSegment.proofs, { 'spec007:O05': id });
      }
      if (field === 'origin') Object.assign(run.origin, { leadId: crypto.randomUUID() });
      game.state.snapshot = copy;
      expect(fresh.dispatchSource, field).toBeNull();
    }
    expect(game.state.installs).toBe(1);
  });
  it.each(['minimum', 'postern', 'archive', 'compact'])('does not issue a courier letter on %s', name => {
    const game = arrive(sample(name)), visit = open(game);
    expect(visit.dispatchSource).toBeNull();
    expect(play(visit, pass).proof).toBe('spec007:O05');
    expect(visit.dispatchSource).toBeNull();
  });
});

describe('T109 · the admitted Routing Tribunal', () => {
  it('requires a playable W05 arrival and a verified bridge', () => {
    const game = campaign();
    game.move('walk', 'W03');
    game.move('walk', 'W04');
    expect(game.access.travel.begin({ kind: 'walk', roomId: 'spec007:W05' })).toMatchObject({ ok: false, message: expect.stringContaining('O04') });
    expect(hallVisit(game)).toBeNull();
    const arrived = arrive();
    arrived.state.allowed = false;
    expect(arrived.access.visit('spec007:W05')).toBe(true);
    expect(hallVisit(arrived)).toBeNull();
    arrived.access.leave();
    expect(hallVisit(arrived)).toBeNull();
    expect(mark(arrived)).toBeUndefined();
  });
  it.each(core)('$id earns only the measurements exposed by play', c => {
    const courier = c.initial.origin === 'IC-E2';
    const game = arrive(courier ? courierStart() : undefined);
    const before = game.current(), original = JSON.stringify(before);
    const visit = open(game);
    expect(mark(game)).toBeUndefined();
    if (c.initial.attempt === 2) {
      expect(play(visit, action('lower-ad')).outcome).toBe('rejected');
      expect(visit.retry(false)?.attempt).toBe(2);
    }
    const hearing = c.action as Hearing;
    const result = play(visit, hearing);
    expect(result).toMatchObject({ outcome: c.expected.outcome, sent: c.expected.residual.sent,
      dispatch: c.expected.residual.dispatch, proof: c.expected.residual.proof, reason: c.expected.reason ?? null });
    expect(JSON.stringify(before)).toBe(original);
    if (c.expected.outcome !== 'accepted') {
      expect(game.current()).toBe(before);
      expect(visit.advance(pass.board, pass.steps[0]!)).toBeNull();
      expect(game.state.installs).toBe(0);
      return;
    }
    const after = game.current(), evidence = rows(after), proof = evidence.at(-1)!;
    expect(read(after)).toEqual(after);
    expect(game.state.installs).toBe(1);
    expect(after.episodes.spec001).toEqual(before.episodes.spec001);
    expect(after.episodes.spec002).toEqual(before.episodes.spec002);
    expect(after.outcomeHistory).toEqual(before.outcomeHistory);
    expect(after.episodes.spec007.collection).toEqual(before.episodes.spec007.collection);
    expect(segment(after).proofs).toEqual({ ...segment(before).proofs, 'spec007:O05': proof.id });
    expect(evidence).toHaveLength(courier ? 8 : 7);
    if (courier) expect(evidence[0]).toMatchObject({ kind: 'observed', stepId: 'courier.prepared', atMs: 0,
      fields: { prefix: '198.51.100.0/25', destination: '198.51.100.7', nextHop: '203.0.113.10',
        src: '02:00:00:05:00:09', dst: '02:00:00:05:00:0a' } });
    const frames = c.expected.events.filter(e => e.type === 'frame.sent');
    const routes = c.expected.events.filter(e => e.type === 'fib.selected');
    for (const [index, frame] of frames.entries()) {
      const route = routes[index]!;
      if (!('prefix' in route && 'interface' in frame && 'dst' in frame && 'ttl' in frame && 'packet' in frame)) throw Error('Invalid deck');
      const row = evidence[index + Number(courier)]!;
      expect(row).toMatchObject({ kind: 'observed', modelId: 'spec007:NW05', observer: 'R5', vrf: 'HALL',
        stepId: 'hall-base-' + c.initial.attempt + '-' + (index + 1) + '#15', atMs: index + 1, attempt: c.initial.attempt,
        fields: { mac: frame.dst, port: frame.interface, ttl: frame.ttl, prefix: route.prefix } });
    }
    expect(proof).toMatchObject({ stepId: 'tribunal', basisIds: evidence.slice(0, -1).map(e => e.id),
      fields: { source: 'static', equalPaths: hearing.board.members, connected: hearing.board.connected } });
    expect(mark(game)).toMatchObject({ name: 'Settlement lit', text: expect.stringContaining('OSPF') });
    expect(visit.advance(pass.board, pass.steps[0]!)).toBeNull();
    expect(visit.retry(false)).toBeNull();
    expect(game.state.installs).toBe(1);
  });
  it.each(['archive', 'compact', 'postern', 'replayed'])('preserves %s origin and permits ordinary dispatch', name => {
    const game = arrive(sample(name));
    const before = game.current().episodes.spec007;
    expect(play(open(game), pass).proof).toBe('spec007:O05');
    expect(game.current().episodes.spec007.activeRun!.origin).toEqual(before.activeRun!.origin);
    expect(game.current().episodes.spec007.archivedRuns).toEqual(before.archivedRuns);
    expect(rows(game.current())).toHaveLength(7);
  });
  it('keeps courier preparation, withdrawal and optional cost 21 separate from credit', () => {
    const game = arrive(courierStart()), before = game.current(), visit = open(game);
    const courier = action('courier');
    expect(visit.advance(courier.board, courier.steps[0]!)).toMatchObject({ outcome: 'prepared', records: [] });
    expect(game.current()).toBe(before);
    visit.dispose();
    expect(visit.advance(courier.board, courier.steps[1]!)).toBeNull();
    const fresh = open(game);
    expect(fresh.advance(courier.board, courier.steps[1]!)).toMatchObject({ outcome: 'rejected', sent: [] });
    expect(fresh.retry(true)?.configuration).toBe('unequal');
    expect(fresh.advance(null, { type: 'predict-send', packet: 'letter', route: 'right', prefix: '198.51.100.0/25',
      reason: 'lower-ospf-cost', adjacency: 'a26' })).toMatchObject({ outcome: 'accepted', proof: null });
    expect(game.current()).toBe(before);
    expect(fresh.retry(false)?.attempt).toBe(3);
    expect(play(fresh, courier).proof).toBe('spec007:O05');
    expect(rows(game.current()).every(row => row.attempt === 3 && row.configuration === 'base')).toBe(true);
  });
  it('keeps the first board through a held courier, including a wrong source', () => {
    const game = arrive(courierStart()), visit = open(game), courier = action('courier');
    const board = { ...courier.board, winner: 'b24' };
    expect(visit.advance(board, courier.steps[0]!)?.outcome).toBe('prepared');
    board.winner = 's24';
    expect(visit.advance(courier.board, courier.steps[1]!)).toMatchObject({ outcome: 'rejected', reason: 'static-beats-ebgp-same-prefix' });
    expect(game.state.installs).toBe(0);
  });
  it.each(['pending', 'rights', 'dispose', 'moved', 'replace', 'segment', 'refused'])('refuses a %s final dispatch', fault => {
    const game = arrive(), visit = open(game);
    play(visit, { ...pass, steps: pass.steps.slice(0, 5) });
    expect(game.state.installs).toBe(0);
    if (fault === 'pending') expect(game.access.travel.begin({ kind: 'walk', roomId: 'spec007:W06' }).ok).toBe(true);
    if (fault === 'rights') game.state.allowed = false;
    if (fault === 'dispose') visit.dispose();
    if (fault === 'moved') game.move('walk', 'W07');
    if (fault === 'replace') game.state.snapshot = structuredClone(game.current());
    if (fault === 'segment') {
      const image = structuredClone(game.current());
      Object.assign(segment(image), { segmentId: crypto.randomUUID() });
      game.state.snapshot = read(image);
    }
    if (fault === 'refused') game.replace = () => false;
    expect(visit.advance(pass.board, pass.steps[5]!)).toBeNull();
    expect(visit.result.proof).toBeNull();
    expect(mark(game)).toBeUndefined();
    expect(game.state.installs).toBe(0);
  });
  it('cancels a departure, visits both branches and reads back the same proof after Atlas travel', () => {
    const game = arrive(), visit = open(game);
    play(visit, { ...pass, steps: pass.steps.slice(0, 5) });
    const trip = game.access.travel.begin({ kind: 'walk', roomId: 'spec007:W06' });
    if (!trip.ok) throw Error(trip.reason);
    expect(trip.finish('cancelled').ok).toBe(false);
    expect(visit.advance(pass.board, pass.steps[5]!)?.proof).toBe('spec007:O05');
    const earned = rows(game.current());
    for (const code of ['W06', 'W07', 'W04']) {
      game.move('walk', code);
      game.move('atlas', 'W05');
      const review = open(game);
      expect(review.result.records).toEqual(visit.result.records);
      expect(review.advance(pass.board, pass.steps[0]!)).toBeNull();
      expect(rows(game.current())).toEqual(earned);
    }
    expect(game.state.installs).toBe(1);
  });
  it('reopens the retained IC-E2 ruling in its original segment', () => {
    const game = campaign(sample('returned'));
    game.move('atlas', 'W05');
    expect(rows(game.current())).toHaveLength(0);
    const visit = open(game);
    expect(visit.result).toMatchObject({ outcome: 'accepted', proof: 'spec007:O05', dispatch: 'released' });
    expect(visit.result.records).toHaveLength(6);
    expect(visit.retry(false)).toBeNull();
    expect(game.state.installs).toBe(0);
  });
  it('checks the same played bytes in the native client and PHP readers', () => {
    const inputs: Buffer[] = [];
    for (const id of ['pass', 'mask-retry', 'courier']) {
      const courier = id === 'courier';
      const game = arrive(courier ? courierStart() : undefined), visit = open(game);
      if (id === 'mask-retry') {
        play(visit, action('lower-ad'));
        visit.retry(false);
      }
      play(visit, action(id));
      const earned = game.current();
      inputs.push(Buffer.from(JSON.stringify(earned)));
      for (const patch of [
        { fields: { source: 'ebgp', equalPaths: ['left', 'right'], connected: '203.0.113.4/30' } },
        { basisIds: rows(earned).slice(1, -1).map(row => row.id) },
        { basisIds: rows(earned).slice(0, -1).map(row => row.id).reverse() }, { attempt: 3 },
      ]) {
        const wrong = structuredClone(earned);
        Object.assign(rows(wrong).at(-1)!, patch);
        inputs.push(Buffer.from(JSON.stringify(wrong)));
      }
      const wrong = structuredClone(earned);
      Object.assign(rows(wrong)[0]!.fields, courier ? { dst: '02:00:00:05:00:1a' } : { ttl: 62 });
      inputs.push(Buffer.from(JSON.stringify(wrong)));
    }
    const expected = inputs.map(data => {
      const result = reader.readNative(data);
      return result.status === 'invalid' ? result.code : result.status;
    });
    expect(expected.map(s => s === 'ready')).toEqual(inputs.map((_, i) => i % 6 === 0));
    const output = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php', ['tests/state/wilderness/campaign-parity.php'], {
      input: inputs.map(data => data.toString('base64')).join('\n') + '\n', encoding: 'utf8',
      env: { LANG: 'C', LC_ALL: 'C' }, timeout: 30_000 });
    expect(output.trim().split('\n').map(line => JSON.parse(line)[0])).toEqual(expected);
  });
});

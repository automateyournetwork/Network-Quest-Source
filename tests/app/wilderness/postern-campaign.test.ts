// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { prepareDeadLetter } from '../../../src/app/wilderness/entry.ts';
import { posternArpCard, posternVisit } from '../../../src/app/wilderness/postern-visit.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { createWildernessAccess } from '../../../src/state/wilderness/access.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { readDispatch } from '../../../src/state/wilderness/dispatch.ts';
import { beginFieldwork } from '../../../src/state/wilderness/fieldwork.ts';
import { inspectDeadLetter, preparePostern, preparePosternReturn } from '../../../src/state/wilderness/postern.ts';
import { moveWilderness, worldLocation } from '../../../src/state/wilderness/run.ts';
import deck from '../../fixtures/spec007/T008/cases.json' with { type: 'json' };
import records from '../../fixtures/spec007/T052/records.json' with { type: 'json' };

const reader = createWildernessImageReader();
const sample = (name: string): WildernessSnapshot => JSON.parse(
  readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const read = (input: unknown) => {
  const result = reader.read(Buffer.from(JSON.stringify(input)));
  if (result.status !== 'ready') throw Error(result.status);
  return result.snapshot;
};
const ids = { runId: crypto.randomUUID(), segmentId: crypto.randomUUID() };
const run = (s: WildernessSnapshot) => s.episodes.spec007.activeRun!;
const segment = (s: WildernessSnapshot) => run(s).activeSegment;
const card = (name: string) => deck.cases.find(c => c.id === 'NW01.' + name)!;
function host(initial: WildernessSnapshot) {
  const state = { snapshot: initial, installs: 0 };
  const access = createWildernessAccess(() => ({ snapshot: state.snapshot, activity: worldLocation(state.snapshot)!.safeState }),
    () => ({}));
  return {
    state, access, current: () => state.snapshot,
    replace(expected: WildernessSnapshot, next: WildernessSnapshot) {
      if (state.snapshot !== expected) return false;
      state.snapshot = next;
      state.installs++;
      return true;
    },
  };
}
function arrive(route: string) {
  if (route === 'span' || route === 'courier') {
    const city = read(records[route]);
    const arrival = preparePostern(city, worldLocation(city)!.safeState, ids);
    if (!arrival.ok) throw Error(arrival.reason);
    return arrival.snapshot;
  }
  if (route === 'archive' || route === 'compact') {
    const { episodes, ...rest } = sample(route);
    const image = { ...rest, episodeId: episodes.spec007.earlierEpisodeId,
      episodes: { ...episodes, spec007: { ...episodes.spec007, activeRun: null } } };
    const offer = inspectDeadLetter(image);
    if (!offer.ok) throw Error(offer.message);
    const arrival = prepareDeadLetter(image, worldLocation(image)!.safeState, offer, ids);
    if (!arrival.ok) throw Error(arrival.message);
    return arrival.snapshot;
  }
  return read(sample(route));
}
const send = (name = 'direct') => ({ type: 'dispatch' as const,
  prediction: card(name).action.steps!.find(step => step.type === 'prepare-envelope')!.prediction! });
const register = { type: 'hand-over' as const, sender: '192.0.2.31', gateway: '192.0.2.1' };
const choice = (copy: boolean) => ({ oldReceipt: copy ? 'prior service only' : '', transmission: 'fresh isolated test' });
const resolve = { type: 'resolve', nextHop: '203.0.113.2' } as const;
function exercise(campaign: ReturnType<typeof host>) {
  const visit = posternVisit(campaign);
  if (!visit) throw Error('entry refused');
  return visit;
}
function release(visit: ReturnType<typeof exercise>) {
  const archive = visit.origin.kind === 'dead-letter' ? choice(visit.origin.letter === 'copy') : undefined;
  expect(visit.advance({ type: 'look' })?.phase).toBe('inspected');
  expect(visit.advance({ ...register, ...archive })?.phase).toBe('opened');
  expect(visit.advance(resolve)?.phase).toBe('opened');
  expect(visit.advance(send())?.phase).toBe('opened');
  expect(visit.advance({ type: 'ask-remote' })?.phase).toBe('refused');
  expect(visit.advance(resolve)?.phase).toBe('resolved');
}

describe('T157 · The Dead Letter', () => {
  it.each(['archive', 'compact'])('separates %s from the fresh field test before handover', route => {
    const initial = arrive(route), game = host(initial), visit = exercise(game);
    const copy = route === 'archive', records = choice(copy);
    const page = () => readDispatch(visit.dispatchSource!)!.current;
    expect(page()).toMatchObject({ origin: run(initial).origin, fieldwork: { objectiveId: 'spec007:O01', proofId: null } });
    expect(visit.separateRecords(records)).toBeNull();
    for (const wrong of [choice(!copy), { ...records, transmission: 'live through city' }]) {
      visit.advance({ type: 'look' });
      expect(visit.separateRecords(wrong)).toMatchObject({ phase: 'failed', maxIndex: null });
      expect(visit.archiveError).toBe(wrong.oldReceipt !== records.oldReceipt ? 'oldReceipt' : 'transmission');
      expect(visit.advance(register)?.phase).toBe('failed');
      expect(visit.retry()?.phase).toBe('waiting');
      expect(visit.recordsSeparated).toBe(false);
      expect(game.current()).toBe(initial);
    }
    visit.advance({ type: 'look' });
    expect(visit.separateRecords(records)).toMatchObject({ phase: 'inspected', maxIndex: null });
    expect(visit.recordsSeparated).toBe(true);
    expect(visit.advance(register)?.phase).toBe('opened');
    visit.advance({ type: 'ask-remote' });
    visit.advance(resolve);
    expect(game.current()).toBe(initial);
    expect(visit.advance(send())?.phase).toBe('proven');
    const filed = game.current(), rows = segment(filed).journal.evidence;
    expect(rows[0]?.fields['letter']).toBe(copy ? 'copy' : 'example');
    expect(page()).toMatchObject({ origin: run(initial).origin, fieldwork: { proofId: rows.at(-1)!.id } });
    expect(rows.every(row => row.attempt === 3)).toBe(true);
    expect(preparePosternReturn(filed, 'stable-exploration')).toMatchObject({ ok: false, reason: 'shutdown' });
    expect(game.state.installs).toBe(1);
    expect(filed.episodes.spec002).toEqual(initial.episodes.spec002);
    expect(filed.episodes.spec001).toEqual(initial.episodes.spec001);
  });
  it.each(['archive', 'minimum'])('checks the live attempt and exact earned proof when reopening Gary’s %s log', route => {
    const game = host(arrive(route)), stale = exercise(game);
    stale.advance({ type: 'look' });
    game.state.snapshot = structuredClone(game.current());
    expect(stale.dispatchSource).toBeNull();
    expect(stale.separateRecords(choice(true))).toBeNull();
    expect(stale.advance(register)).toBeNull();
    const visit = exercise(game);
    release(visit);
    visit.advance(send());
    const earned = game.current();
    for (const field of ['adventure', 'run', 'segment', 'proof', 'origin']) {
      const copy = structuredClone(earned);
      if (field === 'adventure') Object.assign(copy, { adventureId: crypto.randomUUID() });
      if (field === 'run') Object.assign(run(copy), { runId: crypto.randomUUID() });
      if (field === 'segment') Object.assign(segment(copy), { segmentId: crypto.randomUUID() });
      if (field === 'proof') {
        const id = crypto.randomUUID();
        Object.assign(segment(copy).journal.evidence.at(-1)!, { id });
        Object.assign(segment(copy).proofs, { 'spec007:O01': id });
      }
      if (field === 'origin') Object.assign(run(copy).origin, route === 'archive'
        ? { leadId: crypto.randomUUID() } : run(arrive('archive')).origin);
      game.state.snapshot = copy;
      expect(visit.dispatchSource, field).toBeNull();
    }
    game.state.snapshot = read(earned);
    expect(visit.dispatchSource).toBe(game.current());
    expect(game.access.travel.begin({ kind: 'walk', roomId: 'spec007:W02' }).ok).toBe(true);
    expect(visit.dispatchSource).toBeNull();
    expect(game.state.installs).toBe(1);
  });
  it('clears the separated records on a TTL retry and retires the old desk on disposal', () => {
    const game = host(arrive('compact')), visit = exercise(game);
    release(visit);
    expect(visit.advance(send('ttl-kept'))?.phase).toBe('failed');
    expect(readDispatch(visit.dispatchSource!)?.current.fieldwork.proofId).toBeNull();
    visit.retry();
    expect(visit.recordsSeparated).toBe(false);
    visit.advance({ type: 'look' });
    expect(visit.advance(register)?.phase).toBe('failed');
    expect(visit.archiveError).toBe('oldReceipt');
    visit.dispose();
    expect(visit.dispatchSource).toBeNull();
    expect(visit.retry()).toBeNull();
    expect(visit.advance(register)).toBeNull();
    expect(game.state.installs).toBe(1);
  });
  it.each(['minimum', 'span', 'courier'])('keeps the archive desk off %s', route => {
    const game = host(arrive(route)), visit = exercise(game);
    expect(visit.dispatchSource).toBe(route === 'minimum' ? game.current() : null);
    visit.advance({ type: 'look' });
    expect(visit.separateRecords(choice(true))).toBeNull();
    expect(visit.advance(register)?.phase).toBe('opened');
  });
});

describe('T157 · The Blank Atlas', () => {
  it.each(['minimum', 'replayed'])('keeps the %s supplied page separate from all city filings', route => {
    const initial = arrive(route), game = host(initial), visit = exercise(game);
    const page = () => readDispatch(visit.dispatchSource!)!;
    expect(page().current).toMatchObject({ origin: { kind: 'direct' }, runId: run(initial).runId,
      historical: route === 'replayed', fieldwork: { roomId: 'spec007:W01', proofId: null } });
    expect(page().history).toEqual([]);
    visit.advance({ type: 'look' });
    for (const entry of [choice(true), choice(false), { transmission: 'live through city' }]) {
      expect(visit.advance({ ...register, ...entry })).toBeNull();
      expect(visit.state).toMatchObject({ phase: 'inspected', maxIndex: null });
    }
    release(visit);
    expect(page().current.fieldwork.proofId).toBeNull();
    expect(game.current()).toBe(initial);
    expect(visit.advance(send())?.phase).toBe('proven');
    const filed = game.current(), evidence = segment(filed).journal.evidence;
    expect(evidence.map(row => row.fields)).toMatchObject([
      { sender: '192.0.2.31', gateway: '192.0.2.1', letter: 'supplied' },
      { remote: '198.51.100.7' }, { nextHop: '203.0.113.2', mac: '02:00:00:00:30:02' },
      { source: '192.0.2.31', destination: '198.51.100.7', ttl: 63 },
    ]);
    expect(page().current.fieldwork.proofId).toBe(evidence.at(-1)!.id);
    expect(page().current.origin).toEqual({ kind: 'direct' });
    expect(page().current.verdict).toBeNull();
    expect(filed.outcomeHistory).toEqual(initial.outcomeHistory);
    for (const realm of ['spec001', 'spec002'] as const) expect(filed.episodes[realm]).toEqual(initial.episodes[realm]);
    expect(preparePosternReturn(filed, 'stable-exploration').ok).toBe(false);
    expect(game.state.installs).toBe(1);
    visit.dispose();
    expect(visit.dispatchSource).toBeNull();
  });
  it('accepts only the sender and gateway pair in the reviewed first-hop example', () => {
    const destination = send().prediction.destinationIp;
    const addresses = [register.sender, register.gateway, destination, resolve.nextHop];
    for (const sender of addresses) for (const gateway of addresses) {
      const initial = arrive('minimum'), game = host(initial), visit = exercise(game);
      visit.advance({ type: 'look' });
      const correct = sender === register.sender && gateway === register.gateway;
      const next = visit.advance({ type: 'hand-over', sender, gateway });
      expect(next?.phase).toBe(correct ? 'opened' : 'failed');
      if (!correct) {
        expect(next?.errors).toEqual([sender === register.sender ? 'gateway' : 'sender']);
        expect(next?.maxIndex).toBeNull();
        expect(visit.retry()?.phase).toBe('waiting');
      }
      expect(readDispatch(visit.dispatchSource!)!.current.fieldwork.proofId).toBeNull();
      expect(game.current()).toBe(initial);
      expect(game.state.installs).toBe(0);
    }
  });
});

describe('T102 · live campaign evidence', () => {
  it.each([
    ['span','spare','original'], ['courier','courier','original'], ['archive','retained','copy'],
    ['compact','supplied','example'], ['minimum','direct','supplied'], ['replayed','direct','supplied'],
  ] as const)('%s → %s', (route, name, label) => {
    const source = arrive(route), game = host(source);
    const visit = exercise(game);
    const before = JSON.stringify(source);
    expect(visit.letter).toBe(label);
    expect(visit.state.trial.firstFrame.bytes).toEqual([...Buffer.from(deck.evidence.frames.arrival.replaceAll(' ', ''), 'hex')]);
    release(visit);
    expect(game.current()).toBe(source);
    const outcome = visit.advance(send(name));
    expect(outcome?.phase).toBe('proven');
    expect(outcome?.trial.lastFrame.bytes).toEqual([...Buffer.from(deck.evidence.frames.departure.replaceAll(' ', ''), 'hex')]);
    const next = game.current();
    expect(read(next)).toEqual(next);
    const { proofs, journal } = segment(next);
    const evidence = journal.evidence;
    expect(evidence.map(row => row.stepId)).toEqual(['register', 'seal.refused', 'postern-1#16', 'postern-1#18']);
    expect(evidence[0]!.fields['letter']).toBe(label);
    expect(evidence.at(-1)!.basisIds).toEqual(evidence.slice(0,3).map(row => row.id));
    expect(proofs).toEqual({ 'spec007:O01': evidence.at(-1)!.id });
    expect(next.episodes.spec002).toEqual(source.episodes.spec002);
    expect(next.episodes.spec001).toEqual(source.episodes.spec001);
    expect(next.episodes.spec007.archivedRuns).toEqual(source.episodes.spec007.archivedRuns);
    expect(next.outcomeHistory).toEqual(source.outcomeHistory);
    expect(JSON.stringify(source)).toBe(before);
    visit.advance(send());
    const revisit = exercise(game);
    expect(revisit.state.phase).toBe('proven');
    revisit.advance(send('ttl-kept'));
    expect(game.state.installs).toBe(1);
    const back = preparePosternReturn(next, 'stable-exploration');
    if (route === 'span' || route === 'courier') {
      if (!back.ok) throw Error(back.reason);
      expect(preparePostern(back.snapshot, back.destination.activity)).toMatchObject({ ok: true, snapshot: next });
    } else expect(back.ok).toBe(false);
  });
  it.each(['false-receipt', 'sealed-city'])('rejects %s before sending', name => {
    const game = host(arrive(name === 'false-receipt' ? 'compact' : 'archive')), visit = exercise(game);
    visit.advance({ type: 'look' });
    const attempt = card(name).action.steps![0]!;
    if (!('oldReceipt' in attempt && 'transmission' in attempt)) throw Error(name);
    expect(visit.advance({ ...register, oldReceipt: attempt.oldReceipt ?? '', transmission: attempt.transmission! }))
      .toMatchObject({ phase: 'failed', maxIndex: null });
    expect(game.state.installs).toBe(0);
  });
  it('keeps failed TTL evidence stale, requires another refusal and cannot combine attempts', () => {
    const game = host(arrive('minimum')), visit = exercise(game);
    release(visit);
    expect(visit.advance(send('ttl-kept'))?.phase).toBe('failed');
    expect(segment(game.current()).proofs).toEqual({});
    expect(segment(game.current()).journal.evidence.at(-1)?.kind).toBe('failed');
    expect(visit.retry()?.trial.attempt).toBe(2);
    release(visit);
    expect(visit.advance(send('retry'))?.phase).toBe('proven');
    const rows = segment(game.current()).journal.evidence;
    expect(rows.filter(row => row.attempt === 1).every(row => row.staleReason === 'retry')).toBe(true);
    expect(rows.find(row => row.kind === 'retry')?.fields).toEqual({ previousAttempt: 1 });
    expect(rows.at(-1)?.basisIds).toEqual(rows.filter(row => row.attempt === 2 && row.kind === 'observed').map(row => row.id));
  });
  it.each(['missing', 'wrong', 'old', 'run', 'segment', 'scenic', 'changed', 'busy', 'cas'])('blocks %s evidence', fault => {
    const source = arrive(fault === 'scenic' ? 'span' : 'minimum'), game = host(source), visit = exercise(game);
    release(visit);
    if (fault === 'missing' || fault === 'wrong' || fault === 'old') {
      const work = beginFieldwork(game, 'spec007:W01');
      if (!work.ok) throw Error('unexpected refusal');
      const fields = { arrivingDestinationMac: '02:00:00:00:10:01', departingSourceMac: '02:00:00:00:30:01',
        departingDestinationMac: '02:00:00:00:30:02', source: '192.0.2.31', destination: '198.51.100.7', ttl: 63 };
      const attempt = fault === 'old' ? 2 : 1;
      const result = work.submit([
        { stepId: 'register', kind: 'observed', fields: { sender: register.sender, gateway: register.gateway, letter: 'supplied' } },
        ...(fault === 'missing' ? [] : [{ stepId: 'seal.refused', kind: 'observed' as const, fields: { remote: '198.51.100.7' } }]),
        { stepId: 'postern-1#16', kind: 'observed', fields: { nextHop: '203.0.113.2', mac: '02:00:00:00:30:02' } },
        { stepId: 'postern-1#18', kind: 'proof', fields: { ...fields, ttl: fault === 'wrong' ? 64 : 63 },
          basis: ['register', 'seal.refused', 'postern-1#16'] },
      ], attempt);
      expect(result.ok).toBe(false);
    } else {
      if (fault === 'run' || fault === 'segment') {
        const now = structuredClone(source);
        Object.assign(fault === 'run' ? run(now) : segment(now), { [fault + 'Id']: crypto.randomUUID() });
        game.state.snapshot = read(now);
      } else if (fault === 'scenic') {
        expect(game.access.visit('spec002:C12')).toBe(true);
        expect(posternVisit(game)).toBeNull();
      } else if (fault === 'busy') {
        expect(game.access.travel.begin({ kind: 'walk', roomId: 'spec007:W02' }).ok).toBe(true);
      } else if (fault === 'cas') game.replace = () => false;
      else game.state.snapshot = structuredClone(source);
      expect(visit.advance(send())).toBeNull();
    }
    expect(game.state.installs).toBe(0);
    expect(segment(game.current()).proofs).toEqual({});
  });
  it('releases Gary’s dynamic ARP card only after resolution without refreshing his cache', () => {
    const game = host(arrive('minimum')), visit = exercise(game);
    expect(posternArpCard(visit.state)).toBeNull();
    release(visit);
    const cardEvent = card('read-cache').expected.events.find(e => e.type === 'arp.card');
    expect(posternArpCard(visit.state)).toEqual(cardEvent);
    expect(posternArpCard(visit.state)).toEqual(cardEvent);
    expect(game.state.installs).toBe(0);
  });
  it('does not reopen a retired trial through Retry on a newer image', () => {
    const game = host(arrive('minimum')), visit = exercise(game);
    release(visit);
    expect(visit.advance(send('ttl-kept'))?.phase).toBe('failed');
    game.state.snapshot = structuredClone(game.current());
    expect(visit.retry()).toBeNull();
    expect(game.state.installs).toBe(1);
  });
  it('passes real observations through both policy readers and rejects altered terminal or missing rows', () => {
    const images: WildernessSnapshot[] = [];
    const verdicts: string[] = [];
    for (const route of ['span','courier','archive','compact','minimum','replayed']) {
      const game = host(arrive(route)), visit = exercise(game);
      release(visit);
      visit.advance(send('ttl-kept'));
      images.push(game.current());
      visit.retry();
      release(visit);
      visit.advance(send());
      const earned = game.current();
      const missing = structuredClone(earned), wrong = structuredClone(earned);
      Object.assign(segment(missing).journal.evidence.at(-1)!, { basisIds: segment(earned).journal.evidence.at(-1)!.basisIds.slice(1) });
      Object.assign(segment(wrong).journal.evidence.at(-1)!.fields, { ttl: 64 });
      images.push(earned, missing, wrong);
      verdicts.push('ready','ready','measurement','measurement');
    }
    const bytes = images.map(s => Buffer.from(JSON.stringify(s)));
    expect(bytes.map(data => {
      const read = reader.readNative(data);
      return read.status === 'invalid' ? read.code : read.status;
    })).toEqual(verdicts);
    const php = spawnSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d', 'auto_prepend_file=', '-d', 'auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'], {
      input: bytes.map(data => data.toString('base64')).join('\n') + '\n',
      encoding: 'utf8', env: { LANG: 'C', LC_ALL: 'C' }, timeout: 30_000,
    });
    expect(php.status, php.stderr).toBe(0);
    expect(php.stdout.trim().split('\n').map(line => JSON.parse(line)[0])).toEqual(verdicts);
  }, 35_000);
  it('keeps an inherited proof and refuses an altered service receipt or wrong room', () => {
    const old = sample('returned');
    const walked = moveWilderness(old, run(old).safeState, 'atlas', 'spec007:W01');
    if (!walked.ok) throw Error(walked.reason);
    const game = host(walked.snapshot);
    expect(exercise(game).state.phase).toBe('proven');
    expect(game.current()).toBe(walked.snapshot);
    expect(posternVisit(host(old))).toBeNull();
    const broken = structuredClone(arrive('span'));
    Object.assign(broken.episodes.spec002.activeRun.journal.evidence.at(-1)!.fields, { frame: '00' });
    expect(posternVisit(host(broken))).toBeNull();
  });
});

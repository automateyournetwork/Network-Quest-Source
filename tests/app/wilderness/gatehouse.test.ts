// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gatehouseVisit } from '../../../src/app/wilderness/gatehouse-visit.ts';
import type { GateAnswer } from '../../../src/domain/network/fhrp.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { createWildernessAccess } from '../../../src/state/wilderness/access.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { moveWilderness, worldLocation } from '../../../src/state/wilderness/run.ts';
import { beginTicketFieldwork, type TicketReading } from '../../../src/state/wilderness/ticket-fieldwork.ts';

const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const sample = (name: string): WildernessSnapshot =>
  json('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json');
const room = 'spec007:W03', ticket = 'spec007:X2', objective = 'spec007:O03';
const deck = json('tests/fixtures/spec007/T010/cases.json');
const trial = (name: string) => deck.cases.find((x: { id: string }) => x.id === 'NW03.gate.' + name);
const answer: GateAnswer = trial('loan').action.answer;
const transfer = json('tests/fixtures/spec007/T026/cases.json').cases.find((x: { id: string }) => x.id === 'T026.X2.free');
const segment = (s: WildernessSnapshot) => s.episodes.spec007.activeRun!.activeSegment;
function arrive(name = 'minimum') {
  const s = sample(name);
  const move = moveWilderness(s, worldLocation(s)!.safeState, name === 'returned' ? 'atlas' : 'walk', room);
  if (!move.ok) throw Error(move.reason);
  return move.snapshot;
}
function host(snapshot = arrive()) {
  const state = { snapshot, installs: 0, conflict: false, paid: false };
  const access = createWildernessAccess(() => ({
    snapshot: state.snapshot, activity: worldLocation(state.snapshot)!.safeState,
  }), () => ({ episode3: state.paid }));
  return {
    state, access, current: () => state.snapshot,
    replace(expected: WildernessSnapshot, next: WildernessSnapshot) {
      if (state.conflict || state.snapshot !== expected) return false;
      state.installs++;
      state.snapshot = next;
      return true;
    },
  };
}
type Game = ReturnType<typeof host>;
function visit(game: Game) {
  const v = gatehouseVisit(game);
  if (!v) throw Error('No W03 visit');
  return v;
}
function exercise(v: ReturnType<typeof visit>, claim = answer) {
  const { takeover, virtualMac, ...explanation } = claim;
  for (const step of trial('loan').action.steps.slice(0, -1)) {
    const state = v.advance({ step, takeover, virtualMac });
    if (!state) return null;
    expect(state.phase).not.toBe('proven');
  }
  return v.advance({ step: 'explain', ...explanation });
}

describe('W03 · the king is sleeping', () => {
  it.each(['minimum', 'postern', 'archive', 'compact', 'replayed'])('earns the pair once from %s', name => {
    const initial = arrive(name), game = host(initial), v = visit(game);
    expect(v.state.events).toEqual([]);
    const ready = exercise(v);
    expect(ready?.phase).toBe('proven');
    expect(ready?.events).toEqual(trial('loan').expected.events);
    const next = game.current(), { journal, proofs } = segment(next);
    const rows = journal.evidence.slice(-3);
    const first = rows[0]!, second = rows[1]!, last = rows[2]!;
    expect(first).toMatchObject({ subjectId: ticket, kind: 'observed', sourceRoomId: room, route: 'loan',
      stepId: 'gratuitous-reply', layer: 2, atMs: 10000, basisIds: [],
      fields: { group: 30, mac: transfer.action.claim.mac, ports: ['p1', 'p2'] } });
    expect(second).toMatchObject({ subjectId: ticket, kind: 'proof', sourceRoomId: room, route: 'field',
      stepId: 'gateway-takeover', layer: 3, atMs: 10000, basisIds: [first.id],
      fields: { before: transfer.action.claim.mac, after: transfer.action.claim.mac, active: 'Harriet' } });
    expect(last).toMatchObject({ subjectId: objective, kind: 'proof', stepId: 'field-03', basisIds: [second.id],
      fields: { before: 'Henry', after: 'Harriet', preempt: transfer.action.claim.recovered, virtualMac: transfer.action.claim.mac } });
    expect(proofs).toEqual({ ...segment(initial).proofs, [ticket]: second.id, [objective]: last.id });
    expect({ ...journal, evidence: journal.evidence.slice(0, -3) }).toEqual(segment(initial).journal);
    expect(next.episodes.spec001).toEqual(initial.episodes.spec001);
    expect(next.episodes.spec002).toEqual(initial.episodes.spec002);
    expect(next.episodes.spec007.archivedRuns).toEqual(initial.episodes.spec007.archivedRuns);
    expect(next.outcomeHistory).toEqual(initial.outcomeHistory);
    expect(visit(game).state.phase).toBe('proven');
    expect(visit(game).retry()).toBeNull();
    v.advance({ step: 'explain', ...answer });
    expect(game.state.installs).toBe(1);
  });
  it.each(['changed-mac', 'rearp', 'only-hosts'])('shows the observed failure for %s and recovers', name => {
    const game = host(), v = visit(game);
    const result = exercise(v, trial(name).action.answer);
    expect(result?.phase).toBe('failed');
    expect(result?.events).toEqual(trial(name).expected.events);
    expect(game.state.installs).toBe(0);
    expect(v.retry()?.attempt).toBe(2);
    expect(v.state.events).toEqual([]);
    expect(v.state.stale[0]?.events).toEqual(result?.events);
    expect(exercise(v, { ...answer, virtualMac: '0000.0c07.ac1e' })?.phase).toBe('proven');
    expect(segment(game.current()).journal.evidence.every(row => row.attempt === 2)).toBe(true);
  });
  it('advances on observations in order and never awards on inspection', () => {
    const game = host(), v = visit(game);
    const press = (step: 'inspect-before'|'silence-Henry'|'step-to-10000'|'inspect-takeover'|'restore-at-12500'|'inspect-at-33000'|'explain') =>
      v.advance({ step, ...answer });
    press('explain');
    press('inspect-at-33000');
    expect(v.state.events).toEqual([]);
    for (const [step, time] of [['inspect-before', 0], ['silence-Henry', 0], ['step-to-10000', 9999],
      ['inspect-takeover', 10000], ['restore-at-12500', 12500], ['inspect-at-33000', 33000]] as const) {
      press(step);
      press(step);
      expect(v.state.events.at(-1)?.atMs).toBe(time);
      expect(game.state.installs).toBe(0);
    }
    expect(press('explain')?.phase).toBe('proven');
  });
  it('rejects stale, scenic, busy and conflicting hosts and unsupported answers without a learner failure', () => {
    for (const fault of ['identity', 'mutable', 'scenic', 'conflict', 'busy', 'content']) {
      const game = host(structuredClone(arrive())), v = visit(game);
      if (fault === 'identity') game.state.snapshot = structuredClone(game.current());
      if (fault === 'mutable') Object.assign(segment(game.current()).journal, { personalNotes: 'A newer clue.' });
      if (fault === 'scenic') expect(game.access.visit('spec007:W04')).toBe(true);
      if (fault === 'conflict') game.state.conflict = true;
      if (fault === 'busy') expect(game.access.travel.begin({ kind: 'walk', roomId: 'spec007:W01' }).ok).toBe(true);
      expect(exercise(v, fault === 'content' ? { ...answer, cause: '' } : answer)).toBeNull();
      expect(v.state.phase).not.toBe('failed');
      expect(game.state.installs).toBe(0);
    }
    const game = host(), v = visit(game);
    exercise(v, { ...answer, afterReturn: 'Harriet' });
    game.state.snapshot = structuredClone(game.current());
    expect(v.retry()).toBeNull();
    expect(gatehouseVisit(host(sample('minimum')))).toBeNull();
  });
  it('keeps the Observatory return on its original proof pair', () => {
    const game = host(arrive('returned')), before = game.current();
    expect(visit(game).state.phase).toBe('proven');
    expect(game.current()).toBe(before);
    expect(game.state.installs).toBe(0);
  });
  it('blocks a disposed attempt and a host without the X2 loan', () => {
    const game = host(), v = visit(game);
    const play = game.access.play!;
    expect(gatehouseVisit({ ...game, access: { play: { ...play, loanIds: [] } } })).toBeNull();
    v.dispose();
    expect(exercise(v)).toBeNull();
    expect(game.state.installs).toBe(0);
  });
  it('keeps pre-existing partial tickets as stale readings and never cites them', () => {
    const game = host();
    exercise(visit(game));
    const image = structuredClone(game.current());
    const { journal, proofs } = segment(image);
    Object.assign(journal, { evidence: journal.evidence.slice(0, 1) });
    Reflect.deleteProperty(proofs, ticket);
    Reflect.deleteProperty(proofs, objective);
    const resumed = host(image), v = visit(resumed);
    expect(v.state.attempt).toBe(2);
    expect(exercise(v)?.phase).toBe('proven');
    const rows = segment(resumed.current()).journal.evidence;
    expect(rows.map(e => e.staleReason)).toEqual(['retry', null, null, null]);
    expect(rows[2]?.basisIds).toEqual([rows[1]?.id]);
    expect(rows[3]?.basisIds).toEqual([rows[2]?.id]);
  });
  it('checks actual play and damaged evidence with the TypeScript and PHP native readers', () => {
    const reader = createWildernessImageReader();
    const images: WildernessSnapshot[] = [], expected: string[] = [];
    for (const name of ['minimum', 'postern', 'archive', 'replayed']) {
      const game = host(arrive(name));
      exercise(visit(game));
      expect(game.state.installs).toBe(1);
      images.push(game.current());
      expected.push('ready');
      for (const [index, patch] of [[0, { sourceRoomId: 'spec002:C03' }], [0, { fields: { group: 30, mac: answer.virtualMac, ports: ['p1', 'p1'] } }],
        [1, { basisIds: [] }], [1, { attempt: 2 }], [1, { configurationRevision: 3 }], [2, { basisIds: [] }]] as const) {
        const next = structuredClone(game.current());
        Object.assign(segment(next).journal.evidence.slice(-3)[index]!, patch);
        images.push(next);
        expected.push('sourceRoomId' in patch ? 'schema' : 'measurement');
      }
    }
    const inputs = images.map(image => Buffer.from(JSON.stringify(image)));
    expect(inputs.map(data => {
      const read = reader.readNative(data);
      return read.status === 'invalid' ? read.code : read.status;
    })).toEqual(expected);
    const php = spawnSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d', 'auto_prepend_file=', '-d', 'auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'], {
      input: inputs.map(data => data.toString('base64')).join('\n') + '\n',
      encoding: 'utf8', env: { LANG: 'C', LC_ALL: 'C' }, timeout: 30_000,
    });
    expect(php.status, php.stderr).toBe(0);
    expect(php.stdout.trim().split('\n').map(line => JSON.parse(line)[0])).toEqual(expected);
  }, 35_000);
});

describe('Ticket fieldwork · the exact loan instrument and its own proof', () => {
  const fields = { group: 30, mac: answer.virtualMac, ports: ['p1', 'p2'] };
  const brass: TicketReading = { stepId: 'gratuitous-reply', kind: 'observed', sourceRoomId: room, route: 'loan', fields };
  const seal: TicketReading = { stepId: 'gateway-takeover', kind: 'proof', route: 'field', sourceRoomId: room,
    basis: [brass.stepId], fields: { before: fields.mac, after: fields.mac, active: 'Harriet' } };
  const gate = { stepId: 'field-03', kind: 'proof', basis: [ticket],
    fields: { before: 'Henry', after: 'Harriet', preempt: 'Henry', virtualMac: fields.mac } } as const;
  it('refuses missing, reordered, duplicated, misattributed and unsupported measurements', () => {
    const game = host(), field = beginTicketFieldwork(game, room);
    if (!field.ok) throw Error('denied');
    for (const batch of [[seal], [brass], [seal, brass], [brass, brass, seal], [brass, { ...seal, basis: [] }],
      [{ ...brass, route: 'visit' as const, sourceRoomId: 'spec002:C03' }, seal],
      [{ ...brass, sourceRoomId: 'spec002:C03' }, seal], [{ ...brass, fields: { ...fields, ports: ['p2', 'p1'] } }, seal]]) {
      expect(field.submit(batch, gate).ok).toBe(false);
    }
    expect(field.submit([brass, seal], { ...gate, basis: [] }).ok).toBe(false);
    expect(field.submit([brass, seal], gate, 0).ok).toBe(false);
    expect(field.submit([brass, seal], gate, 1, 3).ok).toBe(false);
    expect(game.state.installs).toBe(0);
    expect(field.submit([brass, seal], gate).ok).toBe(true);
    expect(field.submit([brass, seal], gate).ok).toBe(false);
  });
});

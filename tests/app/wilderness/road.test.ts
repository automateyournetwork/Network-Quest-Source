// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { roadVisit, type RoadAction, type RoadVisit } from '../../../src/app/wilderness/road-visit.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { readDispatch } from '../../../src/state/wilderness/dispatch.ts';
import { beginX8 } from '../../../src/state/wilderness/tickets/X8.ts';
import { wildernessAtlasView } from '../../../src/ui/wilderness/atlas.ts';
import deck from '../../fixtures/spec007/T013/cases.json' with { type: 'json' };
import { city, game, rows, segment } from './road-campaign.ts';

const sample = (name: string): WildernessSnapshot => JSON.parse(readFileSync(
  'specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const objective = 'spec007:O06';
function start(snapshot?: WildernessSnapshot) {
  const host = game(snapshot);
  host.arrive();
  const v = roadVisit(host);
  if (!v) throw Error('W06 refused');
  return { host, v };
}
const report = { phase: 'report', before: 'Primary', detour: 'Spare', restored: 'Primary',
  child: 'deliver', unused: 'discard' } as const;
const act = (v: RoadVisit, action: RoadAction) => v.advance(action, v.state);
function prepare(v: RoadVisit, pin: 'host' | 'policy' = 'host', fail?: RoadAction) {
  const actions: RoadAction[] = [{ phase: 'pin', pin }, { phase: 'cut' }];
  if (v.spareRoad) actions.push({ phase: 'detector', observation: 'primary-echo' });
  actions.push({ phase: 'attach', share: false }, { phase: 'repair', primary: 'unverified' },
    { phase: 'wait', installed: 'B10' }, { phase: 'remove' }, { phase: 'restore' });
  for (const action of actions) {
    if (fail?.phase === action.phase) return act(v, fail);
    if (!act(v, action)) throw Error('Refused ' + action.phase);
  }
  return fail ? act(v, fail) : v.state;
}
const roads = (s: WildernessSnapshot) => wildernessAtlasView(s)?.rooms.find(m => m.roomId === 'spec007:W06')?.exits;

describe('T157 · The Spare Road', () => {
  it('keeps the C12 receipt through a mistaken detector, retry and filing', () => {
    const { host, v } = start(city('span'));
    const original = host.current().episodes.spec007.activeRun!;
    const source = () => v.dispatchSource && readDispatch(v.dispatchSource)?.current;
    expect(source()).toMatchObject({ runId: original.runId, origin: original.origin,
      fieldwork: { objectiveId: objective, proofId: null }, verdict: null });
    prepare(v, 'host', { phase: 'detector', observation: 'single-hop-bfd' });
    expect(v.state.phase).toBe('failed');
    expect(source()?.fieldwork.proofId).toBeNull();
    v.retry(v.state);
    prepare(v, 'policy');
    expect(source()?.fieldwork.proofId).toBeNull();
    act(v, report);
    const proofId = rows(host.current())[0]!.id;
    expect(source()).toMatchObject({ runId: original.runId, origin: original.origin,
      fieldwork: { proofId }, accord: null, verdict: null });
    host.state.allowed = false;
    expect(v.dispatchSource).toBeNull();
    host.state.allowed = true;
    expect(source()?.fieldwork.proofId).toBe(proofId);
    v.dispose();
    expect(v.dispatchSource).toBeNull();
    const again = roadVisit(host)!;
    expect(again.dispatchSource).toBe(host.current());
    host.move('W08');
    expect(again.dispatchSource).toBeNull();
  });
  it('does not borrow a new expedition’s receipt from the same room', () => {
    const { host, v } = start(city('span'));
    host.state.snapshot = start(city('span')).host.current();
    expect(v.dispatchSource).toBeNull();
  });
  it('does not carry a filed dispatch into a different adventure with copied identifiers', () => {
    const { host, v } = start(city('span'));
    prepare(v);
    act(v, report);
    host.state.snapshot = { ...host.current(), adventureId: sample('minimum').adventureId };
    expect(v.dispatchSource).toBeNull();
  });
  it('retains the filed dispatch when X8 updates the campaign in this room', () => {
    const { host, v } = start(city('span'));
    prepare(v);
    act(v, report);
    const filed = v.dispatchSource!;
    const ticket = beginX8(host)!;
    for (const step of [{ type: 'test', circuit: 'intact', route: 'loan' }, 'carrier', 'lcp', 'ipcp',
      'compare', { type: 'file', ip: '203.0.113.30', mtu: 1492 }] as const) ticket.advance(step, ticket.state);
    expect(ticket.state.phase).toBe('proven');
    expect(host.current()).not.toBe(filed);
    expect(v.dispatchSource).toBe(host.current());
    expect(readDispatch(v.dispatchSource!)).toEqual(readDispatch(filed));
  });
});

describe('T111 · The Road That Never Changes', () => {
  it('requires the playable gated arrival, with an unearned O05 allowed', () => {
    const g = game();
    g.move('W03'); g.move('W04');
    expect(roadVisit(g)).toBeNull();
    expect(g.access.travel.begin({ kind: 'walk', roomId: 'spec007:W05' })).toMatchObject({
      ok: false, message: expect.stringContaining('O04') });
    const { host } = start();
    expect(segment(host.current()).proofs['spec007:O05']).toBeUndefined();
    host.state.allowed = false;
    expect(host.access.visit('spec007:W06')).toBe(true);
    expect(roadVisit(host)).toBeNull();
    host.access.leave();
    expect(roadVisit(host)).toBeNull();
  });
  it.each(['host','policy'] as const)('replays the Bailiff’s %s exercise with the measured loop', pin => {
    const { host, v } = start(city('span'));
    const before = host.current(), original = JSON.stringify(before);
    expect(v.spareRoad).toBe(true);
    expect(roads(before)?.map(exit => [exit.roomId, exit.gate.open])).toEqual([['spec007:W05', true], ['spec007:W08', true]]);
    expect(segment(before).proofs[objective]).toBeUndefined();
    const first = v.state;
    expect(act(v, report)).toBe(first);
    act(v, { phase: 'pin', pin });
    expect(v.state.events.at(-1)?.at).toBe(60);
    expect(v.advance({ phase: 'cut' }, first)).toBe(v.state);
    expect(v.state.phase).toBe('cut');
    act(v, { phase: 'cut' });
    expect(v.state.events).toContainEqual({ type: 'bridge.cut', at: 100, localLink: 'up', singleHopBfd: 'up' });
    expect(v.state.events).toContainEqual({ type: 'retained', at: 1200, row: 'U', reason: 'untracked-next-hop-still-up' });
    expect(act(v, { phase: 'attach', share: false })?.phase).toBe('detector');
    act(v, { phase: 'detector', observation: 'primary-echo' });
    act(v, { phase: 'attach', share: false });
    expect(v.state.events.at(-1)).toMatchObject({ type: 'reply', at: 2240 });
    act(v, { phase: 'repair', primary: 'unverified' });
    expect(v.state.events.at(-1)).toMatchObject({ at: 3019, type: 'card', rows: expect.arrayContaining(['B10']) });
    expect(v.state.events.some(e => e.at >= 3020)).toBe(false);
    act(v, { phase: 'wait', installed: 'B10' });
    expect(act(v, report)?.phase).toBe('remove');
    act(v, { phase: 'remove' });
    expect(v.state.events.find(e => e.type === 'expire')).toMatchObject({ ttlOut: 0, router: 'Gary', onwardAdjacency: false });
    expect(v.state.events.find(e => e.type === 'icmp.error')).toMatchObject({ icmp: [11,0] });
    expect(act(v, report)?.phase).toBe('restore');
    act(v, { phase: 'restore' });
    expect(host.current()).toBe(before);
    const final = v.state;
    expect(act(v, report)?.phase).toBe('proven');
    const expected = deck.cases.find(c => c.id === 'NW06.rehearsal.' + pin)!.expected.events;
    const match = v.state.events.filter(e => e.at !== 60 || e.type !== 'card')
      .filter(e => e.at !== 3019 && (e.at < 3160 || e.at >= 3200));
    expect(match).toEqual(expected);
    expect(v.state.events.slice(0, -1)).toEqual(final.events);
    expect(JSON.stringify(before)).toBe(original);
    const next = host.current(), proof = rows(next)[0]!;
    expect(proof).toMatchObject({ stepId: 'field-06', kind: 'proof', modelId: 'spec007:NW06', fields: {
      primary: '203.0.113.2', probe: '198.51.100.254', failed: 'primary-only', local: 'up',
      backup: '203.0.113.18', recoveryMs: 3120, summary: 'Null0', spareRoad: true } });
    expect(segment(next).proofs).toEqual({ ...segment(before).proofs, [objective]: proof.id });
    expect(next.episodes.spec001).toEqual(before.episodes.spec001);
    expect(next.episodes.spec002).toEqual(before.episodes.spec002);
    expect(next.episodes.spec007.collection).toEqual(before.episodes.spec007.collection);
    expect(next.outcomeHistory).toEqual(before.outcomeHistory);
    expect(roads(next)).toEqual(roads(before));
    v.advance(report, final);
    expect(host.state.installs).toBe(2); // Bridge and road
    host.move('W08'); host.move('W06', 'atlas');
    const revisit = roadVisit(host)!;
    expect(revisit.state).toMatchObject({ phase: 'proven', events: [], fields: proof.fields });
    act(revisit, report);
    expect(rows(host.current())).toEqual([proof]);
    expect(host.state.installs).toBe(2);
  });
  it.each(['direct','courier','archive','compact','replayed'])('keeps %s separate from The Spare Road', source => {
    const { host, v } = start(source === 'direct' ? undefined : source === 'courier' ? city('courier') : sample(source));
    expect(v.spareRoad).toBe(false);
    expect(v.dispatchSource).toBeNull();
    const ledger = host.current().episodes.spec007;
    prepare(v, 'policy');
    expect(act(v, report)?.phase).toBe('proven');
    expect(v.state.events.some(e => e.type === 'observation.chosen')).toBe(false);
    expect(rows(host.current())[0]!.fields['spareRoad']).toBe(false);
    expect(host.current().episodes.spec007.archivedRuns).toEqual(ledger.archivedRuns);
    expect(host.current().episodes.spec007.activeRun!.origin).toEqual(ledger.activeRun!.origin);
  });
  it('resolves a retained proof in the original segment without replaying or writing it', () => {
    const host = game(sample('returned'));
    host.move('W06', 'atlas');
    const v = roadVisit(host)!;
    expect(v.state).toMatchObject({ phase: 'proven', events: [], fields: { recoveryMs: 3120 } });
    expect(rows(host.current())).toEqual([]);
    expect(host.state.installs).toBe(0);
  });
  it.each([
    [{ phase: 'detector', observation: 'single-hop-bfd' }, 'adjacent-peer-does-not-test-far-span'],
    [{ phase: 'attach', share: true }, 'shared-probe-created-false-recovery'],
    [{ phase: 'repair', primary: 'recovered' }, 'backup-success-is-not-primary-recovery'],
    [{ phase: 'wait', installed: 'T' }, 'primary-reply-pending'],
    ...(['before','detour','restored','child','unused'] as const).map(key =>
      [{ ...report, [key]: 'wrong' }, 'report-disagrees-with-paths'] as const),
  ] as const)('rejects %j and takes fresh readings', (action, reason) => {
    const { host, v } = start(city('span')), before = host.current();
    const failed = prepare(v, 'host', action)!;
    expect(failed).toMatchObject({ phase: 'failed', reason });
    if (action.phase === 'attach') {
      expect(failed.events.some(e => e.type === 'drop' && e.at > 2020 && e['packet'] === 'letter')).toBe(true);
    }
    expect(host.current()).toBe(before);
    expect(rows(before)).toHaveLength(0);
    expect(v.retry(failed)).toMatchObject({ phase: 'pin', attempt: 2, events: [], stale: [{ events: failed.events }] });
    v.retry(failed);
    v.advance(report, failed);
    expect(v.state.phase).toBe('pin');
    prepare(v, 'policy');
    expect(act(v, report)?.phase).toBe('proven');
    expect(rows(host.current())).toMatchObject([{ attempt: 2, staleReason: null }]);
  });
  it.each(['lost','pending','departed','replaced','edited','refused','disposed'])('blocks %s work', mode => {
    const { host } = start();
    host.state.snapshot = structuredClone(host.current());
    const v = roadVisit(host)!;
    prepare(v);
    if (mode === 'lost') host.state.allowed = false;
    if (mode === 'pending') expect(host.access.travel.begin({ kind: 'walk', roomId: 'spec007:W05' }).ok).toBe(true);
    if (mode === 'departed') host.move('W05');
    if (mode === 'replaced') host.state.snapshot = structuredClone(host.current());
    if (mode === 'edited') Object.assign(segment(host.current()).journal, { personalNotes: 'New note' });
    if (mode === 'refused') host.state.refuse = true;
    if (mode === 'disposed') v.dispose();
    expect(act(v, report)).toBeNull();
    expect(host.state.installs).toBe(1);
    expect(rows(host.current())).toHaveLength(0);
  });
  it('refuses an unsupported pin without a learner failure or any proof', () => {
    const { host, v } = start(city('span')), original = v.state;
    expect(act(v, { phase: 'pin', pin: 'shared' } as unknown as RoadAction)).toBeNull();
    expect(v.state).toBe(original);
    expect(rows(host.current())).toEqual([]);
    prepare(v);
    expect(act(v, report)?.phase).toBe('proven');
  });
  it('keeps a cancelled walk and fences a competing rehearsal', () => {
    const { host, v } = start(city('span')), second = roadVisit(host)!;
    prepare(v);
    prepare(second, 'policy');
    const travel = host.access.travel.begin({ kind: 'walk', roomId: 'spec007:W08' });
    if (!travel.ok) throw Error(travel.message);
    travel.finish('cancelled');
    expect(act(v, report)?.phase).toBe('proven');
    expect(act(second, report)).toBeNull();
    expect(rows(host.current())).toHaveLength(1);
  });
  it('matches both readers on actual play and corrupted measurements', () => {
    const images: WildernessSnapshot[] = [];
    for (const source of [undefined, city('span'), city('courier'), sample('archive')]) {
      const { host, v } = start(source);
      prepare(v, v.spareRoad ? 'policy' : 'host');
      act(v, report);
      images.push(host.current());
    }
    for (const s of images.slice()) for (const patch of [{ fields: { recoveryMs: 3020 } }, { fields: { local: 'down' } },
      { fields: { summary: 'default' } }, { fields: { probe: '198.51.100.7' } }, { fields: { backup: '203.0.113.2' } },
      { fields: { spareRoad: s.episodes.spec007.activeRun!.origin.kind !== 'IC-E1' } },
      { staleReason: 'retry' }, { sourceRoomId: 'spec007:W05' }]) {
      const copy = structuredClone(s), entry = rows(copy)[0]!;
      if ('fields' in patch) Object.assign(entry.fields, patch.fields);
      else Object.assign(entry, patch);
      images.push(copy);
    }
    const reader = createWildernessImageReader(), bytes = images.map(s => Buffer.from(JSON.stringify(s)));
    const codes = bytes.map(row => {
      const read = reader.readNative(row);
      return read.status === 'invalid' ? read.code : read.status;
    });
    expect(codes.slice(0,4)).toEqual(Array(4).fill('ready'));
    expect(codes.slice(4)).not.toContain('ready');
    const out = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d', 'auto_prepend_file=', '-d', 'auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'], { input: bytes.map(row => row.toString('base64')).join('\n') + '\n',
      encoding: 'utf8', env: { LANG: 'C', LC_ALL: 'C' }, timeout: 30_000 });
    expect(out.trim().split('\n').map(line => JSON.parse(line)[0])).toEqual(codes);
  }, 35_000);
});

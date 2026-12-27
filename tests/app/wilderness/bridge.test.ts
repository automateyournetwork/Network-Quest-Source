// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bridgeLoan, loanReadings, type Repair } from '../../../src/app/wilderness/bridge-ticket.ts';
import { bridgeVisit, inspectStatic, compareLeases } from '../../../src/app/wilderness/bridge-visit.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { createWildernessAccess } from '../../../src/state/wilderness/access.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { worldLocation } from '../../../src/state/wilderness/run.ts';

const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const deck = (id: string) => json('tests/fixtures/spec007/' + id + '/cases.json').cases;
const incident = (suffix: string) => deck('T011').find((c: { id: string }) => c.id === 'NW04.' + suffix);
const ticket = (suffix: string) => deck('T026').find((c: { id: string }) => c.id === 'T026.X1.' + suffix);
const order = (suffix: string): Repair[] => ticket(suffix).action.steps.map((step: 'F'|'T'|'H') =>
  ({ F: 'fiber', T: 'trunk', H: 'helper' })[step]);
const orders = ['FTH','FHT','TFH','THF','HFT','HTF'];
const segment = (s: WildernessSnapshot) => s.episodes.spec007.activeRun!.activeSegment;
const w04 = 'spec007:W04', x1 = 'spec007:X1', o04 = 'spec007:O04';
function game(name = 'minimum') {
  const snapshot: WildernessSnapshot = json('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json');
  const state = { snapshot, installs: 0, paid: true, conflict: false };
  const access = createWildernessAccess(() => ({
    snapshot: state.snapshot, activity: worldLocation(state.snapshot)!.safeState,
  }), () => ({ episode3: state.paid }));
  function move(kind: 'walk'|'atlas', roomId: string) {
    const trip = access.travel.begin({ kind, roomId });
    if (!trip.ok) throw Error(trip.reason);
    const next = trip.finish(trip.destination);
    if (!next.ok) throw Error(next.reason);
    state.snapshot = next.snapshot;
  }
  if (name === 'returned') move('atlas', w04);
  else { move('walk', 'spec007:W03'); move('walk', w04); }
  return { access, state, move, current: () => state.snapshot,
    replace(expected: WildernessSnapshot, next: WildernessSnapshot) {
      if (state.conflict || expected !== state.snapshot) return false;
      state.snapshot = next;
      state.installs++;
      return true;
    },
  };
}
type Visit = NonNullable<ReturnType<typeof bridgeVisit>>;
function prepare(v: Visit, suffix = 'HTF') {
  for (const repair of order(suffix)) expect(v.repair(repair, v.state)?.read).toBe(0);
}
function read(v: Visit) {
  for (const layer of [1, 2, 3] as const) expect(v.observe(layer, v.state)?.read).toBe(layer);
}

describe('W04 · The Broken Bridge of Three Worlds', () => {
  it.each([...orders, 'loan','mixed','cut','trunk','old-lease','carrier','reserve','peer','static','ack','loan-negative'])
  ('compares X1 measurements for %s on the W04 loan bench', name => {
    const record = ticket(name);
    const sample = bridgeLoan(order(name), record.initial.settings.suppliedFinalControl);
    expect(sample?.events).toEqual(record.expected.events.slice(0, -1));
    expect(!!sample && !!loanReadings(sample)).toBe(record.expected.residual.complete);
  });
  it.each(['span','meter','trunk','fdb','arp','route','relay','lease'])('requires the %s witness', observer => {
    const sample = bridgeLoan(order('loan'))!;
    const omit = ticket('omit-' + observer).action.omitAllFrom;
    expect(loanReadings({ ...sample, events: sample.events.filter(e => e.observer !== omit) })).toBeNull();
  });
  it.each(orders)('earns the pair once after %s, using new measurements at every revision', name => {
    const host = game(), before = host.current(), visit = bridgeVisit(host)!;
    const expected = incident('order.' + name.toLowerCase()).expected;
    expect(visit.state.sample.proofLayers).toEqual([]);
    expect(host.access.travel.begin({ kind: 'walk', roomId: 'spec007:W05' }).ok).toBe(false);
    for (const repair of order(name)) {
      const previous = visit.state;
      visit.repair(repair, previous);
      expect(visit.state.read).toBe(0);
      expect(visit.state.revision).toBe(previous.revision + 1);
      expect(visit.repair(repair, visit.state)).toBe(visit.state);
      expect(visit.observe(1, previous)).toBe(visit.state);
      expect(visit.observe(3, visit.state)?.read).toBe(0);
      for (const layer of [1, 2, 3] as const) {
        visit.observe(layer, visit.state);
        expect(visit.state.read).toBe(Math.min(layer, visit.state.sample.proofLayers.length));
      }
    }
    expect(visit.state.events).toEqual(expected.events.slice(0, -1).map((e: { station?: string }) =>
      e.station ? { ...e, station: w04 } : e));
    expect(host.current()).toBe(before);
    const ready = visit.state;
    expect(visit.file('repaired', ready)?.phase).toBe('proven');
    expect(visit.state.events.at(-1)).toEqual(expected.events.at(-1));
    visit.file('repaired', ready);
    const next = host.current(), { proofs, journal } = segment(next);
    expect(host.state.installs).toBe(1);
    expect(next.episodes.spec001).toEqual(before.episodes.spec001);
    expect(next.episodes.spec002).toEqual(before.episodes.spec002);
    expect(next.outcomeHistory).toEqual(before.outcomeHistory);
    expect({ ...journal, evidence: [] }).toEqual(segment(before).journal);
    const rows = journal.evidence;
    expect(rows.map(r => r.stepId)).toEqual(['span','meter','trunk','lease','field-04']);
    expect(rows.map(r => r.layer)).toEqual([1,1,2,3,3]);
    expect(rows.map(r => r.route)).toEqual(['loan','loan','loan','field','field']);
    expect(rows.every(r => r.configurationRevision === 3 && r.sourceRoomId === w04 && r.atMs === 0)).toBe(true);
    expect(rows[3]?.basisIds).toEqual(rows.slice(0,3).map(r => r.id));
    expect(rows[4]?.basisIds).toEqual([rows[3]!.id]);
    expect(rows[4]?.fields).toEqual({ repairs: order(name), freshLease: '10.40.0.31', previousLease: '10.40.0.30' });
    expect(proofs).toEqual({ [x1]: rows[3]!.id, [o04]: rows[4]!.id });
    expect(bridgeVisit(host)?.state.phase).toBe('proven');
    host.move('walk', 'spec007:W05');
  });
  it.each(['minimum','postern','archive','compact','replayed'])('preserves the earlier history for %s', origin => {
    const host = game(origin), before = host.current(), v = bridgeVisit(host)!;
    prepare(v); read(v);
    expect(v.file('repaired', v.state)?.phase).toBe('proven');
    const after = host.current();
    expect(after.episodes.spec007.archivedRuns).toEqual(before.episodes.spec007.archivedRuns);
    expect(after.episodes.spec001).toEqual(before.episodes.spec001);
    expect(after.episodes.spec002).toEqual(before.episodes.spec002);
    expect(after.outcomeHistory).toEqual(before.outcomeHistory);
  });
  it('reads retained pairs without reopening or changing any earlier segment', () => {
    const host = game('returned'), v = bridgeVisit(host)!;
    expect(v.state.phase).toBe('proven');
    expect(v.state.attempt).toBe(2);
    v.retry(v.state);
    v.file('repaired', v.state);
    expect(host.state.installs).toBe(0);
  });
  it.each(['cut','trunk','old-lease','static','pool','clicks'])('refuses %s and requires fresh review on retry', name => {
    const host = game(), v = bridgeVisit(host)!;
    prepare(v, ['cut','trunk','old-lease'].includes(name) ? name : 'HFT');
    if (name !== 'clicks') for (const layer of [1,2,3] as const) v.observe(layer, v.state);
    const old = v.state;
    expect(v.file(name === 'static' || name === 'pool' ? name : 'repaired', old)?.phase).toBe('failed');
    expect(host.state.installs).toBe(0);
    const failed = v.state;
    expect(v.retry(failed)?.attempt).toBe(2);
    v.retry(failed);
    v.file('repaired', old);
    expect(v.state.read).toBe(0);
    expect(v.state.attempt).toBe(2);
    expect(v.state.stale[0]?.events).toEqual(failed.events);
    prepare(v);
    read(v);
    expect(v.file('repaired', v.state)?.phase).toBe('proven');
    expect(segment(host.current()).journal.evidence.every(e => e.attempt === 2)).toBe(true);
  });
  it.each(['lost','replaced','conflict','changed','pending','moved','disposed'])('retires work on %s', mode => {
    const host = game();
    host.state.paid = false;
    expect(bridgeVisit(host)).toBeNull();
    host.state.paid = true;
    host.state.snapshot = structuredClone(host.current());
    const v = bridgeVisit(host)!;
    prepare(v); read(v);
    if (mode === 'lost') host.state.paid = false;
    if (mode === 'conflict') host.state.conflict = true;
    if (mode === 'replaced') host.state.snapshot = structuredClone(host.current());
    if (mode === 'changed') Object.assign(segment(host.current()).journal, { personalNotes: 'Later note' });
    if (mode === 'pending') expect(host.access.travel.begin({ kind: 'walk', roomId: 'spec007:W03' }).ok).toBe(true);
    if (mode === 'moved') host.move('walk', 'spec007:W03');
    if (mode === 'disposed') v.dispose();
    expect(v.file('repaired', v.state)).toBeNull();
    expect(host.state.installs).toBe(0);
    expect(segment(host.current()).proofs).toEqual({});
  });
  it.each(['binding','arp-acl','outage'] as const)('tests the static host with %s on its own copy', answer => {
    const result = inspectStatic(answer);
    expect(result.outcome).toBe(ticket('inspection-' + answer).expected.outcome);
    expect(result.events).toEqual(incident('dai.' + (answer === 'binding' ? answer : answer === 'outage' ? 'blame' : 'acl')).expected.events);
  });
  it('keeps the separate static drop after the bridge works', () => {
    expect(inspectStatic('after').events).toEqual(incident('dai.persists').expected.events);
  });
  it('replaces no inspection history and issues new IDs after an incomplete attempt', () => {
    const source = game(), donor = bridgeVisit(source)!;
    prepare(donor); read(donor);
    donor.file('repaired', donor.state);
    const host = game();
    host.state.snapshot = structuredClone(host.current());
    const old = segment(source.current()).journal.evidence.slice(0,3);
    Object.assign(segment(host.current()).journal, { evidence: old });
    const v = bridgeVisit(host)!;
    expect(v.state.attempt).toBe(2);
    prepare(v, 'THF'); read(v);
    expect(v.file('repaired', v.state)?.phase).toBe('proven');
    const rows = segment(host.current()).journal.evidence;
    expect(rows.slice(0,3)).toEqual(old.map(row => ({ ...row, staleReason: 'retry' })));
    expect(rows.at(-2)?.basisIds).toEqual(rows.slice(3,6).map(row => row.id));
    expect(rows.every((row, i) => i < 3 || row.attempt === 2)).toBe(true);
  });
  it.each(['seconds','minutes','gateway','remaining'])('compares lease options in %s', name => {
    const example = incident('options.' + name);
    expect(compareLeases(example.action.answer).events).toEqual(example.expected.events);
  });
  it('accepts all six orders in both readers and rejects damaged pairs', () => {
    const images: WildernessSnapshot[] = [];
    for (const name of orders) {
      const host = game(), v = bridgeVisit(host)!;
      prepare(v, name); read(v);
      v.file('repaired', v.state);
      images.push(host.current());
    }
    for (const [index, fields] of [[0,{ carrier: false }],[1,{ reserveDb: 1 }],[2,{ macLearned: false }],
      [3,{ binding: '10.40.0.30' }],[3,{ exchange: ['Discover','Offer'] }],[4,{ repairs: ['fiber','trunk','trunk'] }]] as const) {
      const bad = structuredClone(images[0]!);
      Object.assign(segment(bad).journal.evidence[index]!.fields, fields);
      images.push(bad);
    }
    for (const patch of [{ attempt: 2 },{ configurationRevision: 4 },{ sourceRoomId: 'spec001:R11' },{ staleReason: 'retry' }]) {
      const bad = structuredClone(images[0]!);
      Object.assign(segment(bad).journal.evidence[0]!, patch);
      images.push(bad);
    }
    const reader = createWildernessImageReader(), bytes = images.map(s => Buffer.from(JSON.stringify(s)));
    const codes = bytes.map(row => {
      const result = reader.readNative(row);
      return result.status === 'invalid' ? result.code : result.status;
    });
    expect(codes.slice(0,6)).toEqual(orders.map(() => 'ready'));
    expect(codes.slice(6)).not.toContain('ready');
    const out = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d', 'auto_prepend_file=', '-d', 'auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'], { input: bytes.map(row => row.toString('base64')).join('\n') + '\n',
      encoding: 'utf8', env: { LANG: 'C', LC_ALL: 'C' }, timeout: 30_000 });
    expect(out.trim().split('\n').map(line => JSON.parse(line)[0])).toEqual(codes);
  }, 35_000);
});

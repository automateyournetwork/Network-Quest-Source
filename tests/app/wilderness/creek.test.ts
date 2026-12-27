// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { creekVisit, type CreekVisit, type Report } from '../../../src/app/wilderness/creek-visit.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { wildernessAtlasView } from '../../../src/ui/wilderness/atlas.ts';
import deck from '../../fixtures/spec007/T014/cases.json' with { type: 'json' };
import { city, game, segment } from './road-campaign.ts';

const objective = 'spec007:O07';
const rows = (s: WildernessSnapshot) => segment(s).journal.evidence.filter(e => e.subjectId === objective);
const sample = (name: string): WildernessSnapshot => JSON.parse(readFileSync(
  'specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
function arrive(snapshot?: WildernessSnapshot) {
  const host = game(snapshot);
  host.arrive(); // Play X1 and O04, then walk through W06 without its proof.
  host.move('W08');
  host.move('W07');
  const v = creekVisit(host);
  if (!v) throw Error('No W07');
  return { host, v };
}
const selected = (id: string) => deck.cases.find(c => c.id === 'NW07.' + id)!;
const report = (id: string) => selected(id).action as Report;
const marks = report('omit.event');
function prepare(v: CreekVisit, mode: 'omit' | 'poison-reverse' = 'omit') {
  for (const action of ['cut','launch','follow','sink',mode] as const) {
    if (!v.advance(action, v.state)) throw Error('Refused ' + action);
  }
  return v.state;
}

describe('T113 · The Village Sixteen Hops Away', () => {
  it('requires playable arrival and respects the two open walks', () => {
    const g = game();
    expect(creekVisit(g)).toBeNull();
    g.arrive(); g.move('W05'); g.move('W07');
    expect(creekVisit(g)?.state.phase).toBe('ready');
    const room = wildernessAtlasView(g.current())!.rooms.find(r => r.roomId === 'spec007:W07')!;
    expect(room.exits.map(e => [e.roomId, e.gate.open])).toEqual([['spec007:W05',true],['spec007:W08',true]]);
    g.state.allowed = false;
    expect(g.access.visit('spec007:W07')).toBe(true);
    expect(creekVisit(g)).toBeNull();
  });

  it.each(['omit.event', 'omit.tuple', 'reverse.event', 'reverse.tuple'])('earns %s from fresh observations', id => {
    const { host, v } = arrive();
    const image = host.current(), previous = JSON.stringify(image), first = v.state;
    expect(segment(image).proofs['spec007:O06']).toBeUndefined();
    expect(v.advance(marks, first)).toBe(first);
    expect(v.advance('cut', first)?.phase).toBe('lost');
    expect(v.advance('launch', first)).toBe(v.state);
    for (const [time, next] of [[0,'launch'],[1,'follow'],[23,'sink']] as const) {
      const events = v.state.count!.events;
      expect(events.at(-1)?.t).toBe(time);
      expect(events.filter(e => e.type !== 'card.read')).toEqual(selected('count').expected.events.filter(e => e.t <= time));
      v.advance(next, v.state);
    }
    expect(v.state.count!.events).toEqual(selected('count').expected.events);
    expect(v.advance(marks, v.state)?.phase).toBe('sunk');
    const action = report(id);
    v.advance(id.startsWith('omit') ? 'omit' : 'poison-reverse', v.state);
    expect(host.current()).toBe(image);
    const deciding = v.state;
    for (const [mode, trial] of [['omit','omit'],['poison-reverse','reverse']] as const) {
      expect(deciding.protected![mode].events.filter(e => e.type !== 'card.read'))
        .toEqual(selected(trial + '.event').expected.events.slice(0,-1));
    }
    const last = v.advance(action, deciding)!;
    expect(last.phase).toBe('proven');
    expect(last.result!.events).toEqual(selected(id).expected.events);
    const s = host.current(), row = rows(s)[0]!;
    expect(row).toMatchObject({ stepId: 'field-07', kind: 'proof', attempt: 1, staleReason: null, modelId: 'spec007:NW07',
      family: 'ipv4', layer: 3, atMs: 0, fields: { breaking: 'r1.CB', lastFinite: 15, infinity: 16, reachable: false } });
    expect(segment(s).proofs).toEqual({ ...segment(image).proofs, [objective]: row.id });
    expect(JSON.stringify(image)).toBe(previous);
    expect(s.episodes.spec001).toEqual(image.episodes.spec001);
    expect(s.episodes.spec002).toEqual(image.episodes.spec002);
    expect(s.outcomeHistory).toEqual(image.outcomeHistory);
    expect(s.episodes.spec007.collection).toEqual(image.episodes.spec007.collection);
    expect(s.player).toEqual(image.player);
    expect(v.advance(action, deciding)).toBe(last);
    host.move('W05'); host.move('W07','atlas');
    const again = creekVisit(host)!;
    expect(again.state).toMatchObject({ phase: 'proven', fields: row.fields, result: null, count: null });
    again.advance('cut', again.state);
    expect(rows(host.current())).toEqual([row]);
    expect(host.state.installs).toBe(2);
  });

  it.each([
    ['poison-reverse', report('wrong-direction'), 'reverse-does-not-withdraw-at-B'],
    ['omit', report('wrong-omission'), 'omission-has-no-metric'],
    ['omit', { ...marks, reverse: { round: 1, direction: 'BC', metric: 16 } }, 'omission-has-no-metric'],
    ['omit', { ...marks, reverse: 'r1.AB' }, 'omission-has-no-metric'],
    ['omit', { ...marks, breaking: { round: 2, direction: 'CB', metric: 16 } }, 'reverse-does-not-withdraw-at-B'],
    ['omit', { ...marks, lastFinite: 16 }, 'sixteen-unreachable'],
    ['omit', { ...marks, infinity: 17 }, 'sixteen-unreachable'],
    ['omit', { ...marks, usableAtInfinity: true }, 'sixteen-unreachable'],
  ] as const)('rejects %s %j, then files fresh evidence', (mode, answer, reason) => {
    const { host, v } = arrive();
    const before = host.current(), decision = prepare(v, mode);
    const failed = v.advance(answer, decision)!;
    expect(failed).toMatchObject({ phase: 'failed', result: { reason, residual: { proof: null } } });
    expect(host.current()).toBe(before);
    const reset = v.advance('retry', failed)!;
    expect(reset).toMatchObject({ phase: 'ready', attempt: 2, count: null, protected: null, result: null,
      stale: [{ result: failed.result, attempt: 1 }] });
    const next = prepare(v);
    expect(v.advance(marks, decision)).toBe(next);
    expect(v.advance('retry', failed)).toBe(next);
    expect(v.advance(marks, next)?.phase).toBe('proven');
    expect(rows(host.current())).toMatchObject([{ attempt: 2, staleReason: null }]);
  });

  it('keeps unsupported actions out of learner history', () => {
    const { host, v } = arrive();
    const deciding = prepare(v);
    expect(v.advance({ ...marks, reverse: null } as unknown as Report, deciding)).toBeNull();
    expect(v.state).toBe(deciding);
    expect(rows(host.current())).toHaveLength(0);
  });

  it.each(['lost','pending','departed','replaced','edited','refused','disposed'])('fences %s work', condition => {
    const { host } = arrive();
    host.state.snapshot = structuredClone(host.current());
    const v = creekVisit(host)!;
    const deciding = prepare(v);
    if (condition === 'lost') host.state.allowed = false;
    if (condition === 'pending') expect(host.access.travel.begin({ kind: 'walk', roomId: 'spec007:W05' }).ok).toBe(true);
    if (condition === 'departed') host.move('W05');
    if (condition === 'replaced') host.state.snapshot = structuredClone(host.current());
    if (condition === 'edited') Object.assign(segment(host.current()).journal, { personalNotes: 'New note' });
    if (condition === 'refused') host.state.refuse = true;
    if (condition === 'disposed') v.dispose();
    expect(v.advance(marks, deciding)).toBeNull();
    expect(rows(host.current())).toEqual([]);
    expect(host.state.installs).toBe(1);
  });

  it('reads the original retained segment after an Observatory return', () => {
    const host = game(sample('returned'));
    host.move('W07','atlas');
    expect(creekVisit(host)?.state).toMatchObject({ phase: 'proven', fields: { breaking: 'r1.CB' } });
    expect(rows(host.current())).toEqual([]);
    expect(host.state.installs).toBe(0);
  });

  it('checks four played origins and substitutions through both native readers', () => {
    const images: WildernessSnapshot[] = [];
    for (const source of [undefined, city('span'), city('courier'), sample('archive')]) {
      const { host, v } = arrive(source);
      const before = host.current().episodes.spec007;
      const mode = images.length % 2 ? 'omit' : 'poison-reverse';
      v.advance(report(mode === 'omit' ? 'omit.tuple' : 'reverse.event'), prepare(v, mode));
      const after = host.current().episodes.spec007;
      expect(after.archivedRuns).toEqual(before.archivedRuns);
      expect(after.activeRun!.origin).toEqual(before.activeRun!.origin);
      images.push(host.current());
    }
    for (const image of images.slice()) for (const patch of [{ fields: { breaking: 'r1.BC' } }, { fields: { lastFinite: 16 } },
      { fields: { infinity: 17 } }, { fields: { reachable: true } }, { staleReason: 'retry' }, { sourceRoomId: 'spec007:W08' },
      { atMs: 1000 }, { family: 'ipv6' }]) {
      const copy = structuredClone(image), row = rows(copy)[0]!;
      if ('fields' in patch) Object.assign(row.fields, patch.fields);
      else Object.assign(row, patch);
      images.push(copy);
    }
    const reader = createWildernessImageReader(), bytes = images.map(s => Buffer.from(JSON.stringify(s)));
    const codes = bytes.map(row => {
      const read = reader.readNative(row);
      return read.status === 'invalid' ? read.code : read.status;
    });
    expect(codes.slice(0,4)).toEqual(Array(4).fill('ready'));
    expect(codes.slice(4)).not.toContain('ready');
    const out = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d','auto_prepend_file=', '-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'], { input: bytes.map(row => row.toString('base64')).join('\n') + '\n',
      encoding: 'utf8', env: { LANG: 'C', LC_ALL: 'C' }, timeout: 30_000 });
    expect(out.trim().split('\n').map(line => JSON.parse(line)[0])).toEqual(codes);
  }, 35_000);
});

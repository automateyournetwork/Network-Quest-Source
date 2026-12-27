// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { masqueradeVisit, type MasqueradeVisit } from '../../../src/app/wilderness/masquerade-visit.ts';
import type { RipAction } from '../../../src/domain/network/rip.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { wildernessAtlasView } from '../../../src/ui/wilderness/atlas.ts';
import deck from '../../fixtures/spec007/T014/cases.json' with { type: 'json' };
import { city, game, segment } from './road-campaign.ts';

type Repair = Extract<RipAction, { type: 'repair-and-retest' }>;
const selected = (name: string) => deck.cases.find(c => c.id === 'NW08.' + name)!;
const repair = (name = 'repair.1') => selected(name).action as Repair;
const sample = (name: string): WildernessSnapshot => JSON.parse(readFileSync(
  'specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const objective = 'spec007:O08';
const rows = (s: WildernessSnapshot) => segment(s).journal.evidence.filter(e => e.subjectId === objective);
const gate = (s: WildernessSnapshot) => wildernessAtlasView(s)!.rooms.find(r => r.roomId === 'spec007:W08')!
  .exits.find(e => e.roomId === 'spec007:W09')!.gate;

function arrive(snapshot?: WildernessSnapshot, creek = false) {
  const host = game(snapshot);
  host.arrive();
  if (creek) { host.move('W05'); host.move('W07'); }
  host.move('W08');
  const v = masqueradeVisit(host);
  if (!v) throw Error('No W08');
  return { host, v };
}
function masks(v: MasqueradeVisit) {
  for (const step of ['unfold','summary','masks'] as const) v.advance(step, v.state);
  return v.state;
}
function retest(v: MasqueradeVisit, action = repair(), reverse = false) {
  masks(v);
  for (const step of action.edits) v.advance(step, v.state);
  v.advance({ type: 'retest', identify: action.identify, diagnosis: action.diagnosis }, v.state);
  const first = reverse ? 'R-to-L' : 'L-to-R';
  const before = v.state;
  v.advance(first, before);
  expect(v.advance(first, v.state)).toBe(v.state);
  expect(v.advance('file', v.state)?.phase).toBe('walk');
  expect(v.state.check).toEqual([first]);
  v.advance(reverse ? 'L-to-R' : 'R-to-L', v.state);
  return v.state;
}

describe('T114 · The Missing Masks', () => {
  it('admits only a playable W08 and keeps the Observatory closed until O08', () => {
    const host = game();
    expect(masqueradeVisit(host)).toBeNull();
    host.arrive();
    expect(masqueradeVisit(host)).toBeNull();
    host.move('W08');
    expect(() => host.move('W09')).toThrow(/O08/);
    expect(gate(host.current())).toMatchObject({ open: false, missing: [objective] });
    expect(masqueradeVisit(host)?.state.phase).toBe('ready');
    host.state.allowed = false;
    expect(host.access.visit('spec007:W08')).toBe(true);
    expect(masqueradeVisit(host)).toBeNull();
  });

  it('reveals only observed cold starts and makes no exchange while staging edits', () => {
    const { host, v } = arrive();
    const image = host.current(), first = v.state;
    expect(v.advance('file', first)).toBe(first);
    for (const [action, time] of [['unfold',0],['summary',30],['masks',60]] as const) {
      const observed = v.advance(action, v.state)!.observations.at(-1)!;
      expect(observed.events.filter(e => e.type !== 'card.read'))
        .toEqual(selected('inspect').expected.events.filter(e => e.type !== 'card.read' && e.t <= time));
      expect(observed.events.at(-1)?.t).toBe(time);
    }
    const state = v.state;
    expect(state.observations.at(-1)!.events).toEqual(selected('inspect').expected.events);
    expect(v.advance('v2', first)).toBe(state);
    expect(v.advance('file', state)).toBe(state);
    v.advance('no-auto', state);
    v.advance('v2', v.state);
    v.advance('no-auto', v.state);
    expect(v.state.edits).toEqual(['v2']);
    expect(v.state.observations).toBe(state.observations);
    expect(host.current()).toBe(image);
    expect(v.advance({ type: 'retest', identify: null!, diagnosis: 'missing-mask' }, v.state)).toBeNull();
    expect(v.state.phase).toBe('stage');
    expect(v.state.stale).toEqual([]);
  });

  it.each([1,2,3,4,5,6])('proves repair order %i and opens the actual road in both directions', i => {
    const { host, v } = arrive(undefined, i % 2 === 0);
    const image = host.current(), previous = JSON.stringify(image), id = 'repair.' + i;
    expect(segment(image).proofs['spec007:O06']).toBeUndefined();
    expect(segment(image).proofs['spec007:O07']).toBeUndefined();
    const ready = retest(v, repair(id), i % 2 === 0);
    expect(ready.observations.at(-1)!.events.filter(e => e.type !== 'card.read'))
      .toEqual(selected(id).expected.events.slice(0,-1));
    expect(host.current()).toBe(image);
    expect(gate(image).open).toBe(false);
    const done = v.advance('file', ready)!;
    expect(done.phase).toBe('proven');
    expect(done.result!.events).toEqual(selected(id).expected.events);
    expect(v.advance('file', ready)).toBe(done);
    const after = host.current(), row = rows(after)[0]!;
    expect(row).toMatchObject({ kind: 'proof', stepId: 'field-08', attempt: 1, modelId: 'spec007:NW08',
      family: 'ipv4', atMs: 0, layer: 3, staleReason: null, fields: { diagnosis: 'authentication-mismatch',
        version: 2, summary: 'none', routes: ['172.16.2.0/24','172.16.1.0/24'] } });
    expect(segment(after).proofs).toEqual({ ...segment(image).proofs, [objective]: row.id });
    expect(JSON.stringify(image)).toBe(previous);
    expect(after.episodes.spec001).toEqual(image.episodes.spec001);
    expect(after.episodes.spec002).toEqual(image.episodes.spec002);
    expect(after.player).toEqual(image.player);
    expect(after.outcomeHistory).toEqual(image.outcomeHistory);
    expect(after.episodes.spec007.collection).toEqual(image.episodes.spec007.collection);
    expect(gate(after).open).toBe(true);
    expect(wildernessAtlasView(after)!.marks).toContainEqual(expect.objectContaining({ roomId: 'spec007:W08', name: 'Settlement lit' }));
    host.move('W09'); host.move('W08');
    host.move(i % 2 ? 'W07' : 'W06'); host.move('W08','atlas');
    const again = masqueradeVisit(host)!;
    expect(again.state).toMatchObject({ phase: 'proven', fields: row.fields, observations: [], result: null });
    again.advance('unfold', again.state);
    expect(rows(host.current())).toEqual([row]);
    expect(host.state.installs).toBe(2);
  });

  it.each(['one-way','misdiagnosed','wrong-update','unchanged','auto','classful'])('rejects %s, then allows a fresh attempt', id => {
    const { host, v } = arrive();
    const image = host.current();
    const edits = { unchanged: [], auto: ['match-LR','v2'], classful: ['no-auto','match-LR'] } as const;
    const action = Object.hasOwn(edits, id) ? { ...repair(), edits: edits[id as keyof typeof edits] } : repair(id);
    const ready = retest(v, action);
    const failure = v.advance('file', ready)!;
    expect(failure.phase).toBe('failed');
    expect(failure.result!.residual.proof).toBeNull();
    if (!Object.hasOwn(edits, id)) expect(failure.result!.events).toEqual(selected(id).expected.events);
    expect(host.current()).toBe(image);
    expect(gate(image).open).toBe(false);
    expect(v.advance('retry', failure)).toMatchObject({ phase: 'ready', attempt: 2, observations: [], edits: [], check: [],
      stale: [{ attempt: 1, result: failure.result }] });
    const fresh = retest(v);
    expect(v.advance('file', ready)).toBe(fresh);
    expect(v.advance('file', fresh)?.phase).toBe('proven');
    expect(rows(host.current())).toMatchObject([{ attempt: 2, staleReason: null }]);
  });

  it.each(['lost','pending','departed','replaced','edited','refused','disposed'])('fences %s work', condition => {
    const { host } = arrive();
    host.state.snapshot = structuredClone(host.current());
    const v = masqueradeVisit(host)!;
    const ready = retest(v);
    if (condition === 'lost') host.state.allowed = false;
    if (condition === 'pending') expect(host.access.travel.begin({ kind: 'walk', roomId: 'spec007:W06' }).ok).toBe(true);
    if (condition === 'departed') host.move('W07');
    if (condition === 'replaced') host.state.snapshot = structuredClone(host.current());
    if (condition === 'edited') Object.assign(segment(host.current()).journal, { personalNotes: 'New note' });
    if (condition === 'refused') host.state.refuse = true;
    if (condition === 'disposed') v.dispose();
    expect(v.advance('file', ready)).toBeNull();
    expect(rows(host.current())).toEqual([]);
    expect(host.state.installs).toBe(1);
  });

  it('resolves the original proof after Return to the Observatory', () => {
    const host = game(sample('returned'));
    host.move('W08','atlas');
    expect(masqueradeVisit(host)?.state).toMatchObject({ phase: 'proven', fields: { version: 2 } });
    expect(rows(host.current())).toEqual([]);
    expect(gate(host.current()).open).toBe(true);
    expect(host.state.installs).toBe(0);
  });

  it('checks played origins and damaged copies through both native readers', () => {
    const images: WildernessSnapshot[] = [];
    for (const origin of [undefined, city('span'), city('courier'), sample('archive')]) {
      const { host, v } = arrive(origin);
      const before = host.current().episodes.spec007;
      expect(v.advance('file', retest(v))?.phase).toBe('proven');
      const after = host.current().episodes.spec007;
      expect(after.archivedRuns).toEqual(before.archivedRuns);
      expect(after.activeRun!.origin).toEqual(before.activeRun!.origin);
      images.push(host.current());
    }
    for (const image of images.slice()) for (const patch of [{ fields: { diagnosis: 'missing-mask' } },
      { fields: { version: 1 } }, { fields: { summary: 'auto' } }, { fields: { routes: ['172.16.1.0/24'] } },
      { fields: { routes: ['172.16.1.0/24','172.16.1.0/24'] } }, { staleReason: 'retry' },
      { sourceRoomId: 'spec007:W07' }, { atMs: 90000 }, { family: 'ipv6' }, { subjectId: 'spec007:O07' }]) {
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

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createIntroductionRuntime, startIntroduction } from '../../../src/app/adventure.ts';
import { loadIntroductionContent } from '../../../src/app/content.ts';
import { prepareWildernessResume } from '../../../src/app/wilderness/entry.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { inspectDeadLetter } from '../../../src/state/wilderness/postern.ts';
import { worldLocation } from '../../../src/state/wilderness/run.ts';
import {
  createWildernessTransitions, type TravelDestination, type TravelRequest, type TravelSource,
} from '../../../src/state/wilderness/transition.ts';
import records from '../../fixtures/spec007/T052/records.json';

const { registry } = loadIntroductionContent();
const reader = createWildernessImageReader();
const sample = (name: string): WildernessSnapshot => JSON.parse(
  readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const run = (s: WildernessSnapshot) => s.episodes.spec007.activeRun!;
const first = { runId: '00000073-0000-4000-8000-000000000001', segmentId: '00000073-0000-4000-8000-000000000002' };
const w01 = { roomId: 'spec007:W01', safePositionId: 'spec007:W01.entry', activity: 'stable-exploration' } as const;
const c12 = { roomId: 'spec002:C12', safePositionId: 'spec002:C12.entry', activity: 'stable-exploration' } as const;
const walk = { kind: 'walk', roomId: 'spec007:W02' } as const;
const back = { kind: 'return' } as const;
const fresh = { kind: 'start', first, registry } as const;
const at = (snapshot: WildernessSnapshot) => ({ snapshot, activity: worldLocation(snapshot)!.safeState });
const title = () => ({ snapshot: null, activity: null, runtime: createIntroductionRuntime() } as const);
const bytes = (s: unknown) => Buffer.from(JSON.stringify(s));

function host(source: TravelSource, permit: (d: TravelDestination) => boolean = () => true) {
  let live = source;
  const controller = createWildernessTransitions(() => live, permit);
  function stage(request: TravelRequest) {
    const old = live.snapshot;
    const step = controller.begin(request);
    if (!step.ok) throw Error(step.message);
    expect(live.snapshot).toBe(old);
    expect(controller.pending).toBe(true);
    expect(Object.isFrozen(step.destination)).toBe(true);
    expect(step).not.toHaveProperty('snapshot');
    return step;
  }
  function arrive(step: ReturnType<typeof stage>) {
    const result = step.finish({ ...step.destination });
    if (!result.ok) throw Error(result.message);
    expect(controller.pending).toBe(false);
    const installed = result.snapshot;
    expect(Object.isFrozen(installed)).toBe(true);
    expect(Object.isFrozen(run(installed).activeSegment.journal)).toBe(true);
    const checked = reader.readNative(bytes(installed));
    if (checked.status !== 'ready') throw Error(checked.status);
    expect(checked.canAutosave || checked.canReplace).toBe(false);
    expect(checked.snapshot).toEqual(installed);
    const { roomId, safePositionId, safeState } = worldLocation(installed)!;
    expect({ roomId, safePositionId, activity: safeState }).toEqual(step.destination);
    live = at(installed);
    return installed;
  }
  return { controller, stage, arrive, get live() { return live; }, replace(next: TravelSource) { live = next; } };
}

describe('T064 · landing at the Postern', () => {
  it.each([['span', 'IC-E1'], ['courier', 'IC-E2']] as const)('loads both ways only after %s service', (record, choice) => {
    const migrated = reader.read(bytes(records[record]));
    if (migrated.status !== 'ready') throw Error(migrated.status);
    const before = migrated.snapshot as WildernessSnapshot;
    const h = host(at(before));
    const request = { kind: 'postern', first } as const;
    const failed = h.stage(request);
    expect(failed.destination).toEqual(w01);
    expect(failed.finish('failed')).toMatchObject({ ok: false, reason: 'failed', recovery: { kind: 'continue' } });
    expect(h.live.snapshot).toBe(before);
    expect(before.episodes.spec007.activeRun).toBeNull();
    const field = h.arrive(h.stage(request));
    expect(run(field).origin.kind).toBe(choice);
    expect(run(field).activeSegment.proofs).toEqual({});
    const returning = h.stage(back);
    expect(returning.destination).toEqual(c12);
    const city = h.arrive(returning);
    expect(city).toEqual({ ...before, episodes: { ...before.episodes, spec007: field.episodes.spec007 } });
    expect(h.arrive(h.stage({ kind: 'postern' }))).toEqual(field);
    expect(returning.finish(c12)).toMatchObject({ ok: false, reason: 'settled' });
  });

  it('keeps both safe debriefs, party, notes and inventory through failed travel and repeated returns', () => {
    const full = sample('maximum');
    const h = host(at(full));
    const original = bytes(full);
    const atlas = { kind: 'atlas', roomId: w01.roomId } as const;
    expect(full.player.inventory.length).toBeGreaterThan(0);
    expect(h.stage(atlas).finish('failed').snapshot).toBe(full);
    expect(bytes(full).equals(original)).toBe(true);
    expect(h.live.activity).toBe('safe-continue');
    const field = h.arrive(h.stage(atlas));
    const frozen = bytes(field);
    const wrong = h.stage(back);
    expect(wrong.destination).toEqual({ ...c12, activity: 'safe-continue' });
    expect(wrong.finish(c12)).toMatchObject({ ok: false, reason: 'failed' });
    for (const bad of ['failed', 'cancelled', w01, { ...c12, safePositionId: 'spec002:C11.entry' }] as const) {
      const result = h.stage(back).finish(bad);
      expect(result.ok).toBe(false);
      expect(result.snapshot).toBe(field);
      expect(h.controller.pending).toBe(false);
      expect(bytes(field).equals(frozen)).toBe(true);
    }
    for (let i = 0; i < 2; ++i) {
      const city = h.arrive(h.stage(back));
      expect(city.episodes.spec002).toEqual(full.episodes.spec002);
      expect(city.player).toEqual(full.player);
      expect(h.live.activity).toBe('safe-continue');
      expect(h.arrive(h.stage({ kind: 'postern' }))).toEqual(field);
    }
  });

  it.each(['archive', 'compact', 'minimum'])('keeps %s playable after a barred return', name => {
    const source = sample(name);
    const h = host(at(source));
    const result = h.controller.begin(back);
    if (result.ok) throw Error('The closed Postern should never load');
    expect(result).toMatchObject({ ok: false, reason: name === 'minimum' ? 'unsigned' : 'shutdown',
      message: expect.stringMatching(/IC-E3|Hall/), recovery: { kind: 'continue', label: 'Continue playing' } });
    expect(result.snapshot).toBe(source);
    expect(h.controller.pending).toBe(false);
    expect(run(h.arrive(h.stage(walk))).roomId).toBe(walk.roomId);
  });

  it('leaves a prior service expedition playable after the city is replayed to shutdown', () => {
    const old = sample('postern');
    const shutdown = sample('archive');
    const source = { ...shutdown, episodeId: 'spec002' as const, episodes: { ...shutdown.episodes,
      spec007: { ...shutdown.episodes.spec007, activeRun: run(old) } } };
    const h = host(at(source));
    const offered = prepareWildernessResume(source, at(source).activity);
    if (!offered.ok) throw Error(offered.message);
    const request = { kind: 'resume', offered: offered.offer } as const;
    expect(h.stage(request).finish('failed').snapshot).toBe(source);
    const field = h.arrive(h.stage(request));
    expect(run(field)).toEqual(run(old));
    expect(h.controller.begin(back)).toMatchObject({ ok: false, reason: 'shutdown', snapshot: field });
    expect(h.arrive(h.stage(walk)).episodes.spec002).toEqual(source.episodes.spec002);
  });
});

describe('T064 · one pending arrival', () => {
  it('rejects overlap, ignores an old completion after cancellation, and refuses duplicate completion', async () => {
    const s = sample('minimum');
    const h = host(at(s));
    const first = h.stage(walk);
    expect(h.controller.begin(walk)).toMatchObject({ ok: false, reason: 'busy' });
    const delayed = Promise.resolve().then(() => first.finish(first.destination));
    expect(first.finish('cancelled')).toMatchObject({ ok: false, reason: 'cancelled', snapshot: s });
    const current = h.stage({ kind: 'walk', roomId: 'spec007:W03' });
    expect(await delayed).toMatchObject({ ok: false, reason: 'settled' });
    expect(h.controller.pending).toBe(true);
    const next = h.arrive(current);
    expect(run(next).activeSegment.journal.mapRoomIds).toEqual(['spec007:W01', 'spec007:W03']);
    expect(current.finish(current.destination)).toMatchObject({ ok: false, reason: 'settled', snapshot: next });
  });

  it('never restores a stale copy after a revised journal, new slot, logout or unsafe action', () => {
    for (const change of ['edit', 'clone', 'new', 'activity', 'logout']) {
      const s = sample('postern');
      const h = host(at(s));
      const step = h.stage(back);
      if (change === 'edit') Object.assign(run(s).activeSegment.journal, { personalNotes: 'A later observation.' });
      if (change === 'clone') h.replace(at(structuredClone(s)));
      if (change === 'new') h.replace(at(sample('maximum')));
      if (change === 'activity') h.replace({ snapshot: s, activity: 'active-encounter' });
      if (change === 'logout') h.replace(title());
      const result = step.finish(c12);
      expect(result).toMatchObject({ ok: false, reason: 'changed' });
      expect(result.snapshot).toBe(h.live.snapshot);
      expect(h.controller.pending).toBe(false);
    }
  });

  it('requires explicit playable access before staging and again on arrival', () => {
    const s = sample('postern');
    const checks: TravelDestination[] = [];
    let access: boolean | null = null;
    const h = host(at(s), target => {
      checks.push(target);
      if (access === null) throw Error('offline');
      return access;
    });
    expect(h.controller.begin(back)).toMatchObject({ ok: false, reason: 'access' });
    expect(h.controller.pending).toBe(false);
    access = true;
    const step = h.stage(back);
    access = false;
    expect(step.finish(c12)).toMatchObject({ ok: false, reason: 'access' });
    expect(h.live.snapshot).toBe(s);
    expect(checks).toEqual([c12, c12, c12]);
    expect(h.controller.pending).toBe(false);
  });

  it('does not trust a same-room mutable input even when its outer wrapper is frozen', () => {
    const s = Object.freeze(sample('postern'));
    const h = host(at(s));
    const prior = h.arrive(h.stage({ kind: 'atlas', roomId: w01.roomId }));
    expect(prior).not.toBe(s);
    Object.assign(run(s).activeSegment.journal, { personalNotes: 'Caller edit' });
    expect(run(prior).activeSegment.journal.personalNotes).toBe('');
    const next = h.arrive(h.stage(walk));
    expect(run(next).activeSegment.journal.personalNotes).toBe('');
    expect(h.arrive(h.stage({ kind: 'atlas', roomId: w01.roomId })).player).toEqual(prior.player);
  });

  it('never stages invalid, unsafe, undiscovered or locked destinations', () => {
    const source = sample('minimum');
    const h = host(at(source), () => { throw Error('unreachable'); });
    expect(h.controller.begin({ ...walk, roomId: 'spec007:W21' })).toMatchObject({ reason: 'no-road' });
    expect(h.controller.begin({ ...walk, kind: 'atlas' })).toMatchObject({ reason: 'undiscovered' });
    h.replace(at(sample('returned')));
    expect(h.controller.begin({ kind: 'atlas', roomId: 'spec007:W24' })).toMatchObject({
      ok: false, reason: 'locked', message: expect.stringMatching(/O18.*O23|O23.*O18/),
    });
    h.replace({ snapshot: source, activity: 'room-transition' });
    expect(h.controller.begin(walk)).toMatchObject({ reason: 'unsafe' });
    Object.assign(source, { cycle: source });
    h.replace(at(source));
    expect(h.controller.begin(walk)).toMatchObject({ reason: 'invalid' });
    expect(h.controller.pending).toBe(false);
  });
});

describe('T064 · title starts and recovery', () => {
  it('keeps a failed start at the title and a failed earlier level at W01', () => {
    const empty = title();
    const h = host(empty);
    expect(h.stage(fresh).finish('failed')).toMatchObject({ ok: false, snapshot: null, recovery: { kind: 'title' } });
    expect(empty.runtime).toEqual(createIntroductionRuntime());
    const field = h.arrive(h.stage(fresh));
    for (const level of ['spec001', 'spec002'] as const) {
      const request = { kind: 'earlier', level, registry } as const;
      expect(h.stage(request).finish('failed').snapshot).toBe(field);
      expect(field.episodes.spec007.entry).toBe('direct');
      const earlier = h.arrive(h.stage(request));
      expect(run(earlier)).toEqual(run(field));
      expect(earlier.episodeId).toBe(level);
      h.replace(at(field));
    }
  });

  it.each(['slot', 'game', 'request', 'status', 'new-account', 'generation', 'activity', 'city', 'runtime'])(
    'refuses an older direct start after a title change (%s)', change => {
      const empty = title();
      const h = host(empty);
      const step = h.stage(fresh);
      const { runtime } = empty;
      switch (change) {
        case 'slot': Object.assign(runtime.persistence, { knownSlot: { revision: 5 } }); break;
        case 'game': Object.assign(runtime, { game: startIntroduction(runtime, registry).game }); break;
        case 'request': Object.assign(runtime.persistence, { pendingRequest: {} }); break;
        case 'status': Object.assign(runtime.persistence, { status: 'saving' }); break;
        case 'new-account': Object.assign(runtime, { auth: { ...runtime.auth } }); break;
        case 'generation': Object.assign(runtime.auth, { clientGeneration: 1 }); break;
        case 'activity': Object.assign(runtime, { activity: { kind: 'active-encounter' } }); break;
        case 'city': Object.assign(runtime, { cityDecisionPending: true }); break;
        case 'runtime': h.replace(title()); break;
      }
      expect(step.finish(w01)).toMatchObject({ ok: false, reason: 'changed', snapshot: null });
      expect(h.controller.pending).toBe(false);
    });

  it.each(['archive', 'compact'])('retains both earlier realms through %s failures and retry', name => {
    const s = sample(name);
    const source = { ...s, episodeId: 'spec002' as const, episodes: { ...s.episodes,
      spec007: { ...s.episodes.spec007, activeRun: null } } };
    const offered = inspectDeadLetter(source);
    if (!offered.ok) throw Error(offered.message);
    const request = { kind: 'dead-letter', offered, first } as const;
    const h = host(at(source));
    expect(h.stage(request).finish('failed').snapshot).toBe(source);
    const field = h.arrive(h.stage(request));
    expect(run(field).origin).toEqual(run(s).origin);
    expect(run(field).activeSegment.proofs).toEqual({});
    expect(field.episodes.spec001).toEqual(s.episodes.spec001);
    expect(field.episodes.spec002).toEqual(s.episodes.spec002);
  });
});

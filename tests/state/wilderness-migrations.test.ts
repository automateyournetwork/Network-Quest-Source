// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-T220. Synthetic older saves and choice histories only. No network or provider.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { samples, olderRead, reader as legacy, hash } from '../../docs/evidence/spec007/review/earlier-wire.ts';
import frozen from '../../docs/evidence/spec007/T080/before-after.json';
import { createIntroductionRuntime } from '../../src/app/adventure.ts';
import { loadIntroductionContent } from '../../src/app/content.ts';
import { playLevelOneFromDirect } from '../../src/app/level-two-access.ts';
import { createWildernessAccountHost } from '../../src/app/wilderness/account.ts';
import { prepareDeadLetter, prepareWildernessResume, prepareWildernessStart } from '../../src/app/wilderness/entry.ts';
import { GameApi } from '../../src/services/game-api.ts';
import { createWildernessImageReader } from '../../src/state/migrations/wilderness-campaign.ts';
import type { CampaignState, CityRunHistory } from '../../src/state/types.ts';
import { campaignRoomAccess, createWildernessAccess } from '../../src/state/wilderness/access.ts';
import { command, stationProof } from '../../src/state/wilderness/binding.ts';
import type { WildernessSnapshot as Image } from '../../src/state/wilderness/campaign-types.ts';
import { inspectDeadLetter, preparePostern, preparePosternReturn } from '../../src/state/wilderness/postern.ts';
import { previewWildernessReplay, worldLocation } from '../../src/state/wilderness/run.ts';
import records from '../fixtures/spec007/T052/records.json';

const reader = createWildernessImageReader();
const run = (s: Image) => s.episodes.spec007.activeRun!;
const segment = (s: Image) => run(s).activeSegment;
const b1 = 'spec007:EW-B1', b2 = 'spec007:EW-B2';
const uuid = (n: number) => '22000000-0000-4000-8000-' + String(n).padStart(12, '0');
const wire = (s: unknown) => Buffer.from(JSON.stringify(s));
const first = { runId: uuid(20), segmentId: uuid(21) };
const bridge = 'tests/state/wilderness/migration-roundtrip.php';
const sample = (name: string): Image => JSON.parse(readFileSync(
  'specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const { span, courier, unfiled, isolation } = records as unknown as Record<keyof typeof records, CampaignState>;

function php(path: string, input: string, ...args: string[]) {
  return execFileSync(process.env['NQ_PHP_BIN'] ?? 'php', [
    '-d', 'auto_prepend_file=', '-d', 'auto_append_file=', '-d', 'error_reporting=-1', path, ...args,
  ], { input, encoding: 'utf8', env: { LANG: 'C', LC_ALL: 'C' }, timeout: 60_000, maxBuffer: 16 * 1024 * 1024 });
}

function migrate(input: Buffer) {
  const older = olderRead(input);
  const read = reader.read(input);
  if (read.status !== 'ready' || !read.migrated) throw Error('Missing migration ' + read.status);
  const native = wire(read.snapshot);
  expect(Buffer.from(read.originalBytes).equals(input)).toBe(true);
  expect(read.canReplace || read.canAutosave).toBe(false);
  expect(read.earlier).toEqual(older);
  expect(read.snapshot.episodes.spec007).toEqual({ earlierEpisodeId: older.snapshot.episodeId, activeRun: null,
    archivedRuns: [], collection: { itemIds: [], recruits: [], compendiumIds: [] } });
  expect(legacy.read(native)).toMatchObject({ status: 'unsupported', canReplace: false, canAutosave: false });
  const version = JSON.parse(input.toString());
  return { ...read, input: JSON.stringify({ source: input.toString('base64'), native: native.toString('base64') }),
    expected: [version.saveSchemaVersion, version.contentVersion, older.snapshot] };
}

function compare(rows: ReturnType<typeof migrate>[]) {
  const checked = php(bridge, rows.map(r => r.input).join('\n') + '\n', '--synthetic');
  expect(checked.trimEnd().split('\n').map(s => JSON.parse(s))).toEqual(rows.map(r => r.expected));
}

function native(images: Image[]) {
  const bytes = images.map(wire);
  for (const raw of bytes) {
    const read = reader.readNative(raw);
    if (read.status !== 'ready') throw Error('Client rejected ' + JSON.stringify([read.status, 'path' in read && read.path]));
    expect(read.snapshot).toEqual(JSON.parse(raw.toString()));
    expect(read.canAutosave || read.canReplace).toBe(false);
  }
  const checked = php('tests/state/wilderness/campaign-parity.php', bytes.map(b => b.toString('base64')).join('\n') + '\n');
  expect(checked.trimEnd().split('\n').map(s => JSON.parse(s))).toEqual(images.map(() => ['ready', '']));
}

function shutdown(previous: CityRunHistory[]): CampaignState {
  const city = isolation.episodes.spec002;
  return { ...isolation, episodes: { ...isolation.episodes, spec002: { ...city, archivedRuns: previous } },
    outcomeHistory: [...previous, city.activeRun].map(r => ({
      episodeId: 'spec002', runId: r.runId, operationId: r.choices['IC-B2']!.operationId,
    })) };
}

describe('EW-T220 · migrate without writing and check both versions independently', () => {
  it('keeps all eleven Underworld and city sources and their frozen v3 projections', () => {
    expect(samples.size).toBe(11);
    expect(frozen.rows).toHaveLength(11);
    compare(frozen.rows.map(pin => {
      const raw = samples.get(pin.name)!;
      const read = migrate(raw);
      expect(hash(raw)).toBe(pin.originalSha256);
      expect(hash(wire(read.snapshot))).toBe(pin.migratedSha256);
      return read;
    }));
  });

  it('preserves direct L2 before and after L1 play, with both filed services, unfiled service and shutdown', () => {
    const cases = [span, courier, unfiled, isolation];
    compare(cases.flatMap((source, i) => {
      const direct = migrate(wire(source)), later = migrate(wire(playLevelOneFromDirect(source)));
      expect(direct.snapshot.entry).toBe('direct');
      expect(later.snapshot).not.toHaveProperty('entry');
      expect(later.snapshot.episodeId).toBe('spec001');
      expect(later.snapshot.episodes.spec002).toEqual(source.episodes.spec002);
      expect(later.dispatch).toEqual(direct.dispatch);
      expect(direct.dispatch).toMatchObject(i === 3 ? { kind: 'shutdown', verdict: 'IC-E3' }
        : { kind: 'service', verdict: i ? 'IC-E2' : 'IC-E1', filed: source !== unfiled });
      return [direct, later];
    }));
  });

  it('checks IC-E3 after either service, missing archives and a foreign adventure offer', () => {
    const rows = [migrate(wire(shutdown([])))];
    expect(inspectDeadLetter(rows[0]!.snapshot)).toMatchObject({ ok: false, reason: 'no-archive' });
    const fields: Image[] = [];
    for (const service of [span, courier]) {
      const { runId, journal, choices, achievementIds } = service.episodes.spec002.activeRun;
      for (const copy of [true, false]) {
        const archived = { runId, choices, achievementIds,
          journal: copy ? journal : { ...journal, evidence: journal.evidence.slice(0, -1) } };
        const migrated = migrate(wire(shutdown([archived])));
        rows.push(migrated);
        const source = migrated.snapshot;
        const offer = inspectDeadLetter(source);
        if (!offer.ok) throw Error(offer.message);
        expect(offer.origin).toMatchObject({ sourceRunId: runId, verdictId: choices['IC-B2']!.operationId,
          letter: copy ? 'copy' : 'example', leadId: copy ? journal.evidence.at(-1)!.id : null });
        const activity = worldLocation(source)!.safeState;
        const foreign = { ...offer, adventureId: sample('minimum').adventureId };
        expect(foreign.adventureId).not.toBe(offer.adventureId);
        expect(prepareDeadLetter(source, activity, foreign, first)).toMatchObject({ ok: false, reason: 'case-changed' });
        const field = prepareDeadLetter(source, activity, offer, first);
        if (!field.ok) throw Error(field.message);
        expect(preparePosternReturn(field.snapshot, run(field.snapshot).safeState)).toMatchObject({ ok: false, reason: 'shutdown' });
        fields.push(field.snapshot);
      }
    }
    compare(rows);
    native(fields);
    // A substituted archive must also fail if someone bypasses the title
    // and presents the altered record directly to either native reader.
    const foreign = sample('minimum').adventureId;
    const path = '/episodes/spec007/activeRun/origin';
    const attempts = fields.map(field => {
      const image = structuredClone(field);
      Object.assign(run(image).origin, { sourceRunId: foreign });
      const raw = wire(image);
      expect(reader.readNative(raw)).toMatchObject({ status: 'invalid', code: 'reference', path,
        canAutosave: false, canReplace: false });
      return raw.toString('base64');
    });
    const refusals = php('tests/state/wilderness/campaign-parity.php', attempts.join('\n') + '\n');
    expect(refusals.trimEnd().split('\n').map(s => JSON.parse(s))).toEqual(fields.map(() => ['reference', path]));
  });

  it('starts L3 directly, keeps an explored return and resumes an older dispatch after a later city shutdown', () => {
    const direct = prepareWildernessStart(createIntroductionRuntime(), loadIntroductionContent().registry, first);
    if (!direct.ok) throw Error(direct.message);
    expect(direct.snapshot.episodes.spec007.entry).toBe('direct');
    expect(run(direct.snapshot).origin).toEqual({ kind: 'direct' });
    const cleared = migrate(wire(span)).snapshot;
    const entered = preparePostern(cleared, worldLocation(cleared)!.safeState, first);
    if (!entered.ok) throw Error(entered.message);
    let live = entered.snapshot;
    const access = createWildernessAccess(() => ({ snapshot: live, activity: worldLocation(live)!.safeState }),
      () => ({ episode1: true, episode2: true, episode3: true }));
    for (const [kind, roomId] of [['walk', 'spec007:W02'], ['atlas', 'spec007:W01']] as const) {
      const step = access.travel.begin({ kind, roomId });
      if (!step.ok) throw Error(step.message);
      const arrived = step.finish(step.destination);
      if (!arrived.ok) throw Error(arrived.message);
      live = arrived.snapshot;
    }
    const back = preparePosternReturn(live, run(live).safeState);
    if (!back.ok) throw Error(back.message);
    expect(back.snapshot.episodes.spec002).toEqual(cleared.episodes.spec002);
    expect(segment(back.snapshot).journal.mapRoomIds).toContain('spec007:W02');
    const closed = migrate(wire(isolation)).snapshot;
    live = { ...closed, episodes: { ...closed.episodes, spec007: back.snapshot.episodes.spec007 } };
    const atTitle = live;
    const offer = prepareWildernessResume(live, worldLocation(live)!.safeState);
    if (!offer.ok) throw Error(offer.message);
    for (const failed of [true, false]) {
      const step = access.travel.begin({ kind: 'resume', offered: offer.offer });
      if (!step.ok) throw Error(step.message);
      const arrived = step.finish(failed ? 'failed' : step.destination);
      expect(arrived.ok).toBe(!failed);
      if (arrived.ok) live = arrived.snapshot;
      else expect(arrived.snapshot).toBe(atTitle);
    }
    expect(live.episodes.spec002).toEqual(isolation.episodes.spec002);
    expect(run(live)).toEqual(run(back.snapshot));
    expect(access.travel.begin({ kind: 'return' })).toMatchObject({ ok: false, reason: 'shutdown' });
    native([direct.snapshot, entered.snapshot, back.snapshot, atTitle, live]);
  });
});

interface Story { label: string; unsigned: Image; accord: Image; hearing: Image; verdict: Image }
const { choicePairs }: { choicePairs(): Iterable<Story> } =
  await import(new URL('../../docs/evidence/spec007/review/choice-pairs.mjs', import.meta.url).href);
const stories = new Map(Array.from(choicePairs(), row => [row.label, row]));
interface ResponseData { status: number; headers: Record<string, string>; body: string }
interface View { save: ResponseData; decisions: ResponseData }
interface Journey {
  empty: ResponseData; accord: View; verdict: View; complete: View; steps: View[]; saved: View;
  exit: Pick<ResponseData, 'status' | 'headers'>;
}

function restart(image: Image, action: 'return' | 'replay', offset: number) {
  const activity = run(image).safeState;
  const review = previewWildernessReplay(image, activity, action);
  if (!review.ok) throw Error('Preview ' + action);
  const decision = { kind: 'confirm' as const, operationId: uuid(offset), segmentId: uuid(offset + 1),
    ...(action === 'return' ? {} : { runId: uuid(offset + 2) }) };
  const result = review.decide(image, activity, decision);
  if (!result.ok) throw Error('Confirm ' + action);
  const next = result.snapshot;
  const retained = Object.fromEntries(Object.entries(segment(image).proofs).filter(([id]) => /^spec007:(O0[1-8]|X[1238])$/.test(id)));
  expect(segment(next).proofs).toEqual(action === 'return' ? retained : {});
  expect(segment(next).choices).toEqual({ [b1]: null, [b2]: null });
  expect(run(next).roomId).toBe(action === 'return' ? 'spec007:W09' : 'spec007:W01');
  expect(next.episodes.spec001).toEqual(image.episodes.spec001);
  expect(next.episodes.spec002).toEqual(image.episodes.spec002);
  expect(next.outcomeHistory).toEqual(image.outcomeHistory);
  expect(reader.readNative(wire(next)).status).toBe('ready');
  return { action, decision, next, proof: stationProof(image) };
}

// Only /session is fabricated. The account host and GameApi consume the unedited
// /save and /wilderness/decisions route responses, including capability headers.
async function account(current: Image, save: ResponseData, decisions: ResponseData | undefined, google: boolean,
  exit?: Journey['exit']) {
  const origin = 'https://game.example', apiBase = '/arcade/play/network-quest/api/v1';
  const provider = google ? 'google' : 'github';
  const install = vi.fn(() => true);
  const runtime = { ...createIntroductionRuntime(), wilderness: current };
  const api = new GameApi({ origin, apiBase, fetch: async (url, init) => {
    const path = String(url).slice((origin + apiBase).length);
    if (exit && (path === '/account' && init?.method === 'DELETE' || path === '/logout' && init?.method === 'POST')) {
      return new Response(null, exit);
    }
    if ((init?.method ?? 'GET') !== 'GET') throw Error('Unexpected write');
    if (path === '/session') return Response.json({ state: 'authenticated', csrfToken: 'c'.repeat(43), provider,
      displayName: 'Synthetic traveler', expiresAt: '2030-01-01T12:00:00Z', saveSummary: null, preferences: {
        revision: 1, etag: '"prefs-1"', values: { autosaveEnabled: false, musicVolume: 0.5, effectsVolume: 1,
          voiceVolume: 0, captions: true, reducedMotion: 'system', textScale: 1 } } },
    { headers: { 'Cache-Control': 'no-store' } });
    const response = path === '/save' ? save : path === '/wilderness/decisions' ? decisions : undefined;
    if (!response) throw Error('Unexpected GET ' + path);
    return new Response(response.body, { status: response.status, headers: response.headers });
  } });
  await api.getSession();
  const host = createWildernessAccountHost({ api, runtime: () => runtime, city: () => undefined, signIn: vi.fn(),
    rights: () => ({ episode1: true, episode2: true, episode3: true }),
    cancelSignIn: vi.fn(), changed: vi.fn(), mirror: vi.fn(), install });
  await host.read();
  const state = host.account();
  if (state.kind !== 'signed') throw Error('Synthetic session failed');
  expect(state.provider).toBe(provider);
  expect(install).not.toHaveBeenCalled();
  return { api, host, state, install };
}

async function load(current: Image, view: View, expected: Image, google: boolean) {
  const { host, state, install } = await account(current, view.save, view.decisions, google);
  const slot = state.slot;
  if (!slot || slot === 'unknown') throw Error('Expected restored ' + run(expected).roomId + '. ' + host.notice);
  expect(slot.snapshot).toEqual(expected);
  const result = await host.submit({ action: 'load', generation: state.generation, revision: slot.revision,
    operationId: uuid(99), current, candidate: slot.snapshot }, new AbortController().signal, () => {});
  if (typeof result !== 'object') throw Error('Load failed with ' + result);
  expect(result.apply()).toBe(true);
  expect(install).toHaveBeenCalledTimes(1);
  expect(install).toHaveBeenCalledWith(expected, JSON.parse(view.save.body).summary);
  return slot.snapshot;
}

describe('EW-T220 · one saved revision and newer account decisions', () => {
  // Pinned against the original independent T056 hearing assembly before
  // sending the first byte to PHP. Include row order and stale flags.
  it.each([
    ['postern/Link-State/E1/core', 'f29dfd423ec54ec3c6dd5f97c317e10c47da349f8d2731263a57ed764b4474bd'],
    ['returned/DUAL/E2/core', '0322431e44b11edc579cd5de5735d4ae5dedc525e4a8e8cb39163306d1fbe40c'],
    ['minimum/Link-State/E3/core', '7fefd3e9d8c3221e52c69ff87ed2eab5e77d655d7bf8a028b08bfc1d346a0d63'],
    ['archive/DUAL/E4/stations', 'c90870ce9bf8993331cd266fd51af0814ac29ec60d6ef951899a8cc01318e26b'],
  ] as const)('restores %s without any save between W09 and W24', async (label, digest) => {
    const { unsigned, accord, verdict } = structuredClone(stories.get(label)!);
    Object.assign(segment(unsigned).journal, { personalNotes: 'This W09 entry is on the account.' });
    Object.assign(segment(accord).journal, { personalNotes: 'Only in the W09 tab.' });
    Object.assign(segment(verdict).journal, { personalNotes: 'Only in the W24 tab.' });
    const observed = segment(verdict).journal.evidence;
    expect(hash(wire(observed))).toBe(digest);
    const session = { adventureId: unsigned.adventureId, revision: 1, generation: 1, base: hash(wire(unsigned)), attachProof: true as const };
    const commands = { [b1]: command(accord, session, b1).body, [b2]: command(verdict, session, b2).body };
    expect(JSON.stringify(commands)).not.toContain('Only in the');
    const recovered = structuredClone(unsigned);
    Object.assign(segment(recovered).journal, { evidence: observed, mapRoomIds: segment(verdict).journal.mapRoomIds });
    Object.assign(segment(recovered), { choices: segment(verdict).choices, proofs: segment(verdict).proofs });
    Object.assign(recovered, { outcomeHistory: verdict.outcomeHistory });
    Object.assign(recovered.episodes.spec007.collection, { itemIds: ['spec007:item-quartermasters-invitation'] });
    native([unsigned, accord, verdict, recovered]);
    const google = label.includes('/DUAL/');
    const data: Pick<Journey, 'accord' | 'verdict' | 'saved'> = JSON.parse(php(bridge,
      JSON.stringify({ unsigned, accord, verdict, google, commands, recovered }) + '\n', '--synthetic'));
    expect(data.verdict.save.body).toBe(data.accord.save.body);
    expect(JSON.parse(data.verdict.save.body).snapshot).toEqual(unsigned);
    expect(data.verdict.decisions.body).not.toContain('Only in the');
    const overlay = JSON.parse(data.verdict.decisions.body);
    expect(overlay).toMatchObject({ revision: 1, savedEpoch: 0, epoch: 2,
      changes: [{ action: b1 }, { action: b2 }], active: { roomId: 'spec007:W09' },
      missingObservationIds: observed.slice(segment(unsigned).journal.evidence.length).map(e => e.id) });
    const restored = await load(unsigned, data.verdict, recovered, google);
    expect(hash(wire(segment(restored).journal.evidence))).toBe(digest);
    expect(JSON.parse(data.saved.decisions.body)).toMatchObject({ revision: 2, savedEpoch: 2, epoch: 2,
      changes: [], missingObservationIds: [] });
    await load(unsigned, data.saved, recovered, google);
  }, 30_000);

  const legacyRows = ['minimum/DUAL/E4/stations', 'postern/Link-State/E1/core', 'returned/DUAL/E2/core',
    'archive/Link-State/E3/stations', 'compact/DUAL/E3/stations'];
  const withReceipts = ['minimum/Link-State/E3/core', 'archive/DUAL/E4/stations'];
  it.each([...legacyRows, ...withReceipts])('%s', async label => {
    const story = stories.get(label)!;
    const opposite = structuredClone(story.accord);
    const winning = segment(story.accord).choices[b1]!;
    Object.assign(segment(opposite).choices[b1]!, { operationId: uuid(90), option: winning.option === 'DUAL' ? 'Link-State' : 'DUAL' });
    native([story.unsigned, story.accord, opposite, story.hearing, story.verdict]);
    const first = restart(story.verdict, 'return', 1);
    const second = restart(first.next, 'return', 4);
    const replay = restart(second.next, 'replay', 7);
    const steps = [first, second, replay], google = label.includes('/DUAL/');
    const remove = label.endsWith('/core');
    const attached = withReceipts.includes(label);
    const session = (image: Image, revision: number) => ({ adventureId: image.adventureId, revision, generation: 1,
      base: hash(wire(image)), attachProof: true as const });
    const commands = attached ? {
      [b1]: command(story.accord, session(story.unsigned, 1), b1).body,
      [b2]: command(story.verdict, session(story.hearing, 2), b2).body,
    } : undefined;
    const base = attached ? hash(wire(story.verdict)) : undefined;
    const data: Journey = JSON.parse(php(bridge,
      JSON.stringify({ ...story, opposite, steps, google, delete: remove, commands, base }) + '\n', '--synthetic'));
    expect((await account(story.unsigned, data.empty, undefined, google)).state.slot).toBeNull();
    expect(JSON.parse(data.accord.decisions.body)).toMatchObject({ revision: 1, savedEpoch: 0, epoch: 1,
      changes: [{ action: b1, signature: winning }], missingObservationIds: [] });
    await load(story.unsigned, data.accord, story.accord, google);
    // W24 added an observation after the prepared save. Its identity belongs to the server.
    // The hearing alone cannot supply that row or reopen the signed decision.
    const missing = segment(story.verdict).journal.evidence.find(e => e.stepId === 'bundles')!;
    expect(JSON.parse(data.verdict.decisions.body)).toMatchObject({ revision: 2, savedEpoch: 1, epoch: 2,
      changes: [{ action: b2, signature: segment(story.verdict).choices[b2] }], missingObservationIds: [missing.id] });
    const ruling = JSON.parse(data.verdict.decisions.body);
    if (attached) {
      const operation = segment(story.verdict).choices[b2]!.operationId;
      expect(ruling.proofReceipts[operation].evidence).toEqual([missing]);
      // The service confirms the observations. The saved position remains at preparation.
      const restored = structuredClone(story.verdict);
      Object.assign(run(restored), { safeState: run(story.hearing).safeState });
      // Keep the saved item order. The only earned addition is the Invitation.
      Object.assign(restored.episodes.spec007.collection, {
        itemIds: [...story.hearing.episodes.spec007.collection.itemIds, 'spec007:item-quartermasters-invitation'],
      });
      await load(story.unsigned, data.verdict, restored, google);
      delete ruling.proofReceipts;
    }
    const guarded = await account(story.unsigned, data.verdict.save,
      { ...data.verdict.decisions, body: JSON.stringify(ruling) }, google);
    expect(guarded.state.slot).toBe('unknown');
    expect(guarded.host.notice).toMatch(/nothing was changed|untouched|unchanged/i);
    await load(story.unsigned, data.complete, story.verdict, google);
    await load(story.unsigned, data.saved, replay.next, google);
    for (const level of ['episode1', 'episode2'] as const) {
      const rights = { episode1: true, episode2: true, episode3: true, [level]: false };
      expect(campaignRoomAccess(level === 'episode1' ? 'spec001:R11' : 'spec002:C05', rights)).toBe('scenic');
      expect(campaignRoomAccess('spec007:W24', rights)).toBe('play');
    }
    for (const [i, step] of steps.entries()) {
      const view = data.steps[i]!, overlay = JSON.parse(view.decisions.body);
      expect(overlay).toMatchObject({ revision: 3, savedEpoch: 2, epoch: i + 3, savedSegmentId: segment(story.verdict).segmentId,
        missingObservationIds: [], staleObservations: {}, active: { runId: run(step.next).runId,
          segmentId: step.decision.segmentId, roomId: run(step.next).roomId, proofReferences: segment(step.next).proofs } });
      expect(view.save.body).toBe(data.complete.save.body);
      await load(story.unsigned, view, step.next, google);
    }
    // A genuine, complete pre-return slot cannot cover gaps, a stale
    // observation, or a substituted receipt. No partial prefix may install.
    const view = data.steps.at(-1)!;
    const actual = JSON.parse(view.decisions.body);
    const lost = Object.values(segment(story.verdict).proofs)[0]!;
    for (const edit of [
      { missingObservationIds: [lost] }, { staleObservations: { [lost]: 'retry' } },
      { adventureId: uuid(91) }, { savedSegmentId: uuid(92) }, { savedEpoch: 1 },
      { changes: [actual.changes[0], actual.changes[0], actual.changes[2]] },
      { changes: [{ ...actual.changes[0], retained: {} }, ...actual.changes.slice(1)] },
      { active: { ...actual.active, roomId: 'spec007:W09' } },
    ]) {
      const bad = { ...view.decisions, body: JSON.stringify({ ...actual, ...edit }) };
      const refused = await account(story.unsigned, view.save, bad, google);
      expect(refused.state.slot).toBe('unknown');
      expect(refused.host.accord.current()).toBeNull();
    }
    const departing = await account(story.unsigned, data.saved.save, data.saved.decisions, google, data.exit);
    const reply = remove ? await departing.api.deleteAccount('A'.repeat(43)) : await departing.api.logout();
    expect(reply.ok).toBe(true);
    expect(departing.host.account()).toEqual({ kind: 'guest' });
    expect(departing.host.accord.current()).toBeNull();
  }, 30_000);
});

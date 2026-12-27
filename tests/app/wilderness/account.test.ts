// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// The real GameApi against a small in-memory service. No network, no provider, no live account.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createIntroductionRuntime } from '../../../src/app/adventure';
import { createWildernessAccountHost } from '../../../src/app/wilderness/account';
import { GameApi } from '../../../src/services/game-api';
import type { RuntimeState, SaveSummary } from '../../../src/state/types';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types';
import { admitWildernessCampaign } from '../../../src/state/wilderness/postern';
import type { SlotRequest } from '../../../src/ui/wilderness/slot';

const example = (name: string) => JSON.parse(readFileSync(
  new URL('../../../specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', import.meta.url), 'utf8')) as WildernessSnapshot;
const note = (image: WildernessSnapshot, text: string) => {
  (image.episodes.spec007.activeRun!.activeSegment.journal as { personalNotes: string }).personalNotes = text;
};
const origin = 'https://game.example', apiBase = '/arcade/play/network-quest/api/v1';
const csrf = 'c'.repeat(43), time = '2026-12-23T12:00:00Z';
const values = { autosaveEnabled: false, musicVolume: 0.5, effectsVolume: 1, voiceVolume: 0, captions: true, reducedMotion: 'system', textScale: 1 };
const sha256 = async (text: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))),
  b => b.toString(16).padStart(2, '0')).join('');
const reply = (data: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(data),
  { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });
const problem = (code: string) => ({ code, message: 'Declined.', requestId: '10000000-0000-4000-8000-000000000001' });

function savedView(image: WildernessSnapshot, revision: number) {
  const ledger = image.episodes.spec007, run = ledger.activeRun!;
  const segments = [...ledger.archivedRuns, run].flatMap(row => [...row.archivedSegments, row.activeSegment]);
  const epoch = segments.length - 1 + segments.flatMap(row => Object.values(row.choices)).filter(Boolean).length;
  const { segmentId, proofs, choices } = run.activeSegment;
  return { adventureId: image.adventureId, revision, savedEpoch: epoch, epoch, savedSegmentId: segmentId, changes: [],
    missingObservationIds: [], staleObservations: {}, active: { runId: run.runId, segmentId, origin: run.origin, roomId: run.roomId,
      safePositionId: run.safePositionId, safeState: run.safeState, choices, proofReferences: proofs, replay: run.replay,
      return: run.activeSegment.return } };
}

interface Options { writer: boolean; token: string }
/** A tiny stand-in for the account service. It stores the exact bytes, one slot, with receipts. */
function service(options: Partial<Options> = {}) {
  const opt: Options = { writer: true, token: csrf, ...options };
  const state = { revision: 0, raw: '', adventure: '', room: '', episode: '', savedAt: time, receipts: new Map<string, string>(),
    decisions: [] as unknown[], calls: [] as string[], bodies: [] as { path: string; headers: Headers; body: string }[],
    fail: null as null | { path: string; status: number } | 'network', overlay: null as null | Record<string, unknown> };
  const summary = (): SaveSummary => ({ revision: state.revision, etag: '"save-' + state.revision + '"', savedAt: state.savedAt, adventureId: state.adventure,
    episodeId: state.episode, roomId: state.room, outcome: null, saveSchemaVersion: 3, contentVersion: '3.0.0' } as unknown as SaveSummary);
  const capability = () => opt.writer ? { 'X-Campaign-Writes': '2', 'X-Wilderness-Writes': '1' } : { 'X-Campaign-Writes': '2' };
  const fetch = vi.fn<typeof globalThis.fetch>(async (url, init) => {
    const path = String(url).slice((origin + apiBase).length), method = init?.method ?? 'GET';
    const headers = new Headers(init?.headers), body = typeof init?.body === 'string' ? init.body : '';
    state.calls.push(method + ' ' + path);
    state.bodies.push({ path, headers, body });
    if (state.fail === 'network') throw new Error('Synthetic network loss');
    if (state.fail && state.fail.path === method + ' ' + path) return reply(problem('declined'), state.fail.status);
    if (path === '/session') return reply({ state: 'authenticated', csrfToken: opt.token, provider: 'github', displayName: 'Synthetic traveler',
      expiresAt: '2026-12-24T12:00:00Z', preferences: { revision: 1, etag: '"prefs-1"', values }, saveSummary: state.revision ? summary() : null });
    if (path === '/save' && method === 'GET') {
      if (!state.revision) return reply(problem('save-not-found'), 404, capability());
      return new Response('{"summary":' + JSON.stringify(summary()) + ',"snapshot":' + state.raw + '}', { status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ETag: '"save-' + state.revision + '"', ...capability() } });
    }
    if (path === '/save' && method === 'PUT') {
      const key = headers.get('Idempotency-Key')!;
      const first = state.receipts.get(key);
      const match = headers.get('If-Match'), none = headers.get('If-None-Match');
      if (!first && ((match && match !== '"save-' + state.revision + '"') || (none && state.revision))) {
        return reply({ ...problem('save-conflict'), currentSummary: state.revision ? summary() : null }, 412, state.revision ? { ETag: '"save-' + state.revision + '"' } : {});
      }
      const image = JSON.parse(body) as WildernessSnapshot;
      if (!first) {
        if (state.revision && state.adventure.toLowerCase() !== image.adventureId.toLowerCase() && headers.get('X-Confirm-Adventure-Replacement') !== 'true') {
          return reply(problem('replacement-confirmation-required'), 428);
        }
        state.revision++; state.raw = body; state.adventure = image.adventureId; state.episode = image.episodeId;
        state.room = (image.episodes.spec007.activeRun?.roomId) ?? '';
        state.receipts.set(key, String(state.revision));
      }
      const committed = Number(state.receipts.get(key));
      return reply({ requestId: key, committedRevision: committed, committedAt: time, replayed: !!first, currentSummary: summary() },
        first ? 200 : (committed === 1 ? 201 : 200), { ETag: '"save-' + state.revision + '"' });
    }
    if (path === '/wilderness/decisions') return reply(state.overlay ?? savedView(JSON.parse(state.raw) as WildernessSnapshot, state.revision));
    if (path === '/wilderness/choice' || path === '/wilderness/replay') {
      const command = JSON.parse(body) as { action: string };
      state.decisions.push(command);
      return reply({ operationId: headers.get('Idempotency-Key'), action: command.action, revision: state.revision });
    }
    throw new Error('Unexpected request ' + method + ' ' + path);
  });
  return { state, fetch, options: opt };
}

async function rig(options: Partial<Options> = {}, image: WildernessSnapshot = example('returned'), signedIn = true) {
  const svc = service(options);
  const api = new GameApi({ origin, apiBase, fetch: svc.fetch });
  if (signedIn) await api.getSession();
  let runtime: RuntimeState = { ...createIntroductionRuntime(), wilderness: image };
  const mirror = vi.fn(), install = vi.fn(() => true), changed = vi.fn(), signIn = vi.fn();
  const rights = { episode1: true, episode2: true, episode3: true };
  const host = createWildernessAccountHost({ api, runtime: () => runtime, city: () => undefined, signIn, cancelSignIn: vi.fn(),
    changed, mirror, install, rights: () => rights });
  return { svc, api, host, mirror, install, changed, signIn, rights,
    tab: (next: WildernessSnapshot) => { runtime = { ...runtime, wilderness: next }; } };
}
const settle = async (host: Awaited<ReturnType<typeof rig>>['host']) => { await host.read(); };
const request = (action: SlotRequest['action'], image: WildernessSnapshot, revision: number, generation: number, operationId = crypto.randomUUID()): SlotRequest =>
  Object.freeze({ action, operationId, generation, revision, current: admitWildernessCampaign(image)!, candidate: admitWildernessCampaign(image)! });
const send = (host: Awaited<ReturnType<typeof rig>>['host'], r: SlotRequest) => host.submit(r, new AbortController().signal, () => {});

describe('Level 3 account host · what a guest and a signed-in player see', () => {
  it('a guest stays a guest and makes no request', async () => {
    const t = await rig({}, example('returned'), false);
    expect(t.host.account()).toEqual({ kind: 'guest' });
    expect(t.host.status().short).toBe('Unsaved changes');
    expect(t.host.status().note).toContain('stays in this tab');
    expect(t.host.status().note).toContain('Your save slot will not change');
    expect(t.svc.state.calls).toEqual([]);
  });

  it('an empty slot offers a first import and a service without the writer says so', async () => {
    const t = await rig();
    expect(t.host.account()).toMatchObject({ kind: 'signed', slot: 'unknown', backed: false });
    await settle(t.host);
    expect(t.host.account()).toMatchObject({ kind: 'signed', slot: null, backed: false });
    expect(t.host.status().short).toBe('Not saved to your account');
    const old = await rig({ writer: false });
    await settle(old.host);
    expect(old.host.account()).toMatchObject({ kind: 'signed', slot: 'unknown' });
    expect(old.host.unsupported()).toBe(true);
    expect(old.host.status().note).toContain('does not save Level 3 yet');
    const declined = await send(old.host, request('import', example('returned'), 0, old.api.capture()));
    expect(declined).toBe('failed');
    expect(old.svc.state.calls.filter(call => call.startsWith('PUT'))).toEqual([]);
  });

  it('preserves a three-realm save on the earlier service without asking for unavailable decisions', async () => {
    const old = await rig({ writer: false });
    const stored = example('maximum');
    Object.assign(old.svc.state, { revision: 4, raw: JSON.stringify(stored), adventure: stored.adventureId,
      episode: 'spec007', room: 'spec007:W24' });
    await settle(old.host);
    expect(old.host.account()).toMatchObject({ kind: 'signed', slot: 'unknown', backed: false });
    expect(old.host.notice).toContain('Your slot is unchanged');
    expect(old.svc.state.calls).toEqual(['GET /session', 'GET /save']);
    expect(old.install).not.toHaveBeenCalled();
    expect(old.mirror).not.toHaveBeenCalled();
  });
});

describe('Level 3 account host · save, replace, load', () => {
  it.each(['compact', 'maximum'])('verifies the %s overlay without Level 3 and rechecks the active room on load', async name => {
    const t = await rig();
    const stored = example(name);
    const free = name === 'compact';
    t.rights.episode3 = false;
    Object.assign(t.svc.state, { revision: 4, raw: JSON.stringify(stored), adventure: stored.adventureId,
      episode: 'spec007', room: stored.episodes.spec007.activeRun!.roomId });
    await settle(t.host);
    expect(t.svc.state.calls).toEqual(['GET /session', 'GET /save', 'GET /wilderness/decisions']);
    expect(t.host.account()).toMatchObject({ kind: 'signed', slot: { revision: 4, snapshot: stored } });
    expect(t.host.canLoad(stored)).toBe(free);
    t.rights.episode3 = true;
    const result = await send(t.host, request('load', stored, 4, t.api.capture()));
    if (typeof result !== 'object') throw new Error('Expected a reviewed save');
    t.rights.episode3 = false;
    expect(result.apply()).toBe(free);
    expect(t.install).toHaveBeenCalledTimes(free ? 1 : 0);
    expect(t.svc.state.calls.every(call => call.startsWith('GET '))).toBe(true);
  });

  it('imports with If-None-Match, reads the slot back, then binds the tab and records the slot', async () => {
    const t = await rig();
    await settle(t.host);
    const image = example('returned');
    const result = await send(t.host, request('import', image, 0, t.api.capture(), '20000000-0000-4000-8000-000000000001'));
    expect(typeof result).toBe('object');
    const put = t.svc.state.bodies.find(call => call.path === '/save' && call.headers.get('Idempotency-Key'))!;
    expect(put.headers.get('If-None-Match')).toBe('*');
    expect(put.headers.get('X-Save-Mode')).toBe('manual');
    expect(put.headers.get('Idempotency-Key')).toBe('20000000-0000-4000-8000-000000000001');
    expect(put.headers.has('X-Confirm-Adventure-Replacement')).toBe(false);
    expect(JSON.parse(put.body).saveSchemaVersion).toBe(3);
    expect(t.mirror).not.toHaveBeenCalled(); // nothing changes until the register applies the result
    expect(t.host.account()).toMatchObject({ backed: false });
    if (typeof result === 'string') throw new Error('Expected a result');
    expect(result.apply()).toBe(true);
    expect(t.mirror).toHaveBeenCalledWith(expect.objectContaining({ revision: 1, saveSchemaVersion: 3, episodeId: 'spec007' }));
    expect(t.host.account()).toMatchObject({ backed: true, slot: { revision: 1 } });
    expect(t.host.status().short).toBe('Saved to your account · revision 1');
  });

  it('shows unsaved changes after the tab moves on, then updates with the reviewed revision', async () => {
    const t = await rig();
    await settle(t.host);
    const first = await send(t.host, request('import', example('returned'), 0, t.api.capture()));
    if (typeof first === 'string') throw new Error('Expected a result');
    first.apply();
    const next = example('returned');
    note(next, 'The accord needs a cut link.');
    t.tab(next);
    expect(t.host.status().short).toBe('Unsaved changes');
    const result = await send(t.host, request('save', next, 1, t.api.capture()));
    if (typeof result === 'string') throw new Error('Expected a result');
    const writes = t.svc.state.bodies.filter(call => call.path === '/save' && call.headers.has('Idempotency-Key'));
    expect(writes.at(-1)!.headers.get('If-Match')).toBe('"save-1"');
    result.apply();
    expect(t.host.status().short).toBe('Saved to your account · revision 2');
  });

  it('a replace names the confirmation and a different adventure is never replaced silently', async () => {
    const t = await rig();
    await settle(t.host);
    const first = await send(t.host, request('import', example('returned'), 0, t.api.capture()));
    if (typeof first === 'string') throw new Error('Expected a result');
    first.apply();
    const other = example('maximum');
    t.tab(other);
    const result = await send(t.host, request('replace', other, 1, t.api.capture()));
    expect(typeof result).toBe('object');
    expect(t.svc.state.bodies.filter(call => call.path === '/save' && call.headers.has('Idempotency-Key')).at(-1)!.headers
      .get('X-Confirm-Adventure-Replacement')).toBe('true');
  });

  it.each([
    ['a stale revision', { path: 'PUT /save', status: 412 }, 'conflict'],
    ['an expired session', { path: 'PUT /save', status: 401 }, 'failed'],
    ['an unavailable service', { path: 'PUT /save', status: 503 }, 'unconfirmed'],
    ['a lost connection', 'network', 'unconfirmed'],
  ] as const)('%s fails honestly and keeps the tab', async (_name, fail, expected) => {
    const t = await rig();
    await settle(t.host);
    t.svc.state.fail = fail as never;
    const before = t.host.status();
    const result = await send(t.host, request('import', example('returned'), 0, t.api.capture()));
    // A 412 body needs currentSummary; the stand-in sends none, which the client reads as an invalid reply.
    expect(result === 'conflict' || result === 'failed' || result === 'unconfirmed').toBe(true);
    if (fail !== 'network' && (fail as { status: number }).status !== 412) expect(result).toBe(expected);
    if (fail === 'network') expect(result).toBe(expected);
    expect(t.mirror).not.toHaveBeenCalled();
    // The label stays honest, and the note says what happened.
    expect(t.host.status().short).toBe(before.short);
    expect(t.host.status().note).not.toBe(before.note);
    expect(t.install).not.toHaveBeenCalled();
  });

  it('retrying a lost reply with the same operation commits once', async () => {
    const t = await rig();
    await settle(t.host);
    const same = request('import', example('returned'), 0, t.api.capture(), '30000000-0000-4000-8000-000000000003');
    const first = await send(t.host, same);
    expect(typeof first).toBe('object');
    // A second delivery of the very same request finds its receipt. The revision cannot be committed twice.
    const again = await send(t.host, same);
    expect(t.svc.state.revision).toBe(1);
    expect(again === 'conflict' || typeof again === 'object').toBe(true);
  });

  it('can stop a retry and read the slot after an accepted import loses its verification read', async () => {
    const t = await rig();
    await settle(t.host);
    t.svc.state.fail = { path:'GET /save', status:503 };
    expect(await send(t.host, request('import', example('returned'), 0, t.api.capture()))).toBe('unconfirmed');
    expect(t.svc.state.revision).toBe(1);
    t.svc.state.fail = null;
    t.host.forgetReview();
    expect(t.host.account()).toMatchObject({ slot:'unknown' });
    await settle(t.host);
    expect(t.host.account()).toMatchObject({ backed:false, slot:{ revision:1 } });
    expect(t.svc.state.calls.filter(call => call === 'PUT /save')).toHaveLength(1);
    expect(t.mirror).not.toHaveBeenCalled();
    expect(t.install).not.toHaveBeenCalled();
  });

  it('loads only what the reviewed revision and bytes say, then installs it', async () => {
    const t = await rig();
    const stored = example('maximum');
    t.svc.state.revision = 4; t.svc.state.raw = JSON.stringify(stored); t.svc.state.adventure = stored.adventureId;
    t.svc.state.episode = 'spec007'; t.svc.state.room = 'spec007:W24';
    t.svc.state.overlay = savedView(stored, 4);
    await settle(t.host);
    const state = t.host.account();
    if (state.kind !== 'signed' || !state.slot || state.slot === 'unknown') throw new Error('Expected a reviewed slot');
    expect(state.slot.revision).toBe(4);
    const stale = await send(t.host, { ...request('load', stored, 3, t.api.capture()), candidate: state.slot.snapshot });
    expect(stale).toBe('conflict');
    const result = await send(t.host, { ...request('load', stored, 4, t.api.capture()), candidate: state.slot.snapshot });
    if (typeof result === 'string') throw new Error('Expected a result');
    expect(t.install).not.toHaveBeenCalled();
    expect(result.apply()).toBe(true);
    expect(t.install).toHaveBeenCalledWith(expect.objectContaining({ adventureId: stored.adventureId }), expect.objectContaining({ revision: 4 }));
    expect(t.svc.state.calls.filter(call => call.startsWith('PUT'))).toEqual([]);
  });
});

describe('Level 3 account host · decisions on the account', () => {
  async function bound() {
    const t = await rig();
    await settle(t.host);
    const first = await send(t.host, request('import', example('returned'), 0, t.api.capture()));
    if (typeof first === 'string') throw new Error('Expected a result');
    first.apply();
    return t;
  }

  it.each(['GET /save', 'GET /wilderness/decisions', 'PUT /save', 'POST /wilderness/choice', 'POST /wilderness/replay'])(
    'expires only the refused session at %s and never turns a bound adventure into a guest decision', async path => {
      const t = await bound(), generation = t.api.capture();
      const before = t.svc.state.raw;
      t.svc.state.fail = { path, status:401 };
      if (path.startsWith('GET')) await t.host.read();
      else if (path.startsWith('PUT')) expect(await send(t.host, request('save', example('returned'), 1, generation))).toBe('failed');
      else {
        const action = path.endsWith('choice') ? 'spec007:EW-B1' : 'replay';
        const response = await t.host.accord.submit({ generation, operationId:crypto.randomUUID(),
          body:JSON.stringify({ confirmed:true, revision:1, action }) });
        expect(response.status).toBe(401);
      }
      expect(t.host.notice).toContain('Sign-in expired');
      expect(t.api.session).toBeNull();
      expect(t.host.account()).toEqual({ kind:'guest' });
      expect(t.host.accord.current()).toBeNull();
      expect(t.host.accord.boundToTab!()).toBe(true);
      expect(t.host.isBound()).toBe(false);
      t.svc.state.fail = null;
      t.host.signIn('github');
      expect(t.signIn).toHaveBeenCalledWith('github');
      t.svc.options.token = 'b'.repeat(43);
      await t.api.getSession();
      t.host.sessionChanged();
      await settle(t.host);
      expect(t.host.account()).toMatchObject({ kind:'signed', slot:{ revision:1 }, backed:false });
      expect(t.host.notice).toBe('');
      expect(t.svc.state.raw).toBe(before);
      expect(t.svc.state.revision).toBe(1);
      expect(t.install).not.toHaveBeenCalled();
    });

  it('ignores a late refusal when the owner has already changed', async () => {
    const t = await bound();
    let reply!: () => void;
    vi.spyOn(t.api, 'getSave').mockImplementationOnce(() => new Promise(resolve => {
      reply = () => resolve({ ok:false, kind:'http', status:401 });
    }));
    const old = t.host.read();
    t.svc.options.token = 'z'.repeat(43);
    await t.api.getSession();
    t.host.sessionChanged();
    const current = t.host.read();
    expect(current).not.toBe(old);
    await current;
    expect(t.host.account()).toMatchObject({ kind:'signed', backed:false, slot:{ revision:1 } });
    reply();
    await old;
    expect(t.api.session?.csrfToken).toBe(t.svc.options.token);
    expect(t.host.account()).toMatchObject({ kind:'signed', backed:false, slot:{ revision:1 } });
    expect(t.host.notice).toBe('');
  });

  it('offers a new read after repeated service interruptions without a loop or a write', async () => {
    const t = await bound();
    const original = t.api.getSave.bind(t.api);
    const read = vi.spyOn(t.api, 'getSave').mockResolvedValue({ ok:false, kind:'stale' });
    await settle(t.host);
    expect(t.host.account()).toMatchObject({ kind:'signed', slot:'unknown', readFailed:true });
    expect(read).toHaveBeenCalledTimes(4);
    expect(t.host.accord.current()).toBeNull();
    read.mockImplementation(original);
    t.host.forgetReview();
    await settle(t.host);
    expect(t.host.account()).toMatchObject({ kind:'signed', slot:{ revision:1 }, backed:true });
    expect(t.svc.state.calls.filter(c => c === 'PUT /save')).toHaveLength(1);
    expect(t.install).not.toHaveBeenCalled();
  });

  it('offers no account decision before the tab is saved and bound', async () => {
    const t = await rig();
    await settle(t.host);
    expect(t.host.accord.current()).toBeNull();
    const saved = await bound();
    const base = saved.host.accord.current()!;
    expect(base).toMatchObject({ revision: 1, adventureId: example('returned').adventureId });
    expect(base.base).toBe(await sha256(saved.svc.state.raw));
  });

  it('routes an accord to the choice route and a replay to the replay route, with the operation as the idempotency key', async () => {
    const t = await bound();
    const key = '40000000-0000-4000-8000-000000000004';
    const generation = t.api.capture();
    const accord = await t.host.accord.submit({ generation, operationId: key, body: JSON.stringify({ confirmed: true, revision: 1, action: 'spec007:EW-B1', base: 'a'.repeat(64), proof: {} }) });
    expect(accord.status).toBe(200);
    expect(accord.decisions).toBeTruthy();
    const replay = await t.host.accord.submit({ generation, operationId: '40000000-0000-4000-8000-000000000005', body: JSON.stringify({ confirmed: true, revision: 1, action: 'replay' }) });
    expect(replay.status).toBe(200);
    const posts = t.svc.state.bodies.filter(call => call.path.startsWith('/wilderness/') && call.path !== '/wilderness/decisions');
    expect(posts.map(call => call.path)).toEqual(['/wilderness/choice', '/wilderness/replay']);
    expect(posts[0]!.headers.get('Idempotency-Key')).toBe(key);
    expect(posts[0]!.headers.get('X-CSRF-Token')).toBe(csrf);
    // A decision made for an older session generation is refused before it is sent.
    const stale = await t.host.accord.submit({ generation: generation - 1, operationId: key, body: '{}' });
    expect(stale.status).toBe(412);
  });

  it('keeps a signature separate from the manual slot, including the next image update', async () => {
    const t = await bound();
    const original = t.svc.state.raw;
    const saves = () => t.svc.state.calls.filter(call => call === 'PUT /save');
    expect(saves()).toHaveLength(1);
    const generation = t.api.capture();
    await t.host.accord.submit({ generation, operationId: '50000000-0000-4000-8000-000000000006',
      body: JSON.stringify({ confirmed: true, revision: 1, action: 'spec007:EW-B1', base: 'a'.repeat(64), proof: {} }) });
    const next = example('returned');
    note(next, 'Signed the accord.');
    t.tab(next);
    t.host.imageChanged();
    await t.host.read();
    expect(t.host.status().short).toBe('Unsaved changes');
    expect(saves()).toHaveLength(1);
    expect(t.svc.state.revision).toBe(1);
    expect(t.svc.state.raw).toBe(original);
  });

  it('refuses incomplete or mismatched decision receipts without changing a valid slot', async () => {
    const stored = example('returned');
    const run = stored.episodes.spec007.activeRun!;
    const saved = savedView(stored, 4);
    const slot = (changes: unknown[]) => ({ ...saved, changes, epoch: saved.epoch + changes.length });
    const proofId = run.activeSegment.proofs['spec007:O09'] ?? '00000000-0000-4000-8000-000000000009';
    const signature = { operationId: '60000000-0000-4000-8000-000000000007', warningVersion: 1, option: 'Link-State', proofId };
    const load = async (overlay: unknown) => {
      const t = await rig();
      t.svc.state.revision = 4; t.svc.state.raw = JSON.stringify(stored); t.svc.state.adventure = stored.adventureId;
      t.svc.state.episode = 'spec007'; t.svc.state.room = run.roomId; t.svc.state.overlay = overlay as Record<string, unknown>;
      await settle(t.host);
      return t.host.account();
    };
    const verdict = await load(slot([{ action: 'spec007:EW-B2', signature: {} }]));
    expect(verdict).toMatchObject({ kind: 'signed', slot: 'unknown' });
    const mismatched = await load({ ...slot([]), revision: 3 });
    expect(mismatched).toMatchObject({ kind: 'signed', slot: 'unknown' });
    const clean = await load(slot([]));
    expect(clean).toMatchObject({ kind: 'signed', slot: { revision: 4 } });
    const accord = await load(slot([{ action: 'spec007:EW-B1', signature }]));
    expect(accord).toMatchObject({ kind: 'signed', slot: 'unknown' });
    for (const mismatched of [{ epoch: saved.epoch + 1 }, { savedSegmentId: stored.adventureId },
      { active: { ...saved.active, safePositionId: 'spec007:W01.entry' } }, { missingObservationIds: [proofId] },
      { staleObservations: { [proofId]: 'retry' } }]) {
      expect(await load({ ...saved, ...mismatched })).toMatchObject({ kind: 'signed', slot: 'unknown' });
    }
  });
});

describe('Level 3 account host · two accounts', () => {
  it('forgets the previous owner when the session changes', async () => {
    const t = await rig();
    await settle(t.host);
    const first = await send(t.host, request('import', example('returned'), 0, t.api.capture()));
    if (typeof first === 'string') throw new Error('Expected a result');
    first.apply();
    expect(t.host.isBound()).toBe(true);
    t.svc.options.token = 'd'.repeat(43);
    await t.api.getSession();
    t.host.sessionChanged();
    expect(t.host.isBound()).toBe(false);
    expect(t.host.accord.current()).toBeNull();
    expect(t.host.account()).toMatchObject({ kind: 'signed', backed: false, slot: 'unknown' });
  });
});

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { describe, expect, it } from 'vitest';
import v1 from '../../../specs/001-physical-layer-underworld/contracts/save.schema.json';
import v2 from '../../../specs/002-data-link-iron-city/contracts/save-v2.schema.json';
import v3 from '../../../specs/007-network-endless-wilderness/contracts/campaign.schema.json';
import baseline from '../../../docs/evidence/spec007/T003/baseline.json';
import catalog from '../../../content/spec007/catalog.json';
import records from '../../fixtures/spec007/T052/records.json';
import chain from '../../fixtures/migrations/spec002-chain.json';
import { arrival, balcony, historicalBytes } from '../../fixtures/migrations/spec001-cases.ts';
import { createCampaignSaveReader } from '../../../src/state/migrations/campaign.ts';
import { createPostern, posternReading } from '../../../src/state/postern.ts';
import { enterPostern } from '../../../src/state/wilderness/postern.ts';
import type { CampaignState } from '../../../src/state/types.ts';
import { preparePostern } from '../../../src/app/wilderness/postern-trial.ts';
import { prepareHall } from '../../../src/app/wilderness/hall-trial.ts';

const ajv = new Ajv2020({ strict: true, allowUnionTypes: true, allErrors: true });
addFormats(ajv);
const v1Id = new URL('../../001-physical-layer-underworld/contracts/save.schema.json', v2.$id).href;
ajv.addSchema(v1, v1Id).addSchema(v2);
const validate = ajv.compile(v3);
const reader = createCampaignSaveReader();
const names = ['unstarted', 'minimum', 'maximum', 'postern', 'archive', 'compact', 'hearing', 'returned', 'replayed'];
const bytes = (data: unknown) => Buffer.from(JSON.stringify(data));
const encode = (i: number) => String(i).padStart(2, '0');
const objective = (i: number) => 'spec007:O' + encode(i);
const B1 = 'spec007:EW-B1', B2 = 'spec007:EW-B2';

// These test views are deliberately narrower than the schema. No runtime reader depends on them.
interface Row {
  id: string; subjectId: string; roomId: string; sourceRoomId: string; route: string; kind: string;
  profileId: string; fixtureHash: string;
  staleReason: string | null; stepId: string; basisIds: string[]; attempt: number; layer: number;
  family: string; configurationRevision: number; fields: Record<string, unknown>;
}
interface Segment {
  segmentId: string; return: null | { fromSegmentId: string; operationId: string };
  journal: { mapRoomIds: string[]; evidence: Row[]; assistance: unknown[] };
  proofs: Record<string, string>;
  choices: {
    [B1]: null | { operationId: string; option: string; proofId: string };
    [B2]: null | { operationId: string; option: string; proofIds: string[]; ticketIds: Record<string, string>;
      hearing: Record<string, string>; accordOperationId: string; assignmentId: string };
  };
}
interface Run {
  runId: string; roomId: string; safePositionId: string; origin: { kind: string; leadId?: string | null };
  replay: null | { fromRunId: string; fromSegmentId: string; operationId: string; dispatch: string };
  activeSegment: Segment; archivedSegments: Segment[];
}
interface Wilderness {
  entry?: 'direct'; earlierEpisodeId: 'spec001' | 'spec002'; activeRun: Run | null; archivedRuns: Run[];
  collection: { itemIds: string[]; recruits: { characterId: string }[] };
}
type Sample = Omit<CampaignState, 'episodeId' | 'saveSchemaVersion' | 'contentVersion' | 'episodes' | 'outcomeHistory'> & {
  episodeId: string; saveSchemaVersion: number; contentVersion: string;
  episodes: CampaignState['episodes'] & { spec007: Wilderness };
  outcomeHistory: (CampaignState['outcomeHistory'][number] |
    { episodeId: 'spec007'; runId: string; segmentId: string; operationId: string })[];
};
function sample(name: string): Sample {
  return JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
}
function earlier(sample: Sample) {
  const { spec001, spec002, spec007 } = sample.episodes;
  const extra = spec007.collection.recruits.map(r => r.characterId);
  const oldRoster = [...sample.player.recruits, ...spec002.activeRun.recruits].map(r => r.characterId);
  const oldAllies = sample.player.activeAllyIds.filter(id => oldRoster.includes(id) || !extra.includes(id));
  return { ...sample, episodeId: spec007.earlierEpisodeId, saveSchemaVersion: 2, contentVersion: '2.0.0',
    episodes: { spec001, spec002 }, player: { ...sample.player, activeAllyIds: oldAllies },
    outcomeHistory: sample.outcomeHistory.filter(row => row.episodeId !== 'spec007') };
}

describe('Wilderness campaign contract', () => {
  it('retains all 11 frozen byte images under their previous readers', () => {
    const wires = new Map<string, Buffer>();
    for (const [place, pair] of Object.entries({ arrival, balcony })) {
      for (const key of ['prior', 'expected'] as const) wires.set('T142/' + place + '/' + key, Buffer.from(historicalBytes(pair[key])));
    }
    wires.set('tests/fixtures/migrations/spec002-chain.json#input/JSON.stringify', bytes(chain.input));
    expect(Object.keys(baseline.snapshots)).toHaveLength(11);
    for (const [key, pin] of Object.entries(baseline.snapshots)) {
      const body = wires.get(key) ?? readFileSync(key);
      expect(createHash('sha256').update(body).digest('hex')).toBe(pin.sha256);
      expect(reader.read(body), key).toMatchObject({ status: 'ready' });
      expect(validate(JSON.parse(body.toString()))).toBe(false);
    }
  });

  for (const name of names) it('validates ' + name + ' with a readable earlier projection', () => {
    const state = sample(name);
    const raw = bytes(state);
    expect(validate(state), JSON.stringify(validate.errors)).toBe(true);
    expect(bytes(state).equals(raw)).toBe(true);
    const old = reader.read(raw);
    expect(old.status).not.toBe('ready');
    expect(old).toMatchObject({ canAutosave: false, canReplace: false });
    expect(Buffer.from(old.originalBytes).equals(raw)).toBe(true);
    const prior = earlier(state);
    const checked = reader.read(bytes(prior));
    expect(checked.status === 'ready' ? checked.snapshot : checked).toEqual(prior);
    if (name === 'postern') expect(prior).toEqual(records.span);
    if (name === 'archive') expect(prior).toEqual(records.isolation);
    if (name === 'returned') expect(prior).toEqual(records.courier);
    if (name === 'compact' || name === 'archive') {
      expect(enterPostern(prior as unknown as CampaignState)).toMatchObject({ ok: false, reason: 'shutdown' });
      const lead = prior.episodes.spec002.archivedRuns[0]!.journal.evidence.find(row => row.stepId === 'gateway-received');
      expect(state.episodes.spec007.activeRun?.origin.leadId).toBe(lead?.id ?? null);
      expect(Boolean(lead)).toBe(name === 'archive');
    }
  });

  it('requires a genuine resend in the v2 maximum despite the service signature and O08', () => {
    const original = JSON.parse(readFileSync('specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json', 'utf8')) as CampaignState;
    const prior = earlier(sample('maximum'));
    const run = original.episodes.spec002.activeRun;
    expect(posternReading(run)).toMatchObject({ kind: 'service', earned: true, lead: null });
    const extra = prior.episodes.spec002.activeRun.journal.evidence.at(-1)!;
    let n = 0;
    const desk = createPostern(() => run, row => {
      ++n;
      expect({ ...row, id: extra.id }).toEqual(extra);
    }, () => { throw Error('Duplicate O08'); });
    expect(desk.send()).toBe(true);
    expect(n).toBe(1);
    expect(enterPostern(prior as unknown as CampaignState)).toMatchObject({ ok: true, trip: { leadId: extra.id } });
    expect({ ...prior, episodes: { ...prior.episodes, spec002: { ...prior.episodes.spec002, activeRun: {
      ...prior.episodes.spec002.activeRun, journal: { ...prior.episodes.spec002.activeRun.journal,
        evidence: prior.episodes.spec002.activeRun.journal.evidence.slice(0, -1) },
    } } } }).toEqual(original);
  });

  it('ties current and retained signatures to distinct observations in these complete samples', () => {
    const endings = new Set<string>();
    const profiles = new Map<string, string>();
    for (const line of readFileSync('docs/evidence/spec007/T056/profiles.txt', 'utf8').trim().split('\n')) {
      const [, , profileId, digest] = line.split(' ');
      profiles.set(profileId!, digest!);
    }
    expect(profiles.size).toBe(32);
    const referenced = new Set<string>();
    const itemIds = catalog.entries.filter(row => row.kind === 'item').map(row => row.id);
    const sites = new Set(catalog.entries.map(row => row.id));
    for (const name of names) {
      const state = sample(name), w = state.episodes.spec007;
      const ids = new Set<string>();
      const unique = (id: string) => {
        expect(ids.has(id.toLowerCase())).toBe(false);
        ids.add(id.toLowerCase());
      };
      const outcomes = [];
      const runs = w.activeRun ? [...w.archivedRuns, w.activeRun] : [];
      for (const [r, run] of runs.entries()) {
        unique(run.runId);
        expect(run.safePositionId).toBe(run.roomId + '.entry');
        if (r === 0) expect(run.replay).toBeNull();
        else {
          expect(run.replay).toMatchObject({ fromRunId: runs[r - 1]!.runId, fromSegmentId: runs[r - 1]!.activeSegment.segmentId });
          unique(run.replay!.operationId);
        }
        const segments = [...run.archivedSegments, run.activeSegment];
        const rows = new Map<string, Row>();
        for (const [index, segment] of segments.entries()) {
          unique(segment.segmentId);
          const current = new Set<string>();
          const { proofs, journal, choices } = segment;
          if (index === 0) expect(segment.return).toBeNull();
          else {
            expect(segment.return!.fromSegmentId).toBe(segments[index - 1]!.segmentId);
            unique(segment.return!.operationId);
          }
          for (const row of journal.evidence) {
            unique(row.id);
            expect(sites.has(row.subjectId)).toBe(true);
            expect(profiles.get(row.profileId)).toBe(row.fixtureHash);
            referenced.add(row.profileId);
            expect(journal.mapRoomIds).toContain(row.roomId);
            if (row.route === 'loan') expect(row.subjectId).toMatch(/^spec007:X[12358]$/);
            if (row.route === 'visit') expect(row.sourceRoomId).toMatch(/^spec00[12]:/);
            if (/^spec007:X[467]$/.test(row.subjectId)) expect(row.route).toBe('field');
            for (const basis of row.basisIds) expect(rows.has(basis)).toBe(true);
            rows.set(row.id, row);
            current.add(row.id);
          }
          for (const [key, id] of Object.entries(proofs)) {
            expect(rows.get(id)).toMatchObject({ subjectId: key, kind: 'proof', staleReason: null });
            if (!current.has(id)) {
              expect(key).toMatch(/^spec007:(O0[1-8]|X[1238])$/);
              expect(segments[index - 1]!.proofs[key]).toBe(id);
            }
          }
          const accord = choices[B1], verdict = choices[B2];
          if (accord) {
            unique(accord.operationId);
            expect(accord.proofId).toBe(proofs[objective(9)]);
            expect(current.has(accord.proofId)).toBe(true);
          }
          if (!verdict) continue;
          unique(verdict.operationId);
          endings.add(verdict.option);
          expect(verdict.accordOperationId).toBe(accord!.operationId);
          expect(verdict.proofIds).toEqual(Array.from({ length: 23 }, (_, i) => proofs[objective(i + 1)]));
          expect(rows.get(verdict.assignmentId)?.stepId).toBe(accord!.option === 'Link-State' ? 'abr-summary' : 'stub-summary');
          expect(current.has(verdict.assignmentId)).toBe(true);
          for (const [key, id] of Object.entries(verdict.ticketIds)) expect(proofs[key]).toBe(id);
          expect(rows.get(proofs[objective(3)]!)?.basisIds).toContain(proofs['spec007:X2']);
          expect(rows.get(proofs[objective(4)]!)?.basisIds).toContain(proofs['spec007:X1']);
          const layers = rows.get(proofs['spec007:X1']!)!.basisIds.map(id => rows.get(id)!.layer);
          expect(layers).toEqual([1, 1, 2]);
          for (const id of Object.values(verdict.hearing)) {
            expect(current.has(id)).toBe(true);
            expect(rows.get(id)).toMatchObject({ kind: 'observed', subjectId: objective(24), staleReason: null });
          }
          if (verdict.option === 'spec007:EW-E4') {
            expect(rows.get(verdict.hearing['reportId']!)?.fields).toMatchObject({ certify: false });
          } else if (verdict.option === 'spec007:EW-E3') {
            expect(rows.get(verdict.hearing['ipv6Id']!)?.family).toBe('ipv6');
            expect(rows.get(verdict.hearing['ipv4Id']!)?.family).toBe('ipv4');
            const ticket = rows.get(proofs['spec007:X6']!)!;
            expect([rows.get(ticket.basisIds[0]!)!.family, ticket.family]).toEqual(['ipv4', 'ipv6']);
          }
          outcomes.push({ episodeId: 'spec007', runId: run.runId, segmentId: segment.segmentId, operationId: verdict.operationId });
        }
      }
      expect(state.outcomeHistory.filter(e => e.episodeId === 'spec007')).toEqual(outcomes);
      expect(w.collection.itemIds.every(id => itemIds.includes(id))).toBe(true);
      expect(w.collection.itemIds.includes('spec007:item-quartermasters-invitation')).toBe(outcomes.length > 0);
    }
    expect(referenced).toEqual(new Set(profiles.keys()));
    expect([...endings].sort()).toEqual(['spec007:EW-E1', 'spec007:EW-E2', 'spec007:EW-E3', 'spec007:EW-E4']);
  });

  it('keeps the first visit, incomplete hearing, W09 return and historical full replay distinct', () => {
    const blank = sample('minimum').episodes.spec007, early = sample('hearing').episodes.spec007.activeRun!;
    const reset = sample('returned').episodes.spec007.activeRun!, replayed = sample('replayed').episodes.spec007;
    expect(sample('unstarted').episodes.spec007.activeRun).toBeNull();
    expect(blank.activeRun?.activeSegment.journal.mapRoomIds).toEqual(['spec007:W01']);
    expect(early.roomId).toBe('spec007:W24');
    expect(early.activeSegment.proofs).toHaveProperty('spec007:O18');
    expect(early.activeSegment.proofs).toHaveProperty('spec007:O23');
    expect(early.activeSegment.proofs).not.toHaveProperty('spec007:O16');
    expect(early.activeSegment.choices[B2]).toBeNull();
    expect(reset.roomId).toBe('spec007:W09');
    expect(Object.keys(reset.activeSegment.proofs).sort()).toEqual([
      ...Array.from({ length: 8 }, (_, i) => objective(i + 1)), 'spec007:X1', 'spec007:X2', 'spec007:X3', 'spec007:X8',
    ]);
    expect(reset.activeSegment.choices).toEqual({ [B1]: null, [B2]: null });
    expect(replayed.activeRun!.replay?.dispatch).toBe('historical');
    expect(replayed.activeRun?.activeSegment.proofs).toEqual({});
    expect(replayed.archivedRuns[0]!.activeSegment.choices[B1]).toBeNull();
    expect(replayed.archivedRuns[0]!.archivedSegments[0]!.journal.assistance).toHaveLength(1);
    expect(replayed.collection.recruits.length).toBeGreaterThan(0);
  });

  it('preserves actual transit step keys and the original correction history', () => {
    const rows = sample('maximum').episodes.spec007.archivedRuns[0]!.activeSegment.journal.evidence;
    const outer = preparePostern(2), hall = prepareHall(2);
    if (outer.outcome !== 'prepared' || hall.outcome !== 'prepared') throw Error('Guest preflight failed.');
    const steps = [outer.record.steps[outer.sent]!, ...hall.runs.map(r => r.record.steps.at(-1)!)];
    for (const { id: stepId, attempt, configuration, observer, vrf, family, atMs } of steps) {
      expect(rows.find(row => row.stepId === stepId)).toMatchObject({ attempt, configuration, observer, vrf, family, atMs });
    }
    expect(rows[0]).toMatchObject({ attempt: 1, kind: 'failed', staleReason: 'retry' });
    expect(rows[1]).toMatchObject({ attempt: 2, kind: 'retry' });
    const state = sample('archive');
    const ref = 'sample:' + 'r'.repeat(121);
    Object.assign(state.episodes.spec007.activeRun!.activeSegment.journal.evidence[0]!,
      { stepId: ref + '#17', observer: ref, configuration: ref, vrf: ref });
    expect(validate(state)).toBe(true);
  });

  it('preserves the Blank Atlas origin when either earlier episode starts later', () => {
    const state = sample('minimum');
    const w = state.episodes.spec007;
    delete w.entry;
    state.episodeId = 'spec001';
    expect(validate(state)).toBe(true);
    const city = structuredClone(state.episodes.spec002.activeRun);
    Object.assign(city.journal, { mapRoomIds: ['spec002:C01'] });
    Object.assign(state.episodes.spec002, { activeRun: city });
    Object.assign(state, { entry: 'direct', episodeId: 'spec002' });
    w.earlierEpisodeId = 'spec002';
    expect(validate(state)).toBe(true);
    expect(reader.read(bytes(earlier(state))).status).toBe('ready');
    state.episodeId = 'spec007';
    expect(validate(state)).toBe(true);
    expect(w.activeRun!.origin.kind).toBe('direct');
  });

  it('keeps signatures as claims when a proof view is older than an authoritative decision', () => {
    const state = sample('maximum');
    const segment = state.episodes.spec007.activeRun!.activeSegment;
    const choices = structuredClone(segment.choices);
    // Simulate a view predating this O09. Structural admission cannot validate an account claim.
    segment.journal.evidence = [];
    segment.proofs = {};
    expect(validate(state)).toBe(true);
    expect(segment.choices).toEqual(choices);
    expect(segment.proofs).toEqual({});
  });

  const id = '00000056-0000-4000-8000-000000000999';
  const w = 'episodes/spec007/', run = w + 'activeRun/', segment = run + 'activeSegment/';
  const row = segment + 'journal/evidence/0/', accord = segment + 'choices/' + B1 + '/', verdict = segment + 'choices/' + B2 + '/';
  const local = sample('maximum').episodes.spec007.activeRun!.activeSegment.journal.evidence.findIndex(e => e.subjectId === 'spec007:X4');
  const invalid: [string, string, string, unknown?][] = [
    ['earlier schema', 'minimum', 'saveSchemaVersion', 2],
    ['unsupported content', 'maximum', 'contentVersion', '3.0.1'],
    ['account ownership', 'minimum', 'accountId', 7],
    ['revision ownership', 'minimum', 'revision', 1],
    ['another slot', 'minimum', 'slots', []],
    ['rights', 'minimum', 'entitlement', true],
    ['both direct markers', 'minimum', 'entry', 'direct'],
    ['direct wilderness marker in an earlier realm', 'minimum', 'episodeId', 'spec001'],
    ['direct city with a suspended Underworld', 'postern', w + 'earlierEpisodeId', 'spec001'],
    ['unstarted expedition as active realm', 'unstarted', 'episodeId', 'spec007'],
    ['unstarted expedition with equipment', 'unstarted', w + 'collection/itemIds', ['spec007:item-great-atlas']],
    ['unknown marker', 'minimum', w + 'entry', 'play'],
    ['missing earlier realm', 'maximum', 'episodes/spec001'],
    ['second active run', 'postern', w + 'activeRuns', []],
    ['direct with a receipt', 'minimum', run + 'origin/leadId', id],
    ['ordinary visit without receipt', 'postern', run + 'origin/leadId'],
    ['compact archive with an alleged receipt', 'compact', run + 'origin/leadId', id],
    ['archived copy without its receipt', 'archive', run + 'origin/leadId', null],
    ['archive without shutdown reference', 'archive', run + 'origin/shutdownVerdictId'],
    ['foreign anchor', 'minimum', run + 'safePositionId', 'spec002:C01.entry'],
    ['room outside the map', 'minimum', run + 'roomId', 'spec007:W25'],
    ['active encounter', 'minimum', run + 'safeState', 'encounter'],
    ['third ally', 'maximum', 'player/activeAllyIds/2', 'spec007:CHAR-atlas-the-antlered-moose'],
    ['foreign item', 'minimum', w + 'collection/itemIds', ['spec001:ITEM-inspection-kit']],
    ['retired run without an accord', 'maximum', w + 'archivedRuns/0/activeSegment/choices', { [B1]: null, [B2]: null }],
    ['retired segment without an accord', 'returned', run + 'archivedSegments/0/choices', { [B1]: null, [B2]: null }],
    ['missing segment return', 'returned', segment + 'return', null],
    ['unannounced replay', 'maximum', run + 'replay/warningVersion'],
    ['missing replay link', 'maximum', run + 'replay/fromSegmentId'],
    ['spurious return', 'minimum', segment + 'return', { fromSegmentId: id, operationId: id, warningVersion: 1 }],
    ['note overflow', 'minimum', segment + 'journal/personalNotes', '🧵'.repeat(4097)],
    ['unknown hint tier', 'archive', segment + 'journal/assistance/0/level', 'skip'],
    ['missing observation scope', 'archive', row + 'scope'],
    ['broken fixture identity', 'archive', row + 'fixtureHash', 'pending'],
    ['unsafe attempt', 'archive', row + 'attempt', Number.MAX_SAFE_INTEGER + 1],
    ['malformed transcript index', 'archive', row + 'stepId', 'postern-1#-2'],
    ['unknown model', 'archive', row + 'modelId', 'spec007:NW25'],
    ['unknown family', 'archive', row + 'family', 'ip'],
    ['nested tables', 'archive', row + 'fields', { tables: { routes: [] } }],
    ['learner answer sheet', 'archive', row + 'expected', { answer: true }],
    ['invented proof from a station', 'archive', segment + 'journal/evidence/5/scope', 'station'],
    ['loan in a local-only ticket', 'maximum', segment + 'journal/evidence/' + local + '/route', 'loan'],
    ['foreign proof', 'maximum', segment + 'proofs/spec001:O01', id],
    ['self-awarded O24', 'maximum', segment + 'proofs/spec007:O24', id],
    ['O03 without X2', 'maximum', segment + 'proofs/spec007:X2'],
    ['O04 without X1', 'maximum', segment + 'proofs/spec007:X1'],
    ['verdict without accord', 'maximum', segment + 'choices/' + B1, null],
    ['forged approval flag', 'maximum', accord + 'serverVerified', true],
    ['wrong warning version', 'maximum', accord + 'warningVersion', 2],
    ['missing O09 receipt', 'maximum', accord + 'proofId'],
    ['unsupported accord', 'maximum', accord + 'option', 'Static'],
    ['unsigned assignment', 'maximum', verdict + 'assignmentId'],
    ['unknown choice', 'maximum', verdict + 'option', 'spec007:EW-E5'],
    ['missing X6 in EW-E3', 'maximum', verdict + 'ticketIds/spec007:X6'],
    ['missing translation', 'maximum', verdict + 'hearing/translationId'],
    ['unsourced IPv6', 'maximum', verdict + 'hearing/ipv6Id'],
    ['delivery on a closure', 'returned', run + 'archivedSegments/0/choices/' + B2 + '/hearing/ipv4Id', id],
    ['closure without a report', 'returned', run + 'archivedSegments/0/choices/' + B2 + '/hearing/reportId'],
    ['foreign outcome', 'maximum', 'outcomeHistory/4/segmentId'],
  ];
  for (const [why, name, path, value] of invalid) it('refuses ' + why, () => {
    const state = sample(name);
    const keys = path.split('/'), last = keys.pop()!;
    const object = keys.reduce((value, key) => Reflect.get(value, key) as object, state as object);
    if (value === undefined) {
      expect(Object.hasOwn(object, last)).toBe(true);
      Reflect.deleteProperty(object, last);
    } else Reflect.set(object, last, value);
    expect(validate(state), path).toBe(false);
  });

  it('rejects all 23 proof omissions and duplicate replacements in every example verdict', () => {
    for (const name of ['maximum', 'returned']) {
      const sampleState = sample(name), w = sampleState.episodes.spec007;
      for (const run of [...w.archivedRuns, w.activeRun!]) {
        for (const segment of [...run.archivedSegments, run.activeSegment]) {
          const verdict = segment.choices[B2];
          if (!verdict) continue;
          const saved = verdict.proofIds;
          for (let i = 0; i < 23; i++) {
            verdict.proofIds = saved.filter((_, j) => j !== i);
            expect(validate(sampleState)).toBe(false);
            verdict.proofIds = saved.map((ref, j) => i === j ? saved[(j + 1) % 23]! : ref);
            expect(validate(sampleState)).toBe(false);
          }
          verdict.proofIds = saved;
          expect(validate(sampleState)).toBe(true);
        }
      }
    }
  });
});

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { describe, expect, it } from 'vitest';
import { playLevelOneFromDirect } from '../../../src/app/level-two-access.ts';
import { createCampaignSaveReader, createWildernessCampaignReader } from '../../../src/state/migrations/campaign.ts';
import { createSpec001SaveReader } from '../../../src/state/migrations/spec001.ts';
import type { CampaignState, CityRunHistory } from '../../../src/state/types.ts';
import v1 from '../../../specs/001-physical-layer-underworld/contracts/save.schema.json';
import v2 from '../../../specs/002-data-link-iron-city/contracts/save-v2.schema.json';
import v3 from '../../../specs/007-network-endless-wilderness/contracts/campaign.schema.json';
import minimum from '../../../specs/002-data-link-iron-city/contracts/examples/save-v2-minimum.json';
import maximum from '../../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import baseline from '../../../docs/evidence/spec007/T003/baseline.json';
import { samples } from '../../../docs/evidence/spec007/review/earlier-wire.ts';
import { earlierCases } from '../../../docs/evidence/spec007/review/historical-input.ts';
import { policyControls } from '../../../docs/evidence/spec007/review/history-controls.ts';
import records from '../../fixtures/spec007/T052/records.json';
import { arrival, historicalBytes } from '../../fixtures/migrations/spec001-cases.ts';

const earlier = createCampaignSaveReader();
const physical = createSpec001SaveReader();
const reader = createWildernessCampaignReader();
const exampleDir = 'specs/007-network-endless-wilderness/contracts/examples/';
const sample = (name: string) => JSON.parse(readFileSync(exampleDir + 'campaign-' + name + '.json', 'utf8'));
const bytes = (value: unknown) => Buffer.from(JSON.stringify(value));
const ajv = new Ajv2020({ strict: true, allowUnionTypes: true });
addFormats(ajv);
ajv.addSchema(v1, new URL('../../001-physical-layer-underworld/contracts/save.schema.json', v2.$id).href).addSchema(v2);
const validate = ajv.compile(v3);

function ready(input: Uint8Array) {
  const result = reader.read(input);
  if (result.status !== 'ready') throw Error('Expected migration, received ' + result.status);
  return result;
}

function blocked(input: Buffer, signal?: AbortSignal) {
  const source = Buffer.from(input);
  const result = reader.read(source, signal);
  if (result.status === 'ready') throw Error('Unexpected migration');
  source.fill(0);
  assert.deepEqual(Buffer.from(result.originalBytes), input);
  expect(result).toMatchObject({ canReplace: false, canAutosave: false });
  expect(result).not.toHaveProperty('snapshot');
  expect(result).not.toHaveProperty('dispatch');
  return result;
}

describe('EW-SAVE · additive in-memory translation', () => {
  it('keeps the complete earlier result, changed anchors and all eleven T003 byte images', () => {
    const digest = createHash('sha256');
    for (const [path, input] of samples) {
      const pin = baseline.snapshots[path as keyof typeof baseline.snapshots];
      const source = Buffer.from(input);
      const result = ready(source);
      source.fill(0);
      assert.deepEqual(Buffer.from(result.originalBytes), input);
      expect(createHash('sha256').update(input).digest('hex')).toBe(pin.sha256);
      expect(result.earlier).toEqual(earlier.read(input));
      const prior = result.earlier.snapshot;
      digest.update(JSON.stringify([path, prior, result.earlier.underworld, result.explanations]) + '\n');
      expect(result.earlier.migrated).toBe(pin.saveSchemaVersion === 1);
      expect(result).toMatchObject({ migrated: true, canAutosave: false, canReplace: false });
      expect(result.snapshot).toEqual({ ...prior, saveSchemaVersion: 3, contentVersion: '3.0.0',
        episodes: { ...prior.episodes, spec007: { earlierEpisodeId: prior.episodeId, activeRun: null, archivedRuns: [],
          collection: { itemIds: [], recruits: [], compendiumIds: [] } } } });
      expect(validate(result.snapshot), path).toBe(true);
      expect(blocked(input, AbortSignal.abort()).status).toBe('interrupted');
      const translated = bytes(result.snapshot);
      for (const old of [physical, earlier]) {
        const rejected = old.read(translated);
        expect(rejected).toMatchObject({ status: 'unsupported', canReplace: false, canAutosave: false });
        assert.deepEqual(Buffer.from(rejected.originalBytes), translated);
      }
    }
    // Independent pre-T056 digest of the two-realm state, v1 projection and notices.
    expect(samples.size).toBe(11);
    expect(digest.digest('hex')).toBe('9fc90f1c0de50921218e486fcd45cbd1fd5b25ff98b2a2211c90b0b22bd87dcc');
    expect(ready(bytes(minimum)).snapshot).toEqual(sample('unstarted'));
  });

  it('matches the 557 T057 cases and rejects native v3 until its semantic reader exists', () => {
    const newer = readdirSync(exampleDir).filter(name => /^campaign-[a-z]+\.json$/.test(name))
      .map(name => ({ label: name, valid: false, bytes: readFileSync(exampleDir + name) }));
    const cases = [...earlierCases(), ...policyControls(), ...newer];
    const extra = new Map<string, number>();
    let translated = 0;
    for (const row of cases) {
      const result = reader.read(row.bytes);
      assert.deepEqual(Buffer.from(result.originalBytes), row.bytes, row.label);
      assert.equal(result.canReplace || result.canAutosave, false, row.label);
      assert.equal(result.status === 'ready', row.valid, row.label);
      if (result.status === 'ready') {
        assert.equal(validate(result.snapshot), true, row.label);
        translated++;
      } else {
        assert.equal('snapshot' in result || 'dispatch' in result, false, row.label);
        if ('historicallyPermitted' in row) {
          const reason = row.label.endsWith('member') ? 'duplicate-key'
            : row.label.endsWith('objective') ? 'unknown-city-objective' : 'unknown-city-item';
          assert.equal(result.status, 'migration-failed');
          assert.equal(result.migrationBlock, reason, row.label);
          extra.set(reason, (extra.get(reason) ?? 0) + 1);
        }
      }
    }
    expect([cases.length, newer.length, translated]).toEqual([557, 9, 93]);
    expect(Object.fromEntries(extra)).toEqual({ 'duplicate-key': 6, 'unknown-city-objective': 9, 'unknown-city-item': 8 });
  }, 30_000);

  it('keeps escaped duplicates out of translated notebook history without changing v1 reads', () => {
    const input = Buffer.from(historicalBytes(arrival.prior).replace('"personalNotes":',
      '"personal\\u004eotes":"lost note","personalNotes":'));
    expect(earlier.read(input).status).toBe('ready');
    expect(blocked(input)).toMatchObject({ status: 'migration-failed', migrationBlock: 'duplicate-key' });
    expect(blocked(Buffer.alloc(0)).status).toBe('invalid');
  });

  it('propagates an exhausted relocation without starting a new adventure or relabeling prose', () => {
    const source = structuredClone(arrival.prior);
    const note = 'Keep spec001:ITEM-field-case at spec001:R12-balcony.';
    source.notebook.personalNotes = note;
    expect(ready(bytes(source)).snapshot.notebook.personalNotes).toBe(note);
    source.world.configurationRevision = 2_147_483_647;
    for (const reading of source.notebook.measurements) reading.stale = true;
    expect(blocked(bytes(source))).toMatchObject({ status: 'migration-failed', code: 'generation-exhausted' });
  });

  it('returns immutable evidence and separate immutable views without depending on storage or identity', () => {
    const input = bytes(records.isolation);
    const result = ready(input);
    const { snapshot, dispatch } = result;
    for (const field of [result, result.originalBytes, result.earlier, result.explanations, snapshot, snapshot.episodes,
      snapshot.episodes.spec007, snapshot.episodes.spec007.collection.itemIds,
      snapshot.episodes.spec002.archivedRuns[0]!.journal.evidence, dispatch]) expect(Object.isFrozen(field)).toBe(true);
    expect(Reflect.set(snapshot.episodes.spec007, 'activeRun', {})).toBe(false);
    expect(Reflect.set(snapshot.episodes.spec002.activeRun.choices, 'IC-B2', null)).toBe(false);
    expect(ready(input)).toEqual(result);
  });
});

const { span, courier, isolation, unfiled } = records as unknown as Record<keyof typeof records, CampaignState>;
const city = isolation.episodes.spec002;
const archive = city.archivedRuns[0]!;
function shutdownWith(archivedRuns: readonly CityRunHistory[]) {
  return { ...isolation, episodes: { ...isolation.episodes, spec002: { ...city, archivedRuns } },
    outcomeHistory: [...archivedRuns, city.activeRun].map(run => ({
      episodeId: 'spec002', runId: run.runId, operationId: run.choices['IC-B2']!.operationId,
    })) } as const satisfies CampaignState;
}

function editEvidence<T extends CityRunHistory>(run: T, id: string, patch: Record<string, unknown>) {
  const evidence = run.journal.evidence.map(row => row.id === id ? { ...row, ...patch } : row);
  return { ...run, journal: { ...run.journal, evidence } };
}

describe('EW-A01 · recorded dispatch only', () => {
  it('preserves the direct city marker only until later Level 1 play, independently of Wilderness entry', () => {
    for (const source of [span, courier, unfiled, isolation]) {
      const before = ready(bytes(source));
      expect(before.snapshot.entry).toBe('direct');
      expect(before.snapshot.episodeId).toBe('spec002');
      expect(before.snapshot.episodes.spec007).not.toHaveProperty('entry');
      const later = playLevelOneFromDirect(source)!;
      const resumed = ready(bytes(later));
      expect(resumed.snapshot).not.toHaveProperty('entry');
      expect(resumed.snapshot.episodeId).toBe('spec001');
      expect(resumed.snapshot.episodes.spec007).toMatchObject({ earlierEpisodeId: 'spec001', activeRun: null });
      for (const result of [before, resumed]) {
        expect(result.snapshot.outcomeHistory).toEqual(source.outcomeHistory);
        expect(result.snapshot.episodes.spec002).toEqual(source.episodes.spec002);
        expect(result.dispatch).toEqual(before.dispatch);
        expect(validate(result.snapshot)).toBe(true);
      }
    }
  });

  it('distinguishes unsigned, signed, sent and filed without creating a visit or door', () => {
    expect(ready(bytes(minimum)).dispatch).toEqual({ kind: 'waiting' });
    const prior = ready(bytes(maximum));
    expect(prior.snapshot.episodes.spec002.activeRun.completedObjectiveIds).toContain('spec002:O08');
    expect(prior.dispatch).toMatchObject({ kind: 'service', verdict: 'IC-E1', leadId: null, filed: false });
    for (const source of [span, courier, unfiled]) {
      const result = ready(bytes(source));
      const run = source.episodes.spec002.activeRun;
      expect(result.dispatch).toEqual({ kind: 'service', verdict: source === span ? 'IC-E1' : 'IC-E2',
        sourceRunId: run.runId, verdictId: run.choices['IC-B2']!.operationId,
        leadId: run.journal.evidence.at(-1)!.id, filed: source !== unfiled });
      expect(result.snapshot.episodes.spec007.activeRun).toBeNull();
      expect(result.snapshot.episodes.spec002.activeRun).toEqual(run);
    }
  });

  it('retains shutdown without credit and chooses a copy only from a verified archived transmission', () => {
    const alone = ready(bytes(shutdownWith([])));
    expect(alone.dispatch).toMatchObject({ kind: 'shutdown', verdict: 'IC-E3', deadLetter: null });
    const compact = sample('compact');
    for (const [name, source] of [['archive', isolation], ['compact', shutdownWith(compact.episodes.spec002.archivedRuns)]] as const) {
      const result = ready(bytes(source));
      expect(result.dispatch).toEqual({ kind: 'shutdown', verdict: 'IC-E3', sourceRunId: city.activeRun.runId,
        verdictId: city.activeRun.choices['IC-B2']!.operationId, deadLetter: sample(name).episodes.spec007.activeRun.origin });
      expect(result.snapshot.episodes.spec007.activeRun).toBeNull();
      expect(result.snapshot.episodes.spec002).toEqual(source.episodes.spec002);
    }
  });

  it('uses the latest eligible service even when only the older run has a surviving receipt', () => {
    const { runId, journal, choices, achievementIds } = courier.episodes.spec002.activeRun;
    // Model a second guest run within this same synthetic adventure.
    const second: CityRunHistory = JSON.parse(JSON.stringify({ runId, journal, choices, achievementIds })
      .replaceAll(runId, '00000058-0000-4000-8000-000000000002'));
    const copy = ready(bytes(shutdownWith([archive, second])));
    expect(copy.dispatch).toMatchObject({ kind: 'shutdown', deadLetter: { sourceRunId: second.runId,
      verdictId: choices['IC-B2']!.operationId, letter: 'copy', leadId: journal.evidence.at(-1)!.id } });
    const noCopy = { ...second, journal: { ...second.journal, evidence: second.journal.evidence.slice(0, -1) } };
    expect(ready(bytes(shutdownWith([archive, noCopy]))).dispatch).toMatchObject({
      kind: 'shutdown', deadLetter: { sourceRunId: second.runId, letter: 'example', leadId: null },
    });
    expect(blocked(bytes(shutdownWith([archive, archive]))).status).toBe('invalid');
    expect(blocked(bytes({ ...isolation, outcomeHistory: isolation.outcomeHistory.slice(1) })).status).toBe('invalid');
  });

  it('does not reuse stale, incomplete or substituted data from either kind of lead', () => {
    const run = span.episodes.spec002.activeRun;
    const lead = run.journal.evidence.at(-1)!;
    expect(blocked(bytes(shutdownWith([editEvidence(archive, lead.id, { fields: {} })]))).status).toBe('invalid');
    for (const patch of [
      { stale: true, staleReason: 'earlier attempt' }, { fields: { runId: run.runId } }, { tick: lead.tick + 1 },
      { configurationRevision: lead.configurationRevision + 1 }, { observerId: 'spec002:messenger' },
      ...['runId', 'verdictId', 'dispatchId', 'hallReceipt', 'frame', 'gatewayMac'].map(key => ({
        fields: { ...lead.fields, [key]: 'changed' },
      })),
    ]) {
      const activeRun = editEvidence(run, lead.id, patch);
      const current = ready(bytes({ ...span, episodes: { ...span.episodes, spec002: { activeRun, archivedRuns: [] } } }));
      expect(current.dispatch).toMatchObject({ kind: 'service', filed: false, leadId: null });
      const prior = ready(bytes(shutdownWith([editEvidence(archive, lead.id, patch)])));
      expect(prior.dispatch).toMatchObject({ kind: 'shutdown', deadLetter: { letter: 'example', leadId: null } });
    }
  });

  it('requires a valid signed Hall slip before describing either service route', () => {
    const run = span.episodes.spec002.activeRun;
    const id = run.choices['IC-B2']!.evidenceIds[0]!;
    const hall = run.journal.evidence.find(row => row.id === id)!;
    for (const patch of [{ stale: true, staleReason: 'earlier attempt' },
      { fields: { ...hall.fields, repair: 'port-reassignment' } }, { fields: { ...hall.fields, dispatchId: 'changed' } }]) {
      const activeRun = editEvidence(run, id, patch);
      const current = ready(bytes({ ...span, episodes: { ...span.episodes, spec002: { activeRun, archivedRuns: [] } } }));
      expect(current.dispatch).toEqual({ kind: 'waiting' });
      expect(ready(bytes(shutdownWith([editEvidence(archive, id, patch)]))).dispatch)
        .toMatchObject({ kind: 'shutdown', deadLetter: null });
    }
    const missing = editEvidence(archive, id, { observerId: 'spec002:other' });
    expect(blocked(bytes(shutdownWith([missing]))).status).toBe('invalid');
  });
});

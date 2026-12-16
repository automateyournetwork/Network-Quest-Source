// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { createIntroductionRuntime, restoreIntroduction } from '../../src/app/adventure';
import { loadIntroductionContent } from '../../src/app/content';
import { introductionBindings } from '../../src/app/introduction';
import type { ActionId, MeasurementId } from '../../src/domain/types';
import { createReducer, createReducerState } from '../../src/state/reducer';
import { captureSafeSnapshot } from '../../src/state/snapshot';
import releasedPolicy from '../../src/state/migrations/spec001-1.0.0.json';
import maximum from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import { createAddressExchange } from '../../src/domain/address-exchange';
import { campaignChoiceIssue, type CityChoiceAuthority } from '../../src/services/campaign-choice-policy';
import { SAVE_MAX_BYTES, SaveValidator, type SaveContentPolicy } from '../../src/services/save-validator';
import { createCampaignSaveReader } from '../../src/state/migrations/campaign';
import { createExchangeNotebook, validNotebookText } from '../../src/state/notebook';
import { arrival, balcony } from '../fixtures/migrations/spec001-cases';
import { checkGameplayCapacity, checkCampaignTransfer, checkRateLimitedTransfer } from '../fixtures/spec002/campaign-transfer';
import limits from '../fixtures/spec002/campaign-limits.json';

const { activeRun, archivedRuns } = maximum.episodes.spec002;
const archived = archivedRuns[0]!;
const fixtureId = (index: number) => '00000041-0000-4000-8000-' + String(index).padStart(12, '0');
const physicalEvents = maximum.outcomeHistory.filter(event => event.episodeId === 'spec001');

// Namespace the synthetic fixture's UUIDs together, including evidence and outcome references.
function repeatArchive<T>(template: T, index: number): T {
  const namespace = index.toString(16).padStart(4, '0');
  return JSON.parse(JSON.stringify(template, (_key, value: unknown) =>
    typeof value === 'string' && /^00000036-0000-4000-8000-\d{12}$/.test(value)
      ? value.replace('-0000-', '-' + namespace + '-') : value));
}

function recognized(run: Pick<typeof archived, 'runId' | 'choices'>) {
  return { runId: run.runId, choices: run.choices };
}

function fullNotebooks(character: string) {
  const text = character.repeat(limits.hypothesisCodePoints);
  const source = structuredClone(balcony.expected);
  const workshop = source.notebook.hypotheses[0]!;
  source.notebook.personalNotes = character.repeat(limits.noteCodePoints);
  source.notebook.hypotheses = Array.from({ length: limits.hypothesesPerNotebook }, (_, index) => ({
    ...workshop, id: fixtureId(index), text,
  }));
  const restored = createCampaignSaveReader().read(Buffer.from(JSON.stringify(source)));
  if (restored.status !== 'ready') throw new Error('Expected the populated Underworld notebook to migrate');

  const exchange = createExchangeNotebook(createAddressExchange());
  for (let i = 0; i < limits.hypothesesPerNotebook; i++) expect(exchange.pin(text)).toBe(true);
  expect(exchange.pin('One more prediction')).toBe(false);
  const hypotheses = exchange.hypotheses.map((pin, i) => ({
    id: '00000036-0000-4000-8000-' + String(1000 + i).padStart(12, '0'),
    text: pin.text, ...pin.context, nextIndex: pin.nextIndex, assessment: null,
  }));
  return { notebook: restored.snapshot.notebook, hypotheses };
}

// All archive copies keep the Courier Escort receipt and its IC-E2 outcome, followed by the active IC-E1.
function example(row: typeof limits.cases[number]) {
  const full = row.fillHypotheses ? fullNotebooks(row.character!) : undefined;
  const note = row.character?.repeat(limits.noteCodePoints);
  if (note !== undefined) expect(validNotebookText(note, limits.noteCodePoints)).toBe(true);
  const archiveTemplate = { ...archived, journal: { ...archived.journal,
    personalNotes: note ?? archived.journal.personalNotes,
    hypotheses: full?.hypotheses ?? archived.journal.hypotheses,
  } };
  const copies = Array.from({ length: row.archives }, (_, i) => repeatArchive(archiveTemplate, i));
  const activeJournal = { ...activeRun.journal,
    personalNotes: row.activeAsciiCount === undefined ? note ?? activeRun.journal.personalNotes : 'a'.repeat(row.activeAsciiCount),
    hypotheses: full ? repeatArchive(full.hypotheses, copies.length) : activeRun.journal.hypotheses,
  };
  const activeId = copies.length ? activeRun.runId : maximum.adventureId.toLowerCase();
  const activeOutcome = { ...maximum.outcomeHistory[3]!, runId: activeId };
  const archivedOutcomes = copies.map((_, i) => repeatArchive(maximum.outcomeHistory[2]!, i));
  const snapshot = {
    ...maximum,
    notebook: full?.notebook ?? { ...maximum.notebook, personalNotes: note ?? maximum.notebook.personalNotes },
    episodes: { spec001: maximum.episodes.spec001, spec002: {
      activeRun: { ...activeRun, runId: activeId, journal: activeJournal }, archivedRuns: copies,
    } },
    outcomeHistory: [...physicalEvents, ...archivedOutcomes, activeOutcome],
  };
  // The accepted T040 record templates are fixed independently of the notebook and request bytes.
  const authority = { adventureId: maximum.adventureId, activeRun: { runId: activeId, choices: activeRun.choices },
    archivedRuns: Array.from({ length: row.archives }, (_, i) => repeatArchive(recognized(archived), i)) };
  return { snapshot, authority };
}

async function checkCapacity(snapshot: unknown, authority: CityChoiceAuthority, expectedBytes: number, legacy?: Uint8Array) {
  const raw = JSON.stringify(snapshot);
  const bytes = Buffer.from(raw);
  expect(bytes.byteLength).toBe(expectedBytes);
  expect(SAVE_MAX_BYTES).toBe(limits.rawBodyBytes);
  // Check the complete content separately, including when byte admission must stop first.
  expect(campaignChoiceIssue(snapshot, authority)).toBeNull();
  const fits = bytes.byteLength <= limits.rawBodyBytes;
  const result = new SaveValidator([]).validateCampaignChoices(bytes, authority);
  if (fits) {
    expect(result.ok && result.json === raw).toBe(true);
  } else {
    expect(result).toMatchObject({ ok: false, code: 'body-too-large' });
  }

  const php = spawnSync(process.env['NQ_PHP_BIN'] ?? 'php',
    ['-d', 'auto_prepend_file=', '-d', 'auto_append_file=', 'tests/fixtures/spec002/campaign-limits.php'],
    { input: JSON.stringify({ raw, authority }), encoding: 'utf8', env: { LANG: 'C', LC_ALL: 'C' } });
  expect(php.status, php.stderr).toBe(0);
  expect(JSON.parse(php.stdout)).toEqual({
    bytes: expectedBytes, contentValid: true, reader: fits ? 'exact' : 'body-too-large',
    declaredBody: fits ? 'exact' : 413, streamedBody: fits ? 'exact' : 413,
    storage: fits ? 'exact' : 'previous-slot-intact',
  });
  if (!fits) await checkCampaignTransfer(raw, authority, legacy);
}

describe('T041 campaign capacity in compact UTF-8 bytes', () => {
  it.each(limits.cases)('$name', async row => {
    const { snapshot, authority } = example(row);
    await checkCapacity(snapshot, authority, row.expectedBytes);
    if ([331835, 719003].includes(row.expectedBytes)) await checkGameplayCapacity(snapshot as unknown as import('../../src/state/types').CampaignState);
  });

  it('resumes the 67-part campaign after Retry-After and restores its sole committed revision', async () => {
    const { snapshot, authority } = example(limits.rateWindow);
    const raw = JSON.stringify(snapshot);
    expect(Buffer.byteLength(raw)).toBe(limits.rateWindow.expectedBytes);
    await checkRateLimitedTransfer(raw, authority);
    await checkGameplayCapacity(snapshot as unknown as import('../../src/state/types').CampaignState, undefined, true);
  }, 120000);

  it('measures a safe v1 capture at the ceiling after migration to an unvisited city', async () => {
    const spec = limits.underworldAtCeiling;
    const source = structuredClone(arrival.expected);
    const journal = source.notebook;
    journal.personalNotes = 'a'.repeat(spec.noteAsciiCount);
    const workshop = journal.hypotheses[0]!;
    journal.hypotheses = Array.from({ length: spec.hypotheses }, (_, i) => ({
      ...workshop, id: fixtureId(1000 + i), text: '🧵'.repeat(limits.hypothesisCodePoints),
    }));
    // Synthetic history of repeated R01 inspections of the same unchanged configuration.
    const reading = journal.measurements.at(-1)!;
    while (journal.measurements.length < spec.measurements - 1) {
      journal.measurements.push({ ...reading, id: fixtureId(journal.measurements.length),
        configurationRevision: source.world.configurationRevision, stale: false });
    }
    const reader = createCampaignSaveReader();
    const before = reader.read(Buffer.from(JSON.stringify(source)));
    if (before.status !== 'ready') throw new Error('Expected a restorable R01 adventure');
    const state = createReducerState(restoreIntroduction(createIntroductionRuntime(), before));
    const { registry } = loadIntroductionContent();
    const reduce = createReducer({ registry, bindings: introductionBindings(registry).effects });
    const game = state.runtime.game!;
    const last = reduce(state, { actionId: 'inspect-path' as ActionId, adventureId: game.adventureId, expectedVersion: game.world,
      input: { kind: 'notebook', operation: { kind: 'inspect-path', id: fixtureId(journal.measurements.length) as MeasurementId } } });
    expect(last.status).toBe('applied');
    const captured = captureSafeSnapshot(last.state, new SaveValidator([releasedPolicy as SaveContentPolicy]));
    if (!captured.ok) throw new Error('Expected the shipped writer to accept the safe v1 capture');
    const bytes = Buffer.from(captured.capture.bodyBytes);
    expect(bytes.byteLength).toBe(limits.rawBodyBytes);
    const restored = reader.read(bytes);
    if (restored.status !== 'ready') throw new Error('Expected the v1 capture to migrate');
    expect(Buffer.from(restored.originalBytes).equals(bytes)).toBe(true);
    expect(restored.snapshot.episodes.spec002.activeRun.journal.mapRoomIds).toEqual([]);
    await checkGameplayCapacity(restored.snapshot, bytes);
    await checkCapacity(restored.snapshot, { adventureId: game.adventureId, archivedRuns: [],
      activeRun: { runId: game.adventureId, choices: { 'IC-B1': null, 'IC-B2': null } } }, spec.campaignBytes, bytes);
  });
});

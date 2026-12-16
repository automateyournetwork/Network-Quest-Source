// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Emits the two-realm campaign bodies used by tools/measure-save-load.php --campaign as one JSON line:
// {ceiling, story}. `ceiling` is the T041 exact-ceiling v1 capture migrated to the unvisited-city v2 campaign
// (262,739 bytes). `story` is the published v2 maximum example. Read-only, no network, no storage.
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';

const loader = await createServer({ configFile: false, envDir: false, logLevel: 'silent',
  server: { middlewareMode: true, ws: false, watch: null } });
try {
  const load = path => loader.ssrLoadModule(path);
  const { createIntroductionRuntime, restoreIntroduction } = await load('/src/app/adventure.ts');
  const { loadIntroductionContent } = await load('/src/app/content.ts');
  const { introductionBindings } = await load('/src/app/introduction.ts');
  const { createReducer, createReducerState } = await load('/src/state/reducer.ts');
  const { captureSafeSnapshot } = await load('/src/state/snapshot.ts');
  const { SaveValidator } = await load('/src/services/save-validator.ts');
  const { createCampaignSaveReader } = await load('/src/state/migrations/campaign.ts');
  const { arrival } = await load('/tests/fixtures/migrations/spec001-cases.ts');
  const releasedPolicy = JSON.parse(readFileSync('src/state/migrations/spec001-1.0.0.json', 'utf8'));
  const limits = JSON.parse(readFileSync('tests/fixtures/spec002/campaign-limits.json', 'utf8'));
  const fixtureId = index => '00000041-0000-4000-8000-' + String(index).padStart(12, '0');
  const spec = limits.underworldAtCeiling;
  const source = structuredClone(arrival.expected);
  const journal = source.notebook;
  journal.personalNotes = 'a'.repeat(spec.noteAsciiCount);
  const workshop = journal.hypotheses[0];
  journal.hypotheses = Array.from({ length: spec.hypotheses }, (_, i) => ({
    ...workshop, id: fixtureId(1000 + i), text: '\u{1F9F5}'.repeat(limits.hypothesisCodePoints) }));
  const reading = journal.measurements.at(-1);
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
  const game = state.runtime.game;
  const last = reduce(state, { actionId: 'inspect-path', adventureId: game.adventureId, expectedVersion: game.world,
    input: { kind: 'notebook', operation: { kind: 'inspect-path', id: fixtureId(journal.measurements.length) } } });
  if (last.status !== 'applied') throw new Error('Inspect Path was not applied');
  const captured = captureSafeSnapshot(last.state, new SaveValidator([releasedPolicy]));
  if (!captured.ok) throw new Error('Shipped writer refused the safe v1 capture');
  const bytes = Buffer.from(captured.capture.bodyBytes);
  const restored = reader.read(bytes);
  if (restored.status !== 'ready') throw new Error('Expected the v1 capture to migrate');
  const ceiling = JSON.stringify(restored.snapshot);
  const story = readFileSync('specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json', 'utf8');
  process.stdout.write(JSON.stringify({ v1CeilingBytes: bytes.byteLength, ceiling, story }) + '\n');
} finally { await loader.close(); }

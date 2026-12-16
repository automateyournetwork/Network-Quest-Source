// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
//
// T145 · Campaign migration and choice reconciliation, client reader against the PHP validator.
//
// Every case is read by the shipped client campaign reader and by the production PHP SaveValidator
// (real packaged policy, PHP 8.4.28). The expectation in tests/fixtures/campaign-migration.json is
// written per case from the rule it exercises, not from either reader. Underworld data is compared
// to the independently authored v1 literals, not to a reader's own output.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { createCampaignSaveReader } from '../../src/state/migrations/campaign';
import released from '../../src/state/migrations/spec001-1.0.0.json';
import { createIntroductionRuntime, restoreIntroduction } from '../../src/app/adventure';
import { loadIntroductionContent } from '../../src/app/content';
import { introductionBindings } from '../../src/app/introduction';
import type { ActionId, MeasurementId } from '../../src/domain/types';
import { resolveQuayDelivery, type NeighborRow } from '../../src/domain/neighbor-resolution';
import { SaveValidator, type SaveContentPolicy } from '../../src/services/save-validator';
import { createReducer, createReducerState } from '../../src/state/reducer';
import { captureSafeSnapshot } from '../../src/state/snapshot';
import original from '../../specs/001-physical-layer-underworld/contracts/examples/save-v1.json';
import maximum from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import minimum from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-minimum.json';
import neighbors from '../fixtures/spec002/neighbor-resolution.json';
import limits from '../fixtures/spec002/campaign-limits.json';
import expectations from '../fixtures/campaign-migration.json';
import { arrival, balcony, historicalBytes } from '../fixtures/migrations/spec001-cases';

type Verdict = [ok: boolean, code: string | null, path: string];
interface Job { op: 'v1' | 'v2'; raw: string }

const reader = createCampaignSaveReader();
const bytes = (raw: string) => Buffer.from(raw);
const fixtureId = (n: number) => '00000041-0000-4000-8000-' + String(n).padStart(12, '0');

/** One PHP process, one production validator, every case in order. */
function runPhp(jobs: Job[]): Verdict[] {
  const program = [
    'ini_set("memory_limit","1G"); require "server/vendor/autoload.php"; require "server/src/SaveValidator.php"; require "server/src/CityRuns.php";',
    '$policy = json_decode(file_get_contents("server/content/save-policy.generated.json"), false, 64, JSON_THROW_ON_ERROR);',
    '$v = new NetworkQuest\\SaveValidator($policy->policies); $rows = [];',
    'while (($line = fgets(STDIN)) !== false) {',
    '  $job = json_decode($line, flags: JSON_THROW_ON_ERROR);',
    '  $r = $job->op === "v1" ? $v->validateNewWrite($job->raw) : $v->campaignCandidate($job->raw);',
    '  $rows[] = [$r->ok, $r->code, $r->path]; }',
    'echo json_encode([PHP_VERSION, $rows], JSON_THROW_ON_ERROR);',
  ].join('\n');
  const run = spawnSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d', 'auto_prepend_file=', '-d', 'auto_append_file=', '-r', program], {
    input: jobs.map(job => JSON.stringify(job)).join('\n') + '\n', encoding: 'utf8', maxBuffer: 1 << 28,
    env: { LANG: 'C', LC_ALL: 'C' }, timeout: 240000,
  });
  expect(run.status, run.stderr).toBe(0);
  const [version, rows] = JSON.parse(run.stdout) as [string, Verdict[]];
  expect(version).toBe('8.4.28');
  expect(rows).toHaveLength(jobs.length);
  return rows;
}

function clientVerdict(raw: string | Buffer): Verdict {
  const result = reader.read(Buffer.isBuffer(raw) ? raw : bytes(raw));
  return result.status === 'ready' ? [true, null, ''] : [false, 'code' in result ? String(result.code) : result.status, 'path' in result ? String(result.path) : ''];
}

// ---------------------------------------------------------------------------------------------
// Part A. Old Underworld saves: every one is read by the client migration, then the migrated
// campaign is read by both readers. The Underworld fields come back unchanged.
// ---------------------------------------------------------------------------------------------
interface Source { label: string; raw: Buffer; expected: 'ready' | 'invalid'; underworld: unknown; version: string }
const sources: Source[] = [];
const compact = (value: unknown) => Buffer.from(historicalBytes(value));
sources.push({ label: 'R01 released minimum', raw: Buffer.from(readFileSync('specs/001-physical-layer-underworld/contracts/examples/save-v1.json')),
  expected: 'ready', underworld: original, version: '1.0.0' });
for (const [name, record] of [['balcony', balcony], ['Arrival Lift revisit', arrival]] as const) {
  sources.push({ label: name + ' 0.9.1 (relocated anchor)', raw: compact(record.prior), expected: 'ready', underworld: record.expected, version: '0.9.1' });
  sources.push({ label: name + ' 1.0.0 (E03 then E02 on record)', raw: compact(record.expected), expected: 'ready', underworld: record.expected, version: '1.0.0' });
}
for (const [safePositionId, anchor] of Object.entries(released.safePositions)) {
  for (const safeState of ['stable-exploration', 'safe-preparation', 'safe-continue']) {
    const source = { ...original, safeState, world: { ...original.world, roomId: anchor.roomId, position: { safePositionId } } };
    sources.push({ label: `anchor ${safePositionId} as ${safeState}`, raw: Buffer.from(JSON.stringify(source)),
      expected: anchor.eligibleStates.includes(safeState) ? 'ready' : 'invalid', underworld: source, version: '1.0.0' });
  }
}

/** The measured exact-ceiling v1 capture of T041, rebuilt through the shipped reducer and writer. */
function ceilingV1() {
  const spec = limits.underworldAtCeiling;
  const source = structuredClone(arrival.expected);
  const journal = source.notebook;
  journal.personalNotes = 'a'.repeat(spec.noteAsciiCount);
  const workshop = journal.hypotheses[0]!;
  journal.hypotheses = Array.from({ length: spec.hypotheses }, (_, i) => ({ ...workshop, id: fixtureId(1000 + i), text: '🧵'.repeat(limits.hypothesisCodePoints) }));
  const reading = journal.measurements.at(-1)!;
  while (journal.measurements.length < spec.measurements - 1) {
    journal.measurements.push({ ...reading, id: fixtureId(journal.measurements.length), configurationRevision: source.world.configurationRevision, stale: false });
  }
  const before = reader.read(Buffer.from(JSON.stringify(source)));
  if (before.status !== 'ready') throw new Error('Expected a restorable R01 adventure');
  const { registry } = loadIntroductionContent();
  const reduce = createReducer({ registry, bindings: introductionBindings(registry).effects });
  const state = createReducerState(restoreIntroduction(createIntroductionRuntime(), before));
  const game = state.runtime.game!;
  const last = reduce(state, { actionId: 'inspect-path' as ActionId, adventureId: game.adventureId, expectedVersion: game.world,
    input: { kind: 'notebook', operation: { kind: 'inspect-path', id: fixtureId(journal.measurements.length) as MeasurementId } } });
  expect(last.status).toBe('applied');
  const captured = captureSafeSnapshot(last.state, new SaveValidator([released as SaveContentPolicy]));
  if (!captured.ok) throw new Error('Expected the shipped writer to accept the safe v1 capture');
  return Buffer.from(captured.capture.bodyBytes);
}

describe('A. old Underworld saves through the client migration and both campaign readers', () => {
  let ceiling: Buffer;
  let phpV1: Verdict[] = [], phpV2: (Verdict | null)[] = [];
  const migrated: (Buffer | null)[] = [];
  const all = () => [...sources, { label: 'measured exact-ceiling v1 save', raw: ceiling, expected: 'ready' as const, underworld: null, version: '1.0.0' }];
  beforeAll(() => {
    ceiling = ceilingV1();
    const rows = all();
    for (const row of rows) {
      const read = reader.read(row.raw);
      migrated.push(read.status === 'ready' ? Buffer.from(JSON.stringify(read.snapshot)) : null);
    }
    phpV1 = runPhp(rows.map(row => ({ op: 'v1' as const, raw: row.raw.toString('utf8') })));
    const second = runPhp(rows.flatMap((_, i) => migrated[i] ? [{ op: 'v2' as const, raw: migrated[i]!.toString('utf8') }] : []));
    let next = 0;
    phpV2 = rows.map((_, i) => migrated[i] ? second[next++]! : null);
  }, 300000);

  it('has the authored source set: 1 + 4 + 36 anchors + the ceiling', () => {
    expect(sources).toHaveLength(expectations.migration.sourceCount);
    expect(sources.filter(s => s.label.startsWith('anchor') && s.expected === 'ready')).toHaveLength(expectations.migration.eligibleAnchors);
    expect(sources.filter(s => s.label.startsWith('anchor') && s.expected === 'invalid')).toHaveLength(expectations.migration.ineligibleAnchors);
  });

  it('keeps the exact measured size of the ceiling save', () => {
    expect(ceiling.byteLength).toBe(limits.rawBodyBytes);
  });

  it('client status equals the authored expectation for every source', () => {
    const rows = all();
    rows.forEach(row => expect(reader.read(row.raw).status === 'ready', row.label).toBe(row.expected === 'ready'));
    expect(rows.filter((_, i) => migrated[i])).toHaveLength(expectations.migration.readyCount);
  });

  it('PHP accepts a v1 body exactly when the client reader does (0.9.1 is read-only by design)', () => {
    const rows = all();
    const outcomes = rows.map((row, i) => ({ label: row.label, client: row.expected === 'ready', php: phpV1[i]![0], code: phpV1[i]![1], version: row.version }));
    const disagree = outcomes.filter(o => o.client !== o.php);
    // The only permitted disagreement is a hypothetical 0.9.1 body: the server refuses it as a NEW write
    // (content-version) while the reader still migrates a stored one.
    expect(disagree.map(o => [o.version, o.code])).toEqual(disagree.map(() => ['0.9.1', 'content-version']));
    expect(disagree.map(o => o.label)).toEqual(expectations.migration.readOnlyPriorVersions);
  });

  it('PHP and the client refuse the same ineligible anchors with the same code', () => {
    all().forEach((row, i) => {
      if (!row.label.startsWith('anchor') || row.expected !== 'invalid') return;
      expect({ label: row.label, client: clientVerdict(row.raw).slice(0, 2), php: phpV1[i]!.slice(0, 2) })
        .toEqual({ label: row.label, client: [false, 'safe-state'], php: [false, 'safe-state'] });
    });
  });

  it('every migrated campaign is accepted by the PHP campaign validator and re-read, unmigrated, by the client', () => {
    all().forEach((row, i) => {
      if (!migrated[i]) return;
      expect({ label: row.label, php: phpV2[i] }).toEqual({ label: row.label, php: [true, null, ''] });
      const again = reader.read(migrated[i]!);
      expect(again, row.label).toMatchObject({ status: 'ready', migrated: false });
      if (again.status === 'ready') expect(Buffer.from(JSON.stringify(again.snapshot)).equals(migrated[i]!), row.label).toBe(true);
    });
  });

  it('preserves the Underworld data against the independent v1 literals (ceiling included)', () => {
    all().forEach(row => {
      const read = reader.read(row.raw);
      if (read.status !== 'ready') return;
      expect(Buffer.from(read.originalBytes).equals(row.raw), row.label).toBe(true);
      if (row.underworld) expect(JSON.parse(JSON.stringify(read.underworld)), row.label).toEqual(row.underworld);
    });
    // The ceiling save: the independent literal is the bytes the writer produced.
    const read = reader.read(ceiling);
    if (read.status !== 'ready') throw new Error('Expected the ceiling save to migrate');
    expect(JSON.parse(JSON.stringify(read.underworld))).toEqual(JSON.parse(ceiling.toString('utf8')));
    const campaign = read.snapshot;
    expect(Buffer.byteLength(JSON.stringify(campaign))).toBe(limits.underworldAtCeiling.campaignBytes);
    expect(campaign.episodes.spec002.activeRun.journal.mapRoomIds).toEqual([]);
    expect(campaign.episodes.spec002.archivedRuns).toEqual([]);
    expect(campaign.notebook.measurements).toHaveLength(limits.underworldAtCeiling.measurements);
    expect(campaign.notebook.hypotheses).toHaveLength(limits.underworldAtCeiling.hypotheses);
    // Compare, field by field, what the PHP side received: re-parse the bytes it validated.
    const phpSaw = JSON.parse(migrated[migrated.length - 1]!.toString('utf8'));
    const world = JSON.parse(ceiling.toString('utf8'));
    expect(phpSaw.notebook).toEqual(world.notebook);
    expect(phpSaw.outcomeHistory.map((r: { event: unknown }) => r.event)).toEqual(world.outcomeHistory);
    expect(phpSaw.episodes.spec001.roomId).toBe(world.world.roomId);
    expect(phpSaw.player.inventory).toEqual(world.world.inventory);
  });
});

// ---------------------------------------------------------------------------------------------
// Part B. Campaign v2 variants: old endings, unset choices, signed charters, retired runs.
// ---------------------------------------------------------------------------------------------
type Campaign = typeof maximum;
interface Variant { label: string; build: (c: Campaign) => void; accept: boolean; code?: string; base?: 'maximum' | 'minimum' }
const underworldEvent = (c: Campaign) => c.outcomeHistory.find(row => row.episodeId === 'spec001' && 'event' in row && row.event.attemptId === c.episodes.spec001.attemptId)!.event as
  { outcome: string; caveatIds: string[]; route: string | null };
const flags = (c: Campaign) => c.episodes.spec001.flags as Record<string, string | boolean>;
const MAINT = 'spec001:FACT-repair-maintenance';
const variants: Variant[] = [
  { label: 'unchanged T036 maximum (E02 temporary with caveat; Span Works / IC-E1 active; Courier Escort / IC-E2 retired)', build: () => {}, accept: true },
  { label: 'old ending E01: permanent repair, no caveat', accept: true, build: c => {
    flags(c)['spec001:FLAG-repair-duration'] = 'permanent'; flags(c)['spec001:FLAG-repair-classification'] = 'permanent';
    Object.assign(underworldEvent(c), { outcome: 'E01', caveatIds: [] });
  } },
  { label: 'old ending E01 recorded with the maintenance caveat', accept: false, code: 'safe-state', build: c => {
    flags(c)['spec001:FLAG-repair-duration'] = 'permanent'; flags(c)['spec001:FLAG-repair-classification'] = 'permanent';
    Object.assign(underworldEvent(c), { outcome: 'E01', caveatIds: [MAINT] });
  } },
  { label: 'old ending E02 without the maintenance caveat', accept: false, code: 'safe-state', build: c => { underworldEvent(c).caveatIds = []; } },
  { label: 'old ending E03 for the attempt that enters the city', accept: false, code: 'safe-state', build: c => {
    Object.assign(underworldEvent(c), { outcome: 'E03', caveatIds: ['spec001:FACT-repair-isolation'] });
  } },
  { label: 'repair classification and duration disagree', accept: false, code: 'safe-state', build: c => { flags(c)['spec001:FLAG-repair-duration'] = 'permanent'; } },
  { label: 'the city entry anchor moved away from the Walk (relocated anchor)', accept: false, code: 'safe-state', build: c => {
    c.episodes.spec001.position = { safePositionId: 'spec001:R12.exit' } as typeof c.episodes.spec001.position;
  } },
  { label: 'unset city choices on a fresh first run (minimum)', base: 'minimum', accept: true, build: () => {} },
  { label: 'active run unsigned but its recorded objectives and outcome reference remain', accept: false, code: 'relationship', build: c => {
    const run = c.episodes.spec002.activeRun;
    (run.choices as Record<string, unknown>)['IC-B1'] = null; (run.choices as Record<string, unknown>)['IC-B2'] = null;
    c.outcomeHistory = c.outcomeHistory.filter(row => !(row.episodeId === 'spec002' && (row as { runId?: string }).runId === run.runId));
  } },
  { label: 'verdict signed while the charter is unset (schema pairs a verdict with a charter)', accept: false, code: 'schema', build: c => {
    (c.episodes.spec002.activeRun.choices as Record<string, unknown>)['IC-B1'] = null;
  } },
  { label: 'retired run whose verdict is unset', accept: false, code: 'relationship', build: c => {
    (c.episodes.spec002.archivedRuns[0]!.choices as Record<string, unknown>)['IC-B2'] = null;
  } },
  { label: 'retired run reuses the active run id', accept: false, code: 'relationship', build: c => {
    c.episodes.spec002.archivedRuns[0]!.runId = c.episodes.spec002.activeRun.runId;
  } },
  { label: 'illegal pair: Span Works dispatch with the Courier Escort ending IC-E2 (active)', accept: false, code: 'schema', build: c => {
    c.episodes.spec002.activeRun.choices['IC-B2'].option = 'IC-E2';
  } },
  { label: 'illegal pair: Courier Escort dispatch with the Span Works ending IC-E1 (retired)', accept: false, code: 'schema', build: c => {
    c.episodes.spec002.archivedRuns[0]!.choices['IC-B2'].option = 'IC-E1';
  } },
  { label: 'illegal pair: retired Span Works dispatch kept with the Courier Escort ending IC-E2', accept: false, code: 'schema', build: c => {
    c.episodes.spec002.archivedRuns[0]!.choices['IC-B1'].option = 'span-works';
  } },
  { label: 'either access repair is legal on either charter: spare-jack under Span Works IC-E1', accept: true, build: c => {
    (c.episodes.spec002.activeRun.choices['IC-B2'] as { repair: string }).repair = 'spare-jack';
  } },
  { label: 'either access repair is legal on either charter: port-reassignment under retired Courier Escort IC-E2', accept: true, build: c => {
    (c.episodes.spec002.archivedRuns[0]!.choices['IC-B2'] as { repair: string }).repair = 'port-reassignment';
  } },
];

describe('B. v2 campaign variants in both readers', () => {
  let php: Verdict[];
  const rawOf = (v: Variant) => { const c = structuredClone(v.base === 'minimum' ? minimum : maximum) as Campaign; v.build(c); return JSON.stringify(c); };
  beforeAll(() => { php = runPhp(variants.map(v => ({ op: 'v2' as const, raw: rawOf(v) }))); }, 120000);
  it.each(variants.map((v, i) => ({ ...v, i })))('$label', ({ i, accept, code }) => {
    const raw = rawOf(variants[i]!);
    const client = clientVerdict(raw);
    const expected = accept ? [true, null] : [false, code];
    expect({ client: client.slice(0, 2), php: php[i]!.slice(0, 2) }).toEqual({ client: expected, php: expected });
    // Where both refuse, they must agree on the field they point at.
    expect(php[i]![2]).toBe(client[2]);
  });
});

// ---------------------------------------------------------------------------------------------
// Part C. The ten signed Quay cases with nondefault addresses: saved inputs and checksums.
// ---------------------------------------------------------------------------------------------
function quayPlay(cardId: string, caseId: string, requestTargetHardware?: string, destinationIp?: string) {
  const card = neighbors.cases.find(c => c.id === cardId)!;
  const delivery = (card as { delivery: 'peer4' | 'remote4' }).delivery;
  const route = neighbors.deliveries[delivery];
  const result = resolveQuayDelivery({ caseId, attempt: neighbors.snapshot.attempt, configurationRevision: neighbors.snapshot.revision,
    decision: delivery === 'peer4' ? 'on-link' : 'via-gateway', nextHop: route.nextHop, destinationIp: destinationIp ?? route.destinationIp,
    targetAddressAssigned: card.targetAddressAssigned, ...(requestTargetHardware === undefined ? {} : { requestTargetHardware }),
    initialCache: card.initialCache.map(key => neighbors.cacheRows[key as keyof typeof neighbors.cacheRows] as NeighborRow) });
  if (result.kind === 'authoring-error') throw new Error(result.reason);
  return { ...result, steps: result.trace.map(o => o.bridge) };
}
function fcsOf(capture: Uint8Array | null) {
  if (!capture) throw new Error('Expected a captured wire image');
  const computed = Buffer.alloc(4); computed.writeUInt32LE(crc32(capture.subarray(0, -4)));
  const hex = (b: Uint8Array) => Buffer.from(b).toString('hex').match(/../g)!.join(' ');
  return { suppliedFcsHex: hex(capture.subarray(-4)), computedFcsHex: hex(computed) };
}
const quayRows = expectations.quay.cases;

function quaySnapshot(row: typeof quayRows[number], mutate?: (fields: Record<string, unknown>) => void) {
  const request = row.step === 'arp-request';
  const run = quayPlay(row.card, 'spec002:' + row.caseId, request ? row.value : undefined, request ? undefined : row.value);
  const step = run.steps.find(s => s.stepId === row.step)!;
  const fcs = fcsOf(step.capture);
  const fields: Record<string, unknown> = { ingressPortId: step.ingressPortId, [row.field]: row.value, ...fcs };
  mutate?.(fields);
  const campaign = structuredClone(maximum) as Campaign;
  const active = campaign.episodes.spec002.activeRun;
  const receipt = { id: fixtureId(332), roomId: run.roomId, profileId: run.profileId, caseId: run.caseId, attempt: run.attempt,
    configurationRevision: run.configurationRevision, observerId: step.observerId, stepId: step.stepId, tick: step.tick,
    fields, result: step.reason, stale: false, staleReason: null };
  (active.journal.evidence as unknown[]).push(receipt);
  active.choices['IC-B1'].evidenceIds.push(receipt.id);
  return { raw: JSON.stringify(campaign), receipt, fcs, step };
}

describe('C. ten signed Quay cases with nondefault addresses, reloaded', () => {
  const cases = quayRows.map((row, index) => ({ ...row, index }));
  let phpControl: Verdict[], phpNoAddress: Verdict[], phpDefaultSeal: Verdict[];
  beforeAll(() => {
    phpControl = runPhp(quayRows.map(row => ({ op: 'v2' as const, raw: quaySnapshot(row).raw })));
    phpNoAddress = runPhp(quayRows.map(row => ({ op: 'v2' as const, raw: quaySnapshot(row, f => { delete f[row.field]; }).raw })));
    phpDefaultSeal = runPhp(quayRows.map(row => {
      const defaults = quayPlay(row.card, 'spec002:' + row.caseId).steps.find(s => s.stepId === row.step)!;
      return { op: 'v2' as const, raw: quaySnapshot(row, f => Object.assign(f, fcsOf(defaults.capture))).raw };
    }));
  }, 120000);

  it('has ten cases and each differs from its default seal', () => {
    expect(quayRows).toHaveLength(10);
    for (const row of quayRows) {
      const request = row.step === 'arp-request';
      const defaults = quayPlay(row.card, 'spec002:' + row.caseId).steps.find(s => s.stepId === row.step)!;
      const mine = quaySnapshot(row);
      expect(mine.fcs.computedFcsHex, row.caseId + ' ' + row.field).not.toBe(fcsOf(defaults.capture).computedFcsHex);
      expect(request || row.step === 'ipv4-letter').toBe(true);
    }
  });

  it.each(cases)('$caseId $field=$value : the saved checksum is the independently computed CRC-32 of the wire', row => {
    const { fcs, receipt } = quaySnapshot(row);
    expect(fcs.suppliedFcsHex).toBe(fcs.computedFcsHex);
    // The first checksum column is the authored literal for the first seven known rows.
    if (row.expectedFcs) expect(fcs.suppliedFcsHex).toBe(row.expectedFcs);
    expect(receipt.fields[row.field as keyof typeof receipt.fields]).toBe(row.value);
  });

  it.each(cases)('$caseId $field=$value : client and PHP accept the signed snapshot and reload it unchanged', row => {
    const { raw, receipt } = quaySnapshot(row);
    expect(clientVerdict(raw)).toEqual([true, null, '']);
    expect(phpControl[row.index]).toEqual([true, null, '']);
    // Reload: the saved bytes read back byte for byte, with the nondefault input and both checksums retained.
    const result = reader.read(bytes(raw));
    if (result.status !== 'ready') throw new Error('Expected the signed Quay snapshot to reload');
    expect(result.migrated).toBe(false);
    expect(JSON.stringify(result.snapshot)).toBe(raw);
    const saved = result.snapshot.episodes.spec002.activeRun.journal.evidence.find(e => e.id === receipt.id)!;
    expect(saved.fields).toEqual(receipt.fields);
    expect(result.snapshot.episodes.spec002.activeRun.choices['IC-B1']?.evidenceIds).toContain(receipt.id);
  });

  it.each(cases)('$caseId $field=$value : removing only the address fails both readers at journal/evidence', row => {
    const { raw } = quaySnapshot(row, f => { delete f[row.field]; });
    expect(clientVerdict(raw)).toEqual([false, 'relationship', '/episodes/spec002/activeRun/journal/evidence']);
    expect(phpNoAddress[row.index]).toEqual([false, 'relationship', '/episodes/spec002/activeRun/journal/evidence']);
  });

  it.each(cases)('$caseId $field=$value : the default seal with the nondefault address fails both readers', row => {
    const defaults = quayPlay(row.card, 'spec002:' + row.caseId).steps.find(s => s.stepId === row.step)!;
    const { raw } = quaySnapshot(row, f => Object.assign(f, fcsOf(defaults.capture)));
    expect(clientVerdict(raw)).toEqual([false, 'relationship', '/episodes/spec002/activeRun/journal/evidence']);
    expect(phpDefaultSeal[row.index]).toEqual([false, 'relationship', '/episodes/spec002/activeRun/journal/evidence']);
  });
});

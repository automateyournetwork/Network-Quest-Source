// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-T059 · Read the same bytes twice, with the expectations supplied by T027
// and the save contract. Neither reader generates test inputs or expected results.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';

type Editable<T> = T extends string ? T : T extends object ? { -readonly [K in keyof T]: Editable<T[K]> } : T;
type Image = Editable<WildernessSnapshot>;
type Decision = 'ready' | 'objective' | 'relationship' | 'measurement' | 'reference' | 'safe-state'
  | 'json' | 'schema' | 'schema-version' | 'content-version';
interface Case { label: string; bytes: Buffer; expected: Decision }

const reader = createWildernessImageReader();
const active = (image: Image) => image.episodes.spec007.activeRun!;
const segment = (image: Image) => active(image).activeSegment;
const b1 = 'spec007:EW-B1', b2 = 'spec007:EW-B2';
const sample = (name: string): Image =>
  JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const wire = (image: Image) => Buffer.from(JSON.stringify(image));

function change(source: Image, label: string, expected: Decision, edit: (image: Image) => void): Case {
  const image = structuredClone(source);
  edit(image);
  const bytes = wire(image);
  expect(bytes.equals(wire(source)), label + ' must change its control').toBe(false);
  return { label, bytes, expected };
}

/** Run one PHP process per group. The helper receives no test labels or expected results. */
function check(cases: Case[]) {
  const php = spawnSync(process.env['NQ_PHP_BIN'] ?? 'php', [
    '-d', 'auto_prepend_file=', '-d', 'auto_append_file=', '-d', 'error_reporting=-1',
    'tests/state/wilderness/campaign-parity.php',
  ], {
    input: cases.map(c => c.bytes.toString('base64')).join('\n') + '\n',
    encoding: 'utf8', env: { LANG: 'C', LC_ALL: 'C' }, timeout: 60_000,
  });
  if (php.error) throw php.error;
  expect(php.status, php.stderr).toBe(0);
  expect(php.stderr).toBe('');
  const decisions = php.stdout.trimEnd().split('\n').map(line => JSON.parse(line) as [string, string]);
  expect(decisions).toHaveLength(cases.length);
  cases.forEach(({ label, bytes, expected }, i) => {
    const result = reader.readNative(bytes);
    const code = result.status === 'unsupported' ? result.reason : result.status === 'invalid' ? result.code : result.status;
    const [serverCode, path] = decisions[i]!;
    expect([code, serverCode], label + ' (client, PHP)').toEqual([expected, expected]);
    // Ajv and Opis need not choose the same structural keyword first.
    if (result.status === 'invalid' && code !== 'schema') expect(path, label).toBe(result.path);
    expect(result.canAutosave || result.canReplace, label).toBe(false);
    expect(Buffer.from(result.originalBytes).equals(bytes), label).toBe(true);
    if (result.status === 'ready') expect(result.snapshot, label).toEqual(JSON.parse(bytes.toString()));
    else expect('snapshot' in result, label).toBe(false);
  });
}

// Reuse the coordinator's independent assembly of T056 records. Only the
// reviewed deck supplies the story and omission expectations for these inputs.
const { paths }: { paths(): Iterable<{ label: string; image: Image }> } =
  await import(new URL('../../../docs/evidence/spec007/review/hearing-paths.mjs', import.meta.url).href);
const stories = new Map(Array.from(paths(), ({ label, image }) => [label, image]));
interface HearingCase {
  id: string;
  variant: string;
  initial: { accord: string; verdict: string; origin: string; proofs: string[] };
  expected: { outcome: string; reason?: string };
}
const deck: HearingCase[] = JSON.parse(readFileSync('tests/fixtures/spec007/T027/cases.json', 'utf8')).cases;
const routes = { spare: 'postern', courier: 'returned', dead: 'archive', blank: 'minimum' };
const pairs = ['Link-State', 'DUAL'].flatMap(accord => ['E1', 'E2', 'E3', 'E4'].map(ending => ({ accord, ending })));
const objectives = Array.from({ length: 23 }, (_, i) => String(i + 1).padStart(2, '0'));

describe('T059 · complete and incomplete signatures on both readers', () => {
  it.each(pairs)('$accord / $ending', ({ accord, ending }) => {
    const matches = deck.filter(c => c.initial.accord === accord && c.initial.verdict === 'EW-' + ending);
    const cases: Case[] = [];
    for (const [origin, route] of Object.entries(routes)) {
      const controls = matches.filter(c => c.variant === 'story' && c.initial.origin === origin);
      expect(controls).toHaveLength(1);
      const control = controls[0]!;
      expect(control.expected.outcome).toBe('accepted');
      const image = stories.get([route, accord, ending, 'core'].join('/'))!;
      const choices = segment(image).choices;
      expect(choices[b1]!.option).toBe(accord);
      expect(choices[b2]!.option).toBe('spec007:EW-' + ending);
      cases.push({ label: control.id, bytes: wire(image), expected: 'ready' });
    }
    const direct = stories.get(['minimum', accord, ending, 'core'].join('/'))!;
    const omissions = matches.filter(c => c.variant === 'single-omission');
    expect(omissions).toHaveLength(23);
    for (const n of objectives) {
      const row = omissions.find(c => c.id.endsWith('.omit.O' + n))!;
      expect(row.initial.origin).toBe('blank');
      expect(row.initial.proofs).toEqual(objectives.filter(k => k !== n).map(k => 'p' + k));
      expect(row.expected).toMatchObject({ outcome: 'rejected', reason: 'missing-proof' });
      // Retain the signed ID list and actual observations. Neither can replace the current proof map.
      cases.push(change(direct, row.id, 'objective', a => { delete segment(a).proofs['spec007:O' + n]; }));
      // Keep 23 distinct, well-formed UUIDs but substitute a non-proof from this segment.
      cases.push(change(direct, row.id + '/substitute', 'relationship', a => {
        const s = segment(a);
        s.choices[b2]!.proofIds[Number(n) - 1] = s.journal.evidence.find(r => r.stepId === 'register')!.id;
      }));
    }
    cases.push(change(direct, 'opposite accord', 'measurement', a => {
      segment(a).choices[b1]!.option = accord === 'DUAL' ? 'Link-State' : 'DUAL';
    }));
    cases.push(change(direct, 'wrong hearing evidence', 'relationship', a => {
      const verdict = segment(a).choices[b2]!;
      verdict.hearing[ending === 'E4' ? 'reportId' : 'ipv4Id'] = verdict.assignmentId;
    }));
    check(cases);
  }, 90_000);
});

const id = (n: number) => 'fdbca062-0000-4000-8000-' + String(n).padStart(12, '0');
const allowed = (label: string, image: Image): Case => ({ label, bytes: wire(image), expected: 'ready' });
const retained = [...objectives.slice(0, 8).map(n => 'spec007:O' + n), 'spec007:X1', 'spec007:X2', 'spec007:X3', 'spec007:X8'];

describe('T059 · W09 return, W01 replay and unique identities', () => {
  it('retains exactly the twelve earned early proofs through a second return from a signed EW-E3', () => {
    const image = sample('maximum');
    const run = active(image), prior = run.activeSegment;
    const back = segment(sample('returned'));
    run.archivedSegments.push(prior);
    back.segmentId = id(1);
    back.return = { fromSegmentId: prior.segmentId, operationId: id(2), warningVersion: 1 };
    back.proofs = Object.fromEntries(retained.map(key => [key, prior.proofs[key]!]));
    run.activeSegment = back;
    run.roomId = 'spec007:W09';
    run.safePositionId = 'spec007:W09.entry';
    run.safeState = 'stable-exploration';
    const cases = [allowed('W09 after two returns', image)];
    expect(Object.keys(prior.proofs)).toHaveLength(31);
    for (const [key, ref] of Object.entries(prior.proofs)) {
      // The schema itself requires X1 with O04 and X2 with O03. Also try
      // forged but well-formed tickets to exercise the semantic check.
      const prerequisite = key === 'spec007:X1' || key === 'spec007:X2';
      cases.push(change(image, key, prerequisite ? 'schema' : 'objective', a => {
        if (retained.includes(key)) delete segment(a).proofs[key];
        else segment(a).proofs[key] = ref;
      }));
      if (prerequisite) cases.push(change(image, key + '/forged', 'objective', a => {
        segment(a).proofs[key] = id(7);
      }));
    }
    cases.push(change(image, 'skip one return', 'relationship', a => {
      segment(a).return!.fromSegmentId = run.archivedSegments[0]!.segmentId;
    }));
    cases.push(change(image, 'run ID reused by return operation', 'relationship', a => {
      segment(a).return!.operationId = run.runId;
    }));
    check(cases);
  }, 90_000);

  it('imports nothing on full replay and requires the actual final segment', () => {
    const image = sample('replayed');
    const retired = image.episodes.spec007.archivedRuns[0]!;
    check([
      allowed('historical replay', image),
      change(image, 'replay from non-final segment', 'relationship', a => {
        active(a).replay!.fromSegmentId = retired.archivedSegments[0]!.segmentId;
      }),
      change(image, 'replay cites an unrelated run', 'relationship', a => { active(a).replay!.fromRunId = id(3); }),
      change(image, 'old W01 proof as new', 'objective', a => {
        segment(a).proofs['spec007:O01'] = retired.activeSegment.proofs['spec007:O01']!;
      }),
    ]);
  });

  it('checks the signed references even when the map, event and signature tell the same wrong story', () => {
    const image = sample('maximum');
    const prior = active(image).archivedSegments[0]!;
    const last = image.outcomeHistory.at(-1)!;
    expect(last.episodeId).toBe('spec007');
    check([
      allowed('complete ledger', image),
      change(image, 'prior O17 and rewritten signature', 'objective', a => {
        const s = segment(a);
        s.choices[b2]!.proofIds[16] = s.proofs['spec007:O17'] = prior.proofs['spec007:O17']!;
      }),
      change(image, 'prior EW-B2 operation with matching event', 'relationship', a => {
        const operationId = prior.choices[b2]!.operationId;
        segment(a).choices[b2]!.operationId = operationId;
        Object.assign(a.outcomeHistory.at(-1)!, { operationId });
      }),
      change(image, 'folded EW-B1 and EW-B2 collision', 'relationship', a => {
        const choices = segment(a).choices;
        choices[b1]!.operationId = choices[b2]!.accordOperationId = id(4);
        choices[b2]!.operationId = id(4).toUpperCase();
        Object.assign(a.outcomeHistory.at(-1)!, { operationId: id(4) });
      }),
      change(image, 'duplicate outcome', 'relationship', a => { a.outcomeHistory.push(last); }),
      change(image, 'earlier segment signed the latest verdict', 'relationship', a => {
        Object.assign(a.outcomeHistory.at(-1)!, { segmentId: prior.segmentId });
      }),
      change(image, 'X6 from a different attempt', 'measurement', a => {
        segment(a).journal.evidence.find(r => r.stepId === 'tunnel-v6')!.attempt++;
      }),
      change(image, 'X6 observes both families at an optional station', 'relationship', a => {
        for (const row of segment(a).journal.evidence) if (row.subjectId === 'spec007:X6') row.scope = 'station';
      }),
      change(image, 'borrow a ticket signature', 'relationship', a => {
        segment(a).choices[b2]!.ticketIds['spec007:X2'] = segment(a).proofs['spec007:X1']!;
      }),
    ]);
  });
});

describe('T059 · evidence and origin', () => {
  it('withdraws a superseded proof, even when only the new prediction failed', () => {
    const image = sample('hearing');
    const s = segment(image), rows = s.journal.evidence;
    const original = rows.find(r => r.stepId === 'postern-2#18')!;
    const cases = [allowed('unsigned early visit', image)];
    const failure = { ...original, id: id(5), kind: 'failed' as const,
      fields: { ttlPredicted: 64, ttlMeasured: 63 }, basisIds: [] };
    original.staleReason = 'superseded';
    rows.splice(rows.indexOf(original) + 1, 0, failure);
    cases.push({ label: 'stale O01 survives', bytes: wire(image), expected: 'objective' });
    delete s.proofs['spec007:O01'];
    cases.push(allowed('failed replacement', image));
    failure.staleReason = 'superseded';
    const fresh = { ...original, id: id(6), staleReason: null };
    rows.splice(rows.indexOf(failure) + 1, 0, fresh);
    s.proofs['spec007:O01'] = fresh.id;
    cases.push(allowed('fresh replacement', image));
    s.proofs['spec007:O01'] = original.id;
    cases.push({ label: 'same value, expired identity', bytes: wire(image), expected: 'objective' });
    check(cases);
  });

  it('preserves service, archive and supplied-letter boundaries', () => {
    const postern = sample('postern'), archive = sample('archive'), compact = sample('compact');
    check([
      allowed('filed IC-E1', postern),
      allowed('archive with lead', archive),
      allowed('archive without lead', compact),
      change(postern, 'unfiled IC-E1', 'reference', a => {
        const city = a.episodes.spec002.activeRun;
        city.completedObjectiveIds = city.completedObjectiveIds.filter(key => key !== 'spec002:O08');
      }),
      change(compact, 'copied provenance without a transmission', 'reference', a => {
        active(a).origin = active(archive).origin;
        segment(a).journal.evidence.find(r => r.stepId === 'register')!.fields['letter'] = 'copy';
      }),
      change(archive, 'correct source, mismatched register', 'measurement', a => {
        segment(a).journal.evidence.find(r => r.stepId === 'register')!.fields['letter'] = 'example';
      }),
      change(postern, 'wrong W01 anchor', 'safe-state', a => { active(a).safePositionId = 'spec007:W02.entry'; }),
    ]);
  });

  it('keeps exact bytes across version selection, malformed input and an assembled image', () => {
    const minimum = wire(sample('minimum')), raw = minimum.toString();
    check([
      { label: 'escaped field and integer-valued version', bytes: Buffer.from(raw.replace('"saveSchemaVersion":3', '"saveSchema\\u0056ersion":3.0')), expected: 'ready' },
      { label: 'duplicate decoded version', bytes: Buffer.from('{"saveSchema\\u0056ersion":2,' + raw.slice(1)), expected: 'json' },
      { label: 'invalid UTF-8', bytes: Buffer.concat([minimum, Buffer.of(0xff)]), expected: 'json' },
      { label: 'new version', bytes: Buffer.from(raw.replace('"saveSchemaVersion":3', '"saveSchemaVersion":4')), expected: 'schema-version' },
      { label: 'other content', bytes: Buffer.from(raw.replace('3.0.0', '3.0.1')), expected: 'content-version' },
      { label: 'empty list as proof map', bytes: Buffer.from(raw.replace('"proofs":{}', '"proofs":[]')), expected: 'schema' },
      { label: 'assembled', bytes: Buffer.from(raw.padEnd(262145)), expected: 'ready' },
    ]);
  });
});

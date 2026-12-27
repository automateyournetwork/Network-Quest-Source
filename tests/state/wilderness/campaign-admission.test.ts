// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { createWildernessCampaignReader } from '../../../src/state/migrations/campaign.ts';
import validate from '../../../src/services/wilderness-schema.generated.js';
import { arrival, historicalBytes } from '../../fixtures/migrations/spec001-cases.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { wildernessSchemaArtifacts } from '../../../tools/generate-wilderness-validator.ts';

const reader = createWildernessImageReader();
const names = ['unstarted', 'minimum', 'postern', 'archive', 'compact', 'hearing', 'returned', 'replayed', 'maximum'];
const raw = (name: string) => readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json');
const wire = (value: unknown) => Buffer.from(JSON.stringify(value));
type Editable<T> = T extends string ? T : T extends object ? { -readonly [K in keyof T]: Editable<T[K]> } : T;
type Sample = Editable<WildernessSnapshot>;
const sample = (name: string) => JSON.parse(raw(name).toString()) as Sample;
const active = (image: Sample) => image.episodes.spec007.activeRun!;
const current = (image: Sample) => active(image).activeSegment;
const identity = (n: number) => '00000060-0000-4000-8000-' + String(n).padStart(12, '0');
const accord = 'spec007:EW-B1', verdict = 'spec007:EW-B2';
const step = (image: Sample, id: string) => current(image).journal.evidence.find(row => row.stepId === id)!;

function refused(input: Buffer, status = 'invalid') {
  const copy = Buffer.from(input);
  const result = reader.readNative(copy);
  copy.fill(0);
  expect(result.status).toBe(status);
  expect(result.canAutosave || result.canReplace).toBe(false);
  expect('snapshot' in result || 'dispatch' in result).toBe(false);
  expect(Buffer.from(result.originalBytes).equals(input)).toBe(true);
  expect(Object.isFrozen(result.originalBytes)).toBe(true);
}

function rejectClaim(image: Sample) {
  expect(validate(image), 'this control must pass structural validation').toBe(true);
  refused(wire(image));
}

describe('T059 standalone native campaign read', () => {
  it('reproduces both static schema artifacts without loading a client-side compiler', () => {
    for (const [file, body] of wildernessSchemaArtifacts()) expect(readFileSync(file, 'utf8')).toBe(body);
  });
  it.each(names)('admits the entire %s image without dropping history or authorizing a save', name => {
    const input = raw(name);
    const read = reader.read(input);
    if (read.status !== 'ready') throw Error(JSON.stringify({ ...read, originalBytes: undefined }));
    expect(read.migrated).toBe(false);
    expect(read.canAutosave || read.canReplace).toBe(false);
    expect(read.snapshot).toEqual(sample(name));
    expect(Object.isFrozen(read.snapshot.episodes.spec007.collection)).toBe(true);
    input.fill(0);
    expect(Buffer.from(read.originalBytes).equals(raw(name))).toBe(true);
  });
  it('removes the current proof when a failed observation replaces it in the same trial', () => {
    const image = sample('hearing'), segment = image.episodes.spec007.activeRun!.activeSegment;
    const journal = segment.journal.evidence;
    const position = journal.findIndex(row => row.stepId === 'postern-2#18');
    const prior = journal[position]!;
    prior.staleReason = 'superseded';
    journal.splice(position + 1, 0, { ...prior, id: '00000060-0000-4000-8000-000000000001', kind: 'failed',
      fields: { ttlPredicted: 64, ttlMeasured: 63 }, basisIds: [], staleReason: null });
    expect(reader.readNative(wire(image)).status).toBe('invalid');
    delete segment.proofs['spec007:O01'];
    expect(reader.readNative(wire(image)).status).toBe('ready');
  });
});

describe('pair selection and exact bytes', () => {
  it('keeps T058 translations, v1 ambiguity blocks and refusal of native saves separate', () => {
    const historical = createWildernessCampaignReader();
    const old = historicalBytes(arrival.prior);
    for (const input of [Buffer.from(old), Buffer.from(old.replace('"personalNotes":', '"personal\\u004eotes":"lost","personalNotes":')),
      readFileSync('specs/001-physical-layer-underworld/contracts/examples/save-v1.json'),
      readFileSync('specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json')]) {
      const result = reader.read(input), original = historical.read(input);
      expect(result).toEqual(original);
      if (result.status === 'ready') {
        expect(result.migrated).toBe(true);
        expect(reader.readNative(wire(result.snapshot)).status).toBe('ready');
        refused(input, 'unsupported');
      } else expect(result).toMatchObject({ status: 'migration-failed', migrationBlock: 'duplicate-key' });
    }
    expect(historical.read(raw('minimum')).status).toBe('unsupported');
  });

  it('checks decoded member names, well-formed UTF-8, scalar bounds, depth and interruption before admission', () => {
    const input = raw('minimum').toString();
    for (const value of [input.replace('"saveSchemaVersion":3', '"saveSchemaVersion":2,"saveSchema\\u0056ersion":3'),
      input.replace('"segmentId":', '"segment\\u0049d":"lost","segmentId":'),
      input.replace('"personalNotes":""', '"personalNotes":"\\uD800"'), '\ufeff' + input, input + '!',
      input.replace('"evidence":[]', '"evidence":' + '['.repeat(32) + ']'.repeat(32)),
      input.replace('"configurationRevision":0', '"configurationRevision":1e9999')]) refused(Buffer.from(value));
    refused(Buffer.concat([Buffer.of(0xff), Buffer.from(input)]));
    const canonical = Buffer.from(input.replace('"saveSchemaVersion":3', '"saveSchema\\u0056ersion":3.0'));
    const result = reader.readNative(canonical);
    expect(result.status).toBe('ready');
    expect(Buffer.from(result.originalBytes).equals(canonical)).toBe(true);
    const stopped = reader.readNative(canonical, AbortSignal.abort());
    expect(stopped.status).toBe('interrupted');
    expect(Buffer.from(stopped.originalBytes).equals(canonical)).toBe(true);
    refused(Buffer.from(input.replace('3.0.0', '2.0.0')), 'unsupported');
    refused(Buffer.from(input.replace('"saveSchemaVersion":3', '"saveSchemaVersion":4')), 'unsupported');
  });

  it('retains a complete assembled UTF-8 history above the single-body limit', () => {
    const image = sample('minimum'), journal = current(image).journal;
    journal.personalNotes = '🦌'.repeat(4096);
    journal.hypotheses = Array.from({ length: 144 }, (_, i) => ({
      id: identity(i), roomId: 'spec007:W01', attempt: 1, configurationRevision: 0, assessment: null,
      text: '🦌'.repeat(512),
    }));
    const input = wire(image);
    expect(input.byteLength).toBeGreaterThan(262144);
    const restored = reader.readNative(input);
    expect(restored.status).toBe('ready');
    expect(Buffer.from(restored.originalBytes).equals(input)).toBe(true);
    journal.personalNotes += 'x';
    refused(wire(image));
  });

  it('never treats a JSON member as a JavaScript comparison method', () => {
    for (const key of ['valueOf', 'toString', 'constructor', 'hasOwnProperty']) {
      const image = sample('unstarted');
      Object.assign(image.episodes.spec007.collection, { [key]: 'unexpected' });
      refused(wire(image));
      expect(reader.read(wire(image)).status).toBe('invalid');
    }
  });
});

describe('proof provenance, chronology and alternatives', () => {
  const cases: [string, (image: Sample) => void][] = [
    ['a forged input digest', a => { step(a, 'field-15').fixtureHash = 'a'.repeat(64); }],
    ['a familiar field at the wrong observer', a => { step(a, 'field-20').observer = 'field-21'; }],
    ['a complete transcript with a different index', a => { step(a, 'postern-2#18').stepId = 'postern-2#19'; }],
    ['a send keyed to a prior attempt', a => { step(a, 'postern-2#18').stepId = 'postern-1#18'; }],
    ['a retry of an invented predecessor', a => { step(a, 'retest').fields['previousAttempt'] = 2; }],
    ['a prior retirement relabelled as a configuration change', a => { step(a, 'postern-1#18').staleReason = 'configuration'; }],
    ['a current row built on a stale reading', a => { step(a, 'register').staleReason = 'retry'; }],
    ['a stale terminal row', a => { step(a, 'field-08').staleReason = 'relocation'; }],
    ['unmapped, earned evidence', a => { delete current(a).proofs['spec007:O19']; }],
    ['an earlier basis in a different revision', a => { step(a, 'gateway-takeover').configurationRevision++; }],
    ['a backdated configuration', a => { step(a, 'gateway-takeover').configurationRevision--; }],
    ['a claimed Hall time', a => { step(a, 'hall-base-2-4#15').atMs = 3; }],
    ['inverted physical observation order', a => {
      const rows = current(a).journal.evidence, i = rows.indexOf(step(a, 'span'));
      [rows[i], rows[i + 1]] = [rows[i + 1]!, rows[i]!];
    }],
    ['a reversed bottom-up proof', a => { step(a, 'lease').basisIds.reverse(); }],
    ['a mismatched ticket origin', a => { step(a, 'meter').sourceRoomId = 'spec007:W03'; }],
    ['an extra optimistic result', a => { step(a, 'field-04').fields['approved'] = true; }],
    ['a repeated member of a repair set', a => { step(a, 'field-04').fields['repairs'] = ['fiber', 'fiber', 'trunk']; }],
    ['a swapped packet sequence', a => { step(a, 'lease').fields['exchange'] = ['Offer', 'Discover', 'Request', 'ACK']; }],
    ['a host bit in a declared network', a => { step(a, 'field-08').fields['routes'] = ['172.16.1.0/24', '172.16.2.3/24']; }],
    ['equivalent notation on a canonical-output prompt', a => {
      step(a, 'field-19').fields['canonical'] = '2001:0db8:19:0:200:5eff:fe00:530a';
    }],
    ['an IPv6 endpoint port as text', a => { step(a, 'field-23').fields['request'] = ['2001:db8:23:1::10', '50023']; }],
    ['the wrong accord backbone', a => { step(a, 'field-15').fields['redistribute'] = 'OSPF'; }],
    ['a hypothesis tied to another trial', a => { current(a).journal.hypotheses[0]!.attempt++; }],
    ['an answer without earlier disclosures', a => { current(a).journal.assistance[0]!.level = 'answer'; }],
    ['a repeated disclosure', a => { const hints = current(a).journal.assistance; hints.push(hints[0]!); }],
    ['a Hall stage from a different dispatch', a => {
      current(a).journal.assistance.push({ roomId: 'spec007:W05', objectiveId: 'spec007:O05',
        attempt: 2, stage: 'courier-1', level: 'method' });
    }],
    ['a hypothesis identity reused by an operation', a => { current(a).choices[accord]!.operationId = current(a).journal.hypotheses[0]!.id; }],
    ['a city run used as an expedition ID', a => { active(a).runId = a.episodes.spec002.activeRun.runId; }],
  ];
  it.each(cases)('rejects %s inside the schema', (_, edit) => {
    const image = sample('hearing');
    edit(image);
    rejectClaim(image);
  });

  it('accepts registered alternate repairs, sets, addresses and either order of the Bridge pair', () => {
    const image = sample('hearing');
    step(image, 'field-02').fields = {
      Badgers: '10.20.0.128 255.255.255.128', Herons: '10.20.0.0/26', Voles: '10.20.0.64/27',
      Wrens: '10.20.0.96/28', Bridge: '10.20.0.112/28', unused: [], cottage: '10.20.0.97',
      broadcast: '10.20.0.111', pair: ['10.20.0.113', '10.20.0.112'], pairBroadcast: null,
    };
    step(image, 'field-03').fields['virtualMac'] = '00-00-0C-07-AC-1E';
    step(image, 'field-04').fields['repairs'] = ['helper', 'trunk', 'fiber'];
    step(image, 'islands').fields = { vlan: 31, arp: 'resolved', ttl: 63, peer: '10.31.0.32',
      gateways: ['10.30.0.1', '10.31.0.1'], replyTtl: 63 };
    step(image, 'field-08').fields['routes'] = ['172.16.2.0/255.255.255.0', '172.16.1.0/24'];
    step(image, 'field-13').fields['nextHop'] = 'igp';
    step(image, 'tenant').fields['eastVni'] = 10051;
    step(image, 'tenant').fields['westVni'] = 10051;
    step(image, 'field-20').fields['site'] = 'FD4B:7E23:91AC:1::E2';
    step(image, 'field-23').fields['request'] = ['2001:0db8:23:1:0:0:0:10', 50023];
    step(image, 'service').fields = { echoReply: true, line: null, service: 'absent-listener', lead: 'layer4-question' };
    const hints = current(image).journal.assistance;
    hints.push({ ...hints[0]!, level: 'worked' }, { ...hints[0]!, level: 'answer' });
    expect(reader.readNative(wire(image)).status).toBe('ready');
    step(image, 'field-02').fields['pair'] = ['10.20.0.114', '10.20.0.115'];
    rejectClaim(image);
  });
});

describe('origins, discovery and replay boundaries', () => {
  it('allows a first W24 visit with only the four gate conditions and the linked X1', () => {
    const image = sample('hearing'), segment = current(image);
    const gates = new Set(['spec007:X1', 'spec007:O04', 'spec007:O08', 'spec007:O17', 'spec007:O18', 'spec007:O23']);
    segment.choices[accord] = null;
    segment.proofs = Object.fromEntries(Object.entries(segment.proofs).filter(([id]) => gates.has(id)));
    segment.journal.evidence = segment.journal.evidence.filter(row => gates.has(row.subjectId));
    segment.journal.assistance = [];
    segment.journal.hypotheses = [];
    image.episodes.spec007.collection.itemIds = [];
    expect(reader.readNative(wire(image)).status).toBe('ready');
    segment.journal.evidence = segment.journal.evidence.filter(row => row.subjectId !== 'spec007:O18');
    delete segment.proofs['spec007:O18'];
    rejectClaim(image);
  });

  it('supports partial and repeated W09 returns, including a previously skipped lesson', () => {
    const image = sample('replayed');
    const prior = image.episodes.spec007.archivedRuns[0]!, first = prior.archivedSegments[0]!;
    const survey = first.journal.evidence.find(row => row.subjectId === 'spec007:O02')!;
    first.journal.evidence = first.journal.evidence.filter(row => row !== survey);
    delete first.proofs[survey.subjectId];
    delete prior.activeSegment.proofs[survey.subjectId];
    const previous = prior.activeSegment;
    prior.archivedSegments.push(previous);
    prior.activeSegment = structuredClone(previous);
    prior.activeSegment.segmentId = identity(3);
    prior.activeSegment.return = { fromSegmentId: previous.segmentId, warningVersion: 1, operationId: identity(4) };
    active(image).replay!.fromSegmentId = prior.activeSegment.segmentId;
    prior.activeSegment.journal.mapRoomIds.push(survey.roomId);
    prior.activeSegment.journal.evidence.push(survey);
    prior.activeSegment.proofs[survey.subjectId] = survey.id;
    expect(reader.readNative(wire(image)).status).toBe('ready');
    delete previous.proofs['spec007:O01'];
    rejectClaim(image);
  });

  it('keeps direct history on later Level 1 or 2 play, without manufacturing old progress', () => {
    const direct = sample('minimum');
    delete direct.episodes.spec007.entry;
    direct.episodeId = 'spec001';
    expect(reader.readNative(wire(direct)).status).toBe('ready');
    const later = sample('postern');
    later.episodeId = 'spec002';
    later.episodes.spec007.activeRun = active(direct);
    const result = reader.readNative(wire(later));
    if (result.status !== 'ready') throw Error(result.status);
    expect(result.earlier.snapshot.entry).toBe('direct');
    expect(result.snapshot.episodes.spec007.activeRun?.origin).toEqual({ kind: 'direct' });
    expect(result.dispatch).toMatchObject({ kind: 'service', filed: true });
    expect(result.snapshot.episodes.spec001).toEqual(later.episodes.spec001);
  });

  it('preserves the original filed service independently of the now closed gate', () => {
    const image = sample('archive');
    image.episodes.spec007.activeRun = active(sample('postern'));
    const result = reader.readNative(wire(image));
    if (result.status !== 'ready') throw Error(result.status);
    expect(result.dispatch).toMatchObject({ kind: 'shutdown', deadLetter: { letter: 'copy' } });
    expect(result.snapshot.episodes.spec007.activeRun?.origin.kind).toBe('IC-E1');
    image.episodes.spec002.archivedRuns[0]!.journal.evidence.pop();
    rejectClaim(image);
  });

  it('keeps both visiting guides in the shared party without adding either to an earlier roster', () => {
    const image = sample('minimum');
    const collection = image.episodes.spec007.collection;
    const ids = ['spec001:CH03', 'spec002:CHAR-arp-seal'] as unknown as [
      Sample['player']['recruits'][number]['characterId'], Sample['player']['recruits'][number]['characterId'],
    ];
    collection.recruits = ids.map(characterId => ({ characterId, level: 1, abilityIds: [], progressFlags: [] }));
    collection.compendiumIds = ['spec007:COMPENDIUM-photon-the-firefly', 'spec007:COMPENDIUM-the-arp-seal'];
    image.player.activeAllyIds = ids;
    const result = reader.readNative(wire(image));
    if (result.status !== 'ready') throw Error(result.status);
    expect(result.earlier.snapshot.player.activeAllyIds).toEqual([]);
    expect(result.snapshot.player.activeAllyIds).toEqual(ids);
    collection.recruits.pop();
    rejectClaim(image);
  });

  const adverse: [string, string, (a: Sample) => void][] = [
    ['non-pristine city shell', 'minimum', a => { a.episodes.spec002.activeRun.attempt++; }],
    ['fictitious discovery', 'minimum', a => { current(a).journal.discoveryIds.push('spec007:DISCOVERY-unknown'); }],
    ['unearned invitation', 'minimum', a => { a.episodes.spec007.collection.itemIds.push('spec007:item-quartermasters-invitation'); }],
    ['a disconnected room', 'minimum', a => { current(a).journal.mapRoomIds.push('spec007:W04'); }],
    ['an unattached debrief', 'hearing', a => { active(a).safeState = 'safe-continue'; }],
    ['a duplicate guide', 'hearing', a => { const guides = a.episodes.spec007.collection.recruits; guides.push(guides[0]!); }],
    ['unregistered progression', 'hearing', a => { a.episodes.spec007.collection.recruits[0]!.level++; }],
    ['a missing page', 'hearing', a => { a.episodes.spec007.collection.compendiumIds.pop(); }],
    ['a signed verdict without filing', 'postern', a => {
      const city = a.episodes.spec002.activeRun;
      city.completedObjectiveIds = city.completedObjectiveIds.filter(id => id !== 'spec002:O08');
    }],
    ['an altered local C12 frame', 'postern', a => { a.episodes.spec002.activeRun.journal.evidence.at(-1)!.fields['frame'] = '00'; }],
    ['a supplied letter claiming a copy', 'compact', a => { step(a, 'register').fields['letter'] = 'copy'; }],
    ['an archived service under the wrong shutdown', 'archive', a => {
      const origin = active(a).origin;
      if (origin.kind === 'dead-letter') origin.shutdownVerdictId = origin.verdictId;
    }],
    ['a direct origin labelled as an eligible dispatch', 'replayed', a => { active(a).replay!.dispatch = 'eligible'; }],
    ['a return citing the wrong predecessor', 'returned', a => { current(a).return!.fromSegmentId = current(a).segmentId; }],
    ['a retired O09 revived after W09', 'returned', a => {
      current(a).proofs['spec007:O09'] = active(a).archivedSegments[0]!.proofs['spec007:O09']!;
    }],
    ['a newer failed trial alongside an inherited successful proof', 'returned', a => {
      const old = active(a).archivedSegments[0]!.journal.evidence[0]!;
      current(a).journal.mapRoomIds.push('spec007:W01');
      current(a).journal.evidence.push({ ...old, id: identity(12), attempt: 3, stepId: 'postern-3#18', staleReason: null });
    }],
    ['imported former credit in a W01 replay', 'replayed', a => {
      current(a).proofs['spec007:O01'] = a.episodes.spec007.archivedRuns[0]!.activeSegment.proofs['spec007:O01']!;
    }],
  ];
  it.each(adverse)('refuses %s in %s', (_, name, change) => {
    const image = sample(name);
    change(image);
    rejectClaim(image);
  });
});

describe('accord and hearing commitments', () => {
  const signed = (a: Sample) => current(a).choices[verdict]!;
  const adverse: [string, (a: Sample) => void][] = [
    ['a repeated operation across chapters', a => { signed(a).operationId = current(a).choices[accord]!.operationId; }],
    ['signed evidence in the wrong order', a => { signed(a).proofIds.reverse(); }],
    ['a stale accord link', a => { signed(a).accordOperationId = active(a).archivedSegments[0]!.choices[accord]!.operationId; }],
    ['an assignment in place of its proof', a => { signed(a).assignmentId = current(a).proofs['spec007:O10']!; }],
    ['a mismatched lead', a => { step(a, 'bundles').basisIds.reverse(); }],
    ['an omitted lead', a => { current(a).journal.evidence.pop(); }],
    ['an invented reply', a => { step(a, 'letter4').fields['reply'] = ['H', 'G', 'M']; }],
    ['a reused NAT observation', a => { step(a, 'bound').basisIds = [step(a, 'translated').id]; }],
    ['a different hearing attempt', a => { step(a, 'letter6').attempt++; }],
    ['station scope for the X6 pair', a => { step(a, 'tunnel-v4').scope = step(a, 'tunnel-v6').scope = 'station'; }],
    ['an archive-only altered reply', a => {
      a.episodes.spec007.archivedRuns[0]!.activeSegment.journal.evidence.find(row => row.stepId === 'letter4')!.fields['reply'] = [];
    }],
    ['a replaced earlier terminal ID', a => { active(a).archivedSegments[0]!.proofs['spec007:O09'] = current(a).proofs['spec007:O09']!; }],
    ['a missing Invitation', a => {
      const collection = a.episodes.spec007.collection;
      collection.itemIds = collection.itemIds.filter(id => id !== 'spec007:item-quartermasters-invitation');
    }],
    ['an event before its source', a => { a.outcomeHistory.unshift(a.outcomeHistory.splice(4, 1)[0]!); }],
  ];
  it.each(adverse)('rejects %s even in a structurally complete campaign', (_, change) => {
    const image = sample('maximum');
    change(image);
    rejectClaim(image);
  });
  it('checks exact bundle order independently of JSON member order and UUID case', () => {
    const image = sample('maximum'), hearing = signed(image).hearing;
    signed(image).hearing = Object.fromEntries(Object.entries(hearing).reverse());
    const old = step(image, 'dynamic').id, id = 'abcdefff-0000-4000-8000-000000000000';
    const serialized = JSON.stringify(image).replaceAll(old, id).replace(id, id.toUpperCase());
    expect(reader.readNative(Buffer.from(serialized)).status).toBe('ready');
  });
  it('keeps EW-E4 open without certifying a delivery', () => {
    const image = sample('returned');
    const rows = active(image).archivedSegments[0]!.journal.evidence;
    rows.find(e => e.stepId === 'report')!.fields['certify'] = true;
    rejectClaim(image);
  });
});

describe('independent trials inside a segment', () => {
  it('preserves each first retirement reason through a repeated setting and a newer revision', () => {
    const image = sample('hearing'), segment = current(image), survey = step(image, 'field-02');
    const index = segment.journal.evidence.indexOf(survey);
    const first = { ...survey, staleReason: 'superseded' as const, id: identity(30) };
    const second = { ...survey, staleReason: 'configuration' as const, id: identity(31) };
    survey.configurationRevision++;
    segment.journal.evidence.splice(index, 0, first, second);
    expect(reader.readNative(wire(image)).status).toBe('ready');
    segment.proofs['spec007:O02'] = first.id;
    rejectClaim(image);
    segment.proofs['spec007:O02'] = survey.id;
    segment.journal.evidence[index]!.staleReason = 'configuration';
    rejectClaim(image);
  });

  it('allows more than one unsigned hearing, without letting a new run depend on an older trial', () => {
    const image = sample('hearing'), segment = current(image);
    const earlier = sample('maximum').episodes.spec007.activeRun!;
    const first = earlier.archivedSegments[0]!.journal.evidence.filter(row => row.subjectId === 'spec007:O24');
    const second = sample('maximum').episodes.spec007.archivedRuns[0]!.activeSegment.journal.evidence
      .filter(row => row.subjectId === 'spec007:O24');
    for (const row of first) row.staleReason = 'retry';
    for (const row of second) row.attempt++;
    segment.journal.evidence.push(...first, ...second);
    expect(reader.readNative(wire(image)).status).toBe('ready');
    second[1]!.basisIds = [first[0]!.id];
    rejectClaim(image);
  });

  it('accepts optional station X6 outside EW-E3 without adding it to the signature', () => {
    const image = sample('maximum');
    const other = active(image).archivedSegments[0]!;
    const v4 = { ...step(image, 'tunnel-v4'), id: identity(41), scope: 'station' as const };
    const v6 = { ...step(image, 'tunnel-v6'), id: identity(42), scope: 'station' as const, basisIds: [v4.id] };
    other.journal.evidence.push(v4, v6);
    other.proofs['spec007:X6'] = v6.id;
    expect(other.choices[verdict]!.option).toBe('spec007:EW-E2');
    expect(reader.readNative(wire(image)).status).toBe('ready');
    other.journal.evidence.at(-1)!.scope = 'core';
    rejectClaim(image);
  });
});

describe('complete pilot alternatives inside real campaign images', () => {
  it('keeps all 240 legal Valley layouts over increasing revisions, including /32 remainders', () => {
    const image = sample('minimum'), segment = current(image), template = step(sample('hearing'), 'field-02');
    const rows = segment.journal.evidence;
    segment.journal.mapRoomIds.push(template.roomId);
    const ip = (n: number) => '10.20.0.' + n;
    // Pick one of the sixteen free /28s. Each enclosing block's other
    // half supplies a LAN. Try every aligned bridge in the remaining space.
    for (let base = 0; base < 256; base += 16) {
      const sibling = (n: number) => Math.floor(base / n) * n ^ n;
      for (const size of [2, 4, 8, 16]) {
        for (let start = base; start < base + 16; start += size) {
          const unused = Array.from({ length: 16 }, (_, i) => base + i)
            .filter(n => n < start || n >= start + size).map(n => ip(n) + '/32').reverse();
          rows.push({ ...template, id: identity(100 + rows.length), configurationRevision: rows.length,
            staleReason: 'configuration', fields: {
              Badgers: ip(sibling(128)) + '/25', Herons: ip(sibling(64)) + '/26',
              Voles: ip(sibling(32)) + '/27', Wrens: ip(sibling(16)) + '/28',
              Bridge: ip(start) + '/' + (32 - Math.log2(size)), unused,
              cottage: ip(sibling(32) + 2), broadcast: ip(sibling(32) + 31),
              pair: [ip(start + 1), ip(start)], pairBroadcast: null,
            } });
        }
      }
    }
    expect(rows).toHaveLength(240);
    const last = rows.at(-1)!;
    last.staleReason = null;
    segment.proofs[template.subjectId] = last.id;
    expect(reader.readNative(wire(image)).status).toBe('ready');
    rows[0]!.fields['pairBroadcast'] = '10.20.0.1';
    rejectClaim(image);
  });

  it('accepts all six repair orders and four usable source pairs', () => {
    const image = sample('hearing');
    const repairs = ['fiber', 'trunk', 'helper'];
    for (const first of repairs) {
      const others = repairs.filter(name => name !== first);
      for (const rest of [others, [...others].reverse()]) {
        step(image, 'field-04').fields['repairs'] = [first, ...rest];
        for (const routed of ['e1', 'e2']) for (const site of ['e1', 'e2']) {
          step(image, 'field-20').fields['routed'] = '2001:db8:20:1::' + routed;
          step(image, 'field-20').fields['site'] = 'fd4b:7e23:91ac:1::' + site;
          expect(reader.readNative(wire(image)).status).toBe('ready');
        }
      }
    }
  });

  it('allows a more-specific tracked static and an evidence-backed refusal to certify', () => {
    const image = sample('maximum');
    const route = image.episodes.spec007.archivedRuns[0]!.activeSegment.journal.evidence.find(e => e.stepId === 'static')!;
    for (const prefix of ['198.51.100.0/24', '198.51.100.0/25', '198.51.100.7/32']) {
      route.fields['prefix'] = prefix;
      route.fields['leak'] = 'filtered';
      expect(reader.readNative(wire(image)).status).toBe('ready');
      route.fields['leak'] = 'unfiltered';
      if (prefix.endsWith('/24')) rejectClaim(image);
      else expect(reader.readNative(wire(image)).status).toBe('ready');
    }
    const closure = sample('returned'), rows = active(closure).archivedSegments[0]!.journal.evidence;
    const report = rows.find(e => e.stepId === 'report')!;
    Object.assign(rows.find(e => e.stepId === 'return-gap')!, { stepId: 'leak', atMs: 360, observer: 'G',
      fields: { prefix: '198.51.100.0/25', origin: 64510, validation: 'Invalid', selected: 'P' } });
    rejectClaim(closure);
    report.fields = { to: 'Atlas', condition: 'unsafe-forwarding', finding: 'unfiltered-leak',
      retest: 'filter-leak-and-recheck-both-ways', certify: false };
    expect(reader.readNative(wire(closure)).status).toBe('ready');
  });
});

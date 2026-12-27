// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { describe, expect, it } from 'vitest';
import v1 from '../../specs/001-physical-layer-underworld/contracts/save.schema.json';
import v2 from '../../specs/002-data-link-iron-city/contracts/save-v2.schema.json';
import v3 from '../../specs/007-network-endless-wilderness/contracts/campaign.schema.json';
import examples from '../fixtures/spec007/T052/records.json';
import { evaluateFences, type Plan } from '../../src/domain/network/fences.ts';
import { wildernessContentPolicyArtifact } from '../../tools/generate-save-content-policy.ts';
import { checkNetworkInputs, projectWildernessInput, wildernessProfiles } from '../../tools/wilderness-profiles.ts';
import type { buildWildernessPolicy } from '../../tools/wilderness-save-policy.ts';
import type { WildernessFields, WildernessStep } from '../../src/services/wilderness-policy.ts';

const read = (path: string) => readFileSync(path, 'utf8');
const contract = 'specs/007-network-endless-wilderness/contracts/';
const raw = read('src/services/wilderness-policy.generated.json');
const policy: Awaited<ReturnType<typeof buildWildernessPolicy>> = JSON.parse(raw);
const hash = (bytes: string) => createHash('sha256').update(bytes).digest('hex');
const code = (n: number) => String(n).padStart(2, '0');
const objective = (n: number) => 'spec007:O' + code(n);
const ticket = (n: number) => 'spec007:X' + n;
const room = (n: number) => 'spec007:W' + code(n);
const step = (subject: string, name: string) => policy.steps[subject]![name]!;

describe('Wilderness shared policy generation', () => {
  it('rebuilds both copies without altering the historical campaign or embedding the decks', async () => {
    expect(await wildernessContentPolicyArtifact()).toEqual(raw);
    expect(await wildernessContentPolicyArtifact()).toEqual(raw);
    expect(raw).toEqual(read('server/content/wilderness-policy.generated.json'));
    for (const root of ['server/content', 'src/services']) {
      expect(hash(read(root + '/campaign-policy.generated.json'))).toBe('cc79384427995e6cca93111080b6a070b69c2c173327fe5c5fd421e6f13f0c93');
    }
    for (const [path, digest] of Object.entries(policy.provenance.inputs)) expect(hash(read(path))).toBe(digest);
    expect(raw).not.toMatch(/tests\/fixtures|cases\.json|\/examples\/|"(?:cases|expected|topology|tables|allowedActions|alternatives)"\s*:/);
    expect(policy).toMatchObject({ formatVersion: 1, episodeId: 'spec007', saveSchemaVersion: 3, contentVersion: '3.0.0' });
  });

  it('reconstructs every profile identity without consuming a case or an example result', async () => {
    const identities = Object.entries(policy.profiles).map(([id, profile]) =>
      [profile.source, profile.key, id, profile.fixtureHash].join(' '));
    expect(identities).toHaveLength(32);
    expect(identities.join('\n') + '\n').toBe(read('docs/evidence/spec007/T056/profiles.txt'));
    const { inputs } = await wildernessProfiles();
    expect(Object.keys(inputs)).toHaveLength(29);
    for (const [key, input] of Object.entries(inputs)) {
      const modified = { ...inputs, [key]: { ...input, allowedActions: [...input.allowedActions, 'accept-forged-history'] } };
      expect(() => checkNetworkInputs(modified)).toThrow(/changed/);
      expect(() => projectWildernessInput(key, { family: input.family, allowedActions: input.allowedActions })).toThrow();
    }
    const valid = inputs['NW04']!;
    expect(projectWildernessInput('NW04', { ...valid, tables: 'ignored', expected: 'ignored' })).toEqual(valid);
    expect(() => projectWildernessInput('NW04', { ...valid, allowedActions: ['x', 'x'] })).toThrow();
    expect(() => projectWildernessInput('NW21', { ...valid, family: 'ipv6' })).toThrow();
    expect(() => projectWildernessInput('NW08', valid)).toThrow(/transitAddress/);
    expect(() => projectWildernessInput('NW11', valid)).toThrow(/interfaces/);
    expect(() => projectWildernessInput('NW14', valid)).toThrow(/localAS/);
  });

  it('binds the C12 data receipt by actual charter, tree and access repair', () => {
    const { service, archive, direct } = policy.entry;
    expect(service.objectiveId).toBe('spec002:O08');
    expect(Object.keys(service.services)).toEqual(['IC-E1', 'IC-E2']);
    expect(archive.shutdown).toBe('IC-E3');
    expect(direct.cityShell.journal.mapRoomIds).toEqual([]);
    for (const { episodes } of [examples.span, examples.courier]) {
      const { journal, choices } = episodes.spec002.activeRun;
      const order = choices['IC-B2'];
      const { repairs } = service.services[order.option]!;
      const receipt = repairs[order.repair]!;
      const lead = journal.evidence.find(row => row.stepId === 'gateway-received')!;
      expect(lead).toMatchObject({ ...service.lead, ...receipt });
      expect(Object.keys(lead.fields).sort()).toEqual([...service.referenceFields, ...Object.keys(receipt.fields)].sort());
      expect(repairs['port-reassignment']!.fields.ingress).toBe('C3');
      expect(repairs['spare-jack']!.fields.ingress).toBe('C4');
      expect(repairs['port-reassignment']!.fields.route).not.toEqual(repairs['spare-jack']!.fields.route);
    }
  });

  it('reserves each safe anchor, gate, recorded hint stage, party and durable collection', () => {
    const { rooms, stageOrigins, collection, assistanceLevels } = policy;
    expect(Object.keys(rooms)).toHaveLength(24);
    let edges = 0;
    for (let n = 1; n <= 24; n++) {
      const site = rooms[room(n)]!;
      expect(site.objectiveId).toBe(objective(n));
      expect(site.safePositionId).toBe(room(n) + '.entry');
      expect(site.requires).toEqual((n < 5 ? [] : n < 9 ? [4] : n < 19 ? [4, 8] : n < 24 ?
        [4, 8, 17] : [4, 8, 17, 18, 23]).map(objective));
      expect(site.safeStates.includes('safe-continue')).toBe(n === 24);
      for (const neighbor of site.neighbors) {
        expect(rooms[neighbor]!.neighbors).toContain(room(n));
        edges++;
      }
    }
    expect(edges).toBe(58);
    expect(assistanceLevels).toEqual(['method', 'worked', 'answer']);
    expect(rooms[room(2)]!.stages).toContain('cottage-Wrens');
    expect(rooms[room(2)]!.stages).not.toContain('full');
    expect(rooms[room(5)]!.stages).toContain('pair-6');
    expect(stageOrigins['release-1']).toEqual(['IC-E2']);
    expect(collection.partyLimit).toBe(2);
    expect(Object.keys(collection.recruits)).toHaveLength(8);
    expect(collection.recruits['spec001:CH03']?.availableAt).toBe(room(1));
    expect(collection.recruits['spec002:CHAR-arp-seal']?.availableAt).toBe(room(1));
    expect(collection.recruits['spec007:CHAR-nadia-the-narwhal']?.availableAt).toBe(objective(21));
    expect(Object.keys(collection.compendium)).toHaveLength(92);
    expect(Object.keys(policy.discoveries)).toHaveLength(36);
    expect(Object.keys(policy.quests)).toHaveLength(16);
    expect(new Set(collection.itemIds).size).toBe(33);
    expect(collection.rewards).toMatchObject({ [collection.invitation]: objective(24) });
  });

  it('binds the two assignments and all eight signature routes to ordered proof references', () => {
    const { choices, history } = policy;
    expect(choices.accordProof).toBe(objective(9));
    expect(choices.objectives).toEqual(Array.from({ length: 23 }, (_, i) => objective(i + 1)));
    expect(choices.prerequisites).toEqual({ [objective(3)]: [ticket(2)], [objective(4)]: [ticket(1)] });
    expect(history.return.retained).toEqual([...choices.objectives.slice(0, 8), ...[1, 2, 3, 8].map(ticket)]);
    expect(history.replay.retained).toEqual([]);
    expect(history.return.roomId).toBe(room(9));
    expect(history.replay.roomId).toBe(room(1));
    for (const [accord, { assignment, verdictIds }] of Object.entries(choices.accords)) {
      expect(assignment.subjectId).toBe(objective(accord === 'DUAL' ? 11 : 10));
      expect(step(assignment.subjectId, assignment.stepId).map(r => r.accord)).toEqual([accord]);
      expect(verdictIds).toEqual(['spec007:EW-E1', 'spec007:EW-E2', 'spec007:EW-E3', 'spec007:EW-E4']);
      for (const [i, id] of verdictIds.entries()) {
        const rule = choices.verdicts[id]!;
        expect(rule.ticketIds).toEqual((i === 2 ? [1, 2, 6] : [1, 2]).map(ticket));
        expect(rule.hearingOrder).toEqual([['trackedId', 'ipv4Id'], ['convergenceId', 'ipv4Id'],
          ['convergenceId', 'ipv4Id', 'ipv6Id', 'translationId'], ['reportId']][i]);
        expect(rule.families).toEqual(i === 3 ? [] : i === 2 ? ['ipv4', 'ipv6'] : ['ipv4']);
        for (const ref of Object.values(rule.hearing)) {
          const candidates = step(ref.subjectId, ref.stepId);
          expect(candidates.some(r => !r.accord || r.accord === accord)).toBe(true);
          expect(candidates.every(r => !r.verdict && r.kind === 'observed')).toBe(true);
        }
        const bundle = step(choices.lead, 'bundles').find(r => r.verdict === id)!;
        expect(bundle.basis).toEqual(Object.values(rule.hearing));
      }
    }
  });

  it('separates order-independent sets from ordered observations and identifies legitimate alternatives', () => {
    expect(step(objective(4), 'field-04')[0]!.sets).toEqual(['repairs']);
    expect(step(ticket(1), 'lease')[0]!.basis.map(r => r.stepId)).toEqual(['span', 'meter', 'trunk']);
    expect(step(ticket(1), 'lease')[0]!.sets).toBeUndefined();
    expect(step(ticket(1), 'meter').map(r => r.sourceRoomId)).toEqual(['spec001:R06', room(4)]);
    expect(step(ticket(1), 'trunk').map(r => r.sourceRoomId)).toEqual(['spec002:C06', room(4)]);
    expect(step(ticket(6), 'tunnel-v6')[0]!.basis).toEqual([{ subjectId: ticket(6), stepId: 'tunnel-v4' }]);
    expect(step(ticket(6), 'tunnel-v4')[0]!.roomId).toBe(room(17));
    expect(step(ticket(6), 'tunnel-v6')[0]!.roomId).toBe(room(23));
    expect(step(objective(20), 'field-20')).toHaveLength(4);
    expect(step(ticket(4), 'tenant').map(rule => rule.fields['eastVni'])).toEqual([10050, 10051]);
    const statics = step(objective(24), 'static');
    expect(statics.map(({fields:f}) => [f['prefix'],f['distance'],f['leak']])).toEqual([
      ['198.51.100.0/24',10,'filtered'],
      ['198.51.100.0/25',10,'filtered'], ['198.51.100.0/25',10,'unfiltered'],
      ['198.51.100.7/32',10,'filtered'], ['198.51.100.7/32',10,'unfiltered'],
      ['198.51.100.0/25',25,'filtered'],
    ]);
    const optional = step(objective(24),'static-letter6').filter(r => r.basis[0]?.stepId === 'static');
    expect(optional.map(r => [r.accord,r.verdict,r.fields['igp']])).toEqual([
      ['Link-State','spec007:EW-E1','OSPFv3'], ['DUAL','spec007:EW-E1','EIGRP for IPv6'],
    ]);
    expect(statics.filter(r => r.fields['leak'] === 'unfiltered').map(r => r.fields['prefix']))
      .toEqual(['198.51.100.0/25', '198.51.100.7/32']);
    expect(step(objective(24), 'report').every(r => r.fields['certify'] === false)).toBe(true);
  });
});

type Row = {
  id: string; subjectId: string; stepId: string; attempt: number; fixtureHash: string;
  basisIds: string[]; fields: WildernessFields;
} & Pick<WildernessStep, 'roomId' | 'sourceRoomId' | 'modelId' | 'modelVersion' | 'profileId' | 'profileVersion'
  | 'kind' | 'layer' | 'route' | 'scope' | 'observer' | 'atMs' | 'vrf' | 'family' | 'configuration'>;
interface Segment {
  choices: Record<string, { option: string } | null>;
  journal: { evidence: Row[] };
}
interface Run { origin: {kind: string}; archivedSegments: Segment[]; activeSegment: Segment }
function sample(name: string): { episodes: { spec007: { archivedRuns: Run[]; activeRun: Run | null } } } {
  return JSON.parse(read(contract + 'examples/campaign-' + name + '.json'));
}

describe('independent coverage controls for the generated metadata', () => {
  it('locates all 282 authored observations by identity, exact context, fields and ordered basis', () => {
    let count = 0;
    for (const name of ['unstarted', 'minimum', 'postern', 'archive', 'compact', 'hearing', 'returned', 'replayed', 'maximum']) {
      const { archivedRuns, activeRun } = sample(name).episodes.spec007;
      for (const run of [...archivedRuns, ...activeRun ? [activeRun] : []]) {
        for (const segment of [...run.archivedSegments, run.activeSegment]) {
          const prior = new Map<string, {subjectId: string; stepId: string}>();
          for (const row of segment.journal.evidence) {
            const { id, subjectId, stepId, attempt, fixtureHash, fields, basisIds, ...site } = row;
            const key = stepId.replace(/^postern-\d+#/, 'postern-{attempt}#').replace(/^hall-base-\d+-/, 'hall-base-{attempt}-');
            expect(key.replace('{attempt}', String(attempt))).toBe(stepId);
            const candidates = step(subjectId, key).filter(rule => rule.kind === row.kind
              && (!rule.origins || rule.origins.includes(run.origin.kind))
              && (!rule.accord || rule.accord === segment.choices[policy.choices.accordId]?.option)
              && (!rule.verdict || rule.verdict === segment.choices[policy.choices.verdictId]?.option)
              && (rule.fieldRule || Object.entries(rule.fields).every(([k, value]) =>
                rule.sets?.includes(k) && Array.isArray(value)
                  ? JSON.stringify([...value].sort()) === JSON.stringify([...(fields[k] as string[])].sort())
                  : JSON.stringify(value) === JSON.stringify(fields[k]))));
            expect(policy.profiles[row.profileId]!.fixtureHash).toBe(fixtureHash);
            const variants = candidates.filter(rule => {
              const match = Object.entries(site).every(([k, value]) =>
                k === 'configurationRevision' || k === 'staleReason' || rule[k as keyof WildernessStep] === value);
              return match && JSON.stringify(rule.basis) === JSON.stringify(basisIds.map(uuid => prior.get(uuid)));
            });
            expect(variants, name + ' ' + subjectId + ' ' + key).toHaveLength(1);
            const rule = variants[0]!;
            expect(Object.keys(fields).sort()).toEqual((rule.fieldRule === 'valley'
              ? [...policy.valley.fieldKeys] : Object.keys(rule.fields)).sort());
            if (rule.fieldRule === 'retry') expect(fields['previousAttempt']).toBe(attempt - 1);
            prior.set(id, { subjectId, stepId: key });
            count++;
          }
        }
      }
    }
    expect(count).toBe(282);
  });

  it('represents all 240 Valley layouts including the /28 with an empty remainder and a separate /31', () => {
    const ajv = new Ajv2020({ strict: true, allowUnionTypes: true });
    addFormats(ajv);
    ajv.addSchema(v1, new URL('../../001-physical-layer-underworld/contracts/save.schema.json', v2.$id).href);
    ajv.addSchema(v2).addSchema(v3);
    const validate = ajv.getSchema(v3.$id + '#/$defs/evidence')!;
    const row = sample('hearing').episodes.spec007.activeRun!.activeSegment.journal.evidence.find(r => r.subjectId === objective(2))!;
    const { links, parents, fieldKeys } = policy.valley;
    const addr = (n: number) => '10.20.0.' + n;
    const count = [0, 0, 0, 0];
    for (let plot = 0; plot < 256; plot += 16) {
      // The four LANs are the sibling blocks of the remaining /28.
      const LANs = [128, 64, 32, 16].map(block => (plot & -block) ^ block);
      const cottage = addr(LANs[0]! + 1), broadcast = addr(LANs[0]! + 127);
      for (let width = 2; width <= 16; width *= 2) {
        const length = 32 - Math.log2(width);
        for (let base = plot; base < plot + 16; base += width) {
          const fences = Object.fromEntries(links.map(({ name }, i) => [name,
            i === 4 ? addr(base) + '/' + length : addr(LANs[i]!) + '/' + (25 + i)])) as Plan;
          const unused = Array.from({ length: 16 }, (_, i) => plot + i)
            .filter(octet => octet < base || octet >= base + width).map(octet => addr(octet) + '/32');
          const pair = [addr(base + 1), addr(base)];
          const fields = { ...fences, unused, cottage, broadcast, pair, pairBroadcast: null };
          expect(Object.keys(fields).sort()).toEqual([...fieldKeys].sort());
          expect(validate({ ...row, fields }), JSON.stringify(validate.errors)).toBe(true);
          const result = evaluateFences({ type: 'submit-plan', fences, unused,
            cottage: { family: 'Badgers', address: cottage, directedBroadcast: broadcast },
            bridge31: { prefix: addr(base) + '/31', endpoints: pair, directedBroadcast: null } }, 1, { links, parents });
          expect(result.outcome).toBe('accepted');
          count[length - 28]!++;
        }
      }
    }
    expect(count).toEqual([16, 32, 64, 128]);
  });
});

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import registry from '../specs/007-network-endless-wilderness/contracts/models.json' with { type: 'json' };
import { posternScene } from '../src/app/wilderness/postern-scene.ts';
import { valleyScene } from '../src/app/wilderness/valley-scene.ts';
import { hallScene } from '../src/app/wilderness/hall-scene.ts';

const scenes = new Map([posternScene, valleyScene, hallScene('base')].map(scene => [scene.modelId.slice(8), scene]));
const sites = ['postern', 'fences', 'gate', 'rift', 'hall', 'road', 'creek', 'villages', 'web', 'council',
  'pass', 'temples', 'gates', 'council', 'Ministry', 'concert', 'passage', 'express', 'gates', 'island',
  'lanterns', 'adj', 'bridge', 'harbor'];
const groups = new Map([
  ['NW08', ['transitAddress', 'routesAtStart', 'lan', 'pairs']],
  ['NW11', ['interfaces', 'topologies', 'destination']],
  ['NW14', ['localAS', 'familyTable', 'prefix', 'registry']],
]);
const hash = (input: unknown) => createHash('sha256').update(JSON.stringify(input)).digest('hex');
const record = (input: unknown): input is Record<string, unknown> =>
  typeof input === 'object' && input !== null && !Array.isArray(input);

/** The T056 digest is sensitive to property order. Read only the declared network inputs.
 * No actions submitted by a learner, case results or reference tables are policy inputs. */
export function projectWildernessInput(model: string, input: unknown) {
  assert(record(input), 'Missing profile ' + model);
  const { family, allowedActions } = input;
  if (model === 'NW21') assert.deepEqual(family, ['IPv4', 'IPv6']);
  else assert(typeof family === 'string' && family.length);
  assert(Array.isArray(allowedActions) && allowedActions.length && new Set(allowedActions).size === allowedActions.length
    && allowedActions.every(action => typeof action === 'string' && action.length));
  const keys = groups.get(model);
  const topology = keys ? Object.fromEntries(keys.map(key => {
    assert(Object.hasOwn(input, key) && input[key] != null, model + ' lacks ' + key);
    return [key, input[key]];
  })) : input['topology'];
  assert(model === 'NW19' ? topology === 'offline hexadecimal runestones' : record(topology) && Object.keys(topology).length,
    'Unrecognized topology for ' + model);
  return { family, topology, allowedActions };
}

type Input = ReturnType<typeof projectWildernessInput>;
export type Profile = { source: string; key: string; fixtureHash: string; profileVersion: number; modelIds: string[] };
export const objective = (n: number) => 'spec007:O' + String(n).padStart(2, '0');
export const room = (n: number) => 'spec007:W' + String(n).padStart(2, '0');
export const model = (n: number) => 'spec007:NW' + String(n).padStart(2, '0');
export const ticket = (n: number) => 'spec007:X' + n;

// Pin just the version-one network declarations. A changed topology cannot silently
// reissue the same profile ID with the former observation rules, even on --generate.
export function checkNetworkInputs(inputs: Record<string, Input>) {
  assert.equal(hash(inputs), '776264a352be326ee58dcc94561ff5674cd3d05daebe8165b710528129928b33',
    'Wilderness input changed. Review the observation rules and version the affected profile.');
}

export async function wildernessProfiles() {
  assert.equal(hash([...scenes.values()]), 'bb6fbced7d2296930e5bb81afaca47b30154afcf7a99109fd6e20bdf517f7447',
    'A G1 scene changed. Review the transcript rules and version the affected profile.');
  assert.equal(registry.episode, 'spec007');
  assert.equal(registry.edition, 1);
  assert.equal(registry.models.length, sites.length);
  assert.equal(registry.crossovers.tickets.length, 8);
  const profiles: Record<string, Profile> = {};
  const bySubject = new Map<string, string>();
  const inputs: Record<string, Input> = {};
  const decks = new Map<string, Record<string, unknown>>();
  async function bind(id: string, subject: string, key: string, source: string, modelIds: string[]) {
    const scene = scenes.get(id);
    const profileId = scene?.profileId ?? 'spec007:' + (id.startsWith('X') ? 'ticket' : id) + '-' + key + '-v1';
    assert(!Object.hasOwn(profiles, profileId) && !bySubject.has(subject));
    let fixtureHash: string;
    if (scene) {
      assert.equal(scene.modelId, modelIds[0]);
      assert.equal(scene.modelVersion, 1);
      assert.equal(scene.profileVersion, 1);
      assert.equal(scene.roomId, subject.replace(':O', ':W'));
      fixtureHash = hash(scene);
    } else {
      assert(/^T0(1[013-9]|2[0-467])$/.test(source), 'Unsupported profile source ' + source);
      if (!decks.has(source)) {
        const path = new URL('../tests/fixtures/spec007/' + source + '/cases.json', import.meta.url);
        const { task, schemaVersion, profiles: declared } = JSON.parse(await readFile(path, 'utf8'));
        assert(task === source && schemaVersion === 1 && record(declared));
        decks.set(source, declared);
      }
      const deck = decks.get(source)!;
      assert(Object.hasOwn(deck, key), source + ' lacks ' + key);
      inputs[id] = projectWildernessInput(id, deck[key]);
      fixtureHash = hash(inputs[id]);
    }
    bySubject.set(subject, profileId);
    profiles[profileId] = { source: scene ? 'G1' : source, key, fixtureHash, profileVersion: 1, modelIds };
  }
  for (const [i, entry] of registry.models.entries()) {
    const n = i + 1;
    assert.equal(entry.version, 1);
    assert.deepEqual(['spec007:' + entry.id, entry.room, entry.objective], [model(n), room(n), objective(n)]);
    const source = entry.id === registry.hearing.model ? registry.hearing.deck : entry.deck;
    await bind(entry.id, entry.objective, sites[i]!, source, [model(n)]);
  }
  for (const [i, entry] of registry.crossovers.tickets.entries()) {
    assert.equal('spec007:' + entry.id, ticket(i + 1));
    await bind(entry.id, ticket(i + 1), entry.id, registry.crossovers.deck, entry.models.map(name => 'spec007:' + name));
  }
  checkNetworkInputs(inputs);
  assert.equal(new Set(Object.values(profiles).map(p => p.fixtureHash)).size, 32);
  bySubject.set('spec007:lead-great-crossing', bySubject.get(objective(24))!);
  return { profiles, bySubject, inputs };
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import schema from '../specs/007-network-endless-wilderness/contracts/campaign.schema.json' with { type: 'json' };
import models from '../specs/007-network-endless-wilderness/contracts/models.json' with { type: 'json' };
import first from '../specs/001-physical-layer-underworld/contracts/save.schema.json' with { type: 'json' };
import earlier from '../src/services/campaign-policy.generated.json' with { type: 'json' };
import postern from '../content/spec002/rooms/C12.json' with { type: 'json' };
import production from '../content/spec007/production.json' with { type: 'json' };
import fieldHints from '../content/spec007/field-hints.json' with { type: 'json' };
import hints from '../content/spec007/hints.json' with { type: 'json' };
import { evaluateHall, prepareHall, type HallTrial } from '../src/app/wilderness/hall-trial.ts';
import { hintPage } from '../src/app/wilderness/hints.ts';
import { farms } from '../src/domain/network/fences.ts';
import { levels } from '../src/state/wilderness/hints.ts';
import { validateWildernessCatalog } from '../src/content/wilderness-catalog.ts';
import { objective, room, ticket, wildernessProfiles } from './wilderness-profiles.ts';
import { wildernessObservations } from './wilderness-observations.ts';

const generator = 'tools/generate-save-content-policy.ts';
const contracts = 'specs/007-network-endless-wilderness/contracts/';
const files = [
  generator, 'tools/wilderness-save-policy.ts', 'tools/wilderness-profiles.ts', 'tools/wilderness-observations.ts',
  contracts + 'campaign.schema.json', contracts + 'models.json', contracts + 'scenario.schema.json',
  'specs/001-physical-layer-underworld/contracts/save.schema.json', 'specs/002-data-link-iron-city/contracts/save-v2.schema.json',
  'content/spec007/catalog.json', 'content/spec007/production.json', 'content/spec007/hints.json', 'content/spec007/field-hints.json',
  'content/spec002/rooms/C11.json', 'content/spec002/rooms/C12.json', 'content/spec002/canopy-tree.json',
  'content/spec002/canopy-outages.json', 'content/spec002/topologies.json', 'src/services/campaign-policy.generated.json',
  'src/services/wilderness-policy.ts', 'src/app/wilderness/hints.ts', 'src/state/wilderness/hints.ts',
  'src/content/wilderness-catalog.ts', 'src/content/wilderness-scenario.ts',
  'src/state/canopy-reading.ts', 'src/state/hall-gateway.ts', 'src/state/hall-briefing.ts', 'src/state/navigation.ts',
  ...['postern-scene', 'postern-trial', 'valley-scene', 'hall-scene', 'hall-trial'].map(name => 'src/app/wilderness/' + name + '.ts'),
  ...['fences', 'ipv4', 'ipv6', 'ipv4-header', 'frame', 'adjacency', 'rib', 'fib', 'transcript', 'forwarding']
    .map(name => 'src/domain/network/' + name + '.ts'),
];

async function provenance() {
  const inputs = Object.fromEntries(await Promise.all([...files].sort().map(async path => {
    const bytes = await readFile(new URL('../' + path, import.meta.url));
    return [path, createHash('sha256').update(bytes).digest('hex')];
  })));
  assert.equal(inputs['src/services/campaign-policy.generated.json'],
    'cc79384427995e6cca93111080b6a070b69c2c173327fe5c5fd421e6f13f0c93', 'Prior campaign policy changed');
  return { generator, inputs };
}

interface CityMethods {
  readCanopy: typeof import('../src/state/canopy-reading.ts').readCanopy;
  deliverToGateway: typeof import('../src/state/hall-gateway.ts').deliverToGateway;
  initialCityRun: typeof import('../src/state/navigation.ts').initialCityRun;
}

// The four possible data receipts differ with the actual repair and tree. Never substitute
// the Hall's ARP result or the existence of O08 for the transmitted C12 frame.
function entryPolicy({ readCanopy, deliverToGateway, initialCityRun }: CityMethods) {
  const { id, objectiveId, profileId, caseId, observerId, letter, status } = postern;
  assert.equal(id, earlier.posternFiling.roomId);
  assert.equal(objectiveId, earlier.posternFiling.objectiveId);
  const services = Object.fromEntries(earlier.posternFiling.verdicts.map(option => {
    assert(option === 'IC-E1' || option === 'IC-E2');
    const charter = option === 'IC-E1' ? 'span-works' : 'courier-escort';
    const repairs = Object.fromEntries((['spare-jack', 'port-reassignment'] as const).map(repair => {
      const tree = option === 'IC-E1' ? 0 : 2;
      const receipt = deliverToGateway(readCanopy('span', tree, 1), repair, 0, letter);
      assert(receipt && receipt.remoteIp === letter.destinationIp);
      assert.deepEqual(deliverToGateway(readCanopy('span', tree, 4), repair, 9, letter), receipt);
      const { tick, ...readings } = receipt;
      return [repair, { tick, fields: { charter, ...readings, nextObserver: null, status } }];
    }));
    return [option, { charter, repairs }];
  }));
  const { runId: _dynamic, ...cityShell } = initialCityRun('00000000-0000-4000-8000-000000000000');
  return {
    direct: { earlierEpisodeId: 'spec001', roomId: 'spec001:R01', cityShell },
    service: { objectiveId, services, lead: { roomId: id, profileId, caseId, observerId,
      stepId: 'gateway-received', result: 'local-receipt', stale: false, staleReason: null },
    referenceFields: ['runId', 'dispatchId', 'verdictId', 'hallReceipt'] },
    archive: { shutdown: 'IC-E3', survivingLead: 'copy', absentLead: 'example' },
  };
}

const pairs = [[1, 2], [1, 3], [2, 3], [3, 4], [4, 5], [5, 6], [5, 7], [6, 8], [7, 8], [8, 9],
  [9, 10], [9, 11], [10, 12], [11, 12], [12, 13], [13, 14], [13, 15], [14, 16], [15, 16],
  [15, 17], [17, 18], [17, 19], [19, 20], [20, 21], [20, 22], [21, 22], [22, 23], [23, 24], [18, 24]] as const;

// Journal stages are instance names. The same writing serves four cottage families,
// six Hall sends and two different wordings of the Valley remainder question.
function assistanceStages() {
  function hallNames(trial: HallTrial, courier: boolean) {
    const view = evaluateHall(trial, { type: 'inspect' });
    const name = (phase: 'board' | 'send' | 'prepared', page: number) => {
      const result = phase === 'send' ? { ...view, sent: trial.runs.slice(0, page).map(row => row.packet) } : view;
      const hint = hintPage({ room: 'W05', trial, page, phase, result, courier });
      assert(hint);
      return hint.stage;
    };
    if (trial.configuration === 'unequal') return [name('send', 0)];
    return [...[0, 1, 2].map(page => name('board', page)), ...trial.runs.map((_, i) => name('send', i)),
      ...courier ? [name('prepared', 0)] : []];
  }
  const trial = prepareHall(), practice = prepareHall(1, 'unequal');
  assert(trial.outcome === 'prepared' && practice.outcome === 'prepared');
  const ordinary = hallNames(trial, false), courier = hallNames(trial, true);
  const byRoom = new Map([
    [room(1), Object.keys(hints.W01)],
    [room(2), ['fences', 'quilt', 'bridge', ...farms.map(farm => 'cottage-' + farm)]],
    [room(5), [...new Set([...ordinary, ...courier, ...hallNames(practice, false)])]],
  ]);
  const stageOrigins = Object.fromEntries([
    ...courier.filter(name => !ordinary.includes(name)).map(name => [name, ['IC-E2']]),
    ...ordinary.filter(name => !courier.includes(name)).map(name => [name, ['IC-E1', 'direct', 'dead-letter']]),
  ]);
  for (const [id, row] of Object.entries(fieldHints)) {
    if (typeof row === 'string') continue;
    const key = 'spec007:' + id;
    assert(!byRoom.has(key) && production.rooms.some(site => site.id === key), 'Unknown or duplicate help at ' + key);
    assert(!Object.hasOwn(stageOrigins, row.stage) && /^[a-z][a-z-]+$/.test(row.stage));
    assert(row.cases.length && row.title && levels.every(level => row[level].trim().length > 0));
    byRoom.set(key, [row.stage]);
  }
  assert.equal(byRoom.size, 24);
  return { byRoom, stageOrigins };
}

function geography() {
  const { byRoom, stageOrigins } = assistanceStages();
  assert.deepEqual(levels, schema.$defs.assistance.properties.level.enum);
  assert.equal(production.rooms.length, 24);
  const gates = [[5, 4], [9, 8], [19, 17], [24, 18], [24, 23]] as const;
  const rooms = Object.fromEntries(production.rooms.map(({ id, ruleId, objectiveId }, i) => {
    assert.deepEqual([id, ruleId, objectiveId], [room(i + 1), 'spec007:' + models.models[i]!.id, objective(i + 1)]);
    const neighbors = pairs.flatMap(([a, b]) => a === i + 1 ? [room(b)] : b === i + 1 ? [room(a)] : []);
    assert(neighbors.length && new Set(neighbors).size === neighbors.length);
    const requires = gates.flatMap(([threshold, n]) => i + 1 >= threshold ? [objective(n)] : []);
    const safeStates = ['stable-exploration'];
    if (id === room(9) || id === room(24)) safeStates.push('safe-preparation');
    if (id === room(24)) safeStates.push('safe-continue');
    const stages = byRoom.get(id) ?? [];
    return [id, { ruleId, objectiveId, safePositionId: id + '.entry', neighbors, requires, safeStates, stages }] as const;
  }));
  const discoveries = Object.fromEntries(production.discoveries.map(({ id, roomId, compendiumId }) => [id, { roomId, compendiumId }]));
  const quests = Object.fromEntries(production.sideQuests.map(({ id, roomId }) => [id, roomId]));
  assert.equal(Object.keys(discoveries).length, 36);
  assert.equal(Object.keys(quests).length, 16);
  for (const { id, roomId, compendiumId } of production.discoveries) {
    assert(id.startsWith('spec007:DISCOVERY-') && Object.hasOwn(rooms, roomId));
    assert(production.characters.some(character => character.compendiumId === compendiumId));
  }
  for (const [id, roomId] of Object.entries(quests)) {
    assert(/^spec007:SQ(0[1-9]|1[0-6])$/.test(id) && Object.hasOwn(rooms, roomId));
  }
  return { rooms, discoveries, quests, assistanceLevels: levels, stageOrigins };
}

function collectionPolicy(itemIds: string[]) {
  const compendium = Object.fromEntries(production.characters.map(({ id, compendiumId, roomIds }) =>
    [compendiumId, { characterId: id, roomIds }] as const));
  assert.equal(Object.keys(compendium).length, 92);
  assert.equal(new Set(production.characters.map(row => row.id)).size, 92);
  for (const { compendiumId, roomIds } of production.characters) {
    assert(compendiumId.startsWith('spec007:COMPENDIUM-') && roomIds.length);
    assert(roomIds.every(id => models.models.some(site => site.room === id)));
  }
  const recruits = Object.fromEntries(production.companions.map(({ characterId, availableAt }) => {
    const member = production.characters.find(row => row.id === characterId);
    assert(member && member.roomIds.includes(availableAt.replace(':O', ':W')));
    return [characterId, { availableAt, compendiumId: member.compendiumId, maxLevel: 1,
      abilityIds: [], progressFlags: [] }];
  }));
  assert.equal(Object.keys(recruits).length, 8);
  const invitation = 'spec007:item-quartermasters-invitation';
  const rewards = {
    'spec007:item-crown-of-redundancy': ticket(2), 'spec007:item-spectacles-of-broadcast-domains': ticket(3),
    'spec007:item-cloak-of-overlay-vision': ticket(4), 'spec007:item-flute-of-selective-delivery': ticket(5),
    'spec007:item-enchanted-measuring-tape': ticket(6), 'spec007:item-ancient-serial-compass': ticket(8),
    [invitation]: objective(24),
  };
  assert(itemIds.length === 33 && Object.keys(rewards).every(id => itemIds.includes(id)));
  return { itemIds, rewards, invitation, compendium, recruits,
    partyLimit: first.properties.world.properties.activeAllyIds.maxItems };
}

export async function buildWildernessPolicy(city: CityMethods) {
  const catalog = validateWildernessCatalog();
  assert(catalog.ok && production.episodeId === catalog.manifest.episodeId);
  const ids = (kind: string) => catalog.manifest.entries.filter(row => row.kind === kind).map(row => row.id);
  assert.equal(schema.properties.saveSchemaVersion.const, 3);
  assert.equal(schema.properties.contentVersion.const, '3.0.0');
  const { accord, verdict, segment, replay } = schema.$defs;
  assert.equal(accord.properties.warningVersion.const, verdict.properties.warningVersion.const);
  const objectives = models.models.map(row => row.objective).slice(0, -1);
  assert.equal(verdict.properties.proofIds.minItems, objectives.length);
  assert.equal(verdict.properties.proofIds.maxItems, objectives.length);
  const sources = await wildernessProfiles();
  const { steps, valley, verdicts } = wildernessObservations(sources);
  const options = Object.keys(verdicts);
  assert.deepEqual(ids('verdict'), options);
  assert.deepEqual(Object.keys(models.hearing.verdicts).map(id => 'spec007:' + id), options);
  assert.deepEqual(verdict.properties.option.enum, options);
  for (const branch of verdict.allOf) {
    const candidate = verdicts[branch.if.properties.option.const]!;
    assert.deepEqual(candidate.hearingOrder, branch.then.properties.hearing.required);
    const extra = branch.then.properties.ticketIds?.required ?? [];
    assert.deepEqual(candidate.ticketIds, [...verdict.properties.ticketIds.required, ...extra]);
  }
  const choices = {
    accordId: 'spec007:EW-B1', verdictId: 'spec007:EW-B2', warningVersion: accord.properties.warningVersion.const,
    accordProof: objective(9), objectives, verdictObjective: objective(24), lead: ids('lead')[0]!,
    prerequisites: segment.properties.proofs.dependentRequired,
    accords: {
      'Link-State': { assignment: { subjectId: objective(10), stepId: 'abr-summary' }, verdictIds: options },
      DUAL: { assignment: { subjectId: objective(11), stepId: 'stub-summary' }, verdictIds: options },
    },
    verdicts,
  };
  assert.deepEqual(accord.properties.option.enum, Object.keys(choices.accords));
  assert.deepEqual(ids('choice'), [choices.accordId, choices.verdictId]);
  for (const [accordName, { assignment }] of Object.entries(choices.accords)) {
    const rules = steps[assignment.subjectId]?.[assignment.stepId];
    assert(rules?.length && rules.every(rule => rule.accord === accordName));
  }
  const required = new Map<string, string[]>();
  for (const { id, loan, visits, requiredFor } of models.crossovers.tickets) {
    const subject = 'spec007:' + id;
    const rules = Object.values(steps[subject]!).flat();
    const earlierSites = new Set(visits.filter(site => !site.startsWith('spec007:')));
    assert.deepEqual(new Set(rules.filter(rule => rule.route === 'visit').map(rule => rule.sourceRoomId)), earlierSites);
    assert(rules.every(rule => loan.includes(rule.roomId)));
    for (const target of requiredFor) {
      if (target.startsWith('spec007:O')) required.set(target, [subject]);
      else assert(verdicts['spec007:' + target]?.ticketIds.includes(subject));
    }
  }
  assert.deepEqual(Object.fromEntries(required), choices.prerequisites);
  const retained = [...objectives.slice(0, 8), ...[1, 2, 3, 8].map(ticket)];
  const history = {
    return: { roomId: room(9), retained, warningVersion: schema.$defs.return.properties.warningVersion.const },
    replay: { roomId: room(1), retained: [], warningVersion: replay.properties.warningVersion.const,
      dispatch: replay.properties.dispatch.enum },
  };
  return {
    formatVersion: 1, saveSchemaVersion: schema.properties.saveSchemaVersion.const,
    contentVersion: schema.properties.contentVersion.const, episodeId: catalog.manifest.episodeId,
    provenance: await provenance(), entry: entryPolicy(city), ...geography(), collection: collectionPolicy(ids('item')),
    choices, history, profiles: sources.profiles, valley, steps,
  };
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import canopyOutages from '../../content/spec002/canopy-outages.json';
import canopyProfile from '../../content/spec002/canopy-tree.json';
import exchangeRoom from '../../content/spec002/rooms/C03.json';
import topologies from '../../content/spec002/topologies.json';
import type { scenarioTopology } from '../../src/content/schema-types.generated';
import { createAddressExchange } from '../../src/domain/address-exchange';
import { createCustomsTicket } from '../../src/domain/customs-ticket';
import { replayLinkTrace, type LinkTrace } from '../../src/domain/link-trace';
import { resolveQuayDelivery, type NeighborRow } from '../../src/domain/neighbor-resolution';
import { readCanopyOutage } from '../../src/domain/tree-events';
import { capture, entry, portId, tagScenario } from '../fixtures/spec002/tagbridge';
import { exchangeTrace } from '../fixtures/spec002/exchange';
import vlanTrunks from '../fixtures/spec002/vlan-trunks.json';
import crossRealm from '../fixtures/spec002/cross-realm.json';
import discoveryDeck from '../fixtures/spec002/discovery-guards.json';
import macLearning from '../fixtures/spec002/mac-learning.json';
import octets from '../fixtures/spec002/ethernet-octets.json';
import neighbors from '../fixtures/spec002/neighbor-resolution.json';
import { createExchangeNotebook } from '../../src/state/notebook';
import { SaveValidator } from '../../src/services/save-validator';
import campaignPolicy from '../../src/services/campaign-policy.generated.json';
import type { CityChoiceAuthority } from '../../src/services/campaign-choice-policy';
import minimum from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-minimum.json';
import maximum from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';

const id = (n: number) => '00000036-0000-4000-8000-' + String(n).padStart(12, '0');
const open = () => ({ 'IC-B1': null, 'IC-B2': null });
// Synthetic acknowledged records, independent of the snapshot under test.
function recognized() {
  const dispatch = (option: string, n: number) => ({
    option, operationId: id(n + 4), warningVersion: '1.0.0', attempt: 1, evidenceIds: [id(n + 1)],
  });
  const verdict = (option: string, n: number, repair: string | null, caveatIds: string[]) => ({
    ...dispatch(option, n), operationId: id(n + 5), evidenceIds: [id(n + 2)], repair, caveatIds,
  });
  return {
    adventureId: '00000142-0000-4000-8000-000000000001',
    archivedRuns: [{ runId: id(1), choices: {
      'IC-B1': dispatch('courier-escort', 100), 'IC-B2': verdict('IC-E2', 100, 'spare-jack', ['spec002:FACT-unavailable-span']),
    } }],
    activeRun: { runId: id(2), choices: {
      'IC-B1': dispatch('span-works', 200), 'IC-B2': verdict('IC-E1', 200, 'port-reassignment', []),
    } },
  };
}

interface Case { name: string; raw: string; authority: CityChoiceAuthority | null; code: string | null; path: string }
const cases: Case[] = [];
const active = '/episodes/spec002/activeRun';
const archive = '/episodes/spec002/archivedRuns';
function add(name: string, code: string | null, path: string, raw: string, authority: CityChoiceAuthority | null) {
  cases.push({ name, raw, authority, code, path });
}
function pairedChange<T>(name: string, control: T, authority: CityChoiceAuthority, path: string, change: (candidate: T) => void) {
  add(name + ' control', null, '', JSON.stringify(control), authority);
  const candidate = structuredClone(control);
  change(candidate);
  add(name, 'relationship', path, JSON.stringify(candidate), authority);
}
type City = typeof maximum.episodes.spec002;
type Edit = (city: City, records: ReturnType<typeof recognized>, campaign: typeof maximum) => void;
function example(name: string, code: string | null, path: string, edit: Edit) {
  const campaign = structuredClone(maximum), records = recognized();
  edit(campaign.episodes.spec002, records, campaign);
  add(name, code, path, JSON.stringify(campaign), records);
}
const unsigned = { adventureId: minimum.adventureId, activeRun: { runId: id(1), choices: open() }, archivedRuns: [] };
const minimal = JSON.stringify(minimum);
// Read the trailing octets independently of the bridge decoder and recompute the
// Ethernet CRC over the preceding octets with zlib, in wire byte order.
function wireChecksums(capture: Uint8Array | null) {
  if (!capture) return { suppliedFcsHex: null, computedFcsHex: null };
  const computed = Buffer.alloc(4);
  computed.writeUInt32LE(crc32(capture.subarray(0, -4)));
  return { suppliedFcsHex: Buffer.from(capture.subarray(-4)).toString('hex').match(/../g)!.join(' '),
    computedFcsHex: computed.toString('hex').toUpperCase() };
}
add('unsigned recognized adventure', null, '', minimal, unsigned);
for (const objective of ['spec002:O06', 'spec002:O07', 'spec002:O08']) {
  const campaign = structuredClone(minimum);
  Object.assign(campaign.episodes.spec002.activeRun, { completedObjectiveIds: [objective] });
  add('unsigned C01 claims ' + objective, 'relationship', active + '/completedObjectiveIds', JSON.stringify(campaign), unsigned);
}
add('missing authority', 'relationship', '/adventureId', minimal, null);
add('different owning adventure', 'relationship', '/adventureId', minimal, { ...unsigned, adventureId: id(999) });
add('duplicate escaped breakpoint', 'json', '', minimal.replace('"IC-B1":null', '"IC-B\\u0031":null,"IC-B1":null'), unsigned);
add('duplicate enclosing run', 'json', '', minimal.replace('"activeRun":', '"activeRun":{},"activeRun":'), unsigned);
add('duplicate option inside signature', 'json', '', JSON.stringify(maximum).replace('"option":"span-works"', '"option":"courier-escort","option":"span-works"'), recognized());
add('a signature-like string in personal notes', null, '', minimal.replace('"personalNotes":""', '"personalNotes":"{\\"IC-B1\\":null,\\n\\"IC-B1\\":null}"'), unsigned);
add('future content version', 'schema', '', minimal.replace('"2.0.0"', '"2.1.0"'), unsigned);
add('payload cannot supply authority', 'schema', '', JSON.stringify({ ...minimum, authority: unsigned }), unsigned);

function setEnding(city: City, records: ReturnType<typeof recognized>, charter: string, ending: string, archived = false) {
  const run = archived ? city.archivedRuns[0]! : city.activeRun;
  const acknowledged = archived ? records.archivedRuns[0]! : records.activeRun;
  const courier = charter === 'courier-escort', isolated = ending === 'IC-E3';
  for (const choices of [run.choices, acknowledged.choices]) {
    choices['IC-B1'].option = charter;
    Object.assign(choices['IC-B2'], {
      option: ending, repair: isolated ? null : 'port-reassignment',
      caveatIds: ending === 'IC-E2' ? ['spec002:FACT-unavailable-span'] : [],
    });
  }
  const restored = !courier && !isolated;
  if ('flags' in run) {
    run.flags['spec002:FLAG-span-restored'] = restored;
    if (courier) {
      run.completedQuestIds = ['spec002:QUEST-courier-receipt'];
      run.dialogueEffectIds = [];
    }
  }
  const hearing = run.journal.evidence.find(receipt => receipt.roomId === 'spec002:C11')!;
  hearing.fields.failover = restored;
  if (isolated) Object.assign(hearing, { stepId: 'isolate-segment', fields: { isolated: true }, result: 'deliberate-isolation' });
  return run;
}

for (const charter of ['span-works', 'courier-escort']) {
  for (const ending of ['IC-E1', 'IC-E2', 'IC-E3']) {
    const legal = ending === 'IC-E3' || (charter === 'span-works' ? ending === 'IC-E1' : ending === 'IC-E2');
    example(charter + ' with ' + ending, legal ? null : 'schema', '',
      (city, records) => setEnding(city, records, charter, ending));
  }
  for (const archived of [false, true]) {
    const label = (archived ? 'archived ' : 'active ') + charter;
    const path = (archived ? archive + '/0' : active) + '/choices/';
    if (archived) example(label + ' with IC-E3', null, '', (city, records) => setEnding(city, records, charter, 'IC-E3', true));
    for (const [breakpoint, field] of [['IC-B1', 'returnReceived'], ['IC-B2', 'isolated']] as const) {
      example(breakpoint + ' contradicts ' + label, 'relationship', path + breakpoint, (city, records) => {
        const run = setEnding(city, records, charter, 'IC-E3', archived);
        const citedId = run.choices[breakpoint].evidenceIds[0];
        const receipt = run.journal.evidence.find(observation => observation.id === citedId)!;
        Object.assign(receipt.fields, { [field]: false });
      });
    }
  }
}
for (const [breakpoint, field] of [['IC-B1', 'returnReceived'], ['IC-B2', 'isolated']] as const) {
  const path = active + '/choices/' + breakpoint;
  for (const [label, change] of [
    ['wrong result', { result: 'unconfirmed' }],
    ['missing measurement', { fields: { rootCost: 8 } }],
    ['wrong field type', { fields: { rootCost: 8, [field]: 'true' } }],
    ['wrong observer', { observerId: 'spec002:Birch' }],
  ] as const) {
    example(breakpoint + ' ' + label, 'relationship', path, (city, records) => {
      const run = setEnding(city, records, 'span-works', 'IC-E3');
      const citedId = run.choices[breakpoint].evidenceIds[0];
      Object.assign(run.journal.evidence.find(observation => observation.id === citedId)!, change);
    });
  }
  example(breakpoint + ' requires cited proof', 'relationship', path, (city, records) => {
    const run = setEnding(city, records, 'span-works', 'IC-E3');
    run.choices[breakpoint].evidenceIds = records.activeRun.choices[breakpoint].evidenceIds = [id(200)];
  });
  for (const cited of [true, false]) {
    example(breakpoint + (cited ? ' cites' : ' omits') + ' a second failed reading', cited ? 'relationship' : null,
      cited ? path : '', (city, records) => {
        setEnding(city, records, 'span-works', 'IC-E3');
        const run = city.activeRun;
        const refs = run.choices[breakpoint].evidenceIds;
        const failed = structuredClone(run.journal.evidence.find(observation => observation.id === refs[0])!);
        failed.id = id(210);
        Object.assign(failed.fields, { [field]: false });
        run.journal.evidence.push(failed);
        if (cited) run.choices[breakpoint].evidenceIds = records.activeRun.choices[breakpoint].evidenceIds = [...refs, failed.id];
      });
  }
}
example('Canopy cited cost before the loss', 'relationship', active + '/choices/IC-B1', city => {
  city.activeRun.journal.evidence.find(receipt => receipt.id === id(201))!.fields.rootCost = 4;
});

const canopy = topologies.find(topology => topology.id === canopyProfile.topologyId) as scenarioTopology;
const linkLoss = canopyOutages.find(outage => outage.change.kind === 'link' && outage.change.targetId === 'spec002:AC')!;
const returned = readCanopyOutage(canopy, canopyProfile, linkLoss, 4);
if (returned.kind !== 'tree-observation' || returned.currentService !== 'confirmed' || !returned.traffic?.reply?.receipt) {
  throw new Error('Expected a confirmed reply over the surviving Canopy path.');
}
const reply = returned.traffic.reply.receipt;
const rootCost = returned.tree!.bridges.find(bridge => bridge.bridgeId === linkLoss.requester.bridgeId)!.rootCost;
for (const archived of [false, true]) {
  const location = archived ? 'archived' : 'active';
  const path = (archived ? archive + '/0' : active) + '/choices/IC-B1';
  for (const tick of [0, 1, 2, 3, 4, 5]) {
    const valid = tick === returned.step;
    example(`Canopy dispatch ${location} reply tick ${tick}`, valid ? null : 'relationship', valid ? '' : path, city => {
      const run = archived ? city.archivedRuns[0]! : city.activeRun;
      const citedId = run.choices['IC-B1'].evidenceIds[0];
      run.journal.evidence.find(observation => observation.id === citedId)!.tick = tick;
    });
  }
  for (const caseId of [reply.caseId, 'spec002:loss-A2-C1']) {
    for (const revision of [1, reply.configurationRevision, 99]) {
      const valid = caseId === reply.caseId && revision === reply.configurationRevision;
      example(`Canopy dispatch ${location} ${caseId} revision ${revision}`, valid ? null : 'relationship', valid ? '' : path, city => {
        const run = archived ? city.archivedRuns[0]! : city.activeRun;
        const citedId = run.choices['IC-B1'].evidenceIds[0];
        const cited = run.journal.evidence.find(observation => observation.id === citedId)!;
        Object.assign(cited, { caseId, configurationRevision: revision, attempt: reply.attempt,
          fields: { rootCost, returnReceived: returned.currentService === 'confirmed' } });
      });
    }
  }
}
add('integer measurements in decimal form', null, '', JSON.stringify(maximum)
  .replaceAll('"rootCost":8', '"rootCost":8.0').replaceAll('"vlan20Copies":0', '"vlan20Copies":0.0'), recognized());
for (const field of ['flags', 'completedQuestIds', 'dialogueEffectIds'] as const) {
  example('Courier rejects span ' + field, 'relationship', active + '/' + field, (city, records) => {
    setEnding(city, records, 'courier-escort', 'IC-E2');
    // Restore only this field from the completed Span Works run.
    Object.assign(city.activeRun, { [field]: maximum.episodes.spec002.activeRun[field] });
  });
}
const beforeVerdict: Edit = (city, records, campaign) => {
  for (const run of [city.activeRun, ...city.archivedRuns, records.activeRun, ...records.archivedRuns]) {
    Object.assign(run.choices, { 'IC-B2': null });
  }
  for (const run of [city.activeRun, ...city.archivedRuns]) {
    run.journal.mapRoomIds = run.journal.mapRoomIds.filter(room => room !== 'spec002:C12');
    run.journal.evidence.splice(2); // Keep the C03 observation and C09 dispatch that precede the Hall test.
  }
  const run = city.activeRun;
  run.safeState = 'stable-exploration';
  run.roomId = 'spec002:C11';
  run.safePositionId = 'spec002:C11.entry';
  run.completedObjectiveIds = run.completedObjectiveIds.filter(id => id !== 'spec002:O07' && id !== 'spec002:O08');
  run.flags['spec002:FLAG-span-restored'] = false;
  campaign.outcomeHistory.splice(2);
};
const docketItem = { itemId: 'spec002:ITEM-hearing-docket', quantity: 1 };
const portMirror = { itemId: 'spec002:ITEM-port-mirror', quantity: 1 };
example('dispatch-only active and retired runs', null, '', beforeVerdict);
{
  const hearing = structuredClone(maximum), records = recognized();
  beforeVerdict(hearing.episodes.spec002, records, hearing);
  hearing.episodes.spec002.activeRun.safeState = 'safe-preparation';
  pairedChange('Hall Continue with an open Span Works hearing', hearing, records, active + '/safeState', candidate => {
    candidate.episodes.spec002.activeRun.safeState = 'safe-continue';
  });
}
for (const [charter, serviceEnding, jobRoom] of [
  ['span-works', 'IC-E1', 'spec002:C07'], ['courier-escort', 'IC-E2', 'spec002:C04'],
] as const) {
  for (const archived of [false, true]) {
    for (const ending of [null, serviceEnding, 'IC-E3']) {
      const campaign = structuredClone(maximum);
      const records = recognized();
      const city = campaign.episodes.spec002;
      setEnding(city, records, charter, ending ?? serviceEnding, archived);
      if (!ending) {
        beforeVerdict(city, records, campaign);
        // The crew finished its job and returned to the Canopy before assembling O06.
        city.activeRun.completedObjectiveIds = city.activeRun.completedObjectiveIds.filter(id => id !== 'spec002:O06');
        city.activeRun.issuedInventory = [];
        city.activeRun.roomId = 'spec002:C09';
        city.activeRun.safePositionId = 'spec002:C09.entry';
      }
      const name = `required visits for ${archived ? 'archived' : 'active'} ${charter} ${ending ?? 'dispatch only'}`;
      add(name, null, '', JSON.stringify(campaign), records);
      const path = (archived ? archive + '/0' : active) + '/journal/mapRoomIds';
      const requiredRooms = new Set(['spec002:C07', 'spec002:C09']); // O05 precedes either dispatch.
      if (ending) {
        // O06 needs both districts even on the charter whose job took place elsewhere.
        for (const room of ['spec002:C01', 'spec002:C02', 'spec002:C03', 'spec002:C04', 'spec002:C05', 'spec002:C06', 'spec002:C11']) {
          requiredRooms.add(room);
        }
      }
      if (!archived || ending) requiredRooms.add(jobRoom);
      for (const room of requiredRooms) {
        const candidate = structuredClone(campaign);
        const runs = candidate.episodes.spec002;
        const run = archived ? runs.archivedRuns[0]! : runs.activeRun;
        run.journal.mapRoomIds = run.journal.mapRoomIds.filter(id => id !== room);
        add(`${name} missing ${room}`, 'relationship', path, JSON.stringify(candidate), records);
      }
      if (archived) {
        const omitted = ending ? ['spec002:C08', 'spec002:C10', 'spec002:C12']
          : ['spec002:C04', 'spec002:C08', 'spec002:C10', 'spec002:C11', 'spec002:C12'];
        const journal = city.archivedRuns[0]!.journal;
        journal.mapRoomIds = journal.mapRoomIds.filter(room => !omitted.includes(room));
        add(name + ' retired before further exploration', null, '', JSON.stringify(campaign, null, 2), records);
        if (!ending) {
          const visits = journal.mapRoomIds;
          for (const missing of ['C01', 'C02', 'C03', 'C06']) {
            journal.mapRoomIds = visits.filter(id => id !== 'spec002:' + missing);
            add(`discovery map for retired ${charter} without ${missing}`, 'relationship', path, JSON.stringify(campaign), records);
          }
          journal.mapRoomIds = [...visits, 'spec002:C12'];
          add(`discovery map for retired ${charter} with an unreachable Postern`, 'relationship', path, JSON.stringify(campaign), records);
        }
      }
    }
  }
}
for (const charter of ['span-works', 'courier-escort']) {
  for (const [breakpoint, prerequisite] of [['IC-B1', 'spec002:O05'], ['IC-B2', 'spec002:O06']] as const) {
    const campaign = structuredClone(maximum);
    const city = campaign.episodes.spec002;
    const run = city.activeRun;
    const records = recognized();
    setEnding(city, records, charter, charter === 'span-works' ? 'IC-E1' : 'IC-E2');
    if (breakpoint === 'IC-B1') {
      beforeVerdict(city, records, campaign);
      run.roomId = 'spec002:C09';
      run.safePositionId = 'spec002:C09.entry';
      run.completedQuestIds = [];
      run.issuedInventory = [];
      run.completedObjectiveIds = run.completedObjectiveIds.filter(id => id !== 'spec002:O06');
      pairedChange('docket item immediately after ' + charter, campaign, records, active + '/issuedInventory', candidate => {
        candidate.episodes.spec002.activeRun.issuedInventory.push(docketItem);
      });
      if (charter === 'span-works') {
        pairedChange('restored span before the C07 work order', campaign, records, active + '/flags', candidate => {
          candidate.episodes.spec002.activeRun.flags['spec002:FLAG-span-restored'] = true;
        });
      }
      const job = charter === 'span-works' ? 'spec002:QUEST-span-work-order' : 'spec002:QUEST-courier-receipt';
      const otherJob = charter === 'span-works' ? 'spec002:QUEST-courier-receipt' : 'spec002:QUEST-span-work-order';
      const jobComplete = structuredClone(campaign);
      jobComplete.episodes.spec002.activeRun.completedQuestIds.push(job);
      pairedChange('docket job before assembly also claims the other job on ' + charter, jobComplete, records,
        active + '/completedQuestIds', candidate => { candidate.episodes.spec002.activeRun.completedQuestIds.push(otherJob); });
    } else {
      run.roomId = 'spec002:C11';
      run.safePositionId = 'spec002:C11.entry';
      run.completedObjectiveIds = run.completedObjectiveIds.filter(id => id !== 'spec002:O08');
    }
    const name = `${breakpoint} ${charter}`;
    add(`${name} has ${prerequisite}`, null, '', JSON.stringify(campaign), records);
    run.completedObjectiveIds = run.completedObjectiveIds.filter(id => id !== prerequisite);
    add(`${name} lacks ${prerequisite}`, 'relationship', active + '/completedObjectiveIds', JSON.stringify(campaign), records);
  }
}
for (const objective of ['spec002:O07', 'spec002:O08']) {
  example('dispatch alone claims ' + objective, 'relationship', active + '/completedObjectiveIds', (city, records, campaign) => {
    beforeVerdict(city, records, campaign);
    city.activeRun.completedObjectiveIds.push(objective);
  });
}

const docketPrerequisites = ['spec002:O01', 'spec002:O02', 'spec002:O03', 'spec002:O04', 'spec002:O05'];
for (const charter of ['span-works', 'courier-escort']) {
  const serviceEnding = charter === 'span-works' ? 'IC-E1' : 'IC-E2';
  for (const [stage, ending] of [
    ['docket', null], ['verdict', serviceEnding], ['verdict', 'IC-E3'],
    ['epilogue', serviceEnding], ['epilogue', 'IC-E3'],
  ] as const) {
    const campaign = structuredClone(maximum);
    const city = campaign.episodes.spec002;
    const run = city.activeRun;
    const records = recognized();
    setEnding(city, records, charter, ending ?? serviceEnding);
    if (stage === 'docket') {
      beforeVerdict(city, records, campaign);
      for (const [label, inventory] of [
        ['missing', []], ['duplicate entries', [docketItem, docketItem]],
        ['quantity two', [{ ...docketItem, quantity: 2 }]],
      ] as const) {
        pairedChange(`assembled docket ${label} on ${charter}`, campaign, records, active + '/issuedInventory', candidate => {
          candidate.episodes.spec002.activeRun.issuedInventory = [...inventory];
        });
      }
    }
    if (stage === 'verdict') {
      run.roomId = 'spec002:C11';
      run.safePositionId = 'spec002:C11.entry';
      run.completedObjectiveIds = run.completedObjectiveIds.filter(id => id !== 'spec002:O08');
      const filed = structuredClone(campaign);
      filed.episodes.spec002.activeRun.issuedInventory = [];
      add(`filed docket after signing ${ending} on ${charter}`, null, '', JSON.stringify(filed), records);
    }

    const name = `docket progression ${charter} ${ending ?? 'open'} at ${stage}`;
    if (stage === 'epilogue') {
      const backAtCustoms = structuredClone(campaign);
      const returned = backAtCustoms.episodes.spec002.activeRun;
      returned.roomId = 'spec002:C01';
      returned.safePositionId = 'spec002:C01.entry';
      returned.safeState = 'stable-exploration';
      const label = `epilogue visits for ${charter} ${ending} at C01`;
      add(label, null, '', JSON.stringify(backAtCustoms), records);
      returned.journal.mapRoomIds = returned.journal.mapRoomIds.filter(room => room !== 'spec002:C12');
      const isolated = ending === 'IC-E3';
      add(label + ' without C12', isolated ? null : 'relationship', isolated ? '' : active + '/journal/mapRoomIds',
        JSON.stringify(backAtCustoms), records);
      returned.completedObjectiveIds = returned.completedObjectiveIds.filter(id => id !== 'spec002:O08');
      add(label + ' before O08 without C12', null, '', JSON.stringify(backAtCustoms), records);
    }
    pairedChange(`docket job missing for ${charter} ${ending ?? 'open'} at ${stage}`, campaign, records,
      active + '/completedQuestIds', candidate => { candidate.episodes.spec002.activeRun.completedQuestIds = []; });
    const complete = run.completedObjectiveIds;
    add(name + ' with O03 then O04', null, '', JSON.stringify(campaign), records);
    const reverseDistricts = [...complete];
    const quay = complete.indexOf('spec002:O03'), tagbridge = complete.indexOf('spec002:O04');
    reverseDistricts[quay] = 'spec002:O04';
    reverseDistricts[tagbridge] = 'spec002:O03';
    run.completedObjectiveIds = reverseDistricts;
    add(name + ' with O04 then O03', null, '', JSON.stringify(campaign), records);

    const required = ending ? [...docketPrerequisites, 'spec002:O07'] : docketPrerequisites;
    for (const missing of required) {
      run.completedObjectiveIds = complete.filter(id => id !== missing);
      add(name + ' missing ' + missing, 'relationship', active + '/completedObjectiveIds', JSON.stringify(campaign), records);
    }
  }
}
{
  const campaign = structuredClone(maximum);
  const records = recognized();
  beforeVerdict(campaign.episodes.spec002, records, campaign);
  const run = campaign.episodes.spec002.activeRun;
  run.flags['spec002:FLAG-span-restored'] = true;
  run.issuedInventory.unshift({ itemId: 'spec002:ITEM-port-mirror', quantity: 2 });
  const raw = JSON.stringify(campaign).replace('"itemId":"spec002:ITEM-hearing-docket","quantity":1',
    '"itemId":"spec002:ITEM-hearing-docket","quantity":1.0');
  add('open Hall with a completed work order, restored span and other equipment', null, '', raw, records);
  pairedChange('restored span requires a boolean flag', campaign, records, active + '/flags', candidate => {
    Object.assign(candidate.episodes.spec002.activeRun.flags, { 'spec002:FLAG-span-restored': 'true' });
  });
}
for (const [visitedHall, assembledDocket] of [[false, true], [false, false], [true, false], [true, true]]) {
  const campaign = structuredClone(maximum);
  const records = recognized();
  beforeVerdict(campaign.episodes.spec002, records, campaign);
  const run = campaign.episodes.spec002.activeRun;
  run.roomId = 'spec002:C07';
  run.safePositionId = 'spec002:C07.entry';
  if (!visitedHall) run.journal.mapRoomIds = run.journal.mapRoomIds.filter(room => room !== 'spec002:C11');
  if (!assembledDocket) {
    run.completedObjectiveIds = run.completedObjectiveIds.filter(id => id !== 'spec002:O06');
    run.issuedInventory = [];
  }
  if (visitedHall && assembledDocket) {
    run.flags['spec002:FLAG-span-restored'] = true;
    add('Span Works installation at the Hall followed by a return to C07', null, '', JSON.stringify(campaign), records);
  } else {
    const name = `Span Works installation ${visitedHall ? 'after' : 'before'} visiting the Hall ${assembledDocket ? 'with' : 'without'} the docket`;
    pairedChange(name, campaign, records, active + '/flags', candidate => {
      candidate.episodes.spec002.activeRun.flags['spec002:FLAG-span-restored'] = true;
    });
  }
}
example('active IC-E1 claims an unrestored span', 'relationship', active + '/flags', city => {
  city.activeRun.flags['spec002:FLAG-span-restored'] = false;
});
example('active IC-E1 cites failed failover', 'relationship', active + '/choices/IC-B2', city => {
  city.activeRun.journal.evidence.find(receipt => receipt.id === id(202))!.fields.failover = false;
});
example('archived IC-E2 cites verified failover', 'relationship', archive + '/0/choices/IC-B2', city => {
  city.archivedRuns[0]!.journal.evidence.find(receipt => receipt.id === id(102))!.fields.failover = true;
});
example('active IC-E1 requires an explicit restored span', 'relationship', active + '/flags', city => {
  Object.assign(city.activeRun, { flags: {} });
});
example('an uncited Hall return cannot prove service', 'relationship', active + '/choices/IC-B2', (city, records) => {
  city.activeRun.choices['IC-B2'].evidenceIds = records.activeRun.choices['IC-B2'].evidenceIds = [id(201)];
});
for (const [name, change] of [
  ['missing gateway reply', { gatewayReply: false }], ['delivery to the comparison VLAN', { vlan20Copies: 1 }],
  ['string failover', { failover: 'true' }], ['string copy count', { vlan20Copies: '0' }],
] as const) {
  example('Hall return rejects ' + name, 'relationship', active + '/choices/IC-B2', city => {
    Object.assign(city.activeRun.journal.evidence.find(receipt => receipt.id === id(202))!.fields, change);
  });
}
for (const cited of [false, true]) {
  example((cited ? 'cited' : 'uncited') + ' failed Hall return alongside signed proof',
    cited ? 'relationship' : null, cited ? active + '/choices/IC-B2' : '', (city, records) => {
      const run = city.activeRun;
      const other = structuredClone(run.journal.evidence.find(receipt => receipt.id === id(202))!);
      other.id = id(210);
      other.fields.failover = false;
      run.journal.evidence.unshift(other);
      const refs = [id(201), id(202)];
      if (cited) refs.push(other.id);
      run.choices['IC-B2'].evidenceIds = records.activeRun.choices['IC-B2'].evidenceIds = refs;
    });
}
example('retired Hall service proof may age after signing', null, '', city => {
  Object.assign(city.archivedRuns[0]!.journal.evidence.find(receipt => receipt.id === id(102))!, { stale: true, staleReason: 'Retired run.' });
});
example('reordered JSON members preserve a verdict', null, '', city => {
  const choices = city.activeRun.choices;
  Object.assign(choices, { 'IC-B2': Object.fromEntries(Object.entries(choices['IC-B2']).reverse()) });
});
example('archived proof can age after its signed decision', null, '', city => {
  Object.assign(city.archivedRuns[0]!.journal.evidence[1]!, { stale: true, staleReason: 'Retired run.' });
});
example('UUID case preserves the acknowledged operation', null, '', (city, records, campaign) => {
  const upper = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  records.activeRun.choices['IC-B2'].operationId = upper;
  city.activeRun.choices['IC-B2'].operationId = upper.toUpperCase();
  campaign.outcomeHistory.at(-1)!.operationId = upper;
});
for (const [field, changed] of Object.entries({
  option: 'IC-E3', warningVersion: '2', attempt: 2, operationId: id(600),
  evidenceIds: [id(201)], repair: 'spare-jack', caveatIds: ['spec002:FACT-unavailable-span'],
})) {
  example('changed signed verdict ' + field, 'relationship', active + '/choices/IC-B2', city => {
    Object.assign(city.activeRun.choices['IC-B2'], { [field]: changed });
  });
}
example('changed charter and compatible verdict together', 'relationship', active + '/choices/IC-B1', city => {
  city.activeRun.choices['IC-B1'].option = 'courier-escort';
  city.activeRun.choices['IC-B2'].option = 'IC-E2';
});
example('numerically similar warning strings differ', 'relationship', active + '/choices/IC-B1', (city, records) => {
  records.activeRun.choices['IC-B1'].warningVersion = '1';
  city.activeRun.choices['IC-B1'].warningVersion = '01';
});
example('discarded signature on a pre-verdict snapshot', 'relationship', active + '/choices/IC-B2', (city, _records, campaign) => {
  Object.assign(city.activeRun.choices, { 'IC-B2': null });
  campaign.outcomeHistory.pop();
});
example('unacknowledged signature added', 'relationship', active + '/choices/IC-B1', (_city, records) => {
  Object.assign(records.activeRun, { choices: open() });
});
example('changed retired charter warning', 'relationship', archive + '/0/choices/IC-B1', city => {
  city.archivedRuns[0]!.choices['IC-B1'].warningVersion = 'amended';
});
example('forged active UUID', 'relationship', active + '/runId', city => { city.activeRun.runId = id(777); });
example('retired UUID presented as active', 'relationship', active + '/runId', city => { city.activeRun.runId = id(1); });
example('unrecognized retired run', 'relationship', archive + '/0/runId', city => { city.archivedRuns[0]!.runId = id(700); });
example('dropped retired run', 'relationship', archive, city => { city.archivedRuns.pop(); });
example('repeated run identity in ledger', 'relationship', active + '/runId', (city, records) => {
  city.activeRun.runId = records.activeRun.runId = id(1);
});
example('reused operation across breakpoints', 'relationship', active + '/choices/IC-B2', (city, records) => {
  city.activeRun.choices['IC-B2'].operationId = records.activeRun.choices['IC-B2'].operationId = id(204);
});
example('reused operation across runs', 'relationship', active + '/choices/IC-B1', (city, records) => {
  city.activeRun.choices['IC-B1'].operationId = records.activeRun.choices['IC-B1'].operationId = id(104);
});
example('cross-run evidence reference', 'relationship', active + '/choices/IC-B2', (city, records) => {
  city.activeRun.choices['IC-B2'].evidenceIds = records.activeRun.choices['IC-B2'].evidenceIds = [id(102)];
});
example('removed signing evidence', 'relationship', active + '/choices/IC-B2', city => { city.activeRun.journal.evidence.pop(); });
example('signature evidence from different attempt', 'relationship', active + '/choices/IC-B2', city => {
  city.activeRun.attempt = 2;
  city.activeRun.journal.evidence[2]!.attempt = 2;
});
example('duplicate evidence UUID across journals', 'relationship', active + '/journal/evidence', city => {
  city.activeRun.journal.evidence[1]!.id = id(101);
});
example('duplicate hypothesis UUID across journals', 'relationship', active + '/journal/hypotheses', city => {
  city.activeRun.journal.hypotheses[0]!.id = id(103);
});
example('hypothesis borrows archived evidence', 'relationship', active + '/journal/hypotheses', city => {
  city.activeRun.journal.hypotheses[0]!.assessment.evidenceId = id(100);
});
// Both bridge receives occur at the same virtual tick. Keep the original trace
// available to select either step before compacting it to a single observation.
function playTagbridge(caseId: string, config = 'both-allow', ingress = 'west-desk', wire = 'plain') {
  const trace = replayLinkTrace(tagScenario(config, caseId), [
    { kind: 'receive', stepId: 'first', tick: 1, ingressPortId: portId(ingress), capture: capture(wire), captureFcs: 'included' },
    { kind: 'receive-copy', stepId: 'next', tick: 1, fromStepId: 'first', egressPortId: portId('west-span') },
  ]);
  if (trace.kind === 'authoring-error') throw new Error(trace.reason);
  return trace;
}
const tagbridgeTrace = playTagbridge('spec002:allowed-20');
const eastDropTrace = playTagbridge('spec002:omitted-at-receiver', 'east-omits20');
const voiceTrace = playTagbridge('spec002:phone-voice', 'phone', 'west-office', 'voice20');
const spareJackTrace = playTagbridge('spec002:spare-access-20', 'spare-jack', 'west-office');
const indexedTrace = playTagbridge('spec002:two-bridge-retest');
const ticket = createCustomsTicket();
ticket.loadStrip();
ticket.configure('repaired');
ticket.send('intact');
ticket.send('damaged');
const customsTrace = ticket.send('intact');
if (customsTrace?.kind !== 'link-trace') throw new Error('Expected three Foundry receipts');

function playQuay(cardId: string, caseId = 'spec002:' + cardId, initialCache?: readonly NeighborRow[], requestTargetHardware?: string, destinationIp?: string) {
  const card = neighbors.cases.find(c => c.id === cardId);
  if (!card || (card.delivery !== 'peer4' && card.delivery !== 'remote4')) throw new Error('Expected an IPv4 Quay case');
  const route = neighbors.deliveries[card.delivery];
  const result = resolveQuayDelivery({ caseId, attempt: neighbors.snapshot.attempt, configurationRevision: neighbors.snapshot.revision,
    decision: card.delivery === 'peer4' ? 'on-link' : 'via-gateway', nextHop: route.nextHop, destinationIp: destinationIp ?? route.destinationIp,
    targetAddressAssigned: card.targetAddressAssigned,
    ...(requestTargetHardware === undefined ? {} : { requestTargetHardware }),
    initialCache: initialCache ?? card.initialCache.map(key => neighbors.cacheRows[key as keyof typeof neighbors.cacheRows] as NeighborRow) });
  if (result.kind === 'authoring-error') throw new Error(result.reason);
  return { ...result, steps: result.trace.map(observation => observation.bridge) };
}
const coldQuay = playQuay('peer-miss', 'spec002:peer-delivery');
const warmQuay = playQuay('peer-miss', coldQuay.caseId, coldQuay.cacheAfter);
{
  const campaign = structuredClone(maximum), records = recognized();
  beforeVerdict(campaign.episodes.spec002, records, campaign);
  const run = campaign.episodes.spec002.archivedRuns[0]!;
  const { roomId, profileId, caseId, attempt, configurationRevision } = coldQuay;
  const { observerId, stepId, tick, ingressPortId, reason } = coldQuay.steps[1]!;
  const receipt = { id: id(110), roomId, profileId, caseId, attempt, configurationRevision, observerId,
    stepId, tick, fields: { ingressPortId }, result: reason, stale: false, staleReason: null };
  Object.assign(run.journal, { evidence: [...run.journal.evidence, receipt] });
  run.choices['IC-B1'].evidenceIds.push(receipt.id);
  records.archivedRuns[0]!.choices['IC-B1'].evidenceIds.push(id(110));
  pairedChange('retired dispatch cites a Quay reply with C04 missing from its map', campaign, records,
    archive + '/0/journal/mapRoomIds', candidate => {
      const journal = candidate.episodes.spec002.archivedRuns[0]!.journal;
      journal.mapRoomIds = journal.mapRoomIds.filter(room => room !== 'spec002:C04');
    });
}
example('Underworld field ticket retained in active and retired city journals', null, '', (city, _records, campaign) => {
  const ticket = crossRealm.X2, reading = ticket.snapshots[0]!;
  const roomId = ticket.physicalStation.room;
  campaign.notebook.mapRoomIds.push(roomId);
  for (const [index, run] of [city.activeRun, city.archivedRuns[0]!].entries()) {
    const observation = { id: id(310 + index), roomId, observerId: 'spec001:prism-meter', profileId: ticket.profile,
      caseId: ticket.id, attempt: 1, configurationRevision: reading.revision, stepId: reading.id, tick: reading.tick,
      fields: { carrier: reading.m2Carrier }, result: reading.physical, stale: false, staleReason: null };
    Object.assign(run.journal, { evidence: [...run.journal.evidence, observation] });
  }
});
type ReceiptTrace = Pick<LinkTrace, 'roomId' | 'profileId' | 'caseId' | 'attempt' | 'configurationRevision'> & {
  steps: readonly Pick<LinkTrace['steps'][number], 'stepId' | 'tick' | 'observerId' | 'ingressPortId' | 'reason'>[];
};

function macCase(id: string): ReceiptTrace {
  const card = macLearning.cases.find(c => c.id === id)!;
  const { attempt, configurationRevision, bridge } = macLearning.profile;
  return { roomId: 'spec002:C03', profileId: macLearning.profileId, caseId: 'spec002:' + id, attempt, configurationRevision,
    steps: card.steps.map(step => ({ stepId: step.id, tick: step.tick, observerId: bridge,
      ingressPortId: step.action.port ? portId(step.action.port) : null, reason: step.expected.events.join(', ') })) };
}
const opening = macCase('opening');
const ageing = macCase('ageing');
const ipv6 = neighbors.cases.find(c => c.id === 'ipv6-miss')!;
const ipv6Trace: ReceiptTrace = {
  roomId: 'spec002:C04', profileId: neighbors.profileId, caseId: 'spec002:' + ipv6.id,
  attempt: neighbors.snapshot.attempt, configurationRevision: neighbors.snapshot.revision,
  steps: ipv6.trace.map((step, i) => ({ stepId: step.wire, tick: i + 1, observerId: portId(neighbors.snapshot.bridge),
    ingressPortId: portId(step.ingress), reason: step.forwarding })),
};

for (const location of ['active', 'archived'] as const) {
  const journalPath = (location === 'active' ? active : archive + '/0') + '/journal';
  const path = journalPath + '/hypotheses';
  const { discovery } = discoveryDeck;
  const evidencePath = journalPath + '/evidence';
  type Receipt = { attempt: number; [key: string]: unknown };
  function fileReceipt(label: string, receipt: Receipt, valid: boolean, cited: boolean) {
    fileReceipts(label, [receipt], valid, cited);
  }
  function fileReceipts(label: string, receipts: Receipt[], valid: boolean, cited: boolean) {
    const campaign = structuredClone(maximum), records = recognized();
    const city = campaign.episodes.spec002;
    const lastAttempt = Math.max(...receipts.map(receipt => receipt.attempt));
    if (lastAttempt > 1) {
      beforeVerdict(city, records, campaign);
      if (location === 'active') city.activeRun.attempt = lastAttempt;
    }
    const run = location === 'active' ? city.activeRun : city.archivedRuns[0]!;
    const authority = location === 'active' ? records.activeRun : records.archivedRuns[0]!;
    const observations = receipts.map((receipt, i) => ({ stale: false, staleReason: null, ...receipt, id: id(332 + i) }));
    Object.assign(run.journal, { evidence: [...run.journal.evidence, ...observations] });
    if (cited) {
      const refs = observations.filter(o => o.attempt === authority.choices['IC-B1'].attempt).map(o => o.id);
      run.choices['IC-B1'].evidenceIds.push(...refs);
      authority.choices['IC-B1'].evidenceIds.push(...refs);
    }
    add(location + ' ' + label + (cited ? ' cited by IC-B1' : ' uncited'), valid ? null : 'relationship',
      valid ? '' : evidencePath, JSON.stringify(campaign, null, 2), records);
  }
  for (const card of vlanTrunks.cases) {
    const revision = entry(vlanTrunks.configurations, card.config).revision;
    const replay = replayLinkTrace(tagScenario(card.config, portId(card.id)), card.hops.map(hop => ({
      kind: 'receive', stepId: hop.rx, tick: 2, ingressPortId: portId(hop.rx), capture: capture(hop.wire), captureFcs: 'included',
    })));
    if (replay.kind === 'authoring-error') throw new Error(replay.reason);
    for (const [i, hop] of card.hops.entries()) {
      const receipt = { roomId: 'spec002:C06', profileId: vlanTrunks.profileId, caseId: portId(card.id),
        configurationRevision: revision, attempt: 1, tick: 1, stepId: hop.rx,
        observerId: portId(hop.rx.split('-')[0] + '-bridge'), result: 'drop' in hop ? hop.drop : 'flood-unknown-unicast' };
      const fields = { ingressPortId: portId(hop.rx), observedEgress: Object.keys(hop.tx) };
      const wireFcs = entry(vlanTrunks.wires, hop.wire).fcsHex;
      const otherFcs = (hop.wire === 'plain' ? vlanTrunks.wires.tag20 : vlanTrunks.wires.plain).fcsHex;
      const checksums = { suppliedFcsHex: wireFcs, computedFcsHex: wireFcs.toUpperCase().replaceAll(' ', '') };
      const wireLabel = 'Tagbridge wire FCS ' + card.id + '/' + hop.rx;
      fileReceipt(wireLabel, { ...receipt, fields: { ...fields, ...checksums } }, true, true);
      for (const key of ['suppliedFcsHex', 'computedFcsHex'] as const) {
        fileReceipt(wireLabel + ' wrong ' + key, { ...receipt, fields: { ...fields, ...checksums, [key]: otherFcs } }, false, true);
        if (card.id === 'allowed-20' && hop.rx === 'east-span') {
          const single = 'Tagbridge single checksum ' + key;
          fileReceipt(single, { ...receipt, fields: { ...fields, [key]: checksums[key] } }, true, true);
          fileReceipt(single + ' from west-desk', { ...receipt, fields: { ...fields, [key]: otherFcs } }, false, true);
          fileReceipt(single + ' null', { ...receipt, fields: { ...fields, [key]: null } }, false, true);
        }
      }
      const label = 'Tagbridge admission ' + card.id + '/' + hop.rx;
      fileReceipt(label, { ...receipt, fields: { ...fields, admitVid: hop.admitVid } }, true, true);
      fileReceipt(label + ' wrong VID', { ...receipt, fields: { ...fields, admitVid: hop.admitVid === 20 ? 10 : 20 } }, false, true);
      if (card.id === 'allowed-20' && hop.rx === 'east-span') {
        fileReceipt(label + ' reports no admission', { ...receipt, fields: { ...fields, admitVid: null } }, false, true);
        fileReceipt(label + ' text VID', { ...receipt, fields: { ...fields, admitVid: '20' } }, false, true);
      }
      // Each bridge starts cold. The answer deck lists its final local row independently of the played trace.
      const { source, destination } = vlanTrunks.initialState;
      const after = card.fdbAfter.filter(([side]) => receipt.observerId === portId(side + '-bridge'))
        .map(([, vlan, port]) => ({ vlan, mac: source, port, lastSeenTick: receipt.tick }));
      const measured = { ...fields, source, destination, before: [], after, predictedEgress: ['west-office'] };
      const review = 'Tagbridge retained fields ' + card.id + '/' + hop.rx;
      fileReceipt(review, { ...receipt, fields: measured }, true, true);
      const played = replay.steps[i]!;
      const expected = after.map(row => ({ vid: row.vlan, mac: row.mac, portId: portId(String(row.port)), kind: 'dynamic', lastSeenTick: 2 }));
      expect(played.databaseBefore.rows).toEqual([]);
      expect(played.databaseAfter.rows).toEqual(expected);
      const later = { ...receipt, tick: played.tick, fields: { ...measured, after: played.databaseAfter.rows } };
      const clock = 'Tagbridge receive tick ' + card.id + '/' + hop.rx;
      fileReceipt(clock, later, true, true);
      if (after.length) fileReceipt(clock + ' retains the old timestamp', { ...later, fields: { ...later.fields,
        after: played.databaseAfter.rows.map(row => ({ ...row, lastSeenTick: 1 })) } }, false, true);
      const extra = { vlan: 99, mac: destination, port: hop.rx, lastSeenTick: receipt.tick };
      for (const change of [{ source: destination }, { destination: source }, { before: [extra] },
        { after: after.length ? [] : [extra] }]) {
        fileReceipt(review + ' changed ' + Object.keys(change)[0], { ...receipt, fields: { ...measured, ...change } }, false, true);
      }
      if (card.id === 'allowed-20' && hop.rx === 'east-span') {
        for (const tick of [0, Number.MAX_SAFE_INTEGER]) {
          fileReceipt(clock + ' boundary ' + tick, { ...later, tick,
            fields: { ...measured, after: after.map(row => ({ ...row, lastSeenTick: tick })) } }, true, true);
        }
        fileReceipt('Tagbridge learned row at a different tick', { ...receipt, tick: 2, fields: measured }, false, true);
        const local = after[0]!;
        fileReceipt('Tagbridge row learned on the other bridge', { ...receipt, fields: { ...measured,
          after: [{ ...local, port: 'west-desk' }] } }, false, true);
      }
    }
  }
  {
    const bench = createCustomsTicket();
    const reading = (ticket = bench) => ({ roomId: crossRealm.X1.physicalStation.room, observerId: portId('customs-bench'),
      profileId: crossRealm.X1.profile, caseId: crossRealm.X1.id, attempt: ticket.attempt, configurationRevision: ticket.revision,
      stepId: 'measure-customs', tick: 0, fields: { carrier: ticket.carrier }, result: ticket.measure() });
    const retired = (receipt: ReturnType<typeof reading>, reason: string) => ({ ...receipt, stale: true, staleReason: reason });
    for (const action of ['fit fiber', 'Retry'] as const) {
      const ticket = createCustomsTicket();
      ticket.configure('repaired');
      const earlier = reading(ticket);
      if (action === 'fit fiber') ticket.configure('fiber');
      else ticket.retry();
      expect(ticket.history).toHaveLength(1);
      expect(ticket.history[0]).toContain(earlier.result);
      const latest = reading(ticket);
      // List newest first so freshness must follow the ticket versions, regardless of journal order.
      const label = 'Customs X1 freshness after ' + action;
      const staleReason = action === 'fit fiber' ? 'Replaced the copper lead with fiber.' : 'Retried the ticket.';
      fileReceipts(label + ' retains signed history', [latest, retired(earlier, staleReason)], true, true);
      fileReceipts(label + ' marks earlier copper current', [latest, earlier], false, true);
    }
    const openLead = reading();
    bench.configure('repaired');
    const oldOpen = retired(openLead, 'Fitted repaired copper');
    const copper = reading();
    bench.retry();
    const oldCopper = retired(copper, 'Retried ticket');
    const retry = reading();
    bench.configure('fiber');
    const oldRetry = retired(retry, 'Fitted fiber');
    const fiber = reading();
    const firstFiber = { ...fiber, attempt: 1, configurationRevision: copper.configurationRevision };
    for (const physical of [copper, firstFiber]) {
      const label = 'X1 meter FCS ' + physical.result;
      const fields = { ...physical.fields, ...wireChecksums(null) };
      fileReceipt(label, { ...physical, fields }, true, true);
      fileReceipt(label + ' reports receiver seal', { ...physical, fields: { ...fields, suppliedFcsHex: 'f2 a2 5e 6b' } }, false, true);
      fileReceipt('X1 computed FCS on meter ' + physical.result, { ...physical, fields: { computedFcsHex: 'f2 a2 5e 6b' } }, false, true);
    }
    const history = (label: string, receipts: Receipt[], valid: boolean) =>
      fileReceipts('Customs bench history ' + label, receipts, valid, true);
    history('repaired copper and fiber at one revision', [copper, firstFiber], false);
    history('compact copper and fiber at one revision', [
      { ...firstFiber, result: 'optical-boundary' }, { ...copper, result: 'copper-intact' }], false);
    history('open lead at the first replacement', [{ ...openLead, configurationRevision: 2 }], false);
    history('changes lead on Retry', [oldCopper, { ...firstFiber, attempt: retry.attempt }], false);
    history('Retry preserves copper', [retry, oldCopper], true);
    history('changes lead after Retry and configuration', [fiber, oldRetry, oldCopper, oldOpen], true);
    history('later attempt rolls back the revision', [oldCopper, { ...oldOpen, attempt: retry.attempt }], false);
    history('same lead on adjacent revisions', [retired(copper, 'Replaced lead'), { ...copper, configurationRevision: 3 }], false);
    history('unmeasured carrier-up lead can precede fiber', [{ ...oldCopper, result: 'Bench inspected' }, fiber], true);
    history('three consecutive up leads cannot start and finish on different media',
      [oldCopper, { ...oldCopper, result: 'Bench inspected', configurationRevision: 3 }, { ...firstFiber, configurationRevision: 4 }], false);
    history('omitted changes can return to copper', [oldCopper, { ...retry, configurationRevision: 4 }], true);
    history('sparse revision at the schema limit', [oldOpen, { ...openLead, configurationRevision: Number.MAX_SAFE_INTEGER }], true);
    history('first replacement may be fiber', [oldOpen, firstFiber], true);
    history('another ticket’s low optical reading at Customs', [{ ...firstFiber, result: 'optical-low' }], false);
  }
  for (const specimen of ['intact', 'damaged'] as const) {
    const bench = createCustomsTicket();
    bench.loadStrip();
    const context = { profileId: crossRealm.X1.profile, caseId: crossRealm.X1.id, attempt: bench.attempt };
    const reading = () => ({ ...context, configurationRevision: bench.revision, roomId: crossRealm.X1.physicalStation.room,
      observerId: portId('customs-bench'), stepId: 'measure-customs', tick: 0, fields: { carrier: bench.carrier }, result: bench.measure() });
    const receive = () => {
      const played = bench.send(specimen);
      if (played?.kind !== 'link-trace') throw new Error('Expected a reception on the repaired X1 ticket');
      const step = played.steps[0]!;
      return { ...context, configurationRevision: played.configurationRevision, roomId: played.roomId, observerId: step.observerId,
        stepId: step.stepId, tick: step.tick, fields: { ingressPortId: step.ingressPortId }, result: step.reason };
    };
    const review = 'Foundry carrier ' + specimen;
    const crossStation = 'X1 cross-station ' + specimen;
    const opening = reading();
    if (bench.send(specimen) !== undefined) throw new Error('Received a frame on the opening X1 ticket');
    bench.configure('repaired');
    const copper = receive();
    fileReceipt(review + ' opening cannot receive', { ...copper, configurationRevision: opening.configurationRevision }, false, true);
    fileReceipts(review + ' repaired copper', [reading(), copper], true, true);
    fileReceipts(review + ' retains earlier down reading', [{ ...opening, stale: true, staleReason: 'Replaced lead' }, copper], true, true);
    fileReceipts(crossStation + ' reception supersedes opening reading', [opening, copper], false, true);
    bench.configure('open');
    const reopened = reading();
    fileReceipts(crossStation + ' retains earlier reception', [reopened, { ...copper, stale: true, staleReason: 'Reopened lead' }], true, true);
    fileReceipts(crossStation + ' reopened lead supersedes earlier reception', [reopened, copper], false, true);
    if (bench.send(specimen) !== undefined) throw new Error('Received a frame on the reopened X1 ticket');
    const impossible = { ...copper, configurationRevision: reopened.configurationRevision };
    fileReceipts(review + ' reopened cannot receive', specimen === 'intact' ? [reopened, impossible] : [impossible, reopened], false, true);
    if (specimen === 'intact') {
      const fields = { ...opening.fields, suppliedFcsHex: null, computedFcsHex: null };
      fileReceipt('X1 open lead FCS unobserved', { ...opening, fields }, true, true);
      for (const key of ['suppliedFcsHex', 'computedFcsHex'] as const) {
        fileReceipt('X1 open lead FCS claims ' + key, { ...opening, fields: { ...fields, [key]: 'f2 a2 5e 6b' } }, false, true);
      }
      fileReceipt(review + ' opening down reading alone', opening, true, true);
      const indicator = { ...reopened, result: bench.lookCarrier(), fields: { instrument: 'carrier indicator' } };
      fileReceipt('X1 retains only the down indicator result', indicator, true, true);
      // Neither reading supplies a carrier field. Only the indicator identifies the reopened lead.
      const inspected = { ...indicator, result: 'Bench inspected', fields: { computedFcsHex: null } };
      fileReceipts('X1 inferred carrier loss leaves FCS unobserved', [inspected, indicator], true, true);
      fileReceipts('X1 inferred carrier loss contradicts FCS', [
        { ...inspected, fields: { computedFcsHex: 'f2 a2 5e 6b' } }, indicator,
      ], false, true);
      fileReceipts('X1 down indicator and reception', [impossible, indicator], false, true);
      fileReceipts('X1 retained carrier field and reception', [{ ...reopened, result: 'Bench inspected' }, impossible], false, true);
      fileReceipt('X1 carrier contradicts opening measurement', { ...opening, fields: { carrier: true } }, false, true);
      fileReceipt('X1 carrier has no boolean reading', { ...reopened, fields: { carrier: null } }, false, true);
      // Two city runs can choose different leads at the same configuration revision.
      example(location + ' X1 down reading is local to its run', null, '', (city, records) => {
        const [downRun, upRun] = location === 'active' ? [city.activeRun, city.archivedRuns[0]!] : [city.archivedRuns[0]!, city.activeRun];
        const [downRecord, upRecord] = location === 'active' ? [records.activeRun, records.archivedRuns[0]!] : [records.archivedRuns[0]!, records.activeRun];
        for (const [run, record, receipt, n] of [[downRun, downRecord, reopened, 332], [upRun, upRecord, impossible, 333]] as const) {
          const observation = { ...receipt, id: id(n), stale: false, staleReason: null };
          Object.assign(run.journal, { evidence: [...run.journal.evidence, observation] });
          run.choices['IC-B1'].evidenceIds.push(observation.id);
          record.choices['IC-B1'].evidenceIds.push(observation.id);
        }
      });
    } else fileReceipt(review + ' reopened down reading alone', reopened, true, true);
    bench.configure('fiber');
    fileReceipts(review + ' fiber after reopened lead', [{ ...reopened, stale: true, staleReason: 'Fitted fiber' }, receive()], true, true);
  }
  {
    const bench = createCustomsTicket();
    const receipts = [];
    bench.loadStrip();
    bench.configure('repaired');
    for (const specimen of ['intact', 'damaged'] as const) {
      const played = bench.send(specimen);
      if (played?.kind !== 'link-trace') throw new Error('Missing X1 retry receipt');
      const { roomId, profileId, caseId, attempt, configurationRevision } = played;
      const { stepId, tick, observerId, reason, databaseBefore, databaseAfter } = played.steps[0]!;
      receipts.push({ roomId, profileId, caseId, attempt, configurationRevision, stepId, tick, observerId,
        fields: { before: databaseBefore.rows, after: databaseAfter.rows }, result: reason,
        stale: attempt === 1, staleReason: attempt === 1 ? 'Retried ticket' : null });
      if (attempt === 1) bench.retry();
    }
    fileReceipts('X1 retry starts a fresh register at the same revision', receipts, true, true);
    const [first, next] = receipts;
    fileReceipts('Customs bench history carries a learned row into Retry', [first!, { ...next!,
      fields: { ...next!.fields, before: first!.fields.after } }], false, true);
  }
  {
    const bells = createAddressExchange();
    // Independent wire-order CRCs for the outbound letter and its reply (082 review).
    const fcs = { A: 'f2 a2 5e 6b', B: '4d dd 43 67' };
    for (const sender of ['A', 'B'] as const) {
      const trace = bells.send(sender);
      if (trace.kind !== 'link-trace') throw new Error(trace.reason);
      const { roomId, profileId, caseId, attempt, configurationRevision } = trace;
      const { stepId, tick, observerId, reason, reception, capture } = trace.steps.at(-1)!;
      const hex = fcs[sender].replaceAll(' ', '');
      expect(crc32(capture!.subarray(0, -4))).toBe(Buffer.from(hex, 'hex').readUInt32LE());
      expect(Buffer.from(reception!.suppliedFcs!).toString('hex')).toBe(hex);
      expect(Buffer.from(reception!.computedFcs).toString('hex')).toBe(hex);
      const fields = { suppliedFcsHex: fcs[sender], computedFcsHex: hex.toUpperCase() };
      const receipt = { roomId, profileId, caseId, attempt, configurationRevision, stepId, tick, observerId, result: reason };
      const label = 'Exchange direction FCS ' + stepId;
      fileReceipt(label, { ...receipt, fields }, true, true);
      for (const key of ['suppliedFcsHex', 'computedFcsHex'] as const) {
        const reverse = fcs[sender === 'A' ? 'B' : 'A'];
        fileReceipt(label + ' reversed ' + key, { ...receipt, fields: { ...fields, [key]: reverse } }, false, true);
        const single = 'Exchange single FCS ' + stepId + ' ' + key;
        fileReceipt(single, { ...receipt, fields: { [key]: fields[key] } }, true, true);
        fileReceipt(single + ' reversed', { ...receipt, fields: { [key]: reverse } }, false, true);
        fileReceipt(single + ' null', { ...receipt, fields: { [key]: null } }, false, true);
      }
    }
  }
  {
    const campaign = structuredClone(maximum), records = recognized();
    const run = location === 'active' ? campaign.episodes.spec002.activeRun : campaign.episodes.spec002.archivedRuns[0]!;
    const authority = location === 'active' ? records.activeRun : records.archivedRuns[0]!;
    const observation = run.journal.evidence[0]!;
    run.choices['IC-B1'].evidenceIds.push(observation.id);
    authority.choices['IC-B1'].evidenceIds.push(observation.id);
    observation.stale = false;
    observation.staleReason = null;
    // The T036 example keeps the clerk's flood result and the player's incorrect p2-only prediction.
    for (const [label, ports, valid] of [
      ['both copies', ['p2', 'p5'], true], ['reordered qualified copies', ['spec002:p5', 'spec002:p2'], true],
      ['other VLAN', ['p3'], false], ['missing trunk', ['p2'], false], ['duplicate aliases', ['p2', 'spec002:p2'], false],
    ] as const) {
      observation.fields.observedEgress = [...ports];
      add(location + ' Exchange forwarding ' + label, valid ? null : 'relationship', valid ? '' : evidencePath,
        JSON.stringify(campaign, null, 2), records);
    }
    // Either bell can start. Repeating it before the other station sends still floods.
    const bells = createAddressExchange();
    for (const [sender, ports] of [['B', ['p1', 'p5']], ['B', ['p1', 'p5']], ['A', ['p2']], ['B', ['p1']]] as const) {
      const played = bells.send(sender, ['p3']);
      if (played.kind !== 'link-trace') throw new Error(played.reason);
      const step = played.steps.at(-1)!;
      Object.assign(observation, { stepId: step.stepId, tick: step.tick, result: step.reason,
        fields: { observedEgress: ports, predictedEgress: ['p3'] } });
      const label = location + ' Exchange forwarding ' + step.stepId;
      add(label, null, '', JSON.stringify(campaign, null, 2), records);
      observation.fields.observedEgress = ports.length === 1 ? [...ports, 'p5'] : [ports[0]];
      add(label + ' swapped trunk output', 'relationship', evidencePath, JSON.stringify(campaign, null, 2), records);
    }
  }
  for (const card of macLearning.cases) {
    const trace = macCase(card.id);
    const { scenario, actions } = exchangeTrace(card);
    const played = replayLinkTrace(scenario, actions);
    if (played.kind === 'authoring-error') throw new Error(played.reason);
    for (const [i, step] of trace.steps.entries()) {
      const { tick, stepId, reason: result, observerId, ingressPortId } = step;
      const { roomId, profileId, caseId, attempt, configurationRevision } = trace;
      const receipt = { tick, stepId, result, observerId, roomId, profileId, caseId, attempt, configurationRevision };
      const ports = card.steps[i]!.expected.egress;
      const label = 'Exchange forwarding ' + card.id + '/' + stepId;
      fileReceipt(label, { ...receipt, fields: { ingressPortId, observedEgress: [...ports].reverse() } }, true, true);
      fileReceipt(label + ' changed set', { ...receipt, fields: { ingressPortId, observedEgress: [...ports, 'p4'] } }, false, true);
      const fields = { ingressPortId, observedEgress: ports };
      const checksums = wireChecksums(played.steps[i]!.capture);
      if (stepId === 'bad-integrity') expect(checksums).toEqual({ suppliedFcsHex: 'f0 3e 05 c6', computedFcsHex: 'F13E05C6' });
      const macFcs = 'MAC step FCS ' + card.id + '/' + stepId;
      fileReceipt(macFcs, { ...receipt, fields: { ...fields, ...checksums } }, true, true);
      const wrongComputed = stepId === 'bad-integrity' ? checksums.suppliedFcsHex : '00 00 00 00';
      fileReceipt(macFcs + ' wrong computed', { ...receipt, fields: { ...fields, ...checksums, computedFcsHex: wrongComputed } }, false, true);
      const wrongSupplied = stepId === 'bad-integrity' ? checksums.computedFcsHex : '00 00 00 00';
      fileReceipt('MAC supplied FCS ' + stepId, { ...receipt, fields: { ...fields, suppliedFcsHex: wrongSupplied } }, false, true);
      const decision = card.steps[i]!.expected.events.at(-1)!;
      const fixed = 'MAC receipt review ' + card.id + '/' + stepId;
      fileReceipt(fixed + ' decision', { ...receipt, fields, result: decision }, true, true);
      fileReceipt(fixed + ' wrong ingress', { ...receipt, fields: { ...fields, ingressPortId: portId('p9') } }, false, true);
      fileReceipt(fixed + ' wrong decision', { ...receipt, fields, result: decision === 'forward-unicast'
        ? 'drop-bad-fcs' : 'forward-unicast' }, false, true);
      fileReceipt('MAC played explanation ' + card.id + '/' + stepId, { ...receipt, fields, result: played.steps[i]!.reason }, true, true);
      // The reviewed deck supplies both tables, including rows that expire during this action.
      const { action, expected } = card.steps[i]!;
      const before = i === 0 ? card.initial.fdb : card.steps[i - 1]!.expected.fdbAfter;
      const admission = expected.events.find(event => event.startsWith('admit-vlan-'));
      const measured = { ...fields, source: action.source ?? null, destination: action.destination ?? null,
        admitVid: admission ? Number(admission.slice('admit-vlan-'.length)) : null,
        before, after: expected.fdbAfter, predictedEgress: ['p4'] };
      const review = 'retained measurement review ' + card.id + '/' + stepId;
      fileReceipt(review, { ...receipt, fields: measured }, true, true);
      const extra = { vlan: 10, mac: '02:00:00:00:00:99', port: 'p1', kind: 'dynamic', lastSeenTick: tick };
      const changes = [
        ...(action.port ? [{ source: extra.mac }, { destination: extra.mac }] : []),
        { admitVid: 99 }, { before: before.length ? [] : [extra] }, { after: expected.fdbAfter.length ? [] : [extra] },
      ];
      for (const change of changes) {
        fileReceipt(review + ' wrong ' + Object.keys(change)[0], { ...receipt, fields: { ...measured, ...change } }, false, true);
      }
      if (stepId === 'at-expiry') {
        for (const key of ['source', 'destination']) {
          fileReceipt('clock claims ' + key, { ...receipt, fields: { [key]: 'invalid' } }, false, true);
        }
      }
      if (stepId === 'static-hit') {
        const aliasRows = expected.fdbAfter.map(row => ({
          vid: row.vlan, mac: row.mac.toUpperCase().replaceAll(':', '-'), portId: portId(row.port), lastSeenTick: row.lastSeenTick,
        })).reverse();
        fileReceipt('retains only unordered alternate row spellings', { ...receipt, fields: { after: aliasRows } }, true, true);
        const row = expected.fdbAfter.find(r => r.kind === 'static')!;
        const { lastSeenTick: _missingTick, ...missing } = row;
        for (const [label, replacement] of Object.entries({ kind: { ...row, kind: 'dynamic' }, missing,
          tick: { ...row, lastSeenTick: 0 }, alias: { ...row, vid: 20 }, portAlias: { ...row, portId: portId('p6') },
          otherMac: { ...row, mac: extra.mac }, duplicate: expected.fdbAfter.find(r => r !== row)! })) {
          fileReceipt('static register contradicts ' + label, { ...receipt,
            fields: { after: expected.fdbAfter.map(r => r === row ? replacement : r) } }, false, true);
        }
      }
    }
  }
  for (const [trace, outputs, wrongResult, extraPort] of [
    [coldQuay, ['p1'], 'drop-bad-fcs', 'p3'], [customsTrace, [], 'forward-unicast', 'receipt-desk'],
  ] as const) {
    const { roomId, profileId, caseId, attempt, configurationRevision } = trace;
    const { stepId, tick, ingressPortId, observerId, reason } = trace.steps[1]!;
    const fields = { ingressPortId, predictedEgress: [extraPort], observedEgress: outputs };
    const receipt = { roomId, profileId, caseId, attempt, configurationRevision, stepId, tick, observerId, fields, result: reason };
    const label = 'retained measurement review ' + stepId;
    fileReceipt(label, receipt, true, true);
    fileReceipt(label + ' wrong result', { ...receipt, result: wrongResult }, false, true);
    fileReceipt(label + ' extra copy', { ...receipt, fields: { ...fields, observedEgress: [...outputs, extraPort] } }, false, true);
    if (trace === coldQuay) {
      const checksums = wireChecksums(coldQuay.steps[1]!.capture);
      const other = wireChecksums(coldQuay.steps[0]!.capture);
      fileReceipt('Quay reply FCS', { ...receipt, fields: { ...fields, ...checksums } }, true, true);
      fileReceipt('Quay reply FCS from request', { ...receipt, fields: { ...fields, ...checksums, suppliedFcsHex: other.suppliedFcsHex } }, false, true);
    }
  }
  {
    const { roomId, profileId, caseId, attempt, configurationRevision } = customsTrace;
    const sample = (specimen: 'damaged' | 'intact', tick: number, fields: Record<string, unknown>) => {
      const { observerId, reason } = customsTrace.steps[specimen === 'damaged' ? 1 : 0]!;
      return { roomId, profileId, caseId, attempt, configurationRevision, stepId: specimen + '-' + tick, tick, observerId, result: reason, fields };
    };
    const learned = { vid: 10, mac: '00:00:5e:00:53:0a', portId: portId('bench-in'), lastSeenTick: 1 };
    for (const specimen of ['damaged', 'intact'] as const) {
      const { suppliedFcsHex, computedFcsHex, outcome } = octets.cases.find(c => c.id === (specimen === 'intact' ? 'c02-good' : 'c02-corrupt-pad'))!.expected;
      fileReceipt(specimen + ' retains both FCS readings', sample(specimen, 1, { suppliedFcsHex, computedFcsHex }), true, true);
      fileReceipt(specimen + ' retains compact receiver outcome',
        { ...sample(specimen, 1, { computedFcsHex: computedFcsHex!.replaceAll(' ', '').toUpperCase() }), result: outcome }, true, true);
      fileReceipt(specimen + ' changes computed FCS', sample(specimen, 1, { computedFcsHex: '00 00 00 00' }), false, true);
      fileReceipt(specimen + ' changes supplied FCS', sample(specimen, 1, { suppliedFcsHex: '00 00 00 00' }), false, true);
    }
    const opening = sample('intact', 1, { after: [learned] });
    fileReceipts('damaged specimen retains earlier learning', [sample('damaged', 2, { after: [learned] }), opening], true, true);
    fileReceipts('damaged specimen erases earlier learning', [opening, sample('damaged', 2, { after: [] })], false, true);
    fileReceipt('damaged specimen claims learning itself', sample('damaged', 1, { after: [learned] }), false, true);
    fileReceipt('last live Foundry table expires on this drop', sample('damaged', 301, { before: [learned], after: [] }), true, true);
    fileReceipt('Foundry keeps an expired row on this drop', sample('damaged', 301, { after: [learned] }), false, true);
  }
  for (const card of neighbors.cases) {
    const { vlan: admitVid, bridge, attempt, revision: configurationRevision } = neighbors.snapshot;
    const played = card.delivery === 'peer6' ? undefined : playQuay(card.id);
    const rows = new Map<string, { vlan: number; mac: string; port: string; lastSeenTick: number }>();
    for (const [index, hop] of card.trace.entries()) {
      const tick = index + 1, wire = neighbors.wires[hop.wire as keyof typeof neighbors.wires];
      const { src: source, dst: destination } = wire.ethernet;
      const before = [...rows.values()];
      rows.set(source, { vlan: admitVid, mac: source, port: hop.ingress, lastSeenTick: tick });
      const stepId = 'arp' in wire ? (wire.arp.operation === 1 ? 'arp-request' : 'arp-reply')
        : 'ip' in wire && wire.ethernet.type === '0x0800' ? 'ipv4-letter' : hop.wire;
      const fields = { source, destination, admitVid, before, after: [...rows.values()],
        ingressPortId: portId(hop.ingress), observedEgress: hop.egress };
      const receipt = { roomId: 'spec002:C04', profileId: neighbors.profileId, caseId: portId(card.id), tick, stepId,
        attempt, configurationRevision, observerId: portId(bridge), fields, result: hop.forwarding };
      fileReceipt('Quay measurements ' + card.id + '/' + stepId, receipt, true, true);
      fileReceipt('Quay lost learned row ' + card.id + '/' + stepId, { ...receipt, fields: { ...fields, after: [] } }, false, true);
      const fcs = wireChecksums(played ? played.steps[index]!.capture : null);
      for (const key of ['suppliedFcsHex', 'computedFcsHex'] as const) {
        const label = 'Quay single FCS ' + card.id + '/' + stepId + ' ' + key;
        fileReceipt(label, { ...receipt, fields: { ...fields, [key]: fcs[key] } }, true, true);
        fileReceipt(label + ' contradictory', { ...receipt, fields: { ...fields, [key]: '00 00 00 00' } }, false, true);
      }
    }
  }
  // The two authored target hardware examples change the request octets while
  // retaining the same peer-miss case. Both checksum fields must fit one wire.
  for (const caseId of ['spec002:peer-miss', coldQuay.caseId]) {
    const [original, alternate] = neighbors.requestHardwareVariants.examples.map(hardware =>
      playQuay('peer-miss', caseId, undefined, hardware).steps[0]!);
    const { roomId, profileId, attempt, configurationRevision } = coldQuay;
    const { tick, stepId, observerId, ingressPortId, reason: result } = alternate!;
    const receipt = { roomId, profileId, caseId, attempt, configurationRevision, tick, stepId, observerId, result };
    const checksums = wireChecksums(alternate!.capture);
    const fields = { ingressPortId, ...checksums };
    fileReceipt('Quay alternate request seal ' + caseId, { ...receipt, fields }, true, true);
    fileReceipt('Quay mixed request seals ' + caseId, { ...receipt, fields: { ...fields,
      suppliedFcsHex: wireChecksums(original!.capture).suppliedFcsHex } }, false, true);
  }
  // An acknowledged Quay receipt can retain the optional address that changed its wire image.
  for (const [card, caseId, stepId, inputField, value] of [
    ['peer-miss', 'peer-miss', 'arp-request', 'requestTargetHardware', '02:02:02:02:02:02'],
    ['peer-miss', 'peer-delivery', 'arp-request', 'targetHardware', '0202.0202.0202'],
    ['peer-unanswered', 'peer-unanswered', 'arp-request', 'arp.targetHardware', '02-02-02-02-02-02'],
    ['gateway-miss', 'gateway-miss', 'arp-request', 'arpTargetHardware', '02:02:02:02:02:02'],
    ['gateway-unanswered', 'gateway-unanswered', 'arp-request', 'requestTargetHardware', '02:02:02:02:02:02'],
    ['gateway-miss', 'gateway-miss', 'ipv4-letter', 'destinationIp', '203.0.113.42'],
    ['gateway-hit', 'gateway-hit', 'ipv4-letter', 'ipDestination', '203.0.113.42'],
    ['gateway-hit', 'gateway-hit', 'ipv4-letter', 'ip.dst', '203.0.113.250'],
    ['gateway-miss', 'gateway-miss', 'ipv4-letter', 'destinationIp', '198.18.255.255'],
    ['peer-miss', 'peer-miss', 'arp-request', 'requestTargetHardware', 'AA-BB-CC-DD-EE-FF'],
  ] as const) {
    const request = stepId === 'arp-request';
    const trace = playQuay(card, portId(caseId), undefined, request ? value : undefined, request ? undefined : value);
    const step = trace.steps.find(s => s.stepId === stepId)!;
    const defaults = playQuay(card).steps.find(s => s.stepId === stepId)!;
    const fcs = wireChecksums(step.capture), defaultFcs = wireChecksums(defaults.capture);
    expect(fcs.computedFcsHex).not.toBe(defaultFcs.computedFcsHex);
    if (card === 'peer-miss' && value === '02:02:02:02:02:02') {
      expect(fcs.suppliedFcsHex).toBe('93 3a cf 49');
      expect(defaultFcs.suppliedFcsHex).toBe('ff 84 3d 26');
    }
    if (value === '203.0.113.42') expect(fcs.suppliedFcsHex).toBe('69 48 00 cc');
    const { roomId, profileId, attempt, configurationRevision } = trace;
    const { tick, observerId, ingressPortId, reason: result } = step;
    const receipt = { roomId, profileId, attempt, configurationRevision, caseId: trace.caseId, stepId, tick, observerId, result };
    const fields = { ingressPortId, [inputField]: value };
    const label = caseId + ' ' + inputField + '=' + value;
    fileReceipt('Quay input control ' + label, { ...receipt, fields: { ...fields, ...fcs } }, true, true);
    fileReceipt('Quay input default FCS ' + label, { ...receipt, fields: { ...fields, ...defaultFcs } }, false, true);
    for (const key of ['suppliedFcsHex', 'computedFcsHex'] as const) {
      fileReceipt('Quay input retains ' + key + ' ' + label, { ...receipt, fields: { ...fields, [key]: fcs[key] } }, true, true);
      fileReceipt('Quay input mismatches ' + key + ' ' + label, { ...receipt, fields: { ...fields, ...fcs, [key]: defaultFcs[key] } }, false, true);
    }
    if ((value === '02:02:02:02:02:02' && card === 'peer-miss') || (value === '203.0.113.42' && card === 'gateway-miss')) {
      const other = request ? 'targetHardware' : 'ip.dst';
      fileReceipt('Quay input equivalent ' + label, { ...receipt, fields: { ...fields, ...fcs, [other]: request ? '0202.0202.0202' : value } }, true, true);
      fileReceipt('Quay input conflict ' + label, { ...receipt, fields: { ...fields, ...fcs, [other]: request ? 'ff:ff:ff:ff:ff:ff' : '198.51.100.7' } }, false, true);
      for (const invalid of request ? [null, '02:02:02:02:02'] : [null, '256.1.1.1', '127.0.0.1', '224.0.0.1', '192.0.2.1']) {
        fileReceipt('Quay input invalid ' + invalid + ' ' + label, { ...receipt, fields: { ingressPortId, ...defaultFcs, [inputField]: invalid } }, false, true);
      }
    }
  }
  // Each selected send is cited by the signature. Keep the original hypothesis tied to the first retained receipt.
  type BellSend = { stepId: string; tick: number; result: string; fields: Record<string, unknown> };
  function fileBellHistory(label: string, sends: BellSend[], valid: boolean) {
    const campaign = structuredClone(maximum), records = recognized();
    const run = location === 'active' ? campaign.episodes.spec002.activeRun : campaign.episodes.spec002.archivedRuns[0]!;
    const authority = location === 'active' ? records.activeRun : records.archivedRuns[0]!;
    const [original, ...others] = run.journal.evidence;
    const receipts = sends.map((send, i) => ({ ...original, ...send, id: i === 0 ? original!.id : id(350 + i) }));
    Object.assign(run.journal, { evidence: [...receipts, ...others] });
    for (const { id } of receipts) {
      run.choices['IC-B1'].evidenceIds.push(id);
      authority.choices['IC-B1'].evidenceIds.push(id);
    }
    add(location + ' ' + label, valid ? null : 'relationship', valid ? '' : evidencePath, JSON.stringify(campaign, null, 2), records);
  }
  const a = { vlan: 10, mac: '00:00:5e:00:53:0a', port: 'p1', lastSeenTick: 0 };
  const b = { vlan: 10, mac: '00:00:5e:00:53:0b', port: 'p2', lastSeenTick: 1 };
  const first = { stepId: 'A-to-B-0', tick: 0, result: 'unknown-unicast-flood',
    fields: { destination: b.mac, before: [], after: [a], predictedEgress: ['p2'], observedEgress: ['p2', 'p5'] } };
  const answer = { stepId: 'B-to-A-1', tick: 1, result: 'forward-unicast',
    fields: { destination: a.mac, before: [a], after: [b, a], predictedEgress: ['p3'], observedEgress: ['p1'] } };
  fileBellHistory('bell receipt review opening', [first], true);
  fileBellHistory('bell receipt review compact reply', [{ ...answer, fields: { observedEgress: ['p1'] } }], true);
  fileBellHistory('bell receipt review learned reply', [first, answer], true);
  fileBellHistory('bell receipt review wrong destination', [{ ...first, fields: { ...first.fields, destination: a.mac } }], false);
  fileBellHistory('bell receipt review wrong learned port', [{ ...first, fields: { ...first.fields, after: [{ ...a, port: 'p2' }] } }], false);
  fileBellHistory('bell receipt review wrong prior table', [{ ...first, fields: { ...first.fields, before: [a] } }], false);
  fileBellHistory('bell receipt review flood after learning A', [first, { ...answer, result: 'flood-unknown-unicast',
    fields: { observedEgress: ['p1', 'p5'] } }], false);
  const compactFlood = (tick: number): BellSend => ({ stepId: 'B-to-A-' + tick, tick, result: 'flood-unknown-unicast',
    fields: { observedEgress: ['p5', 'p1'], predictedEgress: ['p3'] } });
  fileBellHistory('bell last live tick cannot flood', [compactFlood(9), first], false);
  fileBellHistory('bell reaches expiry with intervening sends omitted', [compactFlood(10), first], true);
  fileBellHistory('bell retained refresh keeps the row live', [first,
    { stepId: 'A-to-B-5', tick: 5, result: 'flood-unknown-unicast', fields: { destination: b.mac } }, compactFlood(10)], false);
  fileBellHistory('bell long compact gap', [first, compactFlood(Number.MAX_SAFE_INTEGER)], true);
  fileBellHistory('bell repeated A cannot know B yet', [first,
    { stepId: 'A-to-B-1', tick: 1, result: 'forward-unicast', fields: { observedEgress: ['p2'] } }], false);
  fileBellHistory('bell same tick cannot have two senders', [first, compactFlood(0)], false);
  fileBellHistory('bell measured aliases and incorrect prediction', [first, { ...answer, fields: {
    ingressPortId: 'p2', source: b.mac.toUpperCase(), destination: '0000.5E00.530A', admitVid: 10,
    after: [a, { mac: b.mac, vid: 10, portId: 'spec002:p2', kind: 'dynamic', lastSeenTick: 1 }], predictedEgress: ['p3'],
  } }], true);
  for (const changed of [{ source: a.mac }, { ingressPortId: 'p1' }, { admitVid: 20 }, { after: [b, b] },
    { after: [{ ...b, lastSeenTick: 0 }, a] }, { after: [b, { ...a, vlan: 20 }] }, { before: null }]) {
    fileBellHistory('bell retained reply contradicts ' + JSON.stringify(changed),
      [first, { ...answer, fields: { ...answer.fields, ...changed } }], false);
  }
  for (const slip of discovery.cases) {
    const context = { roomId: 'spec002:C03', profileId: discovery.profile, caseId: portId(slip.id),
      observerId: portId(discovery.observer), attempt: 1, configurationRevision: 1, tick: slip.atSec, result: slip.expected.finding };
    const { ageSec, remainingSec, expired, leads } = slip.expected;
    const summary = { records: slip.records, ageSec, remainingSec, expired,
      leads: leads.map(([observer, localPort, neighborId, remotePort]) => ({ observer, localPort, neighborId, remotePort })) };
    const register = { ...context, stepId: 'inspect-register', fields: summary };
    fileReceipt('Exchange ordered register ' + slip.id, register, true, true);
    if (slip.id === 'lldp-at-expiry') {
      fileReceipt('expiry review ordered lifetimes', { ...register, fields: { remainingSec: [0, 20] } }, true, true);
      fileReceipt('expiry review reversed lifetimes', { ...register, fields: { remainingSec: [20, 0] } }, false, true);
      fileReceipt('Exchange two-record summary substitutes one scalar lifetime',
        { ...register, fields: { ...summary, remainingSec: 0 } }, false, true);
      const leaf = { ...context, stepId: 'inspect-leaf' };
      fileReceipt('expiry review expired leaf', { ...leaf, fields: { remainingSec: 0, expired: ['leaf'] } }, true, true);
      fileReceipt('expiry review missing expired leaf', { ...leaf, fields: { remainingSec: 0, expired: [] } }, false, true);
      for (const changed of [{ records: ['bell', 'leaf'] }, { ageSec: [20, 30] }, { expired: ['bell'] },
        { leads: [{ observer: 'Exchange', localPort: 'brass-2', neighborId: 'Canopy', remotePort: 'leaf-7' }] },
        { remainingSec: [0, '20'] }]) {
        fileReceipt('Exchange register contradicts ' + Object.keys(changed)[0],
          { ...register, fields: { ...summary, ...changed } }, false, true);
      }
      fileReceipt('Exchange leaf includes the wrong ordered ages',
        { ...leaf, fields: { remainingSec: 0, ageSec: [20, 30] } }, false, true);
    }
    if (slip.id === 'cdp-current-on-another-port') {
      fileReceipt('Exchange register cites the expired Quay port', { ...register,
        fields: { ...summary, leads: [{ ...summary.leads[0], remotePort: 'bell-1' }] } }, false, true);
    }
    if (slip.records.length === 0) {
      fileReceipt('discovery empty register', { ...context, stepId: 'inspect-register', fields: { records: [] } }, true, true);
      fileReceipt('discovery empty register claims a lifetime',
        { ...context, stepId: 'inspect-register', fields: { remainingSec: 1 } }, false, true);
    }
    for (const [i, key] of slip.records.entries()) {
      const { protocol, localPort, remotePort, neighborId } = discovery.records[key as keyof typeof discovery.records];
      const fields = { protocol, localPort, remotePort, neighborId, remainingSec: slip.expected.remainingSec[i]! };
      const receipt = { ...context, stepId: 'inspect-' + key, fields };
      fileReceipt('discovery ' + slip.id + ' reads ' + key, receipt, true, true);
      if (slip.id === 'lldp-last-second' && key === 'leaf') {
        for (const observerId of [context.observerId, 'spec002:C03-exchange']) {
          fileReceipt('LLDP last second from ' + observerId, { ...receipt, observerId }, true, false);
        }
      }
      if (slip.id === 'lldp-at-expiry' && key === 'leaf') {
        const oneSecond = { ...fields, remainingSec: 1 };
        fileReceipt('discovery expired leaf keeps only its lifetime', { ...receipt, fields: { remainingSec: 0 } }, true, true);
        fileReceipt('discovery expired leaf keeps a false lifetime', { ...receipt, fields: { remainingSec: 1 } }, false, true);
        fileReceipt('discovery expired leaf reports a later advertisement',
          { ...receipt, fields: { ...fields, lastReceivedSec: 41 } }, false, true);
        for (const cited of [false, true]) {
          fileReceipt('discovery expired leaf claims a current neighbor with one second left',
            { ...receipt, fields: oneSecond, result: 'advertised-neighbor' }, false, cited);
        }
        fileReceipt('discovery expired leaf claims one second', { ...receipt, fields: oneSecond }, false, true);
        fileReceipt('discovery expired leaf claims a current neighbor', { ...receipt, result: 'advertised-neighbor' }, false, true);
        fileReceipt('discovery expiry at the previous tick', { ...receipt, tick: 69 }, false, true);
        fileReceipt('discovery leaf claims another port', { ...receipt, fields: { ...fields, localPort: 'brass-3' } }, false, true);
        fileReceipt('discovery leaf claims another revision', { ...receipt, configurationRevision: 2 }, false, true);
      }
    }
  }
  {
    for (const [trace, other] of [[tagbridgeTrace, eastDropTrace], [eastDropTrace, tagbridgeTrace]] as const) {
      const { roomId, profileId, caseId, configurationRevision, attempt } = trace;
      const { stepId, tick, observerId, ingressPortId, reason, events } = trace.steps[1]!;
      const observedEgress = caseId === 'spec002:allowed-20' ? [portId('east-desk')] : [];
      const receipt = { roomId, profileId, caseId, configurationRevision, attempt, stepId, tick, observerId,
        fields: { ingressPortId, observedEgress }, result: reason };
      fileReceipt('east hop review played ' + caseId, receipt, true, true);
      fileReceipt('east hop review swapped result ' + caseId, { ...receipt, result: other.steps[1]!.reason }, false, true);
      fileReceipt('Tagbridge decision ' + caseId, { ...receipt, result: events.at(-1) }, true, true);
      fileReceipt('Tagbridge swapped decision ' + caseId, { ...receipt, result: other.steps[1]!.events.at(-1) }, false, true);
      const wrongEgress = caseId === 'spec002:allowed-20' ? [] : [portId('east-desk')];
      fileReceipt('Tagbridge swapped observed egress ' + caseId,
        { ...receipt, fields: { ingressPortId, observedEgress: wrongEgress } }, false, true);
    }
    const voice = voiceTrace.steps[0]!;
    const voiceReceipt = { roomId: voiceTrace.roomId, caseId: voiceTrace.caseId, profileId: voiceTrace.profileId,
      configurationRevision: voiceTrace.configurationRevision, attempt: voiceTrace.attempt, stepId: voice.stepId, tick: voice.tick,
      observerId: voice.observerId, result: voice.reason };
    fileReceipt('Tagbridge simultaneous voice copies in reverse order', { ...voiceReceipt,
      fields: { ingressPortId: voice.ingressPortId, observedEgress: ['west-span', 'west-desk'] } }, true, true);
    fileReceipt('Tagbridge duplicate voice copy omits a port', { ...voiceReceipt,
      fields: { ingressPortId: voice.ingressPortId, observedEgress: ['west-span', 'west-span'] } }, false, true);
    const { roomId, profileId, caseId, configurationRevision, attempt } = tagbridgeTrace;
    const { stepId, tick, observerId, ingressPortId, reason } = tagbridgeTrace.steps[1]!;
    const receipt = { roomId, profileId, caseId, configurationRevision, attempt, stepId, tick, observerId,
      fields: { ingressPortId }, result: reason };
    for (const cited of [false, true]) {
      fileReceipt('Tagbridge played east ingress', receipt, true, cited);
      for (const port of ['west-desk', 'east-desk']) {
        fileReceipt('Tagbridge east ingress claims ' + port, { ...receipt, fields: { ingressPortId: portId(port) } }, false, cited);
      }
    }
    fileReceipt('Tagbridge east ingress claims another revision', { ...receipt, configurationRevision: 2 }, false, true);
    const spare = spareJackTrace.steps[0]!;
    const changedJack = { ...receipt, caseId: spareJackTrace.caseId, configurationRevision: spareJackTrace.configurationRevision,
      stepId: spare.stepId, observerId: spare.observerId, tick: spare.tick, result: spare.reason, fields: { ingressPortId: spare.ingressPortId } };
    fileReceipt('Tagbridge spare jack receives at west-office', changedJack, true, true);
    fileReceipt('Tagbridge spare jack claims the original desk',
      { ...changedJack, fields: { ingressPortId: portId('west-desk') } }, false, true);
  }
  function compact(trace: ReceiptTrace, position: number, nextIndex: number,
    changes: { stepId?: string; tick?: number; traceIndex?: number } = {}): Edit {
    return city => {
      const { journal } = location === 'active' ? city.activeRun : city.archivedRuns[0]!;
      const step = trace.steps[position]!;
      const { roomId, profileId, caseId, attempt, configurationRevision } = trace;
      const context = { roomId, profileId, caseId, attempt, configurationRevision, observerId: step.observerId };
      // Keep one played observation alongside the existing dispatch and verdict evidence.
      Object.assign(journal.evidence[0]!, context, { stepId: step.stepId, tick: step.tick,
        fields: { ingressPortId: step.ingressPortId }, result: step.reason }, changes);
      Object.assign(journal.hypotheses[0]!, context, { nextIndex });
    };
  }
  for (const host of ['peer', 'gateway']) {
    const miss = playQuay(host + '-miss'), hit = playQuay(host + '-hit'), unanswered = playQuay(host + '-unanswered');
    for (const [field, value] of [
      ['ingressPortId', host === 'peer' ? 'spec002:p3' : 'spec002:p2'],
      ['observerId', 'spec002:west-bridge'],
    ] as const) {
      const steps = miss.steps.map(step => step.stepId === 'arp-reply' ? { ...step, [field]: value } : step);
      const mismatch = field === 'observerId' ? 'wrong bridge' : 'wrong port';
      example(location + ' ' + host + ' ARP reply ' + mismatch, 'relationship', evidencePath,
        compact({ ...miss, steps }, 1, 1));
    }
    for (const position of [1, 2]) {
      example(location + ' ' + host + '-unanswered ' + miss.steps[position]!.stepId, 'relationship', evidencePath,
        compact({ ...miss, caseId: unanswered.caseId }, position, position));
    }
    for (const trace of [miss, hit, unanswered]) {
      for (const [position, step] of trace.steps.entries()) {
        example(location + ' ' + trace.caseId + ' retains ' + step.stepId, null, '', compact(trace, position, position));
      }
    }
    example(location + ' ' + host + '-hit cannot issue a request', 'relationship', evidencePath,
      compact({ ...miss, caseId: hit.caseId }, 0, 0));
    for (const trace of [miss, unanswered]) {
      example(location + ' ' + trace.caseId + ' cannot open with a warm letter', 'relationship', evidencePath,
        compact({ ...hit, caseId: trace.caseId }, 0, 0));
    }
  }
  for (const change of [{ configurationRevision: 2 }, { caseId: 'spec002:unrecognized-delivery' },
    { profileId: 'spec002:other-profile' }, { roomId: 'spec002:C03' }]) {
    example(location + ' C04 request has wrong ' + Object.keys(change)[0], 'relationship', evidencePath,
      compact({ ...coldQuay, caseId: 'spec002:peer-miss', ...change }, 0, 0));
  }
  for (const [position, step] of ipv6Trace.steps.entries()) {
    example(location + ' IPv6 ' + step.stepId + ' keeps its index', null, '',
      compact(ipv6Trace, position, position, { traceIndex: position }));
  }
  example(location + ' MAC opening reply without an index', null, '', compact(opening, 1, 1));
  example(location + ' MAC cold send claims the reply index', 'relationship', evidencePath, compact(opening, 0, 1, { traceIndex: 1 }));
  example(location + ' MAC static-hit without an index', null, '', compact(ageing, 5, 5));
  example(location + ' MAC age-remaining claims the static-hit index', 'relationship', evidencePath, compact(ageing, 4, 5, { traceIndex: 5 }));
  example(location + ' IPv6 case rejects an IPv4 reply', 'relationship', evidencePath, compact(ipv6Trace, 1, 1, { stepId: 'arp-reply' }));
  example(location + ' IPv6 advertisement claims the letter index', 'relationship', evidencePath, compact(ipv6Trace, 1, 1, { traceIndex: 2 }));
  example(location + ' MAC age-remaining keeps its own index at tick 40', null, '', compact(ageing, 4, 4, { traceIndex: 4 }));
  example(location + ' MAC age-remaining predates the static-hit prediction', 'relationship', path, compact(ageing, 4, 5));
  example(location + ' MAC opening case rejects an ageing step', 'relationship', evidencePath,
    compact(opening, 1, 1, { stepId: 'static-hit', tick: 40, traceIndex: 5 }));
  example(location + ' MAC reply at the wrong tick', 'relationship', evidencePath, compact(opening, 1, 1, { tick: 2, traceIndex: 1 }));
  example(location + ' MAC reply relabeled as C01', 'relationship', evidencePath,
    compact({ ...opening, roomId: 'spec002:C01' }, 1, 1));
  for (const trace of [customsTrace, coldQuay]) {
    const name = location + ' compact ' + trace.roomId;
    example(name + ' keeps the second send without its index', null, '', compact(trace, 1, 1));
    example(name + ' opening send claims index one', 'relationship', evidencePath, compact(trace, 0, 1, { traceIndex: 1 }));
    example(name + ' opening send predates the prediction', 'relationship', path, compact(trace, 0, 1));
    example(name + ' second send has a matching index', null, '', compact(trace, 1, 1, { traceIndex: 1 }));
    example(name + ' second step identity at tick one', 'relationship', evidencePath, compact(trace, 1, 0, { tick: 1 }));
    example(name + ' unrecognized step identity', 'relationship', evidencePath, compact(trace, 0, 0, { stepId: 'other-1' }));
    example(name + ' third send without either earlier row', null, '', compact(trace, 2, 2));
  }
  example(location + ' compact C02 zero is not a send number', 'relationship', evidencePath,
    compact(customsTrace, 0, 0, { stepId: 'intact-0', tick: 0 }));
  example(location + ' compact C04 cold letter cannot be the second send', 'relationship', evidencePath,
    compact(coldQuay, 2, 1, { tick: 2, traceIndex: 1 }));
  example(location + ' compact C04 warm letter opens the trace', null, '', compact(warmQuay, 0, 0, { traceIndex: 0 }));
  example(location + ' compact C04 warm letter predates a later prediction', 'relationship', path, compact(warmQuay, 0, 1));
  example(location + ' C03 second row has send number zero at tick one', 'relationship', journalPath + '/evidence', city => {
    const { journal } = location === 'active' ? city.activeRun : city.archivedRuns[0]!;
    const opening = journal.evidence[0]!;
    const reply = { ...opening, id: id(210), stepId: 'B-to-A-0', tick: 1 };
    Object.assign(journal, { evidence: [opening, reply, ...journal.evidence.slice(1)] });
    const prediction = journal.hypotheses[0]!;
    prediction.nextIndex = 1;
    prediction.assessment.evidenceId = reply.id;
  });
  for (const trace of [tagbridgeTrace, indexedTrace]) {
    for (const step of trace.steps) {
      // The east bridge received the west bridge's copy after the prediction.
      const accepted = step.observerId === portId('east-bridge');
      example(location + ' compact C06 ' + trace.caseId + ' keeps only ' + step.observerId, accepted ? null : 'relationship', accepted ? '' : path, city => {
        const { journal } = location === 'active' ? city.activeRun : city.archivedRuns[0]!;
        const { roomId, profileId, caseId, attempt, configurationRevision } = trace;
        const context = { roomId, profileId, caseId, attempt, configurationRevision, observerId: step.observerId };
        Object.assign(journal.evidence[0]!, context, {
          stepId: step.stepId, tick: step.tick, fields: { ingressPortId: step.ingressPortId }, result: step.reason,
        });
        if (trace === indexedTrace) Object.assign(journal.evidence[0]!, { traceIndex: step.traceIndex });
        Object.assign(journal.hypotheses[0]!, context, { nextIndex: 1 });
      });
    }
  }
  example(location + ' C03 send disagrees with the explicit trace index', 'relationship', journalPath + '/evidence', city => {
    const { journal } = location === 'active' ? city.activeRun : city.archivedRuns[0]!;
    Object.assign(journal.evidence[0]!, { traceIndex: 1 });
  });
  example(location + ' C06 receiving bridge cannot claim a third hop', 'relationship', journalPath + '/evidence', city => {
    const { journal } = location === 'active' ? city.activeRun : city.archivedRuns[0]!;
    const { roomId, profileId, caseId, configurationRevision } = tagbridgeTrace;
    const step = tagbridgeTrace.steps[1]!;
    Object.assign(journal.evidence[0]!, { roomId, profileId, caseId, configurationRevision,
      stepId: step.stepId, tick: step.tick, observerId: step.observerId, traceIndex: 2 });
  });
  for (const room of ['spec002:C09', 'spec002:C11', 'spec002:C03']) {
    example(location + ' C03 prediction cites ' + (room === 'spec002:C03' ? 'a prior C03 send' : room), 'relationship', path, city => {
      const { journal } = location === 'active' ? city.activeRun : city.archivedRuns[0]!;
      const prediction = journal.hypotheses[0]!;
      prediction.assessment.evidenceId = journal.evidence.find(receipt => receipt.roomId === room)!.id;
      if (room === 'spec002:C03') prediction.nextIndex = 1; // Pinned after the first send.
    });
  }
}
for (const [field, value] of Object.entries({
  roomId: 'spec002:C02', observerId: 'spec002:Cedar', profileId: 'spec002:other-profile',
  caseId: 'spec002:other-case', configurationRevision: 2, attempt: 2,
})) {
  example('only the assessment ' + field + ' differs', 'relationship', active + '/journal/hypotheses', city => {
    city.activeRun.attempt = 2;
    Object.assign(city.activeRun.journal.hypotheses[0]!, { [field]: value });
  });
}
example('a played C03 reply still supports its prediction after retry and retirement', null, '', city => {
  const exchange = createAddressExchange(), notebook = createExchangeNotebook(exchange);
  exchange.send('A');
  notebook.pin('The reply should leave p1.');
  exchange.send('B');
  const reply = notebook.receipts()[1]!;
  if (!notebook.assess(0, reply.key, 'supports')) throw new Error('Expected the notebook to accept the reply.');
  exchange.retry();

  const { journal } = city.archivedRuns[0]!;
  const prediction = notebook.hypotheses[0]!;
  Object.assign(journal.hypotheses[0]!, prediction.context, {
    text: prediction.text, nextIndex: prediction.nextIndex,
    assessment: { evidenceId: id(110), interpretation: prediction.result!.interpretation },
  });
  Object.assign(journal.evidence[0]!, reply.context, {
    id: id(110), stepId: reply.step.stepId, tick: reply.step.tick,
    fields: { observedEgress: reply.step.egress.map(copy => copy.portId) }, result: reply.step.reason,
    stale: true, staleReason: 'The clerk retired the earlier attempt.',
  });
});
example('a later clock value on the opening C03 receipt cannot make it a later send', 'relationship', active + '/journal/evidence', city => {
  city.activeRun.journal.evidence[0]!.tick = 5;
  city.activeRun.journal.hypotheses[0]!.nextIndex = 1;
});
for (const hasPriorStep of [false, true]) {
  const name = hasPriorStep ? 'second C09 step at the same tick' : 'first C09 step after an unrelated trace';
  example(name, hasPriorStep ? null : 'relationship', hasPriorStep ? '' : active + '/journal/hypotheses', city => {
    const { journal } = city.activeRun;
    const receipt = journal.evidence[1]!;
    if (hasPriorStep) {
      journal.evidence.splice(1, 0, { ...receipt, id: id(211), stepId: 'first-report', observerId: 'spec002:Birch' });
    }
    const prediction = journal.hypotheses[0]!;
    Object.assign(prediction, { roomId: receipt.roomId, observerId: receipt.observerId,
      profileId: receipt.profileId, caseId: receipt.caseId, configurationRevision: receipt.configurationRevision, nextIndex: 1 });
    prediction.assessment.evidenceId = receipt.id;
  });
}
example('duplicate outcome', 'relationship', '/outcomeHistory', (_city, _records, campaign) => { campaign.outcomeHistory.push(campaign.outcomeHistory.at(-1)!); });
example('removed historical outcome', 'relationship', '/outcomeHistory', (_city, _records, campaign) => { campaign.outcomeHistory.splice(2, 1); });
example('outcomes in reversed run order', 'relationship', '/outcomeHistory', (_city, _records, campaign) => {
  campaign.outcomeHistory.push(...campaign.outcomeHistory.splice(2).reverse());
});
example('outcome links another verdict', 'relationship', '/outcomeHistory', (_city, _records, campaign) => { campaign.outcomeHistory.at(-1)!.operationId = id(105); });
example('unknown city position', 'safe-state', active + '/safePositionId', city => { city.activeRun.safePositionId = 'spec002:C12.roof'; });
example('known city entry in wrong room', 'safe-state', active + '/safePositionId', city => { city.activeRun.roomId = 'spec002:C01'; });
example('wrong Underworld position', 'safe-state', '/episodes/spec001/position', (_city, _records, campaign) => {
  campaign.episodes.spec001.position.safePositionId = 'spec001:R11.preparation';
});

// The same owning adventure, before and after a completed replay. T042/T047 own the transition.
const prior = maximum.episodes.spec002;
const former = prior.activeRun;
const fresh = { ...structuredClone(minimum.episodes.spec002.activeRun), runId: id(3) };
const replayRecords = recognized();
const replayAuthority = { ...replayRecords, activeRun: { runId: id(3), choices: open() },
  archivedRuns: [...replayRecords.archivedRuns, replayRecords.activeRun] };
const retired = { runId: former.runId, choices: former.choices, journal: former.journal, achievementIds: former.achievementIds };
const replay = { ...maximum, episodes: { ...maximum.episodes, spec002: { activeRun: fresh, archivedRuns: [...prior.archivedRuns, retired] } } };
{
  const campaign = structuredClone(replay);
  const run = campaign.episodes.spec002.activeRun;
  const achievement = 'spec002:ACH-two-byte-letter';
  expect(retired.achievementIds).toContain(achievement);
  for (const visits of [[], ['spec002:C01']]) {
    Object.assign(run.journal, { mapRoomIds: visits });
    pairedChange('two-byte replay award at C01 with ' + visits.length + ' visits', campaign, replayAuthority,
      active + '/achievementIds', candidate => { Object.assign(candidate.episodes.spec002.activeRun, { achievementIds: [achievement] }); });
  }
  Object.assign(run.journal, { mapRoomIds: ['spec002:C01', 'spec002:C02'] });
  run.roomId = 'spec002:C02';
  run.safePositionId = 'spec002:C02.entry';
  add('two-byte replay award before stamping the ticket', null, '', JSON.stringify(campaign), replayAuthority);
  Object.assign(run, { achievementIds: [achievement] });
  add('Foundry visit alone claims the two-byte award', 'relationship', active + '/achievementIds', JSON.stringify(campaign), replayAuthority);
  Object.assign(run, { completedObjectiveIds: ['spec002:O01'] });
  add('two-byte replay award earned at C02', null, '', JSON.stringify(campaign), replayAuthority);
  run.roomId = 'spec002:C01';
  run.safePositionId = 'spec002:C01.entry';
  add('two-byte replay award on return to C01', null, '', JSON.stringify(campaign), replayAuthority);
}
pairedChange('Hall Continue on a fresh C01 replay with two archived verdicts', replay, replayAuthority, active + '/safeState', candidate => {
  candidate.episodes.spec002.activeRun.safeState = 'safe-continue';
});
{
  const campaign = structuredClone(replay);
  const run = campaign.episodes.spec002.activeRun;
  const ch04 = campaign.player.recruits.find(recruit => recruit.characterId === 'spec001:CH04')!;
  const moth = former.recruits[0]!;
  Object.assign(run.journal, { mapRoomIds: ['spec002:C01'] });
  const record = (name: string, valid: boolean) =>
    add('replay roster ' + name, valid ? null : 'relationship', valid ? '' : '/player/recruits', JSON.stringify(campaign), replayAuthority);
  record('keeps the earned CH04 abilities', true);
  const earned = [...ch04.abilityIds];
  ch04.abilityIds[1] = moth.abilityIds[0]!;
  record('attributes the retired Moth ability to CH04', false);
  ch04.abilityIds = earned;
  Object.assign(ch04, { progressFlags: moth.progressFlags });
  record('attributes the retired moved-entry flag to CH04', false);
  ch04.progressFlags = [];
  ch04.level = 1;
  record('grants the second CH04 ability at level one', false);
  ch04.abilityIds = [earned[0]!];
  record('keeps the level-one CH04 ability', true);
  ch04.level = 2;
  record('omits the earned ability at level two', false);
  ch04.abilityIds = [...earned].reverse();
  record('keeps both abilities in reverse order', true);
  ch04.level = 3;
  record('exceeds the CH04 maximum level', false);
}
{
  const campaign = structuredClone(replay);
  const run = campaign.episodes.spec002.activeRun;
  const visits = ['spec002:C01', 'spec002:C02', 'spec002:C03', 'spec002:C04', 'spec002:C05', 'spec002:C06'];
  const record = (name: string, count: number, journal: object, issue?: 'evidence' | 'hypotheses') => {
    Object.assign(run.journal, { mapRoomIds: visits.slice(0, count), evidence: [], hypotheses: [] }, journal);
    add('replay journal ' + name, issue ? 'relationship' : null, issue ? active + '/journal/' + issue : '',
      JSON.stringify(campaign, null, 2), replayAuthority);
  };
  const receipt = (trace: ReceiptTrace, index: number) => {
    const { roomId, profileId, caseId, attempt, configurationRevision } = trace;
    const { stepId, tick, observerId, ingressPortId, reason } = trace.steps[index]!;
    return { id: id(330), roomId, profileId, caseId, attempt, configurationRevision, observerId, stepId, tick,
      fields: { ingressPortId }, result: reason, stale: false, staleReason: null };
  };
  const foundry = receipt(customsTrace, 0);
  run.configurationRevision = foundry.configurationRevision;
  record('keeps the played Foundry receipt at C02', 2, { evidence: [foundry] });
  for (const roomId of ['spec002:C01', 'spec001:R06']) {
    record('labels the Foundry receiver receipt ' + roomId, 1, { evidence: [{ ...foundry, roomId }] }, 'evidence');
  }
  const bench = { ...foundry, roomId: crossRealm.X1.physicalStation.room, observerId: 'spec002:customs-bench',
    stepId: 'measure-customs', fields: { carrier: ticket.carrier }, result: ticket.measure() };
  record('keeps the C01 bench reading before visiting C02', 1, { evidence: [bench] });
  record('labels the played frame step as a bench measurement', 1,
    { evidence: [{ ...foundry, roomId: bench.roomId, observerId: bench.observerId }] }, 'evidence');

  const { roomId, profileId, caseId, attempt, configurationRevision } = coldQuay;
  const prediction = { id: id(331), roomId, profileId, caseId, attempt, configurationRevision,
    observerId: coldQuay.steps[0]!.observerId, nextIndex: 0, text: 'Which port will carry the reply?', assessment: null };
  run.configurationRevision = configurationRevision;
  record('keeps the unassessed Quay prediction after visiting C04', 4, { hypotheses: [prediction] });
  record('labels the unassessed Quay prediction C01 before visiting C04', 1,
    { hypotheses: [{ ...prediction, roomId: visits[0] }] }, 'hypotheses');
  const reply = receipt(opening, 1);
  record('keeps the authored MAC reply at the Exchange', 3, { evidence: [reply] });
  record('attributes the MAC reply to the Quay observer', 3,
    { evidence: [{ ...reply, observerId: prediction.observerId }] }, 'evidence');
  record('assigns the MAC reply to an unknown case', 3,
    { evidence: [{ ...reply, caseId: 'spec002:unknown-reply' }] }, 'evidence');

  const bridge = receipt(tagbridgeTrace, 1);
  run.configurationRevision = bridge.configurationRevision;
  record('Tagbridge receipt at C06', 6, { evidence: [bridge] });
  for (const roomId of ['spec002:C05', 'spec001:R06']) {
    record('Tagbridge labeled ' + roomId, 5, { evidence: [{ ...bridge, roomId }] }, 'evidence');
  }
}
{
  const campaign = structuredClone(replay);
  const run = campaign.episodes.spec002.activeRun;
  // Use a distinct observation ID so the archived Exchange visit cannot cause a duplicate-ID rejection.
  const observation = { ...former.journal.evidence[0]!, id: id(301), stale: false, staleReason: null };
  for (const [stage, visits] of [
    ['before discovery', []], ['on first C01 discovery', ['spec002:C01']],
  ] as const) {
    Object.assign(run.journal, { mapRoomIds: visits });
    pairedChange('Exchange observation on replay ' + stage, campaign, replayAuthority, active + '/journal/mapRoomIds', candidate => {
      Object.assign(candidate.episodes.spec002.activeRun.journal, { evidence: [observation] });
    });
  }
  Object.assign(run.journal, { evidence: [observation], mapRoomIds: ['spec002:C01', 'spec002:C02', 'spec002:C03'] });
  run.configurationRevision = observation.configurationRevision;
  add('Exchange observation on replay after visiting C03 and returning to C01', null, '', JSON.stringify(campaign), replayAuthority);
}
{
  const campaign = structuredClone(replay);
  Object.assign(campaign.episodes.spec002.activeRun.journal, { mapRoomIds: ['spec002:C01'] });
  const moth = former.recruits[0]!.characterId;
  pairedChange('retired Ledger Moth occupies an active party place on fresh C01 replay', campaign, replayAuthority,
    '/player/activeAllyIds', candidate => { candidate.player.activeAllyIds[1] = moth; });
  const recruited = structuredClone(maximum);
  recruited.player.activeAllyIds[1] = moth;
  add('Ledger Moth from the active run joins a permanent ally', null, '', JSON.stringify(recruited), recognized());
}
{
  const moth = former.recruits[0]!;
  for (const roster of ['permanent', 'run'] as const) {
    for (const assigned of [false, true]) {
      const campaign = structuredClone(replay);
      const run = campaign.episodes.spec002.activeRun;
      Object.assign(run.journal, { mapRoomIds: ['spec002:C01'] });
      if (roster === 'permanent') Object.assign(campaign.player, { recruits: [...campaign.player.recruits, moth] });
      else Object.assign(run, { recruits: [moth] });
      if (assigned) campaign.player.activeAllyIds[1] = moth.characterId;
      add(`copied Ledger Moth in ${roster}, ${assigned ? 'assigned' : 'idle'}`,
        'relationship', roster === 'permanent' ? '/player/recruits' : active + '/recruits', JSON.stringify(campaign), replayAuthority);
    }
  }
  example('Ledger Moth at a discovered Exchange without the moved-entry finding', 'relationship', active + '/recruits', city => {
    city.activeRun.recruits[0]!.progressFlags = [];
  });
  add('level-two Ledger Moth keeps the earned comparison', null, '', JSON.stringify(maximum), recognized());
  example('Ledger Moth carries a CH04 ability', 'relationship', active + '/recruits', (city, _records, campaign) => {
    const ch04 = campaign.player.recruits.find(recruit => recruit.characterId === 'spec001:CH04')!;
    city.activeRun.recruits[0]!.abilityIds = [ch04.abilityIds[0]!];
  });
  example('level-one Ledger Moth claims the earned comparison', 'relationship', active + '/recruits', city => {
    city.activeRun.recruits[0]!.level = 1;
  });
  example('level-one Ledger Moth before the earned comparison', null, '', city => {
    Object.assign(city.activeRun.recruits[0]!, { level: 1, abilityIds: [] });
  });
  example('permanent Underworld recruit misplaced in the city roster', 'relationship', active + '/recruits', (city, _records, campaign) => {
    city.activeRun.recruits.push(campaign.player.recruits.pop()!);
  });
  example('duplicate permanent recruit', 'relationship', '/player/recruits', (_city, _records, campaign) => {
    campaign.player.recruits.push(campaign.player.recruits[0]!);
  });
  example('duplicate earned Ledger Moth', 'relationship', active + '/recruits', city => {
    city.activeRun.recruits.push(city.activeRun.recruits[0]!);
  });
}
{
  const campaign = structuredClone(replay);
  const run = campaign.episodes.spec002.activeRun;
  const exchange = createAddressExchange(), notebook = createExchangeNotebook(exchange);
  if (!notebook.pin('Which doors will carry the first letter?')) throw new Error('Expected a pinned Exchange prediction');
  exchange.send('A');
  const played = notebook.receipts()[0]!, pin = notebook.hypotheses[0]!;
  const observation = { ...played.context, id: id(320), stepId: played.step.stepId, tick: played.step.tick,
    fields: { observedEgress: played.step.egress.map(copy => copy.portId) }, result: played.step.reason,
    stale: false, staleReason: null };
  const prediction = { ...pin.context, id: id(321), nextIndex: pin.nextIndex, text: pin.text, assessment: null };
  run.configurationRevision = observation.configurationRevision;
  Object.assign(run.journal, { mapRoomIds: ['spec002:C01'] });
  for (const roomId of ['spec002:C01', 'spec001:R06']) {
    Object.assign(run.journal, { evidence: [{ ...observation, roomId }] });
    add('played Exchange bell labeled ' + roomId, 'relationship', active + '/journal/evidence',
      JSON.stringify(campaign), replayAuthority);
  }
  Object.assign(run.journal, { evidence: [], hypotheses: [prediction] });
  add('unassessed Exchange prediction before C03 discovery on replay', 'relationship', active + '/journal/mapRoomIds',
    JSON.stringify(campaign), replayAuthority);
  Object.assign(run.journal, { mapRoomIds: ['spec002:C01', 'spec002:C02', 'spec002:C03'] });
  add('unassessed Exchange prediction after C03 discovery on replay', null, '', JSON.stringify(campaign), replayAuthority);
  Object.assign(run.journal, { hypotheses: [{ ...prediction, roomId: 'spec002:C01' }] });
  add('unassessed Exchange prediction relabeled as discovered C01', 'relationship', active + '/journal/hypotheses',
    JSON.stringify(campaign), replayAuthority);
}
{
  const campaign = structuredClone(maximum), records = recognized();
  beforeVerdict(campaign.episodes.spec002, records, campaign);
  const journal = campaign.episodes.spec002.archivedRuns[0]!.journal;
  const { roomId, profileId, caseId, attempt, configurationRevision } = coldQuay;
  Object.assign(journal.hypotheses[0]!, { roomId, profileId, caseId, attempt, configurationRevision,
    observerId: coldQuay.steps[0]!.observerId, nextIndex: 0, assessment: null });
  pairedChange('retired Quay prediction needs its own discovery', campaign, records, archive + '/0/journal/mapRoomIds', candidate => {
    const archived = candidate.episodes.spec002.archivedRuns[0]!.journal;
    archived.mapRoomIds = archived.mapRoomIds.filter(room => room !== roomId);
  });
}
function replayMap(name: string, room: string, visits: string[], valid: boolean) {
  const run = { ...fresh, roomId: 'spec002:' + room, safePositionId: 'spec002:' + room + '.entry',
    journal: { ...fresh.journal, mapRoomIds: visits.map(id => 'spec002:' + id) } };
  const city = { ...replay.episodes.spec002, activeRun: run };
  const raw = JSON.stringify({ ...replay, episodes: { ...replay.episodes, spec002: city } }, null, 2);
  add('discovery map ' + name, valid ? null : 'relationship', valid ? '' : active + '/journal/mapRoomIds', raw, replayAuthority);
}
for (const room of ['C02', 'C03', 'C04', 'C05', 'C06', 'C07', 'C08', 'C09', 'C10', 'C11', 'C12']) {
  replayMap('with only ' + room, room, [room], false);
  replayMap('with only C01 and ' + room, room, ['C01', room], room === 'C02');
}
replayMap('at a reachable room with a disconnected Ferry and Hall', 'C02', ['C01', 'C02', 'C10', 'C11'], false);
replayMap('returning to Customs with an unreachable Postern', 'C01', ['C12', 'C01'], false);
// Discovery is a set. Each route reaches the Postern and permits backtracking with the same visits.
for (const route of [
  ['C01', 'C02', 'C03', 'C04', 'C06', 'C07', 'C09', 'C10', 'C11', 'C12'],
  ['C01', 'C02', 'C03', 'C05', 'C06', 'C08', 'C09', 'C11', 'C12'],
]) {
  for (const room of ['C12', 'C06', 'C01']) {
    replayMap('via ' + route[3] + ' resuming at ' + room, room, [...route].reverse(), true);
  }
}
for (const [stage, visits, validRooms, invalidRooms] of [
  ['before first visit', [], ['C01'], ['C02', 'C11', 'C12']],
  ['on arrival', ['C01'], ['C01'], ['C02', 'C11', 'C12']],
  ['returning from the Exchange', ['C01', 'C02', 'C03'], ['C02', 'C01'], ['C11', 'C12']],
] as const) {
  const campaign = structuredClone(replay);
  const run = campaign.episodes.spec002.activeRun;
  Object.assign(run.journal, { mapRoomIds: visits.map(room => 'spec002:' + room) });
  for (const room of [...validRooms, ...invalidRooms]) {
    run.roomId = 'spec002:' + room;
    run.safePositionId = run.roomId + '.entry';
    const valid = validRooms.some(allowed => allowed === room);
    add(`unsigned replay anchor ${stage} at ${room}`, valid ? null : 'relationship',
      valid ? '' : active + '/journal/mapRoomIds', JSON.stringify(campaign, null, 2), replayAuthority);
  }
}
for (const [stage, snapshot, authority, visits] of [
  ['before first entry', minimum, unsigned, []],
  ['after replay', replay, replayAuthority, []],
  ['on first C01 discovery after replay', replay, replayAuthority, ['spec002:C01']],
] as const) {
  const campaign = structuredClone(snapshot);
  const run = campaign.episodes.spec002.activeRun;
  Object.assign(run.journal, { mapRoomIds: visits });
  const name = 'lesson visits ' + stage;
  add(name + ' with no completed objectives', null, '', JSON.stringify(campaign, null, 2), authority);
  for (const objective of docketPrerequisites) {
    Object.assign(run, { completedObjectiveIds: [objective] });
    add(name + ' claiming only ' + objective, 'relationship', active + '/journal/mapRoomIds', JSON.stringify(campaign), authority);
  }
}
// Return to Customs after each lesson in the new run, leaving its two retired verdicts intact.
{
  const campaign = structuredClone(replay);
  const run = campaign.episodes.spec002.activeRun;
  const visits: string[] = [], objectives: string[] = [];
  for (const [objective, rooms] of [
    ['spec002:O01', ['spec002:C01', 'spec002:C02']],
    ['spec002:O02', ['spec002:C03']],
    ['spec002:O04', ['spec002:C05', 'spec002:C06']],
    ['spec002:O03', ['spec002:C04']],
    ['spec002:O05', ['spec002:C07', 'spec002:C09']],
  ] as const) {
    objectives.push(objective);
    visits.push(...rooms);
    Object.assign(run, { completedObjectiveIds: objectives });
    Object.assign(run.journal, { mapRoomIds: visits });
    const name = 'lesson visits on returning to C01 after ' + objective;
    add(name, null, '', JSON.stringify(campaign, null, 2), replayAuthority);
    for (const room of rooms) {
      const candidate = structuredClone(campaign);
      Object.assign(candidate.episodes.spec002.activeRun.journal, { mapRoomIds: visits.filter(id => id !== room) });
      add(name + ' missing ' + room, 'relationship', active + '/journal/mapRoomIds', JSON.stringify(candidate), replayAuthority);
    }
  }
}
pairedChange('equipment reset before entering the city', minimum, unsigned, active + '/issuedInventory', candidate => {
  Object.assign(candidate.episodes.spec002.activeRun, { issuedInventory: [portMirror] });
});
pairedChange('equipment reset at C01 after replay', replay, replayAuthority, active + '/issuedInventory', candidate => {
  Object.assign(candidate.episodes.spec002.activeRun, { issuedInventory: [portMirror] });
});
{
  const campaign = structuredClone(replay);
  const run = campaign.episodes.spec002.activeRun;
  Object.assign(run.journal, { mapRoomIds: ['spec002:C01'] });
  pairedChange('equipment reset after recording the C01 arrival', campaign, replayAuthority, active + '/issuedInventory', candidate => {
    Object.assign(candidate.episodes.spec002.activeRun, { issuedInventory: [portMirror] });
  });
  // A later loan belongs to this unsigned run, including on a return to Customs.
  Object.assign(run.journal, { mapRoomIds: ['spec002:C01', 'spec002:C02', 'spec002:C03', 'spec002:C04', 'spec002:C06', 'spec002:C07'] });
  Object.assign(run, { issuedInventory: [portMirror], completedObjectiveIds: ['spec002:O01', 'spec002:O02', 'spec002:O03'] });
  for (const room of ['spec002:C07', 'spec002:C01']) {
    run.roomId = room;
    run.safePositionId = room + '.entry';
    add('equipment reset permits a later loan at ' + room, null, '', JSON.stringify(campaign), replayAuthority);
  }
}
const signedWithLoan = structuredClone(maximum);
signedWithLoan.episodes.spec002.activeRun.issuedInventory.push(portMirror);
pairedChange('port mirror moved from the signed run to permanent inventory', signedWithLoan, recognized(), '/player/inventory', candidate => {
  const run = candidate.episodes.spec002.activeRun;
  run.issuedInventory = run.issuedInventory.filter(item => item.itemId !== portMirror.itemId);
  candidate.player.inventory.push(portMirror);
});
pairedChange('port mirror retained in permanent inventory after C01 replay', replay, replayAuthority, '/player/inventory', candidate => {
  candidate.player.inventory.push(portMirror);
});
add('recognized fresh C01 run with both old verdicts', null, '', JSON.stringify(replay), replayAuthority);
pairedChange('docket item carried into unsigned C01 after replay', replay, replayAuthority, active + '/issuedInventory', candidate => {
  Object.assign(candidate.episodes.spec002.activeRun, { issuedInventory: former.issuedInventory });
});
pairedChange('docket item carried into C01 as permanent equipment', replay, replayAuthority, '/player/inventory', candidate => {
  candidate.player.inventory.push(docketItem);
});
add('old snapshot submitted after replay', 'relationship', active + '/runId', JSON.stringify(maximum), replayAuthority);
replay.episodes.spec002.archivedRuns.reverse();
add('retired runs reordered', 'relationship', archive + '/0/runId', JSON.stringify(replay), replayAuthority);

describe('provisional campaign choice policy in TypeScript and PHP', () => {
  const validator = new SaveValidator([]);
  let php: [boolean, string | null, string, boolean, boolean][];
  beforeAll(() => {
    const program = [
      'require "server/vendor/autoload.php"; require "server/src/SaveValidator.php";',
      '$validator = new NetworkQuest\\SaveValidator([]); $rows = [];',
      'while (($line = fgets(STDIN)) !== false) {',
      '$case = json_decode($line, flags: JSON_THROW_ON_ERROR);',
      '$r = $validator->validateCampaignChoices($case->raw, $case->authority);',
      '$rows[] = [$r->ok, $r->code, $r->path, $r->provisional, $r->candidateJson === ($r->ok ? $case->raw : null)]; }',
      'echo json_encode([PHP_VERSION, $rows], JSON_THROW_ON_ERROR);',
    ].join('\n');
    const runner = spawnSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d', 'auto_prepend_file=', '-d', 'auto_append_file=', '-r', program], {
      input: cases.map(({ raw, authority }) => JSON.stringify({ raw, authority })).join('\n'), encoding: 'utf8',
      env: { LANG: 'C', LC_ALL: 'C' }, timeout: 30000,
    });
    expect(runner.status, runner.stderr).toBe(0);
    const [version, rows] = JSON.parse(runner.stdout);
    expect(version).toBe('8.4.28');
    expect(rows).toHaveLength(cases.length);
    php = rows;
  }, 35000);
  it.each(cases.map((c, index) => ({ ...c, index })))('$name', ({ raw, authority, code, path, index }) => {
    const actual = validator.validateCampaignChoices(Buffer.from(raw), authority);
    const expected = [code === null, code, path, true, true];
    const client = [actual.ok, actual.ok ? null : actual.code, actual.ok ? '' : actual.path, actual.provisional,
      actual.ok ? actual.json === raw : !('candidate' in actual) && !('json' in actual)];
    expect({ client, php: php[index] }).toEqual({ client: expected, php: expected });
  });
  it('ships byte-identical policy inputs for the two deployments', () => {
    expect(readFileSync('src/services/campaign-policy.generated.json')).toEqual(readFileSync('server/content/campaign-policy.generated.json'));
  });
  it('matches independent source sightings through the ten-tick Exchange expiry', () => {
    const { states, rules } = campaignPolicy.exchangeBells;
    const lifetime = exchangeRoom.dynamicLifetimeTicks;
    const visited = new Set<number>();
    function check(history: string, state: number) {
      const tick = history.length;
      // lastIndexOf measures the age since each bell last rang, independent of the replayed register.
      const rows = Object.entries(exchangeRoom.stations).flatMap(([label, station]) => {
        const last = history.lastIndexOf(label), age = tick - 1 - last;
        return last >= 0 && age < lifetime ? [{ vlan: 10, mac: station.mac, port: station.portId, age }] : [];
      });
      const register = states[state]!;
      expect(register.rows).toEqual(rows);
      visited.add(state);
      if (tick === lifetime + 2) return;
      for (const sender of ['A', 'B'] as const) {
        const receiver = sender === 'A' ? 'B' : 'A';
        const transitions = register.sends.filter(send => rules[send.rule]!.direction === sender + '-to-' + receiver);
        expect(transitions).toHaveLength(1);
        const { rule, next } = transitions[0]!;
        const last = history.lastIndexOf(receiver);
        const known = last >= 0 && tick - last < lifetime;
        const ports = [exchangeRoom.stations[receiver].portId];
        if (!known) ports.push(portId('p5'));
        expect(rules[rule]!.results).toContain(known ? 'forward-unicast' : 'flood-unknown-unicast');
        expect([...rules[rule]!.observedEgress].sort()).toEqual(ports.sort());
        check(history + sender, next);
      }
    }
    check('', 0);
    expect(visited.size).toBe(states.length);
  });
  it('keeps the released writer on the Underworld version', () => {
    expect(validator.validateNewWrite(Buffer.from(minimal))).toMatchObject({ ok: false, code: 'schema' });
  });
});

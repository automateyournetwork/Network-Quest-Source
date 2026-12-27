// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import { buildWildernessPolicy } from './wilderness-save-policy.ts';
import campaign from '../specs/002-data-link-iron-city/contracts/save-v2.schema.json' with { type: 'json' };
import cast from '../content/spec002/characters.json' with { type: 'json' };
import city from '../content/spec002/catalog.json' with { type: 'json' };
import walkEdges from '../content/spec002/walk-edges.json' with { type: 'json' };
import threshold from '../content/spec002/rooms/C01.json' with { type: 'json' };
import foundry from '../content/spec002/rooms/C02.json' with { type: 'json' };
import exchange from '../content/spec002/rooms/C03.json' with { type: 'json' };
import topologies from '../content/spec002/topologies.json' with { type: 'json' };
import quay from '../content/spec002/quay-neighbors.json' with { type: 'json' };
import underworld from '../src/state/migrations/spec001-1.0.0.json' with { type: 'json' };
import tickets from '../tests/fixtures/spec002/cross-realm.json' with { type: 'json' };
import discoveryDeck from '../tests/fixtures/spec002/discovery-guards.json' with { type: 'json' };
import macLearning from '../tests/fixtures/spec002/mac-learning.json' with { type: 'json' };
import octets from '../tests/fixtures/spec002/ethernet-octets.json' with { type: 'json' };
import neighbors from '../tests/fixtures/spec002/neighbor-resolution.json' with { type: 'json' };
import treeEvents from '../tests/fixtures/spec002/tree-events.json' with { type: 'json' };
import tagbridge from '../tests/fixtures/spec002/vlan-trunks.json' with { type: 'json' };
import { capture, entry, portId, tagScenario } from '../tests/fixtures/spec002/tagbridge.ts';
import { exchangeTrace, row } from '../tests/fixtures/spec002/exchange.ts';
import { replayLinkTrace, type LinkTraceStep } from '../src/domain/link-trace.ts';
import { resolveQuayDelivery, type NeighborRow } from '../src/domain/neighbor-resolution.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = 'server/content/save-policy.generated.json';

/** Build-time only. Never opens a listener, loads project Vite config or reads .env files. */
async function policyLoader() {
  const loader = await createServer({ root, configFile: false, envDir: false, appType: 'custom', logLevel: 'silent',
    server: { middlewareMode: true, watch: null, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } });
  if (loader.httpServer !== null) {
    await loader.close();
    throw new Error('Policy loader unexpectedly created an HTTP server');
  }
  return loader;
}

export async function saveContentPolicyArtifact(): Promise<string> {
  const loader = await policyLoader();
  try {
    const content = await loader.ssrLoadModule('/src/app/content.ts') as typeof import('../src/app/content');
    const bridge = await loader.ssrLoadModule('/src/app/save-policy.ts') as typeof import('../src/app/save-policy');
    const { registry, world } = content.loadIntroductionContent();
    const policy = bridge.introductionSavePolicy(registry, world);
    const paths = [...new Set(['content/spec001/world.json', 'content/spec001/sources.json', 'content/spec002/catalog.json',
      'content/spec007/catalog.json', 'src/content/wilderness-catalog.ts',
      ...world.documents.map(document => document.path), 'content/schemas/content.schema.json',
      'src/app/content.ts', 'src/app/save-policy.ts', 'src/content/registry.ts', 'src/services/save-validator.ts',
      'src/state/notebook.ts', 'src/content/maintenance-record.ts', 'src/content/optional-maintenance.ts', 'src/state/optional-maintenance.ts', 'src/content/optional-activities.ts', 'src/content/optional-symbol-loom.ts', 'src/content/optional-optical-bench.ts', 'src/state/optional-optical-bench.ts', 'src/state/optional-activities.ts', 'src/state/optional-power-audit.ts', 'src/state/optional-radio-diary.ts', 'src/content/optional-radio-diary.ts', 'src/state/conditions.ts', 'src/state/party.ts', 'src/state/objective-history.ts', 'src/domain/copper.ts', 'docs/evidence/spec001/rule-source-review.md',
      'src/state/objectives.ts', 'src/state/copper-scenario.ts', 'src/state/fiber-scenario.ts', 'src/state/radio-scenario.ts', 'src/state/equipment-scenarios.ts', 'src/state/repair-plan.ts', 'src/state/repair-handover.ts', 'src/state/outcomes.ts',
      'src/domain/optics.ts', 'src/domain/radio.ts', 'src/domain/power.ts', 'src/domain/capabilities.ts', 'src/domain/packet-journey.ts',
      'src/services/recruit-policy.ts', 'tools/generate-save-content-policy.ts'])].sort();
    // All paths come from trusted validated project content; no filesystem/account selector.
    const inputs = Object.fromEntries(await Promise.all(paths.map(async path => [path, createHash('sha256').update(await readFile(resolve(root, path))).digest('hex')])));
    return JSON.stringify({ formatVersion: 1, scope: 'authored-spec001-twelve-room-gameplay',
      provenance: { generator: 'tools/generate-save-content-policy.ts', ruleIds: ['PHY03', 'PHY04', 'PHY05', 'PHY06', 'PHY07', 'PHY08', 'PHY09', 'PHY10', 'PHY11', 'STATE01', 'STATE03', 'STATE04'],
        sourceIds: ['S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08', 'S09', 'S10', 'S11', 'S12', 'S13'],
        caseIds: ['T01', 'T02', 'T04', 'T05', 'T06', 'T07', 'T08', 'T09', 'T10', 'T11', 'T12', 'T13', 'T15', 'T16', 'B-COPPER-100', 'B-COPPER-OVER', 'B-OPT-MAX', 'B-OPT-OVER', 'B-OPT-RESERVE', 'B-RADIO-20', 'B-RADIO-BELOW', 'B-RADIO-PATH', 'C-E01', 'B-ENDPOINT'], inputs },
      policies: [policy] }, null, 2) + '\n';
  } finally { await loader.close(); }
}

function relativeRows(database: LinkTraceStep['databaseAfter'], tick: number) {
  return database.rows.map(row => {
    if (row.kind !== 'dynamic') throw new Error('Expected a dynamic forwarding row at ' + database.bridgeId);
    return { vlan: row.vid, mac: row.mac, port: row.portId, age: tick - row.lastSeenTick };
  }).sort((a, b) => a.mac.localeCompare(b.mac));
}

// Explore both sends from each distinct played register. Relative ages let the
// same register describe a later tick, including the exact expiry boundary.
async function exchangeBellRules() {
  const loader = await policyLoader();
  try {
    const { createAddressExchange } = await loader.ssrLoadModule('/src/domain/address-exchange.ts') as typeof import('../src/domain/address-exchange');
    type Station = keyof typeof exchange.stations;
    type Row = { vlan: number; mac: string; port: string; age: number };
    const histories: Station[][] = [[]];
    const states: { rows: Row[]; sends: { rule: number; next: number }[] }[] = [{ rows: [], sends: [] }];
    const registers = new Map([['[]', 0]]);
    const rules = [];
    const ruleIds = new Map<string, number>();
    for (const [index, history] of histories.entries()) {
      for (const sender of ['A', 'B'] as const) {
        const session = createAddressExchange();
        for (const prior of history) session.send(prior);
        const trace = session.send(sender);
        if (trace.kind !== 'link-trace') throw new Error(trace.reason);
        const step = trace.steps.at(-1)!;
        const rows = relativeRows(step.databaseAfter, step.tick);
        const key = JSON.stringify(rows);
        let next = registers.get(key);
        if (next === undefined) {
          next = states.length;
          registers.set(key, next);
          states.push({ rows, sends: [] });
          histories.push([...history, sender]);
        }
        const decision = step.events.at(-1)!;
        const results = [step.reason, decision];
        // The frozen v2 journal also spells the opening decision this way.
        if (decision === 'flood-unknown-unicast') results.push('unknown-unicast-flood');
        const receiver = sender === 'A' ? 'B' : 'A';
        const rule = { direction: `${sender}-to-${receiver}`, source: exchange.stations[sender].mac,
          destination: exchange.stations[receiver].mac, ingressPortId: exchange.stations[sender].portId,
          admitVid: step.classifiedVlan!.vid, results, observedEgress: step.egress.map(copy => copy.portId),
          ...captureChecksums(step) };
        const ruleKey = JSON.stringify(rule);
        let ruleId = ruleIds.get(ruleKey);
        if (ruleId === undefined) {
          ruleId = rules.push(rule) - 1;
          ruleIds.set(ruleKey, ruleId);
        }
        states[index]!.sends.push({ rule: ruleId, next });
      }
    }
    return { rules, states, lifetime: exchange.dynamicLifetimeTicks, revision: createAddressExchange().context.configurationRevision };
  } finally { await loader.close(); }
}

function forwardingReceipt(step: LinkTraceStep) {
  const address = (id: string) => step.reception?.frame.fields.find(field => field.id === id)?.value ?? null;
  return { source: address('source'), destination: address('destination'), ingressPortId: step.ingressPortId,
    admitVid: step.classifiedVlan?.vid ?? null, observedEgress: step.egress.map(copy => copy.portId).sort(),
    results: [...new Set([step.events.at(-1)!, step.reason])] };
}

function captureChecksums(step: LinkTraceStep) {
  const reception = step.reception;
  if (!reception?.suppliedFcs) throw new Error('Expected a captured FCS at ' + step.stepId);
  const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(' ');
  return { suppliedFcsHex: hex(reception.suppliedFcs), computedFcsHex: hex(reception.computedFcs) };
}

const unobservedFcs = { suppliedFcsHex: null, computedFcsHex: null };

async function foundryReceipts() {
  const loader = await policyLoader();
  try {
    const { createCustomsTicket } = await loader.ssrLoadModule('/src/domain/customs-ticket.ts') as typeof import('../src/domain/customs-ticket');
    const ticket = createCustomsTicket();
    const openingRevision = ticket.revision, openingBench = ticket.bench;
    const carrierByBench = Object.fromEntries(Object.entries(threshold.bench).map(([id, bench]) => [id, bench.carrier]));
    // The other field tickets have named instrument readings that no X1 lead can produce.
    const benchesByReading: Record<string, string[]> = Object.fromEntries(Object.keys(tickets.physicalReadings).map(id => [id, []]));
    const recordBench = (physical: string) => {
      const snapshots = tickets.X1.snapshots.filter(s => s.physical === physical);
      assert.ok(snapshots.length && snapshots.every(s => s.carrier === ticket.carrier));
      for (const result of [physical, ticket.measure(), ticket.lookCarrier()]) {
        (benchesByReading[result] ??= []).push(ticket.bench);
      }
    };
    recordBench('copper-open');
    ticket.loadStrip();
    ticket.configure('repaired');
    recordBench('copper-intact');
    const specimens = Object.fromEntries((['intact', 'damaged'] as const).map(specimen => {
      const trace = ticket.send(specimen);
      if (trace?.kind !== 'link-trace') throw new Error('Missing Foundry trace for ' + specimen);
      const step = trace.steps.at(-1)!;
      const card = octets.cases.find(card => card.id === (specimen === 'intact' ? 'c02-good' : 'c02-corrupt-pad'))!;
      const rx = step.reception!;
      const { suppliedFcsHex, computedFcsHex } = captureChecksums(step);
      assert.equal(suppliedFcsHex, card.expected.suppliedFcsHex);
      assert.equal(computedFcsHex, card.expected.computedFcsHex);
      assert.equal(rx.outcome, card.expected.outcome);
      const receipt = forwardingReceipt(step);
      return [specimen, { ...receipt, results: [...new Set([...receipt.results, rx.reason, rx.outcome])], suppliedFcsHex, computedFcsHex }];
    }));
    const register = ticket.trace!.steps[0]!.databaseAfter;
    assert.equal(register.rows.length, 1);
    ticket.configure('fiber');
    recordBench('optical-boundary');
    return { openingRevision, openingBench, carrierByBench, benchesByReading, specimens, learnedRow: register.rows[0]!, lifetime: register.dynamicLifetimeTicks };
  } finally { await loader.close(); }
}

function quaySteps(card: typeof neighbors.cases[number], requestTargetHardware?: string) {
  const delivery = neighbors.deliveries[card.delivery as keyof typeof neighbors.deliveries];
  const played = card.delivery === 'peer6' ? null : resolveQuayDelivery({
    caseId: portId(card.id), attempt: neighbors.snapshot.attempt, configurationRevision: neighbors.snapshot.revision,
    decision: card.delivery === 'peer4' ? 'on-link' : 'via-gateway', destinationIp: delivery.destinationIp,
    nextHop: delivery.nextHop, targetAddressAssigned: card.targetAddressAssigned,
    ...(requestTargetHardware === undefined ? {} : { requestTargetHardware }),
    initialCache: card.initialCache.map(key => neighbors.cacheRows[key as keyof typeof neighbors.cacheRows] as NeighborRow),
  });
  if (played?.kind === 'authoring-error') throw new Error(played.reason);
  if (played) assert.equal(played.trace.length, card.trace.length);
  const rows = new Map<string, { vid: number; mac: string; portId: string; kind: 'dynamic'; lastSeenTick: number }>();
  return card.trace.map(({ wire: wireId, ingress, egress, forwarding }, index) => {
    const wire = neighbors.wires[wireId as keyof typeof neighbors.wires];
    const stepId = 'arp' in wire ? (wire.arp.operation === 1 ? 'arp-request' : 'arp-reply')
      : wire.ethernet.type === '0x0800' ? 'ipv4-letter' : wireId;
    const ingressPortId = portId(ingress), observedEgress = egress.map(portId).sort();
    const { src: source, dst: destination } = wire.ethernet;
    const before = [...rows.values()], admitVid = neighbors.snapshot.vlan;
    rows.set(source, { vid: admitVid, mac: source, portId: ingressPortId, kind: 'dynamic', lastSeenTick: index + 1 });
    const after = [...rows.values()];
    const results = [forwarding];
    const step = played?.trace[index]!.bridge;
    if (step) {
      const receipt = forwardingReceipt(step);
      assert.equal(step.stepId, stepId);
      assert.deepEqual([receipt.source, receipt.destination, receipt.admitVid, receipt.ingressPortId, receipt.observedEgress],
        [source, destination, admitVid, ingressPortId, observedEgress]);
      assert.deepEqual(step.databaseBefore.rows, before);
      assert.deepEqual(step.databaseAfter.rows, after);
      results.push(...receipt.results);
    }
    // Retain the protected octets for frames whose bytes change with a supported exercise input.
    const variableFrame = stepId === 'arp-request' || (stepId === 'ipv4-letter' && card.delivery === 'remote4');
    if (variableFrame) assert.equal(step?.capture?.length, 64);
    // The IPv6 inspection cards describe headers and forwarding without recorded FCS octets.
    return { stepId, source, destination, admitVid, ingressPortId, observedEgress, results, before, after,
      ...(variableFrame ? { frameBodyHex: Buffer.from(step!.capture!.subarray(0, -4)).toString('hex') } : {}),
      ...(step ? captureChecksums(step) : unobservedFcs) };
  });
}

/** Both deployments consume the same projection of the frozen campaign contract. */
async function campaignContentPolicyArtifact(): Promise<string> {
  const verdictsByCharter: Record<string, string[]> = {};
  for (const branch of campaign.$defs.choices.oneOf) {
    const dispatch = branch.properties['IC-B1'].properties?.option.const;
    const verdicts = branch.properties['IC-B2'].properties?.option.enum;
    if (dispatch && verdicts) verdictsByCharter[dispatch] = verdicts;
  }
  // The city snapshot uses the room's named entry, independent of the walk graph.
  const cityEntries = Object.fromEntries(city.entries.filter(entry => entry.kind === 'room')
    .map(room => [room.id + '.entry', room.id]));
  const walkNeighbors: Record<string, string[]> = Object.fromEntries(Object.values(cityEntries).map(id => [id, []]));
  for (const { from, to } of walkEdges) {
    const fromNeighbors = walkNeighbors[from], toNeighbors = walkNeighbors[to];
    if (!fromNeighbors || !toNeighbors || from === to || fromNeighbors.includes(to)) {
      throw new Error(`Invalid city walk edge ${from}–${to}`);
    }
    fromNeighbors.push(to);
    toNeighbors.push(from);
  }
  // The Exchange clock can stay at the same tick across distinct actions.
  const macCases = Object.fromEntries(macLearning.cases.map(card => {
    const { scenario, actions } = exchangeTrace(card);
    const trace = replayLinkTrace(scenario, actions);
    if (trace.kind === 'authoring-error') throw new Error(trace.reason);
    return [portId(card.id), Object.fromEntries(card.steps.map(({ id, tick, action, expected }, index) => {
      const played = trace.steps[index]!;
      const receipt = forwardingReceipt(played);
      const before = (index ? card.steps[index - 1]!.expected.fdbAfter : card.initial.fdb).map(row);
      const after = expected.fdbAfter.map(row);
      const sorted = (rows: typeof played.databaseAfter.rows) => [...rows].sort((a, b) => a.vid - b.vid || a.mac.localeCompare(b.mac));
      assert.deepEqual(sorted(played.databaseBefore.rows), sorted(before));
      assert.deepEqual(sorted(played.databaseAfter.rows), sorted(after));
      assert.deepEqual(played.events, expected.events);
      assert.deepEqual(receipt.observedEgress, expected.egress.map(portId).sort());
      assert.equal(receipt.source, action.source ?? null);
      assert.equal(receipt.destination, action.destination ?? null);
      assert.equal(receipt.ingressPortId, action.port ? portId(action.port) : null);
      const checksums = action.type === 'advance-clock' ? unobservedFcs : captureChecksums(played);
      return [id, { index, tick, ...receipt, ...checksums, before, after, results: [...new Set([...receipt.results, expected.events.join(', ')])] }];
    }))];
  }));
  const variants = neighbors.requestHardwareVariants;
  const quayCases = Object.fromEntries(neighbors.cases.map(card => [portId(card.id),
    card.id === variants.expectedCaseForBoth ? variants.examples.map(hardware => quaySteps(card, hardware)) : [quaySteps(card)]]));
  // The repeatable peer delivery keeps its case ID when it reuses the learned mapping.
  quayCases['spec002:peer-delivery'] = [...quayCases['spec002:peer-miss']!, ...quayCases['spec002:peer-hit']!];
  const observedPorts = foundry.topology.observationPortIds;
  const receiver = foundry.topology.devices.find(device => device.ports.some(port => observedPorts.includes(port.id)));
  const bench = foundry.topology.links.find(link => link.ends.some(port => observedPorts.includes(port)));
  if (!bench || !receiver) throw new Error('The Foundry observation port must identify the bench link and its receiver');
  const { discovery } = discoveryDeck;
  const discoveryCases = Object.fromEntries(discovery.cases.map(card => {
    const readings = card.records.map(key => {
      const record = discovery.records[key as keyof typeof discovery.records];
      const ageSec = card.atSec - record.lastReceivedSec;
      return { stepId: 'inspect-' + key, fields: { ...record, ageSec, remainingSec: Math.max(0, record.holdSecAtReceipt - ageSec) } };
    });
    // The v2 fields schema represents tabular measurements as an array of flat objects.
    const leads = readings.filter(({ fields }) => fields.remainingSec > 0 && fields.neighborId === card.target)
      .map(({ fields: { localPort, neighborId, remotePort } }) => ({ observer: discovery.observer, localPort, neighborId, remotePort }));
    const summary = { records: card.records, ageSec: readings.map(r => r.fields.ageSec), remainingSec: readings.map(r => r.fields.remainingSec),
      expired: card.records.filter((_, i) => readings[i]!.fields.remainingSec === 0), leads };
    return ['spec002:' + card.id, { tick: card.atSec, result: card.expected.finding, summary, readings }];
  }));
  // The discovery deck names the Exchange observer. The room topology gives the same bridge its stable ID.
  const openingJournalStations = [
    { roomId: tickets.X1.physicalStation.room, observerId: bench.id, profileId: tickets.X1.profile, caseIds: [tickets.X1.id] },
    { roomId: tickets.X1.cityStation.room, observerId: receiver.id, profileId: tickets.X1.profile, caseIds: [tickets.X1.id] },
    { roomId: exchange.id, observerId: exchange.bridgeId, profileId: exchange.profile, caseIds: [exchange.case] },
    { roomId: exchange.id, observerId: macLearning.profile.bridge, profileId: macLearning.profileId, caseIds: Object.keys(macCases) },
    ...['spec002:' + discovery.observer, exchange.bridgeId].map(observerId => ({
      roomId: exchange.id, observerId, profileId: discovery.profile, caseIds: Object.keys(discoveryCases),
    })),
    { roomId: quay.roomId, observerId: quay.bridgeId, profileId: quay.profileId, caseIds: Object.keys(quayCases) },
  ];
  // The frozen T008 cases each trace one send and visit each receiving bridge once.
  // This lets readers locate pre-index observations even if only one hop was kept.
  const tagbridgeTopology = topologies.find(topology => topology.id === 'spec002:TOPOLOGY-tagbridge');
  if (!tagbridgeTopology) throw new Error('Missing Tagbridge topology');
  const tagbridgeObservers = tagbridgeTopology.devices.filter(device => device.kind === 'bridge').map(device => device.id);
  const tagbridgeCases = Object.fromEntries(tagbridge.cases.map(({ id, config, hops }) => {
    const scenario = tagScenario(config, portId(id));
    // Read the frozen capture at each independent bridge tap to obtain the displayed reason.
    const trace = replayLinkTrace(scenario, hops.map(hop => ({ kind: 'receive', stepId: hop.rx, tick: 1,
      ingressPortId: portId(hop.rx), capture: capture(hop.wire), captureFcs: 'included' })));
    if (trace.kind === 'authoring-error') throw new Error(id + ': ' + trace.reason);
    const receives = hops.map((hop, index) => {
      const step = trace.steps[index]!;
      const decision = 'drop' in hop ? hop.drop : 'flood-unknown-unicast';
      const receipt = forwardingReceipt(step);
      assert.equal(step.events.at(-1), decision);
      assert.equal(receipt.admitVid, hop.admitVid);
      assert.deepEqual(receipt.observedEgress, Object.keys(hop.tx).map(portId).sort());
      assert.equal(receipt.source, tagbridge.initialState.source);
      assert.equal(receipt.destination, tagbridge.initialState.destination);
      const checksums = captureChecksums(step);
      const wireFcs = entry(tagbridge.wires, hop.wire).fcsHex;
      assert.equal(checksums.suppliedFcsHex, wireFcs);
      assert.equal(checksums.computedFcsHex, wireFcs);
      return { observerId: step.observerId, ...receipt, ...checksums, before: relativeRows(step.databaseBefore, step.tick),
        after: relativeRows(step.databaseAfter, step.tick) };
    });
    const observers = receives.map(hop => hop.observerId);
    if (observers.some(observer => !tagbridgeObservers.includes(observer))) throw new Error('Unknown Tagbridge observer in ' + id);
    if (new Set(observers).size !== observers.length) throw new Error('Ambiguous Tagbridge observation in ' + id);
    return [scenario.caseId, { revision: scenario.configurationRevision, hops: receives }];
  }));
  const hearing = { roomId: 'spec002:C11', profileId: 'spec002:C11-hearing-v1', caseId: 'spec002:gateway-check',
    observerId: 'spec002:messenger' };
  const gatewayReturn = { ...hearing, stepId: 'gateway-return', result: 'local-service' };
  const delivery = { gatewayReply: true, vlan20Copies: 0 };
  const docketItemId = 'spec002:ITEM-hearing-docket';
  const portMirrorItemId = 'spec002:ITEM-port-mirror';
  // Level one comes with the member's instrument. Only the earned comparison is stored.
  const runRecruitRequirements = Object.fromEntries(cast.residents.flatMap(({ id, roomId, companion }) => {
    if (!companion) return [];
    const { abilityId, progressFlag } = companion;
    return [[id, { roomId, progressFlag, maxLevel: 2, abilityIds: [abilityId],
      abilityIdsByLevel: { 1: [], 2: [abilityId] }, progressFlagIds: [progressFlag] }]];
  }));
  const lessonRoomsByObjective = {
    'spec002:O01': [threshold.id, foundry.id],
    'spec002:O02': [exchange.id],
    'spec002:O03': [quay.roomId],
    'spec002:O04': ['spec002:C05', 'spec002:C06'],
    'spec002:O05': ['spec002:C07', 'spec002:C09'],
  };
  return JSON.stringify({
    saveSchemaVersion: campaign.properties.saveSchemaVersion.const,
    contentVersion: campaign.properties.contentVersion.const,
    verdictsByCharter, cityEntries, walkNeighbors, underworldPositions: underworld.safePositions,
    entryRoomId: threshold.id, portMirrorItemId, runIssuedItemIds: [docketItemId, portMirrorItemId],
    permanentRecruits: underworld.recruits,
    runRecruitRequirements,
    lessonRoomsByObjective,
    posternFiling: { objectiveId: 'spec002:O08', roomId: 'spec002:C12', verdicts: ['IC-E1', 'IC-E2'] },
    hearingDocket: { objectiveId: 'spec002:O06', itemId: docketItemId, prerequisites: Object.keys(lessonRoomsByObjective),
      jobsByCharter: {
        'span-works': { questId: 'spec002:QUEST-span-work-order', roomId: 'spec002:C07' },
        'courier-escort': { questId: 'spec002:QUEST-courier-receipt', roomId: quay.roomId },
      } },
    objectivesRequiredBySignature: { 'IC-B1': ['spec002:O05'], 'IC-B2': ['spec002:O06', 'spec002:O07'] },
    objectivesRequiringSignature: { 'IC-B1': ['spec002:O06'], 'IC-B2': ['spec002:O07', 'spec002:O08'] },
    dispatchReceipt: { roomId: 'spec002:C09', profileId: treeEvents.profileId, caseId: treeEvents.linkLoss.id,
      configurationRevision: treeEvents.linkLoss.reply.configurationRevision, tick: treeEvents.linkLoss.reply.step,
      observerId: 'spec002:Cedar', stepId: 'reply-arrived', result: 'return-confirmed',
      fields: { rootCost: treeEvents.linkLoss.settled.rootCosts.C, returnReceived: true } },
    verdictReceipts: {
      'IC-E1': { ...gatewayReturn, fields: { ...delivery, failover: true } },
      'IC-E2': { ...gatewayReturn, fields: { ...delivery, failover: false } },
      'IC-E3': { ...hearing, stepId: 'isolate-segment', result: 'deliberate-isolation', fields: { isolated: true } },
    },
    spanWorks: { charter: 'span-works', installationRoomId: hearing.roomId, restoredFlagId: 'spec002:FLAG-span-restored',
      dispatchEffectId: 'spec002:EFFECT-dispatch-span' },
    openingJournalStations,
    customs: { roomId: foundry.id, profileId: tickets.X1.profile, achievementId: 'spec002:ACH-two-byte-letter',
      objectiveId: 'spec002:O01', ...await foundryReceipts() },
    exchangeBells: { roomId: exchange.id, caseId: exchange.case, profileId: exchange.profile, observerId: exchange.bridgeId,
      ...await exchangeBellRules() },
    macLearning: { roomId: exchange.id, profileId: macLearning.profileId, revision: macLearning.profile.configurationRevision, cases: macCases },
    discovery: { profileId: discovery.profile, revision: 1,
      recordFields: [...new Set(Object.values(discovery.records).flatMap(Object.keys)), 'ageSec', 'remainingSec'],
      recordStepIds: Object.keys(discovery.records).map(key => 'inspect-' + key), cases: discoveryCases },
    quay: { roomId: quay.roomId, profileId: quay.profileId, observerId: quay.bridgeId,
      requestHardwareFields: ['requestTargetHardware', 'targetHardware', 'arp.targetHardware', 'arpTargetHardware'],
      destinationIpFields: ['destinationIp', 'ip.dst', 'ipDestination'],
      stationAddresses: Object.values(quay.stations).map(station => station.address),
      revision: neighbors.snapshot.revision, cases: quayCases },
    tagbridge: { roomId: tagbridgeTopology.roomId, profileId: tagbridge.profileId, observerIds: tagbridgeObservers, cases: tagbridgeCases },
  }, null, 2) + '\n';
}

export async function wildernessContentPolicyArtifact(): Promise<string> {
  const loader = await policyLoader();
  try {
    const { readCanopy } = await loader.ssrLoadModule('/src/state/canopy-reading.ts');
    const { deliverToGateway } = await loader.ssrLoadModule('/src/state/hall-gateway.ts');
    const { initialCityRun } = await loader.ssrLoadModule('/src/state/navigation.ts');
    return JSON.stringify(await buildWildernessPolicy({ readCanopy, deliverToGateway, initialCityRun }), null, 2) + '\n';
  } finally { await loader.close(); }
}

async function main(): Promise<void> {
  if (process.argv.slice(2).some(argument => argument !== '--generate')) throw new Error('Use no arguments to check, or --generate to regenerate');
  const campaignPolicy = await campaignContentPolicyArtifact();
  const wildernessPolicy = await wildernessContentPolicyArtifact();
  const artifacts: [string, string][] = [[output, await saveContentPolicyArtifact()]];
  for (const directory of ['src/services', 'server/content']) {
    artifacts.push([directory + '/campaign-policy.generated.json', campaignPolicy],
      [directory + '/wilderness-policy.generated.json', wildernessPolicy]);
  }
  for (const [path, artifact] of artifacts) {
    const file = resolve(root, path);
    if (process.argv.includes('--generate')) {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, artifact);
    } else if (await readFile(file, 'utf8') !== artifact) throw new Error(`${path} is stale; run node tools/generate-save-content-policy.ts --generate`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { process.stderr.write(`${error instanceof Error ? error.message : 'Save content policy generation failed'}\n`); process.exitCode = 1; });
}

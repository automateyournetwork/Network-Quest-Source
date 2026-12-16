// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { request } from 'node:https';
import { createInterface } from 'node:readline';
import { createServer } from 'vite';

const scenario = process.argv[2];
const lines = createInterface({ input: process.stdin });
const input = lines[Symbol.asyncIterator]();
const loader = await createServer({ configFile: false, envDir: false, logLevel: 'silent',
  server: { middlewareMode: true, ws: false, watch: null } });
const { GameApi } = await loader.ssrLoadModule('/src/services/game-api.ts');
const { proposeCitySignature } = await loader.ssrLoadModule('/src/state/city-signature.ts');
const { replayIronCity } = await loader.ssrLoadModule('/src/state/navigation.ts');
const maximum = JSON.parse(readFileSync('specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json', 'utf8'));

let racing = false;
const sent = new Set();
function client(config, index) {
  const ca = readFileSync(config.ca);
  const fetch = (url, init) => new Promise((resolve, reject) => {
    assert.equal(new URL(url).origin, config.origin);
    const headers = { ...init.headers, Cookie: config.cookie, Origin: config.origin };
    if (init.body !== undefined) headers['Content-Length'] = Buffer.byteLength(init.body);
    const outgoing = request(url, { method: init.method, headers, ca, signal: init.signal }, response => {
      const chunks = [];
      response.on('error', reject);
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => resolve(new Response(response.statusCode === 204 ? null : Buffer.concat(chunks),
        { status: response.statusCode, headers: response.headers })));
    });
    outgoing.on('error', reject);
    outgoing.once('finish', () => {
      if (racing && init.method !== 'GET') {
        sent.add(index);
        if (sent.size === 2) process.stdout.write('SENT\n');
      }
    });
    outgoing.end(init.body);
  });
  return new GameApi({ origin: config.origin, apiBase: '/arcade/play/network-quest/api/v1', fetch });
}

function accepted(result, label) {
  assert.ok(result.ok, label + ' ' + JSON.stringify({ status: result.status, kind: result.kind, problem: result.problem?.code }));
  return result;
}
function write(api, campaign, revision) {
  const prepared = accepted(api.prepareSaveWrite({ bodyBytes: Buffer.from(JSON.stringify(campaign)), mode: 'manual',
    confirmAdventureReplacement: false, requestId: randomUUID(), precondition: revision
      ? { header: 'If-Match', value: '"save-' + revision + '"' } : { header: 'If-None-Match', value: '*' } }), 'prepare save');
  return api.putSave(prepared.request);
}
function canopy() {
  const campaign = structuredClone(maximum);
  const run = campaign.episodes.spec002.activeRun;
  Object.assign(run, { runId: campaign.adventureId, roomId: 'spec002:C09', safePositionId: 'spec002:C09.entry',
    configurationRevision: 2, safeState: 'safe-preparation', flags: {}, completedQuestIds: [], issuedInventory: [],
    completedObjectiveIds: run.completedObjectiveIds.slice(0, 5), dialogueEffectIds: [], choices: { 'IC-B1': null, 'IC-B2': null } });
  campaign.episodes.spec002.archivedRuns = [];
  campaign.outcomeHistory = campaign.outcomeHistory.filter(event => event.episodeId === 'spec001');
  return campaign;
}
function hearing(signed, isolation = false) {
  const campaign = structuredClone(signed);
  const run = campaign.episodes.spec002.activeRun;
  Object.assign(run, { roomId: 'spec002:C11', safePositionId: 'spec002:C11.entry', configurationRevision: 1,
    completedObjectiveIds: [...run.completedObjectiveIds, 'spec002:O06'], completedQuestIds: ['spec002:QUEST-span-work-order'],
    issuedInventory: maximum.episodes.spec002.activeRun.issuedInventory, flags: { 'spec002:FLAG-span-restored': !isolation } });
  run.journal.evidence = run.journal.evidence.map(e => e.stepId !== 'gateway-return' ? e : isolation
    ? { ...e, id: randomUUID(), stepId: 'isolate-segment', result: 'deliberate-isolation', fields: { isolated: true } }
    : { ...e, id: randomUUID(), fields: { ...e.fields, failover: true, repair: 'spare-jack' } });
  return campaign;
}
function proposal(campaign, option, repair = null) {
  const id = randomUUID();
  const proposed = proposeCitySignature(campaign, option, repair, id);
  assert.ok(proposed, 'Expected eligible option ' + option);
  return { id, action: proposed.point, option, campaign: proposed.candidate };
}
function note(campaign, value) {
  return { ...campaign, notebook: { ...campaign.notebook, personalNotes: value } };
}
async function sameSlot(clients, revision, expected) {
  const reads = await Promise.all(clients.map(api => api.getSave()));
  return reads.map(response => {
    const result = accepted(response, 'read slot');
    assert.equal(result.data.summary.revision, revision);
    assert.equal(result.snapshotJson, JSON.stringify(expected));
    assert.ok(!result.cityReconciliationRequired);
    return result.data.snapshot;
  });
}

const clients = [];
try {
  const configs = JSON.parse((await input.next()).value);
  clients.push(...configs.map(client));
  for (const api of clients) assert.equal(accepted(await api.getSession(), 'session').data.state, 'authenticated');
  let saved = canopy(), revision = 1;
  assert.equal(accepted(await write(clients[0], saved, 0), 'initial slot').status, 201);
  if (scenario === 'verdict' || scenario === 'replay') {
    const charter = proposal(saved, 'span-works');
    accepted(await clients[0].cityChoice(charter.action, charter.id, charter.campaign), 'charter');
    // Both players load the same signed charter before entering their hearing.
    saved = charter.campaign;
    assert.equal(accepted(await write(clients[0], saved, revision), 'signed charter save').data.committedRevision, ++revision);
  }
  const [left, right] = await sameSlot(clients, revision, saved);
  let commands;
  switch (scenario) {
    case 'save':
      commands = [note(left, 'West gate note'), note(right, 'East gate note')].map(campaign => ({ action: 'save', campaign }));
      break;
    case 'dispatch':
      commands = [proposal(left, 'span-works'), proposal(right, 'courier-escort')];
      break;
    case 'verdict':
      commands = [proposal(hearing(left), 'IC-E1', 'spare-jack'), proposal(hearing(right, true), 'IC-E3')];
      break;
    case 'replay':
      commands = [{ action: 'replay', id: randomUUID(), campaign: hearing(left) }, proposal(hearing(right), 'IC-E1', 'spare-jack')];
      break;
    default: throw new Error('Unknown race');
  }
  process.stdout.write('READY\n');
  assert.equal((await input.next()).value, 'GO');
  racing = true;
  const results = await Promise.all(commands.map((c, i) => c.action === 'save'
    ? write(clients[i], c.campaign, revision) : clients[i].cityChoice(c.action, c.id, c.campaign)));
  racing = false;
  assert.equal(sent.size, 2);
  const statuses = results.map(r => r.status).sort((a, b) => a - b);
  assert.deepEqual(statuses, [200, scenario === 'save' ? 412 : 409], 'Unexpected race outcomes ' +
    JSON.stringify(results.map(r => [r.status, r.kind, r.problem?.code])));
  const w = results.findIndex(r => r.ok), l = 1 - w;
  const winner = commands[w], loser = commands[l];
  const conflict = results[l];
  assert.equal(conflict.kind, 'http');
  let final;
  if (scenario === 'save') {
    assert.equal(results[w].data.committedRevision, ++revision);
    const [current] = await sameSlot([clients[l]], revision, winner.campaign);
    final = note(current, current.notebook.personalNotes + '; service confirmed');
    assert.equal(accepted(await write(clients[l], final, revision), 'save after reload').data.committedRevision, ++revision);
  } else {
    assert.equal(conflict.problem.code, 'city-conflict');
    assert.equal(results[w].data.operationId, winner.id);
    assert.equal(results[w].data.current, true);
    const previous = accepted(await clients[l].getSave(), 'read after choice conflict');
    assert.ok(previous.cityReconciliationRequired);
    assert.equal(previous.data.summary.revision, revision);
    assert.equal(previous.snapshotJson, JSON.stringify(saved));
    final = winner.campaign;
    if (winner.action === 'replay') {
      const run = final.episodes.spec002.activeRun;
      final = replayIronCity(final, { kind: run.safeState }, { adventureId: final.adventureId,
        retiredRunId: run.runId, nextRunId: results[w].data.nextRunId });
      assert.equal(final?.episodes.spec002.activeRun.roomId, 'spec002:C01');
    }
    assert.equal(accepted(await write(clients[w], final, revision), 'publish reviewed winner').data.committedRevision, ++revision);
  }
  await sameSlot(clients, revision, final);
  process.stdout.write(JSON.stringify({ statuses, finalRevision: revision, finalHash: createHash('sha256').update(JSON.stringify(final)).digest('hex'),
    winnerId: winner.id, loserId: loser.id, winnerAction: winner.action, winnerOption: winner.option,
    finalRunId: final.episodes.spec002.activeRun.runId }) + '\n');
} finally {
  for (const api of clients) api.dispose();
  lines.close();
  await loader.close();
}

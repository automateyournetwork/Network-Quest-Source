// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import deck from '../fixtures/spec002/neighbor-resolution.json';
import { openTransferFixture } from '../fixtures/spec002/campaign-transfer';
import example from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { proposeCitySignature } from '../../src/state/city-signature';
import { crewAccess } from '../../src/state/city-walk';
import { replayIronCity } from '../../src/state/navigation';
import type { QuayPress, QuayLetter, QuayTrial } from '../../src/state/quay';
import { SaveValidator } from '../../src/services/save-validator';
import type { CampaignState, CityRun } from '../../src/state/types';
import type { GameApi } from '../../src/services/game-api';

const campaign = example as unknown as CampaignState;
const original = campaign.episodes.spec002.activeRun;
const allZero = '00:00:00:00:00:00', broadcast = 'ff:ff:ff:ff:ff:ff';
const peer = '00:00:5e:00:53:0b', gateway = '00:00:5e:00:53:01';
const reader = new SaveValidator([]);
function start(patch: Partial<CityRun> = {}): CampaignState {
  const activeRun: CityRun = { ...original, choices: { 'IC-B1': null, 'IC-B2': null },
    runId: campaign.adventureId, roomId: 'spec002:C04', safePositionId: 'spec002:C04.entry',
    safeState: 'stable-exploration', configurationRevision: 1, flags: {}, completedQuestIds: [], issuedInventory: [],
    dialogueEffectIds: [], completedObjectiveIds: original.completedObjectiveIds.slice(0,2),
    journal: { ...original.journal, mapRoomIds: original.journal.mapRoomIds.slice(0,4),
      evidence: original.journal.evidence.filter(e => e.roomId === 'spec002:C03') }, ...patch };
  return { ...campaign, episodes: { ...campaign.episodes, spec002: { archivedRuns: [], activeRun } },
    outcomeHistory: campaign.outcomeHistory.filter(e => e.episodeId === 'spec001') };
}
function check(data: CampaignState) {
  const authority = { adventureId: data.adventureId, ...data.episodes.spec002 };
  const got = reader.validateCampaignChoices(Buffer.from(JSON.stringify(data)), authority);
  expect(got.ok ? true : got).toBe(true);
}
function atQuay(visit: ReturnType<typeof createGuestCityVisit>): QuayPress {
  const station = visit.station();
  if (station?.kind !== 'quay') throw new Error('Expected the Quay press');
  return station;
}
function deliver(press: QuayPress, letter: QuayLetter, trial: QuayTrial, hardware = allZero) {
  expect(press.load(letter, trial, hardware)).toBe(true);
  expect(press.view.readings).toEqual([]);
  const peerLetter = letter === 'peer';
  if (trial !== 'hit') {
    expect(press.ask(broadcast, peerLetter ? '192.0.2.20' : '192.0.2.1')).toBe(true);
    expect(press.view.readings).toHaveLength(1);
    expect(press.listen()).toBe(true);
  }
  if (trial !== 'unanswered') expect(press.stamp(peerLetter ? peer : gateway,
    peerLetter ? '192.0.2.20' : letter === 'remote' ? '198.51.100.7' : '203.0.113.42')).toBe(true);
  expect(press.file(trial === 'unanswered' ? 'none' : peerLetter ? 'peer' : 'gateway')).toBe(true);
}

// The test seam supplies the reviewed C09 dispatch fixture only after the visitor
// actually earned O03. The Quay cannot fabricate the other lessons or a signature.
function dispatch(): CampaignState {
  const visit = createGuestCityVisit(start());
  const press = atQuay(visit);
  press.hint(1); press.hint(2); press.hint(3);
  deliver(press, 'peer', 'miss', '02:02:02:02:02:02');
  press.reset(); deliver(press, 'alternate', 'miss');
  const run = visit.capture().episodes.spec002.activeRun;
  expect(run.completedObjectiveIds).toEqual(original.completedObjectiveIds.slice(0,3));
  return start({ ...run, roomId: 'spec002:C09', safePositionId: 'spec002:C09.entry', configurationRevision: 2,
    completedObjectiveIds: [...run.completedObjectiveIds, 'spec002:O04', 'spec002:O05'],
    journal: { ...run.journal, mapRoomIds: original.journal.mapRoomIds.slice(0,9),
      evidence: [...run.journal.evidence, ...original.journal.evidence.filter(e => e.roomId === 'spec002:C09')] } });
}

describe('T075 · the Seal’s Quay', () => {
  it.each(deck.cases.filter(card => card.delivery !== 'peer6'))('plays $id against the reviewed DL05 records', card => {
    const visit = createGuestCityVisit(start()), press = atQuay(visit);
    deliver(press, card.delivery === 'peer4' ? 'peer' : 'remote', card.id.split('-')[1] as QuayTrial);
    expect(press.view.earned).toBe(false);
    expect(press.view.readings).toHaveLength(card.trace.length);
    for (const [i, step] of card.trace.entries()) {
      const wire = deck.wires[step.wire as keyof typeof deck.wires];
      const reading = press.view.readings[i]!;
      expect(reading).toMatchObject({ caseId: 'spec002:' + card.id, traceIndex: i, tick: i+1,
        fields: { ingressPortId: 'spec002:' + step.ingress, observedEgress: step.egress.map(p => 'spec002:' + p),
          source: wire.ethernet.src, destination: wire.ethernet.dst, etherType: wire.ethernet.type, acceptedAt: step.acceptedAt } });
    }
    expect(press.view.cache).toEqual(card.cacheAfter.map(id => deck.cacheRows[id as keyof typeof deck.cacheRows]));
    expect(press.view.readings.at(-1)!.fields['filed']).toBe(card.receipt?.observer ?? 'none');
    check(visit.capture());
  });

  it('requires a broadcast to the local next hop, a matching pair of headers and a local receipt', () => {
    const visit = createGuestCityVisit(start()), press = atQuay(visit);
    expect(press.load('remote','miss','bad')).toBe(false);
    expect(press.load('remote','miss',broadcast)).toBe(true);
    expect(press.ask(gateway,'192.0.2.1')).toBe(false);
    expect(press.ask(broadcast,'198.51.100.7')).toBe(false);
    expect(press.view.readings).toHaveLength(0);
    expect(press.ask(broadcast,'192.0.2.1')).toBe(true);
    expect(press.view.cache.map(e => e.owner)).toEqual(['gateway']);
    expect(press.stamp(gateway,'198.51.100.7')).toBe(false);
    expect(press.listen()).toBe(true);
    expect(press.view.cache.map(e => e.owner)).toEqual(['gateway','sender']);
    expect(press.stamp(peer,'198.51.100.7')).toBe(false);
    expect(press.stamp(gateway,'192.0.2.1')).toBe(false);
    expect(press.stamp(gateway,'198.51.100.7')).toBe(true);
    const before = visit.capture();
    expect(press.file('far')).toBe(false);
    expect(press.file('peer')).toBe(false);
    expect(press.file('gateway')).toBe(true);
    expect(before.episodes.spec002.activeRun.journal.evidence.at(-1)!.fields['filed']).toBeUndefined();
    expect(press.file('gateway')).toBe(false);
    press.reset(); deliver(press,'peer','unanswered');
    expect(press.view.earned).toBe(false);
    press.reset(); deliver(press,'peer','hit');
    expect(press.view.earned).toBe(true);
    check(visit.capture());
  });

  it('keeps filed readings through a move and a new visit, stales only the repeated case and allows O04 first', () => {
    const previous = start().episodes.spec002.activeRun;
    const visit = createGuestCityVisit(start({ completedObjectiveIds: ['spec002:O01','spec002:O02','spec002:O04'],
      journal: { ...previous.journal, mapRoomIds: original.journal.mapRoomIds.slice(0, 6) } }));
    const press = atQuay(visit);
    press.hint(1); press.hint(1); press.hint(2); press.hint(3);
    expect(visit.capture().episodes.spec002.activeRun.journal.assistance.filter(h => h.roomId === 'spec002:C04').map(h=>h.level)).toEqual([1,2,3]);
    expect(press.view.earned).toBe(false);
    deliver(press,'alternate','hit');
    expect(press.view.readings[0]!.fields).toMatchObject({ destinationIp:'203.0.113.42', suppliedFcsHex:'69 48 00 cc' });
    expect(visit.walk('spec002:C06')).toBe(true);
    expect(visit.station()).toBe(visit.instruments.loom);
    press.reset(); expect(press.view.phase).toBe('filed');
    expect(visit.walk('spec002:C04')).toBe(true);
    const restored = createGuestCityVisit(visit.capture()), reopened = atQuay(restored);
    expect(reopened.view).toMatchObject({ gateway:true, peer:false, phase:'choose' });
    deliver(reopened,'peer','miss');
    reopened.reset(); deliver(reopened,'peer','miss');
    expect(reopened.history.map(r => r.stale)).toEqual([false,true,true,true,false,false,false]);
    expect(restored.ledger.activeRun.completedObjectiveIds).toEqual(['spec002:O01','spec002:O02','spec002:O04','spec002:O03']);
    expect(restored.capture().episodes.spec002.activeRun.attempt).toBe(2);
    check(restored.capture());
  });

  it('preserves actual input bytes for an acknowledged dispatch in the active run and its archive', () => {
    const chosen = proposeCitySignature(dispatch(), 'courier-escort', null, crypto.randomUUID())!.candidate;
    const run = chosen.episodes.spec002.activeRun;
    const q = run.journal.evidence.filter(e => e.roomId === 'spec002:C04');
    expect(q[0]!.fields).toMatchObject({ targetHardware:'02:02:02:02:02:02', suppliedFcsHex:'93 3a cf 49', computedFcsHex:'93 3a cf 49' });
    expect(q[5]!.fields).toMatchObject({ destinationIp:'203.0.113.42', suppliedFcsHex:'69 48 00 cc', computedFcsHex:'69 48 00 cc' });
    // Historical T040 case only. A new T047 dispatch instead cites its own current C09 observation.
    const signature = run.choices['IC-B1']!;
    const recorded = { ...signature, evidenceIds: [...signature.evidenceIds,q[0]!.id,q[5]!.id] };
    const signed = start({ ...run, choices: { ...run.choices, 'IC-B1':recorded } });
    const archived = replayIronCity(signed, {kind:run.safeState}, {adventureId:chosen.adventureId,
      retiredRunId:run.runId,nextRunId:crypto.randomUUID()})!;
    const inputs: string[] = [];
    const expected: boolean[] = [];
    for (const candidate of [signed, archived]) {
      const { activeRun, archivedRuns } = candidate.episodes.spec002;
      const authority = { adventureId: signed.adventureId, activeRun: { runId:activeRun.runId, choices:activeRun.choices },
        archivedRuns: archivedRuns.map(r=>({runId:r.runId, choices:r.choices})) };
      const raw = JSON.stringify(candidate);
      for (const [bytes, valid] of [[raw,true],
        [raw.replace('"targetHardware":"02:02:02:02:02:02",',''),false],
        [raw.replace('"destinationIp":"203.0.113.42",',''),false],
        [raw.replace('69 48 00 cc','b0 00 00 00'),false]] as const) {
        expect(reader.validateCampaignChoices(Buffer.from(bytes),authority).ok).toBe(valid);
        inputs.push(JSON.stringify({raw:bytes,authority}));
        expected.push(valid);
      }
    }
    const php = spawnSync(process.env['NQ_PHP_BIN'] ?? 'php',['-d','auto_prepend_file=', '-d','auto_append_file=','-r',
      'require "server/vendor/autoload.php";require "server/src/SaveValidator.php";$v=new NetworkQuest\\SaveValidator([]);' +
      'while(($line=fgets(STDIN))!==false){$c=json_decode($line);$r=$v->validateCampaignChoices($c->raw,$c->authority);echo json_encode($r->ok),"\\n";}'],
    {encoding:'utf8',input:inputs.join('\n'),env:{LANG:'C',LC_ALL:'C'}});
    expect(php.status,php.stderr).toBe(0);
    expect(php.stdout.trim().split('\n')).toEqual(expected.map(String));
  });

  for (const charter of ['span-works','courier-escort'] as const) it('keeps the public stamp after fresh ' + charter + ' signing', async () => {
    const fixture = openTransferFixture(false,true), api = fixture.client(false);
    async function save(api: GameApi, candidate: CampaignState, first: boolean) {
      const result = api.prepareSaveWrite({ bodyBytes:Buffer.from(JSON.stringify(candidate)),mode:'manual',
        requestId:crypto.randomUUID(),confirmAdventureReplacement:false,
        precondition:first ? { header:'If-None-Match', value:'*' } : { header:'If-Match', value:'"save-1"' } });
      if (!result.ok) throw new Error('Could not prepare synthetic write');
      expect(await api.putSave(result.request)).toMatchObject({ok:true});
    }
    try {
      expect((await api.getSession()).ok).toBe(true);
      const before = dispatch(), key = crypto.randomUUID();
      await save(api,before,true);
      const chosen = proposeCitySignature(before,charter,null,key)!.candidate;
      expect(await api.cityChoice('IC-B1',key,chosen)).toMatchObject({ok:true,data:{current:true}});
      const visit = createGuestCityVisit(chosen);
      for (const id of ['C07','C06','C04']) expect(visit.walk('spec002:' + id)).toBe(true);
      expect(!!crewAccess(visit.ledger.activeRun)?.job).toBe(charter==='courier-escort');
      const press = atQuay(visit);
      expect(press.view.earned).toBe(true);
      deliver(press,'peer','hit');
      expect(visit.ledger.activeRun.completedQuestIds).toEqual([]);
      const saved = visit.capture();
      await save(api,saved,false);
      const received = await api.getSave();
      expect(received.ok && received.snapshotJson).toBe(JSON.stringify(saved));
      const replay = visit.reviewReplay()!;
      expect(replay.beginWarning() && replay.confirm()).toBe(true);
      expect(visit.ledger.archivedRuns.at(-1)!.journal.evidence).toEqual(saved.episodes.spec002.activeRun.journal.evidence);
      expect(visit.ledger.activeRun.completedObjectiveIds).toEqual([]);
      expect(press.hint(1)).toBeUndefined();
    } finally { api.dispose(); await fixture.close(); }
  });
});

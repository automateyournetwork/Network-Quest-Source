// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { kingdomsVisit } from '../../../src/app/wilderness/kingdoms-visit.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { wildernessAtlasView } from '../../../src/ui/wilderness/atlas.ts';
import { passageHost } from './passage-campaign.ts';
import { toPass } from './pass-campaign.ts';
import { throughPortal } from './gates-campaign.ts';
import { kingdomsHost, solveKingdoms, toKingdoms, choose, roles, answers } from './kingdoms-campaign.ts';
import { game, segment } from './road-campaign.ts';

const room = 'spec007:W20', objective = 'spec007:O20';
const proof = {routed:'2001:db8:20:1::e1',neighbor:'fe80::e1',site:'fd4b:7e23:91ac:1::e1',port:'eth0'};
const rows = (s:WildernessSnapshot) => segment(s).journal.evidence.filter(e => e.subjectId === objective);

describe('T136 · The Frog Who Couldn’t Leave His Island', () => {
  it('respects O17 and keeps all roads open before O19 and after O20', () => {
    const locked = passageHost();
    expect(kingdomsVisit(locked)).toBeNull();
    expect(() => locked.move('W19')).toThrow(/O17/);
    const h = kingdomsHost();
    const roads = () => wildernessAtlasView(h.current())!.rooms.find(r => r.roomId === room)!.exits.map(e => [e.roomId,e.gate.open]);
    const exits = [['spec007:W19',true],['spec007:W21',true],['spec007:W22',true]];
    expect(roads()).toEqual(exits);
    h.move('W21'); h.move('W22'); h.move('W20','atlas');
    const v = kingdomsVisit(h)!, s = h.current();
    for (const action of answers) {
      const live = v.state;
      expect(v.advance('file',live)).toBe(live);
      expect(v.advance(action,{...live})).toBe(live);
      const next = v.advance(action,live)!;
      expect(v.advance(action,live)).toBe(next);
      expect(h.current()).toBe(s);
    }
    expect(v.state.phase).toBe('review');
    const [drop,watch,cove,inn] = v.state.accepted;
    expect(drop!.events.map(e => e.type)).toEqual(['source.checked','echo.sent','route.chosen','scope.drop','error.sent',
      'error.received','submission.rejected']);
    expect(drop!.events.at(-2)).toMatchObject({icmpType:1,code:2,quotedIdentifier:20,quotedSequence:1});
    expect(watch!.events.at(-2)).toMatchObject({type:'reply.received',hopLimit:63,destination:proof.routed});
    expect(cove!.events.at(-2)).toMatchObject({type:'reply.received',hopLimit:64,destination:proof.neighbor});
    expect(inn!.events.at(-2)).toMatchObject({type:'reply.received',hopLimit:63,destination:proof.site});
    expect(v.advance('file',v.state)).toMatchObject({phase:'proven',fields:proof});
    const result = h.current(), [issued] = rows(result);
    expect(rows(result)).toMatchObject([{roomId:room,subjectId:objective,layer:3,family:'ipv6',route:'field',scope:'core',
      stepId:'field-20',fields:proof,attempt:1,kind:'proof'}]);
    expect(segment(result).proofs).toEqual({...segment(s).proofs,[objective]:issued!.id});
    expect(roads()).toEqual(exits);
    v.dispose();
    h.move('W19'); h.move('W20');
    const back = kingdomsVisit(h)!;
    expect(back.state).toMatchObject({phase:'proven',accepted:[],fields:proof});
    expect(back.advance('file',back.state)).toBe(back.state);
    expect(rows(h.current())).toEqual([issued]);
    expect(h.state.installs).toBe(4);
  });
  it.each([
    [0,{type:'predict',result:'arrival'},'source-zone-crossing'],[1,choose(proof.neighbor),'source-zone-crossing'],
    [1,choose('2001:db8:20:3::e1'),'no-return-route'],[1,choose(proof.site),'no-return-route'],
    [1,choose('2001:db8:20:1::f'),'unassigned-on-interface'],[2,choose(proof.routed),'journey-constraint'],
    [3,choose(proof.routed),'journey-constraint'],[4,roles('public','local','private'),'documentation-only'],
    [5,roles('undefined','broadcast','routers'),'ipv6-has-no-broadcast'],
    [6,roles('loopback','unspecified','both'),'one-member-by-routing'],
  ] as const)('retries part %i after %j', (index,bad,reason) => {
    const h = kingdomsHost(), v = kingdomsVisit(h)!, s = h.current();
    for (const action of answers.slice(0,index)) v.advance(action,v.state);
    const failed = v.advance(bad,v.state)!;
    expect(failed.phase).toBe('failed');
    expect(failed.failed?.events).toContainEqual({type:'submission.rejected',reason});
    expect(v.advance('file',failed)).toBe(failed);
    expect(h.current()).toBe(s);
    expect(v.advance('retry',failed)).toMatchObject({phase:'ready',attempt:2,stale:[failed.failed]});
    for (const action of answers.slice(index)) v.advance(action,v.state);
    expect(v.advance('file',v.state)).toMatchObject({phase:'proven',fields:proof});
    expect(rows(h.current())).toMatchObject([{attempt:2,fields:proof}]);
  });
  it('refuses missing answers, optional stations and out-of-order actions without consuming attempts', () => {
    const h = kingdomsHost(), v = kingdomsVisit(h)!, s = h.current();
    for (const valid of answers) {
      const live = v.state;
      for (const action of [choose(''),roles(''),'file','retry'] as const) {
        v.advance(action,live);
        expect(v.state).toBe(live);
      }
      // @ts-expect-error Station actions have no place in the filing API.
      expect(v.advance({type:'inspect'},live)).toBe(live);
      v.advance(valid,live);
    }
    expect(h.current()).toBe(s);
    expect(v.state.phase).toBe('review');
  });
  it.each(['Link-State','DUAL'] as const)('retires the ferry log and requires a fresh passage on %s Return', async option => {
    const h = await toPass(option);
    for (const id of ['W12','W13','W15','W17']) h.move(id);
    toKingdoms(throughPortal(h));
    const visit = kingdomsVisit(h)!;
    solveKingdoms(visit);
    expect(visit.advance('file',visit.state)?.phase).toBe('proven');
    visit.dispose();
    const s = h.current(), activity = worldLocation(s)!.safeState;
    const replay = previewWildernessReplay(s,activity,'return');
    if (!replay.ok) throw Error(replay.reason);
    expect(replay.retired).toEqual(expect.arrayContaining([objective,'spec007:O17']));
    const next = replay.decide(s,activity,{kind:'confirm',operationId:crypto.randomUUID(),segmentId:crypto.randomUUID()});
    if (!next.ok) throw Error(next.reason);
    const again = game(next.snapshot);
    again.move('W17','atlas');
    expect(() => again.move('W19','atlas')).toThrow(/O17/);
    toKingdoms(throughPortal(again));
    expect(kingdomsVisit(again)?.state.phase).toBe('ready');
    expect(rows(again.current())).toEqual([]);
    expect(again.current().episodes.spec007.activeRun!.archivedSegments).toEqual([segment(s)]);
  });
  it.each(['access','replaced','moved','pending','edited','refused','disposed'])('fences %s before filing', condition => {
    const h = kingdomsHost();
    h.state.snapshot = structuredClone(h.current());
    const v = kingdomsVisit(h)!;
    solveKingdoms(v);
    if (condition === 'access') h.state.allowed = false;
    if (condition === 'replaced') h.state.snapshot = structuredClone(h.current());
    if (condition === 'moved') h.move('W19');
    if (condition === 'pending') expect(h.access.travel.begin({kind:'walk',roomId:'spec007:W21'}).ok).toBe(true);
    if (condition === 'edited') Object.assign(segment(h.current()).journal,{personalNotes:'changed'});
    if (condition === 'refused') h.state.refuse = true;
    if (condition === 'disposed') v.dispose();
    expect(v.advance('file',v.state)).toBeNull();
    expect(rows(h.current())).toEqual([]);
    expect(h.state.installs).toBe(3);
  });
  it('admits earned observations and rejects tampering through both native readers', () => {
    const archive = JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-archive.json','utf8'));
    const images: WildernessSnapshot[] = [];
    for (const source of [undefined,'span','courier',archive]) {
      const h = kingdomsHost(source), v = kingdomsVisit(h)!, start = h.current();
      const routed = '2001:0DB8:20:1::E' + (images.length%2 + 1);
      const site = 'FD4B:7E23:91AC:1::E' + (images.length<2 ? 1:2);
      for (const action of [answers[0],choose(routed),choose('FE80:0:0:0:0:0:0:E1'),choose(site),...answers.slice(4)]) v.advance(action,v.state);
      expect(v.advance('file',v.state)).toMatchObject({phase:'proven',fields:{...proof,
        routed:routed.toLowerCase().replace('0db8','db8'),site:site.toLowerCase()}});
      const earned = h.current();
      expect(earned.episodes.spec001).toEqual(start.episodes.spec001);
      expect(earned.episodes.spec002).toEqual(start.episodes.spec002);
      expect(earned.player).toEqual(start.player);
      expect(earned.outcomeHistory).toEqual(start.outcomeHistory);
      expect(segment(earned).choices).toEqual(segment(start).choices);
      images.push(earned);
    }
    for (const earned of images.slice()) for (const patch of [
      {fields:{routed:'fe80::e1'}},{fields:{routed:'2001:db8:20:3::e1'}},{fields:{routed:'2001:db8:20:1::f'}},
      {fields:{neighbor:'fe80::e2'}},{fields:{neighbor:'fe80::e1%eth0'}},{fields:{site:'fd4b:7e23:91ac:2::7'}},
      {fields:{site:'2001:db8:20:1::e2'}},{fields:{port:'eth1'}},{fields:{attempt:1}},
      {family:'ipv4'},{scope:'station'},{stepId:'field-17'},{roomId:'spec007:W21'},{subjectId:'spec007:O17'},{staleReason:'retry'},
    ] as const) {
      const copy = structuredClone(earned), row = rows(copy)[0]!;
      if ('fields' in patch) Object.assign(row.fields,patch.fields);
      else Object.assign(row,patch);
      images.push(copy);
    }
    const reader = createWildernessImageReader(), bytes = images.map(s => Buffer.from(JSON.stringify(s)));
    const codes = bytes.map(row => {
      const read = reader.readNative(row);
      return read.status === 'invalid' ? read.code : read.status;
    });
    expect(codes.slice(0,4)).toEqual(Array(4).fill('ready'));
    expect(codes.slice(4)).not.toContain('ready');
    const out = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php',['-d','auto_prepend_file=','-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'],{ input:bytes.map(row => row.toString('base64')).join('\n') + '\n',
      encoding:'utf8',env:{ LANG:'C',LC_ALL:'C' },timeout:30_000 });
    expect(out.trim().split('\n').map(line => JSON.parse(line)[0])).toEqual(codes);
  },35_000);
});

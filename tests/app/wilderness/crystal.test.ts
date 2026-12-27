// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { crystalVisit } from '../../../src/app/wilderness/crystal-visit.ts';
import type { Ipv6RoutingAction } from '../../../src/domain/network/ipv6-routing.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import deck from '../../fixtures/spec007/T024/cases.json' with {type:'json'};
import { convene } from './council-campaign.ts';
import { throughPortal } from './gates-campaign.ts';
import { toKingdoms } from './kingdoms-campaign.ts';
import { crystalAnswers, crystalHost, solveCrystal, toCrystal } from './crystal-campaign.ts';
import { city, game, segment } from './road-campaign.ts';

const objective = 'spec007:O22';
const rows = (s:WildernessSnapshot) => segment(s).journal.evidence.filter(e=>e.subjectId===objective);
const trial = (index:number) => structuredClone(deck.cases[index]!.action) as Ipv6RoutingAction;
const field = (dual:boolean,routerId:string) => ({
  defaultVia:'fe80::2',port:'Gi0/1',ospfv3Peer:'Full',routerId,linkLocal:'fe80::a',
  backbone:dual?'EIGRP for IPv6':'OSPFv3',after:dual?['Y']:['ABD','ACED'],tooBig:[2,0],
});

describe('W22 · The Great Recalculation',()=>{
  it.each([
    ['Link-State',0,6,15,35],['Link-State',1,6,16,36],['DUAL',0,7,22,35],['DUAL',1,8,23,36],
  ] as const)('checks the %s T024 sequence %i / %i / %i / %i',async (accord,a,b,c,d)=>{
    const h=await crystalHost(accord), v=crystalVisit(h)!, first=h.current();
    const expected=field(accord==='DUAL',b===8?'192.0.2.23':'192.0.2.21');
    for (const [i,index] of [a,b,c,-1,d].entries()) {
      const s=v.state;
      expect(s.phase).toBe('ready');
      for (const action of ['file','retry',trial(4),trial(14),trial(19),trial(27),trial(30),trial(39),trial(42)] as const) {
        if (typeof action==='object' && action.type==='send' && i===3) continue;
        expect(v.advance(action,s)).toBe(s);
      }
      const next=v.advance(index<0 ? crystalAnswers(accord)[3]:trial(index),s)!;
      const reading=next.readings[i]!;
      expect(Object.isFrozen(reading)).toBe(true);
      if (index>=0) expect(reading.events).toEqual(deck.cases[index]!.expected.events);
      else expect(reading.events.at(-1)).toMatchObject({type:'source.pmtu',after:1280});
      expect(v.advance('file',s)).toBe(next);
      expect(h.current()).toBe(first);
    }
    expect(v.state.phase).toBe('review');
    const approved=v.advance('file',v.state)!;
    expect(approved).toMatchObject({phase:'proven',fields:expected});
    expect(rows(h.current())).toMatchObject([{fields:expected,attempt:1,id:segment(h.current()).proofs[objective]}]);
    expect(v.advance('file',approved)).toBe(approved);
    expect(segment(h.current()).choices).toEqual(segment(first).choices);
    const proof=rows(h.current());
    v.dispose();
    for (const exit of ['W21','W23','W20']) {
      h.move(exit);
      h.move('W22',exit==='W23'?'atlas':'walk');
      const again=crystalVisit(h)!;
      expect(again.state).toMatchObject({phase:'proven',fields:expected,readings:[]});
      expect(again.advance('retry',again.state)).toBe(again.state);
      again.dispose();
    }
    expect(rows(h.current())).toEqual(proof);
  });

  it('allows an unsigned visit with no assignment or filing',async ()=>{
    const h=await crystalHost(null), s=h.current(), v=crystalVisit(h)!;
    expect(v.accord).toBeNull();
    expect(v.state.phase).toBe('unsigned');
    for (const action of [...crystalAnswers('DUAL'),'file','retry'] as const) expect(v.advance(action,v.state)).toBe(v.state);
    expect(h.current()).toBe(s);
    expect(rows(s)).toEqual([]);
    h.move('W23');
    expect(crystalVisit(h)).toBeNull();
  });

  it.each(['Link-State','DUAL'] as const)('rejects missing or wrong components, restarts every sample on %s',async accord=>{
    const h=await crystalHost(accord), s=h.current(), v=crystalVisit(h)!;
    const valid=crystalAnswers(accord);
    const bad:[number,Ipv6RoutingAction][]=[
      [0,trial(2)],[0,trial(3)],[1,trial(9)],[1,trial(10)],[1,trial(11)],[1,trial(12)],[1,trial(13)],
      [2,trial(accord==='DUAL'?25:17)],[2,trial(accord==='DUAL'?26:18)],
      [2,trial(accord==='DUAL'?15:22)],[3,trial(37)],[3,trial(38)],
      [4,{...valid[4],retest:['tail','fit']}],
    ];
    for (const [index,action] of bad) {
      for (const sample of valid.slice(0,index)) v.advance(sample,v.state);
      const ready=v.state;
      if (index===3) expect(v.advance(valid[4],ready)).toBe(ready);
      const rejected=v.advance(action,ready)!;
      expect(rejected.phase).toBe('failed');
      expect(rejected.failed?.events.length).toBeGreaterThan(0);
      expect(v.advance('file',rejected)).toBe(rejected);
      const fresh=v.advance('retry',rejected)!;
      expect(fresh).toMatchObject({phase:'ready',attempt:ready.attempt+1,readings:[],failed:null});
      expect(fresh.stale.at(-1)).toEqual([...ready.readings,rejected.failed]);
      expect(v.advance(valid[2],ready)).toBe(fresh);
      expect(h.current()).toBe(s);
    }
    expect(v.advance('file',solveCrystal(v))?.phase).toBe('proven');
    expect(rows(h.current())).toMatchObject([{attempt:bad.length+1}]);
  });

  it('separates malformed content, stale controls and the mutable caller from proof',async ()=>{
    const h=await crystalHost('DUAL'), v=crystalVisit(h)!, s=v.state, plan=trial(0);
    expect(v.advance({type:'configure-static',routes:[]},s)).toBeNull();
    expect(v.state).toBe(s);
    expect(v.advance(trial(22),s)).toBe(s);
    if (plan.type!=='configure-static') throw Error();
    const next=v.advance(plan,s)!;
    Object.assign(plan.routes[0]!,{interface:null});
    expect(next.readings[0]!.action).toEqual(trial(0));
    for (const step of crystalAnswers('DUAL',' 203.0.113.2 ').slice(1)) v.advance(step,v.state);
    expect(v.advance('file',v.state)?.fields).toEqual(field(true,'203.0.113.2'));
  });

  it.each(['access','replaced','moved','pending','edited','refused','disposed'])('blocks %s filing',async condition=>{
    const h=await crystalHost('DUAL');
    h.state.snapshot=structuredClone(h.current());
    const v=crystalVisit(h)!, review=solveCrystal(v);
    if (condition==='access') h.state.allowed=false;
    if (condition==='replaced') h.state.snapshot=structuredClone(h.current());
    if (condition==='moved') h.move('W23');
    if (condition==='pending') expect(h.access.travel.begin({kind:'walk',roomId:'spec007:W21'}).ok).toBe(true);
    if (condition==='edited') Object.assign(segment(h.current()).choices['spec007:EW-B1']!,{option:'Link-State'});
    if (condition==='refused') h.state.refuse=true;
    if (condition==='disposed') v.dispose();
    expect(v.advance('file',review)).toBeNull();
    expect(rows(h.current())).toEqual([]);
  });

  it.each(['return','replay'] as const)('archives O22 on %s and requires new work on the opposite accord',async kind=>{
    const h=await crystalHost('DUAL'), v=crystalVisit(h)!;
    v.advance('file',solveCrystal(v));
    const s=h.current(), activity=worldLocation(s)!.safeState;
    const replay=previewWildernessReplay(s,activity,kind);
    if (!replay.ok) throw Error(replay.reason);
    expect(replay.retired).toContain(objective);
    const next=replay.decide(s,activity,{kind:'confirm',operationId:crypto.randomUUID(),segmentId:crypto.randomUUID(),
      ...(kind==='replay' && {runId:crypto.randomUUID()})});
    if (!next.ok) throw Error(next.reason);
    let fresh=game(next.snapshot);
    expect(()=>fresh.move('W22','atlas')).toThrow(kind==='return'?/O17/:/on foot/);
    expect(rows(next.snapshot)).toEqual([]);
    if (kind==='return') expect(next.snapshot.episodes.spec007.activeRun!.archivedSegments).toEqual([segment(s)]);
    else expect(next.snapshot.episodes.spec007.archivedRuns.at(-1)!.activeSegment).toEqual(segment(s));
    if (kind==='replay') {
      fresh=await crystalHost('Link-State',next.snapshot);
    } else {
      await convene(fresh,'Link-State');
      for (const id of ['W12','W13','W15','W17']) fresh.move(id);
      toCrystal(toKingdoms(throughPortal(fresh)));
    }
    const rebuilt=crystalVisit(fresh)!;
    expect(rebuilt.state.phase).toBe('ready');
    expect(rebuilt.advance('file',solveCrystal(rebuilt))?.fields).toEqual(field(false,'192.0.2.23'));
    expect(rows(fresh.current())[0]!.id).not.toBe(rows(s)[0]!.id);
  });

  it('preserves four origins and chosen IDs in both readers, with no tolerance on unrelated fields',async ()=>{
    const archive=JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-archive.json','utf8'));
    const images:WildernessSnapshot[]=[];
    for (const source of [undefined,city('span'),city('courier'),archive]) for (const accord of ['DUAL','Link-State'] as const) {
      const h=await crystalHost(accord,source), before=h.current(), v=crystalVisit(h)!;
      const id=['0.0.0.1','255.255.255.255','198.51.100.5','192.0.2.23'][images.length%4]!;
      expect(v.advance('file',solveCrystal(v,id))?.phase).toBe('proven');
      const s=h.current();
      expect(rows(s)[0]!.fields).toEqual(field(accord==='DUAL',id));
      expect(s.episodes.spec001).toEqual(before.episodes.spec001);
      expect(s.episodes.spec002).toEqual(before.episodes.spec002);
      expect(s.episodes.spec007.collection).toEqual(before.episodes.spec007.collection);
      expect(s.episodes.spec007.archivedRuns).toEqual(before.episodes.spec007.archivedRuns);
      expect(s.outcomeHistory).toEqual(before.outcomeHistory);
      expect(s.player).toEqual(before.player);
      images.push(s);
    }
    for (const s of images.slice(0,2)) {
      const dual=segment(s).choices['spec007:EW-B1']?.option==='DUAL';
      const invalid=['192.0.2.22','0.0.0.0','1.2.3.256','1.2.3.04','::1','1.2.3','1.2.3.4 ',' 1.2.3.4','1.2.3.4\n',7,null,['0.0.0.1']];
      for (const patch of [...invalid.map(routerId=>({routerId})),{port:'Gi0/2'},{defaultVia:'fe80::3'},
        {ospfv3Peer:'Loading'},{linkLocal:'fe80::b'},{backbone:dual?'OSPFv3':'EIGRP for IPv6'},
        {after:dual?['X']:['ABD']},{tooBig:[0,2]},{extra:true},null]) {
        const copy=structuredClone(s), row=rows(copy)[0]!;
        if (patch) Object.assign(row.fields,patch);
        else Object.assign(row,{staleReason:'retry'});
        images.push(copy);
      }
    }
    const reader=createWildernessImageReader(), bytes=images.map(s=>Buffer.from(JSON.stringify(s)));
    const codes=bytes.map((raw,i)=>{
      const result=reader.readNative(raw);
      if (result.status==='ready') expect(rows(result.snapshot)).toEqual(rows(images[i]!));
      return result.status==='invalid' ? result.code:result.status;
    });
    expect(codes.slice(0,8)).toEqual(Array(8).fill('ready'));
    expect(codes.slice(8)).not.toContain('ready');
    const out=execFileSync(process.env['NQ_PHP_BIN']??'php',['-d','auto_prepend_file=','-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'],{input:bytes.map(s=>s.toString('base64')).join('\n')+'\n',
      encoding:'utf8',env:{LANG:'C',LC_ALL:'C'},timeout:30_000});
    expect(out.trim().split('\n').map(line=>JSON.parse(line)[0])).toEqual(codes);
  },40_000);
});

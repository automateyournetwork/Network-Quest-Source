// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { beginX6, type MessengerVisit } from '../../../src/state/wilderness/tickets/X6.ts';
import { checkMessengerProfile, measureMessenger, probeMessenger, reviewMessenger,
  type Family, type Limits, type Remedy } from '../../../src/state/wilderness/tickets/messenger-trial.ts';
import { passageHost } from './passage-campaign.ts';
import { city, game, segment } from './road-campaign.ts';
import { universesHost } from './universes-campaign.ts';

const id='spec007:X6';
const rows=(s:WildernessSnapshot)=>segment(s).journal.evidence.filter(r=>r.subjectId===id);
const mtu=[1476,1476] as const;
type Plan={remedy:Remedy; limits:Record<Family,Limits>};
const standard:Plan={remedy:'MTU',limits:{IPv4:mtu,IPv6:mtu}};
const clamp:Plan={remedy:'MSS',limits:{IPv4:[1436,1436],IPv6:[1416,1416]}};
function run(v:MessengerVisit,plan=standard,scope:'station'|'core'='core',route:'loan'|'visit'='loan') {
  const {remedy,limits}=plan;
  for(const action of [{type:'start',scope,route,remedy},{type:'diagnose',finding:'filtered-feedback'},
    {type:'test',limits:limits.IPv4},'reverse','cross',{type:'diagnose',finding:'correlated-ptb'},
    {type:'test',limits:limits.IPv6},'reverse'] as const) {
    const old=v.state;
    expect(v.advance('file',old)).toBe(old);
    expect(v.advance(action,old)).toBeTruthy();
    expect(v.advance('retry',old)).toBe(v.state);
  }
  return v.state;
}

const cases=JSON.parse(readFileSync('tests/fixtures/spec007/T026/cases.json','utf8')).cases
  .filter((c:{profile:string})=>c.profile==='X6');
describe('X6 · The Messenger Who Was Too Large',()=>{
  it('includes all X6 records from the independent deck',()=>expect(cases).toHaveLength(33));
  for(const {id:name,initial,action,expected,scope} of cases) it(name,async ()=>{
    const {events,residual}=expected;
    const route=initial.stations.outer6.mode;
    if(action.type==='predict-probe') {
      const {family,feedbackControl}=initial.settings;
      const test=probeMessenger(family,action.direction,action.ipBytes,feedbackControl,action.claim)!;
      expect(test.events).toEqual(events);
      expect(test.correct).toBe(expected.outcome==='accepted');
      expect(test.received).toBe(residual.received);
      expect(test.cache).toBe(residual.cache);
      return;
    }
    if(action.type==='validate-content') {
      expect(checkMessengerProfile(initial.settings.invalidInput)).toEqual(events[0].reason);
      expect(residual.learnerFailure).toBe(false);
      return;
    }
    if(action.type==='exercise-and-submit') {
      const leg=(family:Family)=>measureMessenger(family,action.remedy,action.limits[family],1,action.test.includes('reverse'))!;
      const four=leg('IPv4'),six=leg('IPv6');
      const review=reviewMessenger(four,six);
      expect(review.events).toEqual(events);
      expect(review.observed).toEqual(residual.observed);
      expect(review.reason===null).toBe(residual.complete);
      expect(review.leads).toEqual(residual.leads);
      const h=await universesHost(), original=h.current(), v=beginX6(h)!;
      if(!action.test.includes('reverse')) {
        for(const a of [{type:'start',scope,route,remedy:action.remedy},{type:'diagnose',finding:'filtered-feedback'},
          {type:'test',limits:action.limits.IPv4},'cross','file'] as const) v.advance(a,v.state);
        expect(v.state.phase).toBe('reverse');
        expect(h.current()).toBe(original);
        return;
      }
      const state=run(v,action,scope,route);
      expect(state.legs).toEqual([four,six]);
      const done=v.advance('file',state)!;
      expect(done.reason).toBe(review.reason);
      if(!residual.complete) {
        expect(done.phase).toBe('failed');
        expect(h.current()).toBe(original);
        return;
      }
      expect(done.phase).toBe('proven');
      expect(segment(h.current()).proofs).toEqual({...segment(original).proofs,[id]:done.proof!.id});
      const [a,b]=rows(h.current());
      expect(a).toMatchObject({roomId:'spec007:W17',scope,kind:'observed',family:'ipv4',basisIds:[],
        fields:{icmp:[3,4,1476],filtered:true,mtu:1476,outBytes:[1280,1476],backBytes:[1280,1476]}});
      expect(b).toMatchObject({roomId:'spec007:W23',scope,kind:'proof',family:'ipv6',basisIds:[a!.id],
        fields:{icmp:[2,0,1476],mtu:1476,outBytes:[1280,1476],backBytes:[1280,1476]}});
      for(const leg of state.legs) {
        expect(leg.controls.map(c=>[c.direction,c.ip,c.wireIp,c.at])).toEqual([
          ['forward',1280,1304,leg.probes[0].flow.dst],['forward',1476,1500,leg.probes[0].flow.dst],
          ['reverse',1280,1304,leg.probes[1].flow.dst],['reverse',1476,1500,leg.probes[1].flow.dst]]);
        if(name.endsWith('.lower')) expect(leg.retests[0]!.innerIp).not.toContain(1476);
      }
      return;
    }
    const h=await universesHost();
    h.move('W17','atlas');
    const original=h.current(), v=beginX6(h)!, state=run(v), [four,six]=state.legs;
    expect(state.phase).toBe('review');
    if(action.type==='submit-evidence') {
      if(action.omitAllFrom) {
        const strip=(leg:typeof four)=>({...leg!,events:leg!.events.filter(e=>e.observer!==action.omitAllFrom)});
        const rejected=reviewMessenger(strip(four),strip(six));
        expect(rejected.missing).toBe(events[0].missing);
        expect(rejected.reason).toBe(events[1].reason);
        expect(rejected.retained).toEqual(residual.retained);
      } else {
        expect(action.replaceProvenance.observerFamily).toBe('IPv4-at-W23');
        expect(reviewMessenger({...four!,room:'spec007:W23'},six!).reason).toBe(events[1].reason);
      }
    } else if(action.type==='inspect-and-exit') {
      expect(state.legs[0]!.events.some(e=>e.observer===action.observer)).toBe(true);
      expect(worldLocation(original)!.roomId).toBe(events[1].room);
      expect(v.state).toBe(state);
      expect(v.state.revision).toBe(residual.revision);
      v.dispose();
      expect(v.advance('file',state)).toBeNull();
    } else {
      const retry=action.type==='retry-and-submit';
      expect(retry || action.type==='reconfigure-and-submit').toBe(true);
      const next=v.advance(retry?'retry':'change',state)!;
      expect(next.stale.at(-1)!.legs).toEqual(state.legs);
      expect(next.legs).toEqual(residual.currentReadings);
      expect(retry?next.attempt:next.revision).toBe(events.at(-1).current);
      expect(v.advance('file',state)).toBe(next);
      expect(v.advance('file',next)).toBe(next);
    }
    expect(h.current()).toBe(original);
  });

  it('offers W17 diagnosis before the portal opens, without discovering other rooms',()=>{
    const h=passageHost(), original=h.current(), v=beginX6(h)!;
    for(const a of [{type:'start',scope:'core',route:'loan',remedy:'MTU'},{type:'diagnose',finding:'filtered-feedback'},
      {type:'test',limits:mtu},'reverse','cross','file'] as const) v.advance(a,v.state);
    expect(v.state.phase).toBe('cross');
    expect(v.state.canCross).toBe(false);
    expect(v.state.legs).toHaveLength(1);
    expect(h.current()).toBe(original);
  });

  it('preserves optional credit through failed attempts and requires fresh core evidence',async ()=>{
    const h=await universesHost(), v=beginX6(h)!;
    v.advance('file',run(v,clamp,'station'));
    const first=h.current(), back=beginX6(h)!;
    expect(back.state.proof?.scope).toBe('station');
    back.advance('retry',back.state);
    back.advance({type:'start',scope:'core',route:'loan',remedy:'MTU'},back.state);
    back.advance({type:'diagnose',finding:'fits'},back.state);
    expect(back.state.phase).toBe('failed');
    expect(h.current()).toBe(first);
    back.advance('retry',back.state);
    const plan:Plan={remedy:'MTU',limits:{IPv4:[1390,1452],IPv6:[1280,1476]}};
    expect(back.advance('file',run(back,plan))?.phase).toBe('proven');
    expect(rows(h.current()).map(r=>[r.scope,r.attempt,r.staleReason])).toEqual([
      ['station',1,'retry'],['station',1,'retry'],['core',3,null],['core',3,null]]);
    const final=beginX6(h)!;
    expect(final.advance('retry',final.state)?.phase).toBe('proven');
  });

  it.each(['access','refused','pending','replaced','edited','moved','disposed'])('blocks %s before installation',async condition=>{
    const h=await universesHost();
    h.state.snapshot=structuredClone(h.current());
    const v=beginX6(h)!, state=run(v), original=h.current();
    if(condition==='access') h.state.allowed=false;
    if(condition==='refused') h.state.refuse=true;
    if(condition==='pending') expect(h.access.travel.begin({kind:'walk',roomId:'spec007:W22'}).ok).toBe(true);
    if(condition==='replaced') h.state.snapshot=structuredClone(h.current());
    if(condition==='edited') Object.assign(segment(original),{changed:true});
    if(condition==='moved') h.move('W22');
    if(condition==='disposed') v.dispose();
    expect(v.advance('file',state)).toBeNull();
    expect(rows(h.current())).toEqual([]);
  });

  it('rejects malformed setups and controls, stale or mixed legs',async ()=>{
    expect(probeMessenger('IPv6','forward',1501,null,'fits')).toBeNull();
    for(const limits of [[0,0],[1279,1476],[1476.1,1476],[1501,1501]] as const) {
      expect(measureMessenger('IPv6','MTU',limits,1,true)).toBeNull();
    }
    const a=measureMessenger('IPv4','MSS',[1401,1300],2,true)!;
    const b=measureMessenger('IPv6','MSS',[1300,1416],2,true)!;
    expect(reviewMessenger(a,b).reason).toBeNull();
    for(const patch of [{revision:1},{limits:mtu},{controls:b.controls.slice(1)},{remedy:'MTU' as const},
      {events:b.events.slice(1)},{probes:a.probes},{retests:a.retests}]) {
      expect(reviewMessenger(a,{...b,...patch}).reason).toBeTruthy();
    }
    const h=await universesHost(), v=beginX6(h)!;
    expect(v.advance({type:'start',route:'loan',scope:'core',remedy:'bad' as Remedy},v.state)).toBeNull();
    expect(v.state.phase).toBe('ready');
  });

  it.each(['return','replay'] as const)('retires the linked observations on %s',async kind=>{
    const h=await universesHost('DUAL'), v=beginX6(h)!;
    v.advance('file',run(v));
    const s=h.current(), activity=worldLocation(s)!.safeState;
    const replay=previewWildernessReplay(s,activity,kind);
    if(!replay.ok) throw Error(replay.reason);
    expect(replay.retired).toContain(id);
    const next=replay.decide(s,activity,{kind:'confirm',operationId:crypto.randomUUID(),segmentId:crypto.randomUUID(),
      ...(kind==='replay' && {runId:crypto.randomUUID()})});
    if(!next.ok) throw Error(next.reason);
    expect(rows(next.snapshot)).toEqual([]);
    expect(segment(next.snapshot).proofs[id]).toBeUndefined();
    expect(beginX6(game(next.snapshot))).toBeNull();
  });

  it('checks core, station and renewed proofs against both native readers',async ()=>{
    const images:WildernessSnapshot[]=[];
    for(const source of [undefined,city('span'),city('courier')]) {
      const h=await universesHost(null,source);
      h.move('W17','atlas');
      const before=h.current(), v=beginX6(h)!;
      expect(v.advance('file',run(v,clamp,'station'))?.phase).toBe('proven');
      images.push(h.current());
      const core=beginX6(h)!;
      core.advance('retry',core.state);
      expect(core.advance('file',run(core,standard,'core','visit'))?.phase).toBe('proven');
      const s=h.current();
      expect(s.episodes.spec001).toEqual(before.episodes.spec001);
      expect(s.episodes.spec002).toEqual(before.episodes.spec002);
      expect(s.outcomeHistory).toEqual(before.outcomeHistory);
      expect(s.player).toEqual(before.player);
      expect(segment(s).choices).toEqual(segment(before).choices);
      expect(segment(s).journal.mapRoomIds).toEqual(segment(before).journal.mapRoomIds);
      images.push(s);
    }
    const n=images.length;
    for(const s of images.slice(0,n)) {
      const fields=rows(s).at(-1)!.fields;
      const cases:[number,object][]=[
        [-2,{roomId:'spec007:W23'}],[-2,{sourceRoomId:'spec007:W23'}],[-2,{fields:{...fields,filtered:false}}],
        [-2,{scope:'station'===rows(s).at(-1)!.scope?'core':'station'}],[-2,{staleReason:'retry'}],
        [-1,{attempt:4}],[-1,{configurationRevision:9}],[-1,{basisIds:[]}],[-1,{family:'ipv4'}],
        [-1,{basisIds:[rows(s).at(-1)!.id]}],[-1,{fields:{...fields,icmp:[3,4,1476]}}],
        [-1,{fields:{...fields,backBytes:[1280]}}],[-1,{fields:{...fields,outBytes:[1280,1400]}}],
      ];
      for(const [i,patch] of cases) {
        const copy=structuredClone(s);
        Object.assign(rows(copy).at(i)!,patch);
        images.push(copy);
      }
    }
    const reader=createWildernessImageReader(), bytes=images.map(s=>Buffer.from(JSON.stringify(s)));
    const codes=bytes.map((raw,i)=>{
      const r=reader.readNative(raw);
      if(r.status==='ready') expect(rows(r.snapshot)).toEqual(rows(images[i]!));
      return r.status==='invalid'?r.code:r.status;
    });
    expect(codes.slice(0,n)).toEqual(Array(n).fill('ready'));
    expect(codes.slice(n)).not.toContain('ready');
    const out=execFileSync(process.env['NQ_PHP_BIN']??'php',['-d','auto_prepend_file=','-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'],{input:bytes.map(s=>s.toString('base64')).join('\n')+'\n',
      encoding:'utf8',env:{LANG:'C',LC_ALL:'C'},timeout:30_000});
    expect(out.trim().split('\n').map(line=>JSON.parse(line)[0])).toEqual(codes);
  },40_000);
});

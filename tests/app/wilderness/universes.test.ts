// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { expressVisit } from '../../../src/app/wilderness/express-visit.ts';
import { universesVisit } from '../../../src/app/wilderness/universes-visit.ts';
import type { ExpressAction } from '../../../src/domain/network/mpls.ts';
import type { Nat64Action } from '../../../src/domain/network/nat64.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import express from '../../fixtures/spec007/T021/cases.json' with {type:'json'};
import deck from '../../fixtures/spec007/T024/cases.json' with {type:'json'};
import { throughPortal } from './gates-campaign.ts';
import { city, game, segment } from './road-campaign.ts';
import { solveUniverses, universesAnswers, universesHost } from './universes-campaign.ts';

const objective='spec007:O23';
const rows=(s:WildernessSnapshot)=>segment(s).journal.evidence.filter(r=>r.subjectId===objective);
const trial=(i:number)=>structuredClone(deck.cases[i]!.action) as Nat64Action;
const client=['2001:db8:23:1::10',50023];
const translated={binding:'b23',session:'s23',src:['192.0.2.64',40023],dst:['198.51.100.7',50230]};
const fields={synth:'2001:db8:23:64::c633:6407',binding:'b23',session:'s23',request:client,replyAtMs:1000,
  receivedBy:client,native:'direct'};

describe('W23 · The Impossible Friendship',()=>{
  it.each([[null,46,66],['Link-State',47,67],['DUAL',48,66]] as const)(
    'admits %s with equivalent T024 synthesis %i and native choice %i',async (accord,dns,native)=>{
      const h=await universesHost(accord), initial=h.current(), v=universesVisit(h)!;
      const installs=h.state.installs;
      expect(segment(initial).proofs['spec007:O22']).toBeUndefined();
      for(const [i,index] of [dns,55,native].entries()) {
        const s=v.state;
        expect(s.phase).toBe('ready');
        for(const a of ['retry','file',trial(53),trial(51),trial(59),trial(60),trial(63),
          ...universesAnswers.filter((_,n)=>n!==i)] as const) expect(v.advance(a,s)).toBe(s);
        const action=trial(index), next=v.advance(action,s)!;
        const reading=next.readings[i]!;
        if(action.type==='exchange') Object.assign(action.request.src,{0:'::'});
        expect(reading.action).toEqual(trial(index));
        expect(reading.events).toEqual(deck.cases[index]!.expected.events);
        expect(Object.isFrozen(reading)).toBe(true);
        expect(v.advance('file',s)).toBe(next);
        expect(h.current()).toBe(initial);
      }
      const review=v.state;
      expect(review.phase).toBe('review');
      expect(v.advance('file',{...review})).toBe(review);
      const done=v.advance('file',review)!;
      expect(done).toMatchObject({phase:'proven',fields,translated});
      const image=h.current(), saved=rows(image);
      expect(saved).toMatchObject([
        {kind:'observed',family:'ipv4',stepId:'translated',attempt:1,fields:translated,basisIds:[]},
        {kind:'proof',family:'ipv6',stepId:'field-23',attempt:1,fields,basisIds:[saved[0]!.id],id:segment(image).proofs[objective]},
      ]);
      expect(segment(image).choices).toEqual(segment(initial).choices);
      expect(segment(image).proofs['spec007:X6']).toBeUndefined();
      expect(v.advance('file',review)).toBe(done);
      expect(v.advance('file',done)).toBe(done);
      expect(()=>h.move('W24')).toThrow(/O18/);
      h.move('W22');
      expect(universesVisit(h)).toBeNull();
      h.move('W23','atlas');
      const back=universesVisit(h)!;
      expect(back.state).toMatchObject({phase:'proven',fields,translated,readings:[]});
      expect(back.advance('retry',back.state)).toBe(back.state);
      expect(h.state.installs).toBe(installs+1);
      expect(rows(h.current())).toEqual(saved);
    });

  it('retires all components on retry and refuses an unmeasured return',async ()=>{
    const h=await universesHost(), first=h.current(), v=universesVisit(h)!;
    const [,exchange]=universesAnswers;
    const wrong:[number,Nat64Action][]=[
      [0,trial(49)],[0,trial(50)],[0,{type:'synthesize',address:'bogus'}],
      [1,trial(56)],[1,trial(57)],[1,{...exchange,expectSession:'s23alt'}],
      [1,{...exchange,expectClient:['2001:db8:23:1::11',50023]}],[1,{...exchange,replyAtMs:300000}],
      [2,trial(68)],[2,trial(69)],
    ];
    for(const [step,action] of wrong) {
      for(const a of universesAnswers.slice(0,step)) v.advance(a,v.state);
      const before=v.state, failed=v.advance(action,before)!;
      expect(failed.phase).toBe('failed');
      expect(failed.failed?.events.at(-1)?.type).toBe('prediction.rejected');
      expect(v.advance('file',failed)).toBe(failed);
      const next=v.advance('retry',failed)!;
      expect(next).toMatchObject({phase:'ready',attempt:before.attempt+1,readings:[],failed:null});
      expect(next.stale.at(-1)).toEqual([...before.readings,failed.failed]);
      expect(v.advance(trial(54),before)).toBe(next);
      expect(h.current()).toBe(first);
    }
    const dns=v.advance(trial(47),v.state)!;
    expect(v.advance({...exchange,replyAtMs:999},dns)).toBe(dns);
    expect(v.advance({...exchange,request:{...exchange.request,checksum:'1234'}},dns)).toBeNull();
    expect(v.advance({...exchange,request:{...exchange.request,dst:['2001:db8::7',50230]}},dns)).toBeNull();
    expect(v.state).toBe(dns);
    v.advance(trial(54),dns);
    v.advance(trial(67),v.state);
    expect(v.advance('file',v.state)?.phase).toBe('proven');
    expect(rows(h.current()).map(r=>r.attempt)).toEqual([wrong.length+1,wrong.length+1]);
  });

  it.each(['access','replaced','moved','pending','edited','refused','disposed'])('blocks %s filing',async condition=>{
    const h=await universesHost();
    h.state.snapshot=structuredClone(h.current());
    const v=universesVisit(h)!, review=solveUniverses(v);
    if(condition==='access') h.state.allowed=false;
    if(condition==='replaced') h.state.snapshot=structuredClone(h.current());
    if(condition==='moved') h.move('W22');
    if(condition==='pending') expect(h.access.travel.begin({kind:'walk',roomId:'spec007:W22'}).ok).toBe(true);
    if(condition==='edited') Object.assign(segment(h.current()),{id:crypto.randomUUID()});
    if(condition==='refused') h.state.refuse=true;
    if(condition==='disposed') v.dispose();
    expect(v.advance('file',review)).toBeNull();
    expect(rows(h.current())).toEqual([]);
  });

  it('opens both W24 roads with O18 and O23, without an Accord',async ()=>{
    const h=await universesHost(), v=universesVisit(h)!;
    v.advance('file',solveUniverses(v));
    h.move('W17','atlas');
    h.move('W18');
    expect(()=>h.move('W24')).toThrow(/O18/);
    const train=expressVisit(h)!;
    train.advance(express.cases.find(c=>c.id==='NW18.express.through')!.action as Extract<ExpressAction,{type:'run'}>,train.state);
    expect(train.advance('file',train.state)?.phase).toBe('proven');
    for(const r of ['W24','W23','W24','W18']) h.move(r);
  });

  it.each(['return','replay'] as const)('archives both rows on %s and requires fresh work',async kind=>{
    const h=await universesHost('DUAL'), v=universesVisit(h)!;
    v.advance('file',solveUniverses(v));
    const s=h.current(), activity=worldLocation(s)!.safeState;
    const replay=previewWildernessReplay(s,activity,kind);
    if(!replay.ok) throw Error(replay.reason);
    expect(replay.retired).toContain(objective);
    const next=replay.decide(s,activity,{kind:'confirm',operationId:crypto.randomUUID(),segmentId:crypto.randomUUID(),
      ...(kind==='replay' && {runId:crypto.randomUUID()})});
    if(!next.ok) throw Error(next.reason);
    let fresh=game(next.snapshot);
    expect(rows(next.snapshot)).toEqual([]);
    expect(()=>fresh.move('W23','atlas')).toThrow(kind==='return'?/O17/:/on foot/);
    if(kind==='return') {
      for(const id of ['W10','W12','W13','W15','W17']) fresh.move(id);
      throughPortal(fresh);
      for(const id of ['W20','W22','W23']) fresh.move(id);
    } else fresh=await universesHost(null,next.snapshot);
    const rebuilt=universesVisit(fresh)!;
    expect(rebuilt.state.phase).toBe('ready');
    expect(rebuilt.advance('file',solveUniverses(rebuilt))?.phase).toBe('proven');
    for(const r of rows(fresh.current())) expect(rows(s).map(e=>e.id)).not.toContain(r.id);
  });

  it('preserves four origins and checks the linked rows with both readers',async ()=>{
    const archive=JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-archive.json','utf8'));
    const images:WildernessSnapshot[]=[];
    for(const source of [undefined,city('span'),city('courier'),archive]) for(const accord of [null,'DUAL','Link-State'] as const) {
      const h=await universesHost(accord,source), before=h.current(), v=universesVisit(h)!;
      expect(v.advance('file',solveUniverses(v))?.phase).toBe('proven');
      const s=h.current();
      expect(s.episodes.spec001).toEqual(before.episodes.spec001);
      expect(s.episodes.spec002).toEqual(before.episodes.spec002);
      expect(s.episodes.spec007.collection).toEqual(before.episodes.spec007.collection);
      expect(s.episodes.spec007.archivedRuns).toEqual(before.episodes.spec007.archivedRuns);
      expect(s.outcomeHistory).toEqual(before.outcomeHistory);
      expect(s.player).toEqual(before.player);
      images.push(s);
    }
    for(const s of images.slice(0,3)) {
      const cases:[number,object][]=[
        [0,{fields:{...translated,src:['192.0.2.64',40017]}}],[0,{fields:{...translated,dst:['198.51.100.7',50231]}}],
        [0,{fields:{...translated,binding:'b17'}}],[0,{fields:{...translated,session:'s17'}}],[0,{staleReason:'retry'}],
        [1,{basisIds:[]}],[1,{basisIds:[rows(s)[1]!.id]}],[1,{attempt:2}],[1,{family:'ipv4'}],[1,{staleReason:'retry'}],
        ...[{synth:'64:ff9b::c633:6407'},{native:'nat64'},{replyAtMs:999},{binding:'b17'},{session:'s23alt'},
          {request:['2001:db8:23:1::11',50023]},{receivedBy:[client[0],50024]}].map(p=>[1,{fields:{...fields,...p}}] as [number,object]),
      ];
      for(const [i,patch] of cases) {
        const copy=structuredClone(s);
        Object.assign(rows(copy)[i]!,patch);
        images.push(copy);
      }
    }
    const reader=createWildernessImageReader(), bytes=images.map(s=>Buffer.from(JSON.stringify(s)));
    const codes=bytes.map((raw,i)=>{
      const r=reader.readNative(raw);
      if(r.status==='ready') expect(rows(r.snapshot)).toEqual(rows(images[i]!));
      return r.status==='invalid'?r.code:r.status;
    });
    expect(codes.slice(0,12)).toEqual(Array(12).fill('ready'));
    expect(codes.slice(12)).not.toContain('ready');
    const out=execFileSync(process.env['NQ_PHP_BIN']??'php',['-d','auto_prepend_file=','-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'],{input:bytes.map(s=>s.toString('base64')).join('\n')+'\n',
      encoding:'utf8',env:{LANG:'C',LC_ALL:'C'},timeout:30_000});
    expect(out.trim().split('\n').map(line=>JSON.parse(line)[0])).toEqual(codes);
  },40_000);
});

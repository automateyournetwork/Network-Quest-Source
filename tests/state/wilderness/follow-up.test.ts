// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import type { WildernessSnapshot, WildernessVerdict } from '../../../src/state/wilderness/campaign-types.ts';
import { wildernessFollowUp, visitPortQuestions } from '../../../src/state/wilderness/follow-up.ts';
import { admitWildernessCampaign } from '../../../src/state/wilderness/postern.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { beginX6 } from '../../../src/state/wilderness/tickets/X6.ts';
import { createVerdict } from '../../../src/state/wilderness/verdict.ts';
import { game, segment } from '../../app/wilderness/road-campaign.ts';

const examples:Record<string,WildernessSnapshot> = JSON.parse(execFileSync(process.execPath,
  ['--input-type=module','--eval',`
    import { paths } from './docs/evidence/spec007/review/hearing-paths.mjs';
    console.log(JSON.stringify(Object.fromEntries([...paths()].map(({label,image})=>[label,image]))));
  `],{encoding:'utf8',maxBuffer:16*1024*1024}));
const signature='spec007:EW-B2', invitation='spec007:item-quartermasters-invitation';
const lead='spec007:lead-great-crossing', ticket='spec007:X6', service='spec007:X7';
const run=(image:WildernessSnapshot)=>image.episodes.spec007.activeRun!;
const rows=(image:WildernessSnapshot)=>segment(image).journal.evidence;
const step=(image:WildernessSnapshot,key:string)=>rows(image).find(row=>row.stepId===key)!;
const journey={status:'verified',forward:['M','G','L','H'],reply:['H','L','R','G','M']};
const four={...journey,source:'192.0.2.31',destination:'198.51.100.7'};
const six={...journey,source:'2001:db8:1::31',destination:'2001:db8:24::7'};
const unknown={status:'not verified'};
const finding={tag:'layer4-question',layer3Credit:0};
const route=(name='minimum',end='E1',stations=false)=>structuredClone(examples[name+'/Link-State/'+end+'/'+(stations?'stations':'core')]!);

function unsigned(image=route()) {
  const s=segment(image), ledger=image.episodes.spec007;
  Object.assign(s.journal,{evidence:rows(image).filter(e=>e.subjectId!=='spec007:O24' && e.subjectId!==lead)});
  Object.assign(s.choices,{[signature]:null});
  Object.assign(run(image),{safeState:'stable-exploration'});
  Object.assign(ledger.collection,{itemIds:ledger.collection.itemIds.filter(i=>i!==invitation)});
  Object.assign(image,{outcomeHistory:image.outcomeHistory.slice(0,-1)});
  return image;
}
function readers(valid:WildernessSnapshot[],invalid:WildernessSnapshot[]) {
  const images=[...valid,...invalid];
  for(const [i,image] of images.entries()) {
    expect(!!admitWildernessCampaign(image),'TS '+i).toBe(i<valid.length);
    expect(!!wildernessFollowUp(image),'follow-up '+i).toBe(i<valid.length);
  }
  const input=images.map(image=>Buffer.from(JSON.stringify(image)).toString('base64')+'\n').join('');
  const output=execFileSync(process.env['NQ_PHP_BIN']??'php',
    ['-d','auto_prepend_file=','-d','auto_append_file=','tests/state/wilderness/campaign-parity.php'],
    {input,encoding:'utf8',env:{LANG:'C',LC_ALL:'C'},timeout:30_000});
  expect(output.trim().split('\n').map(line=>JSON.parse(line)[0]==='ready')).toEqual(images.map((_,i)=>i<valid.length));
}

describe('F1–F4 · the two letters and the future boundary',()=>{
  it('binds every T059 dispatch, family, signature, header card and ticket to its actual source',()=>{
    expect(Object.keys(examples)).toHaveLength(80);
    for(const [label,image] of Object.entries(examples)) {
      const before=JSON.stringify(image), [name,accord,ending,scope]=label.split('/');
      const {runId,origin}=run(image), s=segment(image), verdict=s.choices[signature]!;
      const closed=ending!=='E4', both=ending==='E3';
      const result=wildernessFollowUp(image)!;
      expect(result,label).toMatchObject({adventureId:image.adventureId,runId,segmentId:s.segmentId,origin,
        accord,verdict:'spec007:EW-'+ending,operationId:verdict.operationId,invitation,
        harbor:{destination:'The Great Crossing',layer:4,status:'future boundary',playable:false},
        currentCity:name==='minimum'?'waiting':['archive','compact'].includes(name!)?'shutdown':'filed',
        postern:{fieldOnly:!['postern','returned'].includes(name!),onward:closed?'closed':'open'},
        crossing:{id:lead,evidenceId:step(image,'bundles').id,protocol:closed?[6,17]:[],nextHeader:both?[17,60]:[],
          received:[1,3,4,3],missing:[2],question:'Who makes sure everything arrives?',answer:''}});
      const {postern,crossing}=result;
      const receipt=origin.kind==='direct'?null:origin.leadId;
      expect(postern!.receipt).toEqual(receipt?{id:receipt,status:'Gateway received locally; onward route unknown.'}:null);
      if(closed) {
        expect(postern!.delivery).toMatchObject({...four,evidenceId:verdict.hearing['ipv4Id']});
        expect(postern!.report).toBeNull();
        expect(crossing!.ipv4).toEqual(postern!.delivery);
      } else {
        expect(postern!.delivery).toBeNull();
        expect(postern!.report).toMatchObject({id:verdict.hearing['reportId'],fields:step(image,'report').fields});
        expect(crossing!.ipv4).toEqual(unknown);
      }
      if(both) expect(crossing!.ipv6).toMatchObject({...six,evidenceId:verdict.hearing['ipv6Id']});
      else expect(crossing!.ipv6).toEqual(unknown);
      expect(result.questions).toHaveLength(scope==='stations'?1:0);
      expect(JSON.stringify(image)).toBe(before);
      expect(Object.isFrozen(result.crossing)).toBe(true);
    }
  },30000);

  it('preserves a service dispatch when a later city shutdown seals the Postern',()=>{
    const image=route('postern'), later=route('archive');
    Object.assign(image.episodes,{spec002:later.episodes.spec002});
    Object.assign(image,{outcomeHistory:[...image.outcomeHistory,...later.outcomeHistory.filter(e=>
      e.episodeId==='spec002' && e.operationId===later.episodes.spec002.activeRun.choices['IC-B2']!.operationId)]});
    expect(wildernessFollowUp(image)).toMatchObject({origin:run(image).origin,currentCity:'shutdown',
      postern:{receipt:{status:'Gateway received locally; onward route unknown.'},delivery:four}});
  });

  it('signs optional native journeys on either Accord, reads no extra header card and attaches both closure reports',async()=>{
    const good:WildernessSnapshot[]=[], bad:WildernessSnapshot[]=[];
    for(const accord of ['DUAL','Link-State'] as const) for(const end of ['E1','E2','gap','leak'] as const) {
      const host=game(unsigned(structuredClone(examples['postern/'+accord+'/E1/core']!)));
      const desk=createVerdict(host,()=>true);
      const closure=end==='gap'||end==='leak';
      const option:WildernessVerdict['option']=closure?'spec007:EW-E4':end==='E1'?'spec007:EW-E1':'spec007:EW-E2';
      const trial=desk.rehearse({accord,policy:end==='leak'?'observe':'reject',summary:end==='gap'?'withdrawn':'restored',
        ...end==='E1'?{static:'s24' as const}:{}},{ipv6:true,translation:false})!;
      if(closure) expect(desk.report(trial.report!)).toBe(true);
      const warning=desk.review(option)!;
      expect(wildernessFollowUp(host.current())).toMatchObject({postern:null,crossing:null,invitation:null});
      expect(await desk.confirm(warning,{detail:1,repeat:false})).toBe('signed');
      const image=host.current(), result=wildernessFollowUp(image)!;
      good.push(image);
      expect(result.crossing!.nextHeader).toEqual([]);
      expect(result.invitation).toBe(invitation);
      if(closure) {
        expect(result.postern).toMatchObject({onward:'open',report:{fields:{to:'Atlas',certify:false,
          finding:end==='gap'?'missing-return-summary':'unfiltered-leak',
          retest:end==='gap'?'restore-summary-and-recheck-both-ways':'filter-leak-and-recheck-both-ways'}}});
        expect(result.crossing).toMatchObject({ipv4:unknown,ipv6:unknown,protocol:[]});
        continue;
      }
      const key=end==='E1'?'static-letter6':'letter6', witness=step(image,key);
      expect(result.crossing!.ipv6).toMatchObject({...six,evidenceId:witness.id,remedyId:witness.basisIds[0]});
      const equivalent=structuredClone(image);
      Object.assign(step(equivalent,key),{basisIds:[witness.basisIds[0]!.toUpperCase()]});
      Object.assign(step(equivalent,key).fields,{source:'2001:0db8:0001:0000:0000:0000:0000:0031'});
      expect(wildernessFollowUp(equivalent)!.crossing!.ipv6).toMatchObject({status:'verified',source:step(equivalent,key).fields['source']});
      good.push(equivalent);
      for(const patch of [{staleReason:'retry'},{attempt:witness.attempt+1},{configurationRevision:witness.configurationRevision+1},
        {configuration:'old'},{profileId:'spec007:ticket-X7-v1'},{scope:'station'},{basisIds:[step(image,'letter4').id]},
        {stepId:end==='E1'?'letter6':'static-letter6'},{fields:{...witness.fields,reply:['H','L','G','M']}}]) {
        const copy=structuredClone(image);
        Object.assign(step(copy,key),patch);
        bad.push(copy);
      }
    }
    readers(good,bad);
  },30000);

  it('never substitutes a stale optional trip, a different successful rehearsal or an unrelated trial under closure',()=>{
    const original=route('minimum','E2'), extra=structuredClone(step(route('minimum','E3'),'letter6'));
    const path=step(original,'dynamic');
    Object.assign(extra,{id:crypto.randomUUID(),basisIds:[path.id],attempt:path.attempt,configurationRevision:path.configurationRevision});
    const other=structuredClone(original), s=segment(other);
    // An admitted static observation can share a trial with another remedy.
    // Only the signed static basis can authenticate an optional static trip.
    const mixed=route();
    const pinned=step(mixed,'static');
    const dynamic={...path,id:crypto.randomUUID(),attempt:pinned.attempt,configurationRevision:pinned.configurationRevision};
    const foreign={...extra,basisIds:[dynamic.id],attempt:dynamic.attempt,configurationRevision:dynamic.configurationRevision};
    const index=rows(mixed).indexOf(pinned);
    Object.assign(segment(mixed).journal,{evidence:[...rows(mixed).slice(0,index),dynamic,pinned,foreign,...rows(mixed).slice(index+1)]});
    expect(wildernessFollowUp(mixed)!.crossing!.ipv6).toEqual(unknown);
    const old=[path,extra].map(row=>({...row,id:crypto.randomUUID(),staleReason:'retry'}));
    old[1]!.basisIds=[old[0]!.id];
    const selected=rows(other).findIndex(r=>r.id===path.id);
    Object.assign(s.journal,{evidence:[...rows(other).slice(0,selected),...old,
      ...rows(other).slice(selected).map(row=>({...row,attempt:row.attempt+1}))]});
    expect(wildernessFollowUp(other)!.crossing!.ipv6).toEqual(unknown);
    const closure=route('minimum','E4'), report=step(closure,'report');
    const observed=[dynamic,foreign].map(row=>({...row,attempt:report.attempt,configurationRevision:report.configurationRevision}));
    const cause=rows(closure).findIndex(row=>row.id===report.basisIds[0]);
    Object.assign(segment(closure).journal,{evidence:[...rows(closure).slice(0,cause),...observed,...rows(closure).slice(cause)]});
    expect(wildernessFollowUp(closure)!.crossing!.ipv6).toEqual(unknown);
    readers([mixed,other,closure],[]);
  });

  it('withholds all leads on foreign, broken, stale or unsourced records',()=>{
    const bad:WildernessSnapshot[]=[];
    for(const change of [
      (image:WildernessSnapshot)=>Object.assign(run(image).origin,{leadId:crypto.randomUUID()}),
      (image:WildernessSnapshot)=>Object.assign(step(image,'letter4'),{staleReason:'configuration'}),
      (image:WildernessSnapshot)=>Object.assign(step(image,'bundles').fields,{received:[1,2,3,4]}),
      (image:WildernessSnapshot)=>Object.assign(step(image,'bundles').fields,{protocol:[]}),
      (image:WildernessSnapshot)=>Object.assign(segment(image).journal,{evidence:rows(image).filter(e=>e.stepId!=='bound')}),
      (image:WildernessSnapshot)=>Object.assign(image.episodes.spec007.collection,{itemIds:[]}),
      (image:WildernessSnapshot)=>Object.assign(image,{outcomeHistory:image.outcomeHistory.slice(0,-1)}),
    ]) {
      const image=route('archive','E3');
      change(image);
      bad.push(image);
    }
    readers([],bad);
  });

  it('uses the actual UDP trace lead until a trial changes, independently of X7 and signed delivery',()=>{
    const host=game(unsigned()), desk=createVerdict(host,()=>true);
    for(const mode of ['echo','udp','drop','blocked'] as const) {
      const trial=desk.rehearse({accord:'Link-State',summary:'restored',policy:mode==='blocked'?'observe':'reject'},
        {style:mode==='echo'?'echo':'udp',configuration:mode==='drop'?'drop':'clear',ipv6:mode==='udp'})!;
      const questions=visitPortQuestions(trial);
      if(mode==='udp') expect(questions).toMatchObject([{...finding,family:'ipv4',finding:'closed-udp-probe-port'},
        {...finding,family:'ipv6',finding:'closed-udp-probe-port'}]);
      else expect(questions).toEqual([]);
      desk.reset();
      expect(visitPortQuestions(desk.trial)).toEqual([]);
      expect(wildernessFollowUp(host.current())!.questions).toEqual([]);
    }
  });
});

function fileMessenger(host:ReturnType<typeof game>,remedy:'MSS'|'MTU',scope:'station'|'core') {
  const visit=beginX6(host)!;
  if(visit.state.proof) visit.advance('retry',visit.state);
  const v4=remedy==='MSS'?1435:1476, v6=remedy==='MSS'?1416:1476;
  for(const action of [{type:'start',remedy,scope,route:'loan'},{type:'diagnose',finding:'filtered-feedback'},
    {type:'test',limits:[v4,v4]},'reverse','cross',{type:'diagnose',finding:'correlated-ptb'},
    {type:'test',limits:[v6,v6]},'reverse'] as const) visit.advance(action,visit.state);
  expect(visit.state.phase).toBe('review');
  expect(visit.advance('file',visit.state)?.phase).toBe('proven');
  visit.dispose();
  return host.current();
}

describe('F3 · current ticket questions grant no objective, signature or item',()=>{
  it('binds the MSS control to the current X6 pair, retaining old MTU-only rows without inferring a lead',()=>{
    const fresh:WildernessSnapshot[]=[], bad:WildernessSnapshot[]=[];
    for(const first of ['MSS','MTU'] as const) {
      const host=game(unsigned());
      host.move('W23');
      for(const scope of ['station','core'] as const) {
        const remedy=scope==='station'?first:first==='MSS'?'MTU':'MSS';
        const original=host.current(), image=fileMessenger(host,remedy,scope);
        fresh.push(image);
        const proof=rows(image).find(e=>e.id===segment(image).proofs[ticket])!;
        const result=wildernessFollowUp(image)!;
        expect(segment(image).proofs).toEqual({...segment(original).proofs,[ticket]:proof.id});
        expect(result).toMatchObject({postern:null,crossing:null,invitation:null});
        if(remedy==='MTU') {
          expect(result.questions).toEqual([]);
          continue;
        }
        const control=rows(image).find(e=>e.id===proof.basisIds[0])!;
        expect(result.questions).toMatchObject([{...finding,ticketId:ticket,source:'MSS',proofId:proof.id,
          evidenceId:control.id,scope,udpBytes:1500,mtu:1476}]);
        for(const patch of [{lead:'verified'},{udpBytes:1476},{udpReceived:true},{source:'MTU'}]) {
          const copy=structuredClone(image);
          Object.assign(rows(copy).find(e=>e.id===control.id)!.fields,patch);
          bad.push(copy);
        }
      }
    }
    readers(fresh,bad);
  },30000);

  it('reads the X7 station on either side of the hearing and keeps both possible causes distinct',()=>{
    const good:WildernessSnapshot[]=[], bad:WildernessSnapshot[]=[];
    for(const cause of ['denied','absent-listener']) for(const done of [true,false]) {
      const image=route('minimum','E4',true);
      if(!done) unsigned(image);
      const row=step(image,'service'), line=cause==='denied'?20:null;
      Object.assign(row.fields,{service:cause,line});
      const result=wildernessFollowUp(image)!;
      expect(result.questions).toMatchObject([{...finding,ticketId:service,source:'port',proofId:row.id,service:cause,line}]);
      expect(result.invitation).toBe(done?invitation:null);
      if(!done) expect(result.crossing).toBeNull();
      else expect(result.crossing!.ipv4).toEqual(unknown);
      good.push(image);
      const edited=structuredClone(image);
      Object.assign(step(edited,'service').fields,{echoReply:false});
      bad.push(edited);
    }
    readers(good,bad);
  });

  it('keeps a partial X6 out of the log, then signs E3 with the actual MSS pair without credit for the lead',async()=>{
    const host=game(unsigned());
    host.move('W23');
    const complete=fileMessenger(host,'MSS','core');
    const partial=structuredClone(complete), s=segment(partial);
    Object.assign(s.journal,{evidence:rows(partial).filter(row=>row.stepId!=='tunnel-v6')});
    Object.assign(s,{proofs:Object.fromEntries(Object.entries(s.proofs).filter(([key])=>key!==ticket))});
    expect(wildernessFollowUp(partial)).toMatchObject({questions:[],invitation:null,crossing:null});
    host.move('W24');
    const desk=createVerdict(host,()=>true), option='spec007:EW-E3';
    desk.rehearse({accord:'Link-State',policy:'reject',summary:'restored'},{ipv6:true});
    expect(await desk.confirm(desk.review(option)!,{detail:0,repeat:false})).toBe('signed');
    const signed=host.current(), questions=wildernessFollowUp(complete)!.questions;
    expect(questions).toMatchObject([{...finding,source:'MSS',scope:'core'}]);
    expect(wildernessFollowUp(signed)).toMatchObject({invitation,questions,crossing:{ipv4:four,ipv6:six}});
    expect(segment(signed).proofs).toEqual(segment(complete).proofs);
    readers([partial,complete,signed],[]);
  });

  it.each(['return','replay'] as const)('retains the Invitation without a fresh lead after %s',kind=>{
    const image=route('minimum','E3',true), state=worldLocation(image)!.safeState;
    const preview=previewWildernessReplay(image,state,kind);
    if(!preview.ok) throw Error(preview.reason);
    const result=preview.decide(image,state,{kind:'confirm',operationId:crypto.randomUUID(),segmentId:crypto.randomUUID(),
      ...kind==='replay'?{runId:crypto.randomUUID()}:{}});
    if(!result.ok) throw Error(result.reason);
    expect(wildernessFollowUp(result.snapshot)).toMatchObject({invitation,postern:null,crossing:null,questions:[],verdict:null});
    expect(wildernessFollowUp(image)!.crossing!.ipv6).toMatchObject(six);
  });
});

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { IncidentPlan } from '../../../src/domain/network/incident.ts';
import type { AccordAccount, AccordRequest } from '../../../src/state/wilderness/accord.ts';
import type { WildernessSnapshot, WildernessVerdict } from '../../../src/state/wilderness/campaign-types.ts';
import { admitWildernessCampaign } from '../../../src/state/wilderness/postern.ts';
import { createVerdict, verdictDocket } from '../../../src/state/wilderness/verdict.ts';
import { translationWitness } from '../../../src/state/wilderness/verdict-hearing.ts';
import { game, segment } from '../../app/wilderness/road-campaign.ts';

type Accord = IncidentPlan['accord'];
type Option = WildernessVerdict['option'];
type Story = { id:string; variant:string; initial:{ accord:Accord; origin:'spare'|'courier'|'dead'|'blank';
  proofs:string[]; verdict:'EW-E1'|'EW-E2'|'EW-E3'|'EW-E4' }; action:{ response:string };
  expected:{ reason?:string; events:{ type:string; missing?:string[]; label?:string; closes?:string[] }[] } };
const deck: { cases:Story[]; profiles:{ harbor:{ tables:{ guidance:Record<string,{room:string; route:string[]}> } } } } =
  JSON.parse(readFileSync('tests/fixtures/spec007/T027/cases.json','utf8'));
const origins = { blank:'minimum', spare:'postern', courier:'returned', dead:'archive' };
const signature = 'spec007:EW-B2', accordKey = 'spec007:EW-B1', invitation = 'spec007:item-quartermasters-invitation';
const lead = 'spec007:lead-great-crossing', subject = 'spec007:O24';
const click = { detail:1, repeat:false };
const gap = { to:'Atlas', condition:'unverified-return', finding:'missing-return-summary',
  retest:'restore-summary-and-recheck-both-ways', certify:false } as const;
const leak = { to:'Atlas', condition:'unsafe-forwarding', finding:'unfiltered-leak',
  retest:'filter-leak-and-recheck-both-ways', certify:false } as const;
const options = ['spec007:EW-E1','spec007:EW-E2','spec007:EW-E3','spec007:EW-E4'] as const;
const run = (image:WildernessSnapshot) => image.episodes.spec007.activeRun!;
const hearing = (image:WildernessSnapshot) => segment(image).journal.evidence.filter(e=>e.subjectId===subject || e.subjectId===lead);

// Strip the hearing and its awards from the independent T059 examples.
// No sample outcome, eligibility or hearing fields are provided to the player.
const images:Record<string,WildernessSnapshot> = JSON.parse(execFileSync(process.execPath,
  ['--input-type=module','--eval',`
    import { paths } from './docs/evidence/spec007/review/hearing-paths.mjs'
    const arrivals={}
    for (const {label,image} of paths()) if (label.endsWith('/E3/core') || label.startsWith('minimum/') && label.endsWith('/core')) arrivals[label]=image
    console.log(JSON.stringify(arrivals))
  `], { encoding:'utf8', maxBuffer:4*1024*1024 }));
function arrival(accord:Accord='Link-State', route='minimum', omit:string[]=[]):WildernessSnapshot {
  const image = structuredClone(images[route+'/'+accord+'/E3/core']!);
  const active = segment(image), collection = image.episodes.spec007.collection;
  Object.assign(run(image),{ safeState:'stable-exploration' });
  Object.assign(active.choices,{ [signature]:null });
  const skipped = [subject,lead,...omit];
  Object.assign(active.journal,{ evidence:active.journal.evidence.filter(e=>!skipped.includes(e.subjectId)) });
  Object.assign(active,{ proofs:Object.fromEntries(Object.entries(active.proofs).filter(([id])=>!skipped.includes(id))) });
  Object.assign(collection,{ itemIds:collection.itemIds.filter(id=>id!==invitation) });
  Object.assign(image,{ outcomeHistory:image.outcomeHistory.slice(0,-1) });
  return image;
}
function prepare(desk:ReturnType<typeof createVerdict>, accord:Accord, option:Option) {
  const trial=desk.rehearse({ accord,policy:'reject',summary:option===options[3]?'withdrawn':'restored',
    ...option===options[0] && { static:'s24' } },{ ipv6:option===options[2] });
  if (option===options[3]) expect(desk.report(gap)).toBe(true);
  return trial;
}

describe('T145 · The Last Router',()=>{
  it('matches the eight canonical hearings and all 32 T027 stories without touching a prior realm',async()=>{
    const stories=deck.cases.filter(row=>row.variant==='story');
    expect(stories).toHaveLength(32);
    expect(stories.filter(row=>row.initial.origin==='blank')).toHaveLength(8);
    for (const { initial:{accord,origin,verdict},expected,id } of stories) {
      const initial=arrival(accord,origins[origin]), before=JSON.stringify(initial), host=game(initial);
      const desk=createVerdict(host,()=>true);
      const option = ('spec007:'+verdict) as Option;
      expect(desk.docket(),id).toMatchObject({ missing:[],accord,verdict:null });
      expect(desk.review(option)).toBeNull();
      expect(prepare(desk,accord,option)).toBeTruthy();
      const warning=desk.review(option)!;
      const shown=expected.events.find(e=>e.type==='warning.shown')!;
      expect(warning,id).toMatchObject({ option,account:false,confirm:shown.label,back:'Back to preparation',
        separate:true,timed:false,focus:'Back to preparation' });
      for(const name of shown.closes!) expect(warning.text).toContain(name);
      expect(warning.text).toMatch(/W09.*W01/);
      expect(host.current()).toBe(initial);
      expect(await desk.confirm(warning,click),id).toBe('signed');
      const image=host.current(), fresh=segment(image), record=fresh.choices[signature]!;
      const assignment=accord==='Link-State'?'abr-summary':'stub-summary';
      expect(record).toMatchObject({ option,warningVersion:1,accordOperationId:fresh.choices[accordKey]!.operationId,
        assignmentId:fresh.journal.evidence.find(e=>e.stepId===assignment)!.id,
        proofIds:Array.from({length:23},(_,i)=>fresh.proofs['spec007:O'+String(i+1).padStart(2,'0')]) });
      expect(Object.keys(record.ticketIds)).toEqual(option===options[2]?['spec007:X1','spec007:X2','spec007:X6']:['spec007:X1','spec007:X2']);
      expect(fresh.proofs).toEqual(segment(initial).proofs);
      expect(hearing(image).map(e=>e.stepId)).toEqual(({
        'EW-E1':['static','letter4','bundles'], 'EW-E2':['dynamic','letter4','bundles'],
        'EW-E3':['dynamic','letter4','letter6','bound','bundles'], 'EW-E4':['return-gap','report','bundles'],
      })[verdict]);
      expect(hearing(image).at(-1)!.basisIds).toEqual(Object.values(record.hearing));
      expect(image.outcomeHistory).toEqual([...initial.outcomeHistory,{ episodeId:'spec007',runId:run(initial).runId,
        segmentId:fresh.segmentId,operationId:record.operationId }]);
      expect(image.episodes.spec007.collection.itemIds).toEqual([...initial.episodes.spec007.collection.itemIds,invitation]);
      expect(image.episodes.spec001).toEqual(initial.episodes.spec001);
      expect(image.episodes.spec002).toEqual(initial.episodes.spec002);
      expect(run(image).origin).toEqual(run(initial).origin);
      expect(JSON.stringify(initial)).toBe(before);
      expect(await desk.confirm(warning,click)).toBe('blocked');
      expect(createVerdict(host,()=>true).review(options[0])).toBeNull();
      expect(host.state.installs).toBe(1);
    }
  },30000);

  it('lists and refuses all 184 one-proof omissions, including impossible walks',()=>{
    const omissions=deck.cases.filter(row=>row.variant==='single-omission');
    expect(omissions).toHaveLength(184);
    for (const {id,initial,expected} of omissions) {
      const image=arrival(initial.accord), current=segment(image);
      const inputs=initial.proofs.map(key=>'spec007:O'+key.slice(1));
      const retained=Object.entries(current.proofs).filter(([key])=>!key.startsWith('spec007:O') || inputs.includes(key));
      Object.assign(current,{ proofs:Object.fromEntries(retained) });
      const docket=verdictDocket(run(image)), missing=expected.events[0]!.missing!;
      expect(docket.missing.map(row=>row.objectiveId),id).toEqual(missing);
      const { room,route }=deck.profiles.harbor.tables.guidance[missing[0]!]!;
      expect(docket.missing[0],id).toMatchObject({roomId:room,path:route,back:[...route].reverse()});
      expect(docket.text).toContain(docket.missing[0]!.observe);
      // A missing proof reference alone invalidates the native image.
      // The projection gives advice, never a waiver for a broken save.
      const host=game(image), desk=createVerdict(host,()=>true);
      expect(desk.rehearse({accord:initial.accord,policy:'reject',summary:'restored'})).toBeNull();
      expect(desk.review(('spec007:'+initial.verdict) as Option)).toBeNull();
      expect(host.state.installs).toBe(0);
    }
  },30000);

  it('leaves the docket readable and both exits open with playable gaps or no Accord',()=>{
    for(const accord of ['Link-State','DUAL'] as const) for (const exit of ['W18','W23']) {
      const host=game(arrival(accord,'minimum',['spec007:O05','spec007:O16'])), initial=host.current();
      const desk=createVerdict(host,()=>true), list=desk.docket()!;
      expect(list.missing.map(m=>m.objectiveId)).toEqual(['spec007:O05','spec007:O16']);
      for (const {path,back,observe} of list.missing) {
        expect(list.text).toContain(path.map(id=>id.slice(8)).join(' to '));
        expect(list.text).toContain(back.map(id=>id.slice(8)).join(' to '));
        expect(list.text).toContain(observe);
      }
      for(const option of options) {
        expect(prepare(desk,accord,option)).toBeTruthy();
        expect(desk.review(option)).toBeNull();
      }
      expect(host.current()).toBe(initial);
      host.move(exit);
      expect(desk.docket()).toBeNull();
    }
  });
});

describe('T145 · controls, incident and trial witnesses',()=>{
  it('matches the T025 O07 retest, map route and both exits before proof',()=>{
    const trials=JSON.parse(readFileSync('tests/fixtures/spec007/T025/cases.json','utf8')).cases;
    const exercise=trials.find((x:{id:string})=>x.id==='NW24.docket.inspect');
    const [,gap,exit]=exercise.expected.events;
    const image=arrival('Link-State','minimum',exercise.initial.missing);
    Object.assign(segment(image).journal,{mapRoomIds:[...new Set(exercise.initial.walk)]});
    const host=game(image), desk=createVerdict(host,()=>true);
    expect(desk.docket()).toMatchObject({ missing:[{ objectiveId:gap.proof,roomId:gap.room,
      observe:gap.retest,path:gap.walkBack,shortcut:gap.directions }],exits:exit.rooms });
    host.move('W08','atlas');
    host.move('W07');
    host.move('W24','atlas');
    expect(segment(host.current()).proofs).toEqual(segment(image).proofs);
  });

  it('allows rehearsal but no signature without EW-B1, and no actions without W24 rights',()=>{
    const image=arrival('Link-State','minimum',[9,10,11,15,22].map(i=>'spec007:O'+String(i).padStart(2,'0')));
    Object.assign(segment(image).choices,{ [accordKey]:null });
    const host=game(image), desk=createVerdict(host,()=>true);
    expect(desk.docket()?.text).toContain('EW-B1 is unsigned');
    for(const accord of ['Link-State','DUAL'] as const) for(const option of options) {
      expect(prepare(desk,accord,option)).toMatchObject({ eligible:[] });
      expect(desk.review(option)).toBeNull();
    }
    host.state.allowed=false;
    expect(desk.docket()).toBeNull();
    expect(desk.rehearse({accord:'DUAL',policy:'observe',summary:'withdrawn'})).toBeNull();
    expect(host.state.installs).toBe(0);
  });

  it('runs only winning tracked paths and requires a protected summary, forward letter and witnessed return',()=>{
    for(const accord of ['Link-State','DUAL'] as const) {
      const host=game(arrival(accord)), desk=createVerdict(host,()=>true);
      for(const policy of ['observe','reject'] as const) {
        for(const route of ['s24','s25','s32','lostTie','noTrack','noBackup','noFloat'] as const) {
          const trial=desk.rehearse({accord,policy,static:route,summary:'restored'})!;
          const accepted=policy==='reject'?['s24','s25','s32','lostTie']:['s25','s32'];
          expect(trial.eligible.includes(options[0]),route).toBe(accepted.includes(route));
          const warning=desk.review(options[0]);
          expect(!!warning).toBe(accepted.includes(route));
          if (warning) {
            expect(warning.text.includes('unfiltered')).toBe(policy==='observe');
            desk.cancel(warning);
          }
        }
      }
      for(const summary of ['withdrawn','noDiscard'] as const) {
        const trial=desk.rehearse({accord,policy:'reject',summary},{ipv6:true})!;
        expect(trial.eligible).toEqual([]);
        expect(trial.retest).toMatch(/summary|Null0/);
      }
      const dynamic={accord,policy:'reject',summary:'restored'} as const;
      expect(desk.rehearse(dynamic,{observers:'source',ipv6:true})?.eligible).toEqual([]);
      expect(desk.rehearse(dynamic,{style:'udp',configuration:'drop'})?.eligible).toEqual([]);
      expect(desk.rehearse(dynamic,{style:'udp',configuration:'filtered',ipv6:true})?.eligible).toEqual(options.slice(1,3));
      expect(desk.rehearse(dynamic,{ipv6:true,translation:false})?.eligible).toEqual([options[1]]);
      expect(desk.rehearse(dynamic)?.eligible).toEqual([options[1]]);
      expect(desk.rehearse({...dynamic,accord:accord==='Link-State'?'DUAL':'Link-State'})).toBeNull();
      expect(desk.rehearse(dynamic,{configuration:'unknown'} as never)).toBeNull();
      expect(desk.rehearse({...dynamic,route:'claimed'} as never)).toBeNull();
      expect(desk.review(options[1])).toBeNull();
      expect(host.state.installs).toBe(0);
    }
  });

  it('allows an evidenced refusal for the selected leak or withdrawn return, never for silence alone',async()=>{
    for(const report of [gap,leak]) {
      const host=game(arrival()), desk=createVerdict(host,()=>true);
      desk.rehearse({accord:'Link-State',policy:'reject',summary:'restored'}, {style:'udp',configuration:'filtered'});
      expect(desk.report(report)).toBe(false);
      const trial=desk.rehearse({accord:'Link-State',policy:report===gap?'reject':'observe',summary:'withdrawn'});
      expect(trial?.eligible).toEqual([]);
      expect(desk.review(options[3])).toBeNull();
      for (const wrong of [null,{},report===gap?leak:gap,{...report,certify:true},{...report,to:'M'},
        {...report,retest:null},{...report,condition:null},{...report,finding:null},{...report,extra:true}]) {
        expect(desk.report(wrong as never)).toBe(false);
        expect(desk.review(options[3])).toBeNull();
      }
      expect(desk.report(report)).toBe(true);
      expect(desk.trial?.eligible).toEqual([options[3]]);
      const warning=desk.review(options[3])!;
      expect(warning.text).toContain('withholding delivery certification');
      expect(await desk.confirm(warning,{detail:0,repeat:false})).toBe('signed');
      const rows=hearing(host.current());
      expect(rows.map(row=>row.stepId)).toEqual([report===gap?'return-gap':'leak','report','bundles']);
      expect(rows[1]!.fields).toEqual(report);
      expect(rows[2]!.fields).toEqual({ protocol:[], nextHeader:[], received:[1,3,4,3], missing:[2] });
      expect(run(host.current()).safeState).toBe('safe-continue');
    }
  });

  it('keeps X6 optional for every other signature and refuses station-only X6 for EW-E3',()=>{
    for(const i of [0,1]) {
      const image=arrival('Link-State','minimum',i?[]:['spec007:X6']);
      const collection=image.episodes.spec007.collection;
      Object.assign(collection,{ itemIds:collection.itemIds.filter(id=>!id.endsWith('enchanted-measuring-tape')) });
      if (i) for (const row of segment(image).journal.evidence) {
        if(row.subjectId==='spec007:X6') Object.assign(row,{scope:'station'});
      }
      const desk=createVerdict(game(image),()=>true);
      expect(prepare(desk,'Link-State',options[2])?.eligible).toEqual([options[1]]);
      expect(desk.review(options[2])).toBeNull();
      for(const option of [options[0],options[1],options[3]]) {
        prepare(desk,'Link-State',option);
        expect(desk.review(option)).toBeTruthy();
      }
    }
  });

  it('preserves optional IPv6 separately and refuses cross-basis, cross-Accord and stale substitutions in both readers',async()=>{
    const probes:WildernessSnapshot[]=[];
    const expected:string[]=[];
    for(const option of [options[0],options[1],options[2]]) {
      const host=game(arrival()), desk=createVerdict(host,()=>true);
      desk.rehearse({accord:'Link-State',summary:'restored',policy:'reject',...option===options[0]&&{static:'lostTie'}},
        {ipv6:true,style:'udp',configuration:'filtered'});
      expect(await desk.confirm(desk.review(option)!,click)).toBe('signed');
      const image=host.current(), signed=segment(image).choices[signature]!;
      const [path,,six]=hearing(image);
      expect(six!.stepId).toBe(option===options[0]?'static-letter6':'letter6');
      expect(six!.basisIds).toEqual([path!.id]);
      expect(signed.hearing['ipv6Id']).toBe(option===options[2]?six!.id:undefined);
      expect(hearing(image).at(-1)!.fields['nextHeader']).toEqual(option===options[2]?[17,60]:[]);
      probes.push(image);
      expected.push('ready');
      for(const change of [{attempt:six!.attempt+1},{configurationRevision:1},{staleReason:'retry'},
        {basisIds:[hearing(image)[1]!.id]}, {fields:{...six!.fields,igp:'EIGRP for IPv6'}},
        {stepId:option===options[0]?'letter6':'static-letter6'}]) {
        const copy=structuredClone(image);
        Object.assign(hearing(copy)[2]!,change);
        expect(admitWildernessCampaign(copy)).toBeNull();
        probes.push(copy);
        expected.push('invalid');
      }
    }
    const result=execFileSync(process.env['NQ_PHP_BIN']??'php',
      ['-d','auto_prepend_file=','-d','auto_append_file=','tests/state/wilderness/campaign-parity.php'],
      {input:probes.map(image=>Buffer.from(JSON.stringify(image)).toString('base64')).join('\n')+'\n',
        encoding:'utf8',env:{LANG:'C',LC_ALL:'C'},timeout:15000});
    expect(result.trim().split('\n').map(line=>JSON.parse(line)[0]==='ready'?'ready':'invalid')).toEqual(expected);
  });

  it('cancels each T027 warning and rejects stale, repeated and held activation',async()=>{
    for(const row of deck.cases.filter(row=>row.variant==='warning')) {
      const {accord,verdict}=row.initial, option=('spec007:'+verdict) as Option;
      const initial=arrival(accord),host=game(initial),desk=createVerdict(host,()=>true);
      prepare(desk,accord,option);
      const warning=desk.review(option)!;
      expect(warning,row.id).toBeTruthy();
      expect(desk.review(option)).toBeNull();
      const response=row.action.response;
      if(['Escape','cancel','Back to preparation'].includes(response)) desk.cancel(warning);
      else if(response==='held-key') expect(await desk.confirm(warning,{repeat:true,detail:0})).toBe('blocked');
      else if(response==='previous-click') expect(await desk.confirm(warning,{repeat:false,detail:2})).toBe('blocked');
      else expect(await desk.confirm(warning,undefined as never)).toBe('blocked');
      desk.reset();
      expect(await desk.confirm(warning,click)).toBe('blocked');
      expect(host.current()).toBe(initial);
    }
    const host=game(arrival()), desk=createVerdict(host,()=>true);
    prepare(desk,'Link-State',options[0]);
    const pending=desk.review(options[0])!;
    expect(await desk.confirm({...pending},click)).toBe('blocked');
    prepare(desk,'Link-State',options[1]);
    expect(await desk.confirm(pending,click)).toBe('blocked');
    const next=desk.review(options[1])!;
    Object.assign(segment(host.current()).journal,{personalNotes:'another trial'});
    expect(await desk.confirm(next,click)).toBe('blocked');
    expect(host.state.installs).toBe(0);
  });
});

function backed(accord:Accord='DUAL',route='minimum') {
  const initial=arrival(accord,route), host=game(initial), calls:AccordRequest[]=[];
  const session={generation:4,revision:1,adventureId:initial.adventureId};
  const io={
    current:()=>session,
    async submit(req:AccordRequest) {
      calls.push(req);
      return io.send(req);
    },
    send:(async()=>({status:503,body:null})) as AccordAccount['submit'],
  };
  const desk=createVerdict(host,()=>true,io);
  return {desk,host,initial,io,calls,session};
}

// T117's CLI fixture is shared. It sends the exact UTF-8 body through
// T068, checks the slot bytes, retries under revocation and reads decisions.
function submit(image:WildernessSnapshot,request:AccordRequest,mode:string):Awaited<ReturnType<AccordAccount['submit']>> {
  return JSON.parse(execFileSync(process.env['NQ_PHP_BIN']??'php',
    ['-d','auto_prepend_file=','-d','auto_append_file=','tests/state/wilderness/accord.php'],
    {input:JSON.stringify([image,request,mode]),encoding:'utf8',env:{LANG:'C',LC_ALL:'C'},timeout:15000}));
}

describe('T145 · account choice, one slot',()=>{
  it('signs all eight complete pairs with T068 and replays a dropped response byte for byte',async()=>{
    for(const accord of ['Link-State','DUAL'] as const) for(const option of options) {
      const {desk,host,initial,io,calls}=backed(accord);
      let retained:Awaited<ReturnType<AccordAccount['submit']>>;
      io.send=async request=>{
        if (calls.length===1) {
          retained=submit(initial,request,'inline');
          throw Error('dropped response');
        }
        return retained;
      };
      prepare(desk,accord,option);
      const warning=desk.review(option)!;
      expect(warning.text).toContain('account');
      const first=desk.confirm(warning,click);
      expect(await desk.confirm(warning,click)).toBe('blocked');
      expect(await first).toBe('unconfirmed');
      expect(host.current()).toBe(initial);
      expect(desk.review(option)).toBeNull();
      expect(desk.rehearse({accord,policy:'observe',summary:'withdrawn'})).toBeNull();
      expect(await desk.retry()).toBe('signed');
      expect(calls).toHaveLength(2);
      expect(calls[1]).toBe(calls[0]);
      expect(calls[0]!.generation).toBe(4);
      expect(segment(host.current()).choices[signature]).toMatchObject({ option,operationId:calls[0]!.operationId });
      expect(host.state.installs).toBe(1);
      expect(await desk.retry()).toBe('blocked');
    }
  },30000);

  it.each([['denied','rejected'],['conflict','conflict'],['retired','superseded'],['revoked','unconfirmed'],
    ['reference','signed']])('handles %s at the real PHP boundary',async(mode,status)=>{
    const {desk,host,initial,io,session}=backed();
    if(mode==='conflict') session.revision++;
    if(mode==='reference') Object.assign(session,{base:createHash('sha256').update(JSON.stringify(initial)).digest('hex')});
    io.send=async request=>submit(initial,request,mode);
    prepare(desk,'DUAL',options[2]);
    expect(await desk.confirm(desk.review(options[2])!,click)).toBe(status);
    expect(host.state.installs).toBe(Number(status==='signed'));
    if(status!=='signed') expect(host.current()).toBe(initial);
  },20000);

  it('rejects receipts without matching authority and stale evidence, including retained earlier work',async()=>{
    for(const fault of ['receipt','missing','other-segment','opposing','stale','generation','revoked','disposed']) {
      const {desk,host,initial,io,session}=backed();
      io.send=async request=>{
        const proof:WildernessSnapshot=JSON.parse(request.body).proof;
        const {choices,segmentId,proofs}=segment(proof), {runId}=run(proof), {adventureId}=proof;
        const body={action:signature,operationId:request.operationId,adventureId,runId,segmentId,
          revision:1,signature:choices[signature]};
        const decisions={revision:1,adventureId,active:{choices,runId,segmentId},staleObservations:{}};
        if(fault==='receipt') return {status:200,body:{...body,operationId:crypto.randomUUID()},decisions};
        if(fault==='missing') return {status:200,body};
        if(fault==='other-segment') decisions.active.segmentId=crypto.randomUUID();
        if(fault==='opposing') decisions.active.choices={...choices,[signature]:null};
        if(fault==='stale') decisions.staleObservations={[proofs['spec007:O02']!]:'retry'};
        if(fault==='generation') session.generation++;
        if(fault==='revoked') host.state.allowed=false;
        if(fault==='disposed') desk.dispose();
        return {status:200,body,decisions};
      };
      prepare(desk,'DUAL',options[0]);
      expect(await desk.confirm(desk.review(options[0])!,click),fault)
        .toBe(['receipt','missing'].includes(fault)?'unconfirmed':'superseded');
      expect(host.current()).toBe(initial);
    }
  });

  it('fences a lost operation against later edits, invalid sessions and changed authority before send',async()=>{
    const {desk,host,calls}=backed();
    prepare(desk,'DUAL',options[2]);
    expect(await desk.confirm(desk.review(options[2])!,click)).toBe('unconfirmed');
    host.state.snapshot=structuredClone(host.current());
    expect(await desk.retry()).toBe('superseded');
    expect(calls).toHaveLength(1);
    for(const cause of ['revision','owner','wrong-adventure','denied','no-session']) {
      const current=backed();
      prepare(current.desk,'DUAL',options[1]);
      if(cause==='no-session') current.session.revision=0;
      const warning=current.desk.review(options[1]);
      if(cause==='no-session') expect(warning).toBeNull();
      else {
        if(cause==='revision') current.session.revision++;
        if(cause==='owner') current.session.generation++;
        if(cause==='wrong-adventure') Object.assign(current.session,{adventureId:crypto.randomUUID()});
        if(cause==='denied') current.host.state.allowed=false;
        expect(await current.desk.confirm(warning!,click)).toBe('blocked');
      }
      expect(current.calls).toHaveLength(0);
      expect(current.host.current()).toBe(current.initial);
    }
  });
});

describe('T145 · independent evidence controls',()=>{
  it('replays the T027 translation records, including orphan, missing response, changed binding and stale captures',()=>{
    const {translations}=JSON.parse(readFileSync('tests/fixtures/spec007/T027/cases.json','utf8'))
      .profiles.harbor.tables.observations;
    for(const [name,capture] of Object.entries(translations)) {
      expect(!!translationWitness(capture),name).toBe(name==='bound');
    }
    expect(translationWitness(translations.bound)).toEqual({ inside:['2001:db8:23::31',41111],
      outside:['192.0.2.160',50111],remote:['198.51.100.7',40001],reply:['2001:db8:23::31',41111] });
  });

  it('distinguishes a retry from changing and restoring a setting and uses only the last attempt',async()=>{
    const host=game(arrival()), desk=createVerdict(host,()=>true);
    const plan={accord:'Link-State',policy:'reject',summary:'restored'} as const;
    desk.rehearse(plan);
    desk.rehearse(plan);
    desk.rehearse({...plan,summary:'withdrawn'});
    desk.rehearse(plan);
    expect(desk.stale.map(row=>[row.attempt,row.configurationRevision,row.reason])).toEqual([
      [1,0,'retry'],[2,0,'configuration'],[3,1,'configuration']]);
    expect(await desk.confirm(desk.review(options[1])!,click)).toBe('signed');
    expect(hearing(host.current()).every(row=>row.attempt===4 && row.configurationRevision===2)).toBe(true);
  });

  it('binds retained references through a Return, rejects retired replacements and preserves a prior Invitation',async()=>{
    const image:WildernessSnapshot=JSON.parse(readFileSync(
      'specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json','utf8'));
    const active=segment(image), early=run(image).archivedSegments[0]!;
    Object.assign(active.journal,{evidence:active.journal.evidence.filter(e=>![subject,lead].includes(e.subjectId))});
    Object.assign(active.choices,{[signature]:null});
    Object.assign(run(image),{safeState:'stable-exploration'});
    Object.assign(image,{outcomeHistory:image.outcomeHistory.slice(0,-1)});
    const host=game(image),desk=createVerdict(host,()=>true);
    expect(desk.docket()?.missing).toEqual([]);
    expect(prepare(desk,'Link-State',options[2])?.eligible).toContain(options[2]);
    expect(await desk.confirm(desk.review(options[2])!,click)).toBe('signed');
    const result=host.current(),record=segment(result).choices[signature]!;
    expect(result.episodes.spec007.collection.itemIds.filter(id=>id===invitation)).toHaveLength(1);
    expect(result.outcomeHistory.slice(0,-1)).toEqual(image.outcomeHistory);
    for (let i=0;i<23;i++) {
      const key='spec007:O'+String(i+1).padStart(2,'0');
      if(i<8) expect(record.proofIds[i]).toBe(early.proofs[key]);
      const stale=structuredClone(result);
      const from=i<8?image.episodes.spec007.archivedRuns[0]!.activeSegment:early;
      expect(from.proofs[key]).toBeDefined();
      Object.assign(segment(stale).choices[signature]!.proofIds,{[i]:from.proofs[key]});
      expect(admitWildernessCampaign(stale)).toBeNull();
    }
  });

  it('refuses the native equivalents of all 145 T027 evidence defects and all 184 omitted signatures in both readers',()=>{
    // Project one independent case at a time into T059's compact vocabulary.
    // No T027 alias is a runtime record or a client-supplied eligibility bit.
    const probes:string[]=[], ids:string[]=[];
    for (const row of deck.cases.filter(x=>x.variant==='evidence' || x.variant==='single-omission')) {
      const {accord,verdict}=row.initial;
      const candidate=structuredClone(images['minimum/'+accord+'/'+verdict.slice(3)+'/core']!);
      const current=segment(candidate), claim=current.choices[signature]!;
      const event=(step:string)=>current.journal.evidence.find(e=>e.stepId===step)!;
      const edit=(step:string,fields:object)=>Object.assign(event(step).fields,fields);
      const change=(step:string,fields:object)=>Object.assign(event(step),fields);
      const missing=(step:string)=>Object.assign(current.journal,{evidence:current.journal.evidence.filter(e=>e.stepId!==step)});
      const other=accord==='DUAL'?'OSPFv2':'EIGRP';
      switch(row.expected.reason) {
        case 'missing-proof': {
          const i=Number(row.expected.events[0]!.missing![0]!.slice(-2))-1;
          Object.assign(claim,{proofIds:claim.proofIds.filter((_,n)=>n!==i)});
          break;
        }
        case 'unsigned-accord': Object.assign(current.choices,{[accordKey]:null}); break;
        case 'hearing-closed': {
          const desk=createVerdict(game(candidate),()=>true);
          expect(desk.docket()?.verdict).toBe(claim.option);
          expect(desk.rehearse({accord,summary:'restored',policy:'reject'})).toBeNull();
          Object.assign(candidate,{outcomeHistory:[...candidate.outcomeHistory,candidate.outcomeHistory.at(-1)]});
          break;
        }
        case 'no-reply-at-source': edit('letter4',{reply:['H','L']}); break;
        case 'no-destination-observation': edit('letter4',{forward:['M','G','L']}); break;
        case 'trace-alone': missing('letter4'); break;
        case 'prior-configuration': change('letter4',{configurationRevision:event('letter4').configurationRevision+1}); break;
        case 'return-withdrawn': edit('letter4',{summary:null}); break;
        case 'unsafe-aggregate': edit('letter4',{remainder:null}); break;
        case 'leak-unfiltered': edit('dynamic',{leak:'unfiltered'}); break;
        case 'wrong-accord-IGP': edit('dynamic',{igp:other}); break;
        case 'no-IGP-evidence': edit('dynamic',{igp:null}); break;
        case 'no-BGP-evidence': edit('dynamic',{bgp:null}); break;
        case 'no-rehearsed-loss': edit('dynamic',{lost:null}); break;
        case 'BFD-unobserved': edit('dynamic',{bfdMs:0}); break;
        case 'detection-without-convergence': edit('dynamic',{installed:null}); break;
        case 'pre-failure-route': edit('dynamic',{via:'X'}); break;
        case 'old-delivery': change('letter4',{atMs:300}); break;
        case 'static-won-instead-of-dynamic': change('dynamic',{stepId:'static'}); break;
        case 'X6-required': Reflect.deleteProperty(claim.ticketIds,'spec007:X6'); break;
        case 'X6-one-way': edit('tunnel-v6',{backBytes:[]}); break;
        case 'X6-stale': change('tunnel-v6',{staleReason:'retry'}); break;
        case 'X6-wrong-run': Object.assign(claim.ticketIds,{'spec007:X6':crypto.randomUUID()}); break;
        case 'no-IPv6-letter': missing('letter6'); break;
        case 'no-IPv6-reply': edit('letter6',{reply:['H','L']}); break;
        case 'no-IPv6-arrival': edit('letter6',{forward:['M','G','L']}); break;
        case 'old-IPv6-delivery': change('letter6',{atMs:300}); break;
        case 'wrong-IPv6-IGP': edit('letter6',{igp:accord==='DUAL'?'OSPFv3':'EIGRP for IPv6'}); break;
        case 'missing-IPv6-IGP': edit('letter6',{igp:null}); break;
        case 'no-translation-record': missing('bound'); break;
        case 'translation-no-reply': edit('bound',{reply:[]}); break;
        case 'translation-no-initiation': edit('bound',{inside:[]}); break;
        case 'translation-unmatched-binding': edit('bound',{outside:['192.0.2.160',50112]}); break;
        case 'translation-stale': change('bound',{staleReason:'configuration'}); break;
        case 'longer-leak-wins': edit('static',{leak:'unfiltered'}); break;
        case 'same-prefix-lower-AD-leak': edit('static',{prefix:'198.51.100.0/25',leak:'unfiltered',distance:25}); break;
        case 'untracked-primary': edit('static',{timeoutMs:null}); break;
        case 'missing-backup': edit('static',{backup:null}); break;
        case 'backup-not-floating': edit('static',{distance:1}); break;
        case 'dynamic-only': change('static',{stepId:'dynamic'}); break;
        case 'report-required': missing('report'); break;
        case 'not-filed-with-Atlas': edit('report',{to:null}); break;
        case 'missing-risk': edit('report',{condition:null}); break;
        case 'contradictory-certification': edit('report',{certify:true}); break;
        case 'missing-support': change('report',{basisIds:[]}); break;
        case 'silence-alone-insufficient': edit('report',{finding:'silent-hop'}); break;
        default: throw Error(row.id);
      }
      expect(admitWildernessCampaign(candidate),row.id).toBeNull();
      probes.push(Buffer.from(JSON.stringify(candidate)).toString('base64'));
      ids.push(row.id);
    }
    expect(probes).toHaveLength(329);
    const raw=execFileSync(process.env['NQ_PHP_BIN']??'php',
      ['-d','auto_prepend_file=','-d','auto_append_file=','tests/state/wilderness/campaign-parity.php'],
      {input:probes.join('\n')+'\n',encoding:'utf8',env:{LANG:'C',LC_ALL:'C'},timeout:30000});
    const results=raw.trim().split('\n').map(line=>JSON.parse(line)[0]);
    expect(results).toHaveLength(329);
    expect(ids.filter((_,i)=>['ready','policy-unavailable'].includes(results[i]))).toEqual([]);
  },45000);
});

describe('T145 · T027 substitutions',()=>{
  it('rejects stale and mismatched fieldwork and ticket references before rehearsal',()=>{
    const probes=deck.cases.filter(row=>['ticket','proof-substitute'].includes(row.variant) && row.expected.reason);
    expect(probes).toHaveLength(39);
    for(const {id,initial,expected} of probes) {
      const image=arrival(initial.accord), active=segment(image);
      const proof=(key:string)=>active.journal.evidence.find(row=>row.id===active.proofs['spec007:'+key])!;
      const edit=(key:string,change:object)=>Object.assign(proof(key),change);
      const replace=(key:string,other:string)=>Object.assign(active.proofs,{['spec007:'+key]:proof(other).id});
      const key=id.split('.').at(-1);
      switch(key) {
        case 'oldAttempt': edit('O14',{staleReason:'retry'}); break;
        case 'oldConfig': edit('O16',{staleReason:'configuration'}); break;
        case 'foreign': Object.assign(active.proofs,{'spec007:O07':crypto.randomUUID()}); break;
        case 'future': Object.assign(active.proofs,{'spec007:O12':crypto.randomUUID()}); break;
        case 'wrongRoom': edit('O13',{roomId:'spec007:W14'}); break;
        case 'city': edit('O01',{subjectId:'spec002:O01'}); break;
        case 'staleModel': edit('O15',{modelVersion:2}); break;
        case 'otherFamily': edit('O22',{family:'ipv4'}); break;
        case 'readOnly': edit('O05',{scope:'station'}); break;
        case 'wrongTicket': edit('O03',{basisIds:[proof('X1').id]}); break;
        case 'otherTicket': edit('O04',{basisIds:[proof('X2').id]}); break;
        case 'noOspf': Object.assign(proof('O22').fields,{ospfv3Peer:'Down'}); break;
        case 'closed10': edit('O10',{basisIds:[]}); break;
        case 'closed11': edit('O11',{basisIds:[]}); break;
        case 'otherIGP': Object.assign(proof('O15').fields,{redistribute:'OSPF'}); break;
        case 'other6': Object.assign(proof('O22').fields,{backbone:'OSPFv3'}); break;
        case 'duplicate': replace('O13','O12'); break;
        case 'X1': case 'X2': Reflect.deleteProperty(active.proofs,'spec007:'+key); break;
        case 'misfiled1': replace('X1','X2'); break;
        case 'misfiled2': replace('X2','X1'); break;
        case 'carrierOnly': edit('X1',{basisIds:[]}); break;
        case 'hostOnly': edit('X2',{basisIds:[]}); break;
        case 'stale1': edit('X1',{staleReason:'configuration'}); break;
        case 'stale2': edit('X2',{staleReason:'retry'}); break;
        default: throw Error(id);
      }
      expect(admitWildernessCampaign(image),id+' '+expected.reason).toBeNull();
      const desk=createVerdict(game(image),()=>true);
      expect(desk.rehearse({accord:initial.accord,policy:'reject',summary:'restored'})).toBeNull();
      expect(desk.review(('spec007:'+initial.verdict) as Option)).toBeNull();
    }
  });

  it('keeps an earlier unsuccessful attempt as history and signs after fresh readings even for a compact archive',async()=>{
    for(const route of ['minimum','archive','compact']) {
      const image=arrival('DUAL',route), before=segment(image).journal.evidence;
      expect(before.some(row=>row.staleReason)).toBe(true);
      const host=game(image),desk=createVerdict(host,()=>true);
      prepare(desk,'DUAL',options[1]);
      expect(await desk.confirm(desk.review(options[1])!,click)).toBe('signed');
      expect(segment(host.current()).journal.evidence.slice(0,before.length)).toEqual(before);
      expect(run(host.current()).origin).toEqual(run(image).origin);
    }
  });
});

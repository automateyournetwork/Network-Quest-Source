// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { atlasService, atlasStart } from '../../../src/domain/network/harbor-service.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { wildernessFollowUp } from '../../../src/state/wilderness/follow-up.ts';
import { admitWildernessCampaign } from '../../../src/state/wilderness/postern.ts';
import { beginX7, type ServiceAction } from '../../../src/state/wilderness/tickets/X7.ts';
import { serviceTrial, type ServiceFinding } from '../../../src/state/wilderness/tickets/service-trial.ts';
import { createVerdict } from '../../../src/state/wilderness/verdict.ts';
import { game, segment } from '../../app/wilderness/road-campaign.ts';

const id='spec007:X7', signature='spec007:EW-B2';
type Paper={id:string;initial:{configuration:Parameters<typeof atlasStart>[0];settings:unknown};
  action:{answer:unknown;file:ServiceFinding};expected:{outcome:string;events:unknown[];residual:unknown}};
function deck(name:string) {
  const rows:Paper[]=JSON.parse(readFileSync('tests/fixtures/spec007/'+name+'/cases.json','utf8')).cases;
  return rows.filter(r=>r.id.includes('.X7.'));
}
const examples:Record<string,WildernessSnapshot>=JSON.parse(execFileSync(process.execPath,
  ['--input-type=module','--eval',`
    import { paths } from './docs/evidence/spec007/review/hearing-paths.mjs';
    console.log(JSON.stringify(Object.fromEntries([...paths()].filter(p=>p.label.endsWith('/core')).map(({label,image})=>[label,image]))));
  `],{encoding:'utf8',maxBuffer:12*1024*1024}));
function arrival(key='minimum/Link-State/E3/core',signed=false) {
  const image=structuredClone(examples[key]!);
  if(!signed) {
    const active=segment(image), ledger=image.episodes.spec007;
    Object.assign(active.journal,{evidence:active.journal.evidence.filter(e=>!['spec007:O24','spec007:lead-great-crossing'].includes(e.subjectId))});
    Object.assign(active.choices,{[signature]:null});
    Object.assign(ledger.activeRun!,{safeState:'stable-exploration'});
    Object.assign(ledger.collection,{itemIds:ledger.collection.itemIds.filter(i=>!i.endsWith('quartermasters-invitation'))});
    Object.assign(image,{outcomeHistory:image.outcomeHistory.slice(0,-1)});
  }
  return game(image);
}
type Host=ReturnType<typeof arrival>;
const start={type:'start',sample:'first',route:'loan'} as const;
const deny={type:'file',finding:'denied'} as const;
const listen={type:'file',finding:'closed'} as const;
const checks=['ping','rules','desk'] as const;
function visit(host:Host) {
  const ticket=beginX7(host)!;
  return {ticket,do:(a:ServiceAction)=>ticket.advance(a,ticket.state)};
}
function parity(images:WildernessSnapshot[],ok:boolean) {
  for(const image of images) expect(!!admitWildernessCampaign(image)).toBe(ok);
  const input=images.map(image=>Buffer.from(JSON.stringify(image)).toString('base64')+'\n').join('');
  const result=execFileSync(process.env['NQ_PHP_BIN']??'php',
    ['-d','auto_prepend_file=','-d','auto_append_file=','tests/state/wilderness/campaign-parity.php'],
    {input,encoding:'utf8',env:{LANG:'C',LC_ALL:'C'},timeout:30_000});
  expect(result.trim().split('\n').map(line=>JSON.parse(line)[0]==='ready')).toEqual(images.map(()=>ok));
}

describe('NW24 · independent X7 recordings',()=>{
  it('checks all six Atlas cards, exact ordered captures, port counters and unscored results',()=>{
    const rows=deck('T025');
    expect(rows).toHaveLength(6);
    for(const {initial,action,expected,id} of rows) {
      expect(atlasStart(initial.configuration),id).toEqual(initial);
      const result=atlasService(initial,action.answer);
      expect(result,id).toMatchObject({outcome:expected.outcome,residual:expected.residual});
      expect(result?.events,id).toEqual(expected.events);
      const packetBook:Record<string,string>=JSON.parse(readFileSync('tests/fixtures/spec007/T025/cases.json','utf8')).evidence.packets;
      expect(Object.keys(result!.packets)).toHaveLength(7);
      for(const [packet,hex] of Object.entries(result!.packets)) expect(hex,packet).toBe(packetBook[packet]);
    }
    expect(atlasService({...rows[0]!.initial,listenerRecord:null},rows[0]!.action.answer)).toBeNull();
  });

  it('matches the distinct Waypost ticket including omitted reply, missing and conflicting listener, loan and working service',()=>{
    const rows=deck('T026').filter(r=>r.action.file || r.id.endsWith('conflict'));
    expect(rows).toHaveLength(11);
    for(const {initial,action,expected,id} of rows) {
      const result=serviceTrial(initial.settings,action.file);
      expect(result?.outcome,id).toBe(expected.outcome);
      expect(result?.events,id).toEqual(expected.events);
      if(result?.outcome!=='authoring-error') expect(expected.residual,id).toMatchObject(result!.residual);
    }
    expect(serviceTrial(deck('T025')[0]!.initial,'denied')).toBeNull();
  });
});

describe('X7 · The Kingdom That Answers But Never Speaks',()=>{
  it('checks both instruments and both causes, once before signing and again on signed entries',()=>{
    const images:WildernessSnapshot[]=[];
    for(const route of ['home','loan'] as const) for(const sample of ['first','second'] as const) {
      for(const signed of [false,true]) {
        const host=arrival(undefined,signed),before=host.current(), bytes=JSON.stringify(before);
        const v=visit(host);
        v.do({type:'start',route,sample});
        for(const check of checks) v.do(check);
        const compare=v.ticket.state;
        expect(compare.phase).toBe('compare');
        expect(host.current()).toBe(before);
        const answer=sample==='first'?deny:listen;
        const result=v.do(answer)!;
        expect(result.phase).toBe('proven');
        expect(result.events).toEqual(deck('T026')[Number(route==='loan')+2*Number(sample==='second')]!.expected.events);
        const now=host.current(), active=segment(now);
        const fields={echoReply:true,service:sample==='first'?'denied':'absent-listener',line:sample==='first'?20:null,lead:'layer4-question'};
        const row=active.journal.evidence.at(-1)!;
        expect(row).toMatchObject({subjectId:id,stepId:'service',scope:'station',route:'field',kind:'proof',fields});
        const expected=structuredClone(before), copy=segment(expected);
        Object.assign(copy.proofs,{[id]:row.id});
        Object.assign(copy.journal,{evidence:[...copy.journal.evidence,row]});
        expect(now).toEqual(expected);
        expect(JSON.stringify(before)).toBe(bytes);
        expect(wildernessFollowUp(now)!.questions).toEqual([{ticketId:id,source:'port',scope:'station',
          proofId:row.id,evidenceId:row.id,tag:fields.lead,layer3Credit:0,service:fields.service,line:fields.line}]);
        v.ticket.advance(answer,compare);
        expect(host.state.installs).toBe(1);
        expect(visit(host).ticket.state.proof).toEqual(row);
        images.push(now);
      }
    }
    parity(images,true);
    const mutations=[{service:'healthy'},{lead:'credit'},{line:null},{echoReply:false}].map(patch=>{
      const image=structuredClone(images[0]!);
      Object.assign(segment(image).journal.evidence.at(-1)!.fields,patch);
      return image;
    });
    parity(mutations,false);
  });

  it('preserves every signed origin and outcome including E4 on each Accord',()=>{
    expect(Object.keys(examples)).toHaveLength(40);
    for(const key of Object.keys(examples)) {
      const host=arrival(key,true), before=host.current(), v=visit(host);
      v.do(start);
      checks.forEach(v.do);
      expect(v.do(deny)?.phase,key).toBe('proven');
      const now=host.current(), {questions,...rest}=wildernessFollowUp(now)!;
      expect({...rest,questions:[]}).toEqual(wildernessFollowUp(before));
      expect(segment(now).choices).toEqual(segment(before).choices);
      expect(now.outcomeHistory).toEqual(before.outcomeHistory);
      expect(now.episodes.spec007.collection).toEqual(before.episodes.spec007.collection);
      expect(questions).toHaveLength(1);
    }
  },30000);

  it('allows all four hearings after a guest filing, with no X7 prerequisite or stale warning',async()=>{
    for(const accord of ['DUAL','Link-State'] as const) for(const end of ['E1','E2','E3','E4'] as const) {
      const host=arrival('minimum/'+accord+'/E3/core'), v=visit(host);
      const old=createVerdict(host,()=>true);
      old.rehearse({accord,policy:'reject',summary:'restored'});
      const warning=old.review('spec007:EW-E2')!;
      v.do(start);
      checks.forEach(v.do);
      v.do(deny);
      const click={detail:0,repeat:false};
      expect(await old.confirm(warning,click)).toBe('blocked');
      const desk=createVerdict(host,()=>true);
      const trial=desk.rehearse({accord,policy:'reject',summary:end==='E4'?'withdrawn':'restored',
        ...end==='E1'?{static:'s24'}:{}},{ipv6:end==='E3'});
      if(end==='E4') expect(desk.report(trial!.report!)).toBe(true);
      const option=('spec007:EW-'+end) as 'spec007:EW-E1'|'spec007:EW-E2'|'spec007:EW-E3'|'spec007:EW-E4';
      expect(await desk.confirm(desk.review(option)!,click)).toBe('signed');
      const signed=segment(host.current()).choices[signature]!;
      expect(signed.option).toBe(option);
      expect(signed.ticketIds).not.toHaveProperty(id);
      expect(wildernessFollowUp(host.current())).toMatchObject({verdict:option,questions:[{service:'denied'}]});
    }
  });

  it('requires all three observations in the same trial and fails closed on detached or stale inputs',()=>{
    for(const omit of checks) {
      const host=arrival(), v=visit(host);
      v.do(start);
      checks.filter(o=>o!==omit).forEach(v.do);
      expect(v.do(deny)?.phase).toBe('read');
      expect(host.state.installs).toBe(0);
      v.ticket.dispose();
      expect(v.do(omit)).toBeNull();
    }
    for(const reset of ['retry','change'] as const) {
      const host=arrival(), v=visit(host);
      v.do(start);
      checks.forEach(v.do);
      const old=v.ticket.state;
      v.do(reset);
      expect(v.ticket.advance(deny,old)).toMatchObject({phase:'ready',events:[],
        attempt:reset==='retry'?2:1,revision:reset==='change'?2:0});
      v.do({...start,sample:'second'});
      checks.forEach(v.do);
      expect(v.ticket.advance(listen,old)).toBe(v.ticket.state);
      expect(host.state.installs).toBe(0);
      expect(v.do(listen)?.phase).toBe('proven');
    }
  });

  it('blocks a guessed healthy service, later permit and evidence from another station',()=>{
    const host=arrival(), a=visit(host), b=visit(host);
    for(const v of [a,b]) { v.do(start); checks.forEach(v.do); }
    a.ticket.advance(deny,b.ticket.state);
    expect(a.do({type:'file',finding:'healthy'})?.reason).toBe('ping-insufficient-for-service');
    expect(b.do(listen)?.reason).toBe('first-match-denies');
    expect(host.state.installs).toBe(0);
    const practice=visit(host);
    practice.do({...start,sample:'working'});
    checks.forEach(practice.do);
    expect(practice.do(listen)?.reason).toBe('service-actually-available');
    expect(host.state.installs).toBe(0);
  });

  it('keeps the first receipt current while rechecking the other cause and both incomplete controls',()=>{
    const host=arrival(), first=visit(host);
    first.do(start);
    checks.forEach(first.do);
    first.do(deny);
    const recorded=host.current(), practice=visit(host);
    practice.do('retry');
    expect(practice.ticket.state.stale).toEqual([]);
    practice.do({...start,sample:'second'});
    checks.forEach(practice.do);
    expect(practice.do(listen)?.phase).toBe('proven');
    for(const sample of ['missing-listener','missing-return'] as const) {
      practice.do('retry');
      practice.do({...start,sample});
      checks.forEach(practice.do);
      expect(practice.do(listen)?.reason).toBe(sample==='missing-return'?'no-ping-round-trip':'insufficient-listener-evidence');
    }
    expect(host.current()).toBe(recorded);
    expect(host.state.installs).toBe(1);
  });

  it('refuses stale identity, travel, a lost grant, wrong room, changed-in-place and refused installations',()=>{
    expect(beginX7(game())).toBeNull();
    for(const change of ['revoked','replaced','travel','refused','mutated','disposed']) {
      const host=arrival(), v=visit(host);
      v.do(start);
      checks.forEach(v.do);
      if(change==='replaced') host.state.snapshot=structuredClone(host.current());
      if(change==='mutated') Object.assign(segment(host.current()).journal,{mapRoomIds:[]});
      if(change==='travel') host.move('W18');
      if(change==='refused') host.state.refuse=true;
      if(change==='disposed') v.ticket.dispose();
      if(change==='revoked') { host.state.allowed=false; expect(beginX7(host)).toBeNull(); }
      expect(v.do(deny),change).toBeNull();
      expect(host.state.installs).toBe(0);
    }
  });
});

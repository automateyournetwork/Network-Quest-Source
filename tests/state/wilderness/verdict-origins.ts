// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// T161 · EW-A07. One uninterrupted journey per dispatch history and Accord.
// Branch only at an unsigned harbor, never by editing a decision or proof.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { AccordAccount } from '../../../src/state/wilderness/binding.ts';
import { readDispatch } from '../../../src/state/wilderness/dispatch.ts';
import { wildernessFollowUp } from '../../../src/state/wilderness/follow-up.ts';
import { createVerdict } from '../../../src/state/wilderness/verdict.ts';
import type { WildernessSnapshot, WildernessVerdict } from '../../../src/state/wilderness/campaign-types.ts';
import { game, segment } from '../../app/wilderness/road-campaign.ts';
import { accords, journey, starts, type Accord, type Start } from './verdict-journey.ts';

type Option = WildernessVerdict['option'];
type Trip = Awaited<ReturnType<typeof journey>>;
type Story = { id:string; variant:string; initial:{ origin:string; accord:Accord; verdict:string };
  expected:{outcome:string; events:({type:'dispatch.reviewed'; room:string; action:string} |
    {type:'F1.postern'; scope:string; onward:string; verifiedTrips:string[]} |
    {type:'warning.shown'; closes:string[]; label:string})[]} };
const deck:{cases:Story[]} = JSON.parse(readFileSync('tests/fixtures/spec007/T027/cases.json','utf8'));
const stories = deck.cases.filter(row=>row.variant==='story');
const sources = {
  direct:{ kind:'direct', alias:'blank', letter:'supplied', action:'identify-sender-gateway-and-Seal-limit' },
  span:{ kind:'IC-E1', alias:'spare', letter:'original', action:'fail-distant-span' },
  courier:{ kind:'IC-E2', alias:'courier', letter:'original', action:'release-Birch-courier' },
  archive:{ kind:'dead-letter', alias:'dead', letter:'copy', action:'separate-stamp-from-field-send' },
  compact:{ kind:'dead-letter', alias:'dead', letter:'example', action:'separate-stamp-from-field-send' },
} as const;
const [one,two,three,four] = ['spec007:EW-E1','spec007:EW-E2','spec007:EW-E3','spec007:EW-E4'] as const;
const invitation = 'spec007:item-quartermasters-invitation';
const objectives = Array.from({length:23},(_,i)=>'spec007:O'+String(i+1).padStart(2,'0'));
const run = (s:WildernessSnapshot)=>s.episodes.spec007.activeRun!;
const reports = {
  gap:{to:'Atlas',condition:'unverified-return',finding:'missing-return-summary',
    retest:'restore-summary-and-recheck-both-ways',certify:false},
  leak:{to:'Atlas',condition:'unsafe-forwarding',finding:'unfiltered-leak',
    retest:'filter-leak-and-recheck-both-ways',certify:false},
} as const;
const scenarios = [
  {option:one,report:null,extra:false},{option:two,report:null,extra:false},{option:three,report:null,extra:false},
  {option:four,report:'gap',extra:false},{option:four,report:'leak',extra:false},
  {option:one,report:null,extra:true},{option:two,report:null,extra:true},
] as const;
type Scenario = typeof scenarios[number];

function original(start:Start, image:WildernessSnapshot) {
  const {origin} = run(image), {activeRun:current,archivedRuns} = image.episodes.spec002;
  expect(origin.kind).toBe(sources[start].kind);
  if (origin.kind==='direct') {
    expect(current.completedObjectiveIds).toEqual([]);
    expect(image.outcomeHistory).toEqual([]);
    return;
  }
  const prior = origin.kind==='dead-letter'?archivedRuns.at(-1)!:current;
  expect(origin.sourceRunId).toBe(prior.runId);
  expect(origin.verdictId).toBe(prior.choices['IC-B2']!.operationId);
  expect(prior.choices['IC-B2']!.option).toBe(start==='courier'?'IC-E2':'IC-E1');
  const receipt = prior.journal.evidence.find(row=>row.stepId==='gateway-received');
  if (start==='compact') {
    expect(receipt).toBeUndefined();
    expect(origin.leadId).toBeNull();
  } else expect(origin.leadId).toBe(receipt!.id);
  if (origin.kind==='dead-letter') {
    expect(origin.letter).toBe(sources[start].letter);
    expect(origin.shutdownRunId).toBe(current.runId);
    expect(origin.shutdownVerdictId).toBe(current.choices['IC-B2']!.operationId);
    expect(current.choices['IC-B2']!.option).toBe('IC-E3');
  }
}

function fieldwork(trip:Trip, start:Start, accord:Accord) {
  const {opening,unsigned,assigned,ordinary,extended} = trip;
  original(start,opening);
  const charter = segment(assigned).choices['spec007:EW-B1']!;
  expect(charter).toMatchObject({option:accord,proofId:segment(unsigned).proofs['spec007:O09']});
  expect(readDispatch(unsigned)!.current.accord).toBeNull();
  expect(readDispatch(assigned)!.current.accord).toEqual(charter);
  expect(segment(ordinary).choices['spec007:EW-B1']).toEqual(charter);
  expect(Object.keys(segment(ordinary).proofs).sort()).toEqual([...objectives,'spec007:X1','spec007:X2']);
  expect(segment(extended).proofs).toEqual({...segment(ordinary).proofs,'spec007:X6':expect.any(String)});
  const {proofs,journal:{evidence}} = segment(ordinary);
  const proof = (subject:string)=>evidence.find(row=>row.id===proofs['spec007:'+subject])!;
  const witness = (id:string)=>evidence.find(row=>row.id===id)!;
  expect(proof('O01').basisIds.map(id=>witness(id).fields)).toEqual([
    {sender:'192.0.2.31',gateway:'192.0.2.1',letter:sources[start].letter},
    {remote:'198.51.100.7'},{nextHop:'203.0.113.2',mac:'02:00:00:00:30:02'},
  ]);
  const delivered = proof('O05').basisIds.map(witness);
  const courier = start==='courier';
  expect(delivered.filter(row=>row.stepId==='courier.prepared')).toHaveLength(courier?1:0);
  if (courier) expect(delivered.slice(0,2)).toMatchObject([
    {stepId:'courier.prepared',fields:{prefix:'198.51.100.0/25',destination:'198.51.100.7',
      nextHop:'203.0.113.10',dst:'02:00:00:05:00:0a'}},
    {fields:{prefix:'198.51.100.0/25',destination:'198.51.100.7',nextHop:'203.0.113.10',mac:'02:00:00:05:00:0a'}},
  ]);
  expect(proof('O06').fields).toMatchObject({spareRoad:start==='span',failed:'primary-only',
    local:'up',primary:'203.0.113.2',backup:'203.0.113.18',summary:'Null0'});
  const dual = accord==='DUAL';
  expect(proof('O15').fields['redistribute']).toBe(dual?'EIGRP':'OSPF');
  expect(proof('O22').fields).toMatchObject({ospfv3Peer:'Full',backbone:dual?'EIGRP for IPv6':'OSPFv3'});
  const assignments = evidence.filter(row=>['abr-summary','stub-summary'].includes(row.stepId));
  expect(assignments).toMatchObject([{stepId:dual?'stub-summary':'abr-summary',
    fields:{summary:'10.20.0.0/16',gap:'Null0',...dual?{queriesToStubs:[]}:{from:1,to:0}}}]);
  expect(proof(dual?'O11':'O10').basisIds).toEqual([assignments[0]!.id]);
  expect(proof(dual?'O10':'O11').basisIds).toEqual([]);
  for (const image of [unsigned,assigned,ordinary,extended]) {
    expect(run(image).origin).toEqual(run(opening).origin);
    expect(image.episodes.spec001).toEqual(opening.episodes.spec001);
    expect(image.episodes.spec002).toEqual(opening.episodes.spec002);
    expect(image.outcomeHistory).toEqual(opening.outcomeHistory);
    expect(wildernessFollowUp(image)).toMatchObject({postern:null,crossing:null,invitation:null,verdict:null});
  }
  // A verified translation and two round trips alone cannot grant EW-E3.
  const desk = createVerdict(game(ordinary),()=>true);
  expect(desk.rehearse({accord,policy:'reject',summary:'restored'},{ipv6:true})?.eligible).toEqual([two]);
  expect(desk.review(three)).toBeNull();
  desk.dispose();
  return assignments[0]!.id;
}

async function sign(image:WildernessSnapshot, accord:Accord, scenario:Scenario, story:Story) {
  const host = game(image);
  // A separate disposable slot for each counterfactual. T117 replays
  // the operation after revocation and compares the one unchanged slot.
  let requests = 0;
  const account:AccordAccount = {
    current:()=>({generation:1,revision:1,adventureId:image.adventureId}),
    async submit(request) {
      requests++;
      return JSON.parse(execFileSync(process.env['NQ_PHP_BIN']??'php',
        ['-d','auto_prepend_file=','-d','auto_append_file=','tests/state/wilderness/accord.php'],
        {input:JSON.stringify([image,request,'inline']),encoding:'utf8',env:{LANG:'C',LC_ALL:'C'},timeout:15000}));
    },
  };
  const desk = createVerdict(host,()=>true,account);
  const {option,report,extra} = scenario;
  const activate = {detail:0,repeat:false};
  expect(desk.docket()).toMatchObject({accord,verdict:null,missing:[],masterTicket:option===three});
  const repaired = {accord,policy:'reject',summary:'restored'} as const;
  // A previously valid dynamic reading must not carry over to another repair.
  expect(desk.rehearse(repaired)?.eligible).toEqual([two]);
  const prior = desk.review(two)!;
  expect(prior).toBeTruthy();
  const detour = option===one && extra;
  const trial = desk.rehearse({accord,policy:report==='leak'||detour?'observe':'reject',
    summary:report==='gap'?'withdrawn':'restored',...option===one&&{static:detour?'s32':'s24'}},
    {ipv6:option===three||extra,translation:option===three})!;
  expect(await desk.confirm(prior,activate)).toBe('blocked');
  expect(trial.incident.backbone).toMatchObject({before:['G','X','L'],after:['G','L'],
    method:accord==='DUAL'?'feasible-successor':'SPF'});
  if (report) {
    expect(trial.eligible).toEqual([]);
    expect(desk.review(four)).toBeNull();
    expect(desk.report(reports[report==='gap'?'leak':'gap'])).toBe(false);
    expect(desk.review(four)).toBeNull();
    expect(desk.report(reports[report])).toBe(true);
  }
  const eligible:Option[] = option===three?[two,three]:[option];
  expect(desk.trial?.eligible).toEqual(eligible);
  for (const choice of [one,two,three,four]) {
    const warning = desk.review(choice);
    if (!eligible.includes(choice)) expect(warning).toBeNull();
    else {
      expect(warning).toBeTruthy();
      desk.cancel(warning!);
      expect(await desk.confirm(warning!,activate)).toBe('blocked');
    }
  }
  const warning = desk.review(option)!;
  const expected = story.expected.events.find(event=>event.type==='warning.shown')!;
  expect(warning).toMatchObject({option,account:true,confirm:expected.label,timed:false,focus:'Back to preparation'});
  expect(warning.text.includes('leak remains unfiltered')).toBe(detour);
  for (const name of expected.closes) expect(warning.text).toContain(name);
  expect(host.current()).toBe(image);
  expect(host.state.installs).toBe(0);
  expect(requests).toBe(0);
  expect(await desk.confirm(warning,activate)).toBe('signed');
  expect(await desk.confirm(warning,activate)).toBe('blocked');
  desk.dispose();
  const closed = createVerdict(host,()=>true);
  expect(closed.docket()?.verdict).toBe(option);
  expect(closed.rehearse(repaired)).toBeNull();
  for (const choice of [one,two,three,four]) expect(closed.review(choice)).toBeNull();
  closed.dispose();
  expect(host.state.installs).toBe(1);
  expect(requests).toBe(1);
  return host.current();
}

function consequences(image:WildernessSnapshot, before:WildernessSnapshot, assigned:string, start:Start,
  accord:Accord, {option,report,extra}:Scenario, story:Story) {
  const {runId,origin,activeSegment:s} = run(image);
  const {proofs,segmentId,choices,journal} = s;
  const signed = choices['spec007:EW-B2']!;
  const evidence = journal.evidence.slice(segment(before).journal.evidence.length);
  const ticketIds = option===three?['spec007:X1','spec007:X2','spec007:X6']:['spec007:X1','spec007:X2'];
  expect(run(image).safeState).toBe('safe-continue');
  expect(runId).toBe(run(before).runId);
  expect(segmentId).toBe(segment(before).segmentId);
  expect(origin).toEqual(run(before).origin);
  expect(proofs).toEqual(segment(before).proofs);
  expect(choices['spec007:EW-B1']).toEqual(segment(before).choices['spec007:EW-B1']);
  expect(signed).toMatchObject({option,assignmentId:assigned,accordOperationId:choices['spec007:EW-B1']!.operationId,
    ticketIds:Object.fromEntries(ticketIds.map(id=>[id,proofs[id]])),proofIds:objectives.map(id=>proofs[id])});
  expect(new Set(signed.proofIds).size).toBe(23);
  expect(image.outcomeHistory).toEqual([...before.outcomeHistory,
    {episodeId:'spec007',runId,segmentId,operationId:signed.operationId}]);
  expect(image.episodes.spec007.collection.itemIds).toEqual([...before.episodes.spec007.collection.itemIds,invitation]);
  expect(image.episodes.spec001).toEqual(before.episodes.spec001);
  expect(image.episodes.spec002).toEqual(before.episodes.spec002);

  const dispatch = readDispatch(image)!;
  const expected = story.expected.events.find(event=>event.type==='dispatch.reviewed')!;
  const subject = expected.room.replace(':W',':O');
  expect(expected.action).toBe(sources[start].action);
  expect(dispatch).toMatchObject({history:[],roomId:'spec007:W24',current:{
    runId,segmentId,origin,accord:choices['spec007:EW-B1'],verdict:signed,
    fieldwork:{roomId:expected.room,objectiveId:subject,proofId:proofs[subject]},
  }});
  expect(signed.proofIds).toContain(dispatch.current.fieldwork.proofId);
  const {hearing} = dispatch.current;
  expect(Object.fromEntries(Object.entries(hearing).map(([name,row])=>[name,row.id]))).toEqual(signed.hearing);
  const lead = story.expected.events.find(event=>event.type==='F1.postern')!;
  const follow = wildernessFollowUp(image)!;
  const receipt = origin.kind==='direct'?null:origin.leadId;
  expect(follow).toMatchObject({origin,accord,verdict:option,runId,segmentId,operationId:signed.operationId,
    currentCity:origin.kind==='direct'?'waiting':origin.kind==='dead-letter'?'shutdown':'filed',
    postern:{fieldOnly:lead.scope==='field only',
      receipt:receipt?{id:receipt,status:'Gateway received locally; onward route unknown.'}:null,
      unfilteredDetour:extra && option===one},
    invitation,harbor:{status:'future boundary',playable:false},questions:[]});
  // T027 names a successful isolated test separately. In the native log
  // its closed field question and the city restriction coexist.
  const postern = follow.postern!;
  expect(postern.onward==='closed' && postern.fieldOnly?'field test only':postern.onward).toBe(lead.onward);
  const crossing = follow.crossing!;
  // The supplied header cards in the signed bundle belong to the families
  // certified by this signature. Optional native observations are separate.
  const cards = {protocol:report?[]:[6,17],nextHeader:option===three?[17,60]:[],received:[1,3,4,3],missing:[2]};
  expect(evidence.at(-1)).toMatchObject({subjectId:'spec007:lead-great-crossing',fields:cards,
    basisIds:Object.values(signed.hearing),id:crossing.evidenceId});
  expect(crossing).toMatchObject({...cards,question:'Who makes sure everything arrives?',answer:''});
  const certified = [hearing['ipv4Id']&&'4',hearing['ipv6Id']&&'6'].filter(Boolean);
  expect(certified).toEqual(lead.verifiedTrips);
  const unknown = {status:'not verified'};
  if (report) {
    const cause = evidence[0]!;
    expect(evidence.map(row=>row.stepId)).toEqual([report==='gap'?'return-gap':'leak','report','bundles']);
    expect(cause.fields).toMatchObject(report==='gap'
      ? {outward:['M','G','L','H'],summaryAtL:null,replyAtM:false}
      : {prefix:'198.51.100.0/25',origin:64510,validation:'Invalid',selected:'P'});
    expect(Object.keys(hearing)).toEqual(['reportId']);
    expect(hearing['reportId']).toMatchObject({basisIds:[cause.id],fields:reports[report]});
    expect(follow.postern).toMatchObject({onward:'open',delivery:null,
      report:{id:hearing['reportId']!.id,evidenceId:cause.id,fields:reports[report]}});
    expect(crossing.ipv4).toEqual(unknown);
    expect(crossing.ipv6).toEqual(unknown);
    return;
  }
  const route = hearing[option===one?'trackedId':'convergenceId']!;
  expect(route.fields).toMatchObject(option===one
    ? {primary:'203.0.113.18',backup:'203.0.113.2',distance:10,
      prefix:extra?'198.51.100.7/32':'198.51.100.0/24',leak:extra?'unfiltered':'filtered'}
    : {igp:accord==='DUAL'?'EIGRP':'OSPFv2',method:accord==='DUAL'?'feasible-successor':'SPF',
      bfdMs:300,lost:'GX',via:'L',leak:'filtered',bgp:'198.51.100.0/24'});
  const verified = {status:'verified',forward:['M','G','L','H'],reply:['H','L','R','G','M'],remedyId:route.id};
  expect(crossing.ipv4).toEqual({...verified,evidenceId:hearing['ipv4Id']!.id,
    source:'192.0.2.31',destination:'198.51.100.7'});
  expect(follow.postern).toMatchObject({onward:'closed',report:null,delivery:crossing.ipv4});
  if (option===three || extra) {
    const native = evidence.find(row=>row.stepId===(option===one?'static-letter6':'letter6'))!;
    expect(native.fields['igp']).toBe(accord==='DUAL'?'EIGRP for IPv6':'OSPFv3');
    expect(crossing.ipv6).toEqual({...verified,evidenceId:native.id,source:'2001:db8:1::31',destination:'2001:db8:24::7'});
    expect(hearing['ipv6Id']).toEqual(extra?undefined:native);
  } else expect(crossing.ipv6).toEqual(unknown);
  if (option===three) expect(hearing['translationId']).toMatchObject({basisIds:[proofs['spec007:O23']],
    fields:{inside:['2001:db8:23::31',41111],outside:['192.0.2.160',50111],reply:['2001:db8:23::31',41111]}});
  else expect(hearing['translationId']).toBeUndefined();
}

const reader = createWildernessImageReader();
function native(images:WildernessSnapshot[]) {
  const input:string[] = [], expected:string[] = [];
  for (const image of images) {
    const changed = structuredClone(image);
    // Preserve the 23 proofs and signature. Change only the field observation
    // which distinguished this letter from its closest plausible substitute.
    const {origin,activeSegment:s} = run(changed);
    const rows = s.journal.evidence;
    if (origin.kind==='IC-E1') Object.assign(rows.find(row=>row.stepId==='field-06')!.fields,{spareRoad:false});
    else if (origin.kind==='IC-E2') Object.assign(rows.find(row=>row.stepId==='courier.prepared')!.fields,
      {nextHop:'203.0.113.26'});
    else Object.assign(rows.find(row=>row.stepId==='register')!.fields,
      {letter:origin.kind==='dead-letter'?(origin.letter==='copy'?'example':'copy'):'original'});
    for (const candidate of [image,changed]) {
      const bytes = Buffer.from(JSON.stringify(candidate));
      const result = reader.readNative(bytes);
      expect(result.status).toBe(candidate===image?'ready':'invalid');
      if (candidate===changed) {
        expect(readDispatch(candidate)).toBeNull();
        expect(wildernessFollowUp(candidate)).toBeNull();
      }
      input.push(bytes.toString('base64'));
      expected.push(result.status==='invalid'?result.code:'ready');
    }
  }
  const output = execFileSync(process.env['NQ_PHP_BIN']??'php',
    ['-d','auto_prepend_file=','-d','auto_append_file=','tests/state/wilderness/campaign-parity.php'],
    {input:input.join('\n')+'\n',encoding:'utf8',env:{LANG:'C',LC_ALL:'C'},timeout:15000});
  expect(output.trim().split('\n').map(line=>JSON.parse(line)[0])).toEqual(expected);
}

describe('T161 · EW-A07 · playable origins and signed consequences',()=>{
  it('covers exactly four origins, two Accords and four verdicts in the independent story deck',()=>{
    const aliases = new Set(starts.map(start=>sources[start].alias));
    const keys = Array.from(aliases).flatMap(alias=>accords.flatMap(accord=>
      [one,two,three,four].map(id=>[alias,accord,id.slice(8)].join('/'))));
    expect(keys).toHaveLength(32);
    expect(stories.map(({initial:i})=>[i.origin,i.accord,i.verdict].join('/')).sort()).toEqual(keys.sort());
  });
  for (const start of starts) for (const accord of accords) it(start+' · '+accord+' · all verdicts and both reports',async()=>{
    const trip = await journey(start,accord);
    const assignment = fieldwork(trip,start,accord);
    const results:WildernessSnapshot[] = [];
    for (const scenario of scenarios) {
      const before = scenario.option===three?trip.extended:trip.ordinary;
      const original = JSON.stringify(before);
      const story = stories.find(({initial:i})=>i.origin===sources[start].alias &&
        i.accord===accord && 'spec007:'+i.verdict===scenario.option)!;
      expect(story.expected.outcome).toBe('accepted');
      const result = await sign(before,accord,scenario,story);
      consequences(result,before,assignment,start,accord,scenario,story);
      expect(JSON.stringify(before)).toBe(original);
      results.push(result);
    }
    expect(new Set(results.map(s=>segment(s).choices['spec007:EW-B2']!.operationId)).size).toBe(7);
    native(results);
  },30000);
});

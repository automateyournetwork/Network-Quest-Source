// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// T162 · EW-A07. The two restarts branch from the same signed image.
// All valid evidence comes from play. Only the negative controls edit it.
import { execFileSync } from 'node:child_process';
import { beforeAll, describe, expect, it } from 'vitest';
import { concertVisit } from '../../src/app/wilderness/concert-visit.ts';
import { observatoryVisit } from '../../src/app/wilderness/observatory-visit.ts';
import { createWildernessImageReader } from '../../src/state/migrations/wilderness-campaign.ts';
import { command } from '../../src/state/wilderness/binding.ts';
import type { WildernessSnapshot } from '../../src/state/wilderness/campaign-types.ts';
import { readDispatch } from '../../src/state/wilderness/dispatch.ts';
import { createFieldJournal, retainedReadings } from '../../src/state/wilderness/field-journal.ts';
import { wildernessFollowUp } from '../../src/state/wilderness/follow-up.ts';
import { roadGate } from '../../src/state/wilderness/gates.ts';
import { createWildernessParty } from '../../src/state/wilderness/party.ts';
import { installWildernessReplay, type RestartHost } from '../../src/state/wilderness/replay.ts';
import { previewWildernessReplay, worldLocation } from '../../src/state/wilderness/run.ts';
import { beginX3 } from '../../src/state/wilderness/tickets/X3.ts';
import { beginX4 } from '../../src/state/wilderness/tickets/X4.ts';
import { beginX7 } from '../../src/state/wilderness/tickets/X7.ts';
import { beginX8 } from '../../src/state/wilderness/tickets/X8.ts';
import { createVerdict, verdictDocket, type VerdictOption } from '../../src/state/wilderness/verdict.ts';
import { game, segment } from '../app/wilderness/road-campaign.ts';
import { accords, backbone, dominion, forward, journey, kingdoms, messenger, signAtObservatory, tribunal,
  type Accord, type Start } from './wilderness/verdict-journey.ts';

type Host = ReturnType<typeof game>;
type Image = WildernessSnapshot;
type Restart = 'return' | 'replay';
const run = (s:Image) => s.episodes.spec007.activeRun!;
const b1 = 'spec007:EW-B1', b2 = 'spec007:EW-B2', invitation = 'spec007:item-quartermasters-invitation';
const [one,two,three,four] = ['spec007:EW-E1','spec007:EW-E2','spec007:EW-E3','spec007:EW-E4'] as const;
const objectives = Array.from({length:23},(_,i) => 'spec007:O'+String(i+1).padStart(2,'0'));
const tickets = Array.from({length:8},(_,i) => 'spec007:X'+(i+1));
const early = [...objectives.slice(0,8),'spec007:X1','spec007:X2','spec007:X3','spec007:X8'];
const cleared = { [b1]:null, [b2]:null };
const native = createWildernessImageReader();

// The core journey already earned X1, X2 and X6. Fill all five remaining
// tickets through their own instruments so both sides of the split matter.
function extraTickets(host:Host) {
  host.move('W03','atlas');
  const island = beginX3(host)!;
  island.advance('inspect',island.state);
  island.advance({type:'test',intervention:'move',route:'loan'},island.state);
  for (const observer of ['host','island','mask'] as const) island.advance({type:'read',observer},island.state);
  expect(island.advance({type:'file',path:'direct'},island.state)?.phase).toBe('proven');
  island.dispose();
  host.move('W06','atlas');
  const wire = beginX8(host)!;
  wire.advance({type:'test',circuit:'intact',route:'loan'},wire.state);
  for (const step of ['carrier','lcp','ipcp','compare'] as const) wire.advance(step,wire.state);
  expect(wire.advance({type:'file',ip:'203.0.113.30',mtu:1492},wire.state)?.phase).toBe('proven');
  wire.dispose();
  host.move('W16','atlas');
  const concert = concertVisit(host)!;
  concert.cross('inspect',concert.ticket);
  concert.cross({type:'test',intervention:'renew',route:'loan',observeListener:true},concert.ticket);
  const flood = ['audience','monitor','other','router'];
  expect(concert.cross({type:'claim',claim:{restored:true,groupsPerMac:32,
    unregisteredFlood:flood,localFlood:flood}},concert.ticket)?.phase).toBe('proven');
  concert.dispose();
  host.move('W18','atlas');
  const tenant = beginX4(host)!;
  tenant.advance({type:'inspect',route:'loan',service:'bridged'},tenant.state);
  tenant.advance({type:'test',intervention:'east'},tenant.state);
  for (const observer of ['path','overlay'] as const) tenant.advance({type:'read',observer},tenant.state);
  expect(tenant.advance('file',tenant.state)?.phase).toBe('proven');
  tenant.dispose();
  host.move('W24','atlas');
  const desk = beginX7(host)!;
  desk.advance({type:'start',route:'loan',sample:'first'},desk.state);
  for (const step of ['ping','rules','desk'] as const) desk.advance(step,desk.state);
  expect(desk.advance({type:'file',finding:'denied'},desk.state)?.phase).toBe('proven');
  desk.dispose();
  expect(Object.keys(segment(host.current()).proofs).sort()).toEqual([...objectives,...tickets]);
}

async function sign(host:Host, accord:Accord, option:VerdictOption) {
  const before = host.current(), desk = createVerdict(host,()=>true);
  expect(desk.docket()).toMatchObject({accord,verdict:null,missing:[]});
  const trial = desk.rehearse({accord,policy:'reject',summary:option===four?'withdrawn':'restored',
    ...option===one && {static:'s24'}},{ipv6:option===three,translation:option===three});
  if (option===four) {
    expect(trial?.eligible).toEqual([]);
    expect(desk.review(four)).toBeNull();
    expect(desk.report({to:'Atlas',condition:'unverified-return',finding:'missing-return-summary',
      retest:'restore-summary-and-recheck-both-ways',certify:false})).toBe(true);
  }
  const warning = desk.review(option)!;
  expect(warning).toMatchObject({option,account:false,focus:'Back to preparation'});
  desk.cancel(warning);
  const activation = {detail:0,repeat:false};
  expect(await desk.confirm(warning,activation)).toBe('blocked');
  expect(host.current()).toBe(before);
  expect(await desk.confirm(desk.review(option)!,activation)).toBe('signed');
  desk.dispose();
  const image = host.current(), {proofs,choices,journal} = segment(image);
  const signature = choices[b2]!, charter = choices[b1]!, dual = accord==='DUAL';
  const current = (key:string) => journal.evidence.find(row=>row.id===proofs['spec007:'+key])!;
  expect(charter).toMatchObject({option:accord,proofId:current('O09').id});
  const assignments = journal.evidence.filter(row=>['abr-summary','stub-summary'].includes(row.stepId));
  expect(assignments).toMatchObject([{stepId:dual?'stub-summary':'abr-summary',staleReason:null}]);
  expect(current(dual?'O11':'O10').basisIds).toEqual([assignments[0]!.id]);
  expect(current(dual?'O10':'O11').basisIds).toEqual([]);
  expect(current('O15').fields['redistribute']).toBe(dual?'EIGRP':'OSPF');
  expect(current('O22').fields['backbone']).toBe(dual?'EIGRP for IPv6':'OSPFv3');
  expect(signature).toMatchObject({option,accordOperationId:charter.operationId,
    assignmentId:assignments[0]!.id,proofIds:objectives.map(key=>proofs[key])});
  expect(signature.ticketIds).toEqual(Object.fromEntries((option===three?['X1','X2','X6']:['X1','X2'])
    .map(name=>['spec007:'+name,proofs['spec007:'+name]])));
  const hearings = {
    [one]:['trackedId','ipv4Id'], [two]:['convergenceId','ipv4Id'],
    [three]:['convergenceId','ipv4Id','ipv6Id','translationId'], [four]:['reportId'],
  };
  expect(Object.keys(signature.hearing)).toEqual(hearings[option]);
  const signed = Object.values(signature.hearing);
  for (const id of signed) expect(journal.evidence.find(row=>row.id===id)).toMatchObject({
    subjectId:'spec007:O24',staleReason:null});
  expect(journal.evidence.at(-1)).toMatchObject({stepId:'bundles',basisIds:signed});
  expect(image.outcomeHistory).toEqual([...before.outcomeHistory,{episodeId:'spec007',
    runId:run(image).runId,segmentId:segment(image).segmentId,operationId:signature.operationId}]);
  expect(run(image).safeState).toBe('safe-continue');
  expect(wildernessFollowUp(image)).toMatchObject({accord,verdict:option,invitation,operationId:signature.operationId,
    postern:{onward:option===four?'open':'closed'},crossing:{
      ipv4:{status:option===four?'not verified':'verified'},ipv6:{status:option===three?'verified':'not verified'}}});
  expect(verdictDocket(run(image)).verdict).toBe(option);
  return image;
}

async function origin(start:Start, accord:Accord, option:VerdictOption) {
  const {unsigned,assigned,extended} = await journey(start,accord);
  const host = game(extended);
  extraTickets(host);
  const party = createWildernessParty(host);
  expect(party.choose(['spec002:CHAR-arp-seal','spec007:CHAR-nadia-the-narwhal'])).toBe(true);
  party.dispose();
  const book = createFieldJournal(host);
  expect(book.putNotes('Check the return summary before the hearing.')).toBe(true);
  expect(book.propose('A missing return route could strand a reply.',1)).toBe(true);
  expect(book.disclose({room:'W24',attempt:1,stage:'last-hearing',title:'What can you certify?',level:'method'})).toBe(true);
  book.dispose();
  const prepared = host.current(), signed = await sign(host,accord,option);
  expect(signed.episodes.spec007.collection.recruits).toHaveLength(8);
  expect(signed.episodes.spec007.collection.itemIds).toEqual(expect.arrayContaining([
    invitation,'spec007:item-ancient-serial-compass','spec007:item-cloak-of-overlay-vision',
    'spec007:item-spectacles-of-broadcast-domains']));
  expect(wildernessFollowUp(signed)?.questions).toMatchObject([{ticketId:'spec007:X7'}]);
  return {unsigned,assigned,prepared,signed};
}

type First = Awaited<ReturnType<typeof origin>>;
function restart(host:Host, kind:Restart) {
  const image = host.current(), {safeState} = run(image), old = segment(image);
  const kept = kind==='return'?early:[];
  const expected = Object.fromEntries(kept.map(id=>[id,old.proofs[id]]));
  const retired = [...objectives,'spec007:O24',...tickets].filter(id=>!kept.includes(id));
  const room = kind==='return'?'spec007:W09':'spec007:W01';
  const dispatch = kind==='return'?'preserved':run(image).origin.kind==='direct'?'historical':'eligible';
  const decision = {kind:'confirm',operationId:crypto.randomUUID(),segmentId:crypto.randomUUID(),
    ...kind==='replay' && {runId:crypto.randomUUID()}} as const;
  const cancel = previewWildernessReplay(image,safeState,kind);
  if (!cancel.ok) throw Error(cancel.reason);
  expect(cancel.decide(image,safeState,{kind:'cancel'})).toMatchObject({ok:false,reason:'cancelled'});
  expect(cancel.decide(image,safeState,decision)).toMatchObject({ok:false,reason:'cancelled'});
  const preview = previewWildernessReplay(image,safeState,kind);
  if (!preview.ok) throw Error(preview.reason);
  expect(preview).toMatchObject({roomId:room,dispatch,choices:old.choices,origin:run(image).origin});
  expect([...preview.retained].sort()).toEqual([...kept].sort());
  expect([...preview.retired].sort()).toEqual(retired.sort());
  const next = preview.decide(image,safeState,decision);
  if (!next.ok) throw Error(next.reason);
  expect(host.current()).toBe(image);
  const arrival:RestartHost = {
    access:host.access, rights:()=>({episode3:host.state.allowed}),
    current:()=>({snapshot:host.current(),activity:worldLocation(host.current())!.safeState}),
    stage:(candidate,destination)=>({destination,install:()=>host.replace(image,candidate),discard(){}}),
  };
  expect(installWildernessReplay(arrival,structuredClone(next.snapshot),image,kind)).toBe(false);
  expect(installWildernessReplay(arrival,next.snapshot,image,kind)).toBe(true);
  expect(installWildernessReplay(arrival,next.snapshot,image,kind)).toBe(false);
  const fresh = host.current(), active = segment(fresh);
  expect(run(fresh)).toMatchObject({roomId:room,safePositionId:room+'.entry',safeState:'stable-exploration',
    origin:run(image).origin,runId:decision.runId??run(image).runId});
  expect(active.segmentId).toBe(decision.segmentId);
  expect(active.segmentId).not.toBe(old.segmentId);
  expect(active.proofs).toEqual(expected);
  expect(active.choices).toEqual(cleared);
  expect(active.journal).toEqual({mapRoomIds:[room],discoveryIds:[],completedQuestIds:[],personalNotes:'',
    hypotheses:[],assistance:[],evidence:[]});
  expect(retainedReadings(run(fresh)).map(r=>r.id).sort()).toEqual(Object.values(expected).sort());
  expect(fresh.outcomeHistory).toEqual(image.outcomeHistory);
  expect(wildernessFollowUp(fresh)).toMatchObject({accord:null,verdict:null,invitation,postern:null,crossing:null,questions:[]});
  expect(verdictDocket(run(fresh)).missing.map(row=>row.objectiveId)).toEqual(objectives.filter(id=>!kept.includes(id)));
  expect(roadGate(run(fresh),'spec007:W24').missing).toEqual(kind==='return'
    ? ['spec007:O17','spec007:O18','spec007:O23'] : ['spec007:O04','spec007:O08','spec007:O17','spec007:O18','spec007:O23']);
  expect(host.access.travel.begin({kind:'atlas',roomId:'spec007:W24'})).toMatchObject({
    ok:false,reason:kind==='return'?'locked':'undiscovered'});
  if (kind==='return') {
    const web = observatoryVisit(host)!;
    for (const choice of accords) expect(web.accord.review(choice)).toBeNull();
    web.dispose();
  } else {
    expect(run(fresh).runId).not.toBe(run(image).runId);
    expect(roadGate(run(fresh),'spec007:W09').missing).toEqual(['spec007:O04','spec007:O08']);
    expect(previewWildernessReplay(fresh,'stable-exploration',kind)).toMatchObject({ok:false,reason:'unsigned'});
  }
  expect(host.current()).toBe(fresh);
  return {fresh,decision};
}

function archive(image:Image, old:Image, kind:Restart) {
  expect(image.episodes.spec001).toEqual(old.episodes.spec001);
  expect(image.episodes.spec002).toEqual(old.episodes.spec002);
  expect(image.player).toEqual(old.player);
  expect(image.notebook).toEqual(old.notebook);
  expect(image.episodes.spec007.collection).toEqual(old.episodes.spec007.collection);
  expect(image.episodes.spec007.archivedRuns).toEqual(kind==='replay'?[run(old)]:[]);
  expect(run(image).archivedSegments).toEqual(kind==='return'?[segment(old)]:[]);
  expect(readDispatch(image)?.history).toEqual([readDispatch(old)!.current]);
}

async function second(first:First, start:Start, kind:Restart, choice:Accord, option:VerdictOption) {
  const host = game(first.signed);
  const {fresh,decision} = restart(host,kind);
  archive(fresh,first.signed,kind);
  if (kind==='replay') {
    host.move('W03');
    host.move('W04');
    expect(host.access.travel.begin({kind:'walk',roomId:'spec007:W05'})).toMatchObject({ok:false,reason:'locked'});
    expect(segment(host.current()).proofs).toEqual({});
    host.move('W03');
    host.move('W01');
    forward(host,start);
    expect(roadGate(run(host.current()),'spec007:W09').missing).toEqual(['spec007:O08']);
    tribunal(host,start);
  }
  const {unsigned,assigned} = await (kind==='return'?signAtObservatory(host,choice):backbone(host,choice));
  expect(segment(unsigned).choices).toEqual(cleared);
  expect(segment(assigned).choices[b1]!.operationId).not.toBe(segment(first.assigned).choices[b1]!.operationId);
  expect(roadGate(run(host.current()),'spec007:W24').open).toBe(false);
  kingdoms(host,choice);
  dominion(host);
  host.move('W24');
  const desk = createVerdict(host,()=>true);
  expect(desk.docket()).toMatchObject({accord:choice,verdict:null,missing:[],masterTicket:false});
  expect(desk.rehearse({accord:choice,policy:'reject',summary:'restored'},{ipv6:true,translation:true})?.eligible)
    .toEqual([two]);
  expect(desk.review(three)).toBeNull(); // Even the prior signed X6 cannot support this hearing.
  desk.dispose();
  if (option===three) {
    host.move('W23');
    messenger(host);
    host.move('W24');
  }
  const signed = await sign(host,choice,option);
  archive(signed,first.signed,kind);
  const active = segment(signed), old = segment(first.signed);
  const kept = kind==='return'?early:[];
  const keys = [...objectives,'spec007:X1','spec007:X2',...kind==='return'?['spec007:X3','spec007:X8']:[],
    ...option===three?['spec007:X6']:[]];
  expect(Object.keys(active.proofs).sort()).toEqual(keys.sort());
  const rows = active.journal.evidence;
  const ids = [...old.journal.evidence,...rows].map(row=>row.id.toLowerCase());
  expect(new Set(ids).size).toBe(ids.length);
  for (const key of keys) {
    if (kept.includes(key)) expect(active.proofs[key]).toBe(old.proofs[key]);
    else {
      expect(active.proofs[key]).not.toBe(old.proofs[key]);
      expect(rows.find(row=>row.id===active.proofs[key])).toMatchObject({subjectId:key,kind:'proof',staleReason:null});
    }
  }
  expect(active.choices[b2]!.operationId).not.toBe(old.choices[b2]!.operationId);
  expect(active.choices[b2]!.assignmentId).not.toBe(old.choices[b2]!.assignmentId);
  expect(wildernessFollowUp(signed)?.questions).toEqual([]);
  const record = readDispatch(signed)!.current;
  expect(record).toMatchObject({runNumber:kind==='return'?1:2,segmentNumber:kind==='return'?2:1,
    accord:active.choices[b1],verdict:active.choices[b2],historical:kind==='replay' && start==='direct'});
  const issued = start==='span'?'spec007:O06':start==='courier'?'spec007:O05':'spec007:O01';
  expect(record.fieldwork).toMatchObject({objectiveId:issued,proofId:active.proofs[issued]});
  return {fresh,decision,assigned,signed};
}

type Second = Awaited<ReturnType<typeof second>>;
function php(script:string, input:string) {
  return execFileSync(process.env['NQ_PHP_BIN']??'php',['-d','auto_prepend_file=','-d','auto_append_file=',
    'tests/state/wilderness/'+script+'.php'],{input,encoding:'utf8',env:{LANG:'C',LC_ALL:'C'},timeout:30000});
}

function authority(first:First, next:Second, action:Restart) {
  const {decision,fresh,assigned,signed} = next;
  const initial = {generation:1,revision:1,adventureId:first.signed.adventureId};
  const saved = {...initial,revision:2};
  const witness = (s:Image) => segment(s).journal.evidence.find(e=>e.stepId==='translated')!.id;
  const before = witness(first.signed), after = witness(signed);
  const swapped = JSON.stringify(signed).replaceAll(before,'@prior@').replaceAll(after,before).replaceAll('@prior@',after);
  expect(native.readNative(Buffer.from(swapped)).status).toBe('ready');
  const result = JSON.parse(php('replay-authority',JSON.stringify({
    action,decision,fresh,unsigned:first.unsigned,prepared:first.prepared,
    firstAccord:command(first.assigned,initial,b1),firstVerdict:command(first.signed,initial,b2),
    secondAccord:command(assigned,saved,b1),secondVerdict:command(signed,saved,b2),
    exchange:command(JSON.parse(swapped),saved,b2),
  })));
  const old = segment(first.signed), current = segment(fresh);
  const anchor = (image:Image) => {
    const {roomId,safeState,safePositionId,runId,origin,replay,activeSegment:s} = run(image);
    return {roomId,safeState,safePositionId,runId,origin,replay,segmentId:s.segmentId,
      return:s.return,choices:s.choices,proofReferences:s.proofs};
  };
  const accord = segment(assigned).choices[b1]!, verdict = segment(signed).choices[b2]!;
  const restartReceipt = {operationId:decision.operationId,action,segmentId:old.segmentId,
    nextSegmentId:current.segmentId,nextRunId:run(fresh).runId,retained:current.proofs};
  const changes = [restartReceipt,{action:b1,operationId:accord.operationId,signature:accord},
    {action:b2,operationId:verdict.operationId,signature:verdict}];
  // This protected read reconciles the older slot with authoritative
  // decisions. It cannot materialize unsaved observations or move to W24.
  for (const [index,state] of [fresh,assigned,signed].entries()) {
    const reading = [result.fresh,result.assigned,result.signed][index];
    expect(reading).toMatchObject({revision:2,savedSegmentId:old.segmentId,savedEpoch:2,epoch:3+index,
      changes:changes.slice(0,index+1)});
    expect(reading.active).toEqual({...anchor(fresh),choices:segment(state).choices});
    expect(reading.missingObservationIds).toEqual(segment(state).journal.evidence.map(row=>row.id));
    expect(reading.staleObservations).toEqual({});
  }
  expect(result.delayed).toMatchObject({revision:1,savedSegmentId:old.segmentId,savedEpoch:0,epoch:2,
    changes:[{action:b1,signature:old.choices[b1]},restartReceipt]});
  expect(result.delayed.active).toEqual(anchor(fresh));
  expect(result.delayed.missingObservationIds).toEqual(segment(first.prepared).journal.evidence
    .slice(segment(first.unsigned).journal.evidence.length).map(row=>row.id));
  for (const [image,reading,revision,epoch] of [[first.signed,result.old,2,2],[signed,result.saved,3,5]] as const) {
    expect(reading).toMatchObject({revision,epoch,savedEpoch:epoch,savedSegmentId:segment(image).segmentId,
      changes:[],missingObservationIds:[]});
    expect(reading.active).toEqual(anchor(image));
  }
}

// Change one citation at a time, never the historical record. The old
// observations are individually well formed and still have staleReason=null.
function retiredReferences(first:First, next:Second, action:Restart) {
  const old = segment(first.signed), input:string[] = [], expected:string[] = [];
  function check(image:Image, label:string, allowed=false) {
    const bytes = Buffer.from(JSON.stringify(image));
    const result = native.readNative(bytes);
    expect(result.status,label).toBe(allowed?'ready':'invalid');
    input.push(bytes.toString('base64'));
    expected.push(result.status==='invalid'?result.code:'ready');
  }
  check(next.signed,'complete second signature',true);
  const retired = [...objectives,...tickets].filter(key=>action==='replay' || !early.includes(key));
  expect(retired).toHaveLength(action==='return'?19:31);
  for (const key of retired) {
    const image = structuredClone(next.signed), active = segment(image), signature = active.choices[b2]!;
    const id = old.proofs[key]!;
    expect(old.journal.evidence.find(row=>row.id===id)).toMatchObject({subjectId:key,staleReason:null});
    Object.assign(active.proofs,{[key]:id});
    if (key==='spec007:O09') Object.assign(active.choices[b1]!,{proofId:id});
    if (objectives.includes(key)) Object.assign(signature.proofIds,{[objectives.indexOf(key)]:id});
    if (Object.hasOwn(signature.ticketIds,key)) Object.assign(signature.ticketIds,{[key]:id});
    check(image,key);
  }
  const inherited = structuredClone(next.signed);
  Object.assign(segment(inherited).choices[b2]!,{assignmentId:old.choices[b2]!.assignmentId});
  check(inherited,'previous assignment');
  const priorHearing = structuredClone(next.signed);
  Object.assign(segment(priorHearing).choices[b2]!,{hearing:old.choices[b2]!.hearing});
  check(priorHearing,'previous hearing');
  const duplicate = structuredClone(next.assigned);
  const web = segment(duplicate).journal.evidence.find(row=>row.subjectId==='spec007:O09')!;
  Object.assign(web,{id:old.proofs['spec007:O09']});
  Object.assign(segment(duplicate).proofs,{'spec007:O09':web.id});
  Object.assign(segment(duplicate).choices[b1]!,{proofId:web.id});
  check(duplicate,'reissued O09 with the archived observation UUID');
  const output = php('campaign-parity',input.join('\n')+'\n');
  expect(output.trim().split('\n').map(line=>JSON.parse(line)[0])).toEqual(expected);
}

const profiles = [
  ['direct',one,two], ['span',two,three], ['courier',three,four], ['archive',four,one],
] as const;
it('T162 · changes both signatures and visits every verdict on each side',()=>{
  expect(accords).toEqual(['Link-State','DUAL']);
  for (const field of [1,2] as const) expect(profiles.map(row=>row[field]).sort()).toEqual([one,two,three,four]);
  for (const [,prior,next] of profiles) expect(next).not.toBe(prior);
});
for (const accord of accords) for (const [start,prior,next] of profiles) {
  const other = accord==='DUAL'?'Link-State':'DUAL';
  describe('T162 · '+start+' · '+accord+' '+prior+' to '+other+' '+next,()=>{
    let first:First;
    beforeAll(async()=>{ first = await origin(start,accord,prior); },30000);
    for (const kind of ['return','replay'] as const) it(kind,async()=>{
      const original = JSON.stringify(first.signed);
      const completion = await second(first,start,kind,other,next);
      retiredReferences(first,completion,kind);
      authority(first,completion,kind);
      expect(JSON.stringify(first.signed)).toBe(original);
    },60000);
  });
}

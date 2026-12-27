// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// T161. Start with no Wilderness progress. Use the room controllers and
// independently reviewed actions, never a prepared proof or a signed image.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepareDeadLetter } from '../../../src/app/wilderness/entry.ts';
import { posternVisit } from '../../../src/app/wilderness/postern-visit.ts';
import { valleyVisit } from '../../../src/app/wilderness/valley-visit.ts';
import { gatehouseVisit } from '../../../src/app/wilderness/gatehouse-visit.ts';
import { bridgeVisit } from '../../../src/app/wilderness/bridge-visit.ts';
import { hallVisit } from '../../../src/app/wilderness/hall-visit.ts';
import type { HallAction } from '../../../src/app/wilderness/hall-trial.ts';
import { roadVisit } from '../../../src/app/wilderness/road-visit.ts';
import { creekVisit, type Report } from '../../../src/app/wilderness/creek-visit.ts';
import { masqueradeVisit } from '../../../src/app/wilderness/masquerade-visit.ts';
import { observatoryVisit } from '../../../src/app/wilderness/observatory-visit.ts';
import { councilVisit, type CouncilAction } from '../../../src/app/wilderness/council-visit.ts';
import { passVisit, type PassAction } from '../../../src/app/wilderness/pass-visit.ts';
import { templesVisit } from '../../../src/app/wilderness/temples-visit.ts';
import { bazaarVisit } from '../../../src/app/wilderness/bazaar-visit.ts';
import { parliamentVisit } from '../../../src/app/wilderness/parliament-visit.ts';
import { ministryVisit } from '../../../src/app/wilderness/ministry-visit.ts';
import { concertVisit } from '../../../src/app/wilderness/concert-visit.ts';
import { expressVisit, type Dispatch } from '../../../src/app/wilderness/express-visit.ts';
import { gatesVisit } from '../../../src/app/wilderness/gates-visit.ts';
import { kingdomsVisit } from '../../../src/app/wilderness/kingdoms-visit.ts';
import { lanternVisit } from '../../../src/app/wilderness/lantern-visit.ts';
import { crystalVisit } from '../../../src/app/wilderness/crystal-visit.ts';
import { universesVisit } from '../../../src/app/wilderness/universes-visit.ts';
import type { TempleAnswer } from '../../../src/domain/network/isis.ts';
import type { SeparationPlan } from '../../../src/domain/network/policy.ts';
import type { ConcertAnswer } from '../../../src/domain/network/multicast.ts';
import { lanternTeaching } from '../../../src/domain/network/ndp.ts';
import type { WildernessAccord, WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { inspectDeadLetter, preparePosternReturn } from '../../../src/state/wilderness/postern.ts';
import { worldLocation } from '../../../src/state/wilderness/run.ts';
import { beginX6 } from '../../../src/state/wilderness/tickets/X6.ts';
import { city, game, segment } from '../../app/wilderness/road-campaign.ts';
import { throughPortal } from '../../app/wilderness/gates-campaign.ts';
import { solveKingdoms } from '../../app/wilderness/kingdoms-campaign.ts';
import { solveCrystal } from '../../app/wilderness/crystal-campaign.ts';
import { solveUniverses } from '../../app/wilderness/universes-campaign.ts';

export const starts = ['direct','span','courier','archive','compact'] as const;
export const accords = ['Link-State','DUAL'] as const;
export type Start = typeof starts[number];
export type Accord = WildernessAccord['option'];
type Host = ReturnType<typeof game>;
type Case = { id:string; action:unknown };
const decks = new Map<string,Case[]>();
function action<T>(deck:string, id:string):T {
  if (!decks.has(deck)) decks.set(deck,JSON.parse(readFileSync('tests/fixtures/spec007/'+deck+'/cases.json','utf8')).cases);
  const sample = decks.get(deck)!.find(row=>row.id===id);
  assert.ok(sample,id);
  return structuredClone(sample.action) as T;
}

function arrival(start:Start) {
  if (start==='direct') return game();
  if (start==='span' || start==='courier') return game(city(start));
  // Retain the earlier adventure, but use the title's actual offer and
  // entry to derive this new expedition from the closed city.
  const sample:WildernessSnapshot = JSON.parse(readFileSync(
    'specs/007-network-endless-wilderness/contracts/examples/campaign-'+start+'.json','utf8'));
  const {episodes} = sample;
  const prior = {...sample,episodeId:episodes.spec007.earlierEpisodeId,
    episodes:{...episodes,spec007:{...episodes.spec007,activeRun:null}}};
  const offer = inspectDeadLetter(prior);
  assert.ok(offer.ok);
  const entry = prepareDeadLetter(prior,worldLocation(prior)!.safeState,offer,
    {runId:crypto.randomUUID(),segmentId:crypto.randomUUID()});
  assert.ok(entry.ok);
  assert.deepEqual(entry.snapshot.episodes.spec001,prior.episodes.spec001);
  assert.deepEqual(entry.snapshot.episodes.spec002,prior.episodes.spec002);
  return game(entry.snapshot);
}

export function forward(host:Host, start:Start) {
  const counter = posternVisit(host)!;
  const handover = {type:'hand-over',sender:'192.0.2.31',gateway:'192.0.2.1'} as const;
  const before = host.current();
  counter.advance({type:'look'});
  if (start==='archive' || start==='compact') {
    const correct = {oldReceipt:start==='archive'?'prior service only':'',transmission:'fresh isolated test'};
    for (const wrong of [{...correct,oldReceipt:correct.oldReceipt?'':'prior service only'},
      {...correct,transmission:'live through city'}]) {
      assert.equal(counter.separateRecords(wrong)?.phase,'failed');
      assert.equal(host.current(),before);
      counter.retry();
      counter.advance({type:'look'});
    }
    assert.equal(counter.separateRecords(correct)?.phase,'inspected');
  } else if (start==='direct') {
    assert.equal(counter.advance({...handover,oldReceipt:'prior service only'}),null);
    assert.equal(counter.advance({...handover,sender:handover.gateway,gateway:handover.sender})?.phase,'failed');
    assert.equal(host.current(),before);
    counter.retry();
    counter.advance({type:'look'});
  }
  assert.equal(counter.advance(handover)?.phase,'opened');
  assert.equal(counter.advance({type:'ask-remote'})?.phase,'refused');
  assert.equal(counter.advance({type:'resolve',nextHop:'203.0.113.2'})?.phase,'resolved');
  assert.equal(counter.advance({type:'dispatch',prediction:{
    arrivingDestinationMac:'02:00:00:00:10:01', departingSourceMac:'02:00:00:00:30:01',
    departingDestinationMac:'02:00:00:00:30:02',sourceIp:handover.sender,destinationIp:'198.51.100.7',ttl:63,
  }})?.phase,'proven');
  counter.dispose();
  const back = preparePosternReturn(host.current(),worldLocation(host.current())!.safeState);
  assert.equal(back.ok,start==='span'||start==='courier');
  if (!back.ok && start!=='direct') assert.equal(back.reason,'shutdown');

  host.move('W02');
  const survey = valleyVisit(host)!;
  assert.equal(survey.grade(action('T009','NW02.plan.endpoint127'),survey.attempt)?.outcome,'accepted');
  survey.dispose();
  host.move('W01');
  host.move('W03');
  const gate = gatehouseVisit(host)!;
  for (const step of [{step:'inspect-before'},{step:'silence-Henry',takeover:'Harriet',virtualMac:'0000.0c07.ac1e'},
    {step:'step-to-10000'},{step:'inspect-takeover',route:'loan'},{step:'restore-at-12500'},{step:'inspect-at-33000'},
    {step:'explain',afterReturn:'Henry',hostMapping:'unchanged',hostArpRequired:false,switch:'p1-to-p2',cause:'gratuitous-frame-source'}] as const)
    gate.advance(step);
  assert.equal(gate.state.phase,'proven');
  gate.dispose();
  host.move('W04');
  const bridge = bridgeVisit(host)!;
  for (const fix of ['fiber','trunk','helper'] as const) bridge.repair(fix,bridge.state);
  for (const layer of [1,2,3] as const) bridge.observe(layer,bridge.state,'loan');
  assert.equal(bridge.file('repaired',bridge.state)?.phase,'proven');
  bridge.dispose();
}

export function tribunal(host:Host, start:Start) {
  host.move('W05');
  const hall = hallVisit(host)!;
  const courier = start==='courier';
  const {board,steps} = action<Extract<HallAction,{type:'tribunal'}>>('T012',courier?'NW05.courier':'NW05.pass');
  const before = host.current();
  if (courier) {
    assert.equal(hall.dispatchSource,before);
    assert.equal(hall.advance(board,steps[1]!)?.dispatch,'held');
    assert.equal(host.current(),before);
    hall.retry(false);
    assert.equal(hall.advance(board,steps[0]!)?.outcome,'prepared');
    assert.deepEqual(hall.advance(board,steps[1]!)?.sent,['letter']);
    assert.equal(host.current(),before);
  } else assert.equal(hall.dispatchSource,null);
  for (const step of steps.slice(courier?2:0)) assert.ok(hall.advance(board,step));
  assert.equal(hall.result.proof,'spec007:O05');
  hall.dispose();

  host.move('W06');
  const road = roadVisit(host)!;
  assert.equal(road.spareRoad,start==='span');
  function cut() {
    road.advance({phase:'pin',pin:'host'},road.state);
    road.advance({phase:'cut'},road.state);
  }
  cut();
  if (start==='span') {
    const prior = host.current();
    assert.equal(road.dispatchSource,prior);
    assert.equal(road.advance({phase:'detector',observation:'single-hop-bfd'},road.state)?.phase,'failed');
    assert.equal(host.current(),prior);
    road.retry(road.state);
    cut();
    assert.ok(road.state.events.some(e=>e.type==='bridge.cut' && e['localLink']==='up' && e['singleHopBfd']==='up'));
    assert.equal(road.advance({phase:'detector',observation:'primary-echo'},road.state)?.phase,'attach');
  } else assert.equal(road.dispatchSource,null);
  for (const step of [{phase:'attach',share:false},{phase:'repair',primary:'unverified'},{phase:'wait',installed:'B10'},
    {phase:'remove'},{phase:'restore'},{phase:'report',before:'Primary',detour:'Spare',restored:'Primary',
      child:'deliver',unused:'discard'}] as const) road.advance(step,road.state);
  assert.equal(road.state.phase,'proven');
  road.dispose();
}

export async function backbone(host:Host, accord:Accord) {
  host.move('W05');
  host.move('W07');
  const creek = creekVisit(host)!;
  for (const step of ['cut','launch','follow','sink','omit',action<Report>('T014','NW07.omit.event')] as const)
    creek.advance(step,creek.state);
  assert.equal(creek.state.phase,'proven');
  creek.dispose();
  host.move('W08');
  const masks = masqueradeVisit(host)!;
  for (const step of ['unfold','summary','masks','v2','no-auto','match-LR',
    {type:'retest',identify:'t60.LR',diagnosis:'authentication-mismatch'},'L-to-R','R-to-L','file'] as const)
    masks.advance(step,masks.state);
  assert.equal(masks.state.phase,'proven');
  masks.dispose();
  host.move('W09');
  return signAtObservatory(host,accord);
}

// Entry at W09 also permits a fresh Observatory segment. Earn O09,
// decide the Accord and complete both W10 and W11, ending in W11.
export async function signAtObservatory(host:Host, accord:Accord) {
  const web = observatoryVisit(host)!;
  for (const step of ['inspect',{type:'repair-and-predict',edit:{'C.area':0},
    before:{costs:{B:8,C:5,D:9,E:7},pathsToD:['ACBD']},after:{costs:{B:10,C:5,D:11,E:7},pathsToD:['ABD','ACED']}},
    'trace','cut','rebuild','file'] as const) web.advance(step,web.state);
  const unsigned = host.current();
  const other = accord==='DUAL'?'Link-State':'DUAL';
  const cancelled = web.accord.review(other)!;
  assert.ok(cancelled);
  web.accord.cancel(cancelled);
  assert.equal(host.current(),unsigned);
  assert.equal(await web.accord.confirm(web.accord.review(accord)!),'signed');
  assert.equal(web.accord.review(other),null);
  web.dispose();
  const assigned = host.current();

  host.move('W10');
  const council = councilVisit(host)!;
  council.advance('inspect',council.state);
  for (const name of ['election.timeline','area.stub']) council.advance(action('T015','NW10.'+name),council.state);
  const summary = action<CouncilAction>('T015','NW10.range.gaps');
  const before = council.state;
  council.advance(summary,before);
  if (accord==='DUAL') assert.equal(council.state,before);
  else assert.notEqual(council.state,before);
  assert.equal(council.advance('file',council.state)?.phase,'proven');
  council.dispose();
  host.move('W09');
  host.move('W11');
  const pass = passVisit(host)!;
  for (const step of ['inspect',action<PassAction>('T016','NW11.pass.cross'),'cut','lookup'] as const)
    pass.advance(step,pass.state);
  const boundary = pass.state;
  pass.advance(action('T016','NW11.hub.sealed'),boundary);
  if (accord==='Link-State') assert.equal(pass.state,boundary);
  else assert.notEqual(pass.state,boundary);
  assert.equal(pass.advance('file',pass.state)?.phase,'proven');
  pass.dispose();
  return {unsigned,assigned};
}

export function kingdoms(host:Host, accord:Accord) {
  host.move('W12');
  const temples = templesVisit(host)!;
  const {answer} = action<{answer:TempleAnswer}>('T017','NW12.proof.core');
  const predict = (i:number)=>({sphinxATT:answer.attachment.sphinxATT[i]!,reedDefault:answer.attachment.reedDefault[i]!});
  for (const step of ['lift',{type:'carve',net:answer.net,frame:answer.frame},
    {type:'match',neighbors:answer.neighbors,...predict(0)},{type:'predict',...predict(1)},{type:'predict',...predict(2)},
    'file'] as const) temples.advance(step,temples.state);
  assert.equal(temples.state.phase,'proven');
  temples.dispose();
  host.move('W13');
  const bazaar = bazaarVisit(host)!;
  bazaar.advance('inspect',bazaar.state);
  for (const id of ['session.bad-peer','session.bazaar','reach.inherit','reach.self','loop.reject'])
    bazaar.advance(action('T018','NW13.'+id),bazaar.state);
  assert.equal(bazaar.advance('file',bazaar.state)?.phase,'proven');
  bazaar.dispose();
  host.move('W14');
  const parliament = parliamentVisit(host)!;
  parliament.advance('inspect',parliament.state);
  for (const id of ['treaty.prefer','treaty.removed','origin.table'])
    parliament.advance(action('T018','NW14.'+id),parliament.state);
  assert.equal(parliament.advance('file',parliament.state)?.phase,'proven');
  parliament.dispose();
  host.move('W16');
  const music = concertVisit(host)!;
  const {answer:a} = action<{answer:ConcertAnswer}>('T020','NW16.concert.whole');
  for (const step of [{type:'seat',groupsPerMac:a.groupsPerMac,macs:a.macs,egress:a.egress},
    {type:'conduct',toward:a.sharedToward,decisions:a.decisions.slice(0,2)},
    {type:'conduct',toward:a.sourceToward,decisions:a.decisions.slice(2)},'file'] as const) music.advance(step,music.state);
  assert.equal(music.state.phase,'proven');
  music.dispose();
  host.move('W15');
  const ministry = ministryVisit(host)!;
  const {compareReverse,redistribute,setTag,denyTag,predictReplies,...repair} =
    action<SeparationPlan>('T019','NW15.library.'+(accord==='DUAL'?'dual':'link')+'-rose');
  for (const step of ['inspect',{type:'prepare',form:'named',plan:{...repair,type:'trace-library'},predictReplies},
    {type:'relay',compareReverse,redistribute,tag:setTag!==null,denyTag},'file'] as const) ministry.advance(step,ministry.state);
  assert.equal(ministry.state.phase,'proven');
  ministry.dispose();
}

export function dominion(host:Host) {
  host.move('W17');
  host.move('W18');
  const train = expressVisit(host)!;
  train.advance(action<Dispatch>('T021','NW18.express.through'),train.state);
  assert.equal(train.advance('file',train.state)?.phase,'proven');
  train.dispose();
  host.move('W17');
  throughPortal(host); // Earn O17 and cross to W19.
  const gates = gatesVisit(host)!;
  for (const step of [{type:'render',answer:'2001:db8::ff00:42:8329'},{type:'render',answer:'2001:db8::1:0:0:1'},
    {type:'render',answer:'2001:db8:0:1:1:1:1:1'},{type:'classify',valid:false},{type:'compare',equal:true},
    {type:'construct',iid:'200:5EFF:FE00:530A',address:'2001:db8:19:0:200:5eff:fe00:530a'},'file'] as const)
    gates.advance(step,gates.state);
  assert.equal(gates.state.phase,'proven');
  gates.dispose();
  host.move('W20');
  const islands = kingdomsVisit(host)!;
  solveKingdoms(islands);
  assert.equal(islands.advance('file',islands.state)?.phase,'proven');
  islands.dispose();
  host.move('W21');
  const dock = lanternVisit(host)!;
  const result = dock.predict(lanternTeaching('solicited'),{type:'teach-seal',trial:'solicited',prediction:{
    seal:'IPv4-ARP-broadcast',nadia:'IPv6-NS',group:'ff02::1:ffcd:1234',mac:'33:33:ff:cd:12:34',
    reply:'unicast-NA',address:'autonomous-prefix-after-DAD',dhcpv6:'other',defaultSource:'RA',
  }});
  assert.ok(result && dock.finish(result));
  dock.dispose();
  host.move('W22');
  const citadel = crystalVisit(host)!;
  solveCrystal(citadel);
  assert.equal(citadel.advance('file',citadel.state)?.phase,'proven');
  citadel.dispose();
  host.move('W23');
  const universes = universesVisit(host)!;
  solveUniverses(universes);
  assert.equal(universes.advance('file',universes.state)?.phase,'proven');
  universes.dispose();
}

export function messenger(host:Host) {
  const ticket = beginX6(host)!;
  for (const step of [{type:'start',scope:'core',route:'loan',remedy:'MTU'},
    {type:'diagnose',finding:'filtered-feedback'},{type:'test',limits:[1476,1476]},'reverse','cross',
    {type:'diagnose',finding:'correlated-ptb'},{type:'test',limits:[1476,1476]},'reverse','file'] as const)
    ticket.advance(step,ticket.state);
  assert.equal(ticket.state.phase,'proven');
  ticket.dispose();
}

export async function journey(start:Start, accord:Accord) {
  const host = arrival(start);
  const opening = host.current();
  assert.deepEqual(segment(opening).proofs,{});
  forward(host,start);
  tribunal(host,start);
  const {unsigned,assigned} = await backbone(host,accord);
  kingdoms(host,accord);
  dominion(host);
  host.move('W24');
  const ordinary = host.current();
  host.move('W23');
  messenger(host);
  host.move('W24');
  return { opening,unsigned,assigned,ordinary,extended:host.current() };
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { posternVisit } from '../../../src/app/wilderness/postern-visit.ts';
import type { ActivityState } from '../../../src/state/types.ts';
import { createWildernessAccess } from '../../../src/state/wilderness/access.ts';
import type { AccordAccount, AccordRequest } from '../../../src/state/wilderness/binding.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { readDispatch } from '../../../src/state/wilderness/dispatch.ts';
import { createAccountReturn, installObservatoryReturn } from '../../../src/state/wilderness/observatory.ts';
import { admitWildernessCampaign } from '../../../src/state/wilderness/postern.ts';
import { createAccountReplay, installWildernessReplay, type RestartHost } from '../../../src/state/wilderness/replay.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import type { SlotRequest } from '../../../src/ui/wilderness/slot.ts';
import { game } from '../../app/wilderness/road-campaign.ts';
import deck from '../../fixtures/spec007/T008/cases.json' with { type:'json' };

const sample = (name: string): WildernessSnapshot => JSON.parse(readFileSync(
  'specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const run = (s: WildernessSnapshot) => s.episodes.spec007.activeRun!;
const segment = (s: WildernessSnapshot) => run(s).activeSegment;
const confirmed = () => ({ kind:'confirm', operationId:crypto.randomUUID(), segmentId:crypto.randomUUID(),
  runId:crypto.randomUUID() } as const);
function replay(image: WildernessSnapshot) {
  const activity = worldLocation(image)!.safeState;
  const plan = previewWildernessReplay(image,activity,'replay');
  if (!plan.ok) throw Error(plan.reason);
  const operation = confirmed();
  const result = plan.decide(image,activity,operation);
  if (!result.ok) throw Error(result.reason);
  return { activity, plan, operation, next:result.snapshot };
}

// The player started directly, then made a separate visit to the Iron City.
function laterCity(name: string) {
  const prior = sample(name);
  const { entry:_entry, ...direct } = sample('hearing').episodes.spec007;
  const image = admitWildernessCampaign({ ...prior, player:{...prior.player,activeAllyIds:[]},
    episodes:{ ...prior.episodes,spec007:{ ...direct,earlierEpisodeId:'spec002' } },
    outcomeHistory:prior.outcomeHistory.filter(row => row.episodeId !== 'spec007') });
  if (!image) throw Error('Invalid earlier campaign');
  return image;
}

function visit(image = sample('maximum')) {
  const decision = replay(image);
  const state = { image, activity:decision.activity as ActivityState['kind'], stages:0, discards:0, installs:0, fault:'' };
  const grants = { episode1:false, episode2:false, episode3:true };
  const current = () => ({snapshot:state.image,activity:state.activity});
  const rights = () => grants;
  const access = createWildernessAccess(current,rights);
  const host: RestartHost = { current,rights,access,stage(next,destination) {
    expect(access.travel.pending).toBe(true);
    expect(access.canRequestSave).toBe(false);
    state.stages++;
    if (state.fault === 'missing') return null;
    if (state.fault === 'revoked') grants.episode3 = false;
    if (state.fault === 'changed') state.image = structuredClone(image);
    return { destination:state.fault === 'anchor' ? {...destination,safePositionId:'spec007:W09.entry'} : destination,
      install() {
        if (state.fault === 'declined') return false;
        state.image = next;
        state.activity = destination.activity;
        state.installs++;
        return true;
      },
      discard() { state.discards++; } };
  }};
  const apply = () => installWildernessReplay(host,decision.next,image);
  return { ...decision,image,host,state,grants,apply };
}

describe('T159 · Replay the Wilderness', () => {
  it('admits an actual W01 replay and rechecks Level 3 even though the destination is a free room', () => {
    const snapshot = sample('maximum');
    const { activity, next } = replay(snapshot);
    const rights = { episode3:true };
    const access = createWildernessAccess(() => ({ snapshot,activity }), () => rights);
    const request = { kind:'restart',candidate:next } as const;
    const trip = access.travel.begin(request);
    if (!trip.ok) throw Error(trip.reason);
    expect(trip.destination).toEqual({ roomId:'spec007:W01',safePositionId:'spec007:W01.entry',activity:'stable-exploration' });
    rights.episode3 = false;
    expect(trip.finish(trip.destination)).toMatchObject({ok:false,reason:'access'});
    expect(access.travel.begin(request)).toMatchObject({ok:false,reason:'access'});
    rights.episode3 = true;
    const again = access.travel.begin(request);
    if (!again.ok) throw Error(again.reason);
    expect(again.finish(again.destination)).toMatchObject({ok:true,snapshot:next});
    expect(segment(next).proofs).toEqual({});
  });

  it('retires every earned proof, keeps the ordered run, collection and earlier ledgers, and never reuses the operation', () => {
    const { state, host, image, next, plan, operation, apply } = visit();
    expect(plan.retained).toEqual([]);
    const labels = Array.from({length:24},(_,i) => 'spec007:O'+String(i+1).padStart(2,'0'))
      .concat(Array.from({length:8},(_,i) => 'spec007:X'+(i+1)));
    expect([...plan.retired].sort()).toEqual(labels);
    expect(apply()).toBe(true);
    expect(state.image).toBe(next);
    expect(run(next)).toEqual({ ...run(sample('minimum')),runId:operation.runId,origin:run(image).origin,
      replay:{operationId:operation.operationId,warningVersion:1,fromRunId:run(image).runId,
        fromSegmentId:segment(image).segmentId,dispatch:'eligible'},
      activeSegment:{ ...segment(sample('minimum')),segmentId:operation.segmentId } });
    expect(next.episodes.spec007.archivedRuns).toEqual([...image.episodes.spec007.archivedRuns,run(image)]);
    expect({...next,episodes:{ ...next.episodes,spec007:image.episodes.spec007 }}).toEqual(image);
    expect(next.episodes.spec007.collection).toEqual(image.episodes.spec007.collection);
    expect(readDispatch(next)?.history.map(e=>e.verdict?.option)).toEqual(
      ['spec007:EW-E1','spec007:EW-E2','spec007:EW-E3']);
    for (const kind of ['return','replay'] as const) {
      expect(previewWildernessReplay(next,'stable-exploration',kind)).toMatchObject({reason:'unsigned'});
    }
    expect(host.access.travel.begin({kind:'atlas',roomId:'spec007:W09'})).toMatchObject({reason:'undiscovered'});
    expect(host.access.travel.begin({kind:'return'})).toMatchObject({reason:'access'});
    expect(host.access.visit('spec002:C12')).toBe(true);
    expect(state.image).toBe(next);
    host.access.leave();
    state.image = image;
    state.activity = run(image).safeState;
    expect(apply()).toBe(false);
    expect(state.installs).toBe(1);
  });

  it.each([['hearing','supplied'],['postern','original'],['returned','original'],['archive','copy'],['compact','example']])(
    'recomputes the letter for %s and earns a new O01 from this trial alone', (name,letter) => {
      const historical = name === 'hearing';
      const { image,apply,next,plan } = visit(historical ? sample(name) : laterCity(name));
      const origin = run(sample(name)).origin;
      expect(plan.origin).toEqual(origin);
      expect(plan.dispatch).toBe(historical ? 'historical' : 'eligible');
      expect(apply()).toBe(true);
      expect(run(next).origin).toEqual(origin);
      expect(run(next).replay?.dispatch).toBe(plan.dispatch);
      const host = game(next);
      const counter = posternVisit(host)!;
      expect(counter.historical).toBe(historical);
      expect(counter.letter).toBe(letter);
      expect(counter.state.phase).toBe('waiting');
      expect(counter.state.trial.attempt).toBe(1);
      const archive = origin.kind === 'dead-letter'
        ? { oldReceipt:letter === 'copy' ? 'prior service only' : '',transmission:'fresh isolated test' } : {};
      counter.advance({type:'look'});
      counter.advance({type:'hand-over',sender:'192.0.2.31',gateway:'192.0.2.1',...archive});
      counter.advance({type:'ask-remote'});
      counter.advance({type:'resolve',nextHop:'203.0.113.2'});
      expect(host.current()).toBe(next);
      const prediction = deck.cases.find(c=>c.id==='NW01.direct')!.action.steps!.find(s=>s.type==='prepare-envelope')!.prediction!;
      expect(counter.advance({type:'dispatch',prediction})?.phase).toBe('proven');
      const actual = host.current();
      const proof = segment(actual).proofs['spec007:O01']!;
      expect(segment(actual).proofs).toEqual({'spec007:O01':proof});
      expect(segment(actual).journal.evidence.at(-1)?.id).toBe(proof);
      expect(segment(actual).journal.evidence[0]?.fields['letter']).toBe(letter);
      expect(actual.episodes.spec007.archivedRuns.at(-1)).toEqual(run(image));
      expect(actual.episodes.spec002).toEqual(image.episodes.spec002);
      expect(host.access.travel.begin({kind:'return'})).toMatchObject({ok:false,
        reason:historical ? 'unsigned' : origin.kind === 'dead-letter' ? 'shutdown' : 'access'});
      counter.dispose();
    });

  it('fences retired IDs, copied confirmations and the other replay action', () => {
    const { image,next,plan,operation,host,state,activity } = visit();
    const old = image.episodes.spec007.archivedRuns[0]!;
    for (const id of [old.runId,old.activeSegment.segmentId,run(image).runId,segment(image).segmentId,
      segment(image).choices['spec007:EW-B2']!.operationId,segment(image).proofs['spec007:O01']!]) {
      for (const field of ['runId','segmentId','operationId']) {
        expect(plan.decide(image,activity,{...operation,[field]:id.toUpperCase()})).toMatchObject({reason:'invalid-operation'});
      }
    }
    const back = previewWildernessReplay(image,activity,'return');
    if (!back.ok) throw Error(back.reason);
    const result = back.decide(image,activity,{kind:'confirm',operationId:crypto.randomUUID(),segmentId:crypto.randomUUID()});
    if (!result.ok) throw Error(result.reason);
    for (const copy of [image,result.snapshot,structuredClone(next),admitWildernessCampaign(next)!,sample('replayed')]) {
      expect(installWildernessReplay(host,copy,image)).toBe(false);
    }
    expect(installObservatoryReturn(host,next,image)).toBe(false);
    expect(state.stages).toBe(0);
    const forged = structuredClone(next);
    Object.assign(segment(forged).proofs,{'spec007:O01':segment(image).proofs['spec007:O01']});
    expect(admitWildernessCampaign(forged)).toBeNull();
  });

  it.each(['missing','declined','anchor','changed','revoked'])('discards an unusable arrival on %s', fault => {
    const { image,state,apply,host } = visit();
    state.fault = fault;
    expect(apply()).toBe(false);
    expect(state.image).toEqual(image);
    expect(state.installs).toBe(0);
    expect(state.discards).toBe(fault === 'missing' ? 0 : 1);
    expect(host.access.travel.pending).toBe(false);
  });

  it('blocks a scenic source, unsafe activity and lost city access, but permits an owned safe city', () => {
    const { image,apply,grants,state,host } = visit({...sample('maximum'),episodeId:'spec002'});
    expect(apply()).toBe(false);
    grants.episode2 = true;
    grants.episode3 = false;
    expect(apply()).toBe(false);
    grants.episode3 = true;
    state.activity = 'active-encounter';
    expect(apply()).toBe(false);
    state.activity = worldLocation(image)!.safeState;
    expect(state.stages).toBe(0);
    expect(apply()).toBe(true);
    expect(host.access.play?.roomId).toBe('spec007:W01');
    expect(state.image.episodes.spec002).toEqual(image.episodes.spec002);
  });
});

function bound(image = sample('maximum'), mode = 'inline') {
  const test = visit(image);
  const { host,next,operation } = test;
  const session = { generation:3,revision:mode === 'revision' ? 2 : 1,adventureId:String(image.adventureId),
    ...((mode === 'reference' || mode === 'wrong-base') && {
      base:mode === 'reference' ? createHash('sha256').update(JSON.stringify(image)).digest('hex') : '0'.repeat(64) }) };
  const request: SlotRequest = Object.freeze({ action:'replay',operationId:operation.operationId,
    generation:session.generation,revision:session.revision,current:admitWildernessCampaign(image)!,candidate:next });
  const calls: AccordRequest[] = [];
  type Reply = Awaited<ReturnType<AccordAccount['submit']>> & { next: WildernessSnapshot | null };
  const replies: Reply[] = [];
  const fixture = async (command: AccordRequest): Promise<Reply> => JSON.parse(execFileSync(
    process.env['NQ_PHP_BIN'] ?? 'php', ['-d','auto_prepend_file=','-d','auto_append_file=','tests/state/wilderness/replay.php'],
    {input:JSON.stringify([image,mode])+'\n'+JSON.stringify(command)+'\n',encoding:'utf8',timeout:15000,
      maxBuffer:2_000_000,env:{LANG:'C',LC_ALL:'C'}}));
  const account = { current:() => session,
    async submit(command: AccordRequest) {
      calls.push(command);
      const reply = await account.send(command);
      replies.push(reply);
      return reply;
    }, send:fixture };
  const submit = createAccountReplay(host,account);
  const controller = new AbortController();
  const send = () => submit(request,controller.signal);
  return {...test,calls,replies,session,request,account,controller,submit,send};
}

describe('T159 · bound replay and protected restore', () => {
  it.each(['maximum','hearing','returned','postern','archive','compact'])('matches the T068 image for %s', async name => {
    const image = ['postern','archive','compact'].includes(name) ? laterCity(name) : sample(name);
    const {next,send,state,plan,calls,replies} = bound(image);
    const result = await send();
    expect(replies[0]?.status).toBe(200);
    expect(replies[0]?.next).toEqual(next);
    expect(JSON.parse(calls[0]!.body)).toMatchObject({action:'replay',confirmed:true,nextRunId:run(next).runId,
      nextSegmentId:segment(next).segmentId,review:{origin:plan.origin,roomId:'spec007:W01',dispatch:plan.dispatch,
        choices:segment(image).choices,warningVersion:1,retired:plan.retired,retained:{}}});
    expect(state.image).toBe(image);
    if (typeof result === 'string') throw Error(result);
    expect(result.apply()).toBe(true);
    expect(result.apply()).toBe(false);
    expect(await send()).toBe('conflict');
    expect(state.image).toBe(next);
    expect(state.installs).toBe(1);
    expect(calls).toHaveLength(1);
  },20000);

  it('uses the exact saved reference for a multipart journal and never truncates an oversized inline image', async () => {
    const image = sample('maximum');
    Object.assign(segment(image).journal,{hypotheses:Array.from({length:100},()=>({
      id:crypto.randomUUID(),roomId:'spec007:W09',attempt:2,configurationRevision:3,assessment:null,text:'\x1f'.repeat(512) }))});
    expect(JSON.stringify(image).length).toBeGreaterThan(262144);
    const inline = bound(image);
    expect(await inline.send()).toBe('failed');
    expect(inline.calls).toEqual([]);
    expect(inline.state.image).toBe(image);
    const reference = bound(image,'reference');
    const result = await reference.send();
    expect(reference.replies[0]?.status).toBe(200);
    const body = JSON.parse(reference.calls[0]!.body);
    expect(body.base).toBe(reference.session.base);
    expect(body.proof).toBeUndefined();
    if (typeof result === 'string') throw Error(result);
    expect(result.apply()).toBe(true);
    expect(reference.state.image).toEqual(reference.replies[0]!.next);
  },20000);

  it.each([['denied',403,'failed'],['other',412,'conflict'],['revision',412,'conflict'],
    ['wrong-base',409,'conflict'],['revoked',200,'unconfirmed']] as const)(
    'leaves the session untouched on %s', async (mode,status,expected) => {
      const { image,replies,send,state } = bound(sample('maximum'),mode);
      expect(await send()).toBe(expected);
      expect(replies[0]?.status).toBe(status);
      expect(state.image).toBe(image);
      expect(state.installs).toBe(0);
      expect(state.discards).toBe(1);
    },20000);

  it('refuses an incompatible register operation before any submission', async () => {
    const {host,account,controller,request,submit,calls,state,session} = bound();
    const {signal} = controller;
    expect(await createAccountReturn(host,account)(request,signal)).toBe('conflict');
    for (const edit of [{action:'return' as const},{action:'save' as const},{operationId:crypto.randomUUID()},
      {candidate:structuredClone(request.candidate)}, {revision:0},{generation:2}]) {
      expect(await submit({...request,...edit},signal)).toBe('conflict');
    }
    state.fault = 'missing';
    expect(await submit(request,signal)).toBe('failed');
    session.adventureId = crypto.randomUUID();
    expect(await submit(request,signal)).toBe('conflict');
    expect(calls).toHaveLength(0);
    expect(state.installs).toBe(0);
  });

  it('rejects wrong receipt bytes, a different pending request and an earlier authoritative run', async () => {
    const {account,request,controller,send,submit,state,image,calls} = bound();
    const reply = account.send;
    let actual: Awaited<ReturnType<typeof reply>> | undefined;
    account.send = async command => {
      actual = await reply(command);
      throw Error('Lost response');
    };
    const waiting = send();
    expect(await send()).toBe('conflict');
    expect(await waiting).toBe('unconfirmed');
    expect(await submit({...request},controller.signal)).toBe('conflict');
    if (!actual?.decisions) throw Error('Missing protected restore');
    const response = actual;
    for (const change of [{nextRunId:run(image).runId},{nextSegmentId:segment(image).segmentId},{action:'return'},
      {dispatch:'historical'},{origin:{kind:'direct'}},{retained:segment(image).proofs},{retired:[]},{warningVersion:2}]) {
      account.send = async () => ({...response,body:{...response.body as object,...change}});
      expect(await send()).toBe('unconfirmed');
    }
    const decisions = response.decisions!;
    account.send = async () => ({...response,decisions:{...decisions,active:{...decisions.active,runId:run(image).runId}}});
    expect(await send()).toBe('conflict');
    expect(calls.every(c=>c===calls[0])).toBe(true);
    expect(state.discards).toBe(calls.length);
    expect(state.image).toBe(image);
  },20000);

  it.each(['generation','revision','rights','abort','position','receipt'])('rechecks %s before installing a staged account arrival',
    async reason => {
      const {image,state,controller,session,grants,send,replies} = bound();
      const result = await send();
      if (typeof result === 'string') throw Error(result);
      if (reason === 'generation') session.generation++;
      if (reason === 'revision') session.revision++;
      if (reason === 'rights') grants.episode3 = false;
      if (reason === 'abort') controller.abort();
      if (reason === 'position') state.image = structuredClone(image);
      if (reason === 'receipt') Object.assign(replies[0]!.decisions!.active,{runId:run(image).runId});
      expect(result.apply()).toBe(false);
      result.discard?.();
      expect(state.installs).toBe(0);
      expect(state.discards).toBe(1);
      expect(state.image).toEqual(image);
    },20000);
});

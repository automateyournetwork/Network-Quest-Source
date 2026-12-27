// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { observatoryVisit } from '../../../src/app/wilderness/observatory-visit.ts';
import type { ActivityState } from '../../../src/state/types.ts';
import { createWildernessAccess } from '../../../src/state/wilderness/access.ts';
import type { AccordAccount, AccordRequest } from '../../../src/state/wilderness/binding.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { createAccountReturn, installObservatoryReturn, type RestartHost } from '../../../src/state/wilderness/observatory.ts';
import { admitWildernessCampaign } from '../../../src/state/wilderness/postern.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import type { SlotRequest } from '../../../src/ui/wilderness/slot.ts';
import { toCanopy } from '../../app/wilderness/observatory-campaign.ts';
import { city, game, segment } from '../../app/wilderness/road-campaign.ts';

const sample = (name: string): WildernessSnapshot => JSON.parse(readFileSync(
  'specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const run = (s: WildernessSnapshot) => s.episodes.spec007.activeRun!;
const accord = 'spec007:EW-B1', verdict = 'spec007:EW-B2';
const earned = (image: WildernessSnapshot) => Object.fromEntries(Object.entries(segment(image).proofs)
  .filter(([id]) => /^spec007:(O0[1-8]|X[1238])$/.test(id)));
const confirm = () => ({kind:'confirm',operationId:crypto.randomUUID(),segmentId:crypto.randomUUID()} as const);
function preview(image: WildernessSnapshot) {
  const action = previewWildernessReplay(image,worldLocation(image)!.safeState,'return');
  if (!action.ok) throw Error(action.reason);
  return action;
}
function candidate(image: WildernessSnapshot) {
  const result = preview(image).decide(image,worldLocation(image)!.safeState,confirm());
  if (!result.ok) throw Error(result.reason);
  return result.snapshot;
}

function visit(image = sample('maximum')) {
  const state = { image, activity:worldLocation(image)!.safeState as ActivityState['kind'], allowed:true,
    installs:0, stages:0, discards:0, fault:'' };
  const current = () => ({ snapshot:state.image,activity:state.activity });
  const rights = () => ({episode3:state.allowed});
  const access = createWildernessAccess(current,rights);
  const host: RestartHost = { current, rights, access,
    stage(next, destination) {
      state.stages++;
      expect(access.travel.pending).toBe(true);
      expect(access.canRequestSave).toBe(false);
      if (state.fault === 'throw') throw Error('No scene');
      if (state.fault === 'missing') return null;
      if (state.fault === 'revoked') state.allowed = false;
      if (state.fault === 'changed') state.image = structuredClone(state.image);
      if (state.fault === 'encounter') state.activity = 'active-encounter';
      return { destination:state.fault === 'anchor' ? {...destination,safePositionId:'spec007:W08.entry'} : destination,
        discard() { state.discards++; },
        install() {
          if (state.fault === 'refused') return false;
          state.image = next;
          state.activity = destination.activity;
          state.installs++;
          return true;
        } };
    },
  };
  const next = candidate(image);
  return { host, state, image, next, apply:() => installObservatoryReturn(host,next,image) };
}

function prove(host: ReturnType<typeof game>) {
  const v = observatoryVisit(host)!;
  const before = {costs:{B:8,C:5,D:9,E:7},pathsToD:['ACBD']};
  const after = {costs:{B:10,C:5,D:11,E:7},pathsToD:['ABD','ACED']};
  for (const step of ['inspect',{type:'repair-and-predict',edit:{'C.area':0},before,after},
    'trace','cut','rebuild','file'] as const) v.advance(step,v.state);
  expect(v.canOfferAccord()).toBe(true);
  return v;
}

describe('T158 · deliberate W09 return', () => {
  it('requires an actual, still current confirmation, never an imported arrival or a route to a room', () => {
    const { host, image, apply, next, state } = visit();
    const review = preview(image);
    expect(review.decide(image,state.activity,{kind:'cancel'})).toMatchObject({reason:'cancelled'});
    expect(review.decide(image,state.activity,confirm())).toMatchObject({reason:'cancelled'});
    for (const other of [image, structuredClone(next), admitWildernessCampaign(next)!, sample('returned')]) {
      expect(installObservatoryReturn(host,other,image)).toBe(false);
      expect(host.access.travel.begin({kind:'restart',candidate:other})).toMatchObject({ok:false});
    }
    const whole = previewWildernessReplay(image,state.activity,'replay');
    if (!whole.ok) throw Error(whole.reason);
    const rerun = whole.decide(image,state.activity,{ ...confirm(),runId:crypto.randomUUID() });
    if (!rerun.ok) throw Error(rerun.reason);
    expect(installObservatoryReturn(host,rerun.snapshot,image)).toBe(false);
    state.image = structuredClone(image);
    expect(installObservatoryReturn(host,next,state.image)).toBe(false);
    expect(apply()).toBe(false);
    expect(state.stages).toBe(0);
    state.image = image;
    Object.assign(segment(image).journal,{ personalNotes:'Changed after confirmation' });
    expect(apply()).toBe(false);
    expect(state.stages).toBe(0);
  });

  it.each(['room-transition','active-encounter','pending-effect','active-optional','cutscene','dialogue-transaction',
    'terminal-failure','shutdown'] as const)('blocks %s', activity => {
    const { state, apply } = visit();
    state.activity = activity;
    expect(apply()).toBe(false);
    expect(state.stages).toBe(0);
  });

  it('refuses overlapping travel, scenic visits, stale access and a revoked earlier realm while standing there', () => {
    const { host, image, apply, state } = visit();
    const trip = host.access.travel.begin({kind:'walk',roomId:'spec007:W23'});
    if (!trip.ok) throw Error(trip.reason);
    expect(apply()).toBe(false);
    expect(trip.finish('cancelled')).toMatchObject({ok:false});
    state.allowed = false;
    expect(apply()).toBe(false);
    expect(host.access.visit('spec007:W24')).toBe(true);
    state.allowed = true;
    expect(apply()).toBe(false);
    expect(state.stages).toBe(0);
    const earlier = visit({ ...image,episodeId:'spec002' });
    expect(earlier.apply()).toBe(false);
    expect(earlier.state.stages).toBe(0);
    host.access.leave();
    expect(apply()).toBe(true);
    expect(state.installs).toBe(1);
  });

  it.each(['throw','missing','anchor','revoked','changed','encounter','refused'])('keeps the source on %s', fault => {
    const { state, image, host, apply } = visit();
    const bytes = JSON.stringify(image);
    state.fault = fault;
    expect(apply()).toBe(false);
    expect(host.access.travel.pending).toBe(false);
    expect(JSON.stringify(state.image)).toBe(bytes);
    expect(state.stages).toBe(1);
    expect(state.discards).toBe(['throw','missing'].includes(fault) ? 0 : 1);
    expect(state.installs).toBe(0);
  });

  it('keeps every earned early proof through two returns, plus earlier episodes, party, discoveries and labeled history', () => {
    const { host, state, apply, image, next } = visit();
    const review = preview(image);
    expect(review.retained).toHaveLength(12);
    expect(review.retired).toHaveLength(20);
    expect(review.retired).toEqual(expect.arrayContaining(['O09','O24','X4','X5','X6','X7'].map(id=>'spec007:'+id)));
    expect(apply()).toBe(true);
    expect(apply()).toBe(false);
    expect(state.image).toBe(next);
    const again = candidate(next);
    expect(installObservatoryReturn(host,again,next)).toBe(true);
    expect(state.installs).toBe(2);
    for (const [before, after] of [[image,next],[next,again]] as const) {
      expect(admitWildernessCampaign(after)).toEqual(after);
      expect(after.episodes.spec001).toEqual(image.episodes.spec001);
      expect(after.episodes.spec002).toEqual(image.episodes.spec002);
      expect(after.episodes.spec007.collection).toEqual(image.episodes.spec007.collection);
      expect(after.outcomeHistory).toEqual(image.outcomeHistory);
      expect(after.player).toEqual(image.player);
      expect(after.notebook).toEqual(image.notebook);
      expect(run(after)).toEqual({...run(before), roomId:'spec007:W09',safeState:'stable-exploration',
        safePositionId:'spec007:W09.entry',archivedSegments:[...run(before).archivedSegments,segment(before)],
        activeSegment:segment(after)});
      expect(segment(after).journal).toEqual({...segment(sample('minimum')).journal,mapRoomIds:['spec007:W09']});
      expect(segment(after).proofs).toEqual(earned(image));
      expect(segment(after).choices).toEqual({[accord]:null,[verdict]:null});
    }
    expect(host.access.travel.begin({kind:'atlas',roomId:'spec007:W24'})).toMatchObject({ok:false,reason:'locked'});
    state.image = image;
    state.activity = run(image).safeState;
    expect(apply()).toBe(false); // Restoring an older image cannot reactivate a settled confirmation.
    expect(state.installs).toBe(2);
  });

  it('blocks a delayed signature from a retired W09 even at the same safe anchor', async () => {
    const field = game(sample('returned'));
    const before = prove(field);
    const old = before.accord.review('DUAL')!;
    expect(old).not.toBeNull();
    const {apply,state} = visit(field.current());
    expect(apply()).toBe(true);
    field.state.snapshot = state.image;
    expect(await before.accord.confirm(old)).toBe('blocked');
    expect(segment(field.current()).choices[accord]).toBeNull();
    expect(segment(field.current()).proofs['spec007:O09']).toBeUndefined();
    before.dispose();
  });

  it('starts with gaps, retires the first accord without a verdict, and needs fresh O09 on every origin', async () => {
    for (const initial of [undefined,city('span'),city('courier'),sample('archive'),sample('compact')]) {
      const field = toCanopy(initial);
      const v = prove(field);
      expect(previewWildernessReplay(field.current(),'stable-exploration','return')).toMatchObject({reason:'unsigned'});
      expect(await v.accord.confirm(v.accord.review('Link-State')!)).toBe('signed');
      const { image, next, apply } = visit(field.current());
      expect(preview(image).retired).toEqual(['spec007:O09']);
      expect(apply()).toBe(true);
      expect(run(next).origin).toEqual(run(image).origin);
      const earlier = initial ? segment(initial).proofs : {};
      expect(Object.keys(segment(next).proofs).sort()).toEqual([...Object.keys(earlier),'spec007:O04','spec007:O08','spec007:X1']);
      expect(segment(next).proofs).toEqual(earned(image));
      const fresh = game(next);
      const desk = observatoryVisit(fresh)!;
      expect(desk.accord.review('DUAL')).toBeNull();
      desk.dispose();
      const newVisit = prove(fresh);
      expect(await newVisit.accord.confirm(newVisit.accord.review('DUAL')!)).toBe('signed');
      const record = segment(fresh.current()).choices[accord]!;
      expect(record.option).toBe('DUAL');
      expect(record.proofId).not.toBe(segment(image).proofs['spec007:O09']);
      expect(record.proofId).toBe(segment(fresh.current()).proofs['spec007:O09']);
      const forged = structuredClone(fresh.current());
      Object.assign(segment(forged).choices[accord]!,{proofId:segment(image).proofs['spec007:O09']});
      expect(admitWildernessCampaign(forged)).toBeNull();
      newVisit.dispose();
      v.dispose();
    }
  });
});

function accountVisit(mode = 'inline') {
  const v = visit();
  const { host, next, image } = v;
  const session = { generation:8, revision:mode === 'revision' ? 2 : 1, adventureId:String(image.adventureId),
    ...(mode === 'reference' && {base:createHash('sha256').update(JSON.stringify(image)).digest('hex')}) };
  const request: SlotRequest = Object.freeze({ action:'return',operationId:segment(next).return!.operationId,
    generation:session.generation,revision:session.revision,current:admitWildernessCampaign(image)!,candidate:next });
  const calls: AccordRequest[] = [];
  const account = {
    current:() => session,
    async submit(command: AccordRequest) {
      calls.push(command);
      return account.send(command);
    },
    send:(async command => JSON.parse(execFileSync(process.env['NQ_PHP_BIN'] ?? 'php',
      ['-d','auto_prepend_file=', '-d','auto_append_file=', 'tests/state/wilderness/observatory.php'],
      {input:JSON.stringify([image,command,mode]), encoding:'utf8', env:{ LANG:'C',LC_ALL:'C' },timeout:15000 }))) as AccordAccount['submit'],
  };
  const submit = createAccountReturn(host,account);
  const signal = new AbortController();
  const send = () => submit(request,signal.signal);
  return {...v,send,submit,request,signal,account,calls,session};
}

describe('T158 · authoritative replay, never a slot replacement', () => {
  it.each(['inline','reference','denied','revision','retired','revoked'])('checks %s via T068', async mode => {
    const {send,account,calls,image,state,next} = accountVisit(mode);
    const actual = account.send;
    let response: Awaited<ReturnType<typeof actual>> | undefined;
    account.send = async command => {
      if (!response) { response = await actual(command); throw Error('Reply lost'); }
      return response;
    };
    expect(await send()).toBe('unconfirmed');
    expect(state.image).toBe(image);
    const result = await send();
    expect(calls).toHaveLength(2);
    expect(calls[0]).toBe(calls[1]);
    expect(calls[0]!.generation).toBe(8);
    expect(JSON.parse(calls[0]!.body)).toMatchObject({confirmed:true,action:'return',
      nextRunId:null,nextSegmentId:segment(next).segmentId,
      review:{warningVersion:1,retained:earned(image),choices:segment(image).choices,
        retired:preview(image).retired,origin:run(image).origin}});
    if (mode === 'inline' || mode === 'reference') {
      if (typeof result === 'string') throw Error(result + ' ' + response?.status);
      expect(state.image).toBe(image);
      expect(result.apply()).toBe(true);
      expect(result.apply()).toBe(false);
      expect(state.image).toBe(next);
      expect(state.installs).toBe(1);
      expect(await send()).toBe('conflict');
    } else {
      expect(result).toBe(mode === 'denied' ? 'failed' : mode === 'revoked' ? 'unconfirmed' : 'conflict');
      expect(state.image).toBe(image);
      expect(state.installs).toBe(0);
    }
  }, 20000);

  it.each(['actor','revision','adventure','access','aborted','candidate','operation','load'])('fences %s before sending', async cause => {
    const {session,state,calls,signal,request,submit} = accountVisit();
    if (cause === 'actor') session.generation++;
    if (cause === 'revision') session.revision++;
    if (cause === 'adventure') session.adventureId = crypto.randomUUID();
    if (cause === 'access') state.allowed = false;
    if (cause === 'aborted') signal.abort();
    if (cause === 'load') state.fault = 'missing';
    const actual = cause === 'candidate' ? {...request,candidate:structuredClone(request.candidate)}
      : cause === 'operation' ? {...request,operationId:crypto.randomUUID()} : request;
    expect(await submit(actual,signal.signal)).toBe(cause === 'load' ? 'failed' : 'conflict');
    expect(calls).toHaveLength(0);
    expect(state.installs).toBe(0);
  });

  it('rejects mismatched receipts or altered authority while retrying only the same immutable operation', async () => {
    const {account,calls,image,request,send,signal,state,submit} = accountVisit();
    let result: Awaited<ReturnType<typeof account.send>> | undefined;
    const actual = account.send;
    account.send = async command => {
      result = await actual(command);
      return {...result,body:null};
    };
    const pending = send();
    expect(await send()).toBe('conflict');
    expect(await pending).toBe('unconfirmed');
    expect(await submit({...request},signal.signal)).toBe('conflict');
    expect(calls).toHaveLength(1);
    if (!result?.decisions || result.status !== 200) throw Error('No T068 return');
    const response = result;
    for (const change of [{operationId:crypto.randomUUID()},{nextSegmentId:segment(image).segmentId},
      {revision:2},{action:'replay'},{warningVersion:2},{retired:[]},{retained:{}},{origin:{kind:'direct'}}]) {
      account.send = async () => ({...response,body:{...response.body as object,...change}});
      expect(await send()).toBe('unconfirmed');
    }
    const decisions = response.decisions!;
    account.send = async () => ({...response,decisions:{...decisions,
      staleObservations:{[segment(image).proofs['spec007:O01']!]: 'retry'}}});
    expect(await send()).toBe('conflict');
    expect(calls.every(command=>command === calls[0])).toBe(true);
    expect(state.image).toBe(image);
    expect(state.discards).toBe(calls.length);
    expect(state.installs).toBe(0);
  },20000);

  it.each(['actor','revision','snapshot','access','authority','abort'])('checks %s again immediately before installation', async cause => {
    const {account,image,send,session,signal,state} = accountVisit();
    const actual = account.send;
    let result: Awaited<ReturnType<typeof actual>> | undefined;
    account.send = async command => result = await actual(command);
    const arrival = await send();
    if (typeof arrival === 'string' || !result?.decisions) throw Error('No acknowledged T068 return');
    if (cause === 'actor') session.generation++;
    if (cause === 'revision') session.revision++;
    if (cause === 'snapshot') state.image = structuredClone(image);
    if (cause === 'access') state.allowed = false;
    if (cause === 'authority') Object.assign(result.decisions.active,{ segmentId:crypto.randomUUID() });
    if (cause === 'abort') signal.abort();
    expect(arrival.apply()).toBe(false);
    expect(state.image).toEqual(image);
    expect(state.discards).toBe(1);
    expect(state.installs).toBe(0);
  },20000);
});

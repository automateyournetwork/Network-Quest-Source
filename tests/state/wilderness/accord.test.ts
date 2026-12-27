// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { observatoryVisit } from '../../../src/app/wilderness/observatory-visit.ts';
import { createAccord, type AccordAccount, type AccordRequest } from '../../../src/state/wilderness/accord.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { toCanopy } from '../../app/wilderness/observatory-campaign.ts';
import { city, game, segment } from '../../app/wilderness/road-campaign.ts';

const point = 'spec007:EW-B1';
const sample = (name: string): WildernessSnapshot => JSON.parse(readFileSync(
  'specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
function earn(host = toCanopy()) {
  const visit = observatoryVisit(host)!;
  const before = { costs:{ B:8,C:5,D:9,E:7 }, pathsToD:['ACBD'] };
  const after = { costs:{ B:10,C:5,D:11,E:7 }, pathsToD:['ABD','ACED'] };
  for (const action of ['inspect',{ type:'repair-and-predict', edit:{ 'C.area':0 }, before,after },
    'trace','cut','rebuild','file'] as const) visit.advance(action, visit.state);
  expect(visit.canOfferAccord()).toBe(true);
  return host;
}

function receipt({ body, operationId }: AccordRequest) {
  const { revision,proof,action } = JSON.parse(body);
  const { runId, activeSegment } = proof.episodes.spec007.activeRun;
  return { revision,operationId,action,adventureId:proof.adventureId,runId,segmentId:activeSegment.segmentId,
    signature:activeSegment.choices[point] };
}

function latest(request: AccordRequest) {
  const { revision,adventureId,runId,segmentId,signature } = receipt(request);
  return { revision,adventureId,staleObservations:{},active:{ runId,segmentId,
    choices:{ [point]:signature,'spec007:EW-B2':null } } };
}

let prepared: WildernessSnapshot;
function backed() {
  prepared ??= earn().current();
  const host = game(structuredClone(prepared));
  const initial = host.current();
  const session = { generation:7, revision:1, adventureId:initial.adventureId };
  const calls: AccordRequest[] = [];
  const visit = observatoryVisit(host)!;
  const io = {
    current: () => session,
    async submit(request: AccordRequest) {
      calls.push(request);
      return io.send(request);
    },
    send: (async request => ({ status:200, body:receipt(request), decisions:latest(request) })) as AccordAccount['submit'],
  };
  const desk = createAccord(host, visit.canOfferAccord, io);
  return { desk,host,visit,io,calls,session,initial };
}

describe('T117 · EW-B1 at W09', () => {
  it('needs earned current O09, the actual binding and a live visit', () => {
    const host = toCanopy();
    expect(createAccord(host, () => true).review('DUAL')).toBeNull();
    earn(host);
    const play = host.access.play!;
    expect(createAccord({ ...host,access:{ play:{ ...play,bindingId:null } } }, () => true).review('DUAL')).toBeNull();
    const v = observatoryVisit(host)!;
    const desk = createAccord(host, v.canOfferAccord);
    expect(desk.review('unknown' as 'DUAL')).toBeNull();
    v.dispose();
    expect(desk.review('Link-State')).toBeNull();
    const returned = game(sample('returned'));
    expect(createAccord(returned, () => true).review('DUAL')).toBeNull();
  });

  it.each(['Link-State','DUAL'] as const)('cancels without change and signs %s once on each origin', async option => {
    for (const host of [toCanopy(),toCanopy(city('span')),toCanopy(city('courier')),toCanopy(sample('archive')),game(sample('returned'))]) {
      const prior = earn(host).current(), before = JSON.stringify(prior), installs = host.state.installs;
      const visit = observatoryVisit(host)!;
      const desk = createAccord(host, visit.canOfferAccord);
      const warning = desk.review(option)!;
      expect(warning).toMatchObject({ option,account:false });
      expect(desk.review(option)).toBeNull();
      desk.cancel(warning);
      const current = desk.review(option)!;
      expect(await desk.confirm(warning)).toBe('blocked');
      expect(await desk.confirm({ ...current })).toBe('blocked');
      expect(host.current()).toBe(prior);
      expect(await desk.confirm(current)).toBe('signed');
      expect(await desk.confirm(current)).toBe('blocked');
      expect(desk.review(option)).toBeNull();
      expect(desk.review(option === 'DUAL' ? 'Link-State' : 'DUAL')).toBeNull();
      expect(host.state.installs).toBe(installs + 1);
      const next = host.current(), signed = segment(next).choices[point];
      expect(signed).toEqual({ option,operationId:expect.stringMatching(/^[a-f0-9-]{36}$/),warningVersion:1,
        proofId:segment(prior).proofs['spec007:O09'] });
      const expected = structuredClone(prior);
      Object.assign(segment(expected).choices, { [point]:signed });
      expect(next).toEqual(expected);
      expect(JSON.stringify(prior)).toBe(before);
      expect(observatoryVisit(host)?.state.accord).toBe(option);
      expect(createAccord(host, () => true).review(option)).toBeNull();
    }
  });

  it.each(['lost','changed','revision','departed','session','pending','disposed','closed'])('fences %s before submitting', async cause => {
    const { desk,host,calls,session,visit } = backed();
    const warning = desk.review('DUAL')!;
    if (cause === 'lost') host.state.allowed = false;
    if (cause === 'changed') host.state.snapshot = structuredClone(host.current());
    if (cause === 'revision') session.revision++;
    if (cause === 'departed') host.move('W08');
    if (cause === 'session') session.generation++;
    if (cause === 'pending') host.access.travel.begin({ kind:'walk',roomId:'spec007:W08' });
    if (cause === 'disposed') visit.dispose();
    if (cause === 'closed') desk.dispose();
    expect(await desk.confirm(warning)).toBe('blocked');
    expect(calls).toEqual([]);
    expect(segment(host.current()).choices[point]).toBeNull();
  });

  it('never falls back to guest signing when the account cannot attest its base', () => {
    const { host,session,io,visit } = backed();
    for (const read of [null,{ ...session,adventureId:crypto.randomUUID() },{ ...session,revision:0 },
      { ...session,base:'broken' },{ ...session,generation:-1 }]) {
      expect(createAccord(host,visit.canOfferAccord,{ ...io,current:() => read }).review('DUAL')).toBeNull();
    }
  });

  it('retains the original operation and exact bytes across lost or mismatched acknowledgements', async () => {
    const { host,desk,io,calls,initial } = backed();
    const warning = desk.review('DUAL')!;
    io.send = async () => { throw Error('response lost'); };
    const pending = desk.confirm(warning);
    expect(calls).toHaveLength(1);
    expect(await desk.confirm(warning)).toBe('blocked');
    expect(await pending).toBe('unconfirmed');
    expect(desk.review('Link-State')).toBeNull();
    const request = calls[0]!;
    expect(Object.keys(JSON.parse(request.body)).sort()).toEqual(['action','confirmed','proof','revision']);
    expect(request.generation).toBe(7);
    const good = receipt(request);
    for (const change of [{ action:'spec007:EW-B2' },{ adventureId:'another' },{ runId:'retired' },{ segmentId:'retired' },
      { revision:2 },{ operationId:crypto.randomUUID() },{ signature:{ ...good.signature,proofId:'old' } },
      { signature:{ ...good.signature,option:'Link-State' } },{ signature:{ ...good.signature,warningVersion:2 } }]) {
      io.send = async () => ({ status:200,body:{ ...good,...change },decisions:latest(request) });
      expect(await desk.retry()).toBe('unconfirmed');
      expect(host.current()).toBe(initial);
    }
    io.send = async () => ({ status:200,body:good });
    expect(await desk.retry()).toBe('unconfirmed');
    io.send = async () => ({ status:200,body:good,decisions:latest(request) });
    expect(await desk.retry()).toBe('signed');
    expect(await desk.retry()).toBe('blocked');
    expect(calls.every(req => req === request)).toBe(true);
    expect(segment(host.current()).choices[point]).toEqual(good.signature);
  });

  it.each(['revision','actor','revoked','replaced','refused','disposed'])('rejects a late receipt after %s', async cause => {
    const { host,desk,session } = backed();
    const result = desk.confirm(desk.review('Link-State')!);
    if (cause === 'revision') session.revision++;
    if (cause === 'actor') session.generation++;
    if (cause === 'revoked') host.state.allowed = false;
    if (cause === 'replaced') host.state.snapshot = structuredClone(host.current());
    if (cause === 'refused') host.state.refuse = true;
    if (cause === 'disposed') desk.dispose();
    expect(await result).toBe('superseded');
    expect(segment(host.current()).choices[point]).toBeNull();
  });

  it('keeps one unresolved choice and fences altered preparation before retry', async () => {
    const { host,desk,io,calls } = backed();
    io.send = async () => ({ status:503,body:null });
    expect(await desk.confirm(desk.review('DUAL')!)).toBe('unconfirmed');
    Object.assign(segment(host.current()).journal, { personalNotes:'New draft' });
    expect(await desk.retry()).toBe('superseded');
    expect(calls).toHaveLength(1);
    expect(segment(host.current()).choices[point]).toBeNull();
  });

  it('does not treat a competing signature as a retryable transport failure', async () => {
    const { desk,io,calls } = backed();
    io.send = async () => ({ status:409,body:{ code:'wilderness-conflict' } });
    expect(await desk.confirm(desk.review('DUAL')!)).toBe('conflict');
    expect(await desk.retry()).toBe('blocked');
    expect(calls).toHaveLength(1);
  });

  it.each([['inline','signed'],['unsaved','signed'],['reference','signed'],['denied','rejected'],['conflict','conflict'],
    ['retired','superseded'],['revoked','unconfirmed']])('T068 handles %s and preserves slot bytes', async (mode,status) => {
    const { host,desk,io,session,initial } = backed();
    if (mode === 'conflict') session.revision = 2;
    if (mode === 'reference') {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(initial)));
      Object.assign(session,{ base:Buffer.from(digest).toString('hex') });
    }
    io.send = async request => JSON.parse(execFileSync(process.env['NQ_PHP_BIN'] ?? 'php',
      ['-d','auto_prepend_file=', '-d','auto_append_file=', 'tests/state/wilderness/accord.php'],
      { input:JSON.stringify([initial,request,mode]), encoding:'utf8', env:{ LANG:'C',LC_ALL:'C' },timeout:15000 }));
    const result = await desk.confirm(desk.review(mode === 'inline' ? 'Link-State' : 'DUAL')!);
    expect(result).toBe(status);
    expect(!!segment(host.current()).choices[point]).toBe(result === 'signed');
  }, 20_000);
});

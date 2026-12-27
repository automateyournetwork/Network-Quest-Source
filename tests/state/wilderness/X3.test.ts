// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gatehouseVisit } from '../../../src/app/wilderness/gatehouse-visit.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { createWildernessAccess } from '../../../src/state/wilderness/access.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { moveWilderness, worldLocation } from '../../../src/state/wilderness/run.ts';
import { beginX3, type IslandAction, type IslandObserver, type IslandVisit } from '../../../src/state/wilderness/tickets/X3.ts';

const room = 'spec007:W03', dyes = 'spec002:C05', id = 'spec007:X3';
const segment = (s: WildernessSnapshot) => s.episodes.spec007.activeRun!.activeSegment;
const json = (path:string) => JSON.parse(readFileSync(path,'utf8'));
const deck = json('tests/fixtures/spec007/T026/cases.json').cases;
const trial = (name:string) => deck.find((c:{ id:string }) => c.id === 'T026.X3.' + name);
const gate = json('tests/fixtures/spec007/T010/cases.json').cases.find((c:{ id:string }) => c.id === 'NW03.gate.loan');
function arrive(name = 'postern') {
  const image: WildernessSnapshot = json('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json');
  const step = moveWilderness(image,worldLocation(image)!.safeState,name === 'returned' ? 'atlas' : 'walk',room);
  if (!step.ok) throw Error(step.reason);
  const state = { image:step.snapshot, city:name !== 'minimum', writes:0, conflict:false };
  const access = createWildernessAccess(() => ({ snapshot:state.image, activity:worldLocation(state.image)!.safeState }),
    () => ({ episode2:state.city }));
  return {
    access, state, current:() => state.image,
    replace(expected:WildernessSnapshot, next:WildernessSnapshot) {
      if (expected !== state.image || state.conflict) return false;
      state.image = next;
      state.writes++;
      return true;
    },
  };
}
type Repair = Extract<IslandAction,{ type:'test' }>['intervention'];
const play = (v:IslandVisit, action:IslandAction) => v.advance(action,v.state);
function run(v:IslandVisit, intervention:Repair, route:'loan'|'visit' = 'loan', skip?:IslandObserver) {
  expect(play(v,'inspect')?.phase).toBe('repair');
  expect(play(v,{ type:'test',intervention,route })?.phase).toBe('read');
  const observers: IslandObserver[] = ['host','island','mask'];
  if (intervention === 'subnet' || intervention === 'no-return') observers.push('router');
  for (const observer of observers) if (observer !== skip) expect(play(v,{ type:'read',observer })).toBeTruthy();
}
const direct = { type:'file', path:'direct' } as const;
const routed = { type:'file', path:'routed' } as const;
const fixes = ['move','subnet'] as const;

describe('X3 · The Village on the Wrong Island', () => {
  it.each(['move','loan','subnet','split','route-only','one-way','loan-negative'])('replays the T026 %s schedule', name => {
    const host = arrive(), before = host.current(), v = beginX3(host)!;
    const { initial, action, expected } = trial(name);
    const { room:sourceRoomId, mode:route } = initial.stations.island;
    run(v,action.intervention,route);
    expect(v.state.events).toEqual(expected.events.slice(0,-1));
    expect(v.state.station).toMatchObject({ route,sourceRoomId,layer:2,revision:expected.residual.revision });
    expect(host.current()).toBe(before);
    const result = play(v,['subnet','no-return'].includes(action.intervention) ? routed : direct)!;
    expect(result.events).toEqual(expected.events);
    expect(result.phase).toBe(expected.residual.complete ? 'proven' : 'failed');
    expect(host.state.writes).toBe(Number(expected.residual.complete));
    expect(host.current().episodes.spec001).toEqual(before.episodes.spec001);
    expect(host.current().episodes.spec002).toEqual(before.episodes.spec002);
    expect(host.current().outcomeHistory).toEqual(before.outcomeHistory);
    expect(host.current().player).toEqual(before.player);
    expect(host.current().notebook).toEqual(before.notebook);
    if (result.phase === 'failed') {
      expect(host.current()).toBe(before);
      expect(result.reason).toBe(expected.events.at(-1).reason);
      expect(play(v,'retry')?.stale[0]?.events).toEqual(expected.events);
      run(v,'subnet');
      expect(play(v,routed)?.proof?.attempt).toBe(2);
    } else {
      const { journal, proofs } = segment(host.current());
      expect(result.proof).toMatchObject({ subjectId:id, sourceRoomId, roomId:room, route, scope:'station',
        observer:'field-03', layer:3, stepId:'islands', configurationRevision:1, kind:'proof', basisIds:[], staleReason:null });
      expect(proofs).toEqual({ ...segment(before).proofs, [id]:result.proof!.id });
      expect(journal).toEqual({ ...segment(before).journal, evidence:[...segment(before).journal.evidence,result.proof] });
      expect(result.proof?.fields).toEqual(name === 'subnet' ? { vlan:31, arp:'resolved', ttl:63, peer:'10.31.0.32',
        gateways:['10.30.0.1','10.31.0.1'], replyTtl:63 } : { vlan:30, arp:'resolved', ttl:64 });
      expect(play(v,direct)).toBe(result);
      expect(host.state.writes).toBe(1);
    }
  });

  it.each(['mask','island','host','router'] as const)('cannot skip the %s witness', observer => {
    const host = arrive(), v = beginX3(host)!;
    const skip = trial('omit-' + observer).action.omitAllFrom;
    const action = observer === 'router' ? routed : direct;
    run(v,observer === 'router' ? 'subnet' : 'move','visit',skip);
    expect(play(v,action)?.phase).toBe('read');
    expect(v.state.events.some(e => e['observer'] === observer)).toBe(false);
    expect(host.state.writes).toBe(0);
    play(v,{ type:'read', observer });
    expect(play(v,action)?.phase).toBe('proven');
  });

  it('keeps a missing-reply claim separate from either valid path and refuses unsupported controls', () => {
    const h = arrive(), v = beginX3(h)!;
    run(v,'move');
    expect(play(v,{ type:'file',path:'forged' } as unknown as IslandAction)).toBeNull();
    expect(play(v,{ type:'file',path:'missing' })?.reason).toBe('wrong-path');
    expect(h.state.writes).toBe(0);
    play(v,'retry');
    run(v,'route');
    expect(play(v,{ type:'file',path:'missing' })?.reason).toBe('mask-keeps-arp-local');
    expect(h.state.writes).toBe(0);
  });
  it('makes inspection and exit safe and rejects an unsupported configuration', () => {
    const h = arrive(), v = beginX3(h)!, before = h.current();
    expect(play(v,direct)?.phase).toBe('ready');
    expect(play(v,'inspect')?.phase).toBe('repair');
    expect(play(v,{ type:'test', intervention:'ambiguous-access' as Repair, route:'loan' })).toBeNull();
    expect(play(v,{ type:'test', intervention:'move', route:'loan', sourceRoomId:dyes } as IslandAction)).toBeNull();
    expect(play(v,direct)?.phase).toBe('repair');
    v.dispose();
    expect(play(v,{ type:'test', intervention:'move', route:'loan' })).toBeNull();
    expect(h.current()).toBe(before);
  });

  it('retires an old issue, reversal, retry and mismatched claim without credit', () => {
    const h = arrive(), v = beginX3(h)!, other = beginX3(h)!;
    run(v,'move','visit');
    const first = v.state;
    expect(play(v,'change')?.revision).toBe(2);
    run(v,'move','visit');
    expect(v.state.revision).toBe(3);
    expect(v.advance(direct,first)).toBe(v.state);
    const second = v.state;
    expect(play(v,'retry')?.attempt).toBe(2);
    run(v,'move');
    run(other,'move');
    for (const bad of [second,other.state,structuredClone(v.state)]) expect(v.advance(direct,bad)).toBe(v.state);
    expect(v.state.phase).toBe('compare');
    expect(play(v,routed)?.reason).toBe('wrong-path');
    expect(h.state.writes).toBe(0);
    expect(play(v,'retry')?.stale.map(r => r.reason)).toEqual(['configuration','retry','wrong-path']);
    run(v,'subnet');
    expect(play(v,routed)?.proof?.attempt).toBe(3);
    expect(play(other,direct)).toBeNull();
    expect(h.state.writes).toBe(1);
  });

  it.each(['minimum','archive'])('offers the W03 loan without a usable C05 visit on %s', name => {
    const h = arrive(name), v = beginX3(h)!, before = segment(h.current()).proofs;
    expect(v.access()).toBe(name === 'minimum' ? 'earlier-access-unavailable' : 'IC-E3');
    play(v,'inspect');
    expect(play(v,{ type:'test', intervention:'move',route:'visit' })).toBeNull();
    expect(v.state.station).toBeNull();
    const loan = beginX3(h)!;
    run(loan,'subnet');
    expect(play(loan,routed)?.proof).toMatchObject({ route:'loan',sourceRoomId:room });
    expect(segment(h.current()).proofs).toEqual({ ...before,[id]:loan.state.proof!.id });
  });

  it.each(['access','image','conflict','travel','scenic','disposed'])('fences %s loss before claiming a visit', cause => {
    const h = arrive(), v = beginX3(h)!;
    run(v,'subnet','visit');
    if (cause === 'access') h.state.city = false;
    if (cause === 'image') h.state.image = structuredClone(h.current());
    if (cause === 'conflict') h.state.conflict = true;
    if (cause === 'travel') expect(h.access.travel.begin({ kind:'walk',roomId:'spec007:W01' }).ok).toBe(true);
    if (cause === 'scenic') expect(h.access.visit('spec007:W04')).toBe(true);
    if (cause === 'disposed') v.dispose();
    expect(play(v,routed)).toBeNull();
    expect(h.state.writes).toBe(0);
    if (cause === 'access') {
      h.state.city = true;
      expect(play(v,routed)).toBeNull();
      expect(play(v,'retry')?.attempt).toBe(2);
      run(v,'move');
      expect(play(v,direct)?.phase).toBe('proven');
    }
  });

  it('finds a retained proof in its original segment without issuing another trial', () => {
    const h = arrive('returned'), v = beginX3(h)!;
    expect(v.state.phase).toBe('proven');
    expect(v.state.proof?.id).toBe(segment(h.current()).proofs[id]);
    expect(v.state.events).toEqual([]);
    expect(v.state.station).toBeNull();
    play(v,'inspect');
    expect(h.state.writes).toBe(0);
  });

  it('admits both earned fixes at both sites alongside either order of X2/O03 in both readers', () => {
    const images: WildernessSnapshot[] = [];
    for (const fix of fixes) for (const route of ['visit','loan'] as const) for (const first of [true,false]) {
      const h = arrive(route === 'loan' ? 'minimum' : 'postern');
      const x2 = () => {
        const v = gatehouseVisit(h)!;
        for (const step of gate.action.steps) v.advance({ step,...gate.action.answer });
        expect(v.state.phase).toBe('proven');
      };
      if (first) x2();
      const v = beginX3(h)!;
      run(v,fix,route);
      const proof = play(v,fix === 'move' ? direct : routed)?.proof;
      expect(proof).toBeTruthy();
      if (!first) x2();
      const visit = beginX3(h)!;
      expect(visit.state.proof).toEqual(proof);
      expect(visit.state.station).toBeNull();
      expect(visit.state.events).toEqual([]);
      expect(h.state.writes).toBe(2);
      images.push(h.current());
    }
    const accepted = images.length;
    for (const patch of [{ sourceRoomId:room },{ route:'loan' },{ layer:2 },{ atMs:1013 },{ staleReason:'retry' },
      { fields:{ vlan:31, arp:'resolved', ttl:63 } },{ fields:{ vlan:30, arp:'resolved', ttl:63 } },
      { fields:{ vlan:31, arp:'resolved', ttl:63, peer:'10.31.0.32', gateways:['10.31.0.1','10.30.0.1'], replyTtl:63 } }]) {
      const image = structuredClone(images[4]!);
      Object.assign(segment(image).journal.evidence.find(e => e.subjectId === id)!,patch);
      images.push(image);
    }
    const reader = createWildernessImageReader(), data = images.map(image => Buffer.from(JSON.stringify(image)));
    const codes = data.map(raw => { const r = reader.readNative(raw); return r.status === 'invalid' ? r.code : r.status; });
    expect(codes.slice(0,accepted)).toEqual(Array(accepted).fill('ready'));
    expect(codes.slice(accepted)).not.toContain('ready');
    const php = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php',['-d','auto_prepend_file=','-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'],{ input:data.map(b => b.toString('base64')).join('\n')+'\n',
        encoding:'utf8',env:{ LANG:'C', LC_ALL:'C' },timeout:30000 });
    expect(php.trim().split('\n').map(line=>JSON.parse(line)[0])).toEqual(codes);
  },35000);
});

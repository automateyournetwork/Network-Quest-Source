// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { roadVisit, type RoadAction } from '../../../src/app/wilderness/road-visit.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { beginX8, type WanAction, type WanCircuit, type WanVisit } from '../../../src/state/wilderness/tickets/X8.ts';
import { game, segment } from '../../app/wilderness/road-campaign.ts';
import { wanCampaign } from '../../app/wilderness/wan-campaign.ts';

const id = 'spec007:X8', objective = 'spec007:O06', home = 'spec007:W06';
const json = (path:string) => JSON.parse(readFileSync(path,'utf8'));
const deck = json('tests/fixtures/spec007/T026/cases.json').cases;
const trial = (name:string) => deck.find((c:{ id:string }) => c.id === 'T026.X8.' + name);
const play = (v:WanVisit, a:WanAction) => v.advance(a,v.state);
const file = { type:'file', ip:'203.0.113.30', mtu:1492 } as const;
const phases = ['carrier','lcp','ipcp','compare'] as const;
function testWire(circuit:WanCircuit = 'intact', route:'loan'|'visit' = 'loan') {
  return { type:'test', circuit, route } as const;
}
function collect(v:WanVisit, circuit:WanCircuit = 'intact', route:'loan'|'visit' = 'loan') {
  expect(play(v,testWire(circuit,route))?.phase).toBe('carrier');
  for (const phase of phases) {
    expect(v.state.phase).toBe(phase);
    expect(play(v,phase)).toBeTruthy();
  }
  expect(v.state.phase).toBe('file');
}

describe('X8 · The Ancient WAN Crossing', () => {
  it.each([
    ['negotiated','intact'], ['loan','intact'], ['inclusive','inclusive'], ['open','open'], ['overlength','overlength'],
    ['no-carrier','no-carrier'], ['lcp-failed','lcp-failed'], ['ipcp-incomplete','ipcp-incomplete'],
    ['too-large','intact'], ['loan-negative','lcp-failed'],
  ] as const)('matches every ordered T026 %s observation and outcome', (name,circuit) => {
    const { initial,action,expected } = trial(name);
    const { room:sourceRoomId, mode:route } = initial.stations.wire;
    const h = wanCampaign(route === 'visit'), v = beginX8(h)!, before = h.current();
    const original = JSON.stringify(before);
    collect(v,circuit,route);
    expect(v.state.station).toMatchObject({ route,sourceRoomId,layer:1,stepId:'ppp',instrument:'wire',
      settings:{ lengthM:initial.settings.lengthM, openConductors:initial.settings.openConductors } });
    expect(v.state.events).toEqual(expected.events.slice(0,-1));
    expect(h.current()).toBe(before);
    const result = play(v,{ type:'file', ip:action.claimIp, mtu:action.claimPppoeMtu })!;
    expect(result.events).toEqual(expected.events);
    expect(result.phase).toBe(expected.residual.complete ? 'proven' : 'failed');
    expect(JSON.stringify(before)).toBe(original);
    expect(h.current().episodes.spec001).toEqual(before.episodes.spec001);
    expect(h.current().episodes.spec002).toEqual(before.episodes.spec002);
    expect(h.current().outcomeHistory).toEqual(before.outcomeHistory);
    expect(h.current().player).toEqual(before.player);
    expect(h.current().notebook).toEqual(before.notebook);
    expect(h.current().episodes.spec007.collection).toEqual(before.episodes.spec007.collection);
    if (!expected.residual.complete) {
      expect(h.current()).toBe(before);
      expect(result.reason).toBe(expected.events.at(-1).reason);
      expect(play(v,'retry')?.stale[0]?.events).toEqual(expected.events);
      collect(v);
      expect(play(v,file)?.proof?.attempt).toBe(2);
    } else {
      const { journal,proofs } = segment(h.current());
      expect(result.proof).toMatchObject({ subjectId:id,sourceRoomId,roomId:home,route,scope:'station',
        observer:'field-06',layer:3,stepId:'ppp',configurationRevision:0,kind:'proof',basisIds:[],staleReason:null });
      expect(result.proof!.fields).toEqual({ lcp:'opened', ipcp:expected.residual.clientIp, pppoeMtu:expected.residual.pppoeMtu });
      expect(proofs).toEqual({ ...segment(before).proofs, [id]:result.proof!.id });
      expect(journal).toEqual({ ...segment(before).journal, evidence:[...segment(before).journal.evidence,result.proof] });
      expect(play(v,file)).toBe(result);
    }
    expect(h.state.installs).toBe(2); // bridge and one X8
  });

  it.each(['wire','link','lcp','ncp','pppoe'])('requires the T026 %s observer and every preceding step', missing => {
    const h = wanCampaign(), v = beginX8(h)!, before = h.current();
    const skip = trial('omit-' + missing).action.omitAllFrom;
    for (const [index,observer] of ['wire','link','lcp','ncp','pppoe'].entries()) {
      if (observer !== skip) play(v,index ? phases[index - 1]! : testWire());
    }
    expect(v.state.events.some(e => e['observer'] === missing)).toBe(false);
    expect(play(v,file)?.proof).toBeNull();
    expect(h.current()).toBe(before);
  });

  it('blocks inverted NCP order, invalid controls and exit without a learner penalty', () => {
    const h = wanCampaign(), v = beginX8(h)!, before = h.current();
    const bad = trial('inverted-order').initial.settings.invalidInput;
    for (const invalid of [{ ...testWire(), ...bad },{ ...testWire(),circuit:'unreviewed' },{ ...testWire(),route:'scenic' }]) {
      expect(play(v,invalid as WanAction)).toBeNull();
    }
    play(v,testWire());
    play(v,'carrier');
    const state = v.state;
    expect(play(v,'ipcp')).toBe(state);
    expect(state.events.map(e => e.type)).toEqual(['wiremap.observed','carrier.observed']);
    expect(state.reason).toBeNull();
    v.dispose();
    expect(play(v,'lcp')).toBeNull();
    expect(h.current()).toBe(before);
  });

  it('keeps failed answers separate from unsupported data, config reversals, retries and foreign issues', () => {
    const h = wanCampaign(), v = beginX8(h)!, other = beginX8(h)!, before = h.current();
    collect(v);
    const first = v.state;
    expect(play(v,'change')?.revision).toBe(1);
    collect(v,'inclusive');
    expect(play(v,'change')?.revision).toBe(2);
    collect(v);
    expect(v.advance(file,first)).toBe(v.state);
    const previous = v.state;
    expect(play(v,'retry')?.attempt).toBe(2);
    collect(v);
    collect(other);
    for (const old of [previous,other.state,structuredClone(v.state)]) expect(v.advance(file,old)).toBe(v.state);
    for (const bad of [{ ...file, station:other.state.station }, { ...file,mtu:0 }, { ...file,ip:'x' }]) {
      expect(play(v,bad as WanAction)).toBeNull();
    }
    expect(play(v,{ ...file,ip:'203.0.113.29' })?.reason).toBe('wrong-client-ip');
    expect(play(v,'retry')?.stale.map(s => s.reason)).toEqual(['configuration','configuration','retry','wrong-client-ip']);
    collect(v);
    expect(play(v,{ ...file,mtu:1500 })?.phase).toBe('failed');
    expect(h.current()).toBe(before);
    play(v,'retry');
    collect(v);
    expect(play(v,file)?.proof).toMatchObject({ attempt:4,configurationRevision:2 });
    expect(play(other,file)).toBeNull();
  });

  it('offers the W06 loan without an earlier visit, and needs the playable host', () => {
    expect(beginX8(game())).toBeNull();
    const h = wanCampaign(), v = beginX8(h)!;
    expect(v.access()).toBe('earlier-access-unavailable');
    expect(play(v,testWire('intact','visit'))).toBeNull();
    expect(v.state.station).toBeNull();
    collect(v);
    expect(play(v,file)?.proof).toMatchObject({ route:'loan',sourceRoomId:home });
    h.rights.episode3 = false;
    expect(h.access.visit(home)).toBe(true);
    expect(beginX8(h)).toBeNull();
  });

  it.each(['episode1','episode2','episode3','conflict','pending','replaced','disposed'] as const)('fences %s loss', cause => {
    const h = wanCampaign(true), v = beginX8(h)!;
    collect(v,'intact','visit');
    if (cause === 'conflict') h.state.refuse = true;
    else if (cause === 'pending') expect(h.access.travel.begin({ kind:'walk',roomId:'spec007:W05' }).ok).toBe(true);
    else if (cause === 'replaced') h.state.snapshot = structuredClone(h.current());
    else if (cause === 'disposed') v.dispose();
    else h.rights[cause] = false;
    expect(play(v,file)).toBeNull();
    expect(h.state.installs).toBe(1);
    if (cause === 'episode1' || cause === 'episode2') {
      h.rights[cause] = true;
      expect(play(v,file)).toBeNull();
      expect(play(v,'retry')?.attempt).toBe(2);
      collect(v);
      expect(play(v,file)?.proof?.sourceRoomId).toBe(home);
    }
  });

  it('honours the retained ticket with no new observations after Return', () => {
    const h = game(json('specs/007-network-endless-wilderness/contracts/examples/campaign-returned.json'));
    h.move('W06','atlas');
    const v = beginX8(h)!;
    expect(v.state).toMatchObject({ phase:'proven',events:[],station:null,proof:{ id:segment(h.current()).proofs[id] } });
    play(v,testWire());
    expect(h.state.installs).toBe(0);
  });

  it('admits both orders of X8 and O06 on either route and rejects damaged summaries in both native readers', () => {
    const images:WildernessSnapshot[] = [];
    for (const route of ['loan','visit'] as const) for (const x8First of [true,false]) {
      const h = wanCampaign(route === 'visit');
      const old = beginX8(h)!, oldRoad = roadVisit(h)!;
      collect(old,'intact',route);
      const actions:RoadAction[] = [{ phase:'pin',pin:'host' }, { phase:'cut' }];
      if (oldRoad.spareRoad) actions.push({ phase:'detector',observation:'primary-echo' });
      actions.push({ phase:'attach',share:false },{ phase:'repair',primary:'unverified' },
        { phase:'wait',installed:'B10' },{ phase:'remove' },{ phase:'restore' });
      const report = { phase:'report',before:'Primary',detour:'Spare',restored:'Primary',child:'deliver',unused:'discard' } as const;
      for (const step of actions) oldRoad.advance(step,oldRoad.state);
      if (x8First) {
        expect(play(old,file)?.phase).toBe('proven');
        expect(oldRoad.advance(report,oldRoad.state)).toBeNull();
        const road = roadVisit(h)!;
        for (const step of [...actions,report]) road.advance(step,road.state);
      } else {
        expect(oldRoad.advance(report,oldRoad.state)?.phase).toBe('proven');
        expect(play(old,file)).toBeNull();
        const v = beginX8(h)!;
        collect(v,'intact',route);
        expect(play(v,file)?.phase).toBe('proven');
      }
      expect(h.state.installs).toBe(3);
      expect(roadVisit(h)!.state.phase).toBe('proven');
      expect(beginX8(h)!.state.proof?.id).toBe(segment(h.current()).proofs[id]);
      expect(segment(h.current()).proofs[objective]).toBeTruthy();
      images.push(h.current());
    }
    const accepted = images.length;
    const good = { lcp:'opened', ipcp:'203.0.113.30', pppoeMtu:1492 };
    for (const patch of [{ sourceRoomId:home },{ route:'loan' },{ layer:1 },{ atMs:17 },{ staleReason:'retry' },
      { fields:{ ...good, lcp:'closed' } },{ fields:{ ...good, ipcp:'203.0.113.29' } },
      { fields:{ ...good, pppoeMtu:1493 } },{ fields:{ ...good, ipv6cp:'prefix' } }]) {
      const image = structuredClone(images[2]!);
      Object.assign(segment(image).journal.evidence.find(e => e.subjectId === id)!,patch);
      images.push(image);
    }
    const reader = createWildernessImageReader(), data = images.map(image => Buffer.from(JSON.stringify(image)));
    const codes = data.map(raw => { const r = reader.readNative(raw); return r.status === 'invalid' ? r.code : r.status; });
    expect(codes.slice(0,accepted)).toEqual(Array(accepted).fill('ready'));
    expect(codes.slice(accepted)).not.toContain('ready');
    const php = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php',['-d','auto_prepend_file=','-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'],{ input:data.map(b => b.toString('base64')).join('\n')+'\n',
        encoding:'utf8',env:{ LANG:'C',LC_ALL:'C' },timeout:30000 });
    expect(php.trim().split('\n').map(line=>JSON.parse(line)[0])).toEqual(codes);
  },35000);
});

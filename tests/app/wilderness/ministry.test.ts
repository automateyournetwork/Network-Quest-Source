// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ministryVisit, type MinistryVisit } from '../../../src/app/wilderness/ministry-visit.ts';
import { passportEdit } from '../../../src/app/wilderness/ministry-practice.ts';
import type { SeparationPlan } from '../../../src/domain/network/policy.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { wildernessAtlasView } from '../../../src/ui/wilderness/atlas.ts';
import deck from '../../fixtures/spec007/T019/cases.json' with { type:'json' };
import { toBazaar } from './bazaar-campaign.ts';
import { city, game, segment } from './road-campaign.ts';

const key = 'spec007:O15';
const rows = (s: WildernessSnapshot) => segment(s).journal.evidence.filter(e => e.subjectId === key);
type Accord = 'Link-State' | 'DUAL';
async function admit(accord: Accord | null, source?: WildernessSnapshot) {
  const h = await toBazaar(accord,source);
  h.move('W15');
  return h;
}
function exercise(index: number) {
  const sample = deck.cases[index]!;
  const { accord,form } = sample.initial as { accord:Accord; form:'named'|'numbered' };
  const { compareReverse, redistribute, setTag, denyTag, predictReplies, ...repair } = structuredClone(sample.action) as SeparationPlan;
  const plan = { ...repair,type:'trace-library' } as const;
  const prepare = {type:'prepare',form,plan,predictReplies} as const;
  const relay = {type:'relay',compareReverse,redistribute,tag:setTag !== null,denyTag} as const;
  const fields = { redistribute,replies:predictReplies,acl:'permit-first',returnBy:plan.identifyReturnBy,
    asymmetric:[false,true],tag:setTag };
  return { accord,prepare,relay,fields,expected:sample.expected };
}
function play(v: MinistryVisit,index: number) {
  const { prepare,relay,expected } = exercise(index);
  v.advance('inspect',v.state);
  const preview = v.advance(prepare,v.state)!;
  expect(preview.phase).toBe('relay');
  expect(preview.reading?.outcome).toBe('observed');
  expect(preview.reading?.events).toEqual(expected.events.slice(0,preview.reading!.events.length));
  const result = v.advance(relay,v.state)!;
  const { events,outcome,residual } = expected;
  expect(result.reading).toEqual({ events,outcome,residual });
  return result;
}

describe('T128 · The Two Villages With the Same Address',() => {
  it('lets an unsigned visitor walk every exit, independently of O13, O14, O16 or O17',async () => {
    const h = await toBazaar();
    expect(ministryVisit(h)).toBeNull();
    h.move('W15');
    const v = ministryVisit(h)!;
    expect(v.state.phase).toBe('unsigned');
    for (const action of ['inspect',exercise(0).prepare,exercise(0).relay,'file'] as const) {
      expect(v.advance(action,v.state)).toBe(v.state);
      expect(v.state.phase).toBe('unsigned');
    }
    const rooms = wildernessAtlasView(h.current())!.rooms;
    expect(rooms.find(r => r.roomId === 'spec007:W15')!.exits.map(e => [e.roomId,e.gate.open])).toEqual([
      ['spec007:W13',true],['spec007:W16',true],['spec007:W17',true]]);
    for (const exit of ['W13','W16','W17']) {
      h.move(exit);
      h.move('W15');
      expect(ministryVisit(h)!.accord).toBeNull();
    }
    expect(rows(h.current())).toEqual([]);
    h.state.allowed = false;
    expect(ministryVisit(h)).toBeNull();
  });

  it.each(Array.from({length:8},(_,i)=>i))('files only the observed round trips, source checks and West tag · T019 index %i',async index => {
    const { accord,prepare,relay,fields } = exercise(index);
    const h = await admit(accord), v = ministryVisit(h)!, before = h.current(), bytes = JSON.stringify(before);
    expect(v.accord).toBe(accord);
    const old = v.state;
    expect(v.advance(prepare,old)).toBe(old);
    expect(v.advance(relay,old)).toBe(old);
    expect(v.advance('file',old)).toBe(old);
    const pending = play(v,index);
    expect(v.advance('file',old)).toBe(pending);
    expect(pending.phase).toBe('compare');
    expect(h.current()).toBe(before);
    const done = v.advance('file',pending)!;
    expect(done).toMatchObject({ phase:'proven',fields });
    expect(JSON.stringify(before)).toEqual(bytes);
    expect(v.advance('file',pending)).toBe(done);
    const proof = rows(h.current())[0]!;
    expect(proof).toMatchObject({ kind:'proof',stepId:'field-15',attempt:1,modelId:'spec007:NW15',fields,
      roomId:'spec007:W15',scope:'core',family:'ipv4',layer:3,staleReason:null });
    expect(segment(h.current()).proofs).toEqual({ ...segment(before).proofs,[key]:proof.id });
    expect(segment(h.current()).choices).toEqual(segment(before).choices);
    h.move(index % 2 ? 'W17' : 'W16');
    h.move('W15','atlas');
    const again = ministryVisit(h)!;
    expect(again.state).toMatchObject({ phase:'proven',fields,reading:null });
    expect(again.advance('inspect',again.state)).toBe(again.state);
    expect(rows(h.current())).toEqual([proof]);
    expect(h.state.installs).toBe(5);
  });

  it.each([8,9,10,11])('shows failed observations, then requires fresh work · T019 index %i',async index => {
    const { accord } = exercise(index), h = await admit(accord), v = ministryVisit(h)!;
    const failed = play(v,index);
    expect(failed.phase).toBe('failed');
    expect(v.advance('file',failed)).toBe(failed);
    expect(rows(h.current())).toEqual([]);
    const reset = v.advance('retry',failed)!;
    expect(reset).toMatchObject({ phase:'ready',attempt:2,reading:null,stale:[{attempt:1,reading:failed.reading}] });
    expect(v.advance('file',failed)).toBe(reset);
    const accepted = play(v,accord === 'DUAL' ? 4 : 0);
    expect(v.advance('file',accepted)?.phase).toBe('proven');
    expect(rows(h.current())).toMatchObject([{attempt:2}]);
  });

  it.each([0,4])('the learner cannot switch the West route or tag · index %i',async index => {
    const { accord,relay } = exercise(index), other = exercise(index ? 0 : 4);
    const h = await admit(accord), v = ministryVisit(h)!;
    for (const patch of [{redistribute:other.relay.redistribute},{denyTag:other.relay.denyTag},{tag:false},
      {compareReverse:{same:[true,true],asymmetric:[true,true]} as const}]) {
      const { prepare } = exercise(index);
      v.advance('inspect',v.state);
      v.advance(prepare,v.state);
      Object.assign(prepare.plan,{ aclOrder:'deny-first' });
      const failed = v.advance({ ...relay,...patch },v.state)!;
      expect(failed.phase).toBe('failed');
      expect(failed.reading!.events.find(e=>e.type === 'route.exported')).toMatchObject({
        source:relay.redistribute,tag:'tag' in patch ? null : relay.denyTag });
      expect(failed.reading!.residual['delivered']).toHaveLength(2);
      expect(v.advance('file',failed)).toBe(failed);
      v.advance('retry',failed);
    }
    expect(rows(h.current())).toEqual([]);
  });

  it('rejects malformed input without marking a learner failure or crediting previews',async () => {
    const h = await admit('DUAL'), v = ministryVisit(h)!, { prepare,relay } = exercise(4);
    const start = v.advance('inspect',v.state)!;
    expect(v.advance({...prepare,plan:{...prepare.plan,testOrder:['BLUE','BLUE']}},start)).toBeNull();
    expect(v.state).toBe(start);
    const preview = v.advance(prepare,start)!;
    expect(v.advance('file',preview)).toBe(preview);
    expect(v.advance({...relay,compareReverse:{...relay.compareReverse,same:[] as never}},preview)).toBeNull();
    expect(v.state).toBe(preview);
    expect(rows(h.current())).toEqual([]);
  });

  it.each(['lost','pending','departed','replaced','edited','refused','disposed'])('fences %s work',async condition => {
    const h = await admit('DUAL');
    h.state.snapshot = structuredClone(h.current());
    const v = ministryVisit(h)!, deciding = play(v,4);
    if (condition === 'lost') h.state.allowed = false;
    if (condition === 'pending') expect(h.access.travel.begin({kind:'walk',roomId:'spec007:W16'}).ok).toBe(true);
    if (condition === 'departed') h.move('W17');
    if (condition === 'replaced') h.state.snapshot = structuredClone(h.current());
    if (condition === 'edited') Object.assign(segment(h.current()).choices['spec007:EW-B1']!,{option:'Link-State'});
    if (condition === 'refused') h.state.refuse = true;
    if (condition === 'disposed') v.dispose();
    expect(v.advance('file',deciding)).toBeNull();
    expect(rows(h.current())).toEqual([]);
    expect(h.state.installs).toBe(4);
  });

  it('retires O15 on Observatory return and keeps it in the archived segment alone',async () => {
    const h = await admit('DUAL'), v = ministryVisit(h)!;
    v.advance('file',play(v,4));
    const s = h.current(), location = worldLocation(s)!.safeState;
    const preview = previewWildernessReplay(s,location,'return');
    if (!preview.ok) throw Error(preview.reason);
    expect(preview.retired).toContain(key);
    const returned = preview.decide(s,location,{kind:'confirm',operationId:crypto.randomUUID(),segmentId:crypto.randomUUID()});
    if (!returned.ok) throw Error(returned.reason);
    const trip = game(returned.snapshot);
    trip.move('W15','atlas');
    expect(ministryVisit(trip)!.state.phase).toBe('unsigned');
    expect(rows(trip.current())).toEqual([]);
    expect(trip.current().episodes.spec007.activeRun!.archivedSegments).toEqual([segment(s)]);
  });

  it('admits all four origins on both accords and rejects altered reports in TS and PHP',async () => {
    const archive = JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-archive.json','utf8'));
    const images: WildernessSnapshot[] = [];
    for (const source of [undefined,city('span'),city('courier'),archive]) for (const index of [0,7]) {
      const h = await admit(exercise(index).accord,source), before = h.current(), v = ministryVisit(h)!;
      expect(v.advance('file',play(v,index))?.phase).toBe('proven');
      const s = h.current();
      expect(s.episodes.spec001).toEqual(before.episodes.spec001);
      expect(s.episodes.spec002).toEqual(before.episodes.spec002);
      expect(s.episodes.spec007.collection).toEqual(before.episodes.spec007.collection);
      expect(s.episodes.spec007.archivedRuns).toEqual(before.episodes.spec007.archivedRuns);
      expect(s.outcomeHistory).toEqual(before.outcomeHistory);
      expect(s.player).toEqual(before.player);
      images.push(s);
    }
    for (const image of images.slice()) {
      const dual = segment(image).choices['spec007:EW-B1']?.option === 'DUAL';
      for (const patch of [{tag:dual ? 77 : 88},{redistribute:dual ? 'OSPF' : 'EIGRP'},{replies:['RED','RED']},
        {acl:'deny-first'},{returnBy:['insideLocal']},{asymmetric:[true,true]},null]) {
        const copy = structuredClone(image), row = rows(copy)[0]!;
        if (patch) Object.assign(row.fields,patch);
        else Object.assign(row,{staleReason:'retry'});
        images.push(copy);
      }
    }
    const reader = createWildernessImageReader(), bytes = images.map(s => Buffer.from(JSON.stringify(s)));
    const codes = bytes.map(row => {
      const read = reader.readNative(row);
      return read.status === 'invalid' ? read.code : read.status;
    });
    expect(codes.slice(0,8)).toEqual(Array(8).fill('ready'));
    expect(codes.slice(8)).not.toContain('ready');
    const out = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php',['-d','auto_prepend_file=','-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'],{input:bytes.map(row=>row.toString('base64')).join('\n')+'\n',
      encoding:'utf8',env:{ LANG:'C',LC_ALL:'C' },timeout:30_000});
    expect(out.trim().split('\n').map(line=>JSON.parse(line)[0])).toEqual(codes);
  },40_000);
});

it.each(['permit','deny','none'] as const)('passport edit %s drives both practice requests with no O15',move => {
  const { edit,trace } = passportEdit('Link-State',move,'permit');
  const sample = deck.cases[47+['permit','deny','none'].indexOf(move)]!;
  const { events,outcome,residual } = sample.expected;
  expect(edit).toEqual({ events,outcome,residual });
  expect(trace.outcome).toBe('observed');
  expect(trace.residual.newProof).toBeNull();
  expect(trace.residual['delivered']).toHaveLength(move === 'none' ? 0 : 2);
});

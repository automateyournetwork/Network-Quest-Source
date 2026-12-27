// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gatesVisit, type GatesVisit } from '../../../src/app/wilderness/gates-visit.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { wildernessAtlasView } from '../../../src/ui/wilderness/atlas.ts';
import { passageHost } from './passage-campaign.ts';
import { toPass } from './pass-campaign.ts';
import { gatesHost, throughPortal } from './gates-campaign.ts';
import { game, segment } from './road-campaign.ts';

const room = 'spec007:W19', objective = 'spec007:O19';
const proof = { iid:'0200:5eff:fe00:530a', canonical:'2001:db8:19:0:200:5eff:fe00:530a' };
const rows = (s:WildernessSnapshot) => segment(s).journal.evidence.filter(e => e.subjectId === objective);
const roads = (s:WildernessSnapshot) => wildernessAtlasView(s)!.rooms.find(r => r.roomId === room)!.exits;
const render = (answer:string) => ({ type:'render',answer } as const);
const construct = {type:'construct',iid:'200:5EFF:FE00:530A',address:proof.canonical} as const;
const answers = [render('2001:db8::ff00:42:8329'),render('2001:db8::1:0:0:1'),render('2001:db8:0:1:1:1:1:1'),
  {type:'classify',valid:false},{type:'compare',equal:true},construct] as const;
function solve(v:GatesVisit) {
  for (const action of answers) v.advance(action,v.state);
  expect(v.state.phase).toBe('review');
}

describe('T135 · Speak the Ancient Language', () => {
  it('requires passage, permits exploration without O19 and claims no credit until all six seals are filed', () => {
    const locked = passageHost();
    expect(gatesVisit(locked)).toBeNull();
    expect(() => locked.move('W19')).toThrow(/O17/);
    const h = gatesHost();
    expect(roads(h.current()).map(e => [e.roomId,e.gate.open])).toEqual([['spec007:W17',true],['spec007:W20',true]]);
    h.move('W20'); h.move('W19'); h.move('W17'); h.move('W19','atlas');
    const v = gatesVisit(h)!, s = h.current(), initial = v.state;
    expect(v.advance(construct,initial)).toBe(initial);
    expect(v.advance('file',initial)).toBe(initial);
    for (const action of answers) {
      const live = v.state;
      expect(v.advance('file',live)).toBe(live);
      expect(v.advance(action,{...live})).toBe(live);
      const next = v.advance(action,live)!;
      expect(v.advance(action,live)).toBe(next);
      expect(h.current()).toBe(s);
    }
    expect(v.state.phase).toBe('review');
    expect(v.advance('file',v.state)).toMatchObject({phase:'proven',fields:proof});
    const result = h.current(), [issued] = rows(result);
    expect(rows(result)).toMatchObject([{roomId:room,subjectId:objective,layer:3,family:'ipv6',route:'field',scope:'core',
      stepId:'field-19',fields:proof,attempt:1,kind:'proof'}]);
    expect(segment(result).proofs).toEqual({...segment(s).proofs,[objective]:issued!.id});
    v.dispose();
    h.move('W20'); h.move('W19');
    const back = gatesVisit(h)!;
    expect(back.state).toMatchObject({phase:'proven',accepted:[],fields:proof});
    expect(back.advance('file',back.state)).toBe(back.state);
    expect(rows(h.current())).toEqual([issued]);
    expect(h.state.installs).toBe(4);
  });
  it.each([
    [0,render('2001:db8::ff00:42:8328'),'different-bits'],[1,render('2001:db8:0:0:1::1'),'noncanonical'],
    [1,render('2001:db8::1::1'),'invalid-syntax'],[2,render('2001:db8::1:1:1:1:1'),'noncanonical'],
    [3,{type:'classify',valid:true},'syntax-mismatch'],[4,{type:'compare',equal:false},'different-bits'],
    [5,{...construct,address:'2001:db8:19::200:5eff:fe00:530a'},'noncanonical'],
    [5,{...construct,iid:'0:5eff:fe00:530a'},'iid-mismatch'],
  ] as const)('retries stone %i after %j', (index,bad,reason) => {
    const h = gatesHost(), v = gatesVisit(h)!, s = h.current();
    for (const action of answers.slice(0,index)) v.advance(action,v.state);
    const failed = v.advance(bad,v.state)!;
    expect(failed.phase).toBe('failed');
    expect(failed.failed?.events.at(-1)).toEqual({type:'submission.rejected',reason});
    expect(v.advance('file',failed)).toBe(failed);
    expect(h.current()).toBe(s);
    expect(v.advance('retry',failed)).toMatchObject({phase:'ready',attempt:2,stale:[failed.failed]});
    for (const action of answers.slice(index)) v.advance(action,v.state);
    expect(v.advance('file',v.state)).toMatchObject({phase:'proven',fields:proof});
    expect(rows(h.current())).toMatchObject([{attempt:2,fields:proof}]);
  });
  it('keeps missing answers, optional stations and out-of-order actions out of the attempt count', () => {
    const h = gatesHost(), v = gatesVisit(h)!, s = h.current(), initial = v.state;
    for (const action of [render(''),{type:'inspect'},{type:'classify',valid:false},'file','retry'] as const) {
      v.advance(action,initial);
      expect(v.state).toBe(initial);
    }
    expect(h.current()).toBe(s);
  });
  it.each(['Link-State','DUAL'] as const)('retires the inscription and requires a fresh passage on %s Return', async option => {
    const h = await toPass(option);
    for (const id of ['W12','W13','W15','W17']) h.move(id);
    throughPortal(h);
    const visit = gatesVisit(h)!;
    solve(visit);
    expect(visit.advance('file',visit.state)?.phase).toBe('proven');
    visit.dispose();
    const s = h.current(), activity = worldLocation(s)!.safeState;
    const replay = previewWildernessReplay(s,activity,'return');
    if (!replay.ok) throw Error(replay.reason);
    expect(replay.retired).toEqual(expect.arrayContaining([objective,'spec007:O17']));
    const next = replay.decide(s,activity,{kind:'confirm',operationId:crypto.randomUUID(),segmentId:crypto.randomUUID()});
    if (!next.ok) throw Error(next.reason);
    const again = game(next.snapshot);
    again.move('W17','atlas');
    expect(() => again.move('W19','atlas')).toThrow(/O17/);
    throughPortal(again);
    expect(gatesVisit(again)?.state.phase).toBe('ready');
    expect(rows(again.current())).toEqual([]);
    expect(again.current().episodes.spec007.activeRun!.archivedSegments).toEqual([segment(s)]);
  });
  it.each(['access','replaced','moved','pending','edited','refused','disposed'])('fences %s before filing', condition => {
    const h = gatesHost();
    h.state.snapshot = structuredClone(h.current());
    const v = gatesVisit(h)!;
    solve(v);
    if (condition === 'access') h.state.allowed = false;
    if (condition === 'replaced') h.state.snapshot = structuredClone(h.current());
    if (condition === 'moved') h.move('W17');
    if (condition === 'pending') expect(h.access.travel.begin({kind:'walk',roomId:'spec007:W20'}).ok).toBe(true);
    if (condition === 'edited') Object.assign(segment(h.current()).journal,{personalNotes:'changed'});
    if (condition === 'refused') h.state.refuse = true;
    if (condition === 'disposed') v.dispose();
    expect(v.advance('file',v.state)).toBeNull();
    expect(rows(h.current())).toEqual([]);
    expect(h.state.installs).toBe(3);
  });
  it('admits earned observations and rejects tampering through both native readers', () => {
    const archive = JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-archive.json','utf8'));
    const images: WildernessSnapshot[] = [];
    for (const source of [undefined,'span','courier',archive]) {
      const h = gatesHost(source), v = gatesVisit(h)!, start = h.current();
      solve(v); expect(v.advance('file',v.state)?.phase).toBe('proven');
      const earned = h.current();
      expect(earned.episodes.spec001).toEqual(start.episodes.spec001);
      expect(earned.episodes.spec002).toEqual(start.episodes.spec002);
      expect(earned.player).toEqual(start.player);
      expect(earned.outcomeHistory).toEqual(start.outcomeHistory);
      expect(segment(earned).choices).toEqual(segment(start).choices);
      images.push(earned);
    }
    for (const earned of images.slice()) for (const patch of [
      {fields:{iid:'200:5eff:fe00:530a'}},{fields:{iid:'0000:5eff:fe00:530a'}},{fields:{canonical:'2001:db8:19::200:5eff:fe00:530a'}},
      {fields:{canonical:'2001:db8::1::1'}},{fields:{canonical:'2001:db8:19:0:200:5eff:fe00:530b'}},{fields:{attempt:1}},
      {family:'ipv4'},{scope:'station'},{stepId:'field-17'},{roomId:'spec007:W20'},{subjectId:'spec007:O17'},{staleReason:'retry'},
    ] as const) {
      const copy = structuredClone(earned), row = rows(copy)[0]!;
      if ('fields' in patch) Object.assign(row.fields,patch.fields);
      else Object.assign(row,patch);
      images.push(copy);
    }
    const reader = createWildernessImageReader(), bytes = images.map(s => Buffer.from(JSON.stringify(s)));
    const codes = bytes.map(row => {
      const read = reader.readNative(row);
      return read.status === 'invalid' ? read.code : read.status;
    });
    expect(codes.slice(0,4)).toEqual(Array(4).fill('ready'));
    expect(codes.slice(4)).not.toContain('ready');
    const out = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php',['-d','auto_prepend_file=','-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'],{ input:bytes.map(row => row.toString('base64')).join('\n') + '\n',
      encoding:'utf8',env:{ LANG:'C',LC_ALL:'C' },timeout:30_000 });
    expect(out.trim().split('\n').map(line => JSON.parse(line)[0])).toEqual(codes);
  },35_000);
});

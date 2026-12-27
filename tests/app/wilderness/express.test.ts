// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { expressVisit } from '../../../src/app/wilderness/express-visit.ts';
import type { ExpressAction } from '../../../src/domain/network/mpls.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { roadGate } from '../../../src/state/wilderness/gates.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { beginX4, type TenantVisit } from '../../../src/state/wilderness/tickets/X4.ts';
import { tenantTrial } from '../../../src/state/wilderness/tickets/tenant-trial.ts';
import deck from '../../fixtures/spec007/T021/cases.json' with { type:'json' };
import crossover from '../../fixtures/spec007/T026/cases.json' with { type:'json' };
import { expressHost } from './express-campaign.ts';
import { toPass } from './pass-campaign.ts';
import { game, segment } from './road-campaign.ts';

const room = 'spec007:W18', objective = 'spec007:O18', ticket = 'spec007:X4';
const example = (name:string):WildernessSnapshot => JSON.parse(readFileSync(
  'specs/007-network-endless-wilderness/contracts/examples/campaign-'+name+'.json','utf8'));
const rows = (s:WildernessSnapshot) => segment(s).journal.evidence.filter(e => [objective,ticket].includes(e.subjectId));
const through = deck.cases.find(c => c.id === 'NW18.express.through')!.action as Extract<ExpressAction,{type:'run'}>;
const alt = { ...through,imports:{ RED:['64496:111'],BLUE:['64496:112'] } };
function solve(h:ReturnType<typeof game>, action = through) {
  const v = expressVisit(h)!;
  const state = v.advance(action,v.state)!;
  expect(state.phase).toBe('compare');
  expect(v.advance('file',state)?.phase).toBe('proven');
  expect(v.advance('file',state)).toBe(v.state);
  v.dispose();
}
type Edit = 'east'|'west'|'vrf'|null;
function test(x:TenantVisit, service:'bridged'|'routed', intervention:Edit, route:'loan'|'visit'='loan') {
  const inspect = x.advance({ type:'inspect',route,service },x.state)!;
  expect(inspect.station?.roomId).toBe(route === 'visit' ? 'spec007:W15' : room);
  expect(inspect.phase).toBe('repair');
  const read = x.advance({ type:'test',intervention },inspect)!;
  expect(read.missing).toEqual(service === 'bridged' ? ['path','overlay'] : ['path','overlay','tenant','client']);
  for (const observer of [...read.missing].reverse()) {
    expect(x.advance('file',x.state)).toBe(x.state);
    x.advance({ type:'read',observer },x.state);
  }
  expect(x.state.phase).toBe('compare');
  return x.state;
}
function parity(valid:WildernessSnapshot[], invalid:WildernessSnapshot[]) {
  const reader = createWildernessImageReader();
  const bytes = [...valid,...invalid].map(s => Buffer.from(JSON.stringify(s)));
  const codes = bytes.map(b => {
    const result = reader.readNative(b);
    return result.status === 'invalid' ? result.code : result.status;
  });
  expect(codes.slice(0,valid.length)).toEqual(valid.map(()=>'ready'));
  expect(codes.slice(valid.length)).not.toContain('ready');
  const out = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php',['-d','auto_prepend_file=','-d','auto_append_file=',
    'tests/state/wilderness/campaign-parity.php'],{ input:bytes.map(b=>b.toString('base64')).join('\n')+'\n',
    encoding:'utf8',env:{ LANG:'C',LC_ALL:'C' },timeout:30_000 });
  expect(out.trim().split('\n').map(line=>JSON.parse(line)[0])).toEqual(codes);
}

it.each(deck.cases.filter(c=>c.profile==='express' && c.action.type==='run'))('follows $id through explicit filing or retry', c => {
  const h = expressHost(), s = h.current(), v = expressVisit(h)!;
  const initial = v.state;
  expect(v.advance('file',initial)).toBe(initial);
  const action = structuredClone(c.action) as typeof through;
  const result = v.advance(action,initial)!;
  Object.assign(action,{ order:[] });
  expect(result.events).toEqual(c.expected.events);
  expect(h.current()).toBe(s);
  expect(v.advance('file',initial)).toBe(result);
  expect(v.advance('file',{ ...result })).toBe(result);
  if (c.expected.outcome === 'rejected') {
    expect(result.phase).toBe('failed');
    expect(v.advance('file',result)).toBe(result);
    expect(v.advance('retry',result)).toMatchObject({ phase:'ready',events:[],attempt:2,stale:[{ events:result.events }] });
    expect(v.advance(through,v.state)?.phase).toBe('compare');
  }
  expect(v.advance('file',v.state)?.phase).toBe('proven');
  expect(rows(h.current())).toMatchObject([{ subjectId:objective,scope:'core',attempt:c.expected.outcome === 'accepted' ? 1:2 }]);
  expect(() => h.move('W24')).toThrow(/O23/);
  h.move('W17'); h.move('W18','atlas');
  const reopened = expressVisit(h)!;
  expect(reopened.state).toMatchObject({ phase:'proven',events:[],fields:rows(h.current())[0]!.fields });
  expect(reopened.advance('file',reopened.state)).toBe(reopened.state);
  expect(h.state.installs).toBe(3);
});

it('preserves all nine selected sets in both probe orders and rejects malformed observations on both readers', () => {
  const images:WildernessSnapshot[] = [], invalid:WildernessSnapshot[] = [];
  const ways = (a:string,b:string) => [[a],[b],[a,b],[b,a]];
  const base = expressHost().current();
  for (const RED of ways('64496:101','64496:111')) for (const BLUE of ways('64496:102','64496:112')) {
    for (const order of [['RED','BLUE'],['BLUE','RED']] as const) {
      const h = game(base);
      solve(h,{ ...through,imports:{ RED,BLUE },order });
      expect(rows(h.current())).toMatchObject([{ stepId:'field-18', fields:{ imports:[...RED,...BLUE],arrivals:order,
        steps:['push','swap','PHP','service-pop'],vxlanOverhead:50,underlayMtu:1550 } }]);
      images.push(h.current());
    }
  }
  for (const patch of [
    { imports:[] },{ imports:['64496:101','64496:111'] },{ imports:['64496:102'] },
    { imports:['64496:101','64496:102','64496:110'] },{ imports:['64496:101','64496:102','64496:102'] },
    { arrivals:['RED','RED'] },{ steps:['push','swap','service-pop','PHP'] },{ vxlanOverhead:36 },{ underlayMtu:1564 },
  ]) {
    const copy = structuredClone(images.at(-1)!);
    Object.assign(rows(copy)[0]!.fields,patch);
    invalid.push(copy);
  }
  parity(images,invalid);
},35_000);

it('leaves unsupported content, wrong rooms and missing or crossed policies without a proof', () => {
  expect(expressVisit(game())).toBeNull();
  expect(beginX4(game())).toBeNull();
  const h = expressHost(), v = expressVisit(h)!, x = beginX4(h)!;
  expect(v.advance({ ...through,imports:{ RED:['bad'], BLUE:[] } },v.state)).toBeNull();
  expect(x.advance({ type:'inspect',route:'visit',service:'bogus' as 'bridged' },x.state)).toBeNull();
  expect(v.state.phase).toBe('ready');
  for (const RED of [[],['64496:112'],['64496:101','64496:102']]) {
    expect(v.advance({ ...through,imports:{ RED,BLUE:['64496:112'] } },v.state)?.phase).toBe('failed');
    expect(v.state.events.some(e => e.type === 'imports.installed')).toBe(false);
    expect(v.advance('retry',v.state)?.phase).toBe('ready');
  }
  expect(() => h.move('W24')).toThrow(/O18/);
  expect(rows(h.current())).toEqual([]);
});

const trials = crossover.cases.filter(c=>c.profile==='X4' && c.action.type==='exercise-and-submit');
it.each(trials)('matches independent $id with one observer sequence for W15 and loan', c => {
  const { service,pathAvailable } = c.initial.settings as { service:'bridged'|'routed'; pathAvailable:boolean };
  const intervention = c.action.intervention as Edit;
  const trial = tenantTrial(service,intervention,0,pathAvailable)!;
  expect(trial.events).toEqual(c.expected.events.slice(0,-1));
  expect(trial.reason).toEqual((c.expected.events.at(-1) as {reason?:string}).reason ?? null);
  if (!pathAvailable) return;
  const base = expressHost().current();
  for (const route of ['loan','visit'] as const) {
    const h = game(base), x = beginX4(h)!;
    const result = test(x,service,intervention,route);
    expect(h.current()).toBe(base);
    expect(x.advance('file',result)?.events).toEqual(c.expected.events);
    if (c.expected.outcome === 'accepted') {
      expect(x.state.phase).toBe('proven');
      expect(rows(h.current())).toMatchObject([{ subjectId:ticket,scope:'station',route:'field',sourceRoomId:room,
        fields:{ eastVni:intervention === 'west'?10051:10050,westVni:intervention === 'west'?10051:10050 } }]);
      expect(beginX4(h)!.state.proof).toEqual(rows(h.current())[0]);
      expect(x.advance('file',x.state)).toBe(x.state);
      expect(h.state.installs).toBe(1);
    } else {
      expect(h.current()).toBe(base);
      expect(x.advance('retry',x.state)).toMatchObject({ phase:'ready',attempt:2,stale:[{ events:c.expected.events }] });
      expect(x.advance('file',result)).toBe(x.state);
    }
  }
});
it.each(['east','west'] as const)('requires the RED association even after a %s L2 edit and retires reversed routes', intervention => {
  const h = expressHost(), x = beginX4(h)!;
  test(x,'routed',intervention);
  expect(x.advance('file',x.state)?.phase).toBe('failed');
  x.advance('retry',x.state);
  const older = test(x,'routed','vrf');
  expect(x.advance('change',older)).toMatchObject({ phase:'ready',attempt:2,revision:older.revision+2 });
  expect(x.advance('file',older)).toBe(x.state);
  test(x,'bridged',intervention);
  expect(x.advance('file',x.state)?.phase).toBe('proven');
  expect(rows(h.current())).toHaveLength(1);
});

it.each(['access','moved','replaced','edited','pending','refused','disposed'])('fences both filings on %s', condition => {
  const h = expressHost();
  h.state.snapshot = structuredClone(h.current());
  const v = expressVisit(h)!, x = beginX4(h)!;
  v.advance(through,v.state);
  test(x,'routed','vrf','visit');
  if (condition === 'access') h.state.allowed = false;
  if (condition === 'moved') h.move('W17');
  if (condition === 'replaced') h.state.snapshot = structuredClone(h.current());
  if (condition === 'edited') Object.assign(segment(h.current()).journal,{ personalNotes:'changed' });
  if (condition === 'pending') expect(h.access.travel.begin({ kind:'walk',roomId:'spec007:W17' }).ok).toBe(true);
  if (condition === 'refused') h.state.refuse = true;
  if (condition === 'disposed') { v.dispose(); x.dispose(); }
  expect(x.advance('file',x.state)).toBeNull();
  expect(v.advance('file',v.state)).toBeNull();
  expect(rows(h.current())).toEqual([]);
});

it('opens both W24 roads only with O23, allows inspection without a hearing, and walks back', () => {
  const base = structuredClone(expressHost().current()), hearing = segment(example('hearing'));
  const s = segment(base);
  const arrivals = hearing.journal.evidence.filter(e=>['spec007:O17','spec007:O23'].includes(e.subjectId));
  for (const row of arrivals) Object.assign(s.proofs,{ [row.subjectId]:row.id });
  Object.assign(s.journal,{ evidence:[...s.journal.evidence,...arrivals],mapRoomIds:hearing.journal.mapRoomIds.slice(0,23) });
  const g = game(base);
  expect(() => g.move('W24')).toThrow(/O18/);
  solve(g,alt);
  for (const start of [room,'spec007:W23']) expect(roadGate(g.current().episodes.spec007.activeRun!,'spec007:W24',start).open).toBe(true);
  g.move('W24'); g.move('W23'); g.move('W24'); g.move('W18');
  expect(segment(g.current()).choices['spec007:EW-B2']).toBeNull();
});

it.each(['Link-State','DUAL'] as const)('keeps active and retired proofs independent on %s, including reader parity', async option => {
  const h = await toPass(option);
  for (const id of ['W12','W13','W15','W17','W18']) h.move(id);
  const before = h.current();
  const x = beginX4(h)!;
  test(x,'bridged','west');
  x.advance('file',x.state);
  solve(h,alt);
  const now = h.current(), safe = worldLocation(now)!.safeState;
  expect(rows(now).map(r=>r.subjectId)).toEqual([ticket,objective]);
  expect(now.episodes.spec001).toEqual(before.episodes.spec001);
  expect(now.episodes.spec002).toEqual(before.episodes.spec002);
  expect(segment(now).choices).toEqual(segment(before).choices);
  const replay = previewWildernessReplay(now,safe,'return');
  if (!replay.ok) throw Error(replay.reason);
  expect(replay.retired).toEqual(expect.arrayContaining([objective,ticket]));
  const next = replay.decide(now,safe,{ kind:'confirm',operationId:crypto.randomUUID(),segmentId:crypto.randomUUID() });
  if (!next.ok) throw Error(next.reason);
  const g = game(next.snapshot);
  expect(g.current().episodes.spec007.activeRun!.archivedSegments).toEqual([segment(now)]);
  const invalid:WildernessSnapshot[] = [];
  for (const s of [now,g.current()]) for (const patch of [
    {imports:['64496:111']},{imports:['64496:111','64496:777']},{eastVni:10050},{tenant:false},{underlay:false},
  ]) {
    const copy = structuredClone(s), run = copy.episodes.spec007.activeRun!;
    const journal = (run.archivedSegments[0] ?? run.activeSegment).journal;
    const target = 'imports' in patch ? objective:ticket;
    Object.assign(journal.evidence.find(e=>e.subjectId===target)!.fields,patch);
    invalid.push(copy);
  }
  parity([now,g.current()],invalid);
  g.move('W18','atlas');
  expect(expressVisit(g)!.state.phase).toBe('ready');
  expect(beginX4(g)!.state.phase).toBe('ready');
},35_000);

it('keeps the W15 excursion detached, rejects a changed owner and never reuses another issue', () => {
  const h = expressHost(), x = beginX4(h)!, y = beginX4(h)!;
  const initial = h.current();
  const extra = { type:'inspect',route:'visit',service:'bridged',westVlan50:16777216 } as const;
  expect(x.advance(extra,x.state)).toBeNull();
  const compared = test(x,'bridged','east','visit');
  expect(y.advance('file',compared)).toBe(y.state);
  const foreign = structuredClone(initial);
  Object.assign(foreign.episodes.spec007.activeRun!,{ runId:crypto.randomUUID() });
  h.state.snapshot = foreign;
  expect(x.advance('file',compared)).toBeNull();
  expect(rows(h.current())).toEqual([]);
  expect(h.state.installs).toBe(2);
  expect(segment(h.current()).journal.mapRoomIds).toEqual(segment(initial).journal.mapRoomIds);
});

it('keeps all four dispatches intact with X4 before or after O18 and rejects ticket provenance edits', () => {
  const valid:WildernessSnapshot[] = [], invalid:WildernessSnapshot[] = [];
  const origins = [undefined,'span','courier',example('archive')] as const;
  for (const [i,source] of origins.entries()) {
    const h = expressHost(source), before = h.current();
    if (i%2) solve(h,alt);
    const x = beginX4(h)!;
    test(x,i%2?'routed':'bridged',i%2?'vrf':'west',i<2?'visit':'loan');
    expect(x.advance('file',x.state)?.phase).toBe('proven');
    if (!(i%2)) solve(h,alt);
    const now = h.current();
    expect(rows(now)).toHaveLength(2);
    expect(now.episodes.spec001).toEqual(before.episodes.spec001);
    expect(now.episodes.spec002).toEqual(before.episodes.spec002);
    expect(now.player).toEqual(before.player);
    expect(now.episodes.spec007.activeRun!.origin).toEqual(before.episodes.spec007.activeRun!.origin);
    expect(now.outcomeHistory).toEqual(before.outcomeHistory);
    expect(segment(now).choices).toEqual(segment(before).choices);
    const practice = beginX4(h)!;
    expect(practice.advance('retry',practice.state)?.phase).toBe('ready');
    test(practice,'bridged','east');
    expect(practice.advance('file',practice.state)?.phase).toBe('proven');
    expect(h.current()).toBe(now);
    valid.push(now);
    for (const patch of [{sourceRoomId:'spec007:W15'},{route:'loan'},{scope:'core'},
      {profileId:'spec007:NW18-express-v1'},{modelId:'spec007:NW15'},{staleReason:'configuration'}]) {
      const copy = structuredClone(now);
      Object.assign(rows(copy).find(row=>row.subjectId===ticket)!,patch);
      invalid.push(copy);
    }
  }
  parity(valid,invalid);
},35_000);

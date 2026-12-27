// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { passVisit, type PassVisit } from '../../../src/app/wilderness/pass-visit.ts';
import type { PassAnswers } from '../../../src/domain/network/eigrp.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { wildernessAtlasView } from '../../../src/ui/wilderness/atlas.ts';
import deck from '../../fixtures/spec007/T016/cases.json' with { type: 'json' };
import { takePass, toPass } from './pass-campaign.ts';
import { city, game, segment } from './road-campaign.ts';

const objective = 'spec007:O11';
const rows = (s: WildernessSnapshot) => segment(s).journal.evidence.filter(row => row.subjectId === objective);
const sample = (id: string) => deck.cases.find(c => c.id === 'NW11.' + id)!;
const detour = (id = 'cross') => structuredClone(sample('pass.' + id).action) as PassAnswers['detour'];
const boundary = (id = 'sealed') => structuredClone(sample('hub.' + id).action) as Required<PassAnswers>['boundary'];
const fields = { fd:30, feasible:'Y', excluded:'Z', variance2:['X','Y'], afterLoss:'Y', queries:[] };
const stub = { spokes:['East','West'], summary:'10.20.0.0/16', gap:'Null0', queriesToStubs:[] };

function cross(v: PassVisit, name = 'cross') {
  for (const step of ['inspect',detour(name),'cut','lookup'] as const) v.advance(step,v.state);
  return v.state;
}
function ready(v: PassVisit) {
  cross(v,'reverse');
  if (v.accord === 'DUAL') v.advance(boundary('reverse'),v.state);
  expect(v.state.phase).toBe('compare');
  return v.state;
}

describe('T121 · The Mountain Pass Collapse', () => {
  it('keeps both walks open before signing and denies scenic fieldwork', async () => {
    expect(passVisit(game())).toBeNull();
    const h = await toPass(), image = h.current(), v = passVisit(h)!;
    expect(v.accord).toBeNull();
    expect(v.state.phase).toBe('unsigned');
    const atlas = wildernessAtlasView(image)!.rooms.find(r => r.roomId === 'spec007:W11')!;
    expect(atlas.exits.map(e => [e.roomId,e.gate.open])).toEqual([['spec007:W09',true],['spec007:W12',true]]);
    const start = v.state;
    for (const action of ['inspect',detour(),'cut','lookup',boundary(),'file','retry'] as const) {
      expect(v.advance(action,start)).toBe(start);
    }
    expect(h.current()).toBe(image);
    h.move('W12'); h.move('W11');
    h.state.allowed = false;
    expect(h.access.visit('spec007:W11')).toBe(true);
    expect(passVisit(h)).toBeNull();
  });

  it.each(['Link-State','DUAL'] as const)('steps the frozen trace then files exactly once on %s', async accord => {
    const h = await toPass(accord), v = passVisit(h)!, image = h.current(), bytes = JSON.stringify(image);
    const first = v.state, dual = accord === 'DUAL';
    expect(v.accord).toBe(accord);
    expect(v.advance(detour(),first)).toBe(first);
    expect(v.advance('inspect',first)?.cards).toEqual(sample('pass.look').expected.events);
    const plan = detour(), events = sample('pass.cross').expected.events;
    expect(v.advance(plan,v.state)?.events).toEqual(events.slice(0,3));
    plan.roles.Y = 'fails-feasibility';
    expect(v.advance('cut',first)).toBe(v.state);
    expect(v.advance('lookup',v.state)).toBe(v.state);
    expect(v.advance('cut',v.state)?.events).toEqual(events.slice(0,5));
    expect(v.advance('file',v.state)).toBe(v.state);
    const arrived = v.advance('lookup',v.state)!;
    expect(arrived.events).toEqual(events);
    expect(arrived.phase).toBe(dual ? 'boundary' : 'compare');
    expect(arrived.assignment?.type).toBe(dual ? 'assignment.open' : 'assignment.closed');
    if (dual) {
      expect(v.advance('file',arrived)).toBe(arrived);
      const proposal = boundary();
      expect(v.advance(proposal,arrived)?.hub).toEqual(sample('hub.sealed').expected.events);
      proposal.configure.hubSummary = null;
    } else {
      expect(v.advance(boundary(),arrived)).toBe(arrived);
      expect(v.state.hub).toEqual([]);
    }
    expect(h.current()).toBe(image);
    const comparison = v.state, result = v.advance('file',comparison);
    expect(result).toMatchObject({ phase:'proven', fields, stub:dual ? stub : null });
    const s = h.current(), data = rows(s);
    expect(data).toHaveLength(dual ? 2 : 1);
    if (dual) expect(data[0]).toMatchObject({ kind:'observed',stepId:'stub-summary',fields:stub,basisIds:[],attempt:1 });
    expect(data.at(-1)).toMatchObject({ kind:'proof',stepId:'field-11',fields,attempt:1, modelId:'spec007:NW11',
      basisIds:dual ? [data[0]!.id] : [], staleReason:null, roomId:'spec007:W11',atMs:0 });
    expect(segment(s).proofs).toEqual({ ...segment(image).proofs,[objective]:data.at(-1)!.id });
    expect(segment(s).choices).toEqual(segment(image).choices);
    expect(JSON.stringify(image)).toBe(bytes);
    expect(v.advance('file',comparison)).toBe(result);
    h.move('W12'); h.move('W11','atlas');
    const again = passVisit(h)!;
    expect(again.state).toMatchObject({ phase:'proven', fields, stub:dual ? stub : null, events:[],hub:[] });
    expect(again.advance('retry',again.state)).toBe(again.state);
    expect(rows(h.current())).toEqual(data);
    expect(h.state.installs).toBe(5);
  });

  it.each(['close-total','waive','mix-trials','claim-loop','beyond'])('refuses %s and marks the reading stale',async name => {
    const h = await toPass('Link-State'), v = passVisit(h)!, before = h.current();
    const failed = cross(v,name);
    expect(failed).toMatchObject({ phase:'failed',fields:null,stub:null,assignment:null });
    if (name !== 'beyond') expect(failed.events).toEqual(sample('pass.' + name).expected.events);
    // The "beyond" answer belongs to an optional table and cannot drive the main crossing.
    expect(v.advance('file',failed)).toBe(failed);
    const reset = v.advance('retry',failed)!;
    expect(reset).toMatchObject({ phase:'ready',events:[],cards:[],attempt:2,stale:[{ attempt:1, events:failed.events }] });
    expect(v.advance('inspect',failed)).toBe(reset);
    expect(h.current()).toBe(before);
    expect(v.advance('file',ready(v))?.phase).toBe('proven');
    expect(rows(h.current())).toMatchObject([{ attempt:2,fields }]);
  });

  it.each(['one-open','summary-only','stubs-only'])('keeps the detour but retries the hub after %s',async name => {
    const h = await toPass('DUAL'), v = passVisit(h)!, before = h.current();
    const atHub = cross(v);
    const failed = v.advance(boundary(name),atHub)!;
    expect(failed).toMatchObject({ phase:'failed',fields:null,stub:null,hub:sample('hub.' + name).expected.events });
    expect(v.advance('file',failed)).toBe(failed);
    const retry = v.advance('retry',failed)!;
    expect(retry).toMatchObject({ phase:'boundary',events:atHub.events,hub:[],attempt:2,stale:[{ hub:failed.hub }] });
    expect(h.current()).toBe(before);
    expect(v.advance(boundary(),failed)).toBe(retry);
    const proposal = boundary('reverse');
    proposal.configure.hubSummary = '10.20.0.0 255.255.0.0';
    expect(v.advance(proposal,retry)?.phase).toBe('compare');
    expect(v.advance('file',v.state)?.phase).toBe('proven');
    expect(rows(h.current())).toMatchObject([{ attempt:2,fields:stub },{ attempt:2,fields }]);
  });

  it('blocks malformed actions without grading them', async () => {
    const h = await toPass('DUAL'), v = passVisit(h)!;
    const current = v.advance('inspect',v.state)!;
    expect(v.advance({ ...detour(), query:undefined } as unknown as PassAnswers['detour'],current)).toBeNull();
    expect(v.state).toBe(current);
    const atHub = cross(v);
    expect(v.advance({ ...boundary(),retest:['probe'] },atHub)).toBeNull();
    expect(v.state).toBe(atHub);
    expect(rows(h.current())).toEqual([]);
  });

  it.each(['revoked','pending','departed','replaced','edited','refused','disposed'])('rejects a %s visit atomically',async issue => {
    const h = await toPass('DUAL');
    h.state.snapshot = structuredClone(h.current());
    const v = passVisit(h)!, before = ready(v);
    if (issue === 'revoked') h.state.allowed = false;
    if (issue === 'pending') expect(h.access.travel.begin({ kind:'walk',roomId:'spec007:W09' }).ok).toBe(true);
    if (issue === 'departed') { h.move('W09'); h.move('W11'); }
    if (issue === 'replaced') h.state.snapshot = structuredClone(h.current());
    if (issue === 'edited') Object.assign(segment(h.current()).choices['spec007:EW-B1']!,{ option:'Link-State' });
    if (issue === 'refused') h.state.refuse = true;
    if (issue === 'disposed') v.dispose();
    expect(v.advance('file',before)).toBeNull();
    expect(rows(h.current())).toEqual([]);
    expect(h.state.installs).toBe(4);
  });

  it('retires Eddie’s work on Return, then admits the other accord with no stub',async () => {
    const h = await toPass('DUAL'), v = passVisit(h)!;
    v.advance('file',ready(v));
    const image = h.current(), location = worldLocation(image)!.safeState;
    const preview = previewWildernessReplay(image,location,'return');
    if (!preview.ok) throw Error(preview.reason);
    expect(preview.retired).toContain(objective);
    const result = preview.decide(image,location,{ kind:'confirm',operationId:crypto.randomUUID(),segmentId:crypto.randomUUID() });
    if (!result.ok) throw Error(result.reason);
    const trip = await takePass(game(result.snapshot),null);
    expect(passVisit(trip)!.state.phase).toBe('unsigned');
    trip.move('W09');
    await takePass(trip,'Link-State');
    const next = passVisit(trip)!;
    expect(next.advance('file',ready(next))?.stub).toBeNull();
    expect(rows(trip.current())).toHaveLength(1);
    expect(rows(trip.current())[0]!.id).not.toBe(rows(image).at(-1)!.id);
    expect(trip.current().episodes.spec007.activeRun!.archivedSegments).toEqual([segment(image)]);
  });

  it('passes the two native readers over all eight journeys and rejects substitutions',async () => {
    const archive = JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-archive.json','utf8'));
    const images: WildernessSnapshot[] = [];
    for (const source of [undefined,city('span'),city('courier'),archive]) {
      for (const accord of ['Link-State','DUAL'] as const) {
        const h = await toPass(accord,source), v = passVisit(h)!, before = h.current();
        expect(v.advance('file',ready(v))?.phase).toBe('proven');
        const s = h.current();
        expect(s.episodes.spec001).toEqual(before.episodes.spec001);
        expect(s.episodes.spec002).toEqual(before.episodes.spec002);
        expect(s.outcomeHistory).toEqual(before.outcomeHistory);
        expect(s.episodes.spec007.collection).toEqual(before.episodes.spec007.collection);
        expect(s.episodes.spec007.archivedRuns).toEqual(before.episodes.spec007.archivedRuns);
        expect(s.episodes.spec007.activeRun!.origin).toEqual(before.episodes.spec007.activeRun!.origin);
        expect(s.player).toEqual(before.player);
        images.push(s);
      }
    }
    for (const s of images.slice()) {
      for (const patch of [{ fd:40 },{ feasible:'Z' },{ excluded:'Y' },{ variance2:['X','Z'] },
        { afterLoss:'Z' },{ queries:['Z'] }]) {
        const copy = structuredClone(s);
        Object.assign(rows(copy).at(-1)!.fields,patch);
        images.push(copy);
      }
      for (const patch of [{ staleReason:'retry' },{ sourceRoomId:'spec007:W10' },{ scope:'station' }]) {
        const copy = structuredClone(s);
        Object.assign(rows(copy).at(-1)!,patch);
        images.push(copy);
      }
      const other = structuredClone(s);
      Object.assign(segment(other).choices['spec007:EW-B1']!,{ option:rows(s).length === 2 ? 'Link-State' : 'DUAL' });
      images.push(other);
      if (rows(s).length === 2) {
        for (const patch of [{ spokes:['East'] },{ summary:'10.20.1.0/24' },{ gap:'C' },{ queriesToStubs:['West'] }]) {
          const copy = structuredClone(s);
          Object.assign(rows(copy)[0]!.fields,patch);
          images.push(copy);
        }
        const linked = structuredClone(s);
        Object.assign(rows(linked)[1]!,{ basisIds:[] });
        images.push(linked);
      }
    }
    const reader = createWildernessImageReader(), bytes = images.map(s => Buffer.from(JSON.stringify(s)));
    const codes = bytes.map(row => {
      const read = reader.readNative(row);
      return read.status === 'invalid' ? read.code : read.status;
    });
    expect(codes.slice(0,8)).toEqual(Array(8).fill('ready'));
    expect(codes.slice(8)).toHaveLength(100);
    expect(codes.slice(8)).not.toContain('ready');
    const out = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php',['-d','auto_prepend_file=','-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'],{ input:bytes.map(row => row.toString('base64')).join('\n') + '\n',
      encoding:'utf8',env:{ LANG:'C',LC_ALL:'C' },timeout:30_000 });
    expect(out.trim().split('\n').map(line => JSON.parse(line)[0])).toEqual(codes);
  },35_000);
});

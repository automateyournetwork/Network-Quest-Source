// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bazaarVisit, type BazaarVisit } from '../../../src/app/wilderness/bazaar-visit.ts';
import type { BgpAction } from '../../../src/domain/network/bgp.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { wildernessAtlasView } from '../../../src/ui/wilderness/atlas.ts';
import deck from '../../fixtures/spec007/T018/cases.json' with { type: 'json' };
import { toBazaar } from './bazaar-campaign.ts';
import { city, game, segment } from './road-campaign.ts';

const key = 'spec007:O13';
const rows = (s: WildernessSnapshot) => segment(s).journal.evidence.filter(e => e.subjectId === key);
const sample = (name: string) => deck.cases.find(c => c.id === 'NW13.' + name)!;
const move = (name: string) => structuredClone(sample(name).action) as BgpAction;
const journey = (repair = 'bazaar', fix = 'self') =>
  ['session.bad-peer', 'session.' + repair, 'reach.inherit', 'reach.' + fix, 'loop.reject'];
const expected = (nextHop: string) => ({ remoteAs:64496, state:'Established', nextHop, loop:'reject' });
const stages = ['diagnose','repair','inherit','resolve','loop'] as const;
function play(v: BazaarVisit, repair?: string, fix?: string) {
  v.advance('inspect', v.state);
  for (const name of journey(repair, fix)) v.advance(move(name), v.state);
  expect(v.state.phase).toBe('compare');
  return v.state;
}

describe('T125 · International Relations', () => {
  it('requires admitted W13, with no new locks between the Temples and either exit', async () => {
    expect(bazaarVisit(game())).toBeNull();
    const h = await toBazaar();
    const { proofs } = segment(h.current());
    expect(proofs['spec007:O04']).toBeTruthy();
    expect(proofs['spec007:O08']).toBeTruthy();
    for (const id of ['O09','O10','O11','O12']) expect(proofs['spec007:' + id]).toBeUndefined();
    const rooms = wildernessAtlasView(h.current())!.rooms;
    expect(rooms.find(r => r.roomId === 'spec007:W13')!.exits.map(e => [e.roomId,e.gate.open])).toEqual([
      ['spec007:W12',true], ['spec007:W14',true], ['spec007:W15',true]]);
    h.state.allowed = false;
    expect(h.access.visit('spec007:W13')).toBe(true);
    expect(bazaarVisit(h)).toBeNull();
  });

  it.each([['bazaar','self'],['bazaar','igp'],['passport','self'],['passport','igp']])(
    'requires all independent observations for %s / %s, then recalls one summary', async (repair, fix) => {
      const h = await toBazaar(), v = bazaarVisit(h)!, image = h.current(), original = JSON.stringify(image);
      const start = v.state;
      expect(v.advance(move('session.bazaar'),start)).toBe(start);
      const first = v.advance('inspect',start)!;
      expect(first.inspection?.events).toEqual(sample('session.bad-peer').expected.events.slice(0,-1));
      expect(first.inspection?.residual.credit).toBe('none');
      for (const [i,name] of journey(repair,fix).entries()) {
        const old = v.state, stage = stages[i]!;
        expect(old.phase).toBe(stage);
        expect(v.advance('file',old)).toBe(old);
        expect(v.advance(move('session.mixed'),old)).toBe(old);
        expect(v.advance(move('hops.direct'),old)).toBe(old);
        const next = v.advance(move(name),old)!;
        expect(next.readings[stage]?.events).toEqual(sample(name).expected.events);
        expect(next.readings[stage]?.residual.credit).toBe('core-evidence');
        expect(v.advance('file',old)).toBe(next);
        expect(h.current()).toBe(image);
      }
      const before = v.state, done = v.advance('file',before)!;
      expect(done).toMatchObject({ phase:'proven', fields:expected(fix) });
      expect(JSON.stringify(image)).toBe(original);
      const row = rows(h.current())[0]!;
      expect(row).toMatchObject({ kind:'proof', stepId:'field-13', attempt:1, modelId:'spec007:NW13',
        atMs:0, fields:expected(fix), staleReason:null, scope:'core', family:'ipv4', layer:3, roomId:'spec007:W13' });
      expect(segment(h.current()).proofs).toEqual({ ...segment(image).proofs, [key]:row.id });
      expect(v.advance('file',before)).toBe(done);
      for (const room of ['W12','W14','W15']) {
        h.move(room);
        h.move('W13','atlas');
        const again = bazaarVisit(h)!;
        expect(again.state).toMatchObject({ phase:'proven', fields:expected(fix), readings:{}, inspection:null });
        expect(again.advance('inspect',again.state)).toBe(again.state);
        expect(rows(h.current())).toEqual([row]);
      }
      expect(h.state.installs).toBe(3);
    });

  it.each([
    [0,move('session.wrong-layer')], [0,move('session.tcp-is-enough')],
    [1,{ ...move('session.bazaar'), setBRemoteAs:64499 }], [1,{ ...move('session.bazaar'), final:'Idle' }],
    [2,move('reach.rewrite')], [2,move('reach.already')], [3,{ ...move('reach.igp'), usable:false }],
    [4,move('loop.admit')],
  ] as const)('distinguishes an incorrect prediction at step %i and demands a fresh attempt', async (index, wrong) => {
    const h = await toBazaar(), v = bazaarVisit(h)!, image = h.current();
    v.advance('inspect',v.state);
    for (const name of journey().slice(0,index)) v.advance(move(name),v.state);
    const failed = v.advance(wrong,v.state)!;
    expect(failed.phase).toBe('failed');
    expect(failed.readings[stages[index]]?.outcome).toBe('rejected');
    expect(v.advance('file', failed)).toBe(failed);
    expect(h.current()).toBe(image);
    const reset = v.advance('retry',failed)!;
    expect(reset).toMatchObject({ phase:'ready', attempt:2, readings:{}, inspection:null,
      stale:[{ attempt:1, readings:failed.readings }] });
    expect(v.advance('file',failed)).toBe(reset);
    expect(v.advance('file',play(v))?.phase).toBe('proven');
    expect(rows(h.current())).toMatchObject([{ attempt:2,fields:expected('self') }]);
  });

  it('refuses malformed submissions without recording learner failures', async () => {
    const h = await toBazaar(), v = bazaarVisit(h)!;
    const state = v.advance('inspect',v.state)!;
    expect(v.advance({ type:'diagnose' } as BgpAction,state)).toBeNull();
    expect(v.state).toBe(state);
    expect(v.advance(move('session.bad-peer'),state)?.phase).toBe('repair');
    const before = v.state;
    expect(v.advance({ ...move('session.bazaar'), setBRemoteAs: 1 } as BgpAction,before)).toBeNull();
    expect(v.state).toBe(before);
    expect(rows(h.current())).toEqual([]);
  });

  it.each(['lost','pending','departed','replaced','edited','refused','disposed'])('fences %s work', async condition => {
    const h = await toBazaar();
    h.state.snapshot = structuredClone(h.current());
    const v = bazaarVisit(h)!, deciding = play(v);
    if (condition === 'lost') h.state.allowed = false;
    if (condition === 'pending') expect(h.access.travel.begin({ kind:'walk',roomId:'spec007:W14' }).ok).toBe(true);
    if (condition === 'departed') h.move('W14');
    if (condition === 'replaced') h.state.snapshot = structuredClone(h.current());
    if (condition === 'edited') Object.assign(segment(h.current()).journal,{ personalNotes:'A different dispatch' });
    if (condition === 'refused') h.state.refuse = true;
    if (condition === 'disposed') v.dispose();
    expect(v.advance('file',deciding)).toBeNull();
    expect(rows(h.current())).toEqual([]);
    expect(h.state.installs).toBe(2);
  });

  it('retires O13 at an Observatory return and earns independent evidence on revisit', async () => {
    const h = await toBazaar('DUAL'), v = bazaarVisit(h)!;
    v.advance('file',play(v));
    const s = h.current(), location = worldLocation(s)!.safeState;
    const preview = previewWildernessReplay(s,location,'return');
    if (!preview.ok) throw Error(preview.reason);
    expect(preview.retired).toContain(key);
    const returned = preview.decide(s,location,{ kind:'confirm',operationId:crypto.randomUUID(),segmentId:crypto.randomUUID() });
    if (!returned.ok) throw Error(returned.reason);
    const trip = game(returned.snapshot);
    trip.move('W13','atlas');
    const next = bazaarVisit(trip)!;
    expect(next.state.phase).toBe('ready');
    next.advance('file',play(next,'passport','igp'));
    expect(rows(trip.current())[0]!.id).not.toBe(rows(s)[0]!.id);
    expect(trip.current().episodes.spec007.activeRun!.archivedSegments).toEqual([segment(s)]);
  });

  it('admits earned proof on four origins, both accords and unsigned in both native readers', async () => {
    const archive = JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-archive.json','utf8'));
    const images: WildernessSnapshot[] = [];
    for (const source of [undefined,city('span'),city('courier'),archive]) {
      for (const accord of [null,'Link-State','DUAL'] as const) {
        for (const fix of ['self','igp']) {
          const h = await toBazaar(accord,source), v = bazaarVisit(h)!, before = h.current();
          expect(v.advance('file',play(v,fix === 'self' ? 'bazaar' : 'passport',fix))?.phase).toBe('proven');
          const s = h.current();
          expect(segment(s).choices).toEqual(segment(before).choices);
          expect(segment(s).choices['spec007:EW-B1']?.option ?? null).toBe(accord);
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
    }
    for (const image of images.slice()) for (const patch of [{ fields:{ remoteAs:64498 } },{ fields:{ state:'Idle' } },
      { fields:{ loop:'accept' } },{ fields:{ nextHop:'unresolved' } },{ staleReason:'retry' },
      { sourceRoomId:'spec007:W14' },{ scope:'station' }]) {
      const copy = structuredClone(image), row = rows(copy)[0]!;
      if ('fields' in patch) Object.assign(row.fields,patch.fields);
      else Object.assign(row,patch);
      images.push(copy);
    }
    const reader = createWildernessImageReader(), bytes = images.map(s => Buffer.from(JSON.stringify(s)));
    const codes = bytes.map(row => {
      const read = reader.readNative(row);
      return read.status === 'invalid' ? read.code : read.status;
    });
    expect(codes.slice(0,24)).toEqual(Array(24).fill('ready'));
    expect(codes.slice(24)).not.toContain('ready');
    const out = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php',['-d','auto_prepend_file=','-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'],{ input:bytes.map(row => row.toString('base64')).join('\n') + '\n',
      encoding:'utf8',env:{ LANG:'C',LC_ALL:'C' },timeout:30_000 });
    expect(out.trim().split('\n').map(line => JSON.parse(line)[0])).toEqual(codes);
  },40_000);
});

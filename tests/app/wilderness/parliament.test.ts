// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bazaarVisit } from '../../../src/app/wilderness/bazaar-visit.ts';
import { debates, mirrors, west } from '../../../src/app/wilderness/parliament-debate.ts';
import { parliamentVisit, type ParliamentVisit } from '../../../src/app/wilderness/parliament-visit.ts';
import { bgpCouncil, runBgpTrial, type BgpAction } from '../../../src/domain/network/bgp.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { wildernessAtlasView } from '../../../src/ui/wilderness/atlas.ts';
import deck from '../../fixtures/spec007/T018/cases.json' with { type:'json' };
import { toBazaar } from './bazaar-campaign.ts';
import { city, game, segment } from './road-campaign.ts';

const key = 'spec007:O14';
const rows = (s: WildernessSnapshot) => segment(s).journal.evidence.filter(e => e.subjectId === key);
const sample = (name: string) => deck.cases.find(c => c.id === 'NW14.' + name)!;
const move = (name: string) => structuredClone(sample(name).action) as BgpAction;
const expected = { selected:'Q',decisive:'localPref',origins:['Valid','Invalid','Invalid','NotFound'] };
const stages = ['choose','remove','origins'] as const;
const journey = ['treaty.prefer','treaty.removed','origin.table'];
const admit = async () => {
  const h = await toBazaar();
  h.move('W14');
  return h;
};
function play(v: ParliamentVisit) {
  v.advance('inspect',v.state);
  for (const name of journey) v.advance(move(name),v.state);
  expect(v.state.phase).toBe('compare');
  return v.state;
}

describe('T126 · The Long Way Is the Right Way', () => {
  it('allows arrival and both exits without an accord or an O13 proof', async () => {
    const h = await toBazaar();
    expect(parliamentVisit(h)).toBeNull();
    h.move('W14');
    expect(parliamentVisit(h)?.state.phase).toBe('ready');
    const { proofs } = segment(h.current());
    for (const id of ['O09','O10','O11','O12','O13']) expect(proofs['spec007:' + id]).toBeUndefined();
    const rooms = wildernessAtlasView(h.current())!.rooms;
    expect(rooms.find(r => r.roomId === 'spec007:W14')!.exits.map(e => [e.roomId,e.gate.open])).toEqual([
      ['spec007:W13',true], ['spec007:W16',true]]);
    h.state.allowed = false;
    expect(h.access.visit('spec007:W14')).toBe(true);
    expect(parliamentVisit(h)).toBeNull();
  });

  it.each([false,true])('requires the two ballots and four origins, then recalls only the proof · by neighbour %s', async address => {
    const h = await admit(), v = parliamentVisit(h)!, image = h.current(), original = JSON.stringify(image);
    const start = v.state;
    expect(v.advance(move('treaty.prefer'),start)).toBe(start);
    const first = v.advance('inspect',start)!;
    expect(first.inspection?.events).toEqual(sample('treaty.inspect').expected.events);
    expect(first.inspection?.residual.credit).toBe('none');
    for (const [i,name] of journey.entries()) {
      const old = v.state, stage = stages[i]!;
      expect(old.phase).toBe(stage);
      expect(v.advance('file',old)).toBe(old);
      expect(v.advance(move('reflect.client'),old)).toBe(old);
      expect(v.advance(move('preston.normal'),old)).toBe(old);
      const action: BgpAction = !address ? move(name) : i === 0 ? move('treaty.by-neighbor')
        : i === 1 ? { type:'remove-treaty',neighbor:'192.0.2.2',decisive:'asLength' }
        : { type:'label-origins',claims:{ outside:'NotFound',other:'Invalid',longer:'Invalid',match:'Valid' } };
      const next = v.advance(action,old)!;
      expect(next.readings[stage]?.events).toEqual(sample(name).expected.events);
      expect(next.readings[stage]?.residual.credit).toBe('core-evidence');
      expect(v.advance('file',old)).toBe(next);
      expect(h.current()).toBe(image);
    }
    const before = v.state, done = v.advance('file',before)!;
    expect(done).toMatchObject({ phase:'proven', fields:expected });
    expect(JSON.stringify(image)).toBe(original);
    const row = rows(h.current())[0]!;
    expect(row).toMatchObject({ kind:'proof', stepId:'field-14', attempt:1, modelId:'spec007:NW14',
      atMs:0, fields:expected, staleReason:null, scope:'core', family:'ipv4', layer:3, roomId:'spec007:W14' });
    expect(segment(h.current()).proofs).toEqual({ ...segment(image).proofs, [key]:row.id });
    expect(v.advance('file',before)).toBe(done);
    for (const room of ['W13','W16']) {
      h.move(room);
      h.move('W14','atlas');
      const again = parliamentVisit(h)!;
      expect(again.state).toMatchObject({ phase:'proven', fields:expected, readings:{}, inspection:null });
      expect(again.advance('inspect',again.state)).toBe(again.state);
      expect(rows(h.current())).toEqual([row]);
    }
    expect(h.state.installs).toBe(3);
  });

  it.each([
    [0,move('treaty.shortest')], [0,move('treaty.geography')], [0,{ type:'choose',path:'Q',decisive:'asLength' }],
    [1,move('treaty.removed-wrong')], [1,{ type:'remove-treaty',path:'P',decisive:'localPref' }],
    [2,move('origin.length')], [2,move('origin.wrong-as')], [2,move('origin.not-found')],
    [2,{type:'label-origins', claims:{match:'Invalid',longer:'Invalid',other:'Invalid',outside:'NotFound'}}],
  ] as const)('marks an incorrect prediction at step %i and requires new observations', async (index, wrong) => {
    const h = await admit(), v = parliamentVisit(h)!, image = h.current();
    v.advance('inspect',v.state);
    for (const name of journey.slice(0,index)) v.advance(move(name),v.state);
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
    expect(rows(h.current())).toMatchObject([{ attempt:2,fields:expected }]);
  });

  it('refuses malformed submissions without recording learner failures', async () => {
    const h = await admit(), v = parliamentVisit(h)!;
    v.advance('inspect',v.state);
    for (const name of journey) {
      const state = v.state, action = move(name);
      expect(v.advance({ type:action.type } as BgpAction,state)).toBeNull();
      expect(v.state).toBe(state);
      expect(v.advance(action,state)?.phase).not.toBe('failed');
    }
    expect(rows(h.current())).toEqual([]);
  });

  it.each(['lost','pending','departed','replaced','edited','refused','disposed'])('fences %s work', async condition => {
    const h = await admit();
    h.state.snapshot = structuredClone(h.current());
    const v = parliamentVisit(h)!, deciding = play(v);
    if (condition === 'lost') h.state.allowed = false;
    if (condition === 'pending') expect(h.access.travel.begin({ kind:'walk',roomId:'spec007:W16' }).ok).toBe(true);
    if (condition === 'departed') h.move('W16');
    if (condition === 'replaced') h.state.snapshot = structuredClone(h.current());
    if (condition === 'edited') Object.assign(segment(h.current()).journal,{ personalNotes:'A different dispatch' });
    if (condition === 'refused') h.state.refuse = true;
    if (condition === 'disposed') v.dispose();
    expect(v.advance('file',deciding)).toBeNull();
    expect(rows(h.current())).toEqual([]);
    expect(h.state.installs).toBe(2);
  });

  it('retires O14 at an Observatory return and earns independent evidence on revisit', async () => {
    const h = await toBazaar('DUAL');
    h.move('W14');
    const v = parliamentVisit(h)!;
    v.advance('file',play(v));
    const s = h.current(), location = worldLocation(s)!.safeState;
    const preview = previewWildernessReplay(s,location,'return');
    if (!preview.ok) throw Error(preview.reason);
    expect(preview.retired).toContain(key);
    const returned = preview.decide(s,location,{ kind:'confirm',operationId:crypto.randomUUID(),segmentId:crypto.randomUUID() });
    if (!returned.ok) throw Error(returned.reason);
    const trip = game(returned.snapshot);
    trip.move('W14','atlas');
    const next = parliamentVisit(trip)!;
    expect(next.state.phase).toBe('ready');
    next.advance('file',play(next));
    expect(rows(trip.current())[0]!.id).not.toBe(rows(s)[0]!.id);
    expect(trip.current().episodes.spec007.activeRun!.archivedSegments).toEqual([segment(s)]);
  });

  it('admits earned proof on four origins, both accords and unsigned in both native readers', async () => {
    const archive = JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-archive.json','utf8'));
    const images: WildernessSnapshot[] = [];
    for (const source of [undefined,city('span'),city('courier'),archive]) {
      for (const accord of [null,'Link-State','DUAL'] as const) {
        for (const visitBazaar of [false,true]) {
          const h = await toBazaar(accord,source);
          if (visitBazaar) {
            const visit = bazaarVisit(h)!;
            visit.advance('inspect',visit.state);
            for (const id of ['session.bad-peer','session.passport','reach.inherit','reach.igp','loop.reject']) {
              visit.advance(deck.cases.find(c => c.id === 'NW13.' + id)!.action as BgpAction,visit.state);
            }
            expect(visit.advance('file',visit.state)?.phase).toBe('proven');
            visit.dispose();
          }
          h.move('W14');
          const v = parliamentVisit(h)!, before = h.current();
          expect(v.advance('file',play(v))?.phase).toBe('proven');
          const s = h.current();
          expect(segment(s).proofs['spec007:O13']).toBe(segment(before).proofs['spec007:O13']);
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
    for (const image of images.slice()) for (const patch of [{ fields:{ selected:'P' } }, { fields:{ decisive:'asLength' } },
      { fields:{ origins:['Valid','Invalid','NotFound','Invalid'] } }, { fields:{ origins:expected.origins.slice(0,3) } },
      { staleReason:'retry' }, { sourceRoomId:'spec007:W13' },{ scope:'station' }]) {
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

describe('Parliament debate · isolated NW14 stations', () => {
  const names = ['step.reachable','step.weight','community.matched','step.local','community.tag-alone',
    'step.origin-igp','step.med','step.external','step.igp','step.oldest','step.cold','step.cluster','step.address',
    'step.skip-med','step.effective-id','step.same-speaker','step.origin-egp','step.validity',
    'preston.normal','preston.three-extra','preston.no-guarantee'];
  it('covers all thirteen comparisons and the scoped exceptions', () => {
    expect(debates).toHaveLength(names.length);
    expect(names.slice(0,13).map(name => (sample(name).action as {decisive:string}).decisive)).toEqual(bgpCouncil.decisionOrder);
    expect(new Set(debates.map(d => d.title)).size).toBe(names.length);
  });
  it.each(names)('matches %s and never returns field credit', name => {
    const { initial } = debates[names.indexOf(name)]!;
    expect(initial).toEqual(sample(name).initial);
    const result = runBgpTrial('council',initial,move(name));
    expect(result.events).toEqual(sample(name).expected.events);
    expect(result.residual.credit).toBe(name === 'preston.no-guarantee' ? 'none' : 'station-only');
    const action = move(name);
    if (!('path' in action)) throw Error('missing path');
    const wrong = runBgpTrial('council',initial,{ ...action,decisive:'geography' });
    expect(wrong).toMatchObject({ outcome:'rejected', residual:{ retry:true, saveChanged:false,credit:'none' } });
  });
  it('shows the recipients of each reflected route and the external confederation identity', () => {
    for (const [i,name] of ['reflect.client','reflect.nonclient','reflect.ordinary','reflect.cluster-loop'].entries()) {
      expect(mirrors[i]!.initial).toEqual(sample(name).initial);
      expect(runBgpTrial('reflector',mirrors[i]!.initial,move(name)).events).toEqual(sample(name).expected.events);
    }
    expect(west).toEqual(sample('confederation.identity').initial);
    for (const name of ['confederation.identity','confederation.member-leak']) {
      expect(runBgpTrial('crabs',west,move(name)).events).toEqual(sample(name).expected.events);
    }
  });
});

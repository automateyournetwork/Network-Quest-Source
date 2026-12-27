// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { councilVisit, type CouncilVisit } from '../../../src/app/wilderness/council-visit.ts';
import type { AreaAction } from '../../../src/domain/network/areas.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { wildernessAtlasView } from '../../../src/ui/wilderness/atlas.ts';
import deck from '../../fixtures/spec007/T015/cases.json' with { type: 'json' };
import { convene, toCouncil } from './council-campaign.ts';
import { city, game, segment } from './road-campaign.ts';

const objective = 'spec007:O10';
const rows = (s: WildernessSnapshot) => segment(s).journal.evidence.filter(e => e.subjectId === objective);
const sample = (name: string) => deck.cases.find(c => c.id === 'NW10.' + name)!;
const answer = (name: string) => structuredClone(sample(name).action) as Extract<AreaAction,
  { type: 'predict-roles' | 'place-routes' | 'summarize' }>;
const stub = { dr: ['R3','R3','R2','Bruno'], bdr: ['R2','R2','Bruno','R1'], area: 'stub',
  routes: ['local-router','local-lan','remote-network','stub-exit'] };
const abr = { from: 1, to: 0, summary: '10.20.0.0/16', gap: 'Null0' };
function play(v: CouncilVisit, alternate = false) {
  const steps = alternate ? ['election.by-id','area.stub-order','range.gap-first'] : ['election.timeline','area.stub','range.gaps'];
  v.advance('inspect',v.state);
  for (const name of steps.slice(0,v.accord === 'DUAL' ? 2 : 3)) v.advance(answer(name),v.state);
  expect(v.state.phase).toBe('compare');
  return v.state;
}

describe('T119 · The Council of Area Zero', () => {
  it('leaves walks open before signing, awards nothing and refuses scenic play', async () => {
    expect(councilVisit(game())).toBeNull();
    const h = await toCouncil(null), v = councilVisit(h)!, image = h.current();
    const room = wildernessAtlasView(image)!.rooms.find(r => r.roomId === 'spec007:W10')!;
    expect(room.exits.map(e => [e.roomId,e.gate.open])).toEqual([['spec007:W09',true],['spec007:W12',true]]);
    expect(v.accord).toBeNull();
    expect(v.state.phase).toBe('unsigned');
    for (const step of ['inspect',answer('election.timeline'),answer('area.stub'),answer('range.gaps'),'file'] as const) {
      const state = v.state;
      expect(v.advance(step,state)).toBe(state);
    }
    expect(h.current()).toBe(image);
    h.move('W12'); h.move('W10');
    h.state.allowed = false;
    expect(h.access.visit('spec007:W10')).toBe(true);
    expect(councilVisit(h)).toBeNull();
  });

  it.each(['DUAL','Link-State'] as const)('files actual events on %s once and reads the same evidence after walking', async accord => {
    const h = await toCouncil(accord), image = h.current(), bytes = JSON.stringify(image);
    const v = councilVisit(h)!, ready = v.state, link = accord === 'Link-State';
    expect(v.accord).toBe(accord);
    expect(v.advance(answer('election.timeline'),ready)).toBe(ready);
    expect(v.advance('inspect',ready)?.phase).toBe('election');
    expect(v.state.inspection!.events).toEqual(sample('election.look').expected.events);
    expect(v.advance('file',ready)).toBe(v.state);
    const a = answer('election.timeline');
    expect(v.advance(a,v.state)?.phase).toBe('filter');
    Object.assign(a,answer('election.preemption'));
    expect(v.state.trace!.election.events).toEqual(sample('election.timeline').expected.events);
    expect(v.state.trace!.filter).toBeNull();
    const filter = v.state;
    expect(v.advance(answer('range.gaps'),filter)).toBe(filter);
    expect(v.advance(answer('area.stub'),filter)?.phase).toBe(link ? 'summary' : 'compare');
    expect(v.state.trace!.filter!.events).toEqual(sample('area.stub').expected.events);
    const before = v.state;
    if (link) {
      expect(v.advance('file',before)).toBe(before);
      expect(v.advance(answer('range.gaps'),before)?.phase).toBe('compare');
      expect(v.state.trace!.summary!.events).toEqual(sample('range.gaps').expected.events);
    } else {
      expect(v.advance(answer('range.gaps'),before)).toBe(before);
      expect(v.state.trace!.summary).toBeNull();
    }
    expect(h.current()).toBe(image);
    const comparison = v.state, final = v.advance('file',comparison)!;
    expect(final).toMatchObject({ phase:'proven', fields:stub, abr:link ? abr : null });
    const s = h.current(), data = rows(s);
    expect(data).toHaveLength(link ? 2 : 1);
    if (link) expect(data[0]).toMatchObject({ kind:'observed',stepId:'abr-summary',fields:abr,basisIds:[],attempt:1 });
    expect(data.at(-1)).toMatchObject({ kind:'proof',stepId:'field-10',fields:stub,attempt:1, modelId:'spec007:NW10',
      basisIds:link ? [data[0]!.id] : [], staleReason:null, roomId:'spec007:W10',atMs:0 });
    expect(segment(s).proofs).toEqual({ ...segment(image).proofs, [objective]:data.at(-1)!.id });
    expect(segment(s).choices).toEqual(segment(image).choices);
    expect(JSON.stringify(image)).toBe(bytes);
    expect(v.advance('file',comparison)).toBe(final);
    h.move('W12'); h.move('W10','atlas');
    const again = councilVisit(h)!;
    expect(again.state).toMatchObject({ phase:'proven', fields:stub, abr:link ? abr : null, trace:null });
    expect(again.advance('retry',again.state)).toBe(again.state);
    expect(rows(h.current())).toEqual(data);
    expect(h.state.installs).toBe(5);
  });

  it.each([
    ['election.preemption','incumbents-retained'], ['election.ineligible','priority-zero'],
    ['election.skipped-backup','backup-promoted-first'], ['area.leak','external-information-leaked'],
    ['area.lost-default','default-summary-lost'], ['area.total','incorrect-map'],
    ['range.no-discard','gap-loops'], ['range.overreach','specific-routes-win'],
  ])('keeps %s local and stale on retry', async (name, reason) => {
    const h = await toCouncil('Link-State'), v = councilVisit(h)!, original = h.current();
    v.advance('inspect',v.state);
    if (!name.startsWith('election')) v.advance(answer('election.timeline'),v.state);
    if (name.startsWith('range')) v.advance(answer('area.stub'),v.state);
    const failed = v.advance(answer(name),v.state)!;
    expect(failed).toMatchObject({ phase:'failed',reason,fields:null,abr:null });
    expect(v.advance('file',failed)).toBe(failed);
    expect(h.current()).toBe(original);
    const reset = v.advance('retry',failed)!;
    expect(reset).toMatchObject({ phase:'ready',attempt:2,trace:null,inspection:null,
      stale:[{ attempt:1, reason, trace:failed.trace }] });
    expect(v.advance('inspect',failed)).toBe(reset);
    expect(v.advance('file',play(v,true))?.phase).toBe('proven');
    expect(rows(h.current())).toMatchObject([{ attempt:2, fields:abr },{ attempt:2, fields:stub }]);
  });

  it('refuses malformed inputs without scoring or taking a retry', async () => {
    const h = await toCouncil('Link-State'), v = councilVisit(h)!;
    for (const name of ['election.timeline','area.stub','range.gaps']) {
      if (v.state.phase === 'ready') v.advance('inspect',v.state);
      const previous = v.state;
      const malformed = { ...answer(name), extra:true };
      expect(v.advance(malformed,previous)).toBeNull();
      expect(v.state).toBe(previous);
      v.advance(answer(name),previous);
    }
    expect(rows(h.current())).toEqual([]);
  });

  it.each(['lost','pending','departed','replaced','edited','refused','disposed'])('fences %s work before both writes', async condition => {
    const h = await toCouncil('Link-State');
    h.state.snapshot = structuredClone(h.current());
    const v = councilVisit(h)!, before = play(v);
    if (condition === 'lost') h.state.allowed = false;
    if (condition === 'pending') expect(h.access.travel.begin({ kind:'walk',roomId:'spec007:W09' }).ok).toBe(true);
    if (condition === 'departed') h.move('W09');
    if (condition === 'replaced') h.state.snapshot = structuredClone(h.current());
    if (condition === 'edited') Object.assign(segment(h.current()).choices['spec007:EW-B1']!, { option:'DUAL' });
    if (condition === 'refused') h.state.refuse = true;
    if (condition === 'disposed') v.dispose();
    expect(v.advance('file',before)).toBeNull();
    expect(rows(h.current())).toEqual([]);
    expect(h.state.installs).toBe(4);
  });

  it('retires the ABR job and requires a fresh election on the new segment', async () => {
    const h = await toCouncil('Link-State'), v = councilVisit(h)!;
    v.advance('file',play(v));
    const s = h.current(), location = worldLocation(s)!.safeState;
    const preview = previewWildernessReplay(s,location,'return');
    if (!preview.ok) throw Error(preview.reason);
    expect(preview.retired).toContain(objective);
    const result = preview.decide(s,location,{ kind:'confirm',operationId:crypto.randomUUID(),segmentId:crypto.randomUUID() });
    if (!result.ok) throw Error(result.reason);
    const trip = await convene(game(result.snapshot),null);
    expect(councilVisit(trip)!.state.phase).toBe('unsigned');
    trip.move('W09');
    await convene(trip,'DUAL');
    const next = councilVisit(trip)!;
    expect(next.advance('file',play(next))?.abr).toBeNull();
    expect(rows(trip.current())).toHaveLength(1);
    expect(rows(trip.current())[0]!.id).not.toBe(rows(s).at(-1)!.id);
    expect(trip.current().episodes.spec007.activeRun!.archivedSegments).toEqual([segment(s)]);
  });

  it('admits earned records across four origins on both accords and rejects altered evidence with both native readers', async () => {
    const archive = JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-archive.json','utf8'));
    const images: WildernessSnapshot[] = [];
    for (const source of [undefined,city('span'),city('courier'),archive]) {
      for (const option of ['Link-State','DUAL'] as const) {
        const h = await toCouncil(option,source), v = councilVisit(h)!, before = h.current();
        expect(v.advance('file',play(v,true))?.phase).toBe('proven');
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
      for (const patch of [{ dr:['R3','Bruno','R2','Bruno'] },{ bdr:['R2','R2','Dora','R1'] },
        { area:'normal' },{ routes:[...stub.routes,'outside-route'] }]) {
        const copy = structuredClone(s);
        Object.assign(rows(copy).at(-1)!.fields, patch);
        images.push(copy);
      }
      for (const patch of [{ staleReason:'retry' },{ sourceRoomId:'spec007:W11' },{ scope:'station' }]) {
        const copy = structuredClone(s);
        Object.assign(rows(copy).at(-1)!, patch);
        images.push(copy);
      }
      const other = structuredClone(s);
      Object.assign(segment(other).choices['spec007:EW-B1']!, { option: rows(s).length === 2 ? 'DUAL' : 'Link-State' });
      images.push(other);
      if (rows(s).length === 2) {
        for (const patch of [{ from:0 },{ to:1 },{ summary:'10.20.1.0/24' },{ gap:'Backbone' }]) {
          const copy = structuredClone(s);
          Object.assign(rows(copy)[0]!.fields, patch);
          images.push(copy);
        }
        const linked = structuredClone(s);
        Object.assign(rows(linked)[1]!, { basisIds:[] });
        images.push(linked);
      }
    }
    const reader = createWildernessImageReader(), bytes = images.map(s => Buffer.from(JSON.stringify(s)));
    const codes = bytes.map(row => {
      const read = reader.readNative(row);
      return read.status === 'invalid' ? read.code : read.status;
    });
    expect(codes.slice(0,8)).toEqual(Array(8).fill('ready'));
    expect(codes.slice(8)).not.toContain('ready');
    const out = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d','auto_prepend_file=', '-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'], { input: bytes.map(row => row.toString('base64')).join('\n') + '\n',
      encoding: 'utf8', env: { LANG: 'C', LC_ALL: 'C' }, timeout: 30_000 });
    expect(out.trim().split('\n').map(line => JSON.parse(line)[0])).toEqual(codes);
  }, 35_000);
});

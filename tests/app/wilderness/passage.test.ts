// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { passageVisit, type PassageVisit } from '../../../src/app/wilderness/passage-visit.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { wildernessAtlasView } from '../../../src/ui/wilderness/atlas.ts';
import deck from '../../fixtures/spec007/T021/cases.json' with { type: 'json' };
import { passageHost } from './passage-campaign.ts';
import { toPass } from './pass-campaign.ts';
import { game, segment } from './road-campaign.ts';

const room = 'spec007:W17', objective = 'spec007:O17';
const proof = { gre:'up', innerMtu:1476, confidentiality:false, portalProtocol:41 };
const rows = (s:WildernessSnapshot) => segment(s).journal.evidence.filter(e => e.subjectId === objective);
const roads = (s:WildernessSnapshot) => wildernessAtlasView(s)!.rooms.find(r => r.roomId === room)!.exits;
const trace = (name:string) => deck.cases.find(c => c.id === 'NW17.passage.' + name)!.expected.events;
const answer = { type:'explain', greExposesContents:true, requiresConfidentiality:true, portalProtocol:41 } as const;
const send = (v:PassageVisit, bytes:number) => v.advance({ type:'send',bytes },v.state);
function file(v:PassageVisit, bytes = 1400) {
  send(v,bytes);
  v.advance(answer,v.state);
  return v.advance('file',v.state);
}

describe('T132 · The Secret Passage', () => {
  it('requires the current playable room and leaves both non-Dominion roads open', () => {
    expect(passageVisit(game())).toBeNull();
    const h = passageHost();
    expect(roads(h.current()).map(e => [e.roomId,e.gate.open])).toEqual([
      ['spec007:W15',true],['spec007:W18',true],['spec007:W19',false],
    ]);
    expect(() => h.move('W19')).toThrow(/O17/);
    h.state.allowed = false;
    expect(passageVisit(h)).toBeNull();
  });
  it.each([68,69,1301,1400,1475,1476])('carries the chosen %i bytes, measures the maximum separately, and opens W19 only on filing', bytes => {
    const h = passageHost(), v = passageVisit(h)!, s = h.current(), initial = v.state;
    expect(initial.phase).toBe('ready');
    expect(v.advance(answer,initial)).toBe(initial);
    const song = send(v,bytes)!;
    expect(song).toMatchObject({ phase:'song',bytes,events:[
      { type:'gre.up',configuredMtu:bytes },{ type:'limit.compared', requestedOuterBytes:bytes+24,pathIpMtu:1500 },
      { type:'gre.carried',innerBytes:bytes,outerBytes:bytes+24 },{ type:'song.overheard' },
    ] });
    expect(v.advance('file',song)).toBe(song);
    expect(v.advance(answer,initial)).toBe(song);
    expect(v.advance(answer,{ ...song })).toBe(song);
    const proposal = { ...answer };
    const compared = v.advance(proposal,song)!;
    Object.assign(proposal,{ portalProtocol:47 });
    expect(compared.phase).toBe('compare');
    if (bytes === 1400 || bytes === 1476) expect(compared.events).toEqual(trace(bytes === 1400 ? 'margin':'fit'));
    expect(compared.events.slice(-3)).toMatchObject([
      { type:'portal.wrapped',protocol:41,innerBytes:1280,outerBytes:1300 },{ type:'portal.unwrapped',innerBytes:1280 },
      { type:'passage.open',room:'spec007:W19' },
    ]);
    expect(h.current()).toBe(s);
    expect(() => h.move('W19')).toThrow(/O17/);
    expect(v.advance('file',compared)).toMatchObject({ phase:'proven',bytes,fields:proof });
    expect(v.advance('file',compared)).toBe(v.state);
    const result = h.current(), [issued] = rows(result);
    expect(rows(result)).toMatchObject([{ roomId:room,subjectId:objective,layer:3,family:'ipv4',route:'field',
      scope:'core',stepId:'field-17',fields:proof,attempt:1,kind:'proof' }]);
    expect(segment(result).proofs).toEqual({ ...segment(s).proofs,[objective]:issued!.id });
    expect(roads(result).every(e => e.gate.open)).toBe(true);
    v.dispose();
    h.move('W19');
    h.move('W17');
    h.move('W18');
    h.move('W17','atlas');
    const back = passageVisit(h)!;
    expect(back.state).toMatchObject({ phase:'proven', events:[], fields:proof, bytes:null });
    expect(file(back)).toBe(back.state);
    expect(rows(h.current())).toEqual([issued]);
    expect(h.state.installs).toBe(3);
  });
  it.each([
    ['one-over',1477,true,true,41],['up-only',1500,true,true,41],['plain',1476,false,true,41],
    ['plain',1476,true,false,41],['plain',1476,false,false,41],['wrong-portal',1476,true,true,47],
    ['wrong-portal',1476,true,true,50],
  ] as const)('keeps %s open for a new attempt (%i bytes, %s, %s, protocol %i)', (name,bytes,greExposesContents,requiresConfidentiality,portalProtocol) => {
    const h = passageHost(), v = passageVisit(h)!, s = h.current();
    send(v,bytes);
    const failed = v.advance({ type:'explain',greExposesContents,requiresConfidentiality,portalProtocol },v.state)!;
    expect(failed.phase).toBe('failed');
    expect(failed.events).toEqual(trace(name));
    expect(v.advance('file',failed)).toBe(failed);
    expect(h.current()).toBe(s);
    expect(() => h.move('W19')).toThrow(/O17/);
    expect(v.advance('retry',failed)).toMatchObject({ phase:'ready',attempt:2,events:[],bytes:null,
      stale:[{ attempt:1,bytes,events:failed.events }] });
    expect(file(v)).toMatchObject({ phase:'proven',fields:proof });
    expect(rows(h.current())).toMatchObject([{ attempt:2,fields:proof }]);
  });
  it('keeps unsupported input out of the attempt count', () => {
    const h = passageHost(), v = passageVisit(h)!, s = h.current();
    for (const n of [67,1501,NaN,100.1]) expect(send(v,n)).toBeNull();
    expect(v.state.phase).toBe('ready');
    const song = send(v,1400)!;
    expect(v.advance({ ...answer,portalProtocol:256 },song)).toBeNull();
    expect(v.advance({ ...answer,requiresConfidentiality:'true' as unknown as boolean },song)).toBeNull();
    expect(v.state).toBe(song);
    expect(h.current()).toBe(s);
  });
  it.each(['access','replaced','moved','pending','edited','refused','disposed'])('fences %s after a successful test', condition => {
    const h = passageHost();
    h.state.snapshot = structuredClone(h.current());
    const v = passageVisit(h)!;
    send(v,1476);
    v.advance(answer,v.state);
    if (condition === 'access') h.state.allowed = false;
    if (condition === 'replaced') h.state.snapshot = structuredClone(h.current());
    if (condition === 'moved') h.move('W15');
    if (condition === 'pending') expect(h.access.travel.begin({ kind:'walk',roomId:'spec007:W18' }).ok).toBe(true);
    if (condition === 'edited') Object.assign(segment(h.current()).journal,{ personalNotes:'changed' });
    if (condition === 'refused') h.state.refuse = true;
    if (condition === 'disposed') v.dispose();
    expect(v.advance('file',v.state)).toBeNull();
    expect(rows(h.current())).toEqual([]);
    expect(h.state.installs).toBe(2);
  });
  it.each(['Link-State','DUAL'] as const)('closes the discovered road again on %s Return', async option => {
    const h = await toPass(option);
    for (const id of ['W12','W13','W15','W17']) h.move(id);
    const v = passageVisit(h)!;
    expect(file(v)?.phase).toBe('proven');
    v.dispose();
    h.move('W19'); h.move('W17');
    const s = h.current(), activity = worldLocation(s)!.safeState;
    const replay = previewWildernessReplay(s,activity,'return');
    if (!replay.ok) throw Error(replay.reason);
    expect(replay.retired).toContain(objective);
    const next = replay.decide(s,activity,{ kind:'confirm',operationId:crypto.randomUUID(),segmentId:crypto.randomUUID() });
    if (!next.ok) throw Error(next.reason);
    const again = game(next.snapshot);
    again.move('W17','atlas');
    expect(() => again.move('W19','atlas')).toThrow(/O17/);
    expect(passageVisit(again)!.state.phase).toBe('ready');
    expect(rows(again.current())).toEqual([]);
    expect(again.current().episodes.spec007.activeRun!.archivedSegments).toEqual([segment(s)]);
  });
  it('admits earned observations and rejects tampering through both native readers', () => {
    const archive = JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-archive.json','utf8'));
    const images: WildernessSnapshot[] = [];
    for (const source of [undefined,'span','courier',archive]) {
      const h = passageHost(source), v = passageVisit(h)!, start = h.current();
      expect(file(v,source ? 1400 : 1476)?.phase).toBe('proven');
      const earned = h.current();
      expect(earned.episodes.spec001).toEqual(start.episodes.spec001);
      expect(earned.episodes.spec002).toEqual(start.episodes.spec002);
      expect(earned.player).toEqual(start.player);
      expect(earned.outcomeHistory).toEqual(start.outcomeHistory);
      expect(segment(earned).choices).toEqual(segment(start).choices);
      images.push(earned);
    }
    for (const earned of images.slice()) for (const patch of [
      {fields:{gre:'down'}},{fields:{innerMtu:1400}},{fields:{innerMtu:1477}},{fields:{confidentiality:true}},
      {fields:{portalProtocol:47}},{fields:{testBytes:1476}},{family:'ipv6'},{scope:'station'},{stepId:'portal'},
      {roomId:'spec007:W19'},{subjectId:'spec007:X6'},{staleReason:'retry'},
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

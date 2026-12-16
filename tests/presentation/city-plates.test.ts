// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe,it,expect } from 'vitest';
import book from '../../assets-src/spec002/images/illustrations.json';
import plan from '../../assets-src/spec002/asset-manifest.json';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { readCanopy, type CanopyReading } from '../../src/state/canopy-reading';
import { residents } from '../../src/state/city-companions';
import type { CampaignState } from '../../src/state/types';
import { cityPlates } from '../../src/ui/city-plate-readings';
import { speakerPortrait } from '../../src/ui/resident-portraits';
import { active, boundHall, move, reader, walk } from '../state/hall-walk';
import example from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';

const proposed = plan.assets.filter(a=>a.batch==='T120');
const hash = (path: string)=>createHash('sha256').update(readFileSync(path)).digest('hex');

function visit(code: string) {
  const state = structuredClone(example as unknown as CampaignState);
  const run = state.episodes.spec002.activeRun;
  const roomId = 'spec002:'+code;
  return createGuestCityVisit({ ...state, episodes:{ ...state.episodes, spec002:{ archivedRuns:[],activeRun:{
    ...run,roomId,safePositionId:roomId+'.entry',safeState:'safe-preparation',configurationRevision:1,
    choices:{'IC-B1':null,'IC-B2':null},issuedInventory:[],flags:{},completedObjectiveIds:[],completedQuestIds:[],dialogueEffectIds:[],
    journal:{ ...run.journal,mapRoomIds:[roomId],evidence:[],assistance:[],factIds:[] },
  } } } });
}

function pages(v: ReturnType<typeof visit>, view = readCanopy('span',0)) {
  const read = () => cityPlates(v.capture(),{instruments:v.instruments,canopy:()=>({view,field:false})});
  const before = structuredClone(v.capture());
  const pair = read();
  expect(read()).toEqual(pair);
  expect(v.capture()).toEqual(before);
  return pair;
}
function words(v: ReturnType<typeof visit>, view?: CanopyReading) {
  return JSON.stringify(pages(v,view));
}

describe('T120 · illustrated Compendium',()=>{
  it('binds the frozen 49 placements and unique generations to the distributed files',()=>{
    expect(book.inventory.sha256).toBe(hash(book.inventory.path));
    expect(book.canopy.sha256).toBe(hash(book.canopy.path));
    expect(book.assets.map(a=>a.assetId)).toEqual(proposed.map(a=>a.assetId));
    expect(book.assets).toHaveLength(49);
    for (const keys of [book.assets.map(a=>a.eventId), book.assets.map(a=>a.original.sha256),
      book.assets.map(a=>a.output.sha256), book.assets.map(a=>a.runtime.slot)]) expect(new Set(keys).size).toBe(49);
    for (const [i,a] of book.assets.entries()) {
      const row = proposed[i]!;
      expect([a.roomId,a.title,a.original.path,a.output.path,a.runtime.placement])
        .toEqual([row.roomId,row.title,row.source,row.export,row.use]);
      for (const file of [a.original,a.request,a.receipt,a.output]) expect(hash(file.path)).toBe(file.sha256);
      expect(JSON.parse(readFileSync(a.receipt.path,'utf8')).eventId).toBe(a.eventId);
      expect(a.original.width*a.output.height).toBe(a.original.height*a.output.width);
      expect(a.output.width).toBe(a.kind==='portrait'?384:576);
      expect(a.output.height).toBe(384);
    }
    expect(book.assets.filter(a=>a.eventId.startsWith('T063-'))).toHaveLength(2);
    expect(book.assets.some(a=>a.eventId===book.rejected[0]!.eventId)).toBe(false);
  });
  it('maps all 25 people including the Tree and the Switchmaster to their own speaker and resident entry',()=>{
    expect(residents).toHaveLength(25);
    for (const person of residents) {
      const art=book.assets.find(a=>'residentId' in a && a.residentId===person.id);
      expect(art).toMatchObject({kind:'portrait',compendiumRoomId:person.roomId});
      expect(speakerPortrait(person.name,'old')).toBe(import.meta.env.BASE_URL+art!.output.path.slice(7));
    }
    expect(speakerPortrait('Photon the Firefly','original')).toBe('original');
  });
  for (const full of plan.batches.T120.rooms) it(full+' opens only the two local leaves without writing a fact, hint or choice',()=>{
    const code=full.slice(-3);
    const expected=proposed.filter(a=>a.roomId===full && a.kind==='illustration');
    expect(pages(visit(code)).map(p=>[p.title,'public/assets/spec002/images/illustrations/'+code+'/'+p.slug+'.webp']))
      .toEqual(expected.map(a=>[a.title,a.export]));
  });
  it('keeps retired carrier and fresh measurements separate, including the intact and nicked receivers',()=>{
    const v=visit('C01'), t=v.instruments.ticket;
    expect(pages(v)[0].labels).toEqual(['—','—']);
    t.lookCarrier(); t.configure('repaired');
    expect(words(v)).toContain('Down · stale');
    expect(pages(v)[0].labels).toEqual(['—','—']);
    t.measure(); t.lookCarrier();
    expect(pages(v)[0].labels).toEqual(['PASS','UP']);
    move(v,'C02');
    expect(words(v)).not.toContain('F2 A2 5E 6B');
    t.loadStrip(); t.send('intact'); t.send('damaged');
    expect(words(v)).toContain('F2 A2 5E 6B / F2 A2 5E 6B · accept');
    expect(words(v)).toContain(' · drop');
    t.retry();
    expect(words(v)).not.toContain('F2 A2 5E 6B');
  });
  it('binds eight type cells and reveals the two drawer labels only after B moves',()=>{
    const v=visit('C03'), {clerk}=v.instruments;
    expect(pages(v)[0].labels?.join('')).toBe('00000000');
    clerk.choose('station-move'); clerk.turn(1);
    expect(pages(v)[1].labels).toEqual(['—','—']);
    clerk.turn(1);
    expect(pages(v)[1].labels).toEqual(['p2','p6']);
    expect(words(v)).not.toContain('Copy observed');
    clerk.turn(1);
    expect(words(v)).not.toContain('Copy observed');
    clerk.turn(1);
    expect(words(v)).toContain('Copy observed on p3');
  });
  it('does not leak the local MAC from an unanswered request or mistake a remote address for a local recipient',()=>{
    const v=visit('C04'), {quay}=v.instruments;
    expect(quay.load('remote','miss','00:00:00:00:00:00')).toBe(true);
    expect(quay.ask('ff:ff:ff:ff:ff:ff','192.0.2.1')).toBe(true);
    expect(words(v)).not.toContain('00:00:5e:00:53:01');
    expect(quay.listen()).toBe(true);
    expect(words(v)).toContain('192.0.2.1 → 00:00:5e:00:53:01');
    expect(words(v)).toContain('No IPv4 frame observed');
    expect(quay.stamp('00:00:5e:00:53:01','198.51.100.7')).toBe(true);
    expect(words(v)).toContain('198.51.100.7');
    expect(words(v)).not.toContain('No IPv4 frame observed');
  });
  it('keeps phone and rack separate and the unread trunk ends closed',()=>{
    const v=visit('C05'), {dyers,loom}=v.instruments;
    const phone=pages(v)[1];
    dyers.adjust('keys'); dyers.send();
    expect(pages(v)[1]).toEqual(phone);
    expect(dyers.file('1','0')).toBe(true);
    move(v,'C06');
    expect(pages(v)[1].labels).toEqual(['—','—']);
    loom.read('west');
    expect(pages(v)[1].labels).toEqual(['99','—']);
    loom.read('east'); loom.send();
    expect(pages(v)[0].reverse).toContain('000000010100');
    expect(pages(v)[1].labels).toEqual(['99','99']);
  });
  it('shows no signed assignment to visitors or span seal on the courier path',()=>{
    expect(words(visit('C07'))).toContain('No signed assignment');
    for (const path of ['span-works','courier-escort'] as const) {
      const v=walk(path);
      move(v,'C09','C07');
      expect(words(v).includes('Alder A2 ↔ Cedar C1')).toBe(path==='span-works');
    }
  });
  it('requires a beacon, register, policy and W1 independently',()=>{
    const v=visit('C08'), {aviary}=v.instruments;
    aviary.choose('east-delivery');
    expect(pages(v)[0].labels).toEqual(['AP','11']);
    expect(pages(v)[0].marks).toEqual(['Access point','Swift · 11']);
    expect(words(v)).not.toContain('Iron Post →');
    aviary.read('beacons'); aviary.read('register');
    expect(words(v)).not.toContain('Iron Post →');
    aviary.read('policy');
    expect(words(v)).toContain('Iron Post →');
    expect(words(v)).not.toContain('desk/W1');
    aviary.queue();
    expect(words(v)).toContain('desk/W1');
    aviary.choose('no-association');
    expect(words(v)).not.toContain('desk/W1');
  });
  it('labels earlier BPDUs during a loss and waits for the return path',()=>{
    const v=visit('C09');
    expect(pages(v)[0].marks).toEqual(['B2','→','C2']);
    expect(words(v,readCanopy('span',1))).toContain('earlier · stale');
    for(const step of [0,1,2,3,4]) expect(words(v,readCanopy('span',step)).includes('Reply confirmed at C3')).toBe(step===4);
    const crossed=readCanopy('crossed',0);
    expect(pages(v,crossed)[0].marks).not.toContain('B2');
  });
  it('keeps member, logical link, desk and optical measurements on their own tickets',()=>{
    const v=visit('C10'), {ferry}=v.instruments;
    ferry.inspect(1);
    expect(words(v)).not.toContain('Mb/s nominal');
    ferry.inspect(2);
    expect(words(v)).toContain('Mb/s nominal');
    expect(words(v)).not.toContain('of 3 marks');
    ferry.inspect(3);
    expect(words(v)).toContain('of 3 marks');
    const o=ferry.optical;
    expect(o.issue('local-station','rejoined')).toBe(true);
    expect(o.inspect() && o.measure() && o.send()).toBe(true);
    expect(words(v)).toContain('desk/F2');
    expect(o.issue('local-station','rejoined')).toBe(true);
    expect(words(v)).not.toContain('desk/F2');
    expect(words(v)).toContain('dBm · stale');
  });
  for (const crew of ['span-works','courier-escort'] as const) for (const shutdown of [true,false]) {
    it(crew+' · '+(shutdown?'isolated':'service')+' holds the verdict until signature and rechecks the local receipt',()=>{
      const v=boundHall(crew), incident=reader(v).incident, span=crew==='span-works';
      expect(words(v)).not.toMatch(/IC-E[123]|C3 → C5/);
      incident.send();
      expect(words(v)).toContain('C3 → C5');
      expect(words(v)).toContain('1 copy of this broadcast');
      const repair=shutdown?null:'spare-jack';
      if (repair) {
        expect(incident.change(repair)).toBe(true);
        expect(words(v)).not.toContain('C3 → C5');
        if (span) expect(incident.span.install()).toBe(true);
        expect(incident.send()).toBe(true);
        if (span) expect(incident.span.rehearse() && incident.span.converge() && incident.span.send()).toBe(true);
      }
      expect(words(v)).not.toMatch(/IC-E[123]/);
      const choice=shutdown?'IC-E3':span?'IC-E1':'IC-E2';
      const review=v.reviewSignature(choice,repair)!;
      expect(review.beginWarning() && review.confirm() && v.continueVerdict()).toBe(true);
      expect(words(v)).toContain(choice);
      move(v,'C12');
      expect(words(v)).not.toContain('Gateway received locally');
      expect(v.postern().send()).toBe(!shutdown);
      expect(words(v).includes('Gateway received locally')).toBe(!shutdown);
      expect(words(v).includes('198.51.100.7')).toBe(!shutdown);
      expect(active(v).completedObjectiveIds).toHaveLength(7);
    });
  }
});

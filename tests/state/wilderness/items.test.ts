// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import book from '../../../content/spec007/items.json' with { type:'json' };
import catalog from '../../../content/spec007/catalog.json' with { type:'json' };
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { validWildernessItems } from '../../../src/state/wilderness/items.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { beginX3 } from '../../../src/state/wilderness/tickets/X3.ts';
import { beginX7 } from '../../../src/state/wilderness/tickets/X7.ts';
import { beginX8 } from '../../../src/state/wilderness/tickets/X8.ts';
import { createVerdict, verdictDocket } from '../../../src/state/wilderness/verdict.ts';
import { describe, expect, it } from 'vitest';
import { gatehouseVisit } from '../../../src/app/wilderness/gatehouse-visit.ts';
import { gateSteps } from '../../../src/domain/network/fhrp.ts';
import { createWildernessParty } from '../../../src/state/wilderness/party.ts';
import { game, segment } from '../../app/wilderness/road-campaign.ts';

const crown = 'spec007:item-crown-of-redundancy';
function gate(v: NonNullable<ReturnType<typeof gatehouseVisit>>, hostArpRequired = false) {
  const answer = { takeover:'Harriet', virtualMac:'00:00:0C:07:AC:1E', hostMapping:'unchanged', hostArpRequired,
    switch:'p1-to-p2', cause:'gratuitous-frame-source', afterReturn:'Henry' };
  for (const step of gateSteps) if (!v.advance({ step, ...answer })) return null;
  return v.state.phase;
}

describe('T156 · Field tools', () => {
  it('installs the Crown and the two Gatehouse proofs together on a successful retry', () => {
    const h = game();
    h.move('W03');
    const party = createWildernessParty(h);
    const v = gatehouseVisit(party.field)!;
    const before = h.state.installs;
    expect(gate(v,true)).toBe('failed');
    expect(h.current().episodes.spec007.collection.itemIds).toEqual([]);
    expect(segment(h.current()).proofs).toEqual({});
    expect(v.retry()?.attempt).toBe(2);
    expect(gate(v)).toBe('proven');
    expect(Object.keys(segment(h.current()).proofs)).toEqual(['spec007:X2','spec007:O03']);
    expect(h.current().episodes.spec007.collection.itemIds).toEqual([crown]);
    expect(gate(v)).toBe('proven');
    expect(h.state.installs).toBe(before+1);
    party.dispose();
  });
});

const spec = 'specs/007-network-endless-wilderness/';
const invitation = 'spec007:item-quartermasters-invitation';
const item = (key: string) => 'spec007:item-' + key;
const ids = (x: WildernessSnapshot) => x.episodes.spec007.collection.itemIds;
const run = (x: WildernessSnapshot) => x.episodes.spec007.activeRun!;
const policyRewards = ['crown-of-redundancy','flute-of-selective-delivery','enchanted-measuring-tape',
  'spectacles-of-broadcast-domains','cloak-of-overlay-vision','ancient-serial-compass'].map(item);
const sample = (name:string):WildernessSnapshot =>
  JSON.parse(readFileSync(spec+'contracts/examples/campaign-'+name+'.json','utf8'));
const archived:Record<string,WildernessSnapshot> = JSON.parse(execFileSync(process.execPath,
  ['--input-type=module','--eval',`
    import { paths } from './docs/evidence/spec007/review/hearing-paths.mjs'
    const selected=[...paths()].filter(p=>p.label.startsWith('minimum/') && p.label.includes('/E3/'))
    console.log(JSON.stringify(Object.fromEntries(selected.map(p=>[p.label,p.image]))))
  `], {encoding:'utf8',maxBuffer:4*1024*1024}));

function oldImage(accord:'Link-State'|'DUAL', stations:boolean) {
  const image=structuredClone(archived['minimum/'+accord+'/E3/'+(stations?'stations':'core')]!);
  const active=segment(image);
  Object.assign(run(image),{safeState:'stable-exploration'});
  Object.assign(active.choices,{'spec007:EW-B2':null});
  Object.assign(active.journal,{evidence:active.journal.evidence.filter(e=>
    !['spec007:O24','spec007:lead-great-crossing'].includes(e.subjectId))});
  Object.assign(image.episodes.spec007.collection,{itemIds:[]});
  Object.assign(image,{outcomeHistory:[]});
  return image;
}

function compareReaders(good:WildernessSnapshot[],bad:WildernessSnapshot[] = []) {
  const reader = createWildernessImageReader();
  const rows=[...good,...bad].map(image=>Buffer.from(JSON.stringify(image)));
  const codes=rows.map((bytes,i)=>{
    const read=reader.readNative(bytes);
    expect(Buffer.from(read.originalBytes).equals(bytes)).toBe(true);
    expect(read.canAutosave || read.canReplace).toBe(false);
    expect(read.status==='ready','TS row '+i).toBe(i<good.length);
    if(read.status==='ready') expect(ids(read.snapshot)).toEqual(ids(good[i]!));
    return read.status==='invalid' ? read.code : read.status;
  });
  const data=execFileSync(process.env['NQ_PHP_BIN']??'php',
    ['-d','auto_prepend_file=','-d','auto_append_file=','tests/state/wilderness/campaign-parity.php'],
    {input:rows.map(row=>row.toString('base64')+'\n').join(''),encoding:'utf8',env:{LANG:'C',LC_ALL:'C'},timeout:30_000});
  expect(data.trim().split('\n').map(line=>JSON.parse(line)[0])).toEqual(codes);
}

describe('T156 · Content and provenance',()=>{
  it('resolves every name, reservation and source in the reviewed register',()=>{
    const list=readFileSync(spec+'spec.md','utf8').split('### Collectible inventory')[1]!.split('### Player library')[0]!;
    const names=Array.from(list.matchAll(/^- (.+?) \(/gm),match=>match[1]!);
    expect(names).toHaveLength(30);
    const rewards=['The Spectacles of Broadcast Domains','The Cloak of Overlay Vision','The Ancient Serial Compass'];
    expect(book.items.map(x=>x.name)).toEqual([...names,...rewards]);
    expect(book.items.map(x=>x.id)).toEqual(catalog.entries.filter(c=>c.kind==='item').map(c=>c.id));
    expect(book.items.map(x=>x.award.slice(8))).toEqual([
      'O05','O01','O05','O05','O01','O21','O06','O02','X2','O07','O09','O10','O11','O12','O13','O14',
      'O15','O15','O15','X5','O17','O17','O18','O18','O19','O23','O01','O05','X6','O24','X3','X4','X8']);
    expect(validWildernessItems(book.items)).toBe(true);
    expect(new Set(book.items.map(x=>x.question)).size).toBe(33);
    expect(new Set(book.items.map(x=>x.reading)).size).toBe(33);
    for(const {source,caseId} of book.items) {
      const {deck,...link}=source;
      const paper:{cases:{id:string;sources:string[]}[];sources:{id:string}[]}=
        JSON.parse(readFileSync('tests/fixtures/spec007/'+deck+'/cases.json','utf8'));
      expect(paper.cases.find(row=>row.id===caseId)?.sources).toContain(source.id);
      expect(paper.sources.find(row=>row.id===link.id)).toMatchObject(link);
    }
  });
  it('rejects lost or duplicated tools, foreign IDs, X7 awards and misassigned ticket or signature gates',()=>{
    for(const [index,patch] of [[0,{id:'spec002:ITEM-hearing-docket'}],[1,{id:book.items[0]!.id}],
      [8,{award:'spec007:O03'}],[29,{award:'spec007:X7'}],[30,{award:'spec007:X4'}],[32,{award:'spec007:X7'}],
      [1,{award:'spec007:O24'}],[0,{source:null}],[2,{sample:''}]] as const) {
      const tampered=structuredClone(book.items);
      Object.assign(tampered[index]!,patch);
      expect(validWildernessItems(tampered)).toBe(false);
    }
    expect(validWildernessItems(book.items.slice(1))).toBe(false);
  });
  it('preserves old native claims without treating a legacy tool as a proof',()=>{
    const minimum=sample('minimum');
    Object.assign(minimum.episodes.spec007.collection,{itemIds:[item('great-atlas')]});
    const h=game(minimum), p=createWildernessParty(h);
    const before=h.current();
    expect(p.inventory()?.entries.map(r=>r.state)).toEqual(['carried']);
    expect(verdictDocket(run(h.current())).missing).toHaveLength(23);
    expect(h.current()).toBe(before);
    const acquired = p.field.current()!;
    for(const itemIds of [[],[...ids(acquired),item('armoured-scales')]]) {
      const next=structuredClone(acquired);
      Object.assign(next.episodes.spec007.collection,{itemIds});
      expect(p.field.replace(acquired,next)).toBe(false);
    }
    expect(h.current()).toBe(before);
    const bad=[...policyRewards.map(k=>[k]),[invitation],[crown,crown],[item('free-pass')],[item('great-atlas'),item('great-atlas')]]
      .map(itemIds=>{
        const im=sample('minimum');
        Object.assign(im.episodes.spec007.collection,{itemIds});
        return im;
      });
    compareReaders([minimum,h.current(),sample('maximum'),sample('hearing'),sample('replayed'),sample('returned')],bad);
  });
});

describe('T156 · Connected awards',()=>{
  it.each(['refusal','lost access','competing write','disposed'])('leaves inventory and proof together on %s',mode=>{
    const h=game();
    h.move('W03');
    const p=createWildernessParty(h), v=gatehouseVisit(p.field)!;
    if(mode==='refusal') h.state.refuse=true;
    if(mode==='lost access') expect(h.access.visit('spec001:R12')).toBe(false);
    if(mode==='competing write') h.state.snapshot=structuredClone(h.current());
    if(mode==='disposed') p.dispose();
    if(mode==='lost access') {
      h.state.allowed=false;
      expect(h.access.visit('spec007:W04')).toBe(true);
    }
    const before=h.current();
    expect(gate(v)).toBeNull();
    expect(ids(h.current())).toEqual([]);
    expect(segment(h.current()).proofs).toEqual({});
    expect(h.current()).toBe(before);
    if(mode!=='refusal') expect(p.inventory()).toBeNull();
  });

  it('collects the X3 Spectacles before X2, preserves both across another visit and adds the X8 Compass separately',()=>{
    const h=game();
    h.move('W03');
    const p=createWildernessParty(h), x=beginX3(p.field)!;
    x.advance('inspect',x.state);
    x.advance({type:'test',intervention:'move',route:'loan'},x.state);
    for(const observer of ['host','island','mask'] as const) x.advance({type:'read',observer},x.state);
    expect(ids(h.current())).toEqual([]);
    expect(x.advance({type:'file',path:'direct'},x.state)?.phase).toBe('proven');
    const specs=item('spectacles-of-broadcast-domains');
    expect(ids(h.current())).toEqual([specs]);
    expect(gate(gatehouseVisit(p.field)!)).toBe('proven');
    expect(ids(h.current())).toEqual([specs,crown]);
    h.move('W01');
    h.move('W03');
    const revisit=createWildernessParty(h);
    expect(beginX3(revisit.field)?.state.phase).toBe('proven');
    expect(ids(h.current())).toEqual([specs,crown]);
    const wan=game();
    wan.arrive();
    const party=createWildernessParty(wan), circuit=beginX8(party.field)!;
    circuit.advance({type:'test',circuit:'intact',route:'loan'},circuit.state);
    for(const action of ['carrier','lcp','ipcp','compare'] as const) circuit.advance(action,circuit.state);
    expect(circuit.advance({type:'file',ip:'203.0.113.30',mtu:1492},circuit.state)?.phase).toBe('proven');
    expect(ids(wan.current())).toEqual([item('ancient-serial-compass')]);
    expect(segment(wan.current()).proofs['spec007:O06']).toBeUndefined();
    compareReaders([h.current(),wan.current()]);
  });

  it('X7 grants a service lead without an Invitation or another item',()=>{
    const h=game(oldImage('Link-State',false)), p=createWildernessParty(h);
    const prior=h.current(), x=beginX7(p.field)!;
    expect(ids(prior)).toHaveLength(28);
    x.advance({type:'start',route:'loan',sample:'first'},x.state);
    for(const action of ['ping','rules','desk'] as const) x.advance(action,x.state);
    expect(x.advance({type:'file',finding:'denied'},x.state)?.phase).toBe('proven');
    expect(segment(h.current()).proofs['spec007:X7']).toBeTruthy();
    expect(ids(h.current())).toEqual(ids(prior));
    expect(ids(h.current())).not.toContain(invitation);
    compareReaders([h.current()]);
  });
});

function restart(image:WildernessSnapshot, kind:'return'|'replay') {
  const state=worldLocation(image)!.safeState;
  const preview=previewWildernessReplay(image,state,kind);
  if(!preview.ok) throw Error(preview.reason);
  const decision={kind:'confirm',operationId:crypto.randomUUID(),segmentId:crypto.randomUUID(),
    ...(kind==='replay'?{runId:crypto.randomUUID()}:{})} as const;
  const result=preview.decide(image,state,decision);
  if(!result.ok) throw Error(result.reason);
  expect(preview.decide(result.snapshot,worldLocation(result.snapshot)!.safeState,decision).snapshot).toBe(result.snapshot);
  return result.snapshot;
}

describe('T156 · Every signature and both retirement scopes',()=>{
  it.each(['Link-State','DUAL'] as const)('earns the invitation once on every %s verdict including closure',async accord=>{
    const good: WildernessSnapshot[]=[], bad: WildernessSnapshot[]=[];
    for(const option of ['spec007:EW-E1','spec007:EW-E2','spec007:EW-E3','spec007:EW-E4'] as const) {
      const old=oldImage(accord,true);
      const bytes=JSON.stringify(old);
      expect(ids(old)).toEqual([]);
      const host=game(old), party=createWildernessParty(host);
      const initial=host.current();
      expect(ids(initial)).toHaveLength(32);
      expect(ids(initial)).not.toContain(invitation);
      expect(segment(initial)).toEqual(segment(old));
      expect(initial.player).toEqual(old.player);
      const desk=createVerdict(party.field,()=>true);
      const closure=option==='spec007:EW-E4';
      expect(desk.rehearse({accord,policy:'reject',summary:closure?'withdrawn':'restored',
        ...(option==='spec007:EW-E1' && {static:'s24'})},{ipv6:option==='spec007:EW-E3'})).toBeTruthy();
      if (closure) expect(desk.report({to:'Atlas',condition:'unverified-return',finding:'missing-return-summary',
        retest:'restore-summary-and-recheck-both-ways',certify:false})).toBe(true);
      const warning=desk.review(option)!;
      expect(warning.option).toBe(option);
      const click={repeat:false,detail:1};
      expect(await desk.confirm(warning,{...click,repeat:true})).toBe('blocked');
      expect(host.current()).toBe(initial);
      expect(await desk.confirm(warning,click)).toBe('signed');
      expect(await desk.confirm(warning,click)).toBe('blocked');
      const signed=host.current();
      expect(ids(signed)).toEqual([...ids(initial),invitation]);
      expect(new Set(ids(signed))).toEqual(new Set(book.items.map(row=>row.id)));
      expect(party.inventory()!.entries.every(row=>row.state==='current')).toBe(true);
      expect(segment(signed).choices['spec007:EW-B2']?.option).toBe(option);
      expect(signed.episodes.spec001).toEqual(old.episodes.spec001);
      expect(signed.episodes.spec002).toEqual(old.episodes.spec002);
      expect(JSON.stringify(old)).toBe(bytes);
      const noInvitation=structuredClone(signed);
      Object.assign(noInvitation.episodes.spec007.collection,{itemIds:ids(initial)});
      bad.push(noInvitation);
      good.push(old,initial,signed);
      for(const kind of ['return','replay'] as const) {
        const fresh=restart(signed,kind);
        const retained=kind==='return';
        expect(ids(fresh)).toEqual(ids(signed));
        expect(segment(fresh).choices['spec007:EW-B2']).toBeNull();
        expect(verdictDocket(run(fresh)).missing).toHaveLength(retained?15:23);
        const h=game(fresh), p=createWildernessParty(h);
        const view=p.inventory()!;
        expect(view.entries.filter(r=>r.state==='history')).toHaveLength(retained?20:33);
        expect(view.entries.find(r=>r.item.id===invitation)?.state).toBe('history');
        expect(h.current()).toBe(fresh);
        // Old prerelease saves could carry the mandatory Invitation only.
        // The two separate archived paths must issue the other tools again
        // from historical proofs without issuing any present-day credit.
        const missing=structuredClone(fresh);
        Object.assign(missing.episodes.spec007.collection,{itemIds:[invitation]});
        const recovered=game(missing);
        const returned=createWildernessParty(recovered);
        expect(returned.inventory()?.entries).toHaveLength(33);
        expect(new Set(ids(recovered.current()))).toEqual(new Set(ids(signed)));
        expect(segment(recovered.current())).toEqual(segment(fresh));
        expect(ids(missing)).toEqual([invitation]);
        good.push(fresh,missing,recovered.current());
      }
    }
    compareReaders(good,bad);
  },30000);

  it('keeps both earlier inventories, active allies and retired credit on the maximum G2 sample',()=>{
    const original=sample('maximum');
    const fixture=structuredClone(original);
    Object.assign(fixture.episodes.spec007.collection,{itemIds:[invitation]});
    const h=game(fixture), p=createWildernessParty(h);
    expect(p.inventory()!.earlier).toEqual([...original.player.inventory,...original.episodes.spec002.activeRun.issuedInventory]);
    expect(h.current().player).toEqual(original.player);
    expect(ids(h.current())).toHaveLength(33);
    expect(h.current().episodes.spec002).toEqual(original.episodes.spec002);
    expect(h.current().episodes.spec001).toEqual(original.episodes.spec001);
    expect(h.current().outcomeHistory).toEqual(original.outcomeHistory);
    compareReaders([fixture,h.current()]);
  });
});

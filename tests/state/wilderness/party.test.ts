// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lanternVisit } from '../../../src/app/wilderness/lantern-visit.ts';
import { roadVisit } from '../../../src/app/wilderness/road-visit.ts';
import { bridgeVisit } from '../../../src/app/wilderness/bridge-visit.ts';
import { lanternTeaching } from '../../../src/domain/network/ndp.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { createWildernessParty } from '../../../src/state/wilderness/party.ts';
import { createQuestJournal } from '../../../src/state/wilderness/quest-journal.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { toBazaar } from '../../app/wilderness/bazaar-campaign.ts';
import { kingdomsHost } from '../../app/wilderness/kingdoms-campaign.ts';
import { game, segment } from '../../app/wilderness/road-campaign.ts';
import production from '../../../content/spec007/production.json' with {type:'json'};

const atlas = 'spec007:CHAR-atlas-the-antlered-moose', seal = 'spec002:CHAR-arp-seal', photon = 'spec001:CH03';
const nadia = 'spec007:CHAR-nadia-the-narwhal', count = 'spec007:CHAR-count-downula';
const echo = 'spec007:CHAR-echo-the-bat', hole = 'spec007:CHAR-the-black-hole', phoenix = 'spec007:CHAR-border-guardian-phoenix';
const collection = (s: WildernessSnapshot) => s.episodes.spec007.collection;
const members = (s: WildernessSnapshot) => collection(s).recruits.map(r => String(r.characterId));
const sample = (name: string): WildernessSnapshot => JSON.parse(readFileSync(
  'specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const journeys: WildernessSnapshot[] = JSON.parse(execFileSync(process.execPath,['--input-type=module','--eval',`
  import {paths} from './docs/evidence/spec007/review/hearing-paths.mjs'
  console.log(JSON.stringify([...paths()].filter(x=>/^minimum\\/.*\\/E3\\/core$/.test(x.label)).map(x=>x.image)))
`], {encoding:'utf8'}));
const effects = [
  [atlas,'routes',/static.*10\.30\.0\.0\/24/i], [atlas,'return',/no route/i],
  [seal,'cache',/60000 ms.*expired/i], [seal,'proxy',/10\.20\.1\.7/], [seal,'gratuitous',/p1.*p2/],
  [seal,'compare',/ff02::1:ffcd:1234/], [nadia,'compare',/ff:ff:ff:ff:ff:ff/], [nadia,'lanterns',/135/],
  [photon,'span',/no carrier/i], [photon,'meter',/-12 dBm.*2 dB/],
  [count,'ttl',/TTL 2 → 1/], [count,'limit',/Hop Limit 1 → 0/],
  [echo,'echo',/Port Unreachable 3\/3/], [echo,'size',/Packet Too Big 2\/0/],
  [hole,'discard',/10\.20\.1\.1.*Null0/], [hole,'summary',/10\.20\.0\.0\/16/],
  [phoenix,'session',/NOTIFICATION 2\/2/], [phoenix,'origin',/Invalid.*too specific/],
] as const;

describe('T155 · Wilderness companions', () => {
  it('tracks the T028 roster and joining points exactly, including both returning IDs', () => {
    const h = game(journeys[0]), p = createWildernessParty(h);
    const entries=p.roster()!.map(m=>({characterId:m.id,availableAt:'spec007:'+m.available}));
    expect(entries).toEqual(production.companions.map(({characterId,availableAt})=>({characterId,availableAt})));
    expect(p.roster()!.flatMap(m=>m.skills.map(s=>[m.id,s.key])).sort())
      .toEqual(effects.map(([id,key])=>[id,key]).sort());
  });

  it('keeps the quest, active pair and proof when a player swaps during the bridge trial', () => {
    const h = game();
    h.move('W03');
    h.move('W04');
    const p = createWildernessParty(h), book = createQuestJournal(p.field,'spec007:W04');
    const v = bridgeVisit(book.field)!;
    expect(p.choose([seal])).toBe(true);
    for (const repair of ['trunk','helper','fiber'] as const) v.repair(repair,v.state);
    expect(book.complete('spec007:SQ01')).toBe(true);
    for (const layer of [1,2,3] as const) v.observe(layer,v.state);
    expect(p.choose([photon,seal])).toBe(true);
    expect(v.file('repaired',v.state)?.phase).toBe('proven');
    expect(h.current().player.activeAllyIds).toEqual([photon,seal]);
    expect(segment(h.current()).journal.completedQuestIds).toEqual(['spec007:SQ01']);
    expect(segment(h.current()).proofs['spec007:X1']).toBeTruthy();
    expect(p.inspect(photon,'meter','guided')).toBeTruthy();
  });

  it('introduces the W01 guides once and keeps two places shared with earlier allies', () => {
    const h = game(), start = h.current(), p = createWildernessParty(h);
    expect(members(h.current())).toEqual([atlas,seal,photon]);
    expect(collection(h.current()).compendiumIds).toHaveLength(3);
    expect(h.current().player).toEqual(start.player);
    expect(p.choose([atlas,seal])).toBe(true);
    const pair = h.current();
    for (const ids of [[seal,atlas,photon],[atlas,atlas],[nadia],['constructor'],['spec001:CH19'],new Array<string>(1)]) expect(p.choose(ids)).toBe(false);
    expect(p.choose([atlas,seal])).toBe(true);
    expect(h.current()).toBe(pair);
    expect(p.inspect(atlas,'return','guided')).toBeNull();
    expect(p.inspect(seal,'compare','guided')).toBeNull();
    expect(p.inspect(photon,'meter','guided')).toBeNull();
    expect(p.inspect(phoenix,'origin','solo')).toBeNull();
    expect(p.inspect(atlas,'cache','guided')).toBeNull();
    expect(p.inspect(atlas,'toString','solo')).toBeNull();
    expect(p.choose([])).toBe(true);
    const before = h.current();
    expect(p.inspect(atlas,'routes','solo')).toBeTruthy();
    expect(p.inspect(atlas,'routes','guided')).toBeNull();
    p.dispose();
    createWildernessParty(h);
    expect(h.current()).toBe(before);
    expect(segment(before)).toEqual(segment(start));
    const earlier = game(sample('maximum')), original = earlier.current();
    const q = createWildernessParty(earlier);
    expect(earlier.current().player).toEqual(original.player);
    expect(q.choose(['spec001:CH19',atlas,seal])).toBe(false);
    expect(q.choose(['spec002:CHAR-ledger-moth',photon])).toBe(true);
    expect(earlier.current().player.recruits).toEqual(original.player.recruits);
    expect(earlier.current().episodes.spec002).toEqual(original.episodes.spec002);
    expect(earlier.current().episodes.spec001).toEqual(original.episodes.spec001);
  });

  it('distinguishes a first sighting, visit, proof and signed assignment, even across a party change mid-trial', async () => {
    const h = game();
    h.arrive();
    const p = createWildernessParty(h);
    expect(members(h.current())).toContain(echo);
    expect(members(h.current())).not.toContain(hole);
    expect(collection(h.current()).compendiumIds).toContain('spec007:COMPENDIUM-the-black-hole');
    const v = roadVisit(p.field)!;
    v.advance({phase:'pin',pin:'host'}, v.state);
    expect(p.choose([photon,echo])).toBe(true);
    expect(p.inspect(echo,'size','guided')).toBeNull();
    expect(p.inspect(photon,'meter','guided')).toBeTruthy();
    for (const action of [{phase:'cut'},{phase:'attach',share:false},{phase:'repair',primary:'unverified'},
      {phase:'wait',installed:'B10'},{phase:'remove'},{phase:'restore'},
      {phase:'report',before:'Primary',detour:'Spare',restored:'Primary',child:'deliver',unused:'discard'}] as const)
      v.advance(action,v.state);
    expect(v.state.phase).toBe('proven');
    expect(h.current().player.activeAllyIds).toEqual([photon,echo]);
    expect(members(h.current())).toContain(hole);
    expect(p.choose([hole])).toBe(true);
    expect(p.inspect(hole,'discard','guided')).toBeTruthy();
    expect(p.inspect(hole,'summary','guided')).toBeNull();
    h.move('W05');
    h.move('W07');
    const creek = createWildernessParty(h);
    expect(creek.choose([count])).toBe(true);
    expect(creek.inspect(count,'limit','guided')).toBeNull();
    const bazaar = await toBazaar('Link-State');
    const watch = createWildernessParty(bazaar);
    expect(watch.choose([phoenix])).toBe(false);
    expect(collection(bazaar.current()).compendiumIds).toContain('spec007:COMPENDIUM-border-guardian-phoenix');
    expect(watch.inspect(phoenix,'session','solo')).toBeTruthy();
    expect(watch.inspect(phoenix,'origin','solo')).toBeNull();
    expect(watch.inspect(hole,'summary','guided')).toBeNull();
    expect(watch.inspect(atlas,'return','solo')).toBeNull();
  });

  it('requires O21 and a travelling pair for guided comparison, never for solo inspection', () => {
    const h = kingdomsHost();
    h.move('W21');
    const p = createWildernessParty(h), v = lanternVisit(p.field)!;
    expect(p.choose([seal,nadia])).toBe(false);
    const observation = v.predict(lanternTeaching('solicited'), { type:'teach-seal', trial:'solicited',
      prediction:{seal:'IPv4-ARP-broadcast',nadia:'IPv6-NS',group:'ff02::1:ffcd:1234',mac:'33:33:ff:cd:12:34',
        reply:'unicast-NA',address:'autonomous-prefix-after-DAD',dhcpv6:'other',defaultSource:'RA'} })!;
    expect(p.choose([seal])).toBe(true);
    expect(v.finish(observation)).toBe(true);
    expect(members(h.current()).filter(id => id === nadia)).toHaveLength(1);
    expect(p.inspect(seal,'compare','guided')).toBeNull();
    expect(p.choose([])).toBe(true);
    const solo = p.inspect(nadia,'compare','solo');
    expect(solo).toBeTruthy();
    expect(p.choose([seal,nadia])).toBe(true);
    expect(p.inspect(seal,'compare','guided')).toEqual(solo);
    expect(p.inspect(nadia,'compare','guided')).toEqual(solo);
  });

  it.each(['return','replay'] as const)('keeps all effects and their solo equivalents through %s on both accords', kind => {
    expect(journeys).toHaveLength(2);
    for (const original of journeys) {
      const h = game(original), p = createWildernessParty(h);
      expect(members(h.current())).toHaveLength(8);
      const before = effects.map(([id,skill,pattern]) => {
        expect(p.choose([])).toBe(true);
        const alone = h.current(), solo = p.inspect(id,skill,'solo');
        expect(JSON.stringify(solo),skill).toMatch(pattern);
        expect(h.current()).toBe(alone);
        expect(p.choose(skill === 'compare' ? [seal,nadia] : [id])).toBe(true);
        const pair = h.current();
        expect(p.inspect(id,skill,'guided')).toEqual(solo);
        expect(h.current()).toBe(pair);
        return solo;
      });
      const image = h.current(), activity = worldLocation(image)!.safeState;
      expect(segment(image)).toEqual(segment(original));
      const warning = previewWildernessReplay(image,activity,kind);
      if (!warning.ok) throw Error(warning.reason);
      const result = warning.decide(image,activity,{kind:'confirm',operationId:crypto.randomUUID(),segmentId:crypto.randomUUID(),
        ...(kind==='replay' && {runId:crypto.randomUUID()})});
      if (!result.ok) throw Error(result.reason);
      const fresh = game(result.snapshot), q = createWildernessParty(fresh);
      expect(fresh.current().player).toEqual(image.player);
      expect(collection(fresh.current())).toEqual(collection(image));
      expect(segment(fresh.current()).proofs['spec007:O21']).toBeUndefined();
      expect(segment(fresh.current()).proofs['spec007:O13']).toBeUndefined();
      for (const [i,[id,skill]] of effects.entries()) {
        expect(q.choose(skill === 'compare' ? [nadia,seal] : [id])).toBe(true);
        expect(q.inspect(id,skill,'guided')).toEqual(before[i]);
      }
      expect(segment(fresh.current())).toEqual(segment(result.snapshot));
    }
  },30000);

  it.each(['disposed','access','other','edited','moved','pending','refused'])('fences a %s change', reason => {
    const h = game();
    h.arrive();
    if (reason==='edited') {
      createWildernessParty(h).dispose();
      h.state.snapshot=structuredClone(h.current());
    }
    const p = createWildernessParty(h);
    if (reason==='disposed') p.dispose();
    if (reason==='access') h.state.allowed=false;
    if (reason==='other') h.state.snapshot=structuredClone(h.current());
    if (reason==='edited') Object.assign(segment(h.current()).journal,{personalNotes:'Change'});
    if (reason==='moved') h.move('W05');
    if (reason==='pending') expect(h.access.travel.begin({kind:'walk',roomId:'spec007:W05'}).ok).toBe(true);
    if (reason==='refused') h.state.refuse=true;
    const initial = h.current();
    expect(p.choose([seal])).toBe(false);
    if (reason!=='refused') expect(p.inspect(atlas,'routes','solo')).toBeNull();
    expect(h.current()).toBe(initial);
  });

  it('round-trips with both readers and rejects invented upgrades or companions', () => {
    const h = game(), p = createWildernessParty(h);
    expect(p.choose([seal,photon])).toBe(true);
    const full = game(sample('maximum')), q = createWildernessParty(full);
    expect(q.choose(['spec002:CHAR-ledger-moth',photon])).toBe(true);
    const invalid = [{level:2},{abilityIds:['spec007:ability-rpki']},{progressFlags:['forged']},{characterId:phoenix}].map(change => {
      const bad=structuredClone(h.current());
      Object.assign(collection(bad).recruits[0]!, change);
      return bad;
    });
    const rows=[h.current(),full.current(),...invalid].map(x=>Buffer.from(JSON.stringify(x)));
    const reader=createWildernessImageReader();
    const codes=rows.map(row=>{
      const result=reader.readNative(row);
      return result.status==='invalid' ? result.code : result.status;
    });
    expect(codes.slice(0,2)).toEqual(['ready','ready']);
    expect(codes.slice(2)).not.toContain('ready');
    const out=execFileSync(process.env['NQ_PHP_BIN'] ?? 'php',['-d','auto_prepend_file=','-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'],{input:rows.map(row=>row.toString('base64')).join('\n')+'\n',
      encoding:'utf8',env:{LANG:'C',LC_ALL:'C'},timeout:30000});
    expect(out.trim().split('\n').map(line=>JSON.parse(line)[0])).toEqual(codes);
  });
});

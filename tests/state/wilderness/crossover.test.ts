// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bridgeVisit } from '../../../src/app/wilderness/bridge-visit.ts';
import { gatehouseVisit } from '../../../src/app/wilderness/gatehouse-visit.ts';
import { bridgeLoan, loanReadings } from '../../../src/app/wilderness/bridge-ticket.ts';
import { beginTicketFieldwork } from '../../../src/state/wilderness/ticket-fieldwork.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { createWildernessAccess } from '../../../src/state/wilderness/access.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { beginCrossover, type Instrument } from '../../../src/state/wilderness/crossover.ts';
import { worldLocation } from '../../../src/state/wilderness/run.ts';
import { balcony } from '../../fixtures/migrations/spec001-cases.ts';

const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const samples = 'specs/007-network-endless-wilderness/contracts/examples/campaign-';
const cases = json('tests/fixtures/spec007/T026/cases.json').cases;
const trial = (id: string) => cases.find((c: { id: string }) => c.id === 'T026.' + id);
const expected = (id: string, observer: string) => trial(id).expected.events.filter((e: { observer?: string }) => e.observer === observer);
const gate = json('tests/fixtures/spec007/T010/cases.json').cases.find((c: { id: string }) => c.id === 'NW03.gate.loan');
const W03 = 'spec007:W03', W04 = 'spec007:W04';
const run = (s: WildernessSnapshot) => s.episodes.spec007.activeRun!;
const segment = (s: WildernessSnapshot) => run(s).activeSegment;
const reader = createWildernessImageReader();
const encode = (s: unknown) => Buffer.from(JSON.stringify(s));

// A real E02 handover plus the filed C12 campaign. The city-only example
// deliberately has no active path through the Threshold to the Underworld.
function expedition(name: string) {
  const s: WildernessSnapshot = json(samples + (name === 'both' ? 'postern' : name) + '.json');
  if (name !== 'both') return s;
  const image = reader.read(encode(balcony.expected));
  if (image.status !== 'ready') throw Error('Missing R12');
  const { player, notebook, outcomeHistory, episodes } = image.snapshot;
  const both = { ...s, player, notebook, outcomeHistory: [...outcomeHistory, ...s.outcomeHistory],
    episodes: { ...s.episodes, spec001: episodes.spec001 } };
  Reflect.deleteProperty(both, 'entry');
  const checked = reader.readNative(encode(both));
  if (checked.status !== 'ready') throw Error(JSON.stringify(checked.status === 'invalid' ? [checked.code,checked.path] : checked.status));
  return checked.snapshot;
}

function game(roomId = W03, name = 'both') {
  let snapshot = expedition(name);
  const rights = { episode1: true, episode2: true, episode3: true };
  const access = createWildernessAccess(() => ({ snapshot, activity: worldLocation(snapshot)!.safeState }), () => rights);
  function walk(to: string, kind: 'walk'|'atlas' = 'walk') {
    const t = access.travel.begin({ kind, roomId: to });
    if (!t.ok) throw Error(t.reason);
    const n = t.finish(t.destination);
    if (!n.ok) throw Error(n.reason);
    snapshot = n.snapshot;
  }
  if (roomId === W03 || roomId === W04) {
    walk(W03);
    if (roomId === W04) walk(W04);
  } else {
    // Read optional instruments from an admitted developed campaign. No
    // existing optional ticket is needed, and no test grants a new proof.
    const h: WildernessSnapshot = json(samples + 'hearing.json');
    const s = run(h).activeSegment;
    const original = run(snapshot).activeSegment;
    const required = ['spec007:X1','spec007:O04','spec007:O08'];
    const activeRun = { ...run(snapshot),
      activeSegment: { ...original, journal: { ...original.journal, mapRoomIds: s.journal.mapRoomIds.slice(0,16),
        evidence: s.journal.evidence.filter(e=>required.includes(e.subjectId)) },
        proofs: Object.fromEntries(Object.entries(s.proofs).filter(([id])=>required.includes(id))) } };
    snapshot = { ...snapshot, episodes: { ...snapshot.episodes, spec007: { ...snapshot.episodes.spec007, activeRun } } };
    walk(roomId, 'atlas');
  }
  let installs = 0;
  return { access, rights, walk, current: () => snapshot, get installs() { return installs; },
    replace(before: WildernessSnapshot, next: WildernessSnapshot) {
      if (snapshot !== before) return false;
      snapshot = next; installs++; return true;
    } };
}
function playGate(host: ReturnType<typeof game>, route: 'visit' | 'loan') {
  const v = gatehouseVisit(host)!;
  for (const step of gate.action.steps) {
    expect(v.advance({ step, ...gate.action.answer, ...(step === 'inspect-takeover' ? { route } : {}) })).toBeTruthy();
  }
  expect(v.state.phase).toBe('proven');
}
function playBridge(host: ReturnType<typeof game>, id: string) {
  const v = bridgeVisit(host)!, fixture = trial('X1.' + id);
  for (const step of fixture.action.steps as ('F'|'T'|'H')[]) v.repair(({ F:'fiber',T:'trunk',H:'helper' } as const)[step], v.state);
  for (const layer of [1,2,3] as const) {
    const route = layer === 3 ? 'loan' : fixture.initial.stations[layer === 1 ? 'span' : 'trunk'].mode;
    expect(v.observe(layer, v.state, route)?.read).toBe(layer);
  }
  expect(v.state.stations.map(r => r.reason)).toEqual(['carrier-up','reserve-met','gateway-resolved']);
  const last = fixture.expected.events.findLastIndex((e:{type:string})=>e.type==='sample.begin');
  const events = fixture.expected.events.slice(last+1).filter((e:{observer:string})=>['span','meter','trunk','arp','fdb'].includes(e.observer));
  expect(v.state.stations.flatMap(s=>s.events)).toEqual(events);
  expect(v.file('repaired', v.state)?.phase).toBe('proven');
  return segment(host.current()).journal.evidence.slice(-5);
}

describe('T108 · actual earlier entry and measured loan alternatives', () => {
  it.each(['FTH','FHT','TFH','THF','HFT','HTF','mixed','loan'])('plays %s through both mandatory proofs', id => {
    const h = game(), before = h.current();
    h.rights.episode1 = !['loan','mixed'].includes(id);
    h.rights.episode2 = id !== 'loan';
    playGate(h, h.rights.episode2 ? 'visit' : 'loan');
    expect(segment(h.current()).journal.evidence.at(-3)?.sourceRoomId).toBe(h.rights.episode2 ? 'spec002:C03' : W03);
    h.walk(W04);
    const rows = playBridge(h, id);
    expect(rows.map(r => r.sourceRoomId)).toEqual([h.rights.episode1 ? 'spec001:R11' : W04,
      h.rights.episode1 ? 'spec001:R06' : W04, h.rights.episode2 ? 'spec002:C06' : W04, W04, W04]);
    expect(rows[3]!.basisIds).toEqual(rows.slice(0,3).map(r=>r.id));
    expect(h.installs).toBe(2);
    const after = h.current();
    expect(after.episodes.spec001).toEqual(before.episodes.spec001);
    expect(after.episodes.spec002).toEqual(before.episodes.spec002);
    expect(after.outcomeHistory).toEqual(before.outcomeHistory);
    expect(after.player).toEqual(before.player);
    expect(after.notebook).toEqual(before.notebook);
  });
  it('keeps separate reasons, revisions and snapshots at R11, R06 and C06', () => {
    const h = game(W04), v = bridgeVisit(h)!;
    v.observe(1, v.state, 'visit');
    expect(v.state.stations.map(s=>s.reason)).toEqual(['no-carrier','below-sensitivity']);
    v.repair('fiber', v.state);
    expect(v.state.stations).toEqual([]);
    v.observe(1, v.state, 'visit');
    const old = v.state;
    v.observe(2, v.state, 'visit');
    expect(v.state.stations.at(-1)?.reason).toBe('vid-omitted-on-ingress');
    expect(v.state.read).toBe(1);
    v.repair('trunk', v.state);
    v.observe(2, old, 'visit');
    expect(v.state.stations).toEqual([]);
    expect(v.state.read).toBe(0);
    expect(h.installs).toBe(0);
  });
  it('cannot silently turn a blocked visit into a loan or keep an old reading after loss', () => {
    const h = game(W04), v = bridgeVisit(h)!;
    for (const r of ['fiber','helper','trunk'] as const) v.repair(r, v.state);
    h.rights.episode1 = false;
    expect(v.observe(1,v.state,'visit')).toBeNull();
    expect(v.state.stations).toEqual([]);
    v.observe(1,v.state);
    v.observe(2,v.state,'visit');
    v.observe(3,v.state);
    h.rights.episode2 = false;
    expect(v.file('repaired',v.state)).toBeNull();
    h.rights.episode2 = true;
    expect(v.file('repaired',v.state)).toBeNull();
    expect(h.installs).toBe(0);
  });
  it('requires a current service ruling, a real Threshold and episode rights at ticket stations', () => {
    for (const [name, reason] of [['archive','IC-E3'],['minimum','unfiled'],['postern','threshold']] as const) {
      const h = game(W04, name), s = beginCrossover(h,'spec007:X1')!;
      expect(s.access('span')).toBe(reason);
      expect(s.read({instrument:'span', order:[]},'visit')).toBeNull();
      expect(s.read({instrument:'span', order:[]},'loan')?.sourceRoomId).toBe(W04);
      expect(h.installs).toBe(0);
    }
    const h = game(W03,'archive');
    expect(beginCrossover(h,'spec007:X2')!.access('switch')).toBe('IC-E3');
    playGate(h, 'loan');
  });
  it.each(['carrier','reserve'] as const)('keeps the %s control independent and unproven', control => {
    const h = game(W04), c = trial('X1.'+control), issue = beginCrossover(h,'spec007:X1',1,3)!;
    const order = c.action.steps.map((step:'F'|'T'|'H')=>({F:'fiber',T:'trunk',H:'helper'})[step]);
    for (const instrument of ['span','meter'] as const) {
      const visit = issue.read({instrument,order,control},'visit')!;
      expect(visit.events).toEqual(expected('X1.'+control,instrument).slice(-1));
      expect(visit.safePositionId).toBe(instrument==='span'?'spec001:R11.preparation':'spec001:R06.entry');
      const missing = (instrument === 'meter') === (control === 'reserve');
      expect(issue.observation(visit) === null).toBe(missing);
    }
    expect(h.installs).toBe(0);
  });
  it('refuses forged or imported rows, missing loan witnesses and a different repair order', () => {
    const h = game(W04), work = beginTicketFieldwork(h,W04);
    if (!work.ok) throw Error('Missing bridge');
    const order = ['fiber','trunk','helper'] as const;
    const rows = loanReadings(bridgeLoan(order)!)!;
    const objective = {stepId:'field-04',kind:'proof',basis:['spec007:X1'],
      fields:{repairs:order,freshLease:'10.40.0.31',previousLease:'10.40.0.30'}} as const;
    const { stations,submit } = work;
    expect(stations.change(1,3)).toBe(true);
    const foreign = beginCrossover(h,'spec007:X1',1,3)!;
    const borrowed = foreign.observation(foreign.read({instrument:'span',order},'visit')!)!;
    const observations = (['span','meter','trunk'] as const).map(instrument=>
      stations.observation(stations.read({instrument,order},instrument==='meter'?'loan':'visit')!)!);
    const [span,meter,trunk] = observations;
    for (const other of [borrowed,structuredClone(span!),{...span!}]) {
      expect(submit([other,meter!,trunk!,rows[3]],objective,1,3).ok).toBe(false);
    }
    expect(submit([span!,rows[1],trunk!,rows[3]],objective,1,3).ok).toBe(false);
    expect(submit([...observations,rows[3]],{...objective,fields:{...objective.fields,repairs:[...order].reverse()}},1,3).ok).toBe(false);
    expect(submit([...observations,rows[3]],objective,2,3).ok).toBe(false);
    stations.dispose();
    expect(submit([...observations,rows[3]],objective,1,3).ok).toBe(false);
    expect(h.installs).toBe(0);
  });
  it('rejects stale and unsupported reads and a wrong issue even on an unchanged host', () => {
    const h = game(W04), a = beginCrossover(h,'spec007:X1')!, b = beginCrossover(h,'spec007:X1')!;
    const shot = a.read({instrument:'span',order:[]},'visit')!;
    expect(a.current(shot)).toBe(true);
    expect(b.current(shot)).toBe(false);
    expect(a.current(structuredClone(shot))).toBe(false);
    expect(a.read({instrument:'span',order:['fiber']},'visit')).toBeNull();
    expect(a.read({instrument:'span',order:[],profile:'other'} as Instrument,'loan')).toBeNull();
    expect(a.read({instrument:'switch',fdbLifetimeMs:300000,replyFcsValid:true},'visit')).toBeNull();
    expect(a.read({instrument:'span',order:[]},'field' as 'visit')).toBeNull();
    expect(a.change(1,1)).toBe(true);
    expect(a.current(shot)).toBe(false);
    expect(a.change(1,0)).toBe(false);
    const next = a.read({instrument:'span',order:['fiber']},'loan')!;
    expect(a.change(2,1)).toBe(true);
    expect(a.current(next)).toBe(false);
    const retry = a.read({instrument:'span',order:['fiber']},'visit')!;
    expect(h.access.travel.begin({kind:'walk', roomId:W03}).ok).toBe(true);
    expect(a.current(retry)).toBe(false);
    expect(a.read({instrument:'span',order:['fiber']},'visit')).toBeNull();
    expect(h.installs).toBe(0);
  });
  it('admits played mixed and visit journals in both readers and rejects damaged provenance and basis', () => {
    const images: WildernessSnapshot[] = [];
    for (const mode of ['FTH','mixed','loan']) {
      const h = game();
      playGate(h, mode === 'loan' ? 'loan' : 'visit');
      h.walk(W04); playBridge(h,mode);
      images.push(h.current());
    }
    for (const [n, patch] of [[0,{sourceRoomId:'spec002:C05'}],[3,{sourceRoomId:'spec001:R06'}],[4,{route:'loan'}],
      [5,{attempt:2}],[6,{basisIds:[]}],[3,{staleReason:'retry'}],[5,{configurationRevision:1}]] as const) {
      const bad = structuredClone(images[0]!);
      Object.assign(segment(bad).journal.evidence[n]!, patch);
      images.push(bad);
    }
    const bytes = images.map(encode);
    const codes = bytes.map(row => { const r = reader.readNative(row); return r.status === 'invalid' ? r.code : r.status; });
    expect(codes.slice(0,3)).toEqual(['ready','ready','ready']);
    expect(codes.slice(3)).not.toContain('ready');
    const result = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d','auto_prepend_file=','-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'], { input: bytes.map(b=>b.toString('base64')).join('\n')+'\n',
      encoding:'utf8',env:{ LANG:'C', LC_ALL:'C' },timeout:30000 });
    expect(result.trim().split('\n').map(line=>JSON.parse(line)[0])).toEqual(codes);
  },35000);
});

describe('T108 · independent station controls', () => {
  const locations = { switch: W03, island: W03, snoop: 'spec007:W16', wire: 'spec007:W06' };
  for (const [id, observer, variants] of [
    ['X2','switch',['takeover','loan','expired','bad-frame','pin','no-preempt']],
    ['X3','island',['move','loan','subnet','split','route-only','one-way']],
    ['X5','snoop',['renew','loan','static','expiry','query-only','wrong-group','wrong-static','wrong-rpf']],
    ['X8','wire',['negotiated','loan','inclusive','open','overlength','no-carrier','lcp-failed','ipcp-incomplete']],
  ] as const) {
    it.each([...variants])('compares ' + id + ' %s on the original floor and loan copy', name => {
      const h = game(locations[observer]), before = encode(h.current());
      const c = trial(id + '.' + name);
      const { fdbLifetimeMs, replyFcsValid, lengthM, openConductors } = c.initial.settings;
      const input: Instrument = observer === 'switch' ? { instrument: observer, fdbLifetimeMs, replyFcsValid }
        : observer === 'wire' ? { instrument: observer, lengthM, openConductors }
        : { instrument: observer, intervention: c.action.intervention };
      const issue = beginCrossover(h,'spec007:' + id)!;
      const other = beginCrossover(h,'spec007:' + id)!;
      const visit = issue.read(input,'visit')!, loan = other.read(input,'loan')!;
      expect(visit.sourceRoomId).toBe(trial(id + '.' + variants[0]).initial.stations[observer].room);
      expect(loan.sourceRoomId).toBe(locations[observer]);
      expect(visit.events).toEqual(loan.events);
      expect(visit.reason).toBe(loan.reason);
      expect(visit.events).toEqual(expected(id + '.' + name,observer).filter((e:{ms:number})=>observer!=='switch'||e.ms<=10000));
      expect(visit.layer).toBe(observer === 'wire' ? 1 : 2);
      expect(visit.revision).toBe(c.expected.events.filter((e:{type:string})=>e.type==='configuration.changed').length);
      expect(issue.current(visit)).toBe(true);
      h.rights.episode1 = h.rights.episode2 = false;
      expect(issue.access(observer)).toBe('earlier-access-unavailable');
      expect(issue.current(visit)).toBe(false);
      expect(issue.read(input,'visit')).toBeNull();
      expect(other.current(loan)).toBe(true);
      expect(h.installs).toBe(0);
      expect(encode(h.current()).equals(before)).toBe(true);
    });
  }
  it('does not infer any reading from unknown or unsupported inputs', () => {
    const h = game();
    for (const [id, roomId, input] of [
      ['X2',W03,{instrument:'switch',fdbLifetimeMs:111,replyFcsValid:true}],
      ['X3',W03,{instrument:'island',intervention:'ambiguous-access'}],
      ['X5',locations.snoop,{instrument:'snoop',intervention:'static',policy:null}],
      ['X8',locations.wire,{instrument:'wire',lengthM:95,openConductors:['9']}],
    ] as const) {
      const host = game(roomId), s = beginCrossover(host,'spec007:' + id)!;
      expect(s.read(input as Instrument,'visit')).toBeNull();
      expect(s.read(input as Instrument,'loan')).toBeNull();
      expect(host.installs).toBe(0);
    }
    for (const id of ['__proto__','spec007:X6','spec007:X1','spec007:X8','spec002:X2']) expect(beginCrossover(h,id)).toBeNull();
  });
});

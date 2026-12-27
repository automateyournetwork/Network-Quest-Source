// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-T151 · Play all eight tickets on one direct expedition, with no earlier grants.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { bridgeVisit } from '../../src/app/wilderness/bridge-visit.ts';
import { concertVisit } from '../../src/app/wilderness/concert-visit.ts';
import { expressVisit } from '../../src/app/wilderness/express-visit.ts';
import { gatehouseVisit } from '../../src/app/wilderness/gatehouse-visit.ts';
import { masqueradeVisit } from '../../src/app/wilderness/masquerade-visit.ts';
import { universesVisit } from '../../src/app/wilderness/universes-visit.ts';
import { createWildernessImageReader } from '../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../src/state/wilderness/campaign-types.ts';
import type { StationReading } from '../../src/state/wilderness/crossover.ts';
import { wildernessFollowUp } from '../../src/state/wilderness/follow-up.ts';
import { beginX3 } from '../../src/state/wilderness/tickets/X3.ts';
import { beginX4 } from '../../src/state/wilderness/tickets/X4.ts';
import { beginX6 } from '../../src/state/wilderness/tickets/X6.ts';
import { beginX7 } from '../../src/state/wilderness/tickets/X7.ts';
import { beginX8 } from '../../src/state/wilderness/tickets/X8.ts';
import { throughPortal } from '../app/wilderness/gates-campaign.ts';
import { game, segment } from '../app/wilderness/road-campaign.ts';
import { solveUniverses } from '../app/wilderness/universes-campaign.ts';

type Host = ReturnType<typeof game>;
type Event = { type: string; observer?: string; ms: number };
const deck: { id: string; expected: { events: Event[] } }[] =
  JSON.parse(readFileSync('tests/fixtures/spec007/T026/cases.json','utf8')).cases;
const events = (id: string) => deck.find(c => c.id === 'T026.' + id)!.expected.events;
const reader = createWildernessImageReader();
const denied = 'earlier-access-unavailable';

function station(sample: StationReading, room: string, layer: number, expected: Event[]) {
  expect(expected.length).toBeGreaterThan(0);
  expect(sample).toMatchObject({ route:'loan', roomId:room, sourceRoomId:room, layer, atMs:expected.at(-1)!.ms });
  expect(sample.events).toEqual(expected);
}

function gatehouse(h: Host) {
  const v = gatehouseVisit(h)!, before = h.current();
  expect(v.access('switch')).toBe(denied);
  v.advance({step:'inspect-before'});
  v.advance({step:'silence-Henry',takeover:'Harriet',virtualMac:'0000.0c07.ac1e'});
  v.advance({step:'step-to-10000'});
  expect(v.advance({step:'inspect-takeover',route:'visit'})).toBeNull();
  const taken = v.advance({step:'inspect-takeover',route:'loan'})!;
  station(taken.station!, 'spec007:W03', 2, events('X2.loan').filter(e => e.observer === 'switch' && e.ms <= 10000));
  v.advance({step:'restore-at-12500'});
  v.advance({step:'inspect-at-33000'});
  expect(h.current()).toBe(before);
  expect(v.advance({step:'explain',afterReturn:'Henry',hostMapping:'unchanged',hostArpRequired:false,
    switch:'p1-to-p2',cause:'gratuitous-frame-source'})?.phase).toBe('proven');
  v.dispose();
}

function island(h: Host, routed: boolean) {
  const v = beginX3(h)!, before = h.current();
  expect(v.access()).toBe(denied);
  v.advance('inspect',v.state);
  const intervention = routed ? 'subnet' : 'move';
  const test = {type:'test',intervention} as const;
  expect(v.advance({...test,route:'visit'},v.state)).toBeNull();
  const read = v.advance({...test,route:'loan'},v.state)!;
  const trace = events(routed ? 'X3.subnet' : 'X3.loan');
  station(read.station!, 'spec007:W03', 2, trace.filter(e => e.observer === 'island'));
  const file = {type:'file',path:routed ? 'routed' : 'direct'} as const;
  for (const observer of read.missing) {
    const old = v.state;
    expect(v.advance(file,old)).toBe(old);
    v.advance({type:'read',observer},v.state);
  }
  expect(h.current()).toBe(before);
  expect(v.advance(file,v.state)?.events).toEqual(trace);
  expect(v.state.phase).toBe('proven');
  v.dispose();
}

function bridge(h: Host, helperFirst: boolean) {
  const v = bridgeVisit(h)!, before = h.current();
  for (const key of ['span','meter','trunk'] as const) expect(v.access(key)).toBe(denied);
  const order = helperFirst ? ['helper','trunk','fiber'] as const : ['fiber','trunk','helper'] as const;
  for (const repair of order) v.repair(repair,v.state);
  for (const layer of [1,2] as const) {
    expect(v.observe(layer,v.state,'visit')).toBeNull();
    expect(v.observe(layer,v.state,'loan')?.read).toBe(layer);
  }
  // Correct settings and all three borrowed readings still lack a fresh Layer 3 observation.
  expect(v.file('repaired',v.state)?.phase).toBe('failed');
  expect(h.current()).toBe(before);
  expect(() => h.move('W05')).toThrow(/O04/);
  v.retry(v.state);
  for (const layer of [1,2,3] as const) expect(v.observe(layer,v.state,'loan')?.read).toBe(layer);
  const schedule = events(helperFirst ? 'X1.HTF' : 'X1.loan');
  const final = schedule.slice(schedule.map(e => e.type).lastIndexOf('sample.begin') + 1);
  for (const [index,observer] of ['span','meter','trunk'].entries()) {
    const include = observer === 'trunk' ? ['trunk','arp','fdb'] : [observer];
    station(v.state.stations[index]!, 'spec007:W04', index === 2 ? 2 : 1, final.filter(e => include.includes(e.observer!)));
  }
  expect(v.file('repaired',v.state)?.phase).toBe('proven');
  v.dispose();
}

function crossing(h: Host) {
  const v = beginX8(h)!, before = h.current();
  expect(v.access()).toBe(denied);
  expect(v.advance({type:'test',circuit:'intact',route:'visit'},v.state)).toBeNull();
  const read = v.advance({type:'test',circuit:'intact',route:'loan'},v.state)!;
  const trace = events('X8.loan');
  station(read.station!, 'spec007:W06', 1, trace.filter(e => e.observer === 'wire'));
  const file = {type:'file',ip:'203.0.113.30',mtu:1492} as const;
  for (const action of ['carrier','lcp','ipcp','compare'] as const) {
    const old = v.state;
    expect(v.advance(file,old)).toBe(old);
    v.advance(action,v.state);
  }
  expect(h.current()).toBe(before);
  expect(v.advance(file,v.state)?.events).toEqual(trace);
  expect(v.state.phase).toBe('proven');
  v.dispose();
}

function concert(h: Host, join: boolean) {
  const v = concertVisit(h)!, before = h.current();
  expect(v.access()).toBe(denied);
  v.cross('inspect',v.ticket);
  const probe = {type:'test',intervention:join ? 'static' : 'renew',observeListener:true} as const;
  expect(v.cross({...probe,route:'visit'},v.ticket)).toBeNull();
  const sample = v.cross({...probe,route:'loan'},v.ticket)!;
  station(sample.station!, 'spec007:W16', 2, events(join ? 'X5.static' : 'X5.loan').filter(e => e.observer === 'snoop'));
  expect(sample.events.at(-1)).toMatchObject({observer:'ear',type:'stream.received',port:'audience'});
  expect(h.current()).toBe(before);
  const flood = ['audience','monitor','other','router'];
  expect(v.cross({type:'claim',claim:{restored:true,groupsPerMac:32,unregisteredFlood:flood,localFlood:flood}},
    v.ticket)?.phase).toBe('proven');
  v.dispose();
}

// X4, X6 and X7 offer local instruments. Their common receipts stay on the Wilderness field desks.
function tenant(h: Host, west: boolean) {
  const v = beginX4(h)!, before = h.current();
  expect(v.advance({type:'inspect',route:'loan',service:'bridged'},v.state)?.station)
    .toMatchObject({route:'loan',roomId:'spec007:W18'});
  v.advance({type:'test',intervention:west ? 'west' : 'east'},v.state);
  v.advance({type:'read',observer:'path'},v.state);
  expect(v.advance('file',v.state)?.phase).toBe('read');
  expect(h.current()).toBe(before);
  v.advance({type:'read',observer:'overlay'},v.state);
  expect(v.advance('file',v.state)?.events).toEqual(events(west ? 'X4.west' : 'X4.loan'));
  expect(v.state.phase).toBe('proven');
  v.dispose();
}

function messenger(h: Host, mss: boolean) {
  const v = beginX6(h)!, before = h.current();
  const both = (bytes: number) => [bytes,bytes] as const;
  for (const action of [
    {type:'start',route:'loan',scope:'core',remedy:mss ? 'MSS' : 'MTU'},
    {type:'diagnose',finding:'filtered-feedback'}, {type:'test',limits:both(mss ? 1436 : 1476)},
    'reverse','cross',{type:'diagnose',finding:'correlated-ptb'},
    {type:'test',limits:both(mss ? 1416 : 1476)},'reverse',
  ] as const) {
    const old = v.state;
    expect(v.advance('file',old)).toBe(old);
    expect(v.advance(action,old)).toBeTruthy();
  }
  expect(v.state.setup?.route).toBe('loan');
  expect(v.state.report?.events).toEqual(events(mss ? 'X6.mss' : 'X6.loan'));
  expect(h.current()).toBe(before);
  expect(v.advance('file',v.state)?.phase).toBe('proven');
  v.dispose();
}

function service(h: Host, closed: boolean) {
  const v = beginX7(h)!, before = h.current();
  v.advance({type:'start',route:'loan',sample:closed ? 'second' : 'first'},v.state);
  expect(v.state.setup?.route).toBe('loan');
  const file = {type:'file',finding:closed ? 'closed' : 'denied'} as const;
  for (const step of ['ping','rules','desk'] as const) {
    expect(v.advance(file,v.state)?.phase).toBe('read');
    v.advance(step,v.state);
  }
  expect(h.current()).toBe(before);
  expect(v.advance(file,v.state)?.events).toEqual(events(closed ? 'X7.listener-loan' : 'X7.loan'));
  expect(v.state.phase).toBe('proven');
  v.dispose();
}

function toConcert(h: Host) {
  h.move('W08');
  const v = masqueradeVisit(h)!;
  for (const action of ['unfold','summary','masks','v2','no-auto','match-LR',
    {type:'retest',identify:'t60.LR',diagnosis:'authentication-mismatch'},'L-to-R','R-to-L','file'] as const) {
    v.advance(action,v.state);
  }
  expect(v.state.phase).toBe('proven');
  v.dispose();
  for (const room of ['W09','W10','W12','W13','W14','W16']) h.move(room);
}

function toBridge(h: Host) {
  const v = expressVisit(h)!;
  v.advance({type:'run',imports:{RED:['64496:101'],BLUE:['64496:102']},order:['RED','BLUE'],
    prediction:{uniqueBy:'RD',importBy:'RT',switchBy:'top-label',steps:['push','swap','PHP','service-pop'],
      afterPhp:['service-only'],wireOverhead:50,minimumIpMtu:1550,ipEnvelope:['inner-frame','VXLAN','UDP','IPv4']}},v.state);
  expect(v.advance('file',v.state)?.phase).toBe('proven');
  v.dispose();
  h.move('W17');
  throughPortal(h);
  for (const room of ['W20','W22','W23']) h.move(room);
}

function earlier(image: WildernessSnapshot) {
  const {episodes:{spec001,spec002},outcomeHistory,player,notebook} = image;
  return JSON.stringify({spec001,spec002,outcomeHistory,player,notebook});
}

function readBoth(valid: WildernessSnapshot[], invalid: WildernessSnapshot[]) {
  const images = [...valid,...invalid].map(image => Buffer.from(JSON.stringify(image)));
  const codes = images.map((bytes,i) => {
    const result = reader.readNative(bytes);
    expect(result.status).toBe(i < valid.length ? 'ready' : 'invalid');
    expect(result.canAutosave || result.canReplace).toBe(false);
    expect(Buffer.from(result.originalBytes).equals(bytes)).toBe(true);
    return result.status === 'invalid' ? result.code : result.status;
  });
  const output = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php',
    ['-d','auto_prepend_file=','-d','auto_append_file=','tests/state/wilderness/campaign-parity.php'],
    {input:images.map(b => b.toString('base64')).join('\n')+'\n',encoding:'utf8',env:{LANG:'C',LC_ALL:'C'},timeout:30000});
  expect(output.trim().split('\n').map(line => JSON.parse(line)[0])).toEqual(codes);
}

it.each([
  {start:'Level 3 only', alternate:false},
  {start:'free W03 then Level 3 only', alternate:true},
])('plays every ticket from $start with no earlier visits', ({ alternate }) => {
  // game() starts through the real entry transition. Its only possible grant is episode3.
  const h = game(), start = h.current(), untouched = earlier(start);
  expect(start.episodes.spec007).toMatchObject({entry:'direct',activeRun:{origin:{kind:'direct'},roomId:'spec007:W01'}});
  expect(segment(start).proofs).toEqual({});
  const valid = [start], invalid: WildernessSnapshot[] = [];
  function reopen(ticket: string, badFields: object) {
    const image = h.current(), {journal,proofs} = segment(image);
    expect(earlier(image)).toBe(untouched);
    expect(h.access.canRequestSave).toBe(true);
    const key = 'spec007:' + ticket, id = proofs[key];
    const row = journal.evidence.find(e => e.id === id)!;
    expect(row).toMatchObject({subjectId:key,kind:'proof',staleReason:null,
      scope:['X1','X2','X6'].includes(ticket) ? 'core' : 'station'});
    expect(row.basisIds).toEqual(journal.evidence.filter(e => e.subjectId === key && e.id !== id).map(e => e.id));
    const objective = ticket === 'X2' ? 'spec007:O03' : ticket === 'X1' ? 'spec007:O04' : null;
    if (objective) expect(journal.evidence.find(e => e.id === proofs[objective])?.basisIds).toEqual([id]);
    valid.push(image);
    const changed = structuredClone(image);
    Object.assign(segment(changed).journal.evidence.find(e => e.id === id)!.fields,badFields);
    invalid.push(changed);
    const stale = structuredClone(image);
    Object.assign(segment(stale).journal.evidence.find(e => e.subjectId === key)!,{staleReason:'retry'});
    invalid.push(stale);
    const restored = reader.readNative(Buffer.from(JSON.stringify(image)));
    if (restored.status !== 'ready') throw Error(restored.status);
    h.state.snapshot = restored.snapshot;
  }

  h.state.allowed = !alternate;
  h.move('W03');
  expect(h.access.play?.loanIds).toEqual(['spec007:X2','spec007:X3']);
  gatehouse(h);
  reopen('X2',{active:'Henry'});
  if (alternate) {
    expect(h.access.travel.begin({kind:'walk',roomId:'spec007:W04'})).toMatchObject({ok:false,reason:'access'});
    h.state.allowed = true;
  }
  island(h,alternate);
  reopen('X3',{arp:'unanswered'});
  h.move('W04');
  bridge(h,alternate);
  reopen('X1',{exchange:['Discover','Offer','Request']});
  h.move('W05');
  h.move('W06');
  crossing(h);
  reopen('X8',{pppoeMtu:1500});
  toConcert(h);
  concert(h,alternate);
  reopen('X5',{renewed:['router']});
  for (const room of ['W15','W17','W18']) h.move(room);
  tenant(h,alternate);
  reopen('X4',{tenant:false});
  toBridge(h);
  messenger(h,alternate);
  reopen('X6',{backBytes:[1280]});
  expect(() => h.move('W24')).toThrow(/O23/);
  const v = universesVisit(h)!;
  solveUniverses(v);
  expect(v.advance('file',v.state)?.phase).toBe('proven');
  v.dispose();
  h.move('W24');
  service(h,alternate);
  reopen('X7',{echoReply:false});

  const final = h.current(), {proofs,journal} = segment(final);
  expect(Object.keys(proofs).sort()).toEqual(['O03','O04','O08','O17','O18','O23','X1','X2','X3','X4','X5','X6','X7','X8']
    .map(id => 'spec007:'+id));
  expect(journal.evidence.every(e => e.route !== 'visit' && e.sourceRoomId === e.roomId)).toBe(true);
  expect(journal.evidence.filter(e => e.subjectId.startsWith('spec007:X'))
    .map(e => [e.stepId,e.roomId.slice(-3),e.route,e.layer,e.atMs])).toEqual([
    ['gratuitous-reply','W03','loan',2,10000], ['gateway-takeover','W03','field',3,10000],
    ['islands','W03','loan',3,0], ['span','W04','loan',1,0], ['meter','W04','loan',1,0],
    ['trunk','W04','loan',2,0], ['lease','W04','field',3,0], ['ppp','W06','loan',3,0],
    ['membership','W16','loan',3,0], ['tenant','W18','field',3,0],
    ['tunnel-v4','W17','field',3,0], ['tunnel-v6','W23','field',3,0], ['service','W24','field',3,0],
  ]);
  const follow = wildernessFollowUp(final)!;
  expect(follow).toMatchObject({accord:null,verdict:null,invitation:null});
  expect(follow.questions.map(q => [q.ticketId,q.layer3Credit])).toEqual(
    alternate ? [['spec007:X6',0],['spec007:X7',0]] : [['spec007:X7',0]]);
  // A loan cannot cite a measurement taken in the earlier room, even at a free opening stop.
  for (const [step,sourceRoomId] of Object.entries({
    'gratuitous-reply':'spec002:C03', islands:'spec002:C05', span:'spec001:R11', meter:'spec001:R06',
    trunk:'spec002:C06', ppp:'spec001:R03', membership:'spec002:C03',
  })) {
    const wrong = structuredClone(final);
    Object.assign(segment(wrong).journal.evidence.find(e => e.route === 'loan' && e.stepId === step)!,{sourceRoomId});
    invalid.push(wrong);
  }
  readBoth(valid,invalid);
});

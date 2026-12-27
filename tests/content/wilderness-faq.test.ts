// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0.
import { createHash } from 'node:crypto';
import { beforeWebUpdate } from './faq-editions';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { rooms, edges } from '../../content/spec007/map.json';
import { discoveries } from '../../content/spec007/discoveries.json';
import { rooms as practices } from '../../content/spec007/practices.json';
import { quests } from '../../content/spec007/quests.json';
import { models } from '../../specs/007-network-endless-wilderness/contracts/models.json';
import { titles, verdictWarning, type VerdictOption } from '../../src/state/wilderness/verdict-docket';

const read = (file: string) => readFileSync(file, 'utf8');
const digest = (text: string) => createHash('sha256').update(text).digest('hex');
const evidence = (name: string) => JSON.parse(read('docs/evidence/spec007/T196/' + name + '.json'));
const guide = read('public/guides/wilderness/faq.txt');
const lock = read('docs/evidence/spec007/oracle-lock.json');
const number = (n: number) => String(n).padStart(2, '0');
const flatten = (s: string) => s.replace(/[’‘]/g, "'").replaceAll('·', '|')
  .replaceAll('→', '->').replaceAll('–', '-').replace(/\s+/g, ' ').trim();

interface Case {
  id: string;
  scope: string;
  profile: string;
  model: string;
  version: number;
  expected: { outcome: string; events: { missing?: string[] }[] };
}
interface Journey {
  rooms: number;
  buttons: Record<string,string[]>;
  answers: Record<string,string[]>;
  choices: { id: number; selected: string[] }[];
}
interface Warning { trigger: string; confirm: string; cancel: string; copy: string[] }
interface Answer {
  line: number;
  end: number;
  sha256: string;
  task: string;
  model: string;
  scope: string;
  profile: string;
  outcome: string;
}
const index: {
  lock: string; guide: string; jumps: Record<string,number>; answers: Record<string,Answer>; duplicates: string[][];
} = evidence('index');
const journeys: { result: Record<string,Journey>; warnings: Record<string,Warning> } = evidence('field');
const sideTrips: { result: Record<string,{tickets: Record<string,string[]>}> } = evidence('tickets');
const visits: Record<string,{labs: string[]; activities: Record<string,string[]>}> = evidence('optional').visits;

function sections(text: string) {
  if (!text.endsWith('\n') || /[^ -~\n]| +\n/.test(text)) throw Error('LF and printable ASCII only');
  const headers = new Map<string, number>();
  const rows = text.split('\n');
  for (const [line, row] of rows.entries()) {
    if (row.length > 77) throw Error('Width at line ' + (line + 1));
    if (!row.startsWith('[')) continue;
    const id = row.match(/^\[([A-Za-z0-9.-]+)\] .+$/)?.[1];
    if (!id || headers.has(id)) throw Error('Bad or repeated target at line ' + (line + 1));
    headers.set(id, line);
  }
  const keys = [...headers];
  const values = new Map(keys.map(([id, start], i) => [id, flatten(rows.slice(start, keys[i + 1]?.[1]).join(' '))]));
  return {
    rows, headers, get(id: string) {
      const body = values.get(id);
      if (!body) throw Error('Missing target ' + id);
      return body;
    },
  };
}
const book = sections(guide);
const section = book.get;
function contains(text: string, words: string[]) {
  for (const word of words) {
    if (!text.includes(flatten(word))) throw Error('Missing ' + word + ' near ' + text.slice(0, 40));
  }
}

it('keeps one spoiler edition, printable line lengths and literal Find targets', () => {
  expect(guide.slice(0, 800)).toContain('FULL SPOILERS');
  expect(guide).toContain('[EW13] W13 THE BORDER GATEWAY BAZAAR');
  expect(Math.max(...book.rows.map(s => s.length))).toBeLessThanOrEqual(77);
  const names = [...book.headers.keys()];
  expect(new Set(names.map(n => n.toLowerCase())).size).toBe(names.length);
  expect([...guide.matchAll(/\[([A-Za-z0-9.-]+)\]/g)].map(m => m[1])).toEqual(names);
  const sheets = Array.from({length:6}, (_,i) => 'WS'+number(i+1));
  expect([...book.headers.keys()].slice(-6)).toEqual(sheets);
  expect(book.headers.size).toBe(2074 + sheets.length);
  const general = 'QUICK START KEYS ROADS LINK DUAL AFTER RETRY RETURN REPLAY SAVE TICKETS PARTY EXTRAS QUESTS FINDS LABS PRINT ANSWERS T026 T027';
  for (const code of general.split(' ')) expect(section(code)).toContain('[' + code + ']');
  for (const [code, line] of Object.entries(index.jumps)) expect(book.headers.get(code)).toBe(line - 1);
  expect(Object.keys(index.jumps)).toHaveLength(293 + sheets.length);
  contains(section('PRINT'), ['Network Quest', 'The Endless Wilderness', "The Pathfinder's Field Guide",
    '21 DEC 2026', 'Campaign data 3.0.0', 'John Capobianco', 'OpenAI Codex', 'creativecommons.org/licenses/by/4.0/',
    'guides/wilderness/faq.txt', '95% scale']);
  contains(section('ANSWERS'), ['1,781', 'FULL TECHNICAL SPOILERS', 'authoring-error', 'No learner fault']);
  expect(digest(beforeWebUpdate('wilderness/faq', guide))).toBe(index.guide);
});

it('maps the actual roads, both directions, ordered stops and all 23 prerequisites', () => {
  expect(rooms).toHaveLength(24);
  expect(edges).toHaveLength(29);
  const map = section('ROADS');
  const contents = flatten(guide.slice(0, guide.indexOf('[QUICK]')));
  for (const [i,room] of rooms.entries()) {
    const code = room.id.slice(-3), n = code.slice(1);
    contains(contents,['E' + code + ' ' + room.name]);
    contains(section('E' + code),[code + ' ' + room.name.toUpperCase(), 'O' + n, 'NW' + n, 'P' + n, 'LAB' + n]);
    const neighbors = edges.flatMap(({from,to}) => from === room.id ? [to] : to === room.id ? [from] : []);
    contains(map,[code + ' ' + neighbors.map(id => id.slice(-3)).sort().join(', ')]);
    const model = models[i]!;
    contains(section('NW' + n),[model.title, model.deck, ...model.paperReferences]);
    contains(section('LAB' + n),[code, model.id, model.title]);
  }
  const route = [...section('QUICK').matchAll(/\b\d\d(?: - \d\d)+/g)].flatMap(m => m[0].split(' - '));
  expect(new Set(route).size).toBe(24);
  for (const [i,n] of route.entries()) {
    if (!i || route[i-1] === n) continue;
    const a = 'spec007:W' + route[i-1], b = 'spec007:W' + n;
    expect(edges.some(e => (e.from===a && e.to===b) || (e.from===b && e.to===a)),a+' to '+b).toBe(true);
  }
  contains(map,['O04 for W05','O08 for W09','O17 for W19','O18 and O23 together open W24']);
  contains(section('EW24'),['Before ANY verdict','23 distinct current O01-O23','X2 and X1','X6 fieldwork','Missing O07']);
});

it('tracks observed button names, selected labels and numeric inputs in both playable routes', () => {
  for (const branch of ['Link-State','DUAL']) {
    const trail = journeys.result[branch]!;
    expect(trail.rooms).toBe(24);
    expect(Object.keys(trail.buttons)).toHaveLength(24);
    for (const [room,buttons] of Object.entries(trail.buttons)) {
      const extra = room==='W23' ? section('X6') : room==='W09' ? section('LINK') + section('DUAL') : '';
      contains(section('E'+room) + ' ' + extra, [...buttons,...(trail.answers[room] ?? [])]);
    }
    expect(trail.choices).toHaveLength(6);
    for (const choice of trail.choices) contains(section('EW24')+' '+section('EW-E'+choice.id),choice.selected);
    const tickets = sideTrips.result[branch]!.tickets;
    expect(Object.keys(tickets).sort()).toEqual(['X3','X4','X5','X7','X8']);
    for (const [id,steps] of Object.entries(tickets)) contains(section(id),steps);
  }
  for (let i=1;i<=8;i++) expect(section('X'+i)).toContain('[X'+i+']');
  contains(section('X4'),['East RED with Layer 3 VNI 50000','Read tenant','Read client']);
  contains(section('NW18.x4.restore-vrf'),['W RED','50050']);
  contains(section('X6'),['EW-E3 fieldwork','Optional station only','1436','1416','1400','1476 both ways']);
  contains(section('X7'),['no Layer 3 proof','no listener']);
});

it('preserves the exact warning, back action, focused cancellation and confirmation for all nine prompts', () => {
  const sectionsByKey: Record<string,string> = {
    'Link-State':'LINK', DUAL:'DUAL', E1:'EW-E1', E1open:'EW-E1', E2:'EW-E2', E3:'EW-E3', E4:'EW-E4',
    'Return to the Observatory':'RETURN','Replay the Wilderness':'REPLAY',
  };
  expect(Object.keys(journeys.warnings).sort()).toEqual(Object.keys(sectionsByKey).sort());
  for (const [key,id] of Object.entries(sectionsByKey)) {
    const w = journeys.warnings[key]!;
    expect(w.cancel).toBe('Back to preparation');
    contains(section(id), [w.trigger,w.copy.join(' '),w.cancel+' / '+w.confirm]);
    if (key.startsWith('E')) {
      const choice = ('spec007:' + id) as VerdictOption;
      const current = verdictWarning(choice,false,key==='E1open');
      expect(w.copy).toEqual([current.title,current.text]);
      expect(w.confirm).toBe('Sign '+titles[choice]);
      expect(w.cancel).toBe(current.focus);
      contains(section('SAVE'),[verdictWarning(choice,true,false).text.split('Replay retires the whole run. ')[1]!]);
    }
  }
  contains(section('START'),['IC-E1','IC-E2','IC-E3','same adventure','latest','The Blank Atlas']);
  contains(section('SAVE'),['one slot','Account saving is unavailable here','No guest signature',
    'Resume first import','Retry same operation','Review account instead','Read account again','Retry the same signature','Confirmed logout clears memory']);
  contains(section('SAVE'),['Update account save','original expedition keeps its dispatch','supporting readings','place and notes']);
  contains(section('PARTY'),['W19 adds Hop Limit']);
  contains(section('LAB06D'),['Test 1,493 bytes','Open X8','95 m | silent link']);
  contains(section('LAB21A'),['last 24 bits','MLD and IGMP snooping']);
  contains(section('LAB21B'),['unicast reply','STALE neighbour']);
  contains(section('LAB21C'),['wait for an RA','RA Guard']);
  contains(section('LAB24'),['Both + W23','Send the letter','before signing']);
  contains(section('EW24'),['Back to preparation or Escape cancels','focus back on Review']);
});

it('names all 112 station stops, 24 practices, 16 quests and 36 optional discoveries without exposing their facts', () => {
  const labs = Object.values(visits).flatMap(v=>v.labs);
  expect(new Set(labs).size).toBe(112);
  for (const [code,v] of Object.entries(visits)) {
    for (const id of v.labs) expect(id).toMatch(new RegExp('^LAB'+code.slice(1)+'[A-Z]$'));
    for (const [id,steps] of Object.entries(v.activities)) contains(section(id),steps);
  }
  expect(Object.keys(practices)).toHaveLength(24);
  for (const [code,p] of Object.entries(practices)) contains(section('P'+code.slice(1)),[code,p.entry,p.title]);
  expect(Object.keys(quests)).toHaveLength(16);
  for (const [id,q] of Object.entries(quests)) {
    contains(section(id),[q.roomId.slice(-3),q.title,q.entry]);
    contains(section('E'+q.roomId.slice(-3)),[id]);
  }
  contains(section('FINDS'),['SECOND SPOILER WARNING','Leave before the optional follow-up','unclaimed']);
  expect(discoveries).toHaveLength(36);
  const printed = flatten(guide);
  for (const [i,d] of discoveries.entries()) {
    const id = 'D'+number(i+1);
    contains(section(id),[d.roomId.slice(-3),d.title,d.station || d.target,d.trigger.action]);
    contains(section('E'+d.roomId.slice(-3)),[id]);
    expect(printed.includes(flatten(d.fact)),id).toBe(false);
  }
});

it('keeps the decisive facts and counterexamples in their own model and variant', () => {
  const facts: Record<string,string[]> = {
    'NW01.spare':['203.0.113.2','TTL 63','O01'],
    'NW02.plan.classic':['.244/30','.248/29','.240','.241','/31'],
    'NW03.gate.no-preempt':['Harriet stays active','33000 ms'],
    'NW04.order.fht':['Fiber, helper, trunk','10.40.0.31'],
    'NW05.pass':['.10, .6, .14, .10, .26, .26'],
    'NW06.recovery.before-reply':['3019','B10','3020'],
    'NW07.wrong-direction':['r1.CB','withdrawal at B'],
    'NW08.repair.1':['t60.LR','authentication','v2','disable auto summary','match keys','R -> L'],
    'NW09.spf.both':['8/5/9/7','ACBD','10/5/11/7','ACED and ABD'],
    'NW10.election.timeline':['R3/R2, R3/R2, R2/Bruno, Bruno/R1'],
    'NW11.pass.strict':['30','fails the strict comparison','Y takes over without querying'],
    'NW12.exit.nearest':['Sphinx, Sphinx, Gate'],
    'NW13.session.bazaar':["B's remote AS to 64496",'Established'],
    'NW14.treaty.prefer':['Q wins','local preference 200 over 100'],
    'NW15.library.link-rose':['RED then BLUE','OSPF 77'],
    'NW15.library.dual-bell':['BLUE then RED','EIGRP tag 88'],
    'NW16.concert.whole':['01:00:5e:01:01:01','32 groups','Forward, drop, forward, drop'],
    'NW17.esp.one-over':['1439','15 padding bytes','1512','1438','1398'],
    'NW18.express.cards':['160 to 240','401 into RED','402 into BLUE'],
    'NW19.render.first':['2001:db8::1:0:0:1'],
    'NW20.zone.wrong':['fe80::1%eth0'],
    'NW21.seal.scheduled':['ff02::1:ffcd:1234','33:33:ff:cd:12:34','SLAAC after DAD','RA for default'],
    'NW22.mtu.resize':['1281','Packet Too Big','1280','1233'],
    'NW23.bridge.different-session':['50231','b23','s23alt'],
    'NW24.handoff.unverified':['both families unverified','The Great Crossing remains unavailable'],
    'T026.X6.mss':['IPv4 offers to 1436','IPv6 offers to 1416'],
    'T026.X7.replay-observatory':['W09','X1, X2, X3 and X8','Retire X4-X7'],
    'T027.LS.E1.losing25':['At equal /25 length','lower AD'],
    'T027.DUAL.E3.foreign6':['different run','W17 and W23'],
    'T027.history.returned.retired':['old O09 is retired','W09'],
    'T027.history.replayed.retired':['O01','previous run','W01'],
  };
  for (const [id,words] of Object.entries(facts)) contains(section(id),words);
});

function verifyRows(rows: string[], id: string, record: Answer) {
  const {line,end,scope,profile,outcome,sha256} = record;
  if (rows[line-1] !== '['+id+'] '+scope+' | '+outcome+' | '+profile) throw Error('Heading '+id);
  const body = rows.slice(line,end);
  if (end<=line || rows[end]!=='' || body.some(s=>!s.startsWith('  '))) throw Error('Bounds '+id);
  if (digest(body.join('\n')+'\n') !== sha256) throw Error('Answer '+id);
  return flatten(body.join(' '));
}

it('matches every reviewed answer to its own locked case, scope, result, profile and exact prose', () => {
  expect(digest(lock)).toBe(index.lock);
  const decks: {path: string; task: string; sha256: string; cases:number}[] = JSON.parse(lock).decks;
  expect(decks.map(d=>d.task)).toEqual(Array.from({length:20},(_,i)=>'T0'+number(i+8)));
  const groups = new Map<string,string[]>();
  const ids = new Set<string>();
  const outcomes: Record<string,number> = {};
  const omissions = new Set<string>();
  for (const deck of decks) {
    const source=read(deck.path);
    expect(digest(source)).toBe(deck.sha256);
    const cases: Case[] = JSON.parse(source).cases;
    expect(cases.length).toBe(deck.cases);
    for (const {id,scope,model,version,profile,expected} of cases) {
      const answer = index.answers[id]!;
      expect(ids.has(id),id).toBe(false);
      ids.add(id);
      expect([answer.task,answer.model,answer.scope,answer.profile,answer.outcome,version],id)
        .toEqual([deck.task,model,scope,profile,expected.outcome,1]);
      const body=verifyRows(book.rows,id,answer);
      expect(body.length,id).toBeGreaterThan(15);
      if (id.includes('.omit.O')) {
        const missing = expected.events[0]!.missing![0]!.slice(-3);
        expect(id.endsWith(missing)).toBe(true);
        contains(body,[missing,'W'+missing.slice(-2)]);
        omissions.add(id);
      }
      if (id.startsWith('T027.')) {
        for (const missing of expected.events[0]?.missing ?? []) contains(body,[missing.slice(-3)]);
      }
      if (id.startsWith('T026.') && id.endsWith('.retry')) contains(body,['attempt 2']);
      const values = groups.get(answer.sha256) ?? [];
      values.push(id);
      groups.set(answer.sha256,values);
      outcomes[scope]=(outcomes[scope] ?? 0)+1;
    }
  }
  const needed = ['LS','DUAL'].flatMap(branch=>[1,2,3,4].flatMap(v=>
    Array.from({length:23},(_,i)=>'T027.'+branch+'.E'+v+'.omit.O'+number(i+1))));
  expect(omissions).toEqual(new Set(needed));
  expect(ids.size).toBe(1781);
  expect(Object.keys(index.answers).length).toBe(ids.size);
  expect(outcomes).toEqual({core:1135,station:646});
  expect([...groups.values()].filter(ids=>ids.length>1)).toEqual(index.duplicates);
  expect(index.duplicates.flat().every(id=>id.startsWith('T027.'))).toBe(true);
  for (const group of index.duplicates) {
    expect(new Set(group.map(id=>index.answers[id]!.outcome)).size).toBe(1);
  }
});

it('rejects malformed targets, clipped lines, invisible characters, swapped results and stale answers on isolated copies', () => {
  expect(()=>sections(guide.replace('[EW14]','[EW13]'))).toThrow(/repeated/);
  expect(()=>sections(guide.replace('FULL SPOILERS','X'.repeat(78)))).toThrow(/Width/);
  expect(()=>sections(guide.replace('FULL SPOILERS','FULL\u200b SPOILERS'))).toThrow(/ASCII/);
  expect(()=>sections(guide.replace('\n','\r\n'))).toThrow(/ASCII/);
  const id='NW18.x4.restore-vrf', row=index.answers[id]!;
  const wrongEndpoint=[...book.rows];
  wrongEndpoint[row.line]=wrongEndpoint[row.line]!.replace('50050','50000');
  expect(()=>verifyRows(wrongEndpoint,id,row)).toThrow(/Answer/);
  const wrongOutcome=[...book.rows];
  wrongOutcome[row.line-1]=wrongOutcome[row.line-1]!.replace('accepted','rejected');
  expect(()=>verifyRows(wrongOutcome,id,row)).toThrow(/Heading/);
  const foreign=[...book.rows];
  foreign[row.line]=book.rows[index.answers['T026.X4.associate']!.line]!;
  expect(()=>verifyRows(foreign,id,row)).toThrow(/Answer/);
  expect(()=>contains(section('EW-E1').replaceAll('The leak remains unfiltered.', ''),journeys.warnings['E1open']!.copy)).toThrow(/Missing/);
});

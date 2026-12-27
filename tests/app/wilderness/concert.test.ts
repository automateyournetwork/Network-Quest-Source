// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { observatoryVisit } from '../../../src/app/wilderness/observatory-visit.ts';
import { createAccord } from '../../../src/state/wilderness/accord.ts';
import { toCanopy } from './observatory-campaign.ts';
import { concertVisit, type ConcertVisit } from '../../../src/app/wilderness/concert-visit.ts';
import { concertCaption } from '../../../src/app/wilderness/concert-reader.ts';
import type { ConcertAnswer, EchoClaim, EchoIntervention } from '../../../src/domain/network/multicast.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { wildernessAtlasView } from '../../../src/ui/wilderness/atlas.ts';
import deck from '../../fixtures/spec007/T020/cases.json' with { type: 'json' };
import { concertHost } from './concert-campaign.ts';
import { game, segment } from './road-campaign.ts';

const O = 'spec007:O16', X = 'spec007:X5', room = 'spec007:W16';
const rows = (s: WildernessSnapshot) => segment(s).journal.evidence.filter(e => [O,X].includes(e.subjectId));
const sample = (id: string) => deck.cases.find(c => c.id === 'NW16.' + id)!;
const answer = (name = 'whole') => structuredClone(sample('concert.' + name).action.answer) as ConcertAnswer;
const claim = (name = 'renew') => structuredClone(sample('X5.' + name).action.claim) as EchoClaim;
const cases = JSON.parse(readFileSync('tests/fixtures/spec007/T026/cases.json','utf8')).cases;
const atSwitch = (id: string) => cases.find((c: {id: string}) => c.id === 'T026.X5.' + id).expected.events
  .filter((e: {observer?: string}) => e.observer === 'snoop');
const objective = { mac: '01:00:5e:01:01:01', aliases: 32, shared: '192.0.2.16', source: '198.51.100.16',
  rpf: 'north', egress: ['audience','router'] };
const membership = { atExpiry: ['router'], renewed: ['audience','router'] };
function route(a = answer()) {
  return [{ type: 'seat', groupsPerMac: a.groupsPerMac, macs: a.macs, egress: a.egress },
    { type: 'conduct', toward: a.sharedToward, decisions: a.decisions.slice(0,2) },
    { type: 'conduct', toward: a.sourceToward, decisions: a.decisions.slice(2) }] as const;
}
function file(v: ConcertVisit, a = answer()) {
  for (const step of route(a)) v.advance(step, v.state);
  return v.advance('file', v.state);
}
function probe(v: ConcertVisit, intervention: EchoIntervention = 'renew', route: 'loan'|'visit' = 'loan', observeListener = true) {
  if (v.ticket.phase === 'ready') v.cross('inspect', v.ticket);
  return v.cross({ type:'test', intervention, route, observeListener }, v.ticket);
}
function submit(v: ConcertVisit, name = 'renew') {
  return v.cross({ type: 'claim', claim: claim(name) }, v.ticket);
}

describe('T130 · The concert nobody asked for', () => {
  it('reports the observed tree without disclosing the next incoming interface', () => {
    const v = concertVisit(concertHost())!;
    const [seat, shared, source] = route();
    v.advance(seat, v.state);
    const first = v.advance(shared, v.state)!;
    expect(first.events.at(-1)!.ms).toBe(12);
    expect(concertCaption(first)).not.toMatch(/North|late west|direct branch/i);
    expect(concertCaption(first)).toContain('West passed and east failed on the shared tree.');
    expect(concertCaption(first)).toContain('13 ms');
    const second = v.advance(source, first)!;
    expect(second.events.at(-1)!.ms).toBe(14);
    expect(concertCaption(second)).toContain('North passed');
    expect(concertCaption(second)).toContain('late west copy drops');
  });
  it('needs a playable W16 and leaves both roads open with no accord', () => {
    expect(concertVisit(game())).toBeNull();
    const h = concertHost();
    expect(wildernessAtlasView(h.current())!.rooms.find(r => r.roomId === room)!.exits.map(e => [e.roomId,e.gate.open]))
      .toEqual([['spec007:W14',true],['spec007:W15',true]]);
    h.state.allowed = false;
    expect(h.access.visit(room)).toBe(true);
    expect(concertVisit(h)).toBeNull();
  });
  it.each(['whole','port-order'])('observes the two trees, files %s alone and returns with a retained proof', name => {
    const h = concertHost(), v = concertVisit(h)!, s = h.current();
    const steps = route(answer(name));
    const events = sample('concert.' + name).expected.events;
    for (const [i, step] of steps.entries()) {
      const old = v.state;
      expect(v.advance('file',old)).toBe(old);
      const next = v.advance(step,old)!;
      expect(next.events).toEqual(events.filter(e => e.ms <= [10,12,14][i]!));
      expect(v.advance(step,old)).toBe(next);
      expect(h.current()).toBe(s);
    }
    const before = v.state;
    expect(v.advance('file',before)).toMatchObject({ phase:'proven', fields: objective });
    expect(v.advance('file',before)).toBe(v.state);
    expect(rows(h.current())).toMatchObject([{ subjectId:O, fields: objective, route:'field', kind:'proof', attempt:1 }]);
    expect(segment(h.current()).proofs).toEqual({ ...segment(s).proofs, [O]: rows(h.current())[0]!.id });
    h.move('W15'); h.move('W16','atlas');
    const back = concertVisit(h)!;
    expect(back.state).toMatchObject({ phase:'proven', fields: objective, events:[] });
    expect(back.ticket.phase).toBe('ready');
    expect(file(back)).toBe(back.state);
    expect(h.state.installs).toBe(3);
  });
  it.each(['unique','lost-bit','broadcast','hairpin','toward-source-too-soon','still-rp','stale-copy'])('rejects %s and allows a fresh attempt', name => {
    const h = concertHost(), v = concertVisit(h)!, s = h.current();
    const bad = file(v,answer(name))!;
    expect(bad.phase).toBe('failed');
    expect(bad.reason).toBe((sample('concert.'+name).expected.events.at(-1)! as {field?:string}).field);
    expect(h.current()).toBe(s);
    expect(v.advance('retry',bad)).toMatchObject({ phase:'ready', attempt:2, stale:[{ events:bad.events }] });
    expect(file(v)!.phase).toBe('proven');
    expect(rows(h.current())[0]!.attempt).toBe(2);
  });
  it('keeps malformed input outside learner outcomes', () => {
    const h = concertHost(), v = concertVisit(h)!;
    const a = answer();
    Object.assign(a.macs,{ extra:'bogus' });
    expect(file(v,a)).toBeNull();
    expect(v.state.reason).toBeNull();
    expect(rows(h.current())).toEqual([]);
  });
});

describe('T130 · The concert across the kingdoms', () => {
  it.each(['loan','visit'] as const)('keeps %s separate from fieldwork in both orders and both recoveries', route => {
    for (const first of [true,false]) for (const remedy of ['renew','static'] as const) {
      const h = concertHost(route === 'visit' ? 'span' : undefined), v = concertVisit(h)!, s = h.current();
      if (first) expect(file(v)?.phase).toBe('proven');
      const before = h.current();
      const reading = probe(v,remedy,route)!;
      expect(reading.events).toEqual(sample('X5.'+remedy).expected.events.slice(0,-1));
      expect(reading.station?.events).toEqual(atSwitch(remedy));
      expect(reading.station?.layer).toBe(2);
      expect(h.current()).toBe(before);
      expect(submit(v)?.phase).toBe('proven');
      const sourceRoomId = route === 'visit' ? 'spec002:C03' : room;
      const x = rows(h.current()).find(e => e.subjectId === X)!;
      expect(x).toMatchObject({ fields:membership, roomId:room, sourceRoomId, route, configurationRevision:1, attempt:1,
        scope:'station', kind:'proof', stepId:'membership' });
      expect(segment(h.current()).proofs).toEqual({ ...segment(before).proofs, [X]: x.id });
      if (!first) expect(file(v)?.phase).toBe('proven');
      expect(h.state.installs).toBe(4);
      expect(h.current().episodes.spec001).toEqual(s.episodes.spec001);
      expect(h.current().episodes.spec002).toEqual(s.episodes.spec002);
      expect(h.current().player).toEqual(s.player);
      expect(h.current().outcomeHistory).toEqual(s.outcomeHistory);
      expect(segment(h.current()).choices).toEqual(segment(s).choices);
      h.move('W14'); h.move('W16');
      const again = concertVisit(h)!;
      expect(again.ticket).toMatchObject({ phase:'proven', proof:x, events:[], station:null });
      expect(again.state.fields).toEqual(objective);
      expect(submit(again)).toBe(again.ticket);
      expect(h.state.installs).toBe(4);
    }
  });
  it.each([
    ['expiry','none'],['query-only','querier'],['other-group','wrong-group'],['other-port','wrong-static'],
    ['rpf','wrong-rpf'],['no-receipt','static'],['query-no-receipt','renew'],['unique','renew'],
    ['miss-flood','static'],['confuse-control','renew'],
  ] as const)('preserves %s evidence without granting credit and retries by loan', (name, intervention) => {
    const h = concertHost('courier'), v = concertVisit(h)!, s = h.current();
    const record = sample('X5.'+name);
    const before = probe(v,intervention,'visit',record.action.observeListener)!;
    expect(before.events).toEqual(record.expected.events.slice(0,-1));
    const failed = submit(v,name)!;
    expect(failed).toMatchObject({ phase:'failed', reason:(record.expected.events.at(-1)! as {reason?:string}).reason });
    expect(h.current()).toBe(s);
    const next = v.cross('retry',failed)!;
    expect(next).toMatchObject({ phase:'ready', attempt:2, stale:[{events:before.events}], station:null });
    expect(v.cross({ type:'claim', claim:claim() },before)).toBe(next);
    expect(submit(v)).toBe(next);
    probe(v);
    expect(submit(v)?.phase).toBe('proven');
    expect(rows(h.current())).toMatchObject([{subjectId:X,route:'loan',attempt:2,configurationRevision:before.revision + 1}]);
  });
  it('refuses an unavailable visit without a silent loan, keeps inspection unscored and exits freely', () => {
    const h = concertHost(), v = concertVisit(h)!, s = h.current();
    expect(v.access()).toBe('earlier-access-unavailable');
    expect(probe(v,'renew','visit')).toBeNull();
    expect(v.ticket.station).toBeNull();
    expect(v.ticket.events.at(-1)?.ms).toBe(260003);
    expect(submit(v)).toBe(v.ticket);
    expect(h.current()).toBe(s);
    v.dispose();
    h.move('W14');
    expect(rows(h.current())).toEqual([]);
  });
  it('invalidates readings even when a setting is restored, retaining the old reason and requiring a new sample', () => {
    const h = concertHost('span'), v = concertVisit(h)!;
    const a = probe(v,'renew','visit')!;
    const b = v.cross('change', a)!;
    expect(b.stale).toMatchObject([{ reason:'configuration',events:a.events }]);
    expect(submit(v)).toBe(b);
    const c = probe(v,'renew','visit')!;
    expect(c.revision).toBeGreaterThan(a.revision);
    expect(v.cross({ type:'claim', claim:claim() },a)).toBe(c);
    expect(v.cross({ type:'claim', claim:claim() },{ ...c })).toBe(c);
    expect(rows(h.current())).toEqual([]);
    expect(submit(v)?.phase).toBe('proven');
  });
  it('retires a pending sample on O16 installation and lets the player repeat X5', () => {
    const h = concertHost('span'), v = concertVisit(h)!;
    const pending = probe(v,'static','visit')!;
    expect(file(v)?.phase).toBe('proven');
    expect(v.cross({ type:'claim', claim:claim() },pending)).toBe(v.ticket);
    expect(v.ticket.stale).toMatchObject([{ events:pending.events }]);
    probe(v,'static','visit');
    expect(submit(v)?.phase).toBe('proven');
  });
  it.each(['access','owner','moved','pending','edited','refused','disposed','city'])('fences %s work', condition => {
    const h = concertHost('span');
    h.state.snapshot = structuredClone(h.current());
    const v = concertVisit(h)!;
    for (const step of route()) v.advance(step,v.state);
    probe(v,'renew','visit');
    if (condition === 'access') h.state.allowed = false;
    if (condition === 'city') h.rights.episode2 = false;
    if (condition === 'owner') h.state.snapshot = structuredClone(h.current());
    if (condition === 'moved') h.move('W15');
    if (condition === 'pending') expect(h.access.travel.begin({ kind:'walk', roomId:'spec007:W15' }).ok).toBe(true);
    if (condition === 'edited') Object.assign(segment(h.current()).journal,{ personalNotes:'changed' });
    if (condition === 'refused') h.state.refuse = true;
    if (condition === 'disposed') v.dispose();
    expect(submit(v)).toBeNull();
    expect(rows(h.current())).toEqual([]);
    if (condition === 'city') {
      h.rights.episode2 = true;
      expect(submit(v)).toBeNull();
      v.cross('change',v.ticket);
      probe(v);
      expect(submit(v)?.phase).toBe('proven');
      expect(v.advance('file',v.state)?.phase).toBe('proven');
    } else {
      expect(v.advance('file',v.state)).toBeNull();
      expect(rows(h.current())).toEqual([]);
    }
  });
  it.each(['Link-State','DUAL'] as const)('retires both proofs on Return after %s and preserves the archive', async option => {
    const h = toCanopy(), tour = observatoryVisit(h)!;
    const before = { costs:{ B:8,C:5,D:9,E:7 }, pathsToD:['ACBD'] };
    const after = { costs:{ B:10,C:5,D:11,E:7 }, pathsToD:['ABD','ACED'] };
    for (const action of ['inspect',{ type:'repair-and-predict',edit:{ 'C.area':0 },before,after },
      'trace','cut','rebuild','file'] as const) tour.advance(action,tour.state);
    const accord = createAccord(h,tour.canOfferAccord);
    expect(await accord.confirm(accord.review(option)!)).toBe('signed');
    tour.dispose();
    for (const id of ['W10','W12','W13','W14','W16']) h.move(id);
    const v = concertVisit(h)!;
    file(v); probe(v); submit(v);
    const s = h.current(), location = worldLocation(s)!.safeState;
    const preview = previewWildernessReplay(s,location,'return');
    if (!preview.ok) throw Error(preview.reason);
    expect(preview.retired).toEqual(expect.arrayContaining([O,X]));
    const next = preview.decide(s,location,{ kind:'confirm', operationId:crypto.randomUUID(), segmentId:crypto.randomUUID() });
    if (!next.ok) throw Error(next.reason);
    const host = game(next.snapshot);
    host.move('W16','atlas');
    const back = concertVisit(host)!;
    expect(back.state.phase).toBe('ready');
    expect(back.ticket.phase).toBe('ready');
    expect(rows(host.current())).toEqual([]);
    expect(host.current().episodes.spec007.activeRun!.archivedSegments).toEqual([segment(s)]);
  });
  it('admits issued images and refuses altered readings through the native client and PHP readers', () => {
    const archive = JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-archive.json','utf8'));
    const images: WildernessSnapshot[] = [];
    for (const origin of [undefined,'span','courier',archive]) {
      const h = concertHost(origin), v = concertVisit(h)!;
      if (origin === archive) expect(v.access()).toBe('IC-E3');
      file(v);
      images.push(h.current());
      probe(v,origin ? 'static' : 'renew',origin === 'span' || origin === 'courier' ? 'visit' : 'loan');
      expect(submit(v)?.phase).toBe('proven');
      images.push(h.current());
    }
    for (const image of images.filter((_,i) => i % 2)) for (const [key,patch] of [
      [O,{fields:{aliases:1}}], [O,{fields:{egress:['audience']}}], [O,{fields:{rpf:'west'}}], [O,{scope:'station'}],
      [X,{fields:{atExpiry:['audience','router']}}], [X,{fields:{renewed:['router']}}], [X,{scope:'core'}],
      [X,{sourceRoomId:'spec002:C05'}], [X,{route:'field'}], [X,{staleReason:'retry'}], [X,{layer:2}],
    ] as const) {
      const copy = structuredClone(image), row = rows(copy).find(e => e.subjectId === key)!;
      if ('fields' in patch) Object.assign(row.fields,patch.fields);
      else Object.assign(row,patch);
      images.push(copy);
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
      encoding:'utf8', env:{ LANG:'C', LC_ALL:'C' }, timeout:30_000 });
    expect(out.trim().split('\n').map(line => JSON.parse(line)[0])).toEqual(codes);
  }, 35_000);
});

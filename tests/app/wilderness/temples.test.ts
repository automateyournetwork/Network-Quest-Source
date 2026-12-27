// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { templesVisit, type TemplesVisit } from '../../../src/app/wilderness/temples-visit.ts';
import type { TempleAnswer } from '../../../src/domain/network/isis.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { wildernessAtlasView } from '../../../src/ui/wilderness/atlas.ts';
import deck from '../../fixtures/spec007/T017/cases.json' with { type: 'json' };
import { city, game, segment } from './road-campaign.ts';
import { templeHost } from './temples-campaign.ts';

const key = 'spec007:O12';
const sample = (id: string) => deck.cases.find(c => c.id === 'NW12.' + id)!;
const answer = (id = 'core') => structuredClone(sample('proof.' + id).action.answer) as TempleAnswer;
const rows = (s: WildernessSnapshot) => segment(s).journal.evidence.filter(e => e.subjectId === key);
const expected = { net: '49.0001.1921.6800.1001.00', l1: ['Reed','Gate'], l2: ['Gate','East','West'],
  attached: [true,true,false], frame: '802.3-LLC', ipHeader: false };

function route(a = answer()) {
  const p = (i: number) => ({ sphinxATT: a.attachment.sphinxATT[i]!, reedDefault: a.attachment.reedDefault[i]! });
  return ['lift', { type: 'carve', net: a.net, frame: a.frame }, { type: 'match', neighbors: a.neighbors, ...p(0) },
    { type: 'predict', ...p(1) }, { type: 'predict', ...p(2) }] as const;
}
function predict(v: TemplesVisit, a = answer()) {
  for (const step of route(a)) v.advance(step, v.state);
  expect(v.state.phase).toBe('compare');
  return v.state;
}

describe('T123 · The Lost Temples of IS-IS', () => {
  it('needs a playable room, leaves all three walks open and does not infer an accord', () => {
    expect(templesVisit(game())).toBeNull();
    const h = templeHost(), v = templesVisit(h)!;
    expect(v.accord).toBeNull();
    expect(v.role).toContain('Unsigned');
    const room = wildernessAtlasView(h.current())!.rooms.find(r => r.roomId === 'spec007:W12')!;
    expect(room.exits.map(e => [e.roomId,e.gate.open])).toEqual([
      ['spec007:W10',true],['spec007:W11',true],['spec007:W13',true]]);
    h.state.allowed = false;
    expect(h.access.visit('spec007:W12')).toBe(true);
    expect(templesVisit(h)).toBeNull();
  });

  it.each([
    ['Link-State', 'IS-IS core', 'core'], ['DUAL', 'IS-IS field lesson', 'field'],
    [null, 'Unsigned', 'other-order'],
  ] as const)('observes before filing on %s and preserves the evidence on revisit', (accord, role, name) => {
    const host = templeHost(accord), v = templesVisit(host)!;
    const image = host.current(), initial = JSON.stringify(image);
    expect(v.accord).toBe(accord);
    expect(v.role).toContain(role);
    const first = v.state;
    for (const [i, action] of route(answer(name)).entries()) {
      const old = v.state;
      expect(v.advance('file', old)).toBe(old);
      const next = v.advance(action, old)!;
      expect(next.phase).toBe(['inscription','gate','east','west','compare'][i]);
      expect(next.tablet!.events).toEqual(sample('llc.bytes').expected.events);
      expect(v.advance('retry', first)).toBe(next);
      const cards = next.events.filter(e => e.type === 'neighbors.shown');
      expect(cards.map(e => e.timeS)).toEqual([0,10,20].slice(0,Math.max(0,i-1)));
      if (!accord) expect(JSON.stringify(next)).not.toMatch(/DUAL|Link-State/);
      expect(host.current()).toBe(image);
    }
    expect(v.state.events).toEqual(sample('proof.' + name).expected.events.slice(1,-1));
    const before = v.state, result = v.advance('file', before)!;
    expect(result).toMatchObject({ phase: 'proven', fields: expected });
    const s = host.current(), row = rows(s)[0]!;
    expect(row).toMatchObject({ stepId: 'field-12', kind: 'proof', attempt: 1, staleReason: null, modelId: 'spec007:NW12',
      family: 'ipv4', layer: 3, atMs: 0, fields: expected, roomId: 'spec007:W12' });
    expect(segment(s).proofs).toEqual({ ...segment(image).proofs, [key]: row.id });
    expect(segment(s).choices).toEqual(segment(image).choices);
    expect(JSON.stringify(image)).toBe(initial);
    expect(v.advance('file', before)).toBe(result);
    host.move('W13'); host.move('W12','atlas');
    const again = templesVisit(host)!;
    expect(again.state).toMatchObject({ phase: 'proven', fields: expected, events: [], tablet: null });
    expect(again.advance('lift', again.state)).toBe(again.state);
    expect(rows(host.current())).toEqual([row]);
    expect(host.state.installs).toBe(3);
  });

  it('supports octet IDs, equivalent frame stack and alternate default names', () => {
    const h = templeHost('DUAL'), v = templesVisit(h)!;
    const a = answer('other-order');
    a.net.systemId = '19:21:68:00:10:01';
    a.frame = { stack: ['802.3-length','802.2-LLC','IS-IS'] };
    a.attachment.reedDefault = ['1921.6800.1001','Sphinx','1921.6800.1003'];
    const comparison = predict(v,a);
    a.net.systemId = 'changed';
    expect(v.advance('file',comparison)?.phase).toBe('proven');
    expect(rows(h.current())[0]!.fields).toEqual(expected);
  });

  it.each([
    ['private-afi', { net: { ...answer().net, use: 'public' } }],
    ['area-address-includes-afi', { net: { ...answer().net, areaAddress: '0001' } }],
    ['net-selector-is-zero', { net: { ...answer().net, nsel: '01' } }],
    ['different-system-id', { net: { ...answer().net, systemId: '1921.6800.1002' } }],
    ['l1-needs-common-area', answer('cross-area')],
    ['l2-can-cross-areas', { neighbors: { ...answer().neighbors, L2: ['Gate'] } }],
    ['both-ends-need-level', { neighbors: { ...answer().neighbors, L2: ['Gate','East','West','Reed'] } }],
    ['west-still-qualifies', { attachment: { ...answer().attachment, sphinxATT: [true,false,false] } }],
    ['same-area-l2-is-insufficient', { attachment: { ...answer().attachment, sphinxATT: [true,true,true] } }],
    ['gate-remains-attached', { attachment: { ...answer().attachment, reedDefault: ['Sphinx','Sphinx',null] } }],
    ['reed-prefers-nearest-attached', { attachment: { ...answer().attachment, reedDefault: ['Gate','Gate','Gate'] } }],
    ['length-and-llc-not-ipv4', answer('over-ip')],
    ['ipv4-tlv-is-not-an-ip-header', { frame: { ...answer().frame, ipHeader: true } }],
  ] as const)('explains %s, then retries from fresh observations', (reason, patch) => {
    const h = templeHost(), v = templesVisit(h)!, original = h.current();
    const failed = v.advance('file', predict(v, { ...answer(), ...patch }))!;
    expect(failed).toMatchObject({ phase: 'failed', reason, fields: null });
    expect(h.current()).toBe(original);
    const reset = v.advance('retry', failed)!;
    expect(reset).toMatchObject({ phase: 'ready', attempt: 2, events: [], tablet: null,
      stale: [{ attempt: 1, reason, events: failed.events }] });
    expect(v.advance('file', failed)).toBe(reset);
    expect(v.advance('file', predict(v))!.phase).toBe('proven');
    expect(rows(h.current())).toMatchObject([{ attempt: 2, fields: expected }]);
  });

  it('rejects malformed data without recording a learner failure', () => {
    const h = templeHost(), v = templesVisit(h)!;
    const a = answer();
    Object.assign(a.net,{ extra: true });
    const before = predict(v,a);
    expect(v.advance('file', before)).toBeNull();
    expect(v.state).toBe(before);
    expect(rows(h.current())).toEqual([]);
  });

  it.each(['lost','pending','departed','replaced','edited','refused','disposed'])('fences %s work', condition => {
    const host = templeHost();
    host.state.snapshot = structuredClone(host.current());
    const v = templesVisit(host)!;
    const deciding = predict(v);
    if (condition === 'lost') host.state.allowed = false;
    if (condition === 'pending') expect(host.access.travel.begin({ kind: 'walk', roomId: 'spec007:W13' }).ok).toBe(true);
    if (condition === 'departed') host.move('W13');
    if (condition === 'replaced') host.state.snapshot = structuredClone(host.current());
    if (condition === 'edited') Object.assign(segment(host.current()).journal, { personalNotes: 'New note' });
    if (condition === 'refused') host.state.refuse = true;
    if (condition === 'disposed') v.dispose();
    expect(v.advance('file', deciding)).toBeNull();
    expect(rows(host.current())).toEqual([]);
    expect(host.state.installs).toBe(2);
  });

  it('retires O12 on return to W09, preserves its history and admits a new unsigned attempt', () => {
    const h = templeHost('Link-State'), v = templesVisit(h)!;
    v.advance('file', predict(v));
    const s = h.current(), location = worldLocation(s)!.safeState;
    const preview = previewWildernessReplay(s,location,'return');
    if (!preview.ok) throw Error(preview.reason);
    expect(preview.retired).toContain(key);
    const returned = preview.decide(s,location,{ kind: 'confirm', operationId: crypto.randomUUID(), segmentId: crypto.randomUUID() });
    if (!returned.ok) throw Error(returned.reason);
    const trip = game(returned.snapshot);
    trip.move('W12','atlas');
    const next = templesVisit(trip)!;
    expect(next.accord).toBeNull();
    expect(next.state.phase).toBe('ready');
    next.advance('file',predict(next));
    expect(rows(trip.current())[0]!.id).not.toBe(rows(s)[0]!.id);
    expect(trip.current().episodes.spec007.activeRun!.archivedSegments).toEqual([segment(s)]);
  });

  it('checks four played origins across both accords and unsigned with both native readers', () => {
    const archive = JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-archive.json','utf8'));
    const images: WildernessSnapshot[] = [];
    for (const source of [undefined, city('span'), city('courier'), archive]) {
      for (const accord of [null, 'Link-State','DUAL'] as const) {
        const host = templeHost(accord, source), v = templesVisit(host)!, before = host.current();
        expect(v.advance('file', predict(v))?.phase).toBe('proven');
        const s = host.current();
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
    for (const image of images.slice()) for (const patch of [{ fields: { net: '49.0002.1921.6800.1001.00' } },
      { fields: { l1: ['Reed','East'] } }, { fields: { l2: ['Gate'] } }, { fields: { attached: [true,true,true] } },
      { fields: { frame: 'Ethernet-II' } }, { fields: { ipHeader: true } }, { staleReason: 'retry' },
      { sourceRoomId: 'spec007:W11' }, { scope: 'station' }]) {
      const copy = structuredClone(image), row = rows(copy)[0]!;
      if ('fields' in patch) Object.assign(row.fields, patch.fields);
      else Object.assign(row, patch);
      images.push(copy);
    }
    const reader = createWildernessImageReader(), bytes = images.map(s => Buffer.from(JSON.stringify(s)));
    const codes = bytes.map(row => {
      const read = reader.readNative(row);
      return read.status === 'invalid' ? read.code : read.status;
    });
    expect(codes.slice(0,12)).toEqual(Array(12).fill('ready'));
    expect(codes.slice(12)).not.toContain('ready');
    const out = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d','auto_prepend_file=', '-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'], { input: bytes.map(row => row.toString('base64')).join('\n') + '\n',
      encoding: 'utf8', env: { LANG: 'C', LC_ALL: 'C' }, timeout: 30_000 });
    expect(out.trim().split('\n').map(line => JSON.parse(line)[0])).toEqual(codes);
  }, 35_000);
});

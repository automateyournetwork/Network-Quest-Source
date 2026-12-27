// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { prepareHall } from '../../../src/app/wilderness/hall-trial.ts';
import { preparePostern } from '../../../src/app/wilderness/postern-trial.ts';
import { evaluateFences } from '../../../src/domain/network/fences.ts';
import { fieldObservation, fieldSites, readFieldBook, type GuestEntry, type GuestRoomId }
  from '../../../src/state/wilderness/notebook.ts';
import production from '../../../content/spec007/production.json' with { type: 'json' };
import catalog from '../../../content/spec007/catalog.json' with { type: 'json' };
import fences from '../../fixtures/spec007/T009/cases.json' with { type: 'json' };

const rooms = ['W01', 'W02', 'W05'] as const;
function entry(id: GuestRoomId, kind: GuestEntry['kind'], attempt = 1): GuestEntry {
  const { profile, configuration, observer, objective } = fieldSites[id];
  return { attempt, kind, profile, observer, configuration, caption: 'The words alone never prove a send.',
    family: 'ipv4', ...(kind === 'proof' && { objective }) };
}
const postern = preparePostern(1), hall = prepareHall(), practice = prepareHall(2, 'unequal');
if (postern.outcome !== 'prepared' || hall.outcome !== 'prepared' || practice.outcome !== 'prepared') {
  throw Error('Missing guest trial');
}
const sent = postern.record.steps[postern.sent]!;
const gary = fieldObservation('W01', entry('W01', 'proof'), sent);
const survey = evaluateFences(fences.cases[0]!.action).residual;
const maskwell = fieldObservation('W02', entry('W02', 'proof'), survey);
const r5 = hall.runs.map((run, i) => fieldObservation('W05', entry('W05', i === 5 ? 'proof' : 'observed'),
  run.record.steps.at(-1)));

describe('G1 notebook and Great Atlas', () => {
  it('agrees with the catalog, approved names and all incident edges of the walking map', () => {
    const spec = readFileSync('specs/007-network-endless-wilderness/spec.md', 'utf8');
    const graph = spec.split('\n').find(s => s.startsWith('**Internal walk edges'))!;
    const edges = [...graph.matchAll(/(W\d\d)–(W\d\d)/g)].map(pair => pair.slice(1));
    for (const id of rooms) {
      const site = fieldSites[id];
      const room = production.rooms.find(item => item.id === 'spec007:' + id)!;
      const area = production.regions.find(item => item.id === room.region)!;
      expect(site).toMatchObject({ region: area.id + ' · ' + area.name, name: room.name, objective: room.objectiveId });
      expect(catalog.entries).toContainEqual({ id: room.id, kind: 'room' });
      expect(catalog.entries).toContainEqual({ id: site.objective, kind: 'objective' });
      expect(site.exits).toEqual(edges.filter(pair => pair.includes(id)).flat().filter(other => other !== id));
    }
  });

  it('keeps visits separate from observations, including a first stop in the Hall and revisits', () => {
    const clean = readFieldBook(['W05', 'W01', 'W05'], []);
    expect(clean.pages.map(p => [p.id, p.proof, p.marks])).toEqual([['W01', null, []], ['W05', null, []]]);
    const book = readFieldBook(['W05', 'W05'], [gary, maskwell, ...r5]);
    expect(book.pages).toHaveLength(1);
    expect(book.pages[0]!.proof).toBe('spec007:O05');
    expect(book.history.slice(0, 2).every(row => !row.current && !row.proof)).toBe(true);
    expect(readFieldBook([], [gary, maskwell, ...r5]).pages).toEqual([]);
  });

  it('releases ARP only at the binding, and shows a real wrong-prediction send without credit', () => {
    const notes = [fieldObservation('W01', { ...entry('W01', 'observed'), observer: 'Messenger' }),
      fieldObservation('W01', { ...entry('W01', 'observed'), observer: 'Seal' }, postern.record.steps[postern.slot])];
    for (const step of postern.record.steps.slice(0, postern.learned)) {
      expect(fieldObservation('W01', entry('W01', 'observed'), step).mark).toBeUndefined();
    }
    notes.push(fieldObservation('W01', entry('W01', 'observed'), postern.record.steps[postern.learned]));
    expect(readFieldBook(['W01'], notes).pages[0]!.marks.map(n => n.entry.mark)).toEqual([
      { kind: 'neighbour', port: 'Gi0/1', nextHop: '203.0.113.2', mac: '02:00:00:00:30:02',
        step: 'postern-1#16', atMs: 0, vrf: 'default' },
    ]);
    notes.push(fieldObservation('W01', entry('W01', 'failed'), sent));
    const book = readFieldBook(rooms, notes);
    expect(book.history.every(record => record.current && !record.proof)).toBe(true);
    expect(book.pages[0]!.marks[1]!.entry.mark).toEqual({ kind: 'send', step: 'postern-1#18', vrf: 'default',
      atMs: 0, port: 'Gi0/1', nextHop: '203.0.113.2', mac: '02:00:00:00:30:02', prefix: '198.51.100.0/24',
      via: 'static', source: '192.0.2.31', destination: '198.51.100.7', ttl: 63 });
    expect(book.pages[0]!.proof).toBeNull();
  });

  it('cannot join a transcript to another room, attempt, table, observer, profile or family', () => {
    const proof = entry('W01', 'proof');
    for (const patch of [{ attempt: 0 }, { attempt: 2 }, { family: 'ipv6' as const }, { profile: 'spec007:hall-v1' },
      { configuration: 'base' }, { observer: 'Seal' }, { observer: 'R5' }, { vrf: 'HALL' }, { leg: 'reply' as const },
      { room: 'spec007:W05' as const }]) {
      const note = fieldObservation('W01', proof, { ...sent, ...patch });
      expect(note.mark).toBeUndefined();
      expect(readFieldBook(rooms, [note]).pages[0]!.proof).toBeNull();
    }
    const wrongObjective = fieldObservation('W01', { ...proof, objective: 'spec007:O05' }, sent);
    const empty = fieldObservation('W01', gary);
    const spoof = fieldObservation('W01', { ...entry('W01', 'observed'), caption: 'O01 complete.' });
    expect(readFieldBook(rooms, [wrongObjective, empty, spoof]).history.every(note => !note.proof)).toBe(true);
    expect(empty.mark).toBeUndefined();
  });

  it('stales earlier readings only in the retried room, including an old replay after the retry', () => {
    const notes = Object.freeze([gary, ...r5, maskwell, fieldObservation('W01', entry('W01', 'retry', 3)),
      fieldObservation('W01', entry('W01', 'retry', 2)), gary]);
    const before = structuredClone(notes);
    const book = readFieldBook(['W05', 'W01', 'W01', 'W02'], notes);
    expect(book.pages.map(page => [page.id, page.proof, page.marks.length])).toEqual([
      ['W01', null, 0], ['W02', 'spec007:O02', 1], ['W05', 'spec007:O05', 6],
    ]);
    expect(book.pages[0]!.records.map(n => [n.entry.attempt, n.current])).toEqual([
      [1, false], [3, true], [2, false], [1, false],
    ]);
    expect(readFieldBook(rooms, notes)).toEqual(book);
    expect(notes).toEqual(before);
    expect(Object.isFrozen(gary.mark) && Object.isFrozen(book.pages[0]!.records)).toBe(true);
  });

  it.each(fences.cases.filter(c => c.profile === 'fences'))('follows the submitted survey in $id',
    ({ initial, expected, action }) => {
      const { attempt } = initial;
      const residual = evaluateFences(action, attempt).residual;
      const proof = entry('W02', 'proof', attempt);
      const note = fieldObservation('W02', proof, residual);
      const page = readFieldBook(['W02'], [note]).pages[0]!;
      expect(page.proof).toEqual(expected.residual.proof);
      if (expected.residual.plan) {
        const plots = Object.entries(expected.residual.plan).map(([family, prefix]) => ({ family, prefix }));
        expect(note.mark).toEqual({ kind: 'survey', plots });
      } else expect(page.marks).toEqual([]);
      expect(fieldObservation('W02', { ...proof, attempt: attempt + 1 }, residual).mark).toBeUndefined();
      const retry = fieldObservation('W02', entry('W02', 'retry', attempt + 1));
      expect(readFieldBook(['W02'], [note, retry]).pages[0]).toMatchObject({ proof: null, marks: [] });
    });

  it('keeps distinct R5 sends with a repeated pair and never relights a stale pair in cost practice', () => {
    const base = readFieldBook(['W05'], [...r5, ...r5]).pages[0]!;
    expect(base.marks.map(note => note.entry.mark)).toMatchObject([10, 6, 14, 10, 26, 26].map((host, i) => ({
      nextHop: '203.0.113.' + host, atMs: i + 1, vrf: 'HALL', kind: 'send',
    })));
    const stamp = { ...entry('W05', 'proof', 2), configuration: 'unequal' };
    const fresh = fieldObservation('W05', stamp, practice.runs[0]!.record.steps.at(-1));
    const book = readFieldBook(['W05'], [...r5, fresh, ...r5]);
    expect(book.pages[0]).toMatchObject({ proof: null, marks: [{ entry: { mark: { nextHop: '203.0.113.26' } } }] });
    expect(book.history.filter(note => note.current)).toHaveLength(1);
    const held = fieldObservation('W05', entry('W05', 'observed'));
    expect(readFieldBook(['W05'], [held]).pages[0]).toMatchObject({ marks: [], proof: null });
  });
});

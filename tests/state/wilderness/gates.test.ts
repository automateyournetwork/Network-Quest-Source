// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { inspectWildernessGates, moveWilderness } from '../../../src/state/wilderness/run.ts';

const load = (name: string): WildernessSnapshot => JSON.parse(
  readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const run = (s: WildernessSnapshot) => s.episodes.spec007.activeRun!;
const room = (n: number) => 'spec007:W' + String(n).padStart(2, '0');
const objective = (n: number) => 'spec007:O' + String(n).padStart(2, '0');
const walk = (s: WildernessSnapshot, n: number) => moveWilderness(s, run(s).safeState, 'walk', room(n));
const atlas = (s: WildernessSnapshot, n: number) => moveWilderness(s, run(s).safeState, 'atlas', room(n));
const gates = [4, 8, 17, 18, 23];
const hearing = run(load('hearing')).activeSegment;

// Keep real proof references and their complete observations. Construct
// only the claimed visits and credits. The production reader admits each.
function expedition(here: number, last: number, earned: number[]) {
  const start = load('minimum');
  const segment = run(start).activeSegment;
  const keep = new Set(earned.map(objective));
  if (earned.includes(4)) keep.add('spec007:X1');
  const proofs = Object.fromEntries(Object.entries(hearing.proofs).filter(([id]) => keep.has(id)));
  const evidence = hearing.journal.evidence.filter(e => keep.has(e.subjectId));
  const mapRoomIds = Array.from({ length: last }, (_, i) => room(i + 1));
  const activeSegment = { ...segment, proofs, journal: { ...segment.journal, evidence, mapRoomIds } };
  const activeRun = { ...run(start), roomId: room(here), safePositionId: room(here) + '.entry', activeSegment };
  return { ...start, episodes: { ...start.episodes, spec007: { ...start.episodes.spec007, activeRun } } };
}

function view(s: WildernessSnapshot) {
  const result = inspectWildernessGates(s);
  if (!result.ok) throw Error(result.reason);
  return result;
}

function gate(s: WildernessSnapshot, to: number) {
  const { rooms, roomId } = view(s);
  return rooms.find(r => r.roomId === roomId)!.exits.find(exit => exit.roomId === room(to))!.gate;
}

function arrived(result: ReturnType<typeof walk>) {
  if (!result.ok) throw Error(result.reason);
  return result.snapshot;
}

function blocked(s: WildernessSnapshot, n: number, missing: number[]) {
  const before = JSON.stringify(s);
  const info = gate(s, n);
  expect(info.open).toBe(false);
  expect(info.missing).toEqual(missing.map(objective));
  for (const id of missing) {
    expect(info.message).toContain(objective(id).slice(8));
    expect(info.message).toContain(room(id).slice(8));
  }
  const result = walk(s, n);
  expect(result).toMatchObject({ ok: false, reason: 'locked', gate: info });
  expect(result.snapshot).toBe(s);
  expect(JSON.stringify(s)).toBe(before);
  return info.message;
}

describe('T065 · current evidence controls each road', () => {
  it.each([
    [4, 5, [], 'Repair the Broken Bridge'],
    [8, 9, [4], 'Restore the masks'],
    [17, 19, [4, 8], 'Open the Secret Passage'],
  ] as const)('opens W%i to W%i with that objective and no extra credit', (from, to, prior, task) => {
    const last = from === 17 ? 18 : from;
    const closed = expedition(from, last, [...prior]);
    expect(blocked(closed, to, [from])).toContain(task);
    const ready = expedition(from, last, [...prior, from]);
    expect(gate(ready, to).open).toBe(true);
    const there = arrived(walk(ready, to));
    expect(gate(there, from).open).toBe(true);
    expect(run(arrived(walk(there, from))).activeSegment.proofs).toEqual(run(ready).activeSegment.proofs);
  });

  it('gives a route to the other shore even before the northern portal opens', () => {
    const start = expedition(18, 18, [4, 8]);
    const directions = blocked(start, 24, [17, 18, 23]);
    expect(directions).toContain('Run the Label Express');
    expect(directions).toContain('Walk from W18 to W17. Open the Secret Passage');
    expect(directions).toContain('Walk from W17 to W19 to W20 to W22 to W23. Build the Bridge Between Two Universes');
    expect(directions).not.toContain('W24');
  });

  for (const from of [18, 23]) {
    it.each([[[], [18, 23]], [[18], [23]], [[23], [18]]])(
      `closes the W${from} approach with only %j from the pair`, (earned, missing) => {
        const start = expedition(from, 23, [4, 8, 17, ...earned]);
        const directions = blocked(start, 24, missing);
        if (missing.includes(18)) expect(directions).toContain('Run the Label Express');
        if (missing.includes(23)) expect(directions).toContain('Build the Bridge Between Two Universes');
        for (const id of earned) expect(directions).not.toContain(objective(id).slice(8));
        expect(directions).not.toContain('W24');
        expect(atlas(start, 24)).toMatchObject({ ok: false, reason: 'undiscovered' });
      });

    it(`opens W${from} to an unsigned hearing and allows either exit with 18 core proofs missing`, () => {
      const source = expedition(from, 23, gates);
      expect(gate(source, 24)).toMatchObject({ open: true, missing: [] });
      expect(view(source).hearing).toBeNull();
      const visit = arrived(walk(source, 24));
      const before = JSON.stringify(visit);
      const inspection = view(visit);
      const missing = Array.from({ length: 23 }, (_, i) => i + 1).filter(n => !gates.includes(n)).map(objective);
      expect(inspection.hearing).toEqual({ missing, accord: null, verdict: null });
      expect(Object.isFrozen(inspection.hearing!.missing)).toBe(true);
      expect(JSON.stringify(visit)).toBe(before);
      for (const to of [18, 23]) {
        expect(gate(visit, to).open).toBe(true);
        const back = arrived(walk(visit, to));
        expect(run(back).roomId).toBe(room(to));
        expect(run(back).activeSegment.proofs).toEqual(run(source).activeSegment.proofs);
        expect(run(back).activeSegment.choices).toEqual(run(source).activeSegment.choices);
        expect(back.episodes.spec007.collection).toEqual(source.episodes.spec007.collection);
        expect(back.outcomeHistory).toEqual([]);
        expect(arrived(walk(back, 24))).toEqual(visit);
      }
    });
  }

  it('separates fieldwork and signatures while preserving an existing verdict', () => {
    expect(view(load('hearing')).hearing).toEqual({ missing: [objective(16)],
      accord: hearing.choices['spec007:EW-B1']!.option, verdict: null });
    const signed = load('maximum');
    const prior = run(signed).activeSegment.choices;
    expect(view(signed).hearing).toEqual({ missing: [], accord: prior['spec007:EW-B1']!.option,
      verdict: prior['spec007:EW-B2']!.option });
    expect(arrived(walk(arrived(walk(signed, 18)), 24)).outcomeHistory).toEqual(signed.outcomeHistory);
  });

  it('keeps discoveries on return but refuses Atlas shortcuts over retired gates', () => {
    const s = load('returned');
    const { rooms } = view(s);
    expect(rooms).toHaveLength(24);
    for (const { roomId, gate, exits } of rooms) {
      const id = Number(roomId.slice(-2));
      const missing = id < 19 ? [] : id === 24 ? [17, 18, 23] : [17];
      expect(gate.missing).toEqual(missing.map(objective));
      if (missing.length) expect(atlas(s, id)).toMatchObject({ ok: false, reason: 'locked', gate });
      else expect(run(arrived(atlas(s, id))).roomId).toBe(roomId);
      for (const exit of exits) {
        const other = rooms.find(r => r.roomId === exit.roomId)!;
        expect(exit.gate.open).toBe(gate.open && other.gate.open);
        expect(other.exits.find(e => e.roomId === roomId)?.gate).toEqual(exit.gate);
      }
    }
    const restarted = load('replayed');
    expect(view(restarted).rooms.map(r => r.roomId)).toEqual([room(1)]);
    expect(atlas(restarted, 24)).toMatchObject({ ok: false, reason: 'undiscovered' });
  });

  it('refuses a substituted proof, earlier realm or unconnected walk without giving directions', () => {
    const s = expedition(18, 23, gates);
    expect(gate(s, 24).open).toBe(true);
    expect(walk(s, 23)).toMatchObject({ ok: false, reason: 'no-road' });
    Object.assign(run(s).activeSegment.proofs, { [objective(23)]: hearing.proofs[objective(1)] });
    expect(inspectWildernessGates(s)).toMatchObject({ ok: false, reason: 'invalid' });
    expect(walk(s, 24)).toMatchObject({ ok: false, reason: 'invalid' });
    expect(inspectWildernessGates(load('unstarted'))).toMatchObject({ ok: false, reason: 'outside' });
  });
});

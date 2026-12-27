// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { valleyVisit } from '../../../src/app/wilderness/valley-visit.ts';
import { farms, type Layout, type Plan } from '../../../src/domain/network/fences.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { createWildernessAccess } from '../../../src/state/wilderness/access.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { worldLocation } from '../../../src/state/wilderness/run.ts';
import { wildernessAtlasView } from '../../../src/ui/wilderness/atlas.ts';
import deck from '../../fixtures/spec007/T009/cases.json' with { type: 'json' };

const reader = createWildernessImageReader();
const segment = (s: WildernessSnapshot) => s.episodes.spec007.activeRun!.activeSegment;
const cases = deck.cases.filter(c => c.profile === 'fences');
const claim = cases.find(c => c.id === 'NW02.plan.endpoint127')!.action;
function campaign(name = 'minimum') {
  const snapshot: WildernessSnapshot = JSON.parse(readFileSync(
    'specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
  const state = { snapshot, installs: 0 };
  const access = createWildernessAccess(() => ({ snapshot: state.snapshot, activity: worldLocation(state.snapshot)!.safeState }),
    () => ({}));
  const move = (kind: 'walk' | 'atlas', roomId: string) => {
    const pending = access.travel.begin({ kind, roomId });
    if (!pending.ok) throw Error(pending.reason);
    const arrived = pending.finish(pending.destination);
    if (!arrived.ok) throw Error(arrived.reason);
    state.snapshot = arrived.snapshot;
  };
  return { state, access, move, current: () => state.snapshot,
    replace(expected: WildernessSnapshot, next: WildernessSnapshot) {
      if (expected !== state.snapshot) return false;
      state.snapshot = next;
      state.installs++;
      return true;
    },
  };
}
function arrive() {
  const game = campaign();
  game.move('walk', 'spec007:W02');
  return game;
}
function open(game: ReturnType<typeof campaign>) {
  const visit = valleyVisit(game);
  if (!visit) throw Error('Unexpected Valley refusal');
  return visit;
}

describe('T103 · campaign survey', () => {
  it.each(cases)('grades $id before installing any survey', ({ action, initial, expected }) => {
    const game = arrive(), before = game.current();
    const original = JSON.stringify(before);
    const visit = open(game);
    const result = visit.grade(action, initial.attempt);
    expect(result?.events).toEqual(expected.events);
    expect(result?.residual).toEqual(expected.residual);
    expect(JSON.stringify(before)).toBe(original);
    if (expected.outcome !== 'accepted') {
      expect(game.current()).toBe(before);
      expect(game.state.installs).toBe(0);
      return;
    }
    const earned = game.current();
    const { proofs, journal } = segment(earned);
    expect(journal.evidence).toHaveLength(1);
    const proof = journal.evidence[0]!;
    const layout = expected.events.find(e => e.type === 'layout.shown')!;
    if (!('unused' in layout)) throw Error('Missing independent layout');
    expect(proof).toMatchObject({ kind: 'proof', scope: 'core', stepId: 'field-02', attempt: initial.attempt,
      observer: 'Maskwell', modelId: 'spec007:NW02', basisIds: [], staleReason: null });
    expect(proof.fields).toEqual({ ...expected.residual.plan, unused: layout.unused,
      cottage: action.cottage!.address, broadcast: action.cottage!.directedBroadcast,
      pair: [...action.bridge31!.endpoints].sort((a, b) => Number(a.split('.').pop()) - Number(b.split('.').pop())),
      pairBroadcast: null });
    expect(proofs).toEqual({ 'spec007:O02': proof.id });
    expect(earned.episodes.spec001).toEqual(before.episodes.spec001);
    expect(earned.episodes.spec002).toEqual(before.episodes.spec002);
    expect(earned.outcomeHistory).toEqual(before.outcomeHistory);
    expect(earned.episodes.spec007.collection).toEqual(before.episodes.spec007.collection);
    expect(visit.grade(action, initial.attempt)).toBeNull();
    game.move('walk', 'spec007:W03');
    game.move('atlas', 'spec007:W02');
    const view = wildernessAtlasView(game.current())!;
    expect(view.rooms.map(room => room.roomId)).toEqual(['spec007:W01', 'spec007:W02', 'spec007:W03']);
    expect(view.marks).toEqual([]);
    const restored = open(game);
    expect(restored.attempt).toBe(initial.attempt);
    expect(restored.settlement).toMatchObject({ layout, family: action.cottage!.family,
      cottage: action.cottage!.address, broadcast: action.cottage!.directedBroadcast });
    expect(restored.grade(claim, 9)).toBeNull();
    expect(segment(game.current()).proofs).toEqual(proofs);
    expect(game.state.installs).toBe(1);
  });

  it('admits every placement in the independently calculated table', () => {
    const layouts = execFileSync('python3', ['-IB', 'docs/evidence/spec007/T009/verify.py', '--layouts'], { encoding: 'utf8' });
    const lines = layouts.trim().split('\n');
    expect(lines).toHaveLength(240);
    for (const [i, line] of lines.entries()) {
      const { fences, ...layout }: { fences: Plan } & Omit<Layout, 'type'> = JSON.parse(line);
      const game = arrive();
      const family = farms[i % farms.length]!;
      const row = layout.rows[family];
      const west = fences.Bridge.split('/')[0]!;
      const east = '10.20.0.' + (Number(west.split('.').at(-1)) + 1);
      const result = open(game).grade({ type: 'submit-plan', fences, unused: layout.unused,
        cottage: { family, address: row.usable[1], directedBroadcast: row.directedBroadcast! },
        bridge31: { prefix: west + '/31', endpoints: [east, west], directedBroadcast: null } }, 3);
      expect(result?.outcome).toBe('accepted');
      expect(open(game).settlement?.layout).toEqual({ type: 'layout.shown', ...layout });
      expect(segment(game.current()).journal.evidence[0]?.attempt).toBe(3);
    }
  }, 30_000);

  it.each(['cancel', 'travel', 'moved', 'replaced', 'refused', 'mutable'])('retires the proposal on %s', fault => {
    const game = arrive(), visit = open(game);
    if (fault === 'cancel') visit.dispose();
    if (fault === 'travel') expect(game.access.travel.begin({ kind: 'walk', roomId: 'spec007:W01' }).ok).toBe(true);
    if (fault === 'moved') game.move('walk', 'spec007:W01');
    if (fault === 'replaced') game.state.snapshot = structuredClone(game.current());
    if (fault === 'refused') game.replace = () => false;
    if (fault === 'mutable') {
      game.state.snapshot = structuredClone(game.current());
      const second = open(game);
      Object.assign(segment(game.current()), { segmentId: crypto.randomUUID() });
      expect(second.grade(claim, 1)).toBeNull();
    }
    expect(visit.grade(claim, 1)).toBeNull();
    expect(game.state.installs).toBe(0);
    expect(segment(game.current()).proofs).toEqual({});
  });

  it('requires an admitted W02 and honors proof identity across Observatory returns', () => {
    expect(valleyVisit(campaign())).toBeNull();
    const game = campaign('returned');
    const proof = segment(game.current()).proofs['spec007:O02'];
    expect(proof).toBeTruthy();
    game.move('atlas', 'spec007:W02');
    const before = game.current();
    const restored = open(game);
    expect(restored.settlement).toMatchObject({ family: 'Badgers', cottage: '10.20.0.1', broadcast: '10.20.0.127' });
    expect(restored.grade(claim, 3)).toBeNull();
    expect(game.current()).toBe(before);
    expect(segment(before).proofs['spec007:O02']).toBe(proof);
    expect(segment(before).journal.evidence.some(e => e.subjectId === 'spec007:O02')).toBe(false);
  });

  it('sends real surveys and tampered copies through the native client and PHP readers', () => {
    const images: WildernessSnapshot[] = [];
    const verdicts: string[] = [];
    for (const { action, initial } of cases.filter(c => c.expected.outcome === 'accepted')) {
      const game = arrive();
      expect(open(game).grade(action, initial.attempt)?.outcome).toBe('accepted');
      const earned = game.current();
      images.push(earned);
      verdicts.push('ready');
      for (const patch of [{ broadcast: action.cottage!.address }, { pairBroadcast: '10.20.0.127' },
        { pair: [action.bridge31!.endpoints[0]!] }, { unused: [action.fences!.Bridge!] }]) {
        const wrong = structuredClone(earned);
        Object.assign(segment(wrong).journal.evidence[0]!.fields, patch);
        images.push(wrong);
        verdicts.push('measurement');
      }
    }
    const bytes = images.map(image => Buffer.from(JSON.stringify(image)));
    expect(bytes.map(data => {
      const read = reader.readNative(data);
      return read.status === 'invalid' ? read.code : read.status;
    })).toEqual(verdicts);
    const output = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d', 'auto_prepend_file=', '-d', 'auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'], { input: bytes.map(data => data.toString('base64')).join('\n') + '\n',
      encoding: 'utf8', env: { LANG: 'C', LC_ALL: 'C' }, timeout: 30_000 });
    expect(output.trim().split('\n').map(line => JSON.parse(line)[0])).toEqual(verdicts);
  }, 35_000);
});

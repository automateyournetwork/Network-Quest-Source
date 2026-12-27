// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { observatoryVisit, type ObservatoryVisit } from '../../../src/app/wilderness/observatory-visit.ts';
import type { OspfAction } from '../../../src/domain/network/ospf.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import deck from '../../fixtures/spec007/T015/cases.json' with { type: 'json' };
import { rows09, toCanopy } from './observatory-campaign.ts';
import { city, game, segment } from './road-campaign.ts';

type Prediction = Extract<OspfAction, { type: 'repair-and-predict' }>;
const trial = (name: string) => deck.cases.find(c => c.id === 'NW09.' + name)!;
const prediction = (name = 'spf.both') => structuredClone(trial(name).action) as Prediction;
const sample = (name: string): WildernessSnapshot => JSON.parse(readFileSync(
  'specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const objective = 'spec007:O09';
const fields = { area: 0, neighbor: 'Full', beforeCost: 9, afterCost: 11, before: ['ACBD'], after: ['ACED','ABD'] };

function observe(v: ObservatoryVisit, forecast = prediction()) {
  for (const action of ['inspect',forecast,'trace','cut','rebuild'] as const) v.advance(action, v.state);
  return v.state;
}

describe('T116 · The Spider’s Perfect Web', () => {
  it('needs W09, admitted play and the actual W08 road', () => {
    const host = game();
    host.arrive();
    host.move('W08');
    expect(() => host.move('W09')).toThrow(/O08/);
    expect(observatoryVisit(host)).toBeNull();
    const canopy = toCanopy();
    expect(segment(canopy.current()).proofs['spec007:O08']).toBeTruthy();
    canopy.state.allowed = false;
    expect(canopy.access.visit('spec007:W09')).toBe(true);
    expect(observatoryVisit(canopy)).toBeNull();
  });

  it.each(['spf.both','spf.reversed'])('follows each actual event before filing %s exactly once', name => {
    const host = toCanopy(), v = observatoryVisit(host)!;
    const image = host.current(), bytes = JSON.stringify(image);
    const ready = v.state, answer = prediction(name);
    expect(ready.phase).toBe('ready');
    expect(v.advance(answer, ready)).toBe(ready);
    const inspected = v.advance('inspect', ready)!;
    expect(inspected.card?.events).toEqual(trial('adjacency.look').expected.events);
    const events = trial(name).expected.events;
    for (const [action,phase,count] of [[answer,'adjacent',9],['trace','before',16],['cut','severed',18],['rebuild','after',26]] as const) {
      const next = v.advance(action,v.state)!;
      expect(next.phase).toBe(phase);
      expect(next.trace?.events).toEqual(events.slice(0,count));
      expect(next.offerAccord).toBe(false);
      expect(next.proofId).toBeNull();
      expect(host.current()).toBe(image);
      expect(v.advance('file', ready)).toBe(next);
      if (phase !== 'after') expect(v.advance('file', next)).toBe(next);
      if (phase === 'adjacent') answer.edit['C.area'] = 1;
    }
    const last = v.state;
    expect(last.answer?.edit['C.area']).toBe(0);
    const done = v.advance('file', last)!;
    expect(v.advance('file', last)).toBe(done);
    const updated = host.current();
    const row = rows09(updated)[0]!;
    expect(row).toMatchObject({ attempt: 1, kind: 'proof', stepId: 'field-09', modelId: 'spec007:NW09', family: 'ipv4',
      atMs: 0, fields, staleReason: null });
    expect(done).toMatchObject({ phase: 'proven', offerAccord: true, proofId: row.id, fields });
    expect(segment(updated).proofs).toEqual({ ...segment(image).proofs, [objective]: row.id });
    expect(segment(updated).choices).toEqual({ 'spec007:EW-B1': null, 'spec007:EW-B2': null });
    expect(JSON.stringify(image)).toBe(bytes);
    expect(updated.episodes.spec001).toEqual(image.episodes.spec001);
    expect(updated.episodes.spec002).toEqual(image.episodes.spec002);
    expect(updated.episodes.spec007.collection).toEqual(image.episodes.spec007.collection);
    expect(updated.player).toEqual(image.player);
    expect(updated.outcomeHistory).toEqual(image.outcomeHistory);
    expect(v.canOfferAccord()).toBe(true);
    host.state.allowed = false;
    expect(v.canOfferAccord()).toBe(false);
    host.state.allowed = true;
    for (const room of ['W08','W10','W11']) {
      host.move(room);
      expect(v.canOfferAccord()).toBe(false);
      host.move('W09', 'atlas');
      const again = observatoryVisit(host)!;
      expect(again.state).toMatchObject({ phase: 'proven', fields, proofId: row.id, offerAccord: true, trace: null });
      expect(again.advance('inspect', again.state)).toBe(again.state);
      expect(again.canOfferAccord()).toBe(true);
      again.dispose();
      expect(again.canOfferAccord()).toBe(false);
      expect(rows09(host.current())).toEqual([row]);
    }
    expect(host.state.installs).toBe(3);
  });

  it.each(['adjacency.wrong-area','spf.one','spf.stale','spf.direct'])('exposes %s and keeps stale attempts out of proof', name => {
    const host = toCanopy(), v = observatoryVisit(host)!;
    const image = host.current();
    const failed = observe(v, prediction(name));
    expect(failed).toMatchObject({ phase: 'failed', proofId: null, offerAccord: false,
      trace: { reason: trial(name).expected.reason, events: trial(name).expected.events } });
    expect(v.advance('file', failed)).toBe(failed);
    expect(host.current()).toBe(image);
    expect(v.advance('retry', failed)).toMatchObject({ phase: 'ready', attempt: 2, card: null, trace: null, answer: null,
      stale: [{ attempt: 1, trace: failed.trace }] });
    const fresh = observe(v);
    expect(v.advance('retry', failed)).toBe(fresh);
    expect(v.advance('file', fresh)?.phase).toBe('proven');
    expect(rows09(host.current())).toMatchObject([{ attempt: 2, fields }]);
  });

  it('refuses malformed input separately from predictions and cannot substitute a practice', () => {
    const host = toCanopy(), v = observatoryVisit(host)!;
    const inspected = v.advance('inspect',v.state)!;
    const wrong = { ...prediction(), before: { costs: {}, pathsToD: ['ACBD'] } };
    expect(v.advance(wrong, inspected)).toBeNull();
    expect(v.state).toBe(inspected);
    expect(v.state.stale).toEqual([]);
    expect(rows09(host.current())).toEqual([]);
  });

  it.each(['lost','pending','departed','replaced','edited','refused','disposed'])('fences %s work', condition => {
    const host = toCanopy();
    host.state.snapshot = structuredClone(host.current());
    const v = observatoryVisit(host)!, last = observe(v);
    if (condition === 'lost') host.state.allowed = false;
    if (condition === 'pending') expect(host.access.travel.begin({ kind: 'walk', roomId: 'spec007:W08' }).ok).toBe(true);
    if (condition === 'departed') host.move('W08');
    if (condition === 'replaced') host.state.snapshot = structuredClone(host.current());
    if (condition === 'edited') Object.assign(segment(host.current()).journal, { personalNotes: 'New note' });
    if (condition === 'refused') host.state.refuse = true;
    if (condition === 'disposed') v.dispose();
    expect(v.advance('file', last)).toBeNull();
    expect(rows09(host.current())).toEqual([]);
    expect(v.state.offerAccord).toBe(false);
    expect(host.state.installs).toBe(2);
  });

  it('leaves a signed visit closed and re-earns O09 only on the new segment after Return', () => {
    const old = game(sample('hearing'));
    old.move('W09','atlas');
    expect(observatoryVisit(old)?.state).toMatchObject({ phase: 'proven', offerAccord: false, accord: 'DUAL' });
    const host = game(sample('returned')), v = observatoryVisit(host)!;
    const history = host.current().episodes.spec007.activeRun!.archivedSegments;
    expect(v.state).toMatchObject({ phase: 'ready', proofId: null, offerAccord: false, accord: null });
    const earned = v.advance('file', observe(v))!;
    expect(earned.offerAccord).toBe(true);
    expect(earned.proofId).not.toBe(history[0]!.proofs[objective]);
    expect(host.current().episodes.spec007.activeRun!.archivedSegments).toEqual(history);
  });

  it('checks all four played origins and ten corruptions each with native TypeScript and PHP', () => {
    const valid = [undefined, city('span'), city('courier'), sample('archive')].map(origin => {
      const host = toCanopy(origin), v = observatoryVisit(host)!;
      const prior = host.current().episodes.spec007;
      expect(v.advance('file',observe(v))?.phase).toBe('proven');
      const after = host.current().episodes.spec007;
      expect(after.archivedRuns).toEqual(prior.archivedRuns);
      expect(after.activeRun!.origin).toEqual(prior.activeRun!.origin);
      return host.current();
    });
    const images = [...valid];
    for (const image of valid) for (const patch of [{ fields: { area: 1 } }, { fields: { neighbor: '2-Way' } },
      { fields: { beforeCost: 14 } }, { fields: { afterCost: 9 } }, { fields: { before: ['ACD'] } },
      { fields: { after: ['ABD'] } }, { fields: { after: ['ACED','ACED'] } }, { staleReason: 'retry' },
      { sourceRoomId: 'spec007:W08' }, { subjectId: 'spec007:O08' }]) {
      const copy = structuredClone(image), row = rows09(copy)[0]!;
      if ('fields' in patch) Object.assign(row.fields, patch.fields);
      else Object.assign(row, patch);
      images.push(copy);
    }
    const reader = createWildernessImageReader(), bytes = images.map(s => Buffer.from(JSON.stringify(s)));
    const codes = bytes.map(row => {
      const read = reader.readNative(row);
      return read.status === 'invalid' ? read.code : read.status;
    });
    expect(codes.slice(0,4)).toEqual(Array(4).fill('ready'));
    expect(codes.slice(4)).not.toContain('ready');
    const out = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d','auto_prepend_file=', '-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'], { input: bytes.map(row => row.toString('base64')).join('\n') + '\n',
      encoding: 'utf8', env: { LANG: 'C', LC_ALL: 'C' }, timeout: 30_000 });
    expect(out.trim().split('\n').map(line => JSON.parse(line)[0])).toEqual(codes);
  }, 35_000);
});

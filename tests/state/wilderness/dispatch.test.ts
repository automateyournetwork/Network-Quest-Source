// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { readDispatch } from '../../../src/state/wilderness/dispatch.ts';
import { isDispatchBook } from '../../../src/content/wilderness-dispatches.ts';
import { previewWildernessReplay } from '../../../src/state/wilderness/run.ts';

const load = (name: string): WildernessSnapshot => JSON.parse(
  readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json','utf8'));
const run = (image: WildernessSnapshot) => image.episodes.spec007.activeRun!;

describe('T157 · the expedition’s letter', () => {
  it('keeps the manuscript limited to four assigned exercises and the two Accord briefings', () => {
    const book = JSON.parse(readFileSync('content/spec007/dispatches.json','utf8'));
    expect(isDispatchBook(book)).toBe(true);
    for (const edit of [
      { roomId:'spec007:W05' }, { objectiveId:'spec007:O05' }, { title:'The Last Courier' },
      { reply:'  ' }, { report:null }, { grants:['spec007:O06'] },
    ]) {
      const copy = structuredClone(book);
      Object.assign(copy.routes['IC-E1'],edit);
      expect(isDispatchBook(copy)).toBe(false);
    }
    delete book.accords.DUAL;
    expect(isDispatchBook(book)).toBe(false);
  });

  it.each([
    ['minimum','direct','01'], ['postern','IC-E1','06'], ['returned','IC-E2','05'],
    ['archive','dead-letter','01'], ['compact','dead-letter','01'],
  ])('keeps the exact %s source and points only to its existing fieldwork', (name,kind,room) => {
    const image = load(name!), original = JSON.stringify(image), current = run(image);
    const page = readDispatch(image)!;
    expect(page.current.origin.kind).toBe(kind);
    expect(page.current.origin).toEqual(current.origin);
    expect(page.current.fieldwork).toEqual({ roomId:'spec007:W'+room, objectiveId:'spec007:O'+room,
      proofId:current.activeSegment.proofs['spec007:O'+room] ?? null });
    expect(page.current.verdict).toBeNull();
    expect(page.current.hearing).toEqual({});
    expect(JSON.stringify(image)).toEqual(original);
  });

  it('keeps the old report apart from a W09 return with retained O05 and no new Accord', () => {
    const image = load('returned'), page = readDispatch(image)!;
    expect(page.current).toMatchObject({ runNumber:1, segmentNumber:2, accord:null, verdict:null });
    expect(page.current.fieldwork.proofId).toBeTruthy();
    expect(page.history).toHaveLength(1);
    const past = page.history[0]!;
    expect(past).toMatchObject({ runNumber:1, segmentNumber:1, runId:page.current.runId,
      accord:{option:'Link-State'}, verdict:{option:'spec007:EW-E4'} });
    expect(past.segmentId).not.toBe(page.current.segmentId);
    expect(past.hearing['reportId']?.fields).toMatchObject({ finding:'missing-return-summary', certify:false });
    expect(past.hearing['ipv4Id']).toBeUndefined();
  });

  it('uses each signed segment’s own decision and observed path in chronological order', () => {
    const image = load('maximum'), page = readDispatch(image)!;
    const entries = [...page.history,page.current];
    expect(entries.map(e => [e.runNumber,e.segmentNumber,e.accord?.option,e.verdict?.option])).toEqual([
      [1,1,'Link-State','spec007:EW-E1'], [2,1,'DUAL','spec007:EW-E2'], [2,2,'Link-State','spec007:EW-E3'],
    ]);
    expect(entries.map(e => ({ episodeId:'spec007', runId:e.runId, segmentId:e.segmentId, operationId:e.verdict!.operationId })))
      .toEqual(image.outcomeHistory.filter(e => e.episodeId === 'spec007'));
    expect(entries[0]!.hearing['trackedId']?.fields['backup']).toBe('203.0.113.2');
    expect(entries[1]!.hearing['convergenceId']?.fields['method']).toBe('feasible-successor');
    expect(entries[2]!.hearing['convergenceId']?.fields['method']).toBe('SPF');
    expect(entries[2]!.hearing['ipv6Id']?.fields['reply']).toEqual(['H','L','R','G','M']);
    for (const entry of entries) {
      expect(entry.hearing['ipv4Id']?.id).toBe(entry.verdict!.hearing['ipv4Id']);
      expect(entry.hearing['ipv6Id']?.id).toBe(entry.verdict!.hearing['ipv6Id']);
    }
  });

  it('labels historical exercises and skips unsigned segments in the book of endings', () => {
    const page = readDispatch(load('replayed'))!;
    expect(page.current).toMatchObject({ historical:true, runNumber:2, fieldwork:{proofId:null} });
    expect(page.history).toEqual([]);
    const signed = load('maximum'), activity = run(signed).safeState;
    const offer = previewWildernessReplay(signed,activity,'replay');
    if (!offer.ok) throw Error(offer.reason);
    const restart = offer.decide(signed,activity,{ kind:'confirm', operationId:crypto.randomUUID(),
      runId:crypto.randomUUID(), segmentId:crypto.randomUUID() });
    if (!restart.ok) throw Error(restart.reason);
    const replay = readDispatch(restart.snapshot)!;
    expect(replay.current).toMatchObject({ runNumber:3, segmentNumber:1, accord:null, verdict:null,
      fieldwork:{proofId:null}, hearing:{} });
    expect(replay.history).toHaveLength(3);
    expect(replay.history[2]!.runId).toBe(run(signed).runId);
  });

  it('declines unstarted, substituted and stale sources with no fallback to a direct letter', () => {
    expect(readDispatch(load('unstarted'))).toBeNull();
    const copy = load('archive');
    Object.assign(run(copy).origin,{letter:'example'});
    expect(readDispatch(copy)).toBeNull();
    const forged = load('maximum');
    Object.assign(run(forged).origin,{sourceRunId:crypto.randomUUID()});
    expect(readDispatch(forged)).toBeNull();
    const stale = load('maximum');
    Object.assign(run(stale).archivedSegments[0]!.choices['spec007:EW-B2']!.hearing,
      {ipv4Id:run(stale).activeSegment.choices['spec007:EW-B2']!.hearing['ipv4Id']});
    expect(readDispatch(stale)).toBeNull();
  });
});

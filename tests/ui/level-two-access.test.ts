// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import world from '../../content/spec002/world.json';
import { cityRoomAccess, directJumpCampaign, directJumpNote, formatUsd, freeCityRoomIds, isDirectStart, isFreeCityRoom,
  laterLevelOneNote, levelTwoRecap, playLevelOneFromDirect, playLevelOneNote, scenicNeighbors } from '../../src/app/level-two-access';
import { createIntroductionRuntime, startIntroduction } from '../../src/app/adventure';
import { captureSlotSnapshot } from '../../src/state/snapshot';
import { createReducerState } from '../../src/state/reducer';
import { SaveValidator } from '../../src/services/save-validator';
import { campaignForCityEntry, checkCampaign, pristineUnderworld } from '../../src/state/migrations/campaign';
import { arriveInCampaign, initialCityRun } from '../../src/state/navigation';
import releasedPolicy from '../../src/state/migrations/spec001-1.0.0.json';
import { registry } from './inventory-fixture';

const city = world.rooms.map(room => room.id);
const paid = city.filter(id => !isFreeCityRoom(id));

describe('Level 2 access policy', () => {
  it('frees exactly C01-C03 and makes C04-C12 paid', () => {
    expect(freeCityRoomIds).toEqual(['spec002:C01', 'spec002:C02', 'spec002:C03']);
    expect(city).toHaveLength(12);
    expect(paid).toEqual(Array.from({ length: 9 }, (_, i) => 'spec002:C' + String(i + 4).padStart(2, '0')));
  });
  it('lets everyone play the free rooms and only Level 2 owners play the rest', () => {
    for (const id of freeCityRoomIds) for (const entitlements of [null, undefined, { episode2: false }, { episode2: true }]) {
      expect(cityRoomAccess(id, entitlements)).toBe('play');
    }
    for (const id of paid) {
      expect(cityRoomAccess(id, null)).toBe('scenic');
      expect(cityRoomAccess(id, { episode2: false })).toBe('scenic');
      expect(cityRoomAccess(id, { episode2: true })).toBe('play');
    }
  });
  it('fails closed for unknown rooms, even with ownership', () => {
    expect(cityRoomAccess('spec002:C13', { episode2: true })).toBe('scenic');
    expect(cityRoomAccess('spec001:R01', { episode2: true })).toBe('scenic');
  });
  it('lets a visitor reach every paid room by sightseeing from C03, ignoring lesson stamps', () => {
    const seen = new Set<string>(['spec002:C03']), queue = ['spec002:C03'];
    while (queue.length) for (const next of scenicNeighbors(queue.shift()!)) if (!seen.has(next.id)) { seen.add(next.id); queue.push(next.id); }
    expect([...seen].sort()).toEqual([...city].sort());
    expect(scenicNeighbors('spec002:C04').map(n => n.id)).toEqual(expect.arrayContaining(['spec002:C03', 'spec002:C06']));
  });
  it('prices read as dollars', () => {
    expect([499, 699, 1078].map(formatUsd)).toEqual(['US$4.99', 'US$6.99', 'US$10.78']);
  });
  it('has a recap that names the repair, the NQ strip and Threshold Customs', () => {
    const text = levelTwoRecap.join(' ');
    expect(text).toMatch(/repair/); expect(text).toMatch(/NQ/); expect(text).toMatch(/Threshold Customs/);
    expect(directJumpNote).toMatch(/saves like any adventure/); expect(laterLevelOneNote).toMatch(/Nothing is lost/);
    expect(playLevelOneNote).toMatch(/Level 2 progress is kept[\s\S]*Level 1 begins fresh[\s\S]*Iron Threshold[\s\S]*same Level 2 run[\s\S]*Nothing is lost/);
    expect([...levelTwoRecap, directJumpNote, laterLevelOneNote, playLevelOneNote].join(' ')).not.toMatch(/episode/i);
  });
});

describe('direct start at Threshold Customs', () => {
  const started = () => startIntroduction(createIntroductionRuntime(), registry);
  const validator = new SaveValidator([releasedPolicy as never]);
  const encode = (c: unknown) => new TextEncoder().encode(JSON.stringify(c));
  it('builds a real city campaign at C01 with a pristine Level 1 half, entry direct and no handover', () => {
    const runtime = started(), campaign = directJumpCampaign(runtime.game!);
    expect(campaign.episodeId).toBe('spec002'); expect(campaign.entry).toBe('direct'); expect(isDirectStart(campaign)).toBe(true);
    expect(campaign.adventureId).toBe(runtime.game!.adventureId);
    const run = campaign.episodes.spec002.activeRun;
    expect(run.roomId).toBe('spec002:C01'); expect(run.completedObjectiveIds).toEqual([]);
    expect(run.recruits).toEqual([]); expect(run.choices).toEqual({ 'IC-B1': null, 'IC-B2': null });
    expect(run.journal.mapRoomIds).toEqual(['spec002:C01']);
    expect(campaign.outcomeHistory).toEqual([]); expect(campaign.episodes.spec002.archivedRuns).toEqual([]);
    expect(campaign.episodes.spec001.roomId).toBe('spec001:R01');
    expect(pristineUnderworld(campaign)).toBe(true);
  });
  it('is saveable: the capture succeeds and the bytes carry entry direct and a pristine Level 1 half', () => {
    const runtime = started();
    const direct = { ...runtime, activity: { kind: 'city-exploration' as const }, cityCampaign: directJumpCampaign(runtime.game!) };
    const result = captureSlotSnapshot(createReducerState(direct), validator, true);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const body = JSON.parse(new TextDecoder().decode(new Uint8Array(result.capture.bodyBytes)));
    expect(body.entry).toBe('direct'); expect(body.episodeId).toBe('spec002');
    expect(body.episodes.spec001.roomId).toBe('spec001:R01'); expect(body.outcomeHistory).toEqual([]);
  });
  it('round-trips byte for byte through checkCampaign', () => {
    const campaign = directJumpCampaign(started().game!), bytes = encode(campaign);
    const checked = checkCampaign(bytes, campaign, validator);
    expect(checked.ok).toBe(true);
    if (checked.ok) { expect(checked.candidate.entry).toBe('direct'); expect(Array.from(encode(checked.candidate))).toEqual(Array.from(bytes)); }
  });
  it('rejects a direct slot with any Level 1 progress, a spec001 anchor, or an empty city map', () => {
    const base = directJumpCampaign(started().game!);
    const bad = (c: unknown) => { const r = checkCampaign(encode(c), c as typeof base, validator); expect(r.ok).toBe(false); return r; };
    const w = base.episodes.spec001;
    bad({ ...base, episodeId: 'spec001' });
    bad({ ...base, episodes: { ...base.episodes, spec001: { ...w, completedObjectiveIds: ['spec001:O01'] } } });
    bad({ ...base, episodes: { ...base.episodes, spec001: { ...w, flags: { x: true } } } });
    bad({ ...base, episodes: { ...base.episodes, spec001: { ...w, roomId: 'spec001:R02' } } });
    bad({ ...base, player: { ...base.player, inventory: ['spec001:ITEM-inspection-kit'] } });
    bad({ ...base, player: { ...base.player, compendiumIds: ['spec001:CH01'] } });
    bad({ ...base, notebook: { ...base.notebook, factIds: ['spec001:FACT-x'] } });
    bad({ ...base, notebook: { ...base.notebook, mapRoomIds: ['spec001:R01', 'spec001:R02'] } });
    bad({ ...base, outcomeHistory: [{ episodeId: 'spec001', event: {} }] });
    const city = base.episodes.spec002;
    bad({ ...base, episodes: { ...base.episodes, spec002: { ...city, activeRun: { ...city.activeRun, journal: { ...city.activeRun.journal, mapRoomIds: [] } } } } });
  });
  it('leaves old saves (no entry) unchanged: a handover-free city anchor is still rejected', () => {
    const { entry: _entry, ...legacy } = directJumpCampaign(started().game!);
    expect(checkCampaign(encode(legacy), legacy as never, validator).ok).toBe(false);
    const underworld = campaignForCityEntry(started().game!, 'stable-exploration');
    expect(underworld.entry).toBeUndefined(); expect(underworld.episodeId).toBe('spec001');
  });
  it('plays Level 1 from a direct start without losing either half', () => {
    const runtime = started(), direct = directJumpCampaign(runtime.game!);
    const progressed = { ...direct, episodes: { ...direct.episodes, spec002: { ...direct.episodes.spec002,
      activeRun: { ...direct.episodes.spec002.activeRun, completedObjectiveIds: ['spec002:O01'],
        journal: { ...direct.episodes.spec002.activeRun.journal, mapRoomIds: ['spec002:C01', 'spec002:C02'] } } } } } as typeof direct;
    const before = JSON.stringify(progressed.episodes.spec002);
    const next = playLevelOneFromDirect(progressed, runtime.game!.world.compendiumIds)!;
    expect(next.entry).toBeUndefined(); expect(next.episodeId).toBe('spec001');
    expect(JSON.stringify(next.episodes.spec002)).toBe(before);
    expect(next.episodes.spec001.roomId).toBe('spec001:R01'); expect(next.outcomeHistory).toEqual([]);
    expect(next.adventureId).toBe(direct.adventureId);
    expect(checkCampaign(encode(next), next, validator)).toMatchObject({ ok: true });
    expect(playLevelOneFromDirect(next)).toBeNull();
    expect(initialCityRun).toBeDefined(); expect(arriveInCampaign).toBeDefined();
  });
  it('a restore or new adventure keeps no direct marker in the runtime', () => {
    const next = startIntroduction(started(), registry);
    expect(next.cityCampaign).toBeUndefined();
  });
});

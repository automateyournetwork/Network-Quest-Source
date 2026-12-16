// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { episodeNavigationEntries } from '../../src/app/content';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { resumeLockedHandover, returnFromCustoms } from '../../src/app/iron-threshold';
import { introductionSavePolicy } from '../../src/app/save-policy';
import { createNavigation } from '../../src/state/navigation';
import { captureOutcomeContext } from '../../src/state/outcomes';
import { captureSafeSnapshot } from '../../src/state/snapshot';
import { SaveValidator } from '../../src/services/save-validator';
import type { CampaignState, RuntimeState, SaveSummary } from '../../src/state/types';
import { classify, gate } from './iron-threshold-fixture';
import { q, registry, world } from './outcome-fixture';

const navigation = createNavigation({ registry, world, entries: episodeNavigationEntries(registry, world) });
const validator = new SaveValidator([introductionSavePolicy(registry, world)]);

describe('L2-08 · return after a city grant ends', () => {
  it.each(['permanent', 'temporary'] as const)('resumes the earned %s repair from each locked room without walking the city', selection => {
    const { f, outcomes } = classify('copper', selection);
    const dismissal = outcomes.prepareDismissal(f.state(), captureOutcomeContext(f.state())!);
    if (!dismissal.ok) throw new Error(dismissal.reason);
    expect(outcomes.commit(f.store, dismissal.change).ok).toBe(true);
    const origin = f.state(), { city } = gate(origin);
    if (!city) throw new Error('Expected an earned crossing');
    for (let number = 4; number <= 12; number++) {
      const roomId = 'spec002:C' + String(number).padStart(2,'0');
      const activeRun = { ...city.episodes.spec002.activeRun, roomId, safePositionId: roomId+'.entry' };
      const locked = { ...city, episodes: { ...city.episodes, spec002: { ...city.episodes.spec002, activeRun } } } as CampaignState;
      const auth = { ...origin.runtime.auth, status:'authenticated', provider:'github', displayName:'Synthetic player',
        csrfToken:'fixture', expiresAt:'2026-12-16T00:00:00Z' } as RuntimeState['auth'];
      const knownSlot: SaveSummary = { revision:1 as SaveSummary['revision'], etag:'"save-1"' as SaveSummary['etag'],
        savedAt:'2026-12-15T00:00:00Z' as SaveSummary['savedAt'], adventureId:city.adventureId,
        episodeId:'spec002', roomId, outcome:null, saveSchemaVersion:2, contentVersion:'2.0.0' };
      const persistence = { ...origin.runtime.persistence, knownSlot, accountBacked:true };
      const before = { ...origin, runtime:{ ...origin.runtime, auth, persistence, cityCampaign:locked,
        activity:{kind:'city-exploration' as const} } };
      const image = JSON.stringify(locked);
      expect(returnFromCustoms(before, locked, navigation)).toBeNull();
      const resumed = resumeLockedHandover(before, locked, navigation);
      expect(resumed?.runtime.game?.world.roomId).toBe(q('R12'));
      expect(resumed?.runtime.game?.ironCity).toBe(locked.episodes.spec002);
      expect(resumed?.runtime.game?.historyAtCityReturn).toBe(locked.outcomeHistory);
      expect(resumed?.runtime.game?.outcomeHistory).toEqual(origin.runtime.game?.outcomeHistory);
      expect(resumed?.runtime.persistence.knownSlot).toBe(knownSlot);
      expect(JSON.stringify(locked)).toBe(image);
      expect(resumeLockedHandover(before, { ...locked, entry:'direct' }, navigation)).toBeNull();
      expect(resumeLockedHandover(before, { ...locked, outcomeHistory:[] }, navigation)).toBeNull();
      expect(resumeLockedHandover({ ...before, runtime: { ...before.runtime, auth:origin.runtime.auth } }, locked, navigation)).toBeNull();
      expect(resumeLockedHandover({ ...before, runtime: { ...before.runtime, persistence:{ ...persistence, knownSlot:null } } }, locked, navigation)).toBeNull();
    }
  });
});

describe('T045 · Customs return and repeated entry', () => {
  for (const route of ['copper', 'fiber', 'radio'] as const) {
    it.each(['permanent', 'temporary'] as const)(route + ' %s retains one inventory and the played run', selection => {
      const { f, outcomes } = classify(route, selection);
      const dismissal = outcomes.prepareDismissal(f.state(), captureOutcomeContext(f.state())!);
      if (!dismissal.ok) throw new Error(dismissal.reason);
      expect(outcomes.commit(f.store, dismissal.change).ok).toBe(true);
      const origin = f.state(), game = f.game();
      expect(captureSafeSnapshot(origin, validator).ok).toBe(true);
      const { city } = gate(origin);
      if (!city) throw new Error('Expected the eligible Walk to admit this visit');
      const visit = createGuestCityVisit(city);
      visit.instruments.ticket.configure('fiber');
      visit.instruments.ticket.measure();
      expect(visit.walk('spec002:C02')).toBe(true);
      const inCity = { ...origin, runtime: { ...origin.runtime, activity: { kind: 'city-exploration' as const } } };
      expect(returnFromCustoms(inCity, visit.capture(), navigation)).toBeNull();
      expect(visit.walk('spec002:C01')).toBe(true);
      const played = visit.capture();
      const run = played.episodes.spec002.activeRun;
      expect(run.journal.evidence).toHaveLength(2);
      expect(run.journal.mapRoomIds).toEqual(['spec002:C01', 'spec002:C02']);
      const badFloor = { ...navigation, resolve: () => ({ ok: false, reason: 'unsafe-position', message: '' } as const) };
      expect(returnFromCustoms(inCity, played, badFloor)).toBeNull();
      expect(visit.capture()).toEqual(played);

      const returned = returnFromCustoms(inCity, played, navigation);
      if (!returned) throw new Error('Expected the loaded balcony');
      expect(returned.runtime.activity).toEqual({ kind: 'stable-exploration' });
      expect(returned.runtime.game).toEqual({ ...game, world: { ...game.world, roomId: q('R12'),
        position: { safePositionId: q('R12.entry') }, continueOutcome: null }, ironCity: played.episodes.spec002,
        historyAtCityReturn: played.outcomeHistory });
      expect(returned.runtime.checkpoint).toBeNull();
      expect(returnFromCustoms(returned, played, navigation)).toBeNull();
      expect(captureSafeSnapshot(returned, validator)).toEqual({ ok: false, code: 'content-version', path: '/game/ironCity' });
      f.replace(returned);
      expect(f.move('R11').status).toBe('handled');
      expect(f.move('R12').status).toBe('handled');
      const again = gate(f.state()).city;
      expect(again?.episodes.spec002).toEqual(played.episodes.spec002);
      expect(again?.player).toEqual(city.player);
      expect(again?.outcomeHistory).toEqual(city.outcomeHistory);
    });
  }
});

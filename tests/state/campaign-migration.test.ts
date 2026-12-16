// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { createCampaignSaveReader } from '../../src/state/migrations/campaign';
import released from '../../src/state/migrations/spec001-1.0.0.json';
import original from '../../specs/001-physical-layer-underworld/contracts/examples/save-v1.json';
import minimum from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-minimum.json';
import maximum from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import { arrival, balcony, historicalBytes } from '../fixtures/migrations/spec001-cases';

const reader = createCampaignSaveReader();
function migrate(input: unknown) {
  const raw = Buffer.from(historicalBytes(input));
  const result = reader.read(raw);
  if (result.status !== 'ready') throw new Error(`Expected a ready campaign, received ${result.status}`);
  expect(result.migrated).toBe(true);
  expect(Buffer.from(result.originalBytes)).toEqual(raw);
  return result.snapshot;
}

describe('T038 read-only campaign migration', () => {
  const emptyCity = minimum.episodes.spec002;
  it('matches the complete T036 minimum with the initial run identity for this adventure', () => {
    expect(migrate(original)).toEqual({
      ...minimum, episodes: { spec001: minimum.episodes.spec001, spec002: {
        ...emptyCity, activeRun: { ...emptyCity.activeRun, runId: original.adventureId },
      } },
    });
  });

  it('matches the populated Underworld in the independent T036 campaign example', () => {
    const campaign = migrate(balcony.expected);
    expect(campaign.player).toEqual(maximum.player);
    expect(campaign.notebook).toEqual(maximum.notebook);
    expect(campaign.episodes.spec001).toEqual(maximum.episodes.spec001);
    expect(campaign.outcomeHistory).toEqual(maximum.outcomeHistory.filter(entry => entry.episodeId === 'spec001'));
    expect(campaign.episodes.spec002).toEqual({
      ...emptyCity, activeRun: { ...emptyCity.activeRun, runId: balcony.expected.adventureId },
    });
  });

  it('retains each released safe anchor and refuses states that the anchor excludes', () => {
    for (const [safePositionId, anchor] of Object.entries(released.safePositions)) {
      for (const safeState of ['stable-exploration', 'safe-preparation', 'safe-continue']) {
        const source = { ...original, safeState, world: { ...original.world, roomId: anchor.roomId, position: { safePositionId } } };
        const result = reader.read(Buffer.from(JSON.stringify(source)));
        if (anchor.eligibleStates.includes(safeState)) {
          expect(result).toMatchObject({ status: 'ready', snapshot: { episodes: { spec001: {
            safeState, roomId: anchor.roomId, position: source.world.position,
          } } } });
        } else {
          expect(result).toMatchObject({ status: 'invalid', code: 'safe-state', canReplace: false, canAutosave: false });
        }
      }
    }
  });

  for (const [place, record] of [['balcony', balcony], ['Arrival Lift revisit', arrival]] as const) {
    for (const member of ['prior', 'expected'] as const) {
      it(`preserves every normalized Underworld field for the ${record[member].contentVersion} ${place}`, () => {
        const campaign = migrate(record[member]);
        const { safeState, assistance, ...world } = campaign.episodes.spec001;
        expect({
          saveSchemaVersion: 1, contentVersion: '1.0.0', episodeId: campaign.episodeId,
          adventureId: campaign.adventureId, safeState, world: { ...world, ...campaign.player },
          notebook: campaign.notebook, assistance, outcomeHistory: campaign.outcomeHistory.flatMap(row => row.episodeId === 'spec001' ? [row.event] : []),
        }).toEqual(record.expected);
        expect(campaign.outcomeHistory.map(row => row.episodeId)).toEqual(['spec001', 'spec001']);
        expect(campaign.episodes.spec002.activeRun.journal.mapRoomIds).toEqual([]);
      });
    }
  }

  it('keeps the first run stable across readers, saves and case variants of the same adventure UUID', () => {
    const base = migrate(original);
    const next = createCampaignSaveReader().read(Buffer.from(JSON.stringify({ ...arrival.expected,
      adventureId: original.adventureId.toUpperCase() })));
    if (next.status !== 'ready') throw new Error('Expected revisited campaign');
    expect(next.snapshot.adventureId).toBe(original.adventureId.toUpperCase());
    expect(next.snapshot.episodes.spec002).toEqual(base.episodes.spec002);
    expect(migrate(arrival.expected).episodes.spec002.activeRun.runId).not.toBe(base.episodes.spec002.activeRun.runId);
    expect(Object.isFrozen(base.episodes.spec002.activeRun.choices)).toBe(true);
    expect(Object.isFrozen(base.player.inventory)).toBe(true);
    expect(Object.isFrozen(base.outcomeHistory)).toBe(true);
  });

  it.each([
    ['invalid', JSON.stringify({ ...original, world: { ...original.world, completedObjectiveIds: ['spec002:O01'] } })],
    ['invalid', '{"saveSchemaVersion":1'],
    ['unsupported', JSON.stringify({ ...original, contentVersion: '99.0.0' })],
    ['unsupported', JSON.stringify({ ...maximum, saveSchemaVersion: 3 })],
  ] as const)('returns %s and preserves the supplied bytes without a partial campaign', (status, raw) => {
    const bytes = Buffer.from(raw);
    const result = reader.read(bytes);
    bytes.fill(0);
    expect(result).toMatchObject({ status, canReplace: false, canAutosave: false });
    expect(Buffer.from(result.originalBytes).toString()).toBe(raw);
    expect(result).not.toHaveProperty('snapshot');
    expect(result).not.toHaveProperty('underworld');
  });

  it('allows a fresh read of the original bytes after interruption', () => {
    const raw = Buffer.from(historicalBytes(balcony.expected));
    const result = reader.read(raw, AbortSignal.abort());
    expect(result).toMatchObject({ status: 'interrupted', canReplace: false, canAutosave: false });
    expect(result).not.toHaveProperty('snapshot');
    expect(reader.read(Uint8Array.from(result.originalBytes))).toMatchObject({ status: 'ready', snapshot: { saveSchemaVersion: 2 } });
  });
});

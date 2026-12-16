// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import baseline from '../../docs/evidence/spec002/T002/baseline.json';
import ironCity from '../../content/spec002/catalog.json';
import curriculum from '../../content/spec002/sources.json';
import { episodeNavigationEntries, loadIntroductionContent } from '../../src/app/content';
import { validateEpisodeCatalog } from '../../src/content/registry';
import type { authoredRecord, collection } from '../../src/content/schema-types.generated';

const { registry, world } = loadIntroductionContent();
const manifest = (...ids: string[]) => ({
  episodeId: 'spec002',
  entries: ids.map(id => ({ id, kind: 'room' })),
});

describe('qualified episode catalog', () => {
  it('keeps the reviewed Underworld gate intact when the Iron City catalog is present', async () => {
    const room = registry.record('spec001:R12');
    if (room?.kind !== 'room') throw new Error('Expected the reviewed Iron Threshold');
    const bytes = await readFile(new URL('../../content/spec001/rooms/R12.json', import.meta.url));
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('bfc59bbaee6392b029a28b7a6a7361a1230df0b3bb31f43ddfdf44876d3e933c');
    const manifest = await readFile(new URL('../../content/spec001/world.json', import.meta.url));
    expect(createHash('sha256').update(manifest).digest('hex')).toBe(baseline.sources['content/spec001/world.json'].sha256);
    const original = room.hotspots.find(h => h.id === 'spec001:HOTSPOT-r12-1')?.description;
    expect(original).toContain('future-content boundary');
    expect(room.propInstances.find(prop => prop.propId === 'spec001:PR111')?.description).toBe(original);
    expect(world.futureDoors.find(entry => entry.id === 'spec001:FD-IRON-CITY')?.label).toContain('future episode');
  });

  it('resolves every shipped document registration to its original record', async () => {
    expect(world.documents.map(ref => ref.id)).toEqual(baseline.worldIds.documents);
    for (const path of new Set(world.documents.map(ref => ref.path))) {
      const document: authoredRecord | collection = JSON.parse(await readFile(new URL('../../' + path, import.meta.url), 'utf8'));
      for (const record of document.kind === 'collection' ? document.records : [document]) {
        expect(registry.resolve(record.id)).toEqual({ episodeId: 'spec001', id: record.id, kind: record.kind });
        expect(registry.record(record.id)).toEqual(record);
        expect(registry.has('authored', record.id)).toBe(true);
        expect(registry.has('document-reference', record.id)).toBe(true);
      }
    }
  });

  it('preserves the twelve original arrivals and the closed Threshold', () => {
    expect(episodeNavigationEntries(registry, world).map(({ roomId, safePositionId }) => [roomId, safePositionId]))
      .toEqual(baseline.rooms.map(room => [room.id, room.safePositionIds[0]]));
    for (const position of world.safePositions) {
      expect(registry.safePosition(position.id)).toEqual(position);
      expect(registry.has('safe-position', position.id)).toBe(true);
    }
    expect(world.futureDoors).toContainEqual(expect.objectContaining({ id: 'spec001:FD-IRON-CITY', traversable: false }));
  });

  it('registers the specified city rooms, objectives and DL rules as metadata', () => {
    const ids = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => prefix + String(i + 1).padStart(2, '0'));
    const expected = { room: ids('C', 12), objective: ids('O', 8), rule: curriculum.rules.map(rule => rule.id) };
    for (const [kind, shortIds] of Object.entries(expected)) {
      for (const shortId of shortIds) {
        const id = 'spec002:' + shortId;
        expect(registry.resolve(id)).toEqual({ episodeId: 'spec002', id, kind });
        expect(registry.has(kind, id)).toBe(true);
        expect(registry.has('authored', id)).toBe(false);
        expect(registry.record(id)).toBeUndefined();
        expect(registry.safePosition(id)).toBeUndefined();
      }
    }
    expect(ironCity.entries).toHaveLength(30);
    expect(registry.record('spec001:O01')?.id).toBe('spec001:O01');
    for (const id of ['O01', 'spec001:C01', 'spec002:R01', 'spec003:O01', 'spec002:C01.entry']) {
      expect(registry.resolve(id)).toBeUndefined();
      expect(registry.has('room', id)).toBe(false);
      expect(registry.record(id)).toBeUndefined();
      expect(registry.safePosition(id)).toBeUndefined();
    }
  });

  it.each(['C01', 'spec02:C01', 'SPEC002:C01', 'spec002:', 'spec002::C01', 'spec002:.C01', 'spec002:C01/entry',
    'spec002:C01\n', 'spec002:Cé', 'spec001:C01', 'spec002:' + 'x'.repeat(121)])('rejects malformed or foreign identity %j', id => {
    const result = validateEpisodeCatalog([{ manifest: manifest('spec002:C01', id) }]);
    expect(result).toMatchObject({ ok: false, issues: [{ code: 'qualified-id', path: 'episodes/0/entries/1/id' }] });
    expect(result).not.toHaveProperty('registry');
  });

  it('accepts the 128-character limit and keeps the validated identity after input mutation', () => {
    const id = 'spec002:' + 'a'.repeat(120);
    const source = manifest(id);
    const result = validateEpisodeCatalog([{ manifest: source }]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    source.entries[0]!.id = 'spec002:other';
    expect(result.registry.resolve(id)).toEqual({ episodeId: 'spec002', id, kind: 'room' });
    expect(result.registry.resolve('spec002:other')).toBeUndefined();
    expect(Object.isFrozen(result.registry.resolve(id))).toBe(true);
  });

  it.each(['room', 'objective'])('rejects a second definition of the same qualified ID as %s', kind => {
    const source = manifest('spec002:C01', 'spec002:C01');
    source.entries[1]!.kind = kind;
    expect(validateEpisodeCatalog([{ manifest: source }])).toMatchObject({
      ok: false, issues: [{ code: 'duplicate-id', path: 'episodes/0/entries/1/id' }],
    });
  });

  it('rejects a repeated namespace even when its manifests have disjoint IDs', () => {
    expect(validateEpisodeCatalog([{ manifest: manifest('spec002:C01') }, { manifest: manifest('spec002:C02') }]))
      .toMatchObject({ ok: false, issues: [{ code: 'duplicate-episode', path: 'episodes/1' }] });
  });
});

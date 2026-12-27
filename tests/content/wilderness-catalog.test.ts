// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import city from '../../content/spec002/catalog.json';
import wilderness from '../../content/spec007/catalog.json';
import baseline from '../../docs/evidence/spec007/T003/baseline.json';
import models from '../../specs/007-network-endless-wilderness/contracts/models.json';
import { episodeNavigationEntries, loadIntroductionContent } from '../../src/app/content';
import { validateContent, validateEpisodeCatalog, type EpisodeManifest } from '../../src/content/registry';
import { validateWildernessCatalog } from '../../src/content/wilderness-catalog';

const { registry, world } = loadIntroductionContent();
const read = (path: string) => readFileSync(new URL('../../' + path, import.meta.url));
const json = (path: string): unknown => JSON.parse(read(path).toString('utf8'));
const ids = (kind: string) => wilderness.entries.filter(entry => entry.kind === kind).map(entry => entry.id).sort();
const q = (shortId: string) => 'spec007:' + shortId;

describe('Spec007 metadata in the shared episode catalog', () => {
  it('resolves the approved room, objective, model, ticket and hearing identities in either registry', () => {
    const isolated = validateWildernessCatalog();
    if (!isolated.ok) throw new Error(JSON.stringify(isolated.issues));
    expect(ids('room')).toEqual(models.models.map(row => row.room).sort());
    expect(ids('objective')).toEqual(models.models.map(row => row.objective).sort());
    expect(ids('rule')).toEqual(models.models.map(row => q(row.id)).sort());
    expect(ids('ticket')).toEqual(models.crossovers.tickets.map(ticket => q(ticket.id)).sort());
    expect(ids('choice')).toEqual(['spec007:EW-B1', 'spec007:EW-B2']);
    expect(ids('verdict')).toEqual(Object.keys(models.hearing.verdicts).map(q).sort());
    expect(ids('lead')).toEqual(['spec007:lead-great-crossing']);
    expect(ids('item')).toHaveLength(33);
    expect(ids('item')).toContain('spec007:item-quartermasters-invitation');
    expect(wilderness.entries).toHaveLength(120);
    for (const { id, kind } of wilderness.entries) {
      for (const catalog of [registry, isolated.registry]) {
        expect(catalog.resolve(id)).toEqual({ episodeId: 'spec007', id, kind });
        expect(catalog.has(kind, id)).toBe(true);
        expect(catalog.has('authored', id)).toBe(false);
        expect(catalog.has('document-reference', id)).toBe(false);
        expect(catalog.record(id)).toBeUndefined();
        expect(catalog.safePosition(id)).toBeUndefined();
      }
    }
    for (const id of ['spec001:O01', 'spec002:O01']) expect(isolated.registry.resolve(id)).toBeUndefined();
    for (const id of ['W01', 'O01', 'spec001:W01', 'spec002:W01', 'spec002:FD-WILDERNESS',
      'spec007:C12', 'spec007:R12', 'spec007:W01.entry', 'spec007:W25']) expect(registry.resolve(id)).toBeUndefined();
  });

  it('preserves the two released catalogs, their records, aliases, anchors and navigation', () => {
    const documents = Object.fromEntries([...new Set(world.documents.map(ref => ref.path))].map(path => [path, json(path)]));
    const original = validateContent({ world, sources: json('content/spec001/sources.json'), documents }, [city]);
    if (!original.ok || !original.registry) throw new Error(JSON.stringify(original.issues));
    expect(episodeNavigationEntries(registry, world)).toEqual(episodeNavigationEntries(original.registry, world));
    for (const episodeId of ['spec001', 'spec002'] as const) {
      const kinds = baseline[episodeId].catalogIdsByKind;
      expect(Object.values(kinds).flat()).toHaveLength(episodeId === 'spec001' ? 1096 : 30);
      for (const [kind, keys] of Object.entries(kinds)) for (const id of keys) {
        expect(registry.resolve(id)).toEqual({ episodeId, kind, id });
        expect(registry.resolve(id)).toEqual(original.registry.resolve(id));
        expect(registry.record(id)).toEqual(original.registry.record(id));
        expect(registry.safePosition(id)).toEqual(original.registry.safePosition(id));
        for (const type of [kind, 'authored', 'document-reference']) {
          expect(registry.has(type, id)).toBe(original.registry.has(type, id));
        }
      }
    }
    for (const id of baseline.spec002.qualifiedContentAndPolicyIds) {
      expect(registry.resolve(id)).toEqual(original.registry.resolve(id));
    }
    for (const [path, record] of Object.entries(baseline.sourcesByPath)) {
      if (!/^content\/spec00[12]\//.test(path)) continue;
      expect(createHash('sha256').update(read(path)).digest('hex'), path).toBe(record.sha256);
    }
  });

  it('keeps an immutable snapshot independent of entry order and later edits', () => {
    const input = structuredClone(wilderness);
    input.entries.reverse();
    const before = structuredClone(input);
    const result = validateWildernessCatalog(input);
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    expect(input).toEqual(before);
    input.episodeId = 'spec002';
    input.entries[0]!.id = 'spec002:C01';
    input.entries.pop();
    expect(result.manifest).toEqual(before);
    expect(Object.isFrozen(result.manifest)).toBe(true);
    expect(Object.isFrozen(result.manifest.entries)).toBe(true);
    expect(result.manifest.entries.every(Object.isFrozen)).toBe(true);
    expect(Object.isFrozen(result.registry)).toBe(true);
    for (const { id, kind } of before.entries) {
      expect(result.registry.resolve(id)).toEqual({ episodeId: 'spec007', id, kind });
      expect(Object.isFrozen(result.registry.resolve(id))).toBe(true);
    }
    expect(result.registry.resolve('spec002:C01')).toBeUndefined();
  });

  it.each(['W01', 'spec07:W01', 'Spec007:W01', 'spec007:', 'spec007::W01', 'spec007:W01\n',
    'spec007:W01/entry', 'spec007:W01é', 'spec007:' + 'w'.repeat(121), 'spec001:O01', 'spec002:C12'])
    ('rejects a malformed or foreign reservation %j', id => {
      const input = structuredClone(wilderness);
      input.entries[0]!.id = id;
      const result = validateWildernessCatalog(input);
      expect(result).toMatchObject({ ok: false, issues: [{ code: 'qualified-id', path: 'episodes/0/entries/0/id' }] });
      expect(result).not.toHaveProperty('registry');
    });

  it.each(['room', 'objective'])('rejects a second definition of W01 as %s', kind => {
    const input = structuredClone(wilderness);
    input.entries[1] = { id: 'spec007:W01', kind };
    expect(validateWildernessCatalog(input)).toMatchObject({
      ok: false, issues: [{ code: 'duplicate-id', path: 'episodes/0/entries/1/id' }],
    });
  });

  it('rejects a repeated namespace even if the second manifest has no entries', () => {
    expect(validateEpisodeCatalog([{ manifest: city }, { manifest: wilderness },
      { manifest: { episodeId: 'spec007', entries: [] } }])).toMatchObject({
      ok: false, issues: [{ code: 'duplicate-episode', path: 'episodes/2' }],
    });
  });

  it('fails closed on missing, substituted, mislabeled or state-bearing reservations', () => {
    const cases: [unknown, string][] = [
      [null, 'episodes/0'], [{ episodeId: 'spec007' }, 'episodes/0'], [{ ...wilderness, entries: [null] }, 'episodes/0/entries/0/id'],
      [{ episodeId: 'spec008', entries: [] }, 'episodes/0/episodeId'],
      [{ ...wilderness, completed: true }, 'episodes/0'],
      [{ ...wilderness, entries: wilderness.entries.slice(1) }, 'episodes/0/entries'],
      [{ ...wilderness, entries: [{ id: 'spec007:W25', kind: 'room' }] }, 'episodes/0/entries/0/id'],
      [{ ...wilderness, entries: [{ id: 'spec007:W01', kind: 'authored' }] }, 'episodes/0/entries/0/kind'],
      [{ ...wilderness, entries: [{ id: 'spec007:O01', kind: 'objective', completed: true }] }, 'episodes/0/entries/0'],
      [{ ...wilderness, entries: [{ id: 'spec007:item-free-pass', kind: 'item' }] }, 'episodes/0/entries/0/id'],
    ];
    for (const [input, path] of cases) {
      const before = structuredClone(input);
      const result = validateWildernessCatalog(input as EpisodeManifest);
      expect(result).toMatchObject({ ok: false, issues: [{ path }] });
      expect(result).not.toHaveProperty('registry');
      expect(result).not.toHaveProperty('manifest');
      expect(input).toEqual(before);
    }
  });
});

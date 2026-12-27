// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import book from '../../../content/spec007/items.json' with { type: 'json' };
import { own, policy } from '../../services/wilderness-rules.ts';
import { freezeMigration } from '../save-migrations.ts';
import type { WildernessSnapshot } from './campaign-types.ts';

const { collection, choices } = policy;
const text = (value: unknown) => typeof value === 'string' && !!value.trim();

/** Reservations and the v3 reward constraints take precedence over copy.
 * Content tests also check each citation against its frozen exercise. */
export function validWildernessItems(items: typeof book.items) {
  const expected = new Set(collection.itemIds);
  if (!Array.isArray(items) || items.length !== expected.size) return false;
  const names = new Set<string>();
  for (const item of items) {
    if (!item || !expected.delete(item.id) || names.has(item.name)) return false;
    const required = own(collection.rewards, item.id);
    if (required ? required !== item.award : !choices.objectives.includes(item.award)) return false;
    if (![item.name, item.topic, item.sample, item.question, item.reading, item.caseId,
      item.source?.id, item.source?.edition, item.source?.section, item.source?.deck, item.source?.reference].every(text)
      || !item.source.reference.startsWith('https://')) return false;
    names.add(item.name);
  }
  return expected.size === 0;
}
const items = validWildernessItems(book.items) ? freezeMigration(structuredClone(book.items)) : null;

// Only the admitted party transition calls this. Existing v3 items stay in
// their original order. O24 has a stricter invariant: the signature and
// Invitation must already be present together in the admitted proposal.
export function earnedItems(owned: readonly string[], achievements: ReadonlySet<string>, retained: readonly string[] = []) {
  if (!items) return null;
  const next = new Set(owned);
  for (const {id, award} of items) {
    if (id !== collection.invitation && achievements.has(award)) next.add(id);
  }
  if (retained.some(id => !next.has(id))) return null;
  if (next.size === owned.length) return owned;
  // A second trial may still hold the room's original view. Put earlier
  // awards first, even when both trials finished during the same visit.
  return [...new Set([...retained,...next])];
}

/** A read-only display over an admitted image. A pre-existing tool alone
 * cannot supply provenance, objective credit, ticket credit or a verdict. */
export function inventoryView(image: WildernessSnapshot, achievements: ReadonlySet<string>) {
  const { activeRun, collection: { itemIds } } = image.episodes.spec007;
  if (!activeRun || !items) return null;
  const { proofs, choices: signatures } = activeRun.activeSegment;
  const entries = itemIds.map(id => {
    const item = items.find(row => row.id === id)!;
    const current = id === collection.invitation ? !!signatures['spec007:EW-B2'] : Object.hasOwn(proofs,item.award);
    const state = current ? 'current' : achievements.has(item.award) ? 'history' : 'carried';
    return { item, state } as const;
  });
  return {
    entries, total: items.length, origin: activeRun.origin, sent: !!proofs['spec007:O01'],
    room: activeRun.roomId, earlier: [...image.player.inventory, ...image.episodes.spec002.activeRun.issuedInventory],
  };
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import wilderness from '../../content/spec007/catalog.json' with { type: 'json' };
import { validateEpisodeCatalog, type EpisodeManifest } from './registry.ts';

// The thirty collectibles followed by the X3, X4 and X8 rewards. Changing a
// display name must never allocate a different identity to an existing item.
const items = [
  'great-atlas', 'pathfinders-compass', 'professor-ribbits-ledger', 'fibbers-running-shoes',
  'arp-seals-stamp', 'nadias-glowing-lantern', 'chisel-of-configuration', 'mask-of-many-sizes',
  'crown-of-redundancy', 'sixteen-hop-charm', 'dijkstras-silver-thread', 'amulet-of-area-zero',
  'twin-compass-of-dual', 'sacred-tlv-tablet', 'diplomatic-passport', 'ambassadors-treaty',
  'cloak-of-translation', 'book-of-forbidden-addresses', 'multidimensional-key',
  'flute-of-selective-delivery', 'gregorys-golden-shovel', 'armoured-scales',
  'enchanted-luggage-label', 'necklace-of-segments', 'crystal-hexadecimal-decoder',
  'compass-of-two-worlds', 'count-downulas-candle', 'echos-tuning-fork',
  'enchanted-measuring-tape', 'quartermasters-invitation',
  'spectacles-of-broadcast-domains', 'cloak-of-overlay-vision', 'ancient-serial-compass',
];

/** Check the complete reservation in isolation, before joining the earlier realms.
 * No record, safe position, award or permission can come from this manifest. */
export function validateWildernessCatalog(manifest: EpisodeManifest = wilderness) {
  const checked = validateEpisodeCatalog([{ manifest }]);
  if (!checked.ok) return checked;
  const reject = (path: string, message: string) =>
    ({ ok: false as const, issues: [{ code: 'wilderness-catalog', path, message }] });
  if (manifest.episodeId !== 'spec007') return reject('episodes/0/episodeId', 'Expected spec007');
  if (Object.keys(manifest).length !== 2) return reject('episodes/0', 'Expected only episodeId and entries');

  const required = new Map<string, string>();
  for (let i = 1; i <= 24; i++) {
    const n = String(i).padStart(2, '0');
    required.set('spec007:W' + n, 'room');
    required.set('spec007:O' + n, 'objective');
    required.set('spec007:NW' + n, 'rule');
  }
  for (let i = 1; i <= 8; i++) required.set('spec007:X' + i, 'ticket');
  for (let i = 1; i <= 2; i++) required.set('spec007:EW-B' + i, 'choice');
  for (let i = 1; i <= 4; i++) required.set('spec007:EW-E' + i, 'verdict');
  for (const item of items) required.set('spec007:item-' + item, 'item');
  required.set('spec007:lead-great-crossing', 'lead');

  const entries = [];
  for (const [index, entry] of manifest.entries.entries()) {
    const path = 'episodes/0/entries/' + index;
    const { id, kind } = entry;
    if (Object.keys(entry).length !== 2) return reject(path, 'Expected only id and kind');
    const expected = required.get(id);
    if (!expected) return reject(path + '/id', 'Unallocated identity ' + id);
    if (kind !== expected) return reject(path + '/kind', `Expected ${expected} for ${id}`);
    required.delete(id);
    entries.push(Object.freeze({ id, kind }));
  }
  if (required.size) return reject('episodes/0/entries', 'Missing ' + [...required.keys()].join(', '));
  return { ...checked, manifest: Object.freeze({ episodeId: 'spec007', entries: Object.freeze(entries) }) };
}

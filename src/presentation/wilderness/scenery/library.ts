// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
/** Each independent library contributes a map of qualified asset ID → URL
 * relative to the game base. Only files with a matching room mount are fetched.
 * Shared URLs load once, even when they supply multiple named assemblies.
 *
 * Example in library/cast-1a.ts
 *   export default {
 *     'spec007:MODEL-gary-the-gateway': 'assets/spec007/characters/gary-the-gateway/rig.glb',
 *   } satisfies import('../library.ts').Library;
 */
export type Library = Readonly<Record<string, `assets/${string}.glb`>>;

/** A room may choose its own file for an ID that another room already supplies,
 * for example a small export of one prop from a larger set. Add a file under
 * library/rooms, such as library/rooms/region-7.ts
 *   export default {
 *     W24: { 'spec007:PROP-discard-funnel': 'assets/spec007/props/W24/reuse/discard-funnel.glb' },
 *   } satisfies import('../../library.ts').RoomLibrary;
 */
export type RoomLibrary = Readonly<Partial<Record<`W${number}`, Library>>>;

/** One choice per room and ID. A second choice, or one that only repeats the
 * shared file, is a duplicate. */
export function choose(room: string, shared: ReadonlyMap<string, string>, choices: readonly RoomLibrary[]) {
  const own = new Map<string, string>();
  for (const choice of choices) {
    for (const [code, library] of Object.entries(choice)) {
      if (!/^W\d\d$/.test(code)) throw new Error('Unknown room ' + code);
      if (code !== room) continue;
      for (const [id, file] of Object.entries(library ?? {})) {
        if (own.has(id) || shared.get(id) === file) throw new Error('Duplicate assembly ' + id + ' in ' + room);
        own.set(id, file);
      }
    }
  }
  return new Map([...shared, ...own]);
}

export function register(libraries: readonly Library[]) {
  const files = new Map<string, string>();
  for (const library of libraries) {
    for (const [id, file] of Object.entries(library)) {
      if (files.has(id)) throw new Error('Duplicate assembly ' + id);
      files.set(id, file);
    }
  }
  return files;
}

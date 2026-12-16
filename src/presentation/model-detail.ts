// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { Object3D } from 'three';
import type { ResourceScope, ResourceSpec } from './resource-pool';
import type { RoomResource } from './three-room';

// Non-quota render parts. The declared IDs of the thirteen models in the lift,
// their semantic subjects and all interaction anchors remain authoritative.
export const fittings = [
  { assetId: 'apprentice', exportPath: 'public/assets/models/detail/apprentice.glb', bytes: 2_097_152 },
  { assetId: 'lift', exportPath: 'public/assets/models/detail/lift.glb', bytes: 4_194_304 },
] as const;

/** Optional requests enter the pool behind the room. A missing or slow file
 * must never remove a usable base model or delay its text equivalent. */
export async function acquireFitting(scope: ResourceScope<RoomResource>, spec: ResourceSpec<RoomResource>) {
  try {
    const lease = scope.acquire(spec);
    const timer = setTimeout(() => lease.release(), 8_000);
    try {
      const value = await lease.ready;
      // A cache hit can resolve just before the room releases its leases.
      return !scope.signal.aborted && value.kind === 'model' ? value.gltf : null;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // The owner checks cancellation before publishing any part of the scene.
    return null;
  }
}

/** Each GLB child is already expressed in joint-local coordinates. Only copy
 * nodes. The room lease owns the shared geometry and material lifetimes. */
export function mountFittings(model: Object3D, sources: readonly Object3D[]) {
  const mounted: string[] = [];
  for (const source of sources) for (const part of source.children) {
    if (!part.name.startsWith('trim__')) continue;
    const name = part.name.slice(6);
    if (!name) continue; // Three.js also matches the empty name on unnamed roots.
    const parent = model.getObjectByName(name);
    if (!parent || parent.getObjectByName(part.name)) continue;
    parent.add(part.clone(true));
    mounted.push(name);
  }
  return mounted;
}

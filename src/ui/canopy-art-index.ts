// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Kept separate from Three so a text-only visit can still use Talk.
export const canopyPaintings = {
  tramways: [1600, 800],
  haulage: [384, 256],
  mooring: [384, 256],
  tree: [384, 384],
  switchmaster: [384, 384],
} as const;

export function canopyImage(name: keyof typeof canopyPaintings) {
  return import.meta.env.BASE_URL + 'assets/spec002/images/canopy/' + name + '.webp';
}

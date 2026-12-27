// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

function isDesktop(): boolean {
  return typeof location !== 'undefined' && location.protocol === 'nq:';
}

// The build flag lets Vite omit payment guidance from the other editions.
export const webGuide = import.meta.env?.VITE_EPISODE_ONE_EDITION === 'web' && !isDesktop();

// All builds of this edition contain the three volumes. Use the combined
// Postern plates and field sheet while preserving the older download URLs.
export const wildernessGuide = true;

/** Reading is independent of any game session, sign-in or purchase. */
export function manualEdition(): 'web' | 'desktop' | 'standard' {
  if (isDesktop()) return 'desktop';
  return webGuide ? 'web' : 'standard';
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { engraving } from './frame-ornaments';

// Small painted reliefs for the lift's control rail. The dark outline separates
// brass on the active plate as well as on the unlit enamel.
const ink = '#081b1e', umber = '#68321d', leather = '#b75e2f', copper = '#e19145',
  brass = '#ffca72', ivory = '#fff1bf', teal = '#24847b', glass = '#8be1cb', blue = '#174558';

const emblems: Readonly<Record<string, Parameters<typeof engraving>[2]>> = {
  walk: [
    [ink, 'M4 3h20l-1 9 1 6 9 4q4 2 3 10l-5 2H17l-5-2-1 2H3v-9l3-12z'],
    [leather, 'M6 6h15v13l10 5q3 1 3 4L17 29l-6-2-6 1 3-12z'],
    [umber, 'M8 10h5l-2 8 4 5-3 4H5l3-11zM21 20l7 3q-4 0-5 5h-5z'],
    [brass, 'M5 4h17v5H5zM5 29l7-1 6 2 16-1v2l-3 1H18l-6-2-2 2H5z'],
    [ivory, 'M7 5h12M16 12l5 1m-5 2 5 1m-4 2 5 1m-3 3 4-1m3 4q3-1 5 1', 1.5],
    [ink, 'M11 4v5M7 21l5-1 4 3-4 3H6z', 1.4],
    [brass, 'M9 22h4v3H9z'],
  ],
  look: [
    [ink, 'M22 25a13 13 0 1 1 5-6l10 10q0 6-6 6z'],
    [copper, 'M20 23l4-4 11 11-4 3z'],
    [brass, 'M3 14a12 12 0 1 1 24 0 12 12 0 1 1-24 0M23 26l5-5 2 2-5 5zM29 32l5-5 2 2-5 5z'],
    [blue, 'M6 14a9 9 0 1 1 18 0 9 9 0 1 1-18 0'],
    [teal, 'M7 15Q10 6 20 8Q11 10 14 22Q8 21 7 15'],
    [glass, 'M9 14Q11 8 18 8M20 17l-3 3', 2.2],
    [ivory, 'M21 1l1.5 5L28 8l-5.5 1L21 15l-1.6-5.4L14 8l5.5-2z'],
  ],
  talk: [
    [ink, 'M7 13h29v16h-4l2 6-12-6H8z'],
    [glass, 'M14 15h20v12h-5l1 4-8-4H12z'],
    [teal, 'M15 18h17v6H15z'],
    [ink, 'M2 4h27v17H16L5 29l2-8H2z'],
    [brass, 'M4 6h23v13H15l-7 5 2-5H4z'],
    [ivory, 'M4 6h23v9l-23 3z'],
    [umber, 'M8 10h15M8 14h10', 2],
  ],
  use: [
    [ink, 'M8 27 2 16q-1-6 5-4l4 4V5q1-5 6-3 2 1 2 5 4-3 6 2 5-1 6 4 6-1 5 6l-6 10v6H9z'],
    [copper, 'M12 28 4 16q0-4 4 0l5 5V5q3-3 4 1v9h2v-5q1-4 4-1v7h2v-4q2-2 4 1v5h2v-2q4-2 3 2l-6 10z'],
    [brass, 'M13 21V5q3-3 4 1v9h2v-5q1-4 4-1v7h2v-4q2-2 4 1v5L15 26l-9-9 1-2z'],
    [umber, 'M13 21l6-3 5 2M20 26l5-4', 1.6],
    [teal, 'M10 27h20v7H10z'],
    [glass, 'M11 28h18M12 30v2', 1.7],
    [ivory, 'M15 6v6', 1.8],
    [brass, 'M23 29h5v4h-5z'],
  ],
  inventory: [
    [ink, 'M1 10h9V5l2-2h13l3 2v5h7l2 21-3 2H4l-2-2z'],
    [brass, 'M12 10V5h13v5h-3V7h-7v3z'],
    [umber, 'M4 11h29l2 20H4z'],
    [leather, 'M5 12h27v18H6z'],
    [ink, 'M3 11h31v9l-15 4-16-4z'],
    [copper, 'M3 11h31l-1 7-14 4-15-4z'],
    [brass, 'M4 12h28M6 28v-5m25 0v5', 1.4],
    [umber, 'M9 11h3v19H9zM25 11h3v19h-3zM15 18h7v10h-7z'],
    [brass, 'M15 18h7v7h-7zM8 17h5v4H8zM24 17h5v4h-5z'],
    [ink, 'M18 20h2v3h-2z'],
  ],
  notebook: [
    [ink, 'M7 2h23v32H7l-3-3V5z'],
    [ivory, 'M9 6h19v26H7v-4z'],
    [teal, 'M6 4h21v24H6z'],
    [glass, 'M8 5h18M10 6v20', 1.4],
    [blue, 'M6 4h4v24H6zM15 11h9v11h-9z'],
    [brass, 'M4 7h8v2H4zM4 14h8v2H4zM4 21h8v2H4zM19 10l1 5 4 1-4 1-1 6-1-6-4-1 4-1z'],
    [ink, 'M22 29 31 5q5-2 6 2l-9 23-7 5z'],
    [copper, 'M24 28 32 6l3 1-8 22z'],
    [ivory, 'M24 28l3 1-4 3zM32 7l1-3 3 1-1 3z'],
  ],
  compendium: [
    [ink, 'M1 7l5-1V3q7-1 13 4 6-5 14-4v3l4 1v24q-9-1-18 3-9-4-18-3z'],
    [leather, 'M3 9h32v20q-10-1-16 3-7-4-16-3z'],
    [brass, 'M5 7q8-2 14 3 6-5 14-3v20q-8-2-14 3-6-5-14-3z'],
    [ivory, 'M7 5q7 0 11 4v18q-4-4-11-4zM31 5q-7 0-11 4v18q4-4 11-4z'],
    [umber, 'M9 10l6 2m-6 2 6 2m-6 2 6 2m8-8 6-2m-6 6 6-2m-6 6 6-2', 1.5],
    [teal, 'M25 7l4-1v11l-2-2-2 3z'],
  ],
  party: [
    [ink, 'M2 29q0-10 6-12-6-13 5-13 4 0 6 4 4-8 12-3 6 4 1 12 6 4 5 12z'],
    [copper, 'M20 13a6 6 0 1 1 12 0 6 6 0 1 1-12 0M18 27q1-9 8-9t9 9z'],
    [blue, 'M2 32q0-10 8-13l8-1 7 5 2 9z'],
    [glass, 'M4 30q0-10 10-10t11 10z'],
    [brass, 'M7 13a7 8 0 1 1 14 0 7 8 0 1 1-14 0'],
    [umber, 'M6 14q-1-11 9-10 7 0 7 10l-6-5-3 3z'],
    [teal, 'M8 26l6-4 6 4v4H8z'],
    [ivory, 'M10 8l6-2', 1.7],
  ],
  scene: [
    [ink, 'M1 8l12-5 12 4 12-4v26l-12 4-12-4-12 4z'],
    [ivory, 'M3 9l10-4 12 4 10-4v22l-10 4-12-4-10 4z'],
    [brass, 'M13 5l12 4v22l-12-4z'],
    [teal, 'M4 22l5-9 5 8 3-5 5 7-9-2-9 5z'],
    [umber, 'M19 27q9-4 10-10', 1.5],
    [leather, 'M23 12a6 6 0 1 1 12 0q0 4-6 10-6-6-6-10'],
    [ivory, 'M26 12a3 3 0 1 1 6 0 3 3 0 1 1-6 0'],
  ],
  evidence: [
    [ink, 'M6 2h25v32H6z'],
    [brass, 'M8 4h21v28H8z'],
    [ivory, 'M10 6h17v24H10z'],
    [umber, 'M13 12h11m-11 4h9m-9 4h5', 1.8],
    [teal, 'M13 3h11v5H13z'],
    [ink, 'M17 25a9 9 0 1 1 18 0 9 9 0 1 1-18 0'],
    [teal, 'M19 25a7 7 0 1 1 14 0 7 7 0 1 1-14 0'],
    [ivory, 'M22 25l3 3 5-6', 2],
  ],
  diagnostics: [
    [ink, 'M10 8V4l3-3h12l3 3v4h6l3 3v18l-3 3h-3v3h-7v-3H13v3H6v-3H4l-3-3V11l3-3z'],
    [copper, 'M12 8V5l2-2h10l2 2v3h-3V6h-8v2zM3 12l2-2h28l2 2v16l-2 2H5l-2-2z'],
    [brass, 'M4 12h30v15H4z'],
    [ink, 'M5 12h21v15H5zM28 14h5v5h-5zM28 21h5v5h-5z'],
    [teal, 'M6 13h19v13H6z'],
    [glass, 'M7 20h4l3-5 3 9 3-6 2 2h2', 1.9],
    [ivory, 'M6 10h21m2 6h2m-2 7h2', 1.6],
  ],
  repair: [
    [ink, 'M20 13A12 12 0 0 1 33 1l-7 7 4 4 7-7a12 12 0 0 1-13 13L11 33a6 6 0 1 1-8-9z'],
    [copper, 'M22 14A9 9 0 0 1 28 4l-5 4 7 7 4-5a9 9 0 0 1-11 6L10 31a4 4 0 1 1-5-6z'],
    [brass, 'M22 14L5 27a3 3 0 0 0 4 4l14-15 4-1-5-5z'],
    [ivory, 'M6 26l14-11m3-7 7 7', 1.8],
    [ink, 'M5 29a2 2 0 1 1 4 0 2 2 0 1 1-4 0M20 26l8-7 8 4v8l-7 4-9-4z'],
    [glass, 'M22 26l6-5 6 3v6l-5 3-7-3z'],
    [blue, 'M25 27l3-3 3 1v4l-3 1-3-1z'],
    [ivory, 'M2 11l5-2 2-6 2 6 5 2-5 2-2 5-2-5z'],
  ],
};

export function commandArt(doc: Document, id: string) {
  const cuts = emblems[id];
  if (!cuts) return null;
  const svg = engraving(doc, '0 0 38 36', cuts);
  svg.classList.add('nq-command-art');
  svg.setAttribute('data-emblem', id);
  return svg;
}

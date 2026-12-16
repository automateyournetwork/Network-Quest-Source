// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

// Original engraved brasswork. Each cut is a path and its ink, in painter's
// order. All labels, actions and hit areas belong to the surrounding HTML.
type Cut = readonly [ink: string, path: string, width?: number];
const gold = '#efb66e', ivory = '#fff0bd', copper = '#bf6f39', shade = '#63351e',
  enamel = '#123f42', glass = '#6bc2b6', ink = '#061d20';

export function engraving(doc: Document, viewBox: string, cuts: readonly Cut[]) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const [color, d, width] of cuts) {
    const path = doc.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', width ? 'none' : color);
    if (width) {
      path.setAttribute('stroke', color);
      path.setAttribute('stroke-width', String(width));
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
    }
    svg.append(path);
  }
  return svg;
}

// Winged lift badge. The trestles and crossed door braces echo the guide cover.
export function liftBadge(doc: Document) {
  const badge = engraving(doc, '0 0 66 52', [
    [copper, 'M2 16h62l-5 6-10 2 8 1-5 6-7 1 5 1-6 6H22l-6-6 5-1-7-1-5-6 8-1-10-2z'],
    [ivory, 'M2 16h62M10 25h46M17 33h32', 1.5],
    [ink, 'M15 10h36v29L33 50 15 39z'],
    [gold, 'M17 11h32v27L33 48 17 38z', 1.6],
    [copper, 'M25 3h16v8H25zM21 17h24v20H21z'],
    [ink, 'M28 5h10v7H28zM23 19h20v16H23z'],
    [ivory, 'M23 12V9h20v3M20 17h26M21 36h24M25 4h16', 1.7],
    [gold, 'M26 20v14m14-14v14M23 27h20M24 28l9 7 9-7M33 4v5', 1.6],
    [ivory, 'M31 21l2-2 2 2v3l-2 2-2-2z'],
    [glass, 'M28 39h10l-5 5z'],
  ]);
  badge.classList.add('nq-lift-badge');
  return badge;
}

const keys = {
  // The listening horn has a flared rim, winding tube and foot.
  sound: [
    [copper, 'M7 30h21l4 6H4zM8 25c10 1 10-14 16-18l9 18c-10-4-13 7-25 4z'],
    [gold, 'M5 30h24v3H5zM10 24c8-2 10-15 15-18l4 14c-10-1-9 7-19 7z'],
    [ivory, 'M10 25C18 22 18 13 24 8M6 30h21', 1.6],
    [gold, 'M24 5c8-5 18 17 11 21S17 9 24 5z'],
    [shade, 'M25 7c6-4 15 14 9 17S20 10 25 7z'],
    [ink, 'M25 11q6 3 6 9-5-2-6-9z'],
    [ivory, 'M23 7q3-5 9 2M29 23q4 5 7 0', 1.5],
    [copper, 'M12 26a5 5 0 1 1-5-6h3', 3],
    [ivory, 'M3 27a5 5 0 0 1 6-7', 1.4],
    [ink, 'M9 34h15', 1.5],
  ],
  guides: [
    [copper, 'M2 10l18 3 18-3v22l-15 1-3 3-3-3-15-1z'],
    [gold, 'M2 10v21q12-1 18 3 6-4 18-3V10', 1.5],
    [ivory, 'M5 6q11-1 15 5 4-6 15-5v21q-8-1-15 4-7-5-15-4z'],
    [gold, 'M5 6q13 3 15 9v16q-7-6-15-4z'],
    [shade, 'M20 11v20M8 12l8 3M8 16l8 3M8 20l6 2m10-7 7-3m-7 7 7-3m-7 7 5-2', 1.4],
    [enamel, 'M28 6l5-1v15l-2-2-3 4z'],
    [glass, 'M28 7v12', 1.2],
  ],
  game: [
    [copper, 'M17 2h6l1 5 3 1 4-3 4 4-3 4 1 3 5 1v6l-5 1-1 3 3 4-4 4-4-3-3 1-1 5h-6l-1-5-3-1-4 3-4-4 3-4-1-3-5-1v-6l5-1 1-3-3-4 4-4 4 3 3-1z'],
    [gold, 'M20 5a15 15 0 1 0 0 30 15 15 0 1 0 0-30'],
    [ink, 'M20 9a11 11 0 1 0 0 22 11 11 0 1 0 0-22'],
    [ivory, 'M6 20A14 14 0 0 1 30 10M17 3h5M6 9l3-3M3 18v4', 1.6],
    [gold, 'M20 9v22M10 15l20 10m-20 0 20-10', 2.3],
    [shade, 'M20 13a7 7 0 1 0 0 14 7 7 0 1 0 0-14'],
    [gold, 'M20 14a6 6 0 1 0 0 12 6 6 0 1 0 0-12'],
    [enamel, 'M20 16a4 4 0 1 0 0 8 4 4 0 1 0 0-8'],
    [glass, 'M18 21q-1-4 4-3', 1.8],
  ],
} satisfies Record<string, Cut[]>;

export function frameKey(doc: Document, key: keyof typeof keys) {
  const glyph = engraving(doc, '0 0 40 40', keys[key]);
  glyph.classList.add('nq-frame-key');
  return glyph;
}

// An idle hoist in the letterbox. This is behind the entire room, including
// the plates and transparent canvas, so the renderer owns the crop and picks.
export function liftPost(doc: Document) {
  const post = engraving(doc, '0 0 100 600', [
    [ink, 'M0 0h100v600H0z'],
    ['#112f31', 'M5 0h72v600H5z'],
    [ink, 'M9 0h60v600H9z'],
    ['#245151', 'M6 0v600M13 0v600M72 0v600M79 0v600', 1.4],
    ['#15383a', 'M14 0l54 69-54 71 54 70-54 70 54 70-54 70 54 70-54 71 31 39', 7],
    [ink, 'M22 0h39v600H22z'],
    ['#194043', 'M26 0v600m31-600v600', 4],
    ['#39605a', 'M24 0v600M55 0v600', 1.3],
    [copper, 'M35 0v600M45 0v600M86 0v600', 1],
    [ink, 'M6 37h74v31L56 95H25L6 68zM6 561h74v-31l-24-27H25L6 530z'],
    ['#175056', 'M8 39h69v26L55 92H25L8 66zM8 559h69v-26l-22-27H25L8 532z'],
    [copper, 'M8 40h69m-69 518h69M16 64l21 20h10l20-20m-51 470 21-20h10l20 20', 1.6],
    [ink, 'M42 31a29 29 0 1 0 0 58 29 29 0 1 0 0-58M42 509a29 29 0 1 0 0 58 29 29 0 1 0 0-58'],
    [gold, 'M42 35a25 25 0 1 0 0 50 25 25 0 1 0 0-50M42 513a25 25 0 1 0 0 50 25 25 0 1 0 0-50', 1.5],
    [copper, 'M42 39a21 21 0 1 0 0 42 21 21 0 1 0 0-42M42 517a21 21 0 1 0 0 42 21 21 0 1 0 0-42M42 39v42M24 50l36 20m0-20L24 70M42 517v42m-18-31 36 20m0-20-36 20', 3],
    [gold, 'M42 54a6 6 0 1 0 0 12 6 6 0 1 0 0-12M42 532a6 6 0 1 0 0 12 6 6 0 1 0 0-12'],
    [ink, 'M42 50l10 10-10 10-10-10zM42 528l10 10-10 10-10-10z', 3],
    ['#39605a', 'M8 286h68l-14 25H22z'],
    [copper, 'M11 286h62M15 291h52M22 310h40', 1.5],
    [ink, 'M42 276l22 22-22 22-22-22z'],
    [gold, 'M42 282l16 16-16 16-16-16z', 1.4],
    [copper, 'M42 290l8 8-8 8-8-8z'],
  ]);
  post.setAttribute('preserveAspectRatio', 'xMinYMid slice');
  post.classList.add('nq-lift-post');
  return post;
}

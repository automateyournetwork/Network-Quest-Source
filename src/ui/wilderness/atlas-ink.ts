// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing and illustrations: CC-BY-4.0.
// Shared geography. Each reader supplies its own visible roads and markers.
export function atlasInk(doc: Document) {
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', '0 0 810 450');
  function path(d: string, fill = 'none', stroke = '#80633e', width = 2) {
    const p = doc.createElementNS(svg.namespaceURI, 'path');
    p.setAttribute('d', d);
    p.setAttribute('fill', fill);
    p.setAttribute('stroke', stroke);
    p.setAttribute('stroke-width', String(width));
    svg.append(p);
    return p;
  }
  path('M15 54V15H54M756 15H795V54M15 396V435H54M756 435H795V396', 'none', '#83512c', 4);
  const stream = 'M391 0Q359 48 406 123T352 217Q242 201 237 282T208 450';
  path(stream, 'none', '#749789', 18);
  path(stream, 'none', '#d4e0b9', 8);
  for (const [x, y] of [[147, 37], [312, 146], [390, 150], [508, 46], [596, 90], [709, 373], [451, 382], [248, 238]]) {
    const slope = 'M' + x + ' ' + y;
    path(slope + 'l23 -32 14 18 25 -37 36 51h-95', '#ddbc87', '#a88753', 1.7);
    path(slope + 'm37 -14 -10 14m20 -28 9 3 5 -8 6 9 11 -3m-62 8 8 4 6 -6', 'none', '#967149');
  }
  for (const [x, y] of [[49, 189], [99, 245], [211, 346], [311, 396], [491, 305], [557, 239],
    [629, 368], [720, 107], [592, 79], [545, 385], [179, 249], [138, 65], [320, 69]] as const) {
    for (const [dx, dy] of [[-12, -15], [11, -9], [0, 0]] as const) {
      path('M' + (x + dx) + ' ' + (y + dy) + 'v-7h-10l7 -12h-4l7 -15 7 15h-4l7 12h-10',
        '#a3a876', '#627454', 1.6);
    }
  }
  path('M74 31L84 65 117 75 84 85 74 119 64 85 31 75 64 65Z', '#fff1cd');
  path('M74 32V75L84 65ZM116 75H74L84 85ZM74 118V75L64 85ZM32 75H74L64 65Z', '#245452');
  path('M44 75a30 30 0 1 0 60 0a30 30 0 1 0 -60 0');
  return { svg, path };
}

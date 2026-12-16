// Copyright 2026 John Capobianco and Network Quest contributors.
// Code: Apache-2.0. Original station engravings: CC BY 4.0.
// The pocket survey uses small instrument signs. Only the public reader
// loads the camera plates, which may depict a different dispatch or visit.
const signs: Record<string, [string, string]> = {
  R12: ['Threshold', 'M3 21h26M6 21V4h20v17M4 4h24M11 21V8h10v13M11 11h10M16 8v13'],
  C01: ['Customs', 'M3 21h26M5 21V8L16 2l11 6v13M2 9h28M10 21V10m12 11V10M8 15h16M16 12v6'],
  C02: ['Foundry', 'M4 21h24M7 19V5h18v14M4 5V2h24v3ZM16 6v4m-5 0h10v4H11Zm-1 7h12v3H10Z'],
  C03: ['Exchange', 'M5 18h22l-4-5V9C23 0 9 0 9 9v4ZM13 20q3 5 6 0M16 1v2M5 5 2 8m25-3 3 3M13 9q0-3 3-3'],
  C04: ['Quay', 'M13 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0M16 8v13M10 10h12M3 13q13 17 26 0M3 18v-6l5 1m16 0 5-1v6'],
  C05: ['Dyers', 'M3 11h26l-3 10H6Zm1 4q3 2 6 0t6 0t6 0 6 0M16 1l-3 5a3 3 0 1 0 6 0Z'],
  C06: ['Tagbridge', 'M2 17h28M6 21V4m20 17V4M2 14 6 6l10 8L26 6l4 8M11 10v7m10 0v-7M4 4h4m16 0h4'],
  C07: ['Root Court', 'M10 21h12M16 21V3M4 6h24M7 6l-5 9h10ZM25 6l-5 9h10ZM3 16q4 5 8 0M21 16q4 5 8 0M14 3h4'],
  C08: ['Aviary', 'M3 4l10 4 4 5 5-9 7-3-6 11 6 1-10 4-7 5 2-6-7-3ZM9 10l5 3'],
  C09: ['Canopy', 'M14 15C3 20 1 8 8 8Q7 2 13 4q5-5 9 2 9 0 5 8-2 3-8 1M10 21q8-3 0-11m12 11q-8-3 0-11M8 21h16M16 8v7'],
  C10: ['Ferry', 'M2 13h28l-5 5H7Zm6 0V8h15v5M12 8V3h5v5M2 21q3-2 7 0t7 0t7 0 7 0M6 8h19'],
  C11: ['Hall', 'M2 8 16 2l14 6ZM6 9v10m7 0V9m6 0v10m7 0V9M4 19h24M2 22h28'],
  C12: ['Postern', 'M3 21h26M6 21V4h4v3h4V4h4v3h4V4h4v17M11 21v-6a5 5 0 0 1 10 0v6M3 4h5m16 0h5'],
};

export function stationSign(doc: Document, code: string) {
  const [name, path] = signs[code]!;
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 32 24');
  svg.setAttribute('aria-hidden', 'true');
  const ink = doc.createElementNS(svg.namespaceURI!, 'path');
  ink.setAttribute('d', path);
  svg.append(ink);
  const label = doc.createElement('span');
  label.textContent = name;
  return { svg, label };
}

// The centre of the full survey stays clear of every street. A winged boot
// distinguishes this sheet from the cable and port diagrams.
export function walkingSeal(doc: Document) {
  const seal = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  seal.setAttribute('class', 'walk-seal');
  seal.setAttribute('viewBox', '0 0 160 70');
  seal.setAttribute('aria-hidden', 'true');
  const path = doc.createElementNS(seal.namespaceURI!, 'path');
  path.setAttribute('d',
    'M48 35a32 32 0 1 0 64 0 32 32 0 1 0-64 0 M53 35a27 27 0 1 0 54 0 27 27 0 1 0-54 0 '
    + 'M51 20H4l13 10h31M47 36H18l12 9h19M50 51H34l12 7h10 '
    + 'M109 20h47l-13 10h-31m1 6h29l-12 9h-19m-1 6h16l-12 7h-10 '
    + 'M68 18h20l-3 17q10 2 12 8v6H66v-9l5-8ZM66 44h31M70 23h17M80 28h7M79 32h7M69 38h15');
  seal.append(path);
  return seal;
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original instrument engravings. Decorative only. The scene's buttons and
// the complete text rendering consume the same readings independently.
import { mountCanopyModel } from './canopy-model';
import cutaway from './canopy-cutaway.svg?url';
import { shortId, type CanopyReading, type Leaf } from '../state/canopy-reading';

const engravings = {
  Walk: '<path fill="#8f502e" d="M11 3h16l-1 15q4 5 10 5l2 6H23l-5-3v3H7V19l4-4Z"/><path d="M10 8h18M8 23h9l6 3h13" stroke="#f6bc64"/><path d="M14 6l-2 13m9-4h5m-5 4h5" stroke="#ffdf9d"/>',
  Look: '<path d="M23 20l13 10" stroke-width="9"/><path d="M23 20l13 10" stroke="#ed9d48" stroke-width="5"/><circle cx="16" cy="13" r="12" fill="#fbc56c"/><circle cx="16" cy="13" r="8" fill="#3d99a3"/><path stroke="#fff5c6" d="M12 15q-2-5 5-7"/>',
  Talk: '<path d="M14 12h24v14H28v5l-8-5h-6z" fill="#60bfae"/><path d="M3 3h26v16H15l-7 6v-6H3z" fill="#ffdfa2"/><path d="M8 9h16M8 13h11"/>',
  Use: '<path d="M12 25L5 14q-1-5 4-3l6 6V5q2-5 5 0v8-10q3-4 5 0v11-7q3-3 5 1v7-4q4-3 5 2l-5 13Z" fill="#dda355"/><path stroke="#ffe9a4" d="M9 13l8 8q2-5 9-4"/><path d="M11 24h20v6H11z" fill="#359c96"/>',
  Notebook: '<path d="M4 4h25l6 5v22H4Q0 21 4 4Z" fill="#c37c37"/><path d="M7 3h24v24H7q-4 0-4 3V7Z" fill="#227272"/><path d="M11 3v23M5 29h27M0 8h7M0 14h7M0 20h7" stroke="#f6bf61"/><path d="M18 22L29 7l10-5-3 9-11 11Z" fill="#fff0b3"/>',
};
export function commandIcon(doc: Document, name: keyof typeof engravings) {
  const icon = svg(doc, '0 0 40 34');
  // Only the fixed paths above. No model, dialogue, or user text enters SVG.
  icon.innerHTML = '<g stroke="#201c18" stroke-width="2" stroke-linejoin="round" fill="none">' + engravings[name] + '</g>';
  return icon;
}

function svg(doc: Document, box: string) {
  const element = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  element.setAttribute('aria-hidden', 'true');
  element.setAttribute('viewBox', box);
  return element;
}

// Coordinates on the face of the etched, 1200 × 540 instrument.
export const leafAnchors: Record<Leaf, [number, number]> = {
  A1: [495, 134], A2: [705, 134], B1: [245, 230], B2: [313, 349], C1: [955, 230], C2: [887, 349],
};
const wires: Record<string, string> = {
  AB: 'M495 134Q374 110 245 230', AC: 'M705 134Q826 110 955 230',
  BC: 'M313 349Q600 426 887 349',
  A1C2: 'M495 134C460 397 832 242 887 349', A2C1: 'M705 134Q826 110 955 230',
};
// On the narrow instrument the upper pairs sit almost vertically above
// one another. Route the glass around their outer edges in every detail mode.
const compactWires: Record<string, string> = {
  AB: 'M396 134C-38 83 -38 229 245 224', AC: 'M804 134C1238 83 1238 229 955 224',
  BC: 'M264 386Q600 324 936 386',
  A1C2: 'M396 134C357 326 758 228 936 386', A2C1: 'M804 134C1238 83 1238 229 955 224',
};

export function mountEtching(host: HTMLElement, failed: (source: 'engraving' | 'model' | 'painting') => void) {
  const doc = host.ownerDocument;
  const plate = doc.createElement('img');
  plate.alt = '';
  plate.className = 'canopy-engraving';
  const spans = svg(doc, '0 0 1200 540');
  spans.setAttribute('preserveAspectRatio', 'none');
  const wireGroup = (name: string, shapes: Record<string, string>) => {
    const group = doc.createElementNS('http://www.w3.org/2000/svg', 'g');
    group.classList.add('canopy-wires-' + name);
    spans.append(group);
    return { group, shapes };
  };
  const cables = [wireGroup('wide', wires), wireGroup('close', compactWires)];
  const actor = etchedTravellers(doc);
  actor.classList.add('canopy-walker');
  host.append(plate, spans, actor);
  const model = mountCanopyModel(host, failed);
  plate.onerror = () => {
    plate.hidden = true;
    // A missing paper cutaway must not retire a working 3D scene.
    failed('engraving');
  };
  plate.src = cutaway;
  return {
    retry() {
      model.retry();
      if (plate.hidden) {
        // A failed decode can be cached even on a successful HTTP response.
        plate.hidden = false;
        plate.src = cutaway + '?retry=' + crypto.randomUUID();
      }
    },
    draw(view: CanopyReading, walked: Leaf | null, pin: Leaf | null) {
      model.draw(view, walked, pin);
      for (const { group } of cables) group.replaceChildren();
      const seen = new Set<string>();
      for (const { spanId, up, transits } of view.leaves) {
        if (seen.has(spanId)) continue;
        seen.add(spanId);
        const cable = doc.createElementNS(spans.namespaceURI!, 'path');
        cable.setAttribute('fill', 'none');
        // Copper housing and glass share one uninterrupted path. Loss breaks
        // the glass. The inner running marks show ordinary transit separately.
        for (const [size, color, dash] of [
          ['19', '#0a1922', 'none'], ['15', '#b17b45', 'none'], ['11', '#243b40', 'none'],
          ['6', up ? '#ffc469' : '#849698', up ? 'none' : '10 12'], ['3', '#6b4428', transits ? '4 20' : 'none'],
        ]) {
          if (size === '3' && !transits) continue;
          cable.setAttribute('stroke-width', size!);
          cable.setAttribute('stroke', color!);
          cable.setAttribute('stroke-dasharray', dash!);
          for (const { group, shapes } of cables) {
            cable.setAttribute('d', shapes[spanId]!);
            group.append(cable.cloneNode());
          }
        }
      }
      const end = view.leaves.find(l => l.id === walked);
      const place = end && shortId(end.end.bridgeId);
      const pos = place === 'A' ? [600, 217] : place === 'B' ? [102, 375] : place === 'C' ? [1098, 375] : [729, 438];
      actor.dataset['place'] = place ?? 'entry';
      actor.style.setProperty('--place-x', pos[0]! / 12 + '%');
      actor.style.setProperty('--place-y', pos[1]! / 5.4 + '%');
    },
    dispose() { model.dispose(); plate.onerror = null; host.replaceChildren(); },
  };
}

/** The same apprentice and Photon accompany the city’s engraved street views. */
export function etchedTravellers(doc: Document) {
  const actor = svg(doc, '0 0 88 98');
  actor.innerHTML = `
    <g class="canopy-footing" stroke="#0a191b" stroke-width="3" stroke-linejoin="round">
      <path d="M-8 94h74l-7 12H-1Z" fill="#0d282b"/>
      <path d="M-1 86h60l7 8H-8Z" fill="#ac804e"/>
      <path d="M-4 96h66" stroke="#f1b464"/>
      <path d="M2 101h4m47 0h4" stroke="#d89952"/>
    </g>
    <ellipse cx="29" cy="92" rx="25" ry="5" fill="#141819" opacity=".7"/>
    <g stroke="#142129" stroke-width="2.5" stroke-linejoin="round">
      <path fill="#283540" d="M16 57h28l-2 32h-9L29 70l-4 19H15Z"/>
      <path fill="#995e31" d="M13 80h12v11H8l2-5h3Zm18 0h11l7 9v3H32Z"/>
      <path fill="#eca867" d="M14 19h31l-4 18H21Z"/>
      <path fill="#237471" d="M20 34q11 6 19 0l12 9-4 17-8-3-2 7H17l-1-7-8 4L6 43Z"/>
      <path fill="#482d25" d="M12 27L7 11l7 1-3-8 12 3L34 1l-2 4 13 3-4 2 6 9-10-4-3 4-9-6-8 8 1 6Z"/>
      <path d="M17 14l9-4 7 4" stroke="#8d5b43"/>
      <path fill="#d74c1d" d="M18 33Q8 40-16 29l6 9-10 6q14 4 37-2Z"/>
      <path fill="#fb6927" d="M12 32q11 8 30-1l-3 12-12 3L14 39Z"/>
      <path d="M29 43l11-6M14 36L-9 34" stroke="#ffb349"/>
      <g stroke="#f1b052" stroke-width="3" fill="#134851"><circle cx="25" cy="23" r="6"/><circle cx="40" cy="22" r="6"/></g>
      <path stroke="#eafbde" d="M23 21l3-1m13 0 2-1"/>
      <path stroke="#e9ad58" stroke-width="4" d="M18 22l25-2M18 38l20 21M11 49v9m33-9v9"/>
      <path fill="#302422" d="M16 56h26v6H16Z"/>
      <path fill="#fed27e" d="M25 55h8v8h-8Z"/>
      <rect x="34" y="53" width="21" height="17" rx="3" fill="#914821"/>
      <path stroke="#f5dc96" stroke-width="5" d="M31 53h25"/>
      <path stroke="#e99739" d="M40 51v8m9-8v8m-9 5h8"/>
      <path fill="#a5e6d9" d="M63 36Q47 14 58 15Q65 16 67 35Q69 12 83 21Q86 27 67 36"/>
      <path fill="#faba54" d="M64 33l9 6q4 8-4 8l-10-6Z"/>
      <circle cx="58" cy="36" r="7" fill="#cd7c36"/>
      <path stroke="#e8b975" d="M55 28l-4-5M60 28l3-7"/>
    </g><circle cx="73" cy="45" r="5" fill="#ffed7c"/><circle cx="56" cy="35" r="2" fill="#17282b"/>`;
  return actor;
}

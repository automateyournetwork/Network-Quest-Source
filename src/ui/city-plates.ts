// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { cityKey } from './city-passages';
import { mountPainting } from './city-paintings';
import { setPlateMarks } from './city-plate-marks';
import { benchParts } from './exchange-instruments';
import type { PlatePair } from './city-plate-readings';
import './city-plates.css';

/** Open one room's two leaves at the paused observation. Turning paper
 * deliberately has no instrument commands and no route to the save service. */
export function showPlates(host: HTMLElement, code: string, place: string, pair: PlatePair, art: boolean) {
  const doc = host.ownerDocument;
  function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = '', cls = '') {
    const el = doc.createElement(tag);
    if (cls) el.className = cls;
    el.textContent = text;
    parent.append(el);
    return el;
  }
  const strip = add(host, 'div', '', 'plate-index');
  strip.setAttribute('role','group');
  strip.setAttribute('aria-label', 'Instrument plates');
  const spread = add(host, 'div', '', 'register-spread instrument-plate');
  const tabs = pair.map((page, index) => {
    const tab = add(strip, 'button', page.title);
    tab.type = 'button';
    cityKey(tab, String(index + 1));
    tab.onclick = () => {
      if (!host.isConnected || !host.contains(tab)) return;
      tab.focus({ preventScroll: true });
      host.closest('dialog')!.scrollTop = 0;
      if (spread.dataset['plate'] === page.slug) return;
      tabs.forEach(b => b.setAttribute('aria-pressed', String(b === tab)));
      spread.replaceChildren();
      spread.dataset['plate'] = page.slug;
      const left = add(spread, 'section');
      add(left, 'h3', code + ' · ' + place);
      const figure = add(left, 'figure');
      if (art) {
        const well = add(figure, 'div', '', 'plate-painting');
        mountPainting(well, import.meta.env.BASE_URL + 'assets/spec002/images/illustrations/' + code + '/' + page.slug + '.webp', 'illustration');
        setPlateMarks(well, page);
      }
      const label = add(figure, 'figcaption');
      for (const mark of page.marks) add(label, 'span', mark);
      add(left, 'p', page.note, 'plate-legend');
      const right = add(spread, 'section');
      add(right, 'h3', page.title);
      add(right, 'p', page.prompt);
      const list = add(right, 'dl');
      for (const [name,value] of page.fields) {
        add(list, 'dt', name);
        add(list, 'dd', value);
      }
      if (page.reverse) {
        const back = add(right, 'details');
        add(back, 'summary', 'Turn the frame over');
        add(back, 'p', page.reverse);
      }
      const addresses = new Set(page.fields.flatMap(([,value]) =>
        value.match(/\b(?:[\da-f]{2}:){5}[\da-f]{2}\b/ig) ?? []));
      if (addresses.size) right.append(benchParts(doc).octets([...addresses]));
    };
    return tab;
  });
  tabs[0]!.click();
}

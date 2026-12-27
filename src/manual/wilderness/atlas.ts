// Copyright 2026 John Capobianco and Network Quest contributors.
// Reader code: Apache-2.0. Original writing and artwork: CC BY 4.0.
import { routeOverlays } from './overlays';
import atlas from '../../../content/spec007/map.json' with { type: 'json' };
import production from '../../../content/spec007/production.json' with { type: 'json' };
import { atlasInk } from '../../ui/wilderness/atlas-ink';
import { bookLink, node } from '../reference';
import { webGuide } from '../edition';
import { pages, link } from './cast';
import { atlasTitle, roomAddress } from './navigation';
import { accords, glossary, regions } from './reference';
import { chaptersAbout, place, roadsFrom } from './room-finder';
import './atlas.css';

const room = (id: string) => atlas.rooms.find(r => r.id === id)!;
const short = (id: string) => id.slice('spec007:'.length);
const gate = (from: string, to: string) => atlas.gates.find(g => g.to === to && g.from.includes(from));
const page = (id: string) => bookLink(roomAddress(id)!.hash, place(id));
function picture(code: string, full: boolean) {
  const image = node('img');
  image.width = full ? 1280 : 320;
  image.height = full ? 720 : 180;
  image.alt = '';
  image.loading = 'lazy';
  image.src = '../../guides/wilderness/' + code + (full ? '-plate' : '-thumbnail') + '.webp';
  return image;
}

// The book draws the whole country. Only the in-game Atlas reads the player's journal.
function country() {
  const { svg, path } = atlasInk(document);
  const chart = node('nav');
  chart.className = 'trail-map';
  chart.setAttribute('aria-label', 'Walking roads by room number');
  chart.append(svg);
  for (const { from, to } of atlas.edges) {
    const a = room(from), b = room(to);
    const d = 'M' + a.x + ' ' + a.y + 'L' + b.x + ' ' + b.y;
    path(d, 'none', '#fff3cf', 10);
    const locked = gate(from, to);
    const line = path(d, 'none', locked ? '#853920' : '#28544b', 5);
    if (locked) line.setAttribute('stroke-dasharray', '8 6');
  }
  for (const { id, x, y } of atlas.rooms) {
    const marker = bookLink(roomAddress(id)!.hash, short(id));
    marker.setAttribute('aria-label', place(id));
    marker.style.left = x / 810 * 100 + '%';
    marker.style.top = y / 450 * 100 + '%';
    chart.append(marker);
  }
  return chart;
}

export function createAtlas(initial: string, onRoomChange: (id: string) => void) {
  const select = node('select', ...atlas.rooms.map(({ id }) => {
    const option = node('option', place(id));
    option.value = id;
    return option;
  }));
  select.className = 'atlas-select';
  const label = node('label', 'Room index ', select);
  label.className = 'atlas-select-label';
  const detail = node('div');
  const chart = country();
  const regionsIndex = node('nav');
  regionsIndex.className = 'trail-regions';
  regionsIndex.setAttribute('aria-label', 'Plates by region');
  for (const region of regions) {
    const group = node('section', node('h4', region.id + ' · ' + region.name));
    for (const code of region.rooms) {
      const target = page('spec007:' + code);
      target.prepend(picture(code, false));
      group.append(target);
    }
    regionsIndex.append(group);
  }
  const element = node('section',
    node('p', 'These are roads for boots. Dashed lines cross gates. The book shows the whole country. In play, the Great Atlas draws only the places you have found.'),
    chart, routeOverlays(), label, detail, node('h3', 'The seven regions'), regionsIndex);
  element.className = 'manual-notes field-reference room-finder';
  element.setAttribute('aria-label', atlasTitle);

  function selectRoom(id: string) {
    const site = room(id);
    const { code, faq, heading: entry, hash } = roomAddress(id)!;
    const region = regions.find(r => r.id === site.region)!;
    select.value = id;
    for (const pin of element.querySelectorAll('.trail-map a, .trail-regions a')) {
      if (pin.getAttribute('href') === hash) pin.setAttribute('aria-current', 'location');
      else pin.removeAttribute('aria-current');
    }
    const heading = node('h3', site.name);
    heading.className = 'atlas-room-name';
    heading.tabIndex = -1;
    const model = production.rooms.find(r => r.id === id)!;
    const focal = model.props.find(p => p.id === model.focalPropId)!;
    const art = picture(code, true);
    art.alt = site.name + ' · ' + focal.name;
    const plate = node('figure', art, node('figcaption', node('strong', focal.name), ' · ', focal.form));
    plate.className = 'trail-plate';
    const residents = node('p', node('strong', 'On the road '));
    pages.filter(p => p.rooms.includes(code)).forEach((p, i) => {
      if (i) residents.append(' · ');
      residents.append(bookLink(link(p).href, p.name));
    });
    const exits = node('ul');
    for (const to of roadsFrom(id)) {
      const lock = gate(id, to);
      exits.append(node('li', page(to), lock ? ' · File ' + lock.requires.map(short).join(' and ') + ' to enter.' : ''));
    }
    if (id === atlas.door.to) exits.append(node('li', bookLink('../iron-city/#atlas/C12', 'C12 · Wilderness Postern, in Volume II'),
      ' · Requires a signed service ruling and a filed handover. IC-E3 seals the door.'));
    if (code === 'W24') exits.append(node('li', 'The Great Crossing · Future boundary. The ship stays in port.'));
    const roads = node('nav', node('h4', 'Roads from this room'), exits);
    roads.setAttribute('aria-label', 'Roads from ' + site.name);
    const chapters = chaptersAbout(id).map(({ id, title }) => bookLink('#' + id, title));
    if (glossary.some(({ room }) => room === code)) chapters.push(bookLink('#glossary/' + code, 'Words on the signposts · ' + code));
    const spoiler = bookLink('../../' + faq, 'Spoiler FAQ');
    spoiler.target = '_blank';
    spoiler.rel = 'noopener noreferrer';
    const free = ['W01', 'W02', 'W03'].includes(code);
    detail.replaceChildren(heading,
      node('p', code + ' · Region ' + region.id + ', ', bookLink('#map-key/region-' + region.id, region.name)),
      ...(webGuide ? [node('p', node('strong', free ? 'Free to play' : 'Scenic visit without Level 3'),
        ' · ', bookLink('#saving', 'Access and saving'))] : []),
      plate, residents, roads, node('p', bookLink('#map-key/gates', 'Gate requirements'), ' · ', bookLink('#atlas', 'Walking map')));
    if (['W09', 'W10', 'W11'].includes(code)) {
      detail.append(node('h4', 'The Cartographers’ Accord'),
        node('p', 'Both roads stay open. The signature changes the assignment.'),
        ...accords.map(([name, note]) => node('p', node('strong', name + ' · '), note)));
    }
    detail.append(node('h4', 'In this volume'), node('ul', ...chapters.map(a => node('li', a))),
      node('p', spoiler, ' opens in a new tab. Find ' + entry + '.'));
  }
  function focusRoom() {
    const heading = detail.querySelector('h3')!;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  selectRoom(initial);
  select.addEventListener('change', () => {
    selectRoom(select.value);
    onRoomChange(select.value);
  });
  return { element, selectRoom, focusRoom };
}

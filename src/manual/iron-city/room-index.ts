// Copyright 2026 John Capobianco and Network Quest contributors.
// Reader code: Apache-2.0. Original writing and cartography: CC BY 4.0.
import { boundary, charters, door, rooms } from '../../../content/spec002/world.json';
import { assignments, place, posternNotice, walkChart, walkKey, walkSurvey } from '../../ui/city-walk-map';
import { bookLink, node, referenceBody } from '../reference';
import { books, roomAddress } from '../room-address';
import { webGuide, wildernessGuide } from '../edition';
import { fieldTicket } from '../field-ticket';
import { plates } from './plate-index.json';
import posternSigns from './postern-signs.json';
import '../atlas.css';
import './walk-atlas.css';

const survey = walkSurvey(undefined, wildernessGuide);
const combinedPostern = (id: string) => wildernessGuide && id === boundary.roomId;
const artwork = (id: string, size: 'plate' | 'thumbnail') =>
  import.meta.env.BASE_URL + (combinedPostern(id) ? 'guides/combined/iron-city/' : 'guides/iron-city/') +
    roomAddress(id)!.code + '-' + size + '.webp';

function locationInWords(x: number, y: number) {
  const across = x < 426 ? 'left' : x < 854 ? 'centre' : 'right';
  const down = y < 240 ? 'upper' : y < 480 ? 'middle' : 'lower';
  return down + ' ' + across;
}

// A page turn replaces the atlas in single-page mode. Retain this reading
// preference for that tab only, independently of the room bookmark.
let showMarker = true;
function roomPlate(id: string, seal: SVGSVGElement) {
  const plate = plates.find(p => p.id === id)!;
  const marks = combinedPostern(id) ? { ...plate.stops, Signs: posternSigns } : plate.stops;
  const image = node('img');
  image.className = 'atlas-plate';
  image.width = 1280;
  image.height = 720;
  image.alt = plate.alt;
  const marker = node('span');
  marker.className = 'plate-lens';
  marker.setAttribute('aria-hidden', 'true');
  marker.hidden = !showMarker;
  // At doubled type the browser's broken-image label clips against the
  // 16:9 frame. Keep the full caption in flow and identify the absent view.
  const code = roomAddress(id)!.code;
  const missing = node('span', code + ' · Plate missing');
  missing.prepend(seal.cloneNode(true));
  missing.className = 'plate-fallback';
  missing.hidden = true;
  image.onerror = () => { missing.hidden = false; };
  image.onload = () => { missing.hidden = true; };
  image.src = artwork(id, 'plate');
  const stage = node('div', image, marker, missing);
  stage.className = 'atlas-stage';

  // One movable lens keeps adjacent fitted objects separate even on small screens.
  // Use photographed samples and measured sockets only. Street buttons without
  // a socket belong in the passage list, never at a guessed camera coordinate.
  const locate = node('select');
  locate.className = 'atlas-select';
  locate.setAttribute('aria-label', 'Locate on the room plate');
  const entries = node('dl');
  for (const [kind, stops] of Object.entries(marks)) {
    if (!stops.length) continue;
    const group = node('optgroup');
    group.label = kind;
    for (const stop of stops) group.append(node('option', stop.name));
    locate.append(group);
    entries.append(node('div', node('dt', kind), node('dd', stops.map(stop =>
      stop.name + ' · ' + locationInWords(stop.x, stop.y)).join('  /  '))));
  }
  const list = node('details', node('summary', 'Landmarks and cast in words'), entries);
  list.className = 'plate-register';
  const readout = node('p');
  readout.className = 'atlas-readout';
  readout.setAttribute('aria-live', 'polite');
  const stops = Object.values(marks).flat();
  function mark() {
    const { x, y, name } = stops[locate.selectedIndex]!;
    marker.style.left = x * 100 / 1280 + '%';
    marker.style.top = y * 100 / 720 + '%';
    readout.textContent = name + ' · ' + locationInWords(x, y) + '.';
  }
  locate.onchange = mark;
  mark();
  const toggle = node('input');
  toggle.type = 'checkbox';
  toggle.checked = showMarker;
  toggle.onchange = () => { showMarker = toggle.checked; marker.hidden = !showMarker; };
  const full = bookLink(image.src, 'Full-size illustration');
  full.target = '_blank';
  full.rel = 'noopener';
  const controls = node('div', node('label', toggle, ' Show marker'), full);
  controls.className = 'atlas-plate-controls';
  const label = node('label', 'Locate on the room plate', locate);
  label.className = 'atlas-select-label';
  const caption = node('figcaption', plate.alt);
  const picture = node('figure', stage, label, readout, controls, caption, list);
  picture.className = 'city-atlas-plate';
  return picture;
}

function streetList() {
  const list = node('ol');
  for (const edge of survey.streets) {
    const name = node('strong', edge.name);
    const passage = node('li', name, place(edge.from) + ' ↔ ' + place(edge.to));
    if (edge.needs) passage.append(' · ' + edge.needs.slice(-3) + ' from ' + edge.from.slice(-3));
    list.append(passage);
  }
  const heading = node('h3', 'Fourteen two-way streets');
  heading.tabIndex = -1;
  const streets = node('section', heading, list, node('p', 'Episode door · ' + place(door.from) + ' ↔ ' + place(door.to) + '.'),
    node('p', 'C12 · ' + boundary.name + ' · ' + posternNotice(survey)));
  streets.className = 'atlas-streets';
  return streets;
}

export function createRoomIndex(initial: string, onRoomChange: (id: string) => void) {
  const { chart, mark } = walkChart(document, survey, id => {
    selectRoom(id);
    onRoomChange(id);
    focusRoom();
  }, id => artwork(id, 'thumbnail'));
  const streets = streetList();
  const sheet = bookLink(import.meta.env.BASE_URL + books['iron-city'].sheet, 'Switchmaster’s foldout field sheet (PDF)');
  sheet.target = '_blank';
  sheet.rel = 'noopener';
  const foldout = fieldTicket('iron-city', node('p', sheet, ' opens in a new tab. Print the map and blank ticket on US Letter in landscape, double-sided. Flip on the short edge and fold at the marks.'));
  const select = node('select');
  select.className = 'atlas-select';
  select.setAttribute('aria-label', 'Room index');
  for (const room of rooms) {
    const option = node('option', place(room.id));
    option.value = room.id;
    select.append(option);
  }
  const label = node('label', 'Room index', select);
  label.className = 'atlas-select-label';
  const detail = node('div');
  detail.className = 'atlas-room';
  const key = node('div', walkKey(document, survey), assignments(document, survey));
  key.className = 'city-atlas-key';
  const element = node('section', chart, key, label, detail, streets);
  element.className = 'nq-manual-atlas city-walk-atlas';
  element.setAttribute('aria-label', 'Iron City atlas');

  function selectRoom(id: string) {
    const room = rooms.find(entry => entry.id === id)!;
    const address = roomAddress(id)!;
    select.value = id;
    mark(id);
    const heading = node('h3', room.name);
    heading.className = 'atlas-room-name';
    heading.tabIndex = -1;
    const picture = roomPlate(id, chart.querySelector<SVGSVGElement>('svg.walk-seal')!);
    const notes = referenceBody('iron-city',
      node('p', node('strong', address.code + ' · ' + room.instrument), ' · ', room.scene),
      node('p', room.tip),
    );
    if (webGuide) {
      // These labels describe the guest route. The reader never asks for a session.
      const free = ['C01', 'C02', 'C03'].includes(address.code);
      const status = node('p', node('strong', free ? 'Free to play' : 'Scenic visit'),
        free ? ' · The three opening rooms include their investigations. '
          : ' without Level 2. You can walk the streets, read the scene and listen. The notes describe the full story. ',
        bookLink('../#access', 'Access and saving'));
      status.id = 'atlas-room-access';
      heading.setAttribute('aria-describedby', status.id);
      notes.prepend(status);
    }
    const samples: Record<string, string> = {
      C01: 'The loan clip illustrates a borrowed installation on the copper route.',
      C09: 'This still shows a rehearsal. Read the six ends and check for a reply in your notebook.',
      C11: 'The illustrated hearing uses a Span Works docket. Your own dispatch decides which order the clerk will read.',
      C12: 'The picture shows a sample handover. It gives no proof of distant delivery.',
    };
    const sample = samples[address.code];
    if (sample) picture.querySelector('figcaption')!.append(' ', sample);
    const job = Object.values(charters).find(job => job.roomId === id);
    if (job) notes.append(node('p', job.name + ' · ' + job.job + '. ', job.jobNote, ' ',
      bookLink('#dispatch', 'Read before dispatching the crew')));
    if (id === boundary.roomId) notes.append(node('p', boundary.name + ' · ' + posternNotice(survey),
      wildernessGuide ? ' After signing for service at C11, choose Send to the gateway. Check the local receipt, then File the handover and choose Check Wilderness routes.' : ''));

    const passages = node('ul');
    for (const edge of survey.streets) {
      if (id !== edge.from && id !== edge.to) continue;
      const next = id === edge.from ? edge.to : edge.from;
      const condition = edge.from === id && edge.needs ? ' · Requires ' + edge.needs.slice(-3) : '';
      passages.append(node('li', bookLink(roomAddress(next)!.hash, place(next)), ' · ' + edge.name + condition));
    }
    if (id === door.to) passages.append(node('li',
      bookLink('../' + roomAddress(door.from)!.hash, 'R12 · The Iron Threshold'), ' · Volume I'));
    if (combinedPostern(id)) passages.append(node('li',
      bookLink('../../' + roomAddress('spec007:W01')!.url, 'W01 · The Outer Postern'), ' · Volume III'));
    const exits = node('nav', node('strong', 'Passages from this room'), passages);
    exits.className = 'atlas-exits';
    exits.setAttribute('aria-label', 'Passages from ' + room.name);
    const spoiler = bookLink('../../' + address.faq, 'Spoiler FAQ');
    spoiler.target = '_blank';
    spoiler.rel = 'noopener';
    notes.append(exits, node('p', bookLink('#network', 'Network map'), ' · ', bookLink('#map-key', 'Notebook and map key'), ' · ', spoiler,
      ' opens in a new tab. Find ' + address.heading + '.'), foldout);
    const overview = node('button', 'Walk map');
    overview.type = 'button';
    overview.onclick = () => {
      chart.querySelector<HTMLButtonElement>('[aria-pressed=true]')!.focus({ preventScroll: true });
      chart.scrollIntoView({ block: 'start', behavior: 'instant' });
    };
    const directions = node('button', 'Street list');
    directions.type = 'button';
    directions.onclick = () => {
      const label = streets.querySelector('h3')!;
      label.focus({ preventScroll: true });
      label.scrollIntoView({ block: 'start', behavior: 'instant' });
    };
    const top = node('div', heading, overview, directions);
    top.className = 'city-atlas-title';
    const spread = node('div', picture, notes);
    spread.className = 'city-atlas-spread';
    detail.replaceChildren(top, spread);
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

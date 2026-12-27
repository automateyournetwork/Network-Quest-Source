// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing and illustrations: CC-BY-4.0.
import { agrees } from '../../state/city-outcomes.ts';
import type { WildernessSnapshot } from '../../state/wilderness/campaign-types.ts';
import { inspectRoads, wildernessMap } from '../../state/wilderness/gates.ts';
import { admitWildernessCampaign } from '../../state/wilderness/postern.ts';
import type { createWildernessTransitions, TravelDestination, TravelSource } from '../../state/wilderness/transition.ts';
import { atlasInk } from './atlas-ink';
import './atlas.css';

type Journey = ReturnType<typeof createWildernessTransitions>;
type Pending = Extract<ReturnType<Journey['begin']>, { ok: true }>;
type Place = ReturnType<typeof inspectRoads>['rooms'][number];
interface AtlasHost {
  readonly posternNote?: string | null;
  readonly current: () => TravelSource;
  readonly travel: Journey;
  /** Stage off screen. Return the actual loaded anchor. Discard staging on abort. */
  readonly load: (to: TravelDestination, signal: AbortSignal, stage: Pending['stage']) => Promise<TravelDestination | 'failed'>;
  /** Install the staged scene and image together, synchronously. */
  readonly install: (snapshot: WildernessSnapshot, destination: TravelDestination) => void;
}

const short = (id: string) => id.slice('spec007:'.length);
const station = (id: string) => wildernessMap.room(id)!;
const label = (id: string) => short(id) + ' · ' + station(id).name;

// Each inscription describes the specific checked scenario referenced by
// a live proof. A W09 return can retain a proof held in an older journal.
const inscriptions: readonly [string, string, string, string][] = [
  ['O01', '⇄', 'Road drawn', 'Gary resolved the next hop on his outgoing link.'],
  ['O05', '✦', 'Settlement lit', 'R5 learned a more specific prefix through OSPF.'],
  ['O07', '⊘', 'Destination faded', 'RIP marked the lost village unreachable at 16 hops.'],
  ['O08', '✦', 'Settlement lit', 'RIP the Second restored both village routes.'],
  ['O09', '⇄', 'Road drawn', 'The OSPF neighbours reached Full.'],
  ['O15', '◈', 'VRF dimension', 'RED and BLUE used separate routing tables.'],
  ['O18', '◈', 'VRF dimension', 'The service labels led to RED and BLUE.'],
  ['O21', '☾', 'IPv6 sky', 'A host formed an address from the advertised prefix.'],
  ['O22', '⇄', 'Road drawn', 'The OSPFv3 neighbours reached Full.'],
];

function project(image: WildernessSnapshot | null) {
  const run = image?.episodes.spec007.activeRun;
  if (!run || image?.episodeId !== 'spec007') return null;
  const { roomId, rooms, hearing } = inspectRoads(run);
  const marks = inscriptions.flatMap(([objective, symbol, name, text]) =>
    Object.hasOwn(run.activeSegment.proofs, 'spec007:' + objective)
      ? [Object.freeze({ roomId: 'spec007:W' + objective.slice(1), symbol, name, text })] : []);
  const ordered = [...rooms].sort((a, b) => a.roomId.localeCompare(b.roomId));
  const accord = run.activeSegment.choices['spec007:EW-B1']?.option ?? null;
  return Object.freeze({ roomId, accord, rooms: Object.freeze(ordered), marks: Object.freeze(marks), hearing });
}
export function wildernessAtlasView(snapshot: WildernessSnapshot) {
  return project(admitWildernessCampaign(snapshot));
}
type View = NonNullable<ReturnType<typeof project>>;

// Ink on parchment. Only connect two discovered places. The text index
// also gives exits into unexplored territory and the reason for each closure.
function draw(doc: Document, view: View) {
  const { svg, path } = atlasInk(doc);
  for (const place of view.rooms) {
    const { x, y } = station(place.roomId);
    for (const exit of place.exits) {
      if (exit.roomId <= place.roomId || !view.rooms.some(p => p.roomId === exit.roomId)) continue;
      const { x: u, y: v } = station(exit.roomId);
      const d = 'M' + x + ' ' + y + 'L' + u + ' ' + v;
      path(d, 'none', '#fff3cf', 10);
      const road = path(d, 'none', exit.gate.open ? '#28544b' : '#853920', 5);
      if (!exit.gate.open) road.setAttribute('stroke-dasharray', '8 6');
    }
  }
  return svg;
}

export function createWildernessAtlas(doc: Document, host: AtlasHost) {
  function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', style = '') {
    const node = doc.createElement(tag);
    if (style) node.className = 'nq-atlas-' + style;
    node.textContent = text;
    return node;
  }
  function button(text: string, style: string) {
    const control = el('button', text, style);
    control.type = 'button';
    return control;
  }
  const element = el('section', '', 'book');
  element.setAttribute('aria-label', 'Great Atlas');
  const content = el('div');
  const status = el('p', '', 'notice');
  status.setAttribute('role', 'status');
  const cancel = button('Cancel travel', 'cancel');
  cancel.hidden = true;
  element.append(status, cancel, content);
  let waiting: { trip: Pending; abort: AbortController } | undefined;
  let disposed = false;
  const index = el('select');
  const leave = button('Fast travel', 'go');

  function settle(result: TravelDestination | 'failed' | 'cancelled') {
    if (!waiting) return;
    const { trip, abort } = waiting;
    waiting = undefined;
    cancel.hidden = true;
    const arrived = trip.finish(result);
    if (!arrived.ok) abort.abort();
    if (disposed) return;
    if (arrived.ok) host.install(arrived.snapshot, arrived.destination);
    if (!disposed) render(arrived.ok ? 'Arrived at ' + label(arrived.destination.roomId) + '.' : arrived.message, true);
  }
  cancel.onclick = () => settle('cancelled');

  async function depart(roomId: string) {
    if (disposed || waiting) return;
    const trip = host.travel.begin({ kind: 'atlas', roomId });
    if (!trip.ok) { render(trip.message, true); return; }
    const abort = new AbortController();
    const request = { trip, abort };
    waiting = request;
    content.inert = true;
    status.textContent = 'Loading ' + label(roomId) + '…';
    cancel.hidden = false;
    cancel.focus();
    let loaded: TravelDestination | 'failed';
    try { loaded = await host.load(trip.destination, abort.signal, trip.stage); }
    catch { loaded = 'failed'; }
    if (waiting === request) settle(loaded);
  }

  function render(message = '', focus = false) {
    if (disposed || waiting) return;
    content.inert = false;
    content.replaceChildren();
    status.textContent = message;
    cancel.hidden = true;
    const source = host.current();
    const before = source.snapshot && admitWildernessCampaign(source.snapshot);
    const view = project(before);
    if (!view) {
      status.textContent = message || 'Resume a verified Wilderness expedition to open the Atlas.';
      status.tabIndex = -1;
      if (focus) status.focus();
      return;
    }
    const { roomId: here, hearing } = view;
    const map = el('div', '', 'map');
    map.setAttribute('role', 'group');
    map.setAttribute('aria-label', 'Walking map. Use the arrow keys to browse map markers.');
    map.append(draw(doc, view));
    const chart = el('div', '', 'chart');
    const legend = el('p', 'Double ring · You are here. Dashes · Closed. Use arrow keys to browse.', 'legend');
    chart.append(map, legend);
    const header = el('header');
    header.append(el('h2', 'The Great Atlas'), el('p', 'Here · ' + label(view.roomId)), el('span', view.rooms.length + ' / 24 discovered'));
    const detail = el('div', '', 'detail');
    detail.setAttribute('aria-live', 'polite');
    const field = el('label', 'Discovered rooms');
    field.append(index);
    const note = el('div');
    const panel = el('div', '', 'page');
    const spread = el('div', '', 'spread');
    spread.append(chart, panel);
    panel.append(field, detail, leave, note);
    const log = el('section', '', 'log');
    log.setAttribute('aria-label', 'Network observations');
    log.append(el('h3', 'Network observations'));
    const marks = el('ul');
    for (const mark of view.marks) {
      const row = el('li');
      const symbol = el('span', mark.symbol);
      symbol.setAttribute('aria-hidden', 'true');
      row.append(symbol, el('strong', mark.name + ' · ' + short(mark.roomId)), ' ' + mark.text);
      marks.append(row);
    }
    log.append(view.marks.length ? marks : el('p', 'Your first verified observation will leave an ink mark here.'));
    if (view.accord) header.append(el('span', view.accord + ' Accord'));
    content.append(header, spread, el('p', 'Fast travel revisits a place. It earns no proof and tests no network path.', 'explain'), log);

    index.replaceChildren();
    const pins = new Map<string, HTMLButtonElement>();
    let group: HTMLOptGroupElement | undefined;
    for (const [i, item] of view.rooms.entries()) {
      const id = item.roomId;
      const { region, x, y } = station(id);
      const title = 'Region ' + region;
      if (group?.label !== title) {
        group = el('optgroup');
        group.label = title;
        index.append(group);
      }
      const state = id === view.roomId ? ' · Here' : item.gate.open ? '' : ' · Closed';
      const option = el('option', short(id));
      option.setAttribute('aria-label', label(id) + state);
      option.value = id;
      group.append(option);
      const pin = button(short(id), 'pin');
      pin.style.left = x / 8.1 + '%';
      pin.style.top = y / 4.5 + '%';
      pin.setAttribute('aria-label', label(id) + state);
      if (id === view.roomId) pin.setAttribute('aria-current', 'location');
      if (!item.gate.open) pin.dataset['closed'] = 'true';
      pin.onclick = () => choose(item);
      pin.onkeydown = event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const delta = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1
          : event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : 0;
        if (!delta) return;
        event.preventDefault();
        const rooms = view.rooms;
        const next = rooms[(i + delta + rooms.length) % rooms.length]!;
        choose(next);
        pins.get(next.roomId)!.focus();
      };
      pins.set(id, pin);
      map.append(pin);
    }

    function choose(place: Place) {
      const id = place.roomId;
      index.value = id;
      for (const [key, pin] of pins) {
        pin.setAttribute('aria-pressed', String(key === id));
        pin.tabIndex = key === id ? 0 : -1;
      }
      const name = el('h3', label(id));
      const region = el('p', 'Region ' + station(id).region + (id === here ? ' · You are here' : place.gate.open ? '' : ' · Closed'), 'region');
      detail.replaceChildren(region, name);
      leave.hidden = id === here || !place.gate.open;
      leave.textContent = 'Fast travel to ' + short(id);
      leave.onclick = leave.hidden ? null : () => {
        const now = host.current();
        if (source.snapshot !== now.snapshot || !agrees(now.snapshot, before)) {
          render('The adventure changed. Choose a destination again.', true);
          return;
        }
        void depart(id);
      };
      const exits = el('ul');
      for (const exit of place.exits) {
        const known = pins.has(exit.roomId);
        const text = (known ? label(exit.roomId) : short(exit.roomId) + ' · Unexplored')
          + (exit.gate.open ? ' · Open' : ' · Closed');
        const row = el('li', text);
        if (!exit.gate.open && exit.gate.message !== place.gate.message) row.append(el('p', exit.gate.message));
        exits.append(row);
      }
      if (id === wildernessMap.door.to) {
        exits.append(el('li', wildernessMap.door.from.split(':')[1] + ' · ' +
          (host.posternNote ?? 'Check the Iron City door at the Postern.')));
      }
      note.replaceChildren();
      if (!place.gate.open) note.append(el('p', place.gate.message, 'locked'));
      note.append(el('h4', 'Walking exits'), exits);
      if (id === here && hearing?.missing.length) {
        note.append(el('h4', 'Fieldwork missing from the hearing'), el('p', hearing.missing.map(short).join(', ')));
      }
    }
    index.onchange = () => {
      const place = view.rooms.find(room => room.roomId === index.value);
      if (place) choose(place);
    };
    choose(view.rooms.find(place => place.roomId === view.roomId)!);
    if (focus) index.focus();
  }

  render();
  return {
    element, refresh: () => render(),
    dispose() {
      disposed = true;
      settle('cancelled');
      element.remove();
    },
  };
}

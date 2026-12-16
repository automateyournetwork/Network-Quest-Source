// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { OrthographicCamera, Vector3 } from 'three';
import world from '../../content/spec001/world.json' with { type: 'json' };
import { isFreeRoom } from '../domain/episode-access';
import { manualEdition, webGuide } from './edition';
import { fieldTicket } from './field-ticket';
import './atlas.css';

type Subheading = 'h2' | 'h3';
type Pair = readonly [number, number];
type Triple = readonly [number, number, number];
interface RoomSheet {
  id: string;
  hotspots: { id: string; label: string; verbs: string[] }[];
  exits: { toRoomId: string; label: string }[];
}
interface Composition {
  roomId: string;
  camera: { position: Triple; target: Triple; plateSpan: Pair; near: number; far: number };
  stageSize?: Pair;
  anchors: ({ objectId: string; position: Triple } | { objectId: string; point: Pair })[];
}
interface RouteCondition {
  kind: string;
  conditions?: RouteCondition[];
  objectiveId?: string;
}
interface Stop { id: string; label: string; note: string; destination?: string }

const roomFiles = import.meta.glob<RoomSheet>('../../content/spec001/rooms/R??.json', { eager: true, import: 'default' });
const stageFiles = import.meta.glob<Composition>('../../content/spec001/presentation/R??.json', { eager: true, import: 'default' });
const rooms = new Map(Object.values(roomFiles).map(room => [room.id, room]));
const stages = new Map(Object.values(stageFiles).map(stage => [stage.roomId, stage]));
const roomNames = new Map(world.rooms.map(room => [room.id, room.name]));
const objectiveNames = new Map(world.objectives.map(objective => [objective.id, objective.name]));
const edition = manualEdition();

// Positions describe the printed diagram only. Corridors come from world.walkEdges.
const printLayout: Record<string, { at: Pair; name: string; description: string; note: string }> = {
  R01: { at: [12, 13], name: 'Arrival Lift', description: 'The apprentice and Photon stand by a compass on the planked lift deck. The power lamp is lit. The separate link indicator is dark.', note: 'Two little lamps tell two different stories. Start by looking at the labels beside the lift.' },
  R02: { at: [12, 46], name: 'Workshop', description: 'The Titan’s workbench and its equipment stand on the workshop floor beneath hanging fixtures.', note: 'Five paths lead deeper into the Underworld from the Titan’s bench. Open the investigation here. When the save invitation appears, you can continue as a guest.' },
  R03: { at: [38, 13], name: 'Warrens', description: 'Copper test equipment, cable sections and the resident cast share the stone floor of the Warrens.', note: 'Follow the copper from the cracked section to the comparison tools. Echo Cavern holds the second half of this investigation.' },
  R04: { at: [63, 13], name: 'Echo Cavern', description: 'The Tortoise, Echo Bat and repeater apparatus occupy the furnished ledge in Echo Cavern.', note: 'The cavern keeps the before record as well as the comparison station. Carry the evidence you gathered in the Warrens.' },
  R05: { at: [38, 36], name: 'Gardens', description: 'The apprentice and garden residents gather around optical inspection and patching equipment.', note: 'Photon keeps the inspection dock and patch shelf under luminous branches. The passage beyond the garden leads to the Prism Vault.' },
  R06: { at: [63, 36], name: 'Prism Vault', description: 'The optical instruments and their keepers stand on the platforms of the Prism Vault.', note: 'Bring the garden’s optical profile to the meter cradle. The gauge and link-budget abacus help you read the result.' },
  R07: { at: [38, 59], name: 'Skywell', description: 'A dragon, a winged surveyor, a telescope and mounted instruments share the ledge above the clouds.', note: 'See the path from the antenna cradle. The survey continues one room farther, in the Storm Observatory.' },
  R08: { at: [63, 59], name: 'Observatory', description: 'The observatory’s weather instruments and residents stand at their stations below the storm.', note: 'The telescope looks outward. The channel survey desk and noise meter tell you what the receiver can hear here.' },
  R09: { at: [12, 84], name: 'Market', description: 'The Shell Market’s residents and equipment exhibits fill a row of trading stations.', note: 'Take the Workshop passage to the loan counter and equipment exhibits. Your route back leads through the Workshop again.' },
  R10: { at: [51, 84], name: 'Clockworks', description: 'The apprentice and the Clockworks residents stand among the timing and sampling machines.', note: 'Between the Workshop and the Rift, the timing wheel keeps watch over the sampling gate and the common-capability console.' },
  R11: { at: [87, 46], name: 'Backhoe Rift', description: 'The Backhoe of Doom towers over the apprentice and the repair equipment at the trench.', note: 'Four approaches meet at the trench. Survey the work zone and review your intervention at the lectern before committing.' },
  R12: { at: [87, 84], name: 'Threshold', description: 'The apprentice and companions stand beside the beacon and validation equipment at the Iron Threshold.', note: 'The terminal faces the Iron City. After a working repair, walk through the gate to Threshold Customs. The title screen can also start Level 2 at Threshold Customs.' },
};

const shortId = (id: string) => id.split(':').at(-1)!;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text) result.textContent = text;
  return result;
}

// The atlas describes the free route. It never reads a player's account or adventure.
function roomAccess(id: string) {
  if (edition === 'standard') return '';
  return isFreeRoom(id) ? 'Free to play' : 'Scenic visit';
}

function accessKey() {
  const key = element('p', 'atlas-access-key');
  if (edition === 'standard') {
    key.append('All twelve rooms are playable as you advance through the story. ');
  } else {
    key.append(element('strong', '', 'Three free rooms'), ' (R01–R03) · ', element('strong', '', 'Nine scenic visits'), ' (R04–R12). ');
    key.append('You can see the characters and equipment in every room. Walk is the only adventure command on a visit. ');
    key.append(webGuide
      ? 'Level 1 alone costs US$4.99, or US$3.79 if you already own Level 2. See Access and saving for the bundle and checkout details. '
      : 'In the Steam base game, walk, read and listen in the nine scenic rooms. Their investigations belong to the full story. ');
  }
  const link = element('a', '', 'Access and saving');
  link.href = '#access';
  key.append('The atlas is free to read. ', link);
  return key;
}

function routeCondition(condition: RouteCondition): string {
  if (condition.kind === 'objective-complete') return `“${objectiveNames.get(condition.objectiveId!)}”`;
  const choices = (condition.conditions ?? []).map(routeCondition);
  return condition.kind === 'any' ? `one of these (${choices.join(' / ')})` : choices.join(' and ');
}

function storyRequirement(condition: RouteCondition) {
  return condition.kind === 'always' ? 'Open story passage.' : `Story requires ${routeCondition(condition)}.`;
}

function exitNote(from: string, to: string) {
  const edge = world.walkEdges.find(edge => (edge.from === from && edge.to === to) || (edge.from === to && edge.to === from))!;
  const story = edge.from === from ? storyRequirement(edge.forwardPrerequisite) : 'Return passage during story exploration.';
  const access = roomAccess(to);
  return access ? `${access}. ${story}` : story;
}

function routeList() {
  const list = element('details', 'atlas-routes');
  const summary = element('summary', '', `Read all ${world.walkEdges.length} passages`);
  list.append(summary, element('p', '', 'Each route runs both ways. Story objectives apply in the direction shown. You can walk back during exploration.'));
  const routes = new Map<string, HTMLUListElement>();
  function stop(id: string) {
    const code = shortId(id);
    const label = code + ' ' + printLayout[code]!.name;
    const access = roomAccess(id);
    return access ? `${label} (${access})` : label;
  }
  for (const edge of world.walkEdges) {
    const requirement = storyRequirement(edge.forwardPrerequisite);
    let group = routes.get(requirement);
    if (!group) {
      group = element('ul');
      routes.set(requirement, group);
      list.append(element('strong', '', requirement), group);
    }
    group.append(element('li', '', `${stop(edge.from)} to ${stop(edge.to)}`));
  }
  return list;
}

function stopPosition(stage: Composition, camera: OrthographicCamera, id: string): Pair {
  const anchor = stage.anchors.find(a => a.objectId === id)!;
  if ('point' in anchor && stage.stageSize) {
    return [100 * anchor.point[0] / stage.stageSize[0], 100 * anchor.point[1] / stage.stageSize[1]];
  }
  if (!('position' in anchor)) throw new Error(`Missing stage dimensions for ${id}`);
  const point = new Vector3(...anchor.position).project(camera);
  return [(point.x + 1) * 50, (1 - point.y) * 50];
}

function positionInWords([x, y]: Pair) {
  const row = y < 33 ? 'upper' : y > 66 ? 'lower' : 'middle';
  const column = x < 33 ? 'left' : x > 66 ? 'right' : 'center';
  return `${row} ${column}`;
}

function corridorDrawing() {
  const canvas = element('canvas', 'atlas-corridors');
  canvas.width = 1200;
  canvas.height = 680;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#6f7360';
  for (const edge of world.walkEdges) {
    const [x, y] = printLayout[shortId(edge.from)]!.at;
    const [tx, ty] = printLayout[shortId(edge.to)]!.at;
    ctx.beginPath();
    ctx.setLineDash(edge.forwardPrerequisite.kind === 'always' ? [] : [10, 7]);
    ctx.moveTo(x * 12, y * 6.8);
    ctx.lineTo(tx * 12, ty * 6.8);
    ctx.stroke();
  }
  return canvas;
}

function labelledSelect(caption: string, select: HTMLSelectElement) {
  const label = element('label', 'atlas-select-label');
  select.setAttribute('aria-label', caption);
  label.append(element('span', '', caption), select);
  return label;
}

function roomPlateUrl(code: string, thumbnail = false) {
  return import.meta.env.BASE_URL + 'guides/rooms/' + code + (thumbnail ? '-thumb.webp' : '.webp');
}

function drawRoom(id: string, goToRoom: (id: string) => void, showMarkers: boolean, subheading: Subheading) {
  const room = rooms.get(id)!;
  const stage = stages.get(id)!;
  const layout = printLayout[shortId(id)]!;
  const stops: Stop[] = [
    ...room.hotspots.map(h => ({ id: h.id, label: h.label, note: h.verbs.map(v => v[0]!.toUpperCase() + v.slice(1)).join(' · ') })),
    ...room.exits.map(e => ({ id: `exit:${id}:${e.toRoomId}`, label: `Door to ${roomNames.get(e.toRoomId)}`, note: exitNote(id, e.toRoomId), destination: e.toRoomId })),
  ];
  const sheet = element('div', 'atlas-room');
  const title = element(subheading, 'atlas-room-name', roomNames.get(id));
  title.tabIndex = -1;
  sheet.append(title);
  const access = roomAccess(id);
  if (access) {
    const status = element('p', 'atlas-room-access');
    status.id = 'atlas-room-access';
    title.setAttribute('aria-describedby', status.id);
    status.append(element('strong', '', access));
    if (!isFreeRoom(id)) {
      status.append(webGuide ? ' without Level 1. ' : ' in the Steam base game. ',
        'Walk, read and listen here. The notes and actions below describe the full story.');
    }
    sheet.append(status);
  }
  sheet.append(element('p', 'atlas-room-intro', layout.note));
  if (id === 'spec001:R12') {
    const crossing = element('a', 'atlas-link', 'Volume II · C01 · Threshold Customs');
    crossing.href = 'iron-city/#atlas/C01';
    sheet.append(crossing);
  }
  const scene = element('div', 'atlas-stage');
  scene.setAttribute('role', 'group');
  scene.setAttribute('aria-label', `Landmarks and doors in ${roomNames.get(id)}`);
  const plate = element('img', 'atlas-plate');
  plate.src = roomPlateUrl(shortId(id));
  plate.alt = layout.description;
  plate.width = 1280;
  plate.height = 720;
  scene.append(plate);
  const { position, target, near, far, plateSpan: [w, h] } = stage.camera;
  const camera = new OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, near, far);
  camera.position.set(...position);
  camera.lookAt(...target);
  camera.updateMatrixWorld();
  const points = stops.map(stop => stopPosition(stage, camera, stop.id));
  const choose = element('select', 'atlas-select');
  const pins = stops.map((stop, i) => {
    const pin = element('button', stop.destination ? 'atlas-pin atlas-door' : 'atlas-pin');
    pin.type = 'button';
    // The adjacent select provides a single keyboard stop for all plotted locations.
    pin.tabIndex = -1;
    pin.hidden = !showMarkers;
    pin.title = stop.label;
    pin.setAttribute('aria-label', stop.label);
    const point = points[i]!;
    pin.style.left = point[0] + '%';
    pin.style.top = point[1] + '%';
    pin.addEventListener('click', () => { choose.selectedIndex = i; mark(i); });
    scene.append(pin);
    return pin;
  });

  const objects = element('optgroup');
  objects.label = 'Landmarks';
  const doors = element('optgroup');
  doors.label = 'Doors';
  stops.forEach((stop, i) => {
    const option = element('option', '', stop.label);
    option.value = String(i);
    (stop.destination ? doors : objects).append(option);
  });
  choose.append(objects, doors);
  const readout = element('p', 'atlas-readout');
  readout.setAttribute('aria-live', 'polite');
  const openRoom = element('button', 'atlas-open-destination', 'View adjoining room');
  openRoom.type = 'button';
  function mark(index: number) {
    const stop = stops[index]!;
    pins.forEach((pin, i) => {
      pin.classList.toggle('atlas-selected', i === index);
      pin.setAttribute('aria-pressed', String(i === index));
    });
    readout.textContent = `${stop.label} · ${positionInWords(points[index]!)}. ${stop.note}`;
    openRoom.hidden = !stop.destination;
  }
  choose.addEventListener('change', () => mark(choose.selectedIndex));
  openRoom.addEventListener('click', () => {
    const next = stops[choose.selectedIndex]?.destination;
    if (next) goToRoom(next);
  });
  const exitDetails = element('details', 'atlas-exits');
  exitDetails.append(element('summary', '', `Passages from this room (${room.exits.length})`));
  const exitList = element('ul');
  for (const exit of room.exits) {
    const li = element('li');
    const button = element('button', 'atlas-link', roomNames.get(exit.toRoomId));
    button.type = 'button';
    button.addEventListener('click', () => goToRoom(exit.toRoomId));
    li.append(button, document.createTextNode(' — ' + exitNote(id, exit.toRoomId)));
    exitList.append(li);
  }
  exitDetails.append(exitList);
  const controls = element('div', 'atlas-plate-controls');
  const toggle = element('input');
  toggle.type = 'checkbox';
  toggle.checked = showMarkers;
  toggle.addEventListener('change', () => { for (const pin of pins) pin.hidden = !toggle.checked; });
  const toggleLabel = element('label');
  toggleLabel.append(toggle, ' Show markers');
  const key = element('span', 'atlas-key atlas-plate-key');
  key.append(element('span', 'atlas-landmark-key', 'Landmark'), element('span', 'atlas-door-key', 'Door'));
  const illustration = element('a', 'atlas-full-plate', 'Full-size illustration');
  illustration.href = plate.src;
  illustration.target = '_blank';
  illustration.rel = 'noopener';
  controls.append(toggleLabel, key, illustration);
  const description = element('p', 'atlas-plate-description', layout.description);
  plate.addEventListener('error', () => {
    scene.hidden = true;
    controls.hidden = true;
    scene.after(description);
  });
  plate.addEventListener('load', () => {
    scene.hidden = false;
    controls.hidden = false;
    description.remove();
  });
  sheet.append(scene, controls, labelledSelect('Locate on the room plate', choose), readout, openRoom, exitDetails);
  mark(0);
  return sheet;
}

export function createAtlas(initialRoom: string, onRoomChange: (id: string) => void, subheading: Subheading = 'h3') {
  const section = element('section', 'nq-manual-atlas');
  section.setAttribute('aria-label', 'Underworld atlas');
  const chart = element('div', 'atlas-chart');
  chart.setAttribute('role', 'group');
  chart.setAttribute('aria-label', 'Select a room on the route map');
  chart.append(corridorDrawing());
  const roomSelect = element('select', 'atlas-select');
  const buttons = new Map<string, HTMLButtonElement>();
  const detail = element('div', 'atlas-detail');
  const selectRoom = (id: string) => {
    roomSelect.value = id;
    for (const [target, btn] of buttons) btn.setAttribute('aria-pressed', String(target === id));
    const showMarkers = detail.querySelector<HTMLInputElement>('.atlas-plate-controls input')?.checked ?? true;
    detail.replaceChildren(drawRoom(id, next => { visit(next); roomSelect.focus(); }, showMarkers, subheading));
  };
  function visit(id: string) {
    selectRoom(id);
    onRoomChange(id);
  }
  for (const room of world.rooms) {
    const { at, name } = printLayout[room.shortId]!;
    const button = element('button', 'atlas-place');
    button.type = 'button';
    button.style.left = at[0] + '%';
    button.style.top = at[1] + '%';
    const access = roomAccess(room.id);
    const suffix = access ? ' · ' + access : '';
    const badge = access ? (isFreeRoom(room.id) ? 'Free' : 'Scenic') : '';
    button.setAttribute('aria-label', [room.shortId.slice(1), badge, name].filter(Boolean).join(' '));
    button.title = `View ${room.name}`;
    const image = element('img', 'atlas-preview');
    image.src = roomPlateUrl(room.shortId, true);
    image.alt = '';
    image.width = 208;
    image.height = 117;
    button.append(image, element('span', 'atlas-node', room.shortId.slice(1)), ' ');
    if (badge) button.append(element('span', isFreeRoom(room.id) ? 'atlas-badge atlas-free' : 'atlas-badge', badge), ' ');
    button.append(element('span', 'atlas-place-name', name));
    button.addEventListener('click', () => {
      visit(room.id);
      const heading = detail.querySelector(subheading)!;
      heading.focus({ preventScroll: true });
      roomSelect.scrollIntoView({ block: 'start' });
    });
    chart.append(button);
    buttons.set(room.id, button);
    const option = element('option', '', `${room.shortId.slice(1)} · ${room.name}${suffix}`);
    option.value = room.id;
    roomSelect.append(option);
  }
  roomSelect.addEventListener('change', () => visit(roomSelect.value));
  const key = element('p', 'atlas-key');
  key.append(element('span', 'atlas-open-line', 'Open story passage'), element('span', 'atlas-gated-line', 'Story objective required going forward'));
  const insert = element('p');
  const foldout = element('a', '', 'Titan’s foldout field sheet (PDF)');
  foldout.href = import.meta.env.BASE_URL + 'guides/titans-field-sheet.pdf';
  foldout.target = '_blank';
  foldout.rel = 'noopener';
  insert.append(foldout, ' opens in a new tab. Print the route map and repair ticket on US Letter in landscape, double-sided, flipping on the short edge.');
  section.append(accessKey(), chart, key, routeList(), fieldTicket('underworld', insert), labelledSelect('Room index', roomSelect), detail);
  selectRoom(initialRoom);
  return { element: section, selectRoom, focusRoom() {
    const heading = detail.querySelector(subheading)!;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: 'start', behavior: 'instant' });
  } };
}

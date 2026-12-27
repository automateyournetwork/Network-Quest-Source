// Copyright 2026 John Capobianco and Network Quest contributors.
// Code: Apache-2.0. Original writing and cartography: CC BY 4.0.
import { boundary, charters, door, rooms, walkEdges } from '../../content/spec002/world.json';
import type { CityRun } from '../state/types';
import { stationSign, walkingSeal } from './city-map-ink';
import './city-walk-map.css';

const code = (id: string) => id.slice(-3);
const name = (id: string) => id === door.from ? door.name : rooms.find(room => room.id === id)!.name;
export const place = (id: string) => code(id) + ' · ' + name(id);

// The reader gets the whole survey. Only the active notebook can supply
// discoveries. Neither the retired journals nor objective stamps imply a visit.
export function walkSurvey(run?: CityRun, wildernessConnected = !run) {
  const known = new Set(run ? run.journal.mapRoomIds : rooms.map(room => room.id));
  const stops = rooms.filter(room => known.has(room.id));
  const streets = walkEdges.filter(edge => known.has(edge.from) && known.has(edge.to))
    .map(edge => ({ ...edge, needs: edge.requires && !run?.completedObjectiveIds.includes(edge.requires) ? edge.requires : null }));
  const signed = run?.choices['IC-B1']?.option;
  const jobs = Object.entries(charters).flatMap(([key, job]) => {
    if (run && !signed) return [];
    const chosen = key === signed;
    const status = !run ? 'Charter' : !chosen ? 'Closed job' : run.completedQuestIds.includes(job.questId)
      ? 'Chosen job · recorded' : run.choices['IC-B2'] ? 'Chosen job · hearing closed' : 'Chosen job';
    return [{ ...job, key, status, known: known.has(job.roomId) }];
  });
  const postern = known.has(boundary.roomId);
  const crossing = !wildernessConnected ? 'future'
    : postern && run?.choices['IC-B2']?.option === 'IC-E3' ? 'sealed' : 'conditional';
  return {
    stops, streets, jobs, here: run && known.has(run.roomId) ? run.roomId : undefined,
    threshold: known.has(door.to), postern, crossing,
  };
}
type Survey = ReturnType<typeof walkSurvey>;

// The standalone city keeps its old boundary. The combined map explains
// the condition without treating discovery as permission to cross.
export function posternNotice(survey: Survey) {
  if (survey.crossing === 'future') return boundary.notice + '.';
  return survey.crossing === 'sealed'
    ? 'IC-E3 seals the road to W01 in both directions. Replay Iron City for a different ruling.'
    : 'The road to W01 needs a signed service ruling and a filed handover. IC-E3 seals it in both directions.';
}

// Grid positions are geography only. Connection and gate data always come
// from the same world as the player's walking controls.
const grid: Record<string, readonly [number, number]> = {
  C01: [0, 0], C02: [1, 0], C03: [2, 0], C04: [3, 0],
  R12: [0, 1], C05: [2, 1], C06: [3, 1],
  C12: [0, 2], C10: [1, 2], C07: [2, 2], C08: [3, 2.5],
  C11: [0, 3], C09: [2, 3],
};

export function walkChart(doc: Document, survey: Survey, choose: (id: string) => void, thumbnail?: (id: string) => string) {
  const chart = doc.createElement('div');
  chart.className = 'city-walk-chart ' + (thumbnail ? 'walk-plates' : 'walk-ink');
  chart.setAttribute('role', 'group');
  chart.setAttribute('aria-label', thumbnail ? 'Select a room on the route map' : 'Select a visited room');
  const drawing = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  drawing.setAttribute('viewBox', '0 0 100 100');
  drawing.setAttribute('preserveAspectRatio', 'none');
  drawing.setAttribute('aria-hidden', 'true');
  chart.append(drawing);
  const ids = survey.stops.map(room => room.id);
  if (survey.threshold) ids.push(door.from);
  const points = ids.map(id => grid[code(id)]!);
  const columns = Math.max(...points.map(([x]) => x)) + 1;
  const rows = Math.max(...points.map(([,y]) => y)) + 1;
  chart.style.setProperty('--rows', String(rows));
  if (columns === 4 && rows === 4) chart.append(walkingSeal(doc));
  const position = (id: string) => {
    const [col, row] = grid[code(id)]!;
    return { x: (col + .5) * 100 / columns, y: (row + .5) * 100 / rows };
  };
  function line(from: string, to: string, kind: string) {
    const a = position(from), b = position(to);
    const stroke = doc.createElementNS(drawing.namespaceURI!, 'line');
    for (const [key, value] of Object.entries({ x1: a.x, y1: a.y, x2: b.x, y2: b.y })) stroke.setAttribute(key, String(value));
    stroke.setAttribute('class', kind);
    stroke.setAttribute('data-from', from);
    stroke.setAttribute('data-to', to);
    drawing.append(stroke);
  }
  for (const edge of survey.streets) line(edge.from, edge.to, edge.needs ? 'stamp' : 'street');
  if (survey.threshold) line(door.from, door.to, 'threshold');
  const buttons = new Map<string, HTMLButtonElement>();
  for (const id of ids) {
    const crossing = id === door.from;
    const stop = doc.createElement(crossing ? 'span' : 'button');
    stop.className = 'walk-stop';
    const { x, y } = position(id);
    stop.style.left = x + '%';
    stop.style.top = y + '%';
    const { label, svg } = stationSign(doc, code(id));
    if (stop instanceof HTMLButtonElement) {
      stop.type = 'button';
      stop.dataset['room'] = id;
      stop.setAttribute('aria-label', code(id) + ' ' + label.textContent);
      stop.title = place(id);
      if (survey.here === id) stop.setAttribute('aria-current', 'location');
      stop.onclick = () => choose(id);
      buttons.set(id, stop);
      if (thumbnail) {
        const image = doc.createElement('img');
        image.alt = '';
        image.width = 320;
        image.height = 180;
        image.src = thumbnail(id);
        stop.append(image);
      }
    }
    const tag = doc.createElement('b');
    tag.textContent = code(id);
    if (!thumbnail || crossing) stop.append(svg);
    const job = survey.jobs.find(job => job.roomId === id);
    if (job) stop.dataset['job'] = job.key;
    if (id === boundary.roomId) {
      if (survey.crossing !== 'conditional') stop.classList.add('future-stop');
      stop.title = place(id) + ' · ' + posternNotice(survey);
    }
    stop.setAttribute('aria-description', id === boundary.roomId ? stop.title :
      name(id) + (job ? ' · ' + job.status + ' · ' + job.name : ''));
    stop.append(tag, ' ', label);
    chart.append(stop);
  }
  return { chart, mark(id: string) {
    for (const [key, button] of buttons) button.setAttribute('aria-pressed', String(key === id));
  } };
}

export function walkKey(doc: Document, survey: Survey) {
  const key = doc.createElement('div');
  key.className = 'city-walk-key';
  const line = (label: string, text: string, kind = '') => {
    const row = doc.createElement('p'), title = doc.createElement('strong');
    title.textContent = label;
    row.className = kind;
    row.append(title, ' ', text);
    key.append(row);
  };
  if (survey.here) line('Double ring', 'You are here. Underline marks the selected place.', 'here');
  if (survey.streets.some(edge => !edge.needs)) line('Solid line', 'Walk either way.', 'street');
  if (survey.streets.some(edge => edge.needs)) line('Dashes', 'Stamp needed going out. You can always walk back.', 'stamp');
  if (survey.threshold) line('R12', 'Iron Threshold ↔ C01 · Two-way door.', 'threshold');
  if (survey.postern) line('C12 · ' + boundary.name, posternNotice(survey), survey.crossing === 'conditional' ? 'threshold' : 'future');
  return key;
}

export function assignments(doc: Document, survey: Survey) {
  const ledger = doc.createElement('div');
  ledger.className = 'city-assignments';
  const heading = doc.createElement(survey.here ? 'h4' : 'h3');
  heading.textContent = survey.here ? 'Crew · This run' : 'One crew · Two charters';
  ledger.append(heading);
  const note = doc.createElement('p');
  if (!survey.jobs.length) {
    note.textContent = 'No signed dispatch.';
    ledger.append(note);
    return ledger;
  }
  for (const job of survey.jobs) {
    const row = doc.createElement('p'), title = doc.createElement('strong');
    title.textContent = (survey.here ? job.status + ' · ' : '') + job.name;
    if (job.known) title.dataset['job'] = job.key;
    row.append(title, ' · ' + job.job + (job.known ? ' at ' + place(job.roomId) : '') + '.');
    ledger.append(row);
  }
  note.textContent = (survey.here ? 'Replay Iron City from C01 to change jobs.' :
    'Signing at C09 closes the other job for that run.') +
    ' Both rooms keep their ordinary lessons. A blocked port stops ordinary frames on its VLAN. It cannot stop your boots.';
  ledger.append(note);
  return ledger;
}

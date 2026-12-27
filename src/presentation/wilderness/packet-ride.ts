// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { lessMotion } from './motion.ts';
import { parseIpv6Address } from '../../domain/network/ipv6.ts';
import { replayStep, type Transcript, type TranscriptStep } from '../../domain/network/transcript.ts';
import { preventHeldActivation } from '../../ui/accessibility.ts';
import { observeVisibility } from '../visibility.ts';
import { packetArt } from './packet-art.ts';
import { packetView } from './packet-view.ts';
import './packet-ride.css';

export interface PacketRideOptions {
  readonly initialIndex?: number;
  /** Inclusive. The room can stop at the Seal's counter before making later observations available. */
  readonly maxIndex?: number;
  readonly reducedMotion?: boolean;
  /** Inspection only. Never dispatch, award credit or treat playback as a fresh observation. */
  readonly onSelect?: (step: TranscriptStep) => void;
}

export interface PacketRide {
  readonly element: HTMLElement;
  readonly index: number;
  readonly step: TranscriptStep;
  readonly playing: boolean;
  select(index: number): boolean;
  pause(): void;
  play(): void;
  replay(): void;
  dispose(): void;
}

function groups(value: string) {
  if (/^(?:[0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(value)) {
    return value.split(':').map(pair => pair.split('').join(' ')).join(', ');
  }
  if (value.includes(':')) {
    const address = parseIpv6Address(value);
    if (address.outcome === 'accepted') return address.expanded.split(':').map(word => word.split('').join(' ')).join(', ');
  }
  if (/^\d+(?:\.\d+){3}$/.test(value)) return value.split('.').join(', ');
  return null;
}

/** Mount inside the room's reading area. The room retains its own exit and focus return.
 * The initial step is readable immediately. Only subsequent selection changes notify the console. */
export function createPacketRide(doc: Document, transcript: Transcript, options: PacketRideOptions = {}): PacketRide {
  const win = doc.defaultView;
  if (!win) throw Error('The packet ride needs a document window.');
  const { initialIndex = 0, maxIndex = transcript.steps.length - 1, onSelect } = options;
  const start = replayStep(transcript, initialIndex);
  if (!start || !replayStep(transcript, maxIndex) || initialIndex > maxIndex) throw RangeError('Invalid packet ride bounds.');
  const abort = new AbortController();
  const media = win.matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => options.reducedMotion || lessMotion(doc, media.matches);
  let selected: TranscriptStep = start, timer: number | undefined;

  const element = doc.createElement('section');
  element.className = 'nq-packet-ride';
  element.setAttribute('aria-label', 'Packet ride');
  const scene = doc.createElement('div'), picture = doc.createElement('div'), story = doc.createElement('div');
  const source = doc.createElement('span'), title = doc.createElement('strong'), caption = doc.createElement('span');
  const facts = doc.createElement('table'), rows = doc.createElement('tbody');
  scene.className = 'nq-ride-scene';
  picture.className = 'nq-ride-picture';
  story.className = 'nq-ride-story';
  story.setAttribute('role', 'status');
  story.setAttribute('aria-atomic', 'true');
  story.append(source, title, caption);
  facts.setAttribute('aria-label', 'Observed packet and envelope');
  facts.append(rows);
  scene.append(picture, story, facts);

  const controls = doc.createElement('div'), position = doc.createElement('span'), seek = doc.createElement('input');
  controls.className = 'nq-ride-controls';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Packet ride controls');
  controls.addEventListener('keydown', preventHeldActivation, { signal: abort.signal });
  seek.type = 'range';
  seek.min = '1';
  seek.max = String(maxIndex + 1);
  seek.disabled = maxIndex === 0;
  seek.setAttribute('aria-label', 'Packet ride step');
  seek.addEventListener('pointerdown', pause, { signal: abort.signal });
  seek.addEventListener('input', () => select(seek.valueAsNumber - 1), { signal: abort.signal });
  function button(label: string, name: string, action: () => void) {
    const control = doc.createElement('button');
    control.type = 'button';
    control.textContent = label;
    control.setAttribute('aria-label', name);
    control.addEventListener('click', () => {
      if (control.getAttribute('aria-disabled') !== 'true') action();
    }, { signal: abort.signal });
    controls.append(control);
    return control;
  }
  const back = button('Back', 'Back one step', () => select(selected.index - 1));
  const next = button('Step', 'Step forward', () => select(selected.index + 1));
  const toggle = button('Play', 'Play packet ride', () => timer === undefined ? play() : pause());
  const skip = button('Skip', 'Skip to last available step', () => select(maxIndex));
  const replay = () => { select(0); };
  button('Replay', 'Replay packet ride from the start', replay);
  controls.append(seek, position);

  const reading = doc.createElement('details'), summary = doc.createElement('summary'), addresses = doc.createElement('ul');
  summary.textContent = 'Read address groups';
  reading.append(summary, addresses);
  reading.addEventListener('toggle', () => { if (reading.open) pause(); }, { signal: abort.signal });
  element.append(scene, controls, reading);

  function update() {
    const last = selected.index === maxIndex;
    const motionOff = reduced();
    const playing = timer !== undefined;
    // Keep keyboard focus on the same control at the boundaries.
    back.setAttribute('aria-disabled', String(selected.index === 0));
    for (const control of [next, skip]) control.setAttribute('aria-disabled', String(last));
    const label = playing ? 'Pause' : motionOff ? 'Motion off' : 'Play';
    toggle.textContent = label;
    toggle.setAttribute('aria-label', motionOff ? 'Motion off. Use Step or Skip.' : label + ' packet ride');
    toggle.setAttribute('aria-disabled', String(last || motionOff || doc.hidden));
    const count = `${selected.index + 1} of ${maxIndex + 1}`;
    seek.value = String(selected.index + 1);
    seek.setAttribute('aria-valuetext', 'Step ' + count);
    position.textContent = `${playing ? 'Playing' : 'Paused'} · ${count}`;
    element.dataset['reducedMotion'] = String(!!motionOff);
  }

  function render() {
    const view = packetView(selected);
    element.dataset['pose'] = view.pose;
    element.dataset['event'] = selected.event.type;
    element.dataset['status'] = selected.after.status;
    element.dataset['family'] = selected.family;
    picture.replaceChildren(packetArt(doc, selected, view));
    const family = selected.family === 'ipv4' ? 'IPv4' : 'IPv6';
    const leg = selected.leg === 'reply' ? 'Error reply' : view.nq ? 'NQ letter' : 'Forward';
    source.textContent = `${selected.observer} · ${family} · ${leg}`;
    title.textContent = view.title;
    caption.textContent = view.description;
    rows.replaceChildren();
    addresses.replaceChildren();
    for (const [key, value] of view.labels) {
      const row = rows.insertRow(), label = doc.createElement('th');
      label.scope = 'row';
      label.textContent = key;
      row.append(label);
      const cell = row.insertCell();
      const spoken = groups(value);
      if (!spoken) { cell.textContent = value; continue; }
      // Break between address groups, preserving compressed :: and the exact copied text.
      for (const part of value.split(/(?<=[.:])(?=[0-9a-f])/i)) {
        if (cell.hasChildNodes()) cell.append(doc.createElement('wbr'));
        cell.append(part);
      }
      const item = doc.createElement('li');
      item.textContent = `${key} · ${spoken}`;
      addresses.append(item);
    }
    facts.hidden = !rows.childElementCount;
    if (!addresses.childElementCount) {
      const empty = doc.createElement('li');
      empty.textContent = 'No addresses observed at this step.';
      addresses.append(empty);
    }
    update();
  }

  function pause() {
    if (timer === undefined) return;
    win!.clearInterval(timer);
    timer = undefined;
    update();
  }

  function show(step: TranscriptStep) {
    if (step.index === selected.index) return;
    selected = step;
    if (selected.index === maxIndex || selected.after.status !== 'active') pause();
    render();
    onSelect?.(selected);
  }

  function select(index: number) {
    if (abort.signal.aborted || index > maxIndex) return false;
    const step = replayStep(transcript, index);
    if (!step) return false;
    pause();
    show(step);
    return true;
  }

  const blocked = () => reduced() || doc.hidden || !element.isConnected || element.closest('[hidden], [inert]')
    || !element.getClientRects().length;
  function play() {
    if (abort.signal.aborted || timer !== undefined || selected.index === maxIndex || blocked()) return;
    // This interval paces the reading only. It never advances the scenario clock.
    timer = win!.setInterval(() => {
      if (blocked()) { pause(); return; }
      show(replayStep(transcript, selected.index + 1)!);
    }, 3500);
    update();
  }

  function refresh() {
    if (doc.hidden || reduced()) pause();
    update();
  }
  observeVisibility(doc, abort.signal, refresh);
  media.addEventListener('change', refresh, { signal: abort.signal });
  render();
  return {
    element, get index() { return selected.index; }, get step() { return selected; },
    get playing() { return timer !== undefined; }, select, pause, play, replay,
    dispose() { pause(); abort.abort(); element.remove(); },
  };
}

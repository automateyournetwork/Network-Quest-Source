// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { lastStep, leafOrder, readCanopy, shortId, type CanopyCase, type CanopyLeaf, type CanopyReading, type Leaf } from '../state/canopy-reading';
import type { CrewOrders } from '../state/crew-orders';
import { mountFieldTest, writeCommission } from './crew-instrument';
import { isEditingControl, isPlainShortcut, preventHeldActivation } from './accessibility';
import { stepCue, type CanopyAction } from '../presentation/canopy-audio';
import { mountCanopyDialogue } from './canopy-dialogue';
import { commandIcon, leafAnchors, mountEtching } from './canopy-etching';
import { pathOf, portState, replyState, writeLeafPages } from './canopy-notes';
import { mountPortTable } from './canopy-table';
import { bindWalkMap } from './city-map-page';
import { canopyExits, type CityTravel } from './city-passages';
import './canopy.css';

const verbs = ['Walk', 'Look', 'Talk', 'Use'] as const;
type Verb = typeof verbs[number];
const cases: Record<CanopyCase, string> = {
  span: 'Lose A2–C1', root: 'Lose Alder', crossed: 'Crossed cables', vlan: 'Two VLANs',
};
const views = { illustrated: 'Illustrated', low: 'Low detail', text: 'Text scene' };

function observation(view: CanopyReading) {
  const { exercise, step, traffic, root } = view;
  if (exercise === 'vlan') return `VLAN ${view.vid} elects ${root}. Compare C2 on the same three spans.`;
  if (exercise === 'crossed') {
    const win = view.comparisons[0]!;
    return step ? `Root ID, cost and sender ID tie. The lower sending port wins at ${shortId(win.selectedPortId)} before local port IDs count.`
      : 'Two unbundled spans. Which report will Cedar prefer when the costs tie?';
  }
  if (step === 0) return 'Cedar’s lantern is lit. Why does C2 let no letters through?';
  if (step === 1) return (exercise === 'span' ? 'A2–C1 loses carrier.' : 'Alder goes dark.') + ' The election is unsettled. Surviving ends retain their last readings.';
  if (step === 2) return `${root} is root. Cedar now pays ${view.leaves.find(l => l.id === 'C2')!.bridge.rootCost} via C2. Will a letter return?`;
  if (traffic?.reply) return 'Reply · ' + pathOf(traffic.reply.hops) + (view.confirmed ? ' · Matched at C3.' : ' · Check the receipt.');
  return 'Probe · ' + pathOf(traffic!.probe.hops) + ' · Await the return trip.';
}

function predictionPrompt(view: CanopyReading, pin?: Leaf) {
  // A late pin belongs on the rail. Keep the evidence already on the strip.
  if (view.traffic || view.step === lastStep(view.exercise)) {
    return pin ? observation(view) : 'Choose a leaf to pin. ' + observation(view);
  }
  const pinned = pin ? `Prediction pinned at ${pin}. ` : '';
  if (view.exercise === 'crossed') return pinned ? pinned + 'Step to compare Cedar’s two reports.'
    : 'Pin the span you think Cedar will choose.';
  if (view.exercise === 'vlan') return pinned ? pinned + 'Step to compare its role in VLAN 20.'
    : 'Pin a leaf to compare its role across the two VLANs.';
  return pinned ? pinned + 'Step the rehearsal and compare it with the letter’s path.'
    : 'Pin a prediction token to the end you expect to carry the next letter.';
}

function speakingBowl(leaf: CanopyLeaf) {
  if (!leaf.online) return leaf.name + ' is silent. The field notebook has the earlier readings.';
  const { rootPort, rootCost } = leaf.bridge;
  const path = rootPort ? `My way to ${leaf.root} is ${shortId(rootPort)} at cost ${rootCost}.` : 'I am the root. My cost is zero.';
  return leaf.name + (leaf.priorLocal ? ' · Earlier report · ' : ' · ') + path
    + (leaf.received && leaf.end.role === 'alternate' ? ` Via ${leaf.id} it would cost ${leaf.report.costViaReceiver}.` : '');
}

// The rehearsal is always ungraded. Only an active campaign can open a
// field test, file a reply and issue a pair of binding dispatch proposals.
export function mountCanopy(host: HTMLElement, dispatch?: HTMLElement, travel?: CityTravel,
  shift?: { orders:CrewOrders; makeBoard: () => HTMLElement | undefined;
    connectPlates?: (read: () => { view: CanopyReading; field: boolean }) => void }) {
  const doc = host.ownerDocument;
  const viewport = host.closest<HTMLElement>('.nq-city-visit');
  const events = new AbortController();
  const { signal } = events;
  let view = readCanopy('span', 0);
  let selected: Leaf = 'C2', verb: Verb = 'Look', walked: Leaf | null = null, token: Leaf | null = null;
  function element<K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, className: string, value?: string) {
    const node = doc.createElement(tag);
    node.className = 'canopy-' + className;
    if (value) node.textContent = value;
    parent.append(node);
    return node;
  }
  function button(parent: HTMLElement, cls: string, label: string, act: () => void) {
    const b = element('button', parent, cls, label);
    b.type = 'button';
    b.addEventListener('click', event => {
      act();
      // A new caption can wrap after keyboard focus lands. Reveal just the
      // clipped edge in the room, leaving pointer clicks and dialogs alone.
      if (event.detail || doc.activeElement !== b || !viewport) return;
      const frame = viewport.getBoundingClientRect(), box = b.getBoundingClientRect();
      const ring = cls === 'leaf' ? 8 : 0;
      if (box.top - ring < frame.top) viewport.scrollTop -= Math.ceil(frame.top - box.top + ring);
      else if (box.bottom + ring > frame.bottom) viewport.scrollTop += Math.ceil(box.bottom + ring - frame.bottom);
    }, { signal });
    return b;
  }
  function selector(parent: HTMLElement, name: string, options: Record<string, string>) {
    const frame = element('label', parent, 'dial');
    element('span', frame, 'legend', name);
    const field = element('select', frame, 'select');
    for (const [value, title] of Object.entries(options)) element('option', field, 'option', title).value = value;
    return field;
  }
  function keyCap(parent: HTMLElement, key: string) {
    const cap = element('kbd', parent, 'key');
    cap.dataset['key'] = key;
    cap.setAttribute('aria-hidden', 'true');
  }
  host.replaceChildren();
  const room = element('article', host, 'room');
  room.classList.add('iron-room');
  function sound(detail: CanopyAction | null) {
    room.dispatchEvent(new CustomEvent('nq:canopy-action', { bubbles: true, detail }));
  }
  const title = element('h1', room, 'heading', 'Spanning Tree Canopy');
  title.tabIndex = -1;
  const instrument = element('div', room, 'instrument');
  const exercise = selector(instrument, 'Rehearsal', cases);
  const scope = element('span', instrument, 'scope');
  const mode = selector(instrument, 'Scene', views);
  if (travel) mode.value = travel.view.mode;
  const test = shift?.orders.test;
  shift?.connectPlates?.(() => ({ view, field: !!test?.reading }));
  const ledger = mountPortTable(room, instrument, {
    signal,
    read: () => ({ view, leaf: current(), token, exercise: cases[view.exercise], phase: phase.textContent!, observation: observation(view) }),
    select(id, predict) {
      selected = id;
      if (predict && test?.reading) { draw('Field test running. Replay to change the prediction.'); return; }
      if (predict) { verb = 'Use'; token = id; }
      draw();
      if (predict) sound('pin');
    },
    step: delta => change(view.step + delta),
    replay: restart,
  });
  const field = shift && mountFieldTest(room, instrument, shift.orders, {
    start(reading) {
      view = reading;
      exercise.value = 'span';
      token = selected = 'C2';
      verb = 'Use';
      draw('Field test · Use Step four times. Press F to file your reading.');
      sound('pin');
      step.focus();
    },
    finish() {
      const next = shift.makeBoard();
      if (next) board.replaceChildren(next);
      draw(next?.querySelector('button') ? 'O05 · Shift bell. One crew is ready. Review both orders before signing.'
        : 'O05 · Return filed. Finish the other four stamps before dispatch.');
      (next?.querySelector('button') ?? field!.opener).focus();
    },
    ready: () => !!board.querySelector('button'),
    practice: () => restart(),
    table: () => ledger.open.click(),
    exits: () => exits?.click(),
  });
  const repair = element('div', instrument, 'repair');
  repair.hidden = true;
  const notice = element('span', repair, 'art-status');
  notice.setAttribute('role', 'status');
  notice.id = 'canopy-art-status';
  const retry = button(repair, 'retry', 'Retry artwork', () => {
    repair.hidden = true;
    // Retry from text explicitly reopens the picture. A failed low-detail
    // model must keep its lighter rendering and immediate movement.
    if (mode.value === 'text') mode.value = 'illustrated';
    etching.retry();
    showScene();
    // A select consumes the next letter. Return directly to the current
    // port so P, N, the verbs and the numbered leaves work immediately.
    leaves.find(leaf => leaf.id === selected)!.b.focus();
  });
  retry.setAttribute('aria-describedby', notice.id);

  const stage = element('div', room, 'stage');
  const scenery = element('div', stage, 'scenery');
  scenery.setAttribute('aria-hidden', 'true');
  const etching = mountEtching(scenery, source => {
    // Media may fail while a player is comparing two ports. Keep the live
    // observation and the open table intact, including focus and scroll.
    repair.hidden = false;
    notice.textContent = { model: '3D unavailable', engraving: 'Print unavailable', painting: 'Paint unavailable' }[source];
  });
  const signs = ['Alder', 'Birch', 'Cedar'].map(name => element('span', stage, 'station', name));
  const leaves = leafOrder.map((id, index) => {
    const key = String(index + 1);
    const b = button(stage, 'leaf', '', () => activate(id, b));
    b.onkeydown = preventHeldActivation;
    b.dataset['leaf'] = id;
    b.style.setProperty('--x', leafAnchors[id][0] / 12 + '%');
    b.style.setProperty('--y', leafAnchors[id][1] / 5.4 + '%');
    b.setAttribute('aria-keyshortcuts', key);
    const light = element('span', b, 'signal');
    light.setAttribute('aria-hidden', 'true');
    element('strong', b, 'port', id);
    keyCap(b, key);
    const text = element('span', b, 'reading');
    return { id, b, light, text };
  });
  // Crew choices appear after a successful field test. Keep them and
  // playback in one tray so neither can cover the other's buttons.
  const tray = element('div', room, 'tray');
  const board = element('div', tray, 'dispatch-mount');
  if (dispatch) board.append(dispatch);
  const chain = element('div', tray, 'chain');
  const previous = button(chain, 'back', 'Previous', () => change(view.step - 1));
  previous.setAttribute('aria-label', 'Previous step');
  const caption = element('div', chain, 'caption');
  caption.setAttribute('role', 'status');
  caption.setAttribute('aria-atomic', 'true');
  const phase = element('strong', caption, 'phase');
  const line = element('span', caption, 'line');
  const step = button(chain, 'step', 'Step', () => change(view.step + 1));
  step.setAttribute('aria-label', 'Step');
  const replay = button(chain, 'replay', 'Replay', restart);
  const exits = travel && canopyExits(room, travel);
  if (exits) chain.append(exits);

  const rail = element('div', room, 'rail');
  const commands = element('div', rail, 'commands');
  commands.setAttribute('role', 'group');
  commands.setAttribute('aria-label', 'Actions');
  const command = (action: Verb | 'Notebook', act: () => void) => {
    const key = action[0]!;
    const b = button(commands, 'command', '', act);
    b.setAttribute('aria-label', action);
    b.setAttribute('aria-keyshortcuts', key);
    b.append(commandIcon(doc, action));
    const label = element('span', b, 'command-name', action);
    keyCap(label, key);
    return b;
  };
  const actions = verbs.map(action => command(action, () => choose(action)));
  const notebook = command('Notebook', () => openBook(notebook));
  const instrumentReading = element('div', rail, 'output');
  instrumentReading.setAttribute('aria-live', 'polite');
  instrumentReading.setAttribute('aria-atomic', 'true');
  const target = element('strong', instrumentReading, 'target');
  const pin = element('span', instrumentReading, 'pin');
  const readings = element('div', instrumentReading, 'indicators');
  const carrier = element('span', readings, 'carrier');
  const state = element('span', readings, 'state');
  const reply = element('span', readings, 'reply');

  const conversation = mountCanopyDialogue(room, signal);
  const dialog = element('dialog', room, 'folio');
  dialog.setAttribute('aria-label', 'Field notebook');
  const binding = element('div', dialog, 'binding');
  const heading = element('h2', binding, 'book-label');
  button(binding, 'close', 'Close notebook', () => dialog.close());
  if (travel) bindWalkMap(dialog, binding, travel);
  const pages = element('div', dialog, 'pages');
  function current() { return view.leaves.find(l => l.id === selected)!; }
  function openBook(opener: HTMLButtonElement) {
    // Some pointer actions do not focus their button. Give the native dialog
    // its return target now. A delayed close listener would steal newer focus.
    opener.focus();
    heading.textContent = `Field notebook · ${selected} · VLAN ${view.vid}`;
    writeLeafPages(pages, view, current());
    if (shift) writeCommission(pages.firstElementChild as HTMLElement, shift.orders);
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  function choose(next: Verb) {
    verb = next;
    const prompts = {
      Walk: 'Choose a leaf to cross the maintenance catwalk. Even a silent span has a walkway.',
      Look: 'Choose a leaf to read its port and bridge reports.',
      Talk: 'Choose a leaf to hear its bridge through the speaking bowl.',
      Use: predictionPrompt(view),
    };
    draw(prompts[verb]);
  }
  function activate(id: Leaf, opener: HTMLButtonElement) {
    selected = id;
    const leaf = current();
    if (verb === 'Walk') {
      walked = id;
      draw(`You reach ${leaf.name} · ${id} by catwalk. Your boots pay no attention to the forwarding state.`);
      sound('catwalk');
    } else if (verb === 'Talk') {
      draw(speakingBowl(leaf));
      conversation.open(view, leaf, opener);
      travel?.encounter?.('Spanning Tree');
    } else if (verb === 'Use') {
      if (test?.reading) { draw('Field test running. Replay to change the prediction.'); return; }
      token = id;
      draw(predictionPrompt(view, id));
      sound('pin');
    } else {
      draw();
      openBook(opener);
    }
  }
  function change(next: number) {
    if (next < 0 || next > lastStep(view.exercise)) return;
    const before = view.step;
    view = test?.reading ? test.move(next - before) ?? readCanopy('span', 0) : readCanopy(view.exercise, next, view.attempt);
    draw();
    sound(stepCue(before, view));
  }
  function restart() {
    test?.cancel();
    view = readCanopy(exercise.value as CanopyCase, 0, view.attempt + 1);
    if (!view.leaves.some(l => l.id === selected)) selected = 'C2';
    token = walked = null;
    draw();
    sound(null);
  }
  function showScene() {
    if (travel) travel.view.mode = mode.value;
    room.dataset['mode'] = mode.value;
    etching.draw(view, walked, token);
  }
  function draw(feedback = observation(view)) {
    const leaf = current();
    const max = lastStep(view.exercise);
    room.dataset['case'] = view.exercise;
    scope.textContent = `VLAN ${view.vid} · Cost ${leaf.end.receivingCost} per end`;
    signs[1]!.hidden = view.exercise === 'crossed';
    showScene();
    for (const { id, b, light, text } of leaves) {
      const port = view.leaves.find(entry => entry.id === id);
      b.hidden = !port;
      if (!port) continue;
      const description = `${port.name} to ${port.peerId} · Carrier ${port.up ? 'up' : 'down'} · ${portState(port)}`;
      b.dataset['bridge'] = port.name;
      b.setAttribute('aria-label', `${id} ${description}${token === id ? ' · prediction' : ''}`);
      b.setAttribute('aria-current', String(id === selected));
      b.dataset['token'] = String(id === token);
      b.dataset['state'] = port.end.state ?? 'down';
      light.dataset['mark'] = port.up ? port.end.ordinaryDataEligible ? '▶' : 'Ⅱ' : '×';
      text.textContent = ' ' + description;
    }
    const stageName = max === 4 ? ['Intact', 'Loss', 'Settled', 'Probe', 'Return'][view.step] : view.step ? 'Compare' : 'Inspect';
    phase.textContent = `${view.step} / ${max} · ${stageName}`;
    line.textContent = test?.reading && view.confirmed ? 'Field test · Reply at C3. Press F to file it.' : feedback;
    field?.refresh();
    previous.setAttribute('aria-disabled', String(view.step === 0));
    step.setAttribute('aria-disabled', String(view.step === max));
    replay.title = test?.reading ? 'End the field test and return to rehearsal' : 'Restart this rehearsal';
    exercise.previousElementSibling!.textContent = test?.reading ? 'Field test' : 'Rehearsal';
    actions.forEach((b, i) => b.setAttribute('aria-pressed', String(verbs[i] === verb)));
    target.textContent = `${verb} · ${leaf.name} ${selected}`;
    pin.textContent = token ? '◆ Prediction ' + token : '';
    carrier.textContent = leaf.up ? '● Carrier up' : '× Carrier down';
    state.textContent = (leaf.up ? leaf.end.ordinaryDataEligible ? '▶ ' : 'Ⅱ ' : '— ') + portState(leaf);
    reply.textContent = (view.confirmed ? '✓ ' : '◇ ') + replyState(view);
    ledger.refresh();
  }
  exercise.addEventListener('change', restart, { signal });
  mode.addEventListener('change', () => draw(), { signal });
  room.addEventListener('keydown', event => {
    if (!isPlainShortcut(event) || room.querySelector('dialog[open]') || !(event.target instanceof Element) || isEditingControl(event.target)
      || !room.isConnected || room.closest('[inert],[hidden]')) return;
    const key = event.key.toUpperCase();
    const command = [...actions, notebook, ledger.open, field?.opener, exits].find(b => b?.getAttribute('aria-keyshortcuts') === key);
    const leaf = leaves.find(l => !l.b.hidden && l.b.getAttribute('aria-keyshortcuts') === key);
    if (command || leaf) {
      event.preventDefault();
      const control = command ?? leaf!.b;
      control.focus();
      control.click();
    }
  }, { signal });
  draw();
  return () => {
    events.abort();
    ledger.close();
    field?.close();
    if (dialog.open) dialog.close();
    etching.dispose();
    room.remove();
  };
}

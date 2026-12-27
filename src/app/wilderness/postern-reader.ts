// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { createPacketRide } from '../../presentation/wilderness/packet-ride.ts';
import { createPacketConsole, type Prediction } from '../../ui/wilderness/console.ts';
import type { GuestContext } from './guest-room.ts';
import { appendAddressText } from '../../ui/wilderness/address-groups.ts';
import { posternArpCard } from './postern-visit.ts';
import type { Counter, EnvelopePrediction } from './postern-trial.ts';

type Answers = Readonly<Record<string, string>>;
const field = (id: string, label: string, ...values: string[]) =>
  ({ id, label, choices: values.map(value => ({ value, label: value })) });

function button(doc: Document, label: string, action: () => void) {
  const b = doc.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.onclick = action;
  return b;
}

export function askAtCounter(ctx: GuestContext, opener: HTMLElement, title: string, prediction: Prediction,
  desk?: { kind: 'archive' | 'atlas'; dispatch: HTMLElement }) {
  const panel = createPacketConsole(ctx.doc, { title, prediction });
  const pane = desk ? ctx.doc.createElement('div') : panel.element;
  if (desk) {
    pane.className = 'nq-postern-log';
    pane.append(desk.dispatch, panel.element);
    if (desk.kind === 'atlas') firstHopDraft(panel.element.querySelector('form')!);
  }
  ctx.open('Two envelopes, one letter', pane, opener, () => panel.dispose(), true);
}

/** Pencil marks belong only to this open page. The register checks both
 * choices on handover. Editing or swapping them cannot start a packet. */
function firstHopDraft(form: HTMLFormElement) {
  const doc = form.ownerDocument;
  const sender = form.elements.namedItem('sender') as RadioNodeList;
  const gateway = form.elements.namedItem('gateway') as RadioNodeList;
  const draft = doc.createElement('output');
  draft.className = 'nq-postern-draft';
  draft.setAttribute('aria-label', 'First hop draft');
  draft.setAttribute('aria-atomic', 'true');
  const swap = button(doc, 'Swap sender and gateway', () => {
    [sender.value, gateway.value] = [gateway.value, sender.value];
    draw();
  });
  function draw() {
    draft.replaceChildren();
    appendAddressText(draft, `Sender · ${sender.value || 'blank'} → Local gateway · ${gateway.value || 'blank'}`, 'nq-log-address');
    swap.disabled = !sender.value || !gateway.value;
  }
  form.addEventListener('change', draw);
  form.querySelector('button[type=submit]')!.before(draft, swap);
  draw();
}

/** The two questions are separate observations. The remote refusal and
 * the local binding must each be earned before they appear on the page. */
export function markAtlasPage(page: HTMLElement, { trial, phase, maxIndex }: Counter) {
  if (maxIndex === null) return;
  const line = (text: string) => {
    const p = page.ownerDocument.createElement('p');
    appendAddressText(p, text);
    page.append(p);
  };
  const { letter: { header }, near, binding, route } = trial;
  line(`Sender · ${header.source} → Local gateway · ${near.address}`);
  if (phase === 'opened') return;
  line(`${header.destination} is beyond ${route.entry.interface}. No ARP request went out for it.`);
  if (maxIndex >= trial.learned) line(`Local neighbour · ${binding.ip} uses ${binding.mac} on ${binding.interface}.`);
}

export function archivePrompt(onSend: (answers: Answers) => void): Prediction {
  return {
    prompt: '“Two drawers,” says the Postmistress. “Yesterday’s ink in one, today’s work in the other. Where should Gary test the letter?”',
    fields: [
      { id: 'oldReceipt', label: 'Archive · What can we file?', choices: [
        { value: 'none', label: 'Leave the receipt blank' },
        { value: 'prior service only', label: 'Keep the stamp for prior service only' },
      ] },
      { id: 'transmission', label: 'Fieldwork · Where should Gary send?', choices: [
        { value: 'live through city', label: 'Through Iron City' },
        { value: 'fresh isolated test', label: 'On a fresh isolated test link' },
      ] },
    ],
    sendLabel: 'Separate the records', onSend,
  };
}

export function originPrompt({ trial }: Counter, onSend: (answers: Answers) => void, desk?: 'copy' | 'example' | 'atlas'): Prediction {
  const { source, destination } = trial.letter.header;
  const gateway = trial.near.address;
  const extra = desk === 'atlas' ? [trial.route.immediate] : [];
  return {
    prompt: desk === 'atlas'
      ? `“Use pencil,” says Atlas. “On my isolated test link the messenger lives at ${source}/24. Gary’s gate is ${gateway}. Draw the first hop for a letter to ${destination}.”`
      : desk ? (desk === 'copy' ? 'The old stamp stays in the archive.' : 'The receipt stays blank.')
      + ` On the Wilderness test link, the messenger at ${source}/24 wants to reach ${destination} via Gary at ${gateway}. Who signs for each address?`
      : `Gary taps the register. “The messenger at ${source}/24 used my gate at ${gateway} to reach ${destination}. Can you sign for both of us?”`,
    fields: [field('sender', 'Sender IP', gateway, source, destination, ...extra),
      field('gateway', 'Local gateway IP', destination, gateway, source, ...extra)],
    sendLabel: 'Hand the letter to Gary', onSend,
  };
}

export function nextHopPrompt({ trial }: Counter, onSend: (answers: Answers) => void): Prediction {
  const { route, far } = trial;
  return {
    prompt: `“My side of the water is ${far.prefix},” says the Seal. “Gary’s end is ${far.address}. Who can answer my ARP request here?”`,
    fields: [field('nextHop', 'Next hop on ' + route.entry.interface, route.destination, route.immediate, far.address)],
    sendLabel: 'Ask the Seal to resolve it', onSend,
  };
}

/** One choice at a time. A partial envelope is a draft, never an observation. */
export function prepareEnvelope(ctx: GuestContext, opener: HTMLElement, { trial }: Counter,
  dispatch: (prediction: EnvelopePrediction) => void, onPage?: (page: number) => void, isolated = false) {
  const { doc } = ctx;
  const { near, far, firstFrame, binding, letter } = trial;
  const { source, destination, ttl } = letter.header;
  const farHost = '02:00:00:00:70:07';
  const sheets = [
    { prompt: isolated ? `On the test link, the messenger used ${firstFrame.src}. Gary received at ${firstFrame.dst} on Gi0/0.`
      : `First, match the old seal. The messenger used ${firstFrame.src}. Gary’s city face wears ${firstFrame.dst}.`,
      fields: [field('arrivingDestinationMac', 'Arriving destination MAC', firstFrame.src, firstFrame.dst, farHost)] },
    { prompt: `Adjacent Annie holds out fresh wax. “Gary’s ${binding.interface} bears ${far.mac}. The Seal found ${binding.mac} for ${binding.ip}. The distant host is still beyond the hill.”`,
      fields: [field('departingDestinationMac', 'Departing destination MAC', farHost, binding.mac, firstFrame.dst),
        field('departingSourceMac', 'Departing source MAC', far.mac, firstFrame.src, binding.mac)] },
    { prompt: `The old letter runs from ${source} to ${destination}. Gary routes it without address translation. Which IP addresses leave in the packet?`,
      fields: [field('sourceIp', 'Departing source IP', far.address, source, near.address),
        field('destinationIp', 'Departing destination IP', destination, binding.ip, near.address)] },
    { prompt: `One router hop costs one count. The time to live (TTL) was ${ttl} when Gary opened the letter. Predict its value as it leaves.`,
      fields: [field('ttl', 'Departing TTL', String(ttl), String(ttl - 1), String(ttl - 2))] },
  ];
  const pane = doc.createElement('div');
  const draft: Record<string, string> = {};
  const panel = createPacketConsole(doc, { title: 'Annie’s envelope rack' });
  let page = 0;
  const previous = button(doc, 'Previous choice', () => { page--; show(); });
  function show() {
    const sheet = sheets[page]!;
    onPage?.(page);
    previous.hidden = page === 0;
    panel.setPrediction({
      prompt: `${page + 1} of ${sheets.length} · ${sheet.prompt}`,
      fields: sheet.fields.map(f => ({ ...f, initial: draft[f.id] ?? '' })),
      sendLabel: page === sheets.length - 1 ? 'Seal and send' : 'Next choice',
      onSend(answers) {
        Object.assign(draft, answers);
        if (page < sheets.length - 1) { page++; show(); return; }
        dispatch({
          arrivingDestinationMac: draft['arrivingDestinationMac']!,
          departingDestinationMac: draft['departingDestinationMac']!, departingSourceMac: draft['departingSourceMac']!,
          sourceIp: draft['sourceIp']!, destinationIp: draft['destinationIp']!, ttl: Number(draft['ttl']),
        });
      },
    });
    if (pane.isConnected) panel.focus();
  }
  pane.append(panel.element, previous);
  show();
  ctx.open('Two envelopes, one letter', pane, opener, () => { onPage?.(0); panel.dispose(); }, true);
}

/** Each view of a send shares one cursor and one inclusive limit. Neither can progress a trial. */
export function inspectPostern(ctx: GuestContext, opener: HTMLElement, state: Counter,
  caption: string, retry?: () => void, dispatch?: HTMLElement | null) {
  const { doc } = ctx, { trial, maxIndex } = state;
  const pane = doc.createElement('div');
  pane.className = 'nq-postern-log';
  if (dispatch && !retry) pane.append(dispatch);
  const panel = createPacketConsole(doc, { title: 'Gary’s packet log' });
  const ride = maxIndex === null ? null : createPacketRide(doc, trial.record, {
    maxIndex, initialIndex: maxIndex, onSelect: step => panel.select(step.index),
  });
  if (ride && maxIndex !== null) {
    panel.setRecording(trial.record, {
      initialIndex: ride.index, maxIndex, onSelect: step => ride.select(step.index),
      onReplay: () => ride.replay(), onPause: () => ride.pause(),
    });
    const toggle = button(doc, 'Watch packet ride', () => {
      ride.pause();
      ride.element.hidden = !ride.element.hidden;
      panel.element.hidden = !ride.element.hidden;
      toggle.textContent = ride.element.hidden ? 'Watch packet ride' : 'Read text log';
    });
    ride.element.hidden = true;
    pane.append(toggle, ride.element);
    if (maxIndex === trial.sent) {
      const compare = panel.element.querySelector('details');
      if (compare) compare.open = true;
    }
  }
  panel.setFeedback({ caption, ...(retry && { retry: { label: 'Try again', action: retry } }) });
  pane.append(panel.element);
  if (dispatch && retry) pane.append(dispatch);
  ctx.open('Attempt ' + trial.attempt + ' · Outer Postern', pane, opener, () => { ride?.dispose(); panel.dispose(); }, true);
}

/** The command exhibit is independent of the packet ride's cursor. */
export function inspectSeal(ctx: GuestContext, opener: HTMLElement, state: Counter) {
  const card = posternArpCard(state);
  if (!card) return;
  const panel = createPacketConsole(ctx.doc, {
    title: `${card.command} · ${card.observer} · VRF ${card.vrf} · IPv4 · ${card.atMs} ms`,
  });
  const line = (text: string) => {
    const p = ctx.doc.createElement('p');
    appendAddressText(p, text, 'nq-log-address');
    panel.element.append(p);
  };
  line(`W01 · Attempt ${state.trial.attempt} · Dynamic entries only. One millisecond remains on the fictional 60-second timer.`);
  for (const row of card.rows) {
    line(`Internet · ${row.ip} · ${row.mac} · ARPA · ${row.interface} · learned ${row.learnedMs} ms · expires ${row.expiresMs} ms`);
  }
  line(`The Seal refused ${state.trial.letter.header.destination} without sending a request. She learned ${state.trial.binding.ip} locally. A cache entry cannot prove delivery.`);
  ctx.open('The Seal’s cache', panel.element, opener, () => panel.dispose());
}

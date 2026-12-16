// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { stationSound } from '../presentation/city-sounds';
import room from '../../content/spec002/rooms/C07.json';
import { readCanopy, shortId } from '../state/canopy-reading';
import { planCourt, reasons, type CourtSnapshot, type RootCourt } from '../state/root-court';
import { cityKey, describeIndication } from './city-passages';
import { courtArtwork } from './court-etching';
import portrait from './canopy-switchmaster.svg?url';
import tree from './canopy-tree.svg?url';
import './court.css';

const instance = 'Rapid PVST+ · VLAN 10 · Receiving cost 4 per port';

function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = '', cls = '') {
  const el = parent.ownerDocument.createElement(tag);
  el.className = cls;
  el.textContent = text;
  parent.append(el);
  return el;
}
function button(parent: HTMLElement, text: string, choose: (button: HTMLButtonElement) => void, cls = '') {
  const b = add(parent, 'button', text, cls);
  b.type = 'button';
  b.onclick = () => {
    if (b.isConnected && !b.closest('[inert],[hidden],dialog:not([open])')) choose(b);
  };
  return b;
}
function dial(parent: HTMLElement, name: string, choices: ReadonlyArray<readonly [string, string]>) {
  const wrap = add(parent, 'label', name);
  const select = add(wrap, 'select');
  add(select, 'option', 'Choose').value = '';
  for (const [value, caption] of choices) add(select, 'option', caption).value = value;
  const echo = add(wrap, 'span', '', 'court-echo');
  echo.setAttribute('aria-hidden', 'true');
  select.onchange = () => { echo.textContent = select.selectedOptions[0]?.textContent ?? ''; };
  return select;
}
function slip(parent: HTMLElement, title: string) {
  const details = add(parent, 'details');
  add(details, 'summary', title);
  return details;
}
function line(parent: HTMLElement, key: string, value: string) {
  const p = add(parent, 'p');
  add(p, 'strong', key + ' · ');
  add(p, 'span', value);
}
function key(parent: HTMLElement, view: CourtSnapshot) {
  const sheet = slip(parent, 'Spell out the IDs');
  add(sheet, 'p', 'A bridge identifier (BID) pairs a priority field with a media access control (MAC) address. Each pair of hexadecimal digits is one octet.');
  for (const p of view.plaques) {
    line(sheet, p.name + ' · priority ' + p.priority, 'MAC ' + p.mac.split(':').map(o => o.split('').join(' ')).join(', '));
  }
}
function leaf(panel: HTMLDialogElement, view: CourtSnapshot, index: number, mode: string) {
  const p = view.plaques[index]!;
  const witness = add(panel, 'article', '', 'court-witness');
  const header = add(witness, 'header');
  const words = add(header, 'div');
  add(words, 'h3', 'The Tree · ' + view.label);
  add(words, 'p', instance);
  add(words, 'p', p.online
    ? '“I carry ' + p.name + '’s voice. The bridges elect their own root.”'
    : '“Alder is silent. I can show you its plaque, but no new report.”');
  if (mode !== 'text') {
    const image = add(header, 'img');
    image.alt = '';
    const retry = button(header, 'Portrait unavailable · Retry', opener => {
      panel.querySelector('button')?.focus();
      opener.hidden = true;
      image.src = new URL(tree, panel.ownerDocument.baseURI).href + '?retry=' + crypto.randomUUID();
    });
    retry.hidden = true;
    image.onerror = () => { image.hidden = true; retry.hidden = false; };
    image.onload = () => { image.hidden = false; retry.hidden = true; };
    image.src = tree;
  }
  const record = add(witness, 'section', '', 'court-report');
  add(record, 'h3', p.name + (p.online ? ' · Root path cost ' + p.cost : ' · Offline'));
  line(record, 'Own BID', p.bid);
  line(record, 'Best root ID', p.root ?? 'No current root or cost');
  const clips = add(record, 'div', '', 'court-clips');
  for (const {id, end, up, report, received} of p.leaves) {
    const clip = add(clips, 'section');
    add(clip, 'h4', id + ' · ' + end.protocolPortId + ' · ' + (up ? 'Carrier up' : 'Carrier down'));
    if (!up) {
      add(clip, 'p', 'Out of service. No current BPDU or forwarding.');
      continue;
    }
    line(clip, 'Role / state', end.role + ' / ' + end.state);
    line(clip, received ? 'BPDU received' : 'BPDU sent', shortId(report.from) + ' → ' + shortId(report.to));
    line(clip, 'Root BID', report.rootBid);
    line(clip, 'Sender BID', report.senderBid);
    line(clip, 'Sending port ID', shortId(report.from) + ' · ' + report.senderPortId);
    line(clip, 'Cost at ' + shortId(report.to), report.advertisedCost + ' advertised + ' + end.receivingCost
      + ' receiving = ' + report.costViaReceiver);
  }
  add(record, 'p', 'A bridge protocol data unit (BPDU) carries control information. Only a returning probe reply can confirm delivery.');
  key(record, view);
}

function plan(parent: HTMLElement, view: CourtSnapshot) {
  const paper = slip(parent, 'Plan a preferred root');
  add(paper, 'p', 'Try a separate three-bridge plan. Both priority pegs apply only here, with all bridges online.');
  const choices = view.plaques.map(p => [p.name, p.name] as const);
  const pins = add(paper, 'div', '', 'court-pins');
  const primary = dial(pins, 'Primary · base 20480', choices);
  const alternate = dial(pins, 'Secondary · base 24576', choices);
  const result = add(paper, 'div');
  result.setAttribute('role', 'status');
  function update() {
    if (!primary.value || !alternate.value) { result.replaceChildren(); return; }
    const ids = planCourt(primary.value, alternate.value);
    if (!ids) { result.textContent = 'Choose two different bridges.'; return; }
    result.replaceChildren();
    ids.forEach((p, i) => line(result, ['Root', 'Next in line', 'Third'][i]!, p.name + ' · ' + p.priority + '/' + p.mac));
    add(result, 'p', 'Each priority field adds the same VLAN extension of 10 to its base. A different virtual LAN (VLAN) can have its own tree.');
  }
  for (const pin of [primary, alternate]) pin.addEventListener('change', update);
}
function pathTie(parent: HTMLElement) {
  const paper = slip(parent, 'When does a port ID decide?');
  const pairs = readCanopy('crossed', 0).leaves.filter(l => l.received);
  add(paper, 'p', 'In this separate pair of unbundled spans, Cedar hears the same root BID, total root cost and sender BID on both ports.');
  for (const {id, end, report} of pairs) {
    line(paper, shortId(report.from) + ' sends ' + report.senderPortId, id + ' receives · ' + end.protocolPortId + ' · ' + end.role);
  }
  add(paper, 'p', 'A1 sends the lower port ID. C2 wins the path comparison before local port IDs come into play.');
}
function notebook(page: HTMLElement, court: RootCourt) {
  add(page, 'h3', 'Hearings · ' + court.current().label);
  add(page, 'p', instance);
  const records = court.records();
  if (!records.length) add(page, 'p', room.inspection);
  for (const view of records) {
    line(page, view.label, view.first.bid + ' · ' + view.explanation);
  }
  add(page, 'p', 'A root settles the tree. Learned stations on forwarding access ports of Birch can exchange local frames on the same VLAN without visiting Alder.');
  if (court.hints.length) {
    const used = slip(page, 'Hints consulted');
    for (const h of court.hints) {
      const entry = Object.values(room.hearings).find(v => h.hintId === v.id + '-hint-' + h.level);
      if (entry) line(used, entry.label + ' · ' + h.level, entry.hints[h.level - 1]!);
    }
  }
}
function open(panel: HTMLDialogElement, court: RootCourt) {
  const deck = add(panel, 'div', '', 'court-hearing');
  // A wrapped dial value can leave the next key target astride the edge.
  deck.addEventListener('focusin', event => {
    if (event.target instanceof HTMLElement && event.target.matches('button,select,summary')) {
      event.target.scrollIntoView({ block:'nearest', behavior:'instant' });
    }
  });
  function paint() {
    const view = court.current();
    const stamped = court.records().some(v => v.hearing === view.hearing);
    deck.replaceChildren();
    const title = add(deck, 'h3', view.label + ' · ' + instance);
    title.tabIndex = -1;
    const scale = add(deck, 'div', '', 'court-scale');
    const roll = add(scale, 'section', '', 'court-roll');
    add(roll, 'h4', 'Bridge identifiers · BID');
    add(roll, 'p', 'Read the priority field first, then the MAC address. The lower complete ID wins.');
    const list = add(roll, 'dl');
    for (const p of view.plaques) {
      add(list, 'dt', p.name + (p.online ? '' : ' · Offline'));
      const data = add(list, 'dd');
      add(data, 'code', p.bid);
      add(data, 'span', 'Base ' + p.base + ' + VLAN ' + view.vid + ' = ' + p.priority);
    }
    key(roll, view);
    const voting = add(scale, 'section', '', 'court-ballot');
    add(voting, 'h4', 'Weigh the evidence');
    const winner = dial(voting, 'Root bridge', view.plaques.map(p => [p.name, p.name + (p.online ? '' : ' · Offline')]));
    const reason = dial(voting, 'Deciding field', reasons);
    const submit = button(voting, 'Set the weights', () => {
      const result = court.judge(winner.value, reason.value);
      if (!result) return;
      status.textContent = result.message;
      if (result.ok) {
        showRecord();
        stationSound(panel,'scale-tilt');
      }
    }, 'court-set');
    const status = add(voting, 'p', '', 'court-result');
    status.setAttribute('role', 'status');
    const record = add(voting, 'div');
    function showRecord() {
      record.replaceChildren();
      const next = view.hearing === 'intact';
      add(record, 'p', court.proof()
        ? 'Both hearings recorded. The Canopy still needs a prediction and a fresh reply.'
        : 'First hearing recorded. Compare the two survivors next.');
      button(record, next ? 'Hear without Alder' : 'Recall all three', () => {
        if (!court.choose(next ? 'survivors' : 'intact')) return;
        paint();
        deck.querySelector('h3')?.focus();
        panel.scrollTop = 0;
      });
    }
    for (const dial of [winner, reason]) dial.addEventListener('change', () => { status.textContent = ''; });
    if (stamped) { status.textContent = view.explanation; showRecord(); }
    const nav = add(deck, 'div', '', 'court-drawer');
    const hints = slip(nav, 'Ask the Switchmaster for a hint');
    const help = add(hints, 'p');
    help.setAttribute('role', 'status');
    for (const level of [1, 2, 3] as const) {
      button(hints, ['1 · Nudge', '2 · Compare', '3 · Answer'][level - 1]!, () => {
        help.textContent = court.hint(level) ?? '';
      });
    }
    plan(nav, view);
    pathTie(nav);
    submit.setAttribute('aria-description', 'Record a root and the field that settles this election.');
  }
  paint();
}

export function courtInstrument(court: RootCourt) {
  let plates: HTMLButtonElement[] = [];
  function refresh() {
    const view = court.current();
    plates.forEach((el, index) => {
      const p = view.plaques[index]!;
      el.replaceChildren();
      el.dataset['online'] = String(p.online);
      const name = add(el, 'strong', 'Talk to ' + p.name);
      cityKey(el, String(index + 7), name);
      const reading = add(el, 'span', p.online ? 'Bridge ID ' : 'Offline · Bridge ID ');
      add(reading, 'code', p.bid);
      describeIndication(el, reading, 'court-reading-' + index);
    });
  }
  function mountLeaves(stage: HTMLElement, choose: (el: HTMLButtonElement, index: number, label: string) => void) {
    const line = add(stage, 'div', '', 'court-leaves');
    line.setAttribute('role', 'group');
    line.setAttribute('aria-label', 'Speaking leaves');
    plates = court.current().plaques.map((p, i) => button(line, '', el => choose(el, i, p.name), 'court-leaf'));
    refresh();
    return plates;
  }
  return {
    speaker: room.speaker, dialogue: room.dialogue, inspection: room.inspection, portrait,
    objectiveId: room.objectiveId, earned: () => false, dress: courtArtwork, caption: instance,
    prompt: () => court.proof() ? 'Both hearings recorded. Next stop · the Canopy.'
      : court.current().label + ' · Talk 7–9 or weigh the IDs.',
    open: (panel: HTMLDialogElement) => open(panel, court), notebook: (page: HTMLElement) => notebook(page, court),
    leaf: (panel: HTMLDialogElement, index: number, mode: string) => leaf(panel, court.current(), index, mode),
    mountLeaves, refresh,
  };
}

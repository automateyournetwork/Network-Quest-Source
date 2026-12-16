// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { stationSound } from '../presentation/city-sounds';
import item from '../../content/spec002/items/hearing-docket.json';
import type { CityObservation } from '../state/exchange-journal';
import { papers, type DocketReading, type HearingDocket, type Paper } from '../state/hearing-docket';
import type { HintLevel } from '../state/types';
import { docketMark, pressEngraving } from './docket-art';
import portrait from './canopy-switchmaster.svg?url';
import './docket-instrument.css';

function add<K extends keyof HTMLElementTagNameMap>(host: HTMLElement, tag: K, text = '', cls = '') {
  const el = host.ownerDocument.createElement(tag);
  el.className = cls;
  el.textContent = text;
  host.append(el);
  return el;
}
function button(host: HTMLElement, name: string, action: () => void, cls = '') {
  const el = add(host,'button',name,cls);
  el.type = 'button';
  el.onclick = () => {
    if (el.isConnected && !el.closest('[inert],[hidden],dialog:not([open])')) action();
  };
  return el;
}
function fold(host: HTMLElement, name: string) {
  const detail = add(host,'details');
  add(detail,'summary',name);
  return detail;
}
const octets = (value: unknown) => String(value).toUpperCase().split(':').map(pair => pair.split('').join(' ')).join(', ');
const trim = (id: unknown) => String(id).replace(/^spec002:/,'');
const row = (log: HTMLElement, name: string, value: string) => {
  add(log,'dt',name);
  add(log,'dd',value);
};
const stamp = (paper: CityObservation) => 'Attempt ' + paper.attempt + ' · revision ' + paper.configurationRevision + ' · tick ' + paper.tick;
function name(key: Paper, r: DocketReading) {
  if (key !== 'job' || !r.crew) return item.pages[key];
  return r.crew.option === 'span-works' ? item.pages['span-works'] : item.pages['courier-escort'];
}

function ledger(page: HTMLElement, r: DocketReading) {
  if (!r.bells) add(page,'p','At the Brass Address Exchange, start fresh. Predict the first send, the reply and the learned send in one shift.');
  if (!r.span) add(page,'p','File a VLAN 20 swatch at the Dyers. Read both ends at Tagbridge and file that crossing.');
  if (!r.bells || !r.span) return;
  const { cold, reply, warm } = r.bells, { swatch, east } = r.span;
  add(page,'p','The first call rang two bells. The Exchange learned B’s location from the reply. Only B’s bell rang on the next call.');
  const log = add(page,'dl');
  for (const [label, entry] of [['Unknown',cold],['Reply',reply],['Learned',warm]] as const) {
    const ports = entry.fields['observedEgress'] as string[];
    row(log,label, trim(entry.fields['ingressPortId']) + ' → ' + ports.map(trim).join(' and '));
  }
  add(page,'p','Tagbridge carried VLAN 20. East sent one untagged copy to the desk. The office received none.');
  const exact = fold(page,'Exact ports and tag');
  add(exact,'p','A VLAN is a virtual local area network. The tag carries its number across the span.');
  const trace = add(exact,'dl');
  for (const step of [cold,reply,warm]) row(trace,step.stepId,stamp(step));
  row(trace,'Access',trim(swatch.fields['ingressPortId']) + ' → west-span');
  row(trace,'Span','west-span → ' + trim(east.fields['ingressPortId']));
  row(trace,'802.1Q tag',String(east.fields['receivedTag']));
  row(trace,'Landing','east-desk · ' + stamp(east));
}
function letters(page: HTMLElement, r: DocketReading) {
  if (!r.peer || !r.gateway) {
    add(page,'p','At the Seal’s Quay use the ordinary stamp. File a letter to the neighbour and a second letter to a distant address.');
    return;
  }
  add(page,'p','On this quay the neighbour takes the envelope. For a distant address, only the local gateway signs here.');
  const log = add(page,'dl');
  row(log,'Neighbour',String(r.peer.fields['destinationIp']));
  row(log,'Far letter',String(r.gateway.fields['destinationIp']));
  row(log,'Gateway',String(r.gateway.fields['nextHop']));
  const exact = fold(page,'Exact envelopes and receipt times');
  add(exact,'p','MAC means media access control. Read the two digits of each octet together. Commas separate octets.');
  const trace = add(exact,'dl');
  for (const receipt of [r.peer,r.gateway]) {
    row(trace,receipt === r.peer ? 'Peer MAC' : 'Gateway MAC',String(receipt.fields['destination']));
    row(trace,'By octet',octets(receipt.fields['destination']));
    row(trace,trim(receipt.caseId),stamp(receipt));
  }
}
function commission(page: HTMLElement, r: DocketReading) {
  if (!r.crew) return void add(page,'p','The space for a signature is empty. Read both orders in the Canopy and decide where to send the crew.');
  if (!r.job) return void add(page,'p',r.crew.charter.jobNote + ' Use 6 there for the signed paper.');
  const f = r.job.fields;
  const courier = r.crew.option === 'courier-escort';
  add(page,'p',courier
    ? 'The Seal witnessed the handoff at Alder. The receipt proves delivery to this gateway only. The far letter has no distant receipt.'
    : 'The Root Bailiff ordered the replacement. The two sockets without carrier are marked below. The order records no installation.');
  const log = add(page,'dl');
  if (courier) {
    row(log,'Alder',trim(f['receivedAt']));
    row(log,'Gateway MAC',String(f['gateway']));
    row(log,'Letter inside',String(f['letterIp']));
  } else {
    row(log,'Alder',String(f['alder']));
    row(log,'Cedar',String(f['cedar']));
    row(log,'State','Ordered');
  }
  const trace = fold(page,'Commission details');
  add(trace,'p',trim(r.job.roomId) + ' · ' + stamp(r.job));
  if (courier) {
    add(trace,'p','Gateway media access control address by octet · ' + octets(f['gateway']));
    if (Array.isArray(f['via'])) add(trace,'p',f['via'].join(' · '));
  }
  add(trace,'p','Dispatch ' + String(f['dispatchId']));
}
const write = { ports:ledger, address:letters, job:commission };

export function docketInstrument(controller: HearingDocket) {
  let draft: ReturnType<HearingDocket['begin']> | undefined;
  function dismiss() { draft?.cancel(); draft = undefined; }
  function prompt() {
    const r = controller.read();
    if (r?.closed) return 'This hearing is closed. Read the notebook with N.';
    if (r?.earned) return 'Hearing docket bound. N opens your field notebook.';
    return r?.ready ? 'Fit three papers in the press. Close it to release loose sheets.' : 'Inspect the empty clips. N shows the way to your next stamp.';
  }
  function notebook(page: HTMLElement) {
    const r = controller.read();
    if (!r) return;
    add(page,'h3',r.earned ? 'O06 · Hearing docket bound' : 'Hearing docket');
    const log = add(page,'dl');
    for (const key of papers) row(log,name(key,r),r.earned ? 'Bound' : r.ids[key] ? 'Ready' : 'Missing');
    if (r.earned) add(page,'p','One hearing docket · ' + r.crew?.charter.name + '. Open the reader to review the papers.');
  }
  function open(panel: HTMLDialogElement, mode: string) {
    dismiss();
    const tray = controller.begin();
    draft = tray;
    const book = add(panel,'div','','docket-book');
    book.addEventListener('focusin',event => {
      if (event.target instanceof HTMLElement) event.target.scrollIntoView({block:'nearest',behavior:'instant'});
    });
    const index = add(book,'section','','docket-index');
    add(index,'h3','Hall of Echoes');
    const state = add(index,'p','','docket-status');
    state.setAttribute('role','status');
    state.tabIndex = -1;
    const tabs = add(index,'div','','docket-tabs');
    const sheet = add(book,'section','','docket-sheet');
    const support = add(book,'div','','docket-support');
    const help = fold(support,'Ask the Switchmaster');
    const reply = add(help,'p','Choose a hint. Your notebook records each request.');
    reply.setAttribute('role','status');
    for (const [i,card] of item.hints.entries()) button(help,card.name,() => {
      const text = controller.hint(i+1 as HintLevel);
      if (text) reply.textContent = text;
    });
    function show(key: Paper, focus = false) {
      const r = controller.read();
      if (!r || tray !== draft) return;
      tabs.replaceChildren();
      sheet.replaceChildren();
      const pinned = papers.filter(k => tray.has(k));
      state.textContent = r.earned ? 'O06 · Hearing docket bound' : r.closed ? 'Hearing closed'
        : pinned.length + ' of 3 in press · ' + (r.crew?.charter.name ?? 'Awaiting a crew');
      for (const k of papers) {
        const label = name(k,r);
        const tab = button(tabs,'',() => show(k,true),'docket-tab');
        tab.setAttribute('aria-label',label);
        tab.setAttribute('aria-pressed',String(k === key));
        const tag = r.earned ? 'Bound' : tray.has(k) ? 'In press' : r.ids[k] ? 'Read' : 'Missing';
        tab.setAttribute('aria-description',tag);
        if (mode !== 'text') tab.append(docketMark(panel.ownerDocument,k,r.crew?.option === 'courier-escort'));
        add(tab,'span',label).dataset['state'] = tag;
      }
      const heading = add(sheet,'h3',name(key,r));
      heading.tabIndex = -1;
      if (r.earned && !r.ids[key]) add(sheet,'p','The Hall lists this paper as bound. The detailed reading was not retained in this record.');
      else write[key](sheet,r);
      if (r.earned) add(sheet,'strong','Bound · ' + r.crew?.charter.name,'docket-seal');
      else if (!r.closed) {
        if (pinned.length === papers.length) {
          if (r.ready) button(sheet,'Bind hearing docket',() => {
            if (!tray.bind()) return;
            show(key);
            // A single page at large text can fill a whole screen. Put the
            // outcome in view, even when the final paper was several screens down.
            state.focus({ preventScroll:true });
            state.scrollIntoView({block:'center',behavior:'instant'});
          },'docket-bind');
          else add(sheet,'p','You still need all five stamps and a signed dispatch. See N for directions.');
        } else if (r.ids[key] && !tray.has(key)) {
          button(sheet,'Set in press',() => {
            if (tray.pin(key)) show(papers.find(k => !tray.has(k)) ?? key,true);
          },'docket-bind');
        } else if (tray.has(key)) add(sheet,'p','This sheet is in the press. Choose another.');
      }
      if (focus) {
        if (key === 'job' && r.ids.job) stationSound(panel,'docket-slide');
        if (key === 'address' && r.ids.address) stationSound(panel,'parcel-twine');
        heading.focus({ preventScroll:true });
        heading.scrollIntoView({ block:'nearest' });
      }
    }
    show('ports');
  }
  return { speaker:item.speaker,
    get dialogue() { return controller.read()?.earned ? item.boundDialogue : item.dialogue; },
    portrait, objectiveId:item.objectiveId, inspection:item.inspection,
    earned:() => !!controller.read()?.earned, dress(art: HTMLElement) {
      art.append(pressEngraving(art.ownerDocument));
      const image = add(art,'img','','docket-keeper');
      image.alt = '';
      image.dataset['cityPortrait'] = '';
      image.onerror = () => { image.hidden = true; };
      image.onload = () => { image.hidden = false; };
      image.src = portrait;
    },
    prompt, open, notebook, dismiss };
}

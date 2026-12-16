// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { stationSound } from '../presentation/city-sounds';
import room from '../../content/spec002/rooms/C05.json';
import { jackVid, type DyeRack } from '../domain/district-dyers';
import type { DyersBench } from '../state/dyers';
import type { CityObservation } from '../state/exchange-journal';
import type { HintLevel } from '../state/types';
import { dyersArtwork, fittedLead } from './dyers-etching';
import portrait from './district-dyer.svg?url&no-inline';
import './dyers.css';
import { phoneBench } from './phone-bench';

function put<K extends keyof HTMLElementTagNameMap>(host: HTMLElement, tag: K, text = '', cls = '') {
  const node = host.ownerDocument.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  host.append(node);
  return node;
}
function key(host: HTMLElement, caption: string, act: () => void, cls = '') {
  const control = put(host,'button',caption,cls);
  control.type = 'button';
  control.onclick = () => { if (control.isConnected && control.closest('dialog[open]')) act(); };
  return control;
}
function flap(host: HTMLElement, caption: string) {
  const fold = put(host,'details','','dyers-fold');
  put(fold,'summary',caption);
  return fold;
}
function line(host: HTMLElement, name: string, value: unknown) {
  const row = put(host,'p');
  put(row,'strong',name + ' ');
  put(row,'span',String(value));
}
const local = (v: unknown) => String(v).replace(/^spec002:/,'');
const spoken = (n: number) => n === 20 ? 'twenty' : 'ten';
const mark = (n: number) => (n === 20 ? '◆ ' : '☀ ') + n;
function caption(rack: DyeRack) {
  return 'West desk, ' + spoken(jackVid(rack,'desk')) + '. Spare socket, ' + spoken(jackVid(rack,'office'))
    + '. The lead is on ' + (rack.lead === 'desk' ? 'the desk' : 'the spare') + '.';
}

function describeFields(host: HTMLElement, fields: CityObservation['fields']) {
  const page = flap(host,'Letter, MAC octets and key');
  const list = put(page,'ol');
  for (const name of ['destination','source']) {
    const address = fields[name];
    if (typeof address !== 'string') continue;
    const item = put(list,'li',name === 'destination' ? 'Destination MAC ' : 'Source MAC ');
    put(item,'code',address);
    put(item,'p',address.toUpperCase().split(':').map(v => v.split('').join(' ')).join(', '));
  }
  put(list,'li','EtherType ' + fields['etherType'] + ' · IPv4');
  put(list,'li','Packet in order · ' + fields['packet']);
  put(list,'li','Padding · 6 zero octets');
  put(list,'li','FCS · ' + fields['accessFcs']);
  line(page,'VLAN','Virtual local area network. Each district is a broadcast domain. Ordinary bridging keeps the groups separate.');
  line(page,'VID','VLAN identifier. Here the keys set the access VID for an untagged letter.');
  line(page,'MAC','Media access control. Each address above has six octets. Read both digits between commas.');
  line(page,'IPv4','Internet Protocol version 4. The bridges do not route the letter.');
  line(page,'FCS','Frame check sequence. The span carries a different envelope and a new check.');
}
function counters(host: HTMLElement, f: CityObservation['fields']) {
  const table = put(host,'table','','dyers-counters');
  table.setAttribute('role','table');
  put(table,'caption','Outgoing copies on station links');
  const top = put(put(table,'thead'),'tr');
  for (const s of ['Link','West','East']) put(top,'th',s).scope = 'col';
  const body = put(table,'tbody');
  for (const [label,suffix] of [['Desk','Desk'],['Office','Office'],['Registry','Registry']] as const) {
    const row = put(body,'tr');
    put(row,'th',label).scope = 'row';
    for (const side of ['West','East']) {
      const cell = put(row,'td');
      put(cell,'span',side + ' ','dyers-side').setAttribute('aria-hidden','true');
      put(cell,'span',String(f[side.toLowerCase() + suffix]));
    }
  }
  // Preserve native table semantics when the narrow view stacks each cell.
  for (const el of table.querySelectorAll('tbody,tr,td,th')) {
    const role = el.tagName === 'TR' ? 'row' : el.tagName === 'TD' ? 'cell'
      : el.tagName === 'TH' ? (el.getAttribute('scope') === 'row' ? 'rowheader' : 'columnheader') : 'rowgroup';
    el.setAttribute('role',role);
  }
}
function readWires(host: HTMLElement, f: CityObservation['fields']) {
  const fold = flap(host,'Follow the letter');
  const steps = [
    ['1 · West accepts',local(f['ingressPortId']) + ' · ' + f['accessOctets'] + ' octets, untagged. West learns the source on this jack in VLAN ' + f['admitVid'] + '.'],
    ['2 · West sends','The destination is unknown. Only west-span can take a copy. ' + f['spanOctets'] + ' octets · tag ' + f['spanTag'] + ' · FCS ' + f['spanFcs'] + '.'],
    ['3 · East accepts','East reads the span copy and learns the source on east-span in VLAN ' + f['eastVid'] + '. Its table also started empty.'],
    ['4 · East sends',local(f['eastEgress']) + ' · ' + f['outputOctets'] + ' octets, untagged. EtherType ' + f['outputType'] + ' · FCS ' + f['outputFcs'] + '. No reply was measured.'],
  ] as const;
  const reading = put(fold,'div');
  reading.setAttribute('role','status');
  let i = 0;
  const row = put(fold,'div','','dyers-row');
  const rewind = key(row,'Replay',() => show(0));
  const previous = key(row,'Back',() => show(i-1));
  const next = key(row,'Step',() => show(i+1));
  const end = key(row,'Skip to end',() => show(steps.length-1));
  function show(at: number) {
    i = at;
    const [name,words] = steps[at]!;
    reading.replaceChildren();
    line(reading,name,words);
    const old = host.ownerDocument.activeElement;
    previous.disabled = i === 0;
    next.disabled = end.disabled = i === steps.length-1;
    if (previous.disabled && old === previous) next.focus();
    if (end.disabled && (old === end || old === next)) rewind.focus();
  }
  show(0);
  put(fold,'p','Step when ready. The counters above keep their original readings.');
}
function notebook(page: HTMLElement, bench: DyersBench, earned: boolean) {
  const proof = bench.proof();
  const history = bench.history;
  put(page,'h3','Dyer’s swatches');
  put(page,'p',earned ? 'O04 already stamped. Practice stays open.' : proof
    ? 'Filed at ' + local(proof.ingressPortId) + ' · check the trunk at Tagbridge.' : 'Read both east counts on a fresh send.');
  if (bench.hints.length) line(page,'Hints used',bench.hints.map(h => room.hints[h.level-1]!.name).join(', '));
  if (!history.length) return;
  const label = put(page,'label','Turn to ');
  const dial = put(label,'select','','dyers-history');
  dial.setAttribute('aria-label','Turn to');
  for (const [i,e] of history.entries()) put(dial,'option',String(i+1) + (e.stepId === 'count-links' ? ' · Send' : ' · Rack')).value = String(i);
  const body = put(page,'div');
  function show(e: CityObservation) {
    body.replaceChildren();
    put(body,'p','Attempt ' + e.attempt + ' · rack ' + e.configurationRevision + ' · ' + (e.stale ? 'Stale · ' + e.staleReason : 'Current'));
    const f = e.fields;
    line(body,'Lead',f['lead'] === 'office' ? 'west-office' : 'west-desk');
    line(body,'VLAN 20 socket','west-' + f['twenty']);
    put(body,'p',e.result);
    if (e.stepId !== 'count-links' || typeof f['source'] !== 'string') return;
    if (f['filedDesk'] === 1 && f['filedOffice'] === 0) put(body,'strong','Filed swatch');
    const more = flap(body,'Inspect this swatch');
    counters(more,f);
    readWires(more,f);
    describeFields(more,f);
  }
  dial.onchange = () => show(history[dial.selectedIndex]!);
  dial.selectedIndex = history.length-1;
  show(history.at(-1)!);
}

function open(panel: HTMLDialogElement, bench: DyersBench, mode: string, earned: boolean, meetFinch: () => void) {
  const base = put(panel,'div','','dyers-bench');
  const message = put(base,'p','','dyers-result');
  message.setAttribute('role','status');
  message.setAttribute('aria-atomic','true');
  const spread = put(base,'div','','dyers-spread');
  const west = put(spread,'section','','dyers-rack');
  put(west,'h3','West · paired access keys');
  const lead = put(west,'div','','dyers-lead');
  const plate = put(west,'div','','dyers-plate');
  const tools = put(west,'div','','dyers-row');
  key(tools,'Swap assignments',() => {
    if (bench.adjust('keys')) stationSound(panel,'dye-splash');
    refresh();
  });
  key(tools,'Move lead',() => {
    if (bench.adjust('lead') && bench.view.rack.lead === 'office') stationSound(panel,'socket-clack');
    refresh();
  });
  const voice = put(west,'p','','dyers-voice');
  voice.setAttribute('role','status');
  voice.setAttribute('aria-label','Gatekeeper’s reading');
  voice.setAttribute('aria-atomic','true');
  const read = () => {
    const words = '“' + caption(bench.view.rack) + '”';
    voice.replaceChildren(panel.ownerDocument.createTextNode(words));
  };
  key(west,'Send letter', () => { bench.send(); refresh(); focusReceipt(); },'dyers-send');
  const foot = put(west,'div','','dyers-foot');
  key(foot,'Repeat numbers',read);
  phoneBench(panel,base,foot,mode,meetFinch);
  const help = flap(foot,'Ask for a hint');
  const hints = put(help,'div','','dyers-row');
  const tip = put(help,'p');
  tip.setAttribute('role','status');
  for (const level of [1,2,3] as HintLevel[]) {
    key(hints,room.hints[level-1]!.name,() => { tip.textContent = bench.hint(level) ?? ''; });
  }
  const receipt = put(spread,'section','','dyers-sheet');
  receipt.setAttribute('aria-label','East counters');
  function focusReceipt() {
    const target = receipt.querySelector<HTMLElement>('.dyers-filed') ?? receipt.querySelector('h3')!;
    target.tabIndex = -1;
    target.focus({ preventScroll:true });
    const fits = panel.scrollHeight <= panel.clientHeight + 1;
    target.scrollIntoView({ block:fits ? 'nearest' : 'start',behavior:'instant' });
  }
  function count(host: HTMLElement, name: string) {
    const label = put(host,'label',name);
    const select = put(label,'select');
    select.setAttribute('aria-label',name);
    for (const value of ['','0','1','2']) put(select,'option',value || '—').value = value;
    return select;
  }
  function refresh() {
    const { rack, sample, filed, message:words } = bench.view;
    message.textContent = (earned ? 'O04 held · Practice · ' : '') + words;
    lead.replaceChildren();
    if (mode !== 'text') fittedLead(lead,rack);
    plate.replaceChildren();
    for (const jack of ['desk','office'] as const) {
      const label = put(plate,'p');
      put(label,'strong',jack === 'desk' ? 'Desk' : 'Spare');
      put(label,'span',mark(jackVid(rack,jack)));
      put(label,'span',rack.lead === jack ? '● Lead' : '○ Free');
    }
    read();
    receipt.replaceChildren();
    put(receipt,'h3','East · swatch ledger');
    if (!sample) {
      put(receipt,'p','A district is a virtual local area network (VLAN). Each forms its own broadcast domain.');
      put(receipt,'p','A fresh test starts with both switch tables empty. All links are up.');
      put(receipt,'p','Get a copy to the desk in 20. Leave the office in 10 and the registry in 99 clear.');
      put(receipt,'p','Each key assigns a west jack to one VLAN. The spare is marked west-office.');
      const plan = put(receipt,'div','','dyers-swatch');
      put(plan,'strong','◆ 20 · Desk');
      put(plan,'strong','☀ 10 · Office');
      put(receipt,'p','The incoming letter has no tag. The plugged socket sets its VLAN.');
      put(receipt,'p','Try the original wiring first. Compare the counters after a change.');
      return;
    }
    const f = sample.fields;
    line(receipt,local(f.ingressPortId) + ' → VLAN ' + f.admitVid,'· untagged at both edges');
    counters(receipt,f);
    put(receipt,'p','East desk 20 · office 10 · registry 99. Host acceptance and reply are unknown.');
    if (!filed) {
      const row = put(receipt,'div','','dyers-row dyers-counts');
      const desk = count(row,'East desk'), office = count(row,'East office');
      key(row,'File swatch', () => {
        if (bench.file(desk.value,office.value)) {
          refresh();
          focusReceipt();
        } else {
          message.textContent = bench.view.message;
          result.textContent = bench.view.message;
          result.scrollIntoView({block:'nearest'});
        }
      });
      const result = put(receipt,'p','','dyers-error');
    } else put(receipt,'p',earned ? '✓ Practice filed · O04 stays stamped.' :
      '✓ Swatch filed · Next, inspect both ends of the trunk at Tagbridge.','dyers-filed');
    const reference = put(receipt,'div','','dyers-reference');
    readWires(reference,f);
    describeFields(reference,f);
  }
  refresh();
}

export function dyersInstrument(bench: DyersBench, completed: readonly string[], meetFinch: () => void) {
  const earned = completed.includes(room.objectiveId);
  return {
    speaker:room.speaker, dialogue:room.dialogue, inspection:room.inspection,
    portrait, objectiveId:room.objectiveId, earned:() => earned, dress:dyersArtwork,
    prompt:() => earned ? 'O04 stamped. Use the rack for practice.' : bench.proof() ? 'Swatch filed. Check the trunk at Tagbridge.' : 'Press 5 to test the desk and the spare socket.',
    open:(panel:HTMLDialogElement,mode:string) => open(panel,bench,mode,earned,meetFinch),
    notebook:(page:HTMLElement) => notebook(page,bench,earned),
  };
}

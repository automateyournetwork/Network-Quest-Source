// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import quest from '../../content/spec002/quests/neighbor-delivery.json';
import type { Delivery } from '../domain/neighbor-delivery';
import { directions, type NeighborDelivery } from '../state/neighbor-delivery';
import { residents } from '../state/city-companions';
import { addCameo } from './resident-portraits';
import { benchParts } from './exchange-instruments';
import { letterMark, timeGlass } from './delivery-engraving';
import './delivery-instrument.css';

const keeper = residents.find(person => person.id === quest.speakerId)!;
const ads = Object.entries(quest.records);
const count = (desk: NeighborDelivery) => desk.filed.length + ' of ' + quest.cases.length + ' stamped';

function lever(doc: Document, name: string, choices: [string,string][], blank = true) {
  const { element } = benchParts(doc);
  const label = element('label','','post-lever'), select = element('select'), echo = element('span','','post-echo');
  select.setAttribute('aria-label',name);
  echo.setAttribute('aria-hidden','true');
  if (blank) choices.unshift(['','Choose…']);
  for (const [id,caption] of choices) {
    const option = element('option',caption);
    option.value = id;
    select.append(option);
  }
  label.append(element('span',name),select,echo);
  const print = () => { echo.textContent = select.selectedOptions[0]?.textContent ?? ''; };
  select.addEventListener('change',print);
  function set(value: string) { select.value = value; print(); }
  return { label, select, set };
}

function inspect(book: HTMLElement, manual: HTMLElement, card: Delivery, mode: string) {
  const doc = book.ownerDocument, { element } = benchParts(doc);
  const heading = element('h3','Exchange · second ' + card.atSec + ' · clock paused');
  book.replaceChildren(heading);
  manual.replaceChildren(element('summary','Read the field guide'),
    element('p','Link Layer Discovery Protocol (LLDP) and Cisco Discovery Protocol (CDP) advertise directly connected neighbors. Each arrow points toward the observer.'),
    element('p','Age is the time since reception. At its lifetime the advertisement expires. These independent snapshots keep expired lines for comparison. Their clock is stopped.'),
    element('p','An advertisement cannot confirm a frame arrived. Silence alone cannot prove cable removal. These practice ports are separate from the five Exchange doors.'),
    element('h3','Engineer view · Cisco Catalyst example'));
  for (const row of card.readings) {
    const strip = element('div','','post-strip');
    const endpoints = element('div','','post-endpoints');
    endpoints.append(element('strong', 'Local · ' + row.localPort), element('b', '← ' + row.protocol),
      element('strong', 'Remote · ' + row.neighborId + ' ' + row.remotePort));
    strip.append(endpoints);
    if (mode === 'illustrated') strip.append(timeGlass(doc,row));
    strip.append(element('p','Received at ' + row.lastReceivedSec + ' s · lifetime ' + row.holdSecAtReceipt + ' s'),
      element('p','Age ' + row.ageSec + ' s · ' + row.remainingSec + ' s left · ' + (row.remainingSec ? '◷ Current' : '× Expired'), 'post-life'));
    book.append(strip);
    manual.append(element('p','show ' + row.protocol.toLowerCase() + ' neighbors · Exchange · ' + row.localPort + ' · second ' + card.atSec),
      element('p',row.remainingSec
        ? 'Neighbor ID ' + row.neighborId + ' · remote port ' + row.remotePort + ' · hold time ' + row.remainingSec + ' s.'
        : 'Entry aged out. Only the history above retains it.'));
  }
  if (!card.readings.length) {
    book.append(element('p','Empty register · No advertisements on this page.','post-empty'));
    manual.append(element('p','No records on the supplied Exchange page at second ' + card.atSec + '.'));
  }
}

export function deliveryNotebook(parent: HTMLElement, desk: NeighborDelivery) {
  const { element } = benchParts(parent.ownerDocument);
  const page = element('div','','post-notes');
  page.setAttribute('role','region');
  page.setAttribute('aria-label','Delivery notes');
  page.tabIndex = 0;
  parent.append(page);
  page.append(element('h3','Neighbor delivery · D'),element('p','Optional · ' + count(desk)));
  for (const card of desk.filed) {
    const old = card.readings.find(r => !r.remainingSec);
    page.append(element('p',card.parcel + ' · ' + card.target + ' at ' + card.atSec + ' s. ' +
      (old ? old.localPort + ' expired. ' : '') + directions(card)));
  }
  if (desk.filed.length) page.append(element('p','Each lead comes from an advertisement. Frame receipt and cable removal are unverified.'));
  const hints = desk.hints;
  if (hints.length) {
    const list = element('ol');
    for (const h of hints) {
      const card = quest.cases.find(c => h.hintId === 'spec002:' + c.id + '-hint-' + h.level);
      list.append(element('li',(card?.parcel ?? h.hintId) + ' · ' + ['Method','Worked step','Solution'][h.level-1] + ' · attempt ' + h.attempt));
    }
    page.append(element('h4','Delivery assistance'),list);
  }
}

export function deliveryDesk(doc: Document, desk: NeighborDelivery, mode: string) {
  const { element, button, update } = benchParts(doc);
  const left = element('div','','post-log'), right = element('div','','post-press');
  const slips = lever(doc,'Delivery slip',quest.cases.map((c,i) => [c.id, (i+1) + ' · ' + c.target + ' · ' + c.parcel]),false);
  const book = element('section','','post-book'), guide = element('details');
  book.setAttribute('aria-live','polite');
  book.setAttribute('aria-atomic','true');
  left.append(slips.label,book,guide);
  const speaker = element('div','','post-keeper'), words = element('div'), speech = element('p');
  if (mode !== 'text') addCameo(speaker,keeper);
  words.append(element('h3',keeper.name),speech);
  speaker.append(words);
  const parcel = element('div','','post-parcel'), address = element('strong');
  if (mode === 'illustrated') parcel.append(letterMark(doc));
  const wax = element('span','','post-seal');
  parcel.append(address,wax);
  const expired = lever(doc,'Expired lead',[['none','None'],...ads.map(([key,row]):[string,string] => [key,row.localPort])]);
  const local = lever(doc,'Exchange port',[...ads.map(([,row]):[string,string] => [row.localPort,row.localPort]),['hold','Hold at Exchange']]);
  const remote = lever(doc,'Neighbor port', ads.map(([,row]) => [row.remotePort,row.remotePort]));
  const reason = lever(doc,'Reason to hold',[['insufficient-evidence','Insufficient evidence'],['cable-removed','Cable removed'],['delivered','Already delivered']]);
  const comment = update('Delivery result'), progress = element('strong'), controls = element('div','','post-stamps');
  comment.className = 'post-feedback';
  const help = element('div','','post-help');
  const active = () => !!right.closest('dialog[open]') && right.isConnected && !right.closest('[inert],[hidden]');
  function reset() {
    comment.textContent = '';
    remote.label.hidden = local.select.value === 'hold';
    reason.label.hidden = !remote.label.hidden;
  }
  local.select.onchange = () => { remote.set(''); reason.set(''); reset(); };
  for (const control of [expired,remote,reason]) control.select.onchange = reset;
  function load() {
    const card = desk.current;
    if (!card) {
      left.replaceChildren(element('p','The post ledger is damaged. The Bellringer needs a corrected page. Nothing was stamped.'));
      right.hidden = true;
      return;
    }
    slips.set(card.id);
    inspect(book,guide,card,mode);
    speech.textContent = '“' + card.speech + '”';
    address.textContent = 'To ' + card.target + ' · ' + card.parcel;
    for (const control of [expired,local,remote,reason]) control.set('');
    reset();
    progress.textContent = count(desk);
    const stamped = desk.filed.some(c => c.id === card.id);
    wax.textContent = stamped ? (card.lead ? 'Lead' : 'Hold') : '';
    comment.textContent = stamped ? '✓ Already stamped. You can try it again.'
      : 'Set aside any expired lead. Match both ports or hold for a fresh report.';
    help.replaceChildren();
    let parent: HTMLElement = help;
    for (const level of [1,2,3] as const) {
      const fold = element('details'), answer = element('p');
      fold.append(element('summary',['Ask for a hint','Worked step','Read the solution'][level-1]),answer);
      fold.ontoggle = () => {
        if (fold.open && active() && fold.isConnected) answer.textContent = desk.hint(level) ?? '';
      };
      parent.append(fold);
      parent = fold;
    }
  }
  slips.select.onchange = () => { if (active() && desk.select(slips.select.value)) load(); };
  const stamp = button('Stamp slip',() => {
    if (!active()) return;
    const result = desk.stamp({ expired:expired.select.value, local:local.select.value,
      remote:local.select.value === 'hold' ? reason.select.value : remote.select.value });
    if (!result) return;
    progress.textContent = count(desk);
    if (result.ok) wax.textContent = desk.current?.lead ? 'Lead' : 'Hold';
    comment.textContent = (result.ok ? '✓ Stamped · ' : 'Try again · ') + result.message;
    if (result.ok) comment.append(desk.current?.lead ? ' Lead only. No frame receipt.' : ' Cable status unknown.');
    if (result.ok && desk.filed.length === quest.cases.length) comment.append(' All five sorted! The runner takes two labels and leaves three parcels on hold.');
    comment.scrollIntoView({ block:'nearest' });
  });
  const next = button('Next slip',() => {
    const index = (slips.select.selectedIndex+1) % quest.cases.length;
    if (!active() || !desk.select(quest.cases[index]!.id)) return;
    load();
    slips.select.focus();
    left.closest('dialog')!.scrollTop = 0;
  });
  controls.append(stamp,next,progress);
  right.append(speaker,parcel,expired.label,local.label,remote.label,reason.label,controls,comment,help);
  load();
  return [left,right];
}

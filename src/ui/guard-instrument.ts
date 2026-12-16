// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import deck from '../../content/spec002/exhibits/guard-reports.json';
import { readWatch, reports, type WatchReport } from '../domain/guard-reports';
import { residents } from '../state/city-companions';
import { addCameo } from './resident-portraits';
import { recorder } from './guard-recorder';
import './guard-instrument.css';

const inspector = residents.find(person => person.id === deck.speakerId)!;

function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = '', cls = '') {
  const node = parent.ownerDocument.createElement(tag);
  node.className = cls;
  node.textContent = text;
  parent.append(node);
  return node;
}

function lever(parent: HTMLElement, caption: string, options: Record<string,string>, empty = true) {
  const label = add(parent, 'label', '', 'watch-lever');
  add(label, 'span', caption);
  const select = add(label, 'select');
  select.setAttribute('aria-label', caption);
  if (empty) add(select, 'option', 'Choose…').value = '';
  for (const [id, text] of Object.entries(options)) add(select, 'option', text).value = id;
  // A native select clips its face on the narrowest screens. Keep the full
  // selection in ordinary reflowing type on those layouts.
  const echo = add(label, 'span', '', 'watch-echo');
  echo.setAttribute('aria-hidden','true');
  const print = () => { echo.textContent = options[select.value] ?? ''; };
  select.addEventListener('change',print);
  return { select, print };
}

function markings({ event }: WatchReport) {
  if ('ingressBpdus' in event) return 'Incoming BPDUs · ' + event.ingressBpdus;
  if ('receivedRootPriorityWithVid' in event) {
    return 'Root priority with VLAN · local ' + event.localRootPriorityWithVid + ' · received ' + event.receivedRootPriorityWithVid;
  }
  if ('receiveInfoExpired' in event) return event.receiveInfoExpired ? '× Peer report expired' : '✓ Peer report refreshed';
  return 'Ⅱ Discarding · log missing';
}

function showRecord(page: HTMLElement, row: WatchReport, mode: string) {
  const { port, event } = row;
  page.replaceChildren();
  const name = deck.observer + ' · ' + port.localPort + ' · VLAN ' + deck.vid;
  add(page,'h3',name);
  if (mode === 'illustrated') recorder(page, row);
  const readings = add(page,'dl');
  const line = (field: string, reading: string) => {
    add(readings,'dt',field);
    add(readings,'dd',reading);
  };
  line('Initial role',port.beforeRole ?? 'Missing');
  line('PortFast',port.portFast === null ? 'Missing' : port.portFast ? 'On' : 'Off');
  line('Protection',deck.features[port.protection as keyof typeof deck.features] ?? 'Missing');
  line('Carrier on slip','● Link up');
  add(page,'p',markings(row),'watch-mark');
  if (event.kind === 'wire-receipt' && port.portFast) add(page,'p','The edge had already begun forwarding.');
  add(page,'p',event.report);
}

function legend(parent: HTMLElement) {
  const paper = add(parent,'details');
  add(paper,'summary','Read the watch manual');
  add(paper,'p','The Court uses Cisco Rapid Per-VLAN Spanning Tree Plus (Rapid PVST+). These ten reports are separate cases on virtual local area network (VLAN) 10, each over a full-duplex copper link.');
  add(paper,'p','Bridges exchange Bridge Protocol Data Units (BPDUs) to build the Spanning Tree Protocol (STP) tree. The copy on a wire tells you what arrived there. Read the local settings to learn what the bridge did.');
  add(paper,'p','Host edges start at link-up. PortFast lets them forward promptly while STP remains active. BPDU Guard can error-disable the entire protected interface on receipt. A global default BPDU Filter depends on operational edge status. An interface filter suppresses BPDU exchange in both directions.');
  add(paper,'p','The other ports start settled. A lower root priority component wins. Root Guard can block a superior claim on a designated port. Loop Guard can keep an alternate from forwarding after expected reports expire. Both inconsistencies here apply to one VLAN.');
  add(paper,'p','The lamp shows carrier. None of these reports confirms a reply.');
}

/** Practice belongs to this visit. Reading a copy at the Ferry never moves the
 * Inspector from the Hall or changes the Court, the capstans or a campaign. */
export function guardDesk() {
  const filed = new Set<string>();
  let index = 0;
  const tally = () => filed.size + ' of ' + reports.length + ' filed this visit';
  function notebook(page: HTMLElement) {
    add(page,'h3','Inspector’s guard files · G');
    add(page,'p',tally() + '. The Ferry keeps these practice copies until you leave.');
    const list = add(page,'ul');
    for (const report of reports) {
      if (!filed.has(report.id)) continue;
      const { finding, residual } = readWatch(report);
      add(list,'li',report.title + ' · ' + deck.findings[finding] + ' · ' + deck.residuals[residual]);
    }
  }

  function open(panel: HTMLElement, mode: string) {
    const desk = add(panel,'div','','watch-desk');
    const left = add(desk,'div','','watch-roll');
    const options = Object.fromEntries(reports.map((r,i) => [r.id,(i + 1) + ' · ' + r.title]));
    const report = lever(left,'Report',options,false);
    const sheet = add(left,'section','','watch-sheet');
    sheet.setAttribute('aria-live','polite');
    sheet.setAttribute('aria-atomic','true');
    legend(left);
    const right = add(desk,'div','','watch-stamp');
    const portrait = add(right,'div','','watch-speaker');
    if (mode !== 'text') addCameo(portrait, inspector);
    const speech = add(portrait,'div');
    add(speech,'h3',inspector.name);
    add(speech,'p','“The Court sent ten slips downriver. Read the settings first. What happened here, and what should I do next?”');
    const finding = lever(right,'Finding',deck.findings);
    const residual = lever(right,'Port state',deck.residuals);
    const response = lever(right,'Desk response',deck.actions);
    const advice = add(right,'p','','watch-action');
    advice.setAttribute('aria-live','polite');
    const buttons = add(right,'div','','watch-handle');
    const submit = add(buttons,'button','File report');
    submit.type = 'button';
    const next = add(buttons,'button','Next report');
    next.type = 'button';
    const count = add(buttons,'strong');
    const comment = add(right,'p','','watch-feedback');
    comment.setAttribute('role','status');
    const hint = add(right,'details');
    add(hint,'summary','Ask the Inspector');
    const clue = add(hint,'p');
    const key = add(hint,'details');
    add(key,'summary','Read the solution');
    const why = add(key,'p');

    function ready() {
      const selected = deck.responses[response.select.value as keyof typeof deck.responses];
      advice.textContent = selected ?? 'Choose a response to read the full instruction.';
      comment.textContent = '';
    }
    for (const input of [finding,residual,response]) input.select.onchange = ready;
    function load() {
      const current = reports[index]!;
      report.select.selectedIndex = index;
      report.print();
      showRecord(sheet,current,mode);
      const answer = readWatch(current);
      const sealed = filed.has(current.id);
      for (const lever of [finding,residual,response]) {
        lever.select.selectedIndex = 0;
        lever.print();
      }
      ready();
      count.textContent = tally();
      comment.textContent = sealed ? '✓ Already filed. Try the evidence again.' : 'Optional practice · Copies stay until you leave the Ferry.';
      hint.open = key.open = false;
      clue.textContent = deck.clues[answer.finding];
      why.textContent = [deck.findings[answer.finding],deck.residuals[answer.residual],deck.actions[answer.response]].join(' · ')
        + '. ' + deck.reasons[answer.finding] + ' ' + deck.responses[answer.response];
    }
    report.select.onchange = () => {
      index = report.select.selectedIndex;
      load();
    };
    next.onclick = () => {
      index = (index + 1) % reports.length;
      load();
      report.select.focus();
      panel.scrollTop = 0;
    };
    submit.onclick = () => {
      if (!submit.isConnected || submit.closest('[inert],[hidden],dialog:not([open])')) return;
      const current = reports[index]!;
      const answer = readWatch(current);
      const fields = [
        [finding,answer.finding,'finding'],
        [residual,answer.residual,'port state'],
        [response,answer.response,'desk response'],
      ] as const;
      const missed = fields.find(([control, value]) => control.select.value !== value);
      if (missed) {
        const [control,,name] = missed;
        comment.textContent = control.select.value
          ? 'Try again · Check the ' + name + '. ' + deck.clues[answer.finding]
          : 'Choose a ' + name + ' before filing.';
      } else {
        filed.add(current.id);
        count.textContent = tally();
        comment.textContent = '✓ Filed · ' + deck.reasons[answer.finding] + (filed.size === reports.length
          ? ' All ten reports are in the notebook for this visit.' : '');
      }
      if (panel.scrollHeight > panel.clientHeight) submit.scrollIntoView({ block:'start' });
    };
    load();
  }
  return { open, notebook };
}

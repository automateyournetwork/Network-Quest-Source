// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { stationSound } from '../presentation/city-sounds';
import exhibit from '../../content/spec002/exhibits/voice-port.json';
import { sendPhoneLetter, type PhoneLetter, type PhoneReading } from '../domain/voice-port';
import { residents } from '../state/city-companions';
import { addCameo } from './resident-portraits';
import plate from './phone-engraving.svg?url&no-inline';
import './phone-bench.css';

function add<K extends keyof HTMLElementTagNameMap>(host: HTMLElement, tag: K, words = '', style = '') {
  const el = host.ownerDocument.createElement(tag);
  el.textContent = words;
  el.className = style;
  host.append(el);
  // A native dialog can leave the bottom of a tab stop under its rim.
  if (tag === 'button' || tag === 'summary' || tag === 'select') {
    el.onfocus = () => el.scrollIntoView({ block:'nearest', behavior:'instant' });
  }
  return el;
}
function lever(host: HTMLElement, words: string, act: () => void, style = '') {
  const el = add(host,'button',words,style);
  el.type = 'button';
  el.onclick = () => {
    if (el.isConnected && el.closest('dialog[open]') && !el.closest('[hidden],[inert]')) act();
  };
  return el;
}
function flap(host: HTMLElement, title: string) {
  const fold = add(host,'details');
  add(fold,'summary',title);
  return fold;
}
const wire = (tap: PhoneReading['office']) => tap.frame.tag ? 'Tagged VID ' + tap.frame.vid : 'Untagged';
const local = (value: string) => value.replace(/^spec002:/,'');
function portrait(host: HTMLElement, illustrated: boolean, encounter: () => void) {
  const bird = residents.find(r => r.id === exhibit.speaker)!;
  const fold = flap(host,'Ask the Voice Finch');
  const speech = add(fold,'div','','phone-finch');
  if (illustrated) addCameo(speech,bird);
  const script = add(speech,'div');
  add(script,'strong',bird.name);
  add(script,'p','“' + bird.dialogue + '”');
  add(script,'p',bird.note + ' Other jacks can have different rules.');
  // Native toggle notifications can coalesce an immediate open and close.
  // Keyboard and pointer activation both click the summary before it opens.
  fold.querySelector('summary')!.onclick = event => {
    if (!event.defaultPrevented && !fold.open && fold.isConnected &&
        fold.closest('dialog[open]') && !fold.closest('[hidden],[inert]')) encounter();
  };
}
function illustrate(host: HTMLElement) {
  const img = add(host,'img','','phone-etching');
  img.alt = '';
  const retry = lever(host,'Phone engraving unavailable · Retry',() => {
    host.querySelector('select')?.focus();
    retry.hidden = true;
    const url = new URL(plate,host.ownerDocument.baseURI);
    url.searchParams.set('retry',crypto.randomUUID());
    img.src = url.href;
  });
  retry.hidden = true;
  function reveal(loaded: boolean) {
    img.hidden = !loaded;
    retry.hidden = loaded;
    // The retry caption is taller than the engraving at double size. Keep
    // the current control visible without taking focus from the player.
    const focus = host.ownerDocument.activeElement;
    if (focus && host.contains(focus) && host.closest('dialog[open]')) {
      focus.scrollIntoView({ block:'nearest', behavior:'instant' });
    }
  }
  img.onerror = () => reveal(false);
  img.onload = () => reveal(true);
  img.src = plate;
}
function taps(host: HTMLElement, report: PhoneReading) {
  const log = flap(host,'Follow each wire');
  const frame = add(log,'div','','phone-frame');
  frame.setAttribute('role','status');
  const controls = add(log,'div','','phone-keys');
  let index = 0;
  const replay = lever(controls,'Replay',() => show(0));
  const back = lever(controls,'Back',() => show(index-1));
  const next = lever(controls,'Step',() => show(index+1));
  const skip = lever(controls,'Skip to end',() => show(report.taps.length-1));
  function show(i: number) {
    index = i;
    const tap = report.taps[i]!;
    const f = tap.frame;
    const ingress = tap.direction === 'in';
    frame.replaceChildren();
    add(frame,'strong',(i+1) + ' / ' + report.taps.length + ' · ' + tap.port + (ingress ? ' receives' : ' sends'));
    add(frame,'p',wire(tap) + ' · ' + f.length + ' octets · FCS ' + f.fcs);
    if (f.tag) add(frame,'p',f.tag + ' · PCP ' + f.pcp + ' · DEI ' + f.dei + ' · VID ' + f.vid);
    if (ingress) {
      const step = report.trace.steps.find(s => s.ingressPortId === 'spec002:' + tap.port)!;
      add(frame,'p',step.classificationReason!);
    }
    const active = host.ownerDocument.activeElement;
    back.disabled = index === 0;
    skip.disabled = next.disabled = index === report.taps.length-1;
    if (skip.disabled && (active === skip || active === next)) replay.focus();
    if (back.disabled && active === back) next.focus();
  }
  show(0);
  add(log,'p','Each step reads an existing tap. Replay never sends another letter.');
  const fields = flap(log,'Ordered fields and octets');
  const first = report.office.frame;
  add(fields,'p','All taps share these addresses, packet and pad. Read the tag and check sequence at the selected tap.');
  const list = add(fields,'ol');
  for (const [label,mac] of [['Destination MAC',first.destination],['Source MAC',first.source]] as const) {
    const row = add(list,'li',label + ' ');
    add(row,'code',mac);
    add(row,'p',mac.split(':').map(pair => pair.toUpperCase().split('').join(' ')).join(', '));
  }
  add(list,'li','802.1Q tag when present · 81 00 followed by priority, drop eligibility and VLAN identifier.');
  add(list,'li','EtherType ' + first.etherType + ' · IPv4');
  add(add(list,'li','IPv4 packet · '),'code',first.packet);
  add(list,'li','Padding · ' + first.padding);
  add(list,'li','Frame check sequence (FCS) · final four octets at this tap.');
}
function record(host: HTMLElement, report: PhoneReading) {
  const { trace, copies, office, span } = report;
  const rx = trace.steps[0]!;
  const status = add(host,'p',rx.classifiedVlan
    ? '✓ Admitted to VLAN ' + rx.classifiedVlan.vid
    : '× Rejected at ' + local(rx.ingressPortId!), 'phone-seal');
  if (!rx.classifiedVlan) status.classList.add('phone-refused');
  const direction = office.direction === 'in' ? ' in' : ' out';
  add(host,'p','west-office' + direction + ' · ' + wire(office) + ' · ' + office.frame.length + ' octets','phone-tap');
  const f = office.frame;
  if (f.tag) add(host,'p',f.tag + ' · PCP ' + f.pcp + ' · DEI ' + f.dei + ' · FCS ' + f.fcs,'phone-byte');
  add(host,'p','Trunk · ' + (span ? wire(span) + ' · ' + span.frame.tag : 'No copy'),'phone-tap');
  add(host,'p',office.direction === 'in' ? rx.classificationReason! :
    local(rx.ingressPortId!) + ' took an untagged letter on VLAN ' + rx.classifiedVlan!.vid + '. West sends this copy ' +
      (f.tag ? 'tagged for the phone.' : 'untagged for the workstation.'));
  const table = add(host,'table','','dyers-counters');
  add(table,'caption','Copies sent to station links');
  const head = add(add(table,'thead'),'tr');
  for (const label of ['Link','West','East']) add(head,'th',label).scope = 'col';
  const body = add(table,'tbody');
  for (const [i,name] of ['Desk','Office','Registry'].entries()) {
    const row = add(body,'tr');
    add(row,'th',name).scope = 'row';
    for (const [offset,side] of [[0,'West'],[3,'East']] as const) {
      const cell = add(row,'td');
      add(cell,'span',side + ' ','dyers-side').setAttribute('aria-hidden','true');
      add(cell,'strong',String(copies[i+offset]));
    }
  }
  // The narrow layout stacks the columns. Keep the table and cell semantics.
  table.setAttribute('role','table');
  for (const el of table.querySelectorAll('tbody,tr,td,th')) {
    el.setAttribute('role',el.tagName === 'TR' ? 'row' : el.tagName === 'TD' ? 'cell'
      : el.tagName === 'TH' ? (el.getAttribute('scope') === 'row' ? 'rowheader' : 'columnheader') : 'rowgroup');
  }
  add(host,'p',span ? 'Empty tables. Each switch copied the unknown letter to every eligible exit. No reply was measured.'
    : 'No learning. No forwarding. The far switch saw no letter.');
  const flaps = add(host,'div','','phone-folds');
  taps(flaps,report);
  const ports = flap(flaps,'Port records');
  add(ports,'p','Trial ' + trace.attempt + ' · revision ' + trace.configurationRevision + ' · ' + local(trace.caseId));
  add(ports,'p','Each switch has an untagged desk on 20 and an untagged registry on 99. The east office takes untagged data on 10.');
  add(ports,'p','west-span and east-span allow 10, 20 and 99. Both send native 99 untagged. All station links are up.');
  for (const step of trace.steps) {
    add(ports,'strong',local(step.observerId) + ' · step ' + step.tick);
    add(ports,'p',step.reason);
    for (const row of step.databaseAfter.rows) add(ports,'p','Learned ' + row.mac + ' · VLAN ' + row.vid + ' · ' + local(row.portId));
    if (!step.databaseAfter.rows.length) add(ports,'p','No source learned.');
    for (const [name,basis] of Object.entries(step.excluded)) add(ports,'p',local(name) + ' · ' + basis.replaceAll('-',' '));
  }
}

export function phoneBench(panel: HTMLDialogElement, vats: HTMLElement, foot: HTMLElement,
  mode: string, encounter: () => void) {
  const opener = lever(foot,'Phone bench',open,'phone-opener');
  function open() {
    vats.hidden = true;
    stationSound(panel,'phone-hook');
    const bench = add(panel,'div','','phone-bench');
    const station = add(bench,'section','','phone-station');
    const illustrated = mode !== 'text';
    add(station,'h3',exhibit.title);
    if (illustrated) illustrate(station);
    add(station,'p',exhibit.description);
    const dial = add(station,'label','Test letter');
    const select = add(dial,'select');
    select.setAttribute('aria-label','Test letter');
    for (const [id,card] of Object.entries(exhibit.letters)) {
      add(select,'option',(select.length+1) + ' · ' + card.label).value = id;
    }
    const job = add(station,'p','','phone-prompt');
    const keys = add(station,'div','','phone-keys');
    const letter = () => select.value as PhoneLetter;
    let attempt = 0;
    lever(keys,'Send test letter',() => {
      paper.replaceChildren();
      let report: PhoneReading;
      try {
        report = sendPhoneLetter(letter(),++attempt);
      } catch {
        const issue = add(paper,'p','Test letter unavailable. Select another sample or return to the vats. Your swatch is unchanged.');
        issue.setAttribute('role','alert');
        issue.scrollIntoView({ block:'nearest', behavior:'instant' });
        return;
      }
      record(paper,report);
      heading.focus({ preventScroll:true });
      heading.scrollIntoView({ block:panel.scrollHeight > panel.clientHeight+1 ? 'start' : 'nearest', behavior:'instant' });
    },'dyers-send');
    lever(keys,'Return to vats',() => {
      bench.remove();
      vats.hidden = false;
      opener.focus();
    });
    portrait(station,illustrated,encounter);
    const slip = add(bench,'section','','phone-slip');
    const heading = add(slip,'h3','West office · access port');
    heading.tabIndex = -1;
    const rule = add(slip,'p','','phone-rule');
    const paper = add(slip,'div','','phone-record');
    function setUp() {
      const card = exhibit.letters[letter()];
      const setup = exhibit.configurations[card.setup as keyof typeof exhibit.configurations];
      job.replaceChildren();
      add(job,'strong',card.label + ' · ','phone-label');
      add(job,'span',card.prompt);
      rule.textContent = '☀ Data VLAN ' + setup.dataVid + ' untagged' + (setup.voiceVid ?
        '   ◆ Voice VLAN ' + setup.voiceVid + ' tagged' : '   × Voice off');
      paper.replaceChildren();
      add(paper,'h4',setup.voiceVid ? 'Phone-facing access' : 'Plain access · control');
      add(paper,'p',setup.voiceVid ? 'West assigns plain letters to the data district. This jack also admits one configured voice tag.'
        : 'Only plain data can enter this jack in the control. Look for a learned address after the test.');
      add(paper,'h4','Between switches · trunk');
      add(paper,'p','Tagbridge carries VLANs 10, 20 and 99. Only native 99 crosses untagged. Compare the tag on each side of the phone.');
      add(paper,'p',exhibit.scope);
      add(paper,'p','A separate test rack keeps your dye assignments and swatch in place.');
    }
    const guide = flap(slip,'Key to the stamps');
    for (const line of [
      'VLAN · Virtual local area network. A district is one broadcast domain. VID is its numeric identifier.',
      'PCP · Priority code point. DEI · Drop eligible indicator. The bench preserves both on tagged copies. Neither picks a district or guarantees service.',
      'MAC · Media access control. IPv4 · Internet Protocol version 4. FCS · Frame check sequence, calculated over each outgoing frame.',
      exhibit.scope,
    ]) add(guide,'p',line);
    select.onchange = setUp;
    // A single digit selects a plate even when the platform opens a native
    // menu for the arrow keys. Keep arrow and other native navigation intact.
    select.onkeydown = event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !/^[1-7]$/.test(event.key)) return;
      event.preventDefault();
      const index = Number(event.key)-1;
      if (!event.repeat && index !== select.selectedIndex) {
        select.selectedIndex = index;
        setUp();
      }
    };
    setUp();
    select.focus({ preventScroll:true });
    panel.scrollTop = 0;
    select.scrollIntoView({ block:'nearest', behavior:'instant' });
  }
}

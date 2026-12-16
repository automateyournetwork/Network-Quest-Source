// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import ticket from '../../content/spec002/quests/well-heard-stranger.json';
import { isSetup, type Setup, type Verdict } from '../domain/well-heard-stranger';
import type { CityObservation } from '../state/exchange-journal';
import type { CityRun } from '../state/types';
import { createSurvey, type RadioSurvey } from '../state/well-heard-stranger';
import { radioEtching } from './radio-etching';
import './radio-ticket.css';

type View = NonNullable<RadioSurvey['view']>;
const explanations:Record<Verdict,string> = {
  'wrong-wlan-mapping':'The west tower heard W1, then sent it into VLAN 10. The desk is in VLAN 20. Try setup II and test again.',
  'radio-delivery-unproved':'The path is blocked. Yesterday’s slip proves nothing about reception today. Clear the shutters in IV and retest.',
  'station-unassociated':'The path passes. The current register lacks the Swift, so W1 stayed in the queue. Admit the Swift in V and retest.',
  'local-delivery':'The clerk has W1. The radio ACK covers the air hop. The desk receipt confirms local delivery.',
};
function add<K extends keyof HTMLElementTagNameMap>(parent:HTMLElement, tag:K, text = '', cls = '') {
  const el = parent.ownerDocument.createElement(tag);
  if (cls) el.className = cls;
  el.textContent = text;
  parent.append(el);
  return el;
}
function key(parent:HTMLElement, label:string, action:() => void, cls = '') {
  const button = add(parent,'button',label,cls);
  button.type = 'button';
  button.onclick = () => {
    if (button.isConnected && !button.closest('[hidden],[inert],dialog:not([open])')) action();
  };
  return button;
}
function dial(parent:HTMLElement, name:string, values:Record<string,string>, value:string) {
  const group = add(parent,'label',name);
  const select = add(group,'select');
  select.setAttribute('aria-label',name);
  for (const [id,text] of Object.entries(values)) add(select,'option',text).value = id;
  select.value = value;
  const copy = add(group,'span',values[value],'x3-echo');
  copy.setAttribute('aria-hidden','true');
  select.addEventListener('change',() => { copy.textContent = values[select.value] ?? ''; });
  return select;
}
function line(parent:HTMLElement, label:string, value:string) {
  const p = add(parent,'p');
  add(p,'strong',label + ' · ');
  p.append(value);
}
function fold(parent:HTMLElement, label:string) {
  const details = add(parent,'details');
  add(details,'summary',label);
  return details;
}

function pathReading(v:View):string {
  if (!v.path) return 'Unread';
  return (v.path.settingsCompatible ? 'Settings match' : 'Settings differ') + (v.path.viablePath ? ' · path clear' : ' · path blocked');
}
function receiverReading(v:View):string {
  const meter = v.meter;
  if (!meter) return 'Unread';
  if (!meter.pass) return 'Path blocked · SNR withheld · radio delivery unproved';
  return meter.signalDbm + ' dBm signal · ' + meter.noiseDbm + ' dBm noise · SNR ' + meter.snrDb + ' dB · meets the profile';
}
function admission(v:View) {
  const register = v.association;
  if (!register) return 'Unread';
  const date = 'r' + register.registerRevision + ' · tick ' + register.registerTick;
  if (register.association === 'historical-only') return 'Historical only · ' + date + ' · admitted then. Current association unknown.';
  if (register.association === 'absent') return 'Current · ' + date + ' · empty register. No Swift association.';
  return 'Current · ' + date + ' · Swift associated and authorized';
}

function slip(paper:HTMLElement, id:Setup, v:View | null, field = false) {
  const setup = ticket.setups[id];
  const title = add(paper,'h3',setup.name + ' · r' + setup.revision);
  title.tabIndex = -1;
  if (!v) {
    add(paper,'p',ticket.premise,'x3-quote');
    add(paper,'p',setup.change);
    line(paper,'Field trip','Borrow the receiver. Inspect the sightline at the Skywell and take a reading in the Storm Observatory.');
    line(paper,'Here on the roof','Use the same path and receiver at the bench. You can work alone without any earlier equipment.');
    add(paper,'p','A fresh issue retires earlier readings. Your notes stay in the field book.');
    return title;
  }
  const bench = v.mode === 'local-station';
  line(paper,bench ? 'Bench sight' : 'Skywell',pathReading(v));
  line(paper,bench ? 'Bench receiver' : 'Storm Observatory',receiverReading(v));
  add(paper,'p','Fictional radio profile · minimum signal-to-noise ratio (SNR) 20 dB.');
  if (field) return title;
  if (v.mode === 'guest-loan' && !v.meter) {
    line(paper,'Take the kit','Return through Tagbridge, District Dyers, Brass Address Exchange, Frame Foundry and Threshold Customs.');
    line(paper,'Beyond the Threshold','Walk via the Backhoe Rift and Storm Observatory to the Skywell. Open Aviary receiver there, then again at the Observatory.');
    line(paper,'Bring it back','Retrace your steps to this register for the west check.');
  }
  if (v.association) {
    line(paper,'West register',admission(v));
    const label = add(paper,'p','Swift ');
    add(label,'code',v.association.station);
    label.append(' · ' + v.association.ssid + ' · BSSID ');
    add(label,'code',v.association.bssid);
  }
  if (v.report) {
    const r = v.report;
    const stamp = add(paper,'div','','x3-stamp');
    line(stamp,'▲ Air',r.radioAck ? 'West AP acknowledged W1 · radio ACK' : 'No W1 reception · no radio ACK');
    line(stamp,'⬡ Wire','WLAN maps to VLAN ' + r.policyVid + (r.wireVid ? ' · W1 tagged VLAN ' + r.wireVid : ' · no W1 tag observed'));
    line(stamp,r.receipt ? '◆ Desk' : '◇ Desk','Access VLAN ' + r.deskVid + (r.receipt ? ' · received desk/W1' : ' · no W1 receipt'));
  }
  if (v.filed && v.verdict) line(paper,'Filed',ticket.findings[v.verdict]);
  return title;
}

function advice(parent:HTMLElement, radio:RadioSurvey) {
  const cover = fold(parent,'Ask the Keeper');
  const help = add(cover,'p');
  help.setAttribute('role','status');
  const labels = ['Method','Worked step','Solution'];
  const strip = add(cover,'div','','x3-levers');
  for (const n of [1,2,3] as const) key(strip,labels[n-1]!,() => { help.textContent = radio.hint(n) ?? ''; });
}

function next(v:View | null) {
  if (!v) return 'Choose an exercise. Both routes use fresh readings.';
  if (v.filed && v.verdict) return explanations[v.verdict];
  if (!v.path) return v.mode === 'guest-loan' ? 'Take the receiver to the Skywell first.' : 'Check settings and sightline first.';
  if (!v.meter) return v.mode === 'guest-loan' ? 'Measure at the Storm Observatory.' : 'Take a reading at the bench.';
  if (!v.association) return 'Now look for the Swift in the west register. Check the date.';
  if (!v.report) return 'Send one letter. Follow W1 from the air to the Perch desk.';
  return 'Read the three marks. Which finding fits this ticket?';
}
function tryAgain(v:View) {
  if (!v.meter?.pass) return 'Check the sightline. Can an old entry say anything about this flight?';
  if (v.association?.association === 'absent') return 'Check the current register for the Swift’s leg band ending in 11.';
  if (v.report?.receipt) return 'Read the clerk’s stamp. Did W1 arrive at the desk?';
  return 'The ACK covers one hop. Compare the wire tag with the desk’s own district.';
}

function cabinet(machine:HTMLElement, radio:RadioSurvey, text:boolean, glossary:(parent:HTMLElement) => void) {
  let id = radio.view?.id ?? 'wrong-district';
  const controls = add(machine,'section','','x3-dials');
  const picture = add(controls,'div');
  const choices = Object.fromEntries(Object.entries(ticket.setups).map(([key,s]) => [key,s.name]));
  const setup = dial(controls,'Radio setup',choices,id);
  const jump = key(controls,'Read survey slip',() => {
    const title = paper.querySelector('h3')!;
    title.focus();
    title.scrollIntoView({ block:'start', behavior:'instant' });
  },'x3-jump');
  const actions = add(controls,'div','','x3-actions');
  const status = add(controls,'p','','x3-status');
  status.setAttribute('role','status');
  status.setAttribute('aria-label','Radio ticket progress');
  const aux = add(controls,'div');
  const paper = add(machine,'section','','x3-paper');
  paper.setAttribute('aria-label','West survey readings');

  function draw(focus = false, notice = '') {
    const open = radio.view;
    const v = open?.id === id ? open : null;
    picture.replaceChildren();
    if (!text) {
      radioEtching(picture,v);
      const names = add(picture,'div','','x3-key');
      names.setAttribute('aria-hidden','true');
      for (const mark of ['Air','Wire','Desk']) add(names,'span',mark);
    }
    actions.replaceChildren();
    aux.replaceChildren();
    paper.replaceChildren();
    slip(paper,id,v);
    status.textContent = notice || next(v);
    const step = (name:string, action:() => boolean) => key(actions,name,() => {
      if (action()) draw(true);
      else status.textContent = 'No new observation. Reopen the ticket to check this issue.';
    },'x3-primary');

    if (!v) {
      step('Use rooftop bench',() => radio.issue('local-station',id));
      step('Borrow receiver',() => radio.issue('guest-loan',id));
      if (open) status.textContent = 'Choose a route to replace ' + ticket.setups[open.id].name + '. Go back to that setup to keep working.';
    } else if (!v.meter) {
      if (v.mode === 'local-station') {
        if (!v.path) step('Inspect sightline',radio.inspect);
        else step('Measure radio',radio.measure);
      } else add(actions,'strong','Portable RF survey kit · on loan');
    } else if (!v.association) step('Check association',radio.check);
    else if (!v.report) step('Read VLAN and send W1',radio.send);
    else if (!v.filed) {
      const finding = dial(actions,'Wireless finding',{ '':'Choose a finding',...ticket.findings },'');
      key(actions,'File ticket',() => {
        if (radio.file(finding.value)) draw(true);
        else status.textContent = finding.value ? tryAgain(v) : 'Choose a finding for this letter first.';
      },'x3-primary');
    } else {
      add(actions,'strong',v.report.receipt ? 'X3 · Local delivery confirmed' : 'X3 · Fault recorded');
    }
    if (v) {
      key(aux,'Return kit',() => { if (radio.close()) draw(true,'Kit returned. The field notebook keeps your readings.'); });
      advice(aux,radio);
    }
    const profile = fold(paper,'How this letter travels');
    add(profile,'p','West switches W1 locally. The supplied exercise has one intact unicast on an admitted, viable link. The radio ACK ends at the access point (AP).');
    add(profile,'p','The trunk allows tagged VLANs 10 and 20. Native VLAN 99 is unused. Only the desk on VLAN 20 can take W1 here. No routing, throughput or application service is tested.');
    glossary(paper);
    const first = actions.querySelector<HTMLElement>('button,select') ?? (jump.checkVisibility() ? jump : setup);
    key(paper,'Back to controls',() => first.focus(),'x3-jump');
    if (focus) first.focus();
  }
  setup.onchange = () => { if (isSetup(setup.value)) { id = setup.value; draw(); } };
  draw();
  setup.focus();
}

/** Reuse the native register window. Switching leaves keeps an unfinished
 * flight intact. Only the separate X3 controller can write these readings. */
export function radioTab(panel:HTMLDialogElement, deck:HTMLElement, radio:RadioSurvey, text:boolean, glossary:(parent:HTMLElement) => void) {
  const top = panel.querySelector<HTMLElement>('.canopy-binding')!;
  const title = top.querySelector('h2')!;
  const original = title.textContent!;
  const machine = add(panel,'article','','x3-machine');
  machine.hidden = true;
  const tab = key(top,'Radio ticket',() => {
    const opening = machine.hidden;
    machine.hidden = !opening;
    deck.hidden = opening;
    tab.textContent = opening ? 'Flight register' : 'Radio ticket';
    title.textContent = opening ? ticket.title : original;
    panel.setAttribute('aria-label',title.textContent);
    panel.scrollTop = 0;
    machine.replaceChildren();
    if (opening) cabinet(machine,radio,text,glossary);
    else tab.focus();
  },'x3-tab');
  top.insertBefore(tab,top.querySelector('button'));
  machine.addEventListener('focusin',event => {
    if (event.target instanceof HTMLElement) event.target.scrollIntoView({ block:'nearest', behavior:'instant' });
  });
}

export function radioNotebook(page:HTMLElement, radio:RadioSurvey) {
  const records = radio.history();
  if (!records.length) return;
  add(page,'h3',ticket.title + ' · X3');
  const v = radio.view;
  add(page,'p',v ? next(v) : 'Closed · take fresh readings for a new ticket.');
  for (const issue of records.filter(e => e.stepId === 'issue').reverse()) {
    const id = issue.fields['snapshot'];
    if (!isSetup(id)) continue;
    const group = records.filter(e => e.fields['issued'] === issue.id);
    const stamp = group.find(e => e.stepId === 'file');
    const name = ticket.setups[id].name;
    const filed = stamp && Object.hasOwn(ticket.findings,stamp.result) ? ticket.findings[stamp.result as Verdict] : null;
    const section = fold(page,name + ' · ' + (issue.stale ? 'History' : 'Current') + (filed ? ' · ' + filed : ''));
    line(section,'Issue','Attempt ' + issue.attempt + ' · revision ' + issue.configurationRevision +
      (issue.fields['access'] === 'guest-loan' ? ' · loan' : ' · bench'));
    if (issue.staleReason) line(section,'Retired',issue.staleReason);
    for (const row of group) {
      line(section,row.roomId.slice(-3) + ' · tick ' + row.tick,row.result);
      const evidence = fold(section,'Read ' + row.stepId + ' details');
      line(evidence,'Observer',row.observerId);
      line(evidence,'Profile',row.profileId);
      for (const [key,value] of Object.entries(row.fields)) {
        line(evidence,key,value === null ? '—' : typeof value === 'object' ? JSON.stringify(value) : String(value));
      }
    }
  }
  if (radio.assistance.length) line(page,'Help requested',radio.assistance.map(h => h.hintId + ' · attempt ' + h.attempt).join(', '));
}

export function aviaryInstrument(run:CityRun, room:string, pending:CityObservation[]) {
  const radio = createSurvey(run,pending,place => room === place);
  if (radio.view?.mode !== 'guest-loan' || (room !== ticket.well && room !== ticket.storm)) return null;
  const well = room === ticket.well;
  return {
    label:'Aviary receiver', style:'x3-machine',
    show(node:HTMLElement, text:boolean, commit:() => boolean) {
      const controls = add(node,'section','','x3-dials');
      const paper = add(node,'section','','x3-paper');
      function update(failed = false) {
        const v = radio.view;
        if (!v) return;
        controls.replaceChildren();
        paper.replaceChildren();
        if (!text) radioEtching(controls,v);
        add(controls,'h3',well ? 'Skywell · sightline' : 'Storm Observatory · receiver');
        const action = well ? !v.path && radio.inspect : v.path && !v.meter && radio.measure;
        if (!failed && action) {
          key(controls,well ? 'Inspect sightline' : 'Measure radio',() => {
            if (!action()) return;
            if (!commit()) { pending.pop(); update(true); }
            else update();
          },'x3-primary');
        }
        const message = failed ? 'Reading not recorded. Close and reopen the receiver.' : v.meter
          ? 'Return via the Backhoe Rift and Iron Threshold. Check the west register at the Rooftop Aviary.'
          : v.path ? 'Take your sighting to the Storm Observatory.' : well ? 'Check settings and the path first.' : 'Visit the Skywell first to check the sightline.';
        const status = add(controls,'p',message,'x3-status');
        status.setAttribute('role','status');
        const title = slip(paper,v.id,v,true);
        if (well && v.path || v.meter || failed) {
          title.focus();
          title.scrollIntoView({ block:'start', behavior:'instant' });
        }
      }
      update();
    },
  };
}

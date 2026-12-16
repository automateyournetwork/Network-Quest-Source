// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { stationSound } from '../presentation/city-sounds';
import room from '../../content/spec002/rooms/C12.json';
import { hallStations } from '../state/hall-briefing';
import { posternReading, type Postern } from '../state/postern';
import type { CityRun } from '../state/types';
import { isPlainShortcut } from './accessibility';
import { choiceLabel } from './campaign-progress';
import { cityKey, guidance } from './city-passages';
import { add, detail, log, octets } from './hall-paper';
import type { CityEpilogue } from '../state/city-epilogue';
import { printEpilogue } from './city-epilogue';
import { serviceRecord } from './span-instrument';
import portrait from './wilderness-postmistress.svg?url';
import arch from './postern-arch.svg?raw';
import './postern.css';

const { letter } = room;
type Service = Extract<ReturnType<typeof posternReading>,{kind:'service'}>;
const ruling = (run: CityRun) => choiceLabel(run.choices['IC-B1']?.option) + ' · ' + choiceLabel(run.choices['IC-B2']?.option);
const duty = (job: Service) => job.tree === 0
  ? 'Alder A2–Cedar C1 is back in service. Failover was verified in rehearsal.'
  : 'Next shift · Alder A2–Cedar C1 remains unavailable. Service via Birch has no spare.';

function lead(page: HTMLElement, job: Service) {
  if (!job.lead) return;
  const { fields, tick, attempt, configurationRevision } = job.lead;
  add(page,'p',fields.status,'postern-stamped');
  log(page,[['Remote IPv4',fields.remoteIp],['Local next hop',fields.nextHop],
    ['Gateway MAC',fields.gatewayMac],['District','VLAN ' + fields.vlan],
    ['Last verified hop','Alder · ' + fields.lastHop],['Next observer','________']]);
  add(page,'p','C12 · Gateway · Attempt ' + attempt + ' · Configuration ' + configurationRevision + ' · Step ' + tick);
  add(page,'p',room.question);
}

export function hallPostscript(page: HTMLElement, run: CityRun) {
  const job = posternReading(run);
  if (job.kind === 'waiting') return;
  if (job.kind === 'shutdown') {
    add(page,'h3',job.earned ? 'O08 · Shutdown debrief' : 'O08 · Read the shutdown order');
    add(page,'p','Keep the messenger isolated. No local receipt.');
    return;
  }
  add(page,'h3',job.earned ? 'O08 · Handover filed' : 'O08 · File at the Wilderness Postern');
  if (job.lead) {
    const { gatewayMac, remoteIp, status } = job.lead.fields;
    add(page,'p','C12 · ' + gatewayMac + ' · IPv4 ' + remoteIp + '. ' + status);
  } else add(page,'p','Use the handover desk at C12 to collect a local receipt.');
}

function handoverNote(page: HTMLElement, job: ReturnType<typeof posternReading>) {
  if (job.kind === 'waiting') return;
  if (job.kind === 'shutdown') {
    add(page,'h3',job.earned ? 'O08 · Shutdown debrief' : 'O08 · Read the shutdown order');
    add(page,'p','The Postern is closed. No local receipt. ' + room.nextShift);
    return;
  }
  add(page,'h3',job.earned ? 'O08 · Handover filed' : 'O08 · Handover pending');
  add(page,'p',duty(job));
  if (job.lead) lead(page,job);
  else add(page,'p','No C12 gateway receipt in this record. Use the handover desk to send a local letter.');
}

export function posternInstrument(desk: Postern, run: CityRun, story?: CityEpilogue | null) {
  const initial = posternReading(run);
  const read = () => desk.read() ?? initial;
  let address: HTMLElement | undefined;
  function prompt() {
    const job = read();
    if (job.kind === 'waiting') return '5 · Check what the Postmistress still needs.';
    if (job.kind === 'shutdown') return '5 · Read the shutdown debrief. 1 · Return to the Hall.';
    if (!job.lead) return '5 · Send the last letter and check the local receipt.';
    if (!job.earned) return '5 · File the handover for the next shift.';
    return 'O08 · Handover filed. N · Read the lead.';
  }
  function sign(road: HTMLElement, description: HTMLElement) {
    if (initial.kind === 'waiting') description.textContent = room.waiting;
    else if (initial.kind === 'shutdown') description.textContent = ruling(run) + ' · The Postern is closed. The messenger is isolated.';
    else {
      description.textContent = ruling(run) + ' · ' + (initial.tree === 0 ? 'Direct span restored.' : 'Direct span unavailable.');
      address = add(road,'span','','postern-address');
      const { gateway } = hallStations(initial.repair);
      add(address,'span','Gateway MAC');
      add(address,'b',gateway.mac);
      add(address,'span','Remote IPv4');
      add(address,'b',letter.destinationIp);
      refresh();
    }
  }
  function refresh() {
    const job = read();
    if (!address || job.kind !== 'service') return;
    address.querySelector('em')?.remove();
    add(address,'em',!job.lead ? 'Local test pending' : job.earned ? 'Local receipt filed' : 'Received at Alder');
  }
  // The station reuses one dialog for speech, notes and the desk. A queued
  // close from another page may arrive after this desk has already opened.
  // Register one stable listener and resolve the current paper on each key.
  function shortcut(this: HTMLDialogElement, event: KeyboardEvent) {
    if (!this.open || !isPlainShortcut(event)) return;
    const key = event.key.toUpperCase();
    if (key !== 'T' && key !== 'F') return;
    const command = this.querySelector<HTMLButtonElement>('.postern-paper button[aria-keyshortcuts="' + key + '"]');
    if (!command) return;
    event.preventDefault();
    command.click();
  }
  function open(panel: HTMLDialogElement, mode: string) {
    const paper = add(panel,'div','','postern-paper');
    paper.dataset['order'] = initial.kind;
    function show(focus = false) {
      paper.replaceChildren();
      const job = read();
      if (job.kind === 'shutdown' && story) {
        desk.hearShutdown();
        printEpilogue(paper,story);
        add(paper,'p','O08 · Shutdown debrief. No local receipt. The city remains open to walkers.','postern-handle');
        return;
      }
      const body = add(paper,'div','','canopy-pages postern-spread');
      const left = add(body,'section'), right = add(body,'section');
      if (job.kind === 'waiting') {
        add(left,'h3','An empty pigeonhole');
        add(left,'p',room.waiting);
        add(right,'h3','Next stop');
        for (const line of guidance(run)) add(right,'p',line);
        return;
      }
      add(left,'h3',ruling(run));
      if (job.kind === 'shutdown') {
        desk.hearShutdown();
        for (const text of serviceRecord(run)!.lines.slice(0,2)) add(left,'p',text);
        add(left,'p','“' + room.shutdown + '”');
        add(right,'h3','O08 · Shutdown debrief');
        add(right,'p','No local receipt. Leave the far address untested.');
        add(right,'p',room.nextShift);
        add(right,'p','Close the book to return to the Hall or review replay terms.');
        add(paper,'p','Shutdown · No local service. The city remains open to walkers.','postern-handle');
        return;
      }
      const { gateway, messenger } = hallStations(job.repair);
      add(left,'p',duty(job));
      add(left,'p','Supplied next hop · ' + letter.nextHop + ' on VLAN ' + gateway.vid);
      const envelope = (page: HTMLElement, name: string, from: string, to: string) => {
        const face = add(page,'div','','postern-envelope');
        add(face,'strong',name);
        log(face,[['To MAC',to],['From MAC',from],['To IPv4',letter.destinationIp]]);
      };
      envelope(left,'City · ' + messenger.port + ' to ' + gateway.port,messenger.mac,gateway.mac);
      const spoken = detail(left,'Read the MAC octets');
      add(spoken,'p','Media Access Control address · Two hexadecimal digits per octet.');
      for (const [who,value] of [['Gateway',gateway.mac], ['Messenger',messenger.mac],
        ['Router exit',letter.illustration.sourceMac],['Next link',letter.illustration.destinationMac]] as const) {
        add(spoken,'p',who + ' · ' + octets(value));
      }
      add(right,'h3','Beyond the gate · Illustration only');
      envelope(right,'Example after one router',letter.illustration.sourceMac,letter.illustration.destinationMac);
      add(right,'p','A router would wrap the packet in a new frame. The destination IP stays the same in this example. No onward test runs here.');
      const handle = add(paper,'div','','postern-handle');
      const status = add(handle,'p',!job.lead
        ? 'Use Address Resolution Protocol (ARP) to check the next hop. Send the data frame and look for a local receipt.'
        : (job.earned ? 'O08 · Handover filed. ' : '') + room.status,'postern-status');
      status.setAttribute('role','status');
      status.tabIndex = -1;
      if (!job.lead || !job.earned) {
        const label = job.lead ? 'File the handover' : 'Send to the gateway';
        const command = add(handle,'button',label + ' ');
        const key = job.lead ? 'F' : 'T';
        command.type = 'button';
        command.setAttribute('aria-label',label);
        cityKey(command,key);
        command.onclick = event => {
          if (!command.isConnected || !panel.open || event.detail > 1) return;
          if (job.lead ? desk.file() : desk.send()) {
            refresh();
            show(true);
            if (job.lead) stationSound(panel,'letter-falls');
          } else status.textContent = 'No matching local receipt. Close this book and check the signed order.';
        };
      }
      if (job.lead) {
        const f = job.lead.fields;
        add(left,'p','Gateway at Alder ' + f.lastHop + ' · ' + f.route.join(' · '),'postern-trace');
        const capture = detail(right,'Inspect the city frame');
        add(capture,'p','Ethernet II · Destination, source, EtherType 0x0800, IPv4 packet, padding and frame check sequence.');
        add(capture,'code',f.frame);
        if (job.earned && story) {
          // Keep both inspectors directly accessible alongside the paired envelopes.
          printEpilogue(paper,story);
          const fold = add(paper,'div','','dispatch-fold');
          detail(fold,'Compare both envelopes').append(body);
          fold.append(spoken,capture);
          paper.append(handle);
        }
      }
      if (mode !== 'text' && job.earned && job.lead) {
        const seal = add(handle,'span','A3','postern-wax');
        seal.setAttribute('aria-hidden','true');
      }
      if (focus && job.earned && story) {
        // A tall or enlarged epilogue starts at the masthead. Focusing the
        // receipt at the foot would skip the entire story on narrow screens.
        const start = paper.querySelector<HTMLElement>('.dispatch-mast')!;
        start.tabIndex = -1;
        start.setAttribute('aria-description',status.textContent!);
        start.focus({preventScroll:true});
        panel.scrollTop = 0;
      } else if (focus) {
        status.focus({preventScroll:true});
        status.scrollIntoView({block:'nearest'});
      }
    }
    panel.addEventListener('keydown',shortcut);
    show();
  }
  return { speaker:room.speaker, portrait, objectiveId:room.objectiveId, prompt, sign, open,
    get dialogue() {
      const job = read();
      return ['“' + (job.kind === 'waiting' ? room.waiting : job.kind === 'shutdown' ? room.shutdown
        : job.earned && job.lead ? room.filed : room.pending) + '”'];
    },
    inspection:initial.kind === 'service' ? 'The outside names the local gateway. The letter inside keeps the distant IPv4 address.' :
      initial.kind === 'shutdown' ? room.nextShift : room.waiting,
    earned:() => read().earned,
    dress(art: HTMLElement) {
      // Only the original, static engraving is inlined. Readings stay in HTML.
      const gate = add(art,'div','','postern-gate');
      gate.innerHTML = arch;
      gate.dataset['order'] = initial.kind;
      const image = add(art,'img','','postern-keeper');
      image.alt = '';
      image.dataset['cityPortrait'] = '';
      image.onerror = () => { image.hidden = true; };
      image.onload = () => { image.hidden = false; };
      image.src = portrait;
    },
    notebook(page: HTMLElement) {
      handoverNote(page,read());
    } };
}

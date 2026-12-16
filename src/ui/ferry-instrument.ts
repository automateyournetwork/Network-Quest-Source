// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { stationSound } from '../presentation/city-sounds';
import room from '../../content/spec002/rooms/C10.json';
import { crossings, shortName, type FerryWatch } from '../domain/ferry-watch';
import type { Ferry } from '../state/ferry';
import { mooring, meter } from './ferry-engraving';
import portrait from './chainwright.svg?url&no-inline';
import './ferry.css';
import { opticalNotebook, opticalTicket } from './optical-ticket';

function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, words = '', cls = '') {
  const node = parent.ownerDocument.createElement(tag);
  node.className = cls;
  node.textContent = words;
  parent.append(node);
  return node;
}
function button(parent: HTMLElement, name: string, fn: () => void, cls = '') {
  const el = add(parent,'button',name,cls);
  el.type = 'button';
  el.onclick = () => {
    if (el.isConnected && !el.closest('[hidden],[inert],dialog:not([open])')) fn();
  };
  return el;
}
function flap(parent: HTMLElement, title: string) {
  const el = add(parent,'details');
  add(el,'summary',title);
  return el;
}
function dial(parent: HTMLElement, name: string, choices: [string,string][]) {
  const label = add(parent,'label');
  add(label,'span',name);
  const select = add(label,'select');
  select.setAttribute('aria-label',name);
  for (const [value,words] of choices) add(select,'option',words).value = value;
  return select;
}
function table(parent: HTMLElement, name: string, columns: string[], rows: string[][]) {
  const el = add(parent,'table');
  el.setAttribute('aria-label',name);
  const head = add(add(el,'thead'),'tr');
  for (const column of columns) add(head,'th',column).scope = 'col';
  const body = add(el,'tbody');
  for (const row of rows) {
    const tr = add(body,'tr');
    row.forEach((value,i) => {
      const cell = add(tr,i === 0 ? 'th' : 'td');
      if (i === 0) cell.scope = 'row';
      else add(cell,'span',columns[i],'ferry-column').setAttribute('aria-hidden','true');
      add(cell,'span',value);
    });
  }
}

const reasons: Record<string,string> = {
  'eligible':'Eligible', 'no-carrier':'No carrier', 'no-initiator':'Both wait', 'wrong-peer':'Wrong peer',
  'wrong-speed':'Speed mismatch', 'wrong-duplex':'Half duplex', 'wrong-access-vid':'VLAN mismatch',
};
const list = (names: string[]) => names.map(shortName).join(', ') || 'none';
const state = (w: FerryWatch) => w.bundle.operational ? '▲ Po7 up' : '× Po7 down';
function links(w: FerryWatch) {
  return w.members.map(m => [
    shortName(m.linkId), m.carrier ? '● Up' : '○ Down',
    shortName(m.dockPortId) + ' → ' + shortName(m.peerPortId),
    (m.carrier ? m.speedMbps + ' · ' + m.duplex : '— · —') + ' · ' + shortName(m.dockAccessVlanId!).slice(3),
    reasons[m.reason] ?? m.reason,
  ]);
}
function marks(w: FerryWatch) {
  return w.frames.map(f => [
    f.mark, f.dockEgress ? shortName(f.dockEgress.linkId) : 'No copy',
    f.peerIngress ? shortName(f.peerIngress.portId) : 'None',
    f.deskReceipt ? '◆ desk/' + f.deskReceipt.mark : '◇ None',
  ]);
}
function replay(parent: HTMLElement, w: FerryWatch) {
  const walk = flap(parent,'Follow the marks');
  const stops = links(w).map(row => row.join(' · '));
  stops.push(state(w) + ' · minimum ' + w.bundle.minimum + ' · carrying ' + list(w.bundle.dataMembers));
  for (const [frame,dock,peer,desk] of marks(w)) {
    stops.push(frame + ' · Dock sent · ' + dock, frame + ' · Quay saw · ' + peer, frame + ' · Desk · ' + desk);
  }
  let i = 0;
  const status = add(walk,'p','','ferry-echo');
  status.setAttribute('role','status');
  const move = (to: number) => {
    i = Math.max(0,Math.min(stops.length-1,to));
    status.textContent = (i+1) + ' of ' + stops.length + ' · ' + stops[i];
  };
  const keys = add(walk,'div','','ferry-keys');
  button(keys,'Previous',() => move(i-1));
  button(keys,'Step',() => move(i+1));
  button(keys,'Skip to desk',() => move(stops.length-1));
  button(keys,'Replay',() => move(0));
  move(0);
}
function method(parent: HTMLElement) {
  const text = flap(parent,'Wiring, hash and addresses');
  add(text,'p','The Dock and Quay switches use Link Aggregation Control Protocol (LACP) to form a single Layer 2 EtherChannel. Active calls first. Passive answers. Each crossing starts fresh and shows settled service.');
  add(text,'p','Both ends require the same peer pair, 100 megabits per second, full duplex and access to virtual local area network (VLAN) 20. Each switch checks its own VLAN settings locally. LACP does not advertise that policy.');
  add(text,'p','Dock d1 and d2 are copper links to q1 and q2. Elsewhere is an independent bridge with no desk route. Both ends share the minimum. Excluded members never carry traffic on their own.');
  add(text,'p','When up, Po7 is one forwarding port for Spanning Tree Protocol (STP) on VLAN 20. Fixed destination entries send the marks over Po7 to Quay’s desk port. There is no other path. The desk cable is separate.');
  add(text,'p','Nominal capacity adds the line rates of carrying members in one direction. A single frame takes one member. Application throughput is unmeasured.');
  add(text,'p','The ferry chooses a member by source media access control (MAC) address. Divide its last octet by the number of usable members. The remainder indexes the carrying list in m1, m2 order, starting at zero. With no usable member, nothing crosses. Hardware hashes vary.');
  add(text,'p','Each frame has good integrity. Read destination, source and payload mark in that order. Only these fields are supplied. The final source octets are 16, 17 and 16 in decimal.');
  const address = (label: string, mac: string) => {
    const p = add(text,'p');
    add(p,'strong',label + ' · ');
    add(p,'code',mac);
    add(p,'span',' · ' + mac.split(':').map(n => n.split('').join(' ')).join(', '));
  };
  address('Desk destination',room.destination);
  for (const f of room.frames) address(f.mark + ' source',f.source);
}

function readSlip(slip: HTMLElement, station: Ferry, text: boolean) {
  const w = station.reading;
  const title = add(slip,'h3',room.crossings[station.crossing].name);
  title.tabIndex = -1;
  if (station.isFiled(station.crossing)) add(title,'span',' · Filed');
  if (!w) {
    if (!text) slip.append(meter(slip.ownerDocument));
    add(slip,'p','The clerk cancelled the ferry. His letter came across anyway. How did it make the trip?','ferry-echo');
    add(slip,'p','Check the two copper links, read their shared port-channel, then send three marked frames. Compare I with II. Try III and IV for a different minimum.');
    add(slip,'p','Switching crossings clears the open readings. Your filed slips stay in the notebook.');
  } else {
    add(slip,'p','LACP · Dock ' + w.config.dockMode + ' · Quay ' + w.config.quayMode + ' · VLAN 20');
    table(slip,'Member readings',['Link','Carrier','Physical ends','Mb/s · duplex · VLAN','Local check'],links(w));
    if (station.stage >= 2) {
      const group = add(slip,'div','','ferry-stamp');
      add(group,'p','Eligible · ' + list(w.bundle.eligible) + ' · Minimum ' + w.bundle.minimum
        + (w.config.configuredMinimum === null ? ' (default here)' : ' (configured)'));
      add(group,'strong',state(w) + ' · Carrying ' + list(w.bundle.dataMembers) + ' · ' + w.bundle.nominalMbps + ' Mb/s');
      add(group,'p','STP · ' + (w.bundle.operational ? 'One port · ' + list(w.bundle.stpPorts) : 'No operational bundle port'));
    }
    if (station.stage >= 3) {
      table(slip,'Marked frames',['Mark','Dock out','Quay in','Desk'],marks(w));
      add(slip,'p','Desk cable ' + (w.config.deskLinkUp ? 'up' : 'down') + ' · ' + w.receipts + ' of 3 marks received.','ferry-echo');
      replay(slip,w);
    }
  }
  method(slip);
}
function next(station: Ferry) {
  const [id] = station.remaining();
  return id ? 'File ' + room.crossings[id].name + '.' : 'Both departures filed. Compare other crossings or leave.';
}

function open(panel: HTMLDialogElement, station: Ferry, mode: string, talk?:()=>void) {
  const machine = add(panel,'article','','ferry-log');
  const levers = add(machine,'div','','ferry-levers');
  const slip = add(machine,'section','','ferry-slip');
  const optical = button(levers,'Optical ticket',() => {
    machine.hidden = true;
    const unit = add(panel,'article','','x2-machine');
    stationSound(panel,'glass-case-lid');
    opticalTicket(unit,station.optical,mode === 'text',() => {
      unit.remove();
      machine.hidden = false;
      optical.focus();
    },talk);
  },'x2-start');
  const crossing = dial(levers,'Crossing',crossings.map(id => [id,room.crossings[id].name]));
  crossing.value = station.crossing;
  const echo = add(levers,'p','','ferry-mirror');
  echo.setAttribute('aria-hidden','true');
  const actions = add(levers,'div','','ferry-switches');
  const labels = ['Check members','Read Po7','Send F1–F3'];
  const keys = labels.map((label,i) => button(actions,label,() => {
    if (!station.inspect((i+1) as 1|2|3)) {
      status.textContent = 'Start with ' + labels[station.stage] + '.';
      return;
    }
    render();
    const w = station.reading!;
    if (i === 0 && w.members.some(member => !member.carrier)) stationSound(panel,'chain-ratchet');
    if (i === 2 && w.frames.some(frame => frame.dockEgress)) stationSound(panel,'capstan-hum');
    status.textContent = station.stage === 1 ? 'Eligible · ' + list(w.bundle.eligible) + '. Read Po7.'
      : station.stage === 2 ? state(w) + '. Send F1–F3 and check the desk.'
      : 'Read the slip. How much capacity remains, and how many marks arrived?';
  }));
  const jump = button(levers,'Read slip',() => slip.querySelector('h3')?.focus(),'ferry-jump');
  const knobs = add(levers,'div','','ferry-knobs');
  const rate = dial(knobs,'Nominal Mb/s',[['','—'],['0','0'],['100','100'],['200','200']]);
  const count = dial(knobs,'Desk receipts',[['','—'],['0','0'],['1','1'],['2','2'],['3','3']]);
  button(knobs,'File crossing',() => {
    const result = station.file(rate.value,count.value);
    if (!result) return;
    if (result.ok) render();
    status.textContent = result.ok ? 'Filed · ' + result.message + ' ' + next(station) : result.message;
  },'ferry-file');
  const status = add(levers,'p',next(station),'ferry-status');
  status.setAttribute('role','status');
  const help = flap(levers,'Ask the Chainwright');
  const hint = add(help,'p');
  hint.setAttribute('role','status');
  const requests = add(help,'div','','ferry-keys');
  for (const level of [1,2,3] as const) {
    button(requests,['Method','Worked step','Solution'][level-1]!,() => { hint.textContent = station.hint(level) ?? ''; });
  }
  function render() {
    echo.textContent = room.crossings[station.crossing].name;
    keys.forEach((key,i) => {
      const done = station.stage > i;
      key.dataset['read'] = String(done);
      key.setAttribute('aria-description',done ? 'Checked on this crossing' : 'Unchecked on this crossing');
    });
    slip.replaceChildren();
    readSlip(slip,station,mode === 'text');
    button(slip,'Back to controls',() => {
      if (station.stage === 3) rate.focus();
      else (keys[station.stage] ?? jump).focus();
    },'ferry-jump');
    knobs.hidden = station.stage < 3;
  }
  crossing.onchange = () => {
    if (!station.choose(crossing.value)) return;
    rate.value = count.value = '';
    help.open = false;
    hint.textContent = '';
    status.textContent = 'New crossing. Check both members.';
    render();
  };
  machine.addEventListener('focusin',event => {
    if (event.target instanceof HTMLElement) event.target.scrollIntoView({ block:'nearest', behavior:'instant' });
  });
  render();
}

function notebook(page: HTMLElement, station: Ferry) {
  opticalNotebook(page,station.optical);
  add(page,'h3','Chain Ferry · One fare');
  add(page,'p',next(station));
  for (const w of station.records()) {
    const slip = flap(page,w.name + ' · ' + w.bundle.nominalMbps + ' Mb/s');
    for (const row of links(w)) add(slip,'p',row.join(' · '));
    add(slip,'p','Minimum ' + w.bundle.minimum + ' · ' + state(w) + ' · Carrying ' + list(w.bundle.dataMembers));
    add(slip,'p','STP · ' + list(w.bundle.stpPorts) + ' · ' + w.receipts + ' of 3 marks received.');
    for (const row of marks(w)) add(slip,'p',row.join(' → '));
  }
  const hints = station.hints;
  if (hints.length) {
    const sheet = flap(page,'Help requested · ' + hints.length);
    for (const h of hints) {
      const id = crossings.find(key => h.hintId === room.id + '-' + key + '-hint-' + h.level);
      if (id) add(sheet,'p',room.crossings[id].name + ' · ' + ['Method','Worked step','Solution'][h.level-1]);
    }
  }
}

export function ferryInstrument(station: Ferry, talk?:()=>void) {
  let update: (() => void) | undefined;
  return {
    speaker:room.speaker, portrait, dialogue:room.dialogue, inspection:room.inspection + ' Open Optical ticket for the Diver’s separate fiber test.',
    objectiveId:room.lessonId, earned:() => false,
    dress(art: HTMLElement) { update = mooring(art,station); },
    prompt() {
      update?.();
      const w = station.reading;
      if (station.optical.view) return 'Open Optical ticket to resume the Diver’s work order.';
      if (!w) return next(station) + ' Optical ticket is optional.';
      const members = w.members.map(m => shortName(m.linkId) + (m.carrier ? ' up' : ' down')).join(' · ');
      return members + (station.stage >= 2 ? ' · ' + state(w) + ' · ' + w.bundle.nominalMbps + ' Mb/s'
        + (station.stage >= 3 ? ' · Desk ' + w.receipts + '/3' : ' · Send the marks.') : ' · Read Po7.');
    },
    open:(panel: HTMLDialogElement, mode: string) => open(panel,station,mode,talk),
    notebook:(page: HTMLElement) => notebook(page,station),
  };
}

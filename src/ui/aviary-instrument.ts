// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { stationSound } from '../presentation/city-sounds';
import room from '../../content/spec002/rooms/C08.json';
import { flights, queueLetter, type FlightPage, type FlightTrace } from '../domain/aviary';
import { findings, readings, type Aviary, type Reading } from '../state/aviary';
import { radioNotebook, radioTab } from './radio-ticket';
import { rooftop } from './aviary-etching';
import portrait from './association-keeper.svg?url';
import './aviary.css';

const profile = room.profile;
const sources = { beacons:'Read beacons', register:'Check register', policy:'Read policy' };

function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = '', cls = '') {
  const node = parent.ownerDocument.createElement(tag);
  if (cls) node.className = cls;
  node.textContent = text;
  parent.append(node);
  return node;
}

function key(parent: HTMLElement, label: string, action: () => void, cls = '') {
  const button = add(parent,'button',label,cls);
  button.type = 'button';
  button.onclick = () => {
    if (button.isConnected && !button.closest('[inert],[hidden],dialog:not([open])')) action();
  };
  return button;
}

function dial(parent: HTMLElement, label: string, values: Record<string,string>) {
  const control = add(parent,'label',label);
  const select = add(control,'select');
  select.setAttribute('aria-label',label);
  for (const [id, name] of Object.entries(values)) add(select,'option',name).value = id;
  const mirror = add(control,'span','','av-mirror');
  mirror.setAttribute('aria-hidden','true');
  const echo = () => { mirror.textContent = select.selectedOptions[0]?.textContent ?? ''; };
  select.addEventListener('change',echo);
  return { select, echo };
}

function flap(parent: HTMLElement, title: string) {
  const details = add(parent,'details');
  add(details,'summary',title);
  return details;
}

function line(parent: HTMLElement, title: string, body: string) {
  const row = add(parent,'p');
  add(row,'strong',title + ' · ');
  row.append(body);
}

function reference(parent: HTMLElement) {
  const glossary = flap(parent,'Reading key and spoken addresses');
  line(glossary,'AP','The access point bridges ordinary data between this wireless local area network (WLAN) and its wired uplink.');
  line(glossary,'SSID','The service set identifier is a network name. Here the two radio beacons advertise Iron Post.');
  line(glossary,'BSSID','A basic service set identifier names the particular radio cell here. A client has its own media access control (MAC) address.');
  line(glossary,'VLAN','A virtual local area network has a numeric identifier (VID). An AP policy maps the WLAN into a VLAN. The name alone cannot give the number.');
  line(glossary,'ACK','An acknowledgement from the access point covers reception on the radio link alone.');
  line(glossary,'Read aloud','Each pair of hexadecimal digits is one octet. Select any address to copy it.');
  for (const [label,mac] of [['Swift',profile.station],['Visitor',profile.visitor],['Desk',profile.desk.mac],
    ...profile.beacons.map(b => [b.radio + ' BSSID',b.bssid])] as const) {
    if (label && mac) line(glossary,label,mac + ' · ' + mac.split(':').map(o=>o.split('').join(' ')).join(', '));
  }
}

/** All eight stops remain available as text. The optional cursor never moves
 * on its own, and it does not generate another packet or another reading. */
function replay(parent: HTMLElement, page: FlightPage, trace: FlightTrace) {
  const { air, ack, uplink, admittedVid, egress, receipt } = trace;
  const trail = flap(parent,'Follow W1 · eight observations');
  const stops = [
    'Association · ' + (page.bssid ? profile.station + ' with ' + page.bssid : 'No entry for ' + profile.station),
    'Authorization · ' + (page.bssid ? page.authorization : 'No session'),
    'AP radio · ' + (air ? 'W1 received by ' + air.addr1 : 'No ordinary W1 data'),
    'Radio ACK · ' + (ack ? 'AP to ' + profile.station : 'None for W1'),
    'AP uplink · ' + (uplink ? 'W1 tagged VLAN ' + uplink.dot1qVid : 'No copy'),
    'Perch trunk · ' + (admittedVid ? 'Admitted VLAN ' + admittedVid : uplink ? 'Tag excluded' : 'No frame to admit'),
    'Access egress · ' + (egress.length ? egress[0] + ' sent untagged W1' : 'No copy'),
    'Desk · ' + (receipt ?? 'No W1 receipt'),
  ];
  const cursor = add(trail,'p','','av-stamp');
  cursor.setAttribute('role','status');
  let index = 0;
  const controls = add(trail,'div','','av-step');
  function refresh() {
    cursor.textContent = (index + 1) + ' of 8 · ' + stops[index];
  }
  key(controls,'Previous',() => { index = Math.max(index - 1,0); refresh(); });
  key(controls,'Step',() => { index = Math.min(index + 1,7); refresh(); });
  key(controls,'Skip to desk',() => { index = 7; refresh(); });
  key(controls,'Replay',() => { index = 0; refresh(); });
  refresh();
  const list = add(flap(trail,'Read every stop'),'ol');
  for (const stop of stops) add(list,'li',stop);
}

function envelope(parent: HTMLElement, page: FlightPage, trace: FlightTrace) {
  const detail = flap(parent,'Air and wire · field order');
  const { air, uplink } = trace;
  add(detail,'h4','802.11 · Radio');
  add(detail,'p','Stations contend for airtime with collision avoidance (CSMA/CA). This exercise follows one ordinary unicast without aggregation or retries.');
  if (air) {
    line(detail,'Direction','To distribution system (To DS 1, From DS 0)');
    line(detail,'Address 1',air.addr1 + ' · ' + page.radio + ' receiver, BSSID');
    line(detail,'Address 2',air.addr2 + ' · Swift, transmitter and source');
    line(detail,'Address 3',air.addr3 + ' · desk, destination');
    line(detail,'Payload',air.payload);
  } else add(detail,'p','No W1 data frame. The Swift held the letter.');
  add(detail,'h4','Ethernet · Wired AP uplink');
  add(detail,'p','The AP switches locally. This full-duplex link has no radio contention and no per-frame MAC ACK.');
  if (uplink) {
    line(detail,'Destination',uplink.dst + ' · desk');
    line(detail,'Source',uplink.src + ' · Swift');
    line(detail,'802.1Q tag','VID ' + uplink.dot1qVid);
    line(detail,'Payload',uplink.payload);
  } else add(detail,'p','No W1 on this wire. There is no tag or payload to inspect.');
  add(detail,'p','Selected fields only. This exercise does not supply check bytes or a higher-layer packet.');
}

function plate(parent: HTMLElement, station: Aviary) {
  const page = station.page;
  const title = add(parent,'h3',page.name);
  title.tabIndex = -1;
  if (station.filed(page.id)) add(title,'span',' · Filed');
  line(parent,'Skywell','Excellent radio path · supplied report');
  line(parent,'Swift',profile.station + ' · station band 11');
  if (station.readAlready('beacons')) {
    const header = add(parent,'div','','av-pair');
    for (const b of profile.beacons) {
      const beacon = add(header,'section');
      add(beacon,'h4',(b.radio === 'west' ? 'West' : 'East') + ' · SSID ' + b.ssid);
      add(beacon,'p','BSSID');
      add(beacon,'code',b.bssid);
    }
  }
  if (station.readAlready('register')) {
    add(parent,'h4','AP register · all current associations');
    const table = add(parent,'table');
    table.setAttribute('aria-label','Current associations and authorization');
    const head = add(add(table,'thead'),'tr');
    const columns = ['Station','BSSID','Authorization'];
    for (const name of columns) add(head,'th',name).scope = 'col';
    const body = add(table,'tbody');
    for (const entry of page.register) {
      const row = add(body,'tr');
      for (const [i,value] of [entry.station,entry.bssid,entry.admission].entries()) {
        const cell = add(row,'td');
        add(cell,'span',columns[i],'av-column').setAttribute('aria-hidden','true');
        add(cell,i < 2 ? 'code' : 'strong', value);
      }
    }
  }
  if (station.readAlready('policy')) {
    line(parent,'AP map','Iron Post → VLAN ' + page.policyVid + ' · local, no user override');
    line(parent,'Trunk','AP tags 10 and 20. Perch allows ' + page.allowed.join(', ') + '. Both ends use native 99.');
    line(parent,'Desk',profile.desk.mac + ' · access VLAN 20');
  }
  if (!readings.some(station.readAlready)) {
    add(parent,'p','Two letters vanished on fine mornings. Match the Swift’s leg band to the current register. Then follow W1 from the radio to the desk.','av-stamp');
    add(parent,'p','Compare flights I and II. The other reels are controls. Switching reels clears the open readings. Filed slips stay in your notebook.');
  }
  const trace = station.trace;
  if (trace) {
    const paper = add(parent,'section','','av-stamp');
    const voice = trace.ack ? '▲ W1 to ' + page.radio + ' · AP ACK' : '— W1 held · No ACK for W1';
    const tag = trace.uplink ? 'Tag ' + trace.uplink.dot1qVid + ' · ' + (trace.admittedVid ? 'Perch admits ' + trace.admittedVid : 'Perch rejects tag') : 'No W1 on trunk';
    const desk = trace.receipt ? '◆ Perch:desk sent untagged W1 · Desk received W1' : '◇ No access copy · No desk receipt';
    line(paper,'Air',voice);
    line(paper,'Wire',tag);
    add(paper,'strong',desk);
    replay(parent,page,trace);
    envelope(parent,page,trace);
  }
}

function setup(parent:HTMLElement) {
  const route = flap(parent,'How the Perch switch is set up');
  add(route,'p','W1 is an ordinary unicast. The switch knows the desk address on VLAN 20. Its only ports are the AP trunk and the desk’s access port. VLAN 10 has no other exit. No routing takes place here.');
  add(route,'p','The supplied radio readings describe these six snapshots only. They do not measure a live visit to the Skywell.');
}

function next(station: Aviary) {
  const [id] = station.missing();
  return id ? 'Investigate ' + room.flights[id].name + '.' : 'Both missing letters explained. Explore other flights or leave.';
}

function open(panel: HTMLDialogElement, station: Aviary, mode:string) {
  const deck = add(panel,'article','','av-deck');
  radioTab(panel,deck,station.radio,mode === 'text',reference);
  const controls = add(deck,'section','','av-console');
  const ticket = add(deck,'section','','av-ticket');
  ticket.setAttribute('aria-label','Aviary flight readings');
  const selector = dial(controls,'Flight record',Object.fromEntries(flights.map(id => [id,room.flights[id].name])));
  selector.select.value = station.page.id;
  selector.echo();
  const switches = add(controls,'div','','av-switches');
  const studs = new Map<Reading,HTMLButtonElement>();
  for (const r of readings) {
    const button = key(switches,sources[r],() => {
      if (!station.read(r)) return;
      render();
      stationSound(panel,r === 'register' ? 'perch-flap' : r === 'beacons' ? 'vane-spin' : 'patch-click');
      const remaining = readings.filter(k => !station.readAlready(k));
      status.textContent = remaining.length ? 'Read next · ' + sources[remaining[0]!] : 'All three sources read. Queue W1.';
    });
    button.setAttribute('aria-label',sources[r]);
    studs.set(r,button);
  }
  key(controls,'Queue W1',() => {
    const trace = station.queue();
    if (!trace) {
      status.textContent = 'Read all three sources first. ' + readings.filter(k => !station.readAlready(k)).map(k => sources[k]).join(' · ');
      return;
    }
    render();
    status.textContent = trace.ack ? 'AP radio ACK. Check the wire and the desk.' : 'W1 stayed in the queue. Read the register.';
  },'av-lever');
  const readTicket = key(controls,'Read flight slip',() => {
    ticket.querySelector('h3')?.focus();
  },'av-jump');
  const report = add(controls,'div','','av-report');
  const choice = dial(report,'Finding',{ '':'Choose a finding',...findings });
  choice.echo();
  key(report,'File finding',() => {
    const result = station.file(choice.select.value);
    if (!result) return;
    if (result.ok) render();
    status.textContent = result.ok ? 'Filed · ' + result.message + ' ' + next(station) : result.message;
  },'av-lever');
  const status = add(controls,'p',next(station),'av-output');
  status.setAttribute('role','status');
  const hints = flap(controls,'Ask the Keeper');
  const keys = add(hints,'div','','av-step');
  const advice = add(hints,'p');
  advice.setAttribute('role','status');
  for (const level of [1,2,3] as const) {
    key(keys,['Method','Worked step','Solution'][level-1]!,() => { advice.textContent = station.hint(level) ?? ''; });
  }
  setup(controls);
  function render() {
    ticket.replaceChildren();
    plate(ticket,station);
    const back = key(ticket,'Back to controls',() => {
      if (station.trace) choice.select.focus();
      else readTicket.focus();
    },'av-jump');
    back.classList.add('av-return');
    reference(ticket);
    for (const [r,button] of studs) {
      const read = station.readAlready(r);
      button.dataset['read'] = String(read);
      button.setAttribute('aria-description',read ? 'Read on this flight' : 'Unread on this flight');
    }
    report.hidden = !station.trace;
  }
  selector.select.onchange = () => {
    if (!station.choose(selector.select.value)) return;
    choice.select.value = '';
    choice.echo();
    hints.open = false;
    advice.textContent = '';
    status.textContent = 'New reel. Read each source, then queue W1.';
    render();
  };
  deck.addEventListener('focusin',e => {
    if (e.target instanceof HTMLElement) e.target.scrollIntoView({ block:'nearest', behavior:'instant' });
  });
  render();
}

function notebook(page: HTMLElement, station: Aviary) {
  radioNotebook(page,station.radio);
  add(page,'h3','Two missing letters');
  add(page,'p',next(station));
  for (const record of station.records()) {
    const trace = queueLetter(record);
    const entry = flap(page,record.name.split(' · ')[0] + ' · ' + findings[trace.finding]);
    line(entry,'Flight',record.name);
    line(entry,'Swift',profile.station + ' · ' + (record.bssid ?? 'No association'));
    line(entry,'Authorization',record.authorization);
    line(entry,'Radio',trace.ack ? 'W1 acknowledged at AP' : 'W1 held');
    line(entry,'Uplink',trace.uplink ? 'VLAN ' + trace.uplink.dot1qVid + ' · ' + (trace.admittedVid ? 'Admitted' : 'Excluded') : 'No W1');
    line(entry,'Desk',trace.receipt ?? 'No W1 receipt');
  }
  const hints = station.hints;
  if (hints.length) {
    const advice = flap(page,'Help requested · ' + hints.length);
    for (const hint of hints) {
      const id = flights.find(f => hint.hintId === room.id + '-' + f + '-hint-' + hint.level);
      if (id) line(advice,room.flights[id].name.split(' · ')[0]!,['Method','Worked step','Solution'][hint.level - 1]!);
    }
  }
}

export function aviaryInstrument(station: Aviary) {
  return {
    speaker:room.speaker, portrait, dialogue:room.dialogue, inspection:room.inspection,
    objectiveId:room.lessonId, earned:() => false, dress:rooftop,
    prompt:() => {
      const live = station.radio.view;
      if (!live || live.filed) return next(station);
      if (live.mode === 'guest-loan' && !live.meter) return live.path
        ? 'Take the kit to the Storm Observatory.' : 'Take the kit to the Skywell via Customs.';
      return 'Radio ticket · Open the west survey.';
    },
    open:(panel: HTMLDialogElement, mode:string) => open(panel,station,mode),
    notebook:(page: HTMLElement) => notebook(page,station),
  };
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import hall from '../../content/spec002/rooms/C11.json';
import { restoredLine, serviceBench, type ReviewService } from './span-instrument';
import { bridgeName, readCanopy, shortId, type CanopyReading } from '../state/canopy-reading';
import type { HallBriefing } from '../state/hall-briefing';
import type { CityIncident, IncidentView } from '../state/city-incident';
import type { CityRun } from '../state/types';
import { add, detail, log, octets, table } from './hall-paper';
import { confirmation, jackBench, membership, printTicket, retryButton } from './jack-instrument';
import { isPlainShortcut, preventHeldActivation } from './accessibility';
import { describePort } from './canopy-table';
import { cityKey } from './city-passages';
import { hallCrew, messengerCabinet, shutdownLever } from './hall-engraving';
import mirror from './recursive.svg?url';
import './hall.css';

const { messenger, gateway, comparison } = hall.stations;
const stationLine = 'Cedar ' + messenger.port + ' puts the messenger on VLAN ' + messenger.vid
  + '. The gateway at Alder ' + gateway.port + ' needs VLAN ' + gateway.vid + '.';
const routeLine = 'Alder A2–Cedar C1 is out. Birch B2–Cedar C2 now forwards on VLAN 10.';
const pending = '◇ No confirmed reply';
const afterFit = 'Check the restored span';
function station(page: HTMLElement, reading: HallBriefing, state: IncidentView | null) {
  const { ask, comparisonCopies } = reading;
  const stations = Object.values(state?.jacks ?? hall.stations);
  add(page,'p',state ? membership(state) : stationLine);
  table(page,'Hall access ports',['Jack','Station','Carrier','VLAN'],stations.map(s => [
    bridgeName('spec002:' + s.bridge) + ' ' + s.port, s.name, s.mac ? '● Up' : '× Down', 'Access ' + s.vid,
  ]));
  add(page,'p','▶ Each occupied jack forwards within its VLAN.');
  if (state?.repair || state?.receipt || state?.link.installationId) {
    printTicket(page,state);
    add(page,'p','5 · Work the jacks to change the lead or send a request.');
    return;
  }
  add(page,'p','One request, untagged at C3. The comparison station at ' + comparison.port + ' saw ' + comparisonCopies
    + ' copy in VLAN ' + ask.classifiedVlan!.vid + '. None reached the gateway.');
  add(page,'strong',pending,'hall-pending');
  const exact = detail(page,'Address rows and observed copies');
  add(exact,'p','Each virtual local area network (VLAN) forms a separate broadcast district. The installation plate lists each media access control (MAC) address. These are equipment labels. The messenger starts with an empty neighbour cache.');
  for (const s of stations) {
    if (!s.mac) continue;
    add(exact,'h4',s.port + ' · ' + s.name);
    log(exact,[['IPv4',s.address],['MAC',s.mac],['By octet',octets(s.mac)]]);
  }
  add(exact,'h4','Address Resolution Protocol (ARP) · request');
  add(exact,'p','The messenger asks for the supplied gateway. Cedar assigns the untagged request to the data VLAN at the arrival jack.');
  log(exact,[['Ingress', shortId(ask.ingressPortId!) + ' · VLAN ' + ask.classifiedVlan!.vid],
    ['Destination','ff:ff:ff:ff:ff:ff · broadcast'],['Target IPv4',gateway.address],
    ['C5 received',comparisonCopies + ' · VLAN ' + comparison.vid],['C2 sent','0 · VLAN 10 only'],
    ['A3 received',0],['Gateway answer','None'],['Time','Tick ' + ask.tick + ' · revision ' + reading.tree.revision]]);
  const row = ask.databaseAfter.rows[0]!;
  add(exact,'p','Cedar’s forwarding table was empty. It learned one source. Birch and Alder saw no traffic from this request.');
  log(exact,[['Source MAC',row.mac],['VLAN',row.vid],['Port',shortId(row.portId)],['Last seen','Tick ' + row.lastSeenTick]]);
  const wire = detail(exact,'Read the 64 octets');
  add(wire,'p','Ethernet type 0x0806 · operation 1. The six zero target hardware octets are one example. The final four octets are a valid frame check sequence.');
  log(wire,[['Destination','ff:ff:ff:ff:ff:ff · F F, F F, F F, F F, F F, F F'],
    ['Source',messenger.mac],['Type','0x0806 · ARP'],['Link format','1 · Ethernet'],
    ['Network format','0x0800 · Internet Protocol version 4 (IPv4)'],['Address lengths','6 and 4 octets'],
    ['Operation','1 · request'],['Sender hardware',messenger.mac],['Sender IPv4',messenger.address],
    ['Target hardware','00:00:00:00:00:00'],['Target IPv4',gateway.address],['Padding','18 zero octets'],
    ['Frame check','69 72 a9 ce']]);
  add(wire,'code',hall.requestHex);
  add(page,'h4','5 · Work the jacks with either crew');
  const list = add(page,'ul');
  for (const method of hall.repairs) add(list,'li',method);
  add(page,'p','Retest for a reply and zero copies of the VLAN 10 broadcast at C5.');
}

function spans(page: HTMLElement, reading: HallBriefing, state: IncidentView | null) {
  const fitted = !!state?.link.installationId;
  add(page,'p',fitted ? restoredLine : routeLine);
  add(page,'p',fitted ? '▶ Cedar reaches Alder on the direct span. The alternate hears reports and discards ordinary data.' :
    '▶ Cedar reaches Alder through Birch. The surviving spans carry VLAN 10 only. Each end adds 4 to the cost of a received route.');
  add(page,'strong',state ? confirmation(state) : pending,state?.proof ? 'jack-proof' : 'hall-pending');
  add(page,'p',state?.proof ? fitted ? 'The directed answer reached the messenger on C1. Check the exercise on 3.'
    : 'The directed answer reached the messenger through Birch. There is no spare path yet.'
    : 'Both ends must forward. A working route still needs a fresh answer addressed to the messenger.');
  portReadings(page,fitted ? readCanopy('span',0,state.attempt) : reading.tree);
}

function portReadings(page: HTMLElement, tree: CanopyReading) {
  if (!tree.root) add(page,'p','Converging · Costs and roles show earlier bridge reports. Read the carrier and forwarding columns for the current state.');
  table(page,'VLAN 10 span ends',['Port','Peer','Carrier','Role','State'],tree.leaves.map(p => {
    const d = describePort(p);
    return [p.name + ' ' + p.id,p.peerId,d.carrier,d.role,d.state];
  }));
  const readings = detail(page,'Exact port reports');
  add(readings,'p','Rapid Per-VLAN Spanning Tree Plus (Rapid PVST+) · VLAN 10 · revision ' + tree.revision
    + '. A bridge protocol data unit (BPDU) carries the root bridge ID, cost, sender ID and sending port ID. A bridge ID pairs priority with a media access control (MAC) address.');
  for (const p of tree.leaves) {
    const d = describePort(p);
    const leaf = detail(readings,p.name + ' ' + p.id + ' · ' + d.carrier);
    log(leaf,[['Port ID',p.end.protocolPortId],['Receiving cost',p.end.receivingCost],
      ['Learns sources',p.end.learnDataSource ? 'Yes' : 'No'],['Processes BPDUs',p.end.processesBpdu ? 'Yes' : 'No'],
      ['Local bridge',p.bridge.bid],['Root',p.root],['Root ID',p.rootBid],['Root cost',p.bridge.rootCost],
      ['Root port',d.rootPort],['Span',d.span]]);
    add(leaf,'h4',d.direction);
    if (p.prior) add(leaf,'p',p.up ? 'This earlier report predates the loss.' : 'This report predates the failure. The port is out of service.');
    log(leaf,[['Direction',d.route],['Reported root',p.report.rootBid],['Advertised cost',p.report.advertisedCost],
      ['Sender ID',p.report.senderBid],['Sending port',p.report.senderPortId],['Cost via sender',d.via]]);
    const byOctet = detail(leaf,'Read bridge IDs by octet');
    const name = (bid: string) => {
      const [priority,mac] = bid.split('/');
      return priority + ' · ' + octets(mac!);
    };
    log(byOctet,[['Local',name(p.bridge.bid)],['Root',name(p.rootBid)],
      ['Reported root',name(p.report.rootBid)],['Sender',name(p.report.senderBid)]]);
  }
}

function service(page: HTMLElement, reading: HallBriefing, state: IncidentView | null) {
  add(page,'p',reading.text.reply,'hall-voice');
  add(page,'p',reading.text.order);
  add(page,'h4','Before certifying service');
  add(page,'p',hall.checks);
  add(page,'p',reading.text.test);
  add(page,'strong',state ? confirmation(state) : pending,state?.proof?'jack-proof':'hall-pending');
}

function isolation(page: HTMLElement, state: IncidentView, mode: string, review: ReviewService) {
  const keys = new Map<string,HTMLButtonElement>();
  const rig = add(page,'div','','jack-rig hall-lever');
  if (mode !== 'text') rig.append(shutdownLever(page.ownerDocument));
  add(rig,'strong','Hearing open · Nothing isolated');
  const open = review.offer('IC-E3',null);
  open.className = 'jack-send';
  open.setAttribute('aria-haspopup','dialog');
  cityKey(open,'V');
  keys.set('V',open);
  rig.append(open);
  add(page,'p',state.proof ? confirmation(state) + '. Isolation would cut that service.'
    : state.receipt ? 'C5 heard the request on VLAN 20. The gateway never received it.'
    : 'The messenger has no confirmed reply on this setup.');
  add(page,'p',hall.notice);
  if (state.link.settingId || state.link.installationId || state.receipt) {
    add(page,'p','Retry returns C3 to VLAN 20 with A2–C1 out. You keep your crew, notes and hints. Old tests become stale.');
    retryButton(page,keys,review.retry);
  }
  return keys;
}

function open(panel: HTMLDialogElement, mode: string, reading: HallBriefing, incident: CityIncident,
  redraw: (state: IncidentView) => void, review?: ReviewService, retried = false) {
  const stationBook = add(panel,'div','','hall-bench');
  // Firefox can leave the next multi-line control partly below the fold.
  // Reveal the whole target on both forward and reverse keyboard travel.
  stationBook.addEventListener('focusin',event => {
    if (event.target instanceof HTMLElement) event.target.scrollIntoView({ block:'nearest',behavior:'instant' });
  });
  const desk = add(stationBook,'section','','hall-desk');
  add(desk,'h3',reading.crew.charter.name + ' · Briefing');
  const gauge = mode !== 'text' ? add(desk,'div','','hall-gauge') : null;
  function update(state: IncidentView | null) {
    const { messenger: at } = state?.jacks ?? hall.stations;
    if (gauge) {
      gauge.dataset['district'] = String(at.vid);
      gauge.replaceChildren();
      gauge.setAttribute('aria-hidden','true');
      add(gauge,'span',at.port + ' · ' + at.vid);
      add(gauge,'b',at.vid === gateway.vid ? '=' : '≠');
      add(gauge,'span',gateway.port + ' · ' + gateway.vid);
    }
    if (state) redraw(state);
  }
  update(incident.read());
  const duty = add(desk,'p',reading.text.scene,'hall-on-duty');
  const switches = add(desk,'div','','hall-switches');
  switches.setAttribute('role','group');
  switches.setAttribute('aria-label','Inspect the hearing orders');
  const note = add(desk,'p','','hall-safe');
  const page = add(stationBook,'section','','hall-slip');
  let jackKeys: Map<string,HTMLButtonElement> | undefined;
  const pages = [
    ['Read station','Messenger station',station],
    ['Read spans','Surviving spans',spans],
    [reading.action,reading.action,service],
    [hall.isolation,hall.isolation,null],
    ['Work the jacks','Cedar · Patch the messenger',null],
  ] as const;
  const controls = pages.map(([name],index) => {
    const button = add(switches,'button',name + ' ');
    button.type = 'button';
    if (index === 4) button.setAttribute('aria-description','Choose a VLAN 10 jack and retest the gateway.');
    else if (index >= 2) button.setAttribute('aria-description','Preview this order. Nothing changes.');
    cityKey(button,String(index+1));
    button.onclick = () => { if (panel.open && button.isConnected) read(index,true); };
    return button;
  });
  function read(selected: number, focus = false) {
    const [,title,fill] = pages[selected]!;
    for (const [index,control] of controls.entries()) control.setAttribute('aria-pressed',String(index === selected));
    note.textContent = fill ? 'Reading this order leaves the record unchanged.'
      : 'You can try both repairs. Testing leaves the hearing open.';
    page.replaceChildren();
    const state = incident.read();
    const fitted = !!state?.link.installationId;
    controls[2]!.firstChild!.textContent = (fitted ? afterFit : reading.action) + ' ';
    duty.textContent = fitted ? 'Span Works has fitted the replacement for A2–C1.' : reading.text.scene;
    const heading = add(page,'h3',retried && selected === 4 ? 'Attempt ' + state?.attempt + ' · Back in preparation' :
      fitted && selected === 2 ? 'Span Works · Prove the return' :
      fitted && selected === 1 ? 'Live spans' : title);
    heading.tabIndex = -1;
    jackKeys = undefined;
    if (selected === 2 && state) {
      note.textContent = state.identity.charter === 'courier-escort' && state.proof
        ? 'Signing leaves A2–C1 for the next shift. You can still go back before signing.'
        : 'Check each reading. The hearing stays open until you sign.';
      jackKeys = serviceBench(page,incident,state,mode,() => {
        update(incident.read());
        read(selected,true);
      },portReadings,review);
    } else if (selected === 3 && state && review) {
      note.textContent = 'Read the shutdown warning first. Only your signature closes the Hall.';
      jackKeys = isolation(page,state,mode,review);
    } else if (fill) fill(page,reading,state);
    else if (selected === 4 && state) {
      note.textContent = retried ? 'Your charter stands. Earlier tests are stale. Choose either repair and retest.'
        : 'Retry resets the jacks and span. Old tests become stale. Your crew, notes and hints stay.';
      jackKeys = jackBench(page,incident,update,review?.retry);
    }
    else add(page,'p','This bench needs a current signed job and its bound docket.');
    const back = add(page,'button','Back to orders','hall-back');
    back.type = 'button';
    back.onclick = () => controls[selected]!.focus();
    if (focus) {
      heading.focus({ preventScroll:true });
      // On a stacked page, bring the sockets into view with their heading.
      const stacked = desk.getBoundingClientRect().bottom <= page.getBoundingClientRect().top+1;
      heading.scrollIntoView({block:stacked ? 'start':'nearest',behavior:'instant'});
    }
  }
  const listener = new AbortController();
  // Native close is queued. The same dialog can already be showing a new
  // station when the old close arrives. Retire only the superseded book.
  panel.addEventListener('close',() => {
    if (!panel.open || !stationBook.isConnected) listener.abort();
  },{signal:listener.signal});
  panel.addEventListener('keydown',event => {
    if (!panel.open || !stationBook.isConnected) return;
    // A held activation must not fire the next control after focus moves.
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
    if (!isPlainShortcut(event)) return;
    const control = /^[1-5]$/.test(event.key) ? controls[Number(event.key)-1] : jackKeys?.get(event.key.toUpperCase());
    if (!control) return;
    event.preventDefault();
    control.click();
  },{signal:listener.signal});
  if (retried) {
    read(4);
    retried = false;
    // showModal runs after the book is filled. Focus the fresh setup only
    // once it belongs to the topmost dialog, including on a stacked page.
    queueMicrotask(() => {
      if (!panel.open || !page.isConnected) return;
      const heading = page.querySelector('h3')!;
      heading.focus({preventScroll:true});
      heading.scrollIntoView({block:'start',behavior:'instant'});
    });
  } else read(0);
}

/** A closed case has no active jack bench. Keep its discarded trials legible
 * alongside the ruling, and list the span work omitted from the jack log. */
export function earlierTrials(page: HTMLElement, run: CityRun, closed: boolean) {
  let list: HTMLElement | undefined;
  for (const e of run.journal.evidence) {
    if (!e.stale || e.roomId !== hall.id || e.profileId !== hall.profileId ||
      e.caseId !== 'spec002:gateway-check' || e.observerId !== 'spec002:messenger') continue;
    let label: string;
    switch (e.stepId) {
      case 'access-jack':
      case 'access-probe':
        if (!closed) continue;
        label = e.fields['ingress'] + ' · VLAN ' + e.fields['vid'] + ' · ' +
          (e.stepId === 'access-jack' ? 'Jack selected' : e.fields['gatewayReply'] ? 'Reply returned' : 'No reply');
        break;
      case 'span-installed': label = 'Fitted A2–C1'; break;
      case 'rehearse-loss': label = 'Rehearsal · Lost A2–C1'; break;
      case 'rehearsal-settled': label = 'Rehearsal · C2 forwarding'; break;
      case 'gateway-return': label = 'Rehearsal · Reply at ' + e.fields['receivedAt']; break;
      default: continue;
    }
    list ??= detail(page,closed ? 'Stale Hall readings' : 'Earlier span trials');
    add(list,'p','Stale · ' + e.staleReason + ' · Attempt ' + e.attempt +
      ' · Revision ' + e.configurationRevision + ' · ' + label);
  }
}

export function hallInstrument(reading: HallBriefing, incident: CityIncident, art: HTMLElement, stage: HTMLElement, controls: HTMLElement,
  keeper: HTMLButtonElement | undefined, talk: (opener: HTMLButtonElement) => void, review?: ReviewService) {
  const doc = art.ownerDocument;
  const room = stage.parentElement!;
  room.dataset['hearing'] = reading.crew.option;
  if (keeper) controls.append(keeper);
  let cabinet = messengerCabinet(doc,incident.read()?.jacks);
  const redraw = (state: IncidentView) => {
    const next = messengerCabinet(doc,state.jacks);
    cabinet.replaceWith(next);
    cabinet = next;
  };
  art.append(cabinet,hallCrew(doc,reading.crew.option === 'span-works'));
  const portrait = add(art,'img','','hall-mirror');
  portrait.alt = '';
  portrait.onerror = () => { portrait.hidden = true; };
  portrait.onload = () => { portrait.hidden = false; };
  portrait.src = mirror;
  const witness = add(stage,'button',hall.speaker + ' ','hall-witness');
  witness.type = 'button';
  witness.onkeydown = preventHeldActivation;
  cityKey(witness,'R');
  witness.setAttribute('aria-label','Talk to ' + hall.speaker);
  witness.onclick = () => { if (witness.isConnected && !witness.closest('[hidden],[inert]')) talk(witness); };

  function notebook(page: HTMLElement) {
    add(page,'h3','Open hearing · ' + reading.crew.charter.name);
    const state = incident.read();
    add(page,'p',state ? membership(state) : stationLine);
    add(page,'p',(state?.link.installationId ? restoredLine : routeLine) + ' ' + (state ? confirmation(state) : pending) + '.');
    if (state?.checked) {
      const f = state.checked.fields;
      add(page,'p','Taps · ' + f.out.join(' · ') + (f.back.length ? ' · Return · ' + f.back.join(' · ') : '') + '.');
      add(page,'p','C5 saw ' + f.vlan20Copies + (f.vlan20Copies === 1 ? ' copy' : ' copies') +
        ' of the VLAN ' + f.vid + ' broadcast.');
    }
    if (state?.history.length) {
      const slips = detail(page,'Jack readings by revision');
      const prior = state.link.installationId ? 'Earlier · Configuration changed' : 'Earlier · Jack assignment changed';
      for (const e of state.history) {
        const status = e.staleReason === 'Retry from Preparation' ? 'Stale · Retry from Preparation · Attempt ' + e.attempt
          : e.configurationRevision !== state.revision ? prior
          : e.attempt !== state.attempt ? 'Earlier attempt'
          : e.stale ? 'Earlier · ' + e.staleReason : 'Current';
        add(slips,'p',status + ' · Revision ' + e.configurationRevision + ' · ' + e.fields['ingress'] + ' · VLAN ' +
          e.fields['vid'] + ' · ' + (e.stepId === 'access-jack' ? 'Jack selected' :
            e.fields['gatewayReply'] ? 'Reply returned' : 'No reply'));
      }
    }
    const works = incident.span.read();
    if (works?.phase === 'review') {
      add(page,'p','✓ Rehearsal complete · C2 forwarded through Birch. The reply reached ' +
        works.test.fields.receivedAt + '. C5 saw zero copies. The live span stayed in service.');
    } else if (works && works.phase !== 'fit') add(page,'p','Rehearsal pending · 6 then 3 to check failover.');
    if (state?.proof && reading.crew.option === 'courier-escort') {
      add(page,'p','6 · Review One Good Branch (3) or isolation (4). The next shift must still replace A2–C1.');
    } else add(page,'p',(state?.link.installationId ? 'Review the restoration' : reading.action) +
      ' or deliberate isolation. Read both orders at the station with 6.');
  }
  let fromRetry = review?.fromRetry ?? false;
  return {
    witness, portrait, speaker:hall.speaker, source:mirror, notebook,
    speech:[hall.line,reading.crew.charter.name + ' · ' + reading.text.reply,hall.challenge],
    get order() { return incident.read()?.link.installationId ? afterFit : reading.action; },
    get caption() { return (incident.read()?.link.installationId ? 'Span Works has fitted A2–C1.' : reading.text.scene) + ' ' + hall.scene; },
    prompt:'6 · Inspect the messenger station. R · Question the mirror.',
    open(panel: HTMLDialogElement, mode: string) {
      open(panel,mode,reading,incident,redraw,review,fromRetry);
      fromRetry = false;
    },
  };
}

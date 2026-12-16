// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { stationSound } from '../presentation/city-sounds';
import room from '../../content/spec002/rooms/C06.json';
import type { CrossingResult, Landing, Loom } from '../domain/tagbridge';
import type { CityObservation } from '../state/exchange-journal';
import { nativeFinding, type TagLoom } from '../state/tagbridge';
import { tagbridgeArtwork, impression } from './tagbridge-etching';
import portrait from './tag-weaver.svg?url&no-inline';
import './tagbridge.css';

function add<K extends keyof HTMLElementTagNameMap>(host: HTMLElement, tag: K, text = '', cls = '') {
  const el = host.ownerDocument.createElement(tag);
  el.className = cls;
  if (text) el.textContent = text;
  host.append(el);
  return el;
}
function push(host: HTMLElement, label: string, action: () => void, cls = '') {
  const button = add(host,'button',label,cls);
  button.type = 'button';
  button.onclick = () => {
    if (button.isConnected && !button.closest('dialog:not([open]),[inert],[hidden]')) action();
  };
  return button;
}
function dial(host: HTMLElement, title: string, options: string[][]) {
  const label = add(host,'label',title);
  const select = add(label,'select');
  select.setAttribute('aria-label',title);
  for (const [value,words] of options) add(select,'option',words).value = value!;
  return select;
}
function fold(host: HTMLElement, label: string) {
  const leaf = add(host,'details');
  add(leaf,'summary',label);
  return leaf;
}
function line(host: HTMLElement, title: string, text: string) {
  const el = add(host,'p');
  add(el,'strong',title + ' · ');
  add(el,'span',text);
  return el;
}
const short = (id: string) => id.replace(/^spec002:/,'');
const native = (p: Loom[Landing]) => p.native + (p.tagged ? ' tagged' : ' untagged');
const sideName = (side: Landing) => side === 'west' ? 'West' : 'East';
const description = (r: CrossingResult) => !r.span ? 'No span copy. West’s allowed list holds this letter back.'
  : !r.landing ? 'East rejected the tag before learning. No copy left the east bridge.'
  : 'One untagged copy left ' + short(r.edgePortId!) + '. No host reply was measured.';

function settings(host: HTMLElement, s: TagLoom['view']['spindle']) {
  const page = fold(host,'Read the port records');
  add(page,'p','Illustrated switch records. These commands only read the exercise.');
  for (const side of ['west','east'] as const) {
    const plate = s.loom[side];
    const entry = s[side];
    add(page,'h4',sideName(side) + ' · show interfaces trunk');
    if (!entry) {
      add(page,'p',short(plate.portId) + ' · Lift this stencil to see its settings.');
      continue;
    }
    line(page,short(plate.portId),'Revision ' + entry.configurationRevision + ' · step ' + entry.tick + ' · carrier up · 802.1Q trunk');
    line(page,'Allowed VLANs',plate.allowed.join(', '));
    line(page,'Native VLAN',native(plate));
    for (const jack of plate.access) line(page,short(jack.portId),'Access · untagged data VLAN ' + jack.vid);
  }
  add(page,'p','These switch ports forward within their permitted VLANs. Each trial begins with empty forwarding tables. The plates describe configuration. A copy requires a send.');
}
function glossary(host: HTMLElement) {
  const guide = fold(host,'Key to the loom');
  line(guide,'VLAN','Virtual local area network. Each district here is a separate broadcast domain.');
  line(guide,'Trunk','One link carries several VLANs. A sender checks its allowed list. The receiver checks its own.');
  line(guide,'Native','Each end assigns its own native VLAN to an untagged arrival. These looms send native traffic untagged. Other profiles may tag it.');
  line(guide,'Default and management','A starting VLAN assignment and the network used to manage a switch are separate from native treatment.');
  line(guide,'SVI','A switch virtual interface is a logical interface for one VLAN. Moving traffic between VLANs needs a Layer 3 function.');
  line(guide,'802.1Q','In this exercise the tag has four octets. Its tag protocol identifier is 81 00. The last two octets carry the following fields.');
  line(guide,'PCP','Priority code point · three priority bits.');
  line(guide,'DEI','Drop eligible indicator · one bit for drop eligibility.');
  line(guide,'VID','VLAN identifier · twelve bits. Only this field picks a district here.');
  line(guide,'MAC','Media access control. Each address here has six octets.');
  line(guide,'FCS','Frame check sequence. Each sender computes the check over the frame it sends.');
  line(guide,'IPv4','Internet Protocol version 4. The letter’s packet stays the same.');
}

function journey(host: HTMLElement, draw: CrossingResult) {
  const flap = fold(host,'Follow the letter');
  const west = draw.trace.steps[0]!, east = draw.trace.steps[1];
  const span = draw.span, landing = draw.landing;
  const stops = [
    'West receives ' + draw.access.length + ' untagged octets at ' + short(west.ingressPortId!) + '. ' + west.classificationReason,
    span ? 'West sends ' + span.length + ' octets at west-span. ' + (span.tag ? 'Tag ' + span.tag : 'Untagged native traffic')
      + ' · FCS ' + span.fcs + '.' : 'West excludes VLAN 20 at west-span. There is no copy for East to receive.',
  ];
  if (east) {
    stops.push('East reads the same ' + span!.length + ' octets at east-span. ' + east.classificationReason);
    stops.push(landing ? 'East sends ' + landing.length + ' octets · FCS ' + landing.fcs + '. ' + description(draw)
      : 'No East learning or forwarding. The span still carried a frame.');
  }
  const caption = add(flap,'p');
  caption.setAttribute('role','status');
  let index = 0;
  const row = add(flap,'div','','tag-row');
  const replay = push(row,'Replay',() => show(0));
  const back = push(row,'Back',() => show(index-1));
  const next = push(row,'Step',() => show(index+1));
  const end = push(row,'Skip to end',() => show(stops.length-1));
  function show(i:number) {
    // Read the observed wire transformations only on a forward step.
    if (i === index+1) {
      if (i === 1 && span?.tag) stationSound(host,'die-punch');
      if (i === 3 && span?.tag && landing?.tag === null) stationSound(host,'foil-peel');
      if ((i === 1 && !span) || (i === 3 && east && !landing)) stationSound(host,'gate-knock');
    }
    index = i;
    caption.textContent = (i+1) + ' / ' + stops.length + ' · ' + stops[i];
    const focus = host.ownerDocument.activeElement;
    back.disabled = i === 0;
    next.disabled = end.disabled = i === stops.length-1;
    if (back.disabled && focus === back) next.focus();
    if (end.disabled && (focus === next || focus === end)) replay.focus();
  }
  show(0);
  row.setAttribute('aria-label','Paused at every stop. Replay reads this slip without sending again.');
  row.setAttribute('role','group');
}
function wireOrder(host: HTMLElement, draw: CrossingResult) {
  const page = fold(host,'Ordered fields and MAC octets');
  const values = [['West',draw.access],['Span',draw.span],['East',draw.landing]] as const;
  const selector = dial(page,'Tap',values.map(([tap],i) => [String(i),tap]));
  const body = add(page,'div');
  function show() {
    const [tap,frame] = values[selector.selectedIndex]!;
    body.replaceChildren();
    if (!frame) { add(body,'p',tap + ' · no copy. There are no bytes to read.'); return; }
    add(body,'h4',tap + ' · ' + frame.length + ' octets · NQ at offset ' + frame.nqOffset);
    const list = add(body,'ol');
    for (const [name,address] of [['Destination MAC',frame.destination],['Source MAC',frame.source]] as const) {
      const row = add(list,'li',name + ' ');
      add(row,'code',address);
      add(row,'p',address.toUpperCase().split(':').map(pair => pair.split('').join(' ')).join(', '));
    }
    if (frame.tag) {
      add(list,'li','802.1Q · ' + frame.tag + ' · PCP ' + frame.pcp + ' · DEI ' + frame.dei + ' · VID ' + frame.vid);
    }
    add(list,'li','EtherType · ' + frame.etherType);
    add(add(list,'li','IPv4 packet · '),'code',frame.packet);
    add(list,'li','Padding · ' + frame.padding);
    add(list,'li','FCS · ' + frame.fcs);
  }
  selector.onchange = show;
  show();
}
function counters(host: HTMLElement, draw: CrossingResult) {
  const page = fold(host,'Six links and both tables');
  const table = add(page,'table');
  add(table,'caption','Outgoing copies on station links');
  const header = add(add(table,'thead'),'tr');
  for (const label of ['Port','Copies']) add(header,'th',label).scope = 'col';
  const body = add(table,'tbody');
  draw.counts.forEach((n,i) => {
    const row = add(body,'tr');
    add(row,'th',(i < 3 ? 'west-' : 'east-') + ['desk','office','registry'][i%3]).scope = 'row';
    add(row,'td',String(n));
  });
  for (const step of draw.trace.steps) {
    const vid = step.classifiedVlan?.vid ?? 'refused';
    add(page,'h4',short(step.observerId) + ' · show mac address-table');
    line(page,short(step.ingressPortId!),'VLAN ' + vid + ' · step ' + step.tick + ' · before empty');
    for (const r of step.databaseAfter.rows) line(page,'After',r.mac + ' · ' + short(r.portId) + ' · VLAN ' + r.vid);
    if (!step.databaseAfter.rows.length) line(page,'After','Empty');
    add(page,'p',step.reason);
  }
  if (!draw.span) add(page,'p','No receive at East. Its table remains empty.');
}
function pageOfReadings(host: HTMLElement, entries: CityObservation[]) {
  if (!entries.length) return;
  const turns = [...entries].reverse();
  const select = dial(host,'Turn to',turns.map((_,i) => [String(i),String(entries.length-i)]));
  const body = add(host,'div');
  function show() {
    const e = turns[select.selectedIndex]!;
    const f = e.fields;
    body.replaceChildren();
    line(body,short(e.observerId),e.stale ? 'Stale · ' + e.staleReason : 'Recorded');
    add(body,'p',short(e.caseId) + ' · attempt ' + e.attempt + ' · revision ' + e.configurationRevision + ' · tick ' + e.tick);
    if (e.profileId === room.plateProfileId) {
      line(body,'Allowed',String(f['allowed']));
      line(body,'Native',String(f['native']) + ' untagged');
    } else {
      line(body,short(String(f['ingressPortId'])),String(f['receivedTag'] ?? 'Untagged') + ' · FCS ' + f['suppliedFcsHex']);
      line(body,'Outgoing ports',String(f['observedEgress']) || 'None');
      add(body,'p',e.result);
      if (f['filedVid'] !== undefined) line(body,'Filed','Span VID ' + f['filedVid'] + ' · native ' + f['filedNative'] + ' · plain desk copy');
    }
  }
  select.onchange = show;
  show();
}
function notebook(page: HTMLElement, instrument: TagLoom) {
  const pocket = add(page,'div','','tag-notes');
  add(pocket,'h3','The crossing register');
  add(pocket,'p',instrument.view.earned ? 'O04 stamped. The loom stays open for practice.' : 'Bring a filed swatch, read both stencils and file the fresh crossing.');
  if (instrument.comparison) add(pocket,'p','Comparison punched · West held 20 and sent 10 on the same allowed lists.');
  if (instrument.hints.length) line(pocket,'Hints consulted',instrument.hints.map(h => room.hints[h.level-1]!.name).join(', '));
  pageOfReadings(pocket,instrument.history);
}

function open(panel: HTMLDialogElement, instrument: TagLoom, mode: string) {
  const base = add(panel,'div','','tag-press');
  const main = add(base,'section','','tag-box');
  const trial = dial(main,'Trial',Object.entries(room.trials).map(([value,info]) => [value,info.dial]));
  trial.value = instrument.view.trial;
  const aim = add(main,'p','','tag-aim');
  const pair = add(main,'div','','tag-pair');
  function stencil(side: Landing) {
    const frame = add(pair,'section');
    const key = push(frame,'Read ' + side,() => {
      instrument.read(side);
      refresh();
    });
    const plate = add(frame,'p');
    plate.id = 'trunk-' + side;
    key.setAttribute('aria-describedby',plate.id);
    return () => {
      const s = instrument.view.spindle;
      key.setAttribute('aria-pressed',String(!!s[side]));
      plate.replaceChildren();
      if (!s[side]) { plate.textContent = 'Stencil closed'; return; }
      const p = s.loom[side];
      add(plate,'strong','Allowed ' + p.allowed.join(' · '));
      add(plate,'span','Native ' + native(p));
    };
  }
  const west = stencil('west'), east = stencil('east');
  const compare = add(main,'p','','tag-compare');
  compare.setAttribute('aria-live','polite');
  const send = push(main,'Send letter',() => {
    if (!instrument.send()) return;
    clearSlip();
    refresh();
    focusSlip();
  },'tag-send');
  const hinges = add(main,'div','','tag-hinges');
  const hint = fold(main,'Ask the Weaver');
  const actions = add(hint,'div','','tag-row');
  const words = add(hint,'p');
  words.setAttribute('role','status');
  for (const level of [1,2,3] as const) push(actions,room.hints[level-1]!.name,() => {
    words.textContent = instrument.hint(level) ?? '';
  });
  const slip = add(base,'section','','tag-slip');
  const title = add(slip,'h3','Crossing slip');
  title.tabIndex = -1;
  const message = add(slip,'p','','tag-message');
  message.setAttribute('role','status');
  const meter = add(slip,'div','','tag-meter');
  const answers = add(slip,'div','','tag-fields');
  const vid = add(add(answers,'label','Span VID'),'input');
  vid.setAttribute('aria-label','Span VID');
  vid.maxLength = 12;
  vid.autocomplete = 'off';
  vid.spellcheck = false;
  const nativePair = dial(answers,'Native pair',[['','Choose'],['99','99 plain'],['10','10 plain'],['different','Differ']]);
  const edge = dial(answers,'East desk',[['','Choose'],['plain','Untagged'],['tagged','Tagged'],['none','No copy']]);
  const submit = push(slip,'File crossing',() => {
    if (instrument.file(vid.value,nativePair.value,edge.value)) {
      refresh();
      focusSlip();
    } else {
      message.textContent = instrument.view.message;
      focusSlip();
    }
  });
  const summary = add(slip,'div','','tag-hinges');
  function focusSlip() {
    title.focus({ preventScroll:true });
    if (panel.scrollHeight > panel.clientHeight + 1) title.scrollIntoView({ block:'start' });
  }
  function refresh() {
    const { spindle:s, trial:key, message:note } = instrument.view;
    const { loom, result, filed, seal } = s;
    const own = key === 'swatch';
    const exercise = room.trials[key];
    aim.replaceChildren();
    add(aim,'strong',exercise.label + ' · ');
    add(aim,'span',own && !seal ? 'Practice letter. File a swatch at the District Dyers for O04.' : exercise.description);
    west(); east();
    compare.textContent = nativeFinding(s);
    send.hidden = !loom.ingress;
    hinges.replaceChildren();
    settings(hinges,s);
    glossary(hinges);
    message.classList.toggle('tag-stamp',filed);
    title.textContent = (own ? 'Crossing slip' : 'Comparison') + ' · revision ' + loom.configurationRevision;
    message.textContent = note || (filed ? 'O04 stamped. Crossing filed.' : !loom.ingress ? 'Inspection only. No letters sent.'
      : result ? description(result) : 'Inspect each end. Send one letter to measure the copies.');
    meter.replaceChildren();
    summary.replaceChildren();
    answers.hidden = submit.hidden = !own || !result || !seal || filed;
    if (instrument.comparison && !own) add(summary,'p','✓ Comparison punched · West withheld 20 and sent 10 on the same lists.','tag-stamp');
    if (!result) {
      if (!loom.ingress) {
        add(meter,'h4','Native Ferryman');
        add(meter,'p','“I know which tray takes a plain letter here. For the far tray you must ask across the water.”');
        if (s.west && s.east) add(meter,'p','This is a configuration mismatch. We have no traffic reading from these plaques.');
      } else {
        line(meter,'West jack',short(loom.ingress) + ' · plain letter');
        add(meter,'p','A trunk shares one span between districts. The press can add a district tag for the trip. Plain access links at each end carry ordinary data without the tag.');
        add(meter,'p','The desk is in VLAN 20, the office in 10 and the registry in 99 at East. Count transmitted copies. A clear line alone cannot confirm a reply.');
        add(meter,'p','Other trials use their own west jacks. Try omitting 20, then send from 10 without changing the allowed lists.');
      }
      return;
    }
    if (mode !== 'text') impression(meter,result);
    const { access, span, landing, counts } = result;
    line(meter,short(loom.ingress!),'Untagged · ' + access.length + ' octets · VLAN ' + result.measured[0]!.admitVid);
    line(meter,'Span',!span ? 'No copy' : span.tag ? span.tag + ' · ' + span.length + ' octets' : 'Untagged · ' + span.length + ' octets');
    if (span?.tag) line(meter,'802.1Q','PCP ' + span.pcp + ' · DEI ' + span.dei + ' · VID ' + span.vid);
    if (span) line(meter,'East admission',result.measured[1]?.admitVid ? 'VLAN ' + result.measured[1].admitVid : 'Rejected');
    if (landing) line(meter,short(result.edgePortId!),'Untagged · ' + landing.length + ' octets');
    line(meter,'East copies','Desk ' + counts[3] + ' · Office ' + counts[4] + ' · Registry ' + counts[5]);
    if (own && !seal) add(meter,'p','Bring a filed swatch from the District Dyers and repeat the crossing.');
    journey(summary,result);
    wireOrder(summary,result);
    counters(summary,result);
  }
  function clearSlip() {
    vid.value = nativePair.value = edge.value = '';
  }
  trial.onchange = () => {
    if (instrument.choose(trial.value)) {
      clearSlip();
      refresh();
    }
  };
  refresh();
}
export function tagbridgeInstrument(instrument: TagLoom) {
  return {
    speaker:room.speaker, dialogue:room.dialogue, inspection:room.inspection, portrait,
    objectiveId:room.objectiveId, earned:() => instrument.view.earned, dress:tagbridgeArtwork,
    prompt:() => instrument.view.earned ? 'O04 stamped. Try the comparisons at the loom.'
      : instrument.view.trial !== 'swatch' ? 'Choose Swatch for the crossing. Other trials keep their own readings.'
      : instrument.view.spindle.seal ? 'Swatch in hand. Read both ends and send your letter.'
      : 'Read both ends. Bring a filed swatch from the Dyers.',
    open:(panel:HTMLDialogElement,mode:string) => open(panel,instrument,mode),
    notebook:(page:HTMLElement) => notebook(page,instrument),
  };
}

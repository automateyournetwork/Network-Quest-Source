// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { stationSound } from '../presentation/city-sounds';
import quay from '../../content/spec002/rooms/C04.json';
import court from '../../content/spec002/rooms/C07.json';
import canopy from '../../content/spec002/rooms/C09.json';
import { readCanopy, leafOrder, shortId, type CanopyReading } from '../state/canopy-reading';
import { jobReceipt, type CrewOrders } from '../state/crew-orders';
import { crewAccess } from '../state/city-walk';
import { containWindowTab } from './accessibility';
import { cityKey, guidance } from './city-passages';
import { pathOf } from './canopy-notes';
import { engraving } from './canopy-dispatch';
import bailiff from './root-bailiff.svg?url';
import seal from './quay-seal.svg?url';
import './crew-instrument.css';

const cost = 'Rapid PVST+ · VLAN 10 · Cost 4 per receiving end';
const settings = ['designated / forwarding','root / forwarding','alternate / discarding','root / learning'] as const;

function add<K extends keyof HTMLElementTagNameMap>(to: HTMLElement, tag:K, text = '', cls = '') {
  const el = to.ownerDocument.createElement(tag);
  el.className = cls;
  el.textContent = text;
  to.append(el);
  if (tag === 'button' || tag === 'summary' || tag === 'select' || tag === 'input') {
    el.onfocus = () => el.scrollIntoView({block:'nearest',behavior:'instant'});
  }
  return el;
}
function button(parent: HTMLElement, name: string, fn: () => void, cls = '') {
  const b = add(parent,'button',name,cls);
  b.type = 'button';
  b.onclick = () => {
    if (b.isConnected && !b.closest('[inert],[hidden],dialog:not([open])')) fn();
  };
  return b;
}
function dial(parent: HTMLElement, label: string, choices: readonly (string|readonly [string,string])[], initial = '') {
  const wrap = add(parent,'label','','crew-dial');
  add(wrap,'span',label);
  const el = add(wrap,'select');
  el.setAttribute('aria-label',label);
  add(el,'option','Choose').value = '';
  for (const pair of choices) {
    const [value,text] = typeof pair === 'string' ? [pair,pair] : pair;
    add(el,'option',text).value = value;
  }
  el.value = initial;
  const echo = add(wrap,'span','','crew-echo');
  echo.setAttribute('aria-hidden','true');
  const update = () => { echo.textContent = el.selectedOptions[0]?.value ? el.selectedOptions[0].text : ''; };
  el.addEventListener('change',update);
  update();
  return el;
}
function paper(panel: HTMLDialogElement) {
  const spread = add(panel,'div','','crew-pages');
  const left = add(spread,'section'), right = add(spread,'section');
  return { spread,left,right };
}
function hintDrawer(parent: HTMLElement, desk: CrewOrders) {
  const flap = add(parent,'details','','crew-hints');
  add(flap,'summary','Ask for a hint');
  const output = add(flap,'p');
  output.setAttribute('role','status');
  for (const level of [1,2,3] as const) button(flap,['Method','Worked step','Answer'][level-1]!,() => {
    output.textContent = desk.hint(level) ?? '';
    output.scrollIntoView({ block:'nearest' });
  });
}
function ribbon(page: HTMLElement) {
  const el = add(page,'p','','crew-result');
  el.setAttribute('role','status');
  return (message: string) => {
    el.textContent = message;
    el.scrollIntoView({ block:'nearest' });
  };
}

function selectedHistory(page: HTMLElement, desk: CrewOrders) {
  const run = desk.current();
  if (!run) return;
  const records = run.journal.assistance.filter(h => h.roomId === run.roomId && h.hintId.startsWith(h.roomId+'-crew-hint-'));
  if (!records.length) return;
  const slip = add(page,'details','','crew-hints');
  add(slip,'summary','Hints used this shift');
  const sheet = run.roomId === canopy.id ? canopy : run.roomId === quay.id ? quay.commission : court.commission;
  for (const use of records) add(slip,'p','Attempt '+use.attempt+' · '+sheet.hints[use.level-1]);
}
export function writeCommission(page: HTMLElement, desk: CrewOrders) {
  const run = desk.current();
  if (!run) return;
  const proof = desk.test.receipt;
  if (proof && run.roomId === canopy.id) {
    add(page,'h3','Filed field test · O05');
    const f = proof.fields;
    add(page,'p','Cedar · Cost '+String(f['rootCost'])+' · '+(f['returnReceived'] ? 'Reply confirmed at C3' : 'Check return'));
    if (Array.isArray(f['back'])) add(page,'p','Return · '+f['back'].join(' · '));
  }
  const receipt = jobReceipt(run);
  if (receipt) {
    const f = receipt.fields;
    if (receipt.roomId === court.id) {
      add(page,'h3','Root Bailiff · Sealed work order');
      add(page,'p','Alder '+String(f['alder'])+' to Cedar '+String(f['cedar'])+'. The crew takes the replacement to the Hall.');
    } else {
      add(page,'h3','ARP Seal · Signed quay receipt');
      add(page,'p','Local gateway '+String(f['gateway'])+' received the priority letter at A3. Onward delivery unknown.');
      if (Array.isArray(f['via'])) add(page,'p',f['via'].join(' · '));
    }
  }
  selectedHistory(page,desk);
}

export function mountFieldTest(room: HTMLElement, rail: HTMLElement, desk: CrewOrders, controls:{
  start: (reading:CanopyReading) => void;
  finish: () => void;
  practice: () => void;
  table: () => void;
  exits: () => void;
  ready: () => boolean;
}) {
  const test = desk.test;
  const opener = button(rail,'Field test ',open,'crew-field');
  opener.setAttribute('aria-label','Field test');
  opener.setAttribute('aria-haspopup','dialog');
  cityKey(opener,'F');
  const panel = add(room,'dialog','','canopy-folio crew-folio');
  panel.setAttribute('aria-label','Field test');
  const top = add(panel,'div','','canopy-binding');
  add(top,'h2','Field test · The quiet branch','canopy-book-label');
  button(top,'Close',() => panel.close(),'canopy-close');
  const {left,right} = paper(panel);
  panel.onkeydown = event => containWindowTab(event,panel);
  const inputs = new Map<string,string>();
  function select(parent: HTMLElement, label: string, data: Parameters<typeof dial>[2]) {
    const el = dial(parent,label,data,inputs.get(label));
    el.onchange = () => inputs.set(label,el.value);
    return el;
  }
  function open() {
    const run = desk.current();
    if (!run || panel.open) return;
    left.replaceChildren(); right.replaceChildren();
    const reading = test.reading;
    const status = test.gate();
    add(left,'h3',cost);
    if (status || controls.ready() && !reading) {
      if (status && !crewAccess(run)) add(left,'p',status);
      if (crewAccess(run)) add(left,'p','Your crew has gone to work. You can rehearse either outage.');
      writeCommission(left,desk);
      add(right,'h3','Next stop');
      for (const line of guidance(run)) add(right,'p',line);
      button(right,'Choose an exit',()=>{ panel.close(); controls.exits(); });
    } else if (reading) {
      add(left,'p','Prediction pinned · C2 as root and forwarding, cost 8.');
      add(left,'p','Outage · A2–C1 · Step '+reading.step+' of 4');
      const traffic = reading.traffic;
      if (traffic) add(left,'p','Probe · '+pathOf(traffic.probe.hops)+' · '+traffic.probe.receipt?.message);
      if (traffic?.reply) add(left,'p','Reply · '+pathOf(traffic.reply.hops)+' · '+traffic.reply.receipt?.message);
      add(right,'h3','The Switchmaster’s return tray');
      if (reading.confirmed) {
        const proof = dial(right,'What confirms return?',[
          ['probe','The probe reaches Alder at A3'],['carrier','C2 starts forwarding'],['reply','C3 receives the matching reply'],
        ]);
        const result = ribbon(right);
        button(right,'File the reply',() => {
          const error = test.confirm(proof.value);
          if (error) return result(error);
          panel.close();
          controls.finish();
        },'crew-accept');
      } else {
        add(right,'p','Close this book and use Step in the room or the port table. Return with F after the reply arrives.');
        button(right,'Back to the trace',()=>panel.close());
      }
      button(right,'Return to rehearsal',() => { panel.close(); controls.practice(); });
      hintDrawer(right,desk);
    } else {
      add(left,'p',canopy.instruction);
      const rack = add(left,'div','','crew-rack');
      const marks = leafOrder.map(id => [id,select(rack,id,settings)] as const);
      add(right,'h3','Predict before the cable fails');
      const quiet = select(right,'Why is C2 quiet?',[
        ['down','The cable is broken'],['reports','Listens to BPDUs, discards data'],['learn','Learns every ordinary letter'],
      ]);
      const pins = add(right,'div','','crew-pins');
      const via = select(pins,'Cedar’s way out',['C1','C2']);
      const charge = select(pins,'Total root cost',['0','4','8','12']);
      const next = select(right,'New role and state',settings);
      const result = ribbon(right);
      button(right,'Set prediction',() => {
        const error = test.start({ends:Object.fromEntries(marks.map(([id,el])=>[id,el.value])),
          quiet:quiet.value, via:via.value, cost:charge.value, next:next.value});
        if (error) return result(error);
        panel.close();
        controls.start(test.reading!);
      },'crew-accept');
      add(right,'p',canopy.practice);
      hintDrawer(right,desk);
    }
    button(left,'Check port table',()=>{ panel.close(); controls.table(); });
    opener.focus();
    panel.showModal();
    panel.scrollTop = 0;
  }
  return { opener,
    refresh() {
      const live = test.reading;
      opener.dataset['step'] = live ? (live.confirmed ? 'file' : 'live') : '';
      opener.firstChild!.textContent = live ? (live.confirmed ? 'Field test ✓ ' : 'Field test '+live.step+'/4 ') : 'Field test ';
    },
    close() { if (panel.open) panel.close(); },
  };
}

function speaker(page: HTMLElement, span:boolean, mode:string) {
  const voice = add(page,'header','','crew-voice');
  const words = add(voice,'div');
  add(words,'h3',span ? court.commission.speaker : quay.speaker);
  add(words,'p',span ? court.commission.line : quay.commission.line);
  if (mode === 'text') return;
  const image = add(voice,'img');
  image.alt = '';
  const source = span ? bailiff : seal;
  const retry = button(voice,'Portrait unavailable · Retry',() => {
    voice.tabIndex = -1;
    voice.focus();
    retry.hidden = true;
    const url = new URL(source,page.ownerDocument.baseURI);
    if (url.protocol.startsWith('http')) url.searchParams.set('retry',crypto.randomUUID());
    image.src = url.href;
  });
  retry.hidden = true;
  image.onerror = () => { image.hidden = true; retry.hidden = false; };
  image.onload = () => { image.hidden = false; retry.hidden = true; };
  image.src = source;
}

export function workOrder(panel: HTMLDialogElement, desk: CrewOrders, mode: string) {
  const { left, right } = paper(panel);
  const span = desk.current()?.roomId === court.id;
  speaker(left,span,mode);
  add(left,'p',cost);
  const face = add(left,'div','','crew-relay');
  function show() {
    const run = desk.current(), crew = run && crewAccess(run);
    if (!run || !crew) return;
    face.replaceChildren(); right.replaceChildren();
    const title = add(right,'h3',crew.charter.job);
    title.tabIndex = -1;
    if (crew.completed) {
      add(face,'strong','✓ Recorded · '+crew.charter.name,'crew-wax');
      writeCommission(right,desk);
      for (const line of guidance(run)) add(right,'p',line);
    } else if (crew.job && span) {
      // The order describes the cable failure, even if a shared Court
      // exercise was comparing the two survivors of a whole bridge loss.
      const settled = readCanopy('span',2);
      add(face,'strong','Alder online · Cable outage');
      for (const leaf of settled.leaves.filter(l=>l.name!=='Birch')) {
        add(face,'p',leaf.name+' '+leaf.id+' · '+(leaf.up ? '● Up · '+leaf.end.role+' / '+leaf.end.state : '× Down · out of service'));
      }
      add(right,'p','A prequalified span waits at the Hall. Fit the order to both vacant sockets.');
      const jig = add(right,'div','','crew-jig');
      const a = dial(jig,'Alder terminal',['A1','A2']);
      const tracer = add(jig,'div','','crew-fit');
      if (mode !== 'text') tracer.append(engraving(panel.ownerDocument,'span-works'));
      const c = dial(jig,'Cedar terminal',['C1','C2']);
      const sockets = add(tracer,'span');
      const fit = () => { sockets.textContent = (a.value || '?')+' ↔ '+(c.value || '?'); };
      a.onchange = c.onchange = fit;
      fit();
      const result = ribbon(right);
      button(right,'Seal the work order',() => {
        const error = desk.match(a.value,c.value);
        if (error) return result(error);
        show();
        stationSound(panel,'sleeve-turn');
      },'crew-accept');
      hintDrawer(right,desk);
    } else if (crew.job) {
      const {trip,phase} = desk;
      const card = quay.letters.remote;
      add(face,'strong','Priority · Working station C3');
      add(face,'p','IPv4 destination · '+card.destinationIp);
      add(face,'p','Supplied next hop · '+card.nextHop);
      if (trip) {
        add(face,'p','Broadcast · Who has '+trip.press.requestTarget+'?');
        if (phase !== 'asked') {
          add(face,'p','ARP reply · '+trip.reply.senderProtocol+' is at '+trip.reply.senderHardware);
          add(face,'p',trip.trips[1]!.steps.map(s=>shortId(s.ingressPortId!)+' → '+shortId(s.egress[0]!.portId)).join(' · '));
        }
      }
      function send(name:string, action:Parameters<CrewOrders['escort']>[0], read?:()=>string) {
        const result = ribbon(right);
        button(right,name,() => {
          const error = desk.escort(action,read?.());
          if (error) return result(error);
          show();
        },'crew-accept');
      }
      if (!trip) {
        add(right,'p','The working station has an empty address cache. The direct span is down. The route through Birch has settled.');
        add(right,'p','On this relay the quay station uses C3 and the gateway uses A3. The Canopy probes have left both jacks free.');
        send('Send ARP request','ask');
      } else if (phase === 'asked') {
        add(right,'p','Cedar and Birch carry the broadcast to Alder. Check for a reply before sealing the letter.');
        send('Read ARP reply','listen');
      } else if (phase === 'answered') {
        add(right,'p','What goes on the Ethernet envelope? Keep the address inside the letter unchanged.');
        const label = add(right,'label','Gateway MAC','crew-dial');
        const mac = add(label,'input');
        mac.type = 'text'; mac.autocomplete = 'off'; mac.spellcheck = false;
        mac.setAttribute('autocapitalize','off');
        const key = add(right,'details','','crew-hints');
        add(key,'summary','Spell the address');
        add(key,'p',trip.reply.senderHardware.split(':').map(byte => byte.split('').join(' ')).join(', '));
        add(key,'p','Colons, hyphens and dotted groups of four are accepted.');
        send('Escort the letter','address',()=>mac.value);
      } else {
        const route = trip.trips[2]!.steps;
        const count = phase==='cedar' ? 1 : phase==='birch' ? 2 : 3;
        const way = add(right,'ol','','crew-way');
        for (const [index,step] of route.slice(0,count).entries()) {
          const stop = add(way,'li');
          add(stop,'span',['Cedar','Birch','Alder'][index]+' · '+shortId(step.ingressPortId!)+' → '+shortId(step.egress[0]!.portId));
          if (index === count - 1) {
            stop.setAttribute('aria-current','step');
            if (mode !== 'text') stop.append(engraving(panel.ownerDocument,'courier-escort'));
          }
        }
        add(right,'p',route[count-1]!.reason);
        if (count<3) send(count===1?'Follow to Birch':'Follow to Alder','step');
        else {
          add(right,'p','✓ A3 · The gateway took the intact envelope. No return from a far host was observed.');
          const observer = dial(right,'What can the Seal certify?',[
            ['peer','The local peer received it'],['gateway','The local gateway received it'],['remote','The far host received it'],
          ]);
          send('Collect signed receipt','file',()=>observer.value);
        }
      }
      hintDrawer(right,desk);
    }
    if (panel.open) { title.focus(); title.scrollIntoView({block:'nearest'}); }
  }
  show();
}

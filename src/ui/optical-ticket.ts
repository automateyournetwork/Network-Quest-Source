// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import ticket from '../../content/spec002/quests/optical-gangway.json';
import { isGangway, pairFor, type Gangway } from '../domain/optical-gangway';
import type { GangwayStation } from '../state/optical-gangway';
import diver from './optical-diver.svg?url&no-inline';
import './optical-ticket.css';

function put<K extends keyof HTMLElementTagNameMap>(node: HTMLElement, kind: K, words='', cls='') {
  const el = node.ownerDocument.createElement(kind);
  el.textContent = words;
  el.className = cls;
  node.append(el);
  return el;
}
function key(node: HTMLElement, label: string, action: () => void) {
  const b = put(node,'button',label);
  b.type = 'button';
  b.onclick = () => {
    if (b.isConnected && !b.closest('[hidden],[inert],dialog:not([open])')) action();
  };
  return b;
}
function dial(node: HTMLElement, label: string, values: Record<string,string>) {
  const wrap = put(node,'label',label);
  const select = put(wrap,'select');
  select.setAttribute('aria-label',label);
  for (const [id,title] of Object.entries(values)) put(select,'option',title).value = id;
  const echo = put(wrap,'span',select.selectedOptions[0]?.textContent ?? '', 'x2-selection');
  echo.setAttribute('aria-hidden','true');
  select.addEventListener('change',() => { echo.textContent = select.selectedOptions[0]?.textContent ?? ''; });
  return select;
}
function flap(node: HTMLElement, title: string) {
  const sheet = put(node,'details');
  put(sheet,'summary',title);
  return sheet;
}

type View = NonNullable<GangwayStation['view']>;
const describe = (m:NonNullable<View['meter']>) => m.receiveDbm + ' dBm · ' +
  (m.marginDb === null ? 'Pair mismatch. No margin verdict.' : m.marginDb + ' dB margin · ' + (m.pass ? 'Reserve met' : 'Reserve short'));
const carrier = (r:NonNullable<View['report']>) => 'm2 · ' + (r.m2Carrier ? '● Carrier up' : '○ No carrier') +
  ' · Dock d2 VLAN ' + r.m2AccessVid + ' · ' + (r.m2 === 'wrong-local-vid' ? 'Local VLAN mismatch' : r.m2 === 'eligible' ? 'Eligible' : 'Excluded');
const delivery = (r:NonNullable<View['report']>) => 'F2 · Dock ' + (r.egressF2 ?? 'no copy') + ' → ' +
  (r.ingressF2 ?? 'no arrival') + ' → ' + (r.receipt ? '◆ ' + r.receipt : '◇ no desk mark');
const group = (r:NonNullable<View['report']>) => (r.po7 === 'up' ? '▲ Po7 up' : '× Po7 down') + ' · Carrying ' +
  (r.carrying.join(' + ') || 'none') + ' · ' + r.nominalMbps + ' Mb/s';

function glass(node: HTMLElement, meter:View['meter']) {
  const doc = node.ownerDocument;
  const svg = doc.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('class','x2-glass');
  svg.setAttribute('viewBox','0 0 320 148');
  svg.setAttribute('aria-hidden','true');
  node.append(svg);
  function draw(tag:string,attrs:Record<string,string|number>,words='') {
    const el = doc.createElementNS(svg.namespaceURI,tag);
    for (const [name,value] of Object.entries(attrs)) el.setAttribute(name,String(value));
    el.textContent = words;
    svg.append(el);
  }
  function point(value:number,r:number) {
    const angle=(value+8)*Math.PI/24;
    return [160+r*Math.sin(angle),142-r*Math.cos(angle)] as const;
  }
  const face = 'M3 123C3 50 70 3 160 3S317 50 317 123Q317 145 291 145H29Q3 145 3 123Z';
  draw('path',{ d:face, fill:'#cea360', stroke:'#0b1d20', 'stroke-width':5 });
  draw('path',{ d:face, fill:'#ffebbd', stroke:'#986031', 'stroke-width':3, transform:'translate(7 6) scale(.956 .93)' });
  for (let value=-16;value<=0;value++) {
    const [x1,y1] = point(value,128), [x2,y2] = point(value,value%4===0 ? 112 : 120);
    draw('line',{ x1,y1,x2,y2, stroke:'#14292a', 'stroke-width':value%4===0 ? 2.7 : 1.5 });
  }
  draw('text',{x:160,y:94, fill:'#5e412b','text-anchor':'middle','font-size':17},'dBm');
  draw('path',{d:'M126 103H194',fill:'none',stroke:'#9e6a38','stroke-width':1});
  const angle = meter ? (meter.receiveDbm+8)*7.5 : -77;
  draw('path',{d:'M156 142L159 13H161L164 142Z',transform:'rotate('+angle+' 160 142)',fill:'#ae351a'});
  for (let value=-16;value<=0;value+=4) {
    const [x,y] = point(value,95);
    draw('text',{x,y:y+5,'text-anchor':'middle',fill:'#10272b','font-size':18,'font-weight':'bold',
      'paint-order':'stroke',stroke:'#ffebbd','stroke-width':4},String(value).replace('-','−'));
  }
  draw('path',{d:'M144 145A16 16 0 0 1 176 145Z',fill:'#693a2c',stroke:'#173338','stroke-width':2});
  draw('path',{d:'M149 145A11 11 0 0 1 171 145Z',fill:'#bd7741'});
  draw('path',{d:'M152 140Q156 134 163 136',fill:'none',stroke:'#ffe89c','stroke-width':3});
}

function counsel(rail:HTMLElement, station:GangwayStation, text:boolean, talk?:()=>void) {
  const ask = flap(rail,'Ask the Optical Diver');
  const speech = put(ask,'div','','x2-speech');
  const words = put(speech,'div');
  put(words,'strong','Optical Diver');
  put(words,'p',ticket.premise);
  const answer = put(words,'p','I can check the light underwater. The desk clerk has to stamp your letter.');
  answer.setAttribute('role','status');
  const help = put(ask,'div','','x2-hints');
  for (const level of [1,2,3] as const) {
    key(help,['Method','Worked step','Solution'][level-1]!,() => { answer.textContent = station.hint(level) ?? ''; });
  }
  ask.querySelector('summary')!.onclick = () => {
    if (!ask.open && ask.isConnected && !ask.closest('dialog:not([open])')) talk?.();
  };
  ask.ontoggle = () => {
    if (!ask.open || !ask.isConnected || ask.closest('dialog:not([open])')) return;
    if (!text && !speech.querySelector('img')) {
      const portrait = put(speech,'img');
      portrait.alt = '';
      const retry = key(speech,'Portrait unavailable · Retry',() => {
        retry.hidden = true;
        portrait.src = diver + '?retry=' + crypto.randomUUID();
      });
      retry.hidden = true;
      portrait.onload = () => { portrait.hidden = false; retry.hidden = true; };
      portrait.onerror = () => { portrait.hidden = true; retry.hidden = false; };
      portrait.src = diver;
    }
    ask.scrollIntoView({block:'nearest',behavior:'instant'});
  };
}

function power(node:HTMLElement, v:View, text:boolean) {
  const glassbox = put(node,'section','','x2-instrument');
  put(glassbox,'h3','Quay receiver · m2');
  if (!text) glass(glassbox,v.meter);
  put(glassbox,'p',v.inspected ? (pairFor(v.id).compatible ? '✓ Pair matches' : '× Pair mismatch') : 'Inspect the fitted pair.');
  put(glassbox,'strong',v.meter ? describe(v.meter) : 'Power unread');
  put(glassbox,'p','Dock → Quay · Teaching profile');
  put(glassbox,'p','−14 dBm sensitivity · −1 dBm maximum · 2 dB reserve');
}

function details(node: HTMLElement, v: View) {
  const method = flap(node,'Meter and wiring');
  put(method,'p','The pair card checks medium, wavelength direction, rate, connector, polarity and host support. Light alone cannot verify the pair.');
  put(method,'p','This fictional receiver accepts the limits exactly. For a matched pair subtract sensitivity from measured power to find margin. The reverse path is supplied.');
  put(method,'p','Both ends use 100 megabits per second, full duplex, on virtual local area network (VLAN) 20. Each switch checks its own settings. Link Aggregation Control Protocol (LACP) pairs Dock (active) with Quay (passive). Excluded links stay idle.');
  put(method,'p','Fixed destination entries point to port-channel 7 (Po7) and the desk drop. This exercise sends one intact marked frame over one member. Desk delivery proves neither throughput nor application health.');
  const r = v.report;
  if (r) {
    put(method,'p','F2 · Destination then source media access control (MAC) addresses');
    for (const mac of [r.destination,r.source]) {
      put(method,'code',mac);
      put(method,'p',mac.split(':').map(o => o.split('').join(' ')).join(', '));
    }
    put(method,'p','Divide the final source octet (hex 11, decimal 17) by the carrying count. The remainder picks a member starting at zero in m1, m2 order. With none carrying the frame stays at Dock.');
  }
}

function guide(v:View) {
  if (v.filed && v.verdict === 'below-minimum') return 'Filed · No service. Restore the bundle and get a desk mark to finish.';
  if (v.filed) return v.verdict === 'repaired' ? 'Filed · Both gangways cleared.' : 'Filed · Delivery confirmed. Keep the fault on the maintenance list.';
  if (!v.meter && v.mode === 'guest-loan') return 'Take the loan to R06. Walk back through Customs, the Threshold and R11. At the Prism Vault open Ferry meter.';
  if (!v.inspected) return 'Start with the pair card.';
  if (!v.meter) return 'Read the light at Quay.';
  if (!v.report) return 'Read both members and send F2. Which gangway carries the letter?';
  return 'Compare reserve, carrying links and the desk mark.';
}

function report(node:HTMLElement, r:NonNullable<View['report']>) {
  const sheet = put(node,'section','','x2-strip');
  put(sheet,'h3','Po7 · VLAN 20');
  put(sheet,'p','m1 · ● Carrier up · Eligible');
  put(sheet,'p',carrier(r));
  put(sheet,'p','Eligible ' + r.eligible.join(', ') + ' · Minimum ' + r.minimum);
  put(sheet,'strong',group(r));
  put(sheet,'p',delivery(r));
}

export function opticalTicket(node:HTMLElement, station:GangwayStation, text:boolean, leave:()=>void, talk?:()=>void) {
  let selected: Gangway = station.view?.id ?? 'weak-member';
  function draw(focus?:string, feedback?:string) {
    const v = station.view;
    node.replaceChildren();
    const rail = put(node,'section','','x2-rail');
    const heading = put(rail,'h3',ticket.title);
    heading.tabIndex = -1;
    const setup = dial(rail,'Gangway setup',Object.fromEntries(Object.entries(ticket.setups).map(([id,s]) => [id,s.name])));
    setup.value = selected;
    setup.nextElementSibling!.textContent = ticket.setups[selected].name;
    setup.onchange = () => {
      if (!isGangway(setup.value)) return;
      selected = setup.value;
      if (v && selected !== v.id) station.issue(v.mode,selected);
      draw('Gangway setup',v ? 'Setup changed. Take fresh readings at both layers.' : undefined);
    };
    put(rail,'p',ticket.setups[selected].change);
    const knobs = put(rail,'div','','x2-keys');
    const paper = put(node,'div','','x2-record');
    if (!v) {
      put(paper,'h3','X2 · Optical maintenance');
      paper.classList.add('x2-work-order');
      put(paper,'strong','From the desk of the Optical Diver');
      put(paper,'p','The ferry reports a missing gangway. Start with I. Try II for the optical repair, then III for the port assignment.');
      put(paper,'p','Borrow the portable meter and pair card for the Prism Vault, or perform the same test here. Your own equipment stays with you.');
      put(paper,'p','File the repair or document degraded service. Changing a setup calls for a fresh test of both layers.');
      key(knobs,'Borrow meter',() => { if (station.issue('guest-loan',selected)) draw('Gangway setup'); });
      key(knobs,'Use ferry bench',() => { if (station.issue('local-station',selected)) draw('Inspect pair'); });
    } else {
      put(rail,'strong',v.mode === 'guest-loan' ? 'Prism Vault · Loan kit' : 'C10 · Ferry bench');
      power(paper,v,text);
      if (v.mode === 'local-station' && !v.meter) {
        if (!v.inspected) key(knobs,'Inspect pair',() => { if (station.inspect()) draw('Measure m2'); });
        else key(knobs,'Measure m2',() => { if (station.measure()) draw('Read Po7 and send F2'); });
      }
      if (v.meter && !v.report) {
        key(knobs,'Read Po7 and send F2',() => { if (station.send()) draw('Maintenance finding'); });
      }
      if (v.report) {
        report(paper,v.report);
        if (v.filed && v.verdict) put(rail,'strong',ticket.findings[v.verdict]);
        else {
          const answer = dial(knobs,'Maintenance finding',{ '':'Choose a finding', ...ticket.findings });
          key(knobs,'File ticket',() => {
            if (station.file(answer.value)) draw('Gangway setup');
            else echo.textContent = 'Check the local VLAN against Po7. Compare the carrying links, m2 reserve and desk mark, then try again.';
          });
        }
      }
      details(paper,v);
    }
    const jump = key(rail,'Read instruments',() => {
      paper.querySelector('h3')?.focus();
      paper.scrollIntoView({block:'start',behavior:'instant'});
    });
    jump.className = 'x2-jump';
    const focusHeading = paper.querySelector('h3');
    if (focusHeading) focusHeading.tabIndex = -1;
    key(paper,'Back to ticket',() => jump.focus()).className = 'x2-jump';
    const echo = put(rail,'p',feedback ?? (v ? guide(v) : 'Choose a loan or a bench.'),'x2-echo');
    echo.setAttribute('role','status');
    if (v) {
      counsel(rail,station,text,talk);
      key(rail,v.mode === 'guest-loan' ? 'Return kit' : 'Leave bench',() => {
        if (station.close()) draw('Gangway setup','Ticket closed. The notebook keeps the readings.');
      });
    }
    key(rail,'Copper crossings',leave);
    if (focus === 'Maintenance finding' && jump.checkVisibility()) { jump.focus(); return; }
    const next = [...rail.querySelectorAll('button,select')].find(el => el.getAttribute('aria-label') === focus || el.textContent === focus);
    (next instanceof HTMLElement ? next : heading).focus();
  }
  draw();
}

export function opticalNotebook(page:HTMLElement, station:GangwayStation) {
  const v = station.view;
  const rows = station.history();
  put(page,'h3',ticket.title);
  put(page,'p',v ? guide(v) : 'Use the twin capstans and open Optical ticket.');
  const previous = rows.filter(r => r.stepId === 'issue');
  for (const [index,row] of previous.entries()) {
    const id = row.fields['snapshot'];
    if (!isGangway(id)) continue;
    const group = rows.filter(r => r.fields['issued'] === row.id);
    const note = flap(page,'Slip ' + (index+1) + ' · ' + ticket.setups[id].name + (row.stale ? ' · Earlier' : ' · Current'));
    put(note,'p','Attempt ' + row.attempt + ' · Revision ' + row.configurationRevision);
    put(note,'p',row.fields['access'] === 'guest-loan' ? 'Prism Vault loan' : 'Local ferry bench');
    for (const entry of group) {
      const f = entry.fields;
      const label = entry.roomId.slice(8) + ' · tick ' + entry.tick + ' · ';
      let line = entry.result;
      if (entry.stepId === 'measure-m2') line = f['receiveDbm'] + ' dBm · ' + (f['marginDb'] === null ? 'No margin verdict' : f['marginDb'] + ' dB margin');
      if (entry.stepId === 'read-Po7') line += ' · Po7 ' + f['po7'] + ' · ' + f['nominalMbps'] + ' Mb/s';
      if (entry.stepId === 'send-F2') line = 'F2 · ' + (f['egressF2'] ?? 'No copy') + ' → ' + (f['receipt'] ?? 'No mark');
      if (entry.stepId === 'file' && Object.hasOwn(ticket.findings,line)) line = 'Filed · ' + ticket.findings[line as keyof typeof ticket.findings];
      put(note,'p',label + line);
    }
    if (row.staleReason) put(note,'p',row.staleReason);
  }
}

export function loanMeter(node: HTMLElement, station:GangwayStation, text:boolean, commit:()=>boolean) {
  function draw() {
    const v = station.view;
    if (!v) return;
    node.replaceChildren();
    const rail = put(node,'section','','x2-rail');
    put(rail,'h3','Ferry meter · X2');
    put(rail,'p',ticket.setups[v.id].name);
    put(rail,'p','The card checks medium, wavelength direction, rate, connector, polarity and host support.');
    const knobs = put(rail,'div','','x2-keys');
    const status = put(rail,'p',v.meter ? 'Reading copied. The ticket is open. Return via R11 and the Threshold. Send F2 at the Chain Ferry.' :
      v.inspected ? 'Read the power at Quay.' : 'Inspect the pair before reading the meter.','x2-echo');
    status.setAttribute('role','status');
    status.tabIndex = -1;
    function action() {
      if ((v?.inspected ? station.measure() : station.inspect()) && commit()) draw();
      else status.textContent = 'The visit changed. Close this meter and return to the bench.';
    }
    const button = v.meter ? null : key(knobs,v.inspected ? 'Measure m2' : 'Inspect pair',action);
    power(node,v,text);
    (button ?? status).focus();
  }
  draw();
}

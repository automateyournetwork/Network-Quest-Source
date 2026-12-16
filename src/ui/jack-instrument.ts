// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { stationSound } from '../presentation/city-sounds';
import type { CityIncident, IncidentView } from '../state/city-incident';
import type { GatewayTest } from '../state/hall-gateway';
import type { HintLevel } from '../state/types';
import { cityKey } from './city-passages';
import { add, detail, log, octets, table } from './hall-paper';
import './jack-instrument.css';

export const membership = ({jacks:{messenger,gateway}}: IncidentView) => 'Cedar ' + messenger.port
  + ' puts the messenger on VLAN ' + messenger.vid + '. The gateway at Alder ' + gateway.port + ' needs VLAN ' + gateway.vid + '.';

export const confirmation = (view: IncidentView) => view.proof
  ? '✓ Reply confirmed at ' + view.proof.fields.receivedAt : '◇ No confirmed reply';

/** A paused copy of the trace. Turning the spool cannot send another frame. */
function spool(page: HTMLElement, test: GatewayTest) {
  const frames = test.fields.frames;
  if (frames.length === 1) return;
  const paper = add(page,'div','','jack-spool');
  const line = add(paper,'p');
  line.setAttribute('role','status');
  let selected = 0;
  const mark = (caption: string, distance: number) => {
    const button = add(paper,'button',caption);
    button.type = 'button';
    button.onclick = () => {
      selected = (selected+frames.length+distance)%frames.length;
      display();
    };
    return button;
  };
  const back = mark('Previous hop',-1), next = mark('Next hop',1);
  function display() {
    const hop = frames[selected]!;
    const last = selected === frames.length-1;
    const message = hop.phase === 'request' ? 'Request · broadcast' : 'Reply · one learned destination';
    line.textContent = (selected+1) + ' / ' + frames.length + ' · ' + message + ' · ' +
      hop.from + (hop.action === 'discard-ingress' ? ' · Discarded' : ' → ' + hop.sent) + ' · VLAN ' + hop.vid;
    next.textContent = last ? 'Replay trace' : 'Next hop';
    back.textContent = selected === 0 ? 'Last hop' : 'Previous hop';
  }
  display();
}

export function printTicket(page: HTMLElement, view: IncidentView, nextOrder?: string) {
  const { checked, jacks, proof, revision } = view;
  const { messenger, gateway, comparison } = jacks;
  const result = add(page,'section','','jack-receipt');
  const stamp = add(result,'strong',confirmation(view),proof?'jack-proof':'hall-pending');
  stamp.setAttribute('role','status');
  if (nextOrder) add(result,'span',' ' + nextOrder);
  if (!checked) {
    add(result,'p',view.repair
      ? 'Both dials read 10. Send a new request to see who receives it.'
      : 'Send the request as found, or choose either repair. Each change calls for a new test.');
    return;
  }
  const { fields:f } = checked;
  add(result,'p','Request · ' + f.out.join(' · '),'jack-route');
  if (f.gatewayReply) {
    add(result,'p','Answer · ' + f.back.join(' · '),'jack-route');
    add(result,'p','A3 heard one request. C5 saw 0 copies of the VLAN 10 broadcast. ' +
      (f.treeStep === 0 ? 'C2 discarded Birch’s copy without learning or forwarding.' : 'Local delivery only. The direct span is still out.'));
  } else {
    add(result,'p','C5 saw 1 copy in VLAN 20. A3 received none. We still need a VLAN 10 broadcast to check isolation.');
  }
  const exact = detail(result,'Read the taps and address rows');
  add(exact,'p','The messenger starts each test with an empty neighbour cache. The bridges start with empty source tables. Each step is one receiving bridge.');
  log(exact,[['Attempt',view.attempt],['Revision',revision],['Ingress',f.ingress + ' · untagged · VLAN ' + f.vid],
    ['C5 received',f.vlan20Copies],['A3 received',Number(f.gatewayRequest)],['Directed return',f.receivedAt ?? 'None'],
    ['Gateway mapping',f.gateway ? f.targetIp + ' → ' + f.gateway : 'Unresolved']]);
  spool(exact,checked);
  table(exact,'Hall trace',['Tick','Frame','In','Out','VLAN'],f.frames.map(r => [
    String(r.tick),r.phase,r.from,r.action === 'discard-ingress' ? 'Discarded' : r.sent || 'None',String(r.vid),
  ]));
  add(exact,'p','The trunks carry only their native VLAN 10 untagged. C5 has carrier and forwards in VLAN 20. The taps check both the delivered bytes and the frame check sequence.');
  add(exact,'h4','What the bridges learned');
  for (const row of f.frames) {
    if (row.action === 'discard-ingress') continue;
    const source = row.phase === 'request' ? messenger : gateway;
    add(exact,'p',row.tick + ' · ' + source.mac + ' · VLAN ' + row.vid + ' · ' + row.from);
  }
  if (f.gatewayReply) add(exact,'p','Each bridge found the messenger’s source row from the request and sent one copy back to that port.');
  const frames = detail(result,'Read the wire octets');
  add(frames,'p','Address Resolution Protocol (ARP) · Ethernet type 0x0806. The labels show media access control (MAC) addresses and Internet Protocol version 4 (IPv4) addresses.');
  const decode = (wire: string, reply: boolean) => {
    const source = reply ? gateway : messenger, target = reply ? messenger : gateway;
    log(frames,[['Destination',reply ? target.mac : 'ff:ff:ff:ff:ff:ff · broadcast'],
      ['Source',source.mac],['Type','0x0806 · ARP'],['Link format','1 · Ethernet'],
      ['Network format','0x0800 · IPv4'],['Address lengths','6 and 4 octets'],
      ['Operation',reply ? '2 · reply' : '1 · request'],['Sender hardware',source.mac],
      ['Sender IPv4',source.address],['Target hardware',reply ? target.mac : '00:00:00:00:00:00 · this example'],
      ['Target IPv4',target.address],['Padding','18 zero octets'],['Frame check sequence',wire.slice(-11)]]);
    add(frames,'code',wire);
  };
  for (const s of [messenger,gateway,comparison]) {
    add(frames,'h4',s.port + ' · ' + s.name);
    log(frames,[['IPv4',s.address],['MAC',s.mac],['By octet',octets(s.mac)]]);
  }
  add(frames,'h4','1 · Request to ff:ff:ff:ff:ff:ff');
  add(frames,'p','Who has ' + gateway.address + '? Tell ' + messenger.address + '.');
  decode(f.requestHex,false);
  if (f.replyHex) {
    add(frames,'h4','2 · Reply to ' + messenger.mac);
    add(frames,'p',gateway.address + ' is at ' + gateway.mac + '.');
    decode(f.replyHex,true);
  }
}

export function retryButton(row: HTMLElement, controls: Map<string,HTMLButtonElement>, retry: () => boolean) {
  const button = add(row,'button','Retry from Preparation ','hall-retry');
  button.type = 'button';
  button.setAttribute('aria-description','Return to C3 on VLAN 20 with the direct span out. Keep the signed crew, notes and hints. The old tests become stale.');
  button.onclick = event => {
    if (event.detail > 1 || button.hidden || !button.isConnected || !button.closest('dialog[open]')) return;
    if (retry()) return;
    const message = add(row,'p','This attempt could not restart. Your setup is unchanged.');
    message.setAttribute('role','status');
    message.scrollIntoView({block:'nearest'});
  };
  cityKey(button,'R');
  controls.set('R',button);
  return button;
}

// Both Hall desks can send a fresh test. Reopening an existing ticket,
// a repeated submission and the separate rehearsal are not new jack tests.
export function retestJack(page: HTMLElement, incident: CityIncident) {
  const sent = incident.send();
  if (sent && incident.read()?.repair) stationSound(page,'retest-hammer');
  return sent;
}

export function jackBench(page: HTMLElement, incident: CityIncident, update: (state: IncidentView) => void, retry?: () => boolean) {
  const controls = new Map<string,HTMLButtonElement>();
  const rig = add(page,'div','','jack-rig');
  const sockets = add(rig,'div','','jack-sockets');
  const status = add(rig,'p','','jack-signal');
  const slip = add(page,'div','','jack-tray');
  const after = add(page,'div','','jack-extra');
  const hint = add(page,'p','','jack-clue');
  hint.setAttribute('role','status');
  let next: HintLevel = 1;
  function handle(row: HTMLElement, label: string, key: string, run: () => void) {
    const control = add(row,'button',label + ' ');
    control.type = 'button';
    control.setAttribute('aria-label',label);
    cityKey(control,key);
    control.onclick = () => { if (control.isConnected && control.closest('dialog[open]')) run(); };
    controls.set(key,control);
    return control;
  }
  const port = handle(sockets,'Reassign C3','A',() => refresh(incident.change('port-reassignment')));
  const spare = handle(sockets,'Move to C4','B',() => refresh(incident.change('spare-jack')));
  port.setAttribute('aria-description','Keep the lead in C3 and assign C3 to VLAN 10.');
  spare.setAttribute('aria-description','Use the spare jack on VLAN 10. Empty C3 stays on VLAN 20.');
  const send = handle(rig,'Send gateway request','T',() => {
    refresh(retestJack(page,incident));
  });
  send.className = 'jack-send';
  handle(after,'Restore C3 to VLAN 20','X',() => refresh(incident.change(null)));
  handle(after,'Hint','H',() => {
    hint.textContent = incident.hint(next) ?? '';
    if (next < 3) next = next === 1 ? 2 : 3;
    hint.scrollIntoView({block:'nearest',behavior:'instant'});
  });
  const restart = retry && retryButton(after,controls,retry);
  function refresh(changed: boolean) {
    const state = incident.read();
    if (!state) return;
    const { port:ingress, vid } = state.jacks.messenger;
    const { spare:empty } = state.jacks;
    if (restart) restart.hidden = !(state.link.settingId || state.link.installationId || state.receipt);
    port.setAttribute('aria-pressed',String(state.repair === 'port-reassignment'));
    spare.setAttribute('aria-pressed',String(state.repair === 'spare-jack'));
    status.textContent = '● ' + ingress + ' up · ▶ VLAN ' + vid + ' forwarding · × ' + empty.port + ' vacant';
    send.setAttribute('aria-disabled',String(!!state.receipt));
    send.setAttribute('aria-description',state.receipt ? 'Reading recorded. Change the jacks for another test.' : 'Send an untagged ARP broadcast.');
    slip.replaceChildren();
    printTicket(slip,state,state.proof && state.identity.charter === 'courier-escort'
      ? '3 · Review One Good Branch' : undefined);
    update(state);
    if (changed) {
      hint.textContent = '';
      const target = state.receipt ? slip : send;
      if (state.receipt) slip.tabIndex = -1;
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'nearest',behavior:'instant'});
    }
  }
  refresh(false);
  return controls;
}

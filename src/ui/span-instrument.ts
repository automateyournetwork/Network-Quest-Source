// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import hall from '../../content/spec002/rooms/C11.json';
import type { CanopyReading } from '../state/canopy-reading';
import type { CityIncident, IncidentView } from '../state/city-incident';
import { readCourierEscort } from '../state/city-outcomes';
import type { AccessRepair } from '../state/city-signature';
import type { CityRun } from '../state/types';
import { cityKey } from './city-passages';
import { add, detail, table } from './hall-paper';
import { confirmation, membership, printTicket, retestJack } from './jack-instrument';
import './span-instrument.css';

export const serviceOrders = {
  'IC-E1': {
    name:'The Quiet Crown',
    warning:'You are certifying restored service and verified failover. The Hall will file the work order and close the isolation hearing. To choose another verdict, replay the Iron City from C01.',
  },
  'IC-E2': {
    name:'One Good Branch',
    warning:'The messenger will deliver on the surviving path. The spare span will stay out of service and the Hall will close. You can still visit the city. To choose another verdict, replay the Iron City from C01.',
  },
};
export const closedPostern = 'The Closed Postern';
export function shutdownOrder(charter: string) {
  const other = serviceOrders[charter === 'span-works' ? 'IC-E1' : 'IC-E2'].name;
  return { name:closedPostern,
    warning:'The messenger segment will stay isolated. The Hall will close and this run will end without local service. To reopen the case and pursue ' +
      other + ', replay the Iron City from C01.' };
}
export interface ReviewService {
  offer(...choice: [keyof typeof serviceOrders, AccessRepair] | ['IC-E3', null]): HTMLButtonElement;
  retry(): boolean;
  fromRetry: boolean;
}
export const restoredLine = 'Alder A2–Cedar C1 restored. C2 has carrier and discards ordinary data on VLAN 10.';

export function serviceRecord(run: CityRun) {
  const verdict = run.choices['IC-B2'];
  if (verdict?.option === 'IC-E3') return { name:closedPostern, lines:[
    'Shutdown · The messenger is isolated. The Postern is closed.',
    (run.choices['IC-B1']?.option === 'span-works' ? 'Span Works' : 'Courier Escort') +
      ' · Hearing closed. The clerk sealed the order. There is no local service.',
    'You can still visit the city. To reopen this case, choose Replay Iron City and start at Threshold Customs (C01).',
  ] };
  if (verdict?.option !== 'IC-E1' && verdict?.option !== 'IC-E2') return null;
  const jack = verdict.repair === 'spare-jack' ? 'C4' : 'C3';
  const { name } = serviceOrders[verdict.option];
  const delivery = 'The messenger at ' + jack + ' received the gateway’s directed answer on VLAN 10. The comparison station at C5 saw zero copies.';
  const lines = verdict.option === 'IC-E2' ? [
    name + ' · Hearing closed. The courier has departed. The ARP Seal delivered the dispatch to Alder’s gateway through Birch.',
    delivery,
    'Next shift · Alder A2–Cedar C1 remains unavailable. The span crew is in another district. This route has no spare.',
    'The gateway confirmed local delivery. The onward route is unknown.',
  ] : [
    name + ' · Hearing closed. The Root Bailiff opens the restored span for final inspection.',
    delivery,
    'In rehearsal, C2 forwarded through Birch after convergence. A fresh answer reached ' + jack + '. ' + restoredLine,
  ];
  return { name, lines };
}

/** Three enamel station plates and the route bars between them. The
 * adjacent text and port table report the readings without graphics. */
function engraving(parent: HTMLElement, direct: boolean, alternate: boolean) {
  const rail = add(parent,'div','','span-engraving');
  rail.setAttribute('aria-hidden','true');
  rail.dataset['line'] = direct ? 'intact' : alternate ? 'survivor' : 'paused';
  for (const name of ['Alder','Birch','Cedar']) add(rail,'span',name);
  add(rail,'b',direct ? '↔' : '×');
  add(rail,'i',alternate ? '↔' : 'Ⅱ');
}

export function serviceBench(page: HTMLElement, incident: CityIncident, state: IncidentView, mode: string,
  update: () => void, ports: (page: HTMLElement, tree: CanopyReading) => void, review?: ReviewService) {
  const keys = new Map<string,HTMLButtonElement>();
  const span = incident.span, courier = state.identity.charter === 'courier-escort';
  const works = courier ? {phase:'courier' as const} : span.read();
  if (!works) return keys;
  const { phase } = works;
  const copy = phase === 'step' || phase === 'send' || phase === 'review';
  const real = phase !== 'fit' && phase !== 'courier';
  const direct = real && !copy, alternate = !real || phase === 'send' || phase === 'review';
  const bench = add(page,'div','','jack-rig span-rig');
  add(bench,'strong',copy ? 'Rehearsal · Exercise copy' : 'Live line · VLAN 10');
  if (mode !== 'text') engraving(bench,direct,alternate);
  const report = add(bench,'p');
  report.textContent = 'A2–C1 ' + (direct ? '● Up · ▶ Forwarding' : '× Down') + ' · C2 ● Up · ' +
    (alternate ? '▶ Forwarding' : 'Ⅱ Discarding');
  const action = (control: HTMLButtonElement, key: string) => {
    control.type = 'button';
    control.className = 'jack-send';
    cityKey(control,key);
    keys.set(key,control);
    bench.append(control);
  };
  function handle(label: string, key: string, task: () => boolean) {
    const control = add(bench,'button',label + ' ');
    control.setAttribute('aria-label',label);
    control.onclick = event => {
      if (!control.isConnected || !control.closest('dialog[open]') || event.detail > 1) return;
      if (task()) update();
    };
    action(control,key);
  }

  if (phase === 'courier') {
    bench.classList.add('courier-line');
    const delivery = readCourierEscort(state);
    if (delivery && review && state.repair) action(review.offer('IC-E2',state.repair),'V');
    else if (!state.receipt) handle('Send gateway request','T',() => retestJack(page,incident));
    if (delivery) {
      add(page,'p','“One good branch will carry my letter,” says the Seal.','hall-voice');
    } else {
      add(page,'p',hall.crews['courier-escort'].order);
      if (!state.repair) add(page,'p','5 · Work the jacks. Bring the messenger into the gateway’s district.');
      add(page,'p',hall.checks);
    }
    printTicket(page,state);
  } else if (phase === 'fit') {
    handle('Fit A2–C1','F',span.install);
    add(page,'p',hall.crews['span-works'].order);
    add(page,'p',hall.crews['span-works'].test);
    add(page,'p','Fitting the span leaves the hearing open. Each change needs a fresh test.');
    add(page,'p',state.proof ? confirmation(state) + ' through Birch. The direct span is still out.' : membership(state));
  } else if (phase === 'test') {
    if (!state.receipt) handle('Test restored span','T',() => retestJack(page,incident));
    add(page,'p','The crew has bolted in the replacement. After convergence, Cedar uses C1. The alternate at C2 still processes bridge reports.');
    printTicket(page,state);
    if (!state.repair) add(page,'p','5 · Work the jacks. Check which district receives the messenger’s broadcast.');
  } else if (phase === 'loss') {
    handle('Rehearse link loss','L',span.rehearse);
    add(page,'p','Try losing A2–C1 on an exercise copy. The real span stays in service.');
    printTicket(page,state);
  } else {
    if (phase === 'step') {
      handle('Step to convergence','S',span.converge);
      add(page,'strong','◇ No rehearsal reply','hall-pending');
      add(page,'p','The copy lost A2–C1. The tree is changing. C2 still has carrier but cannot pass ordinary data yet.');
    } else if (phase === 'send') {
      handle('Send rehearsal request','R',span.send);
      add(page,'strong','◇ No rehearsal reply','hall-pending');
      add(page,'p','C2 is now Cedar’s root port. Both ends forward. Test the path with a fresh gateway request.');
    } else {
      if (review && state.repair) action(review.offer('IC-E1',state.repair),'V');
      const f = works.test.fields;
      add(page,'strong','✓ Rehearsal reply at ' + f.receivedAt,'jack-proof');
      add(page,'p','Request · ' + f.out.join(' · '),'jack-route');
      add(page,'p','Answer · ' + f.back.join(' · '),'jack-route');
      add(page,'p','C5 received zero copies on both trials. The directed answer reached ' + f.receivedAt + ' even after the loss.');
      const taps = detail(page,'Read the rehearsal trace');
      table(taps,'Rehearsal trace',['Tick','Frame','In','Out','VLAN'],f.frames.map(r => [
        String(r.tick),r.phase,r.from,r.sent,String(r.vid),
      ]));
      add(taps,'p','Gateway · ' + f.targetIp + ' → ' + f.gateway + ' · Return to ' + f.sender);
      add(taps,'h4','Request · 64 octets');
      add(taps,'code',f.requestHex);
      add(taps,'h4','Reply · 64 octets');
      add(taps,'code',f.replyHex!);
    }
    ports(detail(page,'Read the exercise ports'),works.tree);
    const live = detail(page,'Live span · Restored and verified');
    add(live,'p',restoredLine);
    printTicket(live,state);
  }
  return keys;
}

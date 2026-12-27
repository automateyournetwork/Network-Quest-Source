// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { areaProfiles, type AreaEvent, type AreaResult } from '../../domain/network/areas.ts';
import { question, replay } from './gatehouse-reader.ts';
import { paragraph, table } from './hall-reader.ts';

const { council, area } = areaProfiles;
const { topology, clock, tables } = council;
const { rids, priority } = topology;
type Router = keyof typeof rids;
type Card = keyof typeof area.tables.inventory;
const routers = Object.keys(rids) as Router[];
const inventory = area.tables.inventory;
const names: Record<Card,string> = {
  'local-router':'Local routers', 'local-lan':'LAN network', 'remote-network':'Network summary',
  'remote-asbr':'ASBR summary', 'outside-route':'External route', 'stub-exit':'Default to Abraham',
  'nssa-route':'Nessa’s external', 'nssa-exit':'NSSA default',
};
export const stubCards = (Object.keys(inventory) as Card[]).filter(k => inventory[k].type !== 7);
export const times = [clock.settledS,clock.joinedSettledS,clock.lastHelloS.R3 + tables.deadS + clock.promotionDelayS,clock.endS];
export const areaGuide = 'A link-state advertisement (LSA) describes part of the map. An area border router (ABR) connects areas. An autonomous system boundary router (ASBR) brings in external routes.';
export const seatGuide = 'The designated router (DR) and its backup (BDR) form full adjacencies with the others on this LAN. Priority zero is ineligible. For open seats rank higher priority first, then higher numeric router ID. A newcomer cannot displace a seated officer. The backup moves up first when the DR expires.';

const reasons: Record<string,string> = {
  'priority-zero':'Dora has priority zero. Even the highest router ID cannot win her a seat.',
  'incumbents-retained':'Bruno arrives after the first election. Both officers still declare their roles. No seat is open.',
  'backup-promoted-first':'The backup already stands ready. Move the backup up before comparing the remaining candidates.',
  'priority-then-router-id':'Check who is present at each vacancy. Compare priority first, then the numeric router IDs.',
  'default-summary-lost':'Abraham supplies a type 3 default in this stub. Without it the villages lose their exit.',
  'external-information-leaked':'The stub blocks types 4 and 5. Use its default to leave the area.',
  'incorrect-map':'Keep the local router and LAN records. This ordinary stub still accepts the type 3 network summary.',
  'incorrect-default':'Find the default with the prefix 0.0.0.0/0.',
  'export-ineligible':'This map has no eligible type 7 to translate.',
  'type-7-has-local-scope':'A type 7 stays inside its NSSA.',
  'gap-loops':'The uncovered address followed the default. Backbone sent it straight back. Install the local Null0 discard for the range.',
  'specific-routes-win':'The two live /24s still beat the /16 on Abraham. Only gaps inside the summary need the drain.',
  'incorrect-probe':'Use the longest matching prefix. The /16 covers all 10.20 addresses. Only a destination outside it uses the default here.',
  'omitted-internal-on-e1':'Add the cost to reach each ASBR before choosing the smaller total.',
  'added-internal-to-e2':'Use the external metric first. Compare the internal costs only to break an E2 tie.',
  'incorrect-exit-or-metric':'Compare the two readings below and keep the smaller metric.',
};
export function feedback(reason: string | null | undefined) {
  return reason && reasons[reason] || 'Review the observed result and try the prediction again.';
}
export function roster(doc: Document) {
  return table(doc,'Broadcast LAN · Area 0 · ' + topology.subnet,['Member','Router ID','Priority and arrival'],
    routers.map(r => [r,rids[r],priority[r] + ' · ' + (r === 'Bruno' ? clock.joinedS + ' s' : 'Opening')]));
}
export function ballot(at: number, label: string) {
  return [question('dr' + at, at + ' s · ' + label + ' · DR',...routers),
    question('bdr' + at, at + ' s · ' + label + ' · Backup',...routers)];
}
export function readings(doc: Document, result: AreaResult) {
  return result.events.filter(e => e.type === 'card.read').map(e =>
    table(doc,e.command + ' · ' + e.observer + ' · ' + e.atS + ' s · IPv4 · VRF ' + e.vrf,
      ['Interface','Router ID','Observation'],e.rows.map(r => [String(r['interface']),String(r['rid']),
        Object.entries(r).filter(([k]) => k !== 'interface' && k !== 'rid').map(([k,v]) => k + ' ' + v).join(' · ')])));
}
export function cardLabel(key: Card) {
  return 'Type ' + inventory[key].type + ' · ' + names[key];
}
export function areaCards(doc: Document, visible: readonly Card[], label: string) {
  return table(doc,label,['LSA','Description','Source and contents'],visible.map(k => {
    const c = inventory[k];
    return ['Type ' + c.type,names[k],c.origin + ('prefix' in c ? ' · ' + c.prefix : 'rid' in c ? ' · ' + c.rid : '')];
  }));
}
export function eventText(e: AreaEvent): string {
  const t = e.atS + ' s · ';
  switch (e.type) {
    case 'lan.started': return t + 'Opening seats. ' + e.members.join(', ') + ' arrive.';
    case 'lan.bidirectional': return t + 'Two-way greetings among ' + e.members.join(', ') + '.';
    case 'wait.expired': return t + 'The wait ends.';
    case 'election.settled': return t + e.dr + ' is DR. ' + e.bdr + ' is backup. ' +
      (e.priorDeclarations.length ? 'Surviving declarations from ' + e.priorDeclarations.join(' and ') + '.' : 'Both seats began empty.');
    case 'member.joined': return t + e.member + ' arrives with priority ' + e.priority + '.';
    case 'hello.last': return t + 'Last Hello from ' + e.sender + '.';
    case 'member.failed': return t + e.member + ' goes silent. Wait for the dead interval.';
    case 'inactivity.expired': return t + e.member + ' expires. The seat is vacant.';
    case 'local.visible': return t + 'Locally originated · ' + e.cards.map(k => names[k]).join(', ');
    case 'area.filtered': return t + 'Area ' + e.area + ' keeps ' + e.keep.map(k => names[k]).join(', ') + '. ' +
      'Blocked · ' + (Object.keys(e.suppressed).map(k => names[k as Card]).join(', ') || 'none') + '.';
    case 'nssa.translation': return t + names[e.card] + ' · ' + e.translator + (e.result
      ? ' advertises type ' + e.result.type + ' for ' + e.result.prefix + ' as ' + e.result.advertiser +
        '. Forwarding address ' + e.result.forwardingAddress + ', E' + e.result.metricType + ' cost ' + e.result.metric + ', tag ' + e.result.tag + '.'
      : ' keeps this inside. ' + (e.reason === 'do-not-advertise' ? 'Range suppressed.' : 'P-bit clear.'));
    case 'area.range': return t + 'Summarize Area ' + e.area + ' as ' + e.prefix + (e.discardEnabled ? ' with Null0.' : ' with no local discard.');
    case 'summary.sent': return t + 'Type ' + e.lsaType + ' to Area ' + e.intoArea + ' · ' + e.prefix + ' · metric ' + e.metric +
      '. Replaces ' + e.suppressed.join(' and ') + ' in this announcement.';
    case 'local.range': return t + 'Abraham retains ' + e.retained.join(' and ') + '. Range discard · ' + (e.via ?? 'disabled') + '.';
    case 'lookup': return t + e.destination + ' matches ' + e.match + ' → ' + e.via + (e.decision === 'discard-gap' ? ' · discard gap.' : '.');
    case 'lookup.loop': return t + e.destination + ' · ' + e.path.join(' → ') + '. Stopped at the repeat.';
    case 'prediction.checked': case 'assignment.checked': return t + (e.match ? 'Prediction confirmed.' : feedback(e.reason));
    default: return t + e.type;
  }
}

export function minutes(doc: Document, result: AreaResult) {
  const panel = doc.createElement('div');
  const seats = result.events.filter(e => e.type === 'election.settled');
  if (seats.length) panel.append(table(doc,'Election · settled seats',['Time','DR','Backup'],
    seats.map(s => [s.atS + ' s',s.dr + ' · ' + s.drID,s.bdr + ' · ' + s.bdrID])));
  const areaMap = result.events.find(e => e.type === 'area.filtered');
  if (areaMap) panel.append(areaCards(doc,areaMap.keep,'Area ' + areaMap.area + ' · visible LSAs'));
  const sent = result.events.find(e => e.type === 'summary.sent');
  if (sent) {
    panel.append(paragraph(doc,eventText(sent)),table(doc,'Abraham · longest match',['Probe','Prefix','Result'],
      result.events.filter(e => e.type === 'lookup').map(e => [e.destination,e.match,e.via])));
    for (const loop of result.events.filter(e => e.type === 'lookup.loop')) panel.append(paragraph(doc,eventText(loop)));
  }
  for (const translation of result.events.filter(e => e.type === 'nssa.translation')) panel.append(paragraph(doc,eventText(translation)));
  panel.append(replay(doc,result.events.map(eventText),'Read all events'));
  return panel;
}

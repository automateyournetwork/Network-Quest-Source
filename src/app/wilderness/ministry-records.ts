// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { Endpoint, PolicyEvent, PolicyResult, Translation, Village } from '../../domain/network/policy.ts';
import type { PolicyEntry, PolicyPacket, PolicyRoute } from '../../domain/network/policy-packet.ts';
import { fold } from './bazaar-reader.ts';
import { replay } from './gatehouse-reader.ts';
import { paragraph, table } from './hall-reader.ts';

type ListRow = PolicyEntry & { list:string|number; hits:number };
type Delivery = { vrf:Village; link:string; src:Endpoint; dst:Endpoint };
type Frame = { srcMac:string; dstMac:string; bytesHex:string };
const endpoint = ([address,port]:Endpoint) => address + ' port ' + port;
const packet = (row:PolicyPacket) => endpoint(row.src) + ' → ' + endpoint(row.dst);
export function returned(reading: PolicyResult | null) {
  return (reading?.residual['delivered'] as readonly Delivery[] | undefined) ?? [];
}

function packetStep(e:PolicyEvent) {
  const acl = e['acl'] as ListRow | null;
  const filter = acl ? acl.list + ' · ' + (acl.seq ?? 'implicit') + ' ' + acl.verdict + '. ' : '';
  const fib = e['fib'] as PolicyRoute | null, policy = e['pbr'] as { setNextHop:string|null } | null;
  const frame = e['frame'] as Frame, ip = e['packet'] as PolicyPacket;
  switch (e.type) {
    case 'link.validated': return e['ingress'] + ' · FCS valid · ' + frame.srcMac + ' → ' + frame.dstMac;
    case 'frame.accepted': return 'Interface MAC matches ' + e['destination'];
    case 'frame.stripped': return 'Remove Ethernet and ' + e['padBytes'] + ' padding bytes. Type 0x' + e['etherType'];
    case 'ipv4.validated': return 'IPv4 · TTL ' + ip.ttl + ' · UDP · ' + packet(ip);
    case 'vrf.selected': return 'Incoming table ' + e['vrf'];
    case 'ingress.drop': return filter + 'Stop · ' + String(e['reason']).replaceAll('-',' ');
    case 'ingress.passed': return filter + (e['reverse'] ? 'Strict reverse check passed. ' : '')
      + (e['destinationTranslation'] ? 'Restore ' + endpoint(ip.dst) + ' in ' + e['lookupVrf'] : 'Continue to lookup.');
    case 'route.drop': return 'Stop · ' + e['vrf'] + ' has no route to ' + e['destination'];
    case 'route.selected': return policy?.setNextHop ? 'Policy selects ' + policy.setNextHop
      : (policy ? 'No policy match. ' : '') + e['vrf'] + ' · ' + fib!.prefix + ' on ' + fib!.link;
    case 'next-hop.resolved': return e['vrf'] + ' · ' + e['nextHop'] + ' on ' + e['link'];
    case 'ttl.decremented': return 'TTL falls to ' + e['ttl'] + '. Update IPv4 checksum.';
    case 'mtu.passed': return e['lengthBytes'] + ' bytes fit the ' + e['mtuBytes'] + ' byte MTU.';
    case 'egress.drop':
    case 'egress.passed': return (e['sourceTranslation'] ? 'Translate to ' + endpoint(ip.src) + '. ' : '') +
      filter + (e.type === 'egress.drop' ? 'Stop.' : 'Clear to send.');
    case 'frame.sent': return 'Cached neighbour ' + e['nextHop'] + ' on ' + e['link'] + ' · ' + frame.srcMac + ' → ' + frame.dstMac;
    default: return e.type;
  }
}

export function packets(doc:Document, events:readonly PolicyEvent[]) {
  const steps = events.filter(e=>e['step']);
  const lines = steps.map(e=>e.atMs + ' ms · ' + e['leg'] + ' · ' + e['step'] + ' · ' + packetStep(e));
  const wire = steps.filter(e=>e['frame'] || e['headerHex']).map(e=>[
    e.atMs + ' ms · ' + e['leg'],'Step ' + e['step'] + (e['frame'] ? ' · Ethernet frame' : ' · IPv4 header'),
    (e['frame'] as Frame | undefined)?.bytesHex ?? String(e['headerHex'])]);
  return [fold(doc,'Follow the packets',replay(doc,lines,'Read all packet steps')),
    fold(doc,'Engineer view · frames and headers',table(doc,'Hex in wire order · virtual clock',
      ['Time · leg','Capture','Bytes'],wire))];
}

export function aclCards(doc: Document, events:readonly PolicyEvent[]) {
  return events.filter(e=>e.type === 'card.shown' && e['command'] === 'show ip access-lists').map(e=>
    table(doc,'show ip access-lists · ' + e['router'] + ' · ' + e['vrf'] + ' · ' + e.atMs + ' ms',
      ['List · sequence','Decision · hits','Match'],(e['rows'] as ListRow[]).map(({list,seq,verdict,hits,match:m})=>[
        list + ' · ' + seq,verdict + ' · ' + hits,'From ' + m.src + (m.sport ? ' port ' + m.sport : '') +
          (m.dst ? ' to ' + m.dst : '') + (m.dport ? ' port ' + m.dport : '') + (m.protocol ? ' · UDP' : '')])));
}

export function libraryReport(doc:Document,result:PolicyResult) {
  const { events,residual } = result;
  if (events[0]?.type === 'repair.refused') return [paragraph(doc,
    'The drawers jam. Two connected copies of 10.1.1.0/24 would overlap in one table. Veronica keeps the original drawers apart. Neither request ran.')];
  const deliveries = returned(result);
  const fib = residual['fib'] as Record<string,PolicyRoute[]>;
  const cards = events.filter(e=>e['command']==='show ip nat translations');
  const order = events.filter(e=>e.type==='link.validated' && String(e['leg']).endsWith('-request'))
    .map(e=>String(e['leg']).split('-')[0] as Village);
  const replies = table(doc,'Library returns · Ministry · IPv4',['VRF · time','Binding at step 6','Reply at step 12'],
    order.map(vrf=>{
      const leg = vrf+'-reply';
      const match = events.find(e=>e['leg']===leg && e['step']===6);
      const reply = deliveries.find(r=>r.vrf===vrf);
      const drop = events.find(e=>e['leg']===vrf+'-request' && e.type.endsWith('.drop'));
      return [vrf + (match ? ' · ' + match.atMs + ' ms' : ''),match ? 'Restore ' + match['lookupVrf'] + ' before routing' : 'No binding',
        reply ? reply.link + ' → ' + endpoint(reply.dst) : 'No reply. ' + (drop ? packetStep(drop) : '')];
    }));
  const parts:HTMLElement[] = [replies];
  if (cards.length) parts.push(table(doc,'show ip nat translations · Ministry · IPv4 · both requests tested',
    ['VRF · protocol','Inside local → global','Outside local → global'],cards.map(e=>{
      const t = (e['rows'] as Translation[])[0]!;
      return [t.vrf + ' · ' + t.protocol.toUpperCase() + ' · ' + e.atMs + ' ms',
        endpoint(t.insideLocal) + ' → ' + endpoint(t.insideGlobal),endpoint(t.outsideLocal) + ' → ' + endpoint(t.outsideGlobal)];
    })), paragraph(doc,'Step 11 translates the source before the output filter. A reply must match the protocol and both global endpoints. '
      + 'Step 6 restores the village and local destination before step 7 looks up the house.'));
  const implicit = events.find(e=>e['reason']==='implicit-deny');
  if (implicit) parts.push(paragraph(doc,'Probe to 192.0.2.51 · implicit deny at ' + implicit.atMs + ' ms. No written rule matched.'));
  parts.push(fold(doc,'Inspect installed routes and filters',table(doc,'Ministry · installed at 1 ms',
    ['VRF','Prefix','Source · exit'],Object.entries(fib).flatMap(([vrf,routes])=>
      routes.map(row=>[vrf,row.prefix,row.source + ' · ' + row.link]))), ...aclCards(doc,events)),...packets(doc,events));
  return parts;
}

export function sources(doc:Document,reading:PolicyResult) {
  return table(doc,'Quill · VRF RED · source 10.8.1.7 enters River',['Time · mode','Best route','Result'],
    reading.events.filter(e=>e.type==='source.checked').map(e=>{
      const best = e['best'] as PolicyRoute | null;
      return [e.atMs+' ms · '+e['mode'],best ? best.prefix + ' on ' + best.link : 'No route',
        e['passed'] ? 'Pass' : 'Drop · ' + String(e['reason']).replaceAll('-',' ')];
    }));
}

export function feedback(doc:Document,reading:PolicyResult) {
  const events = reading.events.filter(e=>e['vrf']==='BACKBONE');
  return table(doc,'Rita · BACKBONE · 198.51.100.128/26',['Time · router','Source · label','Result'],
    events.map(e=>[e.atMs+' ms · '+e['router'], e['source'] + ' · tag ' + (e['tag'] ?? 'absent'),
      e.type === 'route.exported' ? 'Export into ' + e['target'] : e.type === 'route.selected-at-east' ? 'Copy selected' :
      'Deny tag ' + (e['denyTag'] ?? 'absent') + ' · return to ' + e['target'] +
        (e.type === 'feedback.suppressed' ? ' suppressed' : ' offered')]));
}

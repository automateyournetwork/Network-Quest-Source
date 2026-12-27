// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { adj6CardStart, runIpv6RoutingTrial, static6CardStart, type Ipv6RoutingEvent } from '../../domain/network/ipv6-routing.ts';
import { replay } from './gatehouse-reader.ts';
import { paragraph, table } from './hall-reader.ts';
import type { CrystalAccord, CrystalReading } from './crystal-visit.ts';

type Event = Ipv6RoutingEvent;
const corrections:Record<string,string> = {
  'link-local-interface-required':'Name an exit for each route. Both links have a neighbor called fe80::2.',
  'default-route-selects-wrong-link':'The default reached Ferry. Follow the Spire braid for the first probe.',
  'specific-route-selects-wrong-link':'The longer prefix wins. Send that /64 to Ferry.',
  'explicit-id-required':'A has no IPv4 addresses. Configure a 32-bit router ID.',
  'id-not-32-bit':'Enter four decimal octets from 0 to 255 without leading zeros.',
  'nonzero-id-required':'The router ID must be nonzero here.',
  'duplicate-id':'Mirror already uses that ID. Choose another 32-bit number.',
  'ordinary-link-needs-link-local':'Use the link-local source on this ordinary point-to-point link.',
  'unassigned-source':'The source must belong to A. Check the labels on Gi0/3.',
  'adjacency-required-both-accords':'Even Eddie needs you to meet Mirror first. Form this adjacency on either Accord.',
  'failed-edge':'That path still uses the failed link CB. Cross it out in both directions.',
  'duplicate-path':'List each path once.',
  'missing-equal-cost-path':'Another path ties for lowest cost. Both next hops fit in the table.',
  'nonminimum-path':'Add the costs along each surviving path. Keep only the least expensive ones.',
  'failed-neighbor':'X is down. Look at the remaining two reports.',
  'strict-less-than':'The report must be strictly below the old feasible distance. Equality fails.',
  'rd-not-below-fd':'The neighbor must report a distance strictly below the old feasible distance.',
  'immediate-without-query':'A feasible successor is already available. No query is needed here.',
  'total-alone-insufficient':'Test the neighbor’s report before adding the cost of reaching it.',
  'router-cannot-fragment-ipv6':'R drops the packet. Only the source can fragment an IPv6 packet.',
  'egress-mtu-exceeded':'Hop Limit survives. The packet exceeds the east link’s maximum by one byte.',
  'application-data-mismatch':'Both packets fit but the message arrived in the wrong order. Start with the first byte.',
};
export const size = (n:number) => n.toLocaleString('en-US');
export function fold(doc:Document,label:string,...items:HTMLElement[]) {
  const group = doc.createElement('details'), title = doc.createElement('summary');
  title.textContent = label;
  group.append(title,...items);
  return group;
}

// Keep the model’s packet keys in the trace data. A step should identify
// the actual packet even when a player opens the observations out of order.
const packetLabels: Readonly<Record<string, string>> = {
  large: 'the oversized packet', expired: 'the packet with Hop Limit 1',
  ptb: 'the Packet Too Big reply', timeup: 'the Time Exceeded reply',
  fit: 'the first datagram', tail: 'the remaining datagram',
  half1: 'the first half of the message', half2: 'the second half of the message',
  first: 'the first fragment', last: 'the last fragment', chain: 'the packet with extension headers',
};
const packetLabel = (key: string) => packetLabels[key.replace(/Out$/, '')] ?? key;

export function observation(e:Event):string {
  switch (e.type) {
    case 'configuration.refused':return ('phase' in e?'Down · no Hellos. ':'Route refused. ')+corrections[e.reason];
    case 'prediction.rejected':return corrections[e.reason] ?? 'Compare the measured route with your prediction.';
    case 'assignment.refused':return e.signed+' remains signed. The other calculation is a comparison only.';
    case 'static.installed':return 'A installed · ipv6 route '+e.route.prefix+' '+e.route.interface+' '+e.route.via;
    case 'lookup':return e.destination+' matches '+e.match.prefix+' via '+e.match.via+' on '+e.match.interface+' → '+e.peer;
    case 'router-id.configured':return 'A takes the '+e.bits+'-bit ID '+e.id;
    case 'hello.pair':return 'Hellos from '+e.addresses.join(' and ')+' to '+e.destination+' · Hop Limit '+e.hopLimit;
    case 'neighbor.state':return 'Mirror · '+e.peer+' · '+e.value;
    case 'lsdb.synchronized':return 'Link-state databases match'+('area' in e?' in area '+e.area:e.removed.length?' after losing '+e.removed.join(', '):' with all links up');
    case 'link.failed':return 'Link '+e.edge+' breaks in both directions.';
    case 'spf.routes':return 'SPF settles '+e.settled.join(' → ')+'. D costs '+e.rows['D']!.cost+' via '+e.rows['D']!.paths.join(' and ')+'.';
    case 'feasibility':return 'Historical feasible distance '+e.historicalFD+'. '+Object.entries(e.rows).map(([name,r])=>
      name+' reports '+r.rd+' · total '+r.metric+(r.passes?' · eligible':' · excluded')).join('. ');
    case 'route.installed':return 'P installs '+e.route.prefix+' via '+e.route.successor+' · '+e.route.interface+' '+e.route.via+' · total '+e.route.metric;
    case 'neighbor.failed':return 'P loses '+e.neighbor;
    case 'feasible.available':return 'Already feasible · '+e.neighbors.join(', ')+'. No query. Route stays Passive.';
    case 'lsp.reachability':return 'Level 2 · TLV '+e.tlv+(e.mtID?' · MT ID '+e.mtID:' · shared topology')+' · '+e.prefix+' · metric '+e.metric;
    case 'update':return 'RIPng · '+e.src+' → '+e.dst+' · UDP '+e.srcPort+' → '+e.dstPort+' · Hop Limit '+e.hopLimit;
    case 'route.learned':return 'Mirror-B learns '+e.prefix+' via '+e.via+' · metric '+e.metric;
    case 'MP_REACH_NLRI':return 'MP_REACH_NLRI '+e.code+' · AFI '+e.afi+' / SAFI '+e.safi+' · advertise '+e.prefix+' · next hop '+e.nextHop.join(' and ')+' · '+e.nextHopBytes+' bytes';
    case 'MP_UNREACH_NLRI':return 'MP_UNREACH_NLRI '+e.code+' · AFI '+e.afi+' / SAFI '+e.safi+' · withdraw '+e.prefix;
    case 'link.received':case 'link.sent':case 'return.sent':return 'R '+(e.type==='link.received'?'receives on west':e.type==='link.sent'?'sends east':'replies west')+
      ' · '+packetLabel(e.packet)+' · Ethernet '+e.frame.src+' → '+e.frame.dst+' · EtherType '+e.frame.etherType+' · FCS '+e.frame.fcsLE;
    case 'link.accepted':return 'R accepts the signal, frame checksum and destination.';
    case 'link.stripped':return 'R removes the arriving frame.';
    case 'ipv6.checked':return 'IPv6 in wire order · version '+e.version+' · traffic class '+e.trafficClass+' · flow label '+e.flowLabel+
      ' · payload '+size(e.payloadBytes)+' bytes · Next Header '+e.nextHeader+' · Hop Limit '+e.hopLimit+' · '+e.source+' → '+e.destination;
    case 'vrf.classified':return 'Routing table · VRF '+e.vrf;
    case 'ingress.permitted':return 'Ingress permitted without filtering, source checks or translation.';
    case 'fib.match':return 'Forwarding match · '+e.prefix;
    case 'route.resolved':return 'Direct on '+e.interface+' to '+e.direct;
    case 'hop.decrement':return 'Hop Limit '+e.before+' → '+e.after;
    case 'mtu.checked':return 'Packet '+size(e.size)+' bytes · link maximum '+size(e.limit)+' bytes';
    case 'packet.dropped':return 'R drops the packet · '+(e.reason==='packet-too-big'?'too large':'Hop Limit expired');
    case 'icmpv6.generated':return 'ICMPv6 '+(e.packet==='ptb'?'Packet Too Big':'Time Exceeded')+' · type '+e.messageType+' code '+e.code+
      ' · checksum '+e.checksum+(e.mtu?' · MTU '+size(e.mtu):'')+' · quotes '+size(e.quotedBytes)+' bytes of '+packetLabel(e.quotedPacket)+' · '+e.source+' → '+e.destination;
    case 'return.route':return 'Return lookup · '+e.prefix+' · '+e.interface+' · cached '+e.neighbor;
    case 'source.validated':return 'S validates the error checksum and the quoted flow.';
    case 'source.pmtu':return 'S updates path MTU for '+e.destination+' · '+size(e.before)+' → '+size(e.after)+' bytes';
    case 'feedback.ignored':return 'S ignores '+size(e.mtu)+' bytes. The IPv6 minimum link MTU is 1,280 bytes.';
    case 'egress.permitted':return 'Egress permitted without filtering or translation.';
    case 'neighbor.cached':return 'Cached neighbor · '+e.neighbor+' on '+e.interface;
    case 'destination.received':return 'D received '+packetLabel(e.packet);
    case 'application.joined':return 'D joined all '+size(e.payloadBytes)+' application bytes in order.';
    case 'chain.decoded':return e.headers.map(h=>h.name+' at byte '+h.offset).join(' → ');
    case 'source.fragmented':return 'S adds Fragment headers · ID '+e.identification+' · Next Header '+e.fragmentNextHeader+'. '+
      e.pieces.map(p=>packetLabel(p.packet)+' · '+size(p.totalBytes)+' bytes · offset '+p.offset8+' × 8 · M '+Number(p.more)).join('. ');
    case 'reassembled':return 'D verified UDP after reassembly · '+size(e.udpBytes)+' bytes · '+size(e.payloadBytes)+' application bytes.';
    case 'scenario.refused':return 'The exercise needs repair. No attempt counted.';
    case 'scenario.valid':return 'Sample available.';
    case 'card':return 'Read-only table on '+e.router;
  }
}

export function trace(doc:Document,events:readonly Event[],observer:string) {
  const lines = events.map(observation);
  const extra:HTMLElement[] = [];
  for (const e of events) if (e.type==='spf.routes') {
    extra.push(table(doc,'SPF from A · '+(extra.length?'after CB fails':'all links up'),['Destination','Cost · paths','Installed next hops'],
      Object.entries(e.rows).map(([name,row])=>[name+' · '+row.prefix,row.cost+' · '+row.paths.join(', '),
        row.hops.map(h=>h.interface+' '+h.via).join('\n')])));
  }
  const log = table(doc,'Wilderness W22 · '+observer+' · Layer 3 · IPv6 · VRF crystal · base · 0 ms in order',
    ['Step','Observation'],lines.map((line,i)=>[String(i+1),line]));
  log.className = 'nq-crystal-log';
  return [replay(doc,lines,'Read transcript'),log,...extra];
}

// Command cards take the actual installed rows and configured local ID.
// These two Gi0/1 snapshots are independent of the backbone exercise.
export function commandCard(doc:Document,reading:CrystalReading,accord:CrystalAccord|null) {
  const events = reading.events;
  const name = 'A · VRF crystal · IPv6 · 0 ms · ';
  if (reading.action.type==='configure-static') {
    const routes = events.flatMap(e=>e.type==='static.installed'?[e.route]:[]);
    const result = runIpv6RoutingTrial('static',static6CardStart(routes),{type:'inspect',command:'show ipv6 route'});
    const card = result.events.find(e=>e.type==='card');
    if (card) return table(doc,name+'show ipv6 route · installed routes',['Prefix','Next hop','Exit'],
      card.rows.flatMap(r=>'prefix' in r?[[r.prefix,r.via,r.interface]]:[]));
  }
  const id = events.find(e=>e.type==='router-id.configured');
  if (id && accord && events.some(e=>e.type==='neighbor.state' && e.value==='Full')) {
    const result = runIpv6RoutingTrial('adj',adj6CardStart(accord,id.id),{type:'inspect',command:'show ospfv3 neighbor'});
    const card = result.events.find(e=>e.type==='card');
    if (card) return table(doc,name+'show ospfv3 neighbor · peer state',['Peer ID','State','Source · exit'],
      card.rows.flatMap(r=>'state' in r?[[r.id,r.state,r.source+' · '+r.interface]]:[]));
  }
  return paragraph(doc,'Card unavailable. Inspect the event log.');
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { Nat64Action, Nat64Endpoint, Nat64Event } from '../../domain/network/nat64.ts';
import { replay } from './gatehouse-reader.ts';
import { table } from './hall-reader.ts';

export const count=(n:number)=>n.toLocaleString('en-US');
export const socket=([address,port]:Nat64Endpoint)=>address+' port '+port;
const corrections:Record<string,string>={
  'well-known-prefix-excludes-non-global':'The well-known prefix excludes this non-global address. Use the /96 from the glassworks.',
  'wrong-translation-prefix':'Keep the first six groups of the network-specific /96 unchanged.',
  'wrong-octet-order':'Read left to right. The 198 goes first and the 7 goes last.',
  'wrong-embedded-address':'The last 32 bits must name the Press. Compare all four octets with its A record.',
  'reply-reuses-original-binding':'The reply uses the original binding. Read the outside destination port on the way back.',
  'wrong-external-port':'The other caller has the same outside address but a different port. Match both.',
  'different-session':'One binding can serve several sessions. Check the server port as well as the address.',
  'wrong-client':'Follow the binding back to the inside address and port of the sender.',
  'no-return':'No matching return. Inspect the binding and the arrival time.',
  'native-ipv4-available':'The Quay already speaks IPv4 and has a working route to the Press. It needs no translation.',
  'no-native-ipv6-address':'The Press has no native IPv6 address. The Quay can use its IPv4 address.',
  'wrong-native-path':'Check which address the Press publishes and which routes the Quay can use.',
};
export function proposal(a:Nat64Action) {
  switch(a.type) {
    case 'synthesize':return a.address;
    case 'exchange':return a.expectBinding==='new'?'New binding for the reply':a.expectBinding+' · '+a.expectSession+' · '+socket(a.expectClient);
    case 'select':return a.path==='native-ipv4'?'Native IPv4':a.path==='native-ipv6'?'Native IPv6':a.path==='nat64'?'NAT64':a.path;
    default:return 'Inspection';
  }
}

function packet(e:Extract<Nat64Event,{packet:unknown}>) {
  const {src,dst,family,hopLimitOrTTL,udpBytes,checksum,payloadHex}=e.packet;
  const leg={
    'request.v6':'Village sends','request.v4':'NAT64 sends','server.received':'Press receives',
    'reply.v4':'Press replies','incoming.v4':'Incoming packet','reply.v6':'NAT64 returns','client.received':'Village receives',
  }[e.type];
  const binding='binding' in e?' · '+e.binding+' / '+e.session:'';
  return leg+binding+' · '+(family==='ipv6'?'IPv6 · Hop Limit ':'IPv4 · TTL ')+hopLimitOrTTL+
    ' · '+src[0]+' → '+dst[0]+' · UDP ports '+src[1]+' → '+dst[1]+' · '+udpBytes+' bytes · checksum '+checksum+' · data '+payloadHex;
}

export function observation(e:Nat64Event):string {
  switch(e.type) {
    case 'dns.aaaa':return e.name+' · AAAA · '+e.answer+' · SOA lifetime '+e.soaTTL+' s';
    case 'dns.a':return e.name+' · A · '+e.address+' · lifetime '+e.ttlSeconds+' s';
    case 'dns.synthesized':return 'DNS64 joins '+e.prefix+' and '+e.octetsHex+' to give '+e.address+' · lifetime '+e.ttlSeconds+' s. No binding yet.';
    case 'prefix.display':return e.prefix+' · well-known prefix · notation only. It excludes the non-global documentation address '+e.server+'.';
    case 'dns.answer':return 'a' in e?'A · '+e.a.join(', ')+' · no AAAA':'Usable AAAA · '+e.aaaa.join(', ')+' · no synthesis';
    case 'native.path':return 'The native IPv6 path leads to '+e.dst+'.';
    case 'native.request':case 'native.reply':return (e.type==='native.request'?'Native IPv4 request':'Native IPv4 reply')+
      ' · '+e.src+' → '+e.dst+' · no translation';
    case 'request.v6':case 'request.v4':case 'server.received':case 'reply.v4':case 'incoming.v4':case 'reply.v6':
    case 'client.received':return packet(e);
    case 'bib.created':case 'bib.matched':return (e.type==='bib.created'?'Created':'Matched')+' binding '+e.row.id+
      ' · UDP · '+socket(e.row.inside)+' ↔ '+socket(e.row.outside);
    case 'session.created':case 'session.refreshed':return (e.type==='session.created'?'Created':'Refreshed')+
      ' session '+e.row.id+' on '+e.row.binding+' · remote '+socket(e.row.dst4)+' · expires at '+count(e.row.expiresMs)+' ms';
    case 'filter.allowed':return 'The address filter admits replies from '+e.remote+'.';
    case 'session.expired':return e.id+' expired.';
    case 'bib.removed':return 'Removed unused binding '+e.id+'.';
    case 'packet.dropped':return e.reason==='missing-binding'?'Dropped · missing binding.':'Dropped by the address filter.';
    case 'rows.display':return e.bib.map(b=>b.id+' · '+socket(b.inside)+' ↔ '+socket(b.outside)).join('\n');
    case 'prediction.rejected':return corrections[e.reason]??'Check IPv6 notation. Use at most one double colon and omit the prefix length.';
    case 'prefix.out':return 'Outside · '+e.address+' · port '+e.port+' · checksum adjustment 0x'+e.oneComplementAdjustmentHex;
    case 'prefix.in':return 'Back inside · '+e.address+' · port '+e.port;
    case 'segment.display':return 'Active SID · '+e.active+' · function '+e.function+' · Segments Left '+e.segmentsLeft+
      ' · stored list from index zero · '+e.segmentList.join(', ');
    case 'ipv4.router.fragments':case 'ipv6.source.fragments':return (e.type==='ipv4.router.fragments'?'IPv4 router':'IPv6 source')+
      ' · ID '+e.id+' · '+e.fragments.map(f=>count(f.total)+' bytes at offset '+f.offset8+' × 8 · more '+(f.mf?'yes':'no')).join('\n');
    case 'ipv6.router.drops':return 'IPv6 router drops and returns Packet Too Big · ICMPv6 type '+e.icmpv6Type+' · MTU '+count(e.mtu);
    case 'toward.v4':return 'IPv6 '+count(e.v6)+' bytes → IPv4 '+count(e.v4)+' bytes · Don’t Fragment set';
    case 'toward.v6':return 'IPv4 '+count(e.v4)+' bytes → IPv6 '+count(e.v6)+' bytes';
    case 'drop.v4':case 'translated.too-large':return (e.type==='drop.v4'?'IPv4 drop':'Translated warning')+
      ' · ICMP Fragmentation Needed · type '+e.icmpType+' code '+e.code+' · MTU '+count(e.mtu);
    case 'drop.v6':case 'translated.ptb':return (e.type==='drop.v6'?'IPv6 drop':'Translated warning')+
      ' · ICMPv6 Packet Too Big · type '+e.icmpv6Type+' code '+e.code+' · MTU '+count(e.mtu);
    case 'advertised.mss':return 'TCP MSS in bytes · SYN '+count(e.syn)+' · SYN-ACK '+count(e.synAck);
    case 'both.delivered':return count(e.dataBytesPerDirection)+' TCP data bytes delivered both ways.';
    case 'scenario.valid':return 'Sample available.';
    case 'scenario.refused':return 'This sample is unavailable. No attempt counted.';
  }
}

export function trace(doc:Document,events:readonly Nat64Event[]) {
  const lines=events.map(e=>('atMs' in e?count(e.atMs)+' ms · ':'')+observation(e));
  const log=table(doc,'W23 · isolated exercise · events in order',['Step','Observation'],
    lines.map((line,i)=>[String(i+1),line]));
  log.className='nq-universes-log';
  return [replay(doc,lines,'Read transcript'),log];
}

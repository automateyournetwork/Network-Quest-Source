// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { ipv6Contains, parseIpv6Address, parseIpv6Prefix, parseScopedIpv6Address } from './ipv6.ts';

// NW20 v1. Only this offline island, its assigned addresses and its listed
// routes. Link delivery and caches work. No automatic source selection.
export const cove = Object.freeze(['fe80::e1','2001:db8:20:1::e1','2001:db8:20:1::e2','2001:db8:20:3::e1',
  'fd4b:7e23:91ac:1::e1','fd4b:7e23:91ac:1::e2']);
export const reef = 'fe80::e2';
export const peers = Object.freeze({eth0:'R.west',eth1:'Ferry.jetty'});
const zones = {eth0:'1',eth1:'2'};
const siteSource = 'fd4b:7e23:91ac:1::/64';
export const trips = Object.freeze({
  routed:Object.freeze({destination:'2001:db8:20::7',node:'Watch',port:'quay',out:'2001:db8:20::/64',back:'2001:db8:20:1::/64'}),
  neighbor:Object.freeze({destination:'fe80::1',node:'R',port:'west',out:null,back:null}),
  site:Object.freeze({destination:'fd4b:7e23:91ac:2::7',node:'Inn',port:'pier',out:'fd4b:7e23:91ac:2::/64',back:siteSource}),
});
export const towers = Object.freeze({'Tower.a':14,'Tower.b':6});
export const anycast = '2001:db8:20:7::a';
export type Trip = keyof typeof trips;
export type Facts = Record<string,string|boolean|number>;
type Data = Record<string,unknown>;
type Proof = Trip|'role'|null;
type Packet = {node:string;interface:string;source:string;destination:string;hopLimit:number};
export type ScopeEvent =
  | {type:'source.checked';interface:string;source:string;assigned:boolean}
  | {type:'choice.blocked';interface:string;eligibleSources:readonly string[];reason:string}
  | ({type:'echo.sent'|'reply.sent';nextHop:string} & Packet)
  | ({type:'echo.forwarded'|'echo.received'|'reply.forwarded'} & Packet)
  | ({type:'reply.received';identifier:number;sequence:number} & Packet)
  | {type:'route.chosen';node:string;ingress:string;egress:string;prefix:string;nextHop:string}
  | {type:'scope.drop';node:string;sourceZone:string;attemptedZone:string;reason:string}
  | ({type:'error.sent';icmpType:number;code:number} & Packet)
  | {type:'error.received';node:string;interface:string;icmpType:number;code:number;quotedIdentifier:number;quotedSequence:number}
  | {type:'reply.unroutable';node:string;destination:string;reason:string}
  | {type:'interface.shown';interface:string;linkLocal:string[];documentation:string[];ula:string[];replaced:string[]}
  | {type:'role.shown';address:string;facts:Facts}
  | {type:'zone.resolved';address:string;interface:string|null;zoneIsAddressBits:false}
  | {type:'peer.shown';peer:string|null;candidates:string[]}
  | {type:'submission.rejected';reason:string}
  | {type:'submission.accepted'}
  | {type:'exercise.unavailable';reason:string;recoverable:true};
interface ScopeResult {
  outcome:'authoring-error'|'observed'|'accepted'|'rejected';
  events:ScopeEvent[];
  residual:{assessed:boolean;proof:Proof;saveWrites:0;retry:boolean;returnToRoom?:true;
    probeCount?:number;forwardedRequest?:boolean;arrived?:boolean;echoReply?:boolean;scopeError?:boolean;
    interfaceAddressesChanged?:false;keptLinkLocal?:string};
  alternatives:Data[];
  reason?:string;
}

const unsupported = 'unsupported-exercise';
function unavailable(reason = unsupported):ScopeResult {
  return {outcome:'authoring-error',reason,events:[{type:'exercise.unavailable',reason,recoverable:true}],
    residual:{assessed:false,proof:null,saveWrites:0,retry:false,returnToRoom:true},alternatives:[]};
}
function record(item:unknown):item is Data {
  return !!item && typeof item === 'object' && !Array.isArray(item) &&
    (Object.getPrototypeOf(item) === Object.prototype || Object.getPrototypeOf(item) === null);
}
function keys(item:Data,...fields:string[]) {
  return Reflect.ownKeys(item).length === fields.length && fields.every(key => Object.hasOwn(item,key));
}
function text(input:unknown):input is string {
  return typeof input === 'string' && input.trim().length > 0 && input.length <= 128;
}
function canonical(literal:string) {
  const parsed = parseIpv6Address(literal);
  return parsed.outcome === 'accepted' ? parsed.address : null;
}
function inPrefix(literal:string,network:string) {
  const address = parseIpv6Address(literal), prefix = parseIpv6Prefix(network,'network','author');
  return address.outcome === 'accepted' && prefix.outcome === 'accepted' && ipv6Contains(prefix,address.value);
}
function finish(events:ScopeEvent[],proof:Proof,reason?:string,alternatives:Data[]=[]):ScopeResult {
  events.push(reason ? {type:'submission.rejected',reason} : {type:'submission.accepted'});
  return {outcome:reason?'rejected':'accepted',events,alternatives,
    residual:{assessed:true,proof:reason ? null:proof,saveWrites:0,retry:!!reason}};
}

function journey(trip:Trip,source:string,port:string):ScopeResult {
  const {destination,node,port:remote,out,back} = trips[trip];
  const linkLocal = (ip:string) => inPrefix(ip,'fe80::/10');
  const permitted = (ip:string) => trip === 'neighbor' ? linkLocal(ip) : trip !== 'site' || inPrefix(ip,siteSource);
  const eligible = cove.filter(ip => permitted(ip) && (!back || !linkLocal(ip) && inPrefix(ip,back)));
  const assigned = port === 'eth0' ? cove.includes(source) : port === 'eth1' && source === reef;
  const events:ScopeEvent[] = [{type:'source.checked',source,interface:port,assigned}];
  function end(reason?:string) {
    const result = finish(events,trip,reason,[{interface:'eth0',eligibleSourceBits:eligible,comparison:'same-address'}]);
    const saw = (type:ScopeEvent['type']) => events.some(e => e.type === type);
    result.residual = {...result.residual,probeCount:Number(saw('echo.sent')),forwardedRequest:saw('echo.forwarded'),
      arrived:saw('echo.received'),echoReply:saw('reply.received'),scopeError:saw('scope.drop'),
      interfaceAddressesChanged:false,keptLinkLocal:cove.find(linkLocal)!};
    return result;
  }
  const blocked = !assigned ? 'unassigned-on-interface' : port !== 'eth0' ? 'wrong-link' :
    !permitted(source) ? 'journey-constraint' : null;
  if (blocked) {
    events.push({type:'choice.blocked',reason:blocked,eligibleSources:eligible,interface:'eth0'});
    return end(blocked);
  }
  const hopLimit = 64, identifier = 20, sequence = 1, nextHop = trips.neighbor.destination;
  const echo = {source,destination}, reply = {source:destination,destination:source};
  const local = {node:'Effie',interface:port}, target = {node,interface:remote};
  events.push({type:'echo.sent',...local,...echo,nextHop,hopLimit});
  if (out) {
    // The router selects the connected exit before checking source scope.
    if (!inPrefix(destination,out)) return unavailable();
    events.push({type:'route.chosen',node:'R',ingress:'west',egress:'east',prefix:out,nextHop:destination});
    if (linkLocal(source)) {
      const reason = 'source-zone-crossing';
      events.push({type:'scope.drop',node:'R',sourceZone:'cove',attemptedZone:'shore',reason},
        {type:'error.sent',node:'R',interface:'west',source:nextHop,destination:source,icmpType:1,code:2,hopLimit},
        {type:'error.received',...local,icmpType:1,code:2,quotedIdentifier:identifier,quotedSequence:sequence});
      return end(reason);
    }
    events.push({type:'echo.forwarded',node:'R',interface:'east',...echo,hopLimit:hopLimit-1});
  }
  events.push({type:'echo.received',...target,...echo,hopLimit:out ? hopLimit-1:hopLimit});
  // Watch and Inn each have only one return route. Neither has a default.
  if (back && !inPrefix(source,back)) {
    events.push({type:'reply.unroutable',node,destination:source,reason:'no-return-route'});
    return end('no-return-route');
  }
  events.push({type:'reply.sent',...target,...reply,nextHop:back ? 'fe80::2':source,hopLimit});
  if (back) events.push({type:'route.chosen',node:'R',ingress:'east',egress:'west',prefix:back,nextHop:source},
    {type:'reply.forwarded',node:'R',interface:'west',...reply,hopLimit:hopLimit-1});
  events.push({type:'reply.received',...local,...reply,hopLimit:back ? hopLimit-1:hopLimit,identifier,sequence});
  return end();
}

function role(address:string,exhibit:unknown):Facts|null {
  if (exhibit === 'topology.anycastExhibit') {
    if (address !== anycast) return null;
    const recipient = Object.entries(towers).sort((a,b)=>a[1]-b[1])[0]![0];
    return {kind:'anycast',basis:'configured-assignment',delivery:'one-by-routing',recipient};
  }
  if (exhibit !== 'address-roles' || address === anycast) return null;
  if (address === '::') return {kind:'unspecified',use:'initialization-source-only',assignable:false,destinationAllowed:false};
  if (address === '::1') return {kind:'loopback',use:'same-node',wireAllowed:false};
  if (address === 'ff02::1' || address === 'ff02::2') return {kind:'multicast',block:'ff00::/8',
    recipients:address === 'ff02::1' ? 'all-nodes-on-link':'all-routers-on-link',broadcastExists:false,sourceAllowed:false};
  if (inPrefix(address,'fe80::/64')) return {kind:'link-local',block:'fe80::/10',assignedFormat:'fe80::/64',forwardBeyondLink:false};
  if (inPrefix(address,'2001:db8::/32')) return {kind:'documentation-gua-example',block:'2000::/3',
    reservation:'2001:db8::/32',publicReachabilityProved:false};
  if (inPrefix(address,'fc00::/8')) return {kind:'unique-local',block:'fc00::/7',localAssignment:false,lBit:0,assignment:'undefined'};
  if (inPrefix(address,'fd4b:7e23:91ac::/48')) return {kind:'unique-local',block:'fc00::/7',localAssignment:'fd00::/8',
    scope:'global',siteRoute:true,publicRoute:false};
  return null;
}
function mismatch(facts:Facts,given:Data) {
  if (Object.keys(facts).every(k=>facts[k] === given[k])) return;
  switch (facts['kind']) {
    case 'anycast': return given['basis'] !== facts['basis'] ? 'assignment-required':'one-member-by-routing';
    case 'documentation-gua-example': return 'documentation-only';
    case 'link-local': return 'link-local-destination';
    case 'unique-local': return facts['lBit'] === 0 ? 'l-bit-clear' :
      given['publicRoute'] ? 'no-public-ula-route':'scope-and-routing-differ';
    case 'multicast': return given['sourceAllowed'] ? 'multicast-source' :
      given['broadcastExists'] || given['kind'] === 'broadcast' ? 'ipv6-has-no-broadcast':'different-group';
    case 'loopback': return 'loopback-stays-on-host';
    case 'unspecified': return 'unspecified-destination';
    default: return 'role-mismatch';
  }
}

export function runScopeTrial(initial:unknown,action:unknown,profile='island'):ScopeResult {
  if (!record(initial) || !record(action)) return unavailable();
  const {prompt,trip,sitePolicy,exhibit,fields,target,available} = initial;
  const {type,source,interface:port,literal,addresses,facts:given} = action;
  if (profile === 'no-site-policy' && trip === 'site') return unavailable('missing-site-policy');
  if (profile !== 'island') return unavailable();
  switch (prompt) {
    case 'choose-and-test':
      if (trip === 'site' && !sitePolicy) return unavailable('missing-site-policy');
      if (!keys(initial,'prompt','trip','sitePolicy','probeCount') || initial['probeCount'] !== 0 ||
        sitePolicy !== 'tables.sitePolicy' || !text(trip) || !Object.hasOwn(trips,trip) ||
        !keys(action,'type','interface','source') || type !== 'choose' || !text(port) || !text(source)) return unavailable();
      return journey(trip as Trip,canonical(source) ?? source,port);
    case 'identify-anycast-from-bits': return unavailable('anycast-needs-assignments');
    case 'identify-role-and-limits': {
      const address = text(initial['address']) && canonical(initial['address']);
      if (!address) return unavailable();
      const facts = role(address,exhibit);
      if (!facts) return unavailable();
      const needsPolicy = facts['kind'] === 'unique-local';
      if (needsPolicy && sitePolicy !== 'tables.sitePolicy') return unavailable('missing-site-policy');
      const names = Object.keys(facts);
      if (!keys(initial,'prompt','address','exhibit','fields',...needsPolicy ? ['sitePolicy']:[]) ||
        !Array.isArray(fields) || fields.length !== names.length || !names.every(f=>fields.includes(f)) ||
        type !== 'identify' || !keys(action,'type','facts') || !record(given) || !keys(given,...names)) return unavailable();
      return finish([{type:'role.shown',address,facts}],'role',mismatch(facts,given));
    }
    case 'list-assigned-unicast': {
      if (!keys(initial,'prompt','interface') || initial['interface'] !== 'eth0') return unavailable();
      const events:ScopeEvent[] = [{type:'interface.shown',interface:'eth0',linkLocal:cove.filter(ip=>inPrefix(ip,'fe80::/10')),
        documentation:cove.filter(ip=>inPrefix(ip,'2001:db8::/32')),ula:cove.filter(ip=>inPrefix(ip,'fc00::/7')),replaced:[]}];
      if (type === 'inspect' && keys(action,'type')) return {outcome:'observed',events,alternatives:[],
        residual:{assessed:false,proof:null,saveWrites:0,retry:false}};
      if (type !== 'identify' || !keys(action,'type','addresses') || !Array.isArray(addresses) ||
        addresses.length > 16 || !addresses.every(text)) return unavailable();
      const actual = addresses.map(canonical);
      return finish(events,null,actual.includes(reef) ? 'different-link' :
        actual.length !== cove.length || !cove.every(ip=>actual.includes(ip)) ? 'incomplete-set':undefined,
      [{sameAddressSet:cove,order:'any'}]);
    }
    case 'select-unique-peer': {
      const goal = target === peers.eth0 ? 'eth0' : target === peers.eth1 ? 'eth1' : null;
      if (!goal) return unavailable('ambiguous-authored-zone');
      if (!keys(initial,'prompt','target','available') || !record(available) || !keys(available,'eth0','eth1') ||
        available['eth0'] !== peers.eth0 || available['eth1'] !== peers.eth1 || type !== 'select-peer' ||
        !keys(action,'type','literal') || !text(literal)) return unavailable();
      const input = parseScopedIpv6Address(literal);
      const address = input.outcome === 'accepted' ? input.address : literal;
      const zone = input.outcome === 'accepted' ? input.zone : null;
      const match = zone === 'eth0' || zone === zones.eth0 ? 'eth0' : zone === 'eth1' || zone === zones.eth1 ? 'eth1' : null;
      const valid = address === trips.neighbor.destination;
      const peer = valid && match ? peers[match] : null;
      return finish([{type:'zone.resolved',address,interface:match,zoneIsAddressBits:false},
        {type:'peer.shown',peer,candidates:peer ? [peer] : valid && !zone ? Object.values(peers):[]}],
      null,!valid || zone && !match ? 'unknown-peer' : !match ? 'no-default-zone' : peer !== target ? 'wrong-peer':undefined,
      [{addressByValue:trips.neighbor.destination,zoneOneOf:[goal,zones[goal]]}]);
    }
    default:return unavailable();
  }
}

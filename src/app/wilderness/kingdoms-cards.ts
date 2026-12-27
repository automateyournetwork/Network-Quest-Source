// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { anycast, runScopeTrial, type Facts, type ScopeEvent } from '../../domain/network/ipv6-scope.ts';

// These are the rival claims on the ferry's labels. Only the model evaluates them.
function card(address:string,common:Facts,...choices:[string,string,Facts][]) {
  const options = choices.map(([value,label,facts]) => Object.freeze({value,label,facts:Object.freeze({...common,...facts})}));
  const initial = {
    prompt:'identify-role-and-limits',address,fields:Object.keys(options[0]!.facts),
    exhibit:address === anycast ? 'topology.anycastExhibit':'address-roles',
    ...(common['kind'] === 'unique-local' ? {sitePolicy:'tables.sitePolicy'}:{}),
  };
  return Object.freeze({address,options:Object.freeze(options),read(value:string) {
    const pick = options.find(o => o.value === value);
    return pick && runScopeTrial(initial,{type:'identify',facts:pick.facts});
  }});
}
const group = (address:string) => card(address,{block:'ff00::/8'},
  ['nodes','All nodes here',{kind:'multicast',recipients:'all-nodes-on-link',broadcastExists:false,sourceAllowed:false}],
  ['routers','All routers here',{kind:'multicast',recipients:'all-routers-on-link',broadcastExists:false,sourceAllowed:false}],
  ['broadcast','IPv6 broadcast',{kind:'broadcast',recipients:'all-nodes-on-link',broadcastExists:true,sourceAllowed:false}],
  ['sender','All nodes as sender',{kind:'multicast',recipients:'all-nodes-on-link',broadcastExists:false,sourceAllowed:true}]);

export const cards = Object.freeze([
  card('2001:db8:20::7',{kind:'documentation-gua-example',block:'2000::/3',reservation:'2001:db8::/32'},
    ['public','Proves public access',{publicReachabilityProved:true}],
    ['documentation','Documentation GUA only',{publicReachabilityProved:false}]),
  card('fe80::7',{kind:'link-local',block:'fe80::/10',assignedFormat:'fe80::/64'},
    ['local','Stays on one link',{forwardBeyondLink:false}],
    ['across','Can route off-link',{forwardBeyondLink:true}]),
  card('fd4b:7e23:91ac:1::e1',{kind:'unique-local',block:'fc00::/7',localAssignment:'fd00::/8'},
    ['confined','Link scope only',{scope:'link',siteRoute:false,publicRoute:false}],
    ['internet','Public route here',{scope:'global',siteRoute:true,publicRoute:true}],
    ['private','Global scope, private route here',{scope:'global',siteRoute:true,publicRoute:false}]),
  card('fc00::7',{kind:'unique-local',block:'fc00::/7',lBit:0,assignment:'undefined'},
    ['assigned','Locally assigned ULA',{localAssignment:true}],
    ['undefined','L bit clear, use undefined',{localAssignment:false}]),
  group('ff02::1'),group('ff02::2'),
  card('::1',{kind:'loopback',use:'same-node'},
    ['wire','Send on the wire',{wireAllowed:true}],['loopback','Stay on this host',{wireAllowed:false}]),
  card('::',{kind:'unspecified',assignable:false,use:'initialization-source-only'},
    ['unspecified','Special initial source only',{destinationAllowed:false}],['destination','Accept as destination',{destinationAllowed:true}]),
  card(anycast,{kind:'anycast'},
    ['prefix','Anycast by prefix',{basis:'prefix',delivery:'one-by-routing',recipient:'Tower.b'}],
    ['both','Deliver to both towers',{basis:'configured-assignment',delivery:'all',recipient:'both'}],
    ['tower-b','Assigned pair, route to B',{basis:'configured-assignment',delivery:'one-by-routing',recipient:'Tower.b'}],
    ['tower-a','Assigned pair, route to A',{basis:'configured-assignment',delivery:'one-by-routing',recipient:'Tower.a'}]),
]);
export const sheet = (index:number) => cards.slice((index-4)*3,(index-3)*3);
export function checkClaims(index:number,picks:readonly string[]) {
  const group = sheet(index), events:ScopeEvent[] = [];
  if (picks.length !== 3 || group.length !== 3) return null;
  let ok = true;
  for (const [i,item] of group.entries()) {
    const trial = item.read(picks[i]!);
    if (!trial || !trial.residual.assessed) return null;
    events.push(...trial.events);
    if (trial.residual.proof !== 'role') ok = false;
  }
  return {ok,events};
}

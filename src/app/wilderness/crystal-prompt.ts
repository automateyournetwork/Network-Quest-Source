// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { dual6Profile, ospf6Profiles, static6Start, type Dual6Action, type Ipv6RoutingAction,
  type Mtu6Action } from '../../domain/network/ipv6-routing.ts';
import { appendAddressText } from '../../ui/wilderness/address-groups.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { question } from './gatehouse-reader.ts';
import { inscription } from './gates-reader.ts';
import { paragraph, table } from './hall-reader.ts';
import { fold } from './crystal-records.ts';

export type Exercise = 'static'|'adj'|'spf'|'dual'|'mtu'|'retest';
export const titles = {
  static:'Twin cleats',adj:'Neighbour skywalk',spf:'Star-path lattice',dual:'Highland springboard',
  mtu:'Packet Too Big prism',retest:'Source retest',
};
type Backup = Extract<Dual6Action,{backup:string}>;
type Send = Extract<Mtu6Action,{type:'send'}>;
const paths = {before:['ACBD'],north:['ABD'],both:['ABD','ACED'],south:['ACED'],long:['ACD']};
const outcomes = {
  'drop-and-ptb':'Drop and return Packet Too Big', 'router-fragments':'R fragments the packet',
  forward:'R forwards the whole packet', 'time-exceeded':'Drop and return Time Exceeded',
};
const splits = {
  fit:['fit','tail'],balanced:['half1','half2'],backwards:['tail','fit'],
} as const;

export function exercise(doc:Document,part:Exercise,act:(action:Ipv6RoutingAction)=>void,
  comparison=false):{body:HTMLElement[]; prediction:Prediction} {
  const p = (words:string)=>paragraph(doc,words);
  const type = comparison?'compare':'repair';
  switch (part) {
    case 'static': {
      const {probes} = static6Start();
      const {links} = ospf6Profiles.static.topology;
      const port = (id:string,label:string) => question(id,label,['none','Leave the exit blank'],'Gi0/1','Gi0/2');
      const route = (prefix:string,exit:string) => ({prefix,via:'fe80::2',interface:exit==='none'?null:exit});
      return {body:[
        p('The Lost cut two exit labels off the globe. Both neighbors answer to the same link-local address. Use each braid to tell A where to send the letter.'),
        table(doc,'A · separate links, no default zone',['Port','Neighbor','Probe must reach'],
          Object.entries(links).map(([name,peer],i)=>[name,peer,probes[i]!])),
        inscription(doc,'Next hop','fe80::2'),
        p('The longer prefix wins. Use the default for everything outside Ferry’s /64.'),
      ],prediction:{prompt:'Which exit will each route use?',fields:[
        port('defaultPort','Default · ::/0'),port('specificPort','Ferry · 2001:db8:22:f::/64')],
        sendLabel:'Test both routes',onSend:a=>act({type:'configure-static',routes:[
          route('::/0',a['defaultPort']!),route('2001:db8:22:f::/64',a['specificPort']!)]})}};
    }
    case 'adj': {
      const {topology:{linkLocals,globals},tables:{identity}} = ospf6Profiles.adj;
      return {body:[
        p('Osprey waits on a broken skywalk. Both Accords require the two ends to share a map. Form one OSPFv3 adjacency in area 0 over Gi0/3.'),
        p('A has no IPv4 address. Set its nonzero 32-bit ID as four decimal numbers from 0 to 255, such as 192.0.2.21. Mirror uses '+identity.Mirror+'. Pick a different ID.'),
        table(doc,'IOS XE 3SG model · point to point · instance 0 · Down',['Router','Link-local','Global example'],
          ['A','Mirror'].map((name,i)=>[name,linkLocals[i]!,globals[i]!])),
        p('Ordinary Hellos use the sending interface’s link-local address. The ID names the router.'),
      ],prediction:{prompt:'Which identity and packet source will bring the pair to Full?',fields:[
        {id:'routerID',label:'Router ID for A'},question('source','Hello source on A',globals[0],linkLocals[1],linkLocals[0])],
        sendLabel:'Form the adjacency',onSend:a=>act({type:'form',routerID:a['routerID']!,source:a['source']!})}};
    }
    case 'spf': {
      const {links,failure} = ospf6Profiles.spf.topology;
      return {body:[
        p('The W09 web folds around the globe. Cut '+failure+' both ways. Run shortest path first (SPF) from A to D using OSPFv3. Keep every surviving path tied for lowest cost.'),
        p('D advertises '+ospf6Profiles.spf.tables.loopback128['D']+' at zero extra cost. Two next hops fit.'),
        table(doc,'All links before the cut · costs are symmetric',['Link','Cost'],Object.entries(links).map(([edge,n])=>[edge,String(n)])),
      ],prediction:{prompt:'Which paths should A install for D after the cut?',fields:[
        question('paths','Predict the full set',['before','ACBD'],['north','ABD only'],['both','ABD and ACED'],
          ['south','ACED only'],['long','ACD'])],
        sendLabel:'Rebuild with SPF',onSend:a=>act({type,predictD:paths[a['paths'] as keyof typeof paths]})}};
    }
    case 'dual': {
      const {N,destination} = dual6Profile.tables;
      return {body:[
        p('Engineer depth beyond CCNA · EIGRP for IPv6. Eddie’s W11 springboard loses X. Which neighbor can P use immediately for '+destination+'?'),
        p('A feasible successor must report a distance strictly below P’s historical feasible distance of '+N.priorFD+'. The total includes P’s link to that neighbor.'),
        table(doc,'P · AS 64500 · illustrative distances',['Peer','Report','Link · total'],Object.entries(N.rows).map(([name,row])=>{
          const rd = comparison && name==='Z'?30:row.rd;
          return [name,String(rd),row.link+' · '+(row.link+rd)];
        })),
      ],prediction:{prompt:'Predict the safe detour and why it qualifies.',fields:[
        question('backup','Next hop','X','Z','Y'),question('reason','Why?', ['near-total','Close to the old total'],
          ['reported-below-fd','Report below the old feasible distance'],['equal-is-safe','An equal report qualifies'],
          ['must-query-first','Ask everyone first'])],sendLabel:'Rebuild with DUAL',
        onSend:a=>act({type,backup:a['backup'] as Backup['backup'],reason:a['reason'] as Backup['reason']})}};
    }
    case 'mtu':return {body:[
      p('A final parcel sticks in the prism. This separate trial sends 1,233 bytes of writing from S to D in one UDP datagram. Its headers add 48 bytes.'),
      p('S → R west · maximum 1,500 bytes. R east → D · maximum 1,280. Each router subtracts one from Hop Limit. Only the source can fragment IPv6.'),
    ],prediction:{prompt:'Hop Limit starts at 2. What happens at R?',fields:[question('predict','Predict the first send',
      ...Object.entries(outcomes).map(([id,label]):[string,string]=>[id,label]))],sendLabel:'Send 1,281 bytes',
      onSend:a=>act({type:'send',predict:a['predict'] as Send['predict']})}};
    case 'retest':return {body:[
      p('The error made it back to S. D has no letter yet. The source can send two smaller UDP datagrams. Each has 48 bytes of headers, leaving at most 1,232 bytes for writing.'),
    ],prediction:{prompt:'How should S preserve all 1,233 bytes in order?',fields:[
      question('split','Choose two payloads',['backwards','Last byte, then the first 1,232'],['fit','First 1,232 bytes, then the last byte'],
        ['balanced','First 616 bytes, then the other 617'])],sendLabel:'Retest from S',
      onSend:a=>act({type:'send',predict:'drop-and-ptb',sourceAction:a['split']==='balanced'?'application-split':'smaller-datagrams',
        retest:splits[a['split'] as keyof typeof splits]})}};
  }
}

export function proposal(action:CrystalReadingAction):string {
  switch (action.type) {
    case 'configure-static':return action.routes.map(r=>r.prefix+' → '+(r.interface??'no exit')).join(' · ');
    case 'form':return 'ID '+(action.routerID??'missing')+' · Hello from '+(action.source??'missing');
    case 'repair':case 'compare':
      if ('selectAccord' in action) return action.selectAccord;
      if ('predictD' in action) return action.predictD.join(' and ');
      return action.backup+' · '+{
        'reported-below-fd':'lower reported distance','equal-is-safe':'equality qualifies',
        'near-total':'close total','must-query-first':'query first',
      }[action.reason];
    case 'send':return 'retest' in action?action.retest.map(key=>({
      fit:'first 1,232 bytes',tail:'last byte',half1:'first 616 bytes',half2:'remaining 617 bytes',
    })[key]).join(' → '):outcomes[action.predict];
    default:return 'Inspection';
  }
}
type CrystalReadingAction = Readonly<Ipv6RoutingAction>;

// Offer expansions for all selectable IPv6 literals including those in a
// collapsed log or form. Keep each address paired with its original text.
export function expandAddresses(doc:Document,page:HTMLElement) {
  const seen = new Set<string>();
  for (const legend of page.querySelectorAll('legend')) {
    const line = legend.textContent ?? '';
    legend.replaceChildren();
    appendAddressText(legend,line);
  }
  for (const span of page.querySelectorAll('[role=img][aria-label^="IPv6 hextets"]')) {
    if (span.textContent?.includes('::')) seen.add(span.textContent);
  }
  if (seen.size) page.append(fold(doc,'Read IPv6 addresses',...[...seen].map(literal=>inscription(doc,literal,literal))));
}

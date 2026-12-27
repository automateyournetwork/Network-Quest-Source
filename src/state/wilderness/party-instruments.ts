// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { inspectNeighborCache, resolveAdjacency, type AdjacencyInput } from '../../domain/network/adjacency.ts';
import { bazaarStart, phoenixStart, runBgpTrial } from '../../domain/network/bgp.ts';
import { deriveFib, selectFib } from '../../domain/network/fib.ts';
import { lanternFrame } from '../../domain/network/ndp.ts';
import { proxyLab } from '../../domain/network/proxy-arp.ts';
import { IOS_XE_DISTANCE, settleRib } from '../../domain/network/rib.ts';
import { replayRoad, roadStation } from '../../domain/network/static.ts';
import { inspectTrace, runTraceTrial, wireStart } from '../../domain/network/trace.ts';
import type { WorldVersion } from '../../domain/types.ts';
import { measureStation } from './crossover-instruments.ts';

export type Instrument = 'routes'|'return'|'cache'|'gratuitous'|'proxy'|'compare'|'lanterns'|'span'|'meter'
  | 'ttl'|'limit'|'echo'|'size'|'discard'|'summary'|'session'|'origin';

function reading(place:string, rows:readonly string[], lesson:string) {
  return { place, rows, lesson };
}

// A small illustration keeps Gary's unopened letter and the Hall's
// graded predictions private. Apply the same NW05 and NW01 models.
const example:AdjacencyInput = {
  vrf:'trail',family:'ipv4',ospfMaximumPaths:1,maxNextHopLookups:1,
  interfaces:{gate:{vrf:'trail',prefix:'192.0.2.0/30',address:'192.0.2.1',peer:'192.0.2.2',link:'up',
    mac:'02:00:00:00:00:01',peerMac:'02:00:00:00:00:02'}},
  candidates:{
    local:{prefix:'192.0.2.0/30',source:'connected',interface:'gate',nextHop:null,metric:null,unit:null},
    north:{prefix:'10.30.0.0/24',source:'static',nextHop:'192.0.2.2',metric:null,unit:null},
    south:{prefix:'10.30.0.0/24',source:'ospf',nextHop:'192.0.2.2',metric:5,unit:'cost'},
  },
};
function trail(id:'routes'|'cache') {
  const rib = settleRib(example);
  if (rib.outcome!=='accepted') return null;
  const choice = selectFib(deriveFib(rib),{source:'192.0.2.1',destination:'10.30.0.5'});
  if (choice.outcome!=='selected') return null;
  if (id==='routes') return reading('Trail gate · IPv4 · trail VRF',[
    ...rib.installed.map(row => 'Installed · '+row.source+' · '+row.prefix+' · distance '+row.ad+' · '+(row.nextHop ?? 'on link')),
    ...rib.excluded.map(row => {
      const candidate = example.candidates[row.route]!;
      return 'Left out · '+candidate.source.toUpperCase()+' · '+candidate.prefix+' · distance '+
        IOS_XE_DISTANCE[candidate.source]+' · cost '+candidate.metric;
    }),
    'Lookup · '+choice.destination+' → '+choice.prefix+' → '+choice.immediate,
  ],'For this prefix the static route has a lower administrative distance. OSPF cost compares OSPF paths here.');
  const learned = resolveAdjacency(example,choice,[],0,60000);
  if (learned.outcome!=='learned') return null;
  const rows = ['Destination '+choice.destination+' · ARP asks for '+learned.request.targetIp+' on '+learned.request.interface];
  for (const ms of [0,59999,60000]) {
    const view = inspectNeighborCache(learned.cache,ms);
    if (view.outcome!=='accepted') return null;
    rows.push(ms+' ms · '+(view.expired.length ? 'expired' : learned.binding.ip+' → '+learned.binding.mac));
  }
  return reading('Trail gate · IPv4 · trail VRF',rows,
    'The router needs a local next hop. Opening this cache never renews its fictional 60 second timer.');
}

function trace(family:'ipv4'|'ipv6',style:'echo'|'udp'='echo',summary:'restored'|'withdrawn'='restored') {
  const trial = inspectTrace({family,style,incident:{accord:'Link-State',policy:'reject',summary}});
  return trial.outcome==='observed' ? trial : null;
}

// These ungraded loan readings never touch the actual attempt, retest
// counters, hint history, earlier worlds or ticket completion paths.
const version = (revision:number):WorldVersion => ({
  configurationRevision:revision as WorldVersion['configurationRevision'],
  attemptId:'00000000-0000-4000-8000-000000000001' as WorldVersion['attemptId'],
});

export function partyReading(id:Instrument, assignment?:'Link-State'|'DUAL') {
  switch (id) {
    case 'routes': case 'cache': return trail(id);
    case 'return': {
      const gap = trace('ipv4','echo','withdrawn'), fixed = trace('ipv4');
      if (!gap?.forward || !fixed?.reply || gap.incident.ipv4.stop!=='no-route-L') return null;
      return reading('Harbor · IPv4 · Link-State exercise',[
        'H saw the letter · '+gap.forward.join(' → '),
        'M timed out. The separate routing model shows no route back at L with the summary withdrawn.',
        'Summary restored · witnesses saw the reply travel '+fixed.reply.join(' → '),
      ],'A timeout alone cannot locate a fault. Check the return lookup as well as the outward route.');
    }
    case 'proxy': {
      const {host,remote,gateway,ingressMac} = proxyLab;
      return reading('Outer Postern · Proxy ARP lab',[
        host+'/16 asks for '+remote+' · Gary answers on its behalf with '+ingressMac,
        host+'/24 asks for the gateway '+gateway+' · Gary answers with '+ingressMac,
      ],'The same local MAC can hide a mask error. The broadcast stayed on this link.');
    }
    case 'gratuitous': {
      const move = measureStation({instrument:'switch',fdbLifetimeMs:300000,replyFcsValid:true},false,version(0))
        ?.events.find(e=>e.type==='source.moved');
      if (!move) return null;
      return reading('Gatehouse · switch loan',[
        move.ms+' ms · Gratuitous ARP · VLAN '+move['vlan']+' · '+move['mac'],
        'Switch learns the source on a new port · '+move['previous']+' → '+move['port'],
      ],'The virtual MAC is unchanged. A host that already mapped the virtual IP to it can keep that mapping.');
    }
    case 'compare': {
      const ask = lanternFrame('arp.ask'), answer = lanternFrame('arp.answer'), ns = lanternFrame('ns.lookup'), na = lanternFrame('na.answer');
      if (!('arp' in ask && 'arp' in answer && 'ipv6' in ns && 'ipv6' in na && 'target' in ns.icmpv6)) return null;
      return reading('Lantern dock · same local link',[
        'IPv4 · ARP broadcast to '+ask.ethernet.dst+' for '+ask.arp.tpa+' · reply from '+answer.ethernet.src,
        'IPv6 · NS to '+ns.ipv6.dst+' via '+ns.ethernet.dst+' for '+ns.icmpv6.target+' · NA from '+na.ethernet.src,
      ],'Two local lookups. A shared multicast group does not identify the owner of an IPv6 address.');
    }
    case 'lanterns': {
      const rows = [];
      for (const [key,label] of [['ns.lookup','Neighbor Solicitation'],['na.answer','Neighbor Advertisement'],
        ['rs','Router Solicitation'],['ra.reply','Router Advertisement']] as const) {
        const frame = lanternFrame(key);
        if (!('ipv6' in frame)) return null;
        rows.push(label+' · ICMPv6 '+frame.icmpv6.type+' · '+frame.ipv6.src+' → '+frame.ipv6.dst);
      }
      return reading('Lantern dock · IPv6',rows,'NS and NA concern a neighbour. RS asks for a router advertisement. Check the RA lifetime before choosing a default router.');
    }
    case 'span': case 'meter': {
      const span = measureStation({instrument:'span',order:[]},false,version(0))?.events[0];
      const meter = measureStation({instrument:'meter',order:['fiber']},false,version(1))?.events[0];
      if (!span || !meter) return null;
      return id==='span' ? reading('Broken Bridge · span instrument',[
        span.ms+' ms · '+(span['carrier'] ? 'carrier present' : 'no carrier'),
      ],'When a neighbour drops, check carrier and optical power before changing routing.')
        : reading('Broken Bridge · optical meter',[
          meter.ms+' ms · After fibre repair · '+meter['dbm']+' dBm · '+meter['marginDb']+' dB reserve',
        ],'The meter confirms the optical budget for this span. Check the trunk and gateway separately.');
    }
    case 'ttl': case 'limit': {
      const capture = trace(id==='ttl'?'ipv4':'ipv6');
      if (!capture) return null;
      return reading('Harbor · '+(id==='ttl'?'IPv4':'IPv6')+' · Echo probes',capture.candles.map(c =>
        'Probe '+c.limit+' · '+c.ms+' ms · '+c.observer+' · '+c.field+' '+c.before+' → '+c.after+
        (c.after===0?' · expires':' · forwarded')),'Start a fresh count for each probe. H receives probe 3 with one candle left.');
    }
    case 'echo': {
      const rows = [];
      for (const style of ['echo','udp'] as const) {
        const capture = trace('ipv4',style);
        if (!capture) return null;
        for (const r of capture.sourceTrace) {
          if ('waitMs' in r) return null;
          const name = r.limit<3 ? 'Time Exceeded' : style==='echo'?'Echo Reply':'Port Unreachable';
          rows.push((style==='echo'?'Echo':'UDP')+' '+r.limit+' · '+r.response+' · '+name+' '+r.typeCode.join('/')+' · '+r.rttMs+' ms');
        }
      }
      return reading('Harbor · replies at M · IPv4',rows,'A ping reply confirms Echo reachability. A closed UDP probe port can answer too. Neither proves application health.');
    }
    case 'size': {
      const rows = [];
      for (const family of ['ipv4','ipv6'] as const) {
        const {residual} = runTraceTrial(wireStart(family,'oversize'),{type:'inspect-wire'});
        if (!('sourceIcmp' in residual) || !residual.sourceIcmp) return null;
        rows.push((family==='ipv4'?'IPv4 · DF set · Fragmentation Needed ':'IPv6 · Packet Too Big ')+residual.sourceIcmp.join('/'));
      }
      return reading('Harbor · oversized datagrams',rows,'Both stop at the router. IPv6 routers never fragment a forwarded packet.');
    }
    case 'discard': {
      const road = replayRoad([{type:'send',at:50,packet:'covered'},{type:'send',at:80,packet:'hole'}],roadStation());
      const kept = road.events.find(e=>e.type==='outbound'), gap = road.events.find(e=>e.type==='discard');
      if (!kept || !gap) return null;
      return reading('Grove · Gary’s lookup',[
        kept.at+' ms · 10.20.0.254 → /24 → '+kept['via'],
        gap.at+' ms · 10.20.1.1 → /16 → '+gap['interface'],
      ],'The child route wins for its own destinations. The discard catches unused addresses inside the summary.');
    }
    case 'summary':
      return assignment ? reading(assignment+' · assignment',[
        assignment==='DUAL'?'Hub · the stub spokes stay outside the query':'ABR · Area 1 advertises into Area 0',
        '10.20.0.0/16 · uncovered destinations → Null0',
      ],'At the summarizing router a discard route beats a default. It prevents a gap from feeding traffic back upstream.') : null;
    case 'session': {
      const record = runBgpTrial('gates',bazaarStart(),{type:'inspect'});
      const sent = record.events.find(e=>e.type==='NOTIFICATION.sent');
      const closed = record.events.find(e=>e.type==='summary.shown');
      if (!sent || !closed || !Array.isArray(closed['state'])) return null;
      return reading('Bazaar · BGP speakers A and B',[
        sent.atS+' s · '+sent['by']+' · NOTIFICATION '+sent['code']+'/'+sent['subcode']+' · '+sent['detail'],
        closed.atS+' s · A and B · '+closed['state'].join(' and '),
      ],'Compare the OPEN message with the configured peer AS before trying again.');
    }
    case 'origin': {
      const start = phoenixStart(), trial = runBgpTrial('phoenix',start,{type:'inspect'}), auth = start.records[0]!;
      if (trial.outcome!=='observed') return null;
      return reading('Parliament · '+auth.prefix+' · max '+auth.maxLength+' · AS '+auth.asn,start.routes.map(route=>{
        const row = trial.events.find(e=>e['route']===route.id)!;
        return route.prefix+' · AS '+route.originAs+' · '+row['state']+' · '+String(row['reason']).replaceAll('-',' ');
      }),'This origin check covers the prefix, length and origin AS. It cannot certify the entire path or force a route selection.');
    }
  }
}

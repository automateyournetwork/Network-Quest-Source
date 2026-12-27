// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { dual6Start, isis6Start, mpBgp6Start, mtu6Start, ripng6Start, runIpv6RoutingTrial, spf6Start,
  static6Start, type Ipv6RoutingAction, type Ipv6RoutingResult } from '../../domain/network/ipv6-routing.ts';
import { hallButton, paragraph } from './hall-reader.ts';
import type { GateContext } from './gatehouse-reader.ts';
import { exercise, proposal } from './crystal-prompt.ts';
import { addressPracticeButton } from './address-practice.ts';
import { rightCleat } from './crystal-practice.ts';
import { present } from './crystal-reader.ts';
import { commandCard, observation, trace } from './crystal-records.ts';

type Place = 'cleats'|'cube'|'lattice'|'reeds'|'shard'|'lens'|'prism';
type Sample = 'static'|'spf'|'dual';
const samples = {
  fit:'Exact fit',expired:'Hop Limit 1',source:'Source fragments',chain:'Extension chain',low:'Small feedback',
};

export function crystalStation(ctx:GateContext,opener:HTMLElement,place:Place,title:string,look:boolean) {
  const {doc} = ctx;
  const p = (text:string)=>paragraph(doc,text);
  const button = (text:string,action:()=>void)=>hallButton(doc,text,action);
  function show(body:HTMLElement[]) {
    present(ctx,opener,title,'Optional · no O22 credit',body);
  }
  function display(trial:Ipv6RoutingResult,observer:string) {
    if (trial.outcome==='authoring-error') return [p('This sample needs repair. Close and reopen the station. No attempt counted.')];
    return trace(doc,trial.events,observer);
  }
  function practise(part:Sample) {
    const {body,prediction} = exercise(doc,part,action=>result(part,action),true);
    present(ctx,opener,title,'Practice · separate replica · no O22 credit',body,prediction);
  }
  // Pre-synchronized teaching replicas. Neither uses a player signature,
  // establishes a player's adjacency nor has access to fieldwork submission.
  function result(part:Sample,action:Ipv6RoutingAction) {
    const reading = part==='static'?runIpv6RoutingTrial('static',static6Start(),action):
      part==='dual'?runIpv6RoutingTrial('dual',dual6Start('Link-State','Z.rd=30'),action):
      runIpv6RoutingTrial('spf',spf6Start('DUAL'),action);
    const {events,outcome} = reading;
    const result = outcome==='accepted'?'Prediction confirmed. ':outcome==='rejected'?'Check the reading. ':'';
    show([p(result+observation(events.at(-1)!)),p('Your prediction · '+proposal(action)),
      button('Practise again',()=>practise(part)),
      ...(part==='static' && outcome==='accepted'?[commandCard(doc,{events,attempt:1,action},null)]:[]),
      ...display(reading,part==='dual'?'P':'A')]);
  }
  function sample(key:keyof typeof samples) {
    const action = key==='fit'?{type:'send',predict:'forward'} as const:
      key==='expired'?{type:'send',predict:'time-exceeded'} as const:{type:'inspect'} as const;
    const reading = runIpv6RoutingTrial('mtu',mtu6Start(key),action);
    const note = {
      fit:'A packet of exactly 1,280 bytes fits. Watch Hop Limit fall before R checks the size.',
      expired:'Hop Limit reaches zero first. Time Exceeded returns before any MTU check.',
      source:'S alone adds Fragment headers. Each offset counts eight-byte units. D reassembles one UDP datagram.',
      chain:'Follow the Next Header chain from IPv6 through Hop-by-Hop and Destination Options to UDP.',
      low:'A report of 1,279 bytes is below the IPv6 minimum. S keeps its path estimate.',
    }[key];
    show([p(note),button('Other samples',prism),...display(reading,'S → R → D')]);
  }
  function prism() {
    show([p('The smaller outline · Echo reads 1,280 bytes beside the notch. A Packet Too Big message names the next link’s MTU. The IPv6 minimum link MTU is 1,280 bytes.'),
      ...(!look?(Object.keys(samples) as (keyof typeof samples)[]).map(key=>button(samples[key],()=>sample(key))):[])]);
  }
  function exhibit(initial:unknown) {
    return display(runIpv6RoutingTrial('protocols',initial,{type:'inspect'}),'Mirror');
  }
  switch (place) {
    case 'cleats':
      if (look) show([addressPracticeButton(ctx,opener,'W22',rightCleat),
        p('The right cleat · Spire hangs from Gi0/1, Ferry from Gi0/2. Both knots read fe80::2.')]);
      else practise('static');
      break;
    case 'cube':
      show([p('A surprisingly small name · Four rows of eight switches. '+(look?'Count them with Use.':
        'That makes 32 switches. OSPFv3 keeps 32-bit router and area identifiers even when the network carries 128-bit IPv6 addresses.')),
        p('Mirror has ID 192.0.2.22. Its packets leave Gi0/3 with source fe80::b.')]);
      break;
    case 'lattice':
      show([p('Two independent replicas start with the skywalk already Full. Compare W09’s shortest paths and W11’s feasible successor. Neither changes your Accord.'),
        p('Engineer depth beyond CCNA · EIGRP for IPv6 carries the DUAL Accord. The comparison makes Z report exactly the old feasible distance.'),
        ...(!look?[button('Compare SPF',()=>practise('spf')),button('Compare DUAL',()=>practise('dual'))]:[])]);
      break;
    case 'reeds':
      show([p('A periodic RIPng response from B. The advertised metric is 1. Add the incoming link cost of 1.'),
        ...exhibit(ripng6Start())]);
      break;
    case 'shard':
      show([p('IS-IS rides directly over LLC. A type-length-value field (TLV) carries IPv6 reachability in this link-state packet.'),
        ...exhibit(isis6Start()),p('Engineer depth · multi-topology separates IPv6 unicast. IPv4 stays unchanged.'),
        ...exhibit(isis6Start(true))]);
      break;
    case 'lens':
      show([p('MP-BGP · IPv6 unicast, AFI 2 and SAFI 1. These peers accept the route. Watch the advertisement and withdrawal without a best-path contest.'),
        p('Separate subnet · global next hop alone.'),...exhibit(mpBgp6Start(false)),
        p('Shared subnet with peer and next hop · include the link-local address too.'),...exhibit(mpBgp6Start())]);
      break;
    case 'prism':prism();break;
  }
}

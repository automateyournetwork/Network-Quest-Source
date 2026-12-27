// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { cove, peers, reef, runScopeTrial } from '../../domain/network/ipv6-scope.ts';
import { addressPracticeButton } from './address-practice.ts';
import { desk, question, type GateContext } from './gatehouse-reader.ts';
import { inscription } from './gates-reader.ts';
import { hallButton, paragraph } from './hall-reader.ts';
import { cards } from './kingdoms-cards.ts';
import { twoPiers } from './kingdoms-practice.ts';
import { observation, tideChart, trace } from './kingdoms-reader.ts';

const titles = {buoy:'Same name, two piers',coral:'Address coral',chime:'All-nodes wind chime',mirrors:'Andi’s mirrors',shell:'Nil’s shell'};
const exhibits = {chime:{index:4,id:'nodes'},mirrors:{index:8,id:'pair'},shell:{index:7,id:'empty'}};
type Station = keyof typeof titles;

// No campaign handle. The peer and interface exercises are station-only.
// Three other stations let the player rehearse individual labels.
export function kingdomStation(ctx:GateContext,opener:HTMLElement,place:Station) {
  const {doc} = ctx, title = titles[place], heading = 'Optional · W20 · Leave at any time';
  const p = (s:string) => paragraph(doc,s);
  const button = (s:string,act:()=>void) => hallButton(doc,s,act);
  const restart = () => kingdomStation(ctx,opener,place);
  function show(result:ReturnType<typeof runScopeTrial>) {
    const caption = observation(result.events.at(-1)!);
    ctx.say(caption);
    desk(ctx,opener,title,heading,[p(caption),button('Practise again',restart),...trace(doc,result.events)]);
  }
  if (place === 'buoy') {
    const legend = 'R.west is on eth0 (zone 1) and Ferry.jetty on eth1 (zone 2). Both use fe80::1. Add % and the interface name or number. The zone stays on Effie’s host.';
    const find = (target:string) => desk(ctx,opener,title,heading,[p(legend),inscription(doc,'Both piers','fe80::1')],{
      prompt:'Choose one pier.',fields:[{id:'peer',label:'Address with zone for ' + target}],sendLabel:'Point the compass',
      onSend:a=>show(runScopeTrial({prompt:'select-unique-peer',target,available:peers},{type:'select-peer',literal:a['peer']})),
    });
    desk(ctx,opener,title,heading,[addressPracticeButton(ctx,opener,'W20',twoPiers),
      p(legend),button('Find R.west',()=>find(peers.eth0)),button('Find Ferry.jetty',()=>find(peers.eth1))]);
  } else if (place === 'coral') {
    const initial = {prompt:'list-assigned-unicast',interface:'eth0'};
    const observed = runScopeTrial(initial,{type:'inspect'});
    desk(ctx,opener,title,heading,[p(observation(observed.events[0]!)),inscription(doc,'Reef · eth1',reef)],{
      prompt:'Effie has picked one global source for the crossing. Which addresses remain assigned on eth0?',
      fields:[question('set','Branches',['one','One global address'],['all','All six on the cove'],['reef','All seven including the reef'])],
      sendLabel:'Grow the coral',onSend:a=>show(runScopeTrial(initial,{type:'identify',
        addresses:a['set'] === 'one' ? [cove[1]]:a['set'] === 'all' ? cove:[...cove,reef]})),
    });
  } else {
    const {index,id} = exhibits[place], item = cards[index]!;
    const body = [inscription(doc,'Address',item.address)];
    if (place === 'mirrors') body.push(p('Andi registered both towers for anycast. Lower route cost wins.'),tideChart(doc));
    if (place === 'chime') body.push(p('Both groups stay on this link. The second chime rings just for routers.'),inscription(doc,'Second chime','ff02::2'));
    if (place === 'shell') body.push(p('Nil’s flask is empty during initialization. The spiral under it returns to the host itself.'),inscription(doc,'Loopback','::1'));
    desk(ctx,opener,title,heading,body,{prompt:'Where does this address belong?',fields:[{id,label:item.address,choices:item.options}],
      sendLabel:'Test the label',onSend:a=>show(item.read(a[id]!)!)});
  }
}

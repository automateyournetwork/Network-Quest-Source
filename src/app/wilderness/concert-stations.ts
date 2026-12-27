// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { concertStart, echoValley, runMulticastTrial } from '../../domain/network/multicast.ts';
import { routeCard, topology } from './concert-reader.ts';
import { backwardBaton } from './concert-practice.ts';
import { practiceButton } from './practice.ts';
import { desk, question, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';

export function station(ctx:GateContext, opener:HTMLElement, place:'baton' | 'organ' | 'rupert' | 'shells') {
  const { doc } = ctx;
  const p = (s:string) => paragraph(doc,s);
  const button = (title:string, act:()=>void) => hallButton(doc,title,act);
  const separate = 'Optional rehearsal · Separate from O16 and X5';
  const retry = () => station(ctx,opener,place);
  if (place === 'baton') {
    const title = 'The backward baton';
    const choose = (name:string) => question(name,'Point toward the ' + name + ' tree’s root', 'north','east','west');
    desk(ctx,opener,title,separate,[practiceButton(ctx,opener,'W16',backwardBaton), ...topology(doc)],{
      fields:[choose('shared'),choose('source')],prompt:'Use the fewest links. Point the baton upstream for each tree.',
      sendLabel:'Raise the baton',onSend(a) {
        const reading = runMulticastTrial('concert',concertStart(),{ type:'inspect',throughMs:13 });
        const cards = reading.events.filter(e => e.type === 'tree.selected');
        const directions = reading.events.filter(e => e.type === 'rpf.accepted').map(e => e['required']);
        if (reading.outcome !== 'observed' || cards.length !== 2) { ctx.error(retry); return; }
        const correct = a['shared'] === directions[0] && a['source'] === directions[1];
        desk(ctx,opener,title,correct ? 'Both trees matched' : 'Check the incoming interfaces',[
          p('Your baton · ' + a['shared'] + ' then ' + a['source'] + '. Follow Rupert first. Turn toward Stage once Lyre joins the source.'),
          ...cards.map(e => routeCard(doc,e)),button('Practise again',retry)]);
      },
    });
  } else if (place === 'organ') {
    const title = 'Thirty-two songs, one pedal';
    const groups = Array.from({length:32},(_,i) => (224 + Math.floor(i/2)) + '.' + (i % 2 ? 129 : 1) + '.1.1');
    desk(ctx,opener,title,separate,[p('A rake with 23 teeth moves under the pipes. Five of the 28 group bits stay free.'),
      button('Press the bottom pedal',() => {
        const result = runMulticastTrial('bits',{ clockMs:60, groups },{ type:'inspect' });
        if (result.outcome !== 'observed') { ctx.error(retry); return; }
        const macs = result.residual['macs'] as Record<string,string>;
        const answers = groups.filter(g => macs[g] === macs['239.1.1.1']);
        desk(ctx,opener,title,answers.length + ' groups · ' + macs['239.1.1.1'],[
          p('All these bit patterns share the same MAC. This demonstration assigns no reserved addresses. The snooping table still uses each IP group.'),
          table(doc,'IPv4 multicast · low 23 bits held constant',['First octet','Second octet 1','Second octet 129'],
            answers.filter((_,i) => i % 2 === 0).map((g,i) => [g.split('.')[0]!,g,answers[2*i+1]!]))]);
      })]);
  } else if (place === 'shells') {
    const title = 'Source duet shells';
    const source = echoValley.source, other = '198.51.100.17', group = '232.1.1.16', alias = '232.129.1.16';
    function play(include:string[]) {
      const result = runMulticastTrial('channel',{ clockMs:30,classificationProbes:[group,alias],reportGroup:group,include,
        arrivals:[{ ms:31,source,group },{ ms:32,source:other,group },{ ms:33,source,group:alias }] },{ type:'inspect' });
      if (result.outcome !== 'observed') { ctx.error(retry); return; }
      const rows = result.events.filter(e => e.observer === 'ip').map(e => [e.ms + ' ms · ' + e['source'],String(e['group']),
        e.type === 'channel.delivered' ? 'Delivered' : e['reason'] === 'different-group' ? 'Other group' : 'Source excluded']);
      desk(ctx,opener,title,separate,[
        p('IPv4 source-specific multicast (SSM) uses 232.0.0.0/8. An IGMPv3 INCLUDE report selects sources for one group. No shared tree or RP is needed.'),
        p('Group ' + group + ' · ' + (include.length ? 'Include ' + include.join(', ') : 'No subscription or report.')),
        table(doc,'Receiving IP interface · two groups share a MAC',['Time and source','Group','Result'],rows),
        button('Include Stage',() => play([source])),button('Include both sources',() => play([source,other])),
        button('Remove the subscription',() => play([]))]);
    }
    play([source]);
  } else {
    function wire(interested:boolean) {
      const shared = runMulticastTrial('concert',{ clockMs:11,tree:'*,G',sptBit:false },{type:'inspect',command:'show ip mroute'});
      const peers = runMulticastTrial('peers',{ clockMs:50,peerCache:[],localInterest:interested },{type:'inspect'});
      const dense = runMulticastTrial('ravine',{ clockMs:40,arrival:'north',localInterestAt:['pines'],pruned:[] },{type:'inspect'});
      if ([shared,peers,dense].some(r => r.outcome !== 'observed')) { ctx.error(retry); return; }
      const active = peers.events[1]!, record = active['record'] as Record<'source'|'group'|'rp',string>;
      const branches = dense.events.filter(e => e.type === 'dense.forwarded');
      desk(ctx,opener,'Rupert’s speaking wire',separate,[
        p('Read-only · Lyre’s PIM sparse-mode shared tree. This command observes no packet.'),
        routeCard(doc,shared.events[0]!),
        p('In a separate MSDP example, Rupert at ' + record.rp + ' advertises an active source to another RP. Source '
          + record.source + ' · group ' + record.group + ' · ' + active['transport'] + ' ' + active['port'] + '.'),
        p((peers.residual['joinSent'] ? 'Downstream interest. The peer caches the record and sends a join.'
          : 'No downstream interest. The peer caches the record without a join.') + ' Listener receipt is unknown.'),
        button(interested ? 'Remove interest' : 'Add downstream interest',() => wire(!interested)),
        p('In another grove, PIM dense mode floods then prunes. A copy enters from north. Only pines needs it.'),
        table(doc,'Dense mode · independent example',['Time','Outgoing branches'],
          branches.map(e => [e.ms + ' ms',(e['branches'] as string[]).join(', ')]))]);
    }
    wire(false);
  }
}

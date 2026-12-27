// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { cove, reef, towers, trips, type Facts, type ScopeEvent } from '../../domain/network/ipv6-scope.ts';
import { appendAddressText } from '../../ui/wilderness/address-groups.ts';
import { createPacketConsole, type Prediction } from '../../ui/wilderness/console.ts';
import { question, replay, type GateContext } from './gatehouse-reader.ts';
import { inscription } from './gates-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { sheet } from './kingdoms-cards.ts';
import { journeys, steps, type KingdomsVisit, type Proposal } from './kingdoms-visit.ts';

type State = KingdomsVisit['state'];
type Reading = State['accepted'][number];
const drafts = new WeakMap<State,Map<string,string>>();
const drop = 'R drops the packet. Its link-local source cannot leave the cove. The error comes back to Effie on that same link.';
const corrections:Record<string,string> = {
  'source-zone-crossing':drop,
  'no-return-route':'Watch received the request but has no return route for that source. Check its one return prefix.',
  'unassigned-on-interface':'Choose an address assigned on that interface.',
  'wrong-link':'The reef is on eth1. The trips leave from the cove on eth0.',
  'journey-constraint':'No launch. Check the requested source for this trip. The neighbor wants a link-local pair and the Inn requires its private prefix.',
  'documentation-only':'The documentation prefix supplies an example. It proves no public reachability.',
  'link-local-destination':'A link-local endpoint must stay on its link. A link-local next hop on this link is fine.',
  'l-bit-clear':'Look at the last bit of the first byte. fc has a zero there. Only fd marks local assignment.',
  'no-public-ula-route':'The Inn uses a private route. The island exports no ULA route.',
  'scope-and-routing-differ':'ULA has global scope by default. Its private route reaches the Inn across the water.',
  'ipv6-has-no-broadcast':'IPv6 has no broadcast. Ring the multicast chime for a particular group.',
  'multicast-source':'A multicast group may receive a packet. It cannot be its source.',
  'different-group':'The final digit names the group. One calls all nodes and two calls all routers on this link.',
  'loopback-stays-on-host':'A loopback packet stays on the host.',
  'unspecified-destination':'The unspecified address cannot receive a parcel.',
  'assignment-required':'Check the assignments. Anycast draws from unicast space and has no identifying prefix.',
  'one-member-by-routing':'Routing selects one of Andi’s two towers. The lower cost wins here.',
  'incomplete-set':'Keep all six branches. One interface holds several unicast addresses at once.',
  'different-link':'The seventh branch grows on eth1. Check the socket.',
  'unknown-peer':'Use the listed peer address and an interface name or number.',
  'no-default-zone':'No default zone. Add the interface name or number after a percent sign.',
  'wrong-peer':'That zone names the other pier. Check which link holds your peer.',
};
function label(facts:Facts) {
  switch (facts['kind']) {
    case 'anycast':return 'Anycast by assignment in unicast space. The lower route cost selects ' + facts['recipient'] + '.';
    case 'unspecified':return 'Unspecified. Special initialization source only. Never assigned or used as a destination.';
    case 'loopback':return 'Loopback. Stays inside this host.';
    case 'link-local':return 'Link-local · fe80::/10, assigned here under fe80::/64. Stays on this link.';
    case 'unique-local':return facts['lBit'] === 0 ? 'Unique local · fc00::/7. L bit zero. Assignment undefined.' :
      'Unique local · fc00::/7, locally assigned from fd00::/8. Global scope, routed privately here.';
    case 'multicast':return 'Multicast · ff00::/8. ' + (facts['recipients'] === 'all-nodes-on-link' ? 'All nodes':'All routers') +
      ' on this link. Destination only. IPv6 has no broadcast.';
    default:return 'Global unicast example in 2000::/3. The reservation 2001:db8::/32 is for documentation.';
  }
}
export function observation(e:ScopeEvent):string {
  switch (e.type) {
    case 'source.checked':return 'Effie · ' + e.interface + ' · ' + e.source + (e.assigned ? ' assigned.':' unassigned.');
    case 'choice.blocked':return 'Launch blocked. Eligible on ' + e.interface + ' · ' + e.eligibleSources.join(' or ');
    case 'route.chosen':return 'R looks up ' + e.prefix + ' · ' + e.ingress + ' → ' + e.egress + ' · direct to ' + e.nextHop;
    case 'scope.drop':return 'R stops at the shoreline tether. The source belongs to ' + e.sourceZone + '. Exit leads to ' + e.attemptedZone + '.';
    case 'error.received':return 'Effie receives ICMPv6 Type ' + e.icmpType + ' Code ' + e.code +
      ' · Destination Unreachable, beyond scope of source. Quoted Echo ID ' + e.quotedIdentifier + ', sequence ' + e.quotedSequence + '.';
    case 'reply.unroutable':return e.node + ' has no return route to ' + e.destination + '.';
    case 'echo.sent':case 'echo.forwarded':case 'echo.received':case 'reply.sent':case 'reply.forwarded':
    case 'reply.received':case 'error.sent': {
      const [packet,action] = e.type.split('.');
      return e.node + '.' + e.interface + ' · ' + (packet === 'echo' ? 'Echo Request':packet === 'error' ? 'Scope error':'Echo Reply') +
        ' ' + action + ' · ' + e.source + ' → ' + e.destination + ' · Hop Limit ' + e.hopLimit +
        ('nextHop' in e ? ' · next hop ' + e.nextHop:'') + ('identifier' in e ? ' · ID ' + e.identifier + ', sequence ' + e.sequence:'');
    }
    case 'role.shown':return e.address + ' · ' + label(e.facts);
    case 'zone.resolved':return e.address + ' · ' + (e.interface ?? 'unresolved') + '. A zone label is separate from the 128 address bits.';
    case 'peer.shown':return e.peer ? 'Peer · ' + e.peer : 'Candidates · ' + (e.candidates.join(' and ') || 'none');
    case 'interface.shown':return e.interface + ' · link-local ' + e.linkLocal.join(', ') + ' · documentation ' +
      e.documentation.join(', ') + ' · ULA ' + e.ula.join(', ') + '. None replaced.';
    case 'submission.accepted':return 'Prediction confirmed.';
    case 'submission.rejected':return corrections[e.reason] ?? 'Check the label and try again.';
    case 'exercise.unavailable':return 'This exercise needs repair. Return to the room. No attempt counted.';
  }
}
function fold(doc:Document,title:string,...body:HTMLElement[]) {
  const group = doc.createElement('details'), summary = doc.createElement('summary');
  summary.textContent = title;
  group.append(summary,...body);
  return group;
}
export function trace(doc:Document,events:readonly ScopeEvent[]) {
  const lines = events.map(observation);
  const packets = events.flatMap(e => {
    if (!('hopLimit' in e)) return [];
    const error = e.type === 'error.sent';
    return [[e.node + '.' + e.interface,'6 · 0 · 0 · ' + (error ? 56:8) + ' · 58 · ' + e.hopLimit,
      e.source + ' → ' + e.destination,error ? '1 / 2':e.type.startsWith('echo') ? '128 / 0':'129 / 0']];
  });
  const body:HTMLElement[] = [table(doc,'Effie · Wilderness W20 · IPv6 · Layer 3 · VRF island · base · 0 ms in order',['Step','Observation'],
    lines.map((line,i) => [String(i+1),line])),replay(doc,lines,'Read the transcript')];
  body[0]!.className = 'nq-ferry-steps';
  if (packets.length) body.push(fold(doc,'IPv6 headers in wire order',
    paragraph(doc,'No extensions. Echo ID 20, sequence 1. A scope error includes the entire 48-byte invoking packet.'),
    table(doc,'IPv6 · Next Header 58 carries ICMPv6',['Observer','Version · traffic class · flow label · payload bytes · next header · Hop Limit',
      'Source → destination','ICMPv6 type / code'],packets)));
  return body;
}

const first = 'Effie Eighty has a shell parcel for Watch. The Lost swapped her address labels. Use Effie’s ferry to test the crossing.';
const predictions = {drop:'R stops the request at the cove',arrival:'Watch receives it but cannot reply',reply:'Effie receives an Echo Reply'};
function proposal({index,answer}:Reading) {
  if (answer.type === 'predict') return predictions[answer.result];
  if (answer.type === 'choose') return answer.interface + ' · ' + answer.source;
  return sheet(index).map((item,i)=>item.options.find(o=>o.value === answer.picks[i])!.label).join(' · ');
}
function finding(item:Reading) {
  const rejection = item.events.find(e=>e.type === 'submission.rejected');
  if (rejection) return observation(rejection);
  const reply = item.events.find(e=>e.type === 'reply.received');
  return reply ? observation(reply):'All three labels fit.';
}
function record(doc:Document,item:Reading,stale=false) {
  return fold(doc,'Attempt ' + item.attempt + (stale ? ' · stale' : '') + ' · ' + steps[item.index],
    paragraph(doc,'Your prediction · ' + proposal(item)),...trace(doc,item.events));
}
export function ferryCaption(state:State) {
  if (state.phase === 'proven') return 'O20 verified. The lily ferry is free. Effie keeps her link-local address for the cove.';
  if (state.phase === 'review') return 'Three round trips and nine labels checked. Review the ferry log and file O20.';
  if (state.failed) return finding(state.failed) + ' Retry this check.';
  if (state.stale.at(-1)?.attempt === state.attempt-1 && state.accepted.at(-1)?.attempt !== state.attempt) {
    return 'Try the same check again. Previous misses are marked stale.';
  }
  const last = state.accepted.at(-1);
  return last ? (last.index === 0 ? 'You predicted the drop. ':'') + finding(last):first;
}

const lessons = [
  'Effie ties her local return address to the parcel. Router R knows the road to Watch. Its west pier is on the cove and its east pier is on another link.',
  'Pass the tether. Keep the next hop fe80::1 on eth0. Pick an assigned source Watch can answer. Its only return route is 2001:db8:20:1::/64.',
  'Now call R.west itself. This neighbor asks for two link-local endpoints on the cove. No router crossing.',
  'The Inn stands across the water. Its private trail requires a source in fd4b:7e23:91ac:1::/64. The Inn can answer that prefix.',
  'Read the travel wardrobe. The documentation range 2001:db8::/32 models global unicast (GUA). A link-local endpoint stays on one link. A unique local address (ULA) has global scope by default. Here a private route reaches the Inn.',
  'Strike the pearl chimes. In fc00::/7 only fd00::/8 marks local assignment. IPv6 multicast groups are destinations. On this link the last digits 1 and 2 call all nodes and all routers respectively.',
  'Nil compares an empty address with a path back to the same host. Andi’s chart assigns one anycast address from unicast space to two towers. The lower cost wins.',
];
export function tideChart(doc:Document) {
  return table(doc,'Andi’s anycast assignments',['Interface','Route cost'],Object.entries(towers).map(([tower,cost])=>[tower,String(cost)]));
}
function routes(doc:Document) {
  return fold(doc,'Read links, routes and limits',
    table(doc,'Adjacent interfaces',['Link','Members'],[['Cove','Effie.eth0, R.west'],['Reef','Effie.eth1, Ferry.jetty'],
      ['Shore','R.east, Watch.quay, Inn.pier']]),
    table(doc,'Installed routes · no default',['Host','Prefix','Next hop'],[
      ['Effie',trips.routed.out,'fe80::1 on eth0'],['Effie',trips.site.out,'fe80::1 on eth0'],
      ['Watch',trips.routed.back,'fe80::2 on quay'],['Inn',trips.site.back,'fe80::2 on pier'],
      ['R.west',[trips.routed.back,'2001:db8:20:3::/64',trips.site.back].join('\n'),'Direct'],
      ['R.east',[trips.routed.out,trips.site.out].join('\n'),'Direct']]),
    paragraph(doc,'Simulated routes only. Links and cached neighbors work. A router cannot forward a link-local source or destination to another link. Here R can send scope errors. A round trip tests Echo reachability only.'));
}
function predict(index:number,act:(answer:Proposal)=>void):Prediction {
  if (index === 0) return {prompt:'Will the first Echo reach Watch?',fields:[question('result','Predict the outcome',
    ['reply',predictions.reply],['drop',predictions.drop],['arrival',predictions.arrival])],sendLabel:'Launch the ferry',
    onSend:a=>act({type:'predict',result:a['result'] as keyof typeof predictions})};
  if (index <= 3) return {prompt:'Which address will bring an Echo Reply home? Effie keeps every address.',
    fields:[question('source','Source on Effie’s interface',...[...cove,reef].map((ip):[string,string]=>[ip,(ip === reef ? 'eth1':'eth0') + ' · ' + ip]))],
    sendLabel:'Send the Echo',onSend:a=>act({type:'choose',source:a['source']!,interface:a['source'] === reef ? 'eth1':'eth0'})};
  return {prompt:'Which labels belong on these parcels?',fields:sheet(index).map(({address,options},i)=>({id:'card'+i,label:address,choices:options})),
    sendLabel:'Check the labels',onSend:a=>act({type:'roles',picks:[a['card0']!,a['card1']!,a['card2']!]})};
}
export function openFerry(ctx:GateContext,opener:HTMLElement,visit:KingdomsVisit,refresh:()=>void,look:boolean) {
  const {doc} = ctx, {state} = visit;
  const {phase,attempt,accepted,stale,failed,fields} = state;
  const index = accepted.length;
  const p = (s:string) => paragraph(doc,s);
  const body:HTMLElement[] = [];
  let prediction:Prediction|undefined;
  const draft = drafts.get(state) ?? new Map<string,string>();
  drafts.set(state,draft);
  function act(action:Parameters<KingdomsVisit['advance']>[0]) {
    if (state !== visit.state) return;
    if (!visit.advance(action,state)) {
      ctx.close();
      ctx.say('The ferry log could not be verified. No proof was added. Return to the island and reopen the ferry.');
      return;
    }
    refresh();
    ctx.say(ferryCaption(visit.state));
    openFerry(ctx,opener,visit,refresh,false);
  }
  if (fields) {
    body.push(p(accepted.length ? 'The lily ferry slips its tether. “It was a condolence parcel for a drowned postbox,” says Effie. “Better late than wet.”' :
      'Retained ferry log. No new trial was run. Only the three sources and departure port remain.'));
    for (const [i,key] of journeys.entries()) body.push(inscription(doc,steps[i+1] + ' on ' + fields['port'],String(fields[key])));
  } else if (failed) {
    body.push(p(ferryCaption(state)),p('Your prediction · ' + proposal(failed)));
    if (!look) body.push(hallButton(doc,'Retry this check',() => act('retry')));
    body.push(...trace(doc,failed.events));
  } else if (phase === 'review') {
    body.push(p(ferryCaption(state)),p('Record the three confirmed source addresses and their shared port. Detailed checks stay here during this visit.'));
    if (!look) body.push(hallButton(doc,'File O20',() => act('file')));
    body.push(table(doc,'Ferry log',['Trip','Your source','Reply'],accepted.slice(1,4).map(item=>[steps[item.index]!,proposal(item),finding(item)])));
  } else {
    if (index || stale.length) body.push(p(ferryCaption(state)));
    body.push(p(lessons[index]!));
    if (index === 0) body.push(inscription(doc,'Source','fe80::e1'),inscription(doc,'Watch',trips.routed.destination));
    if (index > 0 && index <= 3) {
      const trip = trips[journeys[index-1]!];
      body.push(inscription(doc,trip.node + '.' + trip.port,trip.destination),
        fold(doc,'Read all seven assignments',...[...cove,reef].map(ip=>inscription(doc,ip === reef ? 'eth1':'eth0',ip))));
    }
    if (index >= 4) {
      if (index === 6) body.push(tideChart(doc));
      body.push(fold(doc,'Read the three addresses',...sheet(index).map((item,i)=>inscription(doc,'Parcel ' + (i+1),item.address))));
    }
    if (index <= 3) body.push(routes(doc));
    if (!look) prediction = predict(index,act);
  }
  // Put the live decision before the attempt history in both reading and Tab order.
  const page = doc.createElement('div'), title = doc.createElement('h3');
  page.className = 'nq-gate-reader';
  let panel:ReturnType<typeof createPacketConsole>|undefined;
  if (prediction) {
    panel = createPacketConsole(doc,{title:'Your prediction',prediction:{...prediction,
      fields:prediction.fields.map(field=>({...field,initial:draft.get(field.id) ?? ''}))}});
    for (const input of panel.element.querySelectorAll('input')) {
      input.onchange = () => { if (input.checked) draft.set(input.name,input.value); };
    }
    for (const legend of panel.element.querySelectorAll('legend')) {
      const label = legend.textContent ?? '';
      legend.replaceChildren();
      appendAddressText(legend,label);
    }
    body.push(panel.element);
  }
  for (const item of [...accepted].reverse()) body.push(record(doc,item));
  for (const item of stale) body.push(record(doc,item,true));
  const heading = phase === 'proven' ? 'O20 verified' : phase === 'review' ? 'Review' : (index+1) + '/7 · ' + steps[index];
  title.textContent = 'W20 · Attempt ' + attempt + ' · ' + heading;
  page.append(title,...body);
  ctx.open('Effie’s ferry',page,opener,() => panel?.dispose());
}

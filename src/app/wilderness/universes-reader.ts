// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { bridgeRequest, bridgeRows, type Nat64Action } from '../../domain/network/nat64.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { present } from './crystal-reader.ts';
import { fold } from './crystal-records.ts';
import { question, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { count, observation, proposal, socket, trace } from './universes-records.ts';
import { answer, type UniversesReading, type UniversesVisit } from './universes-visit.ts';

type State=UniversesVisit['state'];
const drafts=new WeakMap<State,{values:Map<string,string>;cursor?:[number,number]}>();
const steps=['DNS64 glassworks','NAT64 crossing','Dual-stack skylift'];
const opening='Janus has a paw on each bank. Use the Friendship bridge to fetch his postcard.';

export function bridgeCaption({phase,readings,failed}:State) {
  if(phase==='proven') return 'O23 verified. The bridge holds. O18 and O23 together open both roads to W24.';
  if(phase==='review') return 'The Quay reached the Press directly over IPv4. Check both journeys and file O23.';
  if(failed) return observation(failed.events.at(-1)!)+' Retry the crossing.';
  if(readings.length===2) return 'The answer came back on the same binding. The bridge holds. Compare a caller who speaks both languages.';
  if(readings.length===1) return 'DNS64 has supplied a destination. No packet has crossed yet.';
  return opening;
}

function record(doc:Document,r:UniversesReading,i:number,stale=false) {
  return fold(doc,'Attempt '+r.attempt+(stale?' · stale':'')+' · '+steps[i],
    paragraph(doc,'Your prediction · '+proposal(r.action)),...trace(doc,r.events));
}

function report(doc:Document,fields:Readonly<WildernessFields>,translated:Readonly<WildernessFields>) {
  const endpoint=(key:string,row=fields)=>String(row[key]).replace(',',' port ');
  return table(doc,'O23 · filed crossing',['Reading','Observed'],[
    ['DNS64 answer',String(fields['synth'])],
    ['IPv6 client',endpoint('request')],
    ['Translated UDP request',endpoint('src',translated)+' → '+endpoint('dst',translated)],
    ['Return on '+fields['binding']+' / '+fields['session'],endpoint('receivedBy')+' at '+count(Number(fields['replyAtMs']))+' ms'],
    ['Dual-stack host',fields['native']+' · native IPv4'],
  ]);
}

function exercise(doc:Document,readings:State['readings'],body:HTMLElement[],act:(action:Nat64Action)=>void):Prediction {
  const p=(words:string)=>paragraph(doc,words);
  if(!readings.length) {
    body.push(p('The IPv6-only Village wants a postcard from the IPv4-only Press. The DNS name press.example. has no IPv6 address record (AAAA). Its IPv4 record (A) says 198.51.100.7.'),
      p('Our isolated DNS64 glassworks keeps the first 96 bits of 2001:db8:23:64::/96. Fit the four IPv4 octets into the remaining 32 bits, left to right.'),
      table(doc,'The four molds · two hex digits per octet',['Decimal','Hexadecimal'],[['198','c6'],['51','33'],['100','64'],['7','07']]),
      p('Pair the molds to make two groups. Keep the double colon for the two zero groups. Enter the full address without /96. A dotted IPv4 tail also works.'));
    return {prompt:'Which IPv6 address will DNS64 give the Village?',fields:[{id:'address',label:'Synthesized AAAA'}],
      sendLabel:'Weave address',onSend:a=>act({type:'synthesize',address:a['address']!})};
  }
  if(readings.length===1) {
    const request=bridgeRequest(answer(readings)!);
    const choices=bridgeRows('both').sessions;
    body.push(p('Send UDP from '+socket(request.src)+' to '+socket(request.dst)+'. NAT64 assigns the first free outside port, 40023. Port 40017 already belongs to a neighbor.'),
      p('A binding pairs the inside and outside sockets. The session also tracks the remote end. The Press replies from 198.51.100.7 port 50230 to 192.0.2.64 port 40023 at 1,000 ms on the exercise clock.'),
      table(doc,'Natalie’s plan for the outgoing call',['Binding / session','Inside','Outside'],
        choices.map(s=>[s.binding+' / '+s.id,socket(s.src6),socket(s.src4)])));
    return {prompt:'Predict the return. Which entry will deliver the postcard?',fields:[
      question('return','Binding · session · recipient',['b17','b17 · s17 · neighbor'],['new','New binding for the reply'],
        ['b23','b23 · s23 · Village'])],sendLabel:'Send from Village',onSend:a=>{
      const selected=choices.find(s=>s.binding===(a['return']==='new'?'b23':a['return']));
      if(!selected) return;
      act({type:'exchange',request,replyAtMs:1000,expectBinding:a['return']==='new'?'new':selected.binding,
        expectSession:selected.id,expectClient:selected.src6});
    }};
  }
  const exchange=readings[1]!.events;
  const legs=exchange.filter(e=>e.type==='request.v6'||e.type==='request.v4'||e.type==='reply.v4'||e.type==='reply.v6');
  body.push(table(doc,'Village round trip · UDP',['Time','Journey'],legs.map(e=>[count(e.atMs)+' ms',observation(e)])),
    p('The Quay has both IPv4 and IPv6. Its ordinary resolver finds only the A record for the Press. IPv4 routes work both ways. The Quay prefers a working native path.'));
  return {prompt:'How will the dual-stack Quay reach the same Press?',fields:[question('path','Choose a path',
    ['nat64','Use NAT64'],['native-ipv6','Native IPv6'],['native-ipv4','Native IPv4'])],
    sendLabel:'Try the Quay',onSend:a=>act({type:'select',path:a['path']!})};
}

export function openBridge(ctx:GateContext,opener:HTMLElement,visit:UniversesVisit,refresh:()=>void,look:boolean) {
  const {doc}=ctx, {state}=visit;
  const {phase,attempt,readings,failed,fields,translated,stale}=state;
  const p=(s:string)=>paragraph(doc,s);
  const body:HTMLElement[]=[],history:HTMLElement[]=[];
  const draft=drafts.get(state)??{values:new Map<string,string>()};
  drafts.set(state,draft);
  let prediction:Prediction|undefined;
  function act(action:Parameters<UniversesVisit['advance']>[0]) {
    if(state!==visit.state) return;
    if(!visit.advance(action,state)) {
      ctx.close();
      ctx.say('Janus cannot verify this crossing. No proof was added. Return to W23 to start again.');
      return;
    }
    refresh();
    ctx.say(bridgeCaption(visit.state));
    openBridge(ctx,opener,visit,refresh,false);
  }
  let heading='W23 · Attempt '+attempt+' · ';
  if(fields && translated) {
    heading+='O23 verified';
    body.push(p(readings.length?'Janus folds the postcard. “My appointment with the vet. I should have left that puzzle unsolved.”':
      'Retained report. Only the filed values remain. No new exchange ran.'),report(doc,fields,translated));
  } else if(failed) {
    heading+=steps[readings.length];
    body.push(p(bridgeCaption(state)),p('Your prediction · '+proposal(failed.action)),
      p('Retry starts at DNS64. All readings from this attempt will stay here marked stale.'));
    if(!look) body.push(hallButton(doc,'Retry the crossing',()=>act('retry')));
    body.push(...trace(doc,failed.events));
  } else if(phase==='review') {
    heading+='Review';
    body.push(p(bridgeCaption(state)),p('Filing links the translated request to the reply and the native comparison. The event logs last for this visit.'));
    if(!look) body.push(hallButton(doc,'File O23',()=>act('file')));
    body.push(table(doc,'Current trial',['Station','Your prediction','Result'],readings.map((r,i)=>[
      steps[i]!,proposal(r.action),observation(r.events.at(-1)!),
    ])));
  } else {
    heading+=(readings.length+1)+'/3 · '+steps[readings.length];
    if(readings.length) body.push(p(bridgeCaption(state)));
    const page=exercise(doc,readings,body,act);
    if(!look) prediction=page;
    else body.push(p('Use the Friendship bridge to make your prediction.'));
  }
  for(const [i,r] of readings.entries()) history.unshift(record(doc,r,i));
  for(const group of stale) for(const [i,r] of group.entries()) history.push(record(doc,r,i,true));
  present(ctx,opener,'Friendship bridge',heading,body,prediction,draft,history);
}

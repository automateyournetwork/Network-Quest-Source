// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { beginX6, type MessengerAction, type MessengerVisit } from '../../state/wilderness/tickets/X6.ts';
import { probeMessenger, type Finding, type MessengerLeg, type Remedy } from '../../state/wilderness/tickets/messenger-trial.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { present } from './crystal-reader.ts';
import { fold } from './crystal-records.ts';
import { question, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';

type State=MessengerVisit['state'];
const title='X6 · The Messenger Who Was Too Large';
const directions={forward:'Outward',reverse:'Return'};
const drafts=new WeakMap<State,{values:Map<string,string>}>();
const advice:Record<string,string>={
  'check-feedback':'Trace the warning past the filter. Only a matching quotation tells this sender to lower its path estimate.',
  'one-byte-over':'Even one extra byte exceeds the roof. Allow all 24 bytes for the outside wrapper.',
  'reverse-offers-unclamped':'The return trip failed. The first SYN limits the data coming back. Check both offers.',
  'v6-fixed-header-is-larger':'Allow 40 bytes for IPv6 plus 20 for TCP. This leaves 1,416 bytes for data here.',
  'packet-too-large':'Check the largest inner IP length in each direction. It must fit under the 1,476-byte roof.',
};

function baseline(doc:Document,probes:MessengerLeg['probes']) {
  const v4=probes[0].filtered;
  return table(doc,'Original flow · independent copies',['Direction','Inner IP bytes','Feedback at sender'],probes.map(p=>[
    directions[p.direction],p.tiny.innerBytes+' arrived. '+p.ip+' dropped before GRE wrapping.',
    (v4?'ICMP Fragmentation Needed':'ICMPv6 Packet Too Big')+' '+p.error.join('/')+' · MTU '+p.mtu+
      (p.filtered?' · filter dropped it':' · passed, quotation matches')+'. Cache '+p.cache+'.',
  ]));
}

function report(doc:Document,leg:MessengerLeg) {
  const mss=leg.remedy==='MSS';
  return [
    paragraph(doc,leg.family+' · '+(mss?'SYN / SYN-ACK data limits':'Outward / return source MTUs')+' · '+leg.limits.join(' / ')+' bytes.'),
    table(doc,'New TCP flow · bytes',['Direction','Data pieces','Inner IP → outer IP'],leg.retests.map(r=>[
      directions[r.direction]+' · '+(r.ok?'received':'incomplete'),
      'Small 64. Large '+r.data.join(' + ')+'.',
      'Small '+r.tiny.innerBytes+' → '+r.tiny.outerBytes+'. Large '+r.innerIp.join(', ')+' → '+
        (r.ok?r.wireIp.join(', '):'oversized packet dropped')+'.',
    ])),
    fold(doc,'Separate path probes · '+leg.family,
      paragraph(doc,'A second instrument sends fixed sizes through the same tunnel, outside the edited TCP flow.'),
      table(doc,'Received controls · IP bytes',['Direction','Inner → outer','Received at'],
        leg.controls.map(c=>[directions[c.direction],c.ip+' → '+c.wireIp,c.at]))),
  ];
}

function show(ctx:GateContext,opener:HTMLElement,v:MessengerVisit,installed:()=>void,reopen:()=>void,error='') {
  const {doc}=ctx,{state}=v;
  const {phase,attempt,revision,setup,family,probes,legs,stale,proof}=state;
  const p=(s:string)=>paragraph(doc,s), v4=family==='IPv4';
  const body:HTMLElement[]=[], history:HTMLElement[]=[];
  const draft=drafts.get(state)??{values:new Map<string,string>()};
  drafts.set(state,draft);
  let heading='Attempt '+attempt+' · '+(v4?'W17':'W23')+' · '+family, prediction:Prediction|undefined;
  function act(action:MessengerAction) {
    if(v.state!==state) return;
    const next=v.advance(action,state);
    if(!next) {
      ctx.close();
      ctx.say('This ticket no longer matches the visit. No proof was added. Return to the station and try again.');
      return;
    }
    if(next.phase==='proven' && action==='file') {
      installed();
      ctx.say('X6 verified in both directions. The Messenger unfolds a thank-you note. It keeps unfolding.');
    }
    show(ctx,opener,v,installed,reopen);
  }
  const button=(label:string,a:MessengerAction)=>hallButton(doc,label,()=>act(a));
  if(setup) heading+=' · '+(setup.route==='loan'?'Loan':'Field kit')+' · '+setup.remedy+' · Revision '+revision;
  if(phase==='ready') {
    heading='W17 → W23 · Attempt '+attempt;
    body.push(p('“I sent a postcard and it arrived. I sent my memoirs and they vanished.” The Messenger offers you Volume One.'),
      p('Test both directions through plain GRE over IPv4. The path fits 1,500 IP bytes. The outer IPv4 header takes 20 and GRE takes 4. This tunnel has no translator.'),
      p('Both kits use the same Wilderness stations. No earlier realm is needed. Only the Master of Two Worlds ending (EW-E3) needs X6.'));
    if(!state.canCross) body.push(p('You can practise the first half here. Open W19 with Gregory and visit W23. Use the MSS caliper there to repeat both halves in one fresh trial.'));
    if(proof) body.push(p('Your optional record stays in place until a fresh EW-E3 trial succeeds.'));
    prediction={prompt:'Choose one repair method for both stations. First inspect the original problem.',
      fields:[question('scope','Record for', ['core','EW-E3 fieldwork'],...proof?[]:[['station','Optional station only'] as [string,string]]),
        question('route','Instruments',['loan','Borrow local instruments'],['visit','Use the field kit']),
        question('remedy','Repair',['MTU','Set the sender’s path MTU'],['MSS','Clamp TCP maximum segment size (MSS)'])],
      sendLabel:'Measure at W17',onSend:a=>act({type:'start',scope:a['scope'] as 'core'|'station',
        route:a['route'] as 'loan'|'visit',remedy:a['remedy'] as Remedy})};
  } else if(phase==='diagnose' && probes) {
    body.push(p(v4?'The Don’t Fragment flag is set. Both routers generate an error. Follow it back to the sender.':
      'At the Bridge, the IPv6 router drops the oversized packet. Only the source can fragment it. Check which flow the warning quotes.'),
    baseline(doc,probes));
    const control=probeMessenger(family,'forward',1500,v4?'permit':'wrong-quote')!;
    history.push(fold(doc,'Check the quotation and compare a control',
      ...probes.map(({flow,direction})=>p(directions[direction]+' · '+flow.src+' port '+flow.ports[0]+' → '+flow.dst+
        ' port '+flow.ports[1]+' · TCP sequence '+flow.sequence+'.')),
      p(v4?'Allowing the warning on an isolated copy gives a matching quotation. Its cache falls to '+control.cache+' bytes.':
        'A separate copy gets a quotation with sequence 9999 instead of 1700. It ignores the unrelated warning. Its cache stays at '+control.cache+' bytes.')));
    prediction={prompt:'Why do the original large packets fail?',fields:[question('finding','Both directions',
      ['fits','The full packet fits'],['filtered-feedback','Too large. The warning is blocked'],
      ['uncorrelated-feedback','Too large. The warning quotes another flow'],['correlated-ptb','Too large. The correct warning gets back'])],
      sendLabel:'Check diagnosis',onSend:a=>act({type:'diagnose',finding:a['finding'] as Finding})};
  } else if(phase==='repair' && probes && setup) {
    const mss=setup.remedy==='MSS', header=v4?40:60;
    const min=mss?64:v4?104:1280, max=mss?1500-header:1500;
    body.push(p(v4?'The filter hides Fragmentation Needed. Neither sender learns the smaller limit.':
      'Each Packet Too Big matched its flow. Now try the repair in a new flow with an empty cache.'),
    p('The tunnel allows 1,476 inner IP bytes. '+(mss?'Reserve '+header+' for IP and TCP. Each offer limits what the other end sends back.':
      'Set each sender’s total inner IP limit, including the '+header+' bytes of IP and TCP headers.')),
    p('Send 64 and 1,460 data bytes each way. A separate path instrument also checks 1,280 and 1,476 inner IP bytes, independent of these settings.'));
    if(error) body.unshift(p(error));
    prediction={prompt:'Use whole bytes from '+min+' to '+max+' in this exercise.',
      fields:[{id:'first',label:mss?'First SYN offer':'Outward MTU'},{id:'second',label:mss?'SYN-ACK offer':'Return MTU'}],
      sendLabel:'Reopen and send outward',onSend:a=>{
        const limits=[a['first']!.trim(),a['second']!.trim()] as const;
        if(limits.some(s=>!/^\d+$/.test(s) || Number(s)<min || Number(s)>max)) {
          show(ctx,opener,v,installed,reopen,'Enter two whole byte counts from '+min+' to '+max+'. No trial ran.');
          return;
        }
        act({type:'test',limits:[Number(limits[0]),Number(limits[1])]});
      }};
  } else if(phase==='reverse' || phase==='cross') {
    body.push(...report(doc,legs.at(-1)!));
    if(phase==='reverse') body.push(p('One receipt cannot establish the return path.'),button('Test the return','reverse'));
    else if(state.canCross) body.push(button('Cross to W23 instruments','cross'));
    else body.push(p('W17 sample only. Open the northern portal with Gregory, then walk through W19, W20 and W22 to W23. Use the MSS caliper there to start a fresh paired trial.'));
    body.push(button('Restart measurements','retry'));
  } else if(phase==='review') {
    heading='W23 · Compare both journeys';
    body.push(p(state.report?.reason?'Some receipts are missing. Check which packets still exceed the roof.':
      'All four trips delivered both messages. Filing records the original warnings and the separate path measurements.'),
    ...legs.flatMap(leg=>report(doc,leg)),button(state.report?.reason?'Check failed trial':'File X6','file'),
    button('Restart measurements','retry'));
  } else if(phase==='failed') {
    body.push(p(advice[state.reason!]??'Check both receipts at each station and measure again.'),
      button('Retry the ticket','retry'));
    if(probes) body.push(baseline(doc,probes));
  } else if(phase==='proven' && proof) {
    heading='X6 verified · '+(proof.scope==='core'?'EW-E3 fieldwork':'Optional station');
    body.push(p(legs.length?'The Messenger has an even longer sequel in mind.':'Retained report. No fresh test ran.'),
      p('W17 and W23 · GRE inner MTU 1,476. Separate path probes of 1,280 and 1,476 IP bytes arrived both ways. The original IPv4 warning was filtered. The IPv6 warning reached its sender.'));
    if(proof.scope==='station') body.push(p('This optional record cannot supply EW-E3. Run fresh fieldwork for that ending.'),
      hallButton(doc,'Start EW-E3 fieldwork',reopen));
  }
  if(state.report?.leads.length) body.push(p('Layer 4 question · MSS limits TCP. A 1,500-byte IPv4 UDP control with DF still failed. How should its sender adapt? This lead grants no objective credit.'));
  if(phase!=='ready' && phase!=='proven') {
    history.push(fold(doc,'Changing the setup',p('Switching to IPv4 alone and back retires both sets of readings.'),
      button('Switch families and back','change')));
  }
  for(const leg of legs) {
    const visible=phase==='review' || ((phase==='reverse' || phase==='cross') && leg.family===family);
    history.push(fold(doc,leg.family+(visible?' · Original':' · Original and retest'),
      baseline(doc,leg.probes),...visible?[]:report(doc,leg)));
  }
  for(const item of stale) history.push(fold(doc,'Attempt '+item.attempt+' · stale · revision '+item.revision,
    ...item.probes?[baseline(doc,item.probes)]:[],...item.legs.flatMap(leg=>report(doc,leg))));
  present(ctx,opener,phase==='ready'?title:'X6 · GRE',heading,body,prediction,draft,history);
}

export function messengerDesk(ctx:GateContext,host:FieldworkHost,onFile:()=>void) {
  let visit:MessengerVisit|null=null, image=host.current();
  function open(opener:HTMLElement) {
    if(image!==host.current()) { visit?.dispose(); visit=null; image=host.current(); }
    const v=visit??=beginX6(host);
    if(!v) { ctx.error(()=>open(opener)); return; }
    function restart() {
      visit?.dispose();
      visit=beginX6(host);
      if(!visit || !visit.advance('retry',visit.state)) { ctx.error(()=>open(opener)); return; }
      open(opener);
    }
    show(ctx,opener,v,()=>{image=host.current();onFile();},restart);
  }
  return {open,dispose(){visit?.dispose();}};
}

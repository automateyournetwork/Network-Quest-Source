// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { atlasService, atlasStart } from '../../domain/network/harbor-service.ts';
import type { ServiceAction, ServiceVisit } from '../../state/wilderness/tickets/X7.ts';
import { pair, serviceSettings, type ServiceSample } from '../../state/wilderness/tickets/service-trial.ts';
import { preventHeldActivation } from '../../ui/accessibility.ts';
import { fold } from './crystal-records.ts';
import type { GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';

const names:Record<ServiceSample,string>={
  first:'First watch',second:'Second watch',working:'Working service',
  'missing-return':'Broken return link','missing-listener':'Missing listener record',
};
const advice:Record<string,string>={
  'first-match-denies':'The first matching rule wins. Line 20 stopped this request before it could reach the listener.',
  'listener-absent':'Line 20 permits the service port. Check the listener record at the destination.',
  'ping-insufficient-for-service':'Ping alone cannot tell you whether a service responded. Compare the TCP result.',
  'service-actually-available':'The service answered this time. A working service leaves no question to file.',
  'no-ping-round-trip':'The request reached the far shore. Without a reply here the round trip remains unverified.',
  'insufficient-listener-evidence':'The listener slip is missing. That leaves the cause unknown.',
};

function comparison(doc:Document) {
  const panels=[];
  for(const name of ['filter','absent','working'] as const) {
    const sample=atlasService(atlasStart(name));
    if(!sample) return paragraph(doc,'Atlas comparison unavailable. Continue with the two Waypost watches.');
    const {ordered,serviceRecord,listenerRecord,rttMs}=sample;
    const [echo,deny,permit]=ordered;
    panels.push([serviceRecord.result+' · '+(listenerRecord.listening?'listening':'no listener'),
      'Echo in '+rttMs+' ms · 10 permits Echo · 4 → '+echo!.hits+' hits',
      '20 denies '+deny!.dstPort+' · 2 → '+deny!.hits+' hits\n30 permits '+permit!.dstPort+' · 0 → '+permit!.hits+' hits']);
  }
  return fold(doc,'Atlas comparison · a different port',
    paragraph(doc,'A separate IPv4 example in the Atlas VRF. M at 192.0.2.31 received a ping reply from H at 198.51.100.7. At 10 ms M tried TCP from port 42000 to 40240. H supplied the listener status. Read each row as a new test.'),
    table(doc,'L · LG ingress · show ip access-lists · HARBOR-IN · 10 ms',['Service at M · listener at H','Ping at M · rule hits','First matching TCP rule'],panels),
    paragraph(doc,'The deny for 40241 misses 40240. Now check the permit counter and the listener slip separately.'));
}

function cards(doc:Document,state:ServiceVisit['state']) {
  const {src,srcPort,dst,dstPort}=pair;
  const p=(text:string)=>paragraph(doc,text);
  const readings:HTMLElement[]=[];
  for(const e of state.readings) switch(e.type) {
    case 'echo.arrived':readings.push(p('Layer 3 · ping · '+e.ms+' ms · Echo Request '+e.message.join('/')+' reached '+e.dst+
      ' via '+e.via+'. Identifier '+e.id+', sequence '+e.seq+'.'));break;
    case 'reply.received':readings.push(p(e.ms+' ms · Echo Reply '+e.message.join('/')+' via '+e.via+
      ' reached '+e.dst+'. Same identifier '+e.id+', sequence '+e.seq+' and payload “'+e.payload+'”.'));break;
    case 'reply.absent':readings.push(p(e.ms+' ms · No reply at '+e.at+'. The return link is down.'));break;
    case 'tcp.matched': {
      const {acl}=serviceSettings(state.setup!.sample);
      const hits=state.readings.filter(r=>r.type==='tcp.matched' || r.type==='echo.permitted').map(r=>r.seq);
      readings.push(table(doc,'Layer 3 · Waypost ingress · show ip access-lists · '+e.ms+' ms',
        ['Line','Match','Action · hits this watch'],
        acl.map(([line,action,protocol])=>[String(line),protocol==='icmp'?'ICMP Echo':protocol==='ip'?'Any IP':
          'TCP '+srcPort+' → '+dstPort,action+' · '+hits.filter(n=>n===line).length])),
        p('Lines 10 and 20 use this address pair. The first match in this extended access control list (ACL) decides.'));
      break;
    }
    case 'listener.observed':readings.push(p('Layer 4 · supplied records · '+e.ms+' ms · '+e.at+' · TCP '+e.port+
      (e.present===null?' · listener status unknown.':e.present?' · listener present.':' · no listener.')));break;
    case 'service.observed':readings.push(p(e.ms+' ms · '+src+' → '+dst+' · '+(e.requestReachedHost?
      'Request reached the host':'Request stopped before the host')+' · '+(e.available?'service answered.':'service failed.')));break;
  }
  return readings;
}

/** An optional W24 field visit. Only a fresh, complete filing changes
 * memory. Closing the reader leaves all current observations in place. */
export function harborStation(ctx:GateContext,visit:ServiceVisit,opener:HTMLElement,installed:()=>ServiceVisit|null) {
  const {doc}=ctx;
  const p=(words:string)=>paragraph(doc,words);
  let route:'home'|'loan'|null=null;
  function show() {
    const state=visit.state,{phase,setup,missing,proof,attempt,revision}=state;
    const page=doc.createElement('div');
    page.className='nq-gate-reader nq-harbor-reader';
    page.addEventListener('keydown',preventHeldActivation);
    function button(title:string,action:ServiceAction) {
      return hallButton(doc,title,()=>{
        if(!page.isConnected || !opener.isConnected || visit.state!==state) return;
        const next=visit.advance(action,state);
        if(!next) {
          ctx.close();
          ctx.say('No question filed. Check your visit and access, then try the Quartermaster again.');
          return;
        }
        if(!proof && next.proof) {
          const fresh=installed();
          if(!fresh) {
            ctx.close();
            ctx.say('X7 filed. Return to the Quartermaster to check your log.');
            return;
          }
          visit=fresh;
        }
        route=null;
        show();
      });
    }
    if(phase==='ready') {
      const heading=doc.createElement('h3');
      heading.textContent='The Kingdom That Answers But Never Speaks';
      page.append(heading,p('“I rang the palace bell,” says Echo. “The bell rang back. The soup I ordered is still missing.”'),
        p('Optional · Compare a ping with the gate rules and a service slip. The Quartermaster files one Layer 4 question. It gives no Layer 3 credit or Invitation.'));
      if(proof) page.append(p('Practice only. Your filed finding stays in the log.'));
      if(!route) {
        for(const key of ['loan','home'] as const) page.append(hallButton(doc,key==='loan'?'Use loan station':'Use harbor terminal',()=>{
          if(!page.isConnected || visit.state!==state) return;
          route=key;
          show();
        }));
        page.append(p('Both use the same W24 records. The loan needs no earlier journey.'));
      } else {
        const watch=(sample:ServiceSample)=>button(names[sample],{type:'start',route:route!,sample});
        page.append(p('Each watch has a different report from Waypost. Either can open a question.'),
          watch('first'),watch('second'),p('Optional controls · Compare a working service or incomplete evidence.'),
          watch('working'),watch('missing-return'),watch('missing-listener'));
      }
    } else if(phase==='proven') {
      const filed=proof?.fields['service']==='denied'?'Access list line 20 denied the service port.':'The port had no listener.';
      const match=state.readings.find(r=>r.type==='tcp.matched');
      if(match) page.append(p('Practice complete. '+(!match.permit?
        'Line 20 denied this request.':'The port had no listener on this watch.')+' Your original question stays filed.'));
      page.append(p('Filed with the Quartermaster · Layer 4 question · '+filed),
        p('How can we tell whether a service is ready? The ping verified a round trip. Your letter and hearing are separate.'),
        button('Practice another watch','retry'));
    } else if(setup) {
      const {src,dst,srcPort,dstPort}=pair;
      page.append(p('W24 · '+(setup.route==='loan'?'Loan station':'Harbor terminal')+' · '+names[setup.sample]+
        ' · Attempt '+attempt+' · Revision '+revision),
        p('Waypost · IPv4 · default VRF · '+src+' port '+srcPort+' → '+dst+' port '+dstPort+
          '. The service uses TCP. The ping uses ICMP. Times belong to this recording.'));
      if(phase==='failed') page.append(p(advice[state.reason!]!),button('Try again','retry'));
      page.append(...cards(doc,state));
      if(!missing.includes('rules')) page.append(fold(doc,'Waypost · address translations',
        p('IPv4 · default VRF · 4 ms · show ip nat translations · No entries. This exercise uses no address translation.')));
      if(phase==='read') {
        page.append(p('Read all three records from this watch before filing.'));
        for(const which of missing) page.append(button({ping:'Run ping',rules:'Read access list',desk:'Check service record'}[which],which));
      } else if(phase==='compare') {
        page.append(p('Which finding do the records support?'+(proof?' Practice only. Your original question stays filed.':'')),
          button(proof?'Test a denial':'File a denial',{type:'file',finding:'denied'}),
          button(proof?'Test an absent listener':'File an absent listener',{type:'file',finding:'closed'}),
          button('Claim the service worked',{type:'file',finding:'healthy'}));
      }
      if(phase!=='failed') page.append(button('Change the return route and restore it','change'),button('Try again','retry'));
    }
    if(state.stale.length) page.append(fold(doc,'Earlier watches · stale',
      ...state.stale.map(t=>p('Attempt '+t.attempt+' · Revision '+t.revision+' · '+(t.setup?names[t.setup.sample]:'Filed watch')+
        ' · '+(advice[t.reason!]??(t.reason==='change'?'Route changed twice.':'Retry.'))))));
    page.append(fold(doc,'What does a listener do?',
      p('A listener is a program waiting for requests at a port. A ping asks the host to echo a message. The host can answer even when the program is missing or a rule blocks the service.')),
      comparison(doc));
    ctx.open('X7 · W24',page,opener);
  }
  show();
}

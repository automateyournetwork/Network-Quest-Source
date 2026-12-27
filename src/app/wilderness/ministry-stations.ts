// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { ritaStart, runPolicyTrial, type PolicyResult, type Village } from '../../domain/network/policy.ts';
import type { PolicyRoute } from '../../domain/network/policy-packet.ts';
import { desk, question, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { checks, comparisons, denyTag, modes, relay, request, reverse, relayGuide } from './ministry-reader.ts';
import { aclCards, feedback, libraryReport, packets, sources } from './ministry-records.ts';
import { passportEdit, passportOffice } from './ministry-practice.ts';
import { practiceButton } from './practice.ts';
import type { Compact, MinistryVisit } from './ministry-visit.ts';

const heading = 'Optional · W15 · IPv4 · Virtual time · No field credit';
type Site = 'passport'|'quill'|'polly'|'rita'|'villages';
export function station(ctx:GateContext,opener:HTMLElement,visit:MinistryVisit,site:Site) {
  const { doc } = ctx, { accord } = visit;
  const p = (text:string) => paragraph(doc,text);
  const button = (label:string,action:()=>void) => hallButton(doc,label,action);
  const menu = () => station(ctx,opener,visit,site);
  function result(title:string,retry:()=>void,r:PolicyResult,summary:string,...records:HTMLElement[]) {
    if (r.outcome==='authoring-error' || r.residual.newProof) { ctx.error(retry); return; }
    const again = [button('Try again',retry)];
    if (site==='passport' || site==='rita' && !accord) again.push(button('Other exercises',menu));
    desk(ctx,opener,title,heading,[p((r.outcome==='accepted'?'Prediction matched. ':'Check your prediction. ')+summary),...again,...records]);
  }

  function mill() {
    const title = 'Passport office · the sequence comb';
    desk(ctx,opener,title,heading,[p(request),p('Scroll denies 10.1.1.0/24 to the library at line 10, then permits this exact request at 20. '
      + 'Renumber to 100 and 110. Only the first matching line decides. Try moving a line or keep the new numbers.')],{
      prompt:'Give both villages the resulting order. Each already has its library route.',
      fields:[question('move','After renumbering',['none','Keep 100 and 110'],['permit','Move permit 110 to 90'],['deny','Move deny 100 to 120']),
        question('predict','Which line wins?','permit','deny')],sendLabel:'Stamp the passports',onSend:r=>{
        // An unsigned visitor can test the packet side alone. No relay or signature is used.
        const { edit,trace } = passportEdit(accord ?? 'Link-State',r['move'] as 'permit'|'deny'|'none',r['predict'] as 'permit'|'deny');
        if (trace.outcome!=='observed') {ctx.error(mill); return;}
        const rows = edit.events.filter(e=>e.type==='acl.checked').map((e,i)=>[
          ['Original','Renumbered','Moved'][i]!,e.atMs+' ms · '+e['seq'],String(e['verdict'])]);
        result(title,mill,edit,'Renumbering keeps the order. Moving either line across the other changes the first match.',
          table(doc,'Scroll · counters reset at each edit',['Edit','First match','Decision'],rows),
          p('Veronica copies this final order onto lines 10 and 20 of both village lists. The packet clock restarts.'),
          ...libraryReport(doc,trace));
      }});
  }
  const ranges = 'Cisco IPv4 profile · Standard 1–99 or 1300–1999. Extended 100–199 or 2000–2699. Names follow the same matching rules.';
  function numbers() {
    const title = 'Passport office · number slips', ids = [99,200,2000];
    desk(ctx,opener,title,heading,[p(ranges)],{prompt:'Sort the slips by list type.',sendLabel:'Sort the slips',
      fields:ids.map(n=>question(String(n),'Number '+n,'standard','extended',['outside','Outside these ranges'])),
      onSend:r=>{
        const trial = runPolicyTrial('Passport',{identifiers:ids},{type:'classify',
          ipv4AclTypes:ids.map(n=>r[n] as 'standard'|'extended'|'outside')});
        result(title,numbers,trial,ranges,...trial.events.filter(e=>e.type==='number.classified').map(e=>p(e['number']+' · '+e['style'])));
      }});
  }
  function compare() {
    const title = 'Passport office · source stencil';
    const options:[string,string][] = [['source','All except the changed source address'],['full','Original only']];
    desk(ctx,opener,title,heading,[p(request),p(ranges),
      p('Try the original, then change just one field per probe. A standard permit checks only the source address. An extended permit checks all five fields here. Unmatched probes meet the implicit deny.')],{
      prompt:'Which probes pass?',sendLabel:'Check six travellers',fields:[
        question('pair','Lists in RED',['named','Quay and Library'],['low','1 and 100'],['high','99 and 199'],
          ['expanded-low','1300 and 2000'],['expanded-high','1999 and 2699']),
        question('standard','Standard permit',...options),question('extended','Extended permit',...options)],
      onSend:r=>{
        const permit = (key:string)=>r[key]==='source' ? ['base','dst','protocol','sport','dport'] as const : ['base'] as const;
        const trial = runPolicyTrial('Passport',{form:r['pair']},{type:'compare-lists',permit:{ standard:permit('standard'),extended:permit('extended') }});
        const labels:Record<string,string> = {base:'Original',src:'Source address',dst:'Destination address',protocol:'Protocol',sport:'Source port',dport:'Destination port'};
        const decisions = trial.events.filter(e=>e.type==='acl.checked');
        result(title,compare,trial,'Only the extended permit here checks both addresses, protocol and ports.',
          table(doc,'First match or implicit deny',['Change','Standard','Extended'],decisions.slice(0,6).map((e,i)=>[
            labels[String(e['packet'])]!,String(e['verdict']),String(decisions[6+i]!['verdict'])])),...aclCards(doc,trial.events));
      }});
  }
  function place() {
    const title = 'Passport office · two branches';
    desk(ctx,opener,title,heading,[p('Gate forks to Library and Archive. Block this borrower’s library request as early as possible while preserving Archive. '
      + 'The standard deny matches the borrower everywhere. The extended deny matches just the library request. Both lists then permit the rest.')],{
      prompt:'Where would you place each list on its own?',fields:[question('standard','Standard','Gate','Library'),
        question('extended','Extended','Gate','Library')],sendLabel:'Check both branches',onSend:r=>{
        const trial = runPolicyTrial('Place',{options:['Gate','Library']},{type:'place',
          standard:r['standard'] as 'Gate'|'Library',extended:r['extended'] as 'Gate'|'Library'});
        result(title,place,trial,'Here the standard filter belongs near the destination and the extended filter near the source.',
          table(doc,'Two independent filters',['List','Branch','Path and outcome'],trial.events.filter(e=>e.type==='placement.path')
            .map(e=>[String(e['style']),String(e['packet']),(e['visited'] as string[]).join(' → ')+' · '+e['verdict']])));
      }});
  }
  function quill() {
    const title = 'Quill · unicast reverse path forwarding';
    desk(ctx,opener,title,heading,[p(reverse)],{prompt:'Test four independent return tables for the same source.',
      fields:[...checks,question('default','Only a default route on River',...comparisons),question('absent','No route at all',...comparisons)],
      sendLabel:'Test four tables',onSend:r=>{
        const trial = runPolicyTrial('Quill',{samples:['same','asymmetric','default','absent'],priorProof:false},{type:'compare',
          strictThenLoose:{same:modes(r['same']),asymmetric:modes(r['asymmetric']),default:modes(r['default']),absent:modes(r['absent'])}});
        result(title,quill,trial,'The Hill /32 wins over River’s /24. A default by itself fails both checks in this profile.',sources(doc,trial));
      }});
  }
  function polly() {
    const title = 'Polly · policy-based routing';
    const hops = ['198.51.100.2','198.51.100.3',['drop','Drop']] satisfies (string|[string,string])[];
    desk(ctx,opener,title,heading,[p('In RED, Lane applies policy-based routing (PBR) to 10.1.1.10 only. Send it via 198.51.100.3. '
      + 'The ordinary route to 192.0.2.0/24 goes via 198.51.100.2. Both are adjacent on Canal, 198.51.100.0/29.')],{
      prompt:'Two sources send to 192.0.2.70. Predict the next hops.',
      fields:[question('chosen','From 10.1.1.10',...hops),question('other','From 10.1.1.11',...hops)],sendLabel:'Follow both packets',onSend:r=>{
        const trial = runPolicyTrial('Polly',{vrf:'RED',probeOrder:['chosen','other']},{type:'trace',
          nextHops:['chosen','other'].map(id=>r[id]==='drop'?null:r[id] as '198.51.100.2'|'198.51.100.3')});
        result(title,polly,trial,'The second source misses Polly’s map. Its ordinary destination route still works.',
          table(doc,'RED · resolved neighbours',['Source','Via','Link'],trial.events.filter(e=>e.type==='next-hop.resolved')
            .map(e=>[e['leg']==='chosen'?'10.1.1.10':'10.1.1.11',String(e['nextHop']),String(e['link'])])),...packets(doc,trial.events));
      }});
  }
  function rita(compact:Compact) {
    const title = 'Rita · the feedback pulley';
    const retry = ()=>rita(compact);
    desk(ctx,opener,title,heading,[p(accord ? relayGuide(compact) : 'Unsigned rehearsal only. '+relayGuide(compact))],{
      prompt:'Will East offer the copy back?',fields:[...relay(compact),question('offer','Return offer',['yes','Yes'],['no','No'])],
      sendLabel:'Turn the pulley',onSend:r=>{
        const start = ritaStart(compact,r['mark']==='yes'?ritaStart(compact).setTag:null,denyTag(r['deny']));
        const trial = runPolicyTrial('Rita',start,{type:'predict-feedback',source:r['source'] as 'OSPF'|'EIGRP',offeredToOrigin:r['offer']==='yes'});
        result(title,retry,trial,'A tag needs a matching filter. The pulley stops at the offer decision. A later loop is unproven.',feedback(doc,trial));
      }});
  }
  function drawer(vrf:Village) {
    const {reading} = visit.state;
    const routes = (reading?.residual['fib'] as Record<Village,PolicyRoute[]>|undefined)?.[vrf];
    desk(ctx,opener,'Veronica’s bureau',heading,[table(doc,vrf+' · '+(routes ? 'Current attempt' : 'Launch example'),['VRF','Installed prefix','Exit'],
      routes?.map(row=>[vrf,row.prefix,row.link]) ?? [[vrf,'10.1.1.0/24',vrf==='RED'?'Rose':'Bell']]),
      p('Only the SHARED host route can cross into a village. The connected networks stay separate.'),button('Open the other drawer',()=>drawer(vrf==='RED'?'BLUE':'RED'))]);
  }
  switch (site) {
    case 'villages': return desk(ctx,opener,'Veronica’s bureau',heading,[p(request),button('Open RED',()=>drawer('RED')),button('Open BLUE',()=>drawer('BLUE'))]);
    case 'passport': return desk(ctx,opener,'Passport office',heading,[practiceButton(ctx,opener,'W15',()=>passportOffice(accord)),
      p('Adjust the stamping belt, then follow the books home. Leave any time.'),
      button('Move a rule',mill),button('Compare two lists',compare),button('Sort list numbers',numbers),button('Place the filters',place)]);
    case 'quill': return quill();
    case 'polly': return polly();
    case 'rita': return accord ? rita(accord) : desk(ctx,opener,'Rita · unsigned rehearsal',heading,
      [p('Try either example without signing. Sign at W09 to work at the library.'),button('Practise Link-State',()=>rita('Link-State')),button('Practise DUAL',()=>rita('DUAL'))]);
  }
}

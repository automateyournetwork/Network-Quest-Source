// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { ritaStart, type PolicyResult, type Village } from '../../domain/network/policy.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { fold } from './bazaar-reader.ts';
import { desk, question, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { feedback, libraryReport, returned, sources } from './ministry-records.ts';
import type { Compact, MinistryAction, MinistryVisit } from './ministry-visit.ts';

const drafts = new WeakMap<MinistryVisit['state'],Map<string,string>>();
export const title = 'The Two Villages With the Same Address';
export const request = 'Each borrower sends the same UDP request from 10.1.1.10 port 51000 to the shared library at 192.0.2.50 port 41015.';
export const reverse = 'Quill checks the source 10.8.1.7 on arrival at River in RED. Strict uRPF needs the best route back via River. '
  + 'Loose uRPF accepts another interface. This desk excludes the default route in both modes.';
export const comparisons = [
  ['both','Pass both'],['loose','Pass loose only'],['strict','Pass strict only'],['neither','Drop both'],
] satisfies [string,string][];
export const modes = (v:string|undefined) => [v === 'both' || v === 'strict',v === 'both' || v === 'loose'] as const;
export const checks = [
  question('same','River has 10.8.1.0/24',...comparisons),
  question('asymmetric','Keep River and add 10.8.1.7/32 on Hill',...comparisons),
];
export const relay = (accord:Compact) => [
  question('source','Which protocol sends the route from West?','OSPF','EIGRP'),
  question('mark','West on export',['yes','Add tag '+ritaStart(accord).setTag],['no','Leave unmarked']),
  question('deny','East on return',['none','No filter'],['77','Deny tag 77'],['88','Deny tag 88']),
];
export const denyTag = (value:string|undefined) => value==='77' ? 77 : value==='88' ? 88 : null;
export function relayGuide(accord:Compact) {
  return 'Rita carries 198.51.100.128/26 from one routing protocol into the other. Your ' + accord +
    ' Accord governs West. Link-State uses OSPF with tag 77. DUAL uses EIGRP with 88. East selects the copy. Only a matching deny stops it going back.';
}

function reason(reading:PolicyResult) {
  switch (reading.events.at(-1)?.['reason']) {
    case 'keep-both-tables': return 'Both connected networks have the same house numbers. Give each its own table.';
    case 'permit-shadowed': return 'The broad deny catches the library request before the narrow permit. Check the rule counters.';
    case 'RED-missing-route': return 'RED has no route to the library. Check which drawers received the host route.';
    case 'BLUE-missing-route': return 'BLUE has no route to the library. Check which drawers received the host route.';
    case 'ambiguous-local-tuple': return 'Both books arrived, but the same local address and port appear twice. Compare the global endpoints.';
    case 'reply-prediction': return 'Compare the delivery order with the two requests. Each reply follows its own binding.';
    case 'wrong-accord-source': return 'West used the signed backbone. Check the source of the exported route at West.';
    case 'return-not-blocked': return 'East offered the route back. Check both the mark applied at West and the filter at East.';
    default: return 'Look up the source first. Strict checks the best return interface. Loose needs a qualifying route.';
  }
}

export function caption(visit:MinistryVisit) {
  const { phase,reading,fields } = visit.state;
  switch (phase) {
    case 'unsigned': return 'Two queues wait for the same library. Practise at the passport office or sign an Accord at the Observatory (W09) for O15.';
    case 'ready': return '“Both borrowers live at number ten,” sighs Veronica. “And both insist the other one has my book.” Use the library.';
    case 'plan': return 'Keep the borrowers apart while letting them reach one library. Predict which replies will come home.';
    case 'relay': return (returned(reading).length === 2 ? 'Both borrowers have books.' : 'Some books are missing.')
      + ' Inspect the returns, then test Quill’s sources and Rita’s route.';
    case 'failed': return 'Check your prediction. ' + reason(reading!);
    case 'compare': return 'Both books returned. Quill’s checks agree and East stopped the tagged route. File both returns with Veronica.';
    case 'proven': return 'O15 verified · Both villages have their books. Rita stopped the ' + fields!['redistribute'] +
      ' route from coming back with tag ' + fields!['tag'] + '.';
  }
}

export function openMinistry(ctx:GateContext,opener:HTMLElement,visit:MinistryVisit,refresh:()=>void,look:boolean) {
  const {doc} = ctx, {state,accord} = visit;
  const {phase,attempt,fields,reading} = state;
  const parts:HTMLElement[] = [paragraph(doc,caption(visit))];
  function act(action:MinistryAction) {
    if (visit.state !== state) return;
    if (!visit.advance(action,state)) {
      ctx.close();
      ctx.say('The Ministry could not verify this visit. No report was added. Return for fresh readings.');
      return;
    }
    refresh();
    ctx.say(caption(visit));
    if (action === 'retry') ctx.close();
    else openMinistry(ctx,opener,visit,refresh,false);
  }
  function button(label:string,action:MinistryAction) {
    if (!look) parts.push(hallButton(doc,label,()=>act(action)));
  }
  let prediction:Prediction|undefined;
  if (phase==='ready' || phase==='unsigned' || phase==='plan') {
    parts.push(paragraph(doc,request),table(doc,'Twin village bureau · launch · 0 ms',['VRF · door','Installed route','Inside global pool'],
      [['RED · Rose','10.1.1.0/24','203.0.113.20 port 1024'],['BLUE · Bell','10.1.1.0/24','203.0.113.21 port 1024'],
       ['SHARED · Stacks','192.0.2.0/24 and 192.0.2.50/32','No outside translation']]),
      paragraph(doc,'A VRF keeps a separate routing table. A route leak copies just the library host route here. Natalie translates the inside address and port (NAT/PAT) for each request. The library replies in request order.'));
    if (phase==='ready') button('Read both requests','inspect');
  }
  if (phase==='plan') {
    parts.push(paragraph(doc,'The incoming access list (ACL) stops at its first match. It currently denies all village traffic to the library before permitting the exact request. Everything unmatched is denied.'));
    const sets:[string,string][] = [['RED','RED only'],['both','Both villages'],['BLUE','BLUE only'],['none','Neither']];
    prediction = {prompt:'Repair both drawers. Both requests go out before the first reply.',fields:[
      question('tables','Connected networks',['merge','Merge both tables'],['separate','Keep separate VRFs']),
      question('imports','Import 192.0.2.50/32 from SHARED into',...sets),
      question('acl','First rule at Rose and Bell',['deny-first','Deny the whole village to the library'],['permit-first','Permit the exact UDP request']),
      question('form','Extended lists · same rules',['named','RosePass and BellPass'],['numbered','100 and 2000']),
      question('first','Send first','RED','BLUE'),
      question('replies','Who gets a reply?',...sets),
      question('key','How does Natalie find the return row?',['local','Inside local address and port'],
        ['globals','Protocol, inside global and outside global endpoints']),
    ],sendLabel:'Send both requests',onSend:r=>{
      const order:Village[] = r['first']==='RED' ? ['RED','BLUE'] : ['BLUE','RED'];
      const selected = (key:string) => order.filter(v=>r[key]==='both' || r[key]===v);
      act({type:'prepare',form:r['form']==='named'?'named':'numbered',predictReplies:selected('replies'),
        plan:{type:'trace-library',keepTablesSeparate:r['tables']==='separate',importLibrary:selected('imports'),testOrder:order,
          aclOrder:r['acl']==='permit-first'?'permit-first':'deny-first',
          identifyReturnBy:r['key']==='globals'?['protocol','insideGlobal','outsideGlobal']:['insideLocal']}});
    }};
  }
  if (phase==='failed') button('Start a fresh attempt','retry');
  if (phase==='compare') button('File both returns','file');
  if (fields) parts.push(paragraph(doc,(reading?'Filed':'Retained') + ' report · ' + (fields['replies'] as string[]).join(' then ') +
    '. Exact permit first. Return by protocol and both global endpoints. With Hill present, strict dropped and loose passed.'));
  function records(r:PolicyResult) {
    const cards = libraryReport(doc,r);
    return r.residual['relayRan'] ? [feedback(doc,r),sources(doc,r),...cards] : cards;
  }
  if (reading) {
    if (fields) parts.push(fold(doc,'Review this attempt',...records(reading)));
    else parts.push(...records(reading));
  }
  if (phase==='relay' && accord) {
    parts.push(paragraph(doc,reverse),paragraph(doc,relayGuide(accord)));
    prediction = {prompt:'Predict strict and loose checks. Stop Rita’s route from returning to its origin.',
      fields:[...checks,...relay(accord)],sendLabel:'Check the return policy',onSend:r=>act({ type:'relay',
        compareReverse:{same:modes(r['same']),asymmetric:modes(r['asymmetric'])},redistribute:r['source']==='OSPF'?'OSPF':'EIGRP',
        tag:r['mark']==='yes',denyTag:denyTag(r['deny']) })};
  }
  for (const old of state.stale) if (old.reading) parts.push(fold(doc,'Attempt '+old.attempt+' · stale',
    paragraph(doc,reason(old.reading)),...records(old.reading)));
  if (prediction && !drafts.has(state)) drafts.set(state,new Map());
  desk(ctx,opener,title,'W15 · '+(accord ?? 'Unsigned')+' · Attempt '+attempt+' · IPv4 · Layer 3 · Virtual time',
    parts,look ? undefined : prediction,drafts.get(state));
}

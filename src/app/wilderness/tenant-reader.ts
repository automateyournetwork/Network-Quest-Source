// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { TenantVisit } from '../../state/wilderness/tickets/X4.ts';
import type { Intervention, TenantEvent } from '../../state/wilderness/tickets/tenant-trial.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { desk, question, replay, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';

const advice:Record<string,string> = {
  'ping-is-not-tenant-delivery':'The tunnel endpoints can exchange pings, but their VLAN 50 mappings still disagree. Match either end to the other.',
  'l2-vni-still-mismatched':'The VLAN 50 mappings still disagree. Reapplying RED cannot align the two Layer 2 VNIs.',
  'no-routed-receipt':'No routed reply. The bridge works. Check which end lacks the RED association for the routed service.',
  'underlay-unavailable':'The underlay is down. Recheck the path before testing the tenant.',
};
const instruments = {
  path:'Layer 3 · underlay ping',overlay:'Layer 2 · VLAN 50 bridge',tenant:'Layer 3 · RED route table',client:'Layer 3 · RED receipt',
};
function reading(e:TenantEvent) {
  switch (e.type) {
    case 'ping.result': return 'Default VRF · '+e['source']+' → '+e['target']+(e['reply']?' and back.':' · no reply.');
    case 'mapping.shown': return 'VLAN 50 · West '+e['west']+' · East '+e['east']+'.';
    case 'association.shown': return 'RED Layer 3 VNI · West '+e['west']+' · East '+(e['east']??'missing')+'.';
    case 'vxlan.sent': return 'West → East · UDP '+e['udp']+', VNI '+e['vni']+', '+e['ipBytes']+' IP bytes.';
    case 'vxlan.dropped': return 'East drops unknown Layer 2 VNI '+e['vni']+'.';
    case 'association.unchanged': return 'East already has RED on '+e['east']+'.';
    case 'mapping.unchanged': return 'Both VLAN 50 mappings already agree.';
    case 'configuration.changed': return e['field']+' → '+e['value']+'. Readings through revision '+e['staleThrough']+' are stale.';
    case 'bridge.received': return 'B receives the frame in VLAN '+e['vid']+'.';
    case 'bridge.reply': return 'A receives the bridge reply on VNI '+e['vni']+'.';
    case 'route.lookup': case 'return.lookup': return e['at']+' looks up '+e['destination']+' in RED. VNI '+e['l3Vni']+'.';
    case 'ip-vrf.unavailable': return 'East cannot deliver to RED. Missing association for '+e['vni']+'.';
    case 'ip.received': return 'C receives the routed probe on VLAN '+e['vid']+'.';
    case 'ip.reply': return 'A receives the RED reply on VLAN '+e['vid']+'.';
    case 'ticket.verified': return 'Fresh replies verified at W18.';
    case 'ticket.refused': return advice[String(e['reason'])]!;
    default: return 'Check the underlay.';
  }
}

const drafts = new WeakMap<TenantVisit['state'],Map<string,string>>();
const title = 'The Mysterious Missing Tenant';
export function openTenant(ctx:GateContext,opener:HTMLElement,visit:TenantVisit,refresh:()=>void,reopen:()=>TenantVisit|null,
  expressOpen:boolean,route?:'visit'|'loan') {
  const { doc } = ctx, { state } = visit;
  const { phase,attempt,revision,station,proof,events } = state;
  const p = (s:string)=>paragraph(doc,s);
  const parts:HTMLElement[] = [];
  const draft = drafts.get(state) ?? new Map<string,string>();
  drafts.set(state,draft);
  let prompt:Prediction|undefined;
  const refuse = () => {
    ctx.close();
    ctx.say('The ticket could not be verified. No proof was added. Return to Veronica to check the current record.');
  };
  const act = (action:Parameters<TenantVisit['advance']>[0]) => {
    if (state !== visit.state) return;
    if (!visit.advance(action,state)) { refuse(); return; }
    refresh();
    const next = visit.state;
    if (next.phase==='proven') ctx.say('X4 verified. Veronica rings the bell for the returning reply.');
    if (next.reason) ctx.say(advice[next.reason]!);
    openTenant(ctx,opener,visit,refresh,reopen,expressOpen);
  };
  const button = (label:string,press:()=>void) => parts.push(hallButton(doc,label,press));
  if (proof) parts.push(p('X4 verified · Filed at W18 · VLAN 50 on VNI '+proof.fields['eastVni']+
    '. Further tests leave this report intact.'));
  if (phase==='ready' && !route) {
    parts.push(p('Veronica’s tenant has vanished. Choose a private return along W17 to the Ministry at W15, or run identical instruments on loan here. Both return the result to W18. Leave at any time.'));
    for (const choice of ['visit','loan'] as const) button(choice==='visit'?'Visit W15':'Borrow at W18',()=>
      openTenant(ctx,opener,visit,refresh,reopen,expressOpen,choice));
  } else if (phase==='ready' && route) {
    parts.push(p('Choose a fresh case for the '+(route==='visit'?'W15 Ministry desk':'W18 loan desk')+'.'));
    button('Compare the bridge',()=>act({ type:'inspect',route,service:'bridged' }));
    button('Compare routing',()=>act({ type:'inspect',route,service:'routed' }));
  }
  if (station) {
    const routed = station.service==='routed';
    const location = station.route==='visit'?'W15 · Ministry via W17':'W18 · Loan';
    parts.push(p(location+' · '+(routed?'Bridge A–B and route A–C in RED. Check the return lookup and A’s receipt.':'Bridge A–B in VLAN 50. A needs a reply.')+
      ' West A 10.50.0.10 · East B 10.50.0.11 · East C 10.51.0.11 in VLAN 51. Global service identifiers, no translation. The IPv4 underlay has MTU 1550.'));
    if (phase==='repair') prompt = {
      prompt:'Which single edit will bring the reply back to A?',
      fields:[question('intervention','Proposed change',
        ['east','Set East VLAN 50 to the West VNI'],['west','Set West VLAN 50 to the East VNI'],
        ['vrf','Associate East RED with Layer 3 VNI 50000'],['none','Keep the settings and rely on the existing test'])],
      sendLabel:'Test the repair',
      onSend:a=>act({ type:'test',intervention:a['intervention']==='none'?null:a['intervention'] as Intervention }),
    };
    if (phase==='read') {
      parts.push(p('Read each instrument in any order. An absent receipt is a finding too.'));
      for (const observer of state.missing) button('Read '+observer,()=>act({ type:'read',observer }));
    }
    if (phase==='compare') {
      parts.push(p('Bring the observations back to W18 for verification. A missing reply leaves the ticket open.'));
      if (expressOpen && !proof) parts.push(p('Filing X4 retires the unfiled Express test. Run it again with Montgomery.'));
      button('File X4',()=>act('file'));
      button('Withdraw and restore the route',()=>act('change'));
    }
    if (phase==='failed') {
      parts.push(p(advice[state.reason!]!));
      button('Retry X4',()=>act('retry'));
    }
    if (events.length) {
      const steps = events.map(e=>[e.ms+' ms',e.observer?instruments[e.observer]:'W18 · desk',reading(e)]);
      parts.push(table(doc,'IPv4 · '+location+' · Virtual time',['Time','Instrument','Result'],steps),
        replay(doc,events.map(reading),'Read the full trace'));
    }
  }
  if (phase==='proven') button('Try another case',()=>{
    const next = reopen();
    if (!next || !next.advance('retry',next.state)) { refuse(); return; }
    openTenant(ctx,opener,next,refresh,reopen,expressOpen);
  });
  for (const old of state.stale) if (old.events.length) {
    const fold = doc.createElement('details'), heading = doc.createElement('summary');
    heading.textContent = 'Attempt '+old.attempt+' · stale · revision '+old.revision;
    fold.append(heading,...old.events.map(e=>p(e.ms+' ms · '+reading(e))));
    parts.push(fold);
  }
  desk(ctx,opener,title,'Optional X4 · Attempt '+attempt+' · Revision '+revision,parts,prompt,draft);
}

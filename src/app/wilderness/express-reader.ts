// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { expressStart, expressVpnv4, runMplsTrial, type ExpressEvent, type ExpressPrediction } from '../../domain/network/mpls.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { desk, question, replay, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import type { Dispatch, ExpressVisit } from './express-visit.ts';

type State = ExpressVisit['state'];
const drafts = new WeakMap<State,Map<string,string>>();
const advice:Record<string,string> = {
  'RD-distinguishes-overlap':'Read the VPNv4 keys. The route distinguisher (RD) makes the same prefix distinct.',
  'RD-does-not-authorize-import':'The RD names a route. W checks route targets (RTs) to admit it.',
  'transit-uses-label':'Pine reads the top label. The same inner address travels on both trains.',
  'label-operation-order':'Follow the four forwarding cards in travel order. Ridge takes off the transport label before E reads the service.',
  'customer-label-still-present':'Ridge removes just the top label. E still needs the service label to pick the village.',
  'wrong-Ethernet-header':'The entire inner Ethernet frame rides inside VXLAN. Outer Ethernet sits outside the IP MTU.',
  'wrong-IP-envelope':'Start with the inner Ethernet frame. Wrap it in VXLAN, then UDP, then IPv4.',
  'wrong-wire-overhead':'Count the four added headers, including outer Ethernet, for the wire overhead.',
  'wrong-IP-MTU':'The IP limit covers the full inner frame and three wrappers. Exclude outer Ethernet.',
};
const routeKey = (key:string) => key.replace('|',' · prefix ');
function observation(e:ExpressEvent):string {
  switch (e.type) {
    case 'vpn.distinguished': return 'E advertises distinct keys · '+e.vpnv4.map(routeKey).join(' and ')+'.';
    case 'imports.preview': case 'imports.installed': return 'W · '+(e.type==='imports.preview'?'Proposed':'Installed by RT')+
      ' · RED '+(e.RED.map(routeKey).join(', ')||'empty')+' · BLUE '+(e.BLUE.map(routeKey).join(', ')||'empty')+'.';
    case 'proposal.refused': return e.vrf+(e.reason==='missing-import'?' has no route. Select at least one matching target.'
      :' would import a foreign route · '+routeKey(e.foreignKey)+'. Remove that village’s targets.')+' Neither table changed.';
    case 'vpn.lookup': return 'W · '+e.vrf+' · '+e.destination+' matches '+e.prefix+' via '+e.via+' · service '+e.serviceLabel+
      '. Inner IPv4 TTL '+e.ipTtl+', checksum '+e.ipChecksum+'.';
    case 'labels.pushed': case 'label.swapped': case 'transport.popped': {
      const move = e.type==='labels.pushed' ? 'Push '+e.pushOrder.join(' then '): e.type==='label.swapped'
        ? 'Swap '+e.inLabel+' by top label':'PHP · implicit null '+e.advertised+' signals pop of '+e.inLabel;
      return e.at+' · '+move+'. Stack now '+e.stack.map(row=>row.join(' / ')).join(' → ')+'.';
    }
    case 'service.popped': return 'E · Pop service '+e.inLabel+' → '+e.vrf+'. Stack empty.';
    case 'village.reached': return e.vrf+' received at '+e.port+' · '+e.destination+' · IPv4 TTL '+e.ipTtl+', checksum '+e.ipChecksum+'.';
    case 'vxlan.measured': return 'Separate VXLAN bench · Wire adds '+e.wireAddends.join(' + ')+' = '+e.overhead+
      ' bytes. IP MTU needs '+e.ipAddends.join(' + ')+' = '+e.minimumIpMtu+' bytes. Outer frame '+e.outerFrameNoFcs+' bytes without FCS.';
    case 'prediction.missed': return advice[e.reason] ?? 'Check the measured trace.';
    case 'express.proved': return 'Both customers delivered separately. Both size predictions match.';
    default: return 'Read the provider tables.';
  }
}

export function expressCaption({phase,events}:State) {
  switch (phase) {
    case 'ready': return 'Two trunks for number ten. Two villages with the same address. Use Montgomery to send each customer home.';
    case 'failed': return observation(events.at(-1)!)+' Retry with Montgomery.';
    case 'compare': return 'Two separate arrivals. Check the stacks and the VXLAN measurement, then file O18.';
    case 'proven': return 'O18 verified. Montgomery punches two tickets. “Both number tens are home!” Check the W24 signal for the onward road.';
  }
}

function cards(doc:Document) {
  const { events } = runMplsTrial('express',expressStart(),{ type:'inspect',nodes:['W','Pine','Ridge','E'] });
  const details = doc.createElement('details'), title = doc.createElement('summary');
  title.textContent = 'Read four forwarding cards · show mpls forwarding-table';
  details.append(title);
  for (const e of events) if (e.type==='card.shown') {
    details.append(table(doc,e.command+' · '+e.observer+' · VRF '+e.vrf+' · '+e.family+' · '+e.virtualTimeMs+' ms',
      ['Match','Action','Next'],e.rows.map(row => [
        'inLabel' in row ? 'Label '+row.inLabel : row.fec,
        row.operation+('advertised' in row ? ' · advertised '+row.advertised : 'outLabel' in row ? ' '+row.outLabel : ' · VRF '+row.vrf),
        row.next,
      ])));
  }
  return details;
}

function targets(doc:Document,draft:Map<string,string>) {
  const group = doc.createElement('div');
  group.className = 'nq-express-targets';
  const all = Object.values(expressVpnv4).flatMap(row=>row.rt).sort();
  for (const village of ['RED','BLUE']) {
    const container = doc.createElement('fieldset'), title = doc.createElement('legend');
    title.textContent = 'Import targets for '+village;
    container.append(title);
    for (const value of all) {
      const label = doc.createElement('label'), box = doc.createElement('input'), key = village+'-'+value;
      box.type = 'checkbox';
      box.name = village;
      box.value = value;
      box.checked = draft.has(key);
      box.onchange = () => { if (box.checked) draft.set(key,value); else draft.delete(key); };
      label.append(box,value);
      container.append(label);
    }
    group.append(container);
  }
  return group;
}

function prediction(draft:Map<string,string>,send:(action:Dispatch)=>void):Prediction {
  const picked = (village:string) => [...draft].filter(([k])=>k.startsWith(village+'-')).map(([,value])=>value);
  return {
    prompt:'Follow both trunks from W to Pine, Ridge and E. Then test the separate VXLAN size gauge.',
    fields:[
      question('order','Send first','RED','BLUE'),
      question('uniqueBy','Which field distinguishes identical prefixes?','RT','RD'),
      question('importBy','Which field controls imports?','RD','RT'),
      question('switchBy','What does Pine read?',['destination-IP','Inner destination IP'],['top-label','Top label']),
      question('steps','Operations in travel order',['path','Push, swap, PHP, service pop'],['early','Push, PHP, swap, service pop']),
      question('afterPhp','What reaches E after PHP?',['implicit-null','Implicit null'],['service-only','Service label alone'],
        ['transport-only','Transport label alone']),
      question('wireOverhead','New bytes on the wire','36','50','64'),
      question('minimumIpMtu','Minimum underlay IP MTU in bytes','1536','1564','1550'),
      question('ipEnvelope','Count toward IP MTU from the inside out',
        ['outer','Inner IP + VXLAN + UDP + IPv4 + outer Ethernet'],
        ['inner-frame','Inner Ethernet frame + VXLAN + UDP + IPv4'],
        ['ip','Inner IP + VXLAN + UDP + IPv4']),
    ],sendLabel:'Run the Express',onSend:a => {
      const claim:ExpressPrediction = {
        uniqueBy:a['uniqueBy'] as 'RD'|'RT',importBy:a['importBy'] as 'RD'|'RT',
        switchBy:a['switchBy'] as ExpressPrediction['switchBy'],
        steps:a['steps']==='path'?['push','swap','PHP','service-pop']:['push','PHP','swap','service-pop'],
        afterPhp:[a['afterPhp'] as ExpressPrediction['afterPhp'][number]],
        wireOverhead:Number(a['wireOverhead']),minimumIpMtu:Number(a['minimumIpMtu']),
        ipEnvelope:a['ipEnvelope']==='inner-frame'?['inner-frame','VXLAN','UDP','IPv4']:
          a['ipEnvelope']==='ip'?['inner-IP','VXLAN','UDP','IPv4']:['inner-IP','VXLAN','UDP','IPv4','outer-Ethernet'],
      };
      send({ type:'run',order:a['order']==='BLUE'?['BLUE','RED']:['RED','BLUE'],prediction:claim,
        imports:{ RED:picked('RED'),BLUE:picked('BLUE') } });
    },
  };
}

function record(doc:Document,{ action,events }:Pick<State,'action'|'events'>) {
  const group = doc.createElement('div');
  if (action) {
    const { imports,prediction:p } = action;
    group.append(paragraph(doc,'Your proposal · RED '+(imports.RED.join(', ')||'empty')+' · BLUE '+(imports.BLUE.join(', ')||'empty')+
      '. Distinguish by '+p.uniqueBy+', import by '+p.importBy+', transit by '+p.switchBy.replace('-',' ')+'. Steps · '+p.steps.join(' → ').replace('-',' ')+
      ', after PHP '+p.afterPhp.join(' + ').replace('-',' ')+'. Wire +'+p.wireOverhead+' bytes, IP MTU '+p.minimumIpMtu+' bytes · '+p.ipEnvelope.join(' + ').replaceAll('-',' ')+'.'));
  }
  group.append(table(doc,'W18 · Provider MPLS and customer IPv4 · 0 ms · Stack top first · label / TC / S / TTL',
    ['Step','Observer and result'],events.map((e,i)=>[String(i+1),observation(e)])));
  const frames = events.flatMap(e => typeof e['frame']==='string'?[[String(e['at']),e['frame']]]:[]);
  if (frames.length) {
    const details = doc.createElement('details'), heading = doc.createElement('summary');
    heading.textContent = 'View the six Ethernet frames in wire order';
    details.append(heading,table(doc,'Untagged · 64 bytes each including FCS',['From','Hexadecimal'],frames));
    group.append(details);
  }
  return group;
}

export function openExpress(ctx:GateContext,opener:HTMLElement,visit:ExpressVisit,refresh:()=>void,look:boolean,ticketOpen:boolean) {
  const { doc } = ctx, { state } = visit;
  const { phase,attempt,events,fields } = state;
  const p = (s:string)=>paragraph(doc,s);
  const parts:HTMLElement[] = [p(expressCaption(state))];
  const draft = drafts.get(state) ?? new Map<string,string>();
  drafts.set(state,draft);
  const act = (action:Parameters<ExpressVisit['advance']>[0]) => {
    if (state !== visit.state) return;
    if (!visit.advance(action,state)) {
      ctx.close();
      ctx.say('The visit changed. No proof was added. Return to the Express to check the latest report.');
      return;
    }
    refresh();
    ctx.say(expressCaption(visit.state));
    openExpress(ctx,opener,visit,refresh,false,ticketOpen);
  };
  let prompt:Prediction|undefined;
  if (phase==='ready' || look) {
    parts.push(p('A routing table (VRF) belongs to each village. E advertises both routes in MP-BGP. Each route distinguisher (RD) gives a prefix a unique name. W imports a route if any route target (RT) matches its list.'),
      table(doc,'E · VPNv4 · 0 ms · Both hosts use 10.1.1.10',['VRF','Prefix and RD','Export targets and service label'],
        Object.entries(expressVpnv4).map(([name,row])=>[name,row.prefix+' · '+row.rd,row.rt.join(', ')+' · '+row.label])),
      p('The service tag goes on first. The transport tag goes on top. Transit switches read the top label. At Ridge the claw removes it one stop early. This is penultimate hop popping (PHP).'),
      cards(doc),
      p('Separate VXLAN gauge · Each untagged Ethernet header is 14 bytes. Carry a full inner frame with 1500 IP bytes inside VXLAN (8), UDP (8) and outer IPv4 (20). Count no FCS. The outer Ethernet header sits outside the IP MTU.'));
    if (!look) {
      parts.push(p('Check one or more matching targets per village to deliver both trunks. An empty list imports nothing.'),targets(doc,draft));
      prompt = prediction(draft,act);
    }
  }
  if (phase==='failed' && !look) parts.push(hallButton(doc,'Retry the Express',()=>act('retry')));
  if (phase==='compare' && !look) {
    if (ticketOpen) parts.push(p('Filing retires your unfiled X4 test. You can repeat it at Veronica’s desk.'));
    parts.push(hallButton(doc,'File O18',()=>act('file')));
  }
  if (fields) parts.push(p((events.length?'Filed':'Retained')+' report · imports '+fields['imports']+' · arrivals '+fields['arrivals']+
    ' · wire +'+fields['vxlanOverhead']+' bytes · underlay IP MTU '+fields['underlayMtu']+' bytes.'+(events.length?'':' No new probe was sent.')));
  if (events.length) parts.push(replay(doc,events.map(observation),'Read the full trace'),record(doc,state));
  for (const old of state.stale) {
    const fold = doc.createElement('details'), heading = doc.createElement('summary');
    heading.textContent = 'Attempt '+old.attempt+' · stale after retry';
    fold.append(heading,record(doc,old));
    parts.push(fold);
  }
  desk(ctx,opener,'Push, Swap, Pop','W18 · Montgomery · base · Attempt '+attempt,parts,prompt,draft);
}

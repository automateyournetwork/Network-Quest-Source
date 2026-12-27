// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { harborDoor, type WildernessFollowUp } from '../../state/wilderness/follow-up.ts';
import { verdictTitles, type VerdictOption, type VerdictTrial } from '../../state/wilderness/verdict.ts';
import { fold } from './crystal-records.ts';
import { replay } from './gatehouse-reader.ts';
import { paragraph, table } from './hall-reader.ts';
import { harborCapture } from './harbor-log.ts';

export const incident =
  'The Lost has cut G–X. At Gary’s gate G, AS 64510 offers 198.51.100.0/25 beside the real /24. The last router L has lost the return summary. Can you get NQ to the harbor H and a reply back to the messenger M?';

export const boundary = harborDoor.destination+' · Layer '+harborDoor.layer+' · '+harborDoor.status+
  '. Level 4 will take up the transport question. The Quartermaster’s ship is moored beyond the breakwater. You can finish here. There is no passage or transport puzzle to unlock.';

export function instructions(doc: Document) {
  return fold(doc,'What can I sign?',
    paragraph(doc,'All four verdicts need the signed Accord and O01–O23. The docket names any gaps. Trial runs and drafts stay here until you leave.'),
    table(doc,'One signature per hearing',['Verdict','Required observation','After signing'],[
      ['The Long Road Home','A tracked primary withdraws. Its floating backup wins and carries the IPv4 letter. Prove the return.','The kingdoms must tend the road by hand. A detour can leave the leak.'],
      ['The Living Wilderness','Filter the leak. Watch your backbone recover, then verify the IPv4 letter and reply.','The kingdoms keep the living route.'],
      ['The Master of Two Worlds','Also prove native IPv6 both ways and the W23 translation. Bring X6 fieldwork.','The Atlas becomes a living globe.'],
      ['The Responsible Closure','Show a leak diverting the letter or the gap in the return summary. Prepare the matching report for Atlas.','The hearing closes safely. The onward question stays open.'],
    ]));
}

export function routing(doc:Document, trial:VerdictTrial) {
  const {backbone, filtered, leak, loss, rehearsal, route, tracking, installed, reverse, summary, bfd} = trial.incident;
  const p = (text:string)=>paragraph(doc,text);
  const lines = [
    '0 ms · G · '+leak.prefix+' via P from AS '+leak.origin+' wins by longest match over the /24. They are different prefixes.',
    loss.atMs+' ms · G–X fails. The local carrier stays '+loss.carrier+'.',
    loss.detectMs+' ms · BFD detects the failure after '+bfd.multiplier+' × '+bfd.intervalMs+' ms. It cannot prove delivery.',
    rehearsal.ipv4.events[3][0]+' ms · '+backbone.method+' · '+backbone.before.join(' → ')+' becomes '+backbone.after.join(' → ')+'.',
    rehearsal.ipv4.events[4][0]+' ms · G installs the new path to the iBGP next hop through L.',
  ];
  if (tracking) lines.push(tracking.withdrawn ? tracking.timeoutMs+' ms · The pinned probe times out. G withdraws the primary via X.'
    : 'Without tracking, the primary stays installed through X.');
  lines.push('360 ms · G · '+route.prefix+' via '+route.via+' wins for 198.51.100.7.');
  const recovery = backbone.method==='SPF' ? 'SPF includes the stub cost.' :
    'A feasible successor must report less than the previous feasible distance of '+backbone.priorFD+'. L reports 25. R reports 35.';
  return fold(doc,'Gary’s tables · watch the backbone recover',
    p('The Phoenix marks '+leak.prefix+' '+leak.state+'. AS 64510 differs from the authorized AS 64498 and /25 exceeds maxLength 24. '+
      (filtered?'G rejects the leak.':'G leaves the leak unfiltered. A label alone cannot remove a route.')),
    p(recovery+' Costs and milliseconds belong to this exercise.'),
    table(doc,'G · '+trial.incident.accord+' · route to L before and after loss',['Family','Recalculation','Installed cost'],
      [rehearsal.ipv4,...trial.ipv6?[rehearsal.ipv6]:[]].map(r=>[r.family==='ipv4'?'IPv4':'IPv6',r.igp+' · '+backbone.method,backbone.costs.join(' → ')])),
    replay(doc,lines,'Read the recovery timeline'),
    ...(tracking ? [p('Primary via '+tracking.primary+' at AD '+tracking.primaryAD+'. '+
      (tracking.pinnedProbe?'Track '+tracking.pinnedProbe+'. ':'Tracking off. ')+
      (tracking.alternate?'Backup via '+tracking.alternate+' at AD '+tracking.backupAD+'. '+
        (tracking.floating?'A higher distance lets it float.':'An equal distance does not float.'):'No backup configured. Check which source won.'))] : []),
    table(doc,'G · show ip route vrf Atlas · installed IPv4 offers at 360 ms',['Prefix','Source · AD','Next hop · local exit'],
      installed.map(r=>[r.prefix,r.source+' · '+r.ad,r.nextHop+' · '+r.via+' ('+r.immediate+')'])),
    p('Within each prefix G installs the lowest administrative distance (AD). The longest matching installed prefix wins for .7. The leaked /25 beats an installed /24 even with a lower AD on the /24.'),
    p('L · '+summary.prefix+(reverse.atL?' via R.':' withdrawn. No route to M.')+
      ' R · 192.0.2.31 matches a /26 via '+reverse.sender+'. Unused '+summary.unused+' → '+(reverse.unused??'no Null0 protection')+'.'));
}

function captures(trial:VerdictTrial) {
  return trial.ipv6?[trial.ipv4,trial.ipv6]:[trial.ipv4];
}

export function routes(doc:Document,trial:VerdictTrial) {
  return table(doc,'NQ letter · sent at 460 ms · independent of traceroute',['Test','Outgoing buoy','Reply light'],
    captures(trial).map(t=>{
      const label=t===trial.ipv4?'IPv4':'IPv6', {forward,reply}=harborCapture(t);
      return [label,forward,reply];
    }));
}

export function traceroutes(doc:Document,trial:VerdictTrial) {
  return captures(trial).flatMap(t=>{
    const {rows,candles,diagnosis}=harborCapture(t);
    if(t.outcome==='blocked') return [paragraph(doc,'IPv4 · '+diagnosis)];
    const v4=t.family==='ipv4', name=v4?'IPv4':'IPv6', pair=t.incident[t.family];
    const style=t.style==='udp'?'UDP':v4?'ICMP Echo 8 → 0':'ICMPv6 Echo 128 → 129';
    return [table(doc,'M · traceroute · '+name+' · '+style+' · '+t.configuration+' · 400 ms start',
      [v4?'TTL':'Hop Limit','Reply at '+pair.source,'Type/code · round trip'],rows),
    paragraph(doc,pair.destination+' · '+diagnosis),
    fold(doc,'Count Downula · '+name+' candles',
      paragraph(doc,'“Snuff! One candle fewer, one road further.” Each router takes one. H accepts an addressed probe locally. The exercise clock advances only as you read.'),
      replay(doc,candles,'Read every decrement'))];
  });
}

export function neighbors(doc:Document,trial:VerdictTrial) {
  return [paragraph(doc,'Gary opens the incoming frame. “At my gate, the harbor is still a distant IP address. I only need my next hop’s local address.”'),
    table(doc,'L · Last link to H · Layer 2 and Layer 3',['Witness','Family','On-link neighbor'],
      captures(trial).map(t=>[t===trial.ipv4?'ARP Seal':'Nadia',t===trial.ipv4?'IPv4':'IPv6',harborCapture(t).neighbor??'No final letter frame observed'])),
    paragraph(doc,'“Now H is next door,” says the Seal. “Here I can use ARP for the destination itself.” Nadia handles IPv6 with NDP. Resolving a neighbor cannot prove the reply.'),
    ...(!trial.ipv6?[paragraph(doc,'To see them work side by side, include the native IPv6 test.')]:[])];
}

export function translation(doc:Document,trial:VerdictTrial) {
  const bound=trial.readings['bound'];
  if (!bound) return [];
  const endpoint=(id:string)=>[...(bound[id] as readonly (string|number)[])].join(' · port ');
  return [table(doc,'Separate W23 witness · DNS64 and NAT64 · same binding',['Leg','From','To'],[
    ['IPv6 request',endpoint('inside'),'Synthesized address for '+endpoint('remote')],
    ['IPv4 request',endpoint('outside'),endpoint('remote')],
    ['IPv4 response',endpoint('remote'),endpoint('outside')],
    ['IPv6 return','Synthesized address for '+endpoint('remote'),endpoint('reply')],
  ])];
}

export const endings:Record<VerdictOption,string> = {
  'spec007:EW-E1':'The night watch takes the road book. Each keeper initials the margin beside the tracked route. A lamp must be tended even on a long road home.',
  'spec007:EW-E2':'The breakwater shifts. On Atlas’s antlers a new path grows around the gap. The reply light answers the buoy.',
  'spec007:EW-E3':'The Atlas rises from its binding as a living globe. The Seal and Nadia race around the cover and meet at the last hop.',
  'spec007:EW-E4':'Atlas lays your report in the cedar chest. The lid stamps the risk in gold. “A blank line with a reason,” he says. “Now the next watch knows exactly where to begin.”',
};

export function charter(doc:Document,option:VerdictOption,{report,unfilteredDetour}:NonNullable<WildernessFollowUp['postern']>) {
  const effect=report ? (report.fields['finding']==='unfiltered-leak'
    ? 'Unsafe forwarding. Filter the leaked /25 and retest both ways.'
    : 'Unverified return. Restore the summary and retest both ways.')+' Both families remain unverified. The onward question stays open.'
    : 'The witnesses returned the letter’s answer to M.'+
      (unfilteredDetour?' The detour covers this letter. The leak remains unfiltered.':'');
  return [paragraph(doc,'O24 · Signed '+verdictTitles[option]+'. Hearing closed.'),
    paragraph(doc,endings[option]),paragraph(doc,effect)];
}

export function dispatch(doc:Document,{received,missing,question}:NonNullable<WildernessFollowUp['crossing']>) {
  const list=doc.createElement('ol');
  list.className='nq-cargo';
  list.setAttribute('aria-label','Bundles in arrival order');
  for(const number of received) {
    const item=doc.createElement('li');
    item.textContent=String(number);
    list.append(item);
  }
  return [paragraph(doc,'The Quartermaster’s Invitation is yours. The albatross hooks four parcels out of a net with his cane. “Four parcels. Four numbers. Surely that’s settled?”'),
    list,paragraph(doc,'The dispatch reads '+received.join(', ')+'. Bundle 3 appears twice. Bundle '+missing.join(', ')+' is missing.'),
    paragraph(doc,question+' __________'),
    paragraph(doc,'He leaves the line blank. This is an unscored story clue. No transport is simulated.'),
    paragraph(doc,boundary)];
}

export function headers(doc:Document) {
  return table(doc,'Quartermaster’s examples · separate from your letter',['IP field','Value','Read next'],[
    ['IPv4 · Protocol','6 or 17','TCP or UDP, respectively'],
    ['IPv6 · Next Header','17','UDP'],
    ['IPv6 · Next Header','60 → 6','Destination Options, then TCP'],
  ]);
}

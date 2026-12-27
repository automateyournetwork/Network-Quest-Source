// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { IslandAction, IslandEvent, IslandObserver, IslandRepair, IslandVisit } from '../../state/wilderness/tickets/X3.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { desk, question, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';

type State = IslandVisit['state'];
const drafts = new WeakMap<State,Map<string,string>>();
const instruments:Record<IslandObserver,string> = {
  mask:'Read host decisions', island:'Read the switch', router:'Check the router', host:'Check both receipts',
};
const notes:Record<string,string> = {
  'vlan-31-excluded':'A sends an ARP broadcast in VLAN 30. B is in VLAN 31 and never hears it. Give them a common link or use separate subnets with gateways.',
  'mask-keeps-arp-local':'The router never receives an IP packet to forward. A’s /24 selects B itself. A new router route cannot change the host’s ARP target.',
  'return-gateway-absent':'The request reached B. A is outside B’s new /24, and B has no return gateway. Try 10.31.0.1 on B.',
  'wrong-path':'Compare each arrival with the starting TTL of 64. One routed hop removes one. A switch alone leaves it unchanged.',
  configuration:'You changed the setup. These readings describe an earlier configuration.',
  retry:'You started another attempt. Read each instrument afresh.',
  gate:'X2 was filed. The station needs a new reading for the updated journal.',
};
const plans:Record<IslandRepair,string> = {
  none:'Keep both addresses and VLANs',
  route:'Add only 10.30.0.32/32 via Vlan31 on the router',
  move:'Move p2 to VLAN 30 and keep both addresses',
  'no-return':'Keep VLAN 31 and give B 10.31.0.32/24 without a gateway',
  subnet:'Keep VLAN 31 and give B 10.31.0.32/24 with gateway 10.31.0.1',
};
function caption(s:State) {
  if (s.phase === 'failed') return 'X3 stays open. ' + notes[s.reason!];
  if (s.phase === 'proven') {
    const path = s.proof!.fields['vlan'] === 30 ? 'Both hosts now share VLAN 30. The echo and reply each arrived with TTL 64.'
      : 'B now uses 10.31.0.32/24. Gateways 10.30.0.1 and 10.31.0.1 carried the echo and reply. Both arrived with TTL 63.';
    return 'X3 verified. ' + (s.station ? '' : 'Retained result. No new test. ') + path;
  }
  return {
    ready:'The Seal unfolds a map. “The dyers sent a wedding invitation across the lane. So far, the groom has married nobody.”',
    repair:'A’s /24 makes B look local. A asks for B’s MAC. Will the broadcast reach the other island?',
    read:'The Seal pins the recording to the map. Check each instrument for the same test.',
    compare:'Did the request and reply both arrive? Each starts with a time to live (TTL) of 64. Each router hop subtracts one.',
  }[s.phase];
}

function describe(e:IslandEvent) {
  switch (e.type) {
    case 'host.target': return e['src'] + ' sees ' + e['dst'] + (e['onLink'] ? ' on link. ' : ' off link. ')
      + (e['arp'] ? 'ARP for ' + e['arp'] : e['cacheHit'] ? 'Cached ' + e['cacheHit'] : 'Gateway ' + (e['gateway'] ?? 'missing'));
    case 'arp.request': return 'VLAN ' + e['vid'] + ' · Who has ' + e['target'] + '? Copies to '
      + (e['copies'] as string[]).join(', ') + (e['excluded'] ? '. No copy to p2.' : '.');
    case 'arp.timeout': return 'VLAN ' + e['vid'] + ' · No ARP reply for ' + e['target'] + '.';
    case 'arp.reply': return e['fromIp'] + ' replies to ' + e['to'] + ' with ' + e['mac'] + '.';
    case 'gateway.cached': case 'host.cached': return 'VLAN ' + e['vid'] + ' · Cached ' + e['ip'] + ' at ' + e['mac'];
    case 'forward.lookup': case 'reverse.lookup': return e['dst'] + ' matches ' + e['match'] + '. VLAN ' + e['inVid'] + ' → ' + e['outVid'] + ' · TTL ' + e['ttl'];
    case 'echo.received': case 'reply.received': return (e.type === 'echo.received' ? 'Echo at B' : 'Reply at A')
      + ' · TTL ' + e['ttl'] + ' · Frame to ' + e['frameTo'];
    case 'reply.dropped': return 'B has no gateway for its reply.';
    default: return '';
  }
}

function trace(doc:Document,s:State['stale'][number]) {
  const site = s.station?.route === 'visit' ? 'C05' : 'W03';
  const names:Record<string,string> = { island:site + ' · Layer 2 switch', mask:'W03 · Layer 3 host',
    router:'W03 · Layer 3 router', host:'W03 · Layer 3 receipt' };
  const rows:string[][] = [];
  for (const e of s.events) {
    if (e['observer']) rows.push([e.ms + ' ms',names[String(e['observer'])]!,describe(e)]);
    else if (e.type === 'configuration.changed') {
      const intervention = s.station?.settings as { intervention:IslandRepair };
      rows.push([e.ms + ' ms','New setup · Revision ' + e['revision'],plans[intervention.intervention]]);
    }
  }
  return table(doc,'IPv4 · default VRF · virtual time',['Time','Instrument','Observation'],rows);
}

export function openIsland(ctx:GateContext, opener:HTMLElement, ticket:IslandVisit, refresh:()=>void, gateBusy:boolean, retired?:State) {
  const { doc } = ctx, state = ticket.state;
  const { phase,attempt,station,proof,revision,intervention,events } = state;
  function act(action:IslandAction) {
    if (ticket.state !== state) return;
    const next = ticket.advance(action,state);
    if (!next) {
      ctx.close();
      ctx.say('The test or station changed. No proof added. Reopen X3 and change the setup to take a fresh W03 loan.');
      return;
    }
    refresh();
    ctx.say(caption(next));
    openIsland(ctx,opener,ticket,refresh,gateBusy,retired);
  }
  const parts:HTMLElement[] = [paragraph(doc,caption(state))];
  const button = (label:string,action:IslandAction) => parts.push(hallButton(doc,label,() => act(action)));
  const note = (line:string) => parts.push(paragraph(doc,line));
  let prompt:Prediction | undefined;
  if (phase === 'ready' || phase === 'repair') {
    note('The dyers use a separate switch. A is 10.30.0.31/24 on p1 in VLAN 30. B is 10.30.0.32/24 on p2 in VLAN 31.');
    note('The router has 10.30.0.1 on VLAN 30 and 10.31.0.1 on VLAN 31. It never answers ARP for another host here.');
  }
  if (phase === 'ready') button('Read the address books','inspect');
  if (phase === 'repair') {
    const visit = ticket.access() === 'available';
    note(visit ? 'Borrow the switch here or visit District Dyers for a read-only test. Both measure the same repair.'
      : 'District Dyers is unavailable on this journey. The W03 loan measures the same repair.');
    const fields = [question('repair','What should the dyers try?',...Object.entries(plans) as [string,string][])];
    if (visit) fields.unshift(question('route','Where will you read the switch?', ['loan','Borrow at W03'],['visit','Visit C05 · District Dyers']));
    prompt = { fields,prompt:'Try one setup. Start with empty address caches and compare the two directions.',
      sendLabel:'Send a test packet',onSend:answers => act({ type:'test',intervention:answers['repair'] as IslandRepair,
        route:visit ? answers['route'] as 'visit'|'loan' : 'loan' }) };
  }
  if (station || proof) {
    note(((station ?? proof)!.route === 'visit' ? 'C05 · District Dyers' : 'W03 · loan') + ' · Layer 2 switch. W03 supplies Layer 3.');
  }
  if (intervention) note('Test · ' + plans[intervention]);
  if (phase === 'read') for (const observer of state.missing) button(instruments[observer],{ type:'read',observer });
  if (phase === 'compare') {
    if (gateBusy) note('Filing X3 retires your unfinished X2 readings. You may close this page and finish X2 first.');
    button('Verify direct delivery',{ type:'file',path:'direct' });
    button('Verify routed delivery',{ type:'file',path:'routed' });
    button('Check for a missing reply',{ type:'file',path:'missing' });
  }
  if (phase === 'read' || phase === 'compare') button('Change setup and retire readings','change');
  if (phase === 'failed') button('Retry X3','retry');
  if (station && !state.missing.includes('host') && !events.some(e => e.type === 'echo.received')) {
    note('W03 · Layer 3 · The host log has no echo at B and no reply at A before the ARP timeout.');
  }
  if (events.length) parts.push(trace(doc,state));
  const prior = retired ? [...retired.stale,...(retired.station ? [{ ...retired,reason:'gate' }] : [])] : [];
  if (prior.length) note(notes['gate']!);
  for (const old of [...prior,...state.stale]) {
    const panel = doc.createElement('details'), title = doc.createElement('summary');
    title.textContent = 'Attempt ' + old.attempt + ' · stale · revision ' + old.revision;
    panel.append(title,paragraph(doc,notes[old.reason!]!));
    if (old.events.length) panel.append(trace(doc,old));
    parts.push(panel);
  }
  if (prompt && !drafts.has(state)) drafts.set(state,new Map());
  desk(ctx,opener,'The Village on the Wrong Island','Optional X3 · Attempt ' + attempt + ' · Revision ' + revision,
    parts,prompt,drafts.get(state));
}

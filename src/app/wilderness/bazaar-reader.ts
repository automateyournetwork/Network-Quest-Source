// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { bazaarStart, bgpGates, nextHopStart, type BgpEvent, type BgpResult } from '../../domain/network/bgp.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import type { BazaarAction, BazaarVisit } from './bazaar-visit.ts';
import { desk, question, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';

type State = BazaarVisit['state'];
type Attempt = State['stale'][number];
const drafts = new WeakMap<State, Map<string,string>>();
const { topology, updateFromB } = bgpGates;
const [a,b] = bazaarStart().peers;
const sources = 'Cisco IOS XE style · IPv4 unicast · VRF default';
export const greeting = 'Porter the pigeon · Layer 4 teaser · unscored. “One bow, one bow back, one last nod.” TCP '
  + bgpGates.teaser.tcpPort + ' connects first. You need no Transport lesson here.';

export function fold(doc: Document, label: string, ...parts: HTMLElement[]) {
  const group = doc.createElement('details'), summary = doc.createElement('summary');
  summary.textContent = label;
  group.append(summary,...parts);
  return group;
}

function describe(e: BgpEvent) {
  switch (e.type) {
    case 'attempt.started': return e['cause'] === 'manual-start' ? 'Start the session.' : 'Retry the session.';
    case 'transport.up': return 'TCP ' + e['port'] + ' connected. Layer 4 teaser · unscored.';
    case 'transport.failed': return 'Transport lost during ' + e['during'] + '.';
    case 'OPEN.sent': return (e['messages'] as { myAS:number; holdS:number }[])
      .map((m,i) => (i ? 'B' : 'A') + ' sends OPEN with AS ' + m.myAS + ' and hold ' + m.holdS + ' s.').join(' ');
    case 'OPEN.accepted': return e['by'] + ' accepts AS ' + e['remoteAs'] + ' and sends ' + e['sends'] + '.';
    case 'NOTIFICATION.sent': return e['by'] + ' sends NOTIFICATION ' + e['code'] + '/' + e['subcode'] + ' · '
      + e['error'] + ' · ' + e['detail'] + '. Expected ' + e['expectedAs'] + ', received ' + e['receivedAs'] + '.';
    case 'NOTIFICATION.received': return 'A receives the NOTIFICATION. Its queued KEEPALIVE is discarded.';
    case 'neighbor.corrected':
    case 'neighbor.changed': return 'B now expects remote-as ' + e['remoteAs'] + '.';
    case 'KEEPALIVE.received': return 'Both receive KEEPALIVE.';
    case 'UPDATE.received': {
      const row = e['route'] as typeof updateFromB;
      return 'A receives UPDATE from B for ' + row.prefix + ' via ' + row.nextHop + '. AS_PATH ' + row.asPath.join(' ') + '.';
    }
    case 'summary.shown': return 'Session summary. Prefixes received by A and B · ' + e['receivedPrefixes'] + '.';
    default: return '';
  }
}
export function trace(result: BgpResult) {
  return result.events.flatMap(e => {
    const note = describe(e);
    const states = e['state'] as string[] | undefined;
    return note ? [e.atS + ' s · ' + note + (states ? ' A ' + states[0] + ' · B ' + states[1] : '')] : [];
  });
}

export function sessionCards(doc: Document, result: BgpResult) {
  const summary = result.events.find(e => e.type === 'summary.shown')!;
  const [first,second] = summary['stateOrPfxRcd'] as (string | number)[];
  const card = table(doc,'show ip bgp summary · A and B · ' + summary.atS + ' s · ' + sources,
    ['Observer','Neighbour · AS expected','State/PfxRcd'],
    [['A',topology.B + ' · ' + a.remoteAs,String(first)],
      ['B',topology.A + ' · ' + result.residual['bRemoteAs'],String(second)]]);
  const ribbon = doc.createElement('ol');
  ribbon.setAttribute('aria-label','Session changes · A and B');
  ribbon.setAttribute('role','list');
  ribbon.className = 'nq-bazaar-ribbon';
  for (const e of result.events) {
    const states = e['state'] as string[] | undefined;
    if (!states || e.type === 'summary.shown') continue;
    const item = doc.createElement('li');
    item.textContent = e.atS + ' s · ' + (states[0] === states[1] ? 'Both ' + states[0] : 'A ' + states[0] + ' · B ' + states[1]);
    ribbon.append(item);
  }
  return [ribbon,card,paragraph(doc,'A number in State/PfxRcd means Established and counts received prefixes. Zero is possible.'),
    fold(doc,'Read the full message log',...trace(result).map(line => paragraph(doc,line)))];
}

function pathCard(doc: Document, result: BgpResult) {
  const row = result.events.find(e => e.type === 'table.shown')!['row'] as {
    prefix:string; asPath:number[]; nextHop:string; usable:boolean;
  };
  const resolution = result.events.find(e => e.type === 'next-hop.resolved');
  const status = !row.usable ? 'unreachable' : resolution?.['via'] === 'connected'
    ? 'usable on the connected link' : 'usable via ' + resolution?.['via'];
  return table(doc,'show ip bgp · I · snapshot 0 s · ' + sources,['Prefix','AS_PATH','Next hop · status'],
    [[row.prefix,row.asPath.join(' '),row.nextHop + ' · ' + status]]);
}

function failure({ readings:r }: Attempt) {
  if (r.loop) return 'A rejected the offer. The AS_PATH passes through A’s local AS 64496. Rewriting a next hop cannot remove a loop.';
  if (r.resolve) return 'The new next hop resolves. Check the route on I before predicting whether I can use it.';
  if (r.inherit) return 'Router I keeps B’s next hop 192.0.2.2 by default. It has no route there yet.';
  if (r.repair) return r.repair.residual['negotiatedHoldS'] === null
    ? 'B rejected A again. Match the register to the AS in A’s OPEN.'
    : 'A and B exchanged KEEPALIVE messages. Both reached Established after your change.';
  return 'TCP connected. B rejected A’s OPEN with Bad Peer AS. Both peers returned to Idle even after a retry.';
}

export function bazaarCaption(state: State) {
  switch (state.phase) {
    case 'ready': return 'Baron von BGP waves a smoking register. “My night market opens at dusk. That was three sunsets ago!” Use Baron von BGP.';
    case 'diagnose': return 'The Border Guardian Phoenix rises from a heap of ash. “Every reset costs me a perfectly good waistcoat. Read B’s reply.”';
    case 'repair': return 'B expected AS 64498. A sent AS 64496. The Phoenix pins the OPEN to the register. Correct B’s entry and predict the retry.';
    case 'inherit': {
      const events = state.readings.repair!.events;
      return events.find(e => e.type === 'KEEPALIVE.received')!.atS + ' s · Both peers receive KEEPALIVE and reach Established. At '
        + events.find(e => e.type === 'UPDATE.received')!.atS + ' s A receives B’s UPDATE. Can the inland market use it?';
    }
    case 'resolve': return 'Inland router I has a destination but no route to its next hop. The lanterns stay in their crates.';
    case 'loop': return 'Router I can now use the first route. A second offer arrives with a familiar stamp. Check its AS_PATH before letting it through.';
    case 'compare': return 'A rejected the second offer before it could reach I. Review the first route with the Phoenix, then open the Bazaar.';
    case 'failed': return 'Check your prediction. ' + failure(state);
    case 'proven': return 'O13 verified · The Phoenix lifts the grille. “The lantern merchants may enter. My waistcoat and I thank you.”';
  }
}

function predict(phase: State['phase'], act: (action: BazaarAction) => void): Prediction | undefined {
  const end = question('end','Final state at both peers', 'Active','Established','Idle');
  const usable = question('use','Can router I use this route?', ['yes','Yes'],['no','No']);
  const fault = 'B-expects-wrong-AS';
  if (phase === 'diagnose') return {
    prompt:'Why won’t the register stay open? Explain what happened when B retried without changes.',
    fields:[question('fault','Cause of the reset', ['none','No fault once TCP connects'],
      [fault,'B rejects the AS in A’s OPEN'], ['transport','TCP fails before OPEN']),end],
    sendLabel:'Explain the reset',
    onSend:r => act({ type:'diagnose', fault:r['fault'] as typeof fault | 'transport' | 'none',
      final:r['end'] as 'Idle' | 'Active' | 'Established' }),
  };
  if (phase === 'repair') return {
    prompt:'Rewind to 4 s. Which number should B expect from A before retrying at 5 s?',
    fields:[question('as','B’s remote-as · choose a number or copy a field','64498','64496',
      ['passport','Copy My AS from A’s OPEN']),end],
    sendLabel:'Amend the register',
    onSend:r => act({ type:'repair', fault, final:r['end'] as 'Idle' | 'Active' | 'Established',
      ...r['as'] === 'passport' ? { setBRemoteFrom:'A-OPEN.myAS' } : { setBRemoteAs:Number(r['as']) } }),
  };
  if (phase === 'inherit') return {
    prompt:'Predict what router I receives over internal BGP with the default settings.',
    fields:[question('address','Which next hop?', '203.0.113.1',topology.B), usable],
    sendLabel:'Send the route inland',
    onSend:r => act({ type:'predict-use',nextHop:r['address']!,usable:r['use'] === 'yes' }),
  };
  if (phase === 'resolve') return {
    prompt:'Try either change in a fresh copy of the same network. Predict whether it works.',
    fields:[question('fix','How will router I reach the next hop?', ['self','A sets next-hop-self to 203.0.113.1'],
      ['igp','Router I learns 192.0.2.0/30 via 203.0.113.1 from the interior routing protocol (IGP)']),usable],
    sendLabel:'Check the new next hop',
    onSend:r => act({ type:'fix-reach',usable:r['use'] === 'yes',...r['fix'] === 'self'
      ? { change:'A-next-hop-self' } : { change:'I-add-route',route:{ prefix:topology.direct,via:'203.0.113.1',source:'IGP' } } }),
  };
  if (phase === 'loop') return {
    prompt:'A checks each AS on the road before sending a route inland.',
    fields:[question('loop','Can A use this second path?', ['yes','Yes, its next hop is reachable'],
      ['no','No, the path contains A’s own AS'])],
    sendLabel:'Check the second offer',
    onSend:r => act({ type:'predict-use',speaker:'A',usable:r['loop'] === 'yes' }),
  };
}

export function openBazaar(ctx: GateContext, opener: HTMLElement, visit: BazaarVisit, refresh: () => void, look: boolean) {
  const { doc } = ctx, { state } = visit;
  const { phase, attempt, fields, inspection, readings:r } = state;
  const parts: HTMLElement[] = [paragraph(doc,bazaarCaption(state))];
  function act(action: BazaarAction) {
    if (visit.state !== state) return;
    if (!visit.advance(action,state)) {
      ctx.close();
      ctx.say('The watch changed. No proof was added. Return for a fresh reading.');
      return;
    }
    refresh();
    ctx.say(bazaarCaption(visit.state));
    if (action === 'retry') ctx.close();
    else openBazaar(ctx,opener,visit,refresh,false);
  }
  function button(label: string, action: BazaarAction) {
    if (!look) parts.push(hallButton(doc,label,() => act(action)));
  }
  if (phase === 'ready') {
    parts.push(paragraph(doc,'The Border Gateway Protocol (BGP) exchanges routes. Each kingdom sets its own routing policy as an autonomous system (AS). A and B use external BGP (eBGP) between their systems.'),
      table(doc,'Before the market opens · direct peers',['Kingdom','AS · address','Expects remote-as'],
        [a,b].map(peer => [peer.name,peer.asn + ' · ' + peer.open.routerId,String(peer.remoteAs)])),paragraph(doc,greeting));
    button('Inspect the failed opening','inspect');
  }
  if (phase === 'failed') button('Start a fresh attempt','retry');
  if (phase === 'compare') button('Open the Bazaar','file');
  if (fields) parts.push(paragraph(doc,(inspection ? 'Field report' : 'Retained report') + ' · B expects AS '
    + fields['remoteAs'] + '. Session ' + fields['state'] + '. Router I reaches its next hop '
    + (fields['nextHop'] === 'self' ? 'through next-hop-self.' : 'through an IGP route.')
    + ' A rejected the local AS loop. Route selection alone cannot prove delivery or a return path.'));
  const session = r.repair ?? inspection;
  if (session) {
    const change = session.events.find(e => e.type === 'NOTIFICATION.sent')!;
    const reset = paragraph(doc,'TCP 179 connected · Layer 4 teaser · unscored. B sent NOTIFICATION '
      + change['code'] + '/' + change['subcode'] + ' · ' + change['error'] + ' · ' + change['detail']
      + ' (RFC 4271 §6.2). B expected ' + change['expectedAs'] + ' and A’s OPEN said ' + change['receivedAs'] + '.');
    const cards = sessionCards(doc,session);
    if (phase === 'diagnose' || phase === 'repair' || phase === 'inherit' || phase === 'failed' && !r.inherit) {
      parts.push(reset,...cards);
    } else parts.push(fold(doc,'Review the border session',reset,...cards));
  }
  if (phase === 'inherit' || phase === 'resolve') {
    parts.push(paragraph(doc,'Routers A and I are in AS 64496. Their internal BGP (iBGP) session is Established. A keeps the external next hop by default. B advertised '
      + updateFromB.prefix + ' via ' + updateFromB.nextHop + '. Router I knows only 203.0.113.0/30, which includes A’s inland address 203.0.113.1.'));
  }
  if (r.resolve) parts.push(pathCard(doc,r.resolve));
  if (r.inherit) parts.push(r.resolve ? fold(doc,'Before the change',pathCard(doc,r.inherit)) : pathCard(doc,r.inherit));
  if (phase === 'loop' || r.loop) {
    const path = nextHopStart(true).update;
    parts.push(paragraph(doc,'Second offer to A · AS 64496 · ' + path.prefix + ' via ' + path.nextHop
      + ' · AS_PATH ' + path.asPath.join(' ') + '. A excludes any loop through its own AS (RFC 4271 §9.1.2).'));
  }
  for (const prior of state.stale) {
    const old = prior.readings;
    parts.push(fold(doc,'Attempt ' + prior.attempt + ' · stale',paragraph(doc,failure(prior)),
      ...sessionCards(doc,old.repair ?? prior.inspection!),...old.inherit ? [pathCard(doc,old.resolve ?? old.inherit)] : []));
  }
  const prediction = look ? undefined : predict(phase,act);
  if (prediction && !drafts.has(state)) drafts.set(state,new Map());
  desk(ctx,opener,'International Relations','W13 · Attempt ' + attempt + ' · IPv4 · VRF default · Virtual time',
    parts,prediction,drafts.get(state));
}

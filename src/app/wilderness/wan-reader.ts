// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { WanAction, WanCircuit, WanEvent, WanVisit } from '../../state/wilderness/tickets/X8.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { desk, question, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';

type State = WanVisit['state'];
const drafts = new WeakMap<State,Map<string,string>>();
const circuits:Record<WanCircuit,string> = {
  intact:'95 m · ferry line', inclusive:'100 m · long pier', open:'95 m · bent pin',
  overlength:'105 m · far pier', 'no-carrier':'95 m · dark lamp',
  'lcp-failed':'95 m · silent link', 'ipcp-incomplete':'95 m · last reply lost',
};
const reasons:Record<string,string> = {
  'conductor-open':'Conductor 6 is open. Test a continuous channel through all four required pins.',
  'channel-length':'The conductors are continuous, but 105 m exceeds this channel’s 100 m limit. Try a shorter pier.',
  'no-carrier-after-wiremap':'A good wire map leaves the carrier unconfirmed. The lamp stayed dark at the handoff. Try the ferry line.',
  'lcp-must-open-first':'Neither end acknowledged the link requests by 3,000 ms. LCP must open before either network control protocol can start. Try the ferry line.',
  'suggestion-is-not-assignment':'The peer’s suggestion never became an assignment. Look for a matching acknowledgment of request 3 on the ferry line.',
  'wrong-client-ip':'Check which request the peer acknowledged. The client starts at 0.0.0.0 and the other end keeps 203.0.113.29.',
  'pppoe-overflow':'That packet exceeds the available space. Subtract both the 6-byte PPPoE header and the 2-byte PPP protocol field from 1,500.',
  configuration:'The setup changed. Take all five readings again.',
  retry:'A new attempt needs fresh observations.',
  road:'When O06 was filed, earlier readings at the wheel became stale.',
};
const time = (ms:number) => ms.toLocaleString('en-US') + ' ms';
const source = (route:string) => route === 'visit' ? 'R03 · Copper Warrens' : 'W06 · loan';
const has = (s:State,type:string) => s.events.some(event => event.type === type);

function caption(s:State) {
  switch (s.phase) {
    case 'ready': return '“Passage for one packet,” calls the ferryman. “Can you get an address and pack for the crossing?”';
    case 'carrier': return s.station?.reason === 'pass' ? 'The wire map and length pass. Is there a carrier at the handoff?'
      : 'This channel failed its passive check. Inspect the separate carrier reading.';
    case 'lcp': return s.events.at(-1)?.['up'] ? 'Carrier is up. Can the two ends agree on a link?' : 'No carrier. Check what the PPP endpoint reports.';
    case 'ipcp': return has(s,'lcp.opened') ? 'LCP opened. Now the network control protocols can begin.'
      : 'LCP never opened. Check both network control protocols.';
    case 'compare': return has(s,'ipcp.opened') ? 'IPCP opened. The ferry also has a separate PPPoE service. How much will it carry?'
      : 'No client address was assigned. You can still check a separate, established PPPoE session.';
    case 'file': return has(s,'ipcp.opened') ? '“Eight bytes for the ferryman,” says the wheel. Read the measurements before filing.'
      : 'The size comparison cannot supply a missing address. Check where the exchange stopped.';
    case 'failed': return 'X8 is still open. ' + reasons[s.reason!]!;
    case 'proven': return 'X8 verified. “Exact change!” The ferryman stamps your ticket. The drawbridge has its own report.';
  }
}

function explain(e:WanEvent) {
  const request = e['sender'] + ' · ID ' + e['id'];
  switch (e.type) {
    case 'wiremap.observed': return e['meters'] + ' m · continuous pins ' + (e['continuous'] as string[]).join(', ') + ' · ' + e['result'];
    case 'carrier.observed': return e['up'] ? 'Carrier up' : 'Carrier absent';
    case 'link.unavailable': return 'No link · ' + e['reason'];
    case 'lcp.request': return request + ' · Configure-Request · no options';
    case 'lcp.ack': return request + ' · Configure-Ack';
    case 'lcp.opened': return 'LCP opened. No authentication negotiated.';
    case 'lcp.failed': return 'Window ended without acknowledgments.';
    case 'ncps.closed': return 'IPCP and IPv6CP stay closed.';
    case 'ipcp.request': return request + ' · Configure-Request · ' + e['address'];
    case 'ipcp.nak': return request + ' · Configure-Nak suggests ' + e['suggested'];
    case 'ipcp.ack': return request + ' · Configure-Ack · ' + e['address'];
    case 'ipcp.opened': return 'Client assigned ' + e['client'];
    case 'ipcp.incomplete': return 'Missing peer acknowledgment. No assignment.';
    case 'ipv6cp.negotiated': return 'Interface identifiers only · client ' + e['clientId'] + ' · peer ' + e['peerId'];
    case 'size.fits': return e['ip'] + ' IP bytes fit in ' + e['ethernetPayload'] + ' bytes.';
    case 'size.rejected': return e['ip'] + ' IP bytes need ' + e['requiredEthernetPayload'] + ' bytes.';
    default: return '';
  }
}

function log(doc:Document,s:Pick<State,'events'|'station'>,label:string,reason?:string) {
  const fold = doc.createElement('details'), summary = doc.createElement('summary');
  summary.textContent = label;
  fold.append(summary);
  if (reason) fold.append(paragraph(doc,reasons[reason]!));
  const sites:Record<string,string> = {
    wire:source(s.station!.route)+' · Layer 1', link:'W06 · Layer 1 · handoff',
    lcp:'W06 · Layer 2 · LCP', ncp:'W06 · Layer 3 · IPCP',
    sign:'W06 · Layer 2 · IPv6CP signpost', pppoe:'W06 · Layer 2 · PPPoE session 8',
  };
  const rows = s.events.filter(e => e['observer']).map(e => [time(e.ms),sites[String(e['observer'])]!,explain(e)]);
  fold.append(table(doc,'X8 · virtual time · IPv4 in default VRF',['Time','Instrument','Observation'],rows));
  return fold;
}

export function openWan(ctx:GateContext,opener:HTMLElement,ticket:WanVisit,refresh:()=>void,roadBusy:boolean,retired?:State) {
  const { doc } = ctx, state = ticket.state;
  const { phase,station,events,attempt,revision,proof } = state;
  function act(action:WanAction) {
    if (ticket.state !== state) return;
    const next = ticket.advance(action,state);
    if (!next) {
      ctx.close();
      ctx.say('This reading is unavailable. No proof added. Reopen the wheel and change the circuit to use a fresh W06 loan.');
      return;
    }
    refresh();
    ctx.say(caption(next));
    openWan(ctx,opener,ticket,refresh,roadBusy,retired);
  }
  const parts:HTMLElement[] = [paragraph(doc,caption(state))];
  const note = (text:string) => parts.push(paragraph(doc,text));
  const button = (label:string,action:WanAction) => parts.push(hallButton(doc,label,() => act(action)));
  let prompt:Prediction | undefined;
  if (phase === 'ready') {
    const visit = ticket.access() === 'available';
    note('Test the copper leg first. The separate handoff runs Point-to-Point Protocol (PPP). This circuit needs pins 1, 2, 3 and 6 and allows up to 100 m.');
    note(visit ? 'Borrow the tester or visit the Copper Warrens for the same read-only measurement.'
      : 'R03 is unavailable on this journey. The W06 loan provides the same test.');
    const group = doc.createElement('fieldset'), title = doc.createElement('legend');
    const choices = doc.createElement('div');
    title.textContent = 'Circuit';
    group.className = 'nq-wan-circuit';
    group.append(title,choices);
    const draft = drafts.get(state) ?? new Map<string,string>();
    drafts.set(state,draft);
    let circuit = (draft.get('circuit') ?? 'intact') as WanCircuit;
    for (const [value,text] of Object.entries(circuits)) {
      const label = doc.createElement('label'), radio = doc.createElement('input');
      radio.type = 'radio';
      radio.name = 'circuit';
      radio.value = value;
      radio.checked = circuit === value;
      radio.onchange = () => {
        circuit = value as WanCircuit;
        draft.set('circuit',circuit);
      };
      label.append(radio,text);
      choices.append(label);
    }
    parts.push(group);
    const test = (route:'loan'|'visit') => act({ type:'test',circuit,route });
    parts.push(hallButton(doc,'Test at W06 loan station',() => test('loan')));
    if (visit) parts.push(hallButton(doc,'Visit R03 to test copper',() => test('visit')));
  }
  if (station) note(source(station.route)+' · Layer 1 · 1 ms · '+explain(events[0]!));
  if (phase === 'carrier') button('Check carrier','carrier');
  if (phase === 'lcp') {
    note('W06 · Layer 1 · 2 ms · '+explain(events.at(-1)!)+'. Link Control Protocol (LCP) needs agreement in both directions.');
    button('Step through LCP','lcp');
  }
  if (phase === 'ipcp') {
    const end = events.at(-1)!;
    note('W06 · Layer 2 · '+time(end.ms)+' · '+explain(end));
    note('IP Control Protocol (IPCP) negotiates an IPv4 address once the link is ready. Watch for the final acknowledgment.');
    button('Step through IPCP','ipcp');
  }
  const closed = events.find(e => e.type === 'ncps.closed');
  if (closed) note('W06 · Layer 3 · '+time(closed.ms)+' · IPCP and IPv6CP stay closed. Neither can start before LCP opens.');
  const address = events.find(e => e.type === 'ipcp.opened' || e.type === 'ipcp.incomplete');
  const sign = events.find(e => e.type === 'ipv6cp.negotiated'), lcp = events.find(e => e.type === 'lcp.opened');
  if (address && sign && lcp) {
    note('W06 · Layer 1 · 2 ms · Carrier up. Layer 2 · '+time(lcp.ms)+' · LCP opened after both ends acknowledged.');
    note('W06 · Layer 3 · '+time(address.ms)+' · The client requested 0.0.0.0. The peer suggested 203.0.113.30. '
      +(address.type === 'ipcp.opened' ? 'The peers agreed. '+explain(address) + '.' : explain(address)));
    note('W06 · Layer 2 · '+time(sign.ms)+' · IPv6CP signpost · The peers negotiated only interface identifiers. No IPv6 address or prefix was assigned.');
  }
  if (phase === 'compare') {
    note('W06 · Layer 2 · Compare PPP over Ethernet (PPPoE) session 8 with a 1,500-byte Ethernet payload. Allow 6 bytes for PPPoE and 2 for the PPP protocol field. No compression, fragmentation or extended MTU here.');
    button('Compare PPPoE sizes','compare');
  }
  const fits = events.find(e => e.type === 'size.fits'), overflow = events.find(e => e.type === 'size.rejected');
  if (fits && overflow) note('W06 · Layer 2 · Session 8 · '+time(fits.ms)+' · 1,492 + 6 + 2 fits in 1,500 bytes. At '
    +time(overflow.ms)+' a 1,493-byte IP packet needs 1,501 bytes.');
  if (phase === 'file') {
    if (!has(state,'ipcp.opened')) button('Check incomplete ticket','review');
    else {
      if (roadBusy) note('Filing X8 retires your unfinished road readings. You can review them at the drawbridge or finish O06 first.');
      prompt = { prompt:'File the client result and the maximum IP packet size (MTU) for the separate PPPoE session.',
        fields:[question('ip','Which IPv4 address did IPCP assign to the client?', '203.0.113.29','0.0.0.0','203.0.113.30'),
          question('mtu','What is the PPPoE MTU in bytes?', ['1500','1,500'],['1492','1,492'],['1493','1,493'])],
        sendLabel:'File X8',onSend:a => act({ type:'file',ip:a['ip']!,mtu:Number(a['mtu']) }) };
    }
  }
  if (proof && !station) note('Retained report · '+source(proof.route)+' copper. LCP opened. IPCP assigned '+proof.fields['ipcp']
    +'. PPPoE MTU '+Number(proof.fields['pppoeMtu']).toLocaleString('en-US')+' bytes. Detailed measurements stayed at the original visit.');
  if (phase === 'failed') button('Retry X8','retry');
  else if (station && !proof) button('Change circuit and retire readings','change');
  if (station) parts.push(log(doc,state,'Read every observation in order'));
  const prior = retired ? [...retired.stale,...(retired.station ? [{ ...retired,reason:'road' }] : [])] : [];
  if (prior.length) note(reasons['road']!);
  for (const old of [...prior,...state.stale]) {
    const label = prior.includes(old) ? 'Before O06 · ' : '';
    parts.push(log(doc,old,label+'Attempt '+old.attempt+' · stale · revision '+old.revision,old.reason!));
  }
  if (prompt && !drafts.has(state)) drafts.set(state,new Map());
  desk(ctx,opener,'The Ancient WAN Crossing','Optional X8 · Attempt '+attempt+' · Revision '+revision,parts,prompt,drafts.get(state));
}

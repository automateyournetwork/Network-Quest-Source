// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { bazaarStart, bgpGates, runBgpTrial, type BgpResult } from '../../domain/network/bgp.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { desk, question, replay, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph } from './hall-reader.ts';
import { fold, sessionCards, trace } from './bazaar-reader.ts';
import { openingCeremony } from './bazaar-practice.ts';
import { practiceButton } from './practice.ts';

const { topology, timerDefaultsS } = bgpGates;
const ciscoS = timerDefaultsS['Cisco-XE-17.x'], rfcSuggestedS = timerDefaultsS['RFC4271-suggestion'];
const titles = { phoenix:'Border Guardian Phoenix', sand:'Treaty sand bowls', kite:'Multihop kite' };
type Place = keyof typeof titles;

// Independent copies of the fixed NW13 worksheets. No campaign or fieldwork host.
export function practice(ctx: GateContext, opener: HTMLElement, place: Place, session?: BgpResult) {
  const { doc } = ctx;
  const parts: HTMLElement[] = [];
  const heading = 'Optional · A and B · IPv4 · VRF default · Virtual seconds · No field credit';
  const restart = () => practice(ctx,opener,place,session);
  function show(result: BgpResult) {
    if (result.outcome === 'authoring-error' || result.residual.credit === 'core-evidence') {
      ctx.error(restart);
      return;
    }
    const right = result.outcome === 'accepted';
    const message = right ? 'Prediction matched. ' : 'Check your prediction. ';
    const report: HTMLElement[] = [hallButton(doc,'Try again',restart)];
    const event = (name: string) => result.events.find(e => e.type === name)!;
    if (place === 'kite') {
      const scope = event('peer.scope'), budget = event('ttl.budget');
      report.unshift(paragraph(doc,message + 'The ' + scope['reason'] + ' path has ' + budget['forwardingRouters']
        + ' forwarding routers. Initial TTL ' + budget['initial'] + '. '
        + (result.residual['canAttempt'] ? 'TTL at peer ' + budget['ttlAtPeer'] + '. The peers may try connecting.'
          : 'The connected check stopped the off-link attempt.') + ' No session started.'));
    } else {
      if (place === 'sand') {
        const hold = result.residual['negotiatedHoldS'] as number;
        report.unshift(paragraph(doc,(right ? 'Timers matched. ' : 'Try the smaller hold time. ')
          + 'The peers agreed on ' + hold + ' s. One third gives a ' + hold / 3 + ' s keepalive interval.'));
      } else {
        const loss = event('transport.failed'), retry = result.events.filter(e => e.type === 'attempt.started')[1]!;
        report.unshift(paragraph(doc,message + 'The connection failed in ' + loss['during'] + '. Both entered '
          + (loss['state'] as string[])[0] + '. Retry at ' + retry.atS + ' s. Both reached Established. No Bad Peer AS here.'));
      }
      report.push(...sessionCards(doc,result));
    }
    desk(ctx,opener,titles[place],heading,report);
  }
  let prediction: Prediction;
  if (place === 'kite') {
    parts.push(paragraph(doc,'Cisco IOS XE · Ordinary eBGP expects a direct peer and sends with time to live (TTL) 1. Each intermediate router spends one. Explicit multihop can reach a remote peer. Both directions have routes here.'));
    prediction = {
      prompt:'Choose a tether and predict whether the peers can attempt a connection.',
      fields:[question('route','Road and settings',['direct','A to B · direct · defaults'],['off','A through R to B · defaults'],
        ['multi','A through R to B · multihop TTL 2 both ways']),question('eligible','Can both try?', ['yes','Yes'],['no','No'])],
      sendLabel:'Check the road',
      onSend(r) {
        const direct = r['route'] === 'direct';
        show(runBgpTrial('hops',{ path:direct ? ['A','B'] : ['A','R','B'],
          endpoints:[topology.A,direct ? topology.B : '203.0.113.2'], multihopTTL:r['route'] === 'multi' ? [2,2] : null },
        { type:'predict-adjacency',canAttempt:r['eligible'] === 'yes' }));
      },
    };
  } else {
    const start = bazaarStart();
    start.peers[1].remoteAs = start.peers[0].asn;
    if (place === 'sand') {
      parts.push(paragraph(doc,'Cisco IOS XE 17.x defaults to 60 s keepalive and 180 s hold. RFC 4271 §10 suggests 90 s hold with keepalives at one third. This exercise takes the lower positive hold offer (§4.2) and uses one third for keepalives.'));
      prediction = {
        prompt:'A offers 180 s and B offers 90 s. Predict the new interval and hold time.',
        fields:[question('timers','Keepalive · hold', ['30','30 s · 90 s'],['60','60 s · 180 s'])],
        sendLabel:'Tip the sand bowls',
        onSend(r) {
          start.peers[1].open.holdS = rfcSuggestedS[1];
          start.suppliedTransport = [{ startS:0, result:'up' }];
          show(runBgpTrial('gates',start,{ type:'compare-timers',ciscoS,rfcSuggestedS,
            negotiatedS:r['timers'] === '30' ? rfcSuggestedS : ciscoS }));
        },
      };
    } else {
      const reading = session ?? runBgpTrial('gates',bazaarStart(),{ type:'inspect',card:bgpGates.readOnlyCard });
      if (reading.outcome === 'authoring-error') { ctx.error(restart); return; }
      parts.push(practiceButton(ctx,opener,'W13',openingCeremony),
        paragraph(doc,'Opening ceremony · Follow the session astrolabe. Find the first message B rejects, then check the clapper.'),
        replay(doc,trace(reading),'Read every message'),
        fold(doc,'Check the clapper',paragraph(doc,'B rejects A’s OPEN. NOTIFICATION 2/2 means Bad Peer AS. Active can be absent even on a successful start.')),
        paragraph(doc,'Separate experiment · The AS numbers now match. A loss during Connect before OPEN returns to Idle here. Losing transport after sending OPEN moves both to Active for a retry after 120 s (RFC 4271 §8.2.2).'));
      prediction = {
        prompt:'Choose a loss. Both sides will retry over a working connection.',
        fields:[question('loss','Supplied loss',['Connect','Before OPEN in Connect'],['OpenSent','After sending OPEN in OpenSent']),
          question('after','Immediate state after the loss','Active','Idle')],
        sendLabel:'Test a lost connection',
        onSend(r) {
          const sent = r['loss'] === 'OpenSent';
          start.suppliedTransport = [{ startS:0,result:sent ? 'lost-before-receive' : 'fails-before-open' },
            { startS:sent ? 122 : 5,result:'up' }];
          show(runBgpTrial('gates',start,{ type:'diagnose',fault:'transport',
            afterLoss:r['after'] === 'Active' ? 'Active' : 'Idle',final:'Established' }));
        },
      };
    }
  }
  desk(ctx,opener,titles[place],heading,parts,prediction);
}

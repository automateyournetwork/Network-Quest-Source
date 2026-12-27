// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { areaProfiles, type AreaResult } from '../../domain/network/areas.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { areaCards, areaGuide, ballot, cardLabel, feedback, minutes, readings, roster, seatGuide, stubCards, times } from './council-records.ts';
import type { CouncilAction, CouncilVisit } from './council-visit.ts';
import { desk, question, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { fold } from './observatory-web.ts';

type State = CouncilVisit['state'];
const drafts = new WeakMap<State,Map<string,string>>();
const { council, range } = areaProfiles;

export function mandate(accord: CouncilVisit['accord']) {
  return accord === 'Link-State' ? 'Link-State Accord · Abraham needs a summary from Area 1 toward Area 0 after the vote and stub map.'
    : accord === 'DUAL' ? 'DUAL Accord · Abraham’s summary assignment is closed. Hold the election and sift the stub map here. Eddie has your special assignment in W11.'
      : 'Unsigned · You can practise here and walk to W12. For O10, walk back to the Observatory in W09, prove both trees and sign either accord.';
}

export function councilCaption(v: CouncilVisit) {
  const { phase,reason } = v.state;
  switch (phase) {
    case 'unsigned': return 'Dora points to the easel. ' + mandate(null);
    case 'ready': return 'Dora needs two officers for one broadcast network. Use Dora to open the roll.';
    case 'election': return 'Bruno is late. Predict who holds each seat as the Council changes.';
    case 'filter': return 'The seats are settled. Sift the announcements for the villages in stub Area 1.';
    case 'summary': return 'The stub has its exit. Help Abraham bind two roads into one summary. Test the gaps before filing.';
    case 'failed': return 'Check your prediction. ' + feedback(reason);
    case 'compare': return 'Review the minutes, then file O10. The Council keeps its seats until a vacancy opens.';
    case 'proven': return 'O10 verified. Dora ties a gold ribbon to the backup’s easel. “Next in line is rather important.”';
  }
}

function prediction(phase: State['phase'], send: (action: CouncilAction) => void): Prediction | undefined {
  if (phase === 'election') return {
    prompt:'Name the DR and backup after each change. Use R1’s cards to check your reading.',
    fields:times.flatMap((t,i) => ballot(t,['Opening','Bruno joins','R3 expires','R2 expires'][i]!)),
    sendLabel:'Hold the election',onSend:a => send({ type:'predict-roles',by:'name',atS:times,
      drThenBdr:times.map(t => [a['dr' + t]!,a['bdr' + t]!]) }),
  };
  if (phase === 'filter') return {
    prompt:'Which LSAs belong on the stub map? Include the default if the villages receive one.',
    fields:stubCards.map(k => question(k,cardLabel(k),['keep','Keep'],['block','Block'])),
    sendLabel:'Sift the announcements',onSend:a => send({ type:'place-routes',keep:stubCards.filter(k => a[k] === 'keep'),
      default:a['stub-exit'] === 'keep' ? 'stub-exit' : null }),
  };
  if (phase === 'summary') return {
    prompt:'Send the range toward the backbone. Choose the local discard setting and predict each probe at Abraham.',
    fields:[question('discard','Local route for the summary',['off','No local discard'],['on','Install Null0']),
      ...range.topology.probeDestinations.map((d,i) => question('probe' + i,'Destination ' + d,'Orchard','Tower','Null0','Backbone','loop'))],
    sendLabel:'Send the summary',onSend:a => send({ type:'summarize',area:range.topology.fromArea,
      range:range.tables.requiredRange,internalDiscard:a['discard'] === 'on',
      probes:range.topology.probeDestinations.map((destination,i) => ({ destination,prediction:a['probe' + i]! })) }),
  };
}

export function openCouncil(ctx: GateContext, opener: HTMLElement, v: CouncilVisit, refresh: () => void, look = false) {
  const { doc } = ctx, { state, accord } = v;
  const { phase, attempt, trace, inspection, stale, fields, abr } = state;
  const advance = (action: CouncilAction) => {
    if (state !== v.state) return;
    if (!v.advance(action,state)) {
      ctx.close();
      ctx.say('The Council could not verify this visit. No proof was added. Reopen the room to check the current attempt.');
      return;
    }
    refresh();
    ctx.say(councilCaption(v));
    openCouncil(ctx,opener,v,refresh);
  };
  if (!look && phase === 'ready') { advance('inspect'); return; }
  const p = (text: string) => paragraph(doc,text);
  const parts: HTMLElement[] = [p(councilCaption(v))];
  if (accord && !fields) parts.push(p(mandate(accord)));
  if (!look && phase === 'failed') parts.push(hallButton(doc,'Start a fresh attempt',() => advance('retry')));
  if (!look && phase === 'compare') parts.push(hallButton(doc,'File the minutes',() => advance('file')));

  if (phase === 'ready' || phase === 'unsigned' || phase === 'election') {
    const { lastHelloS, failsS, joinedS, promotionDelayS } = council.clock;
    parts.push(p(seatGuide),roster(doc),p('The first wait lasts ' + council.tables.waitS + ' s. Bruno arrives at ' + joinedS +
      ' s. R3 sends its last Hello at ' + lastHelloS.R3 + ' s and fails at ' + failsS.R3 + ' s. R2 does the same at ' +
      lastHelloS.R2 + ' s and ' + failsS.R2 + ' s. Allow ' + council.tables.deadS + ' s from the last Hello for expiry and ' +
      promotionDelayS + ' s more to settle in this exercise.'));
  }
  if (inspection) parts.push(fold(doc,'Read R1’s two command cards',...readings(doc,inspection)));
  if (phase === 'filter') {
    parts.push(p(areaGuide),p('This stub has a DR and Full neighbours. Abraham blocks ASBR summaries and external routes. Ordinary network summaries may enter. He sends a default so the villages can reach the outside.'),
      areaCards(doc,stubCards,'Sifter · candidate LSAs'));
  }
  if (phase === 'summary') {
    parts.push(p('The Black Hole offers a drain for ' + range.tables.requiredRange + '. A matching /24 still wins. Without a local discard, the default takes an uncovered address back to Backbone, which follows the summary to Abraham.'),
      table(doc,'Abraham · Area 1 toward Area 0',['Road','Destination','Cost'],[
        ...Object.entries(range.tables.components).map(([prefix,c]) => [c.via,prefix,String(c.cost)]),
        ['Backbone','0.0.0.0/0','Default']]),
      p('The type 3 summary uses the higher component cost here. Abraham keeps the more specific local roads.'));
  }
  if (fields) {
    const dr = fields['dr'], bdr = fields['bdr'], routes = fields['routes'];
    parts.push(p('Retained · ' + accord + ' Accord · Area 1 · ' + fields['area'] + '. ' +
      (abr ? 'Abraham sent the range to the backbone.' : 'Abraham’s summary assignment is closed.')));
    if (!trace && Array.isArray(dr) && Array.isArray(bdr) && Array.isArray(routes)) parts.push(
      table(doc,'Election · settled seats',['Time','DR','Backup'],times.map((t,i) => [t + ' s',String(dr[i]),String(bdr[i])])),
      areaCards(doc,stubCards.filter(k => routes.includes(k)),'Area 1 · retained LSAs'));
    if (abr) parts.push(p('Abraham · Area ' + abr['from'] + ' → Area ' + abr['to'] + ' · ' + abr['summary'] + ' · gap → ' + abr['gap']));
  }
  function details(result: AreaResult) { return minutes(doc,result); }
  if (trace?.summary) parts.push(details(trace.summary));
  if (trace?.filter) parts.push(details(trace.filter));
  if (trace) parts.push(minutes(doc,trace.election));
  for (const old of stale) {
    const reports = [old.trace?.election,old.trace?.filter,old.trace?.summary].flatMap(t => t ? [details(t)] : []);
    parts.push(fold(doc,'Attempt ' + old.attempt + ' · stale',p(feedback(old.reason)),...reports));
  }
  const prompt = look ? undefined : prediction(phase,advance);
  if (prompt && !drafts.has(state)) drafts.set(state,new Map());
  desk(ctx,opener,'The Election Nobody Wanted','W10 · OSPFv2 · IPv4 · VRF default · Attempt ' + attempt,
    parts,prompt,drafts.get(state));
}

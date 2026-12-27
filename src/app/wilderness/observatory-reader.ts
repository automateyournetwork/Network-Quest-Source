// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { ospfProfiles, type OspfPrediction } from '../../domain/network/ospf.ts';
import { accordPanel } from './accord-reader.ts';
import { dispatchPanel } from './dispatch.ts';
import { desk, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { inspectWeb, type ObservatoryAction, type ObservatoryVisit, type WebForecast } from './observatory-visit.ts';
import { adjacencyList, fold, greeting, log, routes, routeText, webDiagram } from './observatory-web.ts';

type State = ObservatoryVisit['state'];
const drafts = new WeakMap<State,HTMLFormElement>();
const stops = ['C','E','B','D'];
// Every simple path from A to D in the intact graph. Keep the old
// possibilities on the second ballot so that a stale route can be tried.
const paths = ['ABD','ABCD','ABCED','ACD','ACBD','ACED'];
const prompt = 'Add the link costs from A. Enter the least total for each router and tick every cheapest path to D.';
export function forecastForm(doc: Document, send: (input: WebForecast) => void, practice?: OspfPrediction) {
  const form = doc.createElement('form');
  form.className = 'nq-web-form';
  function number(parent: HTMLElement, name: string, text: string) {
    const label = doc.createElement('label'), input = doc.createElement('input');
    input.name = name;
    input.inputMode = 'numeric';
    input.required = true;
    input.pattern = '[0-9]+';
    input.maxLength = 3;
    input.title = 'Enter a whole number from 0 to 999';
    label.append(text,input);
    parent.append(label);
    return input;
  }
  const area = practice ? null : number(form,'area','Set C’s area on the link to A');
  form.append(paragraph(doc,prompt));
  function ballot(phase: string, title: string) {
    const group = doc.createElement('fieldset'), legend = doc.createElement('legend');
    legend.textContent = title;
    const totals = doc.createElement('div'), choices = doc.createElement('div');
    const costs = stops.map(r => number(totals,phase+r,'To ' + r));
    const selected = new Set<string>();
    for (const path of paths) {
      const label = doc.createElement('label'), box = doc.createElement('input');
      box.type = 'checkbox';
      box.name = phase + 'Path';
      box.value = path;
      box.onchange = () => { if (box.checked) selected.add(path); else selected.delete(path); };
      label.append(box,routeText(path));
      choices.append(label);
    }
    group.append(legend,totals,choices);
    form.append(group);
    return () => ({ costs: Object.fromEntries(costs.map((input,i) => [stops[i]!,Number(input.value)])), pathsToD: [...selected] });
  }
  const before = practice ? () => practice : ballot('before','Before · A–C repaired');
  const after = ballot('after','After · A–C repaired, C–B gone');
  const submit = doc.createElement('button');
  submit.type = 'submit';
  submit.textContent = practice ? 'Test my tree' : 'Repair and send Hellos';
  form.append(submit);
  form.onsubmit = event => {
    event.preventDefault();
    send({ type: 'repair-and-predict', edit: { 'C.area': area ? Number(area.value) : ospfProfiles.web.topology.area },
      before: before(), after: after() });
  };
  return form;
}

export function feedback(reason?: string) {
  switch (reason) {
    case 'area-mismatch': return 'A rejected C’s Hello. Check both area numbers. This pair is still Down, so the exercise stopped before SPF.';
    case 'path-uses-failed-CB': return 'The old thread still uses C–B. Remove both directions before building the second tree.';
    case 'incomplete-equal-paths': return 'One equal route is missing. Follow every tied predecessor of D back to A.';
    case 'duplicate-path': return 'Trace each route only once.';
    case 'missing-path': return 'Mark the least-cost route as well as its cost.';
    default: return 'Compare your ' + (reason === 'nonminimum-before' ? 'first' : 'second') +
      ' tree with the installed costs. A direct link can cost more than a detour.';
  }
}

export function webCaption({ phase, trace, accord }: State, justSigned = false) {
  switch (phase) {
    case 'ready': return 'A silk bridge hangs loose above the canopy. “Eight feet and nowhere to put them,” sighs Dijkstra. Use Dijkstra to help.';
    case 'predict': return 'Osprey found a rejected Hello on A–C. Match the area, then predict the two maps before you touch the silk.';
    case 'adjacent': return 'A and C reached Full. The neighbours have synchronized their databases. Now build the shortest-path tree from A.';
    case 'before': return 'The first web holds. Check the path to D, then pluck C–B out of the harp.';
    case 'severed': return 'The branch snaps. Revision 1 is stale. Wait for all five routers to agree on the new map before tracing another path.';
    case 'after': return 'Two threads ring the same note. Both routes to D cost the same. Equal-cost multipath (ECMP) keeps both first hops.';
    case 'failed': return 'Check your prediction. ' + feedback(trace?.reason);
    case 'proven': return 'O09 verified · ' + (accord ? accord + (justSigned ? ' Accord signed.' : ' Accord already signed.') :
      'Dijkstra lays the two charts of the Cartographers’ Accord beside your report.');
  }
}

function ballotRecord(doc: Document, answer: WebForecast) {
  const rows = [answer.before,answer.after].map((tree,i) => [i ? 'After' : 'Before',
    stops.map(r => r + ' ' + tree.costs[r]).join(', '),tree.pathsToD.map(routeText).join('\n') || 'None']);
  return table(doc, 'Your prediction · C area ' + answer.edit['C.area'],['Map','Costs','Routes to D'],rows);
}

export function openObservatory(ctx: GateContext, opener: HTMLElement, visit: ObservatoryVisit, refresh: () => void, look: boolean) {
  const { doc } = ctx, { state } = visit;
  const { phase, attempt, fields, trace, answer, card } = state;
  const message = state.offerAccord && !visit.canOfferAccord()
    ? 'This visit ended. Return to the Observatory to check your current report.' : webCaption(state, visit.accord.status === 'signed');
  const content: HTMLElement[] = [paragraph(doc,message)];
  if (phase === 'proven') {
    const letter = dispatchPanel(doc,visit.dispatchSource,'W09');
    if (letter) content.push(letter);
  }
  if (state.accord && visit.accord.status === 'signed') {
    content.push(paragraph(doc,visit.accord.backed
      ? 'Recorded on your account. Your save slot is unchanged.' : 'Signed in memory for this guest adventure.'));
  }
  if (state.offerAccord && !look && visit.canOfferAccord()) {
    content.push(accordPanel(doc,visit.accord,visible => {
      refresh();
      ctx.say(webCaption(visit.state, true));
      if (visible) openObservatory(ctx,opener,visit,refresh,false);
    }));
  }
  function act(action: ObservatoryAction) {
    if (visit.state !== state) return;
    if (!visit.advance(action,state)) {
      ctx.close();
      ctx.say('The web could not be verified. No proof was added. Revisit the Observatory for a fresh reading.');
      return;
    }
    refresh();
    ctx.say(webCaption(visit.state));
    if (action === 'retry') ctx.close();
    else openObservatory(ctx,opener,visit,refresh,false);
  }
  function button(label: string, action: ObservatoryAction) {
    if (!look) content.push(hallButton(doc,label,() => act(action)));
  }
  if (phase === 'ready' || phase === 'predict') {
    const start = card ?? inspectWeb();
    if (phase === 'ready') {
      content.push(paragraph(doc,'Open Shortest Path First (OSPFv2) runs directly over IPv4, protocol 89. Neighbours use Hellos to find one another. A received one from C but did not accept it.'),
        greeting(doc,start), paragraph(doc,'Both use the same options and have authentication off. Other pairs are Full.'));
      button('Compare the neighbours','inspect');
    } else {
      content.push(paragraph(doc,'A expects area ' + ospfProfiles.web.topology.endpoints.A.area + '. C sends area ' +
        start.residual.cArea + '. The harp shows configured costs in both directions. × marks the unavailable link.'),
        fold(doc,'Read the original interface card',greeting(doc,start)));
    }
    content.push(webDiagram(doc,start),fold(doc,'Read the links as a list',adjacencyList(doc,start)));
    if (phase === 'predict' && !look) {
      if (!drafts.has(state)) drafts.set(state,forecastForm(doc,act));
      content.push(drafts.get(state)!);
    }
  }
  if (phase === 'failed') button('Start a fresh attempt','retry');
  if (phase === 'adjacent') {
    const progress = doc.createElement('ol');
    progress.className = 'nq-silk-progress';
    progress.setAttribute('aria-label','A–C neighbour states');
    for (const e of trace!.events) if (e.type === 'neighbor.checkpoint') {
      const item = doc.createElement('li');
      item.textContent = e.state;
      progress.append(item);
    }
    content.push(progress,paragraph(doc,'A Hello alone will not do. The pair negotiates the exchange, compares descriptions and asks for missing records.'),
      log(doc,trace!));
    button('Run SPF from A','trace');
  }
  if (phase === 'severed') button('Recalculate the web','rebuild');
  if (fields) {
    const pathsAt = (key: string) => (fields[key] as readonly string[]).map(routeText).join(' and ');
    content.push(paragraph(doc, (trace ? 'Field report' : 'Retained report') + ' · Area ' + fields['area'] +
      ' · A–C ' + fields['neighbor'] + '. Before ' + pathsAt('before') + ' at ' + fields['beforeCost'] +
      '. After ' + pathsAt('after') + ' at ' + fields['afterCost'] + '.'));
    if (!trace) content.push(paragraph(doc,'Use the orrery for a fresh rehearsal.'));
  }
  if (trace && phase !== 'adjacent') {
    const installed = trace.events.filter(e => e.type === 'spf.installed');
    const current = installed.at(-1);
    if (current && phase !== 'severed') {
      content.push(paragraph(doc,'Thick strands show least-cost branches. × marks a missing link.'),webDiagram(doc,trace,!look),
        routes(doc,current));
      if (phase === 'before') button('Cut C–B','cut');
      if (phase === 'after') button('File both trees','file');
      if (installed.length > 1) content.push(fold(doc,'Compare the first tree · stale',routes(doc,installed[0]!)));
    } else content.push(webDiagram(doc,trace));
    content.push(fold(doc,'Read the links as a list',adjacencyList(doc,trace)),fold(doc,'See every step',log(doc,trace)));
  }
  if (answer) content.push(ballotRecord(doc,answer));
  for (const prior of state.stale) content.push(fold(doc,'Attempt ' + prior.attempt + ' · stale',
    paragraph(doc,feedback(prior.trace!.reason)),ballotRecord(doc,prior.answer!),log(doc,prior.trace!)));
  content.push(fold(doc,'How to read the harp',
    paragraph(doc,'Shortest Path First (SPF) starts at A with cost zero. Follow the cheapest unsettled total. Test each neighbour by adding the edge cost. Replace a dearer total and keep both parents on a tie.'),
    paragraph(doc,'The first map includes a repaired A–C. The second loses C–B in both directions. This single-area lab uses configured costs and represents flooding by a synchronized link-state database. Seconds are illustrative.')));
  desk(ctx,opener,'The Spider’s Perfect Web','W09 · Attempt ' + attempt + ' · A · IPv4 · VRF default',content);
}

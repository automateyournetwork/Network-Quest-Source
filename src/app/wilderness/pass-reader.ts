// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { eigrpProfiles, type EigrpEvent, type PassAnswers } from '../../domain/network/eigrp.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { desk, question, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { fold } from './observatory-web.ts';
import type { PassAction, PassVisit } from './pass-visit.ts';

const { pass, hub } = eigrpProfiles;
type State = PassVisit['state'];
const drafts = new WeakMap<State,Map<string,string>>();
const list = (items: readonly string[]) => items.join(' and ') || 'none';
const roles = { successor:'successor', 'feasible-backup':'feasible successor', 'fails-feasibility':'fails feasibility' };

export function assignment(accord: PassVisit['accord']) {
  if (accord === 'DUAL') return 'DUAL Accord · After the detour, help Eddie stop queries at the hub and catch gaps in the summary.';
  if (accord) return 'Link-State Accord · Eddie’s hub assignment is closed. Find the detour here. Abraham has your assignment at W10.';
  return 'Unsigned · Practise at the compass or continue to W12. For O11, return to W09, prove both trees and sign either accord.';
}

function feedback(events: readonly EigrpEvent[]) {
  const last = events.at(-1);
  const error = last?.type === 'boundary.checked' || last?.type === 'prediction.checked' ? last.errors[0] : null;
  switch (error) {
    case 'incorrect-neighbor-role': return 'The lowest eligible total wins. Another neighbour can pass the same safety test and wait in reserve.';
    case 'rd-not-below-fd':
    case 'unsafe-immediate-detour':
    case 'total-alone-insufficient': return 'Compare each report with the historical FD. A close total cannot establish a safe detour.';
    case 'loop-freedom-unproven-not-a-proven-loop': return 'Failing this test leaves loop freedom uncertain. It does not prove a loop.';
    case 'healthy-successor-omitted': return 'Test sharing while X is still up. Include the successor.';
    case 'eligible-sharing-member-omitted': return 'There is room for three. Which backup passes both tests?';
    case 'feasible-backup-avoids-query': return 'An eligible replacement can take over immediately. A query would be needed if none qualified.';
    case 'unstubbed-West-queried': return 'West still receives a query. Check its notification to H.';
    case 'unstubbed-East-queried': return 'East still receives a query. Check its notification to H.';
    case 'summary-does-not-signal-stub-status': return 'A summary alone tells H nothing about the spokes. Both still receive queries.';
    case 'spokes-queried': return 'H heard no stub notifications. Both spokes still receive queries.';
    case 'no-summary': return 'Both spokes are quiet but the gaps take the default. Check the summary and its local discard.';
    default: return 'Variance can include a longer route only if its report passes feasibility.';
  }
}

export function passCaption(v: PassVisit) {
  const { phase,events,hub,fields } = v.state;
  switch (phase) {
    case 'unsigned': return assignment(null);
    case 'ready': return 'Eddie’s party is stranded on the near ridge. Use Eddie to find a safe detour before X falls.';
    case 'predict': return 'Which pass could take the party immediately? Predict before the rockslide.';
    case 'sharing': return 'Two trails can share the load. Eddie has reset variance to 1. Now lose X.';
    case 'cut': return 'X has fallen. Check the new successor, then send the party’s packet.';
    case 'boundary': return 'Eddie waves from the next ridge. At hub H, keep queries out of both spoke kingdoms.';
    case 'failed': return 'Check your prediction. ' + feedback(hub.length ? hub : events);
    case 'compare': return 'Compare the actual trail with your plan. File O11 when you have checked the result.';
    case 'proven': return 'O11 verified. The party’s packet left by ' + fields?.['afterLoss'] + '. Eddie opens his pouch and releases a very relieved compass.';
  }
}

function prediction(phase: State['phase'], send: (action: PassAction) => void): Prediction | undefined {
  if (phase === 'predict') {
    type Role = keyof typeof roles;
    type Peer = keyof typeof pass.interfaces;
    const peers = pass.state.up;
    return {
      prompt:'Mark each trail, test unequal-cost sharing with all links up, then predict the detour at variance 1.',
      fields:[...peers.map(peer => question(peer,'Role of ' + peer,['successor','Successor'],
        ['feasible-backup','Feasible successor'],['fails-feasibility','Fails feasibility'])),
        question('sharing','Who installs at variance 2?',...['X','Y','Z','XY','XZ','YZ','XYZ','none']
          .map(s => [s,s === 'none' ? 'None' : [...s].join(' + ')] as [string,string])),
        question('via','First hop when X falls',...peers),
        question('query','Does R11 need to query?', ['yes','Yes'],['no','No'])],
      sendLabel:'Test variance 2',onSend:a => send({ type:'predict-detour',
        roles:{ X:a['X'] as Role,Y:a['Y'] as Role,Z:a['Z'] as Role },
        variance2:peers.filter(peer => a['sharing']!.includes(peer)),afterXLoss:a['via'] as Peer,query:a['query'] === 'yes' }),
    };
  }
  if (phase === 'boundary') return {
    prompt:'Configure each spoke and H. Let C withdraw its road, watch the query, inspect the new table and probe all four addresses.',
    fields:[...hub.initial.connectedSpokes.map(peer => question(peer,peer + ' announces',
      ['ordinary','Ordinary peer'],['stub','Stub · connected'])),
      question('summary','H advertises toward both spokes',['off','Individual routes'],
        ['on',hub.target.aggregate + ' with a local Null0'])],
    sendLabel:'Test the boundary',onSend:a => send({ type:'test-boundary',configure:{
      stubConnected:hub.initial.connectedSpokes.filter(peer => a[peer] === 'stub'),
      hubSummary:a['summary'] === 'on' ? hub.target.aggregate : null },retest:['watch-query','inspect-routes','probe'] }),
  };
}

function reports(doc: Document, cards: readonly EigrpEvent[], stale: boolean) {
  const readings = cards.filter(e => e.type === 'card.read');
  return fold(doc, (stale ? 'Stale · ' : '') + 'Engineer view · IOS XE style · ' + readings[0]!.t + ' s',
    ...readings.map(card => table(doc,card.command + ' · ' + card.router + ' · ' + card.t + ' s · ' + card.prefix,
      ['Peer','Total / RD','Successor · annotated FD'],card.rows.map(r =>
        [r.via,String(r.cd) + ' / ' + r.rd,card.successor + ' · FD ' + card.fd]))),
    paragraph(doc,'The ordinary view shows the successor and feasible backups. The all-links view also shows known reports that fail feasibility.'));
}

function forecast(doc: Document, input: PassAnswers['detour']) {
  return paragraph(doc,'Your plan · ' + pass.state.up.map(peer => peer + ' ' + roles[input.roles[peer]]).join(', ') +
    '. Variance 2 · ' + list(input.variance2) + '. After loss · ' + input.afterXLoss + (input.query ? ' with a query.' : ' without a query.'));
}

function crossing(doc: Document, events: readonly EigrpEvent[]) {
  const parts: HTMLElement[] = [];
  for (const e of events) {
    switch (e.type) {
      case 'topology.compared':
        parts.push(table(doc,'Before the slide · feasibility',['Trail','RD against FD','Role and total'],
          e.rows.map(r => [r.via,r.rd + (r.passes ? ' < ' : ' ≥ ') + e.fd,roles[r.role] + ' · ' + r.cd])));
        break;
      case 'sharing.trial':
        parts.push(paragraph(doc,'Variance ' + e.variance + ' · ' + list(e.installed) + ' install. The window is ' +
          e.variance + ' × ' + e.best + ' = ' + e.window + '. Even inside it, ' + e.excluded.map(r => r.via).join(', ') +
          ' fails feasibility. A loop is possible, never proven by that test alone.'));
        break;
      case 'trial.closed':
        parts.push(paragraph(doc,'Trial closed · back to variance ' + e.variance + ' with ' + list(e.installed) + ' installed.'));
        break;
      case 'successor.changed':
        parts.push(paragraph(doc,'1 s · R11 installs ' + e.via + ' immediately. N stays ' + e.route + '. Queries · ' + list(e.queries) +
          '. Current distance ' + e.cd + '. The historical minimum stays at FD ' + e.fd + '.'));
        break;
      case 'party.lookup':
        parts.push(paragraph(doc,'Party packet · ' + e.to + ' matches ' + e.match + ' → ' + e.via + ' via ' + e.nextHop +
          ' on ' + e.out + '. This checks the next hop only.'));
        break;
      case 'card.read': parts.push(reports(doc,[e],false)); break;
    }
  }
  return parts;
}

// Keep the changing trails visible inside the reader too. The party's
// letter appears only after a lookup, including on an incorrect forecast.
function trails(doc: Document, events: readonly EigrpEvent[]) {
  const board = doc.createElement('div');
  board.className = 'nq-pass-trails';
  const sharing = events.find(e => e.type === 'sharing.trial');
  const lost = events.find(e => e.type === 'link.lost');
  const installed = events.find(e => e.type === 'successor.changed');
  const packet = events.find(e => e.type === 'party.lookup');
  for (const peer of pass.state.up) {
    const tag = doc.createElement('span');
    const chosen = installed ? peer === installed.via : sharing?.installed.includes(peer);
    const status = peer === lost?.via ? 'down' : peer === packet?.via ? 'packet' : peer === installed?.via ?
      'successor' : chosen ? 'sharing trial' : 'excluded';
    tag.textContent = 'R11 ' + (chosen ? '→ ' : '× ') + peer + ' · ' + status;
    tag.classList.toggle('chosen',!!chosen);
    board.append(tag);
  }
  return board;
}

function boundary(doc: Document, events: readonly EigrpEvent[]) {
  const parts: HTMLElement[] = [], log: string[] = [];
  for (const e of events) {
    switch (e.type) {
      case 'hub.peer-notifications': log.push('Stub notifications · ' + list(e.receivedFrom)); break;
      case 'hub.summary-table': log.push('Advertise ' + list(e.advertisedToBoth) + '. Local discard · ' + (e.localDiscard?.via ?? 'none')); break;
      case 'hub.query-received': log.push(e.from + ' asks H about ' + e.prefix + ' · ' + e.rd); break;
      case 'hub.scope': log.push(e.queried.length ? 'Query ' + list(e.queried) : 'No spokes queried'); break;
      case 'hub.query-sent': log.push('H queries ' + e.to); break;
      case 'hub.reply-received': log.push(e.from + ' replies · ' + e.rd); break;
      case 'hub.reply-sent': log.push('H replies to ' + e.to + ' · ' + e.rd); break;
      case 'hub.table':
        parts.push(table(doc,'H · query trace',['Step','Observation'],log.map((line,i) => [String(i+1),line])),
          paragraph(doc,'Still advertising to both spokes · ' + list(e.advertisedToBoth)),
          table(doc,'Remaining routes at H',['Network','Via'],e.routes.map(r => [r.prefix,r.via])));
        break;
      case 'hub.lookups':
        parts.push(table(doc,'Probe results at H',['Destination','Longest match','Action'],
          e.rows.map(r => [r.to,r.match,r.via + (r.reason ? ' · discard gap' : '')])));
        break;
    }
  }
  return parts;
}

export function openPass(ctx: GateContext, opener: HTMLElement, visit: PassVisit, refresh: () => void, look = false) {
  const { doc } = ctx, { state,accord } = visit;
  const { phase,cards,events,hub:trace,prediction:plan,attempt,fields,stub } = state;
  function advance(action: PassAction) {
    if (state !== visit.state) return;
    if (!visit.advance(action,state)) {
      ctx.close();
      ctx.say('The pass record could not be verified. No proof was added. Reopen W11 and inspect the current attempt.');
      return;
    }
    refresh();
    ctx.say(passCaption(visit));
    openPass(ctx,opener,visit,refresh);
  }
  if (!look && phase === 'ready') { advance('inspect'); return; }
  const p = (words: string) => paragraph(doc,words);
  const parts: HTMLElement[] = [p(passCaption(visit))];
  if (accord && !fields) parts.push(p(assignment(accord)));
  if (!look) {
    if (phase === 'sharing') parts.push(hallButton(doc,'Lose X',() => advance('cut')));
    if (phase === 'cut') parts.push(hallButton(doc,'Send the party',() => advance('lookup')));
    if (phase === 'failed') parts.push(hallButton(doc,trace.length ? 'Retry the hub' : 'Retry the crossing',() => advance('retry')));
    if (phase === 'compare') parts.push(hallButton(doc,'File O11',() => advance('file')));
  }
  if (phase === 'unsigned' || phase === 'ready' || phase === 'predict') {
    const { rows,priorFD } = pass.topologies.N;
    parts.push(p('R11 needs a route to N · ' + pass.destination.prefix + '. Each neighbour reports its remaining distance (RD). Add our link to get the total. These are illustrative points.'),
      table(doc,'R11 · healthy passes · 0 s',['Trail','Report + link','Total'],pass.state.up.map(via => {
        const { rd,link } = rows[via];
        return [via,rd + ' + ' + link,String(rd + link)];
      })),
      p('Feasible distance (FD) is the lowest total since the route last settled. Here it is ' + priorFD +
        '. A report must be strictly below FD. Equality fails. The best eligible total wins (successor). Another eligible trail can take over without a query (feasible successor).'),
      p('Variance 2 allows unequal costs. Include each eligible total below twice the best. We have three slots and no tie at the limit.'));
  }
  if (fields) {
    parts.push(p('Retained O11 · FD ' + fields['fd'] + '. Backup ' + fields['feasible'] + '. Excluded ' + fields['excluded'] +
      '. Variance 2 · ' + fields['variance2'] + '. After loss · ' + fields['afterLoss'] + ' with no query.'));
    if (stub) parts.push(p('H · stubs ' + stub['spokes'] + '. Summary ' + stub['summary'] + '. Gaps reach ' + stub['gap'] + '. No spokes queried.'));
  }
  if (events.length) parts.push(trails(doc,events));
  if (trace.length) parts.push(...boundary(doc,trace));
  if (plan) parts.push(forecast(doc,plan));
  parts.push(...crossing(doc,events));
  if (cards.length) parts.push(reports(doc,cards,events.some(e => e.type === 'link.lost')));
  for (const old of state.stale) {
    const history = old.hub.length ? boundary(doc,old.hub) : crossing(doc,old.events);
    parts.push(fold(doc,'Attempt ' + old.attempt + ' · stale',p(feedback(old.hub.length ? old.hub : old.events)),
      ...(old.prediction ? [forecast(doc,old.prediction)] : []),...history));
  }
  if (phase === 'boundary') {
    parts.push(p('Separate exercise · C is the core. H connects it to East and West. Each spoke has only one exit. A stub notification tells H to skip that peer when asking for another route.'),
      table(doc,'At H before C loses ' + hub.fault.prefix,['Network','Via'],hub.initial.routes.map(r => [r.prefix,r.via])),
      p('Send one summary toward both spokes. The remaining /24 must still win. A local Null0 catches gaps inside the summary before they reach the default. Keep outside traffic on the default.'));
  }
  const prompt = look ? undefined : prediction(phase,advance);
  if (prompt && !drafts.has(state)) drafts.set(state,new Map());
  desk(ctx,opener,'The Mountain Pass Collapse','W11 · EIGRP · IPv4 · AS 11 · VRF default · Attempt ' + attempt,
    parts,prompt,drafts.get(state));
}

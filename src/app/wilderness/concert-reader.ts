// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { concertStart, echoValley, type EchoIntervention, type MulticastEvent } from '../../domain/network/multicast.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import type { ConcertAction, ConcertVisit, TicketAction } from './concert-visit.ts';
import { desk, question, replay, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';

type State = ConcertVisit['state'];
type Ticket = ConcertVisit['ticket'];
const drafts = new WeakMap<State | Ticket,Map<string,string>>();
const group = '239.1.1.1', alias = '239.129.1.1';
const { source, RP, graph } = echoValley;
const mac = '01:00:5e:01:01:01';
const flood = 'audience monitor other router';
const joined = 'audience router';
const seats = 'The audience seats joined ' + group + '. The other seats joined ' + alias +
  '. Monitor is empty. Both uplink and router face multicast routers. The music comes in on uplink.';
const rules = 'IGMP reports tell a snooping switch which ports want an IP group. Here, send known data to member and multicast-router ports in VLAN 30. Never send a copy back through ingress.';
const mapping = 'Ethernet starts with 01:00:5e and copies the low 23 bits. Of the 28 variable group bits, five disappear. In the second octet, 129 and 1 differ only in the high bit.';
const reverse = 'Lyre checks the reverse path (RPF). Accept a copy only on the interface Lyre would use to reach the tree’s root. The shared tree (*,G) leads to Rupert, the rendezvous point. The source tree (S,G) leads to Stage.';
const notes: Record<string,string> = {
  macs: mapping, groupsPerMac: 'Each of five omitted bits can take two values. Two to the fifth power gives 32 groups per MAC.',
  egress:'Keep audience and router. Exclude uplink, the incoming port. The other seats are listening to a different IP group.',
  sharedToward:'The shared tree points back to Rupert, one link west of Lyre.',
  sourceToward:'The new tree points back to Stage through North. A late copy via Rupert now fails.',
  decisions:'Compare each arrival to the incoming interface for that beat. At 13 ms Lyre switches trees. A west copy fails after the switch.',
  'port-not-approved':'The monitor seat has no approval. Only audience can receive a static join here.',
  'upstream-drop':'The source tree expects north. West fails RPF before the switch can see the stream.',
  'missing-retest-observation':'The listener was left unchecked. A switch egress list cannot establish receipt. Run a new test with the listener.',
  'wrong-report-group':'The new report names the other song. The same MAC still points to two different groups.',
  'no-renewed-report':'A query asks who is listening. The switch also needs a fresh report for the right group.',
  'entry-expired':'The switch aged out the membership. Renew the report under a querier or request an approved static join.',
  'wrong-mac-count':mapping,
  'wrong-flood-comparison':'The alternative floods all four remaining ports in the VLAN. Only the live unregistered policy sends solely toward routers.',
  'wrong-local-control':'The 224.0.0.5 control uses protocol 89. Here that local data floods to every other VLAN 30 port.',
  'receipt-contradicts-claim':'Check the final listener row. The audience did receive this retest.',
  configuration:'Setup changed. Repeat the instrument and listener checks.',
  'new-image':'Filing O16 closed this instrument. Take a fresh sample for X5.',
};
function fold(doc:Document, label:string, ...children:HTMLElement[]) {
  const details = doc.createElement('details'), title = doc.createElement('summary');
  title.textContent = label;
  details.append(title,...children);
  return details;
}
export function topology(doc: Document) {
  const nodes = Object.entries(graph.nodes).map(([name,ip]) => [name,ip,
    graph.edges.filter(([a,b]) => a === name || b === name).map(([a,b]) => a === name ? b : a).join(', ')]);
  return [paragraph(doc,reverse), paragraph(doc,'At Lyre · west to Rupert, north to North, east to Side. Only grove leads down to the switch. Each link costs one.'),
    table(doc,'The two paths · IPv4 · default VRF',['Node','Address','Neighbours'],nodes)];
}
export function routeCard(doc:Document, event:MulticastEvent) {
  const c = event['card'] as { command:string; router:string; vrf:string; family:string; ms:number;
    rows:{ key:string[]; tree:string; incoming:string; outgoing:string[] }[] };
  return table(doc,[c.command,c.router,c.family,'VRF ' + c.vrf,c.ms + ' ms'].join(' · '),['Tree','Incoming','Outgoing'],
    c.rows.map(r => ['(' + r.tree + ') · ' + r.key.join(',\n'),r.incoming,r.outgoing.join(', ')]));
}
const list = (v:unknown) => (v as readonly string[]).join(', ');
function describe(e:MulticastEvent) {
  const ports = () => list(e['ports']);
  switch (e.type) {
    case 'mapping.compared': return Object.entries(e['macs'] as Record<string,string>).map(pair => pair.join(' → ')).join(' · ')
      + ' · ' + e['groupsPerMac'] + ' possible IP groups per MAC.';
    case 'tree.selected': return 'Reverse path · ' + list(e['reversePath']) + ' toward ' + e['target'] + '.';
    case 'source.joined': return 'Lyre switches to the source tree toward ' + e['toward'] + '.';
    case 'rpf.accepted': return 'RPF pass · ' + e['arrival'] + ' matches ' + e['required'] + '. Forward to ' + list(e['outgoing']) + '.';
    case 'rpf.dropped': return 'RPF drop · ' + e['arrival'] + ' arrived, ' + e['required'] + ' required. No output.';
    case 'stream.egress': return e['group'] + ' · ' + (e['mac'] ? e['mac'] + ' · ' : '') + (e['reason'] ? e['reason'] + ' · ' : '') + 'out ' + ports();
    case 'stream.unseen': return 'No copy reached the switch.';
    case 'report.seen': return 'IGMP report from ' + e['port'] + ' for ' + e['group'] + ' to ' + e['destination']
      + '. Out ' + list(e['reportEgress']) + '. Switch expiry ' + e['expiresMs'] + ' ms.';
    case 'query.sent': return 'General query from ' + e['by'] + ' to ' + e['destination'] + '.';
    case 'stream.received': return 'Audience received ' + e['group'] + '.';
    case 'stream.absent': return 'Audience heard nothing. ' + (e['reason'] === 'upstream-drop' ? 'Upstream drop.' : 'No copy on this port.');
    case 'membership.expired': return e['port'] + ' membership expired for ' + e['group'] + '.';
    case 'membership.static': return 'Static join installed for ' + e['group'] + ' on ' + e['port'] + '.';
    case 'static.refused': return 'Static join refused on ' + e['port'] + '.';
    case 'configuration.changed': return e['field'] === 'querier' ? 'Querier enabled.' : 'Static join approved.';
    case 'alias.comparison': return 'Alias · ' + e['group'] + ' · ' + e['mac'] + ' · out ' + ports();
    case 'control.flood': return 'Local control · ' + e['group'] + ' · protocol ' + e['protocol'] + ' · TTL ' + e['ttl'] + ' · out ' + ports();
    case 'flood.comparison': return 'Alternative flood · ' + e['group'] + ' · out ' + ports();
    default: return e.type;
  }
}
function witnesses(station?:Ticket['station']) {
  const labels:Record<string,string> = { tree:'Lyre · L3', member:'IGMP host link', ear:'Listener', desk:'Setup',
    snoop:station ? (station.route === 'visit' ? 'C03 visit' : 'W16 loan') + ' · L2' : 'Switch · L2' };
  return labels;
}
function trace(doc:Document, events:readonly MulticastEvent[], station?:Ticket['station']) {
  const labels = witnesses(station);
  const lines = events.map(e => e.ms + ' ms · ' + labels[e.observer] + ' · ' + describe(e));
  return replay(doc,lines,'All observations in order');
}
function count() { return question('count','How many IPv4 groups can share this MAC?', '1','16','32'); }
function choices(id:string, label:string, ...sets:string[]) {
  return question(id,label,...sets.map(s => [s,s.split(' ').join(', ')] as [string,string]));
}
function predict({ phase }:State, act:(action:ConcertAction) => void): Prediction | undefined {
  if (phase === 'ready') return {
    prompt:'Mark the two envelopes and send only the first song through the switch.',
    fields:[question('song','MAC for ' + group,mac,'01:00:5e:81:01:01'),
      question('other','MAC for ' + alias,'01:00:5e:81:01:01',mac),count(),
      choices('ports','Outgoing ports for ' + group,'audience',joined,flood,'uplink audience router')],
    sendLabel:'Seat the audience',
    onSend(a) { act({ type:'seat',macs:{ [group]:a['song']!,[alias]:a['other']! },groupsPerMac:Number(a['count']),egress:a['ports']!.split(' ') }); },
  };
  if (phase !== 'shared' && phase !== 'source') return;
  const shared = phase === 'shared';
  const arrivals = concertStart().schedule.slice(shared ? 0 : 2, shared ? 2 : 4);
  return {
    prompt:shared ? 'Pimothy lifts the baton. Start on the shared tree.' : 'At 13 ms Lyre joins the source tree. Judge both incoming copies on that tree.',
    fields:[question('target','Check the route back toward which address?', [source,'Stage · ' + source],[RP,'Rupert · ' + RP]),
      ...arrivals.map(({ ms,arrival }) => question('beat' + ms,ms + ' ms · from ' + arrival,['forward','Forward'],['drop','Drop']))],
    sendLabel:shared ? 'Conduct the shared tree' : 'Switch to the source tree',
    onSend(a) { act({ type:'conduct',toward:a['target']!,decisions:arrivals.map(({ ms }) => a['beat'+ms]!) }); },
  };
}

export function concertCaption({ phase,reason }:State) {
  if (phase === 'failed') return 'Check the score. ' + notes[reason!];
  return {
    ready:'Pimothy has booked two concerts. Both have the same ticket stub. Use Pimothy to sort out the seating.',
    shared:'One Ethernet address, two songs. Which way should Lyre look for the shared tree?',
    source:'West passed and east failed on the shared tree. At 13 ms Lyre will check the source tree.',
    compare:'North passed. The late west copy drops behind the stage. Compare your four beats with Lyre’s readings.',
    proven:'O16 verified · The echo folds away behind the stage. Pimothy bows once. The X5 harmonium is optional.',
  }[phase];
}
export function openConcert(ctx:GateContext, opener:HTMLElement, v:ConcertVisit, refresh:()=>void, look:boolean) {
  const { doc } = ctx, { state } = v;
  const { phase,fields,events,trees } = state;
  function act(action:ConcertAction) {
    if (v.state !== state) return;
    const next = v.advance(action,state);
    if (!next) { ctx.close(); ctx.say('The score could not be verified. No proof added. Return for a fresh reading.'); return; }
    refresh();
    ctx.say(concertCaption(next));
    openConcert(ctx,opener,v,refresh,false);
  }
  const parts:HTMLElement[] = [paragraph(doc,concertCaption(state))];
  if (phase === 'ready') parts.push(paragraph(doc,seats),paragraph(doc,rules),paragraph(doc,mapping));
  if (phase === 'shared' || phase === 'source') parts.push(...topology(doc));
  if (phase === 'failed' && !look) parts.push(hallButton(doc,'Start a fresh score',() => act('retry')));
  if (fields) parts.push(paragraph(doc,(events.length ? 'Score' : 'Retained score') + ' · ' + fields['mac'] + ' · ' + fields['aliases']
    + ' possible groups. Shared root ' + fields['shared'] + '. Source ' + fields['source'] + ' via ' + fields['rpf']
    + '. Switch outputs · ' + list(fields['egress']) + '.'));
  if (events.length) {
    const decisions = trees.flatMap(t => t.decisions);
    if (state.seats) parts.push(paragraph(doc,'Your selected ports · ' + list(state.seats.egress) + '. ' + describe(events[0]!)));
    if (trees.length) {
      const rows = events.filter(e => e.type.startsWith('rpf.')).map((e,i) => [e.ms + ' ms · ' + e['arrival'],
        trees[Math.floor(i/2)]!.toward + ' · ' + decisions[i],describe(e)]);
      parts.push(table(doc,'Lyre · IPv4 · default VRF',['Arrival','Your root and call','Observed'],rows));
      parts.push(...events.filter(e => e.type === 'tree.selected').map(e => routeCard(doc,e)));
    }
    if (phase === 'compare' && !look) {
      if (v.ticket.phase === 'compare') parts.push(paragraph(doc,'Filing now retires the open X5 sample. Finish it first or take another sample afterward.'));
      parts.push(hallButton(doc,'File the concert score',() => act('file')));
    }
    parts.push(trace(doc,events));
  }
  for (const old of state.stale) parts.push(fold(doc,'Score ' + old.attempt + ' · stale',paragraph(doc,notes[old.reason!]!),trace(doc,old.events)));
  if (!drafts.has(state)) drafts.set(state,new Map());
  desk(ctx,opener,'The Concert Nobody Asked For','W16 · Attempt ' + state.attempt + ' · Virtual time',parts,
    look ? undefined : predict(state,act),drafts.get(state));
}

const fixes:Record<EchoIntervention,string> = {
  none:'Replay without changes',querier:'Enable a querier and send only a query',
  renew:'Enable a querier, query and renew the audience report for ' + group,
  'wrong-group':'Query and report for the other group ' + alias,
  static:'Request a static join on audience','wrong-static':'Request a static join on monitor',
  'wrong-rpf':'Renew for ' + group + ' but bring the source copy in from the west',
};
function repair(phase:Ticket['phase'], canVisit:boolean, act:(action:TicketAction)=>void): Prediction | undefined {
  if (phase === 'repair') return {
    prompt:'Choose a switch instrument and a remedy. The audience is still listening. Its membership has expired on the switch.',
    fields:[question('route','Read the switch',['loan','Borrow the W16 harmonium'],
      ...canVisit ? [['visit','Visit C03 · Brass Address Exchange'] as [string,string]] : []),
      question('remedy','Set up the retest',...Object.entries(fixes) as [string,string][]),
      question('listen','Last check',['skip','Stop after the switch'],['listen','Check the listener too'])],
    sendLabel:'Play a new copy',
    onSend(a) { act({ type:'test',route:a['route'] as 'loan'|'visit', intervention:a['remedy'] as EchoIntervention,
      observeListener:a['listen'] === 'listen' }); },
  };
  if (phase === 'compare') return {
    prompt:'Explain the two comparison copies, then report on the live retest.',
    fields:[count(),choices('flood','Alternative policy · flood unknown data', 'router',flood,joined),
      choices('local','Local 224.0.0.5 control',joined,'router',flood),
      question('claim','Did the listener receive the live retest?', ['yes','Yes, receipt observed'],['no','No proof of receipt'])],
    sendLabel:'File X5',
    onSend(a) { act({ type:'claim',claim:{ groupsPerMac:Number(a['count']),unregisteredFlood:a['flood']!.split(' '),
      localFlood:a['local']!.split(' '),restored:a['claim'] === 'yes' } }); },
  };
}
function ticketCaption({ phase,reason,events }:Ticket) {
  if (phase === 'proven' && !events.length) return 'X5 verified · Retained switch summary. No new listener test on this visit.';
  if (phase === 'failed') return 'X5 remains open. ' + notes[reason!];
  return {
    ready:'Optional X5 · Silence in the stalls. Inspect the clock before visiting the Brass Address Exchange or borrowing its instrument here.',
    repair:'An IGMP report ages out at 260000 ms. Compare the live policy with the separate flood example before deciding what to change.',
    compare:'Read the incoming path, switch output and audience separately. The copy at 259999 ms belongs to the old setup.',
    proven:'X5 verified · A fresh listener receipt followed the repair. Earlier adventures stay unchanged.',
  }[phase];
}
export function openTicket(ctx:GateContext, opener:HTMLElement, v:ConcertVisit, refresh:()=>void, look:boolean) {
  const { doc } = ctx, { ticket } = v;
  const { phase,attempt,revision,events,station,proof } = ticket;
  function act(action:TicketAction) {
    if (ticket !== v.ticket) return;
    const next = v.cross(action,ticket);
    if (!next) { ctx.close(); ctx.say('The instrument or visit has changed. No credit added. Reopen X5 to change setup or borrow the instrument.'); return; }
    refresh();
    ctx.say(ticketCaption(next));
    openTicket(ctx,opener,v,refresh,false);
  }
  const parts:HTMLElement[] = [paragraph(doc,ticketCaption(ticket))];
  if (phase === 'ready') {
    parts.push(paragraph(doc,'VLAN 30 · No querier. The switch sends unregistered data only to multicast-router ports here. The source tree stays up. This switch’s 260000 ms lifetime is a story setting.'),
      paragraph(doc,seats),paragraph(doc,rules));
    if (!look) parts.push(hallButton(doc,'Read the silent clock',() => act('inspect')));
  }
  const canVisit = phase === 'repair' && v.access() === 'available';
  if (phase === 'repair') {
    parts.push(paragraph(doc,canVisit ? 'C03 opens a read-only instrument at the Brass Address Exchange. Only the measurement comes back to W16.'
      : 'C03 is unavailable on this journey. The W16 loan gives the same measurements.'),
      paragraph(doc,'A querier asks who is listening. A new report renews that group. Here only the audience port has static approval. Local non-IGMP traffic to 224.0.0.x floods within the VLAN.'));
  }
  if (proof || station) {
    const from = (proof ?? station)!.route === 'visit' ? 'C03 visit · Brass Address Exchange' : 'W16 loan · Choir harmonium';
    parts.push(paragraph(doc,from + ' · Layer 2 switch instrument. IGMP, Lyre and the listener are observed at W16.'));
    if (proof) parts.push(paragraph(doc,(events.length ? 'Ticket' : 'Retained ticket') + ' · At expiry · ' + list(proof.fields['atExpiry'])
      + '. After repair · ' + list(proof.fields['renewed']) + '.'));
  }
  const labels = witnesses(station);
  if (station) {
    const rows = events.filter(e => e.ms > 260003).map(e => [e.ms + ' ms',labels[e.observer]!,describe(e)]);
    if (ticket.probe && !ticket.probe.observeListener) rows.push(['After switch','Listener','Listener unchecked. Receipt unknown.']);
    parts.push(table(doc,'Live retest · virtual time',['Time','Observer','Result'],rows));
  }
  if (phase === 'compare' && !look) parts.push(hallButton(doc,'Change setup and retire readings',() => act('change')));
  if (phase === 'failed' && !look) parts.push(hallButton(doc,'Retry X5',() => act('retry')));
  if (events.length) {
    const rows = events.filter(e => e.ms <= 260003 && ['snoop','ear','member'].includes(e.observer))
      .map(e => [e.ms + ' ms',labels[e.observer]!,describe(e)]);
    parts.push(table(doc,'Before repair · last three rows are isolated comparisons',['Time','Observer','Reading'],rows),trace(doc,events,station));
  }
  for (const old of ticket.stale) parts.push(fold(doc,'X5 attempt ' + old.attempt + ' · revision ' + old.revision + ' · stale',
    paragraph(doc,notes[old.reason!]!),trace(doc,old.events,old.station)));
  if (!drafts.has(ticket)) drafts.set(ticket,new Map());
  desk(ctx,opener,'The Concert Across the Kingdoms','X5 · Attempt ' + attempt + ' · Revision ' + revision + ' · IPv4 · default VRF',
    parts,look ? undefined : repair(phase,canVisit,act),drafts.get(ticket));
}

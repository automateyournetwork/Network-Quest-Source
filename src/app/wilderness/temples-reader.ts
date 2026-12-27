// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { isisTemples, type IsisEvent } from '../../domain/network/isis.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { desk, question, replay, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { fold, frameView } from './temples-stations.ts';
import type { TempleAction, TemplesVisit } from './temples-visit.ts';

type State = TemplesVisit['state'];
type Reading = State['stale'][number];
const drafts = new WeakMap<State, Map<string,string>>();
const { nodes, links } = isisTemples.topology;
const explanations: Record<string,string> = {
  'private-afi': 'The first byte, 49, marks private use.',
  'area-address-includes-afi': '0001 is the area component here. Include 49 to get the full area address 49.0001.',
  'system-id-needs-six-octets': 'Allow six bytes for the system ID between the area and the final selector.',
  'different-system-id': 'The Sphinx’s own six bytes end in 10 01. Reed’s end in 10 02.',
  'net-selector-is-zero': 'The final selector must be 00 for a NET.',
  'l1-needs-common-area': 'An L1 adjacency needs a shared area. The Sphinx shares one with Reed and Gate.',
  'check-l1-neighbors': 'Both Reed and Gate share the Sphinx’s area and speak L1.',
  'both-ends-need-level': 'Reed speaks only L1. Gate shares both levels with the Sphinx.',
  'l2-can-cross-areas': 'L2 can cross an area boundary. Include both East and West along with Gate.',
  'cross-area-l2-qualifies': 'At first both East and West qualify. The Sphinx advertises attachment.',
  'west-still-qualifies': 'Losing East leaves a crossing to West. One qualifying neighbour is enough.',
  'same-area-l2-is-insufficient': 'Gate is in the same area. Its L2 adjacency survives but cannot keep the Sphinx’s attached bit set.',
  'reed-prefers-nearest-attached': 'While both exits advertise attachment, Reed prefers the Sphinx at cost 5 over Gate at 12.',
  'gate-remains-attached': 'Gate has its own crossing to East. Reed can still take the default through Gate.',
  'length-and-llc-not-ipv4': '00 2d counts 45 bytes. FE FE 03 then introduces IS-IS directly. There is no IPv4 EtherType.',
  'ipv4-tlv-is-not-an-ip-header': 'The Hello advertises IPv4 support in a TLV. It needs no IP header on this link.',
};

const bit = (value: boolean) => value ? 'set' : 'clear';
function observations({ events, exits }: Reading) {
  const attachments = events.filter(e => e.type === 'attachment.shown');
  return events.filter(e => e.type === 'default.shown').map((e,i) => {
    const event = attachments[i]!;
    const { Sphinx, Gate } = event['att'] as Record<'Sphinx'|'Gate',boolean>;
    const peers = (event['crossAreaL2'] as { Sphinx: string[] }).Sphinx;
    const chosen = e['selected'] as { via: string; prefix: string; cost: number };
    const guess = exits[i]!;
    return { time: e.timeS + ' s', peers, att: bit(Sphinx), gate: bit(Gate), via: chosen.via, cost: chosen.cost,
      guessed: bit(guess.sphinxATT) + ' · ' + (guess.reedDefault ?? 'no default') };
  });
}
function timeline(doc: Document, reading: Reading) {
  return table(doc,'Sphinx ATT and Reed’s default · 0.0.0.0/0', ['Time','You predicted','Observed · via · cost'],
    observations(reading).map(o => [o.time,o.guessed,o.att + ' · ' + o.via + ' · ' + o.cost]));
}
function card(doc: Document, e: IsisEvent) {
  return table(doc,e['command'] + ' · ' + e['observer'] + ' · ' + e.timeS + ' s · ' + e['family'] + ' · VRF ' + e['vrf'],
    ['Interface','Peer','Level · state'], (e['rows'] as string[][]).map(r => [r[0]!,r[1]!,r[2] + ' · ' + r[3]]));
}
function topology(doc: Document) {
  return [
    table(doc,'IS-IS · One area per router', ['Router','Area and system in the NET','Levels'],
      Object.entries(nodes).map(([name,n]) => [name,n.net,n.level])),
    table(doc,'Before the fall · two-router links', ['Link','Endpoints','Cost each way'],
      links.map(([id,a,b,cost]) => [id,a + ' ↔ ' + b,String(cost)])),
  ];
}
function instruction(doc: Document) {
  return paragraph(doc,'Both ends must speak the same level. Level 1 (L1) also needs the same area. Level 2 (L2) may cross areas. These are IS-IS levels, separate from the layers of an Ethernet frame.');
}
function attRule(doc: Document) {
  return paragraph(doc,'The attached bit (ATT) in Level 1 link-state packet (LSP) fragment zero signals an exit. Here a router sets it while it has an L2 neighbour in another area. Reed uses the cheapest attached router for destinations outside its area.');
}
export function sphinx(ctx: GateContext, opener: HTMLElement, state: State) {
  const { doc } = ctx;
  const rows = observations(state);
  const parts: HTMLElement[] = [attRule(doc)];
  if (rows.length) parts.push(replay(doc,rows.map(o => o.time + ' · Sphinx crosses to '
    + (o.peers.join(' and ') || 'no other area') + '. Sphinx ATT ' + o.att + ', Gate ATT ' + o.gate
    + '. Reed selects ' + o.via + ' at cost ' + o.cost + '.'),'Read the settled observations'),timeline(doc,state));
  else parts.push(paragraph(doc,'Use Isidora to step through both losses. Each step reveals a settled result. A default alone cannot prove delivery.'));
  parts.push(...topology(doc));
  desk(ctx,opener,'The Double-Crowned Sphinx','W12 · Attempt ' + state.attempt + ' · IPv4 · VRF default',parts);
}

function predict(phase: State['phase'], act: (action: TempleAction) => void): Prediction | undefined {
  if (phase === 'inscription') return {
    prompt: 'Join the Sphinx’s name to the envelope that carried her greeting.',
    fields: [
      question('afi','What does the first byte 49 mean?', ['public','Public allocation'], ['private','Private use']),
      question('area','Area component 0001 · Full area address', ['full','49.0001'], ['short','0001 alone']),
      question('system','Choose either matching form. Which system sent the greeting?', '1921.6800.1002','1921.6800.1001',['192168001001','The six bytes 19 21 68 00 10 01']),
      question('selector','Final selector (NSEL)', '00','01'),
      question('frame','Choose the stack or the bytes. How did IS-IS travel?', ['ip','Ethernet II · 08 00 · IPv4 · IS-IS'],
        ['llc','802.3 Length · LLC · IS-IS without IP'], ['stack','00 2d → fe fe 03 → 83 at the start of IS-IS'],
        ['inner','802.3 Length · LLC · IPv4 · IS-IS']),
    ], sendLabel: 'Fit the inscription',
    onSend(a) {
      const mode = a['frame'];
      act({ type: 'carve', net: { afi: '49', use: a['afi']!, area: '0001', areaAddress: a['area'] === 'full' ? '49.0001' : '0001',
        systemId: a['system']!, nsel: a['selector']! },
      frame: mode === 'stack' ? { stack: ['802.3-length','802.2-LLC','IS-IS'] } : {
        format: mode === 'ip' ? 'Ethernet-II' : '802.3-LLC', etherType: mode === 'ip' ? '0800' : null,
        protocol: 'IS-IS', ipHeader: mode !== 'llc' } });
    },
  };
  if (phase !== 'gate' && phase !== 'east' && phase !== 'west') return;
  const initial = phase === 'gate';
  return {
    prompt: initial ? 'Predict the Sphinx’s neighbours and Reed’s exit before either branch falls.'
      : phase === 'east' ? 'At 10 s, only SE falls. What will change?' : 'At 20 s, SW falls too. Gate’s own link to East stays up.',
    fields: [
      ...initial ? [
        question('l1','Sphinx · Which neighbours form L1 adjacencies? Choose names or links.', ['Reed Gate East','Reed, Gate and East'],
          ['Reed Gate','Reed and Gate'],['Gate Reed','Links SG and SR'],['Reed','Reed alone']),
        question('l2','Sphinx · Which neighbours form L2 adjacencies?', ['Gate','Gate alone'],
          ['Gate East West','Gate, East and West'],['Reed Gate East West','Reed, Gate, East and West']),
      ] : [],
      question('att','Sphinx · Attached bit', ['clear','Clear'],['set','Set']),
      question('via','Reed · Default via', 'Gate','Sphinx',['none','No default']),
    ],sendLabel: initial ? 'Open the twin crown gate' : phase === 'east' ? 'Lower the east branch' : 'Lower the west branch',
    onSend(a) {
      const guess = { sphinxATT: a['att'] === 'set', reedDefault: a['via'] === 'none' ? null : a['via']! };
      if (initial) act({ type: 'match', neighbors: { L1: a['l1']!.split(' '), L2: a['l2']!.split(' ') }, ...guess });
      else act({ type: 'predict', ...guess });
    },
  };
}

export function templeCaption(state: State) {
  const { phase, reason } = state;
  if (phase === 'failed') return 'Check your prediction. ' + explanations[reason!];
  if (phase === 'ready') return 'Isidora catches a letter with her bill. “Reed needs a way out before those branches fall. I’d write back, but I’m holding the post.” Use Isidora.';
  if (phase === 'inscription') return 'A greeting lies beneath the carving. Match the sender’s network entity title (NET) to the frame.';
  if (phase === 'gate') return 'The lower arch opens within one area. The upper arch can reach another. Help Isidora choose which gates to raise.';
  if (phase === 'proven') return 'O12 verified · Reed points the default toward Gate. Isidora releases the letter. Delivery still needs a separate check.';
  const o = observations(state).at(-1)!;
  return o.time + ' · ' + (o.peers.length ? 'The Sphinx still reaches ' + o.peers.join(' and ') + '.'
    : 'The Sphinx lowers her tall crown. Only same-area Gate remains at L2.')
    + ' Sphinx ATT ' + o.att + ', Gate ATT ' + o.gate + '. Reed selects ' + o.via + ' at cost ' + o.cost + '.';
}

export function openTemples(ctx: GateContext, opener: HTMLElement, visit: TemplesVisit, refresh: () => void, look: boolean) {
  const { doc } = ctx, { state } = visit;
  const { phase, attempt, events, fields } = state;
  const parts: HTMLElement[] = [paragraph(doc,templeCaption(state))];
  function act(action: TempleAction) {
    if (visit.state !== state) return;
    if (!visit.advance(action,state)) {
      ctx.close();
      ctx.say('The temple reading could not be verified. No proof was added. Return for a fresh reading.');
      return;
    }
    refresh();
    ctx.say(templeCaption(visit.state));
    if (action === 'retry') ctx.close();
    else openTemples(ctx,opener,visit,refresh,false);
  }
  function button(label: string, action: TempleAction) {
    if (!look) parts.push(hallButton(doc,label,() => act(action)));
  }
  if (phase === 'ready' || phase === 'inscription') {
    parts.push(paragraph(doc,'Sphinx · ' + nodes.Sphinx.net + '. Here 49 marks private use. Join it to the next two bytes for the area address. Six system bytes follow. A zero selector marks the end of this NET.'));
    if (phase === 'ready') button('Lift the link carving','lift');
  }
  if (phase === 'gate') {
    parts.push(instruction(doc),attRule(doc),...topology(doc));
  }
  if (phase === 'failed') button('Start a fresh attempt','retry');
  if (fields) {
    const list = (name: string) => (fields[name] as string[]).join(', ');
    parts.push(paragraph(doc,(events.length ? 'Field report' : 'Retained report') + ' · ' + fields['net'] + ' · '
      + fields['frame'] + ' · no IP header. Initial L1 peers · ' + list('l1') + '. Initial L2 peers · ' + list('l2')
      + '. Sphinx ATT · ' + (fields['attached'] as boolean[]).map(bit).join(' → ') + '.'));
  }
  if (events.length) {
    const cards = events.filter(e => e.type === 'neighbors.shown');
    parts.push(timeline(doc,state),card(doc,cards.at(-1)!));
    if (phase === 'compare') button('Send the route to Reed','file');
    if (cards.length > 1) parts.push(fold(doc,'Earlier neighbour cards',...cards.slice(0,-1).map(e => card(doc,e))));
    parts.push(fold(doc,'Read the temple map and rules',instruction(doc),attRule(doc),...topology(doc)));
  }
  if (state.tablet) {
    const frame = frameView(doc,state.tablet);
    if (!frame) { ctx.error(() => openTemples(ctx,opener,visit,refresh,look)); return; }
    parts.push(phase === 'inscription' ? frame : fold(doc,'Reopen the Iron City frame',frame));
  }
  for (const prior of state.stale) parts.push(fold(doc,'Attempt ' + prior.attempt + ' · stale',
    paragraph(doc,explanations[prior.reason!]!),timeline(doc,prior)));
  const prediction = look ? undefined : predict(phase,act);
  if (prediction && !drafts.has(state)) drafts.set(state,new Map());
  desk(ctx,opener,'The Twin Crown Gate','W12 · ' + visit.role + ' · Base · Attempt ' + attempt + ' · Virtual time',
    parts,prediction,drafts.get(state));
}

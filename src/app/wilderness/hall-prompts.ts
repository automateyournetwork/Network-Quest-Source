// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { tribunalPackets, type TribunalStation, type TribunalStep, type TribunalView } from '../../domain/network/tribunal.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { exclusion, type HallCounter } from './hall-ledger.ts';

type Prompt = Exclude<TribunalStation['steps'][number], { type: 'change' }>;
type Choices = Readonly<Record<string, string>>;
type Card = readonly [Exclude<HallCounter, 'press'>, string, string, Choices?];

const sources = {
  'last-eligible-source': 'Only one source still offers the prefix',
  'lower-distance-same-prefix': 'Lower AD among sources for this prefix',
  'prefer-interior': 'Always favour an interior protocol',
};
const paths = {
  'more-specific-withdrawn': 'The narrower prefix lost all its paths',
  'only-remaining-member': 'One path still serves the narrower prefix',
  'pinned-forever': 'A withdrawn path keeps its old host pairs',
};
const distances = {
  'distance-255': 'The host offer has an unusable distance',
  'longest-configured-prefix': 'Any host offer wins, even if excluded',
  'longest-installed-prefix': 'The installed host route is the longest match',
};
const recursion = {
  'recursive-cycle': 'The lookup repeats a route',
  'no-next-hop-route': 'A next hop has no route',
  'recursive-connected-terminal': 'The host route resolves to a connected neighbour',
  'depth-exceeded': 'The host route exceeds R5’s lookup limit',
};

/** Each card supplies a question and possible explanations. The evaluator alone judges them. */
export const stationCards: Record<TribunalStation['id'], Card> = {
  edge: ['fib', 'The edge of the parchment', 'Find the border between two maps. Check both addresses by lookup only.'],
  withdraw: ['rib', 'The vanishing maps', 'Lift one /24 offer at a time. Which source gets the seat now?', sources],
  protocols: ['rib', 'Ada’s balance', 'An EIGRP messenger arrives. What can Ada compare across two protocols?', {
    '30-less-than-3328': 'Compare costs across protocols and pick the smaller number',
    '3328-greater-than-30': 'Compare costs across protocols and pick the larger number',
    'lower-distance-same-prefix': 'Compare administrative distances for the same prefix',
  }],
  cost: ['rib', 'A stitch in Metrick’s rule', 'One path gets more expensive. Will the old pair mark still work?', {
    'pinned-forever': 'The original pair must keep its old path forever',
    'lower-ospf-cost': 'A lower OSPF cost wins within this class',
    'lower-distance-same-prefix': 'An OSPF cost change lowers its administrative distance',
  }],
  members: ['fib', 'One eel down', 'Lift the equal-cost paths one at a time. Follow the same letter after each change.', paths],
  default: ['fib', 'The last signpost', 'Take away the default. Does another installed prefix cover this address?'],
  ignore: ['rib', 'A claim at 255', 'Try a host offer with an unfamiliar source. Which map can Fibber use?', distances],
  install: ['rib', 'A claim at 254', 'Try a host offer with a local distance override. Which map can Fibber use?', distances],
  restore: ['rack', 'The missing doll', 'Restore an inner route. Follow each lookup to Annie’s rack.', {
    ...recursion, 'arp-configured-address': 'Ask for the configured next hop directly by ARP',
  }],
  broken: ['rack', 'A snapped hinge', 'Remove the inner route. Check which offers still reach a neighbour.', recursion],
  cycle: ['rack', 'Round and round', 'A doll opens back onto another. Trace the proposed path.', {
    ...recursion, 'configured-host-wins': 'The host offer wins even if it loops',
  }],
  self: ['rack', 'A mirror in the lid', 'Add a map pointing back to itself. Inspect the exclusion path before sending.', recursion],
  depth: ['rack', 'One more door', 'Add a fourth lookup. Compare the longest chain with its shorter suffixes.', recursion],
  collision: ['fib', 'The Eels’ flume', 'Trace four letters across two equal-cost paths. Record each host pair.', {
    'distinct-pairs-must-split': 'Every new host pair must change the path',
    'stable-pair-lookup': 'Use the current pair marks, even when two pairs share a path',
    'alternate': 'Alternate on every packet',
  }],
};

export function observationReason(reason: string) {
  if (Object.hasOwn(exclusion, reason)) return exclusion[reason as keyof typeof exclusion];
  for (const [, , , choices] of Object.values(stationCards)) {
    if (choices && Object.hasOwn(choices, reason)) return choices[reason]!;
  }
  return reason;
}

export function makePrediction(station: TribunalStation, prompt: Prompt, view: TribunalView, draft: Choices,
  commit: (step: TribunalStep) => void): Prediction {
  const field = (id: string, label: string, options: Choices) => ({
    id, label, initial: draft[id] ?? '',
    choices: Object.entries(options).map(([value, text]) => ({ value, label: text })),
  });
  const routes = Object.entries(view.candidates).filter(([, row]) => row.nextHop);
  if (prompt.type === 'lookup-prefix') {
    const prefixes = Object.fromEntries(routes.map(([, row]) => [row.prefix, row.prefix]));
    // A withdrawn default remains a possible claim, never an active entry.
    prefixes['0.0.0.0/0'] = '0.0.0.0/0';
    return {
      prompt: 'Lookup only · ' + prompt.destination + '. No frame leaves R5.',
      fields: [field('prefix', 'Which installed prefix wins?', { ...prefixes, none: 'No installed match' })],
      sendLabel: 'Check lookup',
      onSend: a => commit({ ...prompt, prefix: a['prefix'] === 'none' ? null : a['prefix']! }),
    };
  }

  const { source, destination, ingress } = tribunalPackets[prompt.packet];
  const offers = Object.fromEntries(routes.map(([id, row]) => [id, id + ' · ' + row.prefix + ' via ' + row.nextHop]));
  const fields = [
    field('route', 'Which route carries the packet?', offers),
    field('reason', 'What explains the decision?', stationCards[station.id][3]!),
  ];
  if (station.id === 'restore') {
    fields.push(field('resolution', 'Host route to connected link', {
      'outer': 'outer only', 'outer middle inner c6': 'outer → middle → inner → c6',
      'outer middle c10': 'outer → middle → c10', 'left c10': 'left → c10',
    }));
  }
  if (station.id !== 'collision') {
    const envelopes = Object.fromEntries(view.rack.map(row => [row.id, row.id + ' · ' + row.nextHop + ' · ' + row.interface]));
    if (station.id === 'restore') envelopes['192.0.2.88'] = 'Request 192.0.2.88 directly';
    fields.push(field('adjacency', 'Which envelope?', envelopes));
  }
  return {
    prompt: 'Arrival at R5 · ' + ingress + ' · ' + source + ' → ' + destination, fields, sendLabel: 'Predict and send',
    onSend: a => commit({
      ...prompt, route: a['route']!, prefix: view.candidates[a['route']!]!.prefix, reason: a['reason']!,
      ...(a['adjacency'] && { adjacency: a['adjacency'] }),
      ...(a['resolution'] && { resolution: a['resolution'].split(' ') }),
    }),
  };
}

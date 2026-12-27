// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { Prediction } from '../../ui/wilderness/console.ts';
import { petitions } from './hall-scene.ts';
import type { HallBoard, HallStep, HallTrial } from './hall-trial.ts';

type Question = Pick<Prediction, 'prompt' | 'fields'> & { title: string };
type Choices = Readonly<Record<string, string>>;
const field = (id: string, label: string, choices: Choices) => ({
  id, label, choices: Object.entries(choices).map(([value, text]) => ({ value, label: text })),
});
const envelopes = (trial: HallTrial) => Object.fromEntries(trial.rack.map(a => [a.id, a.id + ' · ' + a.nextHop + ' · ' + a.interface]));

/** Short exchanges at Longshot’s desk. Choice of an envelope includes its neighbour. */
export function boardQuestions(trial: HallTrial): Question[] {
  return [
    {
      title: 'Lady Ada · Three claims to one road',
      prompt: '“The petitioners all claim 198.51.100.0/24. Ribbit, quit counting medals! Here a lower administrative distance (AD) means a more trusted source.”',
      fields: [
        field('winner', 'Which /24 belongs in the ledger?', {
          b24: 'eBGP via 203.0.113.14 · AD 20', s24: 'Static via 203.0.113.6 · AD 1', o24: 'OSPF via 203.0.113.10 · AD 110',
        }),
        field('sourceReason', 'What settles their dispute?', {
          'lowest-cost': 'Compare the costs of all protocols',
          'lower-distance-same-prefix': 'Lowest AD for the same prefix',
          'highest-distance': 'Highest AD for the same prefix',
        }),
      ],
    }, {
      title: 'Metrick · The Identical Eels',
      prompt: '“Twins!” cry the Eels. “Ties,” says Metrick. “Both our OSPF roads to 198.51.100.0/25 cost 20 in the same class. R5 has room for two. Fibber marks a path for each pair of hosts.”',
      fields: [
        field('members', 'Which /25 paths stay?', {
          left: 'Only 203.0.113.10', right: 'Only 203.0.113.26', both: 'Both .10 and .26',
        }),
        field('memberReason', 'Which numbers matter?', {
          'equal-cost-same-ospf-class': 'Equal costs in one OSPF class',
          'lower-metric': 'OSPF cost beats the EIGRP metric',
          'tie-breaker': 'Lowest next-hop address wins',
        }),
        field('stability', 'Same pair, unchanged table?', {
          alternate: 'Alternate on every packet', 'same-pair-same-path': 'Keep the same path',
        }),
      ],
    }, {
      title: 'Recursey · A road to the next road',
      prompt: '“The static /24 says via 203.0.113.6. How do we reach that neighbour?” Annie fans out four cached envelopes. Each /30 covers four addresses, beginning at its printed number.',
      fields: [
        field('connected', 'Connected link for .6', Object.fromEntries(trial.rack.map(a => [a.connected, a.connected]))),
        field('adjacency', 'Choose neighbour and envelope', envelopes(trial)),
      ],
    },
  ];
}

export function boardFromChoices(trial: HallTrial, draft: Choices): HallBoard {
  return {
    winner: draft['winner']!, sourceReason: draft['sourceReason']!,
    members: draft['members'] === 'both' ? ['left', 'right'] : [draft['members']!],
    memberReason: draft['memberReason']!, stability: draft['stability']!,
    resolve: trial.rack.find(a => a.id === draft['adjacency'])!.nextHop,
    connected: draft['connected']!, adjacency: draft['adjacency']!,
  };
}

const reasonChoices = {
  'lowest-distance': 'The lowest AD wins for this packet',
  'outside-more-specific': 'Outside the /25, still inside the /24',
  'longest-installed-prefix': 'The /25 is the longest installed match',
  'only-default-matches': 'Only the default matches',
  'no-match': 'No installed prefix matches',
};
const call = [
  'Longshot unrolls the first letter. “Will Ada’s favourite carry every letter?”',
  'A barrel of ink arrives for the far side of the valley. “Will that same map still fit?”',
  'A postcard tumbles out of an atlas of distant places. “A long way from our /24, this one.”',
  'The first sender tries again. “New letter, same two hosts. Do the Eels trade places?”',
  'A different sender joins the line. The Eels consult their pair marks.',
  'The second sender returns. “Once more, please. My aunt loves receiving mail.”',
];

export function sendQuestion(trial: HallTrial, index: number, courier: boolean): Question {
  const run = trial.runs[index]!, { source, destination } = petitions[run.packet];
  const changed = trial.configuration === 'unequal';
  const title = changed ? 'Metrick’s retest · The cost has changed' : courier ? 'The Last Courier · Prepare the envelope'
    : (index < 3 ? 'Longshot · Petition ' + (index + 1) : 'Identical Eels · Repeat trial ' + (index - 2)) + ' of 3';
  const story = changed ? 'A fallen tree raises the OSPF cost via .10 to 21. The path via .26 still costs 20. Which envelope now?'
    : courier ? 'The Seal’s courier came over Birch. Choose a route and set out its envelope before releasing the letter.' : call[index]!;
  const marks = trial.pairs.filter(pair => pair.destination === destination && pair.source === source);
  const clue = !changed && marks.length ? ' If the /25 wins, the Eels’ mark for this pair is ' + marks[0]!.nextHop + '.' : '';
  const routeOptions = changed ? {
    slow: 'OSPF /25 via 203.0.113.10', right: 'OSPF /25 via 203.0.113.26', s24: 'Static /24 via 203.0.113.6',
  } : {
    s24: 'Static /24 via 203.0.113.6', left: 'OSPF /25 via 203.0.113.10', right: 'OSPF /25 via 203.0.113.26',
    s0: 'Static /0 via 203.0.113.14', none: 'No route',
  };
  return {
    title, prompt: story + ' ' + source + ' → ' + destination + '.' + clue,
    fields: [
      field('route', 'Installed route and next hop', routeOptions),
      field('reason', 'Why this route?', changed ? {
        'pinned-forever': 'The previous pair mark always wins',
        'lower-ospf-cost': 'Lower OSPF cost for the same /25',
        'lowest-distance': reasonChoices['lowest-distance'],
      } : reasonChoices),
      ...(courier || changed ? [field('adjacency', 'Envelope from Annie’s rack', envelopes(trial))] : []),
    ],
  };
}

export function sendFromChoices(trial: HallTrial, index: number, courier: boolean, draft: Choices): HallStep {
  const route = draft['route']!;
  return {
    type: courier ? 'prepare' : 'predict-send', packet: trial.runs[index]!.packet,
    prefix: trial.candidates[route]?.prefix ?? null, route: route === 'none' ? null : route,
    reason: draft['reason']!, ...(draft['adjacency'] && { adjacency: draft['adjacency'] }),
  };
}

const objections: Record<string, string> = {
  'static-beats-ebgp-same-prefix': 'For the same /24, static AD 1 beats eBGP 20 and OSPF 110.',
  'compare-sources-by-distance': 'Ada compares the sources of one /24 by administrative distance. Lower wins.',
  'missing-equal-cost-member': 'The ledger has two places. Both OSPF paths cost 20, so both stay.',
  'incomparable-protocol-metrics': 'Metrick compares OSPF costs in one class. An EIGRP metric uses a different scale.',
  'stable-pair-cannot-alternate': 'While this table is stable, each source and destination pair keeps its path. The Eels do not take turns.',
  'wrong-connected-prefix': 'Recursey finds .6 on 203.0.113.4/30. The block runs from .4 through .7.',
  'wrong-connected-rewrite': 'The static /24 needs .6 on Gi0/0. Annie’s matching envelope is a6.',
  'distance-does-not-override-longer-prefix': 'AD settled a contest for the /24. It cannot overrule the longer installed /25 for .7.',
  'selection-requires-longest-installed-prefix': 'The /25 covers .0–.127. For .7 it wins by length among installed prefixes, regardless of AD.',
  'destination-outside-prefix': 'The /25 ends at .127. The /24 still covers .200 and is more specific than the default.',
  'default-is-installed': 'Neither 198.51.100.0 block covers 192.0.2.99. The installed 0.0.0.0/0 covers every IPv4 destination.',
  'wrong-pinned-member': 'Both paths are installed. Read the Eels’ source and destination mark for this pair.',
  'cost-removes-member': 'Cost 21 loses to 20 within this OSPF class. Only .26 remains for the /25 and Annie needs a26.',
  'prepare-envelope-before-release': 'Prepare the courier’s route and its local envelope before lifting the latch.',
  'wrong-rewrite-for-pinned-pair': 'The courier’s pair uses .10 on Gi0/1. Annie needs a10 for that neighbour.',
};

export function hearingReport(trial: HallTrial, sends: number, reason: string | null, released: boolean) {
  const run = trial.runs[sends - 1];
  const held = 'The courier waits at the desk. No frame left R5.';
  const local = run ? run.selection.source + ' → ' + run.selection.destination + ' · ' + run.selection.prefix
    + ' via ' + run.selection.immediate + ' on ' + run.envelope.interface + ' · ' + run.envelope.id + ' to ' + run.envelope.dst + '.'
    : held;
  const ruling = reason ? 'Objection. ' + objections[reason] : trial.configuration === 'unequal'
    ? 'Metrick lowers his gavel. The cost change left only one /25 path. This practice earns no tribunal proof.'
    : sends === trial.runs.length ? 'O05 complete. Three destinations, two steady pairs and one very relieved court.'
      : ['The longer installed /25 wins for .7.', 'The /25 stops at .127. The /24 carries .200.',
        'Only the default catches this postcard.', 'Same two hosts, same path.', 'A different pair takes the other path in this example.'][sends - 1]!;
  return { ruling, local, dispatch: released && sends === 1 ? 'The Last Courier is released. The city’s missing span still needs work.' : '' };
}

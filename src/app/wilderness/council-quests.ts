// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { areaProfiles, areaStart, runAreaTrial } from '../../domain/network/areas.ts';
import type { QuestPage } from './quest.ts';

// NW10 comparison maps. No election, summary assignment or campaign choice.
// The area filter is identical on both Accords and available before signing.
const cards = areaProfiles.area.tables.inventory;
const network = cards['remote-network'].prefix, exit = cards['stub-exit'].prefix;
const local = ['local-router','local-lan'];

export function acornVault(): QuestPage {
  function pack(kind: 'stub' | 'totally-stubby', cargo: string[]): QuestPage | null {
    const trial = runAreaTrial('area', areaStart('DUAL', kind), {
      type: 'place-routes', keep: [...local, ...cargo], default: cargo.includes('stub-exit') ? 'stub-exit' : null,
    });
    const map = trial.events.find(e => e.type === 'area.filtered');
    if (!map || map.default !== 'stub-exit' || trial.residual.filterProven) return null;
    const visible = map.keep.includes('remote-network') ? network + ' and ' + exit : exit + ' alone';
    const reading = 'Area ' + map.area + ' · Local types 1 and 2 stay. Type 3 signs on the map · ' + visible + '.';
    if (trial.outcome === 'rejected') {
      const advice = {
        'external-information-leaked': 'Even a regular stub blocks the type 4 summary of the boundary router and the type 5 external route.',
        'default-summary-lost': 'The border router still supplies a type 3 default. The acorn needs a way out.',
        'nondefault-summary-leaked': 'The totally stubby map hides the ordinary inter-area summary. Keep the default in the slot.',
      }[trial.reason ?? ''];
      return advice ? { heading: 'The lid springs open', lines: [reading, advice] } : null;
    }
    if (trial.outcome !== 'accepted') return null;
    if (kind === 'stub') return { heading: 'Now fold the map', lines: [
      reading, 'The squirrel turns the lid to Totally stubby. In this Cisco profile the border router suppresses ordinary inter-area summaries. Its default still gets a slot.',
      'What goes in the acorn beside the local map?',
    ], actions: {
      'Keep both type 3 cards': () => pack('totally-stubby', ['remote-network','stub-exit']),
      'Bar both type 3 cards': () => pack('totally-stubby', []),
      'Keep only the default': () => pack('totally-stubby', ['stub-exit']),
    } };
    return { complete: true, heading: 'One sign fits', lines: [
      reading, 'Abraham’s default survives. The separate sign for ' + network + ' stays outside with types 4 and 5.',
      'The lid clicks shut. “Excellent,” says the squirrel. “Now, where did I put the key?” A small rattle answers him.',
    ] };
  }
  return { heading: 'Pack a regular stub', lines: [
    'OSPFv2 · Area 1. Each card is a link-state advertisement (LSA). The local router and network cards, types 1 and 2, are already inside.',
    'Abraham offers two type 3 signs from the border, an inter-area route to ' + network + ' and a default ' + exit + '. A regular stub accepts summaries of networks but blocks external routing information.',
    'Type 4 identifies a boundary router that imports routes. Type 5 advertises its external route. Which cards will fit?',
  ], actions: {
    'Keep both type 3 cards': () => pack('stub', ['remote-network','stub-exit']),
    'Admit types 4 and 5 too': () => pack('stub', ['remote-network','stub-exit','remote-asbr','outside-route']),
  } };
}

export function nssaSwim(): QuestPage {
  const route = cards['nssa-route'];
  function swim(stage: 'set' | 'clear' | 'range', exportAs: 5 | 7 | null): QuestPage | null {
    const start = areaStart('DUAL','NSSA');
    const eligibility = { ...start.eligibility, pBit: stage !== 'clear',
      ...(stage === 'range' && { rangePolicy: 'DoNotAdvertise', range: route.prefix }) };
    const trial = runAreaTrial('area', { ...start, eligibility }, { type: 'place-routes',
      keep: [...local, 'remote-network','nssa-route','nssa-exit'], default: 'nssa-exit', exportAs });
    const [external, ownExit] = trial.events.filter(e => e.type === 'nssa.translation');
    if (external?.card !== 'nssa-route' || ownExit?.card !== 'nssa-exit' || ownExit.result ||
      ownExit.reason !== 'abr-default-p-clear' || trial.residual.filterProven) return null;
    if (trial.outcome === 'rejected') {
      if (trial.reason === 'type-7-has-local-scope') return { heading: 'A soggy original', lines: [
        'Type 7 stays inside this area. With P set and the other checks met, Abraham originates a new type 5 outside.',
      ] };
      if (trial.reason === 'export-ineligible' && external.reason === 'p-clear') return {
        heading: 'The paddle locks', lines: ['Clearing P blocks translation. The original type 7 stays in the NSSA.'] };
      return null;
    }
    if (trial.outcome !== 'accepted') return null;
    const copy = external.result;
    if (stage === 'set' && copy) return { heading: 'A fresh print on the far bank', lines: [
      external.translator + ' (' + copy.advertiser + ') advertises type ' + copy.type + ' for ' + copy.prefix + ' outside the NSSA.',
      'The copy keeps forwarding address ' + copy.forwardingAddress + ', metric type ' + copy.metricType + ', cost ' + copy.metric + ' and tag ' + copy.tag + '. The original stays inside.',
      'Nessa clears the P-bit on a fresh sample. Can Abraham still print a copy for the backbone?',
    ], actions: {
      'Keep it inside': () => swim('clear', null),
      'Print type 5 again': () => swim('clear', 5),
    } };
    if (stage === 'clear' && external.reason === 'p-clear') return { heading: 'No request, no print', lines: [
      'The clear P-bit blocks translation. Abraham’s own configured type 7 default also has P clear and stays inside.',
      'One last swim. Nessa sets P again. The press now carries a DoNotAdvertise order covering ' + route.prefix + '. Test it.',
    ], actions: { 'Check the range': () => swim('range', null) } };
    if (stage !== 'range' || external.reason !== 'do-not-advertise' || copy) return null;
    return { complete: true, heading: 'The press stays dry', lines: [
      'The range blocks translation even with P set. All three swims left the type 7 inside. Only the first produced a type 5.',
      '“The finest waterproof ink in the Council,” sighs Nessa. “And only one chance to use it.”',
    ] };
  }
  return { heading: 'Take a route to the press', lines: [
    'OSPFv2 · Inside this not-so-stubby area (NSSA), Nessa advertises ' + route.prefix + ' as a type 7 external. Type 7 travels only inside the NSSA.',
    'The P-bit requests translation. Abraham is the elected translator. He has installed the route, can reach its forwarding address and has no blocking range. What should he advertise outside?',
  ], actions: { 'Send type 7 across': () => swim('set', 7), 'Print type 5': () => swim('set', 5) } };
}

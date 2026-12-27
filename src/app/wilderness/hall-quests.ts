// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { selectFib, type FibSelection } from '../../domain/network/fib.ts';
import { openTribunal, tribunalPackets } from '../../domain/network/tribunal.ts';
import type { QuestPage } from './quest.ts';

const slip = (hit: FibSelection) => hit.source + ' → ' + hit.destination + ' via ' + hit.immediate;

/** The flume has its own stable copy of the original map, even during a cost retest. */
export function eelShuffle(): QuestPage | null {
  const map = openTribunal('base');
  if (map.outcome !== 'accepted') return null;
  const read = (key: keyof typeof tribunalPackets) => selectFib(map.fib, tribunalPackets[key], map.pairs);
  const first = read('letter'), repeat = read('letter'), partner = read('partner');
  const other = read('other'), same = read('collision');
  if (first.outcome !== 'selected' || repeat.outcome !== 'selected' || partner.outcome !== 'selected'
    || other.outcome !== 'selected' || same.outcome !== 'selected'
    || first.members.length !== 2 || first.immediate !== repeat.immediate || first.immediate !== same.immediate
    || partner.immediate !== other.immediate || partner.immediate === first.immediate) return null;
  const mark = 'First slip · ' + slip(first);
  const second = 'Repeat · ' + slip(repeat);
  const shuffle = (pick: FibSelection): QuestPage => {
    const pair = 'New pair · ' + slip(pick);
    if (pick.immediate === first.immediate) return {
      heading: 'The left ferry gets a queue',
      lines: [mark, pair, 'Different pairs can share an exit. Find the right ferry on the tally and try another slip.'],
    };
    return { heading: 'One more hat to sort', lines: [
      mark, pair, 'A third slip drifts up beside the first one. The clerk recorded ' + slip(same) + '.',
      'The Eels call this a collision. Does a different pair always get a different ferry?',
    ], actions: {
      'Yes, force a split': () => ({ heading: 'Two names on one oar', lines: [
        mark, slip(same), 'Both slips used the same next hop. The judge cannot require a turn for each new pair.',
      ] }),
      'No, pairs can share': () => ({ complete: true, heading: 'A draw, by two whiskers', lines: [
        mark, second, pair, 'Collision · ' + slip(same),
        '“The hats are optional,” rules the judge. Equal-cost multipath (ECMP) lets both paths serve this prefix. A stable pair keeps its exit here. The counts needn’t be even.',
        'These are example hash results for R5. They show local forwarding choices only.',
      ] }),
    } };
  };
  return { heading: 'Repeat the first slip', lines: [
    'R5 · IPv4 · HALL. Both OSPF paths to ' + first.prefix + ' cost 20. Left goes via ' + first.immediate
      + ' and right via ' + partner.immediate + '.',
    'On this sample map a hash uses the source and destination addresses together to choose a path. We call this pair a flow. The map hasn’t changed.',
    mark, 'Send that pair again. Which ferry gets the second slip?',
  ], actions: {
    'Right ferry': () => ({ heading: 'The judge checks the register', lines: [
      mark, second, 'The same pair keeps its ferry on a stable map. Taking turns with each packet would split that pair.',
    ] }),
    'Left ferry': () => ({ heading: 'Give the other ferry a turn', lines: [
      second, 'Check the Eels’ tally of earlier trips. Choose any pair that will take the other path.',
      slip(partner), slip(same), slip(other),
    ], actions: {
      'Change the sender to .33': () => shuffle(same),
      'Change the sender to .32': () => shuffle(partner),
      'Change the destination to .8': () => shuffle(other),
    } }),
  } };
}

/** Follow the actual resolver in two separate no-default exhibits. */
export function nestedDolls(): QuestPage | null {
  const working = openTribunal('nested'), loop = openTribunal('cyclic');
  if (working.outcome !== 'accepted' || loop.outcome !== 'accepted') return null;
  const hit = selectFib(working.fib, tribunalPackets.letter, working.pairs);
  const fallback = selectFib(loop.fib, tribunalPackets.letter, loop.pairs);
  if (hit.outcome !== 'selected' || fallback.outcome !== 'selected'
    || !loop.rib.excluded.some(row => row.route === 'outer' && row.reason === 'recursive-cycle')) return null;
  const [coat, middle, inner, link] = hit.entry.resolution.map(id => working.candidates[id]);
  const envelope = working.rack.find(row => row.nextHop === hit.immediate);
  const hook = loop.candidates['loop'];
  if (!coat?.nextHop || !middle?.nextHop || !inner?.nextHop || link?.source !== 'connected' || !hook?.nextHop
    || !envelope || hit.immediate !== inner.nextHop || hook.nextHop !== coat.nextHop) return null;
  const chain = coat.prefix + ' → ' + coat.nextHop + ' → ' + middle.nextHop + ' → ' + hit.immediate;
  const end = link.prefix + ' is connected on ' + envelope.interface + '. Only ' + hit.immediate + ' is our neighbour in this chain.';
  const circle = coat.nextHop + ' → ' + middle.nextHop + ' → ' + hook.nextHop;
  const receipt = 'The /32 cannot be installed. The longest remaining match is ' + fallback.prefix + ' via ' + fallback.immediate + ' for this pair.';
  const deliver = (): QuestPage => ({ heading: 'A hook inside the second set', lines: [
    'Annie fits the frame to ' + envelope.nextHop + ' using MAC ' + envelope.dst + '. The IP destination stays ' + hit.destination + '.',
    'Swap the innermost doll. It now points ' + hook.prefix + ' back to ' + hook.nextHop + '. Trace the new chain from the /32.',
    circle, 'No default here. The installed /25 also covers the letter. Which map can R5 use?',
  ], actions: {
    'Keep the /32': () => ({ heading: 'Recursey meets his own tail', lines: [
      circle, 'Following a repeated dependency won’t produce a connected exit. ' + receipt,
    ] }),
    'Use the /25': () => ({ complete: true, heading: 'The last coat turns inside out', lines: [
      'First set · ' + chain, end, 'Second set · ' + circle + ' is a cycle. ' + receipt,
      '“A fine place to store a tail,” says Recursey. “A terrible place to store a route.” These were local lookups inside R5. No packet made three router hops.',
    ] }),
  } });
  const third: QuestPage = { heading: 'Lookup 3 of 3', lines: [
    chain, link.prefix + ' is connected on ' + envelope.interface + '. R5 is .5 on this link and its neighbour is .6.',
    'Which address should Annie use to find the outgoing Ethernet envelope?',
  ], actions: {
    'The first pointer · .88': () => ({ heading: 'A coat too soon', lines: [chain, end] }),
    'The neighbour · .6': deliver,
    'The letter’s destination · .7': () => ({ heading: 'Out of reach', lines: [
      hit.destination + ' stays on the IP letter. Annie needs the next hop on this link.', end,
    ] }),
  } };
  const second: QuestPage = { heading: 'Lookup 2 of 3', lines: [
    inner.prefix + ' points to ' + inner.nextHop + '. A faint smell of beeswax escapes.',
  ], actions: { 'Open the third doll': () => third } };
  const first: QuestPage = { heading: 'Lookup 1 of 3', lines: [
    middle.prefix + ' points to ' + middle.nextHop + '. The next doll has that number on its clasp.',
  ], actions: { 'Open the second doll': () => second } };
  return { heading: 'The painted coat', lines: [
    'R5 · IPv4 · HALL. On this separate map a letter from ' + hit.source + ' to ' + hit.destination
      + ' matches ' + coat.prefix + ' via ' + coat.nextHop + '.',
    'A recursive route can point to another route. Look up each next hop until it reaches a connected link.',
  ], actions: { 'Open the first doll': () => first } };
}

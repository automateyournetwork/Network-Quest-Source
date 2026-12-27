// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { bgpCouncil, runBgpTrial } from '../../domain/network/bgp.ts';
import { tagged, west } from './parliament-debate.ts';
import type { QuestPage } from './quest.ts';

// NW14 · Compare the two peer identities together. The first selection
// stays a prediction until the player seals both invitations.
export function parasol(): QuestPage {
  function seal(westSeenAtEast: number, eastSeenAtA: number): QuestPage | null {
    const { events, outcome, residual } = runBgpTrial('crabs', west, { type: 'identify-as', westSeenAtEast, eastSeenAtA });
    const [inside, outside] = events;
    if (inside?.type !== 'member.received' || outside?.type !== 'external.received'
      || !Array.isArray(outside['asSequence']) || residual.credit === 'core-evidence') return null;
    const trace = [
      'Inside · East sees West’s member AS ' + inside['peerAs'] + ' in the confederation segment.',
      'Outside · East removes that segment. A sees peer AS ' + outside['peerAs'] + ' and AS_PATH ' + outside['asSequence'].join(' ') + '.',
    ];
    if (outcome === 'rejected') return { heading: 'Returned by claw', lines: [
      'Your seals · ' + westSeenAtEast + ' inside, ' + eastSeenAtA + ' outside. Keep the member numbers under the parasol.',
      ...trace,
    ] };
    if (outcome !== 'accepted') return null;
    return { complete: true, heading: 'Two invitations delivered', lines: [
      ...trace, 'The crabs fold their parasol. “All that paperwork and we still have to walk sideways.”',
    ] };
  }
  function outside(member: number): QuestPage {
    return { heading: 'Step into the rain', lines: [
      'Your inside seal · AS ' + member + '. Now East (member AS 64502) announces the route to A outside the confederation.',
      'An outsider sees the number on the canopy, 64503. Which peer AS will A see?',
    ], actions: {
      'East · 64502': () => seal(member, 64502),
      'Canopy · 64503': () => seal(member, 64503),
    } };
  }
  return { heading: 'Under the parasol', lines: [
    'One BGP confederation, AS 64503, shelters two member autonomous systems. West (64501) passes a route from AS 64498 to East (64502).',
    'Inside, the members use their individual numbers. Which peer AS does East see?',
  ], actions: {
    'West · 64501': () => outside(64501),
    'Canopy · 64503': () => outside(64503),
  } };
}

// NW14 · Same private pair as the staircase. The patch never changes
// between votes. The second round installs the matching import policy.
export function stickers(): QuestPage {
  const rule = bgpCouncil.preferenceRules['tagged-treaty'];
  function poll(matching: boolean, path: string, decisive: string): QuestPage | null {
    const { events, outcome, residual } = runBgpTrial('council', tagged(matching), { type: 'choose', path, decisive });
    const patch = events.find(e => e.type === 'community.read');
    if (!patch || patch['matched'] !== matching || residual.credit === 'core-evidence') return null;
    const trace = 'Q · Community ' + patch['tag'] + (matching ? ' matched' : ' had no matching rule')
      + '. LOCAL_PREF ' + patch['localPref'] + '.';
    if (outcome === 'rejected') return { heading: matching ? 'A higher vote' : 'Just a sticker', lines: [
      trace, matching ? 'Q now beats P’s 100 on local preference before path length gets a vote.'
        : 'The tag alone changes nothing here. Local preference still ties, so P’s shorter AS path wins.',
    ] };
    if (outcome !== 'accepted') return null;
    if (!matching) return { heading: 'Parliament passes the motion', lines: [
      trace, 'P won on length, two AS numbers against three. Both roads keep their paths.',
      'Apply the new import rule. Community ' + rule.matchCommunity + ' raises local preference to ' + rule.localPref +
        '. P still has 100. Which path wins now, and why?',
    ], actions: {
      'P by length': () => poll(true, 'P', 'asLength'),
      'Q by preference': () => poll(true, 'Q', 'localPref'),
    } };
    return { complete: true, heading: 'A vote for the longer road', lines: [
      trace, 'The receiving rule gave Q the higher local preference. This router chose Q before counting AS numbers. Delivery is still untested.',
      '“Motion carried,” says the mantis. A second sticker appears on his elbow.',
    ] };
  }
  const [p,q] = tagged(false).paths;
  return { heading: 'Pin the patch on Q', lines: [
    'BGP · ' + bgpCouncil.prefix + '. Both routes are eligible and tie on Weight. Neither starts here. Higher local preference (LOCAL_PREF) wins first, then a shorter AS path breaks the tie.',
    'P · ' + p.asPath.join(' ') + ' · Q · ' + q.asPath.join(' ') + '. Both have LOCAL_PREF 100.',
    'Give Q the community tag ' + rule.matchCommunity + '. No rule acts on that tag yet. Which route wins?',
  ], actions: {
    'Q by sticker': () => poll(false, 'Q', 'community'),
    'P by length': () => poll(false, 'P', 'asLength'),
  } };
}

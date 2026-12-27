// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { bazaarStart, bgpGates, runBgpTrial } from '../../domain/network/bgp.ts';
import type { PracticePage } from './practice.ts';

// Always reopen the failed ceremony, even if the Baron has already repaired
// the market. The second track has matching AS numbers and a separate clock.
export function openingCeremony(initial: unknown = bazaarStart()): PracticePage | null {
  const inspect = { type:'inspect', card:bgpGates.readOnlyCard } as const;
  const first = runBgpTrial('gates', initial, inspect);
  const accepted = first.events.find(e => e.type === 'OPEN.accepted');
  const rejection = first.events.find(e => e.type === 'NOTIFICATION.sent');
  const reset = first.events.find(e => e.type === 'NOTIFICATION.received');
  if (first.outcome !== 'observed' || accepted?.['by'] !== 'A' || rejection?.['by'] !== 'B' ||
    reset?.['discarded'] !== 'A-KEEPALIVE') return null;

  const second = bazaarStart();
  second.peers[1].remoteAs = second.peers[0].asn;
  second.suppliedTransport = [{ startS:0, result:'lost-before-receive' }, { startS:122, result:'up' }];
  const loss = runBgpTrial('gates', second, inspect);
  const failed = loss.events.find(e => e.type === 'transport.failed');
  const restart = loss.events.filter(e => e.type === 'attempt.started')[1];
  const joined = loss.events.find(e => e.type === 'KEEPALIVE.received');
  if (loss.outcome !== 'observed' || failed?.['openDelivered'] !== false || !restart || !joined) return null;

  const notice = 'B rejects A’s OPEN. NOTIFICATION ' + rejection['code'] + '/' + rejection['subcode'] +
    ' means ' + rejection['detail'] + '. B goes Idle at ' + rejection.atS + ' s. A follows at ' + reset.atS + ' s.';
  const retry = (heading: string): PracticePage => ({
    heading, strip: [failed, restart, joined].map(e => e.atS + ' s · ' + (e['state'] as string[])[0]),
    lines: [
      'No OPEN arrived on the first attempt. Both sides lost the connection in OpenSent and entered Active. Neither could reject a peer number.',
      'The retry starts ' + bgpGates.connectRetryS + ' seconds later on this dial. Both accept OPEN and receive KEEPALIVE. Only the practice session has changed.',
    ],
  });
  return {
    heading: 'First turn of the dial',
    strip: [
      'A sends AS ' + rejection['receivedAs'] + ' · B expects AS ' + rejection['expectedAs'],
      'B sends AS ' + accepted['remoteAs'] + ' · A expects AS ' + second.peers[0].remoteAs,
    ],
    lines: [
      'The connection is up. Each BGP peer sends its own autonomous system (AS) number in OPEN. The other side checks it against the register.',
      'A accepts a greeting and queues a KEEPALIVE. B strikes the clapper. Which message did B reject?',
    ],
    actions: {
      'B’s OPEN': { heading:'Look across the dial', lines:['A accepted B’s OPEN and queued the KEEPALIVE.', notice] },
      'A’s OPEN': {
        heading:'The numbers disagree',
        strip: [rejection['expectedAs'] + ' expected', rejection['receivedAs'] + ' received'],
        lines: [notice, 'Now try a separate session. The registers match. Both sides send OPEN but neither receives it. ' +
          'At ' + failed.atS + ' s both show Active. The clapper stays silent. What happened this time?'],
        actions: {
          'Lost connection': retry('A different kind of reset'),
          'Bad Peer AS': retry('The clapper stayed silent'),
        },
      },
      'A’s KEEPALIVE': { heading:'Too late for that greeting', lines:[notice,
        'The queued KEEPALIVE was discarded after B rejected the earlier OPEN.'] },
    },
  };
}

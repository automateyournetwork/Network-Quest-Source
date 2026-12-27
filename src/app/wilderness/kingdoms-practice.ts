// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { peers, runScopeTrial, trips } from '../../domain/network/ipv6-scope.ts';
import type { PracticePage } from './practice.ts';

// A local name lookup at Effie's host. The zone never travels to the peer.
export function twoPiers(available: unknown = peers): PracticePage | null {
  const address = trips.neighbor.destination;
  const ferry = address + '%eth1', router = address + '%eth0', number = 'FE80:0:0:0:0:0:0:0001%1';
  function lookup(target: string, literal: string) {
    const result = runScopeTrial({ prompt:'select-unique-peer', target, available }, { type:'select-peer', literal });
    const [zone,match,decision] = result.events;
    if (zone?.type !== 'zone.resolved' || match?.type !== 'peer.shown' || zone.address !== address) return null;
    return { link:zone.interface, peer:match.peer, candidates:match.candidates,
      reason:decision?.type === 'submission.rejected' ? decision.reason : null };
  }
  const both = lookup(peers.eth1,address), jetty = lookup(peers.eth1,ferry), mistake = lookup(peers.eth0,ferry);
  const named = lookup(peers.eth0,router), numbered = lookup(peers.eth0,number);
  if (both?.reason !== 'no-default-zone' || jetty?.peer !== peers.eth1 || mistake?.reason !== 'wrong-peer' ||
    named?.peer !== peers.eth0 || numbered?.peer !== named.peer || numbered.link !== named.link) return null;

  const chart = [peers.eth0 + ' · eth0 · zone 1', peers.eth1 + ' · eth1 · zone 2'];
  const west = (literal: string): PracticePage => ({
    heading:'R.west found',
    strip:[literal + ' → ' + named.link, named.link + ' → ' + named.peer],
    lines:['The names %eth0 and %1 select the same link on Effie’s host. The expanded address and ' + address + ' have the same 128 bits.',
      'Only Effie needs the zone to choose the link. The packet carries the address without the zone. Both invitations have a pier.'],
  });
  return {
    heading:'A picnic for the ferry',
    strip:chart,
    lines:['Both piers use the link-local IPv6 address ' + address + ' on separate links. Effie has no default zone.',
      'A percent sign followed by an interface name or zone number picks a link here. Which label points to ' + peers.eth1 + '?'],
    actions:{
      [address]:{ heading:'Two candidates', strip:both.candidates,
        lines:['Without a zone, Effie cannot choose between these two peers. Add %eth1 to pick the ferry.'] },
      [ferry]:{
        heading:'Ferry.jetty found',
        strip:chart,
        lines:['The suffix %' + jetty.link + ' selects ' + jetty.peer + '. The sandwiches are safe.',
          'Now take the tune to the router at ' + peers.eth0 + '. Pick either label that selects its link.'],
        actions:{
          [number]:west(number),
          [ferry]:{ heading:'Back at the ferry', lines:['The suffix %' + mistake.link + ' still selects ' + mistake.peer + '. The router is across the cove on ' +
            named.link + ', zone 1. Change the suffix and keep the address.'] },
          [router]:west(router),
        },
      },
    },
  };
}

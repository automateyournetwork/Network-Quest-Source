// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { dhcpRelayProfile, traceDhcp } from '../../domain/network/dhcp-relay.ts';
import type { PracticePage } from './practice.ts';

export function hoist(): PracticePage | null {
  const { packet, tables } = dhcpRelayProfile();
  const probe = { carrier: true, vlan40: true, helper: packet.serverId, station: 'spec007:W04', atS: 180, revision: 3 } as const;
  const paused = traceDhcp({ ...probe, stopAfter: 'OFFER' }), full = traceDhcp(probe);
  if (paused.outcome !== 'offered' || full.outcome !== 'bound') return null;
  const fresh = full.binding, old = tables.oldServer;
  const messages = full.events.filter(e => e.type === 'dhcp.relay' || e.type === 'dhcp.to-client');
  if (messages.map(e => e['message']).join() !== 'DISCOVER,OFFER,REQUEST,ACK'
    || paused.pendingOffer !== fresh.ip || fresh.mac !== packet.chaddr) return null;
  const reveal = (heading: string): PracticePage => ({
    heading,
    lines: [
      'Server S · ' + fresh.ip + ' → ' + fresh.mac + '. The client matches DISCOVER. Its lease starts at ' +
        fresh.requestedAtS + ' s and expires at ' + fresh.expiresAtS + ' s.',
      'The server commits the binding before sending ACK. The client receives ACK and adopts the address. The older lease for ' +
        old.ip + ' already existed at the start.',
    ],
  });
  const steps: PracticePage[] = [
    { heading: 'A client asks', lines: ['The client broadcasts DISCOVER. Gateway G relays it with giaddr ' +
      full.giaddr + ', the receiving interface. Server S selects pool ' + full.pool + '.'] },
    { heading: 'A promise', lines: ['S offers ' + paused.pendingOffer + ' through G. Pause the capture here and there is no fresh binding. The client still has to choose.'] },
    { heading: 'The client chooses', lines: ['REQUEST names server ' + packet.serverId + ' and asks for ' + fresh.ip +
      '. The relay carries this selection back to S.'] },
    {
      heading: 'The client takes the lease',
      lines: [
        'ACK reaches ' + fresh.mac + ' through G. Find the fresh binding in the server book.',
        old.ip + ' → ' + old.mac + ' · began at ' + old.requestedAtS + ' s',
        fresh.ip + ' → ' + fresh.mac + ' · began at ' + fresh.requestedAtS + ' s',
      ],
      actions: { [old.ip]: reveal('That lease predates the exchange'), [fresh.ip]: reveal('The client and start time match') },
    },
  ];
  const hooks = messages.map(event => String(event['message']));
  const book: PracticePage = { ...steps[3]!, strip: hooks };
  let next = book;
  for (let i = 2; i >= 0; i--) {
    next = { ...steps[i]!, strip: hooks.slice(0, i + 1),
      actions: { ['Lift ' + hooks[i + 1]]: next, ...(i < 2 && { 'Skip to lease book': book }) } };
  }
  return {
    heading: 'Four hooks, one lease',
    lines: ['A recording of the repaired crossing · VLAN 40 · 180 s. Follow client ' + packet.chaddr +
      ' through one DHCP exchange. Lift each message at your own pace.'],
    actions: { 'Lift DISCOVER': next, 'Skip to lease book': book },
  };
}

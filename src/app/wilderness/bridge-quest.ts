// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { dhcpRelayProfile } from '../../domain/network/dhcp-relay.ts';
import { compareLeases } from './bridge-visit.ts';
import type { QuestPage } from './quest.ts';

export function lostLease(): QuestPage {
  const { oldOptions: old, offerOptions: fresh } = dhcpRelayProfile().tables;
  function restore(router: string, duration: { durationS: number[] } | { durationMinutes: number[] }): QuestPage | null {
    const result = compareLeases({ mask: old[0][1], router, dns: [old[2][1], fresh[2][1]], ...duration });
    const event = result.events.find(e => e.type === 'finding.checked');
    if (!event || !('result' in event)) return null;
    const finding = event['result'];
    if (finding === 'dns-is-not-router') return { heading: 'A slip in the wrong nest', lines: [
      '192.0.2.54 belongs to the DNS server in option 6. Find the router in option 3 on both slips.',
    ] };
    if (finding === 'duration-differs-from-remaining') return { heading: 'A short string', lines: [
      'The old client has already used 780 seconds. Its clock has 6,420 s left. Option 51 gives the full lease term.',
    ] };
    if (finding !== 'match' || result.outcome !== 'accepted') return null;
    return { complete: true, heading: 'Both slips reunited', lines: [
      'Old and fresh share mask 255.255.255.0 and router 10.40.0.1. DNS moved from 192.0.2.53 to 192.0.2.54.',
      'The full terms are 7,200 s and 3,600 s, or 120 and 60 minutes. Hector pins each slip to the right file with a single jab of his bill.',
    ] };
  }
  function router(address: string): QuestPage | null {
    if (address !== old[1][1]) return restore(address, { durationS: [7200,3600] });
    return { heading: 'String the clocks', lines: [
      'Both files have ' + address + ' under option 3. The slips for option 51 show full terms in seconds.',
      'Old · began at −600 s · option 51 carries ' + old[3][1] + ' s · 6,420 s left at 180 s.',
      'Fresh · began at 180 s · option 51 carries ' + fresh[3][1] + ' s. Which full terms go on the pad, old first?',
    ], actions: {
      '6,420 s and 3,600 s': () => restore(address, { durationS: [6420,3600] }),
      '120 min and 60 min': () => restore(address, { durationMinutes: [120,60] }),
      '7,200 s and 3,600 s': () => restore(address, { durationS: [7200,3600] }),
    } };
  }
  return { heading: 'Read the beads', lines: [
    'The client’s wish list asks for a subnet mask (1), router (3) and DNS server (6). Those numbers name the options. The values must come from the server.',
    'Use a separate DHCP example from a working bridge. Your X1 repairs stay where you left them.',
  ], actions: { 'Read the server slips': () => ({ heading: 'Server S · IPv4 · 180 s', lines: [
    'Old · 10.40.0.30 · 1 = ' + old[0][1] + ' · 3 = ' + old[1][1] + ' · 6 = ' + old[2][1],
    'Fresh · 10.40.0.31 · 1 = ' + fresh[0][1] + ' · 3 = ' + fresh[1][1] + ' · 6 = ' + fresh[2][1],
    'Which router belongs on both slips?',
  ], actions: {
    'Router · 192.0.2.54': () => router('192.0.2.54'),
    'Router · 10.40.0.1': () => router('10.40.0.1'),
  } }) } };
}

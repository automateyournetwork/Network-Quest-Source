// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { exactSummary, specialRange } from '../../domain/network/address-stations.ts';
import type { QuestPage } from './quest.ts';

export function cidrRelay(): QuestPage {
  function cut(prefix: string): QuestPage | null {
    const sign = exactSummary(['10.20.0.0/26', '10.20.0.64/26'], prefix);
    if (!sign) return null;
    if (sign.issue) return { heading: 'Slash catches the blade', lines: [
      sign.issue === 'extra-addresses'
        ? 'The /24 sign includes 128 extra addresses, 10.20.0.128 through 10.20.0.255. The couriers might send two more farms here.'
        : 'The /26 sign ends at 10.20.0.63. The second farm disappears. Try doubling the block size.',
    ] };
    return { heading: 'One sign for two farms', lines: [
      sign.prefix + ' covers all ' + sign.addresses + ' addresses from .0 to .127. The blocks are neighbours and .0 lines up with a /25 boundary.',
      '“A new fence!” Slash splits the second farm into 10.20.0.64/27 and 10.20.0.96/27. Pass the sign to see if its mask still fits.',
    ], actions: { 'Pass the sign': pass } };
  }
  function pass(): QuestPage | null {
    const split = exactSummary(['10.20.0.96/27','10.20.0.0/26','10.20.0.64/27'], '10.20.0.0 255.255.255.128');
    if (!split || split.issue) return null;
    return { heading: 'The bridge crew catches the blade', lines: [
      'The new fence divides the same land. Mask 255.255.255.128 still gives ' + split.prefix + '.',
      'Two tiny signs remain, 10.20.0.240/32 and 10.20.0.241/32. Each covers one address. Join them to see how the same rule works here.',
    ], actions: { 'Cut the bridge sign': () => {
      const ends = exactSummary(['10.20.0.240/32','10.20.0.241/32'], '10.20.0.240/31');
      if (!ends || ends.issue) return null;
      return { complete: true, heading: 'The couriers cross together', lines: [
        ends.prefix + ' covers exactly ' + ends.addresses + ' addresses. Both are endpoints on this point-to-point bridge.',
        'Slash hangs up the scythe. “One less bit in the prefix and room for twice the addresses. Exactly enough this time!”',
      ] };
    } } };
  }
  return { heading: 'Cut an exact CIDR summary', lines: [
    'These sample farms start at 10.20.0.0/26 and 10.20.0.64/26. Each has 64 addresses. Together they cover .0 through .127.',
    'Cut one sign starting at 10.20.0.0 for exactly those addresses. Each step down in prefix length doubles the size of the block.',
  ], actions: {
    'Cut a /26 sign': () => cut('10.20.0.0/26'),
    'Cut a /24 sign': () => cut('10.20.0.0/24'),
    'Cut a /25 sign': () => cut('10.20.0.0/25'),
    'Use mask 255.255.255.128': () => cut('10.20.0.0 255.255.255.128'),
  } };
}

const seeds = ['100.64.0.1','10.20.0.31','127.12.34.56','172.31.255.254','169.254.1.0','192.168.1.1'];
const labels = { 'private-use': 'RFC 1918', shared: 'Shared', loopback: 'Loopback', 'link-local': 'Link-local' };

export function pennyCensus(): QuestPage | null {
  function crank(i: number, last: string): QuestPage | null {
    if (i === seeds.length) return { complete: true, heading: 'The census balances', lines: [last,
      'Penny counts one seed in each of the three private drawers. Shared, loopback and link-local seeds tumble into the return chute.',
      '“My clerk has ordered a second stamp.” Outside RFC 1918, some addresses have special uses and others can be public. A label alone cannot tell you whether a host is reachable.',
    ] };
    const seed = specialRange(seeds[i]!);
    if (!seed) return null;
    const receipt = seed.address + ' belongs to ' + seed.block + ' · ' + labels[seed.purpose] + '.';
    const sort = (choice: keyof typeof labels): QuestPage | null => {
      if (choice !== seed.purpose) return { heading: 'The hopper rattles', lines: [receipt,
        'Penny puts the seed back. Check the drawer ranges before turning the crank again.',
      ], actions: { 'Try this seed again': () => crank(i, last) } };
      return crank(i + 1, receipt);
    };
    return { heading: 'Seed ' + (i + 1) + ' of ' + seeds.length, lines: [
      ...(last ? [last] : []),
      'Private drawers · 10.0.0.0/8, 172.16.0.0/12 (172.16 through 172.31), 192.168.0.0/16.',
      'Return chute · 100.64.0.0/10 shared, 127.0.0.0/8 loopback, 169.254.0.0/16 link-local.',
      'Where does ' + seed.address + ' go?',
    ], actions: {
      'RFC 1918': () => sort('private-use'),
      'Loopback': () => sort('loopback'),
      'Shared': () => sort('shared'),
      'Link-local': () => sort('link-local'),
    } };
  }
  return crank(0, '');
}

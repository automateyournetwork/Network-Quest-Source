// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { IOS_XE_DISTANCE, type RibCandidate, type RibExclusion } from '../../domain/network/rib.ts';
import type { TribunalView } from '../../domain/network/tribunal.ts';
import { paragraph, table, type Exhibit } from './hall-reader.ts';

export type HallCounter = Exhibit | 'press';
export const counterTitles = {
  rib: 'Ribbit’s routing ledger · RIB', fib: 'Fibber’s forwarding map · FIB',
  rack: 'Annie’s adjacency rack', press: 'Return witness press',
} as const;

export const exclusion: Record<RibExclusion['reason'], string> = {
  'higher-ad': 'Higher AD for this prefix', 'higher-ospf-cost': 'Higher OSPF cost',
  'no-next-hop-route': 'Missing route to the next hop', 'recursive-cycle': 'Loop in next-hop lookups',
  'depth-exceeded': 'Exceeded three next-hop lookups', 'distance-255': 'AD 255 is unusable',
  'interface-down': 'Link down', 'not-connected-peer': 'No peer on that link',
};
const sourceName = (source: string) => ({
  ospf: 'OSPF', 'eigrp-internal': 'Internal EIGRP', ebgp: 'eBGP', ibgp: 'iBGP',
  'eigrp-summary': 'EIGRP summary', 'eigrp-external': 'External EIGRP', 'is-is': 'IS-IS', rip: 'RIP',
})[source] ?? source;
const metric = (row: RibCandidate) => row.metric === null ? '—' : row.metric + ' ' + row.unit;
const hop = (row: RibCandidate) => row.nextHop ?? 'attached';

export function hallMarks(doc: Document) {
  const row = doc.createElement('div');
  row.className = 'nq-hall-marks';
  for (const [key, label] of [
    ['flag', 'Route source'], ['seat', 'Installed'], ['return', 'Reply · none observed'],
  ] as const) {
    const tag = doc.createElement('span');
    tag.dataset['marker'] = key;
    tag.textContent = label;
    row.append(tag);
  }
  return row;
}

export function settledLedger(doc: Document, view: TribunalView, open?: HallCounter) {
  const { candidates, rib, fib, rack, commands, activePairs, router } = view;
  const root = doc.createElement('div');
  root.className = 'nq-hall-tables nq-hall-ledger';
  root.dataset['configuration'] = view.configuration;
  const grid = (title: string, columns: string[], rows: string[][]) => table(doc, title, columns, rows);
  function add(key: HallCounter, intro: string, ...content: HTMLElement[]) {
    const block = doc.createElement('details'), title = doc.createElement('summary');
    block.dataset['counter'] = key;
    block.open = open === key;
    title.textContent = counterTitles[key];
    block.append(title, paragraph(doc, intro), ...content);
    root.append(block);
  }
  root.append(hallMarks(doc));
  add('rib', 'Ada compares administrative distance (AD) for the same prefix. Metrick compares costs within one OSPF class. These cards show selected transit routes and offers in the Hall’s Cisco IOS XE example.',
    grid(commands.rib + ' · IPv4 routing table', ['Route', 'Installed prefix', 'Source · AD', 'Metric', 'Next hop', 'Exit'],
      rib.installed.map(row => [row.route, row.prefix, sourceName(row.source) + ' · ' + row.ad, metric(row), hop(row), row.interface])),
    grid('All offers · before selection', ['Offer', 'Prefix', 'Source · AD', 'Metric', 'Next hop', 'Decision'],
      Object.entries(candidates).map(([id, row]) => [
        id, row.prefix, sourceName(row.source) + ' · ' + (row.distanceOverride ?? IOS_XE_DISTANCE[row.source])
          + (row.distanceOverride === undefined ? '' : ' override'),
        metric(row), hop(row), rib.installed.some(item => item.route === id) ? 'Installed' : 'Excluded',
      ])),
    rib.excluded.length ? grid('Excluded offers', ['Offer', 'Why excluded', 'Winner or attempted path'],
      rib.excluded.map(row => [row.route, exclusion[row.reason], row.path.join(' → ') || 'None']))
      : paragraph(doc, 'Every current offer is installed.'),
    grid('Cisco IOS XE defaults · selected sources', ['Source', 'Administrative distance'],
      Object.entries(IOS_XE_DISTANCE).map(([source, ad]) => [sourceName(source), String(ad)])));
  add('fib', 'Fibber uses the longest matching installed prefix. Read each path from the chosen route to a connected link. R5 allows three next-hop lookups and two equal-cost OSPF paths here.',
    grid(commands.fib + ' · IPv4 forwarding', ['Route', 'Installed prefix', 'Resolution', 'Immediate neighbour', 'Exit', 'Rack'],
      fib.entries.map(r => [r.route, r.prefix, r.resolution.join(' → '), r.immediate ?? r.mode, r.interface, r.adjacency ?? 'On link'])),
    ...(activePairs.length ? [
      grid('Active equal-cost assignments · illustrative host pairs', ['Source IP', 'Destination IP', 'Member'],
        activePairs.map(p => [p.source, p.destination, p.nextHop])),
      paragraph(doc, 'With equal-cost multipath (ECMP) here, the same host pair keeps its path while the table stays stable. Different pairs may share a path. These examples do not reproduce a device hash.'),
    ] : [paragraph(doc, 'No host pair currently needs an equal-cost choice. Earlier pair marks cannot choose a path here.')]));
  add('rack', 'The next hop is a neighbour. Annie found its MAC address in the cache. Her prebuilt headers keep the destination MAC first, then the source MAC and the IPv4 EtherType.',
    grid('Cached IPv4 adjacencies', ['Rack', 'Exit', 'Neighbour', 'Link', 'Destination MAC', 'Source MAC'],
      rack.map(r => [r.id, r.interface, r.nextHop, r.connected, r.dst, r.src])),
    grid('Outgoing Ethernet header · hex', ['Rack', '14 bytes'], rack.map(r => [r.id, r.headerHex])),
    grid('Connected links at R5', ['Exit', 'Local IPv4', 'Peer IPv4', 'State', 'MTU in bytes'],
      Object.entries(router.interfaces).map(([id, port]) => [id, port.address, port.peer, port.link, String(port.mtuBytes)])));
  add('press', 'The press can stamp a hooked arrow only for a reply that came back. The pad is empty.',
    paragraph(doc, 'A ledger entry shows a route. A sent frame shows what left R5. Neither tells us whether a distant host received the letter or answered.'));
  return root;
}

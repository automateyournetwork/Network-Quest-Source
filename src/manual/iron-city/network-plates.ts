// Copyright 2026 John Capobianco and Network Quest contributors.
// Reader code: Apache-2.0. Original writing and cartography: CC BY 4.0.
import { shortId } from '../../state/canopy-reading';
import { node } from '../reference';
import type { CanopyChart, End, TagbridgeChart } from './network-observation';

const yes = (v: boolean) => v ? 'Yes' : 'No';

function register(caption: string, headings: string[]) {
  const header = node('tr');
  const body = node('tbody');
  const head = node('thead', header);
  const table = node('table', node('caption', caption), head, body);
  // Keep native table relationships when the reader stacks cells at large type.
  table.setAttribute('role', 'table');
  header.setAttribute('role', 'row');
  head.setAttribute('role', 'rowgroup');
  body.setAttribute('role', 'rowgroup');
  for (const name of headings) {
    const th = node('th', name);
    th.scope = 'col';
    th.setAttribute('role', 'columnheader');
    header.append(th);
  }
  function append(id: string, cells: string[][]) {
    const row = node('tr');
    row.setAttribute('role', 'row');
    row.dataset['end'] = id;
    cells.forEach((lines, i) => {
      const title = node('span', headings[i]!);
      title.setAttribute('aria-hidden', 'true');
      const cell = node(i ? 'td' : 'th', title, ...lines.map(line => node('div', line)));
      if (!i) (cell as HTMLTableCellElement).scope = 'row';
      cell.setAttribute('role', i ? 'cell' : 'rowheader');
      row.append(cell);
    });
    body.append(row);
  }
  return { table, append };
}

export function treeTable(chart: CanopyChart) {
  const { view, ends, root, service } = chart;
  const { table, append } = register('VLAN ' + view.vid + ' · Step ' + view.step + ' · Revision ' + view.revision
    + ' · ' + root + ' · ' + service, ['End and peer', 'Local port', 'Local bridge', 'BPDU on this span']);
  for (const p of ends) {
    append(p.id, [
      [p.name + ' ' + p.id, 'Peer ' + p.peerId, p.carrier, p.span, 'VLAN ' + view.vid + ' ' + p.treatment],
      [p.role + ' · ' + p.state, 'Local ID ' + p.end.protocolPortId, 'Receiving cost ' + p.end.receivingCost,
        'Processes BPDUs · ' + yes(p.end.processesBpdu), 'Learns sources · ' + yes(p.end.learnDataSource),
        'Eligible here · ' + yes(p.end.ordinaryDataEligible)],
      [p.localAge + (p.online ? '' : ' · offline'), 'BID ' + p.bridge.bid, 'Root ' + p.root,
        'Root BID ' + p.rootBid, 'Root cost ' + p.bridge.rootCost, 'Root port ' + p.rootPort],
      [p.direction + ' · ' + p.route, p.reportAge, 'Root BID ' + p.report.rootBid, 'Advertised cost ' + p.report.advertisedCost,
        'Sender BID ' + p.report.senderBid, 'Sending port ID ' + p.report.senderPortId,
        'At ' + shortId(p.report.to) + ' · ' + p.sum],
    ]);
  }
  return table;
}

export function tagTable(chart: TagbridgeChart) {
  const { table, append } = register('Tagbridge · Revision ' + chart.loom.configurationRevision
    + ' · ' + (chart.vid ? 'VLAN ' + chart.vid : 'No send') + ' · No host reply measured',
    ['Jack and peer', 'Physical cable', 'Membership', 'Observation']);
  for (const p of chart.ends) {
    append(p.id, [
      [p.id, 'Peer ' + chart.ends.find(q => q !== p)!.id], [chart.medium + ' · carrier up'],
      ['Trunk · allowed ' + p.allowed.join(', '), 'Native ' + p.native + (p.tagged ? ' tagged' : ' untagged')],
      [p.treatment, chart.wire],
    ]);
    for (const station of p.access) {
      append(station.id, [
        [station.id, 'Peer ' + station.peer], [station.medium + ' · carrier up'],
        ['Access · VLAN ' + station.vid, 'Untagged'], [station.input ? 'Ingress' : station.member ? 'Same VLAN' : chart.vid ? 'Other VLAN' : 'Inspection only',
          station.copies == null ? 'No send' : 'Copies out · ' + station.copies],
      ]);
    }
  }
  return table;
}

function spell(address: string) {
  const [priority, mac] = address.split('/');
  return priority + ' · ' + mac!.split(':').map(pair => pair.toUpperCase().split('').join(' ')).join(', ');
}

export function receiver(p: End, vid: number) {
  const heading = node('h3', p.name + ' · ' + p.id + ' to ' + p.peerId);
  return node('div', heading,
    node('p', p.carrier + ' · ' + p.role + ' · ' + p.state),
    node('p', 'Span · ' + p.span + ' · ' + p.medium),
    node('p', 'Trunk · allows ' + p.allowed.join(', ') + ' · native ' + p.native),
    node('p', 'VLAN ' + vid + ' ' + p.treatment + ' · Local ID ' + p.end.protocolPortId),
    node('h4', 'Local bridge' + (p.online ? '' : ' · offline')),
    node('p', p.localAge + ' · Root ' + p.root),
    node('p', 'Root port ' + p.rootPort + ' · Root cost ' + p.bridge.rootCost),
    node('h4', p.direction + ' · ' + p.report.senderPortId),
    node('p', p.route + ' · ' + p.reportAge),
    node('p', 'Cost at ' + shortId(p.report.to) + ' · ' + p.sum));
}

export function octets(p: End) {
  return node('div', node('p', 'Local bridge · ' + spell(p.bridge.bid)), node('p', 'Local root · ' + spell(p.rootBid)),
    node('p', 'Reported root · ' + spell(p.report.rootBid)), node('p', 'Sender · ' + spell(p.report.senderBid)));
}

export function receipts(chart: CanopyChart) {
  const notes = node('div');
  const { view } = chart;
  if (!view.root) notes.append(node('p', 'Surviving ports still show their earlier roles. No new election has settled.'));
  if (view.exercise === 'crossed') {
    const match = view.comparisons[0]!;
    const winner = chart.ends.find(p => p.end.portId === match.selectedPortId)!;
    const other = chart.ends.find(p => p.end.portId === match.otherPortId)!;
    notes.append(node('p', view.step && match.decidingField === 'senderPortId'
      ? 'The root ID, total cost and sender ID tie. At ' + winner.id + ', ' + winner.peerId + ' advertises '
        + winner.report.senderPortId + ', lower than ' + other.peerId + '’s ' + other.report.senderPortId
        + '. Compare the sending port before the local port.'
      : 'Two separate cables join Alder and Cedar. They form no bundle. Compare the reports at Cedar.'));
  }
  if (view.exercise === 'vlan') notes.append(node('p', 'Two districts share these trunks. Compare the same end on each tree. The priority of a bridge can differ by VLAN.'));
  if (!view.step && view.exercise === 'span') notes.append(node('p', 'Try a shorter trip. Two stations sit on Birch’s forwarding access ports B3 and B4 in VLAN 10. If Birch already knows the destination on B4, a frame from B3 goes out B4 alone. The root need never see it.'));
  for (const { name, path, stations, receipt } of chart.trips) {
    notes.append(node('p', node('strong', name + ' · ' + stations), ' · ' + path,
      receipt ? ' · ' + receipt.message + ' received at ' + shortId(receipt.receivedAt) + ' · ' + receipt.source + ' → ' + receipt.destination + '.' : ' · No receipt.'));
  }
  notes.append(node('p', 'A forwarding path is permission to travel. Only a matching return at the requester in the same exercise, attempt, revision and VLAN confirms this round trip.'));
  return notes;
}

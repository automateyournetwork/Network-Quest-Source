// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { shortId, type CanopyLeaf, type CanopyReading } from '../state/canopy-reading';

export function pathOf(hops: readonly { ingress: string; egress: string }[]) {
  return hops.map(hop => shortId(hop.ingress) + ' → ' + shortId(hop.egress)).join(' · ');
}

export function portState(leaf: CanopyLeaf) {
  return leaf.up ? leaf.end.role + ' · ' + leaf.end.state : 'No role · out of service';
}

export function replyState(view: CanopyReading) {
  return view.confirmed ? 'Reply confirmed at C3' : 'No confirmed reply';
}

/** Page text is rebuilt from exactly the observation that positioned the leaf.
 * There are no synthetic reciprocal advertisements for designated senders. */
export function writeLeafPages(book: HTMLElement, view: CanopyReading, leaf: CanopyLeaf) {
  const doc = book.ownerDocument;
  const { end, bridge, report, received, prior } = leaf;
  function line<K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, value?: string) {
    const child = doc.createElement(tag);
    if (value) child.textContent = value;
    parent.append(child);
    return child;
  }
  function fields(page: HTMLElement, rows: [string, string | number][]) {
    const list = line('dl', page);
    for (const [name, value] of rows) {
      line('dt', list, name);
      const field = line('dd', list, String(value));
      if (String(value).includes(':')) field.className = 'canopy-id';
    }
  }
  book.replaceChildren();
  const local = line('section', book), oriel = line('section', book);
  line('h3', local, leaf.name + ' · ' + leaf.id + ' to ' + leaf.peerId);
  line('p', local, `VLAN ${view.vid} · step ${view.step} · revision ${view.revision}. Carrier ${leaf.up ? 'up' : 'down'}.`);
  fields(local, [
    ['Local port ID', end.protocolPortId], ['Receiving cost', end.receivingCost],
    ['Role', end.role ?? 'None'], ['State', end.state ?? 'Out of service'],
    ['Ordinary transit on span', leaf.transits ? 'Eligible' : 'No'],
    ['Processes BPDUs', end.processesBpdu ? 'Yes' : 'No'], ['Learns data sources', end.learnDataSource ? 'Yes' : 'No'],
  ]);
  line('h3', local, leaf.priorLocal ? 'Last settled record · revision 1' : 'Local bridge');
  if (!leaf.online) line('p', local, 'This bridge is offline.');
  fields(local, [
    ['Bridge ID (BID)', bridge.bid], ['Root', leaf.root], ['Root BID', leaf.rootBid],
    ['Root cost', bridge.rootCost], ['Root port', bridge.rootPort ? shortId(bridge.rootPort) : 'None'],
  ]);
  line('h3', oriel, (prior ? 'Earlier ' : '') + (received ? 'Received BPDU' : 'Advertised BPDU'));
  line('p', oriel, `${shortId(report.from)} → ${shortId(report.to)} · revision ${leaf.reportRevision}. `
    + (prior ? 'This report predates the change. ' : '')
    + (received ? 'The listening bridge adds its own receiving cost.' : 'No incoming report is recorded at this sender.'));
  fields(oriel, [
    ['Root BID', report.rootBid], ['Advertised cost', report.advertisedCost],
    ['Sender BID', report.senderBid], ['Sending port ID', report.senderPortId],
  ]);
  line('p', oriel, `At ${shortId(report.to)}, the calculated cost is ${report.advertisedCost} + ${report.costViaReceiver - report.advertisedCost} = ${report.costViaReceiver}. Only ${report.advertisedCost} travelled in the cost field.`);
  line('h3', oriel, 'Delivery · ' + replyState(view));
  const traffic = view.traffic;
  if (traffic) {
    for (const [name, route] of [['Probe', traffic.probe], ['Reply', traffic.reply]] as const) {
      if (route) line('p', oriel, name + ' · ' + pathOf(route.hops) + (route.receipt ? ' · ' + route.receipt.message : ' · no receipt'));
    }
  } else line('p', oriel, 'A forwarding path is only permission to travel. Look for a matching reply at the original station.');
  const key = line('details', oriel);
  line('summary', key, 'Field key');
  line('p', key, 'A Bridge Protocol Data Unit (BPDU) carries the report. The bridges compare reports in their own virtual local area network (VLAN). This rehearsal uses Cisco Rapid Per-VLAN Spanning Tree Plus (Rapid PVST+).');
  line('p', key, 'A root port is the best way to the root. A designated port advertises the best path on a span. An alternate listens for reports while discarding ordinary frames. Each role has its own current state.');
}

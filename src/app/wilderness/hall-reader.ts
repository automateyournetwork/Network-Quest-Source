// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { IOS_XE_DISTANCE } from '../../domain/network/rib.ts';
import { createPacketRide } from '../../presentation/wilderness/packet-ride.ts';
import { addressGroups, appendAddressText } from '../../ui/wilderness/address-groups.ts';
import { createPacketConsole } from '../../ui/wilderness/console.ts';
import type { GuestContext } from './guest-room.ts';
import type { HallTrial, HallResult } from './hall-trial.ts';

export function hallButton(doc: Document, label: string, action: () => void) {
  const control = doc.createElement('button');
  control.type = 'button';
  control.textContent = label;
  control.onclick = action;
  return control;
}

export function paragraph(doc: Document, words: string) {
  const p = doc.createElement('p');
  appendAddressText(p, words);
  return p;
}

export function table(doc: Document, title: string, headings: string[], rows: string[][]) {
  const grid = doc.createElement('table');
  // Preserve the table relationships when a narrow viewport stacks the columns.
  grid.setAttribute('role', 'table');
  grid.createCaption().textContent = title;
  function addRow(section: HTMLTableSectionElement, values: string[], heading: boolean) {
    section.setAttribute('role', 'rowgroup');
    const row = section.insertRow();
    row.setAttribute('role', 'row');
    values.forEach((value, index) => {
      const cell = doc.createElement(heading || !index ? 'th' : 'td');
      if (heading || !index) cell.scope = heading ? 'col' : 'row';
      cell.setAttribute('role', heading ? 'columnheader' : index ? 'cell' : 'rowheader');
      const column = headings[index]!;
      if (!heading) {
        const label = doc.createElement('span');
        label.className = 'nq-hall-column';
        label.dataset['column'] = column;
        label.setAttribute('aria-hidden', 'true');
        cell.append(label);
      }
      if (heading && (column === 'Installed prefix' || column.startsWith('Source ·'))) {
        cell.dataset['marker'] = column === 'Installed prefix' ? 'seat' : 'flag';
      }
      appendAddressText(cell, value);
      row.append(cell);
    });
  }
  addRow(grid.createTHead(), headings, true);
  const body = grid.createTBody();
  for (const values of rows) addRow(body, values, false);
  return grid;
}

const sourceName = (name: string) => name === 'ebgp' ? 'eBGP' : name === 'ospf' ? 'OSPF' : name;
const resolveNames = (trial: HallTrial, routes: readonly string[]) => routes.map(id => trial.candidates[id]!.prefix).join(' → ');
const labels = { rib: 'Professor Ribbit’s ledger · RIB', fib: 'Fibber’s map · FIB', rack: 'Adjacent Annie’s envelope rack' };
export type Exhibit = keyof typeof labels;

/** The clearing house can be read from a station or beside a prediction. There is no send action here. */
export function hallExhibits(doc: Document, trial: HallTrial, open?: Exhibit) {
  const pane = doc.createElement('div');
  pane.className = 'nq-hall-tables';
  const { rib, fib, rack, configuration } = trial;
  function page(key: Exhibit, message: string, ...tables: HTMLElement[]) {
    const section = doc.createElement('details'), summary = doc.createElement('summary');
    summary.textContent = labels[key];
    section.open = key === open;
    section.append(summary, paragraph(doc, message), ...tables);
    pane.append(section);
  }
  page('rib', 'Lady Ada compares administrative distance (AD) across sources for one prefix. Metrick compares costs inside one OSPF class. The ledger shows which routes R5 installed.',
    table(doc, 'show ip route vrf HALL · Selected IPv4 routes', ['Installed prefix', 'Source · AD', 'Metric', 'Next hop', 'Exit'],
      rib.installed.map(row => [row.prefix, sourceName(row.source) + ' · ' + row.ad,
        row.metric === null ? '—' : 'cost ' + row.metric, row.nextHop ?? 'attached', row.interface])),
    table(doc, 'Offers left out of the RIB', ['Offered prefix', 'Source · AD', 'Next hop', 'Why excluded'],
      rib.excluded.map(({ route, reason }) => {
        const offer = trial.candidates[route]!;
        return [offer.prefix, sourceName(offer.source) + ' · ' + IOS_XE_DISTANCE[offer.source], offer.nextHop!,
          reason === 'higher-ad' ? 'Higher AD for this prefix' : 'Higher OSPF cost (' + offer.metric + ')'];
      })),
    table(doc, 'Cisco IOS XE defaults · Selected sources', ['Source', 'Administrative distance'],
      Object.entries(IOS_XE_DISTANCE).map(([name, ad]) => [sourceName(name), ad === 255 ? '255 · unusable' : String(ad)])));
  page('fib', 'Fibber copies the selected roads into the forwarding table. Longshot checks the destination against the longest matching prefix here. Recursey follows each next hop to a connected link.',
    table(doc, 'show ip cef vrf HALL · IPv4 forwarding', ['Installed prefix', 'Next hop', 'Resolution', 'Exit · rack'],
      fib.entries.map(row => [row.prefix, row.immediate ?? 'attached', resolveNames(trial, row.resolution),
        row.interface + ' · ' + (rack.find(a => a.nextHop === row.immediate)?.id ?? 'on link')])),
    ...(configuration === 'base' ? [
      table(doc, 'Identical Eels · Illustrative equal-cost pair assignments', ['Source', 'Destination', 'Member'],
        trial.pairs.map(pair => [pair.source, pair.destination, pair.nextHop])),
      paragraph(doc, 'A stable source and destination stay on one member here. Different pairs may share a member. These assignments illustrate the rule without reproducing a device hash.'),
    ] : [paragraph(doc, 'One OSPF path now costs 21. Only the cost 20 path remains in the forwarding table for the /25. The old pair assignments no longer choose a member.')]));
  page('rack', 'The ARP Seal filled these four slots. Annie uses the local neighbour’s cached MAC and the outgoing interface’s MAC. The distant IP address stays inside the letter.',
    table(doc, 'Cached IPv4 adjacencies · Destination first, then source, then EtherType', ['Rack · exit', 'Neighbour', 'Link', 'MACs · destination, source', 'Ethernet header (hex)'],
      rack.map(a => [a.id + ' · ' + a.interface, a.nextHop, a.connected, a.dst + '\n' + a.src, a.headerHex])));
  return pane;
}

export function inspectHall(ctx: GuestContext, opener: HTMLElement, trial: HallTrial, open: Exhibit) {
  const pane = hallExhibits(ctx.doc, trial, open);
  pane.prepend(paragraph(ctx.doc, 'R5 · IPv4 · VRF HALL · Attempt ' + trial.attempt + ' · ' + trial.configuration
    + ' · Read only. No packet or reply is observed here.'));
  ctx.open(labels[open], pane, opener);
}

/** Only sends actually released in this attempt can appear in this reader. */
export function readHallRecords(ctx: GuestContext, opener: HTMLElement, result: Pick<HallResult, 'records'>,
  back: () => void, backLabel = 'Back to hearing') {
  if (!result.records.length) return;
  const { doc } = ctx;
  const pane = doc.createElement('div'), tools = doc.createElement('div'), content = doc.createElement('div');
  pane.className = 'nq-hall-notes';
  tools.className = 'nq-hall-actions';
  const label = doc.createElement('label'), select = doc.createElement('select');
  label.append('Dispatch ', select);
  for (const [index, record] of result.records.entries()) {
    const route = record.steps.at(-1)!.after.selection!;
    const option = doc.createElement('option');
    option.textContent = (index + 1) + ' · ' + route.source + ' → ' + route.destination;
    option.setAttribute('aria-description', addressGroups(route.source)!.spoken + ' to ' + addressGroups(route.destination)!.spoken);
    select.append(option);
  }
  select.selectedIndex = result.records.length - 1;
  let watching = false;
  let dispose = () => {};
  let switchView = () => {};
  const toggle = hallButton(doc, 'Watch packet ride', () => { watching = !watching; switchView(); });
  function display() {
    dispose();
    const trace = result.records[select.selectedIndex]!;
    const panel = createPacketConsole(doc, { title: 'Longshot’s packet log' });
    const ride = createPacketRide(doc, trace, {
      initialIndex: trace.steps.length - 1, onSelect: step => panel.select(step.index),
    });
    panel.setRecording(trace, {
      initialIndex: ride.index, onSelect: step => ride.select(step.index),
      onReplay: () => ride.replay(), onPause: () => ride.pause(),
    });
    content.replaceChildren(panel.element, ride.element);
    switchView = () => {
      ride.pause();
      panel.element.hidden = watching;
      ride.element.hidden = !watching;
      toggle.textContent = watching ? 'Read text log' : 'Watch packet ride';
    };
    switchView();
    dispose = () => { ride.dispose(); panel.dispose(); };
  }
  select.onchange = display;
  tools.append(hallButton(doc, backLabel, back), label, toggle);
  pane.append(tools, content);
  display();
  ctx.open('R5 · Recorded sends', pane, opener, () => dispose());
}

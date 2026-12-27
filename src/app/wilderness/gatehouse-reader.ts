// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { gateArp, type FhrpEvent } from '../../domain/network/fhrp.ts';
import { createPacketConsole, type Prediction } from '../../ui/wilderness/console.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { gateCard, type GatehouseVisit } from './gatehouse-visit.ts';
import type { GuestContext } from './guest-room.ts';

export type GateContext = Pick<GuestContext, 'doc' | 'stage' | 'say' | 'target' | 'open' | 'close' | 'error' | 'bindHints'>;

// A partially answered page belongs to one visit phase. Escape leaves it
// available, but advancing or retrying always creates a different key.
const drafts = new WeakMap<GatehouseVisit['state'], Map<string, string>>();

export function question(id: string, label: string, ...items: (string | [string, string])[]) {
  return { id, label, choices: items.map(item => typeof item === 'string'
    ? { value: item, label: item } : { value: item[0], label: item[1] }) };
}

export function desk(ctx: GateContext, opener: HTMLElement, title: string, heading: string,
  readings: HTMLElement[], prediction?: Prediction, draft?: Map<string, string>) {
  const page = ctx.doc.createElement('div');
  page.className = 'nq-gate-reader';
  const fields = prediction?.fields.map(field => ({ ...field, initial: draft?.get(field.id) ?? '' }));
  const panel = prediction && fields && createPacketConsole(ctx.doc, { title: 'Your prediction', prediction: { ...prediction, fields } });
  const h = ctx.doc.createElement('h3');
  h.textContent = heading;
  page.append(h, ...readings);
  if (panel) {
    if (draft) panel.element.addEventListener('change', event => {
      const input = event.target;
      if (input instanceof HTMLInputElement && input.checked) draft.set(input.name, input.value);
    });
    page.append(panel.element);
  }
  ctx.open(title, page, opener, () => panel?.dispose());
}

export function replay(doc: Document, lines: string[], title: string) {
  const panel = doc.createElement('div');
  const transcript = doc.createElement('details');
  const heading = doc.createElement('summary');
  heading.textContent = title;
  const sample = doc.createElement('div');
  sample.setAttribute('role', 'status');
  const steps = lines.map(line => paragraph(doc, line));
  transcript.append(heading, ...steps);
  let index = lines.length - 1;
  function show(n: number) {
    index = Math.min(n, lines.length - 1);
    sample.replaceChildren(paragraph(doc, (index + 1) + ' of ' + lines.length + ' · ' + lines[index]));
  }
  show(0);
  panel.append(sample, hallButton(doc, 'Replay', () => show(0)), hallButton(doc, 'Next reading', () => show(index + 1)),
    hallButton(doc, 'Skip to last', () => show(lines.length - 1)), transcript);
  return panel;
}

export function cards(doc: Document, events: readonly FhrpEvent[]) {
  const rows = [];
  for (const e of events) {
    if (e.type !== 'card.read') continue;
    const observer = String(e['observer']);
    const row = gateCard(events, e.atMs, observer)!;
    const fields = Object.entries(row).map(([key, value]) => key + ' ' + value).join(' · ');
    rows.push([e.atMs.toLocaleString('en-US') + ' ms · ' + observer,
      String(e['command']) + (observer === 'Brass' ? ' · Layer 2' : ' · Layer 3'), fields]);
  }
  return table(doc, 'W03 · IPv4 · VRF default · virtual time', ['Time and observer', 'Read-only card', 'Selected row'], rows);
}

function comparison(doc: Document, events: readonly FhrpEvent[]) {
  const rows = [];
  for (const ms of [0, 10000, 33000]) {
    const role = gateCard(events, ms, 'Harriet');
    if (!role) continue;
    const brass = gateCard(events, ms, 'Brass')!;
    const hosts = ['Seal', 'Lantern'].map(host => {
      const row = gateCard(events, ms, host)!;
      return host + ' · ' + row['ip'] + ' → ' + row['mac'];
    });
    rows.push([ms.toLocaleString('en-US') + ' ms · ' + role['active'],
      brass['mac'] + ' → ' + brass['port'], hosts.join('\n')]);
  }
  return table(doc, 'VLAN 30 · the two books', ['Time and Active', 'Brass · MAC to port', 'Hosts · IP to MAC'], rows);
}

const rejection: Record<string, string> = {
  'hold-expired': 'Harriet’s ten-second hold expired. She took the Active role.',
  'same-group-virtual-mac': 'The shared MAC belongs to group 30. Neither hippo lends the gate a personal MAC.',
  'no-client-request-needed': 'Both hosts already knew the virtual MAC. Neither needed to ask again.',
  'higher-priority-preempts': 'Henry has priority 110 and preemption enabled. He takes back the gate after hearing Harriet.',
  'switch-proof-required': 'Brass learns from the Ethernet source on the arriving port. The broadcast destination cannot teach it that move.',
};

export function gateCaption({ phase, events }: GatehouseVisit['state']) {
  if (phase === 'failed') return 'Check your prediction. ' + rejection[String(events.at(-1)?.['reason'])];
  return {
    'inspect-before': 'Use the X2 loan cart to open the two books.',
    'silence-Henry': 'Henry holds the gate. Predict what happens if he sleeps through the next three greetings.',
    'step-to-10000': 'Henry snores. No resignation. The link stays up. Harriet last heard him at 0 ms.',
    'inspect-takeover': '9,999 ms · Harriet is still on standby. One millisecond remains on the hold timer.',
    'restore-at-12500': '10,000 ms · Harriet takes the gate. Brass moves the virtual MAC from p1 → p2. Both hosts keep their mapping.',
    'inspect-at-33000': '12,500 ms · Henry wakes in Listen. What will happen when he hears Harriet?',
    explain: '33,000 ms · Henry is Active again. His hello moved the virtual MAC from p2 → p1. Harriet is on standby.',
    proven: 'O03 and X2 verified. The switch relearned the port. Both hosts kept the same gateway mapping.',
  }[phase];
}

function history(events: readonly FhrpEvent[]) {
  const lines: string[] = [];
  for (const e of events) {
    const ms = e.atMs.toLocaleString('en-US') + ' ms · ';
    switch (e.type) {
      case 'henry.silent': lines.push(ms + 'Henry stops sending hellos. The link remains up.'); break;
      case 'hold.pending': lines.push(ms + e['remainingMs'] + ' ms left on Harriet’s hold.'); break;
      case 'hold.expired': lines.push(ms + 'Harriet’s hold expires.'); break;
      case 'hsrp.active': lines.push(ms + e['router'] + ' is Active for ' + e['vip'] + '.'); break;
      case 'hello.sent': lines.push(ms + e['router'] + (e['result'] === 'lost-before-ingress'
        ? ' sends an Active hello. It is lost before Brass sees it.' : ' sends an Active hello to Brass.')); break;
      case 'arp.gratuitous': lines.push(ms + e['router'] + ' sends a gratuitous ARP reply. Ethernet source ' + gateArp.src
        + ', destination ' + gateArp.dst + '. Sender and target IP ' + gateArp.senderIp + '.'); break;
      case 'move-source': {
        const from = e['before'] as { port: string }, to = e['after'] as { port: string };
        lines.push(ms + 'Brass learns the Ethernet source from the ' + (e['frame'] === 'arp.gratuitous' ? 'gratuitous reply' : 'hello')
          + '. ' + from.port + ' → ' + to.port + '.'); break;
      }
      case 'host.compare': lines.push(ms + 'Seal and Lantern · ' + e['mappingChanges'] + ' mapping changes, ' + e['requests'] + ' requests.'); break;
      case 'router.return': lines.push(ms + 'Henry starts in Listen.'); break;
      case 'hello.received': lines.push(ms + 'Henry hears Harriet. His priority is ' + e['localPriority'] + ' to her ' + e['activePriority'] + '.'); break;
      case 'hsrp.coup': lines.push(ms + 'Henry preempts. Harriet resigns.'); break;
      case 'hsrp.standby': lines.push(ms + e['router'] + ' reaches Standby.'); break;
    }
  }
  return lines;
}

/** A local W03 desk. Only explicit Use actions release new observations.
 * Replay, exit and revisiting the books cannot advance the trial. */
export function openGate(ctx: GateContext, opener: HTMLElement, visit: GatehouseVisit, refresh: () => void, look = false, islandOpen = false) {
  const { doc } = ctx;
  const { state } = visit;
  const { phase, attempt, events, stale } = state;
  const advance = (action: Parameters<GatehouseVisit['advance']>[0]) => {
    if (state !== visit.state) return;
    if (!visit.advance(action)) { refused(); return; }
    refresh();
    ctx.say(gateCaption(visit.state));
    openGate(ctx, opener, visit, refresh, false, islandOpen);
  };
  const refused = () => {
    ctx.close();
    ctx.say('The gate record could not be verified. No proof was added. Return to the Gatehouse and check the current attempt.');
  };
  if (!look && phase === 'inspect-before') { advance({ step: phase }); return; }
  const parts: HTMLElement[] = [paragraph(doc, gateCaption(state))];
  if (islandOpen && phase === 'explain') parts.push(paragraph(doc,
    'Filing X2 retires your unfinished X3 readings. You can review them at the ARP Seal and run another test.'));
  const steps = {
    'step-to-10000': 'Step to the last millisecond', 'inspect-takeover': 'Inspect the takeover',
    'restore-at-12500': 'Wake Henry at 12,500 ms', 'inspect-at-33000': 'Inspect at 33,000 ms',
  };
  if (phase === 'failed' && !look) {
    parts.push(hallButton(doc, 'Start a fresh attempt', () => {
      if (state !== visit.state || !visit.retry()) { refused(); return; }
      ctx.close();
      refresh();
      ctx.say('Earlier readings are stale. Use the X2 loan cart to inspect both books again.');
    }));
  }
  if (phase === 'inspect-before' || phase === 'silence-Henry') {
    parts.push(paragraph(doc, 'Cisco IOS XE · HSRPv1 group 30 · 10.30.0.0/24. Two hippos share one virtual gateway at 10.30.0.1. Henry on p1 has priority 110 and preemption enabled. Harriet on p2 has priority 100. Hello 3 s, hold 10 s.'));
  }
  if (events.length) {
    parts.push(comparison(doc, events));
    if (state.station?.route === 'visit') {
      parts.push(paragraph(doc, 'C03 · Brass Address Exchange · Layer 2 · 10,000 ms · show mac address-table. '
        + 'The live VLAN 30 row moved from p1 to p2. Compare the two host books back at W03.'));
    }
    if (phase === 'restore-at-12500') parts.push(paragraph(doc,
      'Harriet’s first hello was lost before ingress. Brass admitted her gratuitous ARP reply on VLAN 30. It learned from the Ethernet source. The hosts made 0 requests.'));
    if (!look && phase in steps) {
      parts.push(hallButton(doc, steps[phase as keyof typeof steps], () => advance({ step: phase as keyof typeof steps })));
      if (phase === 'inspect-takeover' && visit.access('switch') === 'available') {
        parts.push(hallButton(doc, 'Visit C03 to inspect the takeover', () => advance({ step: phase, route: 'visit' })));
      }
    }
    const records = doc.createElement('details');
    const heading = doc.createElement('summary');
    heading.textContent = 'Read command cards';
    records.append(heading, cards(doc, events));
    parts.push(records);
    const lines = history(events);
    if (lines.length) parts.push(replay(doc, lines, 'Read the full trace'));
  }
  for (const old of stale) {
    const record = doc.createElement('details'), summary = doc.createElement('summary');
    summary.textContent = 'Attempt ' + old.attempt + ' · stale';
    record.append(summary, paragraph(doc, rejection[String(old.events.at(-1)?.['reason'])]!), comparison(doc, old.events), cards(doc, old.events));
    parts.push(record);
  }
  let prompt: Prediction | undefined;
  if (!look && phase === 'silence-Henry') prompt = {
    prompt: 'What will the hosts see at hold expiry? Henry will fall silent without resigning.',
    fields: [question('takeover', 'Which hippo will be Active?', 'Henry', 'Harriet'),
      question('virtualMac', 'Gateway MAC at takeover', '0200.0000.3003', '0000.0c07.ac1e', '0000.5e00.011e')],
    sendLabel: 'Let Henry sleep',
    onSend: a => advance({ step: phase, takeover: a['takeover']!, virtualMac: a['virtualMac']! }),
  };
  if (!look && phase === 'explain') prompt = {
    prompt: 'The Seal sets the two books side by side. “What did the switch learn while Henry slept?”',
    fields: [
      question('hostMapping', 'The hosts’ gateway entry', ['changed', 'Changed to Harriet’s own MAC'], ['unchanged', 'Kept the virtual MAC']),
      question('hostArpRequired', 'Did each host need to request the MAC again?', ['yes', 'Yes'], ['no', 'No']),
      question('switch', 'Brass at takeover', ['p1-to-p2', 'Moved from p1 to p2'], ['unchanged', 'Stayed on p1']),
      question('cause', 'Which field taught Brass?', ['broadcast', 'Broadcast destination'], ['gratuitous-frame-source', 'Ethernet source of the gratuitous reply']),
      question('afterReturn', 'Active at 33,000 ms', 'Harriet', 'Henry'),
    ], sendLabel: 'Explain the change',
    onSend: a => advance({ step: phase, hostMapping: a['hostMapping']!, hostArpRequired: a['hostArpRequired'] === 'yes',
      switch: a['switch']!, cause: a['cause']!, afterReturn: a['afterReturn']! }),
  };
  if (prompt && !drafts.has(state)) drafts.set(state, new Map());
  const source = state.station?.route === 'visit' ? 'X2 visit' : 'X2 loan';
  desk(ctx, opener, 'The Seal and the Sleeping Hippo', 'W03 · ' + source + ' · base ' + visit.revision + ' · Attempt ' + attempt,
    parts, prompt, drafts.get(state));
}

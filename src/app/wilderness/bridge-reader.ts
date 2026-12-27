// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { QuestJournal } from '../../state/wilderness/quest-journal.ts';
import { questButton } from './quest.ts';
import { lostLease } from './bridge-quest.ts';
import { dhcpRelayProfile, type RelayEvent } from '../../domain/network/dhcp-relay.ts';
import { compareLeases, inspectStatic, type BridgeState, type BridgeVisit } from './bridge-visit.ts';
import type { GuestContext } from './guest-room.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { hoist } from './bridge-practice.ts';
import { practiceButton } from './practice.ts';

export type BridgeContext = Pick<GuestContext, 'doc' | 'stage' | 'target' | 'say' | 'open' | 'close' | 'error' | 'bindHints'>;
const repairs = { fiber: 'Restore the fiber', trunk: 'Allow VLAN 40', helper: 'Set the DHCP helper' };
const checks = ['Check power and carrier', 'Check trunk and MACs', 'Check routes and DHCP'];
const header = ['Fiber', 'Tagged frames', 'Routing and DHCP'];
const profile = dhcpRelayProfile();

function panel(ctx: BridgeContext, title: string, opener: HTMLElement) {
  const { doc } = ctx;
  const page = doc.createElement('div');
  page.className = 'nq-bridge-reader';
  const line = (text: string) => page.append(paragraph(doc, text));
  const actions = () => {
    const group = doc.createElement('div');
    group.className = 'nq-bridge-actions';
    page.append(group);
    return (name: string, action: () => void) => {
      group.append(hallButton(doc, name, () => { if (page.isConnected) action(); }));
    };
  };
  return { doc, line, actions, page, show() { ctx.open(title, page, opener); } };
}

/** `report` repeats the decision this page has just printed for the copy. */
export function deputy(ctx: BridgeContext, opener: HTMLElement, report: (decision: 'permit' | 'drop') => void,
  choice?: Parameters<typeof inspectStatic>[0]) {
  const { line, actions, show } = panel(ctx, 'Deputy DAI’s casebook', opener);
  line('“A dropped request!” The Bloodhound taps an inky paw on the page. “Did Barry break a fourth thing?”');
  const [ip, mac] = profile.topology.hosts.static;
  line('W · Layer 2 · 0 s · VLAN 40. Dynamic ARP Inspection dropped an ARP request from static host '
    + ip + ' (' + mac + ') on an untrusted port. No DHCP snooping binding matches. The ARP access list has no permit.');
  if (choice) {
    const check = inspectStatic(choice);
    if (check.outcome === 'authoring-error') { ctx.error(() => deputy(ctx, opener, report)); return; }
    const replay: RelayEvent | undefined = check.events.find(e => e.type === 'diagnostic.replay');
    const permitted = choice !== 'after' && check.outcome === 'accepted' && replay?.['decision'] === 'permit';
    const result = choice === 'after' && check.outcome === 'accepted'
      ? 'At 181 s both DHCP clients have leases. The switch still drops the static host’s ARP. The local exception is independent.'
      : permitted
      ? 'The same ARP is permitted on a test copy. The static host needs an exact ARP ACL permit or an approved binding. '
        + 'Its drop is unrelated to the outage. The server leases stay unchanged.'
      : 'The Seal shakes her head. “The static host trips a local check before the bridge. '
        + 'A switch can still drop this request after every repair. Try an exception for this sender alone.”';
    line(result);
    ctx.say(result);
    report(permitted ? 'permit' : 'drop');
  }
  const add = actions();
  add('Try an exact ARP ACL', () => deputy(ctx, opener, report, 'arp-acl'));
  add('Blame the bridge', () => deputy(ctx, opener, report, 'outage'));
  add('Try an approved binding', () => deputy(ctx, opener, report, 'binding'));
  add('Recheck after repairs', () => deputy(ctx, opener, report, 'after'));
  line('Optional investigation · Only the copied switch checks this packet. Ticket readings stay as they were.');
  show();
}

export function cabinet(ctx: BridgeContext, opener: HTMLElement, quests: QuestJournal, choice?: 'remaining' | 'minutes' | 'seconds') {
  const { line, page, actions, show, doc } = panel(ctx, 'The lease cabinet', opener);
  page.append(practiceButton(ctx, opener, 'W04', hoist), questButton(ctx, opener, quests, 'SQ01', lostLease));
  const { oldOptions, offerOptions } = profile.tables;
  line('The cabinet has a file marked “Time served” and a file marked “Time promised”. Which pair gives the full terms?');
  if (choice) {
    const check = compareLeases({ mask: oldOptions[0][1], router: oldOptions[1][1], dns: [oldOptions[2][1], offerOptions[2][1]],
      ...(choice === 'minutes' ? { durationMinutes: [120, 60] } : { durationS: [choice === 'remaining' ? 6420 : 7200, 3600] }) });
    if (check.outcome === 'authoring-error') { ctx.error(() => cabinet(ctx, opener, quests)); return; }
    const result = check.outcome === 'accepted'
      ? 'Same mask and gateway. DNS changes from .53 to .54. Option 51 gives the full duration in seconds, or 120 and 60 minutes.'
      : '6,420 seconds is the remaining time for the old lease. Compare the full durations in option 51.';
    line(result);
    ctx.say(result);
  }
  page.append(table(doc, 'Optional sample · Server S · IPv4 · VRF default · 180 s', ['DHCP option','Old .30','Fresh .31'],
    ['1 · Subnet mask','3 · Router','6 · DNS','51 · Seconds'].map((option, i) =>
      [option, String(oldOptions[i]![1]), String(offerOptions[i]![1])])));
  line('The old term began at −600 s. The fresh one began at 180 s. This example does not change your ticket.');
  const add = actions();
  add('6,420 s and 3,600 s', () => cabinet(ctx, opener, quests, 'remaining'));
  add('120 min and 60 min', () => cabinet(ctx, opener, quests, 'minutes'));
  add('7,200 s and 3,600 s', () => cabinet(ctx, opener, quests, 'seconds'));
  show();
}

function summary(state: BridgeState) {
  const { events, sample, revision } = state;
  const now = events.filter(e => e.revision === revision);
  const meter = now.find(e => e.type === 'meter.read')!;
  const carrier = now.find(e => e.type === 'carrier.read')!['up'];
  const service = sample.freshLease ? 'The new client bound ' + sample.freshLease + '.'
    : sample.oldReachable ? 'The old lease works. With no helper at G.Vlan40, DISCOVER stops there. The new client has no offer.'
    : carrier ? 'VLAN 10 works after STP settles. G drops tagged 40 before MAC learning. The old lease cannot reach its gateway.'
    : 'Neither VLAN can cross. The old lease is still valid, but its gateway is unreachable.';
  return meter['rxDbm'] + ' dBm · ' + (carrier ? 'carrier up' : 'no carrier') + '. ' + service;
}

function outcome(state: BridgeState) {
  if (state.phase === 'open' && state.revision > 0) {
    if (state.read === 0 && state.order.includes('fiber')) return 'Check the receive level and carrier on the repaired span.';
    if (state.read === 1) return 'Carrier is up. Compare the VLAN 10 control with VLAN 40 at the far end of the trunk.';
    if (state.read === 2) return 'Gateway ARP works for the old lease. Check the route and watch a fresh client ask for an address.';
  }
  if (state.phase === 'proven') return 'X1 and O04 verified. The bridge opens to W05. “A lease on life!” says Barry. “Two, in fact.”';
  const reason = state.events.at(-1)?.['reason'];
  if (reason === 'require-three-current-proofs') return 'Read the current optical, switch and routing records in order before filing.';
  if (reason === 'manual-address-cannot-prove-relay') return 'A manual address skips DHCP. Only a fresh exchange and binding prove the relay.';
  if (reason === 'receiving-svi-selects-client-pool') return 'Check giaddr. The relay identifies the receiving client interface, so the server selects its pool.';
  return summary(state);
}

function witness(doc: Document, state: BridgeState, layer: number) {
  const now = state.events.filter(e => e.revision === state.revision);
  const section = doc.createElement('section');
  const h = doc.createElement('h3');
  h.textContent = 'Layer ' + layer + ' · ' + header[layer - 1] + (state.read >= layer ? ' · Verified' : ' · Check again');
  section.append(h);
  const line = (words: string) => section.append(paragraph(doc, words));
  for (const station of state.stations.filter(s => s.layer === layer && s.route === 'visit')) {
    const place = { span: 'R11 · Backhoe Rift', meter: 'R06 · Prism Vault', trunk: 'C06 · Tagbridge' };
    const { instrument, reason, atMs } = station;
    if (instrument === 'span' || instrument === 'meter' || instrument === 'trunk') {
      line(place[instrument] + ' · X1 visit · ' + atMs + ' ms · ' + reason.replaceAll('-', ' ') + '.');
      if (instrument === 'trunk') {
        const settings = station.events.find(e => e.type === 'trunk.settings');
        line('X1 · show interfaces trunk · West.wt allows ' + settings?.['west'] + '. East.et allows '
          + settings?.['east'] + '. The W04 incident below uses a different trunk and clock.');
      }
    }
  }
  if (layer === 1) {
    const meter = now.find(e => e.type === 'meter.read')!;
    line('Prism receive meter · ' + meter['rxDbm'] + ' dBm. Margin above sensitivity · ' + meter['marginDb']
      + ' dB. Rift indicator · ' + (now.find(e => e.type === 'carrier.read')!['up'] ? 'carrier up.' : 'no carrier.'));
    line('The exercise receiver accepts −14 through −1 dBm and requires 2 dB reserve. Check the separate carrier indicator too.');
    return section;
  }
  if (layer === 2) {
    line(state.sample.oldReachable
      ? 'The ARP Seal gets a reply for 10.40.0.1 on VLAN 40. G learns the old host. W learns the gateway at '
        + state.sample.gatewayArp.old + '. The fresh client still needs its own lease.'
      : 'VLAN 10 works. G.t drops tagged 40 before learning the source. The Seal’s request for 10.40.0.1 goes unanswered.');
    line('After spanning tree (STP) settles, compare both ends. Only tagged 10 and 40 are tested. The MAC tables precede DISCOVER.');
  } else {
    line(state.sample.oldReachable
      ? 'Vlan40 is up. Its connected route and Full OSPF neighbour are back. Here G is the backup designated router (BDR).'
      : 'Vlan40 has no forwarding member at G. Check its interface and connected route.');
    if (!state.sample.freshLease) line(summary(state));
  }
  for (const e of now.filter(e => e.type === 'card' && e.layer === layer)) {
    const values = (e['rows'] as unknown[]).map(row => Array.isArray(row)
      ? row.map(value => Array.isArray(value) ? value.join(', ') || 'none' : value).join(' · ')
      : Object.entries(row as object).map(([key, value]) =>
        key === 'requestedAtS' ? 'began ' + value + ' s' : key === 'expiresAtS' ? 'expires ' + value + ' s'
          : key.toUpperCase() + ' ' + value).join(' · '));
    const label = [e.observer, e['command'], 'IPv4', 'VRF default', e.atS + ' s'].join(' · ');
    section.append(table(doc, label, ['W04 · selected rows', 'Reading'],
      [[String(e['filter']), values.join('\n') || 'No rows']]));
  }
  if (layer === 3) {
    const rows: string[][] = [];
    for (const e of now) {
      if (e.type.startsWith('dhcp.') && e['message']) {
        const path = e['src'] + ' → ' + e['dst'] + ' · giaddr ' + e['giaddr'];
        rows.push([String(e.observer), String(e['message']), path]);
      } else if (e.type === 'pool.selected') rows.push(['S', 'Pool selected', e['prefix'] + ' · offer ' + e['offer']]);
      else if (e.type === 'dhcp.stopped') rows.push([String(e.observer), 'Stopped', String(e['reason'])]);
      else if (e.type === 'binding.committed') rows.push(['S', 'Lease committed', String(state.sample.freshLease)]);
    }
    section.append(table(doc, 'Fresh client · DHCP transaction', ['Observer','Step','Path or result'], rows));
    if (state.sample.freshLease) line('The relay unicasts DISCOVER and REQUEST to the server. Its giaddr identifies the receiving '
      + 'interface on the client subnet. After ACK the switch also learns a separate snooping entry.');
  }
  return section;
}

function history(doc: Document, state: BridgeState) {
  const section = doc.createElement('details'), title = doc.createElement('summary');
  title.textContent = 'Review settings and stale readings';
  section.append(title);
  const rows: string[][] = [];
  for (const past of [...state.stale, state]) for (const e of past.events.filter(e => e.type === 'sample.closed')) {
    if (past === state && e.revision === state.revision && state.read < 3) continue;
    const stale = past !== state ? 'stale after retry' : e.revision !== state.revision ? 'stale after change' : 'current';
    rows.push(['Attempt ' + past.attempt + ' · ' + e.atS + ' s', 'Revision ' + e.revision + ' · ' + stale,
      'Layers passing · ' + ((e['proofLayers'] as number[]).join(', ') || 'none')
      + '\nOld gateway · ' + (e['oldReachable'] ? 'reachable' : 'unreachable') + '\nNew lease · ' + (e['freshLease'] ?? 'none')]);
  }
  if (rows.length) section.append(table(doc, 'Bridge probes · virtual time', ['Sample', 'Status', 'Observations'], rows));
  else section.append(paragraph(doc, 'No retired samples yet.'));
  return section;
}

function transfer(doc: Document, { loan, stations }: BridgeState) {
  const details = doc.createElement('details'), summary = doc.createElement('summary');
  summary.textContent = (stations.some(s => s.route === 'visit') ? 'X1 field instruments' : 'X1 loan instruments')
    + ' · separate test copy';
  const start = loan.events.findIndex(e => e.type === 'sample.begin' && e['revision'] === loan.revision);
  details.append(summary, paragraph(doc, 'W04 · IPv4 · VRF default. Milliseconds give event order on this copy. '
    + 'Both trunks allow native VLAN 99. East is the designated router at ' + loan.dr
    + ' when up. The old lease expires at ' + loan.oldExpiresMs + ' ms. This copy has its own transaction 31.'),
    table(doc, 'X1 · latest sample', ['Time','Observer','Observation'], loan.events.slice(start + 1).map(e =>
      [e.ms + ' ms', (stations.find(s => s.events.some(row => row.ms === e.ms))?.sourceRoomId.slice(-3) ?? 'W04')
        + ' · ' + e.observer, e.type.replaceAll('.', ' ') + '\n' + Object.entries(e)
        .filter(([key]) => !['type','observer','ms'].includes(key))
        .map(([k,v]) => k + ' ' + (v ?? 'none')).join(' · ')])));
  return details;
}

export function openBench(ctx: BridgeContext, opener: HTMLElement, visit: BridgeVisit, refresh: () => void,
  inspect = false, selected = 0) {
  const { state } = visit;
  const title = state.stations.some(s => s.route === 'visit') ? 'X1 field report' : 'X1 loan station';
  const { doc, page, line, actions, show } = panel(ctx, title, opener);
  function update(next: BridgeState | null, layer = 0) {
    if (!next) {
      ctx.close();
      ctx.say('No report was filed. Check your current room and access, then reopen the bridge.');
      return;
    }
    refresh();
    ctx.say(outcome(next));
    openBench(ctx, opener, visit, refresh, false, layer);
  }
  line('Attempt ' + state.attempt + ' · Revision ' + state.revision + ' · ' + state.read + ' of 3 layers verified · '
    + state.revision * 60 + ' s on the exercise clock');
  line(outcome(state));
  if (state.phase === 'failed') actions()('Try again', () => update(visit.retry(state)));
  if (state.phase === 'failed') line('Keep your repairs and take new readings. Previous readings become stale.');
  if (inspect && state.phase === 'open') line('Use the loan station to make repairs or check the probes.');
  const current = state.events.filter(e => e.revision === state.revision);
  const helper = current.find(e => e.type === 'helper.checked')!['target'];
  line('W · distribution switch → fiber trunk → G · gateway. G.t allows ' + (state.order.includes('trunk') ? '10 and 40' : '10 only')
    + '. Vlan40 relay · ' + (helper ? 'ip helper-address ' + helper : 'missing') + '. S · DHCP server 192.0.2.9.');
  if (state.phase === 'open' && !inspect) {
    if (state.revision < 3) {
      line('Repair in any order. Each change retires the old readings.');
      const add = actions();
      for (const key of Object.keys(repairs) as (keyof typeof repairs)[]) {
        if (!state.order.includes(key)) add(repairs[key], () => update(visit.repair(key, state)));
      }
    }
    if (state.read < 3) {
      const layer = state.read + 1 as 1 | 2 | 3;
      const add = actions();
      add(checks[state.read]!, () => update(visit.observe(layer, state), layer));
      if (layer === 1 && visit.access('span') === 'available' && visit.access('meter') === 'available') {
        add('Visit R11 and R06 for carrier and power', () => update(visit.observe(layer, state, 'visit'), layer));
      } else if (layer === 2 && visit.access('trunk') === 'available') {
        add('Visit C06 for the trunk and MAC tables', () => update(visit.observe(layer, state, 'visit'), layer));
      }
    }
  }
  for (let layer = Math.max(state.read, selected); layer > 0; layer--) page.append(witness(doc, state, layer));
  if (state.phase === 'open' && !inspect) {
    line('Which finding will you file?');
    const add = actions();
    add('Use a static address instead', () => update(visit.file('static', state)));
    add('Report restored service', () => update(visit.file('repaired', state)));
    add('Choose the server subnet as the pool', () => update(visit.file('pool', state)));
  }
  if (state.read === 3) page.append(transfer(doc, state));
  page.append(history(doc, state));
  show();
}

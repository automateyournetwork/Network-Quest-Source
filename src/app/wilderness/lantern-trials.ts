// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { lanternTeaching, type LanternAction, type LanternFrameId, type LanternInitial } from '../../domain/network/ndp.ts';
import { addressGroups, appendAddressText } from '../../ui/wilderness/address-groups.ts';
import type { LanternReader } from './lantern-reader.ts';

export type LanternExercise = 'teach' | 'guard' | 'membership' | 'cache' | 'flags' | 'dad';
export const trialNames = {
  teach: 'Teach the Seal', guard: 'Trusted jetty grille', membership: 'Jellyfish membership canopy',
  cache: 'Neighbour tide pendulum', flags: 'Lifetime water drop', dad: 'An unfinished sleeve',
};
export const pendulum = {
  host: 'cache', role: 'NUD', target: lanternTeaching('periodic').target,
  timers: { delayMs: 5000, retransMs: 1000, maxUnicast: 3, reachableMs: 30000 },
} as const;
export const flagSamples: LanternFrameId[] = [];
for (const m of [0, 1] as const) for (const o of [0, 1] as const) for (const a of [0, 1] as const) {
  for (const lifetime of [0, 1800] as const) flagSamples.push(`ra.${m}${o}${a}.${lifetime}`);
}
flagSamples.push('ra.noLink');

type Input = Extract<LanternInitial, { priorRouter: unknown }>;
type Pick = readonly [string, string];
const dhcp = [['managed', 'Managed addresses'], ['none', 'No indication'], ['other', 'Other information']] as const;
const defaults = [['DHCPv6', 'DHCPv6'], ['RA', 'Router Advertisement'], ['none', 'None']] as const;
const yesNo = [['yes', 'Yes'], ['no', 'No']] as const;
const reports = [['IGMPv3', 'IGMPv3'], ['MLDv2', 'MLDv2']] as const;
const paths = [['listeners', 'pH and pR'], ['flood', 'pH, pR and pD'], ['host', 'pH only']] as const;
const path = (answer: string) => answer === 'listeners' ? ['pH', 'pR'] as const
  : answer === 'host' ? ['pH'] as const : ['pH', 'pR', 'pD'] as const;
const trusted = { pR: true, pH: false, pN: false, pD: false };
const guardCases = [
  ['pR', 'ra.011.1800', 'pR · RA'], ['pD', 'ra.011.1800', 'pD · same RA'], ['pN', 'ra.011.1800', 'pN · same RA'],
  ['pD', 'ra.shortHop', 'pD · RA with hop limit 254'], ['pH', 'rs', 'pH · RS'],
] as const;

export function trialForm(reader: LanternReader, exercise: LanternExercise, attempt: number,
  done: (trial: [LanternInitial, LanternAction], choices: HTMLElement) => void) {
  const { tag, value, capture } = reader;
  const form = tag('form', '', 'w21-sheet');
  form.dataset['exercise'] = exercise;
  const questions = tag('div', '', 'w21-questions');
  const entries: [string, HTMLSelectElement][] = [];

  function pick<const T extends string>(name: string, label: string, items: readonly (readonly [T, string])[], setup = false) {
    const prompt = tag('label'), select = tag('select');
    const words = tag('span');
    const labelGroups = appendAddressText(words, label);
    prompt.append(words);
    select.name = name;
    select.required = true;
    function add(id: string, title: string) {
      const option = tag('option', title);
      option.value = id;
      const groups = addressGroups(title);
      if (groups) option.setAttribute('aria-label', groups.spoken);
      select.append(option);
    }
    if (!setup) add('', 'Choose…');
    for (const [id, title] of items) add(id, title);
    const chosen = tag('span', '', 'w21-choice');
    chosen.setAttribute('aria-hidden', 'true');
    const inspection = tag('div', '', 'w21-address');
    const show = () => {
      const text = select.value ? select.selectedOptions[0]!.text : '';
      chosen.textContent = text;
      const selected = addressGroups(text);
      const groups = [...labelGroups, ...(selected ? [selected] : [])];
      if (groups.length) select.setAttribute('aria-description', groups.map(group => group.spoken).join('. '));
      else select.removeAttribute('aria-description');
      const details = reader.expansion(labelGroups[0]?.literal ?? text, labelGroups.length ? 'this report' : label);
      inspection.replaceChildren(...(details ? [details] : []));
    };
    select.addEventListener('change', show);
    show();
    prompt.append(select);
    if (labelGroups.length || items.some(([, title]) => title.includes('::'))) {
      const unit = tag('div');
      unit.append(prompt, inspection);
      if (labelGroups.length) select.setAttribute('aria-label', label);
      questions.append(unit, chosen);
    } else questions.append(prompt, chosen);
    entries.push([label, select]);
    return () => select.value as T;
  }

  function submit(run: () => [LanternInitial, LanternAction]) {
    const launch = tag('button', 'Test prediction');
    launch.type = 'submit';
    form.append(questions, launch);
    form.onsubmit = event => {
      event.preventDefault();
      if (!form.isConnected || !form.reportValidity()) return;
      const record = tag('dl', '', 'w21-fields');
      for (const [label, select] of entries) {
        const answer = tag('dd');
        answer.append(value(select.selectedOptions[0]!.text, label));
        record.append(tag('dt', label), answer);
      }
      done(run(), record);
    };
  }

  function flags() {
    const dhcpv6 = pick('dhcpv6', 'What does the router signal for DHCPv6?', dhcp);
    const source = pick('defaultSource', 'Who supplies a default router here?', defaults);
    return () => ({ dhcpv6: dhcpv6(), defaultSource: source() });
  }

  if (exercise === 'teach') {
    const { target, ipv4Peer } = lanternTeaching('periodic');
    form.append(tag('p', 'H is our host. The Seal and Nadia need a link address for neighbour N. Choose a start, then predict the two calls, the answer and how H gets ready.'),
      reader.rows({ ipv4: ipv4Peer, ipv6: target }),
      reader.fold('Evidence from the buoy', tag('p', 'H has a link-local address. The router advertises at 100 ms. No other host owns H’s proposed address.'),
        capture('ra.011.1800'), capture('ra.reply')));
    const trial = pick('trial', 'How should H start?', [['periodic', 'Wait for an announcement'], ['solicited', 'Ask the router']], true);
    const extra = pick('other', 'Other listeners', [['none', 'N alone'], ['fan', 'D shares the last 24 bits']], true);
    const seal = pick('seal', 'How does the Seal ask?', [['IPv4-ARP-unicast', 'Unicast ARP'], ['IPv4-ARP-broadcast', 'Broadcast ARP'], ['IPv6-NS', 'Neighbor Solicitation']]);
    const nadia = pick('nadia', 'How does Nadia ask?', [['IPv6-NS', 'Neighbor Solicitation'], ['ARP-broadcast', 'Broadcast ARP'], ['IPv6-RA', 'Router Advertisement']]);
    const group = pick('group', 'IPv6 destination of the ordinary call', [
      ['ff02::1', 'ff02::1'], ['ff02::1:ff00:10', 'ff02::1:ff00:10'], ['ff02::1:ffcd:1234', 'ff02::1:ffcd:1234'],
    ]);
    const mac = pick('mac', 'Ethernet destination of that call', [
      ['33:33:ff:cd:12:34', '33:33:ff:cd:12:34'], ['33:33:ab:cd:12:34', '33:33:ab:cd:12:34'], ['33:33:00:00:00:01', '33:33:00:00:00:01'],
    ]);
    const reply = pick('reply', 'How does N answer Nadia?', [
      ['multicast-NA', 'All-nodes advertisement'], ['unicast-NA', 'Unicast Neighbor Advertisement'], ['RA', 'Router Advertisement'],
    ]);
    const address = pick('address', 'When may H use its global address?', [
      ['immediate', 'On seeing the prefix'], ['DHCPv6', 'On getting DHCPv6 information'], ['autonomous-prefix-after-DAD', 'After building it and passing DAD'],
    ]);
    const signals = flags();
    submit(() => [{ ...lanternTeaching(trial()), attempt, otherOwner: extra() === 'fan' ? '2001:db8:21::ffcd:1234' : null },
      { type: 'teach-seal', trial: trial(), prediction: { seal: seal(), nadia: nadia(), group: group(), mac: mac(),
        reply: reply(), address: address(), ...signals() } }]);
  } else if (exercise === 'dad') {
    form.append(tag('p', 'H tries 2001:db8:21::10. A single probe at 200 ms starts a 1,000 ms wait. If D owns that exact address it answers at 210 ms.'));
    const owner = pick('owner', 'D’s address', [['none', 'No claim'], ['2001:db8:21::10', '2001:db8:21::10'],
      ['2001:db8:21::100:10', '2001:db8:21::100:10']], true);
    const when = pick('when', 'Inspect at', ['1199', '1200', '200', '210'].map(t => [t, t + ' ms'] as const), true);
    const state = pick('state', 'State of H’s address', [['duplicate', 'Duplicate'], ['tentative', 'Tentative'], ['preferred', 'Preferred']]);
    submit(() => [{ host: 'boot', role: 'DAD', advertisement: 'ra.011.1800', dOwner: owner() === 'none' ? null : owner(),
      inspectAtMs: Number(when()) }, { type: 'predict-dad', state: state() }]);
  } else if (exercise === 'flags') {
    form.append(tag('p', 'Pick an advertisement. H starts fresh for L0. With L1, H already has a default via fe80::1 on lan21 expiring at 600,000 ms. M and O are in the header. A and L are prefix flags.'));
    const options = flagSamples.map(id => {
      const [, bits, duration] = id.split('.');
      return [id, id === 'ra.noLink' ? 'M0 O0 A1 L0 · 1800 s'
        : 'M' + bits![0] + ' O' + bits![1] + ' A' + bits![2] + ' L1 · ' + duration + ' s'] as Pick;
    });
    const ra = pick('advertisement', 'Incoming advertisement', options, true);
    const sample = tag('div');
    const refresh = () => sample.replaceChildren(capture(ra() as LanternFrameId));
    entries[0]![1].onchange = refresh;
    refresh();
    questions.append(sample);
    const slaac = pick('slaac', 'May H form a provisional address?', yesNo);
    const signals = flags();
    submit(() => [{ host: ra() === 'ra.noLink' ? 'boot' : 'priorDefault', priorRouter: ra() === 'ra.noLink' ? null : { via: 'fe80::1', interface: 'lan21', expiresAtMs: 600000 },
      advertisement: ra() as Input['advertisement'] },
    { type: 'read-flags', prediction: { slaac: slaac() === 'yes', ...signals() } }]);
  } else if (exercise === 'guard') {
    form.append(tag('p', 'At this jetty only pR is trusted to send valid router advertisements. The switch leaves the short hop check to H. Consider one whole frame.'));
    const ingress = pick('ingress', 'Incoming frame', guardCases.map(([, , label], i) => [String(i), label] as const), true);
    const decision = pick('decision', 'Switch decision', [['pass', 'Pass'], ['drop', 'Drop']]);
    const host = pick('host', 'What reaches H?', [['not-seen', 'Nothing passes'], ['apply', 'Valid RA to apply'],
      ['discard-hop-limit', 'Invalid hop limit to discard'], ['routers-only', 'RS for routers only']]);
    submit(() => {
      const [port, frame] = guardCases[Number(ingress())]!;
      return [{ host: 'boot', direction: 'ingress', port, frame, trust: trusted, policy: 'RFC 7113 · single frame, static port trust' },
        { type: 'predict-guard', decision: decision(), hostReception: host() }];
    });
  } else if (exercise === 'membership') {
    form.append(tag('p', 'On VLAN 21, H listens on pH. N sends data through pN after both reports. pR faces the router. D on pD has filed no report. A family with snooping off floods every other port.'));
    const mld = pick('mld', 'MLD snooping', yesNo, true);
    const igmp = pick('igmp', 'IGMP snooping', yesNo, true);
    const report6 = pick('report6', 'Report for ff15::2100', reports);
    const report4 = pick('report4', 'Report for 239.21.0.1', reports);
    const egress6 = pick('egress6', 'IPv6 data leaves on', paths);
    const egress4 = pick('egress4', 'IPv4 data leaves on', paths);
    submit(() => [{ vlan: 21, reporter: 'pH', routerPorts: ['pR'], source: 'pN', group6: 'ff15::2100', group4: '239.21.0.1',
      report: 'MODE_IS_EXCLUDE', exclude: [], listener: 'H', initialSnoopTables: [], mldSnooping: mld() === 'yes',
      igmpSnooping: igmp() === 'yes', policy: 'Known groups to listeners plus router ports per VLAN. With snooping off, flood except ingress.',
      scheduleMs: { report6: 0, report4: 1, data6: 2, data4: 3 }, expiresAfterTrial: true },
    { type: 'compare-membership', report6: report6(), report4: report4(), egress6: path(egress6()), egress4: path(egress4()) }]);
  } else {
    form.append(tag('p', 'H’s cache lists N as STALE. The delay is 5,000 ms, followed by up to three probes 1,000 ms apart. Confirmation at a timer boundary wins the tie in this exercise.'));
    const signal = pick('signal', 'Confirmation', [['none', 'None'], ['upper', 'Upper layer at 4,900 ms'],
      ['tie', 'Upper layer at 5,000 ms'], ['NA', 'Advertisement at 7,500 ms']], true);
    const end = pick('end', 'Stop at', [8000, 0, 4999, 5000, 6000, 7000, 7500, 7999].map(t => [String(t), t + ' ms'] as const), true);
    const send = pick('send', 'Will H send at 0 ms?', yesNo);
    const state = pick('state', 'Final cache state', ['STALE', 'DELAY', 'PROBE', 'REACHABLE', 'absent'].map(t => [t, t] as const));
    submit(() => [{ ...pendulum, stopAtMs: Number(end()), confirmation: signal() === 'none' ? null : signal() === 'NA' ? 'NA' : 'upper',
      confirmationAtMs: { none: null, upper: 4900, tie: 5000, NA: 7500 }[signal()] },
    { type: 'send-and-predict', nextHop: pendulum.target, willSend: send() === 'yes', state: state() }]);
  }
  return form;
}

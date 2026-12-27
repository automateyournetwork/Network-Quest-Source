// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { gateElection, gateStart, glbpStart, interfaceStart, runFhrpTrial, vrrpStart,
  type FhrpResult } from '../../domain/network/fhrp.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { hallButton, paragraph } from './hall-reader.ts';
import { cards, desk, question, type GateContext } from './gatehouse-reader.ts';
import { pennon } from './gatehouse-practice.ts';
import { practiceButton } from './practice.ts';

export const guides = {
  cart: 'X2 · Compare Brass and both hosts before, during and after the handover.',
  harriet: 'Optional · Elect an Active from two ready hippos.',
  henry: 'Optional · Use the preemption pennon to compare Henry’s return with preemption on and off.',
  seal: 'Optional · Open X3 at District Dyers or the W03 loan. Practise diagnosing a stale physical MAC.',
  victor: 'Optional · Identify the IPv4 VRRP group 30 MAC.',
  llamas: 'Optional · Predict two GLBP replies for one gateway IP.',
  vector: 'Optional · Test how forwarding membership affects the Vlan30 SVI.',
  dot: 'Optional · Match 802.1Q tags to router subinterfaces.',
  rudy: 'Optional · Identify a physical routed port without an access VLAN.',
};
export type Place = keyof typeof guides;
export const labels = { cart: 'X2 loan cart', harriet: 'Harriet', henry: 'Henry', seal: 'ARP Seal',
  victor: 'Victor', llamas: 'GLBP llamas', vector: 'Sir Vector', dot: 'Dot', rudy: 'Rudy' };

// All stations use independent, read-only NW03 recordings. Nothing in this
// module receives a campaign host or access to the core attempt. `report`
// repeats the verdict on the desk so the room can show it.
export function station(ctx: GateContext, opener: HTMLElement, at: Exclude<Place, 'cart'>, island?: () => void,
  report?: (confirmed: boolean) => void) {
  const again = () => station(ctx, opener, at, island, report);
  const { doc } = ctx, title = labels[at] + ' · optional';
  const offer = at === 'seal' && island;
  const ask = (prediction: Prediction) => desk(ctx, opener, title, offer ? 'W03 · X3 ticket or practice' : 'W03 · practice only',
    offer ? [hallButton(doc, 'Open X3 · The Village on the Wrong Island', offer), paragraph(doc, 'Separate practice · The pinned host')]
      : at === 'henry' ? [practiceButton(ctx, opener, 'W03', pennon)] : [], prediction);
  function show(result: FhrpResult, line: string) {
    if (result.outcome === 'authoring-error') { ctx.error(again); return; }
    const verdict = result.outcome === 'accepted' ? 'Prediction confirmed' : 'Check your prediction';
    const part: HTMLElement[] = [paragraph(doc, line)];
    if (result.events.some(e => e.type === 'card.read')) part.push(cards(doc, result.events));
    part.push(hallButton(doc, 'Try the station again', again));
    ctx.say(verdict + '. ' + line);
    desk(ctx, opener, title, verdict + ' · practice only', part);
    report?.(result.outcome === 'accepted');
  }
  switch (at) {
    case 'harriet': return ask({
      prompt: 'New HSRPv1 election. Henry at 10.30.0.2 has priority 110. Harriet at 10.30.0.3 has priority 100.',
      fields: [question('elect', 'Who becomes Active?', 'Henry', 'Harriet')], sendLabel: 'Elect the keeper',
      onSend(a) {
        const result = runFhrpTrial('gate', gateElection(), { type: 'predict-election', active: a['elect']! });
        const election = result.events.find(e => e.type === 'hsrp.selection');
        show(result, '0 ms · ' + election?.['active'] + ' wins on priority. The higher IP would break a tie.');
      },
    });
    case 'henry': return ask({
      prompt: 'Change only preemption. Henry still has priority 110. Harriet has already taken over at 100. Henry returns at 12,500 ms with preemption disabled.',
      fields: [question('without', 'Active at 33,000 ms', 'Henry', 'Harriet')], sendLabel: 'Return without preemption',
      onSend(a) {
        const result = runFhrpTrial('gate', gateStart({ henryPreempt: false }), { type: 'inspect', atMs: 33000 });
        const role = result.events.find(e => e.type === 'hsrp.standby');
        const line = role?.['router'] + ' becomes standby at 32,500 ms. Priority alone does not displace the healthy Active.';
        if (result.outcome !== 'observed') { ctx.error(again); return; }
        const verdict = a['without'] === (result.residual as { active: string }).active ? 'Prediction confirmed' : 'Check your prediction';
        ctx.say(verdict + '. ' + line);
        desk(ctx, opener, title, verdict + ' · preemption off', [paragraph(doc, line), cards(doc, result.events),
          hallButton(doc, 'Try the station again', again)]);
      },
    });
    case 'seal': return ask({
      prompt: 'Brass learned the virtual MAC on p2. The Seal caches 0000.0c07.ac1e. Lantern pins 10.30.0.1 to Henry’s physical 0200.0000.3002 and ignores updates.',
      fields: [question('host', 'Which host still uses the wrong destination?', 'Seal', 'Lantern'),
        question('fault', 'What happened?', ['stale-physical-pin', 'The shared gate worked. A fixed entry points to Henry.'],
          ['gate', 'The shared takeover failed.'])], sendLabel: 'Test the pinned host',
      onSend(a) {
        const result = runFhrpTrial('gate', gateStart({ pinLantern: true }), { type: 'diagnose-cache', host: a['host']!,
          finding: a['fault']!, sharedFailover: a['fault'] === 'gate' ? 'failed' : 'worked' });
        const bad = result.events.find(e => e.type === 'cache.mismatch');
        show(result, '10,000 ms · ' + bad?.['host'] + ' still sends to ' + bad?.['nextFrameDst'] + '. The gate moved correctly. Check the fixed ARP entry on this host.');
      },
    });
    case 'victor': return ask({
      prompt: 'IPv4 VRRPv3 uses 00 00 5e 00 01 followed by the group byte. Group 30 is 1e in hexadecimal. South takes over after North falls silent.',
      fields: [question('vrrp', 'Which MAC does South advertise?', '0000.0c07.ac1e', '0000.5e00.011e', '0000.5e00.021e')],
      sendLabel: 'Wait for VRRP',
      onSend(a) {
        const result = runFhrpTrial('vulture', vrrpStart(), { type: 'predict-vrrp', throughMs: 3500,
          shutdown: 'silence', mac: a['vrrp']!, active: 'South' });
        const advert = result.events.find(e => e.type === 'vrrp.advertise');
        show(result, '3,500 ms · South advertises ' + advert?.['src'] + '. Here the wait is three 1 s intervals plus 500 ms of skew. RFC 9568 · IPv4.');
      },
    });
    case 'llamas': {
      const initial = glbpStart('resolve'), { 1: first, 2: second } = initial.forwarderMacs;
      return ask({
        prompt: 'Cisco IOS XE 17.7.x · GLBP group 1. A has priority 150, B has 100. The Active Virtual Gateway (AVG) answers for 10.21.8.10. Round robin starts with forwarder 1 on A, then 2 on B.',
        fields: [question('avg', 'Which router answers both requests?', 'A', 'B'),
          question('first', 'Client One · first request', first, second), question('second', 'Client Two · second request', first, second)],
        sendLabel: 'Send both requests',
        onSend(a) {
          const result = runFhrpTrial('llamas', initial, { type: 'resolve', requests: [
            { atMs: 100, client: 'One' }, { atMs: 200, client: 'Two' }],
            avg: a['avg']!, clientRows: { One: a['first']!, Two: a['second']! } });
          const replies = result.events.filter(e => e.type === 'avg.reply').map(e =>
            e.atMs + ' ms · ' + e['sender'] + ' answers ' + e['client'] + ' with ' + e['arpSenderMac'] + ' via ' + e['via'] + '.');
          show(result, replies.join(' ') + ' One gateway IP can have several forwarder MACs.');
        },
      });
    }
    default: return ask({
      prompt: 'Choose the tag and VLAN membership, then test all three stations. Sir Vector runs interface Vlan30 with autostate. Dot uses dot1q 10 and 30 on matching numbered children. Rudy runs no switchport on Te1/0/1.',
      fields: [
        question('tag', 'Incoming 802.1Q tag on Dot’s router', '10', '30'),
        question('member', 'Does VLAN 30 have a forwarding member?', ['yes', 'Yes'], ['no', 'No']),
        question('vector', 'Sir Vector’s Vlan30', ['SVI', 'Switch virtual interface (SVI)'], ['routed-port', 'Physical routed port']),
        question('line', 'Vlan30 line protocol', ['up', 'Up'], ['down', 'Down']),
        question('dot', 'Subinterface receiving the tag', 'g0/0.10', 'g0/0.30'),
        question('rudy', 'Rudy’s Te1/0/1', ['access', 'Switchport on VLAN 30'], ['routed-port', 'Physical routed port · no access VLAN']),
      ], sendLabel: 'Test the three interfaces',
      onSend(a) {
        const source = interfaceStart(a['tag'] === '30' ? 30 : 10, a['member'] === 'yes');
        const result = runFhrpTrial('forms', source, { type: 'identify', answer: {
          vector: a['vector']!, line: a['line']!, dot: a['dot']!, rudy: a['rudy']!, accessVlan: a['rudy'] === 'access' ? 30 : null,
        } });
        const [svi, sub, port] = result.events;
        show(result, '0 ms · Sir Vector’s SVI ' + svi?.['interface'] + ' · ' + svi?.['line']
          + '. In this profile it needs a forwarding member. Dot sends tag ' + sub?.['tag'] + ' to ' + sub?.['interface']
          + '. Rudy routes on ' + port?.['interface'] + ' for ' + port?.['connected'] + ' with no access VLAN.');
      },
    });
  }
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// One reading from each optional engineering stop in the spoiler FAQ.
// Inputs follow the reviewed room cases. The checks cover reachable
// evidence and independent exits. The NW decks verify the model answers.
import type { Accord } from '../endings/fieldwork';

interface Sample {
  readonly reading: string;
  readonly actions: readonly string[];
  readonly prepare?: readonly string[];
  readonly fields?: Record<string, string>;
}

const observe = (reading: string, ...actions: string[]): Sample => ({ reading, actions });
const predict = (fields: Record<string, string>, submit: string, reading = 'Prediction confirmed'): Sample =>
  ({ fields, actions: [submit], reading });
const match = (fields: Record<string, string>, submit: string) => predict(fields, submit, 'Prediction matched');
const link = (tag: string, member: string) => predict({ tag, member, vector: 'SVI', line: member === 'yes' ? 'up' : 'down',
  dot: 'g0/0.' + tag, rudy: 'routed-port' }, 'Test the three interfaces');
const invitation = (prediction: string, reading: string) => predict({ prediction }, 'Check the invitation', reading);
const express = (fields: Record<string, string>, reading: string) => predict(fields, 'Test the prediction', reading);
const lantern = (fields: Record<string, string>): Sample =>
  ({ fields, actions: ['Test prediction', 'Skip to verdict'], reading: 'Prediction matched' });

export function samples(accord: Accord): Record<string, Sample> {
  const dual = accord === 'DUAL';
  return {
    LAB01A: observe('203.0.113.2'),
    LAB01B: predict({ arpFor: '10.20.1.7', replyMac: '02:00:00:00:20:01', reason: 'proxy-masks-wrong-prefix' }, 'Send the test request'),
    LAB02A: observe('126', 'Explore address exhibits', 'The census oven'),
    LAB02B: observe('10.20.0.127', 'Tell the whole farm'),
    LAB03A: predict({ elect: 'Henry' }, 'Elect the keeper'),
    LAB03B: predict({ without: 'Harriet' }, 'Return without preemption'),
    LAB03C: predict({ host: 'Lantern', fault: 'stale-physical-pin' }, 'Test the pinned host'),
    LAB03D: predict({ vrrp: '0000.5e00.011e' }, 'Wait for VRRP'),
    LAB03E: predict({ avg: 'A', first: '0007.b400.0101', second: '0007.b400.0102' }, 'Send both requests'),
    LAB03F: link('30', 'yes'),
    LAB03G: link('10', 'no'),
    LAB03H: link('30', 'no'),
    LAB04A: observe('permitted', 'Try an approved binding'),
    LAB04B: observe('Option 51 gives the full duration', '120 min and 60 min'),
    LAB05A: observe('EIGRP messenger', 'Ada’s balance', 'Go to proposed change'),
    LAB05B: observe('198.51.100.7', 'The Eels’ flume'),
    LAB05C: observe('inner route', 'The missing doll', 'Go to proposed change'),
    LAB05D: observe('distant', 'Read the hearing tables'),
    LAB05E: observe('The frame leaves Gi0/3 for 203.0.113.26. Receipt is unconfirmed.', 'Inspect sent packets'),
    LAB06A: predict({ backup: 'B1', standby: 'none' }, 'Try the distance'),
    LAB06B: predict({ deadline: '300' }, 'Compare the two breaks'),
    LAB06C: predict({ covered: 'C', hole: 'N' }, 'Send both samples'),
    LAB06D: predict({ fits: 'no' }, 'Test 1,493 bytes', 'exceeds it by one byte'),
    LAB07A: observe('16', 'Poison reverse', 'Skip to last round'),
    LAB07B: predict({ expire: '180', absent: '300' }, 'Let the clock run'),
    LAB07C: predict({ via: 'C', basis: 'hops' }, 'Release both boats'),
    LAB07D: observe('silent hop', 'Skip to last'),
    LAB08A: invitation('manual', '255.255.254.0'),
    LAB08B: invitation('right', 'Silent'),
    LAB08C: invitation('224.0.0.9', 'Multicast'),
    LAB08D: invitation('R', '10.0.0.1'),
    LAB09A: observe('D', 'Skip to last event'),
    LAB09B: observe('Hello · area mismatch', 'Different area'),
    LAB09C: predict({ rid: '10.9.0.15' }, 'Start the process'),
    LAB09D: predict({ before: '1,1', after: '100,10' }, 'Turn the prism'),
    LAB10A: { prepare: ['Admit Bruno', 'Restart all five'], ...predict({ dr42: 'Bruno', bdr42: 'R3' }, 'Test the restart') },
    LAB10B: observe('Dora'),
    LAB10C: observe(dual ? 'assignment is closed' : 'Null0'),
    LAB10D: observe('default', 'Totally stubby'),
    LAB10E: observe('E1', 'Try E1'),
    LAB11A: observe(dual ? 'O11 verified' : 'assignment is closed'),
    LAB11B: predict({ reply: 'soon', state: 'passive-after-reply' }, 'Send the query'),
    LAB11C: observe('180', 'Skip to last'),
    LAB11D: observe('backup'),
    LAB11E: predict({ metric: 'parts' }, 'Weigh the route', 'Classic metric confirmed'),
    LAB12A: observe('attached bit'),
    LAB12B: observe('No IPv4 EtherType'),
    LAB12C: predict({ area: 'area', protocol: 'ipv4', address: 'local' }, 'Lift the rubbing', 'Tablet complete'),
    LAB12D: observe('Cinder', 'Bring in Cinder'),
    LAB12E: observe('63'),
    LAB13A: match({ loss: 'OpenSent', after: 'Active' }, 'Test a lost connection'),
    LAB13B: observe('cannot promise an Established BGP session', 'Skip to last'),
    LAB13C: match({ route: 'multi', eligible: 'yes' }, 'Check the road'),
    LAB13D: predict({ timers: '30' }, 'Tip the sand bowls', 'Timers matched'),
    LAB14A: { prepare: ['14 · Rival customs arches'], ...match({ path: 'V', decisive: 'external' }, 'Check this vote') },
    LAB14B: observe('maxLength 24'),
    LAB14C: { prepare: ['20 · Three extra stamps'], ...match({ path: 'R', decisive: 'asLength' }, 'Check this vote') },
    LAB14D: observe('L and M', 'From non-client N'),
    LAB14E: match({ member: '64501', outside: '64503' }, 'Lift the parasol'),
    LAB15A: observe('10.1.1.0/24', 'Open RED'),
    LAB15B: observe('permit', 'Move a rule'),
    LAB15C: match({ same: 'both', asymmetric: 'loose', default: 'neither', absent: 'neither' }, 'Test four tables'),
    LAB15D: match({ chosen: '198.51.100.3', other: '198.51.100.2' }, 'Follow both packets'),
    LAB15E: match({ source: dual ? 'EIGRP' : 'OSPF', mark: 'yes', deny: dual ? '88' : '77', offer: 'no' }, 'Turn the pulley'),
    LAB16A: observe('pines', 'Add downstream interest'),
    LAB16B: observe('01:00:5e', 'Press the bottom pedal'),
    LAB16C: predict({ shared: 'west', source: 'north' }, 'Raise the baton', 'Both trees matched'),
    LAB16D: observe('Stage', 'Include Stage'),
    LAB17A: observe('6in4 protocol 41'),
    LAB17B: predict({ large: '1477', result: '3/4 mtu 1476' }, 'Lower the piston', '1501'),
    LAB17C: predict({ pair: '1427' }, 'Measure the padding', '1427'),
    LAB17D: predict({ first: 'B', mapping: '198.51.100.3', path: 'direct' }, 'Turn the wheel', '198.51.100.3'),
    LAB17E: predict({ locator: '203.0.113.2' }, 'Turn the sign', '203.0.113.2'),
    LAB18A: express({ stack: 'pop' }, '0019113d'),
    LAB18B: express({ roles: 'path', label: '16001' }, '16001'),
    LAB18C: express({ mtu: '1550', delivered: 'yes', port: '4789', bits: '24' }, '1564'),
    LAB18D: express({ route: 'mac', ip: 'none', vni: '10050' }, 'MAC only'),
    LAB18E: express({ wire: 'L2', local: 'bridge' }, 'BVI50'),
    LAB18F: express({ service: 'route', edit: 'vrf' }, '50050'),
    LAB19A: { prepare: ['Expand the tie'], ...predict({ sash: '2001:db8::1:0:0:1' }, 'Clip the sash', 'Exact canonical match') },
    LAB19B: predict({ literal: '2001:db8:19::200:5eff:fe00:530a' }, 'Read the stone', 'Valid. Canonical spelling'),
    LAB19C: observe('1111'),
    LAB19D: predict({ expanded: '2001:0DB8:0019:0000:0000:0000:0000:0000/64', ipv4: '2^32', iids: '2^64' }, 'Read the meridian'),
    LAB19E: predict({ ethernet: 'derive-from-mac', stable: 'opaque-per-network', temporary: 'rotate-with-lifetimes' }, 'Open the chrysalis'),
    LAB20A: observe('eth0', 'Find R.west'),
    LAB20B: predict({ set: 'all' }, 'Grow the coral'),
    LAB20C: predict({ nodes: 'nodes' }, 'Test the label'),
    LAB20D: predict({ pair: 'tower-b' }, 'Test the label'),
    LAB20E: predict({ empty: 'unspecified' }, 'Test the label'),
    LAB21A: lantern({ mld: 'yes', igmp: 'no', report6: 'MLDv2', report4: 'IGMPv3', egress6: 'listeners', egress4: 'flood' }),
    LAB21B: lantern({ signal: 'none', end: '8000', send: 'yes', state: 'absent' }),
    LAB21C: lantern({ ingress: '1', decision: 'drop', host: 'not-seen' }),
    LAB21D: lantern({ advertisement: 'ra.011.0', slaac: 'yes', dhcpv6: 'other', defaultSource: 'none' }),
    LAB21E: lantern({ advertisement: 'ra.noLink', slaac: 'yes', dhcpv6: 'none', defaultSource: 'RA' }),
    LAB21F: lantern({ owner: 'none', when: '1199', state: 'tentative' }),
    LAB22A: predict({ defaultPort: 'Gi0/1', specificPort: 'Gi0/2' }, 'Test both routes', 'Gi0/2'),
    LAB22B: observe('32'),
    LAB22C: observe(dual ? 'DUAL' : 'SPF', dual ? 'Compare DUAL' : 'Compare SPF'),
    LAB22D: observe('521', 'Skip to last'),
    LAB22E: observe('TLV 237'),
    LAB22F: observe('AFI 2'),
    LAB22G: observe('1,280', 'Exact fit'),
    LAB23A: observe('198.51.100.7', 'Skip to last'),
    LAB23B: observe('AAAA', 'Skip to last'),
    LAB23C: observe('port', 'Change the port'),
    LAB23D: observe('NPTv6', 'Skip to last'),
    LAB23E: observe('SID', 'Skip to last'),
    LAB23F: observe('IPv6', 'Skip to last'),
    LAB23G: observe('1,476', 'Clamp both offers'),
    LAB24A: observe('Count Downula · IPv6 candles'),
    LAB24B: observe('Nadia handles IPv6 with NDP.'),
    LAB24C: observe('Layer 4'),
  };
}

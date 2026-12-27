// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { bridgeRequest, bridgeStart, nativeStart, runNat64Trial, type Nat64Endpoint } from '../../domain/network/nat64.ts';
import type { PracticePage } from './practice.ts';

const answer = '2001:db8:23:64::c633:6407';
const socket = ([ip, port]: Nat64Endpoint) => ip + ' port ' + port;

// In the two-client trial, both sets of endpoints share the Press and
// translator addresses. Only the outside ports distinguish the bindings.
export function followBinding(initial: unknown = bridgeStart(answer, true)): PracticePage | null {
  const request = bridgeRequest(answer);
  const exchange = (expectBinding: 'b17' | 'b23') => runNat64Trial('bridge', initial, {
    type:'exchange', request, replyAtMs:1000, expectBinding, expectSession:'s23', expectClient:request.src,
  });
  const journey = exchange('b23'), wrong = exchange('b17').events.at(-1);
  if (journey.outcome !== 'accepted' || wrong?.type !== 'prediction.rejected' || wrong.reason !== 'wrong-external-port') return null;
  const reply = journey.events.find(e => e.type === 'reply.v4');
  const back = journey.events.find(e => e.type === 'reply.v6');
  const other = journey.residual.sessions.find(row => row.id === 's17');
  const current = journey.residual.sessions.find(row => row.id === 's23');
  if (!reply || !back || !other || !current || current.binding !== back.binding || current.id !== back.session) return null;

  const native = (path: string) => runNat64Trial('native', nativeStart(), { type:'select', path });
  const direct = native('native-ipv4'), via = native('nat64').events.at(-1), v6 = native('native-ipv6').events.at(-1);
  const [dns, sent, received] = direct.events;
  if (direct.outcome !== 'accepted' || dns?.type !== 'dns.answer' || !('a' in dns) ||
    sent?.type !== 'native.request' || received?.type !== 'native.reply' ||
    via?.type !== 'prediction.rejected' || via.reason !== 'native-ipv4-available' ||
    v6?.type !== 'prediction.rejected' || v6.reason !== 'no-native-ipv6-address') return null;
  const nativeTrip = ['Request · ' + sent.src + ' → ' + sent.dst, 'Reply · ' + received.src + ' → ' + received.dst];
  const pairs = [other,current].map(row => row.binding + ' · ' + socket(row.src4) + ' ↔ ' + socket(row.src6));
  const arrival = 'UDP reply · ' + socket(reply.packet.src) + ' → ' + socket(reply.packet.dst);
  const outside = 'The reply is addressed to port ' + reply.packet.dst[1] + '. Binding ' + current.binding +
    ' returns it to ' + socket(back.packet.dst) + '.';
  return {
    heading:'A shared outside address',
    strip:pairs,
    lines:['The IPv6 village called the IPv4 Press through NAT64. The wheel holds two live bindings. Both callers sent UDP to ' +
      socket(current.dst4) + '.', arrival, 'Match the outside address and port of this reply to a binding.'],
    actions:{
      'b17 · port 40017':{
        heading:'A different client',
        lines:['Port ' + other.src4[1] + ' belongs to ' + socket(other.src6) + '. ' + outside],
      },
      'b23 · port 40023':{
        heading:'The village gets its reply',
        lines:[outside, 'The server address and port also match session ' + back.session + '.',
          'Now the dual-stack Quay calls the same Press. It has a working IPv4 route both ways. DNS gives it an A record for ' +
            dns.a[0] + ' and no AAAA record. Which path does it take?'],
        actions:{
          'Require NAT64':{ heading:'A native road is open', strip:nativeTrip,
            lines:['The Quay already speaks IPv4 and can reach the Press directly. The translator helped the IPv6-only village.'] },
          'Take native IPv4':{ heading:'Two replies, one translator', strip:nativeTrip,
            lines:['The Quay used native IPv4 both ways. It needed no binding. The IPv6-only village used ' +
              back.binding + ' to recover the original caller.'] },
          'Try native IPv6':{ heading:'No native IPv6 address', strip:nativeTrip,
            lines:['Only an A record came back. The village’s synthesized address leads to the translator. The Quay can take IPv4 straight to the Press.'] },
        },
      },
    },
  };
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { parseMacAddress } from '../mac-address.ts';
import { buildArpFrame, type NetworkFrame } from './frame.ts';
import { ipv4Contains, parseIpv4Address, parseIpv4Prefix } from './ipv4.ts';

/** NW01 proxyLab v1. Two distinct Ethernet segments, zero reply delay,
 * one probe, fictional 60 s cache and 1 s observation window. */
export const proxyLab = Object.freeze({
  host: '10.20.0.31', hostMac: '02:00:00:00:20:31', gateway: '10.20.0.1',
  ingressMac: '02:00:00:00:20:01', egressMac: '02:00:00:00:21:01',
  remote: '10.20.1.7', remoteMac: '02:00:00:00:21:07', road: '10.20.1.0/24',
});
export type ProxyMode = 'proxy' | 'repair' | 'off';
interface Prediction { arpFor: string; replyMac: string; reason: string }

export function testProxyArp(mode: ProxyMode, prediction?: Prediction) {
  const { host, hostMac, gateway, ingressMac, remote, road } = proxyLab;
  const repair = mode === 'repair', enabled = mode !== 'off';
  const prefix = repair ? 24 : 16;
  const local = parseIpv4Prefix(host + '/' + prefix, 'interface', 'author');
  const destination = parseIpv4Address(remote, 'author');
  const route = parseIpv4Prefix(road, 'network', 'author');
  if (!['proxy','repair','off'].includes(mode) || enabled && !prediction || local.outcome !== 'accepted'
    || route.outcome !== 'accepted' || destination.outcome !== 'accepted' || !ipv4Contains(route, destination.value)) {
    return { outcome: 'authoring-error', reason: 'unsupported-proxy-exercise' } as const;
  }
  const onLink = ipv4Contains(local, destination.value);
  const nextHop = onLink ? remote : gateway;
  const proxy = nextHop !== gateway;
  const field = { observer: 'Field host', interface: 'eth0' };
  const frames: NetworkFrame[] = [];
  const binding = (ip: string, learnedMs: number) => ({ ip, mac: ingressMac, interface: field.interface,
    learnedMs, expiresMs: learnedMs + 60_000 });
  // Repair follows the proxy demonstration at 1 ms. Route selection comes
  // before cache lookup, so its retained remote entry cannot win the lookup.
  const atMs = repair ? 1 : 0;
  const hostArp = repair ? [binding(remote, 0)] : [];
  const events: Record<string, unknown>[] = [];
  if (repair) events.push({ type: 'mask.changed', observer: field.observer, before: 16, after: prefix });
  const request = { type: 'arp.request', ...field, senderIp: host, senderMac: hostMac, targetIp: nextHop,
    frameRef: proxy ? 'proxyRequest' : 'gatewayRequest' } as const;
  const wire = buildArpFrame(request);
  if (wire.outcome !== 'accepted') return wire;
  frames.push(wire);
  events.push({ type: 'host.selected', observer: field.observer, source: host, prefix, destination: remote, onLink, nextHop },
    { type: 'arp.miss', ...field, ip: nextHop }, request);
  const residual = { cityWrites: 0, slotWrites: 0, earned: [], learnerFailures: 0, atMs, hostPrefix: prefix,
    hostArp, forwarded: [], arpCrossedRouter: false, workaroundActive: proxy && enabled };
  const check = { observer: 'Gary', targetIp: nextHop, ingress: 'Gi0/0' };
  if (proxy && !enabled) {
    residual.atMs = 1000;
    events.push({ type: 'proxy.refused', ...check, reason: 'proxy-disabled' },
      { type: 'arp.window-closed', observer: field.observer, atMs: residual.atMs, replies: 0, reason: 'no-local-responder' });
    return { outcome: 'observed', events, residual, frames } as const;
  }
  if (proxy) events.push({ type: 'proxy.checked', ...check, enabled, prefix: route.network, egress: 'Gi0/1' });
  const reply = { type: 'arp.reply', ...field, senderIp: nextHop, senderMac: ingressMac, targetIp: host,
    targetMac: hostMac, frameRef: proxy ? 'proxyReply' : 'gatewayReply' } as const;
  const answer = buildArpFrame(reply);
  if (answer.outcome !== 'accepted') return answer;
  frames.push(answer);
  const learned = binding(nextHop, atMs);
  hostArp.push(learned);
  const reason = proxy ? 'proxy-masks-wrong-prefix' : 'gateway-resolved-directly';
  events.push(reply, { type: 'arp.learned', observer: field.observer, ...learned },
    { type: 'diagnosis.shown', reason, ...(proxy && { evidence: 'ingress-mac-for-off-subnet-host' }), correctPrefix: 24 });
  const miss = prediction?.arpFor !== nextHop ? 'route-choice-before-cache'
    : parseMacAddress(prediction.replyMac, 'source').canonical !== reply.senderMac ? 'reply-uses-ingress-mac'
    : prediction.reason !== reason ? 'proxy-hides-mask-error' : null;
  if (miss) {
    residual.learnerFailures++;
    events.push({ type: 'submission.rejected', reason: miss },
      { type: 'retry.offered', inspect: ['station-trace'], restore: 'same test setup' });
  } else events.push({ type: 'station.checked', result: 'accepted' });
  return { outcome: miss ? 'rejected' : 'accepted', events, residual, frames } as const;
}

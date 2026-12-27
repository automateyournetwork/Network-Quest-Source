// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { TranscriptStep } from '../../domain/network/transcript.ts';

const reasons: Readonly<Record<string, string>> = {
  'no-route': 'No installed route matches.',
  'ttl-expired': 'Time to live ran out. The packet goes no farther.',
  'hop-limit-exceeded': 'The Hop Limit ran out. The packet goes no farther.',
  'fragmentation-needed-df': 'The packet is too large and its flag forbids splitting it.',
  'packet-too-big': 'This link is too small. An IPv6 router cannot split the packet.',
  'invalid-ipv4-checksum': 'The IPv4 header checksum failed.',
  'no-arp-reply': 'No one answered the ARP request.',
  'ndp-required': 'The next hop still needs an IPv6 neighbor lookup.',
  'not-connected-peer': 'The chosen peer is outside this link.',
  'ingress-acl-denied': 'The incoming filter blocked the packet.',
  'egress-acl-denied': 'The outgoing filter blocked the packet.',
  'urpf-denied': 'The source failed the reverse path check.',
  'origin-exceeds-mtu': 'The outgoing packet is too large for this link.',
  'rate-limit': 'The router has reached its error message limit.',
  disabled: 'The router has error messages turned off.',
  'icmp-error': 'The original packet is itself an ICMP error.',
};

function explain(reason: string) {
  return reasons[reason] ?? reason.replaceAll('-', ' ') + '.';
}

/** Use only this observation. For example the TTL changes one step before the checksum. */
function caption({ observer, event, after, family, leg }: TranscriptStep): [string, string] {
  const subject = leg === 'reply' ? 'The reply' : 'The packet';
  switch (event.type) {
    case 'physical.received': return ['An envelope arrives', `${observer} receives ${event.octets} bytes on ${event.interface}. The seal still needs checking.`];
    case 'physical.discarded': return ['The line is down', `${event.interface} received nothing.`];
    case 'ethernet.verified': return ['The seal checks out', `The frame check sequence (FCS) matches. ${observer} can read the envelope.`];
    case 'ethernet.accepted':
      return ['The envelope belongs here', event.reason === 'own-unicast'
        ? 'The destination MAC matches this interface.' : event.reason === 'broadcast'
          ? 'The broadcast is for everyone on this link.' : 'This interface listens to the named group.'];
    case 'ethernet.discarded': return event.reason === 'bad-fcs'
      ? ['Broken seal', `The FCS reads ${event.supplied}. The check gives ${event.computed}. The frame stops here.`]
      : ['Wrong counter', `The destination MAC misses this interface (${event.interfaceMac}). The frame stops here.`];
    case 'ethernet.removed': return ['Off comes the old envelope', `${observer} strips the header${event.paddingBytes ? ', padding' : ''} and FCS. ${event.totalIpBytes} bytes remain to inspect.`];
    case 'ipv4.validated': return ['Inside the envelope', 'The IPv4 header passes its checks. Read the two IP addresses on the letter.'];
    case 'ipv6.validated': return ['Inside the envelope', 'The IPv6 header passes its checks. Read the endpoints and Hop Limit.'];
    case 'ipv4.discarded':
    case 'ipv6.discarded': return ['Packet discarded', explain(event.reason)];
    case 'vrf.selected': return ['Choose the map', `Packets arriving on ${event.interface} use the routing table for VRF ${event.vrf}.`];
    case 'ingress.checked': return ['At the entrance', event.acl === 'deny' || event.urpf === 'deny'
      ? 'The entrance check blocks this packet.' : event.destinationNat === 'off'
        ? 'The entrance is clear. The destination stays the same.' : `The destination changes to ${event.destinationNat} before lookup.`];
    case 'host.selected': return event.onLink
      ? ['A local errand', 'The destination is on this link. The sender can reach it directly.']
      : ['Beyond this link', `The sender needs a gateway at ${event.nextHop}.`];
    case 'fib.selected': return ['The map points the way', event.pbr !== 'off'
      ? `Policy directs the lookup to ${event.pbr}. The route is ${event.prefix}.`
      : `${event.prefix} is the longest installed match.${after.selection?.memberKey ? ' This example uses the address pair to choose a tied path.' : ''}`];
    case 'route.resolved': return ['Find the next counter', `${event.nextHop} is on ${event.connected} through ${event.interface}.`];
    case 'ttl.decremented': return ['One hop spent', `Time to live (TTL) falls from ${event.before} to ${event.after}. The header checksum still needs updating.`];
    case 'hop.decremented': return ['One hop spent', `Hop Limit falls from ${event.before} to ${event.after}. IPv6 has no header checksum.`];
    case 'checksum.updated': return ['A fresh header check', `The IPv4 checksum changes from ${event.before} to ${event.after} after the TTL change.`];
    case 'mtu.checked':
    case 'reply.mtu-checked': {
      const size = `${event.packetBytes} bytes against a link limit of ${event.mtuBytes}.`;
      if (event.result === 'fits') return ['Room to pass', `${size} ${subject} fits.`];
      if (event.result === 'fragmented') return ['Split for this link', `${size} Each IPv4 fragment needs its own envelope.`];
      return ['Too large for this link', size];
    }
    case 'egress.checked': return ['At the exit', event.acl === 'deny' ? 'The exit filter blocks the packet.'
      : event.sourceNat === 'off' ? `${observer} can now look for the next hop’s MAC on this link.`
        : `The source changes to ${event.sourceNat}. The exit check allows the packet.`];
    case 'arp.miss': return ['A blank address tag', `No MAC is on file for ${event.ip} on ${event.interface}. ${subject} waits.`];
    case 'arp.request': return ['ARP request', `“Who has ${event.targetIp}?” ${observer} broadcasts on ${event.interface}. ` +
      (after.status === 'drop' ? `No reply. ${subject} is dropped.` : `${subject} waits here.`)];
    case 'arp.reply': return ['ARP reply', `${event.senderIp} answers with its MAC. ${subject} still waits here.`];
    case 'arp.learned': return ['A new address tag', `${observer} records ${event.mac} for ${event.ip} on ${event.interface}.`];
    case 'arp.hit':
    case 'ndp.hit':
    case 'reply.adjacency-hit': return ['An address on file', `The ${family === 'ipv4' ? 'ARP' : 'IPv6 neighbor'} cache already has ${event.mac} for ${event.ip} on ${event.interface}.`];
    case 'ndp.miss': return ['Waiting for a neighbor', `No MAC for ${event.ip} on ${event.interface}. Neighbor Discovery is needed.`];
    case 'ethernet.built': return ['A new Ethernet envelope', `The frame has both MAC addresses and a fresh FCS for ${event.interface}. It is ready to send.`];
    case 'ethernet.sent': return ['Off to the next hop', `The frame leaves ${event.interface} for ${event.nextHop}. Receipt is unconfirmed.`];
    case 'error.suppressed': return ['No error reply', explain(event.reason)];
    case 'icmp.eligible': return ['A separate message', `${observer} may report the loss to the sender. The original packet stays discarded.`];
    case 'icmp.generated': {
      const { icmpType, code } = event;
      const name = icmpType === (family === 'ipv4' ? 11 : 3) ? 'Time Exceeded'
        : family === 'ipv6' && icmpType === 2 ? 'Packet Too Big'
          : family === 'ipv4' && icmpType === 3 && code === 4 ? 'Fragmentation Needed' : 'Destination Unreachable';
      return [name, `${observer} writes a separate ${family === 'ipv4' ? 'ICMP' : 'ICMPv6'} reply, type ${icmpType}, code ${code}.`];
    }
    case 'reply.routed': return ['A return route', `The reply takes ${event.prefix} through ${event.interface}.`];
    case 'reply.originated': return ['A new packet', `${observer} starts this ${event.packetBytes}-byte reply with its own ${family === 'ipv4' ? 'TTL' : 'Hop Limit'}.`];
    case 'reply.discarded': return ['Reply discarded', explain(event.reason)];
    case 'reply.pending': return ['Reply waiting', explain(event.reason)];
    case 'reply.sent': return ['The reply leaves', `${observer} sends the frame on ${event.interface}. Its arrival is unconfirmed.`];
  }
}

export function packetView(step: TranscriptStep) {
  const { after: { packet, frame, selection, status }, event, wire, leg } = step;
  const [title, description] = caption(step);
  // A reply can quote the original bytes. Never paint that quote as the original letter.
  const nq = packet?.family === 'ipv4' && packet.header.protocol === 17 && !packet.header.fragmentOffset
    && packet.payload.length === 10 && packet.payload[4] === 0 && packet.payload[5] === 10
    && packet.payload[8] === 0x4e && packet.payload[9] === 0x51;
  const arp = wire?.protocol === 'arp';
  const envelope = arp ? wire : frame;
  const pose = status === 'drop' || status === 'suppressed' ? 'stopped'
    : event.type === 'ethernet.removed' ? 'opening' : event.type === 'ethernet.sent' || event.type === 'reply.sent' ? 'sent'
      : frame ? 'sealed' : arp ? 'arp' : packet ? 'letter' : 'empty';
  const reply = step.family === 'ipv4' ? 'ICMP' : 'ICMPv6';
  const mark = !packet ? '' : leg === 'reply' ? reply : nq ? 'NQ' : packet.family === 'ipv4' ? 'IPv4' : 'IPv6';
  const labels: [string, string][] = [];
  if (packet) {
    labels.push(['Source IP', packet.header.source], ['Destination IP', packet.header.destination]);
    if (packet.family === 'ipv4') {
      labels.push(['TTL', String(packet.header.ttl)], ['IP checksum', packet.header.checksum]);
      if (packet.header.flags & 1 || packet.header.fragmentOffset) labels.push(['Fragment offset', String(packet.header.fragmentOffset)]);
    } else labels.push(['Hop Limit', String(packet.header.hopLimit)]);
  }
  if (selection) labels.push(['Next hop', selection.immediate], ['Exit', selection.entry.interface]);
  if (envelope?.protocol) {
    const prefix = arp ? 'ARP ' : '';
    labels.push([prefix + 'Source MAC', envelope.src], [prefix + 'Destination MAC', envelope.dst], [prefix + 'FCS', envelope.fcs]);
  }
  return { title, description, pose, mark, labels, arp, nq };
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { dhcpRelayProfile, evaluateDhcpRelay, relayRepairs, replayRelay, traceDhcp,
  type RelayEvent, type RelayStep } from '../../domain/network/dhcp-relay.ts';
import { agrees } from '../../state/city-outcomes.ts';

export type Repair = keyof typeof relayRepairs;
type Control = 'carrier' | 'reserve' | 'peer' | 'static' | 'ack' | null;
type Observer = 'span' | 'meter' | 'trunk' | 'arp' | 'fdb' | 'route' | 'relay' | 'lease';
interface Event {
  readonly type: string;
  readonly observer?: Observer;
  readonly ms: number;
  readonly [field: string]: unknown;
}
const room = 'spec007:W04';
const profile = dhcpRelayProfile();
const { G, hosts, gatewayMac } = profile.topology;
const gateway = G.svi40.split('/')[0]!, server = profile.packet.serverId;
const [old, oldMac] = hosts.old, client = hosts.fresh[1];
const west = Object.freeze([10, 40, 99]);
const changes = {
  fiber: { field: 'medium', value: 'intact-9dB' },
  trunk: { field: 'East.et.allowed', value: west },
  helper: { field: 'Vlan40.helper', value: server },
};

export function bridgeSteps(order: readonly Repair[]) {
  const steps: RelayStep[] = [{ atS: 0, probe: 'bottom-up', stopAfter: 'sample' }];
  for (const [index, name] of order.entries()) {
    steps.push({ atS: index * 60 + 1, repair: relayRepairs[name] },
      { atS: (index + 1) * 60, probe: 'bottom-up', stopAfter: 'sample' });
  }
  return steps;
}

export function cardRows(events: readonly RelayEvent[], observer: string, command: string): readonly unknown[] {
  const rows = events.find(e => e.type === 'card' && e.observer === observer && e['command'] === command)?.['rows'];
  return Array.isArray(rows) ? rows : [];
}

/** X1 v1 is a separate transfer exercise. Only tagged 10/40 packets traverse
 * the shared NW04 switching model. Native 99 is allowed at both ends here.
 * The clock counts events, East is DR, and the old lease expires at 3600000 ms.
 * Never import an adjacency role, transaction ID or time from the incident. */
export function bridgeLoan(order: readonly Repair[], control: Control = null) {
  if (control && !['carrier','reserve','peer','static','ack'].includes(control)) return null;
  if (order.some(name => !Object.hasOwn(changes, name)) || new Set(order).size !== order.length) return null;
  const packets = replayRelay(bridgeSteps(order));
  if (packets.outcome !== 'observed') return null;
  const events: Event[] = [];
  const emit = (observer: Observer, type: string, values: object) =>
    events.push({ observer, type, ...values, ms: events.length + 1 });
  const expiry = 3_600_000;
  for (let revision = 0; revision <= order.length; revision++) {
    const change = order[revision - 1];
    const edit = change === 'fiber' && control === 'reserve' ? { field: 'medium', value: 'intact-10dB' } : change && changes[change];
    if (edit) events.push({ type: 'configuration.changed', ...edit, revision,
      staleThrough: revision - 1, ms: events.length + 1 });
    events.push({ type: 'sample.begin', revision, source: 'supplied-settled-snapshot', protocolElapsedMs: null,
      ms: events.length + 1 });
    const edits = order.slice(0, revision);
    const cut = !edits.includes('fiber');
    const fault = revision === order.length ? control : null;
    const carrier = !cut && fault !== 'carrier';
    const dbm = cut ? -15 : -3 - (control === 'reserve' ? 10 : 9);
    const check = evaluateDhcpRelay({ type: 'classify-meter', finding: 'pass' },
      { atS: 0, profile: profile.meter.profile, rxDbm: dbm, carrier });
    if (check.outcome === 'authoring-error') return null;
    const meter: RelayEvent | undefined = check.events.find(e => e.type === 'meter.read');
    if (!meter) return null;
    emit('span', 'carrier.measured', { carrier, cut });
    emit('meter', 'power.measured', { dbm: meter['rxDbm'], marginDb: meter['marginDb'],
      verdict: meter['result'] === 'pass' ? 'pass' : meter['result'] === 'reserve-shortfall' ? 'reserve-short' : 'below-sensitivity' });

    const east: readonly number[] = edits.includes('trunk') ? west : [10, 99];
    emit('trunk', 'trunk.settings', { west, east });
    const frames = packets.events.filter(e => e.revision === revision);
    const arp = (type: string, vlan = 40) => frames.find(e => e.type === 'arp.' + type && e['vlan'] === vlan);
    const learned = (device: string, mac: string, port: string) =>
      cardRows(frames, device, 'show mac address-table').some(row => agrees(row, [40, mac, port]));
    let reply = false;
    const both = [10, 40].filter(vlan => carrier && east.includes(vlan));
    if (!carrier) emit('trunk', 'span.unavailable', { reason: 'no-carrier', sent: [] });
    else {
      const request = arp('request'), sent = arp('tagged'), controlReply = arp('delivered', 10);
      if (!request || !sent || !controlReply || !learned('W', oldMac, 'old')) return null;
      emit('trunk', 'stp.forwarding', { both, testedVlans: [10, 40] });
      emit('trunk', 'control.reply', { vlan: controlReply['vlan'], at: hosts.control[0] });
      emit('arp', 'arp.request', { sender: old, target: request['target'], port: request['ingress'], vlan: request['vlan'] });
      emit('fdb', 'source.learned', { switch: 'West', mac: request['sender'], port: 'old', vlan: request['vlan'] });
      emit('trunk', 'trunk.sent', { port: 'wt', tag: sent['vlan'] });
      if (!both.includes(40)) {
        if (!arp('blocked') || learned('G', oldMac, 't') || learned('W', gatewayMac[40], 't')) return null;
        emit('trunk', 'ingress.dropped', { port: 'et', reason: arp('blocked')!['reason'] });
        emit('fdb', 'gateway.unlearned', { eastSourceRows: [], westGateway: null });
        emit('arp', 'arp.unanswered', { target: request['target'] });
      } else {
        const received = arp('received'), answer = arp('reply'), delivered = arp('delivered');
        if (!received || !answer || !delivered || !learned('G', oldMac, 't') || !learned('W', gatewayMac[40], 't')
          || !agrees(delivered['cache'], [gateway, gatewayMac[40]])) return null;
        emit('fdb', 'source.learned', { switch: 'East', port: 'et', mac: received['learned'], vlan: received['vlan'] });
        emit('arp', 'svi.received', { vlan: received['vlan'], target: request['target'] });
        emit('arp', 'arp.reply', { sender: gateway, mac: answer['source'], to: old, tag: answer['vlan'] });
        emit('fdb', 'source.learned', { switch: 'West', port: 'wt', mac: delivered['learned'], vlan: delivered['vlan'] });
        emit('arp', 'arp.resolved', { observerHost: old, ip: gateway, mac: delivered['learned'] });
        reply = true;
      }
    }

    // Only et can hold this SVI up. Neighbor settlement is supplied separately.
    const lineUp = both.includes(40);
    const connected = lineUp ? cardRows(frames, 'G', 'show ip route')
      .find(row => Array.isArray(row) && row[1] === 'Vlan40') : null;
    if (lineUp && !Array.isArray(connected)) return null;
    emit('route', 'route.shown', { svi: 'Vlan40', lineUp, connected: Array.isArray(connected) ? connected[0] : null,
      peer: G.ospf.peerIP, ospf: lineUp && fault !== 'peer' ? 'Full' : 'Down', oldToGatewayReply: reply });
    const helper = edits.includes('helper') ? server : null;
    emit('relay', 'helper.shown', { server: helper });
    const xid = 31;
    let bound = false;
    if (!lineUp) emit('relay', 'discover.unseen', { reason: 'no-svi-path', relayed: [] });
    else if (fault === 'static') emit('relay', 'manual-address.used', { ip: '10.40.0.60', gatewayReply: reply, relayed: [] });
    else {
      // One new transaction per isolated sample. Adopt only its wire fields
      // and lease length. At the missing-commit boundary stop before the ACK.
      const tx = traceDhcp({ atS: 0, revision, carrier, vlan40: lineUp, helper, station: room });
      if (tx.outcome === 'authoring-error') return null;
      for (const e of tx.events) {
        const message = e['message'];
        if (e.type === 'binding.committed' && fault === 'ack') {
          emit('relay', 'ack.missing', { xid, reason: 'no-server-commit' });
          break;
        }
        if (e.type === 'dhcp.broadcast') {
          if (message === 'DISCOVER') emit('relay', 'client.discover', { xid, mac: e['chaddr'], giaddr: e['giaddr'],
            broadcast: e['dst'] === '255.255.255.255' });
          else emit('relay', 'client.request', { xid, requested: e['requestedIP'], server: e['serverId'], giaddr: e['giaddr'] });
        }
        if (e.type === 'dhcp.stopped') emit('relay', 'discover.unrelayed', { reason: e['reason'], offer: null });
        if (e.type === 'dhcp.relay') emit('relay', 'relay.unicast', { message, xid, giaddr: e['giaddr'], to: e['dst'] });
        if (e.type === 'pool.selected') emit('relay', 'pool.chosen', { giaddr: e['giaddr'], prefix: e['prefix'], free: [e['offer']] });
        if (e.type === 'dhcp.to-relay') emit('relay', message === 'OFFER' ? 'server.offer' : 'server.ack',
          { xid, yiaddr: e['yiaddr'], to: e['dst'] });
        if (e.type === 'dhcp.to-client') emit('relay', 'relay.broadcast', { message, xid, yiaddr: e['yiaddr'] });
        if (e.type === 'lease.bound' && tx.outcome === 'bound' && e['ip'] === tx.binding.ip) {
          const { ip, mac, expiresAtS, requestedAtS } = tx.binding;
          emit('lease', 'binding.shown', { xid, client: mac, ip, prefix: tx.pool, seconds: expiresAtS - requestedAtS, oldStill: old });
          bound = true;
        }
      }
    }
    if (!bound) emit('lease', 'binding.absent', { client, oldStill: old });
  }
  return { events, order: order.slice(), revision: order.length, oldExpiresMs: expiry, dr: gateway };
}

export type BridgeLoan = NonNullable<ReturnType<typeof bridgeLoan>>;

/** Extract only from the last settled copy. Replaying all witnesses also
 * rejects dropped, altered, mixed or reordered records before registration. */
export function loanReadings(loan: BridgeLoan) {
  if (loan.revision !== 3 || !Array.isArray(loan.order) || !agrees(loan, bridgeLoan(loan.order))) return null;
  const from = loan.events.findIndex(e => e.type === 'sample.begin' && e['revision'] === loan.revision);
  const sample = loan.events.slice(from);
  const find = (type: string) => sample.find(e => e.type === type);
  const span = find('carrier.measured'), meter = find('power.measured'), arp = find('arp.resolved');
  const route = find('route.shown'), relay = find('relay.unicast'), lease = find('binding.shown');
  const vlan = find('trunk.sent')?.['tag'], allowed = find('stp.forwarding')?.['both'];
  const macLearned = sample.some(e => e.type === 'source.learned' && e['switch'] === 'East' && e['mac'] === oldMac)
    && sample.some(e => e.type === 'source.learned' && e['port'] === 'wt' && e['mac'] === arp?.['mac']);
  const exchange = sample.filter(e => e.type === 'relay.unicast' || e.type === 'relay.broadcast')
    .map(e => String(e['message'])).map(s => s === 'ACK' ? s : s.slice(0, 1) + s.slice(1).toLowerCase());
  if (span?.['carrier'] !== true || meter?.['verdict'] !== 'pass' || typeof meter['dbm'] !== 'number'
    || typeof meter['marginDb'] !== 'number' || typeof vlan !== 'number' || !Array.isArray(allowed) || !allowed.includes(vlan)
    || !macLearned || !arp || !route || route['lineUp'] !== true || route['ospf'] !== 'Full'
    || typeof route['connected'] !== 'string' || typeof relay?.['giaddr'] !== 'string' || relay['giaddr'] !== arp['ip']
    || !lease || typeof lease['ip'] !== 'string' || lease['client'] !== client || lease['prefix'] !== route['connected']
    || lease.ms >= loan.oldExpiresMs || !agrees(exchange, ['Discover','Offer','Request','ACK'])) return null;
  const source = { sourceRoomId: room, route: 'loan', kind: 'observed' } as const;
  return [
    { ...source, stepId: 'span', fields: { carrier: span['carrier'] } },
    { ...source, stepId: 'meter', fields: { receiveDbm: meter['dbm'], reserveDb: meter['marginDb'] } },
    { ...source, stepId: 'trunk', fields: { vlan, allowed: allowed.includes(vlan), macLearned, gatewayARP: arp['ip'] === gateway } },
    { sourceRoomId: room, route: 'field', stepId: 'lease', kind: 'proof', basis: ['span','meter','trunk'],
      fields: { sviUp: route['lineUp'], connected: route['connected'], peer: route['ospf'],
        giaddr: relay['giaddr'], exchange, binding: lease['ip'] } },
  ] as const;
}

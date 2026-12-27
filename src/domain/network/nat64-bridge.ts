// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { formatIpv4Address } from './ipv4.ts';
import { accepted, check, ipv6, keys, list, observed, rejected, server, synthesis, valid,
  type Control, type Inspection, type Result } from './nat64-model.ts';
import { client, datagram, endpoint, pool, readPacket, remote, replyData, same, translatedLimit,
  type Nat64Endpoint, type Nat64Packet } from './nat64-packet.ts';

type BindingID = 'b23' | 'b17';
type SessionID = 's23' | 's17' | 's23alt' | 's17alt';
export type Nat64Binding = Readonly<{
  id: BindingID; protocol: 'UDP'; inside: Nat64Endpoint; outside: Nat64Endpoint;
}>;
export type Nat64Session = Readonly<{
  id: SessionID; binding: BindingID; protocol: 'UDP'; src6: Nat64Endpoint; dst6: Nat64Endpoint;
  src4: Nat64Endpoint; dst4: Nat64Endpoint; expiresMs: number;
}>;
type Tables = { bib: readonly Nat64Binding[]; sessions: readonly Nat64Session[] };
type State = Tables & { delivered: Nat64Packet | null; atMs: number };
type Exchange = Readonly<{
  type: 'exchange'; request: Nat64Packet; replyAtMs: number;
  expectBinding: BindingID | 'new'; expectSession: SessionID; expectClient: Nat64Endpoint;
}>;
type Receive = Readonly<{
  type: 'receive'; packet: Nat64Packet; atMs: number; expectClient: Nat64Endpoint; expectSession?: SessionID;
}>;
export type BridgeAction = Exchange | Receive | Inspection;
export type BridgeEvent = Readonly<{ atMs: number } & (
  | { type: 'request.v6'; packet: Nat64Packet }
  | { type: 'server.received'; packet: Nat64Packet }
  | { type: 'reply.v4'; packet: Nat64Packet }
  | { type: 'incoming.v4'; packet: Nat64Packet }
  | { type: 'client.received'; packet: Nat64Packet }
  | { type: 'bib.created'; row: Nat64Binding }
  | { type: 'bib.matched'; row: Nat64Binding }
  | { type: 'session.created'; row: Nat64Session }
  | { type: 'session.refreshed'; row: Nat64Session }
  | { type: 'request.v4'; packet: Nat64Packet; binding: BindingID; session: SessionID; df: false }
  | { type: 'reply.v6'; packet: Nat64Packet; binding: BindingID; session: SessionID }
  | { type: 'filter.allowed'; remote: string }
  | { type: 'session.expired'; id: SessionID }
  | { type: 'bib.removed'; id: BindingID }
  | { type: 'packet.dropped'; reason: 'missing-binding' | 'address-filter' }
  | { type: 'prediction.rejected'; reason: string }
  | ({ type: 'rows.display' } & Tables)
)>;
export type BridgeResult = Control
  | Result<BridgeEvent, Tables & { delivered: null; unchanged: true }, 'observed'>
  | Result<BridgeEvent, State, 'rejected'>
  | Result<BridgeEvent, State, 'observed'>
  | Result<BridgeEvent, State & { delivered: Nat64Packet }, 'accepted'>;

const lifetime = 300000;
function time(value: unknown, minimum: number, field: string): asserts value is number {
  check(typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum &&
    value <= Number.MAX_SAFE_INTEGER - lifetime, field, 'invalid-virtual-time');
}
function binding(id: BindingID): Nat64Binding {
  return { id, protocol: 'UDP', inside: id === 'b23' ? client() : ['2001:db8:23:1::11', 50023],
    outside: pool()[id === 'b23' ? 0 : 1]! };
}
function session(row: Nat64Binding, expiresMs: number, port = remote()[1]): Nat64Session {
  const alternate = port === 50231;
  check(alternate || port === remote()[1], 'session.dst4');
  const id = row.id === 'b23' ? (alternate ? 's23alt' : 's23') : (alternate ? 's17alt' : 's17');
  return { id, binding: row.id, protocol: row.protocol, src6: row.inside, dst6: [synthesis().address, port],
    src4: row.outside, dst4: [server, port], expiresMs };
}
function rows(bib: Nat64Binding[]) {
  const sessions = bib.map(b => session(b, b.id === 'b23' ? lifetime : lifetime - 1000));
  return { bib, sessions };
}

export function bridgeStart(dnsAnswer: string, withDecoy = false) {
  return { ...rows(withDecoy ? [binding('b17')] : []), dnsAnswer };
}
export function bridgeRows(selection: 'empty' | 'live' | 'both' = 'live') {
  const bib = selection === 'empty' ? [] : selection === 'both' ? [binding('b17'), binding('b23')] : [binding('b23')];
  return { ...rows(bib), atMs: 0 };
}

// Rebuild the BIB and session table from independently validated tuples.
// Replacement controls are confined to the two authored validation paths.
function snapshot(initial: unknown, action: BridgeAction) {
  const validate = action.type === 'validate';
  const patch = validate && keys(initial, 'bib', 'sessions', 'replacePath', 'withValue') ? initial : null;
  const start = keys(initial, 'bib', 'sessions', 'dnsAnswer') ? initial : null;
  const saved = keys(initial, 'bib', 'sessions', 'atMs') ? initial : null;
  const input = start ?? saved ?? patch;
  check(input && list(input.bib, 2) && list(input.sessions, 4), 'initial');
  check(validate || (action.type === 'exchange' ? start : saved), 'initial');
  const now = saved ? saved.atMs : 0;
  time(now, 0, 'initial.atMs');
  if (patch) check((patch.replacePath === 'initial.bib[1].outside' && input.bib.length === 2) ||
    (patch.replacePath === 'initial.sessions[1]' && input.sessions.length >= 2), 'replacePath');
  if (start) check(ipv6(start.dnsAnswer, 'dnsAnswer').value === synthesis().value, 'dnsAnswer', 'unexpected-dns-answer');
  const bib: Nat64Binding[] = [];
  const sessions: Nat64Session[] = [];
  for (const [i, item] of input.bib.entries()) {
    const field = 'initial.bib[' + i + ']';
    check(keys(item, 'id', 'protocol', 'inside', 'outside') && item.protocol === 'UDP' &&
      (item.id === 'b23' || item.id === 'b17'), field);
    const inside = endpoint(item.inside, 'ipv6', field + '.inside');
    const out = patch?.replacePath === field + '.outside' ? patch.withValue : item.outside;
    const outside = endpoint(out, 'ipv4', field + '.outside');
    check(!bib.some(b => same(b.outside, outside)), field + '.outside', 'ambiguous-return-tuple');
    check(!bib.some(b => same(b.inside, inside)), field + '.inside', 'ambiguous-inside-tuple');
    const expected = binding(item.id);
    check(same(inside, expected.inside) && same(outside, expected.outside) && (!start || item.id !== 'b23'), field);
    bib.push(expected);
  }
  for (const [i, raw] of input.sessions.entries()) {
    const field = 'initial.sessions[' + i + ']';
    const row = patch?.replacePath === field ? patch.withValue : raw;
    check(keys(row, 'id', 'binding', 'protocol', 'src6', 'dst6', 'src4', 'dst4', 'expiresMs') && row.protocol === 'UDP', field);
    const owner = bib.find(b => b.id === row.binding);
    check(owner, field, 'missing-session-binding');
    const dst = endpoint(row.dst4, 'ipv4', field + '.dst4');
    check(!sessions.some(s => s.binding === owner.id && same(s.dst4, dst)), field, 'duplicate-session-tuple');
    check(typeof row.expiresMs === 'number' && Number.isSafeInteger(row.expiresMs) &&
      row.expiresMs > now && row.expiresMs <= now + lifetime, field + '.expiresMs');
    const expected = session(owner, row.expiresMs, dst[1]);
    check(row.id === expected.id && same(dst, expected.dst4) && same(endpoint(row.src4, 'ipv4', field), expected.src4) &&
      same(endpoint(row.src6, 'ipv6', field), expected.src6) && same(endpoint(row.dst6, 'ipv6', field), expected.dst6), field);
    sessions.push(expected);
  }
  check(bib.every(b => sessions.some(s => s.binding === b.id)), 'initial.bib', 'orphan-dynamic-binding');
  return { bib, sessions, now };
}

function outbound(action: Exchange, bib: Nat64Binding[], sessions: Nat64Session[], events: BridgeEvent[]) {
  const request = readPacket(action.request, 'ipv6');
  const q6 = request.packet;
  const address = ipv6(q6.dst[0], 'request.dst');
  check(same(q6.src, client()) && address.value === synthesis().value, 'action.request', 'wrong-dns-destination');
  const dest: Nat64Endpoint = [formatIpv4Address(Number(address.value & 0xffff_ffffn))!, q6.dst[1]];
  check(same(dest, remote()), 'action.request.dst');
  const outside = pool().find(p => !bib.some(b => same(b.outside, p)));
  check(outside, 'pool', 'no-available-binding');
  const b: Nat64Binding = { id: 'b23', protocol: 'UDP', inside: q6.src, outside };
  const s = session(b, lifetime, dest[1]);
  bib.push(b);
  sessions.push(s);
  const q4 = datagram('ipv4', b.outside, dest, q6.payloadHex, translatedLimit(request)).packet;
  events.push({ type: 'request.v6', atMs: 0, packet: q6 }, { type: 'bib.created', atMs: 0, row: b },
    { type: 'session.created', atMs: 0, row: s },
    { type: 'request.v4', atMs: 0, packet: q4, binding: b.id, session: s.id, df: false },
    { type: 'server.received', atMs: 0, packet: q4 });
  return { session: s, incoming: datagram('ipv4', q4.dst, q4.src, replyData, 64) };
}

function expire(bib: Nat64Binding[], sessions: Nat64Session[], events: BridgeEvent[], atMs: number) {
  const stale = sessions.filter(s => s.expiresMs <= atMs).sort((a, b) => a.expiresMs - b.expiresMs);
  for (const s of stale) {
    sessions.splice(sessions.indexOf(s), 1);
    events.push({ type: 'session.expired', atMs: s.expiresMs, id: s.id });
    if (!sessions.some(other => other.binding === s.binding)) {
      bib.splice(bib.findIndex(b => b.id === s.binding), 1);
      events.push({ type: 'bib.removed', atMs: s.expiresMs, id: s.binding });
    }
  }
}

function prediction(action: Exchange | Receive) {
  if (action.type === 'exchange') {
    check(keys(action, 'type', 'request', 'replyAtMs', 'expectBinding', 'expectSession', 'expectClient') &&
      ['b23', 'b17', 'new'].includes(action.expectBinding), 'action');
  } else {
    check(action.type === 'receive' && (keys(action, 'type', 'packet', 'atMs', 'expectClient') ||
      keys(action, 'type', 'packet', 'atMs', 'expectClient', 'expectSession')), 'action');
  }
  if ('expectSession' in action) check(['s23', 's17', 's23alt', 's17alt'].includes(action.expectSession), 'expectSession');
  return endpoint(action.expectClient, 'ipv6', 'expectClient');
}

// RFC 6146 §§3.5.1, 3.6–7. The address-dependent filter can admit
// another source port even though it cannot match the original session.
export function bridge(initial: unknown, action: BridgeAction): BridgeResult {
  const { bib, sessions, now } = snapshot(initial, action);
  if (action.type === 'validate') return valid();
  if (action.type === 'inspect') return observed<BridgeEvent, Tables & { delivered: null; unchanged: true }>(
    [{ type: 'rows.display', atMs: now, bib, sessions }], { bib, sessions, delivered: null, unchanged: true });
  check(action.type === 'exchange' || action.type === 'receive', 'action');
  const expected = prediction(action);
  const atMs = action.type === 'exchange' ? action.replyAtMs : action.atMs;
  time(atMs, now, 'action.atMs');
  const events: BridgeEvent[] = [];
  const issued = action.type === 'exchange' ? outbound(action, bib, sessions, events) : null;
  const incoming = action.type === 'receive' ? readPacket(action.packet, 'ipv4') : issued!.incoming;
  const packet = incoming.packet;
  check((packet.src[0] === server || packet.src[0] === '198.51.100.8') &&
    (packet.src[1] === remote()[1] || packet.src[1] === 50231) &&
    pool().some(p => same(p, packet.dst)), 'packet', 'unsupported-return-tuple');

  function miss(reason: string, delivered: Nat64Packet | null): BridgeResult {
    events.push({ type: 'prediction.rejected', reason, atMs });
    return rejected(events, { bib, sessions, delivered, atMs });
  }
  function drop(reason: 'missing-binding' | 'address-filter'): BridgeResult {
    events.push({ type: 'packet.dropped', atMs, reason });
    return miss('no-return', null);
  }
  expire(bib, sessions, events, atMs);
  events.push({ type: issued ? 'reply.v4' : 'incoming.v4', atMs, packet });
  const b = bib.find(row => row.protocol === packet.transport && same(row.outside, packet.dst));
  if (!b) return drop('missing-binding');
  events.push({ type: 'bib.matched', atMs, row: b });
  if (!sessions.some(s => s.binding === b.id && s.dst4[0] === packet.src[0])) return drop('address-filter');
  events.push({ type: 'filter.allowed', atMs, remote: packet.src[0] });

  const match = sessions.find(s => s.binding === b.id && same(s.src4, packet.dst) && same(s.dst4, packet.src));
  const updated = session(b, atMs + lifetime, packet.src[1]);
  if (match) sessions[sessions.indexOf(match)] = updated;
  else sessions.push(updated);
  events.push({ type: match ? 'session.refreshed' : 'session.created', atMs, row: updated });
  const delivered = datagram('ipv6', updated.dst6, updated.src6, packet.payloadHex, translatedLimit(incoming)).packet;
  events.push({ type: 'reply.v6', atMs, binding: b.id, session: updated.id, packet: delivered },
    { type: 'client.received', atMs, packet: delivered });

  if (action.type === 'exchange' && action.expectBinding !== b.id) {
    return miss(action.expectBinding === 'new' ? 'reply-reuses-original-binding' : 'wrong-external-port', delivered);
  }
  if (action.expectSession && action.expectSession !== updated.id) return miss('different-session', delivered);
  if (!same(expected, delivered.dst)) return miss('wrong-client', delivered);
  const state = { bib, sessions, delivered, atMs };
  // Only the reviewed timed exchange supplies the field-23 component.
  // A free-standing receive cannot establish the initiator.
  if (!issued || atMs !== 1000) return observed(events, state);
  const original = issued.session;
  if (match !== original || b.id !== original.binding || updated.id !== original.id ||
    !same(delivered.dst, original.src6) || !same(delivered.src, original.dst6) || delivered.payloadHex !== replyData) {
    return miss('different-session', delivered);
  }
  return accepted(events, state);
}

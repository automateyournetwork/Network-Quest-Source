// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { preparePostern } from '../src/app/wilderness/postern-trial.ts';
import { posternScene } from '../src/app/wilderness/postern-scene.ts';
import { prepareValley } from '../src/app/wilderness/valley-scene.ts';
import { prepareHall } from '../src/app/wilderness/hall-trial.ts';
import { parseIpv4Prefix } from '../src/domain/network/ipv4.ts';
import { parseIpv6Address } from '../src/domain/network/ipv6.ts';
import type { WildernessFields, WildernessStep, WildernessStepRef, WildernessSteps } from '../src/services/wilderness-policy.ts';
import { model, objective, room, ticket, type wildernessProfiles } from './wilderness-profiles.ts';

type Sources = Awaited<ReturnType<typeof wildernessProfiles>>;
type Conditions = Partial<Omit<WildernessStep, 'roomId' | 'modelId' | 'modelVersion' | 'profileId' | 'profileVersion' | 'fields'>>;
const observed = 'observed', proof = 'proof';
const accords = ['Link-State', 'DUAL'] as const;
const lead = 'spec007:lead-great-crossing';
const step = (n: number) => 'field-' + String(n).padStart(2, '0');
const ref = (subjectId: string, stepId: string): WildernessStepRef => ({ subjectId, stepId });
const field = (n: number, stepId = step(n)) => ref(objective(n), stepId);
const cross = (n: number, stepId: string) => ref(ticket(n), stepId);
const verdict = (n: number) => 'spec007:EW-E' + n;

function recorder({ bySubject, profiles }: Sources) {
  const steps: WildernessSteps = {};
  function add(n: number, id: WildernessStepRef, fields: WildernessFields, conditions: Conditions = {}) {
    const { subjectId, stepId } = id;
    const profileId = bySubject.get(subjectId);
    assert(profileId && profiles[profileId]?.modelIds.includes(model(n)), 'Unregistered model on ' + stepId);
    const site: WildernessStep = {
      roomId: room(n), sourceRoomId: room(n), route: 'field', modelId: model(n), modelVersion: 1,
      profileId, profileVersion: profiles[profileId]!.profileVersion, configuration: 'base',
      scope: 'core', observer: step(n), layer: 3, family: n >= 19 && n <= 23 ? 'ipv6' : 'ipv4',
      vrf: n === 24 ? 'Atlas' : 'default', atMs: 0, kind: observed, basis: [], fields, ...conditions,
    };
    const rules = (steps[subjectId] ??= {});
    (rules[stepId] ??= []).push(site);
    return id;
  }
  function core(n: number, fields: WildernessFields, conditions: Conditions = {}) {
    return add(n, field(n), fields, { kind: proof, ...conditions });
  }
  return { steps, add, core };
}
type Recorder = ReturnType<typeof recorder>;

// Spell the variable component once. Readers substitute only the row's positive
// decimal attempt, retaining the exact event index and the send ordinal.
function trialKey(id: string, attempt: number) {
  const token = '-' + attempt;
  assert(id.includes(token));
  return id.replace(token, '-{attempt}');
}

function playedScenes({ add, core }: Recorder) {
  const counter = preparePostern(1);
  assert.equal(counter.outcome, 'prepared');
  const { letter, near, learned, sent, record, forwarded, binding, firstFrame, lastFrame } = counter;
  const post = { configuration: posternScene.id, observer: record.steps[sent]!.observer };
  const end = field(1, trialKey(record.steps[sent]!.id, counter.attempt));
  const neighbor = field(1, trialKey(record.steps[learned]!.id, counter.attempt));
  const register = field(1, 'register'), refusal = field(1, 'seal.refused');
  for (const [origin, label] of [['direct', 'supplied'], ['IC-E1', 'original'], ['IC-E2', 'original'],
    ['dead-letter', 'copy'], ['dead-letter', 'example']] as const) {
    add(1, register, { sender: letter.header.source, gateway: near.address, letter: label },
      { ...post, observer: 'Messenger', origins: [origin] });
  }
  add(1, refusal, { remote: letter.header.destination }, { ...post, observer: 'Seal' });
  add(1, neighbor, { nextHop: binding.ip, mac: binding.mac }, { ...post, macs: ['mac'] });
  add(1, end, { ttlPredicted: letter.header.ttl, ttlMeasured: forwarded.header.ttl }, { ...post, kind: 'failed' });
  add(1, field(1, 'retest'), { previousAttempt: '{previousAttempt}' }, { ...post, kind: 'retry', fieldRule: 'retry' });
  add(1, end, {
    arrivingDestinationMac: firstFrame.dst, departingSourceMac: lastFrame.src, departingDestinationMac: lastFrame.dst,
    source: forwarded.header.source, destination: forwarded.header.destination, ttl: forwarded.header.ttl,
  }, { ...post, kind: proof, basis: [register, refusal, neighbor],
    macs: ['arrivingDestinationMac', 'departingSourceMac', 'departingDestinationMac'] });

  const valley = prepareValley();
  assert.equal(valley.outcome, 'prepared');
  const { links, parents } = valley.allocation;
  core(2, {}, { configuration: valley.scenario.id, observer: valley.observer, vrf: valley.scenario.snapshots[0]!.vrf,
    fieldRule: 'valley' });

  const hall = prepareHall();
  assert.equal(hall.outcome, 'prepared');
  const first = hall.runs[0]!, wide = hall.runs[1]!;
  const site = { observer: first.record.steps.at(-1)!.observer, vrf: first.selection.vrf };
  const held = add(5, field(5, 'courier.prepared'), {
    destination: first.selection.destination, prefix: first.selection.prefix, nextHop: first.selection.immediate,
    src: first.envelope.src, dst: first.envelope.dst,
  }, { ...site, origins: ['IC-E2'], prefixes: ['prefix'], macs: ['src', 'dst'] });
  const sends = hall.runs.map(({ record, selection, envelope }) => {
    const last = record.steps.at(-1)!;
    assert.equal(last.after.packet?.family, 'ipv4');
    return add(5, field(5, trialKey(last.id, hall.attempt)), {
      source: selection.source, destination: selection.destination, prefix: selection.prefix,
      nextHop: selection.immediate, mac: envelope.dst, port: envelope.interface, ttl: last.after.packet.header.ttl,
    }, { ...site, atMs: last.atMs, prefixes: ['prefix'], macs: ['mac'] });
  });
  const source = hall.rib.installed.find(row => row.route === wide.selection.entry.route)!.source;
  const ruling = { source, equalPaths: first.selection.members.map(row => row.route), connected: wide.envelope.connected };
  for (const courier of [false, true]) {
    add(5, field(5, 'tribunal'), ruling, { ...site, kind: proof, atMs: hall.runs.at(-1)!.record.steps.at(-1)!.atMs,
      sets: ['equalPaths'], prefixes: ['connected'], origins: courier ? ['IC-E2'] : ['IC-E1', 'direct', 'dead-letter'],
      basis: courier ? [held, ...sends] : sends });
  }
  return { parents, links, fieldKeys: [...links.map(link => link.name), 'unused', 'cottage', 'broadcast', 'pair', 'pairBroadcast'],
    bridgeTrialLength: 31, pairBroadcast: null };
}

// These lookups run only after the network declarations have passed their edition pin.
// They deliberately exclude deck tables, case inputs, example saves and expectations.
function topology<T>(sources: Sources, key: string): T {
  return sources.inputs[key]!.topology as T;
}

function borderlands(sources: Sources, { add, core }: Recorder) {
  const gate = topology<{ group: number; holdMs: number; Henry: { port: string }; Harriet: { port: string } }>(sources, 'X2');
  const virtualMac = '0000.0c07.ac' + gate.group.toString(16).padStart(2, '0');
  const move = cross(2, 'gratuitous-reply'), takeover = cross(2, 'gateway-takeover');
  const span = cross(1, 'span'), meter = cross(1, 'meter'), trunk = cross(1, 'trunk'), lease = cross(1, 'lease');
  for (const route of ['visit', 'loan'] as const) {
    const site = (n: number, original: string) => ({ route, sourceRoomId: route === 'visit' ? original : room(n) });
    const link = { family: 'link', vrf: null } as const;
    add(3, move, { group: gate.group, mac: virtualMac, ports: [gate.Henry.port, gate.Harriet.port] },
      { ...site(3, 'spec002:C03'), ...link, layer: 2, observer: 'switch', macs: ['mac'], atMs: gate.holdMs });
    // NW04 optical budget. A passing meter and a live carrier are independent witnesses.
    add(4, span, { carrier: true }, { ...site(4, 'spec001:R11'), ...link, layer: 1 });
    add(4, meter, { receiveDbm: -3 - 9, reserveDb: -3 - 9 - (-14) },
      { ...site(4, 'spec001:R06'), ...link, layer: 1, observer: 'optics' });
    add(4, trunk, { vlan: 40, allowed: true, macLearned: true, gatewayARP: true },
      { ...site(4, 'spec002:C06'), ...link, layer: 2, observer: 'switch' });
    const station = { scope: 'station', kind: proof } as const;
    const island = { ...station, ...site(3, 'spec002:C05') };
    add(3, cross(3, 'islands'), { vlan: 30, arp: 'resolved', ttl: 64 }, island);
    add(3, cross(3, 'islands'), { vlan: 31, arp: 'resolved', ttl: 63, peer: '10.31.0.32',
      gateways: ['10.30.0.1', '10.31.0.1'], replyTtl: 63 }, island);
    add(6, cross(8, 'ppp'), { lcp: 'opened', ipcp: '203.0.113.30', pppoeMtu: 1500 - 6 - 2 },
      { ...station, ...site(6, 'spec001:R03') });
    add(16, cross(5, 'membership'), { atExpiry: ['router'], renewed: ['audience', 'router'] },
      { ...station, ...site(16, 'spec002:C03'), sets: ['renewed'] });
  }
  add(3, takeover, { before: virtualMac, after: virtualMac, active: 'Harriet' },
    { kind: proof, observer: 'host31', basis: [move], atMs: gate.holdMs, macs: ['before', 'after'] });
  core(3, { before: 'Henry', after: 'Harriet', preempt: 'Henry', virtualMac }, { basis: [takeover], macs: ['virtualMac'] });
  const rift = topology<{ hosts: { old: [string] }; G: { svi40: string }; server: { routeToClients: [string] } }>(sources, 'NW04');
  const freshLease = '10.40.0.31';
  add(4, lease, { sviUp: true, connected: rift.server.routeToClients[0], peer: 'Full', giaddr: rift.G.svi40.split('/')[0]!,
    exchange: ['Discover', 'Offer', 'Request', 'ACK'], binding: freshLease },
  { kind: proof, observer: 'relay', basis: [span, meter, trunk], prefixes: ['connected'] });
  core(4, { repairs: ['fiber', 'trunk', 'helper'], freshLease, previousLease: rift.hosts.old[0] },
    { basis: [lease], sets: ['repairs'] });
}

// Enumerate only the simple routes in the five-vertex NW09 exercise. Both accords
// reuse their respective IPv4 topology when the Citadel switches address family.
function forest(sources: Sources, { add, core }: Recorder) {
  const road = topology<{ interfaces: Record<string, [string, string]>; harborLan: { hosts: string[] } }>(sources, 'NW06');
  for (const spareRoad of [true, false]) {
    core(6, { primary: road.interfaces['Gi0/1']![1], probe: road.harborLan.hosts[1]!, failed: 'primary-only',
      local: 'up', backup: road.interfaces['Gi0/2']![1], recoveryMs: 3000 + 20 + 100, summary: 'Null0', spareRoad },
    { origins: spareRoad ? ['IC-E1'] : ['direct', 'dead-letter', 'IC-E2'] });
  }
  const creek = topology<{owner: string}>(sources, 'NW07');
  core(7, { breaking: 'r1.' + creek.owner + 'B', lastFinite: 15, infinity: 16, reachable: false });
  const { lan } = topology<{ lan: { L: string[]; R: string[] } }>(sources, 'NW08');
  core(8, { diagnosis: 'authentication-mismatch', version: 2, summary: 'none', routes: [...lan.R, ...lan.L] },
    { prefixes: ['routes'], sets: ['routes'] });
  const web = topology<{ root: string; area: number; links: Record<string, number> }>(sources, 'NW09');
  function paths(lost?: string) {
    let cost = Infinity, routes: string[] = [];
    function visit(route: string, total: number) {
      if (route.endsWith('D')) {
        if (total < cost) { cost = total; routes = []; }
        if (total === cost) routes.push(route);
        return;
      }
      for (const [edge, weight] of Object.entries(web.links)) {
        if (edge === lost || !edge.includes(route.at(-1)!)) continue;
        const next = edge.replace(route.at(-1)!, '');
        if (!route.includes(next)) visit(route + next, total + weight);
      }
    }
    visit(web.root, 0);
    assert(Number.isFinite(cost) && routes.length);
    return { cost, routes };
  }
  const before = paths(), after = paths('CB');
  core(9, { area: web.area, neighbor: 'Full', beforeCost: before.cost, afterCost: after.cost,
    before: before.routes, after: after.routes }, { sets: ['before', 'after'] });

  const abr = add(10, field(10, 'abr-summary'), { from: 1, to: 0, summary: '10.20.0.0/16', gap: 'Null0' },
    { accord: 'Link-State', prefixes: ['summary'] });
  const stub = add(11, field(11, 'stub-summary'), { spokes: ['East', 'West'], summary: '10.20.0.0/16',
    gap: 'Null0', queriesToStubs: [] }, { accord: 'DUAL', sets: ['spokes'], prefixes: ['summary'] });
  const { topologies: { N } } = topology<{ topologies: { N: { priorFD: number;
    rows: Record<string, { rd: number; link: number }> } } }>(sources, 'NW11');
  const eligible = Object.keys(N.rows).filter(k => N.rows[k]!.rd < N.priorFD);
  const variance2 = eligible.filter(k => N.rows[k]!.rd + N.rows[k]!.link < 2 * N.priorFD);
  const survivor = eligible.filter(k => k !== 'X');
  assert.deepEqual(survivor, ['Y']);
  for (const accord of accords) {
    const link = accord === 'Link-State';
    // The first pair are incumbents. Only a vacancy lets Bruno replace either.
    core(10, { dr: ['R3', 'R3', 'R2', 'Bruno'], bdr: ['R2', 'R2', 'Bruno', 'R1'],
      area: 'stub', routes: ['local-router', 'local-lan', 'remote-network', 'stub-exit'] },
    { accord, sets: ['routes'], basis: link ? [abr] : [] });
    core(11, { fd: N.priorFD, feasible: survivor[0]!, excluded: 'Z', variance2, afterLoss: survivor[0]!, queries: [] },
      { accord, sets: ['variance2'], basis: link ? [] : [stub] });
    const { inside } = topology<{ inside: Record<string, string> }>(sources, 'NW15');
    core(15, { redistribute: link ? 'OSPF' : 'EIGRP', replies: Object.keys(inside), acl: 'permit-first',
      returnBy: ['protocol', 'insideGlobal', 'outsideGlobal'], asymmetric: [false, true], tag: link ? 77 : 88 },
    { accord, sets: ['replies', 'returnBy'] });
    const adj = topology<{linkLocals: string[]}>(sources, 'NW22');
    core(22, { defaultVia: 'fe80::2', port: 'Gi0/1', ospfv3Peer: 'Full', routerId: '192.0.2.21',
      linkLocal: adj.linkLocals[0]!, backbone: link ? 'OSPFv3' : 'EIGRP for IPv6',
      after: link ? after.routes : survivor, tooBig: [2, 0] }, { accord, sets: ['after'], ipv6: ['defaultVia', 'linkLocal'],
      peerRouterId: '192.0.2.22' });
  }
  const { nodes } = topology<{nodes: Record<string, {net: string; level: string}>}>(sources, 'NW12');
  const net = nodes['Sphinx']!.net;
  const neighbors = Object.keys(nodes).filter(name => name !== 'Sphinx');
  const l1 = neighbors.filter(name => nodes[name]!.level.includes('L1') && nodes[name]!.net.slice(0, 7) === net.slice(0, 7));
  const l2 = neighbors.filter(name => nodes[name]!.level.includes('L2'));
  core(12, { net, l1, l2, attached: [true, true, false], frame: '802.3-LLC', ipHeader: false }, { sets: ['l1', 'l2'] });
  const { localAS, registry } = topology<{ localAS: number;
    registry: [{ prefix: string; maxLength: number; asn: number }] }>(sources, 'NW14');
  for (const nextHop of ['self', 'igp']) core(13, { remoteAs: localAS, state: 'Established', nextHop, loop: 'reject' });
  // NW14 compares four announcements against a single supplied effective authorization.
  const authorization = registry[0], covered = parseIpv4Prefix(authorization.prefix);
  assert.equal(covered.outcome, 'accepted');
  const announcements = [['198.51.100.0/24', 64498], ['198.51.100.0/25', 64498],
    ['198.51.100.0/24', 64511], ['203.0.113.0/24', 64498]] as const;
  const origins = announcements.map(([prefix, asn]) => {
    const route = parseIpv4Prefix(prefix);
    assert.equal(route.outcome, 'accepted');
    if (route.first < covered.first || route.last > covered.last) return 'NotFound';
    return route.length <= authorization.maxLength && asn === authorization.asn ? 'Valid' : 'Invalid';
  });
  core(14, { selected: 'Q', decisive: 'localPref', origins });
}

function dominion(sources: Sources, { add, core }: Recorder) {
  const concert = topology<{ source: string; RP: string; routerPorts: string[]; incoming: string;
    receiverPort: string }>(sources, 'NW16');
  const egress = [concert.receiverPort, ...concert.routerPorts.filter(p => p !== concert.incoming)];
  core(16, { mac: '01:00:5e:01:01:01', aliases: 2 ** (28 - 23), shared: concert.RP, source: concert.source,
    rpf: 'north', egress }, { sets: ['egress'], macs: ['mac'] });
  const { pathIpMtu } = topology<{ pathIpMtu: number }>(sources, 'NW17');
  core(17, { gre: 'up', innerMtu: pathIpMtu - 20 - 4, confidentiality: false, portalProtocol: 41 });
  const { ingressContexts, linkPayloadLimit } = topology<{ ingressContexts: string[]; linkPayloadLimit: number }>(sources, 'NW18');
  const vxlanOverhead = 14 + 20 + 8 + 8;
  // NW18 v1. The advertised pairs are disjoint. After checking isolation
  // in each VRF the compact proof retains the union of the actual targets.
  const subsets = (a: string, b: string) => [[a], [b], [a, b]];
  for (const red of subsets('64496:101', '64496:111')) {
    for (const blue of subsets('64496:102', '64496:112')) {
      core(18, { steps: ['push', 'swap', 'PHP', 'service-pop'], imports: [...red, ...blue],
        arrivals: ingressContexts, vxlanOverhead, underlayMtu: linkPayloadLimit + 14 + 8 + 8 + 20 },
      { sets: ['imports', 'arrivals'] });
    }
  }
  for (const vni of [10050, 10051]) {
    add(18, cross(4, 'tenant'), { vlan: 50, eastVni: vni, westVni: vni, underlay: true, tenant: true },
      { scope: 'station', kind: proof });
  }

  // NW19 display requires canonical notation. NW20 instead compares assigned addresses.
  const octets = [0x00 ^ 2, 0, 0x5e, 0xff, 0xfe, 0, 0x53, 0x0a];
  const iid = Buffer.from(octets).toString('hex').match(/.{4}/g)!.join(':');
  const formed = parseIpv6Address('2001:db8:19:0:' + iid);
  assert.equal(formed.outcome, 'accepted');
  core(19, { iid, canonical: formed.address });
  const { assignments } = topology<{assignments: {'Effie.eth0': string[]}}>(sources, 'NW20');
  const cove = assignments['Effie.eth0'];
  for (const routed of cove.filter(ip => ip.startsWith('2001:db8:20:1:'))) {
    for (const site of cove.filter(ip => ip.startsWith('fd4b:7e23:91ac:1:'))) {
      core(20, { routed, neighbor: cove[0]!, site, port: 'eth0' }, { ipv6: ['routed', 'neighbor', 'site'] });
    }
  }
  const { ports } = topology<{ports: { pN: { ipv6: string }; pR: { linkLocal: string }; pH: { iidHex: string } }}>(sources, 'NW21');
  const target = parseIpv6Address(ports.pN.ipv6);
  assert.equal(target.outcome, 'accepted');
  const suffix = target.hex128.slice(-6);
  const group = 'ff02::1:ff' + suffix.slice(0, 2) + ':' + suffix.slice(2);
  const mac = '33:33:ff:' + suffix.match(/../g)!.join(':');
  const slaac = '2001:db8:21::' + BigInt('0x' + ports.pH.iidHex).toString(16);
  core(21, { group, mac, reply: 'unicast-NA', dad: 'clear', slaac, dhcpv6: 'other', defaultRouter: ports.pR.linkLocal },
    { ipv6: ['group', 'slaac', 'defaultRouter'], macs: ['mac'] });

  const bridge = topology<{client: [string, number]; server: [string, number]; translationAddress: string}>(sources, 'NW23');
  const binding = { binding: 'b23', session: 's23' };
  const translated = add(23, field(23, 'translated'), { ...binding, src: ['192.0.2.64', 40023], dst: bridge.server },
    { family: 'ipv4' });
  core(23, { synth: bridge.translationAddress, ...binding, request: bridge.client,
    replyAtMs: 1000, receivedBy: bridge.client, native: 'direct' },
  { basis: [translated], ipv6: ['synth', 'request', 'receivedBy'] });

  const { sizesBytes: sizes } = topology<{ sizesBytes: { pathMtu: number; outerIPv4: number; gre: number } }>(sources, 'X6');
  const mtu = sizes.pathMtu - sizes.outerIPv4 - sizes.gre;
  // Two fixed-size datagram trials in each direction. No TCP segment-size claim.
  const transfer = { mtu, outBytes: [1280, mtu], backBytes: [1280, mtu] };
  for (const scope of ['core', 'station'] as const) {
    const path = { icmp: [3, 4, mtu], filtered: true, ...transfer };
    const v4 = add(17, cross(6, 'tunnel-v4'), path, { scope });
    // F3 · T026's separate UDP control exists only on the MSS branch.
    // Keep the original two-way path observation valid without that claim.
    add(17, v4, { ...path, source: 'MSS', udpBytes: sizes.pathMtu, udpReceived: false, lead: 'layer4-question' }, { scope });
    add(23, cross(6, 'tunnel-v6'), { icmp: [2, 0, mtu], ...transfer }, { scope, kind: proof, basis: [v4] });
  }
  const station = { scope: 'station', kind: proof } as const;
  add(24, cross(7, 'service'), { echoReply: true, service: 'denied', line: 20, lead: 'layer4-question' }, station);
  add(24, cross(7, 'service'), { echoReply: true, service: 'absent-listener', line: null, lead: 'layer4-question' }, station);
}

interface Harbor {
  linkLoss: string;
  bgp: {good: {prefix: string}; leak: {prefix: string; origin: number; ad: number}};
  ospf: {cost: {GL: number}; stubAtL: number};
  dual: {fd: number; rows: [string, number, number][]};
  static: {primary: string; primaryAD: number; alternate: string; trackEvents: [number, string, string][]};
  summary: {prefix: string; discard: string; fallbackAtL: null};
}

/** Only a signature selects a remedy. An investigation can test and leave any of these paths. */
function hearing(sources: Sources, { add }: Recorder) {
  const { bgp, linkLoss, ospf, dual, static: track, summary } = topology<Harbor>(sources, 'NW24');
  const distance = 10, timeoutMs = track.trackEvents.find(event => event[2] === 'timeout')![0];
  assert(distance > track.primaryAD && distance < bgp.leak.ad);
  const tracked = field(24, 'static'), dynamic = field(24, 'dynamic');
  const v4 = field(24, 'letter4'), v6 = field(24, 'letter6'), translation = field(24, 'bound');
  const report = field(24, 'report'), trip = { forward: ['M', 'G', 'L', 'H'], reply: ['H', 'L', 'R', 'G', 'M'] };
  const destination = '198.51.100.7';
  for (const prefix of [bgp.good.prefix, bgp.leak.prefix, destination + '/32']) {
    const leaks = prefix === bgp.good.prefix ? ['filtered'] : ['filtered', 'unfiltered'];
    for (const leak of leaks) {
      add(24, tracked, { primary: track.primary, timeoutMs, backup: track.alternate, distance, prefix, leak },
        { observer: 'G', atMs: 360, prefixes: ['prefix'] });
    }
  }
  // T027 lostTie. AD 25 loses to the leaked /25 at AD 20. Only
  // after rejection can this specific floating backup win.
  add(24, tracked, { primary: track.primary, timeoutMs, backup: track.alternate,
    distance: 25, prefix: bgp.leak.prefix, leak: 'filtered' },
  { observer: 'G', atMs: 360, prefixes: ['prefix'] });
  const feasible = dual.rows.filter(([name, rd]) => name !== 'X' && rd < dual.fd);
  assert.equal(feasible.length, 1);
  const [via, rd, linkCost] = feasible[0]!;
  const bfdMs = 100 * 3;
  for (const accord of accords) {
    const link = accord === 'Link-State';
    add(24, dynamic, {
      lost: linkLoss, bfdMs, igp: link ? 'OSPFv2' : 'EIGRP', via, method: link ? 'SPF' : 'feasible-successor',
      installed: link ? ospf.cost.GL + ospf.stubAtL : rd + linkCost, bgp: bgp.good.prefix, leak: 'filtered',
    }, { observer: 'G', atMs: 360, accord, prefixes: ['bgp'] });
    const trip6 = { source: '2001:db8:1::31', destination: '2001:db8:24::7', ...trip,
      igp: link ? 'OSPFv3' : 'EIGRP for IPv6', via, bfdMs };
    const witness = { observer: 'M', family: 'ipv6', atMs: 460 + 7, accord } as const;
    add(24, v6, trip6, { ...witness, basis: [dynamic], ipv6: ['source', 'destination'] });
    // The optional IPv6 check beside a static IPv4 remedy is never
    // EW-E3 evidence. Keep EW-E1's required signature IPv4 only.
    add(24, field(24, 'static-letter6'), trip6, { ...witness, basis: [tracked], ipv6: ['source', 'destination'], verdict: verdict(1) });
  }
  for (const remedy of [tracked, dynamic]) {
    add(24, v4, { source: '192.0.2.31', destination, ...trip, summary: summary.prefix, remainder: summary.discard },
      { observer: 'M', atMs: 460 + 7, basis: [remedy], prefixes: ['summary'] });
  }
  const inside = ['2001:db8:23::31', 41111];
  add(24, translation, { inside, outside: ['192.0.2.160', 50111], remote: [destination, 40001], reply: inside },
    { observer: 'translator', family: 'ipv6', sourceRoomId: room(23), atMs: 4, basis: [field(23)], ipv6: ['inside', 'reply'] });
  const gap = add(24, field(24, 'return-gap'), {
    outward: trip.forward, summaryAtL: summary.fallbackAtL, replyAtM: false, elapsedMs: 12,
  }, { observer: 'M', atMs: 460 + 12 });
  add(24, report, { to: 'Atlas', condition: 'unverified-return', finding: 'missing-return-summary',
    retest: 'restore-summary-and-recheck-both-ways', certify: false }, { atMs: 480, basis: [gap] });
  const leak = add(24, field(24, 'leak'), {
    prefix: bgp.leak.prefix, origin: bgp.leak.origin, validation: 'Invalid', selected: 'P',
  }, { observer: 'G', atMs: 360, prefixes: ['prefix'] });
  add(24, report, { to: 'Atlas', condition: 'unsafe-forwarding', finding: 'unfiltered-leak',
    retest: 'filter-leak-and-recheck-both-ways', certify: false }, { atMs: 480, basis: [leak] });

  const references: Record<string, WildernessStepRef>[] = [
    { trackedId: tracked, ipv4Id: v4 },
    { convergenceId: dynamic, ipv4Id: v4 },
    { convergenceId: dynamic, ipv4Id: v4, ipv6Id: v6, translationId: translation },
    { reportId: report },
  ];
  return Object.fromEntries(references.map((receipt, i) => {
    const option = verdict(i + 1);
    const families = i === 3 ? [] : i === 2 ? ['ipv4', 'ipv6'] : ['ipv4'];
    const ticketIds = (i === 2 ? [1, 2, 6] : [1, 2]).map(ticket);
    const order = Object.keys(receipt);
    add(24, ref(lead, 'bundles'), {
      protocol: families.includes('ipv4') ? [6, 17] : [], nextHeader: families.includes('ipv6') ? [17, 60] : [],
      received: [1, 3, 4, 3], missing: [2],
    }, { atMs: 480, verdict: option, basis: Object.values(receipt) });
    return [option, { ticketIds, families, hearing: receipt, hearingOrder: order }];
  }));
}

export function wildernessObservations(sources: Sources) {
  const observations = recorder(sources);
  const valley = playedScenes(observations);
  borderlands(sources, observations);
  forest(sources, observations);
  dominion(sources, observations);
  const verdicts = hearing(sources, observations);
  const { steps } = observations;
  assert.equal(Object.keys(steps).length, sources.bySubject.size);
  for (const [subject, rules] of Object.entries(steps)) {
    const variants = Object.values(rules).flat();
    assert.equal(variants.some(rule => rule.kind === proof), subject !== objective(24) && subject !== lead);
    for (const rule of variants) {
      for (const prior of rule.basis) assert(steps[prior.subjectId]?.[prior.stepId]?.length);
      for (const key of [...(rule.sets ?? []), ...(rule.prefixes ?? []), ...(rule.macs ?? []), ...(rule.ipv6 ?? [])]) {
        assert(Object.hasOwn(rule.fields, key), 'Unknown rule for ' + key);
      }
      for (const key of rule.sets ?? []) {
        const members = rule.fields[key];
        assert(Array.isArray(members) && new Set(members).size === members.length);
      }
      assert(Object.keys(rule.fields).length || rule.fieldRule === 'valley');
      assert.deepEqual(JSON.parse(JSON.stringify(rule)), rule, 'Non-JSON value in ' + subject);
    }
  }
  return { steps, valley, verdicts };
}

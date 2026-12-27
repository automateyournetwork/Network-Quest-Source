// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import {
  aclStyle, checkVillageEntries, passport, permit, place, request, revise, villageEntries, villagePrefix,
  type EditAction, type PassportAction, type PlaceAction,
} from './policy-access.ts';
import {
  PolicyFilter, packetLeg, prefix, reverseKeyMatches, type Endpoint, type PolicyDesk,
  type PolicyLink, type PolicyPacket, type PolicyRoute, type Translation, type Village,
} from './policy-packet.ts';
import { predictFeedback, readRelay, relay, type FeedbackAction, type RelayPlan } from './policy-relay.ts';
import {
  checkComparisons, checkPolicyPeer, compareSources, tracePolly,
  type CompareAction, type ReversePredictions, type TraceAction,
} from './policy-routing.ts';
import { check, evaluate, keys, list, plain, same, type Fields, type PolicyResult, type PolicyTrace } from './policy-trial.ts';

export { villageEntries } from './policy-access.ts';
export { ritaStart } from './policy-relay.ts';
export type { PolicyEvent, PolicyResult } from './policy-trial.ts';
export type { Endpoint, Translation, Village } from './policy-packet.ts';

/** NW15 v1. Fixed UDP endpoints and two independent tables. No port allocation or aging. */
export type PolicyProfile = 'Ministry' | 'Exit' | 'Check' | 'Quill' | 'Rita' | 'Polly' | 'Passport' | 'Revise' | 'Place';
export type LibraryPlan = {
  type: 'trace-library';
  keepTablesSeparate: boolean;
  importLibrary: readonly Village[];
  aclOrder: 'permit-first' | 'deny-first';
  testOrder: readonly Village[];
  identifyReturnBy: readonly string[];
};
export type SeparationPlan = Omit<LibraryPlan, 'type'> & RelayPlan & {
  type: 'separate';
  compareReverse: Required<Pick<ReversePredictions, 'same' | 'asymmetric'>>;
  predictReplies: readonly Village[];
};
export type PolicyAction = LibraryPlan | SeparationPlan | CompareAction | FeedbackAction | TraceAction
  | PassportAction | EditAction | PlaceAction
  | { type: 'inspect'; command: 'show ip nat translations'; vrf: Village }
  | { type: 'reply'; predict: 'deliver' | 'drop' }
  | { type: 'predict-egress'; basedOn: Endpoint; predicted: 'permit' | 'deny' }
  | { type: 'validate' };

const villages = ['RED', 'BLUE'] as const;
const inside = { RED: 'Rose', BLUE: 'Bell' } as const;
const { src: local, dst: library } = request;
const pools: Record<Village, Endpoint> = { RED: ['203.0.113.20', 1024], BLUE: ['203.0.113.21', 1024] };
const sharedHost = library[0] + '/32';
const reverseKey = ['protocol', 'insideGlobal', 'outsideGlobal'];
const paperRanges = ['10.0.0.0/8', '192.0.2.0/24', '198.51.100.0/24', '203.0.113.0/24'].map(prefix);
const order = ['link', 'destination', 'strip', 'ip', 'vrf', 'acl-urpf-dnat', 'pbr-or-fib', 'resolve',
  'ttl', 'mtu', 'snat-acl', 'adjacency-frame'];

function link(vrf: string, prefix: string, code: string, peer: string, suffix: string): PolicyLink {
  const base = '02:00:00:15:' + code + ':';
  return { vrf, prefix, mac: base + '01', mtuBytes: 1500, cache: { [peer]: base + suffix } };
}
const links = {
  Rose: link('RED', villagePrefix, '01', local[0], '10'),
  Bell: link('BLUE', villagePrefix, '02', local[0], '10'),
  Stacks: link('SHARED', '192.0.2.0/24', '03', library[0], '50'),
};

export function ministryStart(accord: 'Link-State' | 'DUAL', form: 'named' | 'numbered' = 'named') {
  return { snapshot: 'launch', accord, form, separate: true, priorProof: false } as const;
}

function ministry(imports: readonly Village[], repaired: boolean, numbered: boolean, exit = false) {
  const connected = (name: keyof typeof links): PolicyRoute =>
    ({ prefix: links[name].prefix, link: name, source: 'connected', via: null });
  const shared = { prefix: sharedHost, link: 'Stacks', source: 'on-link-host', via: null };
  const fib: Record<string, PolicyRoute[]> = {
    RED: [connected('Rose')], BLUE: [connected('Bell')], SHARED: [connected('Stacks'), shared],
  };
  for (const vrf of imports) fib[vrf]!.push({ ...shared, source: 'leak-from-SHARED', via: library[0] });

  const names = numbered ? { RED: 100, BLUE: 2000 } : { RED: 'RosePass', BLUE: 'BellPass' };
  const entries = villageEntries(repaired);
  const input = {
    Rose: new PolicyFilter(names.RED, entries), Bell: new PolicyFilter(names.BLUE, entries),
    Stacks: new PolicyFilter('StacksIn', [
      { seq: 10, verdict: 'permit', match: { src: library[0], dst: '203.0.113.20/31', protocol: 'udp' } },
    ]),
  };
  const output = {
    Rose: new PolicyFilter('RoseOut', [permit(10, library, local)]),
    Bell: new PolicyFilter('BellOut', [permit(10, library, local)]),
    Stacks: exit ? new PolicyFilter('LocalOnly', [permit(20, local, library)])
      : new PolicyFilter('StacksOut', [permit(10, pools.RED, library), permit(20, pools.BLUE, library)]),
  };
  const live: Translation[] = [];
  const desk = { fib, links, ministry: { live, pools, outside: 'Stacks', input, output } } satisfies PolicyDesk;
  return { desk, live, input, output, entries, names };
}

function natCard(trace: PolicyTrace, vrf: Village, live: Translation[]) {
  trace.add('card.shown', { router: 'Ministry', vrf, family: 'ipv4', command: 'show ip nat translations',
    rows: live.filter(row => row.vrf === vrf) });
}

function reply(vrf: Village, global: Endpoint): PolicyPacket {
  return { src: library, dst: global, protocol: 'udp', id: vrf === 'RED' ? 16 : 17, payloadHex: '4f4b', ttl: 64 };
}

const village = (vrf: unknown): vrf is Village => vrf === 'RED' || vrf === 'BLUE';
function villageList(v: unknown, min: number) {
  return list(v, 2, min) && v.every(village) && new Set(v).size === v.length;
}
function delivery({ vrf, link, packet }: NonNullable<ReturnType<typeof packetLeg>>) {
  return { vrf, link, src: packet.src, dst: packet.dst, protocol: packet.protocol };
}

/** Run only the packet exercise. Return actual tables to the caller before any further assessment. */
function libraryTrace(trace: PolicyTrace, initial: Fields, plan: LibraryPlan | SeparationPlan) {
  check(keys(initial, 'snapshot', 'accord', 'form', 'separate', 'priorProof') && initial.snapshot === 'launch'
    && (initial.accord === 'Link-State' || initial.accord === 'DUAL') && initial.separate === true
    && (initial.form === 'named' || initial.form === 'numbered') && initial.priorProof === false, 'launch');
  const { keepTablesSeparate, importLibrary, aclOrder, testOrder, identifyReturnBy } = plan;
  check(typeof keepTablesSeparate === 'boolean' && (aclOrder === 'permit-first' || aclOrder === 'deny-first')
    && villageList(importLibrary, 0) && villageList(testOrder, 2)
    && (same(identifyReturnBy, reverseKey) || same(identifyReturnBy, ['insideLocal'])), 'plan');

  const { desk, live, input, output, names, entries } = ministry(keepTablesSeparate ? importLibrary : [],
    keepTablesSeparate && aclOrder === 'permit-first', initial.form === 'numbered');
  const delivered: ReturnType<typeof delivery>[] = [];
  if (!keepTablesSeparate) {
    trace.add('repair.refused', { reason: 'overlapping-connected-villages', links: Object.values(inside),
      prefix: villagePrefix, retained: villages });
  } else {
    trace.add('repair.applied', { fib: desk.fib, aclNames: names, entries });
    const sent = [];
    for (const vrf of testOrder) {
      const leg = packetLeg(trace, desk, vrf + '-request', inside[vrf], request);
      if (leg) sent.push({ vrf, global: leg.packet.src });
    }
    for (const row of live) natCard(trace, row.vrf, live);
    for (const { vrf, global } of sent) {
      const leg = packetLeg(trace, desk, vrf + '-reply', 'Stacks', reply(vrf, global));
      if (leg) delivered.push(delivery(leg));
    }
    const candidates = villages.filter(v => live.some(row => row.vrf === v && same(row.insideLocal, local)));
    if (same(identifyReturnBy, ['insideLocal']) && candidates.length > 1) {
      trace.add('return.claim-refused', { supplied: identifyReturnBy, candidates, insideLocal: local,
        reason: 'local-tuple-collision' });
    }
    packetLeg(trace, desk, 'other-destination', inside[testOrder[0]!], { ...request, dst: ['192.0.2.51', library[1]], id: 19 });
    for (const vrf of testOrder) trace.add('card.shown', { router: 'Ministry', vrf, family: 'ipv4',
      command: 'show ip access-lists', rows: input[inside[vrf]].rows() });
  }
  return { fib: desk.fib, separate: true, ingress: entries, ingressNames: names,
    ingressHits: { RED: input.Rose.hits, BLUE: input.Bell.hits },
    otherHits: { StacksIn: input.Stacks.hits, StacksOut: output.Stacks.hits, RoseOut: output.Rose.hits, BellOut: output.Bell.hits },
    implicitMisses: { RED: input.Rose.misses, BLUE: input.Bell.misses }, live, delivered, accord: initial.accord };
}

function libraryFailure(state: ReturnType<typeof libraryTrace>, plan: SeparationPlan) {
  if (state.ingress[0]!.verdict === 'deny') return 'permit-shadowed';
  for (const vrf of plan.testOrder) {
    if (!state.live.some(row => row.vrf === vrf)) return vrf + '-missing-route';
    if (!state.delivered.some(row => row.vrf === vrf && row.link === inside[vrf])) return vrf + '-missing-reply';
  }
  if (!same(plan.identifyReturnBy, reverseKey)) return 'ambiguous-local-tuple';
  return same(plan.predictReplies, state.delivered.map(row => row.vrf)) ? null : 'reply-prediction';
}

/** Only this combined submission can earn O15. A refusal leaves both original village tables intact. */
function separate(trace: PolicyTrace, initial: Fields, plan: SeparationPlan) {
  check(keys(plan, 'type', 'keepTablesSeparate', 'importLibrary', 'aclOrder', 'testOrder', 'identifyReturnBy',
    'compareReverse', 'redistribute', 'setTag', 'denyTag', 'predictReplies') && villageList(plan.predictReplies, 0), 'plan');
  const policy = readRelay(initial['accord'], plan.redistribute, plan.setTag, plan.denyTag);
  const state = libraryTrace(trace, initial, plan);
  const samples = ['same', 'asymmetric'] as const;
  if (!plan.keepTablesSeparate) {
    checkComparisons(samples, plan.compareReverse);
    return trace.submit({ ...state, sourceChecks: {}, relayRan: false, returnOffer: false }, 'keep-both-tables');
  }
  const comparison = compareSources(trace, samples, plan.compareReverse);
  const { offerToOrigin } = relay(trace, policy);
  const reason = libraryFailure(state, plan) ?? comparison.reason ??
    (plan.redistribute !== policy.selected ? 'wrong-accord-source' : offerToOrigin ? 'return-not-blocked' : null);
  return trace.submit({ ...state, sourceChecks: comparison.results, relayRan: true, returnOffer: offerToOrigin },
    reason, 'spec007:O15');
}

function readSnapshot(value: unknown): Translation[] {
  check(list(value, 2, 2), 'live');
  const rows: Translation[] = [];
  for (const row of value) {
    check(keys(row, 'vrf', 'protocol', 'insideLocal', 'insideGlobal', 'outsideLocal', 'outsideGlobal')
      && village(row.vrf) && row.protocol === 'udp' && same(row.insideLocal, local)
      && same(row.outsideLocal, library) && same(row.outsideGlobal, library)
      && villages.some(v => same(row.insideGlobal, pools[v])), 'live');
    const global = row.insideGlobal as Endpoint;
    check(!rows.some(b => reverseKeyMatches(b, 'udp', global, library)), 'live', 'ambiguous-return-key');
    rows.push({ vrf: row.vrf, protocol: 'udp', insideLocal: local, insideGlobal: global,
      outsideLocal: library, outsideGlobal: library });
  }
  check(rows.every(row => same(row.insideGlobal, pools[row.vrf])), 'live', 'wrong-village-pool');
  return rows;
}

function readReply(raw: unknown): PolicyPacket {
  check(keys(raw, 'src', 'dst', 'id', 'protocol', 'payloadHex', 'ttl') && (raw.id === 16 || raw.id === 17), 'arriving');
  const village = raw.id === 16 ? 'RED' : 'BLUE';
  const expected = reply(village, pools[village]);
  const service = same(raw.src, library);
  const global = same(raw.dst, expected.dst);
  check(raw.protocol === expected.protocol && raw.payloadHex === expected.payloadHex && raw.ttl === expected.ttl &&
    (service && (global || same(raw.dst, [expected.dst[0], 1025])) ||
      global && same(raw.src, [library[0], 41016])), 'arriving');
  return { ...expected, src: raw.src as Endpoint, dst: raw.dst as Endpoint };
}

function postRequest(trace: PolicyTrace, initial: Fields, action: Extract<PolicyAction, { type: 'inspect' | 'reply' }>) {
  check(initial['snapshot'] === 'post-request', 'snapshot');
  const liveSnapshot = readSnapshot(initial['liveSnapshot']);
  if (action.type === 'inspect') {
    check(keys(initial, 'snapshot', 'liveSnapshot', 'priorProof') && initial.priorProof === false &&
      keys(action, 'type', 'command', 'vrf') && action.command === 'show ip nat translations' && village(action.vrf), 'card');
    natCard(trace, action.vrf, liveSnapshot);
    return trace.observe({ liveSnapshot, changed: [] });
  }
  check(keys(initial, 'snapshot', 'liveSnapshot', 'arriving', 'stacksInHits') && initial.stacksInHits === 0 &&
    keys(action, 'type', 'predict') && (action.predict === 'deliver' || action.predict === 'drop'), 'reply');
  const packet = readReply(initial.arriving);
  const { desk, input, live } = ministry([], true, false);
  live.push(...liveSnapshot);
  const binding = live.find(row => reverseKeyMatches(row, packet.protocol, packet.dst, packet.src));
  const leg = packetLeg(trace, desk, binding ? binding.vrf + '-reply' : 'unmatched-reply', 'Stacks', packet);
  const problem = leg ? 'live-return-binding' : same(packet.src, library) ? 'global-port-mismatch' : 'service-port-mismatch';
  return trace.submit({ liveSnapshot, delivered: leg ? [delivery(leg)] : [], stacksInHits: input.Stacks.hits[0] },
    (action.predict === 'deliver') === !!leg ? null : problem);
}

function declaration(trace: PolicyTrace, initial: Fields) {
  const { field, sample } = initial;
  check(field === 'connected' ? keys(initial, 'field', 'vrf', 'sample') : keys(initial, 'field', 'sample'), 'field');
  const table = (name: unknown) => village(name) || name === 'SHARED';
  switch (field) {
    case 'connected': {
      check(table(initial['vrf']) && list(sample, 2, 2), field);
      const blocks = sample.map(row => {
        check(keys(row, 'prefix', 'source', 'link', 'via') && row.source === 'connected' && row.via === null &&
          typeof row.link === 'string' && Object.hasOwn(links, row.link), field);
        const block = prefix(row.prefix);
        check(paperRanges.some(range => range.first <= block.first && block.last <= range.last), field);
        return block;
      });
      const a = blocks[0]!, b = blocks[1]!;
      check(a.last < b.first || b.last < a.first, field, 'overlap-within-' + initial['vrf']);
      break;
    }
    case 'live': readSnapshot(sample); break;
    case 'entries': checkVillageEntries(sample); break;
    case 'extendedNumber': check(aclStyle(sample) === 'extended', field, 'invalid-ipv4-extended-number'); break;
    case 'pbr': checkPolicyPeer(sample); break;
    case 'order': check(same(sample, order), field, 'unsupported-policy-order'); break;
    case 'lookup':
      check(plain(sample) && Object.hasOwn(sample, 'vrf'), field, 'missing-vrf');
      check(keys(sample, 'family', 'vrf', 'destination') && table(sample.vrf) && sample.family === 'ipv4'
        && (sample.destination === local[0] || sample.destination === library[0]), field);
      break;
    default: check(false, 'field');
  }
  return trace.observe({ applied: false, changed: [] });
}

/** Use only the named, finite policy stations. Inputs provide a snapshot and an action, never a verdict. */
export function runPolicyTrial(profile: PolicyProfile, initial: unknown, action: PolicyAction): PolicyResult {
  return evaluate(trace => {
    check(plain(initial) && plain(action) && Object.hasOwn(action, 'type'));
    switch (profile) {
      case 'Ministry':
        if (action.type === 'separate') return separate(trace, initial, action);
        if (action.type === 'trace-library') {
          check(keys(action, 'type', 'keepTablesSeparate', 'importLibrary', 'aclOrder', 'testOrder', 'identifyReturnBy'), 'plan');
          return trace.observe(libraryTrace(trace, initial, action));
        }
        check(action.type === 'inspect' || action.type === 'reply', 'action');
        return postRequest(trace, initial, action);
      case 'Exit': {
        check(keys(initial, 'inputName', 'outputName') && initial.inputName === 'RosePass' && initial.outputName === 'LocalOnly'
          && action.type === 'predict-egress' && keys(action, 'type', 'basedOn', 'predicted')
          && (action.predicted === 'permit' || action.predicted === 'deny')
          && (same(action.basedOn, local) || same(action.basedOn, pools.RED)), 'egress');
        const { desk, input, output, live } = ministry(['RED'], true, false, true);
        const sent = packetLeg(trace, desk, 'egress-check', 'Rose', request);
        const correct = same(action.basedOn, live[0]!.insideGlobal) && action.predicted === (sent ? 'permit' : 'deny');
        return trace.submit({ live, insideHits: input.Rose.hits, outsideHits: output.Stacks.hits,
          implicitMisses: output.Stacks.misses, sent: sent ? [sent.nextHop] : [] }, correct ? null : 'output-filter-sees-global');
      }
      case 'Quill': {
        check(keys(initial, 'samples', 'priorProof') && initial.priorProof === false, 'samples');
        check(action.type === 'compare' && keys(action, 'type', 'strictThenLoose'), 'action');
        const { results, reason } = compareSources(trace, initial.samples, action.strictThenLoose);
        return trace.submit({ results, changed: [] }, reason);
      }
      case 'Rita':
        check(action.type === 'predict-feedback', 'action');
        return predictFeedback(trace, initial, action);
      case 'Polly':
        check(action.type === 'trace', 'action');
        return tracePolly(trace, initial, action);
      case 'Passport':
        check(action.type === 'compare-lists' || action.type === 'classify', 'action');
        return passport(trace, initial, action);
      case 'Revise':
        check(action.type === 'edit', 'action');
        return revise(trace, initial, action);
      case 'Place':
        check(action.type === 'place', 'action');
        return place(trace, initial, action);
      case 'Check':
        check(action.type === 'validate' && keys(action, 'type'), 'action');
        return declaration(trace, initial);
      default: check(false, 'profile', 'unsupported-policy-profile');
    }
  });
}

/** Pause or rewind by visible event count. No future rows, submission checks or proof in the step result. */
export function stepPolicyTrial(profile: PolicyProfile, initial: unknown, count: number, action: PolicyAction): PolicyResult {
  const result = runPolicyTrial(profile, initial, action);
  if (result.outcome === 'authoring-error') return result;
  const events = result.events.filter(e => e.type !== 'submission.checked');
  return evaluate(trace => {
    check(Number.isInteger(count) && count >= 0 && count <= events.length, 'count', 'invalid-event-count');
    trace.events.push(...events.slice(0, count));
    return trace.observe({ finished: count === events.length });
  });
}

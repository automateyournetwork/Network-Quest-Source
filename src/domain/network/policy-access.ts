// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { PolicyFilter, type Endpoint, type PolicyEntry, type PolicyPacket } from './policy-packet.ts';
import { check, keys, list, same, type Fields, type PolicyTrace } from './policy-trial.ts';

export const villagePrefix = '10.1.1.0/24';
const local: Endpoint = Object.freeze(['10.1.1.10', 51000]);
const library: Endpoint = Object.freeze(['192.0.2.50', 41015]);
export const request: PolicyPacket = Object.freeze({ src: local, dst: library, protocol: 'udp', id: 15, payloadHex: '513f', ttl: 64 });

export function permit(seq: number, src: Endpoint, dst: Endpoint): PolicyEntry {
  return { seq, verdict: 'permit', match: { src: src[0], dst: dst[0], protocol: 'udp', sport: src[1], dport: dst[1] } };
}

export function villageEntries(repaired: boolean): PolicyEntry[] {
  const deny: PolicyEntry = { seq: repaired ? 20 : 10, verdict: 'deny', match: { src: villagePrefix, dst: library[0] } };
  return repaired ? [permit(10, local, library), deny] : [deny, permit(20, local, library)];
}

const styles = ['standard', 'extended'] as const;
type Style = typeof styles[number];
type Classification = Style | 'outside';
const forms = {
  named: { standard: 'Quay', extended: 'Library' },
  low: { standard: 1, extended: 100 },
  high: { standard: 99, extended: 199 },
  'expanded-low': { standard: 1300, extended: 2000 },
  'expanded-high': { standard: 1999, extended: 2699 },
};
const cards = {
  base: request,
  src: { ...request, src: ['10.1.1.11', local[1]] },
  dst: { ...request, dst: ['192.0.2.51', library[1]] },
  protocol: { ...request, protocol: 'tcp' },
  sport: { ...request, src: [local[0], local[1] + 1] },
  dport: { ...request, dst: [library[0], library[1] + 1] },
} as const;
const match = { standard: { src: local[0] }, extended: permit(10, local, library).match };

export type PassportAction = { type: 'compare-lists'; permit: Record<Style, readonly (keyof typeof cards)[]> }
  | { type: 'classify'; ipv4AclTypes: readonly Classification[] };
export type EditAction = {
  type: 'edit'; start: 100; increment: 10; deleteSeq: number | null; reinsertAt: number | null;
  predict: 'permit' | 'deny';
};
type Site = 'Gate' | 'Library';
export type PlaceAction = { type: 'place'; standard: Site; extended: Site };

export function aclStyle(n: unknown): Classification {
  check(typeof n === 'number' && Number.isSafeInteger(n) && n >= 0, 'number');
  if ((n >= 1 && n <= 99) || (n >= 1300 && n <= 1999)) return 'standard';
  if ((n >= 100 && n <= 199) || (n >= 2000 && n <= 2699)) return 'extended';
  return 'outside';
}

function showList(trace: PolicyTrace, filter: PolicyFilter) {
  trace.add('card.shown', { router: 'Passport', vrf: 'RED', family: 'ipv4',
    command: 'show ip access-lists', rows: filter.rows() });
}

export function passport(trace: PolicyTrace, initial: Fields, action: PassportAction) {
  if (action.type === 'classify') {
    check(keys(initial, 'identifiers') && list(initial.identifiers, 95, 1), 'identifiers');
    const ids = initial.identifiers;
    check(keys(action, 'type', 'ipv4AclTypes') && list(action.ipv4AclTypes, ids.length, ids.length)
      && action.ipv4AclTypes.every(t => t === 'standard' || t === 'extended' || t === 'outside'), 'ipv4AclTypes');
    let reason: string | null = null;
    ids.forEach((number, index) => {
      const style = aclStyle(number);
      trace.add('number.classified', { number, style });
      if (action.ipv4AclTypes[index] !== style) {
        reason ??= number + (style === 'outside' ? '-outside-ipv4-acl-ranges' : '-is-' + style);
      }
    });
    return trace.submit({ changed: [] }, reason);
  }

  check(keys(initial, 'form') && typeof initial.form === 'string' && Object.hasOwn(forms, initial.form), 'form');
  check(keys(action, 'type', 'permit') && keys(action.permit, ...styles), 'permit');
  const names = forms[initial.form as keyof typeof forms];
  const hits = { standard: 0, extended: 0 }, misses = { ...hits };
  let reason: string | null = null;
  for (const style of styles) {
    const name = names[style];
    const predicted = action.permit[style];
    check(list(predicted, 6) && predicted.every(p => typeof p === 'string' && Object.hasOwn(cards, p))
      && new Set(predicted).size === predicted.length, 'permit');
    check(typeof name === 'string' || aclStyle(name) === style, 'form');
    const filter = new PolicyFilter(name, [{ seq: 10, verdict: 'permit', match: match[style] }]);
    const permitted = [];
    for (const [packet, flow] of Object.entries(cards)) {
      const result = filter.apply(flow);
      if (result.verdict === 'permit') permitted.push(packet);
      trace.add('acl.checked', { ...result, style, packet, hits: filter.hits[0],
        reason: result.seq === null ? 'implicit-deny' : 'first-match' });
    }
    showList(trace, filter);
    hits[style] = filter.hits[0]!;
    misses[style] = filter.misses;
    if (!same(predicted, permitted) && !reason) {
      if (style === 'standard') {
        const portChangedDecision = predicted.includes('base') && (!predicted.includes('sport') || !predicted.includes('dport'));
        reason = portChangedDecision ? 'standard-reads-port' : 'standard-source-only';
      } else {
        reason = same(predicted, action.permit.standard) ? 'same-as-standard' : 'extended-needs-full-match';
      }
    }
  }
  return trace.submit({ hits, misses }, reason);
}

function sequence(seq: unknown): seq is number {
  return typeof seq === 'number' && Number.isSafeInteger(seq) && seq > 0;
}

/** Only the two village rules are declared. Their sequence numbers and input order may change. */
export function checkVillageEntries(sample: unknown) {
  check(list(sample, 2, 2), 'entries');
  const available = villageEntries(false);
  const rows = sample.map(row => {
    check(keys(row, 'seq', 'match', 'verdict') && sequence(row.seq), 'entries');
    const index = available.findIndex(rule => rule.verdict === row.verdict);
    check(index >= 0, 'entries');
    const rule = available.splice(index, 1)[0]!;
    const fields = row.match;
    check(keys(fields, ...Object.keys(rule.match))
      && Object.entries(rule.match).every(([k, v]) => fields[k] === v), 'entries');
    return { ...rule, seq: row.seq };
  });
  return new PolicyFilter('Scroll', rows);
}

export function revise(trace: PolicyTrace, initial: Fields, action: EditAction) {
  check(keys(initial, 'priorProof') && initial.priorProof === false, 'priorProof');
  check(keys(action, 'type', 'start', 'increment', 'deleteSeq', 'reinsertAt', 'predict')
    && action.start === 100 && action.increment === 10
    && (action.predict === 'permit' || action.predict === 'deny'), 'edit');
  function snapshot(stage: string, filter: PolicyFilter) {
    trace.add('list.snapshot', { stage, rows: filter.entries });
    const result = filter.apply(request);
    trace.add('acl.checked', { ...result, reason: 'first-match' });
    showList(trace, filter);
    return result.verdict;
  }
  const original = new PolicyFilter('Scroll', villageEntries(false));
  snapshot('original', original);
  let filter = new PolicyFilter('Scroll', original.entries.map((row, i) => ({ ...row, seq: action.start + i * action.increment })));
  let verdict = snapshot('resequence', filter);
  const { deleteSeq, reinsertAt } = action;
  if (deleteSeq !== null || reinsertAt !== null) {
    const moving = filter.entries.find(row => row.seq === deleteSeq);
    check(moving && sequence(reinsertAt), 'edit');
    const retained = filter.entries.filter(row => row !== moving);
    filter = new PolicyFilter('Scroll', [...retained, { ...moving, seq: reinsertAt }]);
    verdict = snapshot('reinsert', filter);
  }
  return trace.submit({ entries: filter.entries, hits: filter.hits },
    verdict === action.predict ? null : verdict === 'deny' ? 'order-preserved' : 'permit-first');
}

const paths = { library: ['Gate', 'Library'], archive: ['Gate', 'Archive'] } as const;

export function place(trace: PolicyTrace, initial: Fields, action: PlaceAction) {
  check(keys(initial, 'options') && same(initial.options, paths.library), 'options');
  check(keys(action, 'type', ...styles) && styles.every(style => paths.library.includes(action[style])), 'place');
  const archiveReachable = [];
  let reason: string | null = null;
  for (const style of styles) {
    const filter = new PolicyFilter(style, [
      { seq: 10, verdict: 'deny', match: match[style] }, { seq: 20, verdict: 'permit', match: {} },
    ]);
    for (const [packet, path] of Object.entries(paths)) {
      const visited = [];
      let matched = null, verdict = 'deliver';
      for (const hop of path) {
        visited.push(hop);
        if (hop !== action[style]) continue;
        const result = filter.apply(packet === 'library' ? cards.base : cards.dst);
        matched = result.seq;
        if (result.verdict === 'deny') {
          verdict = 'deny';
          break;
        }
      }
      trace.add('placement.path', { style, packet, visited, matched, verdict });
      if (packet === 'archive') {
        archiveReachable.push(verdict === 'deliver');
        if (verdict === 'deny') reason = 'archive-cut-off';
      } else if (verdict !== 'deny') reason ??= 'library-allowed';
      else if (style === 'extended' && visited.length > 1) reason ??= 'extra-hop-before-denial';
    }
  }
  return trace.submit({ standard: action.standard, extended: action.extended, archiveReachable }, reason);
}

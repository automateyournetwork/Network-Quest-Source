// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { parseMacAddress } from '../domain/mac-address.ts';
import { evaluateFences, families, farms, type Plan } from '../domain/network/fences.ts';
import { parseIpv4Address, parseIpv4Prefix } from '../domain/network/ipv4.ts';
import { parseIpv6Address } from '../domain/network/ipv6.ts';
import type { WildernessEvidence as Row, WildernessOrigin, WildernessSegment } from '../state/wilderness/campaign-types.ts';
import type { WildernessStep } from './wilderness-policy.ts';
import { own, policy, steps } from './wilderness-rules.ts';

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(part => typeof part === 'string');
}

/** NW02 accepts every placement that the real survey accepts, including the
 * separate /31 pair on a wider bridge. No layout or unused list is privileged. */
function valleySurvey({ fields, attempt }: Row) {
  const { valley } = policy;
  if (Object.keys(fields).length !== valley.fieldKeys.length || !valley.fieldKeys.every(key => Object.hasOwn(fields, key))) return false;
  const { cottage, broadcast, pair, unused, pairBroadcast } = fields;
  if (typeof cottage !== 'string' || typeof broadcast !== 'string' || pairBroadcast !== valley.pairBroadcast
    || !strings(pair) || !strings(unused)) return false;
  const host = parseIpv4Address(cottage);
  if (host.outcome !== 'accepted') return false;
  const fences = {} as Plan;
  for (const name of families) {
    const value = fields[name];
    if (typeof value !== 'string') return false;
    fences[name] = value;
  }
  const family = farms.find(name => {
    const block = parseIpv4Prefix(fences[name]);
    return block.outcome === 'accepted' && block.first < host.value && host.value < block.last;
  });
  const bridge = parseIpv4Prefix(fences.Bridge);
  if (!family || bridge.outcome !== 'accepted') return false;
  return evaluateFences({ type: 'submit-plan', fences, unused,
    cottage: { address: cottage, family, directedBroadcast: broadcast },
    bridge31: { prefix: bridge.address + '/' + valley.bridgeTrialLength, endpoints: pair, directedBroadcast: pairBroadcast },
  }, attempt, valley).outcome === 'accepted';
}

function scalar(value: unknown, key: string, rule: WildernessStep, index = 0) {
  if (rule.macs?.includes(key)) return parseMacAddress(value, 'destination').canonical ?? undefined;
  if (rule.prefixes?.includes(key)) {
    const prefix = parseIpv4Prefix(value);
    return prefix.outcome === 'accepted' ? prefix.network : undefined;
  }
  // Endpoint tuples pair an IPv6 address with a literal numeric port.
  if (index === 0 && rule.ipv6?.includes(key)) {
    const address = parseIpv6Address(value);
    return address.outcome === 'accepted' ? address.address : undefined;
  }
  return value;
}

function matchesFields(row: Row, rule: WildernessStep, previous?: Row) {
  const { fields } = row;
  if (rule.fieldRule === 'valley') return valleySurvey(row);
  if (Object.keys(fields).length !== Object.keys(rule.fields).length) return false;
  if (rule.fieldRule === 'retry') return !!previous && own(fields, 'previousAttempt') === previous.attempt;
  return Object.entries(rule.fields).every(([key, expected]) => {
    const actual = own(fields, key);
    if (actual === undefined) return false;
    if (key === 'routerId' && rule.peerRouterId !== undefined) {
      const id = parseIpv4Address(actual);
      return id.outcome === 'accepted' && id.address === actual && id.value !== 0 && id.address !== rule.peerRouterId;
    }
    if (!Array.isArray(expected)) {
      const value = scalar(actual, key, rule);
      return value !== undefined && value === scalar(expected, key, rule);
    }
    if (!Array.isArray(actual) || actual.length !== expected.length) return false;
    if (rule.sets?.includes(key)) {
      const set = new Set(expected.map(item => scalar(item, key, rule)));
      return !set.has(undefined) && actual.every(item => set.delete(scalar(item, key, rule))) && !set.size;
    }
    return expected.every((item, i) => {
      const value = scalar(actual[i], key, rule, i);
      return value !== undefined && value === scalar(item, key, rule, i);
    });
  });
}

const siteKeys = [
  'roomId', 'sourceRoomId', 'route', 'modelId', 'modelVersion', 'profileId', 'profileVersion',
  'configuration', 'scope', 'observer', 'layer', 'family', 'vrf', 'atMs', 'kind',
] as const;
const expand = (key: string, attempt: number) => key.replace('{attempt}', String(attempt));

/** Match a complete variant, never a combination of fields from different
 * alternatives. Identity, trial currency and ordering are checked by the ledger. */
export function registeredReading(row: Row, origin: WildernessOrigin, choices: WildernessSegment['choices'],
  basis: readonly Row[], previous?: Row) {
  const profile = own(policy.profiles, row.profileId);
  const byStep = own(steps, row.subjectId);
  if (!byStep || !profile || profile.fixtureHash !== row.fixtureHash || profile.profileVersion !== row.profileVersion
    || !profile.modelIds.includes(row.modelId)) return undefined;
  const variants = own(byStep, row.stepId) ?? Object.entries(byStep).find(([id]) => expand(id, row.attempt) === row.stepId)?.[1];
  return variants?.find(rule =>
    siteKeys.every(key => rule[key] === row[key])
    && (!rule.origins || rule.origins.includes(origin.kind))
    && (origin.kind !== 'dead-letter' || !Object.hasOwn(rule.fields, 'letter') || rule.fields['letter'] === origin.letter)
    && (!rule.accord || rule.accord === choices['spec007:EW-B1']?.option)
    && (!rule.verdict || rule.verdict === choices['spec007:EW-B2']?.option)
    && rule.basis.length === basis.length
    && rule.basis.every((ref, i) => ref.subjectId === basis[i]!.subjectId && expand(ref.stepId, basis[i]!.attempt) === basis[i]!.stepId)
    && matchesFields(row, rule, previous));
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { ipv4Contains, parseIpv4Address, parseIpv4Prefix, type Ipv4Prefix } from './ipv4.ts';

// NW02 v1 · T009. Classify membership only. No inference about usable
// hosts or global reachability outside the six reviewed special ranges.
const ranges = [
  ['10.0.0.0/8', 'private-use'], ['172.16.0.0/12', 'private-use'], ['192.168.0.0/16', 'private-use'],
  ['127.0.0.0/8', 'loopback'], ['169.254.0.0/16', 'link-local'], ['100.64.0.0/10', 'shared'],
] as const;

export function specialRange(address: string) {
  const sample = parseIpv4Address(address, 'author');
  if (sample.outcome !== 'accepted') return null;
  for (const [block, purpose] of ranges) {
    const prefix = parseIpv4Prefix(block, 'network', 'author');
    if (prefix.outcome !== 'accepted') return null;
    if (ipv4Contains(prefix, sample.value)) return { address: sample.address, block, purpose };
  }
  return null;
}

/** One aligned block, no gaps, no double counting. The answer buttons
 * are authored too. A broken member or label cannot count as a miss. */
export function exactSummary(members: readonly string[], answer: string) {
  const parts: Ipv4Prefix[] = [];
  for (const member of members) {
    const part = parseIpv4Prefix(member, 'network', 'author');
    if (part.outcome !== 'accepted') return null;
    parts.push(part);
  }
  parts.sort((a,b) => a.first - b.first);
  const first = parts[0], last = parts.at(-1);
  if (!first || !last || parts.some((part, i) => i > 0 && part.first !== parts[i - 1]!.last + 1)) return null;
  const addresses = last.last - first.first + 1;
  const length = 32 - Math.log2(addresses);
  if (!Number.isInteger(length) || first.first % addresses !== 0) return null;
  const proposed = parseIpv4Prefix(answer, 'network', 'author');
  if (proposed.outcome !== 'accepted') return null;
  const issue = proposed.first < first.first || proposed.last > last.last ? 'extra-addresses'
    : proposed.first > first.first || proposed.last < last.last ? 'missing-addresses' : null;
  return { type: 'summary.shown', prefix: first.address + '/' + length, addresses, issue } as const;
}

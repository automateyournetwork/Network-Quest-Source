// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { maskStation, runRipTrial } from '../../domain/network/rip.ts';
import { parseIpv4Prefix } from '../../domain/network/ipv4.ts';
import type { PracticePage } from './practice.ts';

// Compare only R's advertisements to L. The automatic sample uses the
// original villages, the other two use Summy's pair of adjoining estates.
function invitations(summary: 'none' | 'manual-R' | 'auto') {
  const trial = runRipTrial(summary === 'auto' ? 'fallback' : 'summy', maskStation(summary), { type: 'inspect' });
  const send = trial.events.find(e => e.type === 'update.sent' && e['direction'] === 'RL');
  const entries = send?.['entries'];
  if (trial.outcome !== 'observed' || !Array.isArray(entries)) return null;
  const rows = [];
  for (const { address, mask } of entries) {
    const parsed = parseIpv4Prefix(address + '/' + mask, 'network', 'author');
    if (parsed.outcome !== 'accepted') return null;
    rows.push({ prefix: parsed.network, label: parsed.network + ' · ' + parsed.mask });
  }
  return rows;
}

export function foldingTable(): PracticePage | null {
  const separate = invitations('none'), auto = invitations('auto')?.[0], manual = invitations('manual-R')?.[0];
  if (!separate || separate.length !== 2 || !auto || !manual) return null;
  const pair = separate.map(r => r.label);
  const reveal = (heading: string): PracticePage => ({
    heading, strip: [...pair, 'Manual fold · ' + manual.label],
    lines: ['The two /24s are consecutive. The first starts on an even third octet, so the /23 covers exactly those two estates.',
      'The automatic ' + auto.prefix + ' also covers L’s 172.16.1.0/24. Summy’s manual announcement leaves that village out.'],
  });
  const fold: PracticePage = {
    heading: 'The automatic crease',
    strip: ['Automatic fold · ' + auto.label],
    lines: ['On the original map R has just 172.16.2.0/24. With automatic summary on, even that single estate expands to the whole /16 across the boundary.',
      'Back at Summy’s table, which one prefix covers exactly 172.16.2.0/24 and 172.16.3.0/24? A /23 covers two adjacent /24s starting at an even third octet.'],
    actions: { [auto.prefix]: reveal('The whole valley again'), [manual.prefix]: reveal('Just the cousins') },
  };
  return {
    heading: 'Two separate invitations',
    strip: pair,
    lines: ['RIPv2 · Router R sends these two networks with their masks to L across 10.0.0.0/30. Automatic summary is off.',
      'Open the old village map to see what automatic summary does at this boundary.'],
    actions: { 'Compare automatic folding': fold },
  };
}

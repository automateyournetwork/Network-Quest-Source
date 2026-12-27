// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { parseIpv4Address } from '../../domain/network/ipv4.ts';
import { parseIpv6Address } from '../../domain/network/ipv6.ts';

interface AddressGroups {
  readonly spoken: string;
  readonly expanded?: string;
}

/** Keep the copy string independent of how punctuation is pronounced. */
export function addressGroups(literal: string): AddressGroups | null {
  const spell = (text: string) => text.split(':').map(part => part.split('').join(' ')).join(', ');
  if (/^(?:[\da-f]{2}:){5}[\da-f]{2}$/i.test(literal)) return { spoken: 'MAC bytes · ' + spell(literal) };
  const [ip, length, extra] = literal.split('/');
  if (!ip || extra !== undefined || length !== undefined &&
    (!/^(?:0|[1-9]\d{0,2})$/.test(length) || Number(length) > (ip.includes(':') ? 128 : 32))) return null;
  const suffix = length === undefined ? '' : ' · prefix length ' + length;
  if (!ip.includes(':')) {
    if (!/^[\d.]+$/.test(ip) || parseIpv4Address(ip).outcome !== 'accepted') return null;
    return { spoken: 'IPv4 octets · ' + ip.split('.').join(', ') + suffix };
  }
  const parsed = parseIpv6Address(ip);
  if (parsed.outcome !== 'accepted') return null;
  return {
    spoken: 'IPv6 hextets · ' + spell(parsed.expanded) + suffix,
    expanded: parsed.expanded + (length === undefined ? '' : '/' + length),
  };
}

// Keep sentence punctuation and protocol identifiers outside a literal.
const tokens = /((?<![\w:])(?:(?:[\da-f]{0,4}:){2,}[\da-f]{0,4}|(?:\d+\.){3}\d+)(?:\/\d+)?(?![\w:/]|\.\d))/i;

/** The span is a single named item in the accessibility tree. Soft breaks
 * occur between octets, bytes and hextets, never between the two colons. */
export function appendAddressText(parent: HTMLElement, text: string, style = '') {
  const doc = parent.ownerDocument;
  const found: (AddressGroups & { literal: string })[] = [];
  for (const [i, token] of text.split(tokens).entries()) {
    if (!token) continue;
    const groups = i % 2 ? addressGroups(token) : null;
    if (!groups) { parent.append(token); continue; }
    const address = doc.createElement('span');
    if (style) address.className = style;
    address.setAttribute('role', 'img');
    address.setAttribute('aria-label', groups.spoken);
    const visible = doc.createElement('span');
    visible.setAttribute('aria-hidden', 'true');
    address.append(visible);
    for (const part of token.split(/(?<=[.:])(?!:)|(?=\/)/)) {
      if (visible.childNodes.length) visible.append(doc.createElement('wbr'));
      visible.append(part);
    }
    parent.append(address);
    found.push({ ...groups, literal: token });
  }
  return found;
}

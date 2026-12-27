// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { Farm, Layout } from '../../domain/network/fences.ts';
import { appendAddressText } from '../../ui/wilderness/address-groups.ts';
import type { GuestContext } from './guest-room.ts';

const surprise = '“Keep Maskwell’s birthday cake a secret!”';
export function chorus(family: string, address: string) {
  return surprise + ' The rooster trumpets it to ' + address + '. The ' + family
    + ' all lean out at once. “WHAT CAKE?” Maskwell reaches for a fork.';
}

// These optional exhibits are local illustrations. They never submit a survey,
// claim a discovery or issue a side quest.
function exhibit(ctx: GuestContext, opener: HTMLElement, title: string, introduction: string, cards: Record<string, string>) {
  const { doc } = ctx;
  const sheet = doc.createElement('section');
  sheet.className = 'nq-survey';
  const prompt = doc.createElement('p'), result = doc.createElement('p');
  appendAddressText(prompt, introduction, 'nq-survey-ip');
  sheet.append(prompt);
  result.setAttribute('role', 'status');
  const controls = doc.createElement('div');
  controls.className = 'nq-survey-controls';
  for (const [name, text] of Object.entries(cards)) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.textContent = name;
    button.setAttribute('aria-pressed', 'false');
    button.onclick = () => {
      for (const b of controls.children) b.setAttribute('aria-pressed', String(b === button));
      result.replaceChildren();
      appendAddressText(result, text, 'nq-survey-ip');
      result.scrollIntoView({ block: 'nearest' });
    };
    controls.append(button);
  }
  sheet.append(controls, result);
  ctx.open(title, sheet, opener);
}

export function weathercock(ctx: GuestContext, opener: HTMLElement, layout: Layout, family: Farm, address?: string) {
  const { rows, probe } = layout;
  const farm = rows[family];
  const cottage = address ?? farm.usable[0];
  const call = farm.directedBroadcast!;
  const role = probe.role === 'endpoint'
    ? 'One boot taps back. This is a bridge endpoint on ' + rows.Bridge.prefix + '. Neither bank is a directed broadcast.'
    : probe.role === 'unused' ? 'Only the quilt rustles. The survey leaves this address unused.'
    : probe.owner === 'Bridge' ? 'The bridge crew hear it. This is the directed broadcast on ' + rows.Bridge.prefix + '.'
    : 'This is the directed broadcast for the ' + probe.owner + '. ' + chorus(probe.owner!, probe.address);
  exhibit(ctx, opener, 'The broadcast secret',
    'The tin rooster offers to deliver a secret on the local link. Compare a single cottage with the whole '
      + family + ' farm at ' + farm.prefix + '. Nobody forwards the call to another farm.', {
      'Whisper to one cottage': surprise + ' A single shutter opens at ' + cottage + '. One ' + family.slice(0, -1)
        + ' puts a finger to its lips. This is a unicast address.',
      'Tell the whole farm': chorus(family, call) + ' The last address of this ordinary subnet is its directed broadcast.',
      ['Try ' + probe.address]: probe.address + ' · ' + role,
    });
}

export function addressExhibits(ctx: GuestContext, opener: HTMLElement) {
  exhibit(ctx, opener, 'Maskwell’s address exhibits',
    'Lift a flap to inspect a separate example. You can return to your survey at any time.', {
      'Private Penny’s drawers': 'Penny sorts private addresses into three drawers. RFC 1918 gives her 10.0.0.0/8, '
        + '172.16.0.0/12 and 192.168.0.0/16. She slides back three slips. 127.0.0.0/8 is loopback, '
        + '169.254.0.0/16 is link-local and 100.64.0.0/10 is shared address space. A range alone cannot prove reachability.',
      'The lonely gatepost': 'One inscription, 10.20.0.7/32, names a single address for a host route or loopback. '
        + 'Beside it, 10.20.0.240/31 fits two point-to-point endpoints, 10.20.0.240 and 10.20.0.241. '
        + 'That link has no directed broadcast. The limited broadcast address remains 255.255.255.255.',
      'Slash’s scythe': 'Slash joins 10.20.0.0/26 and 10.20.0.64/26 under one sign. '
        + '10.20.0.0/25 covers exactly these neighbours. A /24 would also advertise the entire upper half of the valley.',
      'The census oven': 'The Badgers count 128 slots in 10.20.0.0/25. Reserve 10.20.0.0 for the network '
        + 'and 10.20.0.127 for directed broadcast. All 126 burrows fit. A 127th needs more ground.',
    });
}

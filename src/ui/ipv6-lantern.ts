// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import sample from '../../content/spec002/exhibits/ipv6-neighbor.json';
import { isPlainShortcut } from './accessibility';
import { neighborEtching } from './ipv6-etching';
import './ipv6-lantern.css';

type Frame = typeof sample.frames[number];

function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = '', cls = '') {
  const el = parent.ownerDocument.createElement(tag);
  el.textContent = text;
  el.className = cls;
  if (tag === 'summary' || tag === 'button') {
    el.onfocus = () => el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }
  parent.append(el);
  return el;
}

function disclosure(parent: HTMLElement, label: string) {
  const details = add(parent, 'details');
  const summary = add(details, 'summary', label);
  // Reveal the unfolded page, unless the player has already moved on.
  details.ontoggle = () => {
    if (details.open && summary === parent.ownerDocument.activeElement)
      details.scrollIntoView({ block: 'start', behavior: 'instant' });
  };
  return details;
}

function reading(parent: HTMLElement, name: string, value: string) {
  const line = add(parent, 'p');
  add(line, 'strong', name + ' ');
  add(line, 'span', value);
}

const etherType = (type: string) => '0x' + type.slice(2).toUpperCase();

function addresses(parent: HTMLElement, title: string, pair: {src: string; dst: string}) {
  add(parent, 'h4', title);
  reading(parent, 'From', pair.src);
  reading(parent, 'To', pair.dst);
}

function printSlip(parent: HTMLElement, step: number, frame: Frame) {
  const { ethernet, ip, icmpv6 } = frame;
  parent.replaceChildren();
  add(parent, 'h3', step + ' / 3 · ' + frame.name);
  const cover = add(parent, 'div', '', 'nd-cover');
  addresses(cover, 'Ethernet · ' + etherType(ethernet.type), ethernet);
  addresses(cover, 'IPv6', ip);
  if (icmpv6) {
    reading(parent, 'Next header', ip.nextHeader + ' · ICMPv6 · Hop limit ' + ip.hopLimit);
    const tag = add(parent, 'div', '', 'nd-tag');
    add(tag, 'h4', 'ICMPv6 · Type ' + icmpv6.type + ' · Code ' + icmpv6.code);
    reading(tag, 'Target', icmpv6.target);
    if (icmpv6.sourceLinkLayer) {
      reading(tag, 'Source MAC', icmpv6.sourceLinkLayer);
    } else if (icmpv6.targetLinkLayer) {
      reading(tag, 'Target MAC', icmpv6.targetLinkLayer);
      const bit = (set: boolean) => set ? '1' : '0';
      add(tag, 'p', 'Router ' + bit(icmpv6.router) + ' · Solicited ' + bit(icmpv6.solicited) + ' · Override ' + bit(icmpv6.override));
    }
  } else if (frame.receipt) {
    const tag = add(parent, 'div', '', 'nd-tag');
    add(tag, 'h4', '✓ Letter received · ' + frame.receipt.observer + ' · Step ' + frame.receipt.step);
  }
  add(parent, 'p', frame.note, 'nd-note');
  add(parent, 'p', sample.boundary, 'nd-boundary');
}

function printKey(parent: HTMLElement, frame: Frame) {
  parent.replaceChildren();
  const repeat = (label: string, mac: string) => {
    const bytes = mac.toUpperCase().split(':').map(pair => pair.split('').join(' ')).join(', ');
    reading(parent, label, mac + ' · ' + bytes);
  };
  add(parent, 'p', 'Each comma separates one byte. Keep the leading zero.');
  repeat('Envelope from', frame.ethernet.src);
  repeat('Envelope to', frame.ethernet.dst);
  if (frame.icmpv6?.sourceLinkLayer) repeat('Source option', frame.icmpv6.sourceLinkLayer);
  if (frame.icmpv6?.targetLinkLayer) repeat('Target option', frame.icmpv6.targetLinkLayer);
  reading(parent, 'MAC', 'Media Access Control. A local address on the Ethernet envelope.');
  reading(parent, 'IPv6', 'Internet Protocol version 6. A double colon stands for omitted groups of zeros.');
  reading(parent, 'ICMPv6', 'Internet Control Message Protocol for IPv6. Types 135 and 136 ask and answer here.');
  reading(parent, 'VLAN', 'Virtual local area network. These three access ports share VLAN ' + sample.vlan + '.');
}

function compare(parent: HTMLElement) {
  for (const card of sample.comparison) {
    const entry = add(parent, 'div', '', 'nd-specimen');
    add(entry, 'strong', card.name + ' · ' + etherType(card.type));
    add(entry, 'p', card.line);
  }
  add(parent, 'p', 'Each four-digit EtherType names the Ethernet payload. IP means Internet Protocol.');
}

function register(parent: HTMLElement, frame: Frame) {
  parent.replaceChildren();
  add(parent, 'h4', 'Neighbor caches · eth0');
  reading(parent, 'Sender’s entry for peer', frame.cache.sender);
  reading(parent, 'Peer’s entry for sender', frame.cache.peer);
  add(parent, 'p', frame.wire === 'solicitation'
    ? 'The sender still needs the peer’s MAC. The peer learned the sender’s MAC from the question. STALE means reachability has yet to be confirmed.'
    : 'Sending the answer moved the peer’s entry to DELAY. The sender received a solicited answer and marked its entry REACHABLE. The trace ends before the timer expires.');
  add(parent, 'h4', 'Quay switch · VLAN ' + sample.vlan);
  add(parent, 'p', 'The empty switch learns a source MAC on p1 from the question.' + (frame.wire === 'solicitation' ? '' : ' The answer adds the peer’s MAC on p2.') +
    ' This model copies multicast to both other ports. The gateway at p3 speaks IPv4 only.');
  add(parent, 'p', 'This recorded peer lookup starts with empty caches and uses no multicast snooping or routed forwarding. RFC 4861 §§4, 7.2–7.3 · RFC 4291 §2.7.1 · RFC 2464 §7.');
}

/** The specimen is a recorded lookup. Leave every dial and unsent answer
 * in the live press in place. It has no dependency on the scoring controller. */
export function showNeighborLantern(bench: HTMLElement, opener: HTMLButtonElement, mode: string) {
  const panel = bench.closest('dialog');
  if (!panel?.open || bench.hidden) return;
  bench.hidden = true;
  const body = add(panel, 'section', '', 'quay-bench nd-lantern');
  body.setAttribute('aria-label', 'IPv6 lantern');
  const header = add(body, 'div', '', 'quay-plate');
  add(header, 'strong', 'IPv6 lantern · Recorded peer lookup · VLAN ' + sample.vlan);
  const back = add(header, 'button', 'Back to press');
  back.type = 'button';
  back.onclick = () => {
    if (!body.isConnected || !panel.open) return;
    body.remove();
    bench.hidden = false;
    opener.focus();
  };

  const station = add(body, 'div', '', 'quay-station');
  const box = add(station, 'div', '', 'quay-controls');
  const dial = add(box, 'div', '', 'nd-dial');
  dial.setAttribute('role', 'group');
  dial.setAttribute('aria-label', 'Choose a recorded frame');
  const buttons = sample.frames.map((frame, i) => {
    const label = String(i + 1);
    const button = add(dial, 'button', frame.dial + ' ');
    button.type = 'button';
    button.setAttribute('aria-keyshortcuts', label);
    add(button, 'kbd', label).setAttribute('aria-hidden', 'true');
    button.onclick = () => select(i);
    return button;
  });
  if (mode !== 'text') {
    neighborEtching(box);
    const names = add(box, 'div', '', 'nd-legend');
    names.setAttribute('aria-hidden', 'true');
    for (const name of ['p1 · Sender', 'p3 · Gateway', 'p2 · Peer']) add(names, 'span', name);
  }
  const signal = add(box, 'div', '', 'nd-signal');
  signal.setAttribute('role', 'status');
  signal.setAttribute('aria-atomic', 'true');
  const page = add(station, 'div', '', 'quay-tidebook');
  const foot = add(body, 'div', '', 'nd-extras');
  compare(disclosure(foot, 'Compare ARP'));
  const states = add(disclosure(foot, 'Caches and ports'), 'div');
  const key = add(disclosure(foot, 'Read octets · key'), 'div');

  function select(index: number) {
    const frame = sample.frames[index]!;
    body.dataset['wire'] = frame.wire;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    signal.replaceChildren();
    add(signal, 'h3', frame.motion);
    add(signal, 'p', frame.voice);
    reading(signal, 'Tap', frame.ingress + ' → ' + frame.egress.join(' + ') + ' · Accepted by ' + frame.acceptedAt);
    add(signal, 'p', 'p1 · Sender, p2 · Peer, p3 · IPv4 gateway.', mode === 'text' ? '' : 'nd-addresses');
    printSlip(page, index + 1, frame);
    register(states, frame);
    printKey(key, frame);
  }

  body.onkeydown = event => {
    if (!isPlainShortcut(event)) return;
    const button = buttons.find(b => b.getAttribute('aria-keyshortcuts') === event.key);
    if (!button) return;
    event.preventDefault();
    button.focus();
    button.click();
  };
  select(0);
  panel.scrollTop = 0;
  buttons[0]!.focus();
}

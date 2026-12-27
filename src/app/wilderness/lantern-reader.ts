// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { addressGroups, appendAddressText } from '../../ui/wilderness/address-groups.ts';
import { lanternFrame, lanternRecording, type LanternEvent, type LanternFrameId } from '../../domain/network/ndp.ts';

const names: Record<string, string> = {
  'arp.ask': 'ARP request · The Seal calls', 'arp.answer': 'ARP reply · N answers',
  rs: 'Router Solicitation · RS', 'ra.reply': 'Router Advertisement · reply',
  'ra.shortHop': 'Router Advertisement · short hop limit', 'ra.noLink': 'Router Advertisement · L clear',
  'ns.dad': 'Neighbor Solicitation · duplicate check', 'ns.lookup': 'Neighbor Solicitation · ordinary lookup',
  'ns.probe': 'Neighbor Solicitation · unicast probe', 'na.answer': 'Neighbor Advertisement · answer',
  'na.duplicate': 'Neighbor Advertisement · occupied address',
};

function frameName(id: LanternFrameId) {
  return names[id] ?? 'Router Advertisement · periodic';
}

const fields: Record<string, string> = {
  ipv4: 'IPv4', ipv6: 'IPv6', icmpv6: 'ICMPv6',
  dst: 'Destination', src: 'Source', etherType: 'EtherType', padBytes: 'Padding · octets',
  sha: 'Sender hardware address', spa: 'Sender protocol address', tha: 'Target hardware address',
  tpa: 'Target protocol address', hlen: 'Hardware length', plen: 'Protocol length',
  checksumHex: 'Checksum · hex', unitsOf8: 'Length · units of 8 octets', curHopLimit: 'Current hop limit',
  lifetimeS: 'Lifetime · s', routerLifetimeS: 'Router lifetime · s', payloadLength: 'Payload length · octets',
  validS: 'Valid lifetime · s', preferredS: 'Preferred lifetime · s', oRedundant: 'O redundant',
  M: 'M · managed', L: 'L · on link', A: 'A · autonomous', R: 'R · router', S: 'S · solicited',
  retransTimerMs: 'Retransmission timer · ms', reachableTimeMs: 'Reachable time · ms',
  ip: 'IP address', mac: 'MAC address', vrf: 'VRF', low24Hex: 'Last 24 bits · hex', low32Hex: 'Last 32 bits · hex',
};

const events: Record<LanternEvent['type'], string> = {
  'authoring.refused': 'Trial unavailable', 'authoring.checked': 'Trial ready',
  'frame.observed': 'Frame captured', 'comparison.recording': 'Other recording kept separately',
  'comparison.visible': 'Two local replies', 'friends.joined': 'Nadia joins the Seal',
  'teaching.checked': 'Prediction checked', 'local.send': 'Local frame sent · delivery unverified',
  'ra.accepted': 'H accepts the router advertisement', 'arp.learned': 'ARP cache updated',
  'neighbor.incomplete': 'Awaiting a local address', 'group.derived': 'Listening group selected',
  'ns.ignored': 'D hears a different full target', 'neighbor.confirmed': 'N confirmed in the cache',
  'slaac.tentative': 'Provisional address sewn', 'group.joined': 'H joins a multicast group',
  'dad.waiting': 'Duplicate check running', 'dad.duplicate': 'Address already in use',
  'dad.passed': 'Final wait over · address usable', 'address.checked': 'Address state checked',
  'default.updated': 'Default router table', 'prefix.observed': 'Prefix and address',
  'dhcpv6.indicated': 'DHCPv6 signal', 'flags.checked': 'Flag prediction checked',
  'guard.ingress': 'Switch receives a frame', 'guard.decided': 'Switch decision',
  'client.observation': 'Host decision', 'prediction.checked': 'Guard prediction checked',
  'listener.report': 'Listener report', 'switch.membership': 'Switch listener table',
  'data.egress': 'Data forwarded', 'membership.checked': 'Membership prediction checked',
  'card.shown': 'Neighbor card', 'cache.changed': 'Cache state changed', 'probe.sent': 'Unicast probe',
  'cache.removed': 'Mapping removed', 'upper.confirmed': 'Upper layer confirmed progress',
  'cache.checked': 'Cache prediction checked',
};

export function lanternReader(doc: Document) {
  function tag<K extends keyof HTMLElementTagNameMap>(kind: K, text = '', style = ''): HTMLElementTagNameMap[K] {
    const element = doc.createElement(kind);
    if (text && (kind === 'p' || kind === 'li' || kind === 'dt')) {
      // Each legend line is one flex item beside its marker.
      const line = kind === 'li' ? tag('span') : element;
      if (line !== element) element.append(line);
      const groups = appendAddressText(line, text);
      // A paragraph cannot contain details. Give inline clues a native
      // button and keep their expanded spelling next to the clue.
      for (const { expanded, literal } of groups) {
        if (kind === 'li' || !expanded || !literal.includes('::')) continue;
        const full = tag('code');
        appendAddressText(full, expanded);
        full.hidden = true;
        const toggle = button('Expand ::', () => {
          full.hidden = !full.hidden;
          toggle.setAttribute('aria-expanded', String(!full.hidden));
        });
        toggle.setAttribute('aria-label', 'Expand :: (double colon) in this clue');
        toggle.setAttribute('aria-expanded', 'false');
        element.append(' ', toggle, ' ', full);
      }
    } else if (text) element.textContent = text;
    if (style) element.className = style;
    return element;
  }
  function button(label: string, act: () => void) {
    const item = tag('button', label);
    item.type = 'button';
    item.onclick = act;
    return item;
  }
  function fold(title: string, ...content: HTMLElement[]) {
    const box = tag('details');
    box.append(tag('summary', title), ...content);
    return box;
  }

  function expansion(literal: string, field: string) {
    const expanded = literal.includes('::') && addressGroups(literal)?.expanded;
    if (!expanded) return null;
    const full = tag('code');
    appendAddressText(full, expanded);
    const details = fold('Expand ::', full);
    details.firstElementChild!.setAttribute('aria-label', 'Expand :: (double colon) for ' + field);
    return details;
  }

  function value(raw: unknown, field: string) {
    const text = raw == null ? 'None' : raw === true ? 'Yes' : raw === false ? 'No' : String(raw);
    const code = tag('code');
    appendAddressText(code, text);
    const details = expansion(text, field);
    if (!details) return code;
    const container = tag('div', '', 'w21-address');
    container.append(code, details);
    return container;
  }

  /** Walk the typed capture including nested options in model order. Keep
   * repeated list entries distinct and expose empty arrays such as DAD options. */
  function rows(record: object) {
    const list = tag('dl', '', 'w21-fields');
    function append(path: string, key: string, item: unknown) {
      if (Array.isArray(item) && item.length) {
        item.forEach((entry, i) => append(path + ' ' + (i + 1), key + '.' + i, entry));
      } else if (item && typeof item === 'object' && !Array.isArray(item)) {
        for (const [name, child] of Object.entries(item)) {
          const clean = name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/ Ms$/, ' · ms');
          const label = name === 'O' ? ('S' in item ? 'O · override' : 'O · other')
            : fields[name] ?? clean[0]!.toUpperCase() + clean.slice(1);
          append(path ? path + ' / ' + label : label, key ? key + '.' + name : name, child);
        }
      } else {
        const term = tag('dt', path), data = tag('dd');
        data.dataset['field'] = key;
        const display = item === 'spec007:O21' ? 'O21' : item;
        data.append(value(Array.isArray(display) ? 'None' : display, path));
        list.append(term, data);
      }
    }
    append('', '', record);
    return list;
  }

  function capture(id: LanternFrameId) {
    const frame = lanternFrame(id);
    const box = fold(frameName(id) + ' · ' + frame.octets + ' octets', tag('h4', 'Ethernet'), rows(frame.ethernet));
    box.dataset['frame'] = id;
    if ('arp' in frame) box.append(tag('h4', 'ARP'), rows(frame.arp));
    else {
      box.append(tag('h4', 'IPv6'), rows(frame.ipv6), tag('h4', 'ICMPv6'), rows(frame.icmpv6));
      if (frame.icmpv6.type === 135) {
        box.append(tag('p', frame.icmpv6.options.length ? 'Option 1 carries the source MAC address.'
          : 'No source link address option. The duplicate check uses the unspecified source.'));
      }
      box.append(fold('Checksum input · outside the frame', tag('code', frame.pseudoHeaderHex)));
    }
    box.append(tag('h4', 'Frame check sequence · hex'), tag('code', frame.fcsHex),
      fold('Complete frame · hex in capture order', tag('code', frame.frameHex)));
    return box;
  }

  function compare() {
    const pair = tag('div', '', 'w21-pair');
    for (const [label, ids] of [
      ['The Seal · IPv4', ['arp.ask', 'arp.answer']],
      ['Nadia · IPv6', ['ns.lookup', 'na.answer']],
    ] as const) {
      const column = tag('section');
      column.append(tag('h4', label), ...ids.map(capture));
      pair.append(column);
    }
    return pair;
  }

  function eventName(step: LanternEvent) {
    return step.atMs + ' ms · ' + (step.type === 'frame.observed' ? frameName(step.frame) : events[step.type]);
  }
  function eventView(step: LanternEvent) {
    const item = tag('section');
    item.dataset['event'] = step.type;
    item.append(tag('h3', eventName(step)));
    if ('frame' in step) {
      const details = capture(step.frame);
      details.open = true;
      item.append(details);
    }
    if (step.type === 'comparison.recording') {
      const tape = fold('Inspect the alternate recording · H stays unchanged');
      for (const entry of lanternRecording(step.recording)) {
        tape.append(tag('h4', entry.atMs + ' ms'), capture(entry.frame));
      }
      item.append(tape);
    }
    if (step.type === 'comparison.visible') item.append(compare());
    const { type: _type, atMs: _time, ...data } = step;
    if (Object.keys(data).length) item.append(rows(data));
    return item;
  }
  return { tag, button, fold, value, expansion, rows, capture, compare, eventName, eventView };
}

export type LanternReader = ReturnType<typeof lanternReader>;

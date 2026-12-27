// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { families, farms, valleyAllocation, type Farm, type Fence, type FenceRejection,
  type Layout, type Plan } from '../../domain/network/fences.ts';
import { parseIpv4Prefix } from '../../domain/network/ipv4.ts';
import { addressReading, createPacketConsole } from '../../ui/wilderness/console.ts';

export interface SurveyDraft {
  fences: Plan;
  selected: Fence;
  unused: string;
  family: Farm;
  door: string;
  bell: string;
  ends: string;
  broadcast: string;
}

export const ip = (end: number) => '10.20.0.' + end;
export const expand = (text: string) => /^\.?\d+$/.test(text.trim()) ? '10.20.0.' + text.trim().replace(/^\./, '') : text;
export const claims = (text: string) => text.trim() ? text.split(/[,\n]/).map(part => part.trim()).filter(Boolean) : [];

export function refusal(event: FenceRejection) {
  const field = event.field.startsWith('fences.') ? event.field.slice(7)
    : event.field.startsWith('unused') ? 'Fallow quilt' : 'Cottage';
  switch (event.reason) {
    case 'overlap': return `The ${field} fence crosses the ${event.withFamily} fence at ${event.intersection}. Move one whole plot.`;
    case 'host-bits-set': return `${field} needs a boundary every ${event.blockSize} addresses. This peg is inside ${event.containing}.`;
    case 'outside-parent': return `${field} runs outside ${event.parent}. Keep both ends in the valley.`;
    case 'point-to-point-only': return `${field} needs a LAN. Only a point-to-point crossing can use both addresses of a /31.`;
    case 'insufficient-capacity': return `${field} needs ${event.need} places. This fence has room for ${event.capacity}. Try a shorter prefix.`;
    case 'missing-fence': return `${field} still needs a fence with room for ${event.need}.`;
    case 'noncontiguous-mask': return `${field} has a gap in mask ${event.mask}. Keep all the one bits together on the left.`;
    case 'invalid-family': return 'Keep the four farms and the bridge separate. Choose a farm for the cottage.';
    case 'missing-addresses': case 'extra-addresses': case 'different-addresses':
      return [event.missing && 'The quilt misses ' + event.missing.join(', ') + '.',
        event.extra && 'Already fenced land was marked fallow at ' + event.extra.join(', ') + '.'].filter(Boolean).join(' ');
    case 'network': case 'directed-broadcast': case 'outside': {
      const cause = { network: 'That peg names the network.', outside: 'The cottage falls outside its family’s fence.',
        'directed-broadcast': 'The rooster woke the whole farm! That address is its directed broadcast.' }[event.reason];
      return cause + ' Choose a cottage from ' + event.usable.join(' to ') + '.';
    }
    case 'incorrect-broadcast': return `The weathercock points to ${event.actual}. The last address in this farm reaches the whole subnet.`;
    case 'incorrect-endpoints': return `Both banks need boots. The /31 uses ${event.actual.join(' and ')} as endpoints.`;
    case 'no-directed-broadcast': return 'Both addresses belong to the two ends of this point-to-point /31. It has no directed broadcast.';
    case 'incorrect-pair': return `The trial uses the first pair of your own bridge, ${event.actual}.`;
    case 'missing-proof': return `Test both ends of ${event.actual.prefix} before raising the bridge.`;
    default: return field === 'Cottage' ? 'Choose a decimal IPv4 address for the cottage.'
      : field + ' needs an IPv4 network with a slash length or a dotted netmask.';
  }
}

function tools(doc: Document) {
  function node<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') {
    const el = doc.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }
  function button(label: string, press: () => void) {
    const b = node('button', label);
    b.type = 'button';
    b.onclick = press;
    return b;
  }
  function label(text: string, field: HTMLElement) {
    const wrap = node('label', text);
    wrap.append(field);
    return wrap;
  }
  function entry(value: string, set: (text: string) => void) {
    const input = node('input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.maxLength = 80;
    input.value = value;
    input.oninput = () => set(input.value);
    return input;
  }
  function form(submit: () => void, caption: string) {
    const sheet = node('form', '', 'nq-survey');
    sheet.onsubmit = e => { e.preventDefault(); if (sheet.isConnected) submit(); };
    const send = node('button', caption);
    send.type = 'submit';
    return { sheet, send };
  }
  function number(value: string) {
    const el = node('span', '', 'nq-survey-ip');
    for (const group of value.split(/(?<=\.)|(?=\/)/)) {
      if (el.childNodes.length) el.append(node('wbr'));
      el.append(group);
    }
    return el;
  }
  return { node, button, label, entry, form, number };
}

export function readings(doc: Document, layout: Layout) {
  const { node, number } = tools(doc);
  const sheet = node('section', '', 'nq-survey');
  const table = node('table');
  table.setAttribute('role', 'table');
  table.createCaption().textContent = 'Maskwell’s survey of 10.20.0.0/24';
  const head = table.createTHead(), body = table.createTBody();
  head.setAttribute('role', 'rowgroup');
  body.setAttribute('role', 'rowgroup');
  const titles = head.insertRow();
  titles.setAttribute('role', 'row');
  const columns = ['Plot', 'Network', 'Mask', 'Usable addresses', 'Capacity', 'Directed broadcast'];
  for (const name of columns) {
    const th = node('th', name);
    th.scope = 'col';
    th.setAttribute('role', 'columnheader');
    titles.append(th);
  }
  const addresses = new Set(['10.20.0.0/24', layout.probe.address, ...layout.unused]);
  for (const name of families) {
    const row = body.insertRow();
    row.setAttribute('role', 'row');
    const th = node('th', name);
    th.scope = 'row';
    th.setAttribute('role', 'rowheader');
    row.append(th);
    const { prefix, mask, usable, capacity, directedBroadcast } = layout.rows[name];
    const fields = [[prefix], [mask], usable, [String(capacity)], [directedBroadcast ?? 'None']];
    for (const [i, values] of fields.entries()) {
      const td = row.insertCell();
      td.setAttribute('role', 'cell');
      const column = node('span', columns[i + 1], 'nq-survey-column');
      column.setAttribute('aria-hidden', 'true');
      td.append(column);
      for (const [j, text] of values.entries()) {
        if (j) td.append(' to ');
        if (text.includes('.')) { addresses.add(text); td.append(number(text)); }
        else td.append(text);
      }
    }
  }
  const spare = node('p', 'Fallow land · ');
  if (!layout.unused.length) spare.append('None');
  layout.unused.forEach((block, i) => { if (i) spare.append(', '); spare.append(number(block)); });
  const { address, role, owner } = layout.probe;
  const probe = node('p');
  probe.append(number(address), ' · ', owner ? owner + ' ' : '', role.replace('-', ' '));
  const groups = node('details');
  groups.append(node('summary', 'Read address groups'));
  for (const address of addresses) {
    const line = node('p');
    line.append(number(address), ' · ' + addressReading(address));
    groups.append(line);
  }
  sheet.append(table, spare, probe, groups);
  return sheet;
}

export function fenceDesk(doc: Document, draft: SurveyDraft, submit: () => void) {
  const { node, button, label, entry, form, number } = tools(doc);
  const { sheet, send } = form(submit, 'Raise fences');
  const ruler = node('div', '', 'nq-survey-ruler');
  ruler.append(node('span', '10.20.0.0'), node('span', '.64'), node('span', '.128'), node('span', '.192'), node('span', '.255'));
  const plots = node('div', '', 'nq-survey-plots');
  const tracks = valleyAllocation.links.map(({ name, need }) => {
    const b = button('', () => { draft.selected = name; refresh(); });
    const track = node('span', '', 'nq-survey-track');
    track.setAttribute('aria-hidden', 'true');
    const range = node('span');
    b.append(node('strong', name + ' · ' + need), range, track);
    plots.append(b);
    return { name, b, track, range };
  });
  const edit = entry('', raw => { draft.fences[draft.selected] = raw; refresh(); });
  const size = node('select');
  for (let p = 24; p <= 32; p++) size.add(new Option('/' + p + ' · ' + 2 ** (32 - p) + ' total', String(p)));
  const current = node('p');
  current.setAttribute('role', 'status');
  const controls = node('div', '', 'nq-survey-controls');
  const previous = button('Previous plot', () => move(-1));
  const next = button('Next plot', () => move(1));
  function refresh() {
    const selected = draft.selected;
    for (const { name, b, track, range } of tracks) {
      b.setAttribute('aria-pressed', String(name === selected));
      const raw = draft.fences[name];
      const block = parseIpv4Prefix(raw, 'interface');
      const inside = block.outcome === 'accepted' && block.length >= 24 && block.address.startsWith('10.20.0.');
      const start = inside ? block.octets[3] : 0;
      const width = inside ? 2 ** (32 - block.length) : 0;
      track.style.setProperty('--offset', start / 256 * 100 + '%');
      track.style.setProperty('--extent', width / 256 * 100 + '%');
      range.replaceChildren(number(raw || 'Unfenced'));
      if (name !== selected) continue;
      if (edit.value !== raw) edit.value = raw;
      size.value = inside ? String(block.length) : '';
      previous.disabled = next.disabled = !inside || block.length === 24;
      current.textContent = inside ? `${name} · pegs .${start} to .${start + width - 1} · ${width} total addresses`
        : name + ' · Enter a network in 10.20.0.0/24.';
    }
  }
  function move(direction: number) {
    const block = parseIpv4Prefix(draft.fences[draft.selected], 'interface');
    const last = block.outcome === 'accepted' ? block.octets[3] : 0;
    const length = Number(size.value || 24);
    const width = 2 ** (32 - length);
    const start = direction === 0 ? Math.floor(last / width)
      : direction < 0 ? Math.ceil(last / width) - 1 : Math.floor(last / width) + 1;
    draft.fences[draft.selected] = ip((start * width + 256) % 256) + '/' + length;
    refresh();
  }
  size.onchange = () => move(0);
  controls.append(label('Network or dotted mask', edit), label('Prefix length', size), previous, next);
  const guide = node('details');
  guide.append(node('summary', 'How the pegs work'),
    node('p', 'Select a fence. Step a whole plot left or right, or type its network and slash length. A mask like 255.255.255.192 can follow a space instead.'),
    node('p', 'Each step wraps at the valley edge. A /26 holds 64 addresses and starts at a multiple of 64. An ordinary farm reserves the first for the network and the last for broadcast.'));
  sheet.append(node('p', 'Choose a fence and move it along the hillside. Each family needs its own space for the number of cottages shown. The bridge needs two ends.'),
    ruler, plots, current, controls, send, guide);
  refresh();
  return sheet;
}

export function quiltDesk(doc: Document, draft: SurveyDraft, layout: Layout, submit: () => void) {
  const { node, button, label, form } = tools(doc);
  const { sheet, send } = form(submit, 'Lay the quilt');
  const bridge = layout.rows.Bridge.prefix;
  const start = Number(bridge.split('/')[0]!.split('.').at(-1));
  const first = start - start % 16;
  const last = start + 2 ** (32 - Number(bridge.split('/')[1])) - 1;
  const board = node('div', '', 'nq-survey-quilt');
  const text = node('textarea');
  text.rows = 2;
  text.maxLength = 4096;
  text.spellcheck = false;
  text.value = draft.unused;
  const message = node('p');
  message.setAttribute('role', 'status');
  function marked() {
    const addresses = new Set<number>();
    for (const claim of claims(text.value)) {
      const parsed = parseIpv4Prefix(claim);
      if (parsed.outcome !== 'accepted' || parsed.length < 28 || !parsed.address.startsWith('10.20.0.')
        || parsed.octets[3] < first || parsed.octets[3] >= first + 16) return null;
      for (let i = 0; i <= parsed.last - parsed.first; i++) addresses.add(parsed.octets[3] + i);
    }
    return addresses;
  }
  function toggle(n: number) {
    const picked = marked();
    if (!picked) { text.focus(); return; }
    const remove = picked.has(n) && picked.has(n + 1);
    for (const addr of [n, n + 1]) { if (remove) picked.delete(addr); else picked.add(addr); }
    const prefixes = [];
    for (let i = first; i < first + 16; i += 2) {
      if (picked.has(i) && picked.has(i + 1)) prefixes.push(ip(i) + '/31');
      else if (picked.has(i) || picked.has(i + 1)) prefixes.push(ip(picked.has(i) ? i : i + 1) + '/32');
    }
    text.value = prefixes.join(', ');
    refresh();
  }
  const pairs = Array.from({ length: 8 }, (_, i) => {
    const n = first + i * 2;
    const b = button(`.${n}–.${n + 1}`, () => toggle(n));
    board.append(b);
    return { n, b };
  });
  function refresh() {
    draft.unused = text.value;
    const set = marked();
    message.textContent = set ? set.size + ' addresses marked fallow.'
      : 'Check the written prefixes before choosing pairs. Each must fit this last field.';
    for (const { n, b } of pairs) {
      const count = Number(set?.has(n) ?? false) + Number(set?.has(n + 1) ?? false);
      b.setAttribute('aria-pressed', ['false', 'mixed', 'true'][count]!);
    }
  }
  text.oninput = refresh;
  sheet.append(node('p', `Four farms leave one field, ${ip(first)}/28. The bridge spans .${start} through .${last}. Mark every pair that stays unused, or leave all clear if none remain.`),
    board, message, label('Unused prefixes, separated by commas or lines', text),
    button('Clear marks', () => { text.value = ''; refresh(); }), send);
  refresh();
  return sheet;
}

export function cottageDesk(doc: Document, draft: SurveyDraft, layout: Layout, submit: () => void) {
  const { node, label, entry, form } = tools(doc);
  const { sheet, send } = form(submit, 'Ring the weathercock');
  const family = node('select');
  for (const name of farms) family.add(new Option(name, name));
  family.value = draft.family;
  const sign = node('p');
  sign.setAttribute('role', 'status');
  function refresh() {
    draft.family = family.value as Farm;
    sign.textContent = 'The ' + draft.family + ' live inside ' + layout.rows[draft.family].prefix + '.';
  }
  family.onchange = refresh;
  const inputs = node('div', '', 'nq-survey-controls');
  const host = entry(draft.door, value => { draft.door = value; });
  const broadcast = entry(draft.bell, value => { draft.bell = value; });
  inputs.append(label('Family', family), label('Cottage address', host), label('Directed broadcast', broadcast));
  sheet.append(node('p', 'Choose one home and one address for the rooster’s call to the entire farm. Enter a full IPv4 address or just the last number after 10.20.0.'),
    sign, inputs, send);
  refresh();
  return sheet;
}

export function bridgeDesk(doc: Document, draft: SurveyDraft, layout: Layout, submit: () => void) {
  const anchor = Number(layout.rows.Bridge.prefix.split('/')[0]!.split('.').at(-1));
  const west = ip(anchor), east = ip(anchor + 1);
  const panel = createPacketConsole(doc, { title: 'Two banks, one crossing', prediction: {
    prompt: `Your bridge is ${layout.rows.Bridge.prefix}. Try its first pair as a separate point-to-point ${west}/31. No extra land is taken.`,
    fields: [
      { id: 'ends', label: 'Which addresses can hold an endpoint?', initial: draft.ends,
        choices: [{ value: 'west', label: west + ' only' }, { value: 'both', label: west + ' and ' + east },
          { value: 'east', label: east + ' only' }] },
      { id: 'broadcast', label: 'Directed broadcast on the /31', initial: draft.broadcast,
        choices: [{ value: 'west', label: west }, { value: 'east', label: east }, { value: 'none', label: 'None' }] },
    ],
    sendLabel: 'Test the bridge', onSend(answers) {
      draft.ends = answers['ends']!;
      draft.broadcast = answers['broadcast']!;
      submit();
    },
  } });
  panel.element.onchange = event => {
    const field = event.target;
    if (field instanceof HTMLInputElement && (field.name === 'ends' || field.name === 'broadcast')) {
      draft[field.name] = field.value;
    }
  };
  return { panel, west, east };
}

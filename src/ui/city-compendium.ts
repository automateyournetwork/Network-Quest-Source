// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import world from '../../content/spec001/world.json';
import { residents, meeting, residentPage, type CityCompanions, type CompanionAction } from '../state/city-companions';
import { mothId } from '../state/party-roster';
import { station } from '../state/city-walk';
import type { CampaignState } from '../state/types';
import { cityKey } from './city-passages';
import { containWindowTab, isEditingControl, isPlainShortcut } from './accessibility';
import { addCameo } from './resident-portraits';
import { cityPlates, type PlateContext } from './city-plate-readings';
import { showPlates } from './city-plates';
import { benchParts } from './exchange-instruments';
import './city-compendium.css';

const nameOf = (id: string) => residents.find(person => person.id === id)?.name
  ?? world.characters.find(person => person.id === id)?.name ?? id;
const short = (id: string) => id.replace(/^spec002:/, '');
type Page = ReturnType<typeof residentPage>;
type Reader = 'solo' | 'aligned' | 'pair' | 'mark';

function part<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = '', cls = '') {
  const node = parent.ownerDocument.createElement(tag);
  if (cls) node.className = cls;
  node.textContent = text;
  parent.append(node);
  return node;
}

function command(parent: HTMLElement, label: string, key: string, use: () => void) {
  const button = part(parent, 'button', label);
  button.type = 'button';
  cityKey(button, key);
  button.onclick = use;
  return button;
}

function dial(parent: HTMLElement, label: string) {
  const holder = part(parent, 'label', label, 'register-dial');
  const select = part(holder, 'select');
  select.setAttribute('aria-label', label);
  return select;
}

function record(parent: HTMLElement, title: string, columns: string[], rows: string[][]) {
  const table = part(parent, 'table');
  part(table, 'caption', title);
  const header = part(part(table, 'thead'), 'tr');
  for (const column of columns) part(header, 'th', column).scope = 'col';
  const body = part(table, 'tbody');
  for (const row of rows) {
    const line = part(body, 'tr');
    part(line, 'th', row[0]!).scope = 'row';
    for (const [i, value] of row.slice(1).entries()) {
      const cell = part(line, 'td');
      part(cell, 'span', columns[i + 1], 'register-field').setAttribute('aria-hidden', 'true');
      cell.append(value);
    }
  }
}

function mappingDetails(parent: HTMLElement, row: Page['evidence']['mappings'][number]) {
  const { station, card, e, holder, filed } = row;
  part(parent, 'p', card.name + ' · ' + (filed ? 'Filed' : 'Observed') + ' · attempt ' + e.attempt + ' · tick ' + e.tick);
  part(parent, 'p', 'Sender · eth0 · ' + station.address + ' → ' + station.mac, 'register-entry');
  part(parent, 'p', 'Letter to ' + card.destinationIp + '. Accepted at the ' + holder
    + (holder === 'gateway' ? '. Onward delivery unknown.' : '.'));
}

/** Both readings use the very same captured rows. The companions change their arrangement. */
function unfold(parent: HTMLElement, page: Page, moth: boolean, reader: Reader) {
  const { other, mappings, peer, transfer } = page.evidence;
  const move = reader === 'mark' ? page.evidence.bookmarkPages : page.evidence.move;
  if (moth && move) {
    const { e, before, after } = move;
    const key = (row: typeof before[number]) => row.vid + ' · ' + row.mac;
    const value = (row: typeof before[number]) => short(row.portId) + ' · ' + (row.lastSeenTick ?? 'static');
    part(parent, 'h3', reader === 'aligned' ? 'Rows aligned by VLAN and MAC' : reader === 'mark' ? 'Bookmarked tables' : 'B changes platforms');
    if (e.stale) part(parent, 'p', 'History · stale · ' + e.staleReason + '. For comparison only.', 'register-ink');
    part(parent, 'p', 'Exchange · attempt ' + e.attempt + ' · tick ' + e.tick + ' · source ' + String(e.fields['source'])
      + ' arrived on ' + short(String(e.fields['ingressPortId'])) + ' in VLAN 10.');
    if (reader === 'aligned') {
      const aligned = after.map(now => {
        const prior = before.find(row => key(row) === key(now));
        return [key(now), prior ? value(prior) : 'Absent', value(now), prior?.portId === now.portId ? 'Same port' : 'Moved'];
      });
      record(parent, 'Aligned register · port and last seen tick', ['VLAN · MAC', 'Before', 'After', 'Change'], aligned);
    } else {
      for (const [title, rows] of [['Before', before], ['After', after]] as const) {
        record(parent, title + ' · bridge register', ['VLAN · MAC', 'Port', 'Last seen tick'],
          rows.map(row => [key(row), short(row.portId), String(row.lastSeenTick ?? 'static')]));
      }
    }
    if (other && !e.stale) part(parent, 'p', 'Tick ' + other.tick + ' · observed copy for that MAC in VLAN 20 on p3.');
  } else if (!moth && reader === 'pair' && peer && transfer) {
    const rows = [peer, transfer];
    record(parent, 'Sender’s neighbours · eth0', ['Field', peer.card.name, transfer.card.name], [
      ['Attempt · tick', ...rows.map(r => r.e.attempt + ' · ' + r.e.tick)],
      ['Local IPv4', ...rows.map(r => r.station.address)],
      ['Envelope MAC', ...rows.map(r => r.station.mac)],
      ['Letter IPv4', ...rows.map(r => r.card.destinationIp)],
      ['Receipt', ...rows.map(r => r.holder)],
    ]);
    part(parent, 'p', 'Both receipts are local. The gateway handoff leaves onward delivery unknown.');
  } else if (!moth) {
    part(parent, 'h3', 'Observed neighbours');
    for (const row of mappings) mappingDetails(part(parent, 'section', '', 'register-slip'), row);
  }
  const addresses = moth && move ? [...move.before, ...move.after].map(row => row.mac) : mappings.map(row => row.station.mac);
  const pronunciation = benchParts(parent.ownerDocument).octets(addresses);
  if (!moth) part(pronunciation, 'p', 'ARP means Address Resolution Protocol. The sender’s cache pairs each local neighbour’s IPv4 address with a MAC on that interface.');
  parent.append(pronunciation);
}

/** One in-world book per mounted room. Closing it leaves the selected instrument,
 * target, unplayed steps and current verb exactly where the player put them. */
export function mountCityCompendium(host: HTMLElement, port: CityCompanions, view: { mode: string }, plates: PlateContext) {
  const room = host.querySelector<HTMLElement>('.iron-room')!;
  const rail = room.querySelector<HTMLElement>('.canopy-commands')!;
  const opener = part(rail, 'button', '', 'canopy-command register-open');
  opener.type = 'button';
  opener.setAttribute('aria-label', 'Compendium');
  opener.setAttribute('aria-haspopup', 'dialog');
  opener.textContent = 'Compendium';
  opener.setAttribute('aria-keyshortcuts', 'C');
  const book = part(room, 'dialog', '', 'city-compendium');
  book.setAttribute('aria-label', 'Compendium');
  const bar = part(book, 'header');
  const heading = part(bar, 'h2', 'Compendium');
  const count = part(bar, 'span');
  const turn = command(bar, '', 'P', () => {
    if (!book.open || !book.isConnected) return;
    const state = port.read();
    if (!state) { book.close(); return; }
    if (leaves.hidden) {
      const roomId = state.episodes.spec002.activeRun.roomId;
      label.textContent = 'Residents';
      turn.setAttribute('aria-expanded', 'true');
      spread.hidden = status.hidden = true;
      leaves.hidden = false;
      showPlates(leaves, short(roomId), station(roomId).name, cityPlates(state, plates), view.mode !== 'text');
    } else {
      residentsPage();
      turn.focus({ preventScroll: true });
    }
    book.scrollTop = 0;
  });
  const label = part(turn, 'strong', 'Instrument plates');
  turn.prepend(label);
  turn.setAttribute('aria-expanded', 'false');
  const close = command(bar, 'Close', 'Esc', () => book.close());
  close.autofocus = true;
  close.setAttribute('aria-keyshortcuts', 'Escape');
  const spread = part(book, 'div', '', 'register-spread');
  const left = part(spread, 'section', '', 'register-person');
  const select = dial(left, 'Resident');
  const entry = part(left, 'div');
  const right = part(spread, 'section', '', 'register-work');
  const status = part(book, 'div', '', 'register-status');
  status.setAttribute('role', 'status');
  const leaves = part(book, 'div', '', 'plate-leaves');
  function residentsPage() {
    label.textContent = 'Instrument plates';
    turn.setAttribute('aria-expanded', 'false');
    spread.hidden = status.hidden = false;
    leaves.hidden = true;
    leaves.replaceChildren();
  }

  let personId = '', partyId = '', receipt = '';
  let reader: Reader | null = null;
  function perform(action: CompanionAction, message: string, focus: string) {
    if (!book.open || !book.isConnected) return;
    if (!port.act(action)) { status.textContent = 'That page changed. Open the book again.'; return; }
    if (action.kind === 'invite') partyId = action.id;
    reader = null;
    render(message, focus);
  }

  function party(state: CampaignState) {
    const active = state.player.activeAllyIds;
    const roster = [...state.player.recruits, ...state.episodes.spec002.activeRun.recruits];
    const heading = part(right, 'h3', 'Party · ' + active.length + ' of 2');
    heading.tabIndex = -1;
    if (!roster.length) {
      part(right, 'p', 'Two places by your side. City recruits and old friends share them.');
      return;
    }
    part(right, 'p', active.length ? 'Travelling with ' + active.map(nameOf).join(' and ') + '.' : 'Travelling alone.');
    const controls = part(right, 'div', '', 'register-handles');
    const choice = dial(controls, 'Companion');
    for (const member of roster) part(choice, 'option', nameOf(member.characterId)).value = member.characterId;
    choice.value = roster.find(r => r.characterId === (partyId || personId))?.characterId ?? active[0] ?? roster[0]!.characterId;
    partyId = choice.value;
    choice.onchange = () => { partyId = choice.value; reader = null; render('', 'party'); };
    const resting = !active.some(key => key === partyId);
    if (resting && active.length === 2) {
      part(right, 'p', 'Choose a travelling ally to rest first. Both places are taken.');
      return;
    }
    const id = partyId, name = nameOf(id);
    command(controls, (resting ? 'Travel with ' : 'Rest ') + name, 'A',
      () => perform({ kind: resting ? 'travel' : 'rest', id }, name + (resting ? ' joins you.' : ' is resting.'), 'A'));
  }

  function field(page: Page) {
    const moth = personId === mothId;
    const { evidence, member, active } = page;
    const { move, mappings, annotated, bookmarked, bells, peer, other, transfer } = evidence;
    const id = personId, name = nameOf(id);
    part(right, 'h3', moth ? 'Silk bookmarks' : 'The tide book');
    const handles = part(right, 'div', '', 'register-handles');
    if (page.invite) command(handles, 'Invite ' + name, 'I',
      () => perform({ kind: 'invite', id }, name + ' joined your party. Choose Travel with to take them along.', 'A'));
    if (page.upgrade) command(handles, 'Upgrade ' + name, 'G',
      () => perform({ kind: 'upgrade', id }, name + ' learned ' + (moth ? 'Align rows.' : 'Compare neighbours.'), 'D'));
    if (member) {
      const ability = moth ? 'Bookmark tables' : 'Annotate mapping';
      part(right, 'p', name + ' · level ' + member.level + (active ? ' · travelling' : ' · resting'));
      if (!active) part(right, 'p', 'Travel with ' + name + ' to use ' + ability + '.');
      if (active && moth && move && !bookmarked) command(handles, ability, 'B',
        () => perform({ kind: 'bookmark', id }, 'Both snapshots bookmarked.', 'S'));
      if (active && !moth && mappings.length) {
        const slips = dial(handles, 'Observed mapping');
        for (const row of mappings) part(slips, 'option', row.card.name + ' · attempt ' + row.e.attempt).value = row.e.id;
        slips.value = mappings.find(row => row.e.id === receipt)?.e.id ?? mappings.at(-1)!.e.id;
        slips.onchange = () => { receipt = slips.value; };
        command(handles, ability, 'B', () => perform({ kind: 'annotate', id, observationId: slips.value },
          'The Seal marked the local handoff.', 'S'));
      }
    }
    if (moth && move && bookmarked) part(right, 'p', 'Two silk threads · before and after tick ' + move.e.tick
      + ' · attempt ' + move.e.attempt + '.', 'register-ink');
    if (!moth && annotated) {
      const note = part(right, 'div', '', 'register-ink');
      part(note, 'strong', 'Seal’s annotation');
      mappingDetails(note, annotated);
    }
    const old = evidence.oldMark(id);
    if (old) part(right, 'p', 'Earlier ' + (moth ? 'bookmark' : 'annotation') + ' · attempt ' + old.attempt
      + ' · stale. Read history in the notebook. Take a new reading to mark it here.');
    if (moth) {
      if (!move) part(right, 'p', 'At C03, Use the Clock & register. Slide in B changes platforms and step twice to catch a moved entry.');
      else if (!other && member?.level !== 2) part(right, 'p', 'For the second stitch, step through the last page of B changes platforms. Follow the same MAC in VLAN 20.');
      if (bells < 3) part(right, 'p', 'For the Hall, ring all three live letter bells at C03 in one attempt. A new register session can retire earlier bells.');
    } else {
      if (!peer || !mappings.some(r => r.filed && r.holder === 'gateway'))
        part(right, 'p', 'Use the Quay press at C04. File both Peer and Far shore receipts for the Seal’s stamp and the Hall.');
      if (!transfer && member?.level !== 2)
        part(right, 'p', 'For a second lesson, file Outer isles at C04. Choose Usable entry to keep an earlier empty-cache trial.');
    }
    const toggle = (mode: Reader) => {
      reader = reader === mode ? null : mode;
      render('', mode === 'solo' ? 'S' : mode === 'mark' ? 'K' : 'D');
    };
    const read = part(right, 'div', '', 'register-handles');
    if (moth ? move : mappings.length) command(read, 'Solo evidence', 'S', () => toggle('solo')).setAttribute('aria-expanded', String(reader === 'solo'));
    if (moth && evidence.bookmarkPages) command(read, 'Open bookmarks', 'K', () => toggle('mark')).setAttribute('aria-expanded', String(reader === 'mark'));
    if (page.compare) command(read, moth ? 'Align rows' : 'Compare neighbours', 'D',
      () => toggle(moth ? 'aligned' : 'pair')).setAttribute('aria-expanded', String(reader === 'aligned' || reader === 'pair'));
    if (reader) {
      const fold = part(right, 'section', '', 'register-fold');
      unfold(fold, page, moth, reader);
      // Bring the opened leaves and their toggles into view together, including on small screens.
      right.prepend(read, fold);
    }
  }

  function render(message = '', focus?: string) {
    const state = port.read();
    if (!state) { book.close(); return; }
    const { activeRun: run, archivedRuns } = state.episodes.spec002;
    const known = (id: string) => run.journal.factIds.includes(id);
    const local = residents.filter(r => r.roomId === run.roomId);
    const visited = residents.filter(r => r.roomId !== run.roomId && (known(meeting(r))
      || run.recruits.some(member => member.characterId === r.id) || archivedRuns.some(old => old.journal.factIds.includes(meeting(r)))));
    const index = [...local, ...visited];
    const person = index.find(r => r.id === personId) ?? index[0]!;
    const { id, name, role, roomId, dialogue, note } = person;
    personId = id;
    const page = residentPage(state, person);
    const { member, met, here, historical } = page;
    count.textContent = residents.filter(r => known(meeting(r))).length + ' / ' + residents.length + ' met';
    if (select.options.length !== index.length) {
      select.replaceChildren();
      for (const resident of index) {
        const suffix = resident.roomId === run.roomId ? ' · here' : ' · ' + short(resident.roomId);
        part(select, 'option', resident.name + suffix).value = resident.id;
      }
    }
    select.value = id;
    entry.replaceChildren();
    right.replaceChildren();
    if (view.mode !== 'text') addCameo(part(entry, 'div', '', 'resident-cameo'), person);
    part(entry, 'h3', name);
    part(entry, 'p', role + ' · ' + short(roomId) + ' ' + station(roomId).name, 'resident-role');
    if (here) command(entry, 'Talk to ' + name, 'T', () => perform({ kind: 'talk', id }, name + ' · ' + dialogue,
      member ? 'A' : 'I'));
    if (met || historical.length || member) {
      part(entry, 'blockquote', '“' + dialogue + '”');
      part(entry, 'p', note, 'resident-note');
    }
    if (historical.length) part(entry, 'p', 'History · met in retired run ' + historical.join(', ') + '.');
    if (!met && !member) part(entry, 'p', here ? 'Talk to record this meeting.' : 'Meet again in ' + short(roomId) + ' to open a new entry.');
    party(state);
    if (person.companion) field(page);
    else {
      part(right, 'h3', 'In this room');
      part(right, 'p', local.map(r => r.name + (known(meeting(r)) ? ' ✓ met' : '')).join(' · '));
      part(right, 'p', 'Choose a Resident to talk here or read an earlier entry.');
    }
    status.textContent = message;
    if (focus) {
      const target = focus === 'party' ? right.querySelector('select') :
        book.querySelector<HTMLElement>('[aria-keyshortcuts="' + focus + '"]');
      const next = target ?? book.querySelector<HTMLElement>('[aria-keyshortcuts="T"]') ?? select;
      next.focus();
      if (reader && (focus === 'S' || focus === 'D' || focus === 'K')) right.scrollIntoView({ block: 'start' });
    }
  }

  select.onchange = () => { partyId = personId = select.value; receipt = ''; reader = null; render(); };
  function open(from: HTMLButtonElement, person?: string, showParty = false) {
    if (!room.isConnected || room.closest('[hidden],[inert]') || host.querySelector('dialog[open]') || !port.read()) return;
    if (person) personId = person;
    // Open the same register to the requested page. The crew comes first in
    // both the keyboard order and the narrow, single-column edition.
    heading.textContent = showParty ? 'Party' : 'Compendium';
    book.setAttribute('aria-label', heading.textContent);
    turn.hidden = count.hidden = showParty;
    spread.prepend(showParty ? right : left);
    reader = null;
    residentsPage();
    render();
    from.focus({ preventScroll: true });
    book.showModal();
    book.scrollTop = 0;
    if (showParty) right.querySelector('h3')?.focus();
    // Selecting a resident on the artwork is the same deliberate Talk action
    // as choosing them on the register page, including its eligibility check.
    if (person) entry.querySelector<HTMLButtonElement>('[aria-keyshortcuts="T"]')?.click();
  }
  opener.onclick = () => open(opener);
  book.onkeydown = event => {
    event.stopPropagation();
    containWindowTab(event, book);
    if (isPlainShortcut(event) && event.target instanceof Element && !isEditingControl(event.target)) {
      const key = event.key.toUpperCase();
      if (!/^[A-Z12]$/.test(key)) return;
      const button = book.querySelector<HTMLButtonElement>('[aria-keyshortcuts="' + key + '"]');
      if (button && !button.closest('[hidden]')) { event.preventDefault(); button.click(); }
    }
  };
  room.addEventListener('keydown', event => {
    if (isPlainShortcut(event) && event.key.toUpperCase() === 'C' && event.target instanceof Element
      && !isEditingControl(event.target) && !host.querySelector('dialog[open]')) {
      event.preventDefault();
      opener.click();
    }
  });
  return {
    party: (from: HTMLButtonElement) => open(from, undefined, true),
    talk: (id: string) => open(opener, id),
  };
}

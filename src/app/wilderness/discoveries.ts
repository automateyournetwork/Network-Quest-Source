// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { Discovery, DiscoveryJournal } from '../../state/wilderness/discoveries.ts';
import { appendAddressText } from '../../ui/wilderness/address-groups.ts';
import type { GuestContext } from './guest-room.ts';
import './discoveries.css';

function line(parent: HTMLElement, copy: string) {
  const p = parent.ownerDocument.createElement('p');
  appendAddressText(p, copy);
  parent.append(p);
}

function reading(parent: HTMLElement, item: Discovery) {
  const source = parent.ownerDocument.createElement('cite');
  const { edition, section, url } = item.source;
  source.textContent = edition + ' · ' + (/^\d/.test(section) ? '§' : '') + section;
  // Retain a selectable citation in the offline game. Never fetch a document.
  const citation = parent.ownerDocument.createElement('details');
  const summary = parent.ownerDocument.createElement('summary');
  summary.append(source);
  citation.append(summary, url);
  line(parent, item.reply);
  line(parent, item.fact);
  parent.append(citation);
}

/** An existing conversation or exhibit keeps its actions. The clue gives
 * the player one additional, explicitly optional action inside that reader. */
function clue(ctx: GuestContext, opener: HTMLElement, journal: DiscoveryJournal, item: Discovery, embedded = false) {
  const { doc } = ctx;
  const card = doc.createElement('section');
  card.className = 'nq-find';
  card.dataset['target'] = item.trigger.targetId;
  const heading = doc.createElement('h3');
  heading.textContent = (embedded ? item.target : item.character) + ' · Optional';
  card.append(heading);
  line(card, item.clue);
  const action = doc.createElement('button');
  action.type = 'button';
  action.textContent = item.trigger.action;
  action.onclick = () => {
    if (!action.isConnected || !opener.isConnected) return;
    const page = doc.createElement('section');
    page.className = 'nq-find';
    if (!journal.discover(item.trigger.verb.toLowerCase(), item.trigger.targetId, item.trigger.action)) {
      line(page, 'The journal could not record this find. Return to the room and try again in your current expedition.');
      ctx.open('Page unavailable', page, opener);
      return;
    }
    page.dataset['discovery'] = item.id;
    reading(page, item);
    line(page, 'Filed under ' + item.character + ' in the Compendium. Your main task is unchanged.');
    ctx.open(item.title, page, opener);
  };
  card.append(action);
  return card;
}

/** Attach a find to its actual station when one exists. Additional props use
 * the same native target in the picture, Text scene and Scene list. */
export function withDiscoveries<T>(ctx: GuestContext, journal: DiscoveryJournal,
  play: (room: GuestContext) => T): T {
  const local = journal.local();
  if (!local.length) return play(ctx);
  const stations = new WeakMap<HTMLElement, Discovery>();
  const result = play({
    ...ctx,
    target(label, act) {
      const item = local.find(entry => entry.station === label);
      if (!item) return ctx.target(label, act);
      return ctx.target(label, (verb, opener) => {
        if (verb !== item.trigger.verb.toLowerCase()) return act(verb, opener);
        stations.set(opener, item);
        try {
          act(verb, opener);
          // Some Look actions (the W12 chisel) only speak a caption. Keep
          // that reading and use the same target for its optional follow-up.
          if (verb === 'look' && stations.has(opener)) ctx.open(item.target, clue(ctx, opener, journal, item), opener);
        } finally { stations.delete(opener); }
      });
    },
    open(title, pane, opener, ...options) {
      const item = opener && stations.get(opener);
      if (opener && item) {
        stations.delete(opener);
        // A conversation can replace its own contents between questions.
        // Keep the optional action beside it so a reply cannot erase it.
        const reader = ctx.doc.createElement('div');
        reader.append(pane, clue(ctx, opener, journal, item, true));
        return ctx.open(title, reader, opener, ...options);
      }
      ctx.open(title, pane, opener, ...options);
    },
  });
  const shelf = ctx.doc.createElement('div');
  shelf.className = 'nq-nearby';
  shelf.setAttribute('role', 'group');
  shelf.setAttribute('aria-label', 'Nearby');
  for (const item of local) {
    if (item.station) continue;
    const button = ctx.target(item.target, (verb, opener) => {
      if (verb === item.trigger.verb.toLowerCase()) {
        ctx.open(item.target, clue(ctx, opener, journal, item), opener);
      } else {
        const hint = item.trigger.verb === 'Use' ? 'Use' : item.trigger.verb === 'Talk' ? 'Talk to' : 'Look at';
        ctx.say(item.clue + ' ' + hint + ' ' + item.target + ' to investigate.');
      }
    });
    button.dataset['target'] = item.trigger.targetId;
    shelf.append(button);
  }
  if (shelf.childElementCount) ctx.stage.append(shelf);
  return result;
}

/** Only earned entries appear. A guide's page alone proves no discovery. */
export function appendDiscoveries(pane: HTMLElement, journal: DiscoveryJournal) {
  const pages = journal.pages();
  const doc = pane.ownerDocument;
  const heading = doc.createElement('h3');
  heading.textContent = 'Field discoveries';
  pane.append(heading);
  if (!pages) {
    line(pane, 'This journal is unavailable. Return to your current expedition.');
    return;
  }
  if (!pages.length) line(pane, 'No finds yet. Try the Scene list and follow up on small details in conversations and exhibits.');

  const characters = new Map<string, HTMLDetailsElement>();
  for (const { item, current, historical } of pages) {
    let entry = characters.get(item.compendiumId);
    if (!entry) {
      entry = doc.createElement('details');
      entry.className = 'nq-find';
      entry.dataset['compendium'] = item.compendiumId;
      const name = doc.createElement('summary');
      name.textContent = item.character;
      entry.append(name);
      pane.append(entry);
      characters.set(item.compendiumId, entry);
    }
    const note = doc.createElement('article');
    note.dataset['discovery'] = item.id;
    const title = doc.createElement('h4');
    const when = current ? (historical ? 'Current and history' : 'Current') : 'History';
    title.textContent = [item.title, item.roomId.slice(8), when].join(' · ');
    note.append(title);
    reading(note, item);
    entry.append(note);
  }
}

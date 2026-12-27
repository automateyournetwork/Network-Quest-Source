// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readingSpace } from './accessibility';
import { commandArt } from './command-art';

const chapters = {
  R: ['Level 1 · The Underworld', 'After the repair passes its final checks, Walk from the Iron Threshold (R12) to Threshold Customs (C01).'],
  C: ['Level 2 · Iron City', 'Walk back to the Underworld at C01. For the Wilderness, take a signed service ruling to C12 and file the handover. Choose Check Wilderness routes.'],
  W: ['Level 3 · The Endless Wilderness', 'Choose Walk or use the Atlas in Scene or Game to take a road. The door from W01 to C12 requires a filed service handover. The harbor has no sailings yet.'],
} as const;

export type Chapter = keyof typeof chapters;

/** Keep a single live region outside the two frames. When a dialog and its
 * opener disappear together, Orca can move to the room heading silently.
 * Give the level and map address here. The heading supplies the room name. */
export function announceArrivals(host: HTMLElement) {
  const doc = host.ownerDocument;
  const note = doc.createElement('div');
  note.className = 'nq-travel-note';
  note.setAttribute('aria-live', 'polite');
  note.setAttribute('aria-atomic', 'true');
  host.append(note);
  let pending: ReturnType<typeof setTimeout> | undefined;
  function clear() {
    clearTimeout(pending);
    if (note.textContent) note.textContent = '';
  }
  function arrived(event: FocusEvent) {
    clear();
    const target = event.target;
    if (!(target instanceof HTMLHeadingElement) || target.tagName !== 'H1') return;
    // Let the new accessibility tree settle. Never delay focus, move it back
    // or speak over someone who has already moved to the next control.
    pending = setTimeout(() => {
      if (target === doc.activeElement && target.dataset['nqArrival']) note.textContent = target.dataset['nqArrival'];
    }, 120);
  }
  host.addEventListener('focusin', arrived);
  return () => {
    clear();
    host.removeEventListener('focusin', arrived);
    note.remove();
  };
}

const plates = {
  R: 'rooms/R01.webp',
  C: 'iron-city/C01-thumbnail.webp',
  W: 'wilderness/W01-thumbnail.webp',
} as const;

/** Art is decoration. Keep the existing name, activation and keyboard target. */
export function illustrateChapter(control: HTMLElement, level: Chapter) {
  control.dataset['chapter'] = level;
  control.style.setProperty('--room-picture', 'url("' + import.meta.env.BASE_URL + 'guides/' + plates[level] + '")');
}

/** The atlas is also the art source for the three chapter introductions.
 * Backgrounds keep this ornament out of the cover's initial download. */
export function journeyStrip(doc: Document, destination?: Chapter) {
  const strip = doc.createElement('div');
  strip.className = 'nq-journey-strip';
  strip.setAttribute('aria-hidden', 'true');
  for (const [level, label] of [
    ['R', '1 · Signal'], ['C', '2 · Frame'], ['W', '3 · Packet'],
  ] as const) {
    const picture = doc.createElement('span');
    illustrateChapter(picture, level);
    if (level === destination) picture.className = 'nq-destination';
    picture.textContent = label;
    strip.append(picture);
  }
  return strip;
}

/** One field card for the three command bars. Read only the room identity.
 * The actual trip, including whether it is available, belongs to its controller. */
export function campaignControls(doc: Document) {
  const card = doc.createElement('div');
  card.className = 'nq-controls-card';
  function paragraph(value: string) {
    const p = doc.createElement('p');
    p.textContent = value;
    card.append(p);
    return p;
  }
  paragraph('Choose a verb, then a target in the picture or in Scene. Use Tab and Enter to play by keyboard. With focus on the action bar, use the letter on each key. Escape closes the current window.');
  const commands = doc.createElement('dl');
  card.append(commands);
  for (const [verb, description] of [
    ['Walk', 'Move to a marked stop or take an exit.'],
    ['Look', 'Examine a clue or read a sign.'],
    ['Talk', 'Choose someone to speak to. Read the reply in Evidence.'],
    ['Use', 'Work a device or begin a task.'],
  ] as const) {
    const term = doc.createElement('dt'), meaning = doc.createElement('dd');
    const key = doc.createElement('kbd');
    key.textContent = verb.charAt(0);
    term.append(commandArt(doc, verb.toLowerCase())!, verb, readingSpace(doc), key);
    // Orca trims a space at the start of a definition. Give each key
    // a spoken stop so "Walk W. Move..." stays intelligible.
    const pause = readingSpace(doc);
    pause.prepend('.');
    meaning.append(pause, description);
    commands.append(term, meaning);
  }
  paragraph('Open Inventory (I) for tools, Notebook (N) for field notes, Compendium (C) for discoveries or Party for companions. Choose Guides on the frame or inside Notebook for the field books and spoiler FAQs. Links open in a new tab.');
  paragraph('Choose Read for the full caption. With a room target in focus, press Q (for quote) to read the reply and Escape to return to that target. In Scene, choose Low detail for a lighter view or Text scene for a list of targets. Sound and reading lets you enlarge the text, reduce motion or change the volume.');
  const heading = doc.createElement('h3');
  card.append(heading);
  const itinerary = journeyStrip(doc, 'R');
  card.append(itinerary);
  const directions = paragraph('');
  const saving = paragraph('');
  const chapter = doc.createElement('p');
  chapter.className = 'nq-game-chapter';
  const location = doc.createElement('strong'), via = doc.createElement('span');
  chapter.append(location, readingSpace(doc), via);
  chapter.hidden = true;
  return {
    card, chapter, location,
    setRoom(room: string | null, wayBack?: string | null) {
      const id = room?.split(':').pop() ?? '';
      const level = /^([RCW])\d\d$/.exec(id)?.[1] as keyof typeof chapters | undefined;
      const current = level && chapters[level];
      chapter.hidden = !current;
      location.textContent = current ? current[0] + ' · ' + id : '';
      via.textContent = level === 'W'
        ? wayBack ?? 'Follow the Atlas to W01 for the road back to Iron City. Check your handover there.'
        : level === 'C'
          ? 'Take the Underworld door at C01 or follow the letter to C12. New Adventure replaces unsaved work.'
          : 'Walk through the Iron Threshold at R12 to carry your repair into Iron City. A fresh start replaces unsaved work.';
      heading.textContent = current ? current[0] : 'One letter, three worlds';
      itinerary.hidden = !!current;
      directions.textContent = current ? current[1] : 'Start with New Adventure to restore the signal, carry the letter through Iron City and find the route home in the Wilderness. Each level also has its own starting point.';
      if (level === 'W' && wayBack) directions.append(' ' + wayBack);
      saving.textContent = level === 'W'
        ? 'Open the Expedition register in Game to review this run and check whether you can save or restore. Guest progress stays in this tab.'
        : 'To keep your progress, cross in the story or choose Resume when offered. Starting again can replace unsaved work. Review the warning before you confirm.';
    },
  };
}

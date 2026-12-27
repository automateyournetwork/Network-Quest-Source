// Copyright 2026 John Capobianco and Network Quest contributors.
// Reader code: Apache-2.0. Original writing: CC BY 4.0.
import type { ManualChapter } from './chapters';
import './reference.css';

import { books as addresses, type EarlierVolume as Volume } from './room-address';
import { wildernessGuide } from './edition';
import sources from './edition-sources.json' with { type: 'json' };
const city = 'iron-city';
const underworld = 'underworld';

// Shared contents avoid loading the other manuscript, atlas and bench.
export const index = {
  underworld: [
    ['first-steps', 'A letter from the lift'],
    ['controls', 'Hands on the controls'],
    ['atlas', 'Atlas of the Underworld'],
    ['fieldcraft', 'The apprentice’s notebook'],
    ['bench', 'The inspection bench'],
    ['media', 'Wire, light and open air'],
    ['packet', 'Inside a message'],
    ['company', 'Company on the road'],
    ['excursions', 'Off the main path'],
    ['access', 'What can I play?'],
    ['saving', 'Keeping your place'],
    ['dispatches', 'Beyond the Iron Threshold'],
    ['glossary', 'Words on the workbench'],
    ['map-key', 'Notebook and map key'],
    ['colophon', 'Edition & credits'],
  ],
  'iron-city': [
    ['first-steps', 'A letter from the Switchmaster'],
    ['controls', 'Four verbs and a brass rail'],
    ['atlas', 'Atlas of the Iron City'],
    ['network', 'Cables, districts and trees'],
    ['fieldcraft', 'A page for the next shift'],
    ['bench', 'The city inspection bench'],
    ['ethernet', 'Two bytes in an envelope'],
    ['ledger', 'The MAC ledger'],
    ['seal', 'The Seal’s tide book'],
    ['districts', 'Districts on a thread'],
    ['tree', 'Why a live branch goes quiet'],
    ['dispatch', 'One crew, two orders'],
    ['excursions', 'An afternoon off the clock'],
    ['company', 'Silk bookmarks and a wax seal'],
    ['verdict', 'The Hall verdict'],
    ['saving', 'Keeping your place'],
    ['replay', 'Replay Iron City'],
    ['map-key', 'Notebook and map key'],
    ['glossary', 'Words on the brass dies'],
    ['colophon', 'Edition & credits'],
  ],
} as const;

// Volume III's list, for the shelf in the earlier volumes. Its reader has the
// original. wilderness-navigation.test.ts keeps the two the same.
export const pathfinder = [
  ['first-steps', 'A letter from Atlas'],
  ['origins', 'Whose letter is it?'],
  ['controls', 'How to ask a tortoise'],
  ['atlas', 'The Illustrated Wilderness Atlas'],
  ['fieldcraft', 'A ticket with two sides'],
  ['bench', 'The trail inspection bench'],
  ['roads', 'A road for boots, a route for letters'],
  ['letter', 'Two envelopes, one letter'],
  ['addressing', 'A cottage on the boundary'],
  ['gateways', 'A crown and a borrowed shovel'],
  ['tribunal', 'Who gets to draw the line?'],
  ['static', 'Sir Static’s perfectly good sign'],
  ['rip', 'What the frogs heard'],
  ['ospf', 'A spider’s view of the forest'],
  ['accord', 'The Cartographers’ Accord'],
  ['dual', 'Eddie’s two needles'],
  ['isis', 'A rubbing from the Lost Temples'],
  ['bgp', 'An invitation and a treaty'],
  ['ministry', 'Two readers at the same address'],
  ['multicast', 'A seat at the concert'],
  ['tunnels', 'The singing letter'],
  ['labels', 'Montgomery punches a ticket'],
  ['dominion', 'Eight groups under the northern lights'],
  ['lanterns', 'The Seal keeps her chair'],
  ['citadel', 'A skywalk and a return slip'],
  ['company', 'Two places on the road'],
  ['tickets', 'What’s on loan?'],
  ['hearing', 'You can visit before you sign'],
  ['verdict', 'What will you put your name to?'],
  ['replay', 'Do you want another reading or another run?'],
  ['saving', 'Where the book spends the night'],
  ['walk-reading', 'How to use these walks'],
  ['walk-start', 'Starting at Level 3'],
  ['walk-tickets', 'The eight tickets'],
  ['walk-practices', 'Twenty-four practices'],
  ['walk-quests', 'Sixteen side quests'],
  ['walk-discoveries', 'Small things in odd places'],
  ['walk-recovery', 'When a trip goes wrong'],
  ['walk-returns', 'What a return keeps'],
  ['walk-return', 'Return to the Observatory'],
  ['walk-replay', 'Replay the Wilderness'],
  ['companions', 'Companions and guides'],
  ['cast', 'The cast of the Wilderness'],
  ['map-key', 'Notebook and map key'],
  ['names', 'Names in the register'],
  ['glossary', 'Words on the signposts'],
  ['colophon', 'Edition & credits'],
] as const;

export const volumesTitle = wildernessGuide ? 'Three field guides' : 'Two field guides';

export function node<K extends keyof HTMLElementTagNameMap>(tag: K, ...parts: (string | HTMLElement)[]) {
  const el = document.createElement(tag);
  el.append(...parts);
  return el;
}

export function bookLink(href: string, label: string) {
  const link = node('a', label);
  link.href = href;
  return link;
}

function otherTab(href: string, label: string) {
  const link = bookLink(href, label);
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

export function referenceBody(volume: Volume, ...parts: HTMLElement[]) {
  const body = node('div', ...parts);
  body.className = 'manual-notes field-reference' + (volume === city ? ' iron-notes' : '');
  return body;
}

export function volumes(volume: Volume): ManualChapter {
  return { id: 'volumes', title: volumesTitle, section: 'Contents', render() {
    const books = node('nav');
    books.className = 'field-index';
    books.setAttribute('aria-label', 'Field guide chapters');
    for (const book of [underworld, city] as const) {
      const local = volume === book;
      const prefix = local ? '' : book === city ? 'iron-city/' : '../';
      const list = node('ul');
      for (const [id, title] of index[book]) {
        list.append(node('li', bookLink(prefix + '#' + id, title)));
      }
      books.append(node('section',
        node('h3', book === underworld ? 'I · The Underworld' : 'II · The Switchmaster’s Field Guide'),
        node('p', book === underworld ? 'Physical Layer · R01–R12' : 'Data Link Layer · C01–C12'),
        list));
    }
    if (wildernessGuide) {
      const third = (volume === city ? '../' : '') + 'wilderness/';
      books.append(node('section', node('h3', 'III · The Pathfinder’s Field Guide'),
        node('p', 'Network Layer · W01–W24'),
        node('ul', ...pathfinder.map(([id, title]) => node('li', bookLink(third + '#' + id, title))))));
    }
    const base = volume === city ? '../../' : '../';
    const opening = node('p', 'Open Volume II at ', bookLink((volume === city ? '' : 'iron-city/') + '#first-steps',
        'the Switchmaster’s letter'), '. You can read ahead. Your apprentice reaches the Iron City by finishing the Underworld repair and crossing the Iron Threshold, or by choosing Start Level 2 on the title screen. You do not need to own Level 1 to play Level 2.');
    return referenceBody(volume,
      node('p', 'Follow one letter through ' + (wildernessGuide ? 'three' : 'two') + ' realms. The Titan asks whether its bits survived the journey. The Switchmaster wants to know who got a copy.'
        + (wildernessGuide ? ' Atlas would like to know which way it went, and whether anyone wrote back.' : '')),
      opening, books,
      ...(wildernessGuide ? [node('p', otherTab(base + addresses.wilderness.sheet, 'The Pathfinder’s route ticket (PDF)'),
        ' · ', otherTab(base + addresses.wilderness.worksheets, 'Field engineering worksheets (PDF)'))] : []),
      node('h3', 'Looking for the worked answers?'),
      node('p', (wildernessGuide ? 'The three' : 'Both') + ' plain-text books contain full spoilers and open in a new tab. Use Find, then Find Next to pass the index.'),
      node('p', otherTab(base + 'guides/network-quest-faq.txt', 'Spoiler FAQ · The Underworld'), ' · Find [W12] for the original Threshold endings.'),
      node('p', otherTab(base + 'guides/iron-city-faq.txt', 'Spoiler FAQ · The Iron City'), ' · Find [KEY] for entry, [IC01] for Customs or [REPLAY] for a fresh run.'),
      ...(wildernessGuide ? [node('p', otherTab(base + 'guides/wilderness/faq.txt', 'Spoiler FAQ · The Endless Wilderness'), ' · Find [EW01] for the first room or [TICKETS] for loans.')] : []),
      node('p', 'Check ', bookLink('#colophon', 'Edition & credits'), ' if an older printout ends at the Threshold.'),
    );
  } };
}

function entry(term: string, copy: string) {
  return node('div', node('dt', term), node('dd', copy));
}

export function mapKey(volume: Volume): ManualChapter {
  return { id: 'map-key', title: 'Notebook and map key', section: 'Reference', render() {
    return referenceBody(volume,
      node('p', 'The pigeon can fly from the Court to the Canopy. You can walk there. Can a letter get through? Keep three lines in your notebook.'),
      node('dl',
        entry('Street · Where can I walk?', 'R marks an Underworld room. C marks a city room. At the Iron Threshold (R12), the other side of the gate is Threshold Customs (C01). A street joins places. Read the exit to see what opens it.'),
        entry('Cable · What is connected?', 'Alder, Birch and Cedar have three spans between them. A span joins two ports, giving six ends in all. In the Canopy, read Carrier up or down on each end. A live cable can have a discarding end.'),
        entry('District · What may pass?', 'A virtual local area network (VLAN) is a district. At C09 press P for the Port table. Check membership, then the role and state at each end for that VLAN and step. Both ends must forward ordinary traffic for the span to carry it.'),
      ),
      node('h3', 'Now ask who answered'),
      node('p', 'An eligible path is a prediction. Compare the Probe and Reply in the Field notebook. Check the sender, the return and the current revision before claiming delivery. A blank reply leaves the question open.'),
      node('dl',
        entry('N · Notebook', 'In the Underworld, Maps lists places you visited. Highlighting one leaves you where you are. In the city, look for Places visited at a station such as Tagbridge. At the Canopy the notebook instead follows the selected end.'),
        entry('O · Objective', 'Keep the realm beside the number. O01 at the lift belongs to the Underworld. O01 at Customs and the Foundry belongs to this city run. Reading a map or a guide earns neither stamp.'),
        entry('Receipt · What did I see?', 'At the Brass Address Exchange, pin My hypothesis before a send. Use Search receipts and Read a bell receipt to compare the prediction with observed egress. Record room, observer, attempt, configuration and tick. A stale reading describes an earlier test.'),
      ),
      node('h3', 'A closed job and an open street'),
      node('p', 'The guide shows both jobs. After the C09 dispatch, check the signed charter in your notebook. Span Works sends the crew to The Root Court (C07). Courier Escort sends it to The Seal’s Quay (C04). The other job closes for this run. Both ordinary lessons stay open.'),
      node('p', wildernessGuide
        ? 'The Wilderness Postern (C12) opens on the Outer Postern (W01) in Volume III. A local gateway receipt still leaves onward delivery unknown.'
        : 'At the Wilderness Postern (C12), file a service handover and check Wilderness routes to reach Level 3. A local gateway receipt leaves onward delivery unknown.'),
      node('p', bookLink(volume === city ? '#network' : 'iron-city/#network', 'Cables, districts and trees'), ' · ', bookLink('#fieldcraft', 'Try a notebook exercise'), ' · ', bookLink('#volumes', wildernessGuide ? 'Find any field guide' : 'Find either field guide')),
    );
  } };
}

export function colophon(volume: Volume): ManualChapter {
  return { id: 'colophon', title: 'Edition & credits', section: 'Endpapers', render() {
    const base = volume === city ? '../../' : '../';
    return referenceBody(volume,
      node('p', volume === city
        ? 'Volume II · The Switchmaster’s Field Guide. The Iron City, from Threshold Customs to the Wilderness Postern. December 2026 · Campaign data 2.0.0.'
        : 'Volume I · The Underworld Field Guide. The Physical Layer, from the Arrival Lift to the Iron Threshold. December 2026 · Underworld content 1.0.0 in the ' + (wildernessGuide ? 'three' : 'two') + '-realm campaign.'),
      node('h3', 'Which copy is on your desk?'),
      node('p', 'The Underworld FAQ marked Edition 1.2, 15 DEC 2026 covers Level 1 and the crossing into the city. Earlier printouts that end at R12 still describe the physical repair.'),
      node('p', 'For the crossing and the two signatures, use Volume II or its Iron City FAQ marked Campaign data 2.0.0. Check ', bookLink('#volumes', wildernessGuide ? 'the contents lists' : 'both contents lists'), ' and ', bookLink('#saving', 'Keeping your place'), ' before following an old save instruction.'),
      node('h3', 'At the drawing board'),
      node('p', 'Game and guides © 2026 John Capobianco and Network Quest contributors. John Capobianco directed the project. OpenAI Codex assisted with writing, programming, modelling and sound design. Three.js draws the scenes.'),
      node('p', 'The team built the rooms, cast and props in Blender. Volume I’s atlas uses the room cameras and its field plates come from the adventure. OpenAI image generation produced the Underworld frontispiece, room layers, portraits and teaching illustrations. Photon and the Titan return from Volume I.'),
      node('p', 'The frontispiece of Volume II shows a detail of the Spanning Tree Canopy, lit and rendered in Blender from the city model.'),
      node('p', 'ACE-Step generated the Underworld music. Its mixes used Audacity. In the Iron City, Codex composed the score and designed the ambience and effects under project direction. The team synthesized them locally. Kokoro gave voice to selected Underworld lines and eight Canopy lines. Other city dialogue is available in text.'),
      node('h3', 'Credit and reuse'),
      node('p', 'Original code and build scripts use Apache-2.0. Original writing, art and audio use CC BY 4.0 to the extent the project controls the rights. Credit the named creators, link the project and licence, keep notices and describe changes. Third-party works retain their own terms.'),
      node('h3', 'Which sources match this copy?'),
      node('p', 'The published two-realm edition lists Underworld media at ', node('code', sources.underworld),
        ' and Iron City media at ', node('code', sources.ironCity), '.'),
      node('p', 'The Wilderness artwork, sound and project files are indexed at ', node('code', sources.wilderness),
        '. The media register lists the pictures, models and audio for this edition. Links open in a new tab.'),
      node('ul',
        node('li', otherTab(base + 'credits/media.html#field-guides', 'Sources for all three field guides')),
        node('li', otherTab(base + 'credits/media.html', 'Media credits and editable sources')),
        node('li', otherTab(base + 'credits/notices.txt', 'Software notices and full license texts')),
        node('li', otherTab('https://creativecommons.org/licenses/by/4.0/', 'Creative Commons Attribution 4.0')),
        node('li', otherTab(sources.project, 'Game source for all three worlds')),
        node('li', otherTab(sources.project + '/tree/' + sources.wilderness + '/assets-src/spec007', 'Editable Wilderness artwork and sound')),
        node('li', otherTab(sources.project + '/tree/' + sources.earlierRelease, 'Published source for the two-realm edition')),
      ),
    );
  } };
}

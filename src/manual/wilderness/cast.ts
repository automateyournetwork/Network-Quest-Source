// Copyright 2026 John Capobianco and Network Quest contributors.
// Reader code: Apache-2.0. Original writing: CC BY 4.0.
import atlas from '../../../content/spec007/map.json' with { type: 'json' };
import production from '../../../content/spec007/production.json' with { type: 'json' };
import pictures from './cast-pictures.json' with { type: 'json' };
import type { ManualChapter } from '../chapters';
import { bookLink, node } from '../reference';
import './cast.css';

// Volume III · the companion and cast pages. Names, roles, limits and rooms
// come from the game's own production file. The picture texts are written for
// this book in cast-pictures.json. Wherever the game's line would name the
// answer to a room's puzzle, a plainer line below takes its place, so that a
// page never says more than the room has shown. The test names each of them.

type Link = { readonly href: string; readonly label: string };
type Line = readonly (string | Link)[];

export interface Picture {
  /** The portrait or variant ID, such as spec007:VARIANT-echo-the-bat-ipv6. */
  readonly assetId: string;
  /** Empty for the ordinary portrait, otherwise the variant's title. */
  readonly form: string;
  /** Relative to manual/wilderness/, so it holds at any game base. */
  readonly src: string;
  readonly alt: string;
  readonly rooms: readonly string[];
  /** Earlier portraits and details from the Atlas keep their original artwork. */
  readonly source?: Link;
  readonly detail?: { readonly left: number; readonly top: number; readonly side: number };
}
export interface CastPage {
  readonly slug: string;
  readonly characterId: string;
  readonly name: string;
  /** The name the Party list prints, when it is a different one. */
  readonly party?: string;
  readonly kind: 'companion' | 'cast';
  readonly role: string;
  readonly limit: string;
  /** Every room code the character appears in. The first is where you meet them. */
  readonly rooms: readonly string[];
  /** Companions only: where they can join and what they do for you. */
  readonly joins?: { readonly meet: string; readonly at: string; readonly room: string; readonly help: string };
  /** A new portrait, an inherited portrait, or the speaking object in its room. */
  readonly picture: Picture;
  readonly variants: readonly Picture[];
}
type Heading = { readonly heading: string; readonly id: string };
type Block = Heading | { readonly paragraph: Line } | { readonly index: readonly Link[] }
  | { readonly id: string; readonly page: CastPage };
export type CastChapter = ManualChapter & { readonly body: readonly Block[] };

// ---------------------------------------------------------------- Data

/** Where the game's line would hand over the answer, a plainer one replaces it. */
export const plainer: Readonly<Record<string, { readonly role?: string; readonly limit?: string }>> = {
  'the-black-hole': { role: 'Keeper of Null0, a discard route that catches traffic sent to gaps under an aggregate. Everyone blames him for the missing traffic.' },
  'dora-the-dr-dragon': { limit: 'The election follows its rules, not her volume. She cannot read you the result before the votes are counted.' },
  'barry-the-backhoe-beaver': { limit: 'Patching his cut does not, by itself, put the last cottage back on the network.' },
  'deputy-dai-the-bloodhound': { limit: 'A dropped ARP and a cut span are different faults, and the Deputy’s policy covers only the first.' },
  'baron-von-bgp': { limit: 'A working connection is only the start. He cannot vouch for what the two kingdoms say to each other next.' },
  'gregory-the-gre-mole': { limit: 'He can show the tunnel. Working out why one letter fares differently from another is left to you.' },
  'ipsum-the-ipsec-pangolin': { limit: 'He can say what the tunnel profile promises. Reading his claims against the packet itself is your job.' },
  'effie-eighty': { limit: 'She knows her own island well. What becomes of her parcel beyond it is for you to find out.' },
  'colonel-colon': { limit: 'He recoils at a mistake, but he cannot tell you which of two correct-looking inscriptions is the form to write.' },
  'harriet': { limit: 'She can announce the gateway. What the switch and the hosts make of that announcement is for you to observe.' },
  'the-badgers': { role: 'A farming family needs room for every last burrow in its patch of the valley.',
    limit: 'A count of the cottages alone cannot tell them which addresses their hosts may use.' },
  'evan': { limit: 'His trumpet reads the arrivals slip. You must check which parts of the address reached the other platform.' },
  'max-the-mammoth': { limit: 'His tusks measure the parcel. They cannot say who may divide it or how news of a tight fit gets home.' },
  'mister-mss': { limit: 'His tape measures TCP segments. Other traffic and the trip back still need your attention.' },
  'switchmaster': { role: 'Sends a lesson from Iron City about the entries a switch records when a frame arrives.' },
};

/** Names the Party list prints that differ from the character's own. */
const partyNames: Readonly<Record<string, string>> = {
  'spec007:CHAR-atlas-the-antlered-moose': 'Atlas',
  'spec007:CHAR-nadia-the-narwhal': 'Nadia',
  'spec001:CH03': 'Photon',
};

/** What each companion does for you, in the book's own words. The game's note for Photon is a
 * programming note, and the Black Hole's names the moment he is cleared. */
export const helps: Readonly<Record<string, string>> = {
  'spec007:CHAR-atlas-the-antlered-moose': 'Inspects the routing table and compares candidate routes. After O13 he can point out a missing return path.',
  'spec002:CHAR-arp-seal': 'Reads and ages the IPv4 neighbour cache, asks for the next hop, and inspects gratuitous and proxy ARP. With Nadia she compares both address families after O21.',
  'spec001:CH03': 'Suggests a physical check when a neighbour goes quiet.',
  'spec007:CHAR-nadia-the-narwhal': 'Reads NS, NA, RS and RA messages, and opens Compare Neighbours alongside the Seal.',
  'spec007:CHAR-count-downula': 'Follows a traceroute with TTL and, in the Dominion, Hop Limit. Uses a fresh candle row for each probe.',
  'spec007:CHAR-echo-the-bat': 'Inspects ping replies, unreachable, time exceeded, fragmentation needed and Packet Too Big.',
  'spec007:CHAR-the-black-hole': 'Explains Null0 and, after your Accord assignment, shows the gaps in a summary.',
  'spec007:CHAR-border-guardian-phoenix': 'Reads BGP session state and NOTIFICATION messages, and inspects the supplied origin validation record once recruited.',
};

/** The room the Party list sends you to for each companion. The test compares it with the game. */
const meetAt: Readonly<Record<string, string>> = {
  'spec007:CHAR-atlas-the-antlered-moose': 'W01', 'spec002:CHAR-arp-seal': 'W01', 'spec001:CH03': 'W01',
  'spec007:CHAR-nadia-the-narwhal': 'W21', 'spec007:CHAR-count-downula': 'W07', 'spec007:CHAR-echo-the-bat': 'W05',
  'spec007:CHAR-the-black-hole': 'W06', 'spec007:CHAR-border-guardian-phoenix': 'W13',
};

const short = (id: string) => id.slice(-3);
const slugOf = (id: string) => id.replace(/^spec\d+:(CHAR|PORTRAIT|VARIANT)-/, '');
const alt = pictures.alt as Readonly<Record<string, string>>;
const roomName = (code: string) => {
  const room = atlas.rooms.find(row => short(row.id) === code);
  if (!room) throw Error('Unknown Wilderness room ' + code);
  return room.name;
};

const characters = new Map(production.characters.map(row => [row.id, row]));
const portraitOf = new Map(production.portraits.map(row => [row.characterId, row]));
const picture = (assetId: string, form: string, folder: 'portraits' | 'variants', rooms: readonly string[]): Picture => {
  const slug = slugOf(assetId);
  const text = alt[slug];
  if (!text) throw Error('No picture text for ' + assetId);
  return { assetId, form, src: '../../assets/spec007/images/' + folder + '/' + slug + '.webp', alt: text, rooms };
};

// The roster also includes seven returning characters and ten speaking props.
// Show their existing portraits or a window onto the illustrated room.
function characterPicture(row: typeof production.characters[number], rooms: readonly string[]): Picture {
  const portrait = portraitOf.get(row.id);
  if (portrait) return picture(portrait.id, '', 'portraits', rooms);
  if (row.returning) {
    const earlier = pictures.returning[row.id as keyof typeof pictures.returning];
    if (!earlier) throw Error('Missing earlier portrait for ' + row.id);
    const { file, href, label, alt } = earlier;
    return { assetId: row.returning.portraitId, form: '', rooms, src: '../../assets/' + file, alt, source: { href, label } };
  }
  const assetId = row.speakingPropId;
  const detail = assetId && pictures.details[assetId as keyof typeof pictures.details];
  const prop = production.rooms.find(room => room.id === row.roomIds[0])?.props.find(prop => prop.id === assetId);
  if (!assetId || !detail || !prop) throw Error('Missing speaking prop in ' + row.roomIds[0] + ' for ' + row.id);
  return {
    assetId, form: '', rooms, src: '../../guides/wilderness/' + rooms[0] + '-plate.webp', alt: detail.alt,
    source: { href: '#atlas/' + rooms[0], label: prop.name + ' · ' + rooms[0] },
    detail: { left: detail.box[0]!, top: detail.box[1]!, side: detail.box[2]! },
  };
}

/** The room code of a join point: W05 stays W05 and O06 is earned in W06. */
const roomOf = (at: string) => 'W' + short(at).slice(1);

function build(characterId: string): CastPage {
  const row = characters.get(characterId);
  if (!row) throw Error('Unknown character ' + characterId);
  const slug = row.compendiumId.replace(/^spec007:COMPENDIUM-/, '');
  const rooms = row.roomIds.map(short);
  const about = production.companions.find(entry => entry.characterId === characterId);
  const swap = plainer[slug];
  return {
    slug, characterId, name: row.name,
    ...(partyNames[characterId] ? { party: partyNames[characterId] } : {}),
    kind: about ? 'companion' : 'cast',
    role: swap?.role ?? row.role, limit: swap?.limit ?? row.limit, rooms,
    ...(about ? { joins: { meet: meetAt[characterId]!, at: short(about.availableAt), room: roomOf(about.availableAt), help: helps[characterId]! } } : {}),
    picture: characterPicture(row, rooms),
    variants: production.variants.filter(entry => entry.characterId === characterId)
      .map(entry => picture(entry.id, entry.title, 'variants', entry.roomIds.map(short))),
  };
}

const companionIds = production.companions.map(entry => entry.characterId);
/** The party, in the order the game lists them. */
export const companions: readonly CastPage[] = companionIds.map(build);
/** Everyone else, by the room where you first meet them. */
export const cast: readonly CastPage[] = production.characters.map(row => row.id)
  .filter(id => !companionIds.includes(id)).map(build)
  .map((page, order) => ({ page, order }))
  .sort((a, b) => Number(a.page.rooms[0]!.slice(1)) - Number(b.page.rooms[0]!.slice(1)) || a.order - b.order)
  .map(({ page }) => page);
export const pages: readonly CastPage[] = [...companions, ...cast];

// ----------------------------------------------------------- Rendering

const words = (items: readonly string[]) => items.length < 2 ? items.join('')
  : items.slice(0, -1).join(', ') + ' and ' + items.at(-1);
const see = (id: string, label: string): Link => ({ href: '#' + id, label });
const room = (code: string): Link => ({ href: '#atlas/' + code, label: code + ' · ' + roomName(code) });
export const link = (page: CastPage): Link => ({ href: '#' + (page.kind === 'companion' ? 'companions/' : 'cast/') + page.slug, label: page.name });

function write(parent: HTMLElement, line: Line) {
  for (const word of line) parent.append(typeof word === 'string' ? word : bookLink(word.href, word.label));
}
const text = (tag: 'p' | 'li' | 'dd' | 'dt' | 'figcaption', line: Line | string) => {
  const el = node(tag);
  write(el, typeof line === 'string' ? [line] : line);
  return el;
};

function figure(shot: Picture, variants: boolean) {
  const image = node('img');
  image.alt = shot.alt;
  image.width = image.height = 384;
  image.loading = 'lazy';
  image.decoding = 'async';
  image.src = shot.src;
  image.dataset['asset'] = shot.assetId;
  const frame = node('figure');
  frame.className = 'cast-picture';
  if (shot.detail) {
    const { left, top, side } = shot.detail;
    const window = node('span', image);
    window.className = 'cast-detail';
    image.width = 1280;
    image.height = 720;
    image.style.width = 100 * image.width / side + '%';
    image.style.left = -100 * left / side + '%';
    image.style.top = -100 * top / side + '%';
    frame.append(window);
  } else frame.append(image);
  // A picture that fails keeps its words on the page. Retry in the reader's toolbar tries again.
  const said = node('p', 'Picture not shown. ' + shot.alt);
  said.className = 'cast-said';
  said.hidden = true;
  said.setAttribute('aria-hidden', 'true');
  image.addEventListener('error', () => { said.hidden = false; frame.dataset['failed'] = ''; });
  image.addEventListener('load', () => { said.hidden = true; delete frame.dataset['failed']; });
  frame.append(said);
  if (shot.source) frame.append(text('figcaption', [shot.detail ? 'Detail from the Atlas. ' : 'Returning portrait. ', shot.source]));
  if (shot.form || variants) frame.append(node('figcaption', shot.form
    ? shot.form + ' · only in ' + words(shot.rooms) + '. A crystal or glass form of the same character.'
    : 'The ordinary portrait.'));
  return frame;
}

function section(heading: 'h3' | 'h4' | 'h5' | 'h2', id: string, block: CastPage) {
  const title = node(heading, block.name);
  title.id = id;
  const root = node('section', title);
  root.className = 'cast-page';
  root.dataset['kind'] = block.kind;
  root.setAttribute('aria-labelledby', id);
  const art = node('div');
  art.className = 'cast-art';
  art.append(figure(block.picture, block.variants.length > 0));
  for (const variant of block.variants) art.append(figure(variant, true));
  const facts = node('dl');
  const add = (term: string, ...line: Line) => facts.append(node('div', node('dt', term), text('dd', line)));
  if (block.party && block.party !== block.name) add('On the Party list', block.party);
  add('Role', block.role);
  add('What they cannot tell you', block.limit);
  const where = node('ul');
  where.className = 'cast-rooms';
  for (const [i, code] of block.rooms.entries()) {
    const item = text('li', [room(code)]);
    if (i === 0 && block.rooms.length > 1) item.append(' (first)');
    where.append(item);
  }
  facts.append(node('div', node('dt', 'Where you meet them'), node('dd', where)));
  if (block.joins) {
    const { meet, at, room: where, help } = block.joins;
    const later: Line = at === meet ? [' Can join your Party there.']
      : where === meet ? [' Can join your Party after you earn ' + at + '.']
        : [' Can join your Party after you earn ' + at + ', in ', room(where), '.'];
    add('How they join the Party', 'Look in ', room(meet), '.', ...later);
    add('What they do for you', help);
  }
  if (block.variants.length) add('Other forms', words(block.variants.map(variant =>
    variant.form)) + '. ' + (block.variants.length > 1 ? 'Each appears' : 'It appears') + ' only in the rooms named under its picture.');
  const body = node('div', facts);
  body.className = 'cast-facts';
  root.append(art, body);
  return root;
}

function chapter(id: string, title: string, section_: string, intro: readonly Line[], list: readonly CastPage[],
  byRoom: boolean): CastChapter {
  const blocks: Block[] = [
    ...intro.map((paragraph): Block => ({ paragraph })),
    { index: [...list].sort((a, b) => a.name.localeCompare(b.name)).map(link) },
    ...(byRoom ? list.flatMap((page, i): Block[] => {
      const code = page.rooms[0]!;
      return i && list[i - 1]!.rooms[0] === code ? [{ id: id + '/' + page.slug, page }]
        : [{ heading: code + ' · ' + roomName(code), id: id + '/' + code }, { id: id + '/' + page.slug, page }];
    }) : list.map((page): Block => ({ id: id + '/' + page.slug, page }))),
  ];
  return { id, title, section: section_, body: blocks, render(subheading = 'h2') {
    const level = Number(subheading[1]);
    const lower = (byRoom ? 'h' + (level + 1) : subheading) as 'h3' | 'h4' | 'h5' | 'h2';
    const notes = node('div');
    notes.className = 'manual-notes field-reference wilderness-reference wilderness-cast';
    for (const block of blocks) {
      if ('heading' in block) {
        const heading = node(subheading, block.heading);
        heading.id = block.id;
        notes.append(heading);
      } else if ('paragraph' in block) notes.append(text('p', block.paragraph));
      else if ('index' in block) {
        const rows = node('ul');
        for (const entry of block.index) rows.append(text('li', [entry]));
        const nav = node('nav', rows);
        nav.className = 'cast-index';
        nav.setAttribute('aria-label', title + ', in alphabetical order');
        notes.append(nav);
      } else notes.append(section(lower, block.id, block.page));
    }
    return notes;
  } };
}

export const companionChapter = chapter('companions', 'Companions and guides', 'The company', [
  ['Two companions travel with you at a time. This page says who each one is, what they do for you and what they cannot do. Their pictures are described in words as well. ',
    see('company', 'Two places on the road'), ' explains how to choose them in the game.'],
  ['Their notes name no answer. They show a sample, and the proof stays in the room. Every character who is not a companion is in ', see('cast', 'The cast of the Wilderness'), '.'],
], companions, false);

export const castChapter = chapter('cast', 'The cast of the Wilderness', 'The company', [
  ['Meet all ' + pages.length + ' characters. Find the ' + companions.length + ' travelling companions in ',
    see('companions', 'Companions and guides'), ' and the other ' + cast.length + ' here, in order from W01 to W24. Each page gives a role, a limit and the places to look.'],
  ['A familiar face can lead you back to an earlier volume. A speaking object has a detail from its room. Follow the link under the picture to see the whole scene. Look for crystal and glass forms in the Dominion. Credits are in ', see('colophon/wilderness', 'Who made the Wilderness?'), '.'],
], cast, true);

/** In reading order, after the walkthroughs. */
export const chapters: readonly CastChapter[] = [companionChapter, castChapter];

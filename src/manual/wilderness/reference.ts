// Copyright 2026 John Capobianco and Network Quest contributors.
// Reader code: Apache-2.0. Original writing: CC BY 4.0.
import atlas from '../../../content/spec007/map.json' with { type: 'json' };
import { routes } from '../../../content/spec007/dispatches.json' with { type: 'json' };
import type { ManualChapter } from '../chapters';
import { bookLink, index, node } from '../reference';
import { books } from '../room-address';
import sources from '../edition-sources.json' with { type: 'json' };
import { fieldBench } from './bench';
import { chapters as cast } from './cast';
import { chapters as manuscript } from './manuscript';
import { walkthroughs } from './walkthrough';
import './reference.css';

// Volume III · contents, map key, names, glossary, credits and edition notes.
// Room names, roads, gates and letters come from the game's own data. The
// other names are checked against the game by wilderness-reference.test.ts.
type Link = { readonly href: string; readonly label: string; readonly newTab?: true };
type Line = readonly (string | Link)[];
type Entry = readonly [term: string | Link, ...definition: Line];
type Heading = { readonly heading: string; readonly id: string };
type Block = Heading | { paragraph: Line } | { entries: readonly Entry[] }
  | { links: readonly Link[] } | { shelf: readonly Book[] };
type Book = { readonly heading: string; readonly id: string; readonly about: string; readonly links: readonly Link[] };
export type ReferenceChapter = ManualChapter & { readonly body: readonly Block[] };

const p = (...paragraph: Line): Block => ({ paragraph });
const list = (...entries: readonly Entry[]): Block => ({ entries });
const see = (id: string, label: string): Link => ({ href: '#' + id, label });
const tab = (href: string, label: string): Link => ({ href, label, newTab: true });
const first = (id: string, label: string): Link => ({ href: '../#' + id, label });
const second = (id: string, label: string): Link => ({ href: '../iron-city/#' + id, label });

const short = (id: string) => id.slice(-3);
function place(code: string): Link {
  const room = atlas.rooms.find(row => short(row.id) === code);
  if (!room) throw Error('Unknown Wilderness room ' + code);
  return see('atlas/' + code, code + ' · ' + room.name);
}
const words = (items: readonly string[]) => items.length < 2 ? items.join('')
  : items.slice(0, -1).join(', ') + ' and ' + items.at(-1);

function write(parent: HTMLElement, line: Line) {
  for (const word of line) {
    if (typeof word === 'string') { parent.append(word); continue; }
    const link = bookLink(word.href, word.label);
    if (word.newTab) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    parent.append(link);
  }
}

/** Section headings carry stable IDs such as map-key/gates and glossary/W05. */
function chapter(id: string, title: string, section: string, ...body: Block[]): ReferenceChapter {
  return { id, title, section, body, render(subheading = 'h2') {
    const notes = node('div');
    notes.className = 'manual-notes field-reference wilderness-reference';
    const bullets = (links: readonly Link[]) => {
      const rows = node('ul');
      for (const link of links) {
        const row = node('li');
        write(row, [link]);
        rows.append(row);
      }
      return rows;
    };
    for (const block of body) {
      if ('heading' in block) {
        const heading = node(subheading, block.heading);
        heading.id = block.id;
        notes.append(heading);
      } else if ('paragraph' in block) {
        const paragraph = node('p');
        write(paragraph, block.paragraph);
        notes.append(paragraph);
      } else if ('entries' in block) {
        const register = node('dl');
        for (const [term, ...definition] of block.entries) {
          const heading = node('dt'), description = node('dd');
          write(heading, [term]);
          write(description, definition);
          register.append(node('div', heading, description));
        }
        notes.append(register);
      } else if ('links' in block) {
        notes.append(bullets(block.links));
      } else {
        const shelf = node('nav');
        shelf.className = 'field-index';
        shelf.setAttribute('aria-label', 'Field guide chapters');
        for (const book of block.shelf) {
          const heading = node(subheading, book.heading);
          heading.id = book.id;
          shelf.append(node('section', heading, node('p', book.about), bullets(book.links)));
        }
        notes.append(shelf);
      }
    }
    return notes;
  } };
}

// ---------------------------------------------------------------- Names

/** Titles as the game prints them. Codes are the ones on its dockets. */
export const accords = [
  ['Link-State', 'OSPF carries the backbone. Abraham gets his summary assignment at W10. Eddie’s stub and hub assignment at W11 closes.'],
  ['DUAL', 'EIGRP carries the backbone. Eddie gets his stub and hub assignment at W11. Abraham’s summary assignment at W10 closes.'],
] as const;

export const verdicts = [
  ['EW-E1', 'The Long Road Home', 'You certify an IPv4 letter and its reply over a tracked static path.'],
  ['EW-E2', 'The Living Wilderness', 'You certify an IPv4 letter and its reply after your chosen backbone recovers and the border filters the leak.'],
  ['EW-E3', 'The Master of Two Worlds', 'You certify round trips in IPv4 and IPv6, and the separate translation. This one also needs X6 fieldwork.'],
  ['EW-E4', 'The Responsible Closure', 'You withhold certification and file a report with Atlas. It needs the same 23 proofs as the others.'],
] as const;

export const returns = [
  ['Return to the Observatory', 'W09', 'Retires O09–O24, X4–X7, the Accord and any verdict. Earned O01–O08, X1, X2, X3 and X8 stay.'],
  ['Replay the Wilderness', 'W01', 'Retires O01–O24, every ticket, the Accord and any verdict.'],
] as const;

export const tickets = [
  ['X1', 'The Three-Layer Disaster', ['W04'], 'Required. Counts through O04.'],
  ['X2', 'The Seal and the Sleeping Hippo', ['W03'], 'Required. Counts through O03.'],
  ['X3', 'The Village on the Wrong Island', ['W03'], 'Optional.'],
  ['X4', 'The Mysterious Missing Tenant', ['W18'], 'Optional.'],
  ['X5', 'The Concert Across the Kingdoms', ['W16'], 'Optional.'],
  ['X6', 'The Messenger Who Was Too Large', ['W17', 'W23'], 'Needed only for The Master of Two Worlds. Choose EW-E3 fieldwork. An optional station run is a rehearsal and won’t count.'],
  ['X7', 'The Kingdom That Answers But Never Speaks', ['W24'], 'Optional. A lead for the next layer, with no field proof.'],
  ['X8', 'The Ancient WAN Crossing', ['W06'], 'Optional.'],
] as const;

/** Party names, the room to look in and the room or objective that lets them join. */
export const companions = [
  ['Atlas', 'W01', 'W01', 'Atlas the Antlered Moose, Pathfinder. Compares offered routes with installed ones.'],
  ['The ARP Seal', 'W01', 'W01', 'Answers for IPv4 neighbours on one link.'],
  ['Photon', 'W01', 'W01', 'Photon the Firefly, from the Underworld. Checks carrier and light.'],
  ['Echo the Bat', 'W05', 'W05', 'Collects replies and errors. A different bat from the Echo Bat of the Underworld.'],
  ['Count Downula', 'W07', 'W07', 'Counts hops by candlelight.'],
  ['The Black Hole', 'W06', 'O06', 'Shows what a discard route catches.'],
  ['Border Guardian Phoenix', 'W13', 'O14', 'Reads BGP sessions and origin checks.'],
  ['Nadia', 'W21', 'O21', 'Nadia the Narwhal. Answers for IPv6 neighbours on one link.'],
] as const;

export const extras = { practices: 24, quests: 16, discoveries: 36, items: 33 } as const;

const letterNotes: Record<keyof typeof routes, string> = {
  direct: 'A direct start. Atlas lends you an unstamped letter.',
  'IC-E1': 'Follows IC-E1, The Quiet Crown.',
  'IC-E2': 'Follows IC-E2, One Good Branch.',
  'dead-letter': 'Follows IC-E3, The Closed Postern, when this adventure also holds an earlier signed IC-E1 or IC-E2.',
};

const names = chapter('names', 'Names in the register', 'Reference',
  p('The game prints these names on its dockets, warnings and tickets. The notes beside them say what each one is for. What happens afterwards stays under the flap.'),
  { heading: 'The four letters', id: 'names/letters' },
  p('Your letter is your reason for the journey. It stays with the run, whatever you sign. ', see('origins', 'Whose letter is it?'), ' explains how each one starts.'),
  list(...(Object.keys(letterNotes) as (keyof typeof routes)[]).map((key): Entry =>
    [routes[key].title, letterNotes[key] + ' First stop, ', place(short(routes[key].roomId)), '.'])),
  { heading: 'The two Accords', id: 'names/accords' },
  p('Dijkstra lays out both charts at W09 after O09. Together the game calls them the Cartographers’ Accord. Its code is EW-B1. You sign one per run. Read ', see('accord', 'the full terms'), ' first.'),
  list(...accords.map(([name, note]): Entry => [name + ' Accord', note])),
  { heading: 'The four verdicts', id: 'names/verdicts' },
  p('You sign one at W24. That signature is O24. ', see('verdict', 'What will you put your name to?'), ' covers the warnings.'),
  list(...verdicts.map(([code, name, note]): Entry => [name + ' · ' + code, note])),
  { heading: 'The two returns', id: 'names/returns' },
  p('Both are in Game, under Expedition register. They open after the first Accord of a run and need Level 3 access. ', see('replay', 'Do you want another reading or another run?'), ' lists what you keep.'),
  list(...returns.map(([name, room, note]): Entry => [name, 'Starts again at ', place(room), '. ' + note])),
  { heading: 'The eight tickets', id: 'names/tickets' },
  p('An X marks a ticket. Every one can be done with a Wilderness loan. ', see('tickets', 'What’s on loan?'), ' tells you where to borrow.'),
  list(...tickets.map(([code, name, rooms, note]): Entry => {
    const at = rooms.flatMap((room, i): (string | Link)[] => i ? [' and ', place(room)] : [place(room)]);
    return [code + ' · ' + name, ...at, '. ' + note];
  })),
  { heading: 'The eight companions', id: 'names/companions' },
  p('Party shows these short names. Two can travel with you, and you can also go alone. See ', see('company', 'Two places on the road'), '.'),
  list(...companions.map(([name, meet, joins, note]): Entry =>
    [name, note + ' Meet at ', place(meet), joins === meet ? '.' : '. Joins after ' + joins + '.'])),
  { heading: 'Everything you can skip', id: 'names/extras' },
  list(
    ['Practice', `One in each room, ${extras.practices} in all. A rehearsal that earns no proof.`],
    ['Side quest', `${extras.quests} errands. A finished one goes in your journal and earns no proof.`],
    ['Discovery', `${extras.discoveries} small finds, kept in the Compendium. This book won’t say where they are.`],
    ['Item', `${extras.items} keepsakes in Inventory. Each opens a sample to read. None can replace a fresh test.`],
  ),
);

// ------------------------------------------------------------- Map key

const roman = [
  ['I', 'Borderlands'], ['II', 'Cartographer’s Kingdom'], ['III', 'The Forest'], ['IV', 'Sovereign Realms'],
  ['V', 'Hidden Highways'], ['VI', 'Hexadecimal Dominion'], ['VII', 'Edge of the World'],
] as const;
export const regions = roman.map(([id, name]) => ({
  id, name, rooms: atlas.rooms.filter(room => room.region === id).map(room => short(room.id)),
}));

/** Ink marks under Network observations in the Great Atlas. */
export const marks = [
  ['⇄', 'Road drawn', 'Two neighbours on a link reached each other.'],
  ['✦', 'Settlement lit', 'A router learned a route to this place.'],
  ['⊘', 'Destination faded', 'A router marked this place unreachable.'],
  ['◈', 'VRF dimension', 'One router kept separate routing tables here.'],
  ['☾', 'IPv6 sky', 'A host formed an IPv6 address here.'],
] as const;

const mapKey = chapter('map-key', 'Notebook and map key', 'Reference',
  p('Atlas draws roads for boots. Routers keep their own lists. Before you trust a line on any map, ask who drew it and what it carries.'),
  { heading: 'What does this line mean?', id: 'map-key/lines' },
  list(
    ['Road · Where can I walk?', 'A road joins two rooms, and you can walk it both ways. It says nothing about packets.'],
    ['Link · Who is next door?', 'Two interfaces on the same link are neighbours. A frame travels this far and no farther.'],
    ['Route · Which way for a letter?', 'A route is a router’s entry for a prefix. It names a next hop or an exit. It is a plan, and a delivery needs a witness.'],
    ['District, area and kingdom', 'In the city a district is a VLAN. Here an area divides one routing protocol, a VRF gives one router a separate table, and an autonomous system is a kingdom with its own policy. A room can sit inside several of these at once.'],
  ),
  { heading: 'Letters and numbers', id: 'map-key/codes' },
  list(
    ['R, C and W', 'R01–R12 are rooms in ', first('atlas', 'the Underworld'), '. C01–C12 are rooms in ', second('atlas', 'the Iron City'), '. W01–W24 are out here.'],
    ['O · Objective', 'Say the realm along with the number. Each realm has its own O01. In the Wilderness O01 belongs to W01, O02 to W02 and so on up to O24. The hearing asks for O01–O23.'],
    ['X · Ticket', 'Eight tickets, X1–X8. ', see('names/tickets', 'Their names and rooms'), ' are in the register.'],
    ['IC and EW', 'IC marks a choice made in the Iron City. EW marks one made in the Endless Wilderness.'],
  ),
  { heading: 'Seven regions', id: 'map-key/regions' },
  p('A card names the region each time you cross into another one.'),
  ...regions.flatMap(({ id, name, rooms }): Block[] => [
    { heading: 'Region ' + id + ' · ' + name, id: 'map-key/region-' + id },
    { links: rooms.map(place) },
  ]),
  { heading: 'Closed roads', id: 'map-key/gates' },
  list(
    ...atlas.gates.map((gate): Entry => [
      'Into ' + short(gate.to),
      'File ' + words(gate.requires.map(short)) + '. ',
      ...(gate.from.length > 1 ? ['The roads from ' + words(gate.from.map(short).sort()) + ' then open together.']
        : ['The road from ' + short(gate.from[0]!) + ' then opens.']),
    ]),
    ['The Postern door', second('atlas/C12', 'C12'), ' and ', place('W01'), ' face each other. The door needs a signed service ruling and a filed handover. IC-E3 seals it both ways. You can still start or resume Level 3 from the title.'],
    ['The ship at W24', 'A future boundary. You can read about the Great Crossing, but you can’t board.'],
  ),
  { heading: 'Marks on the Great Atlas', id: 'map-key/marks' },
  list(
    ['Double ring', 'You are here.'],
    ['Dashes', 'This road is closed. Select the room to read what opens it.'],
    ['Unexplored', 'A way out to a room you haven’t visited. You can’t fast travel there yet.'],
    ...marks.map(([symbol, name, note]): Entry => [symbol + ' ' + name, note]),
  ),
  p('Each ink mark comes from one test in one room. Fast travel adds none.'),
  { heading: 'In the notebook', id: 'map-key/notebook' },
  list(
    ['Proof', 'A current field result that counts toward the hearing. Only the instrument in the room can file one.'],
    ['Open leads', 'The proofs still due, with the room for each.'],
    ['Hypothesis', 'Your own guess. Use Compare a reading to mark it Supports or Contradicts. It earns no proof.'],
    ['Stale readings', 'Readings from an earlier attempt or setup. They explain what happened then. Take a fresh one for now.'],
    ['Help history', 'The hints you opened. Asking for help never changes a proof.'],
    ['Past segments', 'Notes and choices kept after a return or a replay. They are history and prove nothing new.'],
  ),
  p('For the city’s cables and trees, see ', second('map-key', 'the key in Volume II'), '.'),
);

// ------------------------------------------------------------ Glossary

type Station = {
  readonly room: string;
  /** Names a control in the room, so the reader can find the example. */
  readonly look: string;
  readonly entries: readonly (readonly [term: string, meaning: string])[];
};

export const glossary: readonly Station[] = [
  { room: 'W01', look: 'Look at NQ letter. Which addresses belong to the letter, and which to its envelope?', entries: [
    ['Packet and frame', 'The packet is the letter. It carries the IP addresses of the sender and the final reader. The frame is an envelope for one link. A router takes the packet out and puts it in a new frame for the next link.'],
    ['Router', 'A device that forwards packets between networks by looking up the destination IP address.'],
    ['Default gateway', 'The local router a host uses when it has no more specific route to a destination.'],
    ['Next hop', 'The neighbour that receives the packet for this leg. It shares a link with the sender of the frame.'],
    ['ARP · Address Resolution Protocol', 'Asks one local link which MAC address goes with an IPv4 address on that link.'],
    ['TTL · Time to live', 'A count in the IPv4 header. Each router that forwards the packet lowers it. A packet whose count runs out is discarded, so a lost letter can’t circle forever.'],
    ['IPv4 header checksum', 'A check over the IPv4 header alone. It says nothing about the message inside.'],
    ['Proxy ARP', 'A router answers an ARP question for an address on another network, using its own MAC address.'],
  ] },
  { room: 'W02', look: 'Use folding fence. Where does each plot begin, and where could it begin?', entries: [
    ['Prefix', 'The leading bits that every address in a block shares. The number after the slash counts them. A longer prefix means a smaller block.'],
    ['Subnet', 'A block cut from a larger one. It begins on a boundary of its own size.'],
    ['Network address and directed broadcast', 'The first and last addresses of an ordinary IPv4 subnet. Hosts don’t use either one.'],
    ['VLSM · Variable-length subnet masks', 'Cutting one block into subnets of different sizes.'],
    ['/31 and /32', 'A /31 is a pair of addresses for a point-to-point link. A /32 is one address. Neither follows the farm rule for first and last addresses.'],
    ['CIDR and summary', 'Classless Inter-Domain Routing lets a prefix have any length. A summary covers several prefixes with one shorter prefix. Check what else falls inside it.'],
    ['Private, shared, link-local and loopback', 'Private addresses are for use inside an organisation. Shared space sits between a provider and its customers. Link-local addresses stay on one link. Loopback addresses stay inside the host.'],
  ] },
  { room: 'W03', look: 'Use X2 loan cart. Read both books before and after the king falls asleep. Which one changed?', entries: [
    ['First-hop redundancy', 'Two or more routers share a gateway address, so hosts keep the same one when a router fails.'],
    ['Virtual IP and virtual MAC', 'The gateway addresses that belong to the group. In HSRP the router on duty answers for both.'],
    ['HSRP, VRRP and GLBP', 'Henry and Harriet use the Hot Standby Router Protocol, from Cisco. The Virtual Router Redundancy Protocol is an open standard. The Gateway Load Balancing Protocol, also from Cisco, can give hosts different virtual MACs.'],
    ['Active and standby', 'In HSRP the active router forwards for the group. The standby router waits to take over.'],
    ['Hello and hold time', 'A hello says a router is still there. The hold time is how long its neighbours wait without one.'],
    ['Preemption', 'Lets a router with higher priority take the active role from one that is still working.'],
    ['Gratuitous ARP', 'An ARP message that nobody asked for. It announces a mapping to the whole link.'],
    ['SVI, subinterface and routed port', 'Three ways to give a router an interface in a network. A switch virtual interface serves a VLAN. A subinterface serves one tagged VLAN on a shared cable. A routed port belongs to no VLAN.'],
  ] },
  { room: 'W04', look: 'Use X1 loan station. What can each layer’s witness see, and what can it not see?', entries: [
    ['DHCP · Dynamic Host Configuration Protocol', 'Lends a host an IPv4 address and other settings through an exchange of messages.'],
    ['DHCP relay', 'A router that passes a local request on to a server in another network.'],
    ['Lease and binding', 'A lease lends an address for a limited time. The binding is the server’s record of who has it.'],
    ['Dynamic ARP Inspection', 'A switch checks ARP claims against its records before passing them on.'],
  ] },
  { room: 'W05', look: 'Use Longshot’s desk. Name the prefix that matched before you name the next hop.', entries: [
    ['RIB · Routing information base', 'Professor Ribbit’s ledger. It holds routes and where each one came from.'],
    ['FIB · Forwarding information base', 'Fibber’s copy, built for speed. It gives each packet its next hop and exit.'],
    ['Longest prefix match', 'Among the installed routes that match a destination, the one with the longest prefix is used.'],
    ['Administrative distance', 'A router’s own ranking of route sources. It compares routes to the same prefix. It never travels with the packet.'],
    ['Metric', 'A routing protocol’s own measure of a path. Metrics from two protocols can’t be compared.'],
    ['ECMP · Equal-cost multipath', 'Two or more equal routes installed together. The router decides how to share packets among them.'],
    ['Recursive lookup', 'Looking up a route’s next hop in the table again until it leads to a connected link.'],
    ['Adjacency · Annie’s kind', 'The local link details needed to build a frame for a next hop. OSPF uses the same word for something else.'],
  ] },
  { room: 'W06', look: 'Use drawbridge. Which road did the test itself take?', entries: [
    ['Static route', 'A route someone typed in. It doesn’t learn about a break farther along.'],
    ['Host route and default route', 'A host route names one address. A default route matches every destination, so any longer match beats it.'],
    ['Floating static route', 'A backup with a higher administrative distance. It is installed when the preferred route to the same prefix goes away.'],
    ['Tracking', 'Ties a route to the result of a test. When the test fails, the route is withdrawn.'],
    ['Null0', 'An exit that discards packets. The Black Hole looks after it.'],
    ['BFD · Bidirectional Forwarding Detection', 'A quick exchange between two peers that notices when the path between them fails. It says nothing about the road past the peer.'],
    ['PPP and PPPoE', 'The Point-to-Point Protocol sets up a link between two ends, then the protocols that will use it. PPP over Ethernet carries it in Ethernet frames, which leaves less room for the packet.'],
  ] },
  { room: 'W07', look: 'Use Ripley. Who told each frog about the mill?', entries: [
    ['Distance vector', 'Routers tell their neighbours how far away each network is. Nobody sees the whole map.'],
    ['RIP · Routing Information Protocol', 'Measures distance in hops. It has no measure of speed. One reserved distance means unreachable.'],
    ['Count to infinity', 'Stale news goes round a loop, and the distance grows with every trip.'],
    ['Split horizon', 'A router leaves a route out of updates sent through the interface where it learned that route.'],
    ['Route poisoning and poison reverse', 'Poisoning announces a lost route as unreachable. Poison reverse announces a route as unreachable to the neighbour it came from.'],
    ['Timeout and garbage collection', 'Two RIP timers. The first ends a route that nobody refreshes. The second removes it from the table later.'],
  ] },
  { room: 'W08', look: 'Use Prince Ripley II. What is written on each invitation, and what is missing?', entries: [
    ['Classful and classless', 'A classful protocol assumes a mask from the address. A classless one sends the prefix length with the route. RIPv1 is classful. RIPv2 is classless.'],
    ['Automatic summary', 'At the edge of a classful network, the router announces that whole network in place of its subnets.'],
    ['Discontiguous networks', 'Subnets of one classful network with a different network between them.'],
    ['Passive interface', 'In RIP, the router stops sending updates out of this interface. The pond grate shows what its neighbours still hear.'],
    ['Update authentication', 'RIPv2 can carry proof that an update came from a router with the right key. The receiver checks it before using the update.'],
  ] },
  { room: 'W09', look: 'Use Dijkstra. Add up each thread from the same starting router.', entries: [
    ['Link state', 'Each router describes its own links. The routers share the descriptions and each works out paths for itself.'],
    ['OSPF · Open Shortest Path First', 'A link-state protocol. Its messages ride directly in IP packets.'],
    ['Neighbour states and adjacency', 'Two routers go from a first hello to 2-Way, and some pairs go on to Full. Full means their link-state databases agree.'],
    ['LSA · Link-state advertisement', 'One description in the shared database. Different types describe routers, networks and outside routes.'],
    ['Cost', 'The number OSPF gives an interface for sending. A path costs the sum of its links.'],
    ['SPF · Shortest path first', 'Dijkstra’s calculation. It finds the lowest-cost path from one router to every place in the map, and keeps ties.'],
    ['Router ID', 'A 32-bit name for a router, written like an IPv4 address. It doesn’t have to be an address you can reach.'],
  ] },
  { room: 'W10', look: 'Use Dora. Write down who already holds a seat before a new candidate walks in.', entries: [
    ['Area and Area 0', 'An area limits how far detailed link descriptions travel. Area 0 is the backbone that joins the others.'],
    ['ABR and ASBR', 'An area border router belongs to more than one area. An autonomous system boundary router brings in routes from outside OSPF.'],
    ['DR and BDR', 'On a shared network, a designated router and a backup keep adjacencies with everyone, so the other routers needn’t pair up with each other.'],
    ['Stub, totally stubby and NSSA', 'Areas that keep out some kinds of advertisement. A not-so-stubby area can still bring in outside routes of its own. The bench shows which cards each one stops.'],
    ['Area summary', 'An area border router announces one prefix for many routes inside an area. A Null0 route catches packets for the gaps.'],
  ] },
  { room: 'W11', look: 'Use Eddie. Keep your neighbour’s number apart from your own total.', entries: [
    ['EIGRP and DUAL', 'The Enhanced Interior Gateway Routing Protocol uses the Diffusing Update Algorithm to choose loop-free paths.'],
    ['Reported distance', 'The distance your neighbour says it has.'],
    ['Feasible distance', 'The lowest distance your router has had to this place since the route last settled. It can be lower than today’s cost.'],
    ['Successor and feasible successor', 'The successor is the next hop in use. A feasible successor is a spare that has passed the feasibility test.'],
    ['Feasibility condition', 'Compares a neighbour’s reported distance with your feasible distance. A neighbour that passes can’t be sending the packet back through you.'],
    ['Active, passive and query', 'A passive route is settled. An active one has no safe spare, so the router queries its neighbours and waits for replies.'],
    ['SIA · Stuck in active', 'A query that has waited too long for a reply.'],
    ['Variance', 'Lets EIGRP share traffic over paths with unequal cost. Ask Eddie whether cost is the only test.'],
    ['Stub router', 'An EIGRP router that tells its neighbours not to send it queries. An OSPF stub area is a different thing.'],
  ] },
  { room: 'W12', look: 'Use Isidora. Mark where the area ends and the system identifier begins.', entries: [
    ['IS-IS · Intermediate System to Intermediate System', 'A link-state protocol. An intermediate system is a router.'],
    ['NET · Network entity title', 'The router’s name in IS-IS. It holds an area, a system identifier and a final selector.'],
    ['Level 1 and Level 2', 'Level 1 works inside an area. Level 2 joins areas. A router can do both. The levels in the game’s title are something else again.'],
    ['Attached bit', 'A Level 1–2 router sets it to tell Level 1 routers that it can reach other areas.'],
    ['TLV · Type, length and value', 'A small labelled box. The type says what is inside and the length says where it ends, so new kinds can be added.'],
    ['DIS and pseudonode', 'On a shared network, a designated intermediate system speaks for the network itself. The pseudonode stands for that network in the map.'],
  ] },
  { room: 'W13', look: 'Use Baron von BGP. Read the number in the greeting and the number the other side expects.', entries: [
    ['AS · Autonomous system', 'A network, or group of networks, under one routing policy. The realms call it a kingdom.'],
    ['BGP · Border Gateway Protocol', 'Carries routes between kingdoms, and across one. Its sessions run over TCP.'],
    ['eBGP and iBGP', 'An external session joins two autonomous systems. An internal one joins routers in the same system.'],
    ['Established', 'The session state in which routes can be exchanged. It doesn’t show that any route is usable.'],
    ['NEXT_HOP', 'The address to forward toward. The router must be able to reach it before it can use the route.'],
    ['AS_PATH', 'The list of autonomous systems a route has passed through. A router uses it to spot its own number coming back.'],
    ['Hold time and keepalive', 'The longest silence a session allows, and the small message that breaks the silence.'],
  ] },
  { room: 'W14', look: 'Use Lord Local Preference. Find the first line where the two offers differ.', entries: [
    ['Best path selection', 'BGP compares attributes in a fixed order. The first difference that counts decides. The cards show the order used here.'],
    ['LOCAL_PREF', 'A preference shared inside one autonomous system. The cards show which value wins.'],
    ['Weight', 'A Cisco value that stays on one router.'],
    ['MED · Multi-exit discriminator', 'A hint to a neighbouring system about which entrance to use.'],
    ['Community', 'A tag on a route. It has an effect only where a policy acts on it.'],
    ['Prepending', 'Adding extra copies of your own number to AS_PATH, so the path looks longer to others.'],
    ['Route reflector and confederation', 'Two ways to avoid a session between every pair of internal routers. A reflector passes routes on. A confederation splits one system into smaller members.'],
    ['RPKI and origin validation', 'The Resource Public Key Infrastructure holds signed records of who may originate a prefix. Validation compares a route’s origin with them. Policy decides what to do next.'],
  ] },
  { room: 'W15', look: 'Use library. Follow one request from its own table to the desk and back.', entries: [
    ['VRF · Virtual routing and forwarding', 'A separate routing table inside one router. The same address can appear in two of them without a clash.'],
    ['NAT and PAT', 'Network address translation rewrites an address. Port address translation also uses ports, so several conversations can share one address.'],
    ['Inside and outside, local and global', 'Inside hosts are on your own side of the translator. A local address is the one seen from inside. A global address is the one seen from outside.'],
    ['ACL · Access control list', 'A list of rules read in order. The first match decides. If nothing matches, the packet is denied.'],
    ['uRPF · Unicast reverse path forwarding', 'Checks a packet’s source against the routing table. Strict mode also cares which interface it arrived on. Loose mode doesn’t.'],
    ['Redistribution and route tag', 'Redistribution carries routes from one protocol into another. A tag marks where a route came from, so a filter can recognise it later.'],
    ['Policy-based routing', 'Chooses a next hop by a rule, such as the packet’s source, before the ordinary lookup.'],
  ] },
  { room: 'W16', look: 'Use Pimothy. Check which way each copy should arrive before you send it on.', entries: [
    ['Multicast group', 'One address for everyone who has asked to listen. A sender doesn’t need a list of them.'],
    ['IGMP and snooping', 'Hosts use the Internet Group Management Protocol to report the IPv4 groups they want. A switch that snoops reads those reports to choose its ports.'],
    ['Querier', 'The router or switch that asks who is still listening. Without its questions, memberships can expire.'],
    ['PIM and the rendezvous point', 'Protocol Independent Multicast builds trees between routers. A rendezvous point is where senders and listeners first meet.'],
    ['Shared tree and source tree', 'A shared tree has its root at the rendezvous point. A source tree has its root at the sender.'],
    ['RPF · Reverse path forwarding', 'A router accepts a multicast copy only on the interface that leads back toward the root of the tree.'],
  ] },
  { room: 'W17', look: 'Use Gregory. Add up everything he wraps around the letter.', entries: [
    ['Tunnel, underlay and overlay', 'A tunnel puts one packet inside another. The underlay carries the outer packet. The overlay is the network the inner packet sees.'],
    ['GRE · Generic Routing Encapsulation', 'A simple wrapper that can carry many protocols. It doesn’t hide what’s inside.'],
    ['MTU · Maximum transmission unit', 'The largest packet a link can carry. A wrapper takes some of that room.'],
    ['Path MTU Discovery', 'The sender learns the smallest size on the path from error messages. If a filter drops the errors, big packets vanish quietly.'],
    ['IPsec, ESP and AH', 'IPsec protects IP packets. Encapsulating Security Payload can encrypt them. Authentication Header checks them without hiding them.'],
    ['6in4', 'Carries an IPv6 packet directly inside an IPv4 packet.'],
    ['DMVPN and NHRP', 'Dynamic Multipoint VPN lets spokes build tunnels to each other. The Next Hop Resolution Protocol tells them which outer address to use.'],
    ['LISP · Locator/ID Separation Protocol', 'Keeps a host’s identity apart from its location. A map gives the locator to send to.'],
  ] },
  { room: 'W18', look: 'Use Montgomery. Read the stack from the top at every stop.', entries: [
    ['MPLS label', 'A short tag that a router can act on without looking up the IP destination. Labels can be stacked. The top one is read first.'],
    ['Push, swap and pop', 'Add a label, replace the top one, or remove it.'],
    ['LSP and LDP', 'A label-switched path is the route a labelled packet follows. The Label Distribution Protocol is one way for routers to agree on labels.'],
    ['Penultimate hop popping', 'The second-last router removes the transport label, so the last router has less to do.'],
    ['Route distinguisher and route target', 'A distinguisher keeps two customers’ equal prefixes distinct. A target says which tables may import a route.'],
    ['VXLAN and VNI', 'Virtual Extensible LAN carries Ethernet frames in UDP over an IP network. The VXLAN network identifier says which tenant segment a frame belongs to.'],
    ['EVPN', 'Ethernet VPN uses BGP to announce where MAC and IP addresses are.'],
    ['Pseudowire', 'Carries link-layer traffic across a core, as if along one long cable.'],
    ['Segment routing', 'The sender lists the segments a packet should follow. Over MPLS, the list is a stack of labels.'],
  ] },
  { room: 'W19', look: 'Use rune gate. Write out all the groups before you shorten any.', entries: [
    ['IPv6 address and hextet', 'An IPv6 address has 128 bits, written as eight groups. A hextet is one group of 16 bits.'],
    ['Double colon', 'Stands for a run of zero groups. Colonel Colon has firm views on how often you may use it.'],
    ['Canonical form', 'One agreed spelling for each address. Other spellings can still be valid.'],
    ['Interface identifier', 'The part of the address after the subnet prefix.'],
    ['Modified EUI-64', 'An older way to make an interface identifier from a MAC address. Hosts now prefer identifiers that don’t reveal the MAC.'],
  ] },
  { room: 'W20', look: 'Use Effie’s ferry. Could an answer find its way back to that source?', entries: [
    ['Scope', 'How far an address is meant to be used. Check the source as well as the destination.'],
    ['Global unicast and unique local', 'A global unicast address can be used across networks. A unique local address is for private use, and isn’t routed on the public internet.'],
    ['Link-local address and zone', 'Every IPv6 interface has a link-local address. Two links can use the same one, so a zone says which link you mean.'],
    ['Multicast in IPv6', 'IPv6 has no broadcast. It sends to groups, such as all nodes or all routers on a link.'],
    ['Anycast', 'One address on several interfaces. Routing takes the packet to the nearest one.'],
    ['Unspecified and loopback', 'The unspecified address means no address yet. The loopback address means this host.'],
  ] },
  { room: 'W21', look: 'Use Friendship dock. Who can hear the question, and who should answer it?', entries: [
    ['NDP · Neighbor Discovery Protocol', 'Does ARP’s job for IPv6, and also finds routers. Its messages are part of ICMPv6.'],
    ['Neighbor Solicitation and Advertisement', 'The question about a neighbour’s address, and the answer.'],
    ['Solicited-node group', 'A multicast group worked out from part of an address. Hearing the question doesn’t mean the address is yours.'],
    ['Router Solicitation and Advertisement', 'A host asks for routers. A router announces itself, its prefixes and some settings.'],
    ['SLAAC · Stateless address autoconfiguration', 'A host builds its own address from an advertised prefix.'],
    ['DAD · Duplicate Address Detection', 'A host asks whether anyone already has an address before using it. Until then the address is tentative.'],
    ['DHCPv6', 'Can give IPv6 hosts addresses or other settings. Check which message names the default router.'],
  ] },
  { room: 'W22', look: 'Use Osprey’s globe. Say the exit along with the next hop.', entries: [
    ['Hop Limit', 'IPv6’s name for the count that IPv4 calls time to live.'],
    ['Link-local next hop', 'A neighbour’s link-local address used in a route. The same address can exist on several links, so the route also names the exit.'],
    ['OSPFv3', 'OSPF for IPv6. Read which addresses its neighbours use to talk.'],
    ['EIGRP for IPv6', 'The same choice of successors, with IPv6 prefixes. It rebuilds the Citadel under the DUAL Accord.'],
    ['RIPng, IS-IS and multiprotocol BGP', 'Three more protocols that can carry IPv6 routes. They have optional exhibits here.'],
    ['Packet Too Big', 'An ICMPv6 message to the sender with the size that would have fitted.'],
    ['Fragment', 'A piece of a packet that was too large to send whole. IPv4 and IPv6 differ on who may cut one. Ask the globe.'],
  ] },
  { room: 'W23', look: 'Use Friendship bridge. Keep the port number with the address.', entries: [
    ['Dual stack', 'A host or router that runs IPv4 and IPv6 side by side. It needs no translator to reach either family.'],
    ['A and AAAA records', 'DNS answers with addresses. An A record holds an IPv4 address and an AAAA record holds an IPv6 one.'],
    ['DNS64', 'Makes an AAAA answer from an A record, so an IPv6-only host has somewhere to send.'],
    ['NAT64', 'Translates between IPv6 and IPv4 packets. Check which side started the conversation.'],
    ['Binding and session', 'The translator’s notes. A binding pairs an inside address and port with an outside pair. A session also remembers the other end.'],
    ['MSS · Maximum segment size', 'The most TCP data one end will accept in a segment. It doesn’t count the headers, and it doesn’t apply to UDP.'],
  ] },
  { room: 'W24', look: 'Use Last Router. Read the way out, then start at the receiver and read the way home.', entries: [
    ['Ping and echo', 'An ICMP echo asks a host to reply. A reply shows that this address answered. It says nothing about a service on the host.'],
    ['Traceroute', 'Sends probes with a small hop count and raises it a step at a time, to see which routers report back.'],
    ['Star', 'No answer arrived in time. The reason still needs a witness.'],
    ['Route leak', 'A route announced beyond where it should go. It can pull letters off their road.'],
    ['Convergence', 'The routers have finished reacting to a change and agree again. Noticing a failure is only the start.'],
    ['Return path', 'The way the answer takes. Each router on it makes its own choice, so it can differ from the way out.'],
    ['Certify', 'To sign that you saw delivery and the reply under the conditions you tested.'],
  ] },
];

/** One word, several jobs. Each row points to the volume that taught it first. */
const doubles: readonly Entry[] = [
  ['Level', 'On the title screen, a level is a realm of the game. In IS-IS it is part of the routing system. ', place('W12'), '.'],
  ['Adjacency', 'Annie’s is a ready-made envelope at W05. OSPF’s is a full exchange of maps at W09.'],
  ['Root', 'In the city, the root bridge is where a spanning tree is measured from. At W16 a multicast tree has a root too. See ', second('glossary', 'Words on the brass dies'), '.'],
  ['Learning', 'A switch learns a MAC address from an arriving frame. A router learns a route from another router, or from you.'],
  ['Backup', 'A floating route, a backup designated router and a feasible successor each wait for a different failure.'],
  ['Active and passive', 'An active HSRP router is on duty. An active EIGRP route is in trouble. A passive interface keeps quiet, and a passive EIGRP route is fine.'],
  ['Carrier and evidence', 'Carrier is still only a sign of a live link. Fresh and stale readings work as they did in ', first('glossary', 'Words on the workbench'), '.'],
];

const terms = chapter('glossary', 'Words on the signposts', 'Glossary',
  p('The words are filed by the room where you first need them. Use Find for a term, then take the question to the room. The numbers and answers stay in the rooms.'),
  p('For Layer 1 words, open ', first('glossary', 'Words on the workbench'), ' in Volume I. For Ethernet words, open ', second('glossary', 'Words on the brass dies'), ' in Volume II. For titles and codes, see ', see('names', 'Names in the register'), '.'),
  { heading: 'One word, several jobs', id: 'glossary/doubles' },
  { entries: doubles },
  ...glossary.flatMap(({ room, look, entries }): Block[] => [
    { heading: place(room).label, id: 'glossary/' + room },
    p(see('atlas/' + room, 'Find ' + room + ' in the Atlas'), ' · ' + look),
    { entries },
  ]),
);

// ------------------------------------------------- Edition and credits

const credits = chapter('colophon', 'Edition & credits', 'Endpapers',
  p('Volume III · The Pathfinder’s Field Guide. The Endless Wilderness, from the Outer Postern to the Great Crossing. The Network Layer, W01–W24.'),
  p('Three-world edition · December 2026 · Campaign data 3.0.0.'),
  { heading: 'Which copy is on your desk?', id: 'colophon/editions' },
  list(
    ['Volume I · The Underworld', 'R01–R12, the Physical Layer. Its spoiler FAQ is marked Edition 1.2, 15 DEC 2026. A copy that ends at the Iron Threshold (R12) is still right about the repair.'],
    ['Volume II · The Iron City', 'C01–C12, the Data Link Layer. Its spoiler FAQ is marked Campaign data 2.0.0. A copy that calls the Postern a future road is still right about the city. The road now leads to W01.'],
    ['Volume III · The Endless Wilderness', 'W01–W24. Its spoiler FAQ is marked Campaign data 3.0.0. If your copy lists only two field guides, it is older than this one.'],
  ),
  p('The three realms share one account slot. For saving, trust the newest volume. See ', see('saving', 'Where the book spends the night'), '.'),
  { heading: 'Where are the printouts?', id: 'colophon/unfinished' },
  p('This copy includes the two-sided route ticket and six field worksheets. Find the answer keys at the end of the spoiler FAQ.'),
  { heading: 'Who made the Wilderness?', id: 'colophon/wilderness' },
  p('Game and guides © 2026 John Capobianco and Network Quest contributors. John Capobianco directed the project with assistance from OpenAI Codex and Anthropic’s Claude. Three.js draws the scenes.'),
  list(
    ['Game and rules', 'Codex assisted with the 24 encounters, their network models and the tests. Claude has assisted with later changes.'],
    ['This book', 'Codex assisted with the 29 chapters from Atlas’s letter to the last page on saving, the spoiler FAQ, the route ticket and the field engineering worksheets. Claude assisted with the walkthroughs, contents, map key, names, glossary and these notes.'],
    ['Rooms', 'Built in Blender. Codex assisted with W01–W23. Claude finished the checks on W17–W20, W22 and W23, and assisted with W24.'],
    ['Characters', 'Modelled in Blender. Codex assisted with the Hall and Lanterns casts, Atlas, The Lost, The Black Hole and Border Guardian Phoenix. Claude assisted with the other 38.'],
    ['Props', 'Modelled in Blender. Codex assisted in W01–W05 and W21. Claude assisted in W06–W20 and W22–W24.'],
    ['Inspection bench', 'Claude assisted with its three Blender models, their pictures, the viewer and the text. The pictures are drawn from the models, with no image generator.'],
    ['Paintings', 'OpenAI image generation made the 75 character portraits, the 6 crystal and glass variants, the 72 painted room layers, the 48 item and teaching pictures and the 14 pictures of this volume, its frontispiece and 13 chapter openers, from written descriptions. Codex wrote the prompts for the 13 portraits and 6 layers that were issued earlier, and Claude wrote the rest. Both prepared the files.'],
    ['Drawn art', 'Claude assisted with the rune key at W19 and the seven region cards. They are drawings, with no image generator.'],
    ['Music', 'Written as notes and played by the project’s own synthesizers. Codex assisted with the pieces for W01–W16 and the W21 suite. Claude assisted with the pieces for W17, W22, W24 and the four verdicts.'],
    ['Room sound', 'Synthesized, with no recordings. Codex assisted in W05 and W21. Claude assisted in the other rooms that have sound.'],
    ['Voices', 'Kokoro, a speech model, reads 120 lines in all 24 rooms. No actor was recorded.'],
  ),
  { heading: 'The first two volumes', id: 'colophon/earlier' },
  p('OpenAI Codex assisted with the writing, programming, modelling and sound design of the Underworld and the Iron City. The rooms were built in Blender. OpenAI image generation made room layers, portraits and teaching pictures. ACE-Step generated the Underworld music, mixed in Audacity. Codex composed the Iron City score. Kokoro voiced selected lines. The full notes are in the ', first('colophon', 'credits of Volume I'), ' and the ', second('colophon', 'credits of Volume II'), '.'),
  { heading: 'Credit and reuse', id: 'colophon/reuse' },
  p('Original code and build scripts use Apache-2.0. Original writing, art and audio use CC BY 4.0 to the extent the project controls the rights. Credit “Network Quest — John Capobianco and contributors”, link the project and licence, keep notices and describe changes. No exclusive rights over generated material are claimed. Third-party works keep their own terms.'),
  p('The Wilderness artwork, sound and project files are indexed at ', sources.wilderness,
    '. The media register lists the pictures, models and audio for this edition.'),
  p('The published two-realm edition lists Underworld media at ', sources.underworld,
    ' and Iron City media at ', sources.ironCity, '. Links open in a new tab.'),
  { links: [
    tab('../../credits/media.html#field-guides', 'Sources for all three field guides'),
    tab('../../credits/media.html', 'Media credits and editable sources'),
    tab('../../credits/notices.txt', 'Software notices and full license texts'),
    tab('https://creativecommons.org/licenses/by/4.0/', 'Creative Commons Attribution 4.0'),
    tab(sources.project, 'Game source for all three worlds'),
    tab(sources.project + '/tree/' + sources.wilderness + '/assets-src/spec007', 'Editable Wilderness artwork and sound'),
    tab(sources.project + '/tree/' + sources.earlierRelease, 'Published source for the two-realm edition'),
  ] },
);

// ------------------------------------------------------------ Contents

const back = [mapKey, names, terms, credits] as const;
const opening = manuscript.findIndex(({ id }) => id === 'controls') + 1;
const field = manuscript.findIndex(({ id }) => id === 'fieldcraft') + 1;
/** Chapter IDs and titles for the third column, in the order navigation.ts binds them. */
export const contents = [...manuscript.slice(0, opening), { id: 'atlas', title: 'The Illustrated Wilderness Atlas' },
  ...manuscript.slice(opening, field), fieldBench, ...manuscript.slice(field), ...walkthroughs, ...cast, ...back].map(({ id, title }) => [id, title] as const);

const volumes = chapter('volumes', 'Three field guides', 'Contents',
  p('Follow one letter through three realms. The Titan asks whether its bits survived the journey. The Switchmaster wants to know who got a copy. Atlas would like to know which way it went, and whether anyone wrote back.'),
  p('Start with any volume. Each level has its own start on the title screen, and Level 3 needs no earlier purchase or completion. Reading ahead changes no save.'),
  { shelf: [
    { heading: 'I · The Underworld', id: 'volumes/underworld', about: 'Physical Layer · R01–R12', links: index.underworld.map(([id, title]) => first(id, title)) },
    { heading: 'II · The Switchmaster’s Field Guide', id: 'volumes/iron-city', about: 'Data Link Layer · C01–C12', links: index['iron-city'].map(([id, title]) => second(id, title)) },
    { heading: 'III · The Pathfinder’s Field Guide', id: 'volumes/wilderness', about: 'Network Layer · W01–W24', links: contents.map(([id, title]) => see(id, title)) },
  ] },
  { heading: 'Take a copy on the road', id: 'volumes/print' },
  list(
    [tab('../../' + books.wilderness.sheet, 'The Pathfinder’s route ticket (PDF)'), 'Print at actual size on US Letter, landscape and double-sided. Flip on the short edge. Fold at the centre marks. There’s a blank ticket on the back.'],
    [tab('../../' + books.wilderness.worksheets, 'Field engineering worksheets (PDF)'), 'Print six portrait US Letter pages or type directly into the fields in a PDF reader. Find [WS01] through [WS06] in the Wilderness FAQ for the worked answers.'],
  ),
  { heading: 'Looking for the worked answers?', id: 'volumes/answers' },
  p('The three plain-text books contain full spoilers and open in a new tab. Use Find, then Find Next to pass the index.'),
  list(
    [tab('../../guides/network-quest-faq.txt', 'Spoiler FAQ · The Underworld'), 'Find [W12] for the original Threshold endings. In that book W12 is a chapter number. It has nothing to do with the temples.'],
    [tab('../../guides/iron-city-faq.txt', 'Spoiler FAQ · The Iron City'), 'Find [KEY] for entry, [IC01] for Customs or [REPLAY] for a fresh run.'],
    [tab('../../guides/wilderness/faq.txt', 'Spoiler FAQ · The Endless Wilderness'), 'Find [START] for the four letters, [EW01] for the first room, [TICKETS] for loans, or [RETURN] and [REPLAY] for another run.'],
  ),
  p('Not sure how old your copy is? Check ', see('colophon', 'Edition & credits'), '.'),
);

/** The sections this file owns. Their IDs match the first two volumes. */
export const references: readonly ReferenceChapter[] = [volumes, ...back];

/** Volume III in reading order. Navigation can add its Atlas and bench between these. */
export const chapters: readonly ManualChapter[] = [volumes, ...manuscript, ...back];

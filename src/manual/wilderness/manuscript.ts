// Copyright 2026 John Capobianco and Network Quest contributors.
// Reader code: Apache-2.0. Original writing: CC BY 4.0.
// Portraits: assets-src/spec007/images/NOTICE.md and reference.json.
// Chapter openers: assets-src/spec007/images/volume3.NOTICE.md and volume3.receipt.json.
import atlas from '../../../content/spec007/map.json' with { type: 'json' };
import practices from '../../../content/spec007/practices.json' with { type: 'json' };
import type { ManualChapter } from '../chapters';
import { webAccess } from '../web-access';
import openerData from './openers.json' with { type: 'json' };

type Room = keyof typeof practices.rooms;
type Link = { readonly href: string; readonly label: string };
type Line = readonly (string | Link)[];
type Entry = readonly [term: string | Link, ...definition: Line];
type Portrait = {
  readonly assetId: string;
  readonly roomId: 'spec007:W05' | 'spec007:W21';
  readonly src: string;
  readonly alt: string;
  readonly caption: string;
};
type Block = { paragraph: Line } | { entries: readonly Entry[] } | { portrait: Portrait };
export type FieldChapter = ManualChapter & { readonly body: readonly Block[] };

const p = (...paragraph: Line): Block => ({ paragraph });
const list = (...entries: readonly Entry[]): Block => ({ entries });
const see = (id: string, label: string): Link => ({ href: '#' + id, label });
function place(code: Room) {
  const room = atlas.rooms.find(row => row.id === practices.rooms[code].roomId);
  if (!room) throw Error('Missing Wilderness plate reference for ' + code);
  return see('atlas/' + code, code + ' · ' + room.name);
}

// The two printed lines lead to separate activities in the same room.
// Preserve the named controls in print as well as the Atlas link on screen.
function stop(code: Room, control: string, field: string, extra: string) {
  const { title, entry } = practices.rooms[code];
  return list([place(code), control, '. ', field],
    ['Optional practice · ' + title, entry, '. ', extra]);
}

function portrait(roomId: Portrait['roomId'], name: string, alt: string, caption: string): Block {
  return { portrait: { roomId, assetId: 'spec007:PORTRAIT-' + name,
    src: '../../assets/spec007/images/portraits/' + name + '.webp', alt, caption } };
}

function write(parent: HTMLElement, line: Line) {
  for (const word of line) {
    if (typeof word === 'string') parent.append(word);
    else {
      const link = document.createElement('a');
      link.href = word.href;
      link.textContent = word.label;
      parent.append(link);
    }
  }
}

// A wide painting at the head of some chapters, kept apart from the body so the
// words stay complete without it. Its alternative text says what is painted and
// no more. Receipt: assets-src/spec007/images/volume3.receipt.json.
type Opener = { readonly file: string; readonly alt: string; readonly caption: string };
const openers: Readonly<Record<string, Opener>> = openerData;

function opening({ file, alt, caption }: Opener) {
  const figure = document.createElement('figure');
  figure.className = 'notes-plate notes-opener';
  const image = document.createElement('img');
  image.alt = alt;
  image.width = 1200;
  image.height = 800;
  image.loading = 'lazy';
  image.src = import.meta.env.BASE_URL + 'guides/wilderness/openers/' + file + '.webp';
  const legend = document.createElement('figcaption');
  legend.textContent = caption;
  figure.append(image, legend);
  return figure;
}

function chapter(id: string, title: string, section: string, ...body: Block[]): FieldChapter {
  return { id, title, section, body, render() {
    const notes = document.createElement('div');
    notes.className = 'manual-notes wilderness-notes';
    const head = openers[id];
    if (head) notes.append(opening(head));
    for (const block of body) {
      if ('paragraph' in block) {
        const paragraph = document.createElement('p');
        write(paragraph, block.paragraph);
        notes.append(paragraph);
      } else if ('entries' in block) {
        const register = document.createElement('dl');
        for (const [term, ...definition] of block.entries) {
          const group = document.createElement('div');
          const heading = document.createElement('dt');
          const description = document.createElement('dd');
          write(heading, [term]);
          write(description, definition);
          group.append(heading, description);
          register.append(group);
        }
        notes.append(register);
      } else {
        const { assetId, src, alt, caption } = block.portrait;
        const figure = document.createElement('figure');
        figure.className = 'notes-plate';
        const image = document.createElement('img');
        image.dataset['asset'] = assetId;
        image.alt = alt;
        image.width = image.height = 384;
        image.loading = 'lazy';
        image.src = src;
        const legend = document.createElement('figcaption');
        legend.textContent = caption;
        figure.append(image, legend);
        notes.append(figure);
      }
    }
    return notes;
  } };
}

// Volume III · The Pathfinder’s Field Guide. Standalone and read-only.
// The contents, detailed reference, maps, cast and spoiler editions have
// their own sources. No game state is needed to open or print a chapter.
export const chapters: readonly FieldChapter[] = [
  chapter('first-steps', 'A letter from Atlas', 'At the Postern',
    p('Dear apprentice,'),
    p('This morning a village fell out of my book. I found it at noon, precisely where I’d left it. There was washing on the line. A small girl offered me a pear and asked why her grandmother had stopped writing.'),
    p('I wish I’d had a better answer.'),
    p('The Lost has been at the Great Atlas again. I put the village back in pencil, took a letter to the next bend and waited. A perfectly good road led away from the village. By dusk I had a very good drawing of that road and no idea how a letter could get home.'),
    p('Will you take this one? It has just two letters inside, NQ. There’s room in the margin for a second line. Please leave it blank until someone sees the reply.'),
    p('Yours, a little stuck in the doorway,'),
    p('Atlas the Antlered Moose, Pathfinder'),
    p('P.S. If a signpost on my left antler disagrees with one on my right, please take a reading before you straighten me out.'),
    list(
      ['Just arrived?', 'Choose ', see('origins', 'your letter'), ', try ', see('controls', 'the four verbs'), ' and meet ', see('letter', 'Gary at the counter'), '. You can start with this volume.'],
      ['Already on the road?', 'Look up ', see('roads', 'a closed road'), ', ', see('tickets', 'a ticket'), ' or ', see('company', 'a travelling companion'), '. The room numbers beside the field notes lead to the Illustrated Wilderness Atlas.'],
      ['About to sign?', 'Read ', see('accord', 'the two Accords'), ', ', see('verdict', 'the four verdicts'), ' and ', see('replay', 'what it costs to change your mind'), '. Check ', see('saving', 'where your adventure lives'), ' before leaving the game.'],
    ),
    p('This volume covers the Network Layer. If your copy of Volume II ends at the Postern, keep it for the city. This book picks up the letter on the far side. Worked solutions belong to the separate spoiler FAQ. Reading the library changes no save and earns no proof.'),
  ),

  chapter('origins', 'Whose letter is it?', 'At the Postern',
    portrait('spec007:W05', 'the-last-courier', 'The Last Courier climbs a ledge, a sealed letter tucked in a leather satchel.',
      'The Last Courier has a place for the reply. A very small place, but quite dry.'),
    p('The Underworld taught us to send signals. The Iron City taught us to carry a frame across a local link. Here a router has to choose the next leg. All four letters begin at ', place('W01'), '. Read the dispatch before you volunteer.'),
    list(
      ['The Blank Atlas · direct', 'At the title choose Start Level 3 · The Endless Wilderness, then Begin at the Outer Postern. No earlier purchase or completion is needed. Atlas lends you an unstamped example. At W01 find the sender and gateway for his new page. Your earlier levels start fresh and earn nothing from the loan.'],
      ['The Spare Road · IC-E1', 'After The Quiet Crown, the Root Bailiff wants two maps at W06. What happened before and after the distant span failed? The city tested its own spare. Gary needs a test that reaches farther.'],
      ['The Last Courier · IC-E2', 'One Good Branch got the Seal’s courier here by way of Birch. At W05 check the installed route and prepare the next envelope. Trace the answer for the sender. Even a good trip leaves the missing city span on the next shift’s list.'],
      ['The Dead Letter · IC-E3 after service', 'The Closed Postern bars the road. With an earlier signed IC-E1 or IC-E2 in this same adventure, choose Investigate the Dead Letter at the title. At W01 help the Postmistress distinguish an archived copy from a fresh test. If only the old verdict survives, she supplies an example with a blank receipt. The gate stays closed. The field link carries nothing through the city.'],
    ),
    p('Coming through from ', { href: '../#atlas/R12', label: 'Volume I · R12, the Iron Threshold' }, '? At ',
      { href: '../iron-city/#atlas/C12', label: 'Volume II · C12, Wilderness Postern' },
      ', you need the current signed IC-E1 or IC-E2 and a filed handover. Send to the gateway, check the local receipt and choose File the handover. Choose Check Wilderness routes, then Cross to the Outer Postern. The return walk is Return to C12 · Wilderness Postern while that door is open to you.'),
    p('Filed the receipt but lost the return to C12? If you started in Iron City and chose Play Level 1 later, your letter stays here while you work on the line. Choose Game → Resume earlier adventure. Finish the repair or bypass. At R12, choose Walk to Threshold Customs. You rejoin your city run at C01.'),
    p('IC-E3 alone gives you neither crossing nor archive. Replay Iron City can earn service again. For an independent start, read the warning on Replace this adventure · Begin at the Outer Postern. It replaces unsaved work in this tab, including earlier levels. Choose Cancel to keep that work.'),
    p('Already out here? Choose Resume Level 3 · The Endless Wilderness and the offered room. A later city ruling can close the door, but your existing expedition keeps its letter. See ', see('saving', 'room access and saving'), ' before leaving the game.'),
  ),

  chapter('controls', 'How to ask a tortoise', 'At the Postern',
    p('Gary can hold a conversation and a packet at the same time. It helps to tell him which one you want. Select a verb, then read the button it makes with the target.'),
    list(
      ['Walk · W', 'Approach a named object. For the roads between rooms, choose Scene or Game, then Walk or use the Atlas. A walk across the room can tell you quite a lot about a door. It won’t carry you through it.'],
      ['Look · L', 'Choose Look at NQ letter. What do you know before the envelope comes off?'],
      ['Talk · T', 'Try Talk to ARP Seal. Ask how far she can see. Evidence keeps captions. Choose Read for the full caption. From a room target, press Q (for quote) to read the reply and Escape to return to the target.'],
      ['Use · U', 'Work an instrument or hand something over. Check your prediction against what arrived. Back to room closes the reading.'],
      ['Your kit', 'Inventory (I) holds tools, Notebook (N) holds observations and Compendium (C) holds discoveries. Open Party to choose companions.'],
    ),
    p('Use Tab and Shift+Tab between controls and the arrow keys within a group. Enter opens a link. Enter or Space presses a button. The letter keys work with focus in the room, outside text fields. Escape backs out of the open window.'),
    p('Scene lists the same targets in words. Choose Low detail for a still picture or Text scene for a table of stations. Picture scene brings back the view you chose. Low detail follows you to the next room in this tab.'),
    p('Sound and reading has the same view controls and Text size. You can read at double size, use reduced motion and follow a trace in text with the sound off. Take the next step when you’re ready. The clocks in the experiments will wait.'),
    p('Choose Guides inside Notebook to check this room’s map as you write. Game and Controls explain the road back to Iron City. Choose Game, then Return to title to keep your place in this tab. Choose Resume Level 3 and the offered room to come back.'),
    p('Begin can start the music and room sound quietly. Gary may greet you at the gate. Talk always gives you the words, and some lines have a recording. In Sound and reading, look under Voices to play a line again. Set Voice volume to zero for silent dialogue. Stop music and Stop room sound work separately.'),
    p('Music, Effects and Voice follow you between levels. Set all three to zero for a quiet arrival. Ambience volume starts at the Effects level. Turn it down to soften the wind without losing the sound of your tools. The Wilderness remembers that choice in this tab until you sign out or reload.'),
    p('If a room fails to load, you are still at your last stop. Keep this tab open. A walk offers Retry. For fast travel or a start from the title, press the same button again. If the register says its routes did not load, close it and open it again. ', see('walk-recovery', 'When a trip goes wrong'), ' takes each one in turn. See ', see('saving', 'the expedition register'), ' before you reload.'),
  ),

  chapter('fieldcraft', 'A ticket with two sides', 'In the field',
    p('Fold a sheet of paper down the middle. On the left write what you expect. On the right leave a space for the name of the witness. If you run out of room on the left, it may be time to send a packet.'),
    list(
      ['Before you send', 'Open Notebook. Read Open leads. Put a prediction under New hypothesis and choose Record hypothesis. In My field notes, give the observer, address family and time. An idea is useful even before you have evidence for it.'],
      ['After a change', 'Use Compare a reading with a reading from the same attempt and configuration. Mark Supports or Contradicts. Stale observations can explain a previous failure. Take a fresh reading for the present repair. Writing in the notebook does not save the game.'],
      ['If you get stuck', 'Choose Ask for a hint. Try Show method, then Show worked step. Show answer asks again before Reveal answer. Cancel leaves the answer covered. Help history records assistance separately. Asking costs you no route.'],
    ),
    p('Five questions fit on a route ticket. Which prefix matched? Which source installed it? What is the next hop and its link address? What changed after the failure? How does the reply come home?'),
    p('Each room entry gives the main control first. The second line points to a separate practice. Choose Practice and its title to rehearse, Retry practice to try again or Back to room to leave. Escape works too. Practice earns no proof.'),
    p('Optional engineering stations let you inspect the figures behind a decision. Read the named observer, table and time. No command recall or practice score is required. Close the reading with Back to room or Escape and pick up the main control again. The experiments use their own profiles and clocks.'),
    p('You can also leave the 16 side quests with Escape, or step away before a discovery’s follow-up. All 36 discoveries can wait. The ', see('tickets', 'eight tickets'), ' have their own rules.'),
  ),

  chapter('roads', 'A road for boots, a route for letters', 'In the field',
    portrait('spec007:W05', 'longshot', 'Longshot peers through a tear in a map, a brass telescope below his nose.',
      'Longshot can see the next bend. He has no opinion on the state of the bridge beyond it.'),
    p('Choose Scene or Game, then Walk or use the Atlas. Read Completed puzzles before you go. Leaving clears unfinished work in the room. If a reading matters, finish the test and check your proof first.'),
    list(
      ['Walking', 'Read the exits and the directions on a closed road. W names a room and O names its objective. O04 opens W05, O08 opens W09 and O17 opens W19. You can explore a fork in either order.'],
      ['The two harbor roads', 'O18 and O23 together open W24 from either W18 or W23. Arrive early if you like. The ', see('hearing', 'hearing docket'), ' will still ask for all 23 proofs before you sign.'],
      ['Fast travel', 'Select a name under Discovered rooms or use the arrow keys on the map. Check the exits, then choose Fast travel to the room. After Return to the Observatory, a room you know can be behind a closed road again. Replay the Wilderness forgets every room but W01. See ', see('walk-returns', 'what a return keeps'), '. Travel earns no proof.'],
      ['Ink marks', 'Read Network observations below the map. A road drawn, a settlement lit or a destination faded records something a router learned or lost. A VRF marks a separate routing table. Look for the IPv6 sky in the north.'],
    ),
    p('Try a small experiment. Choose a road you know you can walk. Find the network under test at either end. Can you even find that road in its table? The Great Atlas records your observations. The packet has to use the router’s own information.'),
  ),

  chapter('letter', 'Two envelopes, one letter', 'I · Borderlands',
    portrait('spec007:W05', 'adjacent-annie', 'Adjacent Annie holds an envelope open and points to two stitched boxes.',
      'Annie leaves space for two local addresses. When did you last see the writer change envelopes?'),
    p('The ink on NQ hasn’t dried when Gary the Gateway drops the envelope in a bin. Before you fish it out, look at the tray on the other side of the counter.'),
    stop('W01', 'Use NQ letter',
      'Point out the sender and the local gateway. Hand the letter to Gary. Talk to the ARP Seal before you ask her to find anybody.',
      'Find the edge of the packet inside the frame. Which bytes belong to the padding?'),
    list(
      ['On the counter', 'An Ethernet frame has source and destination MAC addresses for this link. Gary removes the frame to read the Internet Protocol packet. The IPv4 destination belongs to the letter. Can you still find it after Gary chooses the next hop?'],
      ['On the far link', 'The Address Resolution Protocol (ARP) helps find a local IPv4 neighbour’s MAC address. Check the outgoing link before asking the Seal. Whose address can she actually look up there?'],
      ['Before sending', 'Set the two frames side by side. Read both MAC addresses on each, then the IP endpoints, time to live (TTL) and IPv4 header checksum. TTL limits how far a packet can go. What does changing a header field mean for the checksum?'],
    ),
    p('A frame leaving Gary’s counter is one observation. Leave room for a receipt from the far end. If the test goes awry, choose Try again and check the new attempt number.'),
  ),

  chapter('addressing', 'A cottage on the boundary', 'I · Borderlands',
    p('The Wrens have hired a surveyor. They have also hired a second surveyor to follow the first one and move the fence out a little. Maskwell would like you to bring arithmetic.'),
    stop('W02', 'Use folding fence',
      'Sketch the farms before committing a boundary. Leave room for the bridge. When a fence overlaps, read the names of both plots before moving either one.',
      'Move the bridge plot as a unit. What space is left on either side?'),
    p('An IPv4 address has four groups of eight bits. The number after the slash tells how many leading bits form the network prefix. Each extra prefix bit halves the block. A subnet begins on a boundary of its size. Mark the first and last address before counting possible cottages.'),
    p('With variable-length subnet masks, different farms can take different-sized blocks. On an ordinary farm leave space for the network address and directed broadcast. Can you place all the households and still account for the unused land?'),
    p('Compare the two ends of a point-to-point /31 with a farm. Then look at a /32, a single address. The same counting rule won’t serve all three. At Maskwell’s optional desk, look for the difference between a private address and one that points back to your own host.'),
  ),

  chapter('gateways', 'A crown and a borrowed shovel', 'I · Borderlands',
    p('Harriet has the keys. Henry has the crown. The villagers know only the address painted on the gate. Suppose Henry sleeps through the morning roll call. What would a villager have to change?'),
    stop('W03', 'Use X2 loan cart',
      'The Seal and the Sleeping Hippo is required. Read a host’s ARP cache and the switch’s port table before the takeover and again afterwards. Take both books to the review.',
      'Follow Henry’s return with a different preemption rule.'),
    p('The gateway here has a virtual identity that a different router can take over. Follow the last hello, the waiting interval and the moment someone acts. Preemption governs whether a returning contender can claim an occupied post. The other gateway exhibits use their own rules.'),
    stop('W04', 'Use X1 loan station',
      'Barry’s excavation left the Broken Bridge with trouble at three layers. Tackle the repairs in any order. Check each layer again after the last change.',
      'Follow the new tenant through the four messages. Which entry belongs to this attempt?'),
    p('For X1, The Three-Layer Disaster, give each witness a separate line. Start with light and carrier. Check whether the trunk carries the right virtual LAN (VLAN). Then follow a new request for an address through the Dynamic Host Configuration Protocol (DHCP) relay and back. A light alone can’t tell you whether a new host got a lease.'),
    p('Both ', see('tickets', 'required tickets'), ' work with borrowed instruments. You can leave the optional gateway comparisons and the lease cabinet with Back to room.'),
  ),

  chapter('tribunal', 'Who gets to draw the line?', 'II · Cartographer’s Kingdom',
    portrait('spec007:W05', 'professor-ribbit', 'Professor Ribbit, in a red bow tie and monocle, spreads both hands over a map.',
      'Professor Ribbit will hear every claim. Fibber needs a route he can actually use.'),
    p('At the Tribunal one cartographer says “shorter”, another says “more trustworthy” and a third says “it’s addressed to the little house behind the mill”. Find out which question each of them is answering.'),
    stop('W05', 'Use Longshot’s desk',
      'Leave a row for each letter. Predict the installed match, the next hop and the local envelope. If you have the courier’s order, inspect that envelope before release.',
      'Let Fibber send three more. Where does the most specific available route change?'),
    list(
      ['Professor Ribbit · RIB', 'The routing information base records routes. A routing protocol compares paths by its own metric. Here administrative distance ranks sources competing for the same prefix. A cost in one protocol may mean something quite different in another.'],
      ['Fibber · FIB', 'The forwarding information base gives a packet somewhere to go. Among installed matches for its destination, look for the longest matching prefix. Follow any recursive lookup until you know how to reach the next hop.'],
      ['Adjacent Annie · adjacency', 'Now check the local addressing information for the outgoing link. Does Annie have what she needs to make the frame?'],
    ),
    p('The Identical Eels demonstrate equal-cost multipath (ECMP). Look at the flow each carries before predicting where a second packet will go. Count what the press sent separately from any reply.'),
  ),

  chapter('static', 'Sir Static’s perfectly good sign', 'II · Cartographer’s Kingdom',
    p('The sign survived the storm beautifully. Sir Static has polished it twice. You’ll have to ask separately about the bridge.'),
    stop('W06', 'Use drawbridge',
      'Compare the nearby peer with the far crossing. Keep the road under test in sight before the break, after it and when the bridge is back.',
      'Biff can listen for a heartbeat. How far away is the other end of his test?'),
    p('A static route gives a router instructions you wrote down. A host route names one destination. A default route can catch destinations with no more specific match. Check the matching prefix before trusting the sign.'),
    p('A floating backup waits behind a preferred route for the same prefix. With tracking, a test can withdraw the primary when the watched path fails. Which road did the test itself take? A probe that quietly took the detour might bring Sir Static very cheerful news.'),
    p('A summary can cover a cluster of villages and the space in between. Ask what happens to a letter addressed to an empty patch. Null0 is a discard destination. Compare that letter with one that has its own more specific route.'),
    p('At the X8 loan wheel, Test 1,493 bytes checks the size of a packet. To see a silent line, choose Open X8, then 95 m · silent link. How far does the link negotiation get?'),
    p('The optional BFD experiment checks a particular path between peers. A heartbeat from a peer leaves the question of distant service open. For a different kind of crossing try ', see('tickets', 'X8'), '.'),
  ),

  chapter('rip', 'What the frogs heard', 'II · Cartographer’s Kingdom',
    p('Ripley’s skiff comes round the bend again. Same frog. Same cargo. Considerably more confident about the news he heard from himself.'),
    stop('W07', 'Use Ripley',
      'Listen to the reports about the mill. Keep the sender beside each distance. When the road goes missing, which report could have come straight back round?',
      'Use the paddle to step through the news. Compare leaving a route out with announcing it as unreachable.'),
    p('The Routing Information Protocol (RIP) counts hops. A router learns a distance from a neighbour, then accounts for its own step. A loop can make the rumour grow one hop at a time. Watch for the point where the number means unreachable. Simple split horizon omits a route from updates sent back over the interface where it was learned. Poison reverse sends explicit bad news.'),
    stop('W08', 'Use Prince Ripley II',
      'Compare the invitations as they cross the boundary. Which villages can still find one another, in both directions?',
      'Fold two invitations into one summary. Who else falls inside the fold?'),
    p('An RIPv1 update carries no subnet mask. RIPv2 can carry a prefix with its mask. Check what survives summarization and whether each neighbour accepts the other’s updates. Sending an invitation and having it admitted to the ball are separate events.'),
  ),

  chapter('ospf', 'A spider’s view of the forest', 'III · The Forest',
    p('Dijkstra has strung a harp between the trees. A branch has come down. The strings still hum when plucked, including one tied to the fallen branch.'),
    stop('W09', 'Use Dijkstra',
      'Start with the neighbours. Compare their settings and how far their conversation gets. Follow the costs from the same starting router before and after the break.',
      'Take one strand away. Which paths in the old tree used it?'),
    p('Open Shortest Path First (OSPF) is a link-state protocol. Routers exchange descriptions of links. An adjacency lets neighbours synchronize the information they need. A hello by itself cannot show that the two maps agree.'),
    p('For a shortest path first (SPF) calculation, add the link costs along each candidate path. Keep ties on the page. Which destinations still cost the same after a break, and which ones simply look close on the drawing? Filing O09 opens the ', see('accord', 'Cartographers’ Accord'), '. You have time to read both offers.'),
    stop('W10', 'Use Dora',
      'Read the election as a sequence. Mark the designated router and its backup after each arrival or vacancy. Compare the advertisements that can cross the area boundary.',
      'Watch Bruno enter after the seats are filled. When does a new candidate get a turn?'),
    p('An area limits how far some link-state advertisements travel. Compare the stub area in the main lesson with the optional area exhibits. Abraham’s extra assignment depends on your Accord.'),
  ),

  chapter('accord', 'The Cartographers’ Accord', 'The first signature',
    p('At W09, after O09, open Review Link-State Accord or Review DUAL Accord. You can leave the web unsigned and practise. Come back to sign before you count on the assignment. Every origin has both offers.'),
    p('The backbone is the network that joins the kingdoms. Your signature chooses its interior routing protocol and one extra job. You still need both main lessons at W10 and W11 and an OSPFv3 adjacency at W22. Both Accords allow all four verdicts.'),
    list(
      ['Sign the Link-State Accord', 'Help Abraham at W10 summarize Area 1 toward Area 0 with a Null0 discard. Eddie’s stub and hub assignment at W11 closes. The W12 temples become the IS-IS core. At W15 redistribute OSPF routes. At W22 rebuild with OSPFv3. At W24 look for a new SPF calculation after the failure.'],
      ['Sign the DUAL Accord', 'Help Eddie at W11 make the spokes stubs and summarize at the hub with a Null0 discard. Abraham’s summary assignment at W10 closes. At W15 redistribute EIGRP routes. At W22 rebuild with EIGRP for IPv6. At W24 watch for a feasible successor to take over.'],
    ),
    p('In either dynamic recovery, Bidirectional Forwarding Detection (BFD) signals the broken path. The routing protocol decides what to do about it. You can read about ', see('dual', 'Eddie’s compass'), ' or ', see('ospf', 'the silver thread'), ' before choosing.'),
    p('The warning waits on Back to preparation. Choose it or press Escape to return to the review control with nothing changed. Only a separate press on the named Sign button commits you. A guest signs in memory. An account adventure records that choice on confirmation, separately from your save.'),
    p('To change the Accord later, choose ', see('replay', 'Return to the Observatory'), ' at W09 or ', see('replay', 'Replay the Wilderness'), ' from W01. Both retire your later work, including O09. A walk back to the web keeps your signature.'),
  ),

  chapter('dual', 'Eddie’s two needles', 'III · The Forest',
    p('A party is stranded at the pass. Eddie the kangaroo has brought two estimates of the distance to safety. The trouble starts when he holds the compass upside down and offers to average them.'),
    stop('W11', 'Use Eddie',
      'List each neighbour’s report and the total from your own post. Mark the detours before you take the main trail away. Which one can the party use immediately?',
      'Put a report exactly on the old boundary, then move it just below. Compare the decisions.'),
    p('EIGRP uses the Diffusing Update Algorithm (DUAL) to keep its routes free of loops. The successor supplies the chosen route. A feasible successor is a neighbour that has passed a safety test.'),
    p('The reported distance starts at your neighbour. Compare it with the historical feasible distance at your router. That old low mark can differ from the current cost. A candidate can be inexpensive and still need more investigation.'),
    p('Now check variance, the allowance for sharing across paths of different costs. Does the cost allowance alone settle whether a trail is safe? Eddie’s optional abacus works through the full metric. Back to room returns you to the pass. His extra hub assignment belongs to the ', see('accord', 'DUAL Accord'), '.'),
  ),

  chapter('isis', 'A rubbing from the Lost Temples', 'III · The Forest',
    p('Isidora has dusted the sand off two tablets. Both mention the same neighbouring temple. Only one says who carved the message. Start at the edge of the tablet and work in.'),
    stop('W12', 'Use Isidora',
      'Read the network entity title (NET). Mark the area and system identifier. Check which neighbours can speak at each level, then follow the way out as the uplinks fail.',
      'Uncover one type, length and value (TLV). What carried the whole message across the Iron City tray?'),
    p('Intermediate System to Intermediate System (IS-IS) is another link-state protocol. Level 1 works within an area. Level 2 can join areas. An intermediate system is a router, and a router can participate at both levels. These levels describe the routing system. They don’t number the layers of a packet.'),
    p('An attached bit can guide a local router towards an exit. Watch what a router advertises when it loses the road beyond. Which conversations nearby can still take place? Compare the frame carrying an IS-IS greeting with one carrying an IP letter.'),
  ),

  chapter('bgp', 'An invitation and a treaty', 'IV · Sovereign Realms',
    p('Baron von BGP is prepared to shake hands with a stranger. He is less prepared to accept a stranger’s directions to his own front door.'),
    stop('W13', 'Use Baron von BGP',
      'Compare the number offered in the greeting with the number the other side expects. Read the session state, then check a route’s next hop and its list of kingdoms.',
      'Find the first message the diplomats could not agree on.'),
    p('An autonomous system (AS) runs its own routing policy. External Border Gateway Protocol (BGP) sessions cross between systems. Internal sessions spread information within one. Established describes a session. What else would you need to see before promising a delivery? Look along AS_PATH for a journey that would revisit your own system.'),
    stop('W14', 'Use Lord Local Preference',
      'Read the treaty, compare the candidates and watch for the first difference that matters. Now take the sash away. Does the same speaker win?',
      'Let earlier attributes tie. How far down the staircase must you go to settle the vote?'),
    p('Here policy can give a longer path the advantage. Follow the order on Parliament’s own cards. A shorter list of kingdoms says little about the time a packet will take.'),
    p('The Border Guardian Phoenix checks the claimed origin against an authorization using RPKI, the Resource Public Key Infrastructure. Read the prefix, permitted length and origin together. A validation result and a decision to filter are separate observations.'),
  ),

  chapter('ministry', 'Two readers at the same address', 'IV · Sovereign Realms',
    p('The library has sent two overdue notices to the same address. One reader returned the book. The other returned a polite request for a library.'),
    stop('W15', 'Use library',
      'Start a line for each village. Follow the request from its own table to the shared service. On the way back, check who receives the reply.',
      'Move a rule at the passport office. Which request meets a different first match?'),
    p('Each village has its own virtual routing and forwarding table (VRF). Two copies of an address can live in different tables. Check exactly what each village imports. Can either see a neighbour’s private roads?'),
    p('An access control list (ACL) checks entries in order. Here the first matching rule decides what passes. For address and port translation, keep Natalie’s inside and outside details together until you have followed the reply. Check the incoming source against the return routes as well.'),
    p('Redistribution carries routes from one routing protocol into another. Your ', see('accord', 'Accord'), ' decides which routes the Ministry handles. Follow the tag on a route offered back to the place it came from. Would the clerk recognize an old notice dressed in a new uniform?'),
  ),

  chapter('multicast', 'A seat at the concert', 'IV · Sovereign Realms',
    p('Pimothy’s first rehearsal attracted a respectable audience. His second attracted a respectable audience and every window in the village. He would like to keep the audience.'),
    stop('W16', 'Use Pimothy',
      'Mark the source, the rendezvous point and the listeners. Check the incoming link before choosing where copies should go. Listen again after the change of tree.',
      'Point the baton back toward the root. Which way should the incoming stream have travelled?'),
    p('A multicast sender addresses a group. At the switch, inspect the membership reports and the ports towards routers. Two different IP groups can share an Ethernet destination. A MAC address alone can leave you applauding the wrong concert.'),
    p('At the router, the reverse path check looks back towards the relevant root. Compare the shared tree through Rupert with the tree rooted at the source. Did a copy arrive where expected? Did the listener actually receive it? The extra investigation at the harmonium is ', see('tickets', 'X5'), '.'),
  ),

  chapter('tunnels', 'The singing letter', 'V · Hidden Highways',
    p('Gregory has dug a tunnel through the mountains. From this end you can hear every word the letter is singing. You may wish to mention this before the royal correspondence goes through.'),
    stop('W17', 'Use Gregory',
      'Measure the inner packet. Add every layer Gregory puts around it and check the narrowest crossing. Inspect the northern portal separately.',
      'Try a letter that just fits and another a little larger. What comes back to the writer?'),
    p('Generic Routing Encapsulation (GRE) wraps a packet for another journey. The underlay carries the outer packet between tunnel ends. The inner packet can follow a different map. Compare the two destinations.'),
    p('A link’s maximum transmission unit (MTU) limits the packet it can carry here. A wrapper needs space too. Plain GRE leaves the enclosed contents readable. If a message has to stay private, ask Ipsum which protections the IPsec profiles offer.'),
    p('The northern portal demonstrates 6in4, IPv6 inside IPv4. Follow the outer header across the mountains and leave the inner address for ', see('dominion', 'the Dominion'), '. The piston also offers ', see('tickets', 'X6'), '. Its measurements are separate from opening the passage.'),
  ),

  chapter('labels', 'Montgomery punches a ticket', 'V · Hidden Highways',
    p('There are two trunks on the platform, each addressed to the same house number. Montgomery the platypus checks the label underneath before he puts either one on the train.'),
    stop('W18', 'Use Montgomery',
      'Keep one line for each customer. Read the stack from the top at each stop. Check both deliveries and how much space the overlay needs.',
      'Watch the claw at the second-last stop. Which label is left for the receiving station?'),
    p('Multiprotocol Label Switching (MPLS) lets a router act on a label. A push adds one, a swap replaces one and a pop removes one. A transport label can steer the journey while a service label identifies the customer context.'),
    p('Which routes may enter each customer’s table? Compare the permitted imports with the packets that actually arrive. A train running on time can still send a trunk to the wrong village.'),
    p('VXLAN can carry an Ethernet frame over an IP network. Check the extra bytes on the outside and the network identifier that keeps tenants apart. Veronica offers ', see('tickets', 'X4'), ' if you’d like to trace a missing tenant.'),
  ),

  chapter('dominion', 'Eight groups under the northern lights', 'VI · Hexadecimal Dominion',
    portrait('spec007:W21', 'slaac-the-self-dressing-sloth', 'Slaac wears a half-stitched red coat and holds up a blank luggage tag.',
      'Slaac is still working on the address. The coat was the easy part.'),
    p('Colonel Colon has brought a sofa to the rune gate. You can sit down and write the whole address out. This turns out to be excellent advice.'),
    stop('W19', 'Use rune gate',
      'Expand the inscription into its full groups first. Compare the bits, the prefix and the interface identifier before deciding how to write it compactly.',
      'Lay out each group on a runestone. Which run of zeroes could you shorten?'),
    p('An IPv6 address has 128 bits. A hextet is one group of 16 bits, written with up to four hexadecimal digits. In the full form there are eight groups. A double colon holds room for omitted zero groups. Two spellings can describe the same bits, but the gate asks for the canonical form.'),
    stop('W20', 'Use Effie’s ferry',
      'Give each journey a source and a destination. Check the scope of each address and mark where an answer could return.',
      'Compare the same link-local address at two piers. What would tell the ferryman which link you mean?'),
    p('Effie Eighty knows her own link. A link-local address belongs there. An off-link journey needs suitable endpoints, even when the next router is a neighbour. At the optional mirrors look at anycast. Two towers can offer the same address. Which map decides where you arrive?'),
  ),

  chapter('lanterns', 'The Seal keeps her chair', 'VI · Hexadecimal Dominion',
    portrait('spec007:W21', 'nadia-the-narwhal', 'Nadia the Narwhal faces one bright fish among a shoal of blue fish beside a lantern.',
      'A group can hear Nadia’s question. Read the reply to find out whose address she asked about.'),
    p('The Seal has packed her beach chair for the dock. She is delighted to discover that a retirement can be confined to a single address family.'),
    stop('W21', 'Use Friendship dock',
      'Keep the IPv4 and IPv6 readings beside one another. Read the question, its audience and the reply in each. Then follow the host as it tries on an address.',
      'At the mirror, compare an ordinary question about a neighbour with a duplicate check.'),
    p('Try Look and Use at the same stop. At the Listening shoal, Look shows how the last 24 bits select a group of listeners. Use compares MLD and IGMP snooping. At the Answer shell, Look shows the reply. Use follows a STALE neighbour entry through its timers. At the Router question buoy, Look lets you wait for an advertisement. Use tests RA Guard.'),
    p('The Seal uses ARP on the IPv4 link. Nadia uses IPv6 Neighbor Discovery (NDP). On this link a neighbour solicitation can go to a multicast group. Inspect the target address inside the message as well as the group that hears it. Whose advertisement came back?'),
    p('A router advertisement can tell a host about a prefix. With stateless address autoconfiguration (SLAAC), the host can form an address for itself. Duplicate Address Detection (DAD) checks for a conflict before normal use. Inspect the advertisement flags and follow the messages in order.'),
    p('Try ', see('company', 'Compare Neighbours'), ' after O21. Both guides can help you study a local exchange. You’ll need a different observation to show that a remote village sent a reply.'),
  ),

  chapter('citadel', 'A skywalk and a return slip', 'VI · Hexadecimal Dominion',
    p('Two cleats carry the same number. Professor Osprey swears he labelled the ropes. The Lost has thoughtfully left him the labels, in a little pile.'),
    stop('W22', 'Use Osprey’s globe',
      'Read the static routes with their exits. Form an OSPFv3 adjacency on either Accord, restore your chosen backbone and follow the size warning back to its source.',
      'Read the link-local next hop beside each exit. Where would the letter actually leave?'),
    p('A local next hop can take you one step towards a distant endpoint. Identify its interface. When a router returns Packet Too Big, compare the permitted size with what the sender sent. Who can repack an IPv6 packet?'),
    p('The other backbone and comparisons with RIPng, IS-IS for IPv6 and multiprotocol BGP are optional. Leave the exhibit with Back to room. The globe is where you file the Citadel’s work.'),
    stop('W23', 'Use Friendship bridge',
      'Trace the caller’s request through the translator. Keep the return slip until the answer reaches the original caller. Compare that with the native crossing.',
      'Turn the binding wheel. What if a reply comes to the right address but the wrong port?'),
    p('In this crossing DNS64 can construct an IPv6 answer for an IPv4 destination. NAT64 translates traffic and keeps a binding for the journey back. Check who started the exchange. A dual stack host can speak both protocols. Compare its native path with the translated one.'),
    p('O23 and ', see('tickets', 'X6'), ' are separate reports. If you’re preparing for the two-family verdict, read both before leaving the bridge.'),
  ),

  chapter('company', 'Two places on the road', 'In the field',
    p('Open Party. There are two places beside you, shared with companions from earlier realms. Choose Travel with a friend or Rest one to free a place. Travel solo clears both places. Inspect solo gives you the same evidence.'),
    list(
      ['Atlas the Antlered Moose', 'At W01 try Route book. Compare offers with installed routes. After O13 ask about the way back. His antlers can point down a missing road until the table catches up.'],
      ['The ARP Seal and Nadia the Narwhal', 'Meet the Seal at W01. Nadia joins after O21. Take both along for Compare Neighbours, or inspect the same samples solo. Each speaks for her own address family on the local link.'],
      ['Photon the Firefly', 'Start at W01 with a carrier check. After O04 inspect the optical meter. Even an excellent reading tells Photon very little about the next kingdom.'],
      ['Echo the Bat', 'At W05 ask Echo about replies and errors. O17 adds size warnings. Silence alone can’t tell her why a reply went missing.'],
      ['Count Downula', 'At W07 follow a traceroute by candlelight. At W19 compare the IPv6 Hop Limit. The Count can mark a silent step without pretending he heard an answer.'],
      ['The Black Hole', 'After O06 examine a route and a gap in its coverage. The summary lesson follows your Accord assignment. He can show you what a discard catches. He can’t tell you whether the sender intended it.'],
      ['The Border Guardian Phoenix', 'Meet the guardian at W13 and finish O14 to study sessions and origin checks together. The crystal plumage at W23 belongs to the same bird. An origin check alone can’t certify a whole path.'],
    ),
    p('These are samples. They advance no field clock and supply no proof. An old tool in Inventory can help you remember a test. To file a new result, go to the instrument in the room.'),
  ),

  chapter('tickets', 'What’s on loan?', 'In the field',
    p('Every ticket can be done here, including on a direct start. Choose a Wilderness loan if an older instrument is out of reach. Where a visit is available, check which room supplied the reading. A borrowed test gives you no credit in an earlier realm.'),
    list(
      ['X2 · The Seal and the Sleeping Hippo · required', 'At W03 use the loan cart or the Brass Address Exchange (C03). Read the switch and host records across the handover. This counts through O03.'],
      ['X1 · The Three-Layer Disaster · required', 'At W04 use the loan station or readings from the Backhoe Rift (R11), Prism Vault (R06) and Tagbridge (C06). Recheck the link, the trunk and the lease for O04.'],
      ['X6 · The Messenger Who Was Too Large · only for EW-E3', 'Visit W17 and W23 first. Use the piston at W17 or the MSS caliper at W23. Select EW-E3 fieldwork for The Master of Two Worlds. Test both directions in both families. Optional station only is a rehearsal. Choose Start EW-E3 fieldwork to earn a fresh record after that rehearsal. Other verdicts can skip X6 entirely.'],
    ),
    list(
      ['X3 · The Village on the Wrong Island · optional', 'At W03 use the ARP Seal. Compare the W03 loan or District Dyers (C05) reading with each host’s idea of a local address.'],
      ['X8 · The Ancient WAN Crossing · optional', 'At W06 use the X8 loan wheel. Try the local kit or the Copper Warrens (R03). Compare physical carrier with a negotiated connection.'],
      ['X5 · The Concert Across the Kingdoms · optional', 'At W16 use the X5 harmonium. Ask the local switch or Brass (C03) for its account. Who can confirm that the audience heard anything?'],
      ['X4 · The Mysterious Missing Tenant · optional', 'At W18 use Veronica. Compare the loan with the tenant’s circumstances at W15. A successful test of the underlying road still leaves a question about the tenant.'],
      ['X7 · The Kingdom That Answers But Never Speaks · optional', 'At W24 ask the Quartermaster to Investigate the silent kingdom. A ping and a service request can tell different stories. This is a lead for the next layer. It grants no field proof.'],
    ),
    p('Back to room or Escape leaves an investigation. You can go on without the optional work. For X1 and X2 check the proof in Notebook before travelling. At the ', see('hearing', 'hearing'), ', a practice or a half-finished ticket cannot fill a gap.'),
  ),

  chapter('hearing', 'You can visit before you sign', 'VII · Edge of the World',
    portrait('spec007:W05', 'echo-the-bat', 'Echo the Bat spreads two amber wings and watches a thin blue curl in the air.',
      'Echo leaves a star beside a silent hop. There is still room to write down what happened.'),
    p('Both roads into the harbor open with O18 and O23. Either road can bring you here with blank pages. There’s no penalty for taking a look.'),
    stop('W24', 'Use Last Router',
      'Predict a hop, choose Send the letter and read the observations. Change the plan lets you try again. Sending a letter never signs a verdict. Leave What can I sign? folded if you want to avoid details of the endings.',
      'Read the traceroute beside the other observers. Can you tell a quiet hop from a confirmed failure?'),
    list(
      ['What’s missing?', 'Choose Look at Hearing docket. Read the room, what to observe and the directions back. Leave by W18 or W23, or use the Atlas for a discovered, open room. Finish there and come back. Trials and drafts belong to the visit you leave.'],
      ['What counts?', 'Every verdict, including The Responsible Closure, needs a signed Accord, its assignment and all 23 current, distinct proofs O01–O23. A visit, a guide page, an item or retired evidence cannot fill a line. Check the ', see('tickets', 'ticket exceptions'), ' too.'],
      ['What did the trial show?', 'Trace the outward letter, then start at the receiver and work home. Check the observers on the bends as well as the one who sent it. Mark the family on each result. If the evidence falls short, retest or prepare a report.'],
    ),
    p('O24 is the ', see('verdict', 'signature'), '. The ship marks a future boundary. There is no further transport puzzle to unlock here.'),
  ),

  chapter('verdict', 'What will you put your name to?', 'The last signature',
    p('An honest report is a real ending. Read the offers that your trial supports. If one is missing, check the evidence and the docket. A failed check leaves you free to prepare again.'),
    list(
      ['Sign The Long Road Home', 'EW-E1. Watch the tracked static primary withdraw. Prove that the floating backup won the lookup and carried the IPv4 letter, then trace the reply home. Check whether the border filtered the leak. If it remains, the detour protects only this letter. The kingdoms must tend this road by hand.'],
      ['Sign The Living Wilderness', 'EW-E2. Certify IPv4 delivery and return after the border filtered the leak and your chosen backbone recovered from failure. Watch the internal routes settle and follow the BGP path.'],
      ['Sign The Master of Two Worlds', 'EW-E3. Add a native IPv6 round trip to the dynamic recovery in EW-E2. Verify the separate NAT64 exchange both ways. Bring current X6 fieldwork as well as X1 and X2.'],
      ['Sign The Responsible Closure', 'EW-E4. Withhold certification when forwarding is unsafe or the return is unverified. Choose Prepare report for Atlas. Match the risk, finding and retest to your current observations. You leave the onward question open and certify neither family.'],
    ),
    p('To compare both sets of probes, Use Last Router. Choose Both + W23 under Journeys, make a prediction and Send the letter. Before signing or leaving, Use Count Downula to inspect the two traces. Use Seal and Nadia to inspect each neighbour.'),
    p('Choose Review with the offered name. The warning lists the other three verdicts that will close. It waits on Back to preparation. Choose that or press Escape to cancel without changing anything. Read the whole warning before pressing the named Sign control.'),
    p('One signature closes the hearing for this run. Guests sign in memory. An account adventure records the choice immediately on confirmation and leaves your save in place. Continue opens the Safe debrief. You can still explore.'),
    p('A different verdict takes ', see('replay', 'Return to the Observatory'), ' at W09 or ', see('replay', 'Replay the Wilderness'), ' from W01. Either costs the Accord, O09–O24 and X4–X7. A full replay also retires the earlier fieldwork.'),
  ),

  chapter('replay', 'Do you want another reading or another run?', 'Keeping your place',
    p('For another reading, stay with the instrument. Retry gives you another attempt. Walking back to W09, fast travel, Restore Save and opening a guide all leave a signed choice in force.'),
    p('For a different choice, open Game, then Expedition register at a safe, playable stop with Level 3 access. Both replay actions open after the first Accord of this run. You needn’t wait for a verdict.'),
    list(
      ['Return to the Observatory', 'Restart at W09 in a new segment. Retire O09–O24, X4–X7, the Accord and any verdict. Keep only the proofs already earned from O01–O08 and X1, X2, X3 and X8, with the earlier field evidence. Gaps stay gaps. The letter keeps its origin. Prove the web again before choosing an Accord.'],
      ['Replay the Wilderness', 'Restart at W01 in a new run. Retire O01–O24, every ticket, the Accord and any verdict. Check the offered dispatch first. If none is available, the original field setup returns as a historical exercise under today’s restrictions. Prove all 23 again, including X2 and X1. Replay opens again after the new run’s first Accord.'],
    ),
    p('Either way you keep every item, every companion, the Underworld and the Iron City. A closed Postern stays closed. Review Past Wilderness segments in the register. Earlier signatures, discoveries, notes and hints remain history. They give no fresh proof. Both replays require a new X6 for EW-E3.'),
    p('The warning shows the exact credit kept and retired. Back to preparation has focus. Choose it or press Escape to cancel. Confirm only with the separate button bearing the replay’s name. A guest changes this tab alone. An account replay survives loading an older save of this adventure and leaves the slot unchanged.'),
  ),

  chapter('saving', 'Where the book spends the night', 'Keeping your place',
    p('In any world, Game and Return to title keep your place in this tab. Pick Resume Level 1 or Resume Level 2 for the earlier rooms. For this journey choose Resume Level 3 and the offered stop.'),
    p('Open Game, then Expedition register. A signature records a promise. A save keeps your place.'),
    list(
      ['Guest · This tab only', 'Return to title lets you resume in this tab. Reloading or closing it loses unsaved progress. “Account saving is unavailable here” means the expedition stays in memory even with an earlier sign-in or autosave. Continue at the title reviews the account copy separately.'],
      ['Room access', webAccess.length
        ? 'The X2 loan cart in W03 is free to use. On a Scenic tour, choose Leave tour to return with progress, notebook and save unchanged.'
        : 'W01–W03 are free to play, including X2. Without Level 3 access, W04–W24 offer a Scenic tour only. Leave tour returns you with progress, notebook and save unchanged. On the road, a loan station can stand in for an earlier realm.'],
      ...webAccess,
    ),
    p('The account instructions below apply only where the register offers account saving. Save at a safe stop before you leave.'),
    list(
      ['Check the account', 'Google and GitHub are separate accounts. Return with the same provider and account. Signing in alone saves nothing. Compare In this tab with Account save at a safe stop. All three realms share one slot.'],
      ['Keep the account copy', 'Load Existing Save asks you to Discard current progress and load. This replaces unsaved notes and guest decisions too. To stay here, go back and choose Keep playing.'],
      ['Keep this adventure', 'Empty slot? Choose Save this adventure, then Start first import. Keep the tab open. Allow several minutes for a long history. Replace With This Adventure and Confirm replacement overwrite an occupied slot. Nothing merges.'],
      ['After the first save', 'Use Update account save at a safe stop. Wait for confirmation. Autosave is off by default. If enabled, it replaces the same slot at safe moments. Saving binds your decisions to the account. Restore Save respects later signatures and replays in this adventure even with autosave off.'],
      ['What the account remembers', 'A signature or replay records its supporting readings even before you save again. Save separately to keep your place and notebook. A new city decision keeps the old expedition’s dispatch intact. If the register says Iron City has a newer decision, choose Update account save before signing or restarting in the Wilderness.'],
      ['A missing reply', 'Keep this tab open. Use Resume first import, Retry same operation or Retry the same signature as offered. Wait for the result. If another tab changed the record, check the latest save and decisions before trying again.'],
      ['Review account instead', 'This register button stops the retry and reads the slot. Your room and notes stay in place. If that read fails, choose Read account again. If sign-in expires, sign back in here with the same Google or GitHub account. Compare both copies before you load or replace either one.'],
      ['Leaving', 'Cancel logout to keep playing unchanged. Confirming logout clears the adventure from this tab and returns to the title without saving.'],
    ),
    p('One last note from Atlas. “If you get as far as the village, ask for a pear. Tell them I’ll be along as soon as somebody takes the door off its hinges.”'),
  ),
];

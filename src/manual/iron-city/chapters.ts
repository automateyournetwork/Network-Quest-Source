// Copyright 2026 John Capobianco and Network Quest contributors.
// Reader code: Apache-2.0. Original writing: CC BY 4.0.
import { rooms, charters } from '../../../content/spec002/world.json';
import type { ManualChapter } from '../chapters';
import { webGuide } from '../edition';
import { cityReturn } from '../city-return';
import { webAccess } from '../web-access';
import '../chapters.css';
import './chapters.css';

type Link = { label: string; href: string };
type Line = readonly (string | Link)[];
type Entry = readonly [term: string, ...definition: Line];
type Block = { paragraph: Line } | { entries: readonly Entry[] };
type FieldChapter = ManualChapter & { readonly body: readonly Block[] };

const p = (...paragraph: Line): Block => ({ paragraph });
const list = (...entries: readonly Entry[]): Block => ({ entries });
const see = (id: string, label: string): Link => ({ label, href: '#' + id });
function place(code: string): Link {
  const room = rooms.find(entry => entry.id === 'spec002:' + code);
  if (!room) throw new Error('Unknown Iron City atlas reference ' + code);
  return see('atlas/' + code, code + ' · ' + room.name);
}

// A plain-text edition has no HTML anchors. Keep its Find codes on the
// printed page too. The book lives at manual/iron-city/ under the game base.
const faq = (topic: string, find: string) => p(
  { label: 'Spoiler FAQ · ' + topic, href: '../../guides/iron-city-faq.txt' },
  ' opens in a new tab. Find ' + find + '.',
);

function write(parent: HTMLElement, line: Line) {
  for (const word of line) {
    if (typeof word === 'string') parent.append(word);
    else {
      const link = document.createElement('a');
      link.href = word.href;
      link.textContent = word.label;
      if (!word.href.startsWith('#')) {
        link.target = '_blank';
        link.rel = 'noopener';
      }
      parent.append(link);
    }
  }
}

function chapter(id: string, title: string, section: string, ...body: Block[]): FieldChapter {
  return { id, title, section, body, render() {
    const notes = document.createElement('div');
    notes.className = 'manual-notes iron-notes';
    for (const block of body) {
      if ('paragraph' in block) {
        const paragraph = document.createElement('p');
        write(paragraph, block.paragraph);
        notes.append(paragraph);
      } else {
        const register = document.createElement('dl');
        for (const [term, ...definition] of block.entries) {
          const entry = document.createElement('div');
          const name = document.createElement('dt');
          const description = document.createElement('dd');
          name.textContent = term;
          write(description, definition);
          entry.append(name, description);
          register.append(entry);
        }
        notes.append(register);
      }
    }
    return notes;
  } };
}

const works = charters['span-works'];
const escort = charters['courier-escort'];

export const chapters: readonly FieldChapter[] = [
  chapter('first-steps', 'A letter from the Switchmaster', 'At the gate',
    p('Dear apprentice,'),
    p('At breakfast I posted one invitation to tea. Six doors opened. Six clerks signed for the pigeon. The pigeon is now entitled to six cups, and I still have no idea whether you’re coming. Bring the little strip marked NQ. I’d like to follow a letter all the way to the hand that takes it.'),
    p('Yours, with one cup in reserve, the Switchmaster'),
    list(
      ['Starting in the city', 'Choose Start Level 2 at the title. You can begin at Threshold Customs without playing or owning Level 1. To start the Underworld later, choose Play Level 1 and confirm. Your city progress stays with you.'],
      ['Crossing the Iron Threshold', 'Finish the Underworld repair and its final checks. After The Steady Light or The Borrowed Dawn, choose Walk, then Walk to Threshold Customs at the Iron Threshold (R12). You can come back to the gate later. A borrowed installation still needs a permanent replacement and another test.'],
      ['If you saw The Honest Shutdown', 'In the Underworld, Continue returns you to preparation. Try the repair again to cross the Iron Threshold, or choose Start Level 2 on the title screen to begin in the city.'],
      ['Your first errand', 'At ', place('C01'), ', Photon passes you the strip. Look at the bench, then try Use. What will you have to check again when the strip reaches the Foundry? If you arrived from the Underworld, choose Walk back to the Iron Threshold to retrace your steps.'],
    ),
    p('Welcome to the Iron City, home of the Data Link Layer. Before you promise the city anything, read about ', see('dispatch', 'the one crew'), ' and ', see('verdict', 'the Hall verdict'), '. Each signature lasts for the run.'),
  ),

  chapter('controls', 'Four verbs and a brass rail', 'At the gate',
    p('Open Game and choose Return to title to keep your place in this tab. Choose Resume Level 2 to come back. After a direct city start, Play Level 1 keeps this city run. New Adventure starts over. Use Save before you close the tab.'),
    p('On an account adventure, the Hall records a verdict as soon as you confirm it. Replaying the city preserves the original Wilderness dispatch. Use Save here or Game, then Expedition register in the Wilderness. If prompted, choose Update account save before the next Wilderness signature or restart.'),
    p('In the Expedition register, keep the tab open if a reply goes missing. Resume first import or Retry same operation checks the original request. Review account instead reads the slot without loading or saving. If the read fails, choose Read account again. If sign-in expires, sign back in here with the same Google or GitHub account. Compare both copies before loading or replacing one.'),
    p('Choose a verb, then a target. Read the two together. “Look” and “Use” can take you to quite different pages of the same instrument.'),
    list(
      ['Walk · W', 'Choose a stop to cross the room or a named exit to leave it. Read the stamp on a closed one. At the Canopy, E opens Exits because the numbered keys belong to the branches.'],
      ['Look · L', 'Inspect the object or a reading. At a bridge, look at both ends of a span. Each has its own report.'],
      ['Talk · T', 'Choose a speaker. Ask what they saw from their post. Two witnesses can tell the truth about different parts of a journey.'],
      ['Use · U', 'Work the instrument. Follow the labels beside its handles. A key inside an open book can have a different job from the same key on the street.'],
      ['Field notebook · N', 'Read ', see('fieldcraft', 'your observations'), ' and look for the next task. Open the Compendium with C to meet ', see('company', 'the residents'), ' and choose travelling companions.'],
    ),
    p('With focus in the room, use the letter keys outside text fields and menus. Tab and Shift+Tab move between controls. Enter opens a link. Enter or Space presses a button. Escape closes an open paper.'),
    p('Scene lists your targets and the same exits as the street signs. Open Inventory with I, Compendium with C or Party to see who travels with you. In the Field notebook, choose Guides to consult the map without closing your notes. Evidence keeps captions. Choose Read for the full caption and station report. From a room target, press Q (for quote) to read the reply and Escape to return to the target.'),
    p('Use the Scene selector for Text scene or Low detail. Illustrated brings back the full picture. In Sound and reading, enlarge the type, reduce motion, turn on captions or lower the volume. Take your time. No bell starts a countdown.'),
  ),

  chapter('fieldcraft', 'A page for the next shift', 'Fieldcraft',
    p('If you had to leave halfway through a test, could the next apprentice pick up your notebook and repeat it?'),
    list(
      ['Before the bell', 'At ', place('C03'), ', open the Field notebook. Write one prediction under My hypothesis and choose Pin hypothesis. Name the point where you expect to see a copy.'],
      ['After the bell', 'Use Search receipts and Read a bell receipt. Note the observer, attempt, configuration and tick. Choose Keep this receipt for comparison. Ring again and put the new reading beside it. Which observation changed your mind?'],
      ['After a change', 'An earlier reading can explain an old fault. If it says stale, take a fresh reading on the present setup before claiming a repair. Keep what you expected separate from what arrived.'],
      ['When you need a hand', 'Start with a method hint. Ask for a worked step, then the answer if you want it. The book records help separately. Asking for help closes no route.'],
    ),
    p('Copy five questions onto a blank ticket. Where did it enter? Which district? What source could the switch learn? Where could a copy go? What changed on retest?'),
    p('For a closer look at the address die, tag press and BPDU leaf, visit ', see('bench', 'the city inspection bench'), '.'),
    p('A route on the walking map tells you where your boots can go. A cable joins two ports. Use the ', see('tree', 'Tree’s reports'), ' to learn whether the letter can cross. Reading this guide earns no discoveries, evidence or stamps and leaves your save alone.'),
  ),

  chapter('ethernet', 'Two bytes in an envelope', 'Fieldcraft',
    p('Photon can point out NQ in the Underworld’s stream of bits. The receiving clerk at ', place('C02'), ' has a larger question. Did the whole Ethernet frame survive?'),
    list(
      ['First the link', 'Read the carrier at ', place('C01'), '. That tells you about the physical connection. Leave space on the ticket for a separate result from the receiver.'],
      ['Then the frame', 'Read the Ethernet II envelope in order. Destination and source name the receiving and sending interfaces. EtherType says what is inside. Here the payload carries an Internet Protocol (IP) packet. Padding can fill out a short frame. The frame check sequence (FCS) comes last.'],
      ['Finally the receipt', 'Compare the Foundry’s two traces, including the highlighted bytes and each FCS result. The receiver checks for damage before passing the frame on. A passing check cannot identify the sender or promise that a distant application worked.'],
    ),
    p('At the press, distinguish the packet’s length from the frame’s length. Here the maximum transmission unit (MTU) limits the payload. The preamble and start delimiter come before the counted frame. The gap between transmissions is time.'),
    p('Follow the envelope to ', see('ledger', 'the brass register'), '. The ', see('glossary', 'glossary'), ' is handy for the words stamped on the dies.'),
    faq('the two-byte letter', '[IC01] for the bench and [IC02] for the press'),
  ),

  chapter('ledger', 'The MAC ledger', 'Fieldcraft',
    p('At ', place('C03'), ', the clerk has two jobs. Watch what goes into the register on arrival. Then ask what the clerk looks up to send a letter on.'),
    list(
      ['Read the whole address', 'A Media Access Control (MAC) address here has six pairs of hexadecimal digits. Each pair is one byte. Compare all six, even when the last pair looks familiar. An interface address alone cannot identify a person.'],
      ['Learn from arrivals', 'A switch learns an eligible source MAC on the port where it arrived, in that virtual local area network (VLAN). The forwarding database is the switch’s MAC table. In Clock & register, watch what happens when a station moves or a row ages out.'],
      ['Look up the destination', 'Compare the first addressed letter, the reply and the next letter. For each one, check the destination in that VLAN’s table. Which ports were eligible? Which were excluded, and why?'],
      ['Count carefully', 'Unicast addresses one recipient, multicast a group, broadcast everyone in the district. Flooding means sending copies out eligible ports other than the arrival port. Read the destination on a copy before you call it a broadcast.'],
    ),
    p('The ', see('company', 'Ledger Moth'), ' keeps excellent bookmarks. The ', see('seal', 'Seal'), ' keeps a different book altogether.'),
    faq('bells and the moving entry', '[IC03]'),
  ),

  chapter('seal', 'The Seal’s tide book', 'Fieldcraft',
    p('Take a letter to ', place('C04'), '. The address on the paper says where it should finish. The envelope says who takes it across this link.'),
    list(
      ['Read the delivery card', 'The card supplies the next hop. Compare Peer with Far shore. Is the recipient on this link, or does a local gateway have to take the letter onward? Keep the final IP address in view.'],
      ['Check the sender’s book', 'The Address Resolution Protocol (ARP) helps a sender find a local IPv4 neighbour’s MAC address. Its cache pairs an IPv4 address with a MAC on this interface. Compare that with the switch’s ', see('ledger', 'VLAN and MAC lookup'), ', which gives a port.'],
      ['Watch a cold and a warm start', 'Try Empty cache and Usable entry. Look for a broadcast question, an individual reply and a data frame. Which steps actually happened? On Missing address, check whether anyone supplied the mapping. An unanswered question leaves delivery unproved.'],
    ),
    p('The Seal’s reach ends at the waterline. A local gateway receipt leaves the onward journey open. The IPv6 exhibit uses Neighbor Discovery, a separate protocol.'),
    faq('the Quay letters', '[IC04]'),
  ),

  chapter('districts', 'Districts on a thread', 'Fieldcraft',
    p('A satin thread comes out of the vat the colour of sunset. The Dyer asks for its number. She has seen quite a few sunsets.'),
    list(
      ['The access port', 'At ', place('C05'), ', each virtual local area network (VLAN) forms a district for ordinary broadcasts. On a plain access port the switch assigns arriving untagged data to the configured district. Read the number beside the station and the one beside the jack.'],
      ['The trunk', 'At ', place('C06'), ', a trunk can carry several districts. A single 802.1Q tag includes a VLAN identifier. Compare the allowed list and native treatment at each end. In this exercise untagged traffic arriving on the trunk belongs to its configured native VLAN.'],
      ['The far desk', 'Follow one swatch on both access links and across the trunk. Where did you actually see a tag? Look for a receipt in the intended district and count any copies in the district meant to stay separate. Sending between districts would need a Layer 3 function.'],
    ),
    p('You can tackle the Dyers and Tagbridge before or after ', see('seal', 'the Quay'), '. Keep both records. At the Court the ', see('tree', 'Tree'), ' will need a district number too.'),
    faq('the district and crossing tests', '[IC05] and [IC06]'),
  ),

  chapter('tree', 'Why a live branch goes quiet', 'Fieldcraft',
    p('The Tree speaks for Alder, Birch and Cedar. The bridges themselves exchange reports to keep ordinary frames from circling the city.'),
    list(
      ['At the scales', 'At ', place('C07'), ', compare complete bridge identifiers. The lowest wins the root election. Read the priority field, including the district number, before comparing MAC addresses. A leaf carries a Bridge Protocol Data Unit (BPDU), a control message.'],
      ['At the speaking bowls', 'At ', place('C09'), ', press P for the Port table. Read all six ends of the three spans. Add the receiving port’s cost to the cost in the report. The city uses Cisco Rapid Per-VLAN Spanning Tree Plus (Rapid PVST+). Check the selected VLAN every time. Another district can have a different tree.'],
      ['Role and state', 'A root port offers a bridge its best path to the root. A designated port offers the best path on its segment. An alternate offers another way back. Read the state separately. A discarding port can hear reports. A learning port can learn sources. Neither forwards ordinary data.'],
      ['Three marks on your ticket', 'A carrier tells you the link is up. Forwarding at both ends lets a span carry ordinary traffic for this district. Only a fresh matching reply shows the return trip happened. Check all three again after the tree settles.'],
    ),
    p('Step through a rehearsal at your own pace. Replay on the instrument returns you to practice. Use Field test (F) to file a reading. The ', see('dispatch', 'crew order'), ' comes separately.'),
    faq('the Court and the six ends', '[IC07] and [IC09]'),
  ),

  chapter('dispatch', 'One crew, two orders', 'The first signature',
    p('At ', place('C09'), ', after the fifth stamp (O05), open Review Span Works or Review Courier Escort. You may read both orders. Only one crew can leave.'),
    p('The untimed warning starts on Back to preparation. Choose it or press Escape to cancel and return to the opener. Your crew, equipment, evidence and save stay as they were. Read the whole order before you use the named confirmation.'),
    list(
      ['Confirm Span Works', 'Meet the Root Bailiff at ', place('C07'), '. Open “', works.job, '” (6). Match the two ends and seal the order. At the Hall, inspect “', works.action, '” and test service and failover for The Quiet Crown. The ARP Seal leaves without you. The courier job and One Good Branch close for this run.'],
      ['Confirm Courier Escort', 'Meet the ARP Seal at ', place('C04'), '. Open “', escort.job, '” (6). Escort the priority letter from the working Quay station, identify its gateway MAC and collect the signed receipt. At the Hall, inspect “', escort.action, '” for One Good Branch. The span crew goes elsewhere. The replacement job and The Quiet Crown close for this run.'],
    ),
    p('Both ordinary lessons stay open. A closed job means the crew is elsewhere. It says nothing about a port’s forwarding state. Both charters still allow deliberate isolation at ', see('verdict', 'the Hall'), '.'),
    p('On an account run, confirmation records the choice even with autosave off. Your manual save stays where you left it. Loading an earlier save of this adventure keeps the signature. A guest choice binds this run in this tab. To switch jobs, ', see('replay', 'Replay Iron City'), ' from Threshold Customs (C01) and repeat the lessons.'),
    faq('both orders', '[DISPATCH], then [SPAN] or [COURIER]'),
  ),

  chapter('excursions', 'An afternoon off the clock', 'Side streets',
    p('Four optional cases fit in the margins of the ledger. You can finish the hearing without any of them.'),
    list(
      ['Neighbor delivery', 'At ', place('C03'), ', check the local port, neighbour, far port and age on each slip. Link Layer Discovery Protocol (LLDP) and Cisco Discovery Protocol (CDP) report directly connected neighbours. An empty record alone cannot prove the cable is missing.'],
      ['A well-heard stranger', 'At ', place('C08'), ', compare the radio path, the access point’s association and admission records, and the wireless network’s VLAN. Did the wired desk get the letter? The field trip goes to the Skywell (R07) and Storm Observatory (R08).'],
      ['One gangway short', 'At ', place('C10'), ', compare the two chains and the one logical bundle. Link Aggregation Control Protocol (LACP) helps partners form the bundle. Read which members can carry traffic, the minimum required and the actual receipt. The optical trip goes to the Prism Vault (R06).'],
      ['Protection desk', 'At ', place('C11'), ', ask the Mirror Inspector which observer made each record. A permitted address and an authenticated identity answer different questions. Leave room for “insufficient evidence”.'],
    ),
    p('For the Aviary and Ferry, use the local station or borrow a kit and walk back through Customs. Keep the field reading separate from the city retest. Your Underworld story gear stays yours.'),
    p('For untimed practice, sort addresses in Stamp Sort at C03, follow tags in Tag Loom at C06 or order reports in Leaf Choir at C07. Try again or leave whenever you like.'),
    faq('the four desks', '[IC03], [IC08], [IC10] or [IC11]'),
  ),

  chapter('company', 'Silk bookmarks and a wax seal', 'Side streets',
    p('Open the Compendium (C) and pick a Resident. Talk to someone at their post to record the meeting. The Switchmaster can explain a mirror, the Tree can repeat a report, and The Recursive will happily count a single letter more than once.'),
    list(
      ['Ledger Moth', 'At ', place('C03'), ', speak to the Moth and bring evidence of a moved entry from Clock & register. Invite the Moth and try Bookmark tables to keep two snapshots together. Compare the same address across districts for a chance to learn Align rows.'],
      ['ARP Seal', 'At ', place('C04'), ', speak to the Seal and earn her stamp by filing a peer receipt and a gateway receipt (O03). You can then invite her. Annotate mapping marks a neighbour you actually observed. A peer receipt and a transfer case can earn Compare neighbours for a side-by-side reading.'],
      ['Two travelling places', 'Invite adds a companion to your roster. Choose Travel with to use a skill. Friends from all three levels share the two places. If both are taken, choose Rest for one traveller first. Return to a city friend’s home station to check for Upgrade.'],
    ),
    p('Prefer to travel alone? Open Solo evidence to read your observations yourself. A helper arranges the evidence. You still make the prediction and run the test.'),
    p('The party you choose leaves both ', see('dispatch', 'crew orders'), ' available. Your dispatch is a separate promise.'),
  ),

  chapter('verdict', 'The Hall verdict', 'The second signature',
    p('At ', place('C11'), ', the docket gets you a hearing. Your signature closes it. Leave the pen on the desk while you investigate.'),
    p('Use the Docket reader to bring together the Port ledger, Address tracing sheet and your crew’s Signed work order or Signed quay receipt. Inspect the crew’s order (6). The messenger here needs its own test, even if a priority letter arrived safely from the Quay.'),
    p('Compare the station and spans. Both charters accept either valid access repair. Check the reply to the messenger and what the other district saw. Before signing, Retry from Preparation resets the Hall jacks and span for another attempt. Your charter, clues, notes and hint history stay. Old tests go stale.'),
    p('Choose Review for the available order. The warning waits on Back to preparation. Choose it or press Escape to cancel and return to the opener. Nothing changes. Check which alternative closes before signing.'),
    list(
      ['Sign The Quiet Crown', 'Span Works only. You certify restored service and verified failover after a rehearsed loss. The Hall files the work order. The restored span opens for inspection. You give up The Closed Postern.'],
      ['Sign One Good Branch', 'Courier Escort only. The messenger has local service on the surviving route. The spare span stays out. Its repair is a note for the next shift, with no further repair action this run. You give up The Closed Postern.'],
      ['Sign The Closed Postern', 'Either crew. “Isolate the segment” offers a deliberate shutdown. Signing leaves the messenger isolated without local service and closes the Postern. You give up The Quiet Crown under Span Works or One Good Branch under Courier Escort.'],
    ),
    p('An account signature stands even after Restore Save and leaves your manual save in place. A guest signs for this run in this tab. Changing any verdict requires ', see('replay', 'Replay Iron City'), ' from C01 and fresh work.'),
    p('Choose Continue to the city debrief. You can revisit the city and read the signed verdict at the Hall. Shutdown ends with the Hall debrief. After either service verdict, visit ', place('C12'), '. At the Handover desk choose Send to the gateway. Check the fresh local receipt, then File the handover. The gateway is the last verified hop. Choose Check Wilderness routes to follow the letter into Level 3. Across the gate, Atlas needs a next hop and a return route. At W01 you can check the way back to C12.'),
    p('If you began in Iron City and chose Play Level 1 later, the clerk keeps your receipt. The way back changes. From the Wilderness choose Game → Resume earlier adventure. After a working repair or bypass, Walk from R12 to C01. The same city run continues at Threshold Customs.'),
    faq('the hearing and handover', '[IC11], [VERDICT] and [IC12]'),
  ),

  chapter('saving', 'Keeping your place', 'Reference',
    p('The clerk keeps two things straight. A signature settles a choice. A save keeps your place across all three levels. Signing a charter, a verdict or a replay leaves the manual save where it was.'),
    list(
      ['Playing as a guest', 'Keep this tab open. Closing or reloading loses unsaved progress. Guest decisions bind the run in memory and leave any account adventure alone.'],
      ['One account slot', 'At a safe moment choose Save. Sign in with Google or GitHub and return with the same account and provider. Signing in alone saves nothing. Review both adventures before choosing. Saving this adventure binds its city choices to the account. Confirming replacement overwrites the single slot. Wait for the save confirmation.'],
      ['Autosave', 'Autosave is off by default. If you turn it on, safe autosaves replace that same slot. The account records a confirmed city decision even with autosave off.'],
      ['Continue or Restore Save', 'Review the server copy. Confirming a load replaces unsaved progress and notes in this tab. There is no merge. An earlier save of the same adventure respects the current city run and its signatures. A compatible Underworld save can still reach the ', see('first-steps', 'Threshold'), '.'],
      ['If a reply goes missing', 'Keep the tab open. Use Check this decision again for a pending signature or replay. Use Retry pending save for a save. Wait for the receipt. If another tab changed the slot, review the newer server save before deciding what to keep.'],
      ['Leaving', 'Cancel logout to keep playing unchanged. Confirming logout clears the adventure from this tab and returns to the title without saving. Save first to keep your latest work.'],
    ),
    ...(webGuide ? [
      p('For a tour past C03, follow the street signs. You can hear the city and read each scene. To carry the letter through C12, finish the investigation, sign a service verdict and file the handover. To meet Atlas directly, choose Start Level 3 at the title.'),
      list(...webAccess),
      faq('free rooms, prices and refunds', '[ACCESS]'),
      ...cityReturn.map(line => p(line)),
    ] : []),
    p('To change a signed choice, read ', see('replay', 'what a new run costs'), ' before you retire this one.'),
    faq('the account slot', '[SAVE]'),
  ),

  chapter('replay', 'Replay Iron City', 'Reference',
    p('Want another test? Keep this run. Want a different ', see('dispatch', 'crew'), ' or ', see('verdict', 'verdict'), '? That takes a new run, starting at Threshold Customs (C01).'),
    list(
      ['Keep the run', 'Replay on the Canopy instrument repeats a rehearsal. Retry from Preparation gives you another Hall attempt before signing. Continue after signing opens the debrief. Neither a return visit nor Restore Save can reopen a signed choice.'],
      ['Read the retirement notice', 'After the first signature, choose Replay Iron City at a safe city stop, including after any debrief. You can retire before a verdict. Read the crew, ending if any, and number of objectives completed. Back to preparation or Escape cancels before confirmation.'],
      ['Retire this run and replay from C01', 'That separate confirmation retires the run and starts you at ', place('C01'), '. All eight city objectives (O01–O08) reset. Repeat the lessons before each fork. Start without a charter, verdict, completed jobs, city-issued equipment, loans or current proof.'],
      ['Who walks with you', 'City party assignments end. Recruit city friends again and earn their levels and abilities again, even for companions who were resting. Your Underworld completion, route, inventory, companions and outstanding obligations stay with you.'],
      ['What the clerk keeps', 'Open Earlier Iron City runs for discoveries, personal notes, hint history, achievements and signed outcomes. An unfinished hearing stays unfinished in its old journal. History gives you neither a new signature nor fresh proof.'],
    ),
    p('A guest replay binds this tab’s run. On an account, retirement stands even if you load an older save. The ', see('saving', 'one manual save'), ' stays where you left it. Save again at a safe stop to keep your new progress.'),
    faq('starting again', '[REPLAY]'),
  ),
];

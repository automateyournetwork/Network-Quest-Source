// Copyright 2026 John Capobianco and Network Quest contributors.
// Reader code: Apache-2.0. Original writing: CC BY 4.0.
import atlas from '../../../content/spec007/map.json' with { type: 'json' };
import finds from '../../../content/spec007/discoveries.json' with { type: 'json' };
import practices from '../../../content/spec007/practices.json' with { type: 'json' };
import sideQuests from '../../../content/spec007/quests.json' with { type: 'json' };
import type { ManualChapter } from '../chapters';
import './walkthrough.css';

/** A button the reader presses at this point in the numbered steps. */
type Press = { readonly press: string };
/** A control named in passing. Pressing it is not part of the step. */
type Named = { readonly named: string };
type Link = { readonly href: string; readonly label: string };
type Line = readonly (string | Press | Named | Link)[];
type Entry = { readonly id?: string; readonly term: string; readonly lines: readonly Line[] };
type Block = { paragraph: Line } | { heading: string; id: string } | { steps: readonly Line[]; id: string } |
  { entries: readonly Entry[] };
export type Walk = ManualChapter & { readonly body: readonly Block[] };

const section = 'Walkthroughs';
const press = (label: string): Press => ({ press: label });
const named = (label: string): Named => ({ named: label });
const p = (...paragraph: Line): Block => ({ paragraph });
const head = (id: string, heading: string): Block => ({ id, heading });
const steps = (id: string, ...lines: readonly Line[]): Block => ({ id, steps: lines });
const list = (...entries: readonly Entry[]): Block => ({ entries });
const note = (term: string, ...line: Line): Entry => ({ term, lines: [line] });
const see = (id: string, label: string): Link => ({ href: '#' + id, label });

function place(roomId: string) {
  const room = atlas.rooms.find(row => row.id === roomId);
  if (!room) throw Error('Missing Wilderness room ' + roomId);
  return room.id.slice(-3) + ' · ' + room.name;
}
const door = (code: string) => place('spec007:' + code);

function write(parent: HTMLElement, line: Line) {
  for (const word of line) {
    // Keep each FAQ code on the same line as the word before it.
    if (typeof word === 'string') parent.append(word.replace('FAQ [', 'FAQ\u00a0['));
    else if ('href' in word) {
      const link = document.createElement('a');
      link.href = word.href;
      link.textContent = word.label;
      parent.append(link);
    } else {
      const control = document.createElement('b');
      control.textContent = 'press' in word ? word.press : word.named;
      parent.append(control);
    }
  }
}

function walk(id: string, title: string, ...body: Block[]): Walk {
  return { id, title, section, body, render(subheading = 'h2') {
    const notes = document.createElement('div');
    notes.className = 'manual-notes wilderness-notes walk-notes';
    for (const block of body) {
      if ('paragraph' in block) {
        const paragraph = document.createElement('p');
        write(paragraph, block.paragraph);
        notes.append(paragraph);
      } else if ('heading' in block) {
        const heading = document.createElement(subheading);
        heading.id = block.id;
        heading.textContent = block.heading;
        notes.append(heading);
      } else if ('steps' in block) {
        const route = document.createElement('ol');
        route.id = block.id;
        for (const line of block.steps) {
          const step = document.createElement('li');
          write(step, line);
          route.append(step);
        }
        notes.append(route);
      } else {
        const register = document.createElement('dl');
        for (const { id: key, term, lines } of block.entries) {
          const group = document.createElement('div');
          const title = document.createElement('dt');
          if (key) group.id = key;
          title.textContent = term;
          group.append(title);
          for (const line of lines) {
            const description = document.createElement('dd');
            write(description, line);
            group.append(description);
          }
          register.append(group);
        }
        notes.append(register);
      }
    }
    return notes;
  } };
}

// What to look for, written without the answer. The FAQ holds the solution.
const practiceGoals: Record<keyof typeof practices.rooms, string> = {
  W01: 'Comb the padding off a frame. You’re done when the packet has a last byte and you can say how you found it.',
  W02: 'Move both ends of the bridge together, then sort the land you left. You’re done when every address is listed as occupied or unused.',
  W03: 'Set the takeover rule and wake Henry. You’re done when one hippo holds the gate and the other has settled down.',
  W04: 'Lift four messages in order, then pick a line in the server book. You’re done when the client and start time match.',
  W05: 'Aim three packets, one at a time. You’re done when each has a route and a next hop.',
  W06: 'Watch two failures with the same clock. You’re done when you can say which one the clock could see.',
  W07: 'Send the same bad news three ways. You’re done when the last table settles.',
  W08: 'Compare the automatic fold with one you choose yourself. You’re done when you can name the village it leaves out.',
  W09: 'Cut one strand and rebuild the tree from A. You’re done when every star has a cost.',
  W10: 'Seat a latecomer, then follow two vacancies. You’re done when both chairs are filled for the last time.',
  W11: 'Test two detours against the cord. You’re done when you know which can carry traffic and which must wait.',
  W12: 'Uncover a greeting from the inside out. You’re done when both length fields make sense.',
  W13: 'Replay a failed ceremony and find the first message that went wrong. The second case has a different ending.',
  W14: 'Call three votes. Stop each time at the first step with a winner.',
  W15: 'Move one line in the list, then hand back two return slips. You’re done when each village has its own reply.',
  W16: 'Turn the baton for two trees, then judge a late copy. You’re done when you know which way the players sit.',
  W17: 'Try the last size that fits and the first that doesn’t. Then find out who heard about it.',
  W18: 'Load a trunk with two tags and follow it to the last stop but one. You’re done when you know who removes which.',
  W19: 'Expand a short address, then fold it up again. You’re done when it has one correct spelling.',
  W20: 'Two piers share one name. Give each invitation the right zone.',
  W21: 'Ask an ordinary question, then try on an address before wearing it. You’re done when you know whether to keep it.',
  W22: 'Tie two next hops to their exits. You’re done when each letter has a door.',
  W23: 'Match a returning reply to its binding, then follow a host that never needed one.',
  W24: 'Listen at a quiet hop. Decide what you can write down before you read the last record.',
};

const questGoals: Record<keyof typeof sideQuests.quests, string> = {
  SQ01: 'Read Hector’s slips, then put the router and the lease times back where they belong.',
  SQ02: 'Find out whose feet are under the curtain. Then retire the puppet and ask again.',
  SQ03: 'Cut one sign for the farms and one for the bridge. Each should cover the right addresses and no spares.',
  SQ04: 'Sort six seeds. Penny’s clerk stamped them all PRIVATE, and the clerk was in a hurry.',
  SQ05: 'Send a few slips down the flume. Repeat one, change one, then settle the argument about turns.',
  SQ06: 'Open three coats to find Annie’s neighbour. Then decide what to do about a doll that contains itself.',
  SQ07: 'Set Gary’s side of the clock and compare it with Biff’s. Then ask what a healthy session leaves out.',
  SQ08: 'Quiet two nurseries without losing their roads. Check the way home before you go.',
  SQ09: 'Pack for a regular stub, then trim the box to fit the squirrel.',
  SQ10: 'Take one route to the printing press under three sets of instructions. Watch when it prints.',
  SQ11: 'Stop the clock with one question still open. Find who holds it up, then replay with an answer.',
  SQ12: 'Count the routers on the bank and the shapes in the water. Then watch the pillar change its name.',
  SQ13: 'Address two envelopes, one for a guest under the parasol and one for a guest outside.',
  SQ14: 'Run the same vote with and without a sticker. Note which rule settled it each time.',
  SQ15: 'Follow a scroll that comes back for a second helping. Stop it at the right door.',
  SQ16: 'Point one sign at two cousins. Notice which half of the address moved.',
};

const verbs = /^(?:Use|Look|Talk)/;
/** Give the verb first, then the full label the game builds from it. */
function open(entry: string, title: string): Line {
  return ['Choose ', named(verbs.exec(entry)![0]), ', then ', named(entry), ', then ', named(title), '.'];
}

const [resume, begin, start] = ['Resume Level 3 · The Endless Wilderness', 'Begin at the Outer Postern',
  'Start Level 3 · The Endless Wilderness'];
const register = 'Expedition register';
const roads = 'Walk or use the Atlas';
const [back, again] = ['Return to the Observatory', 'Replay the Wilderness'];
const doubles = atlas.rooms.filter(({ id }) => finds.discoveries.filter(row => row.roomId === id).length === 2)
  .map(({ id }) => id.slice(-3));

/** Assembly data for the volume. Navigation, bookmarks and URLs belong to
 * the reader. Item IDs are stable and match the spoiler FAQ’s codes. */
export const walkthroughs: readonly Walk[] = [
  walk('walk-reading', 'How to use these walks',
    p('These pages take you to the right desk, name the buttons and tell you what each one costs. They leave the puzzle to you. No walk below prints an answer.'),
    list(
      note('Bold words', 'Bold text is a button, spelled as the game spells it. Choose the verb first. ', named('Look'), ', ', named('Talk'), ' or ', named('Use'),
        ' puts matching names on the things in the room.'),
      note('Codes in brackets', 'A code such as [X3] is a place in the spoiler FAQ. Open the FAQ and search for the code, brackets included. The answers are under it.'),
      note('Leaving', named('Back to room'), ' and Escape both close a reading. Leaving the room itself clears unfinished work there. Finished puzzles stay in this tab until you reload.'),
      note('Which rooms', 'W01 to W03 are open to everyone. From W04 on, a player without Level 3 access is offered a scenic tour instead. A tour has no working instruments and changes nothing.'),
    ),
    p('One habit will save you most of the trouble in this chapter. Before you press anything with the word File on it, look for another half-finished test at the same desk.'),
  ),

  walk('walk-start', 'Starting at Level 3',
    p('You can begin here without playing the Underworld or the Iron City. Atlas lends you a letter. The loan gives no credit in the earlier levels.'),
    head('walk-direct', 'A direct start'),
    steps('walk-direct-steps',
      ['On the title, choose ', press(start), '. The dialog tells the story so far. Its guest note says the expedition stays in this tab and your save slot will not change.'],
      ['Choose ', press(begin), '. ', named('Cancel'), ' or Escape takes you back to the title with nothing changed.'],
      ['Wait for ' + door('W01') + ' to open. The letter is on Gary’s counter.'],
    ),
    head('walk-occupied', 'If this tab already holds an adventure'),
    list(
      note('An earlier level is open', 'The last button reads ', named('Replace this adventure · ' + begin),
        '. It replaces everything in this tab, including unsaved progress in the earlier levels. The line above the button says so. There is no second question. The old adventure goes once W01 has loaded.'),
      note('An expedition is open', 'The title button now says ', named(resume), '. Inside is ', named('Resume at'),
        ' and the name of your room. No fresh start is offered. To begin the run again, use ', see('walk-replay', again), '.'),
      note('You have an account save', 'The new adventure is a separate guest. It never touches the slot. ', named('Continue'), ' on the title looks at the save. That button reads ', named('Restore Save'), ' while an earlier level is open in this tab.'),
    ),
    p('After a direct start the Game menu also offers ', named('Play Level 2 · Iron City'), ' and ', named('Play Level 1 · The Underworld'),
      '. ', named('Return to title'), ' keeps the expedition for as long as the tab is open. FAQ [START] covers the other three letters.'),
  ),

  walk('walk-tickets', 'The eight tickets',
    p('X1 and X2 come with the main road. X6 matters for one verdict. The other five are yours to take or leave. Each can be done on a direct start with instruments on loan. If an earlier room is open to this adventure, the desk also offers a visit. Both give the same readings, and neither gives credit in the earlier level.'),
    p('When a test goes wrong, the ticket keeps your old readings and marks them stale. You need fresh ones to file. A filed ticket stays filed until you use one of the ', see('walk-returns', 'two returns'), '.'),

    head('walk-X1', 'X1 · The Three-Layer Disaster'),
    p('Required · ' + door('W04') + '. It is filed together with O04, which opens the road to W05. No tool comes with it.'),
    steps('walk-X1-steps',
      ['Choose ', press('Use'), ', then ', press('Use X1 loan station'), '.'],
      ['Three repair buttons are waiting. Press them in any order. Each repair retires the readings you took before it, so make all three first.'],
      ['Take the readings from the bottom up with ', press('Check power and carrier'), ', ', press('Check trunk and MACs'), ' and ', press('Check routes and DHCP'), '. Where the earlier rooms are open you may also see ',
        named('Visit R11 and R06 for carrier and power'), ' and ', named('Visit C06 for the trunk and MAC tables'), '.'],
      ['Three findings are offered. File the one your readings support.'],
    ),
    p('If it fails, ', named('Try again'), ' keeps the repairs and asks for new readings. FAQ [X1].'),

    head('walk-X2', 'X2 · The Seal and the Sleeping Hippo'),
    p('Required · ' + door('W03') + '. It is filed together with O03. You receive the Crown of Redundancy.'),
    steps('walk-X2-steps',
      ['Choose ', press('Use'), ', then ', press('Use X2 loan cart'), '.'],
      ['Read both books. Predict who will hold the gate and which address it will answer with, then choose ', press('Let Henry sleep'), '.'],
      ['Choose ', press('Step to the last millisecond'), ', then ', press('Inspect the takeover'), '. If the Iron City is open to you, ', named('Visit C03 to inspect the takeover'), ' does the same job.'],
      ['Choose ', press('Wake Henry at 12,500 ms'), ', then ', press('Inspect at 33,000 ms'), '.'],
      ['Answer five short questions from the records and choose ', press('Explain the change'), '.'],
    ),
    p('A wrong prediction or explanation ends the attempt. ', named('Start a fresh attempt'), ' closes the desk and you begin again at the cart. If an X3 test is half finished, filing X2 retires its readings. The desk warns you first. FAQ [X2].'),

    head('walk-X3', 'X3 · The Village on the Wrong Island'),
    p('Optional · ' + door('W03') + '. You receive the Spectacles of Broadcast Domains.'),
    steps('walk-X3-steps',
      ['Choose ', press('Use'), ', then ', press('Use ARP Seal'), ', then ', press('Open X3 · The Village on the Wrong Island'), '.'],
      ['Choose ', press('Read the address books'), '. Pick one repair. If you are asked where to read the switch, ', named('Borrow at W03'), ' and ', named('Visit C05 · District Dyers'), ' measure the same thing.'],
      ['Choose ', press('Send a test packet'), '.'],
      ['Read every instrument on offer, in any order. ', named('Read host decisions'), ', ', named('Read the switch'), ' and ', named('Check both receipts'), ' are among them. Some repairs add ', named('Check the router'), '.'],
      ['Choose the finding that matches. The three are ', named('Verify direct delivery'), ', ', named('Verify routed delivery'), ' and ', named('Check for a missing reply'), '.'],
    ),
    p(named('Change setup and retire readings'), ' lets you try another repair. After a failure use ', named('Retry X3'), '. Both start again from the address books. Filing X3 retires an unfinished X2 test, so finish X2 first if you have started it. FAQ [X3].'),

    head('walk-X4', 'X4 · The Mysterious Missing Tenant'),
    p('Optional · ' + door('W18') + '. You receive the Cloak of Overlay Vision.'),
    steps('walk-X4-steps',
      ['Choose ', press('Use'), ', then ', press('Use Veronica'), '.'],
      ['Choose ', press('Borrow at W18'), ' or ', named('Visit W15'), '. Both bring the result back here.'],
      ['Choose ', press('Compare the bridge'), ' or ', named('Compare routing'), '. They are two different faults. One is enough to file.'],
      ['Pick one edit and choose ', press('Test the repair'), '.'],
      ['Press each Read button on the page. The routed case has more of them. Then choose ', press('File X4'), '.'],
    ),
    p('If the tenant is still missing, use ', named('Retry X4'), '. After filing, ', named('Try another case'), ' is there for practice and leaves the report alone. Filing X4 retires an unfiled Express test at Montgomery’s desk. FAQ [X4].'),

    head('walk-X5', 'X5 · The Concert Across the Kingdoms'),
    p('Optional · ' + door('W16') + '. You receive the Flute of Selective Delivery.'),
    steps('walk-X5-steps',
      ['Choose ', press('Use'), ', then ', press('Use X5 harmonium'), ', then ', press('Read the silent clock'), '.'],
      ['Choose where to read the switch, one remedy and whether to stop there or check the listener too. Think about who can say the music arrived.'],
      ['Choose ', press('Play a new copy'), '.'],
      ['Explain the two comparison copies, say whether the listener received the retest and choose ', press('File X5'), '.'],
    ),
    p(named('Change setup and retire readings'), ' takes you back to the silent clock with nothing chosen. After a failure ', named('Retry X5'), ' does the same. FAQ [X5].'),

    head('walk-X6', 'X6 · The Messenger Who Was Too Large'),
    p('Needed only for the verdict called The Master of Two Worlds (EW-E3). It uses both ' + door('W17') + ' and ' + door('W23') + '. Visit both before you start, or you can practise only the first half. You receive the Enchanted Measuring Tape.'),
    steps('walk-X6-steps',
      ['At W23 choose ', press('Use'), ', then ', press('Use MSS caliper'), ', then ', press('Investigate X6'), '. At W17 the way in is ', named('Use piston'), '.'],
      ['Under Record for, choose EW-E3 fieldwork if you want that verdict. Optional station only is a rehearsal and will not count. Pick your instruments and one repair, then choose ', press('Measure at W17'), '.'],
      ['Say why the large packets fail and choose ', press('Check diagnosis'), '.'],
      ['Enter two sizes and choose ', press('Reopen and send outward'), ', then ', press('Test the return'), '.'],
      ['Choose ', press('Cross to W23 instruments'), '. Repeat the diagnosis, the sizes and both directions there. The sizes that worked at W17 may not suit W23.'],
      ['When all four trips are on the page, choose ', press('File X6'), '.'],
    ),
    p(named('Restart measurements'), ' and ', named('Retry the ticket'), ' both start the pair again. ', named('Switch families and back'), ' retires both sets of readings. After a rehearsal, ', named('Start EW-E3 fieldwork'), ' opens a fresh trial, and the rehearsal stays on file until that trial succeeds. FAQ [X6].'),

    head('walk-X7', 'X7 · The Kingdom That Answers But Never Speaks'),
    p('Optional · ' + door('W24') + '. It files a question for the next layer. It gives no tool, no field proof and no help with the verdict.'),
    steps('walk-X7-steps',
      ['Choose ', press('Use'), ', then ', press('Use Quartermaster'), ', then ', press('X7 · Investigate the silent kingdom'), '.'],
      ['Choose ', press('Use loan station'), ' or ', named('Use harbor terminal'), '. The records are the same.'],
      ['Choose ', press('First watch'), ' or ', named('Second watch'), '. They have different causes, and either one can be filed. The optional controls below them cannot.'],
      ['Choose ', press('Run ping'), ', ', press('Check service record'), ' and ', press('Read access list'), ' in any order.'],
      ['Choose the finding that fits. The buttons are ', named('File a denial'), ', ', named('File an absent listener'), ' and ', named('Claim the service worked'), '.'],
    ),
    p(named('Try again'), ' starts another watch. After filing, ', named('Practice another watch'), ' leaves your question as it was. FAQ [X7].'),

    head('walk-X8', 'X8 · The Ancient WAN Crossing'),
    p('Optional · ' + door('W06') + '. You receive the Ancient Serial Compass.'),
    steps('walk-X8-steps',
      ['Choose ', press('Use'), ', then ', press('Use X8 loan wheel'), ', then ', press('Open X8 · The Ancient WAN Crossing'), '.'],
      ['Pick a circuit and choose ', press('Test at W06 loan station'), '. If the Underworld is open to you, ', named('Visit R03 to test copper'), ' is also there.'],
      ['Climb one step at a time with ', press('Check carrier'), ', ', press('Step through LCP'), ', ', press('Step through IPCP'), ' and ', press('Compare PPPoE sizes'), '.'],
      ['Fill in the address the client was given and the largest packet that fits. Choose ', press('File X8'), '.'],
    ),
    p('A damaged circuit is worth a look, but you cannot file it. Use ', named('Retry X8'), ' after a failure or ', named('Change circuit and retire readings'), ' to swap the cable. Filing X8 retires unfinished readings at the drawbridge. The desk warns you first. FAQ [X8].'),
  ),

  walk('walk-practices', 'Twenty-four practices',
    p('There is one practice in each room. None of them is recorded. A practice gives no proof, no ticket and no tool, and a mistake costs nothing.'),
    p('To play one, choose the verb, the named desk and then the practice. ', named('Retry practice'), ' starts it again. ', named('Back to room'), ' or Escape leaves at any point. Every page ends with the line “Take your time. Practice leaves your progress unchanged.”'),
    list(...Object.entries(practices.rooms).map(([code, item]): Entry => ({
      id: 'walk-P' + code.slice(1),
      term: place(item.roomId),
      lines: [open(item.entry, 'Practice · ' + item.title),
        [practiceGoals[code as keyof typeof practiceGoals] + ' FAQ [P' + code.slice(1) + '].']],
    }))),
  ),

  walk('walk-quests', 'Sixteen side quests',
    p('A side quest is a small favour for somebody in the room. It gives no proof, ticket or tool, and no gate or verdict waits for it. What you get is a line in the journal and, usually, the last word from a grateful animal.'),
    p('The last page says “Side quest complete · Recorded in this expedition’s journal.” Nothing is recorded before that page, so leaving early leaves no mark. The button in the room then ends with “· Complete”. You can play again whenever you like. ', named('Retry quest'), ' starts over.'),
    list(...Object.entries(sideQuests.quests).map(([key, item]): Entry => ({
      id: 'walk-' + key,
      term: item.title + ' · ' + place(item.roomId),
      lines: [open(item.entry, 'Side quest · ' + item.title),
        [questGoals[key as keyof typeof questGoals] + ' FAQ [' + key + '].']],
    }))),
    p('Both ', see('walk-returns', 'returns'), ' clear the word Complete from these buttons, even in rooms whose proofs you keep. The favours can be done again. Nobody will mind.'),
  ),

  walk('walk-discoveries', 'Small things in odd places',
    p('There are ' + finds.discoveries.length + ' discoveries, at least one in every room. ' + doubles.slice(0, -1).join(', ') + ' and ' + doubles.at(-1) + ' hide two. This page won’t say where.'),
    steps('walk-discovery-steps',
      ['Look at things, talk to people and use the odd bits of furniture. ', named('Scene'), ' lists every target in words.'],
      ['A card headed “Optional” may appear with a clue. The first card records nothing. You can leave it alone.'],
      ['Press the one button on the card. That records the find and shows the fact with its source.'],
      ['Open ', named('Compendium'), ' and read ', 'Field discoveries. Finds are filed under a character’s name, with the room and the word Current.'],
    ),
    list(
      note('What a discovery does', 'It adds a page to your Compendium. That is all it does.'),
      note('What it never does', 'It never proves an objective, files a ticket, finishes a side quest or opens a road. It earns no tool, and the hearing doesn’t ask for it. You can sign any verdict with an empty page.'),
      note('After a return', 'The page stays, marked History. Finding the same thing again changes that to Current and history.'),
    ),
    p('FAQ [FINDS] explains the rules again without giving a place away. The hiding places start at [D01].'),
  ),

  walk('walk-recovery', 'When a trip goes wrong',
    p('You never lose your place on the road. The room you are leaving stays open until the next one is ready. If you cancel, or the room will not load, you are still standing where you were. No proof, tool or Atlas mark is added.'),
    head('walk-cancel', 'Cancel a walk'),
    steps('walk-cancel-steps',
      ['Choose ', press('Game'), ', then ', press(roads), '. Finish any test you care about first. The page reminds you that leaving a room clears unfinished work.'],
      ['Choose a road. From W01, with O01 proved, that could be ', press('Walk to ' + door('W02')), '.'],
      ['While the page says “Loading W02…”, choose ', press('Back to room'), ' or press Escape. You stay in W01.'],
    ),
    head('walk-cancel-atlas', 'Cancel fast travel'),
    steps('walk-cancel-atlas-steps',
      ['Choose ', press('Game'), ', then ', press(roads), '.'],
      ['Pick a room under Discovered rooms. The button takes its name, such as ', press('Fast travel to W02'), '. A room marked Closed has no travel button.'],
      ['Choose ', press('Cancel travel'), '. The Atlas says “Journey cancelled. Your previous location is still available.”'],
    ),
    head('walk-retry', 'Retry a walk that did not load'),
    steps('walk-retry-steps',
      ['Choose ', press('Game'), ', then ', press(roads), ', then the road, such as ', press('Walk to ' + door('W02')), '.'],
      ['If the page says “The room did not load. Try again or continue where you are.”, check your connection. Keep the tab open. Reloading loses the expedition.'],
      ['Choose ', press('Retry'), '. It asks for the same room again. ', named('Back to room'), ' gives up and leaves you where you are.'],
    ),
    head('walk-retry-elsewhere', 'Where there is no Retry button'),
    list(
      note('Fast travel', 'The same message appears at the top of the Atlas. Pick the room again and press its ', named('Fast travel'), ' button.'),
      note('From the title', 'The message appears in the dialog and the buttons come back. Press the same one again. Whatever was in the tab is still there.'),
      note('In the register', '“The return routes did not load. Close the register and try again.” Close it, then open ', named(register), ' from the Game menu. Nothing has been retired.'),
      note('Inside a puzzle', 'Try again, Retry and Start a fresh attempt are part of the exercise. They begin a new attempt at that desk and mark the old readings stale. They do not reload the room.'),
    ),
    p('A page headed “Fieldwork unavailable” means the exercise itself stopped. Nothing was graded. Choose ', named('Check the scene again'), ', or take another road. The rest of the rescue notes are at FAQ [RETRY].'),
  ),

  walk('walk-returns', 'What a return keeps',
    p('Signing an accord closes some doors. There are two ways to open them again, and both cost proofs. Walking back to an old room, fast travel and reopening a desk never undo a signature.'),
    p('Both buttons are in the ', named(register), ' under Game. They appear after the first accord of this run. You do not need a verdict. You do need Level 3 access and a safe place to stand.'),
    list(
      { term: 'Where you wake up', lines: [['Return · ' + door('W09') + ', in the same run.'], ['Replay · ' + door('W01') + ', in a new run.']] },
      { term: 'Field proofs', lines: [['Return · Keeps O01 to O08 if you earned them. Retires O09 to O24.'], ['Replay · Retires O01 to O24.']] },
      { term: 'Tickets', lines: [['Return · Keeps X1, X2, X3 and X8 if you filed them. Retires X4, X5, X6 and X7.'], ['Replay · Retires all eight. X1 and X2 must be done again.']] },
      { term: 'Accord and verdict', lines: [['Both · Retired. You sign again when you are ready.']] },
      { term: 'The letter', lines: [['Return · The same letter, from the same sender.'], ['Replay · The Iron City’s present dispatch if it is eligible. Otherwise you run the original setup again as a historical exercise. The warning tells you which.']] },
      { term: 'The Atlas', lines: [['Return · Every room you found is still listed. The later ones may be marked Closed until you earn their roads again.'], ['Replay · Only W01 is listed. You find the rest again on foot.']] },
      { term: 'Tools and companions', lines: [['Both · Kept, every one. An old tool gives no new proof.']] },
      { term: 'Discoveries', lines: [['Both · Kept in the Compendium, marked History.']] },
      { term: 'Side quests', lines: [['Both · The Complete marks are cleared.']] },
      { term: 'Notes, hypotheses and hints', lines: [['Both · The notebook starts clean. The old pages are under Past Wilderness segments in the register, to read but not to use.']] },
      { term: 'The Underworld and the Iron City', lines: [['Both · Untouched. A closed Postern stays closed.']] },
    ),
    p('A return keeps what you had, and no more. If you skipped X3 before the accord, it is still unfiled afterward and you can walk back to W03 to do it.'),
  ),

  walk('walk-return', back,
    p('Take this one to change the accord and keep the first eight rooms.'),
    steps('walk-return-steps',
      ['Finish or give up any test in progress. Then choose ', press('Game'), ' and ', press(register), '.'],
      ['Choose ', press(back), '. Nothing has happened yet. A warning opens with focus on ', named('Back to preparation'), '.'],
      ['Read “Earned credit kept” and “Earned credit retired”. They list your own proofs, by number.'],
      ['Changed your mind? ', press('Back to preparation'), ' or Escape returns to the register. It says “Cancelled. No changes requested.”'],
      ['To go ahead, choose ', press(back), ' to read the warning again, then the ', press(back), ' button below the warning.'],
      ['You arrive at ' + door('W09') + '. Prove O09 again before you choose an accord.'],
    ),
    p('X6 is among the tickets retired, so The Master of Two Worlds needs a new one. You can return again later. The buttons stay in the register for the rest of this run, even before the next accord. FAQ [RETURN].'),
  ),

  walk('walk-replay', again,
    p('Take this one to walk the whole Wilderness again. It is the bigger of the two.'),
    steps('walk-replay-steps',
      ['Finish or give up any test in progress. Then choose ', press('Game'), ' and ', press(register), '.'],
      ['Choose ', press(again), '. Read the whole warning. Check the line that begins with Eligible dispatch or Historical exercise. It says which letter you will carry.'],
      ['Changed your mind? ', press('Back to preparation'), ' or Escape cancels, and nothing is retired.'],
      ['To go ahead, choose ', press(again), ' to read the warning again, then the ', press(again), ' button below the warning.'],
      ['You arrive at ' + door('W01') + ' with your tools, your companions and no proofs.'],
    ),
    p('The register now says “Replay opens after the first accord of this run.” Both buttons come back when you sign one. A replay is for this tab only when you play as a guest, and reloading still loses it. FAQ [REPLAY].'),
  ),
];

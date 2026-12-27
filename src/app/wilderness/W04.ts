// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { createQuestJournal } from '../../state/wilderness/quest-journal.ts';
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { cabinet, deputy, openBench, type BridgeContext } from './bridge-reader.ts';
import { bridgeVisit } from './bridge-visit.ts';
import { paragraph } from './hall-reader.ts';
import plate from './bridge.svg?raw';
import './W04.css';

const labels = { bench: 'X1 loan station', barry: 'Barry', seal: 'ARP Seal', deputy: 'Deputy DAI', file: 'lease cabinet' };
type Place = keyof typeof labels;
const guide = {
  bench: 'Repair the fiber, trunk and relay in any order. Check the three layers from the bottom up.',
  barry: 'Find out what the Backhoe Beaver dug up.',
  seal: 'Follow the gateway request across the VLAN 40 trunk.',
  deputy: 'Investigate the Bloodhound’s dropped ARP on a copy.',
  file: 'Use the cabinet for Hector’s Lost Lease quest, the four-beat hoist or a separate lease comparison.',
};
const chats = {
  bench: '“No deposit,” chirps a brass plate. “No late fees. No earlier travels required.”',
  barry: '“I wanted a canal,” says Barry the Backhoe Beaver. “I cut a fiber instead. The crew replaced the trunk and the gateway interface. Why are both camps still stranded?”',
  seal: '“I ask for the gateway’s MAC on VLAN 40,” says the ARP Seal. “That’s my next hop. My request needs a working trunk. Ask Deputy DAI why he stopped a different sender.”',
  deputy: '“I work the local beat,” sniffs the Bloodhound. “The static host is missing from my snooping book. Can you clear the bridge crew?”',
  file: '“I keep two kinds of time,” creaks the cabinet. “What the server promised, and how much is left.”',
};

/** The caller owns campaign travel and access. No guest or scenic fallback
 * into a working loan. Keep the frame, scene menu and reading window intact. */
export function mountBridge(ctx: BridgeContext, host: FieldworkHost) {
  const quests = createQuestJournal(host, 'spec007:W04');
  const visit = bridgeVisit(quests.field);
  if (!visit) { ctx.error(() => mountBridge(ctx, host)); return; }
  const { doc, stage } = ctx;
  const scene = doc.createElement('section'), art = doc.createElement('div'), sign = doc.createElement('header');
  scene.className = 'nq-bridge';
  scene.setAttribute('aria-label', 'The Broken Bridge of Three Worlds');
  art.className = 'nq-bridge-art';
  art.setAttribute('aria-hidden', 'true');
  art.innerHTML = plate;
  const name = doc.createElement('h2'), status = doc.createElement('p');
  name.textContent = 'The Three-Layer Disaster';
  sign.append(name, status);
  const actions = doc.createElement('div');
  actions.className = 'nq-bridge-places';
  scene.append(sign, art, actions);
  ctx.bindHints?.(() => ({ room: 'W04', attempt: visit.state.attempt }));
  const refresh = () => {
    const { phase, order, attempt, read } = visit.state;
    scene.dataset['fiber'] = String(order.includes('fiber'));
    // The three edits can arrive in any order. Only disclosed, current
    // layer checks illuminate the successive service bays.
    scene.dataset['trunk'] = String(order.includes('trunk'));
    scene.dataset['helper'] = String(order.includes('helper'));
    scene.dataset['carrier'] = String(read >= 1);
    scene.dataset['tagged'] = String(read >= 2);
    scene.dataset['lease'] = String(read >= 3 && !!visit.state.sample.freshLease);
    scene.dataset['phase'] = phase;
    status.textContent = phase === 'proven' ? 'X1 and O04 verified · Road to W05 open'
      : phase === 'failed' ? 'Return to the loan station to retry'
      : 'Attempt ' + attempt + ' · ' + order.length + (order.length === 1 ? ' repair' : ' repairs')
        + ' · ' + read + (read === 1 ? ' layer verified' : ' layers verified');
  };
  const targets = {} as Record<Place, HTMLButtonElement>;
  for (const place of Object.keys(labels) as Place[]) {
    const b = ctx.target(labels[place], (verb, opener) => {
      if (verb === 'walk') {
        text.visit(place, verb);
        ctx.say('You cross the planks to ' + labels[place] + '. ' + guide[place]);
      } else if (verb === 'talk' || (verb === 'use' && (place === 'barry' || place === 'seal'))) {
        ctx.say(chats[place]);
        const talk = doc.createElement('div');
        talk.append(paragraph(doc, chats[place]), paragraph(doc, guide[place]));
        ctx.open(labels[place], talk, opener);
      } else if (place === 'bench') openBench(ctx, opener, visit, refresh, verb === 'look');
      else if (verb === 'look') ctx.say(guide[place]);
      else if (place === 'deputy') deputy(ctx, opener, decision => { scene.dataset['exception'] = decision; });
      else if (place === 'file') cabinet(ctx, opener, quests);
    });
    b.dataset['place'] = place;
    actions.append(b);
    targets[place] = b;
  }
  stage.append(scene);
  const text = roomView('W04', art, targets, guide);
  refresh();
  ctx.say(visit.state.phase === 'proven' ? 'The bridge holds. Review the loan station or follow the road to W05.'
    : 'Barry’s shovel comes up trailing glass. “Oh, dam.” Use the X1 loan station to get both camps online.');
  return () => { visit.dispose(); quests.dispose(); text.dispose(); scene.remove(); };
}

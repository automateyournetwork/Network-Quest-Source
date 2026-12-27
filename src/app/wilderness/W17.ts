// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { createQuestJournal } from '../../state/wilderness/quest-journal.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { desk, replay, type GateContext } from './gatehouse-reader.ts';
import { messengerDesk } from './messenger-reader.ts';
import { teleport } from './passage-quest.ts';
import { openPassage, passageCaption } from './passage-reader.ts';
import { station } from './passage-stations.ts';
import { passageVisit } from './passage-visit.ts';
import { questButton } from './quest.ts';
import plate from './passage.svg?raw';
import './W03.css';
import './W17.css';

export const passageTools = {
  inventory:'Gregory’s Golden Shovel hangs beside the clearance gauge. The two shims measure the outer IPv4 and GRE headers.',
  notebook:'Use Gregory to fit the singing letter. Check the porters’ account, then test a separate envelope at the northern portal. Use the piston for X6.',
  compendium:'Gregory the GRE mole tunnels packets with a golden shovel. His plain GRE lining leaves the cargo readable.',
  party:'Photon waits at the listening pipe. Ipsum the IPsec pangolin keeps a separate set of armour samples.',
};
const labels = { gregory:'Gregory',portal:'northern portal',piston:'piston',ipsum:'Ipsum',wheel:'NHRP wheel',lizzie:'Lizzie' };
type Place = keyof typeof labels;
const guide = {
  gregory:'Check the clearance gauge. Test the whole inner packet, hear the porters and file the passage.',
  portal:'W19 · Gates of Hexadecimal. Check the 6in4 shutter and the O17 record with Gregory.',
  piston:'Mind the roof · Try two sizes with Don’t Fragment set. Watch for ICMP feedback. Use the piston for the X6 Messenger ticket.',
  ipsum:'Compare the roles of GRE, ESP, AH and IKEv2. Measure the padding in a separate ESP example.',
  wheel:'Trace two registrations and follow a DMVPN shortcut between spokes.',
  lizzie:'Talk to Lizzie for her Teleport. Use the LISP map to find the outer destination while keeping the endpoint address inside.',
};
const talk = {
  gregory:['“I dug a secret tunnel,” says Gregory the GRE mole. “I even put my name on it.”',
    '“The lining takes four bytes and the outer wrapper takes twenty. Measure the whole letter inside.”',
    '“I shall sing my route to the guard. Kindly tell me if anyone else knows the second verse.”'],
  piston:['“Nobody moves till I’ve checked the roof,” insists the piston.','“Both lights say up. That tells me nothing about the size of your luggage.”'],
  ipsum:['“Each scale has a job,” says Ipsum. “Each one also takes space.”','“Read my role cards first. Then I’ll lend you my padding concertina.”'],
  wheel:['“I have two spokes and a directory,” says the hub. “I know where everybody lives.”','“Ask me for the other spoke’s address before setting out.”'],
  lizzie:['Lizzie hangs from the sign by one purple toe. “My name goes inside.”','“For the outside, look up the tunnel exit.”'],
};

export function mountPassage(ctx:GateContext,host:FieldworkHost) {
  const quests = createQuestJournal(host, 'spec007:W17');
  const visit = passageVisit(quests.field);
  if (!visit) { quests.dispose(); ctx.error(() => mountPassage(ctx,host)); return; }
  const { doc } = ctx;
  const scene = doc.createElement('section'), art = doc.createElement('div'), sign = doc.createElement('header');
  const title = doc.createElement('h2'), status = doc.createElement('p'), actions = doc.createElement('div');
  scene.className = 'nq-passage';
  scene.setAttribute('aria-label','The Labyrinth Beneath the Mountains');
  art.className = 'nq-passage-art';
  art.setAttribute('aria-hidden','true');
  art.innerHTML = plate;
  title.textContent = 'The Secret Passage';
  sign.append(title,status);
  actions.className = 'nq-passage-actions';
  scene.append(sign,art,actions);
  const shutter = () => visit.state.phase === 'proven' ? 'O17 verified. The northern portal to W19 is open.'
    : 'Road to W19 closed. Use Gregory here to open the Secret Passage (O17).';
  ctx.bindHints?.(() => ({ room: 'W17', attempt: visit.state.attempt }));
  const refresh = () => {
    const { phase,attempt,events } = visit.state;
    scene.dataset['open'] = String(phase === 'proven');
    scene.dataset['song'] = String(events.some(e => e.type === 'song.overheard'));
    scene.dataset['dropped'] = String(events.some(e => e.type === 'packet.dropped'));
    scene.dataset['limit'] = String(events.some(e => e.type === 'limit.compared'));
    scene.dataset['sample'] = String(phase === 'compare' || phase === 'proven');
    status.textContent = phase === 'proven' ? 'O17 verified · W19 open' : 'Attempt ' + attempt + ' · ' + {
      ready:'Use Gregory',song:'Check the song',compare:'File with Gregory',failed:'Retry with Gregory',
    }[phase];
  };
  const messenger = messengerDesk(ctx,quests.field,refresh);
  const targets = {} as Record<Place,HTMLButtonElement>;
  for (const place of Object.keys(labels) as Place[]) {
    const button = ctx.target(labels[place],(verb,opener) => {
      if (verb === 'walk') {
        text.visit(place,verb);
        scene.dataset['stop'] = place;
        ctx.say('Photon follows the rails. ' + (place === 'portal' ? shutter():guide[place]));
      } else if (verb === 'talk') {
        const lines = place === 'portal' ? [shutter(),'The guard taps a brass 41. “A separate envelope for the Dominion.”'] : talk[place];
        ctx.say(lines[0]!);
        const readings: HTMLElement[] = [replay(doc,lines,'Read the conversation')];
        if (place === 'lizzie') readings.push(questButton(ctx, opener, quests, 'SQ16', teleport));
        desk(ctx,opener,labels[place],'Beside the lantern rail',readings);
      } else if (place === 'gregory' || place === 'portal') {
        if (place === 'portal' && verb === 'look') ctx.say(shutter());
        else openPassage(ctx,opener,visit,refresh,verb === 'look');
      } else if (verb === 'look') ctx.say(guide[place]);
      else station(ctx,opener,place,messenger.open);
    });
    button.dataset['place'] = place;
    if (place === 'gregory') button.dataset['next'] = 'true';
    targets[place] = button;
    actions.append(button);
  }
  ctx.stage.append(scene);
  const text = roomView('W17',art,targets,guide);
  refresh();
  ctx.say(passageCaption(visit.state));
  return () => { messenger.dispose(); visit.dispose(); quests.dispose(); text.dispose(); scene.remove(); };
}

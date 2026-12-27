// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { desk, replay, type GateContext } from './gatehouse-reader.ts';
import { ferryCaption, openFerry } from './kingdoms-reader.ts';
import { kingdomStation } from './kingdoms-stations.ts';
import { kingdomsVisit } from './kingdoms-visit.ts';
import plate from './kingdoms.svg?raw';
import './W03.css';
import './W19.css';
import './W20.css';

export const kingdomsTools = {
  inventory:'Effie’s travel wardrobe holds six source addresses on one interface. Open the coral to see them together.',
  notebook:'Use Effie’s ferry for the first launch, three journeys and nine address labels. All other stations are optional.',
  compendium:'Effie Eighty is a link-local frog. Andi the axolotl shares an address between two towers. Nil is still waiting for one.',
  party:'Photon has volunteered to whistle if a reply comes home. The text log keeps count, too.',
};
const labels = {ferry:'Effie’s ferry',buoy:'zone buoy',coral:'address coral',chime:'wind chime',mirrors:'Andi’s mirrors',shell:'Nil’s shell'};
type Place = keyof typeof labels;
const guide = {
  ferry:'Launch the shell parcel. Pick a source for each trip and check the labels for O20. W19, W21 and W22 remain open.',
  buoy:'Two piers use fe80::1. Use the buoy to pick a zone on each link.',
  coral:'Six glass branches grow from eth0. See which stay when Effie chooses one.',
  chime:'Ring ff02::1 and compare its listeners with ff02::2.',
  mirrors:'Check Andi’s two assignments and the route costs. Predict who receives one anycast parcel.',
  shell:'Compare Nil’s empty flask with the loopback spiral. Try addressing a parcel to the flask.',
};
const talk = {
  ferry:['Effie Eighty sighs. “Six addresses and I still can’t get this parcel off my island.”',
    '“The router is right here. Watch is over there. I should check which return address Watch can reach.”',
    '“Please let me keep my local address. The neighbors have already embroidered it on the towels.”'],
  buoy:['“I think I see double,” says Photon. “Both piers wear the same number.”','“A zone name tells us which shore to stand on.”'],
  coral:['Effie taps the glass. “Every branch has its own address.”','“I can choose a branch and keep the whole coral.”'],
  chime:['“The pearl on the left calls all nodes here,” says Effie.','“The one on the right calls all routers. Neither is a broadcast.”'],
  mirrors:['Andi waves from two towers. “The registry shows which of us share the address.”','“A route picks one. Look for the smaller cost here.”'],
  shell:['“I’m Nil. No address yet,” says a voice inside the flask.','“The spiral next door goes back to you. Nothing comes to me.”'],
};

export function mountKingdoms(ctx:GateContext,host:FieldworkHost) {
  const visit = kingdomsVisit(host);
  if (!visit) { ctx.error(() => mountKingdoms(ctx,host)); return; }
  const {doc} = ctx;
  const scene = doc.createElement('section'), art = doc.createElement('div'), sign = doc.createElement('header');
  const title = doc.createElement('h2'), status = doc.createElement('p'), actions = doc.createElement('div');
  scene.className = 'nq-runes nq-kingdoms';
  scene.setAttribute('aria-label','The Five Kingdoms of Addressing');
  art.className = 'nq-runes-art';
  art.setAttribute('aria-hidden','true');
  art.innerHTML = plate;
  title.textContent = 'The Frog Who Couldn’t Leave His Island';
  sign.append(title,status);
  actions.className = 'nq-runes-actions';
  scene.append(sign,art,actions);
  ctx.bindHints?.(() => ({ room: 'W20', attempt: visit.state.attempt }));
  function refresh() {
    const {phase,attempt,accepted,failed} = visit!.state;
    scene.dataset['free'] = String(phase === 'proven' || accepted.length >= 2);
    scene.dataset['checks'] = String(accepted.length);
    status.textContent = phase === 'proven' ? 'O20 verified · Ferry free' : phase === 'review' ? 'Check log · File O20' :
      'Attempt ' + attempt + ' · ' + accepted.length + '/7 · ' + (failed ? 'Retry at ferry':'Use ferry');
  }
  const targets = {} as Record<Place,HTMLButtonElement>;
  for (const place of Object.keys(labels) as Place[]) {
    const button = ctx.target(labels[place],(verb,opener) => {
      if (verb === 'walk') {
        text.visit(place,verb);
        scene.dataset['stop'] = place;
        ctx.say('Photon skips along the pier. ' + guide[place]);
      } else if (verb === 'talk') {
        ctx.say(talk[place][0]!);
        desk(ctx,opener,labels[place],'At the water’s edge',[replay(doc,talk[place],'Read the conversation')]);
      } else if (place === 'ferry') openFerry(ctx,opener,visit,refresh,verb === 'look');
      else if (verb === 'look') ctx.say(guide[place]);
      else kingdomStation(ctx,opener,place);
    });
    button.dataset['place'] = place;
    targets[place] = button;
    actions.append(button);
  }
  ctx.stage.append(scene);
  const text = roomView('W20',art,targets,guide);
  refresh();
  ctx.say(ferryCaption(visit.state));
  return () => { visit.dispose(); text.dispose(); scene.remove(); };
}

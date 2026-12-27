// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { desk, replay, type GateContext } from './gatehouse-reader.ts';
import { faints, gatesCaption, openGates } from './gates-reader.ts';
import { station } from './gates-stations.ts';
import { gatesVisit } from './gates-visit.ts';
import plate from './gates.svg?raw';
import './W03.css';
import './W19.css';

const lead = 'Hexadecimal Hector the Sixteen-Horned Stag';
export const gatesTools = {
  inventory:'The Crystal Hexadecimal Decoder pairs each digit with four bits. Use the rune key to read its blades.',
  notebook:'Use the rune gate for six seals. The runestones, rune key, Colonel’s sofa, prefix meridian and chrysalis are optional.',
  compendium:lead + ' has one horn for each digit. Colonel Colon keeps the book of canonical spellings.',
  party:'Photon counts the stones in groups of eight. The Colonel has asked him to stand by with smelling salts.',
};
const labels = {gate:'rune gate',steps:'runestones',colonel:'Colonel Colon',key:'rune key',prefix:'prefix meridian',privacy:'chrysalis'};
type Place = keyof typeof labels;
const guide = {
  gate:'Restore six seals with ' + lead + '. The gate records O19. The W17 and W20 paths stay open.',
  steps:'Practise expanding eight groups and placing the longest night sash.',
  colonel:'Try a hexadecimal address by the Colonel’s sofa. Compare valid input with canonical spelling.',
  key:'Read sixteen digits in the four blades of the nibble kaleidoscope.',
  prefix:'Find the /64 divide and compare the number of interface IDs with all IPv4 addresses.',
  privacy:'Compare the historical Ethernet example with stable opaque and temporary host identifiers.',
};
const talk = {
  gate:[lead + ' bows. “I know the digits. The Colonel insists on the spelling.”',
    '“My wheel polishes capitals down to lowercase. The scraper takes the zeros off the front of each group. Leave one if the whole group is zero.”',
    '“Speak all six seals at the rune gate. You can pass along the shore to W20 whenever you like.”'],
  steps:['“Eight steps,” says Photon, “even when the sash hides half the stairs.”','“I’d measure the dark stretches before clipping it on.”'],
  colonel:['Colonel Colon snaps to attention. “One double colon gives me one gap. I subtract the visible groups from eight.”',
    '“Two gaps, though. Which one gets how many zeros? Kindly point me toward the sofa.”'],
  key:[lead + ' lowers his head. “I can show you every digit from zero through f.”','“Count four bits per digit. Each of my horns has four facets.”'],
  prefix:['The meridian chimes. “My slash counts the fixed bits from the left.”','“The other bits still exist. Do count them.”'],
  privacy:['“The old comb copied a little too much of its owner,” says Photon.','“A permanent hardware clue can follow you from network to network.”'],
};

export function mountGates(ctx:GateContext,host:FieldworkHost) {
  const visit = gatesVisit(host);
  if (!visit) { ctx.error(() => mountGates(ctx,host)); return; }
  const {doc} = ctx;
  const scene = doc.createElement('section'), art = doc.createElement('div'), sign = doc.createElement('header');
  const title = doc.createElement('h2'), status = doc.createElement('p'), actions = doc.createElement('div');
  scene.className = 'nq-runes';
  scene.setAttribute('aria-label','The Gates of Hexadecimal');
  art.className = 'nq-runes-art';
  art.setAttribute('aria-hidden','true');
  art.innerHTML = plate;
  title.textContent = 'Speak the Ancient Language';
  sign.append(title,status);
  actions.className = 'nq-runes-actions';
  scene.append(sign,art,actions);
  const pose = (down:boolean) => { scene.dataset['faint'] = String(down); };
  ctx.bindHints?.(() => ({ room: 'W19', attempt: visit.state.attempt }));
  function refresh() {
    const {phase,attempt,accepted,failed} = visit!.state;
    scene.dataset['open'] = String(phase === 'proven');
    scene.dataset['seals'] = String(accepted.length);
    pose(faints((failed ?? accepted.at(-1))?.events ?? []));
    status.textContent = phase === 'proven' ? 'O19 verified · Gates open' : phase === 'review' ? 'Six seals · File O19' :
      'Attempt ' + attempt + ' · ' + accepted.length + '/6 · ' + (failed ? 'Retry at gate':'Use rune gate');
  }
  const targets = {} as Record<Place,HTMLButtonElement>;
  for (const place of Object.keys(labels) as Place[]) {
    const button = ctx.target(labels[place],(verb,opener) => {
      if (verb === 'walk') {
        text.visit(place,verb);
        scene.dataset['stop'] = place;
        ctx.say('Photon follows the opal path. ' + guide[place]);
      } else if (verb === 'talk') {
        ctx.say(talk[place][0]!);
        desk(ctx,opener,labels[place],'Under the aurora',[replay(doc,talk[place],'Read the conversation')]);
      } else if (place === 'gate') openGates(ctx,opener,visit,refresh,verb === 'look');
      else if (verb === 'look') ctx.say(guide[place]);
      else station(ctx,opener,place,pose);
    });
    button.dataset['place'] = place;
    targets[place] = button;
    actions.append(button);
  }
  ctx.stage.append(scene);
  const text = roomView('W19',art,targets,guide);
  refresh();
  ctx.say(gatesCaption(visit.state));
  return () => { visit.dispose(); text.dispose(); scene.remove(); };
}

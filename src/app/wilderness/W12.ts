// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { createQuestJournal } from '../../state/wilderness/quest-journal.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { desk, replay, type GateContext } from './gatehouse-reader.ts';
import { questButton } from './quest.ts';
import { miragePool } from './temples-quest.ts';
import { openTemples, sphinx, templeCaption } from './temples-reader.ts';
import { station } from './temples-stations.ts';
import { templesVisit } from './temples-visit.ts';
import plate from './temples.svg?raw';
import './W03.css';
import './W12.css';

const labels = { ibis: 'Isidora', guardian: 'Sphinx', tray: 'Iron City tray', press: 'rubbing press',
  dial: 'DIS sundial', chisel: 'deep carving chisel' };
type Place = keyof typeof labels;
const guide = {
  ibis: 'Read the name and link carving, predict each crossing and send Reed the route.',
  guardian: 'Talk to the Double-Crowned Sphinx for the Pseudonode Mirage. Replay the defaults seen from Reed’s well.',
  tray: 'Lift the strata under an IS-IS greeting. Check the frame length, LLC header and frame check sequence.',
  press: 'Practise taking three impressions of one tablet. Inspect each type, length and value.',
  dial: 'Watch two separate elections as new neighbours gather in the court.',
  chisel: 'Compare the deepest narrow carving with the room available for a wide link metric.',
};
const talk = {
  ibis: ['Isidora the Ibis plucks a blue feather. “My finest pen. Also my left turn signal.”',
    '“Intermediate System to Intermediate System, or IS-IS, lets routers tell each other about their links.”',
    '“Lay the feather between area and system ID. Two similar IDs can belong to different areas.”'],
  guardian: ['“My first crown keeps the local paths,” says the Double-Crowned Sphinx. “The second can span areas.”',
    '“If my sun disk goes dark, check which other exit still advertises attachment. You can still speak to me here.”'],
  tray: ['“A greeting from the Iron City!” says Photon. “I recognise the MAC addresses.”',
    '“Easy,” whispers Isidora. “We know the shape of the envelope. We still need to read the sender.”'],
  press: ['“One sheet per tablet,” insists the press. “No smudging.”',
    '“The length tells you how much to rub. Some values have another count of their very own.”'],
  dial: ['“I cast two shadows,” says the sundial. “One for each level.”',
    '“A new arrival can take my post immediately. No second place for either shadow.”'],
  chisel: ['“Carve the cost of a link on the short face,” says the chisel.',
    '“A sixty-fourth notch runs clear off the edge. Turn me over for the wider carving.”'],
};

export function mountTemples(ctx: GateContext, host: FieldworkHost) {
  const quests = createQuestJournal(host, 'spec007:W12');
  const visit = templesVisit(quests.field);
  if (!visit) { quests.dispose(); ctx.error(() => mountTemples(ctx,host)); return; }
  const { doc } = ctx;
  const scene = doc.createElement('section'), art = doc.createElement('div'), sign = doc.createElement('header');
  const title = doc.createElement('h2'), status = doc.createElement('p'), actions = doc.createElement('div');
  scene.className = 'nq-temples';
  scene.setAttribute('aria-label','The Lost Temples of IS-IS');
  art.className = 'nq-temples-art';
  art.setAttribute('aria-hidden','true');
  art.innerHTML = plate;
  title.textContent = 'The Twin Crown Gate';
  sign.append(title,status);
  actions.className = 'nq-temples-actions';
  scene.append(sign,art,actions);
  ctx.bindHints?.(() => ({ room: 'W12', attempt: visit.state.attempt }));
  const refresh = () => {
    const { attempt, phase, events, fields } = visit.state;
    const losses = fields ? 2 : events.filter(e => e.type === 'link.down').length;
    scene.dataset['tablet'] = String(!!fields || !!visit.state.tablet);
    scene.dataset['east'] = String(losses > 0);
    scene.dataset['losses'] = String(losses);
    scene.dataset['levels'] = String(!!fields || events.length > 0);
    scene.dataset['released'] = String(phase === 'proven');
    scene.dataset['core'] = String(visit.accord === 'Link-State');
    status.textContent = visit.role + ' · ' + (phase === 'proven' ? 'O12 verified' : 'Attempt ' + attempt)
      + (losses === 2 ? ' · Crown lowered' : losses ? ' · East down' : ' · Use Isidora');
  };
  const targets = {} as Record<Place,HTMLButtonElement>;
  for (const place of Object.keys(labels) as Place[]) {
    const button = ctx.target(labels[place],(verb,opener) => {
      if (verb === 'walk') {
        text.visit(place,verb);
        scene.dataset['stop'] = place;
        const name = (place === 'ibis' || place === 'guardian' ? '' : 'the ') + labels[place];
        ctx.say('Photon lights the stairs to ' + name + '. ' + guide[place]);
      } else if (verb === 'talk') {
        ctx.say(talk[place][0]!);
        const readings: HTMLElement[] = [replay(doc,talk[place],'Read the conversation')];
        if (place === 'guardian') readings.push(questButton(ctx, opener, quests, 'SQ12', miragePool));
        desk(ctx,opener,labels[place],'On the sunken stairs',readings);
      } else if (place === 'ibis') openTemples(ctx,opener,visit,refresh,verb === 'look');
      else if (place === 'guardian') sphinx(ctx,opener,visit.state);
      else if (verb === 'look') ctx.say(guide[place]);
      else station(ctx,opener,place);
    });
    button.dataset['place'] = place;
    actions.append(button);
    targets[place] = button;
  }
  ctx.stage.append(scene);
  const text = roomView('W12',art,targets,guide);
  refresh();
  ctx.say(templeCaption(visit.state));
  return () => { visit.dispose(); quests.dispose(); text.dispose(); scene.remove(); };
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { createQuestJournal } from '../../state/wilderness/quest-journal.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { acornVault, nssaSwim } from './council-quests.ts';
import { councilCaption, mandate, openCouncil } from './council-reader.ts';
import { station } from './council-stations.ts';
import { councilVisit } from './council-visit.ts';
import { desk, replay, type GateContext } from './gatehouse-reader.ts';
import { paragraph } from './hall-reader.ts';
import { questButton } from './quest.ts';
import plate from './council.svg?raw';
import './W03.css';
import './W10.css';

export const councilTools = {
  inventory:'The election conch carries R1’s two reports. The backup keeps a spare easel.',
  notebook:'Use Dora for the election and stub map. Compare the two seats before and after each vacancy.',
  compendium:'Dora presides over a broadcast LAN. Abraham the ram carries summaries between areas.',
  party:'Photon lights the path between the seats. The Black Hole can explain a missing road inside a summary.',
};

const labels = { dora:'Dora', easel:'easel', conch:'conch', ram:'Abraham', nessa:'Nessa', toll:'toll ramp' };
type Place = keyof typeof labels;
const guide = {
  dora:'Open the roll, predict both seats and sift the map of Area 1.',
  easel:'Practise Seats in waiting. Admit Bruno late, then restart everyone together.',
  conch:'Inspect R1’s neighbour and interface cards after Bruno arrives.',
  ram:'Check which assignment your accord offers. Bring the sifted map to Abraham.',
  nessa:'Talk to Nessa for the acorn vault and her NSSA swim. Use the sluice to compare area types.',
  toll:'Compare the cost to reach the border with the charge to travel beyond it.',
};
const lines = {
  dora:['Dora stands on her chair. “My priority is zero, my router ID is enormous and my patience is shrinking.”',
    '“If I can’t win, I’ll conduct. Somebody put that conch where I can reach it.”',
    '“Why is the reserve painter’s easel blank? The backup already has the adjacencies. Only the designated router paints the network LSA.”'],
  easel:['“I weigh two hundred,” says Bruno at the velvet rope. “In priority units.”',
    '“Your timing,” says Dora, “leaves something to be desired.”'],
  conch:['“Full, Full, Two-Way, Two-Way,” sings the shell. “R1 is keeping perfectly good company.”'],
  ram:['“Two roads in my loom,” says Abraham. “One sign for the whole valley.”',
    'The Black Hole tips its hat. “Packets for the gaps can stop with me.”'],
  nessa:['Nessa surfaces, holding a folded route above the water. “Inside our bend I carry type seven.”',
    '“Watch the translator’s paddle. The P-bit tells him whether I want it to travel on.”'],
  toll:['“My antlers form a zero,” says the White Stag. “My tolls rarely do.”',
    '“Sometimes the road to the border costs more than the crossing. Read the metric type.”'],
};

export function mountCouncil(ctx: GateContext, host: FieldworkHost) {
  const quests = createQuestJournal(host, 'spec007:W10');
  const visit = councilVisit(quests.field);
  if (!visit) { quests.dispose(); ctx.error(() => mountCouncil(ctx,host)); return; }
  const { doc } = ctx;
  const scene = doc.createElement('section'), art = doc.createElement('div'), sign = doc.createElement('header');
  const title = doc.createElement('h2'), status = doc.createElement('p'), actions = doc.createElement('div');
  scene.className = 'nq-council';
  scene.setAttribute('aria-label','The Council of Area Zero');
  title.textContent = 'The Election Nobody Wanted';
  sign.append(title,status);
  art.className = 'nq-council-art';
  art.setAttribute('aria-hidden','true');
  art.innerHTML = plate;
  actions.className = 'nq-council-actions';
  scene.append(sign,art,actions);
  ctx.bindHints?.(() => ({ room: 'W10', attempt: visit.state.attempt }));
  const refresh = () => {
    const { phase,attempt,trace,fields } = visit.state;
    const seated = trace?.election.events.filter(e => e.type === 'election.settled').at(-1);
    const dr = fields?.['dr'], bdr = fields?.['bdr'];
    const last = (list: typeof dr) => Array.isArray(list) ? String(list.at(-1)) : '—';
    const designated = seated?.dr ?? last(dr), backup = seated?.bdr ?? last(bdr);
    art.querySelector('.designated')!.textContent = designated;
    art.querySelector('.backup')!.textContent = backup;
    scene.dataset['designated'] = designated;
    scene.dataset['backup'] = backup;
    scene.dataset['sifted'] = String(!!fields || !!trace?.filter?.residual.filterProven);
    scene.dataset['sealed'] = String(phase === 'proven');
    scene.dataset['phase'] = phase;
    scene.dataset['range'] = String(!!visit.state.abr || !!trace?.summary);
    status.textContent = (visit.accord ?? 'Unsigned') + ' · ' + (phase === 'proven' ? 'O10 verified'
      : phase === 'unsigned' ? 'Use the easel to practise' : 'Attempt ' + attempt + ' · Use Dora');
  };
  const targets = {} as Record<Place,HTMLButtonElement>;
  for (const place of Object.keys(labels) as Place[]) {
    const button = ctx.target(labels[place],(verb,opener) => {
      if (verb === 'walk') {
        text.visit(place,verb);
        scene.dataset['stop'] = place;
        ctx.say('Photon leads you around the cork steps. ' + guide[place]);
      } else if (verb === 'talk') {
        ctx.say(lines[place][0]!);
        const readings = [replay(doc,lines[place],'Read the conversation')];
        if (place === 'nessa') {
          const invitations = doc.createElement('div');
          invitations.append(questButton(ctx, opener, quests, 'SQ09', acornVault),
            questButton(ctx, opener, quests, 'SQ10', nssaSwim));
          readings.push(invitations);
        }
        desk(ctx,opener,labels[place],'In the amphitheatre',readings);
      } else if (place === 'dora') openCouncil(ctx,opener,visit,refresh,verb === 'look');
      else if (place === 'ram') {
        if (visit.accord === 'Link-State' && ['summary','compare','proven'].includes(visit.state.phase)) {
          openCouncil(ctx,opener,visit,refresh,verb === 'look');
        } else desk(ctx,opener,'Abraham’s boundary loom','Area border router',[
          paragraph(doc,mandate(visit.accord)),paragraph(doc,'Area 0 is the backbone. I connect it to Area 1. Use Dora for the stub map.')]);
      } else if (verb === 'look') ctx.say(guide[place]);
      else station(ctx,opener,place,visit.accord);
    });
    button.dataset['place'] = place;
    targets[place] = button;
    actions.append(button);
  }
  ctx.stage.append(scene);
  const text = roomView('W10',art,targets,guide);
  refresh();
  ctx.say(councilCaption(visit));
  return () => { visit.dispose(); quests.dispose(); text.dispose(); scene.remove(); };
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { createQuestJournal } from '../../state/wilderness/quest-journal.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { desk, replay, type GateContext } from './gatehouse-reader.ts';
import { paragraph } from './hall-reader.ts';
import { frozenBough } from './pass-quest.ts';
import { assignment, openPass, passCaption } from './pass-reader.ts';
import { station } from './pass-stations.ts';
import { passVisit } from './pass-visit.ts';
import { questButton } from './quest.ts';
import plate from './pass.svg?raw';
import './W03.css';
import './W11.css';

export const passTools = {
  inventory:'Eddie’s compass has two needles. One tests the report, the other the full cost.',
  notebook:'Use Eddie to compare the old and new distances. Retried readings stay marked stale during this visit.',
  compendium:'Eddie the kangaroo scouts for EIGRP. Its Diffusing Update Algorithm (DUAL) can find a safe backup before a route fails.',
  party:'Photon follows the party packet as far as the next hop. Check its interface before assuming it crossed the ridge.',
};
const labels = { eddie:'Eddie',hub:'hub',query:'Query',sia:'SIA',compass:'compass',abacus:'abacus' };
type Place = keyof typeof labels;
const guide = {
  eddie:'Eddie needs a detour for the party. Read the reports, predict the collapse and follow the packet.',
  hub:'Check the accord. DUAL couriers can work on the two spokes after finding the detour.',
  query:'Try a collapse with no backup. Predict what a route reply changes.',
  sia:'Talk to SIA the Frozen Sloth to inspect the frozen bough. Use the clock to separate acknowledgements from answers.',
  compass:'Turn the twin needles. Compare equal reports with expensive links.',
  abacus:'Practise the classic metric and compare it with wide metrics.',
};
const lines = {
  eddie:['“A rockslide! Quick, get the party into my pouch!” Eddie counts the boots. “On second thoughts…”',
    '“The report tells us how far a neighbour still has to go. Compare that with our best distance since we settled.”',
    '“A proven backup can take over right away. I shall save the pouch for emergencies. And lunch.”'],
  hub:['“The spokes have no other way out,” says Eddie. “How can they tell me to stop asking?”',
    '“I can catch strays,” offers the Black Hole. “Only those inside the summary that miss the more specific routes.”'],
  query:['“Query is my name and my job,” says the quokka. “When our last sure trail goes, I ask around.”',
    '“I must hear back from everyone I asked before I can fold my map.”'],
  sia:['“I got your question,” says SIA the sloth. “That is the extent of my answer so far.”',
    '“Look at the waiting router’s clock. You won’t find out what’s happening at the other end just by waiting longer.”'],
  compass:['“I have two needles,” says the compass. “They disagree professionally.”',
    '“A little distance left to travel means very little if the road to get there costs a fortune.”'],
  abacus:['“I count in tens of microseconds,” rattles the abacus. “Half my beads are on holiday.”',
    '“Use the slowest bandwidth along the path, then add up the delays.”'],
};

export function mountPass(ctx: GateContext, host: FieldworkHost) {
  const quests = createQuestJournal(host, 'spec007:W11');
  const visit = passVisit(quests.field);
  if (!visit) { quests.dispose(); ctx.error(() => mountPass(ctx,host)); return; }
  const { doc } = ctx;
  const scene = doc.createElement('section'), art = doc.createElement('div'), sign = doc.createElement('header');
  const title = doc.createElement('h2'), status = doc.createElement('p'), actions = doc.createElement('div');
  scene.className = 'nq-pass';
  scene.setAttribute('aria-label','The Valley of DUALity');
  title.textContent = 'The Mountain Pass Collapse';
  sign.append(title,status);
  art.className = 'nq-pass-art';
  art.setAttribute('aria-hidden','true');
  art.innerHTML = plate;
  actions.className = 'nq-pass-actions';
  scene.append(sign,art,actions);
  ctx.bindHints?.(() => ({ room: 'W11', attempt: visit.state.attempt }));
  const refresh = () => {
    const { phase,attempt,events,fields,hub,stub } = visit.state;
    const lookup = events.find(e => e.type === 'party.lookup');
    const change = events.find(e => e.type === 'successor.changed');
    const shared = events.find(e => e.type === 'sharing.trial');
    const route = lookup?.via ?? fields?.['afterLoss'];
    scene.dataset['route'] = String(route ?? '');
    scene.dataset['slide'] = String(!!change || !!route);
    for (const trail of art.querySelectorAll<SVGElement>('[data-trail]')) {
      const peer = trail.dataset['trail']!;
      const selected = route ?? change?.via;
      const chosen = selected ? peer === selected : !!shared?.installed.some(name => name === peer);
      trail.classList.toggle('selected', chosen);
      scene.dataset['trail' + peer.toLowerCase()] = String(chosen);
    }
    const scope = hub.find(e => e.type === 'hub.scope');
    scene.dataset['sealed'] = String(!!stub || scope?.queried.length === 0);
    status.textContent = (visit.accord ?? 'Unsigned') + ' · ' + (phase === 'proven' ? 'O11 verified'
      : phase === 'unsigned' ? 'Use compass to practise' : 'Attempt ' + attempt) +
      (route ? ' · Packet via ' + route : change ? ' · X down' : phase === 'unsigned' ? '' : ' · Use Eddie');
  };
  const targets = {} as Record<Place,HTMLButtonElement>;
  for (const place of Object.keys(labels) as Place[]) {
    const button = ctx.target(labels[place],(verb,opener) => {
      if (verb === 'walk') {
        text.visit(place,verb);
        scene.dataset['stop'] = place;
        ctx.say('Photon lights the ledge. ' + guide[place]);
      } else if (verb === 'talk') {
        ctx.say(lines[place][0]!);
        const readings: HTMLElement[] = [replay(doc,lines[place],'Read the conversation')];
        if (place === 'sia') readings.push(questButton(ctx, opener, quests, 'SQ11', frozenBough));
        desk(ctx,opener,labels[place],'On the ridge',readings);
      } else if (place === 'eddie') openPass(ctx,opener,visit,refresh,verb === 'look');
      else if (place === 'hub') {
        if (visit.accord === 'DUAL' && (visit.state.assignment || visit.state.stub)) {
          openPass(ctx,opener,visit,refresh,verb === 'look');
        } else desk(ctx,opener,'Eddie’s hub','The spoke kingdoms',[paragraph(doc,assignment(visit.accord))]);
      } else if (verb === 'look') ctx.say(guide[place]);
      else station(ctx,opener,place);
    });
    button.dataset['place'] = place;
    targets[place] = button;
    actions.append(button);
  }
  ctx.stage.append(scene);
  const text = roomView('W11',art,targets,guide);
  refresh();
  ctx.say(passCaption(visit));
  return () => { visit.dispose(); quests.dispose(); text.dispose(); scene.remove(); };
}

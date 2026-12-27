// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { createQuestJournal } from '../../state/wilderness/quest-journal.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { desk, replay, type GateContext } from './gatehouse-reader.ts';
import { questButton } from './quest.ts';
import { passivePond } from './masquerade-quest.ts';
import { maskCaption, openMasquerade } from './masquerade-reader.ts';
import { station } from './masquerade-stations.ts';
import { masqueradeVisit } from './masquerade-visit.ts';
import plate from './masquerade.svg?raw';
import './W03.css';
import './W08.css';

const labels = { prince: 'Prince Ripley II', summy: 'Summy', pond: 'pond grate', horn: 'invitation horn',
  roulette: 'roulette', card: 'dance card' };
type Place = keyof typeof labels;
const guide = {
  prince: 'Unfold the ballroom, compare invitations and restore the way home. O08 opens the stairs to W09.',
  summy: 'Fold two adjoining networks into one announcement. Compare a broader fold with and without a local filter.',
  pond: 'Talk to the grate for the Passive Pond quest. Silence announcements toward hosts and check what the other router hears.',
  horn: 'Find out who hears an update and which version the usher accepts.',
  roulette: 'Try both exits from the middle router on a separate three-router board.',
  card: 'Lift the arrow to discover the meaning of four zeroes.',
};
const talk = {
  prince: ['“My father sent invitations to both villages. The orchestra arrived, but only the triangle.”',
    '“Our two routers trade directions. If one refuses the other’s news, guests might arrive and never get home.”',
    '“Please check the mask on each invitation. A subnet mask tells us how much of the address names the network.”'],
  summy: ['“My cousins live next door. I can write one invitation for both,” says Summy.',
    '“If I fold too far, I invite the entire valley. Last time we ran out of thimbles.”'],
  pond: ['“Shh,” whispers a reed. “The tadpoles have only just gone to bed.”',
    '“The routers can tell each other about our pond without trumpeting directions into it.”'],
  horn: ['“Play softly,” begs the moth. “Some of us have very large ears.”',
    '“Try the multicast setting. It addresses a group of listeners on the link.”'],
  roulette: ['“Both slots say the same thing,” mutters the middle lord.',
    '“I can see two ways out. Which village lives behind which exit?”'],
  card: ['“There was an arrow right here,” says Photon.', '“Oh. It’s tucked under the envelope.”'],
};

export function mountMasquerade(ctx: GateContext, host: FieldworkHost) {
  const quests = createQuestJournal(host, 'spec007:W08');
  const visit = masqueradeVisit(quests.field);
  if (!visit) { ctx.error(() => mountMasquerade(ctx, host)); return; }
  const { doc } = ctx;
  const scene = doc.createElement('section'), art = doc.createElement('div'), sign = doc.createElement('header');
  const title = doc.createElement('h2'), status = doc.createElement('p'), actions = doc.createElement('div');
  scene.className = 'nq-masks';
  scene.setAttribute('aria-label', 'The Masquerade of RIP the Second');
  art.className = 'nq-masks-art';
  art.setAttribute('aria-hidden', 'true');
  art.innerHTML = plate;
  title.textContent = 'The Missing Masks';
  sign.append(title, status);
  actions.className = 'nq-masks-actions';
  scene.append(sign, art, actions);
  ctx.bindHints?.(() => ({ room: 'W08', attempt: visit.state.attempt }));
  const refresh = () => {
    const { attempt, phase } = visit.state;
    scene.dataset['phase'] = phase;
    scene.dataset['unfolded'] = String(phase !== 'ready');
    const back = visit.state.observations.at(-1)?.events.filter(e => e.type === 'route.walk' && (e['routers'] as string[])[0] === 'R').at(-1);
    scene.dataset['home'] = String(phase === 'proven' || visit.state.check.includes('R-to-L') && back?.['delivered'] === true);
    targets.prince.dataset['next'] = String(phase !== 'proven');
    status.textContent = phase === 'proven' ? 'O08 verified · W09 open'
      : 'Attempt ' + attempt + ' · ' + (phase === 'failed' ? 'Use the prince to retry' : 'Use Prince Ripley II');
  }
  const targets = {} as Record<Place, HTMLButtonElement>;
  for (const place of Object.keys(labels) as Place[]) {
    const button = ctx.target(labels[place], (verb, opener) => {
      if (verb === 'walk') {
        text.visit(place, verb);
        ctx.say('Photon lights the way to ' + labels[place] + '. ' + guide[place]);
      } else if (verb === 'talk') {
        const lines = place === 'prince' && visit.state.phase === 'proven'
          ? ['“A reply from both villages!” cries the prince.', '“Will you lead the first dance? The moth only knows the lamp.”']
          : talk[place];
        ctx.say(lines[0]!);
        const readings: HTMLElement[] = [replay(doc, lines, 'Read the conversation')];
        if (place === 'pond') readings.push(questButton(ctx, opener, quests, 'SQ08', passivePond));
        desk(ctx, opener, labels[place], 'Under the paper moon', readings);
      } else if (place === 'prince') openMasquerade(ctx, opener, visit, refresh, verb === 'look');
      else if (verb === 'look' && place !== 'card') ctx.say(guide[place]);
      else station(ctx, opener, place);
    });
    button.dataset['place'] = place;
    targets[place] = button;
    actions.append(button);
  }
  ctx.stage.append(scene);
  const text = roomView('W08', art, targets, guide);
  refresh();
  ctx.say(maskCaption(visit.state));
  return () => { visit.dispose(); quests.dispose(); text.dispose(); scene.remove(); };
}

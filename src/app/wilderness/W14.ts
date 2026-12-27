// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { createQuestJournal } from '../../state/wilderness/quest-journal.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { desk, replay, type GateContext } from './gatehouse-reader.ts';
import { parasol, stickers } from './parliament-quests.ts';
import { caption, openParliament } from './parliament-reader.ts';
import { crabs, debate, mirror, phoenix } from './parliament-stations.ts';
import { parliamentVisit } from './parliament-visit.ts';
import { questButton } from './quest.ts';
import plate from './parliament.svg?raw';
import './W03.css';
import './W14.css';

export const parliamentTools = {
  inventory:'The Ambassador’s Treaty changes local preference for one neighbour. Test both sides of its silk sash.',
  notebook:'Predict which road wins with the sash, then without it. Check each announcement against the Phoenix’s origin charter.',
  compendium:'An autonomous system (AS) sets its own routing policy. The first difference that counts can favour a longer road.',
  party:'The Border Guardian Phoenix joins at O14. The origin charter is open to everyone at the lectern.',
};
const labels = { lord:'Lord Local Preference',stair:'staircase',phoenix:'Phoenix',preston:'Preston',mirror:'mirror',crabs:'Crabs' };
type Place = keyof typeof labels;
const guide = {
  lord:'Talk for Community Stickers. Use the lectern to compare the two routes and check four origin claims.',
  stair:'Try the Parliament debate. Each step breaks a different tie. Optional and untimed.',
  phoenix:'Read the origin charter. Help the Border Guardian Phoenix at the lectern.',
  preston:'Try the quill roller. Can extra copies of one AS number steer traffic towards another border?',
  mirror:'Follow a route reflected from an internal peer. Compare clients with non-clients.',
  crabs:'Talk to the Confederated Crabs under their parasol. Compare their identities inside and outside.',
};
const talk = {
  lord:['“Order! Order!” The mantis taps the lectern with both elbows. “I mean the order of comparisons.”',
    '“My Weight purse stays on this router. My LOCAL_PREF sash carries our wishes across the kingdom.”',
    '“Don’t count the flags in an AS_PATH until the earlier questions end in a tie.”'],
  stair:['“I once went thirteen steps without a decision,” says the staircase. “At the last step I had to ask for their addresses.”'],
  phoenix:['“My charter tells me who may announce a destination,” says the Phoenix. “A valid origin can still have a dreadful road.”',
    '“The Parliament needs my four observations. I have a wing free if you have a minute.”'],
  preston:['“Three extra copies of my own number and my road looks longer!” Preston dips his quills.',
    '“I stamp on the way out. I hope to influence traffic coming in. The other kingdom decides.”'],
  mirror:['“A client’s face can appear on every other pane,” says the mirror. “A non-client’s face appears only on the client side.”'],
  crabs:['“Our claws have different numbers,” chorus the Crabs. “Our parasol has one.”'],
};

export function mountParliament(ctx: GateContext,host: FieldworkHost) {
  const quests = createQuestJournal(host, 'spec007:W14');
  const visit = parliamentVisit(quests.field);
  if (!visit) { quests.dispose(); ctx.error(() => mountParliament(ctx,host)); return; }
  const { doc } = ctx;
  const scene = doc.createElement('section'), art = doc.createElement('div'), sign = doc.createElement('header');
  const title = doc.createElement('h2'), status = doc.createElement('p'), actions = doc.createElement('div');
  scene.className = 'nq-parliament';
  scene.setAttribute('aria-label','The Parliament of a Thousand Paths');
  art.className = 'nq-parliament-art';
  art.setAttribute('aria-hidden','true');
  art.innerHTML = plate;
  title.textContent = 'The Long Way Is the Right Way';
  sign.append(title,status);
  actions.className = 'nq-parliament-actions';
  scene.append(sign,art,actions);
  ctx.bindHints?.(() => ({ room: 'W14', attempt: visit.state.attempt }));
  const refresh = () => {
    const { attempt,phase,readings,fields } = visit.state;
    const vote = fields?.['selected'] ?? (readings.remove ?? readings.choose)?.residual['selected'];
    scene.dataset['vote'] = String(vote ?? '');
    scene.dataset['reported'] = String(!!vote);
    scene.dataset['settled'] = String(!!fields);
    scene.dataset['phase'] = phase;
    status.textContent = fields ? 'O14 verified · ' + vote + ' holds the floor' : 'Attempt ' + attempt + ' · '
      + (phase === 'failed' ? 'Use Lord Local Preference to retry'
        : vote ? vote + ' takes the floor' + (readings.remove ? ' · Rehearsal' : '') : 'Use Lord Local Preference');
  };
  const targets = {} as Record<Place,HTMLButtonElement>;
  for (const place of Object.keys(labels) as Place[]) {
    const button = ctx.target(labels[place],(verb,opener) => {
      if (verb === 'walk') {
        text.visit(place,verb);
        scene.dataset['stop'] = place;
        ctx.say('Photon follows the gold braid. ' + guide[place]);
      } else if (verb === 'talk') {
        ctx.say(talk[place][0]!);
        const readings: HTMLElement[] = [replay(doc,talk[place],'Read the conversation')];
        if (place === 'crabs') readings.push(questButton(ctx, opener, quests, 'SQ13', parasol));
        if (place === 'lord') readings.push(questButton(ctx, opener, quests, 'SQ14', stickers));
        desk(ctx,opener,labels[place],guide[place],readings);
      } else if (place === 'lord') openParliament(ctx,opener,visit,refresh,verb === 'look');
      else if (place === 'mirror') mirror(ctx,opener);
      else if (verb === 'look') ctx.say(guide[place]);
      else if (place === 'phoenix') phoenix(ctx,opener,!!visit.state.fields);
      else if (place === 'crabs') crabs(ctx,opener);
      else debate(ctx,opener,place === 'preston');
    });
    button.dataset['place'] = place;
    if (place === 'lord') button.dataset['next'] = 'true';
    actions.append(button);
    targets[place] = button;
  }
  ctx.stage.append(scene);
  const text = roomView('W14',art,targets,guide);
  refresh();
  ctx.say(caption(visit.state));
  return () => { visit.dispose(); quests.dispose(); text.dispose(); scene.remove(); };
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { bazaarCaption, greeting, openBazaar } from './bazaar-reader.ts';
import { practice } from './bazaar-stations.ts';
import { bazaarVisit } from './bazaar-visit.ts';
import { desk, replay, type GateContext } from './gatehouse-reader.ts';
import plate from './bazaar.svg?raw';
import './W03.css';
import './W13.css';

export const bazaarTools = {
  inventory:'The Diplomatic Passport shows the AS number each kingdom sends in OPEN.',
  notebook:'Compare B’s register with A’s OPEN. Check the next hop at I, then look for a loop in the second offer.',
  compendium:'An autonomous system (AS) runs its own routing policy. External BGP crosses between systems. Internal BGP stays inside one.',
  party:'The Border Guardian Phoenix keeps watch here. Meet again at Parliament to recruit the guardian.',
};
const labels = { baron:'Baron von BGP', phoenix:'Phoenix', porter:'Porter', kite:'multihop kite', sand:'sand bowls' };
type Place = keyof typeof labels;
const guide = {
  baron:'Help the Baron open the market. Read the rejection, correct the register and test two offers.',
  phoenix:'The Border Guardian Phoenix can replay the opening ceremony. Practise a connection loss at the session astrolabe.',
  porter:'Porter the pigeon waits on the greeting stair. Layer 4 teaser · unscored.',
  kite:'Try a direct and a distant neighbour. Measure how much time to live the silk can spare.',
  sand:'Compare two hold times. Predict when the next keepalive is due.',
};
const lines = {
  baron:['The Baron flips a passport open with one tusk. “Our two tents used to meet in the middle.”',
    '“Then someone copied the wrong number into B’s register. Every time we pull the ropes, the rejection clapper goes off.”',
    '“Read the AS number on A’s OPEN. Who did B expect?”'],
  phoenix:['“I am the Border Guardian Phoenix. I rise with every reset.”',
    '“The clapper’s two windows show the error and its subcode. The ash in the tray is mine.”',
    '“I must keep watch a little longer. Meet me in Parliament.”'],
  porter:[greeting,'“A perfect bow grants an introduction,” says Porter. “Then the diplomats check each other’s names.”',
    '“A working connection alone cannot promise an Established BGP session.”'],
  kite:['“Give me enough string to clear the hill on the way out,” says the kite. “And enough for the journey back!”'],
  sand:['“My treaty has two signatures,” says the smaller bowl. “Either side can ask for the shorter wait.”'],
};

export function mountBazaar(ctx: GateContext, host: FieldworkHost) {
  const visit = bazaarVisit(host);
  if (!visit) { ctx.error(() => mountBazaar(ctx,host)); return; }
  const { doc } = ctx;
  const scene = doc.createElement('section'), art = doc.createElement('div'), sign = doc.createElement('header');
  const title = doc.createElement('h2'), status = doc.createElement('p'), actions = doc.createElement('div');
  scene.setAttribute('aria-label','The Border Gateway Bazaar');
  scene.className = 'nq-bazaar';
  title.textContent = 'International Relations';
  sign.append(title,status);
  art.className = 'nq-bazaar-art';
  art.setAttribute('aria-hidden','true');
  art.innerHTML = plate;
  actions.className = 'nq-bazaar-actions';
  scene.append(sign,art,actions);
  ctx.bindHints?.(() => ({ room: 'W13', attempt: visit.state.attempt }));
  const refresh = () => {
    const { attempt, phase, readings, fields, inspection } = visit.state;
    const session = readings.repair ?? inspection;
    const joined = !!fields || !!session?.events.some(e => e.type === 'KEEPALIVE.received');
    scene.dataset['joined'] = String(joined);
    scene.dataset['open'] = String(!!fields);
    scene.dataset['phase'] = phase;
    scene.dataset['reset'] = String(!!inspection && !joined);
    status.textContent = fields ? 'O13 verified · Market open' : 'Attempt ' + attempt + ' · '
      + (phase === 'failed' ? 'Use Baron von BGP to retry' : joined ? 'Established · Use Baron von BGP'
        : inspection ? 'Idle · Use Baron von BGP' : 'Use Baron von BGP');
  };
  const targets = {} as Record<Place,HTMLButtonElement>;
  for (const place of Object.keys(labels) as Place[]) {
    const button = ctx.target(labels[place],(verb,opener) => {
      if (verb === 'walk') {
        text.visit(place,verb);
        scene.dataset['stop'] = place;
        ctx.say('Photon flits along the lantern string. ' + guide[place]);
      } else if (verb === 'talk' || place === 'porter' && verb === 'use') {
        ctx.say(lines[place][0]!);
        desk(ctx,opener,labels[place],guide[place],[replay(doc,lines[place],'Read the conversation')]);
      } else if (place === 'baron') openBazaar(ctx,opener,visit,refresh,verb === 'look');
      else if (verb === 'look' || place === 'porter') ctx.say(guide[place]);
      else practice(ctx,opener,place,visit.state.readings.repair ?? visit.state.inspection ?? undefined);
    });
    button.dataset['place'] = place;
    if (place === 'baron') button.dataset['next'] = 'true';
    actions.append(button);
    targets[place] = button;
  }
  ctx.stage.append(scene);
  const text = roomView('W13',art,targets,guide);
  refresh();
  ctx.say(bazaarCaption(visit.state));
  return () => { visit.dispose(); text.dispose(); scene.remove(); };
}

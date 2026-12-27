// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { creekCaption, openCreek } from './creek-reader.ts';
import { station } from './creek-stations.ts';
import { creekVisit } from './creek-visit.ts';
import { desk, replay, type GateContext } from './gatehouse-reader.ts';
import plate from './creek.svg?raw';
import './W03.css';
import './W07.css';

const labels = { frog: 'Ripley', paddle: 'round paddle', buoy: 'silence buoy', boat: 'speedboat', count: 'Count Downula' };
type Place = keyof typeof labels;
const guide = {
  frog: 'Recreate the lost mill road. Stop the rumour and show Ripley which update ended it.',
  paddle: 'Practise the count one exchange at a time. Try two guards and an early warning.',
  buoy: 'Time the silence between a neighbour’s last update and the removal of its route.',
  boat: 'Race the speedboat against a shorter raft crossing.',
  count: 'Rehearse three traceroute probes by candlelight.',
};
const talk = {
  frog: ['“We sent the village a housewarming gift,” says Ripley. “It came back twice. With postage due.”',
    '“Each frog tells his neighbours how many hops away the village is. Then we add one for the trip to him.”',
    '“We use RIPv1. All I carry is an address and a distance for the route. No subnet mask. No crockery, after today.”'],
  paddle: ['“One turn, one round,” creaks the paddle.', '“Each send reads the latest table, even halfway through my turn.”'],
  buoy: ['“I keep crossed-out entries in my basket,” says the buoy.', '“People need time to hear that the road is gone.”'],
  boat: ['“Ten thousand megabits a second!” calls the captain.', '“Very nice,” says Ripley. “How many hops?”'],
  count: ['A bat lowers a chandelier full of turnips. “I’m Count Downula. Vegetarian. The bites in that beet are mine.”',
    '“Snuff! One candle fewer, one road further. I can show you where a probe expired. Silence alone is a mystery.”'],
};

export function mountCreek(ctx: GateContext, host: FieldworkHost) {
  const visit = creekVisit(host);
  if (!visit) { ctx.error(() => mountCreek(ctx, host)); return; }
  const { doc } = ctx;
  const scene = doc.createElement('section'), art = doc.createElement('div'), sign = doc.createElement('header');
  const title = doc.createElement('h2'), status = doc.createElement('p'), actions = doc.createElement('div');
  scene.className = 'nq-creek';
  scene.setAttribute('aria-label', 'Ripley’s Crooked Creek');
  art.className = 'nq-creek-art';
  art.setAttribute('aria-hidden', 'true');
  art.innerHTML = plate;
  title.textContent = 'The Village Sixteen Hops Away';
  sign.append(title, status);
  actions.className = 'nq-creek-actions';
  scene.append(sign, art, actions);
  ctx.bindHints?.(() => ({ room: 'W07', attempt: visit.state.attempt }));
  const refresh = () => {
    const { attempt, phase } = visit.state;
    const sunk = ['sunk','mark','failed','proven'].includes(phase);
    scene.dataset['sunk'] = String(sunk);
    scene.dataset['phase'] = phase;
    targets.frog.dataset['next'] = String(phase !== 'proven');
    status.textContent = phase === 'proven' ? 'O07 verified · Mill road closed'
      : 'Attempt ' + attempt + ' · ' + (sunk ? 'Pad 16 sunk · ' : '') + (phase === 'failed' ? 'Use Ripley to retry' : 'Use Ripley');
  };
  const targets = {} as Record<Place, HTMLButtonElement>;
  for (const place of Object.keys(labels) as Place[]) {
    const button = ctx.target(labels[place], (verb, opener) => {
      if (verb === 'walk') {
        text.visit(place, verb);
        ctx.say('Photon lights the way to ' + labels[place] + '. ' + guide[place]);
      } else if (verb === 'talk') {
        ctx.say(talk[place][0]!);
        desk(ctx, opener, labels[place], 'On the millpond', [replay(doc, talk[place], 'Read the conversation')]);
      } else if (place === 'frog') openCreek(ctx, opener, visit, refresh, verb === 'look');
      else if (verb === 'look') ctx.say(guide[place]);
      else station(ctx, opener, place);
    });
    button.dataset['place'] = place;
    actions.append(button);
    targets[place] = button;
  }
  ctx.stage.append(scene);
  const text = roomView('W07', art, targets, guide);
  refresh();
  ctx.say(creekCaption(visit.state));
  return () => { visit.dispose(); text.dispose(); scene.remove(); };
}

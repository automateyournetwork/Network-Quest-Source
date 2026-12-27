// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { AccordAccount } from '../../state/wilderness/accord.ts';
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { desk, replay, type GateContext } from './gatehouse-reader.ts';
import { openObservatory, webCaption } from './observatory-reader.ts';
import { instruments } from './observatory-stations.ts';
import { observatoryVisit } from './observatory-visit.ts';
import plate from './observatory.svg?raw';
import './W03.css';
import './W09.css';

export const observatoryTools = {
  inventory: 'The silver thread harp belongs to Dijkstra. Each string carries one link cost.',
  notebook: 'Compare A with C. Predict both trees from A and check every least-cost route to D.',
  compendium: 'Dijkstra the spider traces cheapest paths. Professor Osprey compares neighbours.',
  party: 'Photon lights the trail one hop at a time.',
};
const labels = { spider:'Dijkstra',orrery:'orrery',osprey:'Osprey',roost:'name roost',prism:'prism' };
type Place = keyof typeof labels;
const guide = {
  spider:'Help Dijkstra fix the greeting and rebuild the web after a branch snaps.',
  orrery:'Practise the silver thread one event at a time. Rebuild the tree from A.',
  osprey:'Try new neighbours on a separate broadcast balcony. Test the egg’s prediction.',
  roost:'Pick the name of a router as it starts up.',
  prism:'Compare the cost of two links under different bandwidth settings.',
};
const lines = {
  spider:['“I’ve stitched seven roads and one very fetching sock,” says Dijkstra. “C won’t even say hello.”',
    '“Read the numbers on the silk. The longest looking thread might be a bargain.”',
    '“Add the costs all the way from A. If two paths tie for the lowest cost, keep both.”'],
  osprey:['“C did send a Hello. A took one look at the return address and put it in the compost.”',
    '“Check their areas. Even after they greet each other, they need to exchange their maps.”'],
  orrery:['Five stars chime in their wooden cage. “We all need the same sky before we can draw the roads.”'],
  roost:['“I’ve had three names,” says the cedar. “Only one at a time, of course.”'],
  prism:['“I can tell those links apart,” says the prism. “Give me a bigger scale.”'],
};

export function mountObservatory(ctx: GateContext, host: FieldworkHost, account?: AccordAccount) {
  const visit = observatoryVisit(host,account);
  if (!visit) { ctx.error(() => mountObservatory(ctx,host,account)); return; }
  const { doc } = ctx;
  const scene = doc.createElement('section'), art = doc.createElement('div'), sign = doc.createElement('header');
  const title = doc.createElement('h2'), status = doc.createElement('p'), actions = doc.createElement('div');
  scene.setAttribute('aria-label','The Observatory of the Open Shortest Path');
  scene.className = 'nq-observatory';
  title.textContent = 'The Spider’s Perfect Web';
  sign.append(title,status);
  art.className = 'nq-silk-art';
  art.setAttribute('aria-hidden','true');
  art.innerHTML = plate;
  actions.className = 'nq-silk-actions';
  scene.append(sign,art,actions);
  ctx.bindHints?.(() => ({ room: 'W09', attempt: visit.state.attempt }));
  const refresh = () => {
    const { phase, attempt, trace, fields } = visit.state;
    const cut = !!fields || trace?.events.some(e => e.type === 'link.down');
    const installed = trace?.events.filter(e => e.type === 'spf.installed').at(-1);
    scene.dataset['web'] = fields || installed?.revision === 2 ? 'split' : cut ? 'broken' : 'whole';
    scene.dataset['full'] = String(!!fields || trace?.residual.ac === 'Full');
    scene.dataset['cut'] = String(!!cut);
    scene.dataset['accord'] = visit.state.accord ?? '';
    // Only the disclosed paths to D light the canopy. Retire the old installation at the cut.
    const paths = fields?.['after'] ?? (phase !== 'severed' && installed?.paths['D']);
    for (const edge of ['ab','ac','cb','bd','cd','de','ce']) {
      const pair = edge.toUpperCase(), reverse = pair.split('').reverse().join('');
      scene.dataset[edge] = String(Array.isArray(paths) && paths.some(path =>
        typeof path === 'string' && (path.includes(pair) || path.includes(reverse))));
    }
    status.textContent = visit.state.accord ? 'O09 verified · ' + visit.state.accord + ' Accord' : fields ? 'O09 verified · Two equal paths' : 'Attempt ' + attempt + ' · ' +
      (phase === 'failed' ? 'Use Dijkstra to retry' : cut ? 'C–B lost · Use Dijkstra' : 'Use Dijkstra');
  };
  const targets = {} as Record<Place,HTMLButtonElement>;
  for (const place of Object.keys(labels) as Place[]) {
    const button = ctx.target(labels[place],(verb,opener) => {
      if (verb === 'walk') {
        text.visit(place,verb);
        ctx.say('Photon guides you along the bough. ' + guide[place]);
      } else if (verb === 'talk') {
        ctx.say(lines[place][0]!);
        desk(ctx,opener,labels[place],'Under the star lens',[replay(doc,lines[place],'Read the conversation')]);
      } else if (place === 'spider') openObservatory(ctx,opener,visit,refresh,verb === 'look');
      else if (verb === 'look') ctx.say(guide[place]);
      else instruments[place](ctx,opener);
    });
    button.dataset['place'] = place;
    targets[place] = button;
    actions.append(button);
  }
  ctx.stage.append(scene);
  const text = roomView('W09',art,targets,guide);
  refresh();
  ctx.say(webCaption(visit.state));
  return () => { visit.dispose(); text.dispose(); scene.remove(); };
}

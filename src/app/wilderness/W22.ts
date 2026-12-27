// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { crystalCaption, openCrystal } from './crystal-reader.ts';
import { crystalStation } from './crystal-stations.ts';
import { crystalVisit } from './crystal-visit.ts';
import { desk, replay, type GateContext } from './gatehouse-reader.ts';
import plate from './crystal.svg?raw';
import './W03.css';
import './W19.css';
import './W22.css';

export const crystalTools = {
  inventory:'The twin cleats hold two braids marked fe80::2. Their exit labels have gone missing.',
  notebook:'Use Osprey’s globe to file O22. Check both exits, meet Mirror, restore the signed backbone and retest the letter from its source.',
  compendium:'Professor Osprey checks the two maps before plotting any new paths. A Hello alone cannot prove the maps agree.',
  party:'Photon offers to carry the spare byte in a little hat. The sender has another plan.',
};
const labels = {mirror:'Osprey’s globe',cleats:'twin cleats',cube:'identity cube',lattice:'path lattice',
  reeds:'RIPng reeds',shard:'IS-IS shard',lens:'MP-BGP lens',prism:'MTU prism'};
type Place = keyof typeof labels;
const guide = {
  mirror:'Use the globe for O22. Test both exits, meet Mirror, mend your backbone and deliver the letter. W20, W21 and W23 are open.',
  cleats:'The right cleat · Practise pairing each link-local next hop with its exit.',
  cube:'Count the crystal switches behind an OSPFv3 router ID.',
  lattice:'Compare shortest paths with feasible successors on separate replicas.',
  reeds:'Read the multicast address and port, then follow the learned route.',
  shard:'Read the IPv6 reachability field. Compare shared and separate topologies.',
  lens:'Watch an IPv6 route arrive and leave. Compare two next-hop lengths.',
  prism:'Inspect the notch. Compare Hop Limit, size, extension headers and source fragmentation.',
};
const talk = {
  mirror:['Professor Osprey smooths a wing. “My letter is stranded. So is my other wing.”',
    '“Tie each braid to its exit. Give my end of the skywalk a name of its own. Wait until we both have the same map.”',
    '“If the parcel is still too big, ask the sender. I refuse to pluck any more feathers.”'],
  cleats:['“Both say fe80::2,” says Photon. “Which one takes me to Ferry?”','“Read the braid all the way back to the port.”'],
  cube:['“An ID shaped like an address?” asks Photon.','Osprey nods. “A name. My packets still leave from my local IPv6 address.”'],
  lattice:['Dijkstra spins a thread. “If a strand breaks, add up the costs on the ones that remain.”',
    '“On my springboard,” calls Eddie, “check what each neighbor reports before you add the jump to reach them.”'],
  reeds:['“This one whistles on the local link,” says Osprey.','“The update tells us about a route. We still add our cost of reaching the singer.”'],
  shard:['The ibis tilts the shard. “One surface for both families.”','“Turn it over. The other carving lets IPv6 keep a separate map.”'],
  lens:['“Focus on the next hop,” says Osprey. “Sometimes the lens shows two addresses.”',
    '“Watch for the withdrawal. Neither address keeps the route alive after that.”'],
  prism:['Echo taps the wedge. “The notch measures the next link.”','“The router can send a warning home. Only the sender can make IPv6 fragments.”'],
};

export function mountCrystal(ctx:GateContext,host:FieldworkHost) {
  const visit = crystalVisit(host);
  if (!visit) { ctx.error(()=>mountCrystal(ctx,host)); return; }
  const {doc} = ctx;
  const scene = doc.createElement('section'), art = doc.createElement('div'), header = doc.createElement('header');
  const title = doc.createElement('h2'), status = doc.createElement('p'), actions = doc.createElement('div');
  scene.className = 'nq-runes nq-crystal';
  scene.setAttribute('aria-label','The Crystal Routing Citadel');
  art.className = 'nq-runes-art';
  art.setAttribute('aria-hidden','true');
  art.innerHTML = plate;
  title.textContent = 'The Great Recalculation';
  header.append(title,status);
  actions.className = 'nq-runes-actions';
  scene.append(header,art,actions);
  ctx.bindHints?.(() => ({ room: 'W22', attempt: visit.state.attempt }));
  const refresh = () => {
    const {phase,attempt,readings} = visit.state;
    const proven = phase==='proven';
    scene.dataset['full'] = String(proven || readings.length>=2);
    scene.dataset['tests'] = String(readings.length);
    scene.dataset['arrived'] = String(proven || phase==='review');
    const instruction = phase==='review'?'File O22':phase==='failed'?'Retry at globe':'Use globe · '+readings.length+'/5';
    status.textContent = !visit.accord?'Unsigned · Sign at W09':visit.accord+' · '+(proven?'O22 verified':'Attempt '+attempt+' · '+instruction);
  };
  const targets = {} as Record<Place,HTMLButtonElement>;
  for (const place of Object.keys(labels) as Place[]) {
    const button = ctx.target(labels[place],(verb,opener)=>{
      if (verb==='walk') {
        text.visit(place,verb);
        scene.dataset['stop'] = place;
        ctx.say('You and Photon cross the pearl steps. '+guide[place]);
      } else if (verb==='talk') {
        ctx.say(talk[place][0]!);
        desk(ctx,opener,labels[place],'Above the shaft',[replay(doc,talk[place],'Read the conversation')]);
      } else if (place==='mirror') openCrystal(ctx,opener,visit,refresh,verb==='look');
      else crystalStation(ctx,opener,place,labels[place],verb==='look');
    });
    button.dataset['place'] = place;
    targets[place] = button;
    actions.append(button);
  }
  ctx.stage.append(scene);
  const text = roomView('W22',art,targets,guide);
  refresh();
  ctx.say(crystalCaption(visit));
  return ()=>{visit.dispose();text.dispose();scene.remove();};
}

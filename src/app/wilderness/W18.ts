// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { roadGate } from '../../state/wilderness/gates.ts';
import { beginX4 } from '../../state/wilderness/tickets/X4.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { desk, replay, type GateContext } from './gatehouse-reader.ts';
import { paragraph } from './hall-reader.ts';
import { expressCaption, openExpress } from './express-reader.ts';
import { station } from './express-stations.ts';
import { expressVisit } from './express-visit.ts';
import { openTenant } from './tenant-reader.ts';
import plate from './express.svg?raw';
import './W03.css';
import './W18.css';

export const expressTools = {
  inventory:'The Enchanted Luggage Label hangs from the lift. Read the service and transport tags separately.',
  notebook:'Two villages share the same address. Check both receipts and the size gauge before filing with Montgomery.',
  compendium:'Montgomery the MPLS platypus conducts the Label Express. His bill can punch a tag clean through.',
  party:'Photon is counting rail ties. Sid offers a separate tour of the segment ladder.',
};
const labels = { montgomery:'Montgomery',signal:'W24 signal',claw:'claw',sid:'Sid',vex:'Vex',evan:'Evan',
  perry:'Perry',bridget:'Bridget',veronica:'Veronica' };
type Place = keyof typeof labels;
const guide = {
  montgomery:'Run both village deliveries, follow the labels and measure VXLAN overhead. File O18 here.',
  signal:'Check which proofs open the roads from W18 and W23 to W24.',
  claw:'Read the four-byte shim. Predict what Ridge sends after the transport label comes off.',
  sid:'Use the receiving label block to trace a segment. Compare LDP and RSVP-TE.',
  vex:'Check the VXLAN header and the last byte that fits.',
  evan:'Compare two EVPN type 2 cards with and without an IP binding.',
  perry:'Trace two Ethernet pseudowires. Compare a bridge with a routed interface.',
  bridget:'Practise bridging and routing at W. This sample uses L3 VNI 50050.',
  veronica:'Optional X4 · Check the tenant with the W15 Ministry or a W18 loan. East uses L3 VNI 50000.',
};
const talk = {
  montgomery:['“Two customers. One address. If you hear a knock from inside a trunk, we’ve delivered the wrong one.”',
    '“The outer tag gets us to the station. The inner one tells the porter which village to serve.”',
    '“Why is my stencil marked 3 out of ink? That’s implicit null. E asks Ridge to pop the tag. We never print 3 on the wire.”'],
  signal:['“Both roads share a lever,” says the signalman. “The Express and the Bridge must both report.”'],
  claw:['“I take the top one off at Ridge. Watch which label comes into view.”'],
  sid:['“Count from the block at the receiving end,” Sid says. “Otherwise I run out of feet.”'],
  vex:['“I put your whole frame in my cradle,” says Vex. “Give it room to travel.”'],
  evan:['“I can announce a MAC without knowing the IP,” Evan trumpets. “Listen for the length.”'],
  perry:['“Short patch lead?” Perry lifts the floor. “There’s an entire core down here.”'],
  bridget:['“Bridging takes you across my platform. For another subnet, look for my routed interface.”'],
  veronica:['“A ping between tunnel endpoints proves that journey alone,” says Veronica. “Bring me the tenant’s reply.”'],
};

export function mountExpress(ctx:GateContext,host:FieldworkHost) {
  const first = expressVisit(host), tenant = beginX4(host);
  if (!first || !tenant) { ctx.error(()=>mountExpress(ctx,host)); return; }
  let visit = first, ticket = tenant, image = host.current();
  const { doc } = ctx;
  const scene = doc.createElement('section'), art = doc.createElement('div'), header = doc.createElement('header');
  const heading = doc.createElement('h2'), status = doc.createElement('p'), actions = doc.createElement('div');
  scene.className = 'nq-express';
  scene.setAttribute('aria-label','The Legendary Label Express');
  art.className = 'nq-express-art';
  art.setAttribute('aria-hidden','true');
  art.innerHTML = plate;
  heading.textContent = 'Push, Swap, Pop';
  header.append(heading,status);
  actions.className = 'nq-express-actions';
  scene.append(header,art,actions);
  const reopen = () => {
    const next = beginX4(host);
    if (!next) return null;
    ticket.dispose();
    return ticket = next;
  };
  ctx.bindHints?.(() => ({ room: 'W18', attempt: visit.state.attempt }));
  const refresh = () => {
    // Each desk binds its readings to its own starting image. The player
    // gets a warning before either filing retires an unfinished test.
    if (image !== host.current()) {
      image = host.current();
      if (ticket.state.phase!=='proven' && !reopen()) { ctx.error(()=>mountExpress(ctx,host)); return; }
      if (visit.state.phase!=='proven') {
        const next = expressVisit(host);
        if (!next) { ctx.error(()=>mountExpress(ctx,host)); return; }
        visit.dispose();
        visit = next;
      }
    }
    const { phase,attempt,events } = visit.state;
    scene.dataset['arrived'] = String(events.some(e=>e.type==='village.reached') || phase==='proven');
    // The display at Ridge follows the first dispatched trunk. A retained
    // report preserves the arrival order without replaying a new delivery.
    const arrivals = visit.state.fields?.['arrivals'];
    const first = events.find(e => e.type === 'village.reached')?.vrf
      ?? (Array.isArray(arrivals) ? arrivals[0] : undefined);
    scene.dataset['first'] = first === 'RED' || first === 'BLUE' ? first : '';
    // The two deliveries, O18, X4 and the shared road are separate observations.
    const run = image?.episodes.spec007.activeRun;
    scene.dataset['road'] = String(!!run && roadGate(run,'spec007:W24').open);
    scene.dataset['refused'] = String(events.some(e => e.type === 'proposal.refused'));
    scene.dataset['ticket'] = String(!!ticket.state.proof);
    scene.dataset['filed'] = String(phase === 'proven');
    scene.dataset['phase'] = phase;
    status.textContent = (phase==='proven'?'O18 verified':'Attempt '+attempt+' · '+{
      ready:'Use Montgomery',failed:'Retry with Montgomery',compare:'File with Montgomery',
    }[phase])+(ticket.state.proof?' · X4 verified':'');
  };
  const targets = {} as Record<Place,HTMLButtonElement>;
  for (const place of Object.keys(labels) as Place[]) {
    const button = ctx.target(labels[place],(verb,opener)=>{
      if (verb==='walk') {
        text.visit(place,verb);
        scene.dataset['stop'] = place;
        ctx.say('You and Photon cross the platform. '+guide[place]);
      } else if (verb==='talk') {
        ctx.say(talk[place][0]!);
        desk(ctx,opener,labels[place],'On the platform',[replay(doc,talk[place],'Read the conversation')]);
      } else if (place==='signal') {
        const run = image?.episodes.spec007.activeRun;
        if (!run) return;
        const directions = roadGate(run,'spec007:W24').message;
        ctx.say('W24 · '+directions);
        desk(ctx,opener,'W24 signal','Two roads to the Edge of the World',[paragraph(doc,directions)]);
      } else if (place==='montgomery') {
        openExpress(ctx,opener,visit,refresh,verb==='look',!!ticket.state.station && !ticket.state.proof);
      } else if (place==='veronica') {
        if (verb==='look') ctx.say(guide.veronica);
        else openTenant(ctx,opener,ticket,refresh,reopen,!!visit.state.action && !visit.state.fields);
      } else station(ctx,opener,place,verb==='look');
    });
    button.dataset['place'] = place;
    if (place === 'montgomery') button.dataset['next'] = 'true';
    targets[place] = button;
    actions.append(button);
  }
  ctx.stage.append(scene);
  const text = roomView('W18',art,targets,guide);
  refresh();
  ctx.say(expressCaption(visit.state));
  return () => { visit.dispose(); ticket.dispose(); text.dispose(); scene.remove(); };
}

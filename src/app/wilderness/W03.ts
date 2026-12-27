// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { beginX3, type IslandVisit } from '../../state/wilderness/tickets/X3.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { desk, gateCaption, openGate, replay, type GateContext } from './gatehouse-reader.ts';
import { guides, labels, station, type Place } from './gatehouse-stations.ts';
import { gatehouseVisit } from './gatehouse-visit.ts';
import { openIsland } from './island-reader.ts';
import plate from './gatehouse.svg?raw';
import './W03.css';

const dialogue: Record<Place, string[]> = {
  cart: ['“Welcome to the Brass loan cart,” says the Seal. “You needn’t visit the city to borrow its switch.”',
    '“Brass writes a port beside a MAC. I write a MAC beside an IP. Read both books.”'],
  harriet: ['“Henry promised to say hello every three seconds. Now all I hear is snoring.”',
    '“My water clock counts ten seconds from the last hello I heard. That gives him time for a very short nap.”'],
  henry: ['“Being king means getting the best bed,” Henry yawns. “Waking up is a separate matter.”',
    '“I outrank Harriet. To reclaim an occupied gate, I also need preemption.”'],
  seal: ['“A crown is a dreadful thing to balance on your nose. I much prefer the matching address.”',
    '“When I send a frame to the gateway, I use its local MAC. The faraway host can keep its own.”'],
  victor: ['Victor hooks a claw over the arch. “Different birds, different markings.”',
    '“Look for the IPv4 VRRP prefix and the group byte. My timer has its own rules.”'],
  llamas: ['“One wicket,” says A. “Two forwarders,” says B. They both stamp the ticket.',
    '“Watch which llama answers each request, then which llama carries the frame.”'],
  vector: ['Sir Vector brushes moss from the parapet. “One logical interface serves a whole VLAN.”',
    '“With autostate here, check whether at least one member is forwarding.”'],
  dot: ['Dot balances on one leg. “One link to the router. Many tagged arrivals.”',
    '“Read the configured 802.1Q tag. I chose matching subinterface numbers to keep my feathers straight.”'],
  rudy: ['“No switchport!” Rudy bellows. “My horn is a point of considerable pride.”',
    '“Read the connected network on my physical port. You won’t find a switched access VLAN there.”'],
};
const exhibits: Record<Place, string> = {
  cart: 'The Brass switch ledger and two host caches lie open on the cart.',
  harriet: 'Harriet guards p2. Her address is 10.30.0.3 and her HSRPv1 priority is 100.',
  henry: 'The preemption pennon flies over p1. Henry uses 10.30.0.2 with priority 110. Group 30 is 1e in hex.',
  seal: 'The host book has two leaves, one for the Seal and one for Lantern. Both use the gateway 10.30.0.1.',
  victor: 'Victor’s claw traces the IPv4 VRRP prefix 00 00 5e 00 01. The last byte holds group 30.',
  llamas: 'Group 1 · The gateway wicket bears 10.21.8.10. Forwarder 1 wears 0007.b400.0101, forwarder 2 wears 0007.b400.0102.',
  vector: 'On Sir Vector’s switch, interface Vlan30 has autostate enabled. The VLAN exists and the SVI is enabled.',
  dot: 'Dot’s router · g0/0.10 carries tag 10. The other subinterface g0/0.30 carries tag 30.',
  rudy: 'Rudy’s shield reads Te1/0/1 · no switchport · 192.0.2.1/30.',
};

/** Mount only after an admitted W03 arrival. The frame owns the roads, scene
 * menu and focus. Keep the G1 diagnostic notebook out of campaign fieldwork. */
export function mountGatehouse(ctx: GateContext, host: FieldworkHost) {
  const initial = gatehouseVisit(host);
  if (!initial) { ctx.error(() => mountGatehouse(ctx, host)); return; }
  let visit = initial, island = beginX3(host), image = host.current();
  let retired: IslandVisit['state'] | undefined;
  const { doc, stage } = ctx;
  const scene = doc.createElement('section'), art = doc.createElement('div'), header = doc.createElement('header');
  const heading = doc.createElement('h2'), task = doc.createElement('p');
  scene.className = 'nq-gatehouse';
  scene.setAttribute('aria-label', 'The Three-Headed Gatehouse');
  art.className = 'nq-gate-art';
  art.setAttribute('aria-hidden', 'true');
  art.innerHTML = plate;
  header.append(heading, task);
  scene.append(art, header);
  ctx.bindHints?.(() => ({ room: 'W03', attempt: visit.state.attempt }));
  const refresh = () => {
    // Both stations bind their readings to an exact campaign image. A
    // successful filing starts a fresh issue at the other unfinished desk.
    if (host.current() !== image) {
      image = host.current();
      if (island?.state.phase !== 'proven') {
        if (island?.state.station || island?.state.stale.length) retired = island.state;
        island?.dispose();
        island = beginX3(host);
      }
      if (visit.state.phase !== 'proven') {
        visit.dispose();
        const next = gatehouseVisit(host);
        if (!next) { ctx.error(() => mountGatehouse(ctx, host)); return; }
        visit = next;
      }
    }
    const { phase, attempt, events } = visit.state;
    heading.textContent = 'The King Is Sleeping · Attempt ' + attempt;
    task.textContent = phase === 'proven' ? 'O03 and X2 verified' : phase === 'failed'
      ? 'Review the X2 loan cart and retry' : phase === 'inspect-before' ? 'Use the X2 loan cart' : 'Continue at the X2 loan cart';
    if (island) task.textContent += island.state.phase === 'proven' ? ' · X3 verified' : ' · Optional X3 at ARP Seal';
    const ms = events.at(-1)?.atMs ?? 0;
    scene.dataset['active'] = ms >= 10000 && ms < 13000 ? 'Harriet' : 'Henry';
    scene.dataset['hellos'] = String(events.filter(e => e.type === 'hello.sent' || e.type === 'hello.received').length);
    scene.dataset['moves'] = String(events.filter(e => e.type === 'move-source').length);
    scene.dataset['x2'] = String(phase === 'proven');
  };
  let text: ReturnType<typeof roomView<Place>>;
  const targets = {} as Record<Place, HTMLButtonElement>;
  const actions = doc.createElement('div');
  actions.className = 'nq-gate-actions';
  for (const place of Object.keys(guides) as Place[]) {
    const button = ctx.target(labels[place], (verb, opener) => {
      if (verb === 'walk') {
        text.visit(place, verb);
        scene.dataset['at'] = place;
        ctx.say('You and Photon follow the stone road to ' + labels[place] + '. ' + guides[place]);
      } else if (verb === 'talk') {
        ctx.say(dialogue[place][0]!);
        desk(ctx, opener, labels[place], 'At the royal arch', [replay(doc, dialogue[place], 'Read the conversation')]);
      } else if (place === 'cart') {
        openGate(ctx, opener, visit, refresh, verb === 'look', !!island?.state.station && !island.state.proof);
      } else if (verb === 'look') ctx.say(exhibits[place] + ' ' + guides[place]);
      else {
        const ticket = island;
        station(ctx, opener, place, ticket ? () => openIsland(ctx, opener, ticket, refresh,
          visit.state.phase !== 'inspect-before' && visit.state.phase !== 'proven', retired) : undefined,
        place === 'victor' ? confirmed => { scene.dataset['roost'] = String(confirmed); } : undefined);
      }
    });
    button.dataset['place'] = place;
    actions.append(button);
    targets[place] = button;
  }
  scene.append(actions);
  stage.append(scene);
  text = roomView('W03', art, targets, guides);
  refresh();
  ctx.say(visit.state.phase === 'proven' ? gateCaption(visit.state)
    : 'Harriet catches a falling crown. “Who keeps the gate when Henry sleeps?” Use the X2 loan cart.');
  return () => { visit.dispose(); island?.dispose(); text.dispose(); scene.remove(); };
}

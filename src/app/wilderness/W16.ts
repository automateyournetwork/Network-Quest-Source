// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { concertCaption, openConcert, openTicket } from './concert-reader.ts';
import { station } from './concert-stations.ts';
import { concertVisit } from './concert-visit.ts';
import { desk, replay, type GateContext } from './gatehouse-reader.ts';
import plate from './concert.svg?raw';
import './W03.css';
import './W16.css';

export const concertTools = {
  inventory:'Pimothy lends a forked baton to point back toward each root.',
  notebook:'Use Pimothy for the score. Reopen the X5 harmonium to read the listener and switch observations separately.',
  compendium:'Rupert the RP red panda hosts the rendezvous point on the shared tree.',
  party:'Photon follows each copy as far as the switch. The listener has a separate account.',
};
const labels = { pimothy:'Pimothy', harmonium:'X5 harmonium', rupert:'Rupert', organ:'alias organ', baton:'backward baton', shells:'duet shells' };
type Place = keyof typeof labels;
const guide = {
  pimothy:'Seat the listeners, conduct two trees and check which copies reach the grove.',
  harmonium:'Optional X5 · Compare expired membership and flooding. Take a loan or visit the Brass Address Exchange if available.',
  rupert:'Read Lyre’s shared tree. Compare a source announcement between rendezvous points with a separate dense-mode flood.',
  organ:'Press the bottom pedal to find different IPv4 groups that share an Ethernet destination.',
  baton:'Practise pointing back toward each tree root. Check both incoming interfaces.',
  shells:'Listen to one or two sources for one group. Check what passes the IPv4 filter.',
};
const dialogue = {
  pimothy:['“My contract specifies one encore,” says Pimothy the PIM penguin. “Lately we’ve been doing four.”',
    '“The flutes are in one group. The tubas are in another. Their envelopes look identical.”',
    '“When Lyre switches from Rupert to the soloist, change the way you check the incoming music.”'],
  harmonium:['“I heard every note until the switch forgot my seat,” sighs a snail. “I haven’t moved since May.”',
    '“Who asks if I’m still listening? Give me a chance to send a fresh report.”'],
  rupert:['Rupert uncoils his enormous ringed tail. “If you’re looking for the meeting point, you’re standing on it.”',
    '“Take the shared tree back to me. On the source tree you can go straight toward the soloist.”'],
  organ:['“Please wipe your feet on the lower 23 bits,” reads a brass plate.', 'Five tiny stops rattle free of the pedal. Each can be up or down.'],
  baton:['Pimothy flicks a forked reed. “Imagine sending a letter back to the root.”','“Which way would it leave Lyre?”'],
  shells:['“Two voices, one song,” hum the shells. “You may choose just one singer.”','“Check both the group and the source.”'],
};

export function mountConcert(ctx:GateContext, host:FieldworkHost) {
  const visit = concertVisit(host);
  if (!visit) { ctx.error(() => mountConcert(ctx,host)); return; }
  const { doc } = ctx;
  const scene = doc.createElement('section'), art = doc.createElement('div'), sign = doc.createElement('header');
  const title = doc.createElement('h2'), status = doc.createElement('p'), actions = doc.createElement('div');
  scene.className = 'nq-concert';
  scene.setAttribute('aria-label','The Forest of a Thousand Echoes');
  art.className = 'nq-concert-art';
  art.setAttribute('aria-hidden','true');
  art.innerHTML = plate;
  title.textContent = 'The Concert Nobody Asked For';
  sign.append(title,status);
  actions.className = 'nq-concert-actions';
  scene.append(sign,art,actions);
  ctx.bindHints?.(() => ({ room: 'W16', attempt: visit.state.attempt }));
  function refresh() {
    const { phase,events,attempt,fields } = visit!.state, { ticket } = visit!;
    const selected = events.filter(e => e.type === 'tree.selected').at(-1);
    const solo = !!fields || selected?.['sptBit'] === true;
    const track = solo ? 'Source tree' : selected ? 'Shared tree' : 'Use Pimothy';
    scene.dataset['tree'] = solo ? 'solo' : selected ? 'shared' : 'ready';
    scene.dataset['reported'] = String(solo || !!selected);
    scene.dataset['filed'] = String(phase === 'proven');
    scene.dataset['ticket'] = String(ticket.phase === 'proven');
    scene.dataset['report'] = String(ticket.events.some(e => e.type === 'report.seen'));
    scene.dataset['receipt'] = String(!!ticket.station && ticket.events.at(-1)?.type === 'stream.received');
    status.textContent = (phase === 'proven' ? 'O16 verified' : 'Attempt ' + attempt) + ' · ' + track
      + (ticket.phase === 'proven' ? ' · X5 verified' : '');
  }
  const targets = {} as Record<Place,HTMLButtonElement>;
  for (const place of Object.keys(labels) as Place[]) {
    const button = ctx.target(labels[place],(verb,opener) => {
      if (verb === 'walk') {
        text.visit(place,verb);
        scene.dataset['stop'] = place;
        ctx.say('Photon lights a path to ' + labels[place] + '. ' + guide[place]);
      } else if (verb === 'talk') {
        ctx.say(dialogue[place][0]!);
        desk(ctx,opener,labels[place],'Between acts',[replay(doc,dialogue[place],'Read the conversation')]);
      } else if (place === 'pimothy') openConcert(ctx,opener,visit,refresh,verb === 'look');
      else if (place === 'harmonium') openTicket(ctx,opener,visit,refresh,verb === 'look');
      else if (verb === 'look') ctx.say(guide[place]);
      else station(ctx,opener,place);
    });
    button.dataset['place'] = place;
    if (place === 'pimothy') button.dataset['next'] = 'true';
    targets[place] = button;
    actions.append(button);
  }
  ctx.stage.append(scene);
  const text = roomView('W16',art,targets,guide);
  refresh();
  ctx.say(concertCaption(visit.state));
  return () => { visit.dispose(); text.dispose(); scene.remove(); };
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { createQuestJournal } from '../../state/wilderness/quest-journal.ts';
import { beginX8, type WanVisit } from '../../state/wilderness/tickets/X8.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { desk, replay, type GateContext } from './gatehouse-reader.ts';
import { questButton } from './quest.ts';
import { heartbeat } from './road-quest.ts';
import { openRoad, roadCaption } from './road-reader.ts';
import { practice } from './road-stations.ts';
import { roadVisit, type RoadVisit } from './road-visit.ts';
import { openWan } from './wan-reader.ts';
import plate from './road.svg?raw';
import './W03.css';
import './W06.css';

const labels = { bridge: 'drawbridge', knight: 'Sir Static', biff: 'Biff', hole: 'Black Hole', wheel: 'X8 loan wheel' };
type Place = keyof typeof labels;
const guide = {
  bridge: 'Test the harbor road, break the far span and check what brings the sign back.',
  knight: 'Try three distances for the floating road. Watch which paths carry traffic.',
  biff: 'Talk to Biff for his Heartbeat quest. Use his clock to compare a silent neighbour with a failure farther away.',
  hole: 'Try two addresses under one summary. Follow the longer match.',
  wheel: 'Optional X8 · Test copper and PPP at W06 or visit the Copper Warrens. Compare PPPoE sizes.',
};
const talk = {
  bridge: ['A flag snaps in the wind. “Weather report,” chirps Photon. “The fog has eaten the name of the village.”',
    '“Send a test packet,” you suggest. “If the village answers, we can put it back on the map.”'],
  knight: ['“I carved that sign to last a thousand years,” Sir Static says. “No one mentioned the bridge might go first.”',
    '“My first stone points to the next hop. The spare waits its turn. Unless, of course, I give them the same rank.”'],
  biff: ['“One hop there, one hop back. I only listen to the peer beside me,” says Biff.',
    'You ask about the slow hand behind the clock. “Each end calculates its detection time independently. One can call the session down before the other.”'],
  hole: ['“I’ve been accused of swallowing the whole kingdom,” murmurs the Black Hole. “Have you seen the size of my feet?”',
    '“Try a parcel for Grove and one for the gap next door. See which one lands in my bowl.”'],
  wheel: ['“Spin once for the link,” says the wheel. “Then we can talk about an address.”',
    '“I take eight bytes for the crossing. I accept exact change.”'],
};

/** Independent X8 and O06 trials share the admitted in-memory image. */
export function mountRoad(ctx: GateContext, host: FieldworkHost) {
  const quests = createQuestJournal(host, 'spec007:W06');
  const { field } = quests;
  const initial = roadVisit(field, host);
  if (!initial) { ctx.error(() => mountRoad(ctx, host)); return; }
  let visit = initial, wan = beginX8(field), image = field.current();
  let oldRoad: RoadVisit['state'] | undefined, oldWan: WanVisit['state'] | undefined;
  const { doc } = ctx;
  const scene = doc.createElement('section'), art = doc.createElement('div'), actions = doc.createElement('div');
  const sign = doc.createElement('header'), title = doc.createElement('h2'), status = doc.createElement('p');
  scene.className = 'nq-road';
  scene.setAttribute('aria-label', 'The Stone Road of Sir Static');
  art.className = 'nq-road-art';
  art.setAttribute('aria-hidden', 'true');
  art.innerHTML = plate;
  title.textContent = 'The Road That Never Changes';
  sign.append(title, status);
  actions.className = 'nq-road-actions';
  scene.append(art, sign, actions);
  ctx.bindHints?.(() => ({ room: 'W06', attempt: visit.state.attempt }));
  const refresh = () => {
    // A commit replaces the exact campaign image to which both trials
    // were issued. Keep unfinished observations for inspection only.
    // Side quests keep this view alive for both the road and the X8 ticket.
    if (field.current() !== image) {
      image = field.current();
      if (wan?.state.phase !== 'proven') {
        if (wan?.state.station || wan?.state.stale.length) oldWan = wan.state;
        wan?.dispose();
        wan = beginX8(field);
      }
      if (visit.state.phase !== 'proven') {
        if (visit.state.events.length || visit.state.stale.length) oldRoad = visit.state;
        visit.dispose();
        const next = roadVisit(field, host);
        if (!next) { ctx.error(() => mountRoad(ctx, host)); return; }
        visit = next;
      }
    }
    const { phase, events, attempt } = visit.state;
    const cut = events.some(e => e.type === 'bridge.cut') && !events.some(e => e.type === 'bridge.repaired');
    scene.dataset['cut'] = String(cut);
    // Replacing the planks precedes the probe. A reply over Spare alone
    // must never raise the far signal.
    const repair = events.findIndex(e => e.type === 'bridge.repaired');
    scene.dataset['recovered'] = String(phase === 'proven' || (repair >= 0 &&
      events.slice(repair + 1).some(e => e.type === 'install' && e['row'] === 'T')));
    scene.dataset['phase'] = phase;
    scene.dataset['heartbeat'] = String(quests.completed('spec007:SQ07'));
    targets.bridge.dataset['next'] = String(phase !== 'proven');
    status.textContent = phase === 'proven' ? 'O06 verified · Keeper of the Gaps'
      : 'Attempt ' + attempt + ' · ' + (phase === 'failed' ? 'Use drawbridge to retry'
        : cut ? 'Far span down · Use drawbridge' : phase === 'restore' ? 'Null0 lifted · Use drawbridge' : 'Use drawbridge');
    if (wan?.state.proof) status.textContent += ' · X8 verified';
  };
  const targets = {} as Record<Place, HTMLButtonElement>;
  for (const place of Object.keys(labels) as Place[]) {
    const button = ctx.target(labels[place], (verb, opener) => {
      if (verb === 'walk') {
        text.visit(place, verb);
        ctx.say('You and Photon follow the river path to ' + labels[place] + '. ' + guide[place]);
      } else if (verb === 'talk') {
        const conversation = visit.state.phase === 'proven' && place === 'hole'
          ? ['“Keeper of the Gaps,” he repeats, glowing. “Will it fit on a badge?”', 'Sir Static has already started carving.']
          : talk[place];
        ctx.say(conversation[0]!);
        const readings: HTMLElement[] = [replay(doc, conversation, 'Read the conversation')];
        if (place === 'biff') readings.push(questButton(ctx, opener, { ...quests, complete: id => {
          const kept = quests.complete(id);
          refresh();
          return kept;
        } }, 'SQ07', heartbeat));
        desk(ctx, opener, labels[place], 'On the Stone Road', readings);
      } else if (place === 'bridge') openRoad(ctx, opener, visit, refresh, verb === 'look',
        !!wan?.state.station && !wan.state.proof, oldRoad);
      else if (verb === 'look') ctx.say(guide[place]);
      else {
        const ticket = wan;
        practice(ctx, opener, place, place === 'wheel' && ticket ? () => openWan(ctx, opener, ticket, refresh,
          visit.state.phase !== 'proven' && visit.state.events.length > 0, oldWan) : undefined);
      }
    });
    button.dataset['place'] = place;
    targets[place] = button;
    actions.append(button);
  }
  ctx.stage.append(scene);
  const text = roomView('W06', art, targets, guide);
  refresh();
  ctx.say(visit.state.phase === 'proven' ? roadCaption(visit.state) : visit.spareRoad
    ? 'The Root Bailiff sends a map. “Our spare span held. Will theirs?” Use the drawbridge.'
    : 'Sir Static points to the river. “Someone ate my road!” Use the drawbridge to investigate.');
  return () => { visit.dispose(); wan?.dispose(); quests.dispose(); text.dispose(); scene.remove(); };
}

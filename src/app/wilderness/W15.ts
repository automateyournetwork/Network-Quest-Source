// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { createQuestJournal } from '../../state/wilderness/quest-journal.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { desk, replay, type GateContext } from './gatehouse-reader.ts';
import { pulley } from './ministry-quest.ts';
import { caption, openMinistry, title } from './ministry-reader.ts';
import { returned } from './ministry-records.ts';
import { station } from './ministry-stations.ts';
import { ministryVisit } from './ministry-visit.ts';
import { questButton } from './quest.ts';
import plate from './ministry.svg?raw';
import './W03.css';
import './W15.css';

export const ministryTools = {
  inventory:'A library passport with two identical house numbers. Natalie clips a different return slip to each request.',
  notebook:'At the library, trace both requests and replies. Then check each source and stop the route from coming back.',
  compendium:'A virtual routing and forwarding table (VRF) can keep a separate set of routes for each village.',
  party:'Photon hovers over the sorted books. Veronica minds the tables and Natalie the Newt keeps the translation rows.',
};
const labels = {library:'library',villages:'villages',passport:'passport office',quill:'Quill',polly:'Polly',rita:'Rita'};
type Place = keyof typeof labels;
const guide = {
  library:'Help Veronica return both library books. Predict the repairs and verify the replies.',
  villages:'Look in RED and BLUE. Both drawers start with 10.1.1.0/24. Check them again after sending.',
  passport:'Practise first match. Move a permit, trace both replies and compare the filters.',
  quill:'Check the way back to a source. Try strict and loose modes on four tables.',
  polly:'Try policy-based routing on two sources. Only one gets the alternate next hop.',
  rita:'Talk to Rita for the Feedback Loop. Turn the pulley with and without a matching filter.',
};
const lines = {
  library:['“Two orders for The Joy of Numbering,” says Veronica. “Chapter one has been requested twice.”',
    '“I keep RED on Rose and BLUE on Bell. Each needs a route to the window.”',
    '“The library can tell my borrowers apart by the addresses on Natalie’s slips,” says Veronica.'],
  villages:['“Same number, same street, different village,” says Natalie the Newt. “My basin has two sides for a reason.”',
    '“The library sees my outside-facing address and port. When it replies, I can find the row with the right village.”'],
  passport:['“My stamps are in strict order,” announces the mill. “When the first rule matches, I take the rest of the day off.”',
    '“A narrow permit after a broad deny? That permit could take the year off.”'],
  quill:['“If you came in by River, how would I get back to you?” asks the quill. “Sometimes my best route goes over Hill.”',
    '“Strict checking can drop a genuine visitor on an asymmetric road.”'],
  polly:['“Everyone gets the Canal route,” sings Polly. “Except my favourite, who gets a personal escort.”',
    '“I pinned a map to her incoming lane,” says Maple the marten. “The same map in a drawer would do nothing.”'],
  rita:['“A beautiful route!” Rita croaks. “I sent it west to east, and now somebody’s trying to sell it back to me.”',
    '“Polly’s map steers packets,” says Maple. “This one filters routes. Match the mark as the route tries to return.”'],
};

export function mountMinistry(ctx: GateContext,host:FieldworkHost) {
  const quests = createQuestJournal(host, 'spec007:W15');
  const visit = ministryVisit(quests.field);
  if (!visit) { quests.dispose(); ctx.error(()=>mountMinistry(ctx,host)); return; }
  const { doc } = ctx;
  const scene = doc.createElement('section'), art = doc.createElement('div'), sign = doc.createElement('header');
  const name = doc.createElement('h2'), status = doc.createElement('p'), actions = doc.createElement('div');
  scene.className = 'nq-ministry';
  scene.setAttribute('aria-label','The Ministry of Magical Transportation');
  art.className = 'nq-ministry-art';
  art.setAttribute('aria-hidden','true');
  art.innerHTML = plate;
  name.textContent = title;
  sign.append(name,status);
  actions.className = 'nq-ministry-actions';
  scene.append(sign,art,actions);
  ctx.bindHints?.(() => ({ room: 'W15', attempt: visit.state.attempt }));
  const refresh = () => {
    const {phase,attempt,reading,fields} = visit.state;
    const replies = returned(reading).map(r=>r.vrf);
    scene.dataset['settled'] = String(!!fields);
    scene.dataset['phase'] = phase;
    scene.dataset['tables'] = String(!!reading?.events.some(e => e.type === 'vrf.selected'));
    scene.dataset['bound'] = String(!!reading?.events.some(e => e['command'] === 'show ip nat translations'));
    scene.dataset['books'] = String(replies.length === 2);
    for (const village of ['RED','BLUE'] as const) {
      scene.dataset[village.toLowerCase()] = String(!!fields || replies.includes(village));
    }
    status.textContent = (visit.accord ?? 'Unsigned') + ' · ' + (fields ? 'O15 verified' :
      phase==='unsigned' ? 'Practise at the passport office' : 'Attempt '+attempt+' · '+
      (reading ? replies.length+(replies.length===1?' reply':' replies')+' · ' : '')+
      (phase==='failed' ? 'Retry at library' : 'Use library'));
  };
  const targets = {} as Record<Place,HTMLButtonElement>;
  for (const place of Object.keys(labels) as Place[]) {
    const button = ctx.target(labels[place],(verb,opener)=>{
      if (verb==='walk') {
        text.visit(place,verb);
        scene.dataset['stop'] = place;
        ctx.say('Photon follows the brass inlay. '+guide[place]);
      } else if (verb==='talk') {
        ctx.say(lines[place][0]!);
        const readings: HTMLElement[] = [replay(doc,lines[place],'Read the conversation')];
        if (place === 'rita') readings.push(questButton(ctx, opener, quests, 'SQ15', () => pulley(visit.accord)));
        desk(ctx,opener,labels[place],guide[place],readings);
      } else if (place==='library') openMinistry(ctx,opener,visit,refresh,verb==='look');
      else if (verb==='look') ctx.say(guide[place]);
      else station(ctx,opener,visit,place);
    });
    button.dataset['place'] = place;
    if (place === 'library') button.dataset['next'] = 'true';
    actions.append(button);
    targets[place] = button;
  }
  ctx.stage.append(scene);
  const text = roomView('W15',art,targets,guide);
  refresh();
  ctx.say(caption(visit));
  return ()=>{ visit.dispose(); quests.dispose(); text.dispose(); scene.remove(); };
}

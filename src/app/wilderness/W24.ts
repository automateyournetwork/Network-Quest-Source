// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { AccordAccount } from '../../state/wilderness/binding.ts';
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { wildernessFollowUp } from '../../state/wilderness/follow-up.ts';
import { beginX7, type ServiceVisit } from '../../state/wilderness/tickets/X7.ts';
import { createVerdict, verdictTitles } from '../../state/wilderness/verdict.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { addressPracticeButton } from './address-practice.ts';
import { expandAddresses } from './crystal-prompt.ts';
import { dispatchPanel } from './dispatch.ts';
import { letterLog, transportQuestions } from './follow-up-reader.ts';
import { replay, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph } from './hall-reader.ts';
import { harborHearing } from './harbor-hearing.ts';
import { oneMissingSound } from './harbor-practice.ts';
import { boundary, charter, dispatch, headers, incident, instructions, neighbors, traceroutes } from './harbor-readings.ts';
import { createEndings } from '../../presentation/wilderness/endings.ts';
import { harborStation } from './harbor-station.ts';
import plate from './harbor.svg?raw';
import './W03.css';
import './W19.css';
import './W24.css';

export const harborTools={
  inventory:'The NQ letter fits under one feather. After any O24 signature you keep the Quartermaster’s Invitation. The ship marks a future boundary.',
  notebook:'Inspect the Hearing docket for missing fieldwork. Use Last Router to try a remedy or document a risk. The Quartermaster keeps the Postern follow-up, the optional X7 loan and transport questions. Return by W18 or W23.',
  compendium:'The Quartermaster is a salt-grey albatross. He keeps a log of arrivals and a much thinner book of promises.',
  party:'Photon guards the reply light. “Even if I took a shortcut, I’d tell you which way I came back.”',
};
const labels={router:'Last Router',docket:'Hearing docket',count:'Count Downula',pair:'Seal and Nadia',
  quarter:'Quartermaster',ship:'Ship · Future boundary'};
type Place=keyof typeof labels;
const endings={'spec007:EW-E1':'road','spec007:EW-E2':'living','spec007:EW-E3':'worlds','spec007:EW-E4':'closure'} as const;
const guide={
  router:'Use the Last Router to test NQ, follow the reply or prepare a report. Review before signing.',
  docket:'Read the fieldwork list and routes back by W18 or W23. Walking away keeps the hearing open until you sign.',
  count:'Read Echo or UDP traceroute replies. Compare a silent hop with a recorded denial.',
  pair:'Compare the Seal’s IPv4 frame beside Nadia’s IPv6 frame at the final hop.',
  quarter:'Read the handoff fields or investigate the silent kingdom on X7. After signing, collect the dispatch.',
  ship:boundary,
};
const signedGuide={
  router:'Use Last Router to reread your signed verdict. The hearing is closed.',
  docket:'The Hearing docket records your verdict and all 23 field proofs.',
  count:'Use Count Downula to practise reading a silent hop.',
  pair:'Look at the Seal and Nadia for a reminder about the final hop.',
  quarter:'Use Quartermaster to read your dispatch or try the optional X7 investigation.',
  ship:boundary,
};
const talk={
  router:['Gary the Gateway pokes his head through a chart. “I have two roads marked Harbor.”',
    '“One is more specific. The other one actually goes there. Be a dear and check the signposts.”'],
  docket:['Atlas tips his antlers over the evidence hooks. “One hook for every page.”',
    '“Take either road. The ink will keep. And if you can’t promise delivery, tell me precisely why.”'],
  count:['Count Downula hangs from a wick. “Snuff! One candle fewer, one road further.”',
    'Echo flutters up. “I can ask if they’re there. A ping won’t tell us if anyone’s tending the hatch.”',
    'The vegetarian bat unwraps a beet. “A quiet hop? Leave it a star. We don’t know what happened there.”'],
  pair:['The ARP Seal unfolds her beach chair. “Retired from IPv6. Very much on duty for IPv4.”',
    'Nadia balances two envelopes on her tusk. “At Gary’s gate we needed a nearby router. Here at L, H itself is on our link.”'],
  quarter:['The Quartermaster lowers his spyglass. “I see the buoy. Who saw the reply light?”',
    '“A watchman at each bend, please. If the fog holds, I’ll accept your report with just as much ceremony.”'],
  ship:['“No sailing orders yet,” calls the Quartermaster.','“The Great Crossing belongs to another voyage. Your work here can be complete today.”'],
};

/** The connected host supplies a backed session when available. Neither
 * an arrival nor looking at any station can commit the apprentice's answer. */
export function mountHarbor(ctx:GateContext,host:FieldworkHost,account?:AccordAccount) {
  const {doc}=ctx;
  const scene=doc.createElement('section'),art=doc.createElement('div'),actions=doc.createElement('div');
  const header=doc.createElement('header'),title=doc.createElement('h2'),status=doc.createElement('p');
  const p=(words:string)=>paragraph(doc,words);
  let hearing:ReturnType<typeof harborHearing>|undefined;
  let station:ServiceVisit|undefined;
  const offer=():boolean=>scene.isConnected && (!!hearing?.current() || desk.status==='sending');
  let desk=createVerdict(host,offer,account);
  const staged=createEndings(doc);
  scene.className='nq-runes nq-harbor';
  scene.setAttribute('aria-label','The Last Router and the Great Crossing');
  title.textContent='The Letter That Finally Arrived';
  art.className='nq-runes-art';
  art.setAttribute('aria-hidden','true');
  art.innerHTML=plate;
  actions.className='nq-runes-actions';
  header.append(title,status);
  scene.append(header,art,actions);
  // No playable visit means no trial or evidence. The original three-stop
  // guest error page has no W24 entry. Keep a read-only view and local retry.
  if(!desk.docket()) {
    desk.dispose();
    status.textContent='Scenic view · Hearing unavailable';
    let replacement:(()=>void)|undefined;
    const retry=hallButton(doc,'Check the visit again',()=>{
      if(!scene.isConnected) return;
      scene.remove();
      replacement=mountHarbor(ctx,host,account);
      ctx.stage.querySelector<HTMLButtonElement>('button')?.focus();
    });
    header.append(retry);
    ctx.stage.append(scene);
    ctx.say('The harbor needs an active W24 visit for fieldwork. The ship marks a future boundary.');
    return ()=>{replacement?.(); scene.remove();};
  }

  ctx.bindHints?.(() => ({ room: 'W24', attempt: desk.hintAttempt, revision: desk.revision }));
  function refresh() {
    const docket=desk.docket();
    if(!docket) return;
    const {verdict,missing}=docket, trial=desk.trial;
    const observed=trial?.ipv4.outcome==='observed' && trial.ipv4.observations;
    const filed=verdict==='spec007:EW-E4', delivered=!!verdict && !filed;
    scene.dataset['out']=String(delivered || !!observed && observed.forward);
    scene.dataset['reply']=String(delivered || !!observed && observed.replyAtSource);
    scene.dataset['filed']=String(filed);
    scene.dataset['globe']=String(verdict==='spec007:EW-E3');
    // Scene cues repeat this docket. They never decide a hearing.
    scene.dataset['signed']=String(!!verdict);
    scene.dataset['verdict']=verdict?endings[verdict]:'';
    scene.dataset['accord']=String(!!docket.accord);
    scene.dataset['ready']=String(!missing.length);
    for(let i=1;i<=23;i++) {
      const proof='O'+String(i).padStart(2,'0');
      scene.dataset[proof.toLowerCase()]=String(!missing.some(row=>row.objectiveId==='spec007:'+proof));
    }
    status.textContent=verdict?'O24 · '+verdictTitles[verdict]+(filed?' · Delivery unverified':''):trial?'IPv4 · '+(observed && observed.forward?
      'H received NQ · '+(observed.replyAtSource?'M received OK':'M timed out'):'No delivery verified'):
      (23-missing.length)+'/23 proofs · '+(docket.accord??'Unsigned')+' · Use Last Router';
  }
  function show(opener:HTMLElement,heading:string,...parts:HTMLElement[]) {
    const page=doc.createElement('div');
    page.className='nq-gate-reader nq-harbor-reader';
    page.append(...parts);
    expandAddresses(doc,page);
    ctx.open(heading,page,opener);
  }
  function serviceButton(opener:HTMLElement) {
    const button=hallButton(doc,'X7 · Investigate the silent kingdom',()=>{
      if(!button.isConnected || !scene.isConnected || !desk.docket()) return;
      if(desk.backed && desk.status!=='idle') {
        ctx.say('Check the Last Router’s account record before changing fieldwork.');
        return;
      }
      station??=beginX7(host)??undefined;
      if(!station) {
        ctx.close();
        ctx.say('Check your access and return to the Quartermaster.');
        return;
      }
      harborStation(ctx,station,opener,()=>{
        station?.dispose();
        station=undefined;
        // The guest host installed a new admitted image. Never relax the
        // existing identity guard or carry an open review across that change.
        desk.dispose();
        desk=createVerdict(host,offer,account);
        if(!desk.docket()?.verdict && !hearing?.refreshAfterQuestion(desk)) {
          hearing?.dispose();
          prepareHearing();
        }
        refresh();
        ctx.say('X7 · A Layer 4 question for the Quartermaster. The hearing stays separate.');
        station=beginX7(host)??undefined;
        return station??null;
      });
    });
    return button;
  }
  function ending(opener:HTMLElement,debrief=false) {
    const option=desk.docket()?.verdict;
    if(!option) return;
    const record=wildernessFollowUp(host.current()!);
    if(!record?.crossing || !record.postern) {
      ctx.close();
      ctx.say('Check the current hearing record and return to the Quartermaster.');
      return;
    }
    const parts:HTMLElement[]=[];
    if(debrief) {
      parts.push(p('O24 · Signed '+verdictTitles[option]+'. Hearing closed.'),staged.debrief(option),
        ...letterLog(doc,record),...dispatch(doc,record.crossing),...transportQuestions(doc,record,null),
        serviceButton(opener),headers(doc),p('You can explore by W18 or W23. The hearing stays closed.'));
    } else {
      parts.push(...staged.ending(option,charter(doc,option,record.postern)));
      const letter=dispatchPanel(doc,host.current(),'W24');
      if(letter) parts.push(letter);
      parts.push(hallButton(doc,'Continue',()=>ending(opener,true)));
    }
    show(opener,debrief?'Safe debrief':verdictTitles[option],...parts);
  }
  function signed(opener:HTMLElement,visible:boolean) {
    station?.dispose();
    station=undefined;
    hearing?.dispose();
    hearing=undefined;
    desk.dispose();
    desk=createVerdict(host,()=>false,account);
    const outcome=desk.docket()?.verdict;
    if(!outcome) { ctx.close(); ctx.say('Return to the hearing and check the current record.'); return; }
    text.describe(signedGuide);
    refresh();
    ctx.say('O24 · '+verdictTitles[outcome]+'. The Quartermaster’s Invitation is yours.'+
      (desk.backed?' Recorded on your account. Your save slot is unchanged.':''));
    if(visible) ending(opener);
  }

  const targets={} as Record<Place,HTMLButtonElement>;
  for(const place of Object.keys(labels) as Place[]) {
    const button=ctx.target(labels[place],(verb,opener)=>{
      const docket=desk.docket();
      if(!docket) { ctx.say('Check your access and return to the harbor.'); return; }
      const trial=desk.trial;
      if(verb==='walk') {
        scene.dataset['stop']=place;
        text.visit(place,verb);
        ctx.say('You and Photon take the boardwalk. '+(docket.verdict?signedGuide:guide)[place]);
      } else if(verb==='talk') {
        const earlier=docket.verdict?'Before the verdict · ':'';
        ctx.say(earlier+talk[place][0]!);
        show(opener,earlier+labels[place],replay(doc,talk[place],'Read the conversation'));
      } else if(place==='docket') {
        show(opener,labels.docket,...docket.text.split('\n').map(p),...docket.verdict?[]:[instructions(doc)]);
      } else if(place==='router') {
        if(docket.verdict) ending(opener);
        else if(verb==='use') hearing!.open(opener);
        else show(opener,labels.router,p(guide.router),p(incident),instructions(doc));
      } else if(place==='ship') show(opener,'The Great Crossing',p(boundary));
      else if(place==='quarter') {
        if(docket.verdict) ending(opener,true);
        else {
          const record=wildernessFollowUp(host.current()!);
          if(!record) { ctx.say('Check your access and return to the harbor.'); return; }
          show(opener,labels.quarter,p('“What can you sign?” The Quartermaster waits beside a sling of sealed parcels. The dispatch opens after any verdict.'),
            serviceButton(opener),...transportQuestions(doc,record,trial),headers(doc),p(boundary));
        }
      } else {
        const readings:HTMLElement[]=trial ? place==='count'?traceroutes(doc,trial):neighbors(doc,trial) :
          [p(place==='count'?'Count Downula takes one TTL or Hop Limit candle at each router. Echo probes seek an Echo Reply. UDP probes seek Port Unreachable from H.':
            'Gary needs a local next hop. On L’s last link the Seal can resolve H with ARP while Nadia uses IPv6 NDP.'),
          p(docket.verdict?'The hearing is closed. The detailed probes belonged to that trial.':'Use Last Router to take a reading. Include both journeys to compare them.')];
        if(place==='count' && verb==='use') readings.unshift(addressPracticeButton(ctx,opener,'W24',oneMissingSound));
        show(opener,labels[place],...readings);
      }
    });
    button.dataset['place']=place;
    targets[place]=button;
    actions.append(button);
  }
  ctx.stage.append(scene);
  const text=roomView('W24',art,targets,desk.docket()!.verdict?signedGuide:guide);
  function prepareHearing() {
    const journal=host.current()!.episodes.spec007.activeRun!.activeSegment.journal;
    const last=journal.evidence.filter(row=>row.subjectId==='spec007:O24').at(-1);
    hearing=harborHearing(ctx,desk,refresh,signed,last?.attempt??0);
  }
  if(!desk.docket()!.verdict) prepareHearing();
  refresh();
  ctx.say(desk.docket()!.verdict?'The Quartermaster keeps your dispatch. The Great Crossing is a future boundary.':
    'The Quartermaster asks for a verdict. Use Last Router to test the letter.');
  return ()=>{station?.dispose();hearing?.dispose();desk.dispose();staged.dispose();text.dispose();scene.remove();};
}

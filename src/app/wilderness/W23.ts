// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { roomView } from '../../presentation/wilderness/scenery/room.ts';
import { desk, replay, type GateContext } from './gatehouse-reader.ts';
import { messengerDesk } from './messenger-reader.ts';
import { bridgeCaption, openBridge } from './universes-reader.ts';
import { labels, station, type Place } from './universes-stations.ts';
import { universesVisit } from './universes-visit.ts';
import plate from './universes.svg?raw';
import './W03.css';
import './W19.css';
import './W23.css';

export const universesTools={
  inventory:'Four glass molds, each just wide enough to hold eight bits. Janus has lined them up along the river.',
  notebook:'Use the Friendship bridge for O23. Weave the address, get a reply on the same binding and compare the Quay. O18 and O23 open the roads to W24. Use the MSS caliper for X6.',
  compendium:'Janus the Jaguar guards the translator. His spots light in pairs when a reply finds its way back to the caller.',
  party:'Photon offers to translate the postcard. “I speak all the dialects of light. Except cursive.”',
};
const guide={
  bridge:'Janus holds two crystal spans above an amber river. Use the bridge to get a reply and compare the native path.',
  jar:'Inspect the sealed well-known prefix. Read why it stays out of this experiment.',
  well:'Raise a usable AAAA answer from the native well.',
  wheel:'Natalie compares a matching reply, a new port, an expired session and an unsolicited call.',
  crest:'Compare the crystal Phoenix’s experimental one-to-one IPv6 prefix rewrite.',
  train:'Read two SRv6 segments in travel order and in storage order.',
  arch:'Compare fragmentation by an IPv4 router and an IPv6 source.',
  caliper:'Compare translated path limits and try clamping both TCP offers. Use the caliper for the separate X6 Messenger ticket.',
};
const talk={
  bridge:['Janus the Jaguar digs in all four paws. “There used to be a bridge here.”',
    '“The Lost took the middle. Natalie can span the gap if the answer comes back to the right caller.”',
    '“I’d do it myself, but I’m holding two banks together. Please fetch my postcard.”'],
  jar:['“What if we used this prefix?” asks Photon.','Natalie shakes her head. “That jar is for global IPv4 addresses. Ours is for documentation.”'],
  well:['“The bucket’s full,” says Janus.','“Leave the molds alone. The tower already has a usable IPv6 address.”'],
  wheel:['Natalie the Newt clicks her silver cuffs. “Two callers share an outside address.”',
    '“Read the port as well. The wrong postcard could ruin a perfectly good surprise.”'],
  crest:['“We met at the border,” says the Border Guardian Phoenix. “These crystals are my traveling clothes.”',
    '“My experiment changes a prefix. The port never leaves its perch.”'],
  train:['Sid the caterpillar peers over his spectacles. “My tail rides in carriage zero.”',
    '“When you read the segment list, start at my head.”'],
  arch:['Max the mammoth lifts a parcel with his trunk. “I’m told I can travel in pieces.”',
    'Echo flaps. “Only the IPv6 sender can do the packing. I’ll bring the size warning back.”'],
  caliper:['Mister MSS unrolls a strip of cloth. “I shorten the TCP offer so the other end sends smaller pieces.”',
    '“UDP has no such fitting. You’ll have to measure that one yourself.”'],
};

export function mountUniverses(ctx:GateContext,host:FieldworkHost) {
  const first=universesVisit(host);
  if(!first) { ctx.error(()=>mountUniverses(ctx,host)); return; }
  let visit=first;
  const {doc}=ctx;
  const scene=doc.createElement('section'), art=doc.createElement('div'), header=doc.createElement('header');
  const title=doc.createElement('h2'), status=doc.createElement('p'), actions=doc.createElement('div');
  scene.className='nq-runes nq-universes';
  scene.setAttribute('aria-label','The Bridge Between Two Universes');
  art.className='nq-runes-art';
  art.setAttribute('aria-hidden','true');
  art.innerHTML=plate;
  title.textContent='The Impossible Friendship';
  header.append(title,status);
  actions.className='nq-runes-actions';
  scene.append(header,art,actions);
  ctx.bindHints?.(() => ({ room: 'W23', attempt: visit.state.attempt }));
  const refresh=()=>{
    const {phase,attempt,readings}=visit.state;
    const proven=phase==='proven';
    scene.dataset['joined']=String(proven||readings.length>=2);
    scene.dataset['readings']=String(readings.length);
    scene.dataset['native']=String(proven||phase==='review');
    const instruction=phase==='review'?'File O23':phase==='failed'?'Retry at bridge':'Use bridge · '+readings.length+'/3';
    status.textContent=proven?'O23 verified · Bridge joined':'Attempt '+attempt+' · '+instruction;
  };
  const messenger=messengerDesk(ctx,host,()=>{
    // X6 installed a new campaign image. Rebind unfinished O23 work by
    // replaying the same local decisions, without submitting a report.
    const next=universesVisit(host);
    if(!next) { ctx.error(()=>mountUniverses(ctx,host)); return; }
    const {stale,readings,failed}=visit.state;
    for(const old of stale) {
      for(const r of old) next.advance(r.action,next.state);
      next.advance('retry',next.state);
    }
    for(const r of readings) next.advance(r.action,next.state);
    if(failed) next.advance(failed.action,next.state);
    visit.dispose();
    visit=next;
    refresh();
  });
  const targets={} as Record<Place,HTMLButtonElement>;
  for(const place of Object.keys(labels) as Place[]) {
    const button=ctx.target(labels[place],(verb,opener)=>{
      if(verb==='walk') {
        text.visit(place,verb);
        scene.dataset['stop']=place;
        ctx.say('You and Photon follow the riverbank. '+guide[place]);
      } else if(verb==='talk') {
        ctx.say(talk[place][0]!);
        desk(ctx,opener,labels[place],'Above the amber river',[replay(doc,talk[place],'Read the conversation')]);
      } else if(place==='bridge') openBridge(ctx,opener,visit,refresh,verb==='look');
      else station(ctx,opener,place,verb==='look',messenger.open);
    });
    button.dataset['place']=place;
    targets[place]=button;
    actions.append(button);
  }
  ctx.stage.append(scene);
  const text=roomView('W23',art,targets,guide);
  refresh();
  ctx.say(bridgeCaption(visit.state));
  return ()=>{messenger.dispose();visit.dispose();text.dispose();scene.remove();};
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { createPacketConsole, type Prediction } from '../../ui/wilderness/console.ts';
import type { GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { exercise, expandAddresses, proposal, titles, type Exercise } from './crystal-prompt.ts';
import { commandCard, fold, observation, trace } from './crystal-records.ts';
import type { CrystalReading, CrystalVisit } from './crystal-visit.ts';

type State = CrystalVisit['state'];
interface Draft { values:Map<string,string>; cursor?:[number,number] }
const drafts = new WeakMap<State,Draft>();
const opening = 'The Lost has cut the skywalk. Use Osprey’s globe to reunite two maps and send the stranded letter.';
const unsigned = 'Osprey needs your Accord. Visit the Observatory at W09 and sign after O09. All practice stations and roads stay open.';

function stages(visit:CrystalVisit):Exercise[] {
  return ['static','adj',visit.accord==='DUAL'?'dual':'spf','mtu','retest'];
}

export function crystalCaption(visit:CrystalVisit):string {
  const {phase,failed,readings} = visit.state;
  if (phase==='unsigned') return unsigned;
  if (phase==='proven') return 'O22 verified. The globe turns again. Osprey’s letter reached D in two smaller packets.';
  if (phase==='review') return 'D received all 1,233 application bytes in order. Review the four tests, then file O22.';
  if (failed) return observation(failed.events.at(-1)!)+' Retry the calculation.';
  const last = readings.at(-1);
  if (!last) return opening;
  const end = last.events.at(-1)!;
  if (end.type==='lookup') return last.events.filter(e=>e.type==='lookup').map(observation).join('. ');
  if (end.type==='neighbor.state') return 'Mirror reached '+end.value+'. The databases match. Now rebuild the signed backbone in a separate replica.';
  if (end.type==='source.pmtu') return 'Packet Too Big. '+observation(end)+'. R sent no fragments.';
  return observation(end)+(end.type==='route.installed'?'. Passive · no queries.':'');
}

export function present(ctx:GateContext,opener:HTMLElement,title:string,heading:string,body:HTMLElement[],
  prediction?:Prediction,draft?:Draft,history:HTMLElement[]=[]) {
  const {doc} = ctx, page = doc.createElement('div'), header = doc.createElement('h3');
  page.className = 'nq-gate-reader';
  header.textContent = heading;
  page.append(header,...body);
  let panel:ReturnType<typeof createPacketConsole>|undefined;
  if (prediction) {
    panel = createPacketConsole(doc,{title:'Your prediction',prediction:{...prediction,
      fields:prediction.fields.map(f=>({...f,initial:draft?.values.get(f.id)??''}))}});
    if (draft) for (const input of panel.element.querySelectorAll('input')) {
      if (input.type==='radio') input.onchange = ()=>draft.values.set(input.name,input.value);
      else {
        if (draft.cursor) input.setSelectionRange(...draft.cursor);
        const save = () => {
          draft.values.set(input.name,input.value);
          draft.cursor = [input.selectionStart??0,input.selectionEnd??0];
        };
        input.oninput = input.onblur = input.onselect = save;
      }
    }
    page.append(panel.element);
  }
  page.append(...history);
  expandAddresses(doc,page);
  ctx.open(title,page,opener,()=>panel?.dispose());
}

function record(doc:Document,r:CrystalReading,part:Exercise,visit:CrystalVisit,stale=false) {
  const owner = part==='dual'?'P':part==='mtu'||part==='retest'?'S → R → D':'A';
  const card = (part==='static'||part==='adj') && r.events.at(-1)?.type!=='configuration.refused'
    ? [commandCard(doc,r,visit.accord)]:[];
  return fold(doc,'Attempt '+r.attempt+(stale?' · stale':'')+' · '+titles[part],
    paragraph(doc,'Your prediction · '+proposal(r.action)),...card,...trace(doc,r.events,owner));
}

export function openCrystal(ctx:GateContext,opener:HTMLElement,visit:CrystalVisit,refresh:()=>void,look:boolean) {
  const {doc} = ctx, {state,accord} = visit;
  const {phase,attempt,readings,failed,fields,stale} = state;
  const p = (s:string)=>paragraph(doc,s);
  const body:HTMLElement[] = [], history:HTMLElement[] = [];
  const parts = stages(visit), index = readings.length;
  const draft = drafts.get(state) ?? {values:new Map<string,string>()};
  drafts.set(state,draft);
  let prediction:Prediction|undefined;
  function act(action:Parameters<CrystalVisit['advance']>[0]) {
    if (state!==visit.state) return;
    if (!visit.advance(action,state)) {
      ctx.close();
      ctx.say('The globe could not verify this trial. No proof was added. Return to W22 to start a new calculation.');
      return;
    }
    refresh();
    ctx.say(crystalCaption(visit));
    openCrystal(ctx,opener,visit,refresh,false);
  }
  const banner = 'W22 · '+(accord?accord+' Accord · Attempt '+attempt:'Unsigned');
  let heading = banner;
  if (!accord) {
    body.push(p(unsigned),p('Look for the twin cleats. The same fe80::2 hangs from two different links. Try both routes there without signing.'));
  } else if (fields) {
    heading = banner+' · O22 verified';
    body.push(p(readings.length?'A feather slips out of the letter. “My resignation from the flight club,” sighs Osprey. “Their luggage policy is absurd.”':
      'Retained report. Only the filed values remain. No new calculation ran.'),
      table(doc,'O22 · Citadel report',['Test','Observation'],[
        ['Default route',fields['port']+' '+fields['defaultVia']],
        ['OSPFv3',fields['ospfv3Peer']+' · ID '+fields['routerId']+' · Hello from '+fields['linkLocal']],
        [String(fields['backbone']),String(fields['after']).replace(',',' and ')],
        ['ICMPv6 Packet Too Big','Type / code · '+String(fields['tooBig']).replace(',',' / ')],
      ]));
  } else if (failed) {
    heading = banner+' · '+titles[parts[index]!];
    body.push(p(crystalCaption(visit)),p('Your prediction · '+proposal(failed.action)),
      p('Retry starts all four tests again. The old readings will stay here marked stale.'));
    if (!look) body.push(hallButton(doc,'Retry the calculation',()=>act('retry')));
    body.push(...trace(doc,failed.events,index>2?'S → R → D':index===2 && accord==='DUAL'?'P':'A'));
  } else if (phase==='review') {
    heading = banner+' · Review';
    body.push(p(crystalCaption(visit)),p('The report keeps your ID, Hello source, peer state, default exit, backbone result and Packet Too Big type and code. The full log lasts for this visit.'));
    if (!look) body.push(hallButton(doc,'File O22',()=>act('file')));
    body.push(table(doc,'Current trial',['Test','Your prediction','Result'],readings.map((r,i)=>[
      titles[parts[i]!],proposal(r.action),i===0?r.events.filter(e=>e.type==='lookup').map(observation).join('\n'):observation(r.events.at(-1)!),
    ])));
  } else {
    const part = parts[index]!;
    heading = banner+' · '+(index+1)+'/5 · '+titles[part];
    if (index) body.push(p(crystalCaption(visit)));
    if (part==='retest') {
      const stop = readings.at(-1)!.events.filter(e=>e.type==='hop.decrement'||e.type==='mtu.checked'||
        e.type==='packet.dropped'||e.type==='icmpv6.generated'||e.type==='source.validated');
      body.push(table(doc,'S → R · no delivery to D',['Step','Observation'],stop.map((e,i)=>[String(i+1),observation(e)])));
    }
    const page = exercise(doc,part,act);
    body.push(...page.body);
    if (!look) prediction = page.prediction;
  }
  for (const [i,r] of readings.entries()) history.unshift(record(doc,r,parts[i]!,visit));
  for (const group of stale) for (const [i,r] of group.entries()) history.push(record(doc,r,parts[i]!,visit,true));
  present(ctx,opener,'Osprey’s globe',heading,body,prediction,draft,history);
}

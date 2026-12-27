// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { StoneAction, StoneEvent } from '../../domain/network/runestones.ts';
import { addressGroups } from '../../ui/wilderness/address-groups.ts';
import { createPacketConsole, type Prediction } from '../../ui/wilderness/console.ts';
import { question, replay, type GateContext } from './gatehouse-reader.ts';
import { stones, type GatesVisit } from './gates-visit.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';

type State = GatesVisit['state'];
const drafts = new WeakMap<State,Map<string,string>>();
const faint = 'Colonel Colon faints onto his quartz sofa. Two double colons leave two gaps of unknown size.';
const opening = 'The Lost has cracked six seals. Use the rune gate to restore the inscription. Colonel Colon has brought a sofa.';
const methods = [
  'Eight hextets of 16 bits make 128 bits. Lowercase the letters, scrape leading zeros from each group and shorten the longest run of two or more zero groups with one double colon.',
  'The sash spans two equally long runs. RFC 5952 gives the first one the clasp. Keep the other zeros visible.',
  'Leave a solitary zero hextet visible. Remove only its leading zeros.',
  'The Colonel reads the broken stone aloud. Each double colon must stand for one or more zero groups. Can he locate them all?',
  'A shortened group may be valid under RFC 4291 even when the Colonel would spell it differently. Compare the expanded hextets.',
  'Historical modified EUI-64 · Flip the U/L bit in the first MAC byte (00 becomes 02). Insert ff fe between the two halves of the MAC. Pair the bytes into four hextets. Append them to the first four hextets of the prefix.',
];
const corrections:Record<string,string> = {
  'noncanonical':'Valid address, same 128 bits. The seal needs the exact canonical spelling.',
  'different-bits':'Compare all eight groups in order. One changed bit gives a different address.',
  'invalid-syntax':'Invalid syntax. Each group takes one to four hexadecimal digits. Use at most one double colon.',
  'syntax-mismatch':'An address can have only one double colon. The number of missing groups must be unambiguous.',
  'iid-mismatch':'Check the interface ID. Flip bit 1 of the first byte and insert ff fe after the third byte.',
  'iid-width':'Count only the bits after the prefix.',
  'not-fully-expanded':'Write all eight four-digit groups and keep the prefix length.',
  'counts-are-bit-patterns':'Count every pattern before any reservations. Double the total for each bit.',
  'stable-default-opaque':'For stable SLAAC addresses the recommended default is opaque and stable per network.',
  'temporary-regenerates':'Temporary identifiers rotate with their lifetimes.',
  'ethernet-exhibit':'The historical Ethernet example starts from the MAC.',
};
export function faints(events:readonly StoneEvent[]) {
  return events.some(e => e.type === 'address.read' && !e.valid && e.reason === 'multiple-compression');
}
export function observation(e:StoneEvent):string {
  switch (e.type) {
    case 'address.read': return !e.valid ? e.text + ' · ' + (e.reason === 'multiple-compression' ? faint : 'Invalid syntax.')
      : e.text + ' · Valid. ' + (e.isCanonical ? 'Canonical.' : 'Canonical spelling · ' + e.canonical + '.') + ' Expanded · ' + e.expanded;
    case 'bits.compared': return e.equal ? 'All 128 bits match.' : 'The values differ.';
    case 'spelling.compared': return e.exact ? 'Exact canonical match.' : e.sameBits ? 'Same value. Different spelling.' : 'No matching address.';
    case 'iid.derived': return 'First byte ' + e.firstOctet + ' · inserted ' + e.inserted + ' · interface ID ' + e.iid;
    case 'iid.compared': return e.sameBits ? 'All four interface ID groups match.' : 'Check the four interface ID groups.';
    case 'space.shown': return e.expanded + ' · ' + e.prefixBits + ' prefix bits leave ' + e.iidBits + ' bits, or ' +
      e.iids + ' interface ID patterns. All ' + e.ipv4Bits + ' IPv4 bits give ' + e.ipv4 + ' patterns.';
    case 'methods.shown': return 'Historical Ethernet · derive from MAC. Stable SLAAC default · opaque per network. Temporary extension · rotate with lifetimes.';
    case 'submission.accepted': return 'Prediction confirmed.';
    case 'submission.rejected': return corrections[e.reason] ?? 'Review the reading and try again.';
    case 'exercise.unavailable': return 'The stone is unreadable. Return to the room without losing an attempt.';
  }
}
function latest(state:State) {
  return state.failed ?? state.accepted.at(-1);
}
export function gatesCaption(state:State):string {
  if (state.phase === 'proven') return 'O19 verified. The opal gates are open. The path leads to W20.';
  if (state.phase === 'review') return 'All six seals fit. Check the inscription and file O19 at the rune gate.';
  const last = latest(state);
  if (state.phase === 'ready' && state.stale.at(-1)?.attempt === state.attempt-1 && last?.attempt !== state.attempt) {
    return 'Try the same seal again. Earlier misses are marked stale.';
  }
  if (!last) return opening;
  if (faints(last.events)) return faint + (state.failed ? ' Retry this seal.' : ' You spotted the flaw.');
  if (state.failed) return observation(last.events.at(-1)!) + ' Retry this seal.';
  return 'Seal ' + (last.index+1) + ' restored. ' + observation(last.events.at(-2)!);
}

function fold(doc:Document,title:string,...body:HTMLElement[]) {
  const group = doc.createElement('details'), summary = doc.createElement('summary');
  summary.textContent = title;
  group.append(summary,...body);
  return group;
}
export function inscription(doc:Document,label:string,literal:string) {
  const box = doc.createElement('div'), groups = addressGroups(literal);
  box.className = 'nq-stone-script';
  box.append(paragraph(doc,label + ' · ' + literal));
  if (groups?.expanded && groups.expanded !== literal) {
    box.append(fold(doc,(literal.includes('::') ? 'Expand ::' : 'Read eight hextets') + ' · ' + label,
      paragraph(doc,groups.expanded),paragraph(doc,groups.spoken)));
  } else if (!groups) {
    box.append(paragraph(doc,'Read aloud · ' + literal.split('::').map(s => s.split(':').map(g => [...g].join(' ')).join(', ')).join(' double colon ')));
  }
  return box;
}
export function trace(doc:Document,events:readonly StoneEvent[]) {
  const lines = events.map(observation);
  return [table(doc,'Colonel Colon · IPv6 · Layer 3 · W19 · base · 0 ms in order',['Step','Observation'],
    lines.map((line,i) => [String(i+1),line])),replay(doc,lines,'Read the transcript')];
}
function proposal(answer:Readonly<StoneAction>) {
  return answer.type === 'construct' ? answer.iid + ' · ' + answer.address :
    answer.type === 'render' ? answer.answer : answer.type === 'compare' ? (answer.equal ? 'Same bits':'Different bits') :
      answer.type === 'classify' && answer.valid ? 'Valid syntax':'Invalid syntax';
}
function record(doc:Document,reading:State['accepted'][number],stale=false) {
  const {index,events,attempt,answer} = reading;
  return fold(doc,'Attempt ' + attempt + (stale ? ' · stale' : '') + ' · Seal ' + (index+1),
    paragraph(doc,'Your prediction · ' + proposal(answer)),...trace(doc,events));
}

function predict(index:number,act:(action:StoneAction)=>void):Prediction {
  if (index === 3) return {prompt:'Judge syntax only. Can this be read as one IPv6 address?',
    fields:[question('valid','RFC 4291 input',['yes','Valid syntax'],['no','Invalid syntax'])],
    sendLabel:'Test the inscription',onSend:a => act({type:'classify',valid:a['valid'] === 'yes'})};
  if (index === 4) return {prompt:'Does the pool reflect the same 128 bits on both sides?',
    fields:[question('equal','Address value',['no','Different bits'],['yes','Same bits'])],
    sendLabel:'Compare the reflections',onSend:a => act({type:'compare',equal:a['equal'] === 'yes'})};
  if (index === 5) return {prompt:'Fit the modified EUI-64 into the /64. Keep the lone zero in the canonical address.',
    fields:[{id:'iid',label:'Interface ID · four groups by value'},{id:'address',label:'Full IPv6 address · exact canonical spelling'}],
    sendLabel:'Raise the final seal',onSend:a => act({type:'construct',iid:a['iid']!,address:a['address']!})};
  return {prompt:'Restore the inscription without changing its value. Use bare hexadecimal groups.',
    fields:[{id:'answer',label:'Exact canonical IPv6 spelling · RFC 5952'}],
    sendLabel:'Inscribe this address',onSend:a => act({type:'render',answer:a['answer']!})};
}

export function openGates(ctx:GateContext,opener:HTMLElement,visit:GatesVisit,refresh:()=>void,look:boolean) {
  const {doc} = ctx, {state} = visit;
  const {phase,attempt,accepted,stale,failed,fields} = state;
  const index = accepted.length, stone = stones[index];
  const p = (s:string) => paragraph(doc,s);
  const page = doc.createElement('div'), heading = doc.createElement('h3');
  page.className = 'nq-gate-reader';
  heading.textContent = 'W19 · Attempt ' + attempt + (phase === 'proven' ? ' · O19 verified' :
    phase === 'review' ? ' · Six seals' : ' · Seal ' + (index+1) + ' of 6');
  page.append(heading);
  function act(action:Parameters<GatesVisit['advance']>[0]) {
    if (state !== visit.state) return;
    if (!visit.advance(action,state)) {
      ctx.close();
      ctx.say('The inscription could not be verified. No proof was added. Return to the gate and use the hexadecimal exercise.');
      return;
    }
    refresh();
    ctx.say(gatesCaption(visit.state));
    openGates(ctx,opener,visit,refresh,false);
  }
  let panel:ReturnType<typeof createPacketConsole>|undefined;
  if (fields) {
    page.append(p(accepted.length ? 'The gates part. Colonel Colon salutes with both antennae.' :
      'Retained inscription. No new trial was run. Only the recorded interface ID and canonical address remain.'),
      p('Interface ID · ' + fields['iid']),inscription(doc,'Canonical address',String(fields['canonical'])));
  } else if (failed) {
    page.append(p(gatesCaption(state)),p('Your prediction · ' + proposal(failed.answer)),p(methods[index]!));
    if (!look) page.append(hallButton(doc,'Retry this seal',() => act('retry')));
    page.append(...trace(doc,failed.events));
  } else if (stone) {
    if (index || stale.length) page.append(p(gatesCaption(state)));
    page.append(p(methods[index]!));
    if (stone.prompt === 'equal-bits') page.append(inscription(doc,'Left pool',stone.left),inscription(doc,'Right pool',stone.right));
    else if (stone.prompt === 'iid-value-and-exact-address') {
      page.append(inscription(doc,'Prefix',stone.prefix),inscription(doc,'MAC',stone.mac),
        p('This is a historical example. Hosts can use stable opaque IDs or a separate temporary ID that changes over time.'));
    } else page.append(inscription(doc,'Stone ' + (index+1),stone.text));
    if (!look) {
      const draft = drafts.get(state) ?? new Map<string,string>();
      drafts.set(state,draft);
      const prediction = predict(index,act);
      panel = createPacketConsole(doc,{title:'Your prediction',prediction:{...prediction,
        fields:prediction.fields.map(f => ({...f,initial:draft.get(f.id) ?? ''}))}});
      for (const input of panel.element.querySelectorAll('input')) {
        if (input.type === 'text') input.maxLength = 128;
        input.oninput = () => draft.set(input.name,input.value);
      }
      page.append(panel.element);
    }
  } else {
    page.append(p(gatesCaption(state)),p('This records the interface ID and canonical address. The other readings stay here during this visit.'));
    if (!look) page.append(hallButton(doc,'File O19',() => act('file')));
  }
  if (accepted.length) {
    const rows = accepted.map(({index,events,answer}) => [String(index+1),proposal(answer),observation(events.at(-2)!)]);
    const list = table(doc,'Restored seals',['Seal','Your prediction','Observed result'],rows);
    list.className = 'nq-restored-seals';
    page.append(phase === 'review' ? list:fold(doc,'Restored seals · ' + accepted.length,list));
    for (const item of accepted) page.append(record(doc,item));
  }
  for (const item of stale) page.append(record(doc,item,true));
  ctx.open('Speak the Ancient Language',page,opener,() => panel?.dispose());
}

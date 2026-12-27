// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { greLimits, mountainPath, type TunnelEvent } from '../../domain/network/tunnel.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { desk, question, replay, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import type { PassageVisit } from './passage-visit.ts';

type State = PassageVisit['state'];
const song = '“Under the hill with a sixpenny drill, I carry the post for a shilling!”';
const corrections:Record<string,string> = {
  'inner-exceeds-GRE-limit':'The tunnel came up, but the letter hit the roof at the west entrance. Leave space for both headers and try a smaller size.',
  'GRE-plaintext-visible':'The platform joined in. Plain GRE exposes the contents. A private crossing needs confidentiality. Try the letter again.',
  'portal-requires-direct-IPv6-in-IPv4':'The north shutter needs a fresh envelope. IPv4 protocol 41 carries IPv6 directly. Try again without the GRE layer.',
};
function explain(e:TunnelEvent) {
  return corrections[String(e['reason'])] ?? 'Check the passage and retry.';
}
export function passageCaption({ phase,events }:State) {
  switch (phase) {
    case 'ready': return 'Gregory has dug a secret tunnel. His first letter took the roof off. Use Gregory to fit the next one and listen for his song.';
    case 'song': return 'Gregory sings ' + song + ' Three porters outside the tunnel join in, word for word.';
    case 'compare': return 'The east guard unpacked the separate 6in4 sample. Check both envelopes and file O17 to open the road to W19.';
    case 'failed': return explain(events.at(-1)!);
    case 'proven': return 'O17 verified. The northern portal leads to W19, the Gates of Hexadecimal. Gregory is taking requests.';
  }
}
function observation(e:TunnelEvent) {
  switch (e.type) {
    case 'gre.up': return 'West · GRE is up. Configured tunnel IP MTU ' + e['configuredMtu'] + ' bytes.';
    case 'limit.compared': return 'Gauge · Outer IP would need ' + e['requestedOuterBytes'] + ' bytes. Path IP MTU ' + e['pathIpMtu'] + '.';
    case 'packet.dropped': return 'West drops the DF letter before wrapping. No outer packet leaves.';
    case 'icmp.received': return e['at'] + ' receives ICMP ' + e['icmpType'] + '/' + e['code'] + ' · Fragmentation needed. Next-hop MTU ' + e['nextHopMtu'] + ' bytes.';
    case 'gre.carried': return 'East · IPv4 protocol ' + e['protocol'] + ' → GRE type 0x' + e['payloadType'] + ' → inner IPv4. ' +
      e['innerBytes'] + ' inner bytes arrived in ' + e['outerBytes'] + ' outer bytes.';
    case 'song.overheard': return 'The passersby heard ' + song;
    case 'privacy.identified': return 'Listening pipe · A private crossing needs ' + e['need'] + '. Plain GRE leaves the words readable.';
    case 'portal.wrapped': return 'North · Fresh ' + e['outer'] + ' envelope, protocol ' + e['protocol'] + ' → ' + e['inner'] +
      '. ' + e['innerBytes'] + ' + 20 = ' + e['outerBytes'] + ' bytes. No GRE.';
    case 'portal.unwrapped': return 'East removes the outer header. All ' + e['innerBytes'] + ' bytes emerge unchanged.';
    case 'passage.open': return 'Passage test passed for W19. Road access follows the O17 filing.';
    default: return explain(e);
  }
}
function account(doc:Document, { events,claim }:Pick<State,'events'|'claim'>) {
  const rows = events.map((e,i) => [String(i+1),observation(e)]);
  const record = table(doc,'Labyrinth · IPv4 · Layer 3 · VRF mountain · 0 ms in order',['Step','Observer and result'],rows);
  if (!claim) return record;
  const group = doc.createElement('div');
  group.append(paragraph(doc,'Your call · GRE ' + (claim.greExposesContents ? 'exposes':'hides') + ' the words. '
    + (claim.requiresConfidentiality ? 'Confidentiality needed.':'Carriage alone suffices.') + ' Outer protocol ' + claim.portalProtocol + '.'),record);
  return group;
}

// A size is a free choice inside the authored profile. Escape preserves
// the input without counting malformed text as an attempt.
const drafts = new WeakMap<State,Map<string,string>>();
function gauge(doc:Document, draft:Map<string,string>, send:(bytes:number)=>void) {
  const form = doc.createElement('form'), label = doc.createElement('label');
  const input = doc.createElement('input'), error = doc.createElement('p');
  form.className = 'nq-passage-gauge';
  input.name = 'mtu';
  input.inputMode = 'numeric';
  input.autocomplete = 'off';
  input.value = draft.get('mtu') ?? '';
  error.id = 'nq-passage-size-error';
  error.setAttribute('role','alert');
  input.setAttribute('aria-describedby',error.id);
  input.oninput = () => {
    draft.set(input.name,input.value);
    error.textContent = '';
    input.removeAttribute('aria-invalid');
  };
  label.append('Inner IP MTU in bytes · 68 to 1500',input);
  const sendButton = doc.createElement('button');
  sendButton.type = 'submit';
  sendButton.textContent = 'Send the singing letter';
  form.append(label,error,sendButton);
  form.onsubmit = event => {
    event.preventDefault();
    const raw = input.value.trim(), bytes = Number(raw);
    if (!/^\d+$/.test(raw) || bytes < 68 || bytes > mountainPath.pathIpMtu) {
      input.setAttribute('aria-invalid','true');
      error.textContent = 'Enter whole bytes from 68 to 1500 using digits only. No letter sent.';
      input.focus();
      return;
    }
    send(bytes);
  };
  return form;
}

export function openPassage(ctx:GateContext, opener:HTMLElement, visit:PassageVisit, refresh:()=>void, look = false) {
  const { doc } = ctx, { state } = visit;
  const { phase,attempt,events,fields,stale } = state;
  const p = (s:string) => paragraph(doc,s);
  const parts:HTMLElement[] = [p(passageCaption(state))];
  const draft = drafts.get(state) ?? new Map<string,string>();
  drafts.set(state,draft);
  function act(action:Parameters<PassageVisit['advance']>[0]) {
    if (state !== visit.state) return;
    if (!visit.advance(action,state)) {
      ctx.close();
      ctx.say('This visit could not be verified. No proof was added. Return to the Labyrinth to check the current record.');
      return;
    }
    refresh();
    ctx.say(passageCaption(visit.state));
    openPassage(ctx,opener,visit,refresh);
  }
  let prediction:Prediction | undefined;
  if (phase === 'ready') {
    parts.push(p('“Only the guard at the other end will hear me,” says Gregory. Pick a size you think will fit. He sends one letter exactly that big.'),
      table(doc,'Mountain crossing · IPv4 · Layer 3 · VRF mountain',['Gauge','IP bytes and limits'],[
        ['Path',mountainPath.west + ' west → ' + mountainPath.east + ' east. Maximum transmission unit (MTU) ' + mountainPath.pathIpMtu + ' bytes.'],
        ['In wire order','Outer IPv4 (20 bytes) → GRE (4) → your whole IPv4 packet. No options or link headers counted.'],
        ['Inner letter',mountainPath.innerPeers.join(' → ') + '. Don’t Fragment (DF) set. ICMP feedback allowed.'],
      ]));
    if (!look) parts.push(gauge(doc,draft,bytes => act({ type:'send',bytes })));
  }
  if (phase === 'failed' && !look) parts.push(hallButton(doc,'Retry the passage',() => act('retry')));
  if (phase === 'compare' && !look) parts.push(hallButton(doc,'File O17 and open W19',() => act('file')));
  if (phase === 'song') {
    parts.push(p('The north shutter has its own sign. “6in4 · IPv6 directly inside IPv4.” Choose the outer IPv4 Protocol field for that separate crossing.'));
    if (!look) prediction = {
      prompt:'What did the porters prove? Set the shutter for the next envelope.',
      fields:[
        question('heard','Plain GRE alone',['hidden','Hides the song'],['exposed','Leaves the song readable']),
        question('need','A private crossing',['confidentiality','Needs confidentiality'],['carriage','Only needs a working tunnel']),
        question('protocol','Outer IPv4 Protocol',['47','47 · GRE'],['50','50 · ESP'],['41','41 · IPv6 directly']),
      ],sendLabel:'Try the northern portal',onSend:a => act({ type:'explain',greExposesContents:a['heard'] === 'exposed',
        requiresConfidentiality:a['need'] === 'confidentiality',portalProtocol:Number(a['protocol']) }),
    };
  }
  if (fields) parts.push(p((events.length ? 'Filed measurement' : 'Retained measurement') + ' · GRE ' + fields['gre']
    + ' · maximum inner IP MTU ' + fields['innerMtu'] + ' bytes · no GRE confidentiality · 6in4 protocol ' + fields['portalProtocol']
    + '. ' + (events.length ? 'The ceiling is separate from your test size.' : 'The test size stays with the earlier visit. No new letter was sent.')));
  if (events.length) {
    parts.push(account(doc,state),replay(doc,events.map(observation),'Read the full trace'));
    if (phase === 'proven' || phase === 'compare') parts.push(p('Gauge · ' + mountainPath.pathIpMtu + ' − ' + greLimits.added +
      ' = ' + greLimits.mtu + ' bytes maximum inside GRE. With fixed 20-byte IPv4 and 20-byte TCP headers that leaves ' +
      greLimits.mss + ' for TCP data (MSS). The separate portal tests carriage only. IPv6 lessons begin at W19.'));
  }
  for (const old of stale) {
    const fold = doc.createElement('details'), heading = doc.createElement('summary');
    heading.textContent = 'Attempt ' + old.attempt + ' · stale after retry';
    fold.append(heading,account(doc,old));
    parts.push(fold);
  }
  desk(ctx,opener,'The Secret Passage','W17 · Gregory’s clearance gauge · base · Attempt ' + attempt,parts,prediction,draft);
}

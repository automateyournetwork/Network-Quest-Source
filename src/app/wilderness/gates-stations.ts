// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { parseIpv6CanonicalReference } from '../../domain/network/ipv6.ts';
import { runStoneTrial, type StoneAction } from '../../domain/network/runestones.ts';
import { addressPracticeButton } from './address-practice.ts';
import { desk, question, type GateContext } from './gatehouse-reader.ts';
import { runestoneReading } from './gates-practice.ts';
import { faints, inscription, observation, trace } from './gates-reader.ts';
import { stones } from './gates-visit.ts';
import { hallButton, paragraph } from './hall-reader.ts';
import { runeLegend } from './runes.ts';

type Station = 'steps'|'colonel'|'prefix'|'privacy'|'key';
const labels = ['derive-from-mac','opaque-per-network','rotate-with-lifetimes'];
const options:[string,string][] = [[labels[0]!,'Derive from MAC'],[labels[1]!,'Opaque per network'],[labels[2]!,'Rotate with lifetimes']];
const titles = {steps:'Runestone reading',colonel:'Colonel Colon’s sofa',prefix:'Prefix meridian',privacy:'Privacy chrysalis',key:'Nibble kaleidoscope'};
const practice = [
  {...stones[1],choices:['2001:db8:0:0:1::1','2001:db8::1:0:0:1','2001:db8::1::1']},
  {text:'2001:db8:0:0:1:0:0:0',referenceHex128:'20010db8000000000001000000000000',
    choices:['2001:db8:0:0:1::','2001:db8::1:0:0:0','2001:db8:0:0:1:0:0:0']},
];

// Stations have no campaign handle. Even a perfect transcription is a rehearsal.
export function station(ctx:GateContext,opener:HTMLElement,place:Station,pose:(down:boolean)=>void) {
  const {doc} = ctx, title = titles[place];
  const heading = 'Optional · W19 · Leave at any time';
  const p = (s:string) => paragraph(doc,s);
  const button = (s:string,act:()=>void) => hallButton(doc,s,act);
  const restart = () => station(ctx,opener,place,pose);
  function show(initial:unknown,action:StoneAction,again=restart) {
    const result = runStoneTrial(initial,action);
    const down = faints(result.events);
    pose(down);
    const tip = observation(result.events.at(-1)!);
    const caption = down ? 'Colonel Colon faints. Two double colons leave two gaps. ' + tip : tip;
    ctx.say(caption);
    desk(ctx,opener,title,heading,[p(caption),button('Practise again',again),...trace(doc,result.events)]);
  }
  if (place === 'key') {
    desk(ctx,opener,title,heading,[
      p('Each horn stands for one hexadecimal digit. Its four blades carry weights 8, 4, 2 and 1. Put four digits together to make one 16-bit hextet.'),
      p('The Dominion cuts a rune beside each plain digit. Some runes look like other letters, and those for a and f are close. Always read the digit. The names help when you say an address aloud.'),
      runeLegend(doc,'Hexadecimal Hector the Sixteen-Horned Stag'),
    ]);
  } else if (place === 'steps') {
    const lay = (index:number) => {
      const {text,referenceHex128,choices} = practice[index]!;
      const input = parseIpv6CanonicalReference(text,referenceHex128);
      if (input.outcome !== 'accepted') { ctx.close(); ctx.say('The stone needs repair. No answer counted.'); return; }
      const row = doc.createElement('ol');
      row.className = 'nq-stone-row';
      for (const [i,word] of input.expanded.split(':').entries()) {
        const group = doc.createElement('li');
        group.textContent = (i+1) + ' · ' + word;
        row.append(group);
      }
      const initial = {prompt:'exact-canonical',text,referenceHex128};
      desk(ctx,opener,title,heading,[p('The stones line up from left to right. Match the longest run of at least two zero groups. The leftmost wins a tie.'),
        row,inscription(doc,'Eight hextets',input.expanded)],{
        prompt:'Clip the longest night sash over the zeros. Which spelling will the Colonel accept as canonical?',
        fields:[question('sash','The sash',...choices)],sendLabel:'Clip the sash',
        onSend:a => show(initial,{type:'render',answer:a['sash']!},() => lay(index)),
      });
    };
    desk(ctx,opener,title,heading,[addressPracticeButton(ctx,opener,'W19',runestoneReading),
      p('One cord. Eight hextets. Choose a stone to expand it before placing the sash.'),
      inscription(doc,'Twilight',practice[0]!.text),button('Expand the tie',() => lay(0)),
      inscription(doc,'Midnight',practice[1]!.text),button('Expand the longer night',() => lay(1))]);
  } else if (place === 'colonel') {
    desk(ctx,opener,title,heading,[p('Try a bare hexadecimal IPv6 spelling. The Colonel checks syntax and shows the canonical spelling. Keep zones, prefix lengths and mixed IPv4 forms outside this exercise.')],{
      prompt:'Can he read it?',fields:[{id:'literal',label:'Your inscription'}],sendLabel:'Read the stone',
      onSend:a => show({prompt:'valid-syntax',text:a['literal']},{type:'inspect'}),
    });
  } else if (place === 'prefix') {
    const prefix = stones[5].prefix;
    desk(ctx,opener,title,heading,[inscription(doc,'Network',prefix),p('In this common SLAAC subnet the first 64 bits are fixed. The next 64 bits form the interface ID. All IPv4 addresses have 32 bits. Count patterns before reservations.')],{
      prompt:'Give each count in decimal or as a power of two such as 2^8.',
      fields:[{id:'expanded',label:'Fully expanded network with /64'},{id:'ipv4',label:'All IPv4 patterns'},{id:'iids',label:'Interface ID patterns here'}],
      sendLabel:'Read the meridian',onSend:a => show({prompt:'expand-and-count-all-bit-patterns',prefix,numbers:['decimal','power-of-two']},
        {type:'count',expanded:a['expanded']!,ipv4:a['ipv4']!,iids:a['iids']!}),
    });
  } else {
    desk(ctx,opener,title,heading,[p('A fixed hardware identifier can reveal the same host across networks. RFC 8064 recommends stable opaque IDs for stable SLAAC addresses. Temporary addresses are a separate extension under RFC 8981.')],{
      prompt:'Match each layer of the chrysalis to its method.',
      fields:[question('ethernet','Historical Ethernet exhibit',...options),question('stable','Stable SLAAC default',...options),
        question('temporary','Temporary extension',...options)],
      sendLabel:'Open the chrysalis',onSend:a => show({prompt:'match-exhibit-stable-default-and-temporary-extension',labels},
        {type:'match-methods',pairs:Object.entries(a).map(([mode,method]) => ({mode,method}))}),
    });
  }
}

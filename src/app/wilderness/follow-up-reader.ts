// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { visitPortQuestions, type WildernessFollowUp } from '../../state/wilderness/follow-up.ts';
import type { VerdictTrial } from '../../state/wilderness/verdict.ts';
import { paragraph, table } from './hall-reader.ts';

function heading(doc:Document, label:string) {
  const title=doc.createElement('h3');
  title.textContent=label;
  return title;
}

const city={
  waiting:'No current city ruling. This expedition needs none.',
  shutdown:'IC-E3 keeps the Postern sealed in both directions.',
  unfiled:'No filing at C12. Your field result stands on its own.',
  filed:'The city has a filed gateway receipt.',
};

function letter(record:WildernessFollowUp) {
  const {origin}=record;
  switch(origin.kind) {
    case 'IC-E1': return 'The Spare Road · IC-E1';
    case 'IC-E2': return 'The Last Courier · IC-E2';
    case 'dead-letter': return 'The Dead Letter · '+(origin.letter==='copy'?'Archived copy':'Supplied example');
    case 'direct': return 'The Blank Atlas · Atlas’s unstamped letter';
  }
}

/** Show the original local receipt and the tested path together. A
 * city shutdown or missing stamp never turns into a new transmission. */
export function letterLog(doc:Document, record:WildernessFollowUp) {
  const {postern,crossing,currentCity}=record;
  if(!postern || !crossing) return [];
  const p=(line:string)=>paragraph(doc,line);
  const {receipt,fieldOnly,report}=postern;
  const {ipv4,ipv6,protocol,nextHeader}=crossing;
  const path=(family:string,trip:typeof ipv4)=>{
    const label=family+' · '+trip.status;
    return trip.status==='verified' ? [label,trip.source+' → '+trip.destination,
      'Out · '+trip.forward.join(' → ')+'\nReply · '+trip.reply.join(' → ')]
      : [label,'No certified endpoints','No certified round trip'];
  };
  const card=(values:readonly number[])=>values.length?values.join(', '):'no card recorded';
  const parts=[
    heading(doc,'Postern follow-up'),
    p(letter(record)+(record.historical?' · Historical exercise':'')+(fieldOnly?' · Field test only':'')),
    p(receipt?'C12 receipt · “'+receipt.status+'”':'No C12 receipt for this letter.'),
    p('City now · '+city[currentCity]),
  ];
  if(report) {
    const leak=report.fields['finding']==='unfiltered-leak';
    parts.push(p('Report to Atlas · '+(leak
      ? 'Unsafe forwarding. G selected the leaked /25 through P. Filter the leaked route and retest both ways.'
      : 'Unverified return. H received the letter, but L lacked the return summary and M timed out. Restore the summary and retest both ways.')+
      ' Delivery remains unverified. The onward question stays open.'));
  } else {
    parts.push(p('Onward question closed for the IPv4 pair in this test. The reply reached the messenger at M.'));
    if(postern.unfilteredDetour) parts.push(p('The detour covers this letter. The leak remains unfiltered.'));
  }
  parts.push(heading(doc,'Harbor log'),
    table(doc,'Wilderness field test · Atlas',['Family','Sender → harbor','Witnessed paths'],[path('IPv4',ipv4),path('IPv6',ipv6)]),
    p('Recorded header cards · separate from the letter'),
    p('IPv4 Protocol · '+card(protocol)),p('IPv6 Next Header · '+card(nextHeader)));
  return parts;
}

export function transportQuestions(doc:Document, record:WildernessFollowUp, trial:VerdictTrial|null) {
  const notes=record.questions.map(question=>{
    if(question.source==='MSS') return 'X6 · MSS · The TCP data fit. The separate '+question.udpBytes+
      '-byte IPv4 packet carrying UDP still exceeded the tunnel MTU of '+question.mtu+' bytes. What does the TCP limit cover?';
    return 'X7 · Ping received a reply. '+(question.service==='denied'
      ? 'Access list line '+question.line+' denied the service port.'
      : 'The service port had no listener.')+' How can we tell whether a service is ready?';
  });
  for(const probe of visitPortQuestions(trial)) {
    notes.push((probe.family==='ipv4'?'IPv4':'IPv6')+' · UDP probe · Port Unreachable at port '+probe.port+
      '. The answer concerns this probe port alone. Keep this note for this trial only.');
  }
  if(!notes.length) return [];
  return [heading(doc,'Layer 4 questions'),...notes.map(note=>paragraph(doc,note)),
    paragraph(doc,'These leads give no Layer 3 credit. You can leave them unanswered.')];
}

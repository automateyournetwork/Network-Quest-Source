// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { GuestContext } from '../../app/wilderness/guest-room.ts';
import type { WildernessParty } from '../../state/wilderness/party.ts';
import { beside } from '../../presentation/wilderness/portraits.ts';
import { preventHeldActivation } from '../accessibility.ts';
import { appendAddressText } from './address-groups.ts';
import './party.css';

const introductions:Record<string,string> = {
  Atlas:'“If the roads have changed, kindly give my antlers a moment.”',
  'The ARP Seal':'“One link. Any farther and I unfold the beach chair.”',
  Photon:'“Before we blame the kingdom, shall we check the bridge?”',
  Nadia:'“I can light the IPv6 link. IPv4 is my friend’s department.”',
  'Count Downula':'“Snuff! One candle fewer, one road further.”',
  'Echo the Bat':'“Silence is interesting. It just doesn’t tell us everything.”',
  'The Black Hole':'“You sent it to me. What exactly did you expect?”',
  'Border Guardian Phoenix':'“I can check a seal of origin. The rest of the journey calls for witnesses.”',
};

/** Uses the room's ordinary reading window, focus boundary and Escape.
 * Neither opening the book nor consulting a sample changes the attempt. */
export function openWildernessParty(ctx:Pick<GuestContext,'open'|'close'|'doc'>, opener:HTMLElement, party:WildernessParty) {
  const {doc} = ctx;
  function tag<K extends keyof HTMLElementTagNameMap>(kind:K, line='') {
    const node=doc.createElement(kind);
    node.textContent=line;
    return node;
  }
  const root=tag('div'), status=tag('p'), list=tag('select'), heading=tag('h3'), details=tag('section'), report=tag('div');
  root.className='nq-trail-party';
  root.addEventListener('keydown',preventHeldActivation);
  status.setAttribute('role','status');
  status.tabIndex=-1;
  let open=true;
  function button(name:string,act:()=>void) {
    const b=tag('button',name);
    b.type='button';
    b.onclick=()=>{ if(open && b.isConnected) act(); };
    return b;
  }
  function failed() {
    root.replaceChildren(status);
    status.textContent='The expedition changed or is unavailable. Return to the room and check your party again.';
    status.focus();
  }
  const solo=button('Travel solo',()=>{
    if (!party.choose([])) return failed();
    render();
  });
  const summary=tag('div'), choice=tag('label','Companion');
  summary.className='nq-trail-summary';
  summary.append(status,solo);
  choice.append(list);
  root.append(summary,choice,details,report);
  function render(change=false) {
    const roster=party.roster(), active=party.active();
    if (!roster || !active) return failed();
    const names=active.map(id=>roster.find(row=>row.id===id)!.name);
    status.textContent=names.length ? 'Travelling · '+names.length+' of 2 · '+names.join(' and ') : 'Travelling solo · 2 places open';
    const selected=list.value;
    list.replaceChildren();
    for (const row of roster) {
      const label=row.active?'travelling':row.joined?'ready':row.discovered?'met':'meet at '+row.meet;
      const option=tag('option',row.name+' · '+label);
      option.value=row.id;
      list.add(option);
    }
    if (selected) list.value=selected;
    const member=roster.find(m=>m.id===list.value)!;
    const {name,id,joined,discovered}=member;
    heading.textContent=name;
    details.replaceChildren(heading);
    report.replaceChildren();
    if (!discovered) {
      details.append(tag('p','Look for '+name+' at '+member.meet+'.'));
      return;
    }
    const line=introductions[name];
    if (line) details.append(...beside(doc,name,'',tag('p',line)));
    if (!joined) details.append(tag('p','Met at '+member.meet+' · joins after '+member.available+'.'));
    else if (member.available) details.append(tag('p','Joined at '+member.available+'.'));
    const move=button((member.active?'Rest ':'Travel with ')+name,()=>{
      if (!member.active && active.length===2) {
        status.textContent='Both places are taken by '+names.join(' and ')+'. Rest one of them or choose Travel solo.';
        status.focus();
        return;
      }
      const ids=member.active?active.filter(x=>x!==id):[...active,id];
      if (!party.choose(ids)) return failed();
      render(true);
    });
    if (joined) details.append(move);
    if (!member.skills.length) {
      details.append(tag('p','This companion keeps their earlier training. Visit their home realm to use it.'));
    } else {
      details.append(tag('p','Try a sample with a companion or inspect it solo. These exercises use their own clocks and give no objective credit.'));
    }
    for (const {key,label,milestone,guided,unlocked} of member.skills) {
      const row=tag('div');
      row.className='nq-trail-ability';
      details.append(row);
      if (!unlocked) {
        row.append(tag('p',label+' · unlock at '+milestone));
        continue;
      }
      function show(mode:'guided'|'solo') {
        const result=party.inspect(id,key,mode);
        if (!result) return failed();
        const title=tag('h4',label+' · '+(mode==='solo'?'Solo':key==='compare'?'The ARP Seal and Nadia':name));
        title.tabIndex=-1;
        const reading=tag('section'), rows=tag('ul');
        reading.className='nq-trail-reading';
        if (key==='compare') rows.className='nq-trail-pair';
        for (const line of result.rows) {
          const li=tag('li');
          appendAddressText(li,line);
          rows.append(li);
        }
        reading.append(tag('strong',result.place),rows);
        const note=tag('details');
        note.append(tag('summary','How to read this sample'),tag('p',result.lesson));
        note.open=mode==='guided';
        const end=tag('div');
        end.className='nq-trail-end';
        end.append(note,button('Close party',()=>ctx.close()));
        report.replaceChildren(title,reading,end);
        title.focus();
        title.scrollIntoView({block:'start'});
      }
      if (guided) row.append(button('Use '+label,()=>show('guided')));
      row.append(button('Inspect solo · '+label,()=>show('solo')));
      if (milestone) row.append(tag('span','Earned · '+milestone));
      if (key==='compare'&&!guided) row.append(tag('span','Travel with the ARP Seal and Nadia to use this together.'));
    }
    if (change) move.focus();
  }
  list.onchange=()=>{ if(open) render(); };
  if (party.roster()) render();
  else failed();
  ctx.open('Party',root,opener,()=>{open=false;});
}

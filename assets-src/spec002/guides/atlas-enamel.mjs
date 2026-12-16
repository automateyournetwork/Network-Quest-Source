// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import '../../../src/ui/brass-exchange.css';
import '../../../src/ui/canopy.css';

// The game's fixed names live in HTML over empty brass faces. Set only
// those names on the still. Never print shortcuts, votes, receipts, port
// state or the selected action. All coordinates use the fitted camera.
export function enamel(stage, code, {anchors,observation}, {ports,stations,boundary}) {
  const labels=[];
  const rail=document.createElement(code==='C03'?'ul':'aside');
  rail.className=code==='C03'?'brass-doors':'canopy-room';
  rail.style.cssText='position:absolute;inset:0;width:auto;transform:none;display:block;zoom:2;pointer-events:none';
  stage.append(rail);
  function label(text,anchor,offset=0,selector='') {
    const node=document.createElement(code==='C03'?'li':'span');
    const [x,y]=anchors[anchor];
    node.textContent=text;
    node.className=selector;
    Object.assign(node.style,{
      position:'absolute',top:(y+offset)+'px',left:x+'px',width:'max-content',
      transform:'translate(-50%,-50%)',whiteSpace:'pre',textAlign:'center',
    });
    if (code==='C03') node.style.fontSize='17.5px';
    if (selector==='canopy-leaf') node.style.font='bold 18px/1.1 Georgia,serif';
    if (code==='C12') {
      node.style.font='bold '+(offset===-60 ? 17 : 20)+'px/1.25 Georgia,serif';
      node.style.color='#fff0cb';
      node.style.textShadow='0 1px 2px #070f11';
    }
    rail.append(node);
    const r=node.getBoundingClientRect();
    labels.push({text,anchor,offsetY:offset,
      rect:[r.left,r.top,r.width,r.height].map(v=>Math.round(v*50)/100)});
  }
  // The face projects just below its socket because of the lip depth.
  ports?.forEach((name,i)=>label(name,'C03_door_'+i,7));
  stations?.forEach((name,i)=>label(name,'C09_station_'+'ABC'[i],0,'canopy-station'));
  for (const end of observation?.ends??[]) label(end.id,end.anchor,0,'canopy-leaf');
  if (boundary) {
    // The native contact is the foot of the right-hand notice board.
    label(boundary.name.replace(' ','\n'),'C12_contact_notice',-183);
    label(boundary.notice.split(' · ')[0],'C12_contact_notice',-60);
  }
  return labels;
}

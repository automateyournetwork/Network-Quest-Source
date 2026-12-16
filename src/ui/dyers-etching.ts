// Copyright 2026 John Capobianco. Code Apache-2.0. Original drawings CC BY 4.0.
import type { DyeRack } from '../domain/district-dyers';
import portrait from './district-dyer.svg?url&no-inline';

function plate(host: HTMLElement, cls: string, box: string) {
  const svg = host.ownerDocument.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('class',cls);
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('viewBox',box);
  svg.setAttribute('fill','none');
  host.append(svg);
  return svg;
}
const taps = ['#ffbf52','#70ccdb'];
function rivets(x: number, y: number, dx: number, count: number) {
  return Array.from({length:count},(_,i) => `<circle cx="${x+i*dx}" cy="${y}" r="4.3" fill="#d3924f" stroke="#221d19" stroke-width="2"/>
    <circle cx="${x+i*dx-1}" cy="${y-1}" r="1.8" fill="#ffdf97" stroke="none"/>`).join('');
}

export function fittedLead(host: HTMLElement, rack: DyeRack) {
  const svg = plate(host,'dyers-cord','0 0 400 93');
  const plug = rack.lead === 'desk' ? 99 : 301;
  svg.innerHTML = `<g stroke="#071d24" stroke-width="4">
    <rect x="3" y="5" width="394" height="84" rx="11" fill="#80503a"/>
    <rect x="8" y="10" width="384" height="74" rx="8" fill="#0b343c" stroke="#dfaf68" stroke-width="2"/>
    ${[99,301].map((x,i) => `<g transform="translate(${x} 36)">
      <path d="M-37 -24H37L46 0L37 25H-37L-46 0Z" fill="#c2874f"/>
      <rect x="-27" y="-19" width="54" height="38" rx="7" fill="#06151c" stroke="#fdd98d"/>
      <path d="M-16 -16V-5M-8 -16V-5M0 -16V-5M8 -16V-5M16 -16V-5" stroke="#ffbb69"/>
      <circle cx="-63" cy="0" r="13" fill="${taps[Number((i===0)===(rack.twenty==='desk'))]}"/>
      <circle cx="-66" cy="-4" r="4" fill="#fffacd" stroke="none"/></g>`).join('')}
    <path d="M${plug} 35Q${plug} 77 199 77" stroke-width="21"/>
    <path d="M${plug} 35Q${plug} 77 199 77" stroke="#e9793f" stroke-width="13"/>
    <path d="M${plug-2} 35Q${plug-2} 72 199 72" stroke="#ffe094" stroke-width="3"/>
    <path d="M${plug-17} 28h34v25h-34z" fill="#ffd788"/>
    <path d="M${plug-17} 36h34m-34 8h34" stroke="#894835"/>
    <path d="M182 92V65H218V92" fill="#c58b51"/>
    ${rivets(193,24,14,2)}
    </g>`;
}

function vat(i: number) {
  const b = i ? '#2d96a2' : '#e68c32';
  return `<g transform="translate(${i?352:125} 0)" stroke="#0c1b23" stroke-width="4">
   <ellipse cx="0" cy="319" rx="113" ry="20" fill="#0c2024" opacity=".68" stroke="none"/>
   <path d="M-72 264V303L-82 315H-38L-44 303V264ZM72 264V303L82 315H38L44 303V264Z" fill="url(#d-brass)"/>
   <path d="M-40 125V80Q-40 68 -28 68H40V30H68V79Q68 93 54 93H-15V125Z" fill="url(#d-brass)"/>
   <path d="M-46 98H-9V121H-46Z" fill="url(#d-enamel)"/>
   <path d="M-32 123V157M-21 123V157" stroke="${b}" stroke-width="7"/>
   <path d="M-103 154L-87 278Q-86 303 0 303Q86 303 87 278L103 154Z" fill="url(#d-enamel)"/>
   <path d="M-95 157L-84 257M-72 154L-66 258M77 181L68 255" stroke="#8dd9cf" stroke-width="4" opacity=".38"/>
   <path d="M-95 244Q0 277 95 244L91 278Q0 310 -91 278Z" fill="url(#d-brass)"/>
   <path d="M-91 252Q0 285 91 252" stroke="#ffdc8d" stroke-width="3"/>
   ${rivets(-75,268,150,2)}${rivets(-44,277,44,3)}
   <path d="M-105 139V161C-95 210 95 210 105 161V139Z" fill="url(#d-brass)"/>
   <ellipse cy="139" rx="105" ry="36" fill="#eab366"/>
   <ellipse cy="139" rx="94" ry="26" fill="${b}"/>
   <ellipse cy="139" rx="81" ry="19" stroke="${taps[i]}" stroke-width="3"/>
   <ellipse cx="-31" cy="139" rx="24" ry="9" stroke="#ffebb4" stroke-width="3"/>
   <path d="M-67 132q45-15 94-7m5 29q19-2 37-9" stroke="#ffe5a4" stroke-width="4" stroke-linecap="round"/>
   <g class="dyers-steam" stroke-width="2" stroke="#ffe4af">
    <circle cx="23" cy="110" r="10" fill="${b}"/><circle cx="35" cy="85" r="6" fill="${b}"/>
    <circle cx="50" cy="126" r="7" fill="${b}"/><circle cx="-1" cy="95" r="4" fill="${b}"/>
   </g>
   <path d="M-65 192H65L76 205V249L65 260H-65L-76 249V205Z" fill="#efb76c"/>
   <rect x="-63" y="200" width="126" height="51" rx="6" fill="#0b2835"/>
   ${i ? '<path d="M-38 208L-24 225L-38 243L-52 225Z" fill="#77dae0"/>' : '<circle cx="-38" cy="225" r="14" fill="#ffc250"/><circle cx="-38" cy="225" r="18" stroke="#ffd792" stroke-width="5" stroke-dasharray="3 5"/>'}
   <text x="16" y="241" fill="#fff1c1" stroke="none" font-family="Georgia,serif" font-weight="bold" font-size="46" text-anchor="middle">${i?20:10}</text>
   </g>`;
}

export function dyersArtwork(host: HTMLElement) {
  const hall = plate(host,'dyers-hall','0 0 1200 560');
  hall.setAttribute('preserveAspectRatio','none');
  hall.innerHTML = `<defs>
    <linearGradient id="d-brass"><stop stop-color="#743522"/><stop offset=".13" stop-color="#c47a3d"/><stop offset=".21" stop-color="#ffe4a1"/><stop offset=".55" stop-color="#ce8649"/><stop offset=".81" stop-color="#6f3728"/><stop offset="1" stop-color="#c58148"/></linearGradient>
    <linearGradient id="d-enamel"><stop stop-color="#092432"/><stop offset=".14" stop-color="#23646a"/><stop offset=".34" stop-color="#3b8587"/><stop offset=".55" stop-color="#195059"/><stop offset=".92" stop-color="#0c2933"/><stop offset="1" stop-color="#184755"/></linearGradient>
    <linearGradient id="d-deck" x2="0" y2="1"><stop stop-color="#74523b"/><stop offset=".42" stop-color="#a96f42"/><stop offset=".87" stop-color="#694232"/><stop offset="1" stop-color="#1a2833"/></linearGradient>
    <radialGradient id="d-glow"><stop stop-color="#ffdf8f" stop-opacity=".94"/><stop offset=".4" stop-color="#ffae3e" stop-opacity=".38"/><stop offset="1" stop-color="#ff9530" stop-opacity="0"/></radialGradient>
    <g id="d-post" stroke="#0c1c22" stroke-width="4">
      <path d="M-28 -5H28V327H-28Z" fill="url(#d-enamel)"/>
      <path d="M-34 76H34V97H-34ZM-34 274H34V294H-34Z" fill="url(#d-brass)"/>
      <path d="M-9 97V274H9V97" fill="url(#d-brass)"/>
      <rect x="-41" y="306" width="82" height="46" rx="5" fill="#16454f"/>
      ${rivets(-23,328,46,2)}
    </g>
    <g id="d-light" stroke="#241e18" stroke-width="4">
      <path d="M0 6V-69" stroke-width="6"/><circle cy="31" r="90" fill="url(#d-glow)" stroke="none"/>
      <path d="M-23 19H23L15 61H-15Z" fill="#ffcf66"/><path d="M-10 16H8V51H-10Z" fill="#fffdc6" stroke="none"/>
      <path d="M-26 19L-12 0H12L26 19ZM-22 57H22V67H-22Z" fill="url(#d-brass)"/>
    </g>
  </defs>
  <g stroke="#11232c" stroke-width="4">
    <path d="M0 280H1200V334H0Z" fill="url(#d-enamel)"/>
    <path d="M0 274H1200V289H0Z" fill="#d09157"/>
    <path d="M0 325H1200V560H0Z" fill="url(#d-deck)"/>
    ${[335,358,389,429,478,538].map((y,i)=>`<path d="M0 ${y}H1200" stroke-width="${i+2}"/><path d="M10 ${y+6}H1190" stroke="#e9b771" stroke-width="2" opacity=".55"/>`).join('')}
    ${[130,345,652,812,968].map((x,i)=>`<path d="M${x} 335L${x+i*30-90} 560" opacity=".6"/>`).join('')}
    <path d="M0 60H1200V92H0Z" fill="#174147"/>
    ${rivets(15,76,30,40)}
    <path d="M0 60L75 0L150 60L225 0L300 60L375 0L450 60L525 0L600 60L675 0L750 60L825 0L900 60L975 0L1050 60L1125 0L1200 60" stroke-width="15"/>
    <path d="M0 0H1200" stroke-width="25"/>
    ${[39,322,881,1161].map(x=>`<use href="#d-post" x="${x}"/>`).join('')}
    <path d="M39 111Q166 226 322 111M881 111Q1028 226 1161 111" stroke="#c47939" stroke-width="8"/>
    <g class="dyers-swatches">${[0,844].flatMap((add,side)=>[0,1,2,3,4].map(i=>{
      const x=add+67+i*46;
      const y=123+Math.round(Math.sin((i+0.4)*Math.PI/5)*44);
      return `<g transform="translate(${x} ${y}) rotate(${14-i*8})">
        <path d="M0 0H37V75L18 63L0 75Z" fill="${['#b44b37','#2b9097','#d89b44','#366087','#ad4240'][side?4-i:i]}"/>
        <path d="M2 47H35M18 -4V14" stroke="#ffce72" stroke-width="5"/>
        <path d="M18 17L27 28L18 39L9 28Z" fill="#ffe6a6" stroke-width="1"/></g>`;
    })).join('')}</g>
    ${[95,389,810,1105].map(x=>`<use href="#d-light" x="${x}" y="99"/>`).join('')}
    <path d="M1048 186C1071 240 1005 263 1005 219V139M1005 125V246Q1005 303 949 288L930 269" stroke="#26191e" stroke-width="17"/>
    <path d="M1048 186C1071 240 1005 263 1005 219V139M1005 125V246Q1005 303 949 288L930 269" stroke="#e88b41" stroke-width="10"/>
    <path d="M889 230H938V292H889Z" fill="url(#d-brass)"/>
    <path d="M899 243H929V277H899Z" fill="#122937"/>
    <path d="M908 247V258M919 247V258" stroke="#f9c36b"/>
    <ellipse cx="822" cy="440" rx="79" ry="19" fill="#17262a" stroke="#cf9053" stroke-width="5"/>
    <path d="M768 440L822 431L876 440L822 449Z" fill="#e2a355"/>
  </g>`;
  const person = host.ownerDocument.createElement('img');
  person.className = 'dyers-person';
  person.alt = '';
  person.dataset['cityPortrait'] = '';
  person.onerror = () => { person.hidden = true; };
  person.onload = () => { person.hidden = false; };
  person.src = portrait;
  host.append(person);
  const vats = plate(host,'city-machine dyers-vats','0 0 478 350');
  vats.innerHTML = `<path d="M38 16H441V46H38Z" fill="url(#d-brass)" stroke="#061e26" stroke-width="5"/>
    ${rivets(49,31,47.5,9)}
    ${vat(0)}${vat(1)}`;
}

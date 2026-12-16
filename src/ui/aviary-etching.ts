// Copyright 2026 John Capobianco. Code Apache-2.0. Original engravings CC BY 4.0.
import keeper from './association-keeper.svg?url';

const ns = 'http://www.w3.org/2000/svg';

/** Two distinct beacons and one register. This drawing supplies landmarks.
 * The station's native controls alone expose the readings for each flight. */
export function rooftop(parent: HTMLElement) {
  const doc = parent.ownerDocument, room = doc.createElementNS(ns,'svg');
  room.setAttribute('class','av-roof');
  room.setAttribute('aria-hidden','true');
  room.setAttribute('viewBox','0 0 1200 540');
  room.setAttribute('preserveAspectRatio','none');
  const row = (id:string,count:number,x:number,y:number,spacing:number) =>
    Array.from({length:count},(_,i)=>'<use href="#av-'+id+'" x="'+(x+i*spacing)+'" y="'+y+'"/>').join('');
  const caps = Array.from({length:13},(_,i)=>'<path transform="rotate('+(i*12-72)+')" d="M0 -37V-'
    +(i%3?32:27)+'"/>').join('');
  room.innerHTML = `<defs>
    <linearGradient id="av-metal">
      <stop stop-color="#0d141e"/><stop offset=".18" stop-color="#1a353b"/><stop offset=".31" stop-color="#43737a"/>
      <stop offset=".43" stop-color="#223f48"/><stop offset=".77" stop-color="#0f1822"/><stop offset=".94" stop-color="#2c4850"/><stop offset="1" stop-color="#17242e"/>
    </linearGradient>
    <linearGradient id="av-brass">
      <stop stop-color="#78401d"/><stop offset=".18" stop-color="#d17837"/><stop offset=".34" stop-color="#ffe18f"/>
      <stop offset=".51" stop-color="#df873f"/><stop offset=".76" stop-color="#803d24"/><stop offset="1" stop-color="#df9245"/>
    </linearGradient>
    <linearGradient id="av-lip" x2="0" y2="1">
      <stop stop-color="#ffe8ab"/><stop offset=".22" stop-color="#edb966"/><stop offset=".61" stop-color="#995128"/><stop offset=".93" stop-color="#713324"/><stop offset="1" stop-color="#ffd885"/>
    </linearGradient>
    <linearGradient id="av-enamel" x2=".28" y2=".84">
      <stop stop-color="#51a09a"/><stop offset=".19" stop-color="#255858"/><stop offset=".41" stop-color="#1e424a"/>
      <stop offset="1" stop-color="#0d2328"/>
    </linearGradient>
    <linearGradient id="av-board" x2=".08" y2="1">
      <stop stop-color="#b88153"/><stop offset=".32" stop-color="#6f4333"/><stop offset=".95" stop-color="#3a2927"/>
      <stop offset="1" stop-color="#111e27"/>
    </linearGradient>
    <radialGradient id="av-glass" cx=".35" cy=".32" r=".79">
      <stop stop-color="#fffdeb"/><stop offset=".51" stop-color="#ffd172"/><stop offset=".86" stop-color="#f17f34"/><stop offset="1" stop-color="#7c3b21"/>
    </radialGradient>
    <radialGradient id="av-light">
      <stop stop-color="#fffabd"/><stop offset=".35" stop-color="#ffa939" stop-opacity=".55"/><stop offset="1" stop-color="#ff9724" stop-opacity="0"/>
    </radialGradient>
    <pattern id="av-grain" width="170" height="28" patternUnits="userSpaceOnUse">
      <path d="M0 0H170M27 0V28" stroke="#37251f" stroke-width="3"/><path d="M0 3H170M32 9L89 8L120 10M116 21H155M164 5H149" stroke="#bf824d" fill="none" opacity=".7"/>
      <circle cx="20" cy="13" r="2.3" fill="#8d5b40" stroke="#332023"/>
    </pattern>
    <pattern id="av-truss" width="72" height="39" patternUnits="userSpaceOnUse">
      <path d="M0 0L36 39L72 0M0 39L36 0L72 39" fill="none" stroke="#11272e" stroke-width="7"/>
      <path d="M0 0L36 39L72 0" fill="none" stroke="#b07041" stroke-width="1.6"/>
    </pattern>
    <g id="av-screw" stroke="#331d1d" stroke-width="1.8">
      <path d="M-5-5H5L8 0L5 6H-5L-8 0Z" fill="url(#av-lip)"/><path d="M-3 2L3-2"/>
    </g>
    <g id="av-post" stroke="#0c171d" stroke-width="2">
      <path d="M-24 0H24V410H-24Z" fill="url(#av-metal)"/>
      <path d="M-30 81H30V109H-30ZM-28 229H28V248H-28ZM-29 333H29L40 414H-40Z" fill="url(#av-brass)"/>
      <path d="M-44 407H44V429H-44ZM-32 98H32V125H-32Z" fill="url(#av-enamel)"/>
      <use href="#av-screw" x="-16" y="112"/><use href="#av-screw" x="16" y="112"/>
    </g>
    <g id="av-lamp" stroke="#271e21" stroke-width="2">
      <path d="M0 -104V-20" stroke="#121f24" stroke-width="6"/>
      <circle r="64" fill="url(#av-light)" stroke="none"/>
      <rect x="-13" y="-16" width="26" height="39" rx="9" fill="url(#av-glass)"/>
      <path d="M-23-14L-7-29H7L23-14ZM-16 19H16L8 27H-8Z" fill="url(#av-brass)"/>
      <path d="M-5-14L-4 21M9-14L8 20M-13 4H13" stroke="#844623" stroke-width="2"/>
    </g>
    <g id="av-perch" stroke="#0b1820" stroke-width="2.5">
      <ellipse cy="220" rx="71" ry="13" fill="#0a1623" opacity=".54" stroke="none"/>
      <path d="M-50 216L-10-2H10L50 216Z" fill="url(#av-metal)"/>
      <path d="M-39 201L28 146L-19 92L11 54M39 201L-28 146L19 92L-11 54" fill="none" stroke="#cc793d" stroke-width="6"/>
      <path d="M-62 206H62V222H-62ZM-20 10H20V68H-20Z" fill="url(#av-brass)"/>
      <rect x="-6.5" y="-65" width="13" height="84" fill="url(#av-brass)"/>
      <rect x="-52" y="-43" width="104" height="10" rx="3" fill="url(#av-lip)"/>
      <rect x="-69" y="-17" width="138" height="10" rx="3" fill="url(#av-lip)"/>
      <rect x="-83" y="9" width="166" height="10" rx="3" fill="url(#av-lip)"/>
      <path class="av-detail" d="M-44-41V-36M-38-41V-36M44-41V-36M38-41V-36M-60-15V-10M-54-15V-10M60-15V-10M54-15V-10M-73 11V16M-67 11V16M73 11V16M67 11V16" stroke="#75331b"/>
      <circle class="av-detail" cy="-63" r="31" fill="url(#av-light)" stroke="none"/>
      <ellipse cy="-63" rx="12" ry="16" fill="url(#av-glass)"/>
      <path d="M-12-68H12M0-78V-49" stroke="#b96130" stroke-width="1.7"/>
      <path d="M-75 42H75L84 55V95L75 104H-75L-84 95V55Z" fill="url(#av-lip)"/>
      <rect x="-78" y="49" width="156" height="49" rx="7" fill="url(#av-enamel)"/>
      <use href="#av-screw" x="-46" y="214"/><use href="#av-screw" x="46" y="214"/>
      <use href="#av-screw" y="147"/><use href="#av-screw" x="-66" y="73"/><use href="#av-screw" x="66" y="73"/>
    </g>
    <g id="av-swift" stroke="#0e1923" stroke-width="2.8" stroke-linejoin="round">
      <path d="M-11 1Q-63-42-105-24Q-75-24-56-6L-65-7L-29 12L-58 31L-19 20L-35 37L7 21Q34 11 37-3Q19-17 3-6Q38-59 84-55Q28-33 17 5Z" fill="#153c4e"/>
      <path d="M-24 11Q6-17 27-1Q12 19-24 11" fill="#fbd68d"/>
      <path d="M26-7L42-1L29 2" fill="#f59644"/><circle cx="17" cy="-5" r="3.8" fill="#fdfbd0"/>
      <path d="M-6 6L1 23L15 18L10 4Z" fill="#e37937"/><path d="M-3 8L8 11L10 4" fill="none"/>
      <path d="M-67-22L-34-6M25-16L57-45" stroke="#78c2b5" fill="none"/>
    </g>
  </defs>
  <g class="av-detail">
    <path d="M0 0H1200V64Q1056 37 985 57L817 0H384L215 57Q87 45 0 72Z" fill="#0b252c"/>
    <path d="M0 307H1200V338H0Z" fill="url(#av-truss)"/>
    <path d="M0 307H1200M0 338H1200" stroke="#643721" stroke-width="9"/>
    <path d="M0 305H1200M0 336H1200" stroke="#ffbd6a" stroke-width="2"/>
    <path d="M34 18Q163 174 366 84Q594 181 834 84Q1023 165 1166 18M27 91Q194 197 340 115M860 115Q1021 204 1173 91" fill="none" stroke="#142832" stroke-width="5"/>
  </g>
  <path d="M0 336H1200V540H0Z" fill="url(#av-board)"/>
  <path class="av-detail" d="M0 336H1200V540H0Z" fill="url(#av-grain)"/>
  <path d="M0 475H1200V540H0Z" fill="#0a242e"/><path d="M0 490H1200V540H0Z" fill="url(#av-truss)"/>
  <path d="M0 475H1200M0 531H1200" stroke="url(#av-lip)" stroke-width="9"/>
  ${row('screw',19,23,475,64)}
  <use href="#av-post" x="44"/><use href="#av-post" x="1156"/>
  <use href="#av-lamp" x="106" y="151"/><use href="#av-lamp" x="1094" y="151"/>
  <use href="#av-perch" x="336" y="132"/><use href="#av-perch" x="864" y="132"/>
  <g font-size="20" fill="#fff1c7" font-family="Georgia,serif" text-anchor="middle" font-weight="bold">
    <text x="336" y="212">West · a1</text><text x="864" y="212">East · a2</text>
  </g>
  <use href="#av-swift" transform="translate(1026 227) scale(.70)"/>
  <use href="#av-swift" class="av-detail" transform="translate(205 154) scale(-.42 .42)"/>
  <g class="av-detail" fill="none" stroke-width="7">
    <path d="M358 268Q400 354 470 277M842 268Q800 354 730 277" stroke="#14212a" stroke-width="16"/>
    <path d="M358 265Q400 351 470 274M842 265Q800 351 730 274" stroke="#bf7240"/>
    <path d="M358 265Q400 351 470 274M842 265Q800 351 730 274" stroke="#ffcf78" stroke-width="2"/>
  </g>
  <g transform="translate(178 344)">
    <ellipse cy="12" rx="95" ry="15" fill="#101a23" opacity=".65"/>
    <rect x="-82" y="-36" width="164" height="43" rx="5" fill="url(#av-enamel)" stroke="#101d24" stroke-width="5"/>
    <path d="M-92-29H92M-85 4H85" stroke="url(#av-lip)" stroke-width="8"/>
    ${row('screw',5,-70,-12,35)}
  </g>
  <g transform="translate(600 293)">
    <path d="M-110-293V-83M110-293V-83" stroke="#122028" stroke-width="12"/>
    <path d="M-110-293V-83M110-293V-83" stroke="#cb8644" stroke-width="6" stroke-dasharray="6 3"/>
    <ellipse cy="73" rx="164" ry="16" fill="#111721" opacity=".65"/>
    <g stroke="#161b22" stroke-width="4">
      <path d="M-95 31V67H-122V31M95 31V67H122V31" fill="url(#av-brass)"/>
      <path d="M-138-25L-108-107Q-98-121-68-123H68Q98-121 108-107L138-25V45H-138Z" fill="url(#av-enamel)"/>
      <path d="M-149-29H149V-13H-149ZM-146 32H146V52H-146Z" fill="url(#av-lip)"/>
      <path d="M-121-86H-83V-25H-121ZM121-86H83V-25H121Z" fill="url(#av-brass)"/>
      <circle cy="-70" r="56" fill="url(#av-lip)"/><circle cy="-70" r="45" fill="#fdd99a"/>
      <g stroke-width="3" transform="translate(0 -70)">${caps}</g>
      <path d="M-25-55A29 29 0 0 1 23-86" fill="none" stroke="#fff7d3" stroke-width="9" opacity=".8"/>
      <path d="M-22-99L9-59" stroke="#84321e" stroke-width="5"/><circle cy="-70" r="6" fill="#542820"/>
      <rect x="-86" y="-8" width="172" height="33" rx="4" fill="#121721"/>
      <path d="M-55 0H55L69 64H-69Z" fill="#ffe4aa" stroke="#644129" stroke-width="2"/>
      <path d="M-48 22H-7M-48 32H-22M20 22H50M12 32H50M-52 47H51" stroke="#986344" stroke-width="3"/>
      <rect x="-125" y="-201" width="250" height="56" rx="10" fill="url(#av-lip)"/>
      <rect x="-119" y="-195" width="238" height="44" rx="6" fill="#0d282b"/>
    </g>
    <g class="av-detail">
      <path d="M-112-78H-93M-112-70H-93M-112-62H-93M93-78H112M93-70H112M93-62H112" stroke="#6d361e" stroke-width="3"/>
      ${row('screw',2,-100,-44,200)}
      ${row('screw',2,-114,43,228)}
      <g fill="url(#av-glass)" stroke="#321c17" stroke-width="3">
        <circle cx="-112" cy="8" r="12"/><circle cx="112" cy="8" r="12"/>
      </g>
      <g stroke="#95512b" stroke-width="1.6" fill="none">
        <path d="M-122 8H-102M-112-2V18M102 8H122M112-2V18"/>
        <path d="M-16 15L0 25L16 15M-16 15H16V35H-16Z"/>
      </g>
    </g>
    <text y="-164" font-size="25" fill="#fff0cb" text-anchor="middle" font-weight="bold" font-family="Georgia,serif">IRON POST</text>
    <use href="#av-screw" x="-103" y="-173"/><use href="#av-screw" x="103" y="-173"/>
  </g>
  <g class="av-detail">
    <ellipse cx="985" cy="423" rx="48" ry="12" fill="#0f2028" opacity=".63"/>
    <path d="M950 413H1023L1003 339H964Z" fill="url(#av-metal)" stroke="#0a1a26" stroke-width="3"/>
    <path d="M924 346H1040V361H924Z" fill="url(#av-lip)" stroke="#332525" stroke-width="3"/>
    <path d="M946 341V296Q946 278 964 278H1004Q1022 278 1022 296V341Z" fill="url(#av-enamel)" stroke="#1d1b1d" stroke-width="4"/>
    <rect x="951" y="291" width="66" height="9" rx="3" fill="#0c171d" stroke="#d18c4d" stroke-width="2"/>
    <path d="M954 310H1014V335H954Z" fill="#124349" stroke="url(#av-lip)" stroke-width="3"/>
    <text x="984" y="329" text-anchor="middle" font-family="Georgia,serif" font-size="18" font-weight="bold" fill="#fff2cf">20</text>
    <use href="#av-lamp" x="1064" y="365"/>
  </g>`;
  parent.append(room);
  const face = doc.createElement('img');
  face.className = 'av-keeper';
  face.dataset['cityPortrait'] = '';
  face.alt = '';
  face.onerror = () => { face.hidden = true; };
  face.onload = () => { face.hidden = false; };
  face.src = keeper;
  parent.append(face);
}

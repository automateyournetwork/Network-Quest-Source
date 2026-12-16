// Copyright 2026 John Capobianco. Code Apache-2.0. Original engravings CC BY 4.0.
import keeper from './canopy-switchmaster.svg?url';

const namespace = 'http://www.w3.org/2000/svg';

/** Three enamel leaves hang from the same arch as the regulator. The pan
 * chains hang level in both hearings, giving away neither election. */
export function courtArtwork(parent: HTMLElement) {
  const doc = parent.ownerDocument;
  const room = doc.createElementNS(namespace, 'svg');
  room.setAttribute('class', 'court-print');
  room.setAttribute('viewBox', '0 0 1200 540');
  room.setAttribute('preserveAspectRatio', 'none');
  room.setAttribute('aria-hidden', 'true');
  parent.append(room);
  const hourMarks = Array.from({ length: 60 }, (_, i) =>
    '<path d="M0 -36 V-' + (i % 5 ? 33 : 29) + '" transform="rotate(' + i * 6 + ')" stroke-width="' + (i % 5 ? 1 : 3) + '"/>'
  ).join('');
  const hangers = [210, 600, 990].map(x =>
    '<g transform="translate(' + x + ' 0)"><use href="#ct-eye" x="-92"/><use href="#ct-eye" x="92"/></g>'
  ).join('');
  room.innerHTML = `<defs>
    <linearGradient id="ct-iron">
      <stop stop-color="#051019"/><stop offset=".15" stop-color="#24464c"/><stop offset=".29" stop-color="#487275"/>
      <stop offset=".37" stop-color="#1b373f"/><stop offset=".75" stop-color="#0d1b25"/><stop offset=".94" stop-color="#29454b"/><stop offset="1" stop-color="#12181d"/>
    </linearGradient>
    <linearGradient id="ct-gold">
      <stop stop-color="#71401e"/><stop offset=".18" stop-color="#bd6b34"/><stop offset=".32" stop-color="#ffdb84"/>
      <stop offset=".44" stop-color="#f5a554"/><stop offset=".67" stop-color="#813e24"/><stop offset=".87" stop-color="#eea147"/><stop offset="1" stop-color="#763c23"/>
    </linearGradient>
    <linearGradient id="ct-edge" x2="0" y2="1">
      <stop stop-color="#ffeb9c"/><stop offset=".16" stop-color="#da863d"/><stop offset=".5" stop-color="#854324"/>
      <stop offset=".8" stop-color="#c16931"/><stop offset="1" stop-color="#462819"/>
    </linearGradient>
    <linearGradient id="ct-floor" x2="0" y2="1">
      <stop stop-color="#23373a"/><stop offset=".1" stop-color="#975a39"/><stop offset=".48" stop-color="#664335"/>
      <stop offset="1" stop-color="#102833"/>
    </linearGradient>
    <radialGradient id="ct-beam">
      <stop stop-color="#fff7b2" stop-opacity=".9"/><stop offset=".27" stop-color="#ffc355" stop-opacity=".45"/>
      <stop offset="1" stop-color="#ff9a28" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="ct-glass" cx=".37" cy=".37" r=".72">
      <stop stop-color="#fffcec"/><stop offset=".36" stop-color="#ffe996"/><stop offset=".8" stop-color="#df8a3b"/><stop offset="1" stop-color="#88391f"/>
    </radialGradient>
    <radialGradient id="ct-glaze" cx=".48" cy=".25" r=".64">
      <stop stop-color="#91cfb1"/><stop offset=".34" stop-color="#3e8981"/><stop offset=".75" stop-color="#13515b"/><stop offset="1" stop-color="#132832"/>
    </radialGradient>
    <radialGradient id="ct-vignette">
      <stop offset=".22" stop-color="#061920" stop-opacity=".08"/><stop offset="1" stop-color="#061920" stop-opacity=".73"/>
    </radialGradient>
    <pattern id="ct-rivets" patternUnits="userSpaceOnUse" width="33" height="14">
      <circle cx="8" cy="7" r="4" fill="#091822"/><circle cx="8" cy="6" r="3" fill="url(#ct-edge)"/>
    </pattern>
    <pattern id="ct-cross" width="64" height="50" patternUnits="userSpaceOnUse">
      <path d="M0 0 32 50 64 0M0 50 32 0 64 50" fill="none" stroke="#0d2329" stroke-width="6"/>
      <path d="M0 0 32 50 64 0" fill="none" stroke="#914e2a" stroke-width="1.5"/>
    </pattern>
    <g id="ct-bolt" stroke="#2c201a" stroke-width="2">
      <path d="M-5 -6h10l3 6-3 6H-5L-8 0Z" fill="url(#ct-edge)"/><path d="M-3 3 3 -3"/>
    </g>
    <g id="ct-eye" stroke="#221912" stroke-width="2">
      <path d="M-3 88V151H3V88" fill="url(#ct-gold)"/>
      <circle cy="90" r="10" fill="url(#ct-edge)"/><use href="#ct-bolt" y="90"/>
      <rect x="-9" y="116" width="18" height="14" rx="4" fill="url(#ct-edge)"/>
      <circle cy="144" r="11" fill="none" stroke="#b77237" stroke-width="5"/>
    </g>
    <g id="ct-shoot" stroke="#10252b" stroke-width="2.5">
      <path d="M0 0 Q9 -32 29 -54Q43 -73 43 -100 L16 -85Q-2 -71 -1 -37Z" fill="url(#ct-glaze)"/>
      <path d="M-1 -14 Q8 -55 37 -90M10 -55 9 -68 M5 -38 22 -57" fill="none" stroke="#ebb164" stroke-width="2"/>
    </g>
    <g id="ct-bay" stroke-linejoin="round">
      <path d="M0 335V0H565Q281 16 112 259L63 328Z" fill="#0d242c" stroke="#071720" stroke-width="8"/>
      <path d="M0 262 C101 111 265 12 453 0M8 310 Q178 41 559 0" fill="none" stroke="#9b663b" stroke-width="4"/>
      <path d="M69 258 45 0H0V474H69V391L119 346V301" stroke="#091820" stroke-width="7" fill="url(#ct-iron)"/>
      <path d="M21 39V335 M38 39V335" stroke="#af6732" stroke-width="3"/>
      <path d="M0 25H74V47H0 M0 208H74V231H0 M0 329H90V371H0" stroke="#111b1e" stroke-width="5" fill="url(#ct-gold)"/>
      <use href="#ct-bolt" x="23" y="36"/><use href="#ct-bolt" x="54" y="36"/>
      <use href="#ct-bolt" x="23" y="220"/><use href="#ct-bolt" x="54" y="220"/>
      <use href="#ct-bolt" x="24" y="348"/><use href="#ct-bolt" x="64" y="348"/>
      <path d="M0 360H45L104 402 148 519V550H0" fill="#102832" stroke="#08171d" stroke-width="8"/>
      <path d="M0 382H43L87 415 127 518H13" fill="none" stroke="#955f38" stroke-width="4"/>
      <path d="M74 311H126" stroke="#050e14" stroke-width="13"/>
      <g transform="translate(115 250)">
        <circle r="112" fill="url(#ct-beam)"/>
        <path d="M0 -49V55" stroke="#48281b" stroke-width="7"/>
        <path d="M-24 -19H24L18 18H-18Z" fill="url(#ct-glass)" stroke="#562b19" stroke-width="4"/>
        <path d="M-28 -17 0 -39 28 -17Z M-22 18H22L13 29H-13Z" fill="url(#ct-gold)" stroke="#3c251b" stroke-width="3"/>
        <path d="M-11 -16V18M11 -16V18" stroke="#8a472a" stroke-width="2"/>
        <path d="M-5 -12V11" stroke="#fff7d6" stroke-width="4"/>
      </g>
      <path d="M356 289 C196 280 245 127 65 100M203 147Q198 73 336 44" stroke="#10242b" stroke-width="17" fill="none"/>
      <path d="M356 286 C196 277 245 124 65 97M203 144Q198 70 336 41" stroke="#a36e3e" stroke-width="3" fill="none"/>
      <g class="court-tracery">
        <use href="#ct-shoot" transform="translate(260 233) rotate(-88)"/>
        <use href="#ct-shoot" transform="translate(245 217) rotate(-45)"/>
        <use href="#ct-shoot" transform="translate(289 263) rotate(-105) scale(.8)"/>
        <use href="#ct-shoot" transform="translate(303 272) rotate(22) scale(.69)"/>
        <use href="#ct-shoot" transform="translate(349 287) rotate(-7) scale(.97)"/>
        <use href="#ct-shoot" transform="translate(151 115) rotate(-64)"/>
        <use href="#ct-shoot" transform="translate(379 76) rotate(35) scale(.86)"/>
        <use href="#ct-shoot" transform="translate(381 78) rotate(62) scale(.86)"/>
      </g>
    </g>
    <g id="ct-pan" stroke-linejoin="round">
      <use href="#ct-eye" transform="translate(0 -97) scale(.55 1)"/>
      <path d="M0 0 -59 70 M0 0 59 70 M0 0V70" stroke="#241b18" stroke-width="6" fill="none"/>
      <path d="M0 0 -59 70 M0 0 59 70 M0 0V70" stroke="#ffd681" stroke-width="2.5" fill="none"/>
      <path d="M-61 69Q0 130 61 69Z" stroke="#391f17" stroke-width="3" fill="url(#ct-gold)"/>
      <ellipse cy="67" rx="63" ry="8" fill="#603621" stroke="#120f15" stroke-width="4"/>
      <ellipse cy="68" rx="64" ry="7" fill="none" stroke="#f6bd63" stroke-width="3"/>
      <path d="M-42 83Q0 106 42 83" stroke="#6a391f" stroke-width="3" fill="none"/>
      <circle cy="89" r="8" fill="url(#ct-glass)" stroke="#502e20" stroke-width="3"/>
      <use href="#ct-bolt"/>
    </g>
    <g id="ct-baluster">
      <path d="M0 331Q50 364 96 306T209 270M65 333Q71 249 0 221" fill="none" stroke="#0b1b21" stroke-width="15"/>
      <path d="M0 330Q50 362 96 304T209 268M65 332Q71 248 0 220" fill="none" stroke="#b66c35" stroke-width="3"/>
      <use href="#ct-shoot" transform="translate(67 325) scale(.66)"/>
      <use href="#ct-shoot" transform="translate(67 322) rotate(-62) scale(.73)"/>
    </g>
  </defs>
  <rect width="1200" height="540" fill="url(#ct-vignette)"/>
  <rect y="345" width="1200" height="195" fill="url(#ct-floor)"/>
  <path d="M0 352H1200M0 372H1200M0 397H1200M0 429H1200M0 470H1200M0 519H1200" stroke="#241d20" stroke-width="4"/>
  <path d="M0 354H1200M0 374H1200M0 399H1200M0 431H1200M0 472H1200" stroke="#bf8658" stroke-width="1.5"/>
  <path d="M295 346 97 540M410 346 268 540M790 346 932 540M905 346 1103 540M550 346 511 540M650 346 689 540"
    stroke="#341f19" stroke-width="4"/>
  <ellipse cx="600" cy="422" rx="407" ry="42" fill="#251e1c" stroke="#ae7442" stroke-width="4"/>
  <ellipse cx="600" cy="417" rx="389" ry="35" fill="#143334" stroke="#f2c379" stroke-dasharray="4 9" stroke-width="3"/>
  <path d="M0 291H1200V351H0Z" fill="url(#ct-cross)" stroke="#101d26" stroke-width="9"/>
  <path d="M0 342H1200M0 287H1200" stroke="#ba7337" stroke-width="4"/>
  <use href="#ct-bay"/>
  <use href="#ct-bay" transform="translate(1200 0) scale(-1 1)"/>
  <use href="#ct-baluster" transform="translate(600 0)"/>
  <use href="#ct-baluster" transform="translate(600 0) scale(-1 1)"/>
  <path d="M0 72H1200V94H0Z" fill="#102a33" stroke="#07121b" stroke-width="8"/>
  <path d="M0 71H1200M0 95H1200" stroke="#ac6e3e" stroke-width="3"/>
  <rect y="72" width="1200" height="18" fill="url(#ct-rivets)"/>
  ${hangers}
  <g transform="translate(600 71)">
    <circle r="84" fill="url(#ct-beam)"/>
    <circle r="55" fill="url(#ct-gold)" stroke="#10161e" stroke-width="6"/>
    <circle r="45" fill="#11303c" stroke="#774131" stroke-width="3"/>
    <circle r="39" fill="url(#ct-glass)" stroke="#ebaf62" stroke-width="2"/>
    <g stroke="#482815" stroke-width="3">${hourMarks}
      <path d="M-19 -13 0 0 11 -26" stroke-linecap="round" fill="none" stroke-width="5"/>
    </g>
    <circle r="5" fill="url(#ct-edge)" stroke="#482815" stroke-width="2"/>
    <path d="M-12 16H12M-5 20H5" stroke="#85401d" stroke-width="2"/>
  </g>
  <g stroke-linejoin="round" transform="translate(600 247)">
    <ellipse cy="147" rx="217" ry="25" fill="#0a121a" opacity=".73"/>
    <path d="M-169 123H169L184 144Q0 183 -184 144Z" fill="url(#ct-iron)" stroke="#0c1822" stroke-width="6"/>
    <path d="M-176 141Q0 177 176 141" stroke="#d18d4c" stroke-width="4" fill="none"/>
    <ellipse cy="121" rx="168" ry="19" fill="#132832" stroke="#d89043" stroke-width="5"/>
    <ellipse cy="121" rx="127" ry="12" fill="url(#ct-edge)" stroke="#67361a" stroke-width="3"/>
    <path d="M-84 120C-22 113 -26 77 -20 18L-2 -16 20 18C26 77 22 113 84 120Z" fill="url(#ct-gold)" stroke="#392317" stroke-width="5"/>
    <path d="M-61 108H61L75 122H-75Z M-31 38H31L27 49H-27Z" fill="url(#ct-edge)" stroke="#432517" stroke-width="3"/>
    <path d="M0 120 0 72C0 42 -137 66 -137 100C-137 117 -108 113 -117 98M0 72C0 42 137 66 137 100C137 117 108 113 117 98"
      stroke="#311d14" stroke-width="14" fill="none"/>
    <path d="M0 120 0 72C0 42 -137 66 -137 100C-137 117 -108 113 -117 98M0 72C0 42 137 66 137 100C137 117 108 113 117 98"
      stroke="#e9a355" stroke-width="6" fill="none"/>
    <path d="M-173 10Q-97 -14 0 -7Q97 -14 173 10L170 22Q70 13 0 23Q-70 13 -170 22Z"
      fill="url(#ct-edge)" stroke="#381d12" stroke-width="5"/>
    <path d="M-163 13Q-91 -1 0 5Q91 -1 163 13" stroke="#ffda83" stroke-width="2" fill="none"/>
    <circle cy="6" r="31" fill="url(#ct-gold)" stroke="#401f19" stroke-width="4"/>
    <circle cy="6" r="22" fill="url(#ct-glaze)" stroke="#151a1f" stroke-width="4"/>
    <path d="M0 -10 8 6 0 21 -8 6Z" fill="url(#ct-glass)" stroke="#482916" stroke-width="2"/>
    <use href="#ct-pan" x="-166" y="13"/><use href="#ct-pan" x="166" y="13"/>
    <use href="#ct-bolt" x="-83" y="7"/><use href="#ct-bolt" x="83" y="7"/>
    <use href="#ct-bolt" x="-127" y="143"/><use href="#ct-bolt" x="127" y="143"/>
  </g>
  <g class="court-tracery">
    <ellipse cx="198" cy="403" rx="135" ry="26" fill="url(#ct-beam)"/>
    <ellipse cx="1002" cy="403" rx="135" ry="26" fill="url(#ct-beam)"/>
    <ellipse cx="836" cy="412" rx="85" ry="15" fill="#091721" opacity=".8"/>
  </g>`;
  const window = doc.createElement('img');
  window.className = 'court-keeper';
  window.alt = '';
  window.onerror = () => window.remove();
  window.src = keeper;
  parent.append(window);
}

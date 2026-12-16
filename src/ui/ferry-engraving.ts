// Copyright 2026 John Capobianco. Code Apache-2.0. Original engravings CC BY 4.0.
import type { Ferry } from '../state/ferry';
import portrait from './chainwright.svg?url&no-inline';

const ns = 'http://www.w3.org/2000/svg';
function svg(doc: Document, view: string, name: string) {
  const el = doc.createElementNS(ns,'svg');
  el.setAttribute('class',name);
  el.setAttribute('viewBox',view);
  el.setAttribute('aria-hidden','true');
  return el;
}
const copies = (count: number, draw: (i: number) => string) => Array.from({length:count},(_,i) => draw(i)).join('');

/** The unwound face on a fresh ticket carries no measurement. */
export function meter(doc: Document) {
  const drawing = svg(doc,'0 0 560 174','ferry-sketch');
  drawing.innerHTML = `<defs>
    <g id="ft-roller" fill="#ebbd71" stroke="#49271b" stroke-width="3">
      <circle r="49"/><circle r="40" fill="#913c1d"/><circle r="31" fill="#ffefc6"/>
      ${copies(8,i => '<path d="M0 9V30" transform="rotate('+(i*45)+')"/>')}
      <circle r="13" fill="#77331f"/><circle r="6" fill="#ffd68c"/>
    </g></defs>
    <g fill="none" stroke="#5a301f" stroke-linecap="round" stroke-width="3">
      <path d="M4 145H546M4 149H546M24 140Q58 124 93 126H479l37 11"/>
      <path d="M11 56H181Q277 56 307 111H448M11 91H192Q249 91 252 65H455" stroke-width="7"/>
      <path d="M11 56H181Q277 56 307 111H448M11 91H192Q249 91 252 65H455" stroke="#ffedb8" stroke-dasharray="5 5" stroke-width="2"/>
      <path d="M99 117V24l37-10 19 102M357 115V21l39 4 12 87" fill="#c89151"/>
      <use href="#ft-roller" x="124" y="74"/><use href="#ft-roller" x="373" y="74"/>
      <path d="M206 120V72a44 44 0 1 1 88 0v48Z" fill="#2a5956"/>
      <circle cx="250" cy="74" r="34" fill="#fff3c8"/><path d="M250 83V53M232 50l3 5m30-1 3-5"/>
      <path d="M443 64h84v61h-84Z" fill="#ffe4a1"/><path d="M443 64l42 32 42-32M443 125l34-35m17-1 33 36"/>
      <circle cx="485" cy="92" r="10" fill="#913c1d"/>
    </g>
    <g text-anchor="middle" font-family="Georgia,serif" font-size="17" font-weight="bold" fill="#522719">
      <text x="124" y="168">m1</text><text x="373" y="168">m2</text><text x="250" y="168">Po7</text><text x="485" y="168">Desk</text>
    </g>`;
  return drawing;
}

const iron = 'url(#ft-iron)', brass = 'url(#ft-brass)';
const parts = `<defs>
  <linearGradient id="ft-iron">
    <stop stop-color="#122027"/><stop offset=".14" stop-color="#2f535b"/><stop offset=".31" stop-color="#4e8484"/>
    <stop offset=".4" stop-color="#24565b"/><stop offset=".72" stop-color="#0f252d"/><stop offset=".95" stop-color="#193d48"/><stop offset="1" stop-color="#122029"/>
  </linearGradient>
  <linearGradient id="ft-brass">
    <stop stop-color="#743621"/><stop offset=".22" stop-color="#f1a253"/><stop offset=".33" stop-color="#ffdc8a"/>
    <stop offset=".5" stop-color="#cc7030"/><stop offset=".8" stop-color="#762f1b"/><stop offset="1" stop-color="#dca161"/>
  </linearGradient>
  <linearGradient id="ft-water" x2="0" y2="1">
    <stop stop-color="#428080"/><stop offset=".35" stop-color="#1f525a"/><stop offset="1" stop-color="#071e2b"/>
  </linearGradient>
  <linearGradient id="ft-deck" x2=".04" y2="1">
    <stop stop-color="#5c372c"/><stop offset=".41" stop-color="#b87849"/><stop offset=".93" stop-color="#543527"/>
  </linearGradient>
  <radialGradient id="ft-glow">
    <stop stop-color="#fff7b4"/><stop offset=".22" stop-color="#ffb24a" stop-opacity=".8"/>
    <stop offset=".5" stop-color="#fe8f33" stop-opacity=".24"/><stop offset="1" stop-color="#fc8c24" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="ft-bolt" cx=".31" cy=".26" r=".72">
    <stop stop-color="#fff4ca"/><stop offset=".3" stop-color="#ffc468"/><stop offset="1" stop-color="#7e361e"/>
  </radialGradient>
  <g id="ft-pier" stroke="#12202a" stroke-width="3">
    <path d="M-30 320L-21 242V0H21V242L30 320Z" fill="${iron}"/>
    ${copies(4,i => `<g transform="translate(0 ${55+i*72})">
      <rect x="-26" y="-8" width="52" height="19" rx="4" fill="${brass}"/>
      <circle r="5" cx="-14" fill="url(#ft-bolt)"/><circle r="5" cx="14" fill="url(#ft-bolt)"/></g>`)}
    <path d="M-33 318H33l9 16-5 8h-74l-5-8Z" fill="${brass}"/>
  </g>
  <g id="ft-bulb">
    <circle r="74" fill="url(#ft-glow)"/>
    <g stroke="#532c21" stroke-width="2">
      <path d="M-20-18l15-9v-7H5v7l15 9Z" fill="${brass}"/>
      <rect x="-15" y="-17" width="30" height="39" rx="11" fill="#fff6bd"/>
      <path d="M-14 22H14L7 27H-7Z" fill="${brass}"/>
      <path d="M-10-16V21M10-16V21M-15 6H15" fill="none"/>
    </g>
  </g>
  <g id="ft-loop" stroke-linejoin="round" fill="none">
    <rect x="-14" y="-7" width="28" height="14" rx="7" stroke="#111e22" stroke-width="9"/>
    <rect x="-14" y="-7" width="28" height="14" rx="7" stroke="#c17a3c" stroke-width="5"/>
    <path d="M-8-8H7" stroke="#ffdf94" stroke-width="2"/>
    <path d="M6 0H32" stroke="#1d2124" stroke-width="12"/><path d="M6 0H32" stroke="#b35b2e" stroke-width="6"/>
    <path d="M9-2H28" stroke="#efb66e" stroke-width="2"/>
  </g>
  <g id="ft-drum" stroke-linejoin="round" stroke="#14212a" stroke-width="4">
    <ellipse cy="105" rx="116" ry="17" fill="#101821" opacity=".58" stroke="none"/>
    <path d="M-91 81L-76 23H76L91 81l11 12-5 11h-194l-5-11Z" fill="${iron}"/>
    <path d="M-95 87H95M-91 102H91" stroke="#de974c" stroke-width="5"/>
    <rect x="-86" y="-31" width="172" height="66" rx="14" fill="${brass}"/>
    <circle r="79" fill="#322124"/><circle r="70" fill="#10505a" stroke="#d59b5c" stroke-width="6"/>
    ${copies(12,i => `<g transform="rotate(${i*30})">
      <path d="M-7 34V56l4 7H3l4-7V34Z" fill="${brass}" stroke-width="2"/>
      <circle cy="74" r="4" stroke-width="1.5" fill="url(#ft-bolt)"/></g>`)}
    <circle r="46" fill="#743622"/><circle r="39" fill="#0c272d" stroke="#ffc771" stroke-width="3"/>
  </g>
  <g id="ft-chains" class="ferry-detail">${copies(12,i=>'<use href="#ft-loop" x="'+(i*38)+'"/>')}</g>
  <g id="ft-bracket" stroke="#121e27" stroke-width="4">
    <path d="M27 66V189l92-119H85l-34 49V66Z" fill="${iron}"/>
    <path d="M30 173l77-100" stroke="#98603b" stroke-width="3"/>
    <path d="M44 88H123V123" fill="none" stroke="#261f20" stroke-width="6"/>
    <use href="#ft-bulb" x="123" y="151"/>
  </g>
  <g id="ft-warehouse" fill="#16363f">
    <path d="M0 91V26L46 6V23L94 2V24L141 7V91Z"/>
    <path d="M24 20V-21H39V12M103 25V-7H117V21"/>
    ${copies(8,i=>'<rect x="'+(i*17+6)+'" y="44" width="9" height="20" fill="'+(i%3?'#3f6063':'#ffb856')+'"/>')}
  </g>
</defs>`;

const quay = `<g class="ferry-detail">
  <g opacity=".74">
    ${copies(5,i => '<use href="#ft-warehouse" x="'+(48+i*241)+'" y="'+(112+i%2*19)+'"/>')}
    <path d="M0 196H1200V224H0Z" fill="#17323d"/>
    ${copies(32,i=>'<path d="M'+(i*38)+' 200v36" stroke="#102631" stroke-width="9"/>')}
  </g>
</g>
<path d="M0 215H1200V376H0Z" fill="url(#ft-water)"/>
<g class="ferry-detail" stroke-linecap="round">
  ${copies(104,i=>`<path d="M${(i*83)%1197} ${(i*67)%126+222}h${7+i*17%46}" stroke="${['#589b96','#96cbb6','#0d2735','#447677'][i%4]}" stroke-width="${1+i%4}" opacity=".56"/>`)}
  ${copies(31,i=>`<path d="M${(i%2?118:1054)+((i*13)%38-19)} ${226+4*i}h${(i*16)%33}" stroke="#fbbe67" stroke-width="2" opacity=".64"/>`)}
</g>
<g stroke="#0c1b24" stroke-linejoin="round">
  <path d="M0 311H1200" stroke-width="14"/>
  <path d="M0 307H1200" stroke-width="4" stroke="#bd6c35"/>
  ${copies(15,i=>'<path d="M'+(i*90-25)+' 311v66" stroke-width="12"/>')}
  <path d="M0 336H1200V531H0Z" fill="url(#ft-deck)" stroke-width="6"/>
  <g class="ferry-detail" opacity=".78">
    ${copies(9,i=>`<path d="M0 ${337+i*23}H1200" stroke-width="3"/>
      <path d="M0 ${339+i*23}H1200" stroke="#ecad72"/>
      ${copies(4,j=>`<path d="M${(i%3)*92+j*359} ${338+i*23}v21" stroke-width="3"/>
        <circle cx="${(i%3)*92+j*359+9}" cy="${349+i*23}" r="3.5" fill="url(#ft-bolt)"/>`)}`)}
    ${copies(92,i=>'<path d="M'+(i*53%1190)+' '+(343+i*29%170)+' l'+(16+i*41%136)+' 1" stroke="#582f24" opacity=".62"/>')}
  </g>
  <path d="M0 508H1200V540H0Z" fill="#122c35" stroke-width="4"/>
  <path d="M0 512H1200M0 535H1200" stroke="#c58747" stroke-width="3"/>
  ${copies(27,i=>'<circle cx="'+(i*46)+'" cy="523" r="5.5" fill="url(#ft-bolt)" stroke-width="2"/>')}
  <path d="M-10 8H1210V71H-10Z" fill="#0d282b" opacity=".87"/>
  ${copies(13,i=>'<path d="M'+(i*96)+' 10l48 54 48-54" fill="none" stroke-width="9"/>')}
  <path d="M0 65H1200" stroke-width="15"/><path d="M0 66H1200" stroke-width="5" stroke="#be7437"/>
  ${copies(26,i=>'<circle cx="'+(i*48+24)+'" cy="67" r="4.5" fill="url(#ft-bolt)" stroke-width="2"/>')}
  <path d="M0 85Q204 217 349 74M865 73Q1047 196 1200 81" fill="none" stroke-width="7"/>
  <use href="#ft-pier" x="32" y="11"/><use href="#ft-pier" x="1168" y="11"/>
  <use href="#ft-bracket"/><use href="#ft-bracket" transform="translate(1200) scale(-1 1)"/>
  <g transform="translate(45 260) rotate(-4)">
    <path d="M0 0H449" stroke-width="11"/><use href="#ft-chains"/>
  </g>
  <g transform="translate(1155 260) scale(-1 1) rotate(-4)">
    <path d="M0 0H449" stroke-width="11"/><use href="#ft-chains"/>
  </g>
</g>`;

const hardware = `<g stroke="#10202a" stroke-linejoin="round" stroke-width="4">
  <ellipse cx="600" cy="368" rx="265" ry="23" fill="#111a23" opacity=".64" stroke="none"/>
  <path d="M386 355V190L504 128H696L814 190V355Z" fill="${iron}"/>
  <path d="M400 200L513 140H687L800 200" fill="none" stroke="#dd9453" stroke-width="7"/>
  ${copies(6,i=>'<rect x="'+(510+33*i)+'" y="146" width="13" height="215" rx="6" fill="'+brass+'"/>')}
  <path d="M516 352L490 270L496 159L542 109H658L704 159L710 270L684 352Z" fill="${iron}"/>
  <g stroke="#cf7b38" stroke-width="4">
    <circle cx="600" cy="213" r="97" fill="#431e1e"/><circle cx="600" cy="213" r="83" fill="#fbe7bd"/>
  </g>
  ${copies(16,i=>'<circle transform="translate(600 213) rotate('+(i*22.5)+')" cy="-90" r="4" fill="url(#ft-bolt)" stroke-width="1"/>')}
  ${copies(21,i=>'<path transform="translate(600 218) rotate('+(i*6.5-65)+')" d="M0-77V-'+(i%5?71:64)+'" stroke-width="'+(i%5?2:5)+'"/>')}
  <path d="M600 225V159" stroke-width="7" stroke-linecap="round" stroke="#9e341b" data-ferry-arm="" visibility="hidden"/>
  <circle cx="600" cy="218" r="12" fill="url(#ft-bolt)"/>
  <rect x="507" y="238" width="186" height="66" rx="10" fill="#0c252c" stroke="#d5944e"/>
  <rect x="521" y="77" width="158" height="44" rx="7" fill="#102a30" stroke="#d7924b"/>
  <path d="M471 318H729L715 368H485Z" fill="#0d2429" stroke="#bc6c33"/>
  <path d="M494 323H707" stroke="#f2b461" stroke-width="3"/>
  <use href="#ft-drum" x="386" y="247"/><use href="#ft-drum" x="814" y="247"/>
  <g fill="${brass}">
    <path d="M350 176V135Q386 95 422 135V176Z"/><path d="M778 176V135Q814 95 850 135V176Z"/>
  </g>
  <g fill="#0d282b" stroke="#efb66e">
    <rect x="292" y="124" width="188" height="41" rx="6"/>
    <rect x="720" y="124" width="188" height="41" rx="6"/>
    <rect x="300" y="294" width="172" height="38" rx="6"/>
    <rect x="728" y="294" width="172" height="38" rx="6"/>
  </g>
  <ellipse cx="1042" cy="375" rx="80" ry="13" fill="#101924" opacity=".62" stroke="none"/>
  <path d="M978 361L991 342V258H1093V342L1106 361V373H978Z" fill="${iron}"/>
  <rect x="969" y="212" width="146" height="111" rx="14" fill="#132f34" stroke="#d6974c"/>
  <path d="M987 259H1097" stroke-width="12"/><path d="M985 255H1099" stroke="#f6c473" stroke-width="3"/>
  <path d="M983 354H1101M979 365H1105" stroke="#d89a52" stroke-width="5"/>
  <ellipse cx="183" cy="359" rx="96" ry="16" fill="#111b25" stroke="none" opacity=".67"/>
  <path d="M98 325H268V355H98Z" fill="${iron}"/><path d="M92 322H274V335H92Z" fill="${brass}"/>
  <g transform="translate(887 432) scale(1 .43)" fill="#135259" stroke="#d4994c">
    <circle r="69"/><circle r="57" stroke-width="2"/><path d="M-34 14L0-33L34 14Z"/>
    <g fill="url(#ft-bolt)"><circle cx="-34" cy="14" r="9"/><circle cy="-33" r="9"/><circle cx="34" cy="14" r="9"/></g>
  </g>
</g>
<g font-family="Georgia,serif" font-weight="bold" text-anchor="middle" fill="#fff0cb" font-size="20">
  <text x="600" y="108" font-size="30">Po7</text>
  <text x="386" y="256" font-size="31">m1</text><text x="814" y="256" font-size="31">m2</text>
  <text x="1042" y="244">DESK</text>
  <text x="386" y="151" data-ferry="0"/><text x="814" y="151" data-ferry="1"/>
  <text x="386" y="319" data-ferry="2"/><text x="814" y="319" data-ferry="3"/>
  <text x="600" y="265" data-ferry="4"/><text x="600" y="290" data-ferry="5"/>
  <text x="600" y="351" data-ferry="6"/><text x="1042" y="301" data-ferry="7" font-size="26"/>
</g>`;

/** Fixed paths only. Each moving indicator reads the current station stage.
 * All readings are also available through the native instrument and notebook. */
export function mooring(art: HTMLElement, station: Ferry) {
  const doc = art.ownerDocument;
  const dock = svg(doc,'0 0 1200 540','ferry-pier');
  dock.setAttribute('preserveAspectRatio','none');
  dock.innerHTML = parts + quay + hardware;
  const keeper = doc.createElement('img');
  keeper.className = 'ferry-keeper';
  keeper.alt = '';
  keeper.dataset['cityPortrait'] = '';
  keeper.onerror = () => { keeper.hidden = true; };
  keeper.onload = () => { keeper.hidden = false; };
  keeper.src = portrait;
  art.append(dock,keeper);
  const marks = dock.querySelectorAll('text[data-ferry]');
  const arm = dock.querySelector('[data-ferry-arm]')!;
  return () => {
    const w = station.reading, b = station.stage >= 2 ? w?.bundle : undefined;
    const readings = [
      ...(w ? w.members.map(m => m.carrier ? '● Carrier up' : '○ Carrier down') : ['Carrier ?','Carrier ?']),
      ...(w && b ? w.members.map(m => b.dataMembers.includes(m.linkId) ? '▶ Carrying' : '— Idle') : ['Data ?','Data ?']),
      b ? (b.operational ? '▲ Up' : '× Down') : 'Read Po7',
      (b ? b.nominalMbps : '—') + ' Mb/s',
      b ? 'Minimum ' + b.minimum : 'One port-channel',
      station.stage === 3 && w ? (w.receipts ? '◆ ' : '◇ ') + w.receipts + '/3' : '— / 3',
    ];
    marks.forEach((el,i) => {
      const label = readings[i]!;
      el.textContent = label;
      el.setAttribute('fill', /^[●▶▲◆]/.test(label) ? '#a7f4e4' : /^[○◇×—]/.test(label) ? '#ffcc82' : '#fff0cb');
    });
    arm.setAttribute('visibility',b ? 'visible' : 'hidden');
    if (b) arm.setAttribute('transform','rotate('+(b.nominalMbps*.65-65)+' 600 218)');
  };
}

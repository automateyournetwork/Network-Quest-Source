// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Only fixed engraving paths enter the SVG. Native controls and the text edition
// carry the same reading without depending on geometry, colour or animation.
const iron = 'url(#bell-iron)', brass = 'url(#bell-brass)', wood = 'url(#bell-wood)';
const pin = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="4" fill="${brass}" stroke="#392416" stroke-width="1.4"/>`;
const chuck = (x: number, y: number) => `<g transform="translate(${x} ${y})">
  <ellipse rx="36" ry="6" fill="#1b1615" stroke="none"/>
  <path d="M-33-2h66v-7H-33Z" fill="${brass}"/>
  <circle cy="-50" r="6" fill="${brass}"/>
  <path d="M-29-12Q-20-16-20-29Q-19-45 0-46Q19-45 20-29Q20-16 29-12Z" fill="${brass}"/>
  <path d="M-13-33q2-6 8-7M-25-15h48" stroke="#ffdf9f" fill="none"/>
  <path d="M-30-12h60v5h-60Z" fill="#9b522a"/>
</g>`;
function hatch(x: number) {
  return `<g transform="translate(${x} 0)">
    <path fill="#071b21" d="M-82 311V168a82 82 0 0 1 164 0v143Z"/>
    <path fill="${iron}" stroke="${brass}" stroke-width="6" d="M-77 313V169a77 77 0 0 1 154 0v144Z"/>
    <path fill="#0d3035" stroke="#917040" d="M-64 310V169a64 64 0 0 1 128 0v141Z"/>
    <path fill="none" stroke="#47817b" d="M-61 306V169a61 61 0 0 1 122 0v137M0 167v139"/>
    <rect x="-57" y="124" width="114" height="39" rx="6" fill="#10262c" stroke="#dca263"/>
    <circle cy="205" r="40" fill="${brass}"/><circle cy="205" r="33" fill="#0e282e"/>
    <circle class="brass-glass" cy="205" r="26" fill="url(#bell-glass)"/>
    <path d="M-22 204q1-16 23-19" fill="none" stroke="#dcf3e9" opacity=".55" stroke-width="4"/>
    <path d="M-27 205h54M0 178v54" stroke="#403623"/>
    <rect x="-48" y="256" width="96" height="17" rx="5" fill="${brass}"/>
    <path d="M-38 265h76" stroke="#1a1a17" stroke-width="6"/>
    ${[-70,70].flatMap(dx => [171,211,277].map(y => pin(dx,y))).join('')}
    ${[-50,50].map(dx => pin(dx,119)).join('')}
  </g>`;
}
function lantern(x: number) {
  return `<g transform="translate(${x} 0)">
    <path d="M-11-5v127h22v-127" fill="${iron}"/>
    <circle cy="165" r="122" fill="url(#bell-light)" stroke="none"/>
    <path fill="${brass}" d="M-37 139l20-23h34l20 23v8h-74Z"/>
    <path fill="#ffd17d" d="M-23 148h46l-7 46h-32Z"/>
    <path fill="#fff5be" d="M-13 151h26l-3 40h-20Z"/>
    <path d="M-7 148v46m14 0v-46m-28 25h42" stroke="#644329" fill="none"/>
    <path fill="${brass}" d="M-20 193h40v8h-40Z"/>
  </g>`;
}
export function exchangeHall(doc: Document) {
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 1280 530');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `
  <defs>
    <linearGradient id="bell-brass">
      <stop stop-color="#6a3723"/><stop offset=".24" stop-color="#d89245"/><stop offset=".4" stop-color="#ffdf94"/>
      <stop offset=".6" stop-color="#d0924e"/><stop offset=".85" stop-color="#844323"/><stop offset="1" stop-color="#ffbf64"/>
    </linearGradient>
    <linearGradient id="bell-iron">
      <stop stop-color="#0a1e25"/><stop offset=".18" stop-color="#397068"/><stop offset=".28" stop-color="#25464a"/>
      <stop offset=".8" stop-color="#162e36"/><stop offset="1" stop-color="#0b171d"/>
    </linearGradient>
    <linearGradient id="bell-wood" x2="0" y2="1">
      <stop stop-color="#c88649"/><stop offset=".45" stop-color="#7f3f23"/><stop offset="1" stop-color="#382320"/>
    </linearGradient>
    <radialGradient id="bell-light"><stop stop-color="#ffd679" stop-opacity=".95"/><stop offset="1" stop-color="#ff8f2e" stop-opacity="0"/></radialGradient>
    <radialGradient id="bell-glass" cx=".4" cy=".35"><stop stop-color="#45878b"/><stop offset=".7" stop-color="#15444a"/><stop offset="1" stop-color="#092228"/></radialGradient>
    <pattern id="bell-plank" width="255" height="58" patternUnits="userSpaceOnUse">
      <rect width="255" height="58" fill="#684438"/>
      <path d="M0 29h255M0 58h255M128 0v29M40 29v29" stroke="#301e1c" stroke-width="2"/>
      <path d="M0 2h255M0 31h255" stroke="#bb8255"/>
      <path d="M12 9q52-5 97-1m31 7q65 5 110-2M8 21h95m35 2q70 4 92-2M55 40h116m20-1h60M59 49q72 3 113-1m-144 1H5" stroke="#895b40" stroke-width="1.4" fill="none"/>
      <g fill="#402822"><circle cx="119" cy="15" r="2"/><circle cx="138" cy="15" r="2"/><circle cx="30" cy="44" r="2"/><circle cx="49" cy="44" r="2"/></g>
    </pattern>
    <linearGradient id="bell-deck" x2="0" y2="1">
      <stop stop-color="#081d24" stop-opacity=".85"/><stop offset=".6" stop-color="#ffb14a" stop-opacity=".1"/><stop offset="1" stop-color="#190f13" stop-opacity=".6"/>
    </linearGradient>
    <pattern id="bell-truss" width="100" height="45" patternUnits="userSpaceOnUse">
      <path d="M0 0l50 45L100 0" fill="none" stroke="#061d23" stroke-width="11"/>
      <path d="M0 0l50 45L100 0" fill="none" stroke="#416365" stroke-width="3"/>
    </pattern>
  </defs>
  <g stroke="#0d1c1e" stroke-linejoin="round" stroke-width="3">
    <path fill="url(#bell-plank)" d="M0 295h1280v235H0Z"/>
    <path fill="url(#bell-deck)" d="M0 295h1280v235H0Z"/>
    <path fill="url(#bell-iron)" d="M0 296l108 0L38 526h1204l-70-230H1280v234H0Z"/>
    <path stroke="#b97843" stroke-width="4" fill="none" d="M118 296L44 521h1192l-74-225"/>
    ${Array.from({length:25},(_,i)=>pin(48+i*49,522)).join('')}
    <path d="M0 0h1280v45H0Z" fill="url(#bell-truss)"/>
    <path d="M0 45h1280v12H0Z" fill="${iron}"/>
    <path d="M0 45h1280" stroke="#b89258"/>
    <g stroke="#0a181f" fill="none" stroke-width="7"><path d="M0 3Q135 161 352 48M615 39Q371 182 163 57M1280 0Q1172 165 871 45M1294 15Q1101 182 987 56"/></g>
    <path d="M151 312V94L294 70H986L1129 94V312" fill="#112934"/>
    <path d="M148 101L635 12L1132 101" fill="#193434" stroke="${brass}" stroke-width="8"/>
    <path d="M167 99H1113" stroke="#976138" stroke-width="6"/>
    ${[272,456,640,824,1008].map(hatch).join('')}
    ${[145,1135].map(x=>`<g transform="translate(${x} 0)">
      <path fill="${iron}" d="M-21 58H21V320l14 32h-70l14-32Z"/>
      ${[76,119,163,206,249,292].map(y => pin(0,y)).join('')}
      <path d="M-32 86h64v15h-64ZM-35 319h70v13h-70Z" fill="${brass}"/>
    </g>`).join('')}
    ${lantern(70)}${lantern(1210)}
    <path fill="${iron}" d="M184 284H1096L1136 315H144Z"/>
    <path d="M155 309H1125" stroke="${brass}" stroke-width="5"/>
    <ellipse cx="640" cy="443" rx="421" ry="28" fill="#050c13" opacity=".72"/>
    <path d="M256 355H1024V448H256Z" fill="${iron}" stroke-width="6"/>
    ${[272,510,770,1008].map(x=>`<path d="M${x-11} 362h22v71l7 17h-36l7-17Z" fill="${brass}"/>`).join('')}
    <path d="M224 355L274 305H1006L1056 355V373H224Z" fill="${wood}"/>
    <path d="M224 355H1056M237 364H1043" stroke="#e8b66d"/>
    ${[272,510,770,1008].map(x=>pin(x,366)).join('')}
    <path d="M298 432h180m62 0h200m62 0h180" stroke="#427575"/>
    ${[388,640,892].map(x=>`<path transform="translate(${x},431)" d="M-26 0h20l6-5 6 5h20M-9 0l9 7 9-7" stroke="#d09554" fill="none"/>`).join('')}
    ${[0,1,2].map(i => `<rect x="${300+i*256}" y="312" width="168" height="34" rx="18" fill="#20191a" opacity=".75"/>`).join('')}
    ${chuck(346,335)}${chuck(424,335)}
    <g transform="translate(640 327) rotate(-5)">
      <rect x="-64" y="-62" width="128" height="72" rx="6" fill="#deae6a"/>
      <path d="M-62 6L0-40L62 6" fill="#f6da9c" stroke="#966232"/>
      <path d="M-62-60H62L0-11Z" fill="#fff0bc" stroke="#855431"/>
      <circle cy="-20" r="13" fill="#a13e2a" stroke="#5d251c"/><path d="M-6-24L0-17L6-24" fill="none" stroke="#edaf66"/>
    </g>
    <g transform="translate(896 295)">
      <rect x="-58" y="26" width="116" height="15" rx="7" fill="${brass}"/>
      <circle r="44" fill="${brass}"/><circle r="36" fill="#f8dc9d"/>
      ${Array.from({length:12},(_,i)=>`<path transform="rotate(${i*30})" d="M0-32v6"/>`).join('')}
      <path d="M-14-13L0 0L19-18" stroke="#352314" stroke-width="4" fill="none"/>
      <circle r="4" fill="#bd4631"/>
    </g>
  </g>`;
  return svg;
}

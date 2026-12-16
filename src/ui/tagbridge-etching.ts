// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original reliefs for the C06 street and the carriage between its looms.
import portrait from './tag-weaver.svg?url&no-inline';
import type { CrossingResult } from '../domain/tagbridge';

function etch(host: HTMLElement, cls: string, box: string) {
  const svg = host.ownerDocument.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('class',cls);
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('viewBox',box);
  svg.setAttribute('fill','none');
  host.append(svg);
  return svg;
}
const repeat = (n:number, draw:(i:number) => string) => Array.from({length:n},(_,i) => draw(i)).join('');
const studs = (x:number,y:number,n:number,gap:number) => repeat(n,i =>
  `<circle cx="${x+i*gap}" cy="${y}" r="4" fill="#d89045" stroke="#372323" stroke-width="2"/>
    <circle cx="${x+i*gap-1}" cy="${y-1}" r="1.65" fill="#fff3a5" stroke="none"/>`);
const cable = (d:string,width:number) =>
  `<path d="${d}" stroke="#101722" stroke-width="${width+6}"/>
   <path d="${d}" stroke="url(#t-cord)" stroke-width="${width}"/>
   <path d="${d}" stroke="#ffdf91" stroke-width="2" transform="translate(0 -2)" opacity=".66"/>`;

function ironwork() {
  return `<defs>
    <linearGradient id="t-bronze"><stop stop-color="#753823"/><stop offset=".1" stop-color="#c76b34"/><stop offset=".26" stop-color="#ffc577"/><stop offset=".34" stop-color="#fff1ab"/><stop offset=".56" stop-color="#cc8140"/><stop offset=".93" stop-color="#783622"/><stop offset="1" stop-color="#bd6430"/></linearGradient>
    <linearGradient id="t-cord"><stop stop-color="#863421"/><stop offset=".35" stop-color="#d17540"/><stop offset=".5" stop-color="#f5bc74"/><stop offset=".6" stop-color="#b8643a"/><stop offset="1" stop-color="#693322"/></linearGradient>
    <linearGradient id="t-iron"><stop stop-color="#0d2532"/><stop offset=".14" stop-color="#24515c"/><stop offset=".2" stop-color="#648c83"/><stop offset=".27" stop-color="#386366"/><stop offset=".63" stop-color="#1b3944"/><stop offset=".86" stop-color="#091c2b"/><stop offset="1" stop-color="#2f5652"/></linearGradient>
    <linearGradient id="t-enamel" x1="0" y1="0" x2=".1" y2="1"><stop stop-color="#397574"/><stop offset=".24" stop-color="#1e5859"/><stop offset=".73" stop-color="#0d3439"/><stop offset="1" stop-color="#0b212d"/></linearGradient>
    <linearGradient id="t-deck" x1="0" y1="0" x2=".07" y2="1"><stop stop-color="#1c3636"/><stop offset=".36" stop-color="#705036"/><stop offset=".52" stop-color="#976239"/><stop offset=".74" stop-color="#703e26"/><stop offset="1" stop-color="#142635"/></linearGradient>
    <radialGradient id="t-pool"><stop stop-color="#ffcb79" stop-opacity=".8"/><stop offset=".45" stop-color="#ff9627" stop-opacity=".3"/><stop offset="1" stop-color="#cf5123" stop-opacity="0"/></radialGradient>
    <radialGradient id="t-lens" cx=".32" cy=".25" r=".8"><stop stop-color="#deffe4"/><stop offset=".28" stop-color="#9ce8d5"/><stop offset=".6" stop-color="#39a3a6"/><stop offset="1" stop-color="#134554"/></radialGradient>
    <g id="t-light" stroke="#1f151c" stroke-width="4">
      <circle cy="48" r="115" fill="url(#t-pool)" stroke="none"/>
      <path d="M0 -86V8" stroke="#2d2222" stroke-width="8"/>
      <path d="M-24 29L-18 72H18L24 29Z" fill="#ffb139"/>
      <path d="M-12 30L-9 72H9L12 30Z" fill="#fff6ae" stroke-width="2"/>
      <path d="M-17 5H17L30 28H-30ZM-22 71H22V80H-22Z" fill="url(#t-bronze)"/>
      <circle cy="84" r="6" fill="#eeae56"/>
    </g>
    <g id="t-column" stroke="#071821" stroke-width="4">
      <path d="M-30 -25V390H30V-25Z" fill="url(#t-iron)"/>
      <path d="M-28 104V309M12 104V309" stroke="#cc874d" stroke-width="4"/>
      <rect x="-37" y="300" width="74" height="28" rx="3" fill="url(#t-bronze)"/>
      <path d="M-30 342L-47 377V404H47V377L30 342Z" fill="url(#t-iron)"/>
      <rect x="-51" y="386" width="102" height="21" rx="3" fill="url(#t-cord)"/>${studs(-36,396,4,24)}
      <path d="M-41 56H41V115H-41Z" fill="#572a20"/><rect x="-35" y="63" width="70" height="42" rx="4" fill="url(#t-bronze)"/>
      <circle cy="84" r="13" fill="#2a504e"/><path d="M-9 84H9" stroke="#091927"/>
      <path d="M26 212L133 91H162L26 248Z" fill="url(#t-iron)"/>
      <path d="M34 218L136 104" stroke="#b57549" stroke-width="3"/>
    </g>
  </defs>`;
}

function apron() {
  return `<g stroke-linejoin="round" stroke="#10222b" stroke-width="4">
    <g class="tag-fine">
      ${cable('M-60 183Q356 -55 623 71Q880 192 1270 100',9)}
      <path d="M-30 173Q216 55 526 204T1240 132" stroke-width="7"/>
      <g opacity=".75" stroke="#152e39"><path d="M115 344V184L256 121L178 175H267L246 182H121L181 342M982 318L1038 178H925L914 173H1011L900 128L1048 166V328" stroke-width="8"/>
       <path d="M245 181V253M235 181V253M959 174V214M944 174V214"/>
       <rect x="222" y="253" width="35" height="26" fill="#1c3740"/><rect x="932" y="214" width="39" height="21" fill="#16313b"/></g>
    </g>
    <path d="M0 342H1200V560H0Z" fill="url(#t-deck)" stroke="none"/>
    <g class="tag-fine">
      ${repeat(19,i=>`<path d="M${30+64*i} 350L${-425+116*i} 565" stroke="#302326" stroke-width="3"/><path d="M${34+64*i} 350L${-417+116*i} 565" stroke="#d79c63" opacity=".42" stroke-width="2"/>`)}
      ${[368,417,482,557].map(y=>`<path d="M0 ${y}H1200" stroke="#3e2820"/><path d="M0 ${y+4}H1200" stroke="#de9753" opacity=".52" stroke-width="2"/>`).join('')}
    </g>
    <path d="M0 350H1200V376H0Z" fill="url(#t-enamel)"/>
    ${studs(0,363,25,50)}
    <path d="M0 306H1200" stroke-width="10"/>
    <path d="M0 304H1200" stroke="#c58346" stroke-width="4"/>
    ${repeat(22,i=>`<path d="M${23+i*55} 307V351" stroke-width="8"/>`)}
    <path d="M0 0V79H1200V0" fill="#0b2530" stroke="none" opacity=".65"/>
    ${repeat(12,i=>`<path d="M${i*100} 1l50 63 50 -63" stroke-width="16"/>`)}
    <path d="M0 69H1200V101H0Z" fill="url(#t-enamel)"/>
    <path d="M0 100H1200" stroke="#d79b59" stroke-width="3"/>${studs(14,85,34,36)}
    <use href="#t-column" x="41"/><use href="#t-column" transform="translate(1159 0) scale(-1 1)"/>
    <use href="#t-light" x="135" y="102"/><use href="#t-light" x="1065" y="102"/>
    ${cable('M984 100V230Q984 302 1073 289L1146 276',13)}
    <path d="M1087 232H1137V336H1087Z" fill="url(#t-bronze)"/><rect x="1097" y="246" width="30" height="64" fill="#102939"/>
    ${studs(1101,321,2,21)}
    <ellipse cx="137" cy="415" rx="188" ry="68" fill="url(#t-pool)" opacity=".65" stroke="none"/>
    <ellipse cx="1023" cy="423" rx="188" ry="80" fill="url(#t-pool)" opacity=".48" stroke="none"/>
  </g>`;
}

function clockwork() {
  return `<defs>
    <g id="t-wheel">
      <circle r="43" fill="#121c28"/>
      ${repeat(14,i=>`<path d="M-6 -42V-50H6V-42" transform="rotate(${i*360/14})" fill="#da944e" stroke-width="2"/>`)}
      <circle r="40" fill="url(#t-bronze)"/><circle r="31" fill="#0d303d"/>
      ${repeat(7,i=>`<path d="M0 0V-31" stroke="#c88441" stroke-width="5" transform="rotate(${i*360/7})"/>`)}
      <circle r="15" fill="url(#t-bronze)"/><path d="M-6 6L6 -6" stroke="#774022"/>
    </g>
    <g id="t-loom">
      <ellipse cx="87" cy="292" rx="84" ry="15" fill="#101b23" opacity=".78" stroke="none"/>
      <path d="M19 269L32 281H155L178 268V290H19Z" fill="url(#t-bronze)"/>
      <path d="M30 235H159L178 271H15Z" fill="url(#t-enamel)"/>
      <path d="M38 258V91L59 76H148L166 86V257Z" fill="url(#t-iron)"/>
      <path d="M148 76V257L166 252V86Z" fill="#0d2533"/>
      <path d="M32 97H149V239H32Z" fill="#4e2d24"/>
      ${repeat(10,i=>`<path d="M${42+i*11} 98V182" stroke="${i%2?'#ba7138':'#ffe095'}" stroke-width="5"/>`)}
      <path d="M23 105H46V229H23ZM126 105H151V231H126Z" fill="url(#t-iron)"/>
      <rect x="19" y="151" width="136" height="25" rx="4" fill="url(#t-bronze)"/>${studs(29,163,5,29)}
      <path d="M54 239L35 267H136L118 239Z" fill="#09303b"/>
      <path d="M46 261H121M63 251H107" stroke="#efb067" stroke-width="2.6"/>
      <use href="#t-wheel" x="78" y="208"/>
      <use href="#t-wheel" transform="translate(134 235) scale(.46)"/>
      <use href="#t-wheel" transform="translate(28 241) scale(.34)"/>
      <path d="M32 71V53Q77 -13 127 33L152 65V91H32Z" fill="url(#t-bronze)"/>
      <circle cx="87" cy="55" r="30" fill="#0e2c3b"/><circle cx="87" cy="55" r="21" fill="url(#t-lens)" stroke="#b26838"/>
      <ellipse cx="80" cy="45" rx="8" ry="4" fill="#fffbdf" stroke="none"/>
      <path d="M18 76H151L164 87V109L153 119H19L8 109V87Z" fill="url(#t-bronze)"/>
      <rect x="18" y="82" width="135" height="30" rx="5" stroke="#572e26" stroke-width="2" fill="#0d3945"/>
      ${studs(27,97,2,117)}
      <path d="M20 287H174" stroke="#d9a159" stroke-width="2"/>
      ${studs(35,281,5,31)}
    </g>
  </defs>
  <g stroke="#061d27" stroke-width="4" stroke-linejoin="round">
   <path d="M128 46Q308 178 488 46" stroke-width="8"/>
   <path d="M128 43Q308 175 488 43" stroke="#efa554" stroke-width="3"/>
   ${repeat(13,i=>`<path d="M${128+i*30} ${46+264*(i/12)*(1-i/12)}V179" stroke-width="3"/>`)}
   <path d="M117 181H511V224H117Z" fill="#122d38"/>
   ${repeat(11,i=>`<path d="M${144+i*30} 184l15 36 15 -36" stroke="#be783c" stroke-width="6"/>`)}
   <rect x="120" y="167" width="392" height="20" fill="url(#t-cord)"/>${studs(151,177,13,26)}
   <rect x="122" y="220" width="394" height="9" fill="#ecb678"/>
   <path d="M113 134H491M113 149H491" stroke="#0c232e" stroke-width="8"/>
   <path d="M113 133H491M113 148H491" stroke="#f5c782" stroke-width="3"/>
   <use href="#t-loom"/><use href="#t-loom" transform="translate(616 0) scale(-1 1)"/>
   <path d="M206 143L237 118H379L410 143L374 168H240Z" fill="url(#t-bronze)"/>
   <path d="M236 142L260 126H356L378 142L355 159H259Z" fill="url(#t-enamel)"/>
   <path d="M267 119L347 119L347 160H267Z" fill="#ffedc0" stroke-width="3"/>
   <path d="M267 120L307 147L347 120" stroke="#8a4c2c" stroke-width="3"/>
   <circle cx="307" cy="146" r="7" fill="#b7341d" stroke-width="2"/>
   <path d="M332 136L363 155L349 182L317 162L317 140Z" fill="url(#t-bronze)" stroke-width="3"/>
   <circle cx="325" cy="146" r="3" fill="#102a32" stroke="none"/>
   <path d="M333 151L353 163M329 158L345 168" stroke="#71371e" stroke-width="2"/>
   <path d="M266 227L266 250M348 227V250"/>
   <path d="M213 245H403L413 255V287H203V255Z" fill="url(#t-bronze)"/>
   <rect x="212" y="251" width="192" height="30" rx="4" fill="#0c3035" stroke="#572b17" stroke-width="2"/>
   ${studs(222,266,2,172)}
  </g>
  <g fill="#fff0cb" font-weight="bold" font-family="Georgia,serif" font-size="24" text-anchor="middle">
   <text x="86" y="106">WEST</text><text x="530" y="106">EAST</text>
   <text x="308" y="274" font-size="23">802.1Q</text>
  </g>`;
}

export function tagbridgeArtwork(host: HTMLElement) {
  const street = etch(host,'tag-apron','0 0 1200 560');
  street.setAttribute('preserveAspectRatio','none');
  street.innerHTML = ironwork() + apron();
  const figure = host.ownerDocument.createElement('img');
  figure.alt = '';
  figure.className = 'tag-weaver';
  figure.dataset['cityPortrait'] = '';
  figure.onerror = () => { figure.hidden = true; };
  figure.onload = () => { figure.hidden = false; };
  figure.src = portrait;
  host.append(figure);
  etch(host,'city-machine tag-looms','0 0 616 310').innerHTML = clockwork();
}

/** A miniature impression beside the textual reading. All digits on the punch
 * are taken from the observed wire. No glyph represents an inferred reply. */
export function impression(host: HTMLElement, draw: CrossingResult) {
  const svg = etch(host,'tag-impression','0 0 354 66');
  svg.innerHTML = `<g stroke="#442419" stroke-width="3">
    <path d="M2 7H93L107 33L93 59H2Z" fill="#fbe4ab"/><path d="M2 7L53 37L93 7" stroke-width="2"/>
    <g class="tag-landing"><path d="M254 7H337L352 33L337 59H254Z" fill="#fbe4ab"/><path d="M254 7L296 37L337 7" stroke-width="2"/></g>
    <path d="M107 33H254" stroke-width="7"/>
    <path d="M131 8H226L241 33L226 58H131L114 33Z" fill="url(#t-bronze)"/>
    <circle cx="132" cy="33" r="5" fill="#293a42"/><circle cx="223" cy="33" r="5" fill="#293a42"/>
    <path d="M139 13H217V53H139Z" fill="#112c35" stroke-width="2"/>
  </g>`;
  const label = svg.ownerDocument.createElementNS(svg.namespaceURI,'text');
  for (const [k,v] of Object.entries({x:'178',y:'41','text-anchor':'middle',fill:'#fff1cd','font-weight':'bold','font-size':'23'})) label.setAttribute(k,v);
  label.textContent = draw.span ? String(draw.span.vid ?? 'Plain') : 'None';
  svg.append(label);
  if (!draw.landing) svg.querySelector('.tag-landing')?.remove();
}

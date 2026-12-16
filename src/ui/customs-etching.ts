// Copyright 2026 John Capobianco. Code Apache-2.0. Original engravings CC BY 4.0.
// Decorative only. The HTML brass plates carry names, controls and all readings.
const cuts = (count: number, stamp: (i: number) => string) => Array.from({ length: count }, (_, i) => stamp(i)).join('');
const bolt = (x: number, y: number) => `<use href="#post-bolt" x="${x}" y="${y}"/>`;
const definitions = `
<defs>
  <linearGradient id="post-metal" x1="0" x2="0" y2="1">
    <stop stop-color="#6aa3a0"/><stop offset=".1" stop-color="#337274"/><stop offset=".31" stop-color="#215358"/>
    <stop offset=".83" stop-color="#10323a"/><stop offset="1" stop-color="#071d27"/>
  </linearGradient>
  <linearGradient id="post-brass">
    <stop stop-color="#7e3f20"/><stop offset=".25" stop-color="#de9647"/><stop offset=".36" stop-color="#ffdf8a"/>
    <stop offset=".56" stop-color="#ce8844"/><stop offset=".86" stop-color="#804423"/><stop offset="1" stop-color="#bb7041"/>
  </linearGradient>
  <linearGradient id="post-burnish" x2=".22" y2="1">
    <stop stop-color="#ffdd8a"/><stop offset=".2" stop-color="#be7433"/><stop offset=".48" stop-color="#954825"/>
    <stop offset=".55" stop-color="#784126"/><stop offset=".78" stop-color="#bd7b46"/><stop offset="1" stop-color="#5e3321"/>
  </linearGradient>
  <linearGradient id="post-iron">
    <stop stop-color="#091a21"/><stop offset=".35" stop-color="#628789"/><stop offset=".48" stop-color="#315361"/>
    <stop offset=".9" stop-color="#10242c"/><stop offset="1" stop-color="#345856"/>
  </linearGradient>
  <radialGradient id="post-glow"><stop stop-color="#fff5be"/><stop offset=".26" stop-color="#ffc257" stop-opacity=".67"/><stop offset="1" stop-color="#ffac4d" stop-opacity="0"/></radialGradient>
  <radialGradient id="post-glass" cx=".38" cy=".23">
    <stop stop-color="#cceddf"/><stop offset=".12" stop-color="#7ba8a7"/><stop offset=".5" stop-color="#29494e"/><stop offset="1" stop-color="#0c222a"/>
  </radialGradient>
  <pattern id="post-tiles" width="46" height="25" patternUnits="userSpaceOnUse">
    <rect width="46" height="25" fill="#1d4046"/><path stroke="#112d37" stroke-width="2" d="M0 0h46M23 0v25"/><path stroke="#3e5f5a" d="M2 3h19m6 0h15"/>
  </pattern>
  <g id="post-bolt" stroke-width="1.5">
    <circle cy="1.8" r="4.3" fill="#53321e"/><circle r="3.8" fill="#e1a350"/>
    <path stroke="#724429" d="M-1.8 1.8l3.6-3.6"/><path stroke="#fff3b8" d="M-2-2l2-1"/>
  </g>
  <g id="post-shoe"><ellipse cy="1" rx="33" ry="8" fill="#130b0b" opacity=".65" stroke="none"/><path d="M-25 0v-8q24-14 50 0v8q-25 10-50 0" fill="url(#post-brass)"/><ellipse cy="-9" rx="25" ry="5" fill="#183638"/></g>
  <g id="post-lantern">
    <path d="M0-185V-24" stroke="#0f1f27" stroke-width="8"/><path d="M-2-184V-24" stroke="#99532b" stroke-width="2"/>
    <path d="M-17 15h34l-2-36h-30Z" fill="#ffdb84"/>
    <path d="M-23-20q4-13 17-15v-8H6v8q12 3 17 15Zm5 36h36l-6 8h-24Z" fill="url(#post-brass)"/>
    <circle r="73" fill="url(#post-glow)" stroke="none"/>
    <path fill="none" stroke="#704726" d="M-18-17h36M-15 12h30M-8-17l2 29M8-17L6 12"/>
  </g>
</defs>`;

// The low-detail scene retains these three instruments and their contact shadows.
const plinth = `<ellipse cx="0" cy="332" rx="155" ry="27" fill="#201314" opacity=".7" stroke="none"/>
  <use href="#post-shoe" x="-89" y="333"/><use href="#post-shoe" x="89" y="333"/>
  <path d="M-116 309h232v16q-116 19-232 0Z" fill="url(#post-metal)"/>
  <path d="M-130 294l20-16h220l20 16v17q-130 17-260 0Z" fill="url(#post-burnish)"/>
  <path d="M-130 296q130 16 260 0" stroke="#ffe899" stroke-width="3" fill="none"/>
  <path d="M-130 302q130 16 260 0" stroke="#663522" stroke-width="2" fill="none"/>
  ${[-115,-87,-59,-31,31,59,87,115].map(x=>bolt(x,313-Math.round(x*x/1800))).join('')}`;

function gear(x: number, y: number, radius: number) {
  return `<g transform="translate(${x} ${y}) scale(${radius / 40})">
    <circle r="40" fill="#2a3031" stroke-width="8"/>
    <circle r="38" stroke="url(#post-brass)" fill="none" stroke-dasharray="9 6" stroke-width="11"/>
    <circle r="30" stroke="#f5b667" fill="none" stroke-width="5"/>
    ${cuts(6,i=>`<path d="M-4 0l1-28h6L4 0Z" fill="url(#post-brass)" transform="rotate(${60*i})"/>`)}
    <circle r="13" fill="url(#post-burnish)"/><path d="M-6-3l6-4 6 4v7l-6 4-6-4Z" fill="url(#post-iron)"/>
  </g>`;
}

const meter = `
  <path d="M-105 280q-67-23-29-100t42 58M85 255c67 32 81-88 38-84s-7 79-38 69" fill="none" stroke="#24191a" stroke-width="13"/>
  <path d="M-105 279q-67-23-29-100t42 58M85 254c67 32 81-88 38-84s-7 79-38 69" fill="none" stroke="#ae6939" stroke-width="5"/>
  <path d="M-113 293V175l27-16H83l28 16v118q-111 13-224 0Z" fill="url(#post-metal)"/>
  <path d="M-92 293V171H92v122m-191-36H97" fill="none" stroke="#bc8044"/>
  <path d="M-92 258v-68a92 92 0 0 1 184 0v68Z" fill="url(#post-brass)" stroke-width="5"/>
  <path d="M-79 245v-53a79 79 0 0 1 158 0v53Z" fill="#f2d79e"/>
  <g transform="translate(0 202)">
    <path fill="none" stroke="#925137" stroke-width="7" d="M-64 1a64 64 0 0 1 37-59"/>
    <path fill="none" stroke="#197471" stroke-width="7" d="M27-58a64 64 0 0 1 37 59"/>
    ${cuts(21,i=>`<path d="M0-66v${i%5===0?16:8}" transform="rotate(${-90+9*i})" stroke="#41251d" stroke-width="2.5"/>`)}
    <path class="post-needle" d="M-4 1L0-59 4 1Z" fill="#af3214" stroke="#6b2016"/>
    <circle r="10" fill="url(#post-burnish)"/><circle r="4" fill="#e0c78c"/>
    <path d="M-36 25h22l6-9 9 16 6-7h29" fill="none" stroke="#77412b"/>
  </g>
  ${[-82,82].map(x=>`<circle cx="${x}" cy="278" r="15" fill="url(#post-brass)"/><circle cx="${x}" cy="278" r="7" fill="#172027"/>`).join('')}
  ${cuts(5,i=>`<path stroke="#d3a75e" d="M${i*13-28} 271v18"/>`)}`;

const signal = `
  <path d="M-66 293v-25l40-17V133h52v118l40 17v25Z" fill="url(#post-iron)" stroke-width="5"/>
  <path d="M-70 281h140v11H-70ZM-39 245h78v10h-78Z" fill="url(#post-brass)"/>
  <path d="M-74 211q-41-87 1-103l19-31H54l19 31q42 16 1 103l-16 16H-58Z" fill="url(#post-metal)"/>
  <path d="M-95 115l27-29Q0 65 68 86l27 29Q0 89-95 115Z" fill="url(#post-brass)"/>
  <circle cy="159" r="72" fill="#112630" stroke-width="5"/>
  <circle cy="159" r="63" fill="url(#post-brass)"/>
  <circle cy="159" r="52" fill="url(#post-glass)" class="post-lens"/>
  <path class="post-unknown" stroke="#fff2cc" stroke-width="8" stroke-linecap="round" d="M-13 148q0-18 17-15t8 21l-10 10v5M2 184v1" fill="none"/>
  <path class="post-live" d="M-26 162L0 133l26 29H10v24h-20v-24Z" fill="#103133"/>
  <path class="post-dark" d="M-25 148h50v21h-50Z" fill="#302320"/>
  ${[-72,72].map(x=>bolt(x,122)+bolt(x,194)).join('')}`;

const letter = `
  <path d="M-100 291V99l25-26H75l25 26v192Z" fill="url(#post-metal)" stroke-width="6"/>
  <rect x="-92" y="101" width="184" height="72" rx="5" fill="#13262c"/>
  ${cuts(10,i=>`<rect x="${i*18-85}" y="99" width="8" height="83" rx="4" fill="url(#post-brass)" stroke-width="1.3"/>`)}
  <path fill="url(#post-burnish)" d="M-109 133h218v21h-218Z"/>
  ${[-92,-64,64,92].map(x=>bolt(x,143)).join('')}
  <rect x="-88" y="171" width="176" height="42" rx="12" fill="url(#post-brass)"/>
  <rect x="-77" y="182" width="154" height="20" rx="5" fill="#0b1f21"/>
  <path d="M-64 192H64l29 71v17l-16 8H-77l-16-8v-17Z" fill="#754728"/>
  <path d="M-63 192H63l27 67-13 13H-77l-13-13Z" fill="#ffdf95"/>
  ${[-1,1].map(s=>cuts(5,i=>`<circle cx="${s*(56+5*i)}" cy="${201+13*i}" r="3.2" fill="#59341a" stroke="none"/>`)).join('')}
  <text x="0" y="245" text-anchor="middle" fill="#442318" stroke="none" font-family="Georgia,serif" font-weight="bold" font-size="46">NQ</text>
  <path d="M-41 252h82" stroke="#854720"/>`;

const press = `
  <rect x="-126" y="99" width="252" height="196" rx="12" fill="#122930"/>
  ${[-105,105].map(x=>`<rect x="${x-14}" y="89" width="28" height="205" fill="url(#post-brass)"/>
   <rect x="${x-21}" y="214" width="42" height="63" fill="url(#post-iron)"/>
   <rect x="${x-24}" y="266" width="48" height="26" fill="url(#post-burnish)"/>`).join('')}
  <path d="M-136 165V94l26-28h220l26 28v71Z" fill="url(#post-metal)"/>
  <path d="M-136 155h272v10h-272Z" fill="url(#post-brass)"/>
  <rect x="-82" y="85" width="164" height="51" rx="8" fill="#081f24" stroke="#b39256"/>
  ${cuts(6,i=>`<rect x="${i*25-74}" y="97" width="21" height="28" rx="4" fill="url(#post-brass)"/>`)}
  ${[-115,115].map(x=>bolt(x,102)+bolt(x,136)).join('')}
  <g class="post-piston"><path fill="url(#post-brass)" d="M-44 166v31h-33v20H77v-20H44v-31Z"/>
  <path d="M-78 217H78v9H-78Z" fill="url(#post-metal)"/></g>
  <path fill="url(#post-burnish)" d="M-83 279v-11l21-13H62l21 13v11Z"/>
  <g class="post-sheet"><path d="M-74 256l10-16H64l11 16Z" fill="#ffeab9" stroke="#d99e4a"/>
    <path d="M-59 248h22m6 0h12m7 0h47m6 0h18" stroke="#844621" stroke-width="5"/></g>
  ${gear(133,187,43)}`;

const drum = `
  <path d="M-82 284V177l24-20H58l24 20v107Z" fill="url(#post-metal)" stroke-width="5"/>
  <path d="M-80 226h160v38H-80Z" fill="url(#post-brass)"/>
  <path d="M-68 243H68" stroke="#301e18" stroke-width="11"/>
  ${[-53,53].map(x=>gear(x,146,57)).join('')}
  <path d="M-66 92a55 55 0 1 0 0 108H66a55 55 0 1 0 0-108Z" stroke="#ffe5a6" fill="none" stroke-width="4"/>
  <path d="M-84 280H84v14H-84Z" fill="url(#post-burnish)"/>
  <path class="post-ribbon" d="M-60 243H60l31 52H-90Z" fill="#f7dca1" stroke="#a6794a"/>
  <path class="post-ribbon" stroke-width="7" stroke="#92562f" d="M-54 259H42m-88 14h99"/>`;

const ledger = `
  <path d="M-80 282l23-56H57l23 56Z" fill="url(#post-brass)"/>
  <path d="M-122 289l-1-22 26-122Q-46 129 0 154q46-25 97-9l26 122-1 22q-66-11-122 9-56-20-122-9Z" fill="#7e4028"/>
  <path d="M-110 271l19-132q43-12 91 7 48-19 91-7l19 132q-55-11-110 12-55-23-110-12Z" fill="#fce3a7"/>
  <path d="M0 147v136" stroke="#ab7045" stroke-width="5"/>
  ${cuts(6,i=>`<path d="M${-77-i*2} ${166+i*15}l59 3m36 0 59-3" stroke="#966347" stroke-width="3"/>`)}
  <path d="M-13 145v155l-9-6-8 6 8-159" fill="#a5472b" stroke="#733620"/>
  <g class="post-seal"><circle cx="77" cy="232" r="27" fill="url(#post-burnish)"/><path d="M63 231l10 10 17-20" stroke="#ffe6a1" stroke-width="6" fill="none"/></g>
  <path d="M60 173q18-94 61-85-9 26-29 39l8-1q-16 21-40 47Z" fill="#84c9b6"/>
  <path d="M50 206q26-79 65-114" fill="none" stroke="#254347"/>`;

/** The three centerlines line up with the numbered controls at 20, 50 and 80 percent. */
export function freightBench(doc: Document, isCustoms: boolean) {
  const drawing = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  drawing.setAttribute('aria-hidden','true');
  drawing.setAttribute('viewBox','0 0 1200 540');
  drawing.setAttribute('preserveAspectRatio','none');
  drawing.classList.add('post-engraving');
  const machines = isCustoms ? [meter,signal,letter] : [press,drum,ledger];
  drawing.innerHTML = definitions + `<g fill="none" stroke="#0e2026" stroke-width="3" stroke-linejoin="round">
    <g class="post-workshop">
      <path d="M0 70h1200v-6H0ZM0 0h1200v19H0Z" fill="url(#post-iron)"/>
      ${cuts(13,i=>`<path d="M${i*100} 5l51 57 48-57" stroke="#253842" stroke-width="8"/>`)}
      <path d="M100 40Q210 275 597 157T1100 51" stroke="#302425" stroke-width="10"/>
      <path d="M100 37Q210 272 597 154T1100 48" stroke="#a4673c" stroke-width="3"/>
      <path d="M63 263h1074v65H63Z" fill="url(#post-tiles)"/>
      <path d="M88 273h1024M88 303h1024" stroke="#0e2329" stroke-width="12"/>
      <path d="M88 271h1024M88 301h1024" stroke="#b27a41" stroke-width="5"/>
      <use href="#post-lantern" x="415" y="155"/><use href="#post-lantern" x="785" y="155"/>
    </g>
    <path d="M64 412v-63l45-49h982l45 49v63l-36 40H100Z" fill="url(#post-metal)"/>
    <path d="M79 420h1042l-22 24H101Z" fill="#132128" stroke="#675236"/>
    ${cuts(40,i=>`<path d="M${108+25*i} 439l18-14" stroke="#39575a" stroke-width="7"/>`)}
    ${cuts(5,i=>`<g transform="translate(${120+240*i} 432)">
      <rect x="-14" y="-18" width="28" height="38" rx="4" fill="url(#post-brass)"/>
      ${bolt(0,-8)}${bolt(0,9)}
    </g>`)}
    <path d="M64 349l45-49h982l45 49Z" fill="#996145"/>
    <path d="M90 321h1020m-1032 17h1044" stroke="#543428"/>
    <path d="M64 348h1072v11H64Zm7 57h1058v8H71Z" fill="url(#post-brass)"/>
    <path d="M72 360h1055v44H72Z" fill="url(#post-metal)"/>
    ${cuts(16,i=>bolt(82+69*i,368)+bolt(82+69*i,397))}
    ${machines.map((shape,index)=>`<g transform="translate(${240+360*index} 0)">${plinth}${shape}</g>`).join('')}
  </g>`;
  return drawing;
}

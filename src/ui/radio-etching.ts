// Copyright 2026 John Capobianco. Code Apache-2.0. Original engravings CC BY 4.0.
import type { RadioSurvey } from '../state/well-heard-stranger';

const ns = 'http://www.w3.org/2000/svg';
/** The glass is a second reading of the slip. No action or clue depends
 * on the illustration. Keep the meter shut on an unmeasured path. */
export function radioEtching(parent:HTMLElement, view:RadioSurvey['view']) {
  const image = parent.ownerDocument.createElementNS(ns,'svg');
  image.setAttribute('viewBox','0 0 488 168');
  image.setAttribute('aria-hidden','true');
  image.classList.add('x3-engraving');
  const report = view?.report, snr = view?.meter?.snrDb;
  const ticks = Array.from({ length:21 },(_,i) => '<path transform="rotate('+(i-10)*6+')" d="M0 -47v'+(i%5 ? 5 : 11)+'"/>').join('');
  const screws = [[15,15],[473,15],[15,153],[473,153],[153,112],[335,112]]
    .map(([x,y]) => '<use href="#x3-screw" x="'+x+'" y="'+y+'"/>').join('');
  const jewel = (tested:boolean | undefined) => !tested ? 'url(#x3-dark)' : 'url(#x3-light)';
  const path = view?.path;
  image.innerHTML = `<defs>
    <linearGradient id="x3-brass" x2="0" y2="1">
      <stop stop-color="#fee9a6"/><stop offset=".2" stop-color="#cd7f3a"/><stop offset=".43" stop-color="#ffdc8a"/>
      <stop offset=".73" stop-color="#a45a2d"/><stop offset=".86" stop-color="#69331d"/><stop offset="1" stop-color="#d49750"/>
    </linearGradient>
    <linearGradient id="x3-iron">
      <stop stop-color="#121f27"/><stop offset=".17" stop-color="#518084"/><stop offset=".32" stop-color="#20404a"/>
      <stop offset=".68" stop-color="#10212e"/><stop offset=".88" stop-color="#1e4751"/><stop offset="1" stop-color="#122326"/>
    </linearGradient>
    <linearGradient id="x3-enamel" x2=".2" y2="1">
      <stop stop-color="#407e7a"/><stop offset=".18" stop-color="#225159"/><stop offset=".88" stop-color="#0c282e"/><stop offset="1" stop-color="#071a25"/>
    </linearGradient>
    <radialGradient id="x3-dark" cx=".32" cy=".25" r=".71">
      <stop stop-color="#9ab4ae"/><stop offset=".32" stop-color="#21414b"/><stop offset="1" stop-color="#041017"/>
    </radialGradient>
    <radialGradient id="x3-light" cx=".4" cy=".38" r=".7">
      <stop stop-color="#fffeef"/><stop offset=".35" stop-color="#ffd975"/><stop offset=".77" stop-color="#f68527"/>
      <stop offset="1" stop-color="#a04225"/>
    </radialGradient>
    <g id="x3-screw"><circle r="6" fill="url(#x3-brass)" stroke="#181416" stroke-width="1.5"/>
      <path d="M-3 2l6-4" stroke="#602719" stroke-width="2"/></g>
    <g id="x3-pole" stroke="#061924" stroke-width="2" stroke-linejoin="round">
      <path d="M-17 2L-3-63h6L17 2Z" fill="url(#x3-iron)"/>
      <path d="M-11-5L9-20-6-37l8-13m11 45L-9-20 6-37l-8-13" fill="none" stroke="#dd8a45" stroke-width="3"/>
      <path d="M-6-69h12v15H-6ZM-24 0h48v8h-48z" fill="url(#x3-brass)"/>
      <path d="M-27-60h54v5h-54zm7-13h40v5h-40z" fill="url(#x3-brass)"/>
      <circle cy="-78" r="7" fill="${jewel(path?.viablePath)}"/>
    </g>
  </defs>
  <rect x="2" y="4" width="484" height="163" rx="17" fill="#050e14"/>
  <rect x="2" y="1" width="484" height="160" rx="17" fill="url(#x3-brass)"/>
  <rect x="6" y="5" width="476" height="152" rx="13" fill="url(#x3-enamel)" stroke="#49251b" stroke-width="2"/>
  <path fill="#09202c" d="M7 119V95h19V85h17v15h18v-9h9v-9h14V65h25v19h23V66h13v14h210V73h22V53h11v20h9v21h25V84h12v18h20V88h14v9h13v22Z"/>
  <path d="M10 106Q42 120 67 63Q123 108 172 43M477 103Q453 130 421 63Q372 89 316 43"
    stroke="#0b161e" stroke-width="6" fill="none"/>
  <path d="M10 105Q42 119 67 62Q123 107 172 42M477 102Q453 129 421 62Q372 88 316 42"
    stroke="#cc8553" stroke-width="2" fill="none"/>
  <use href="#x3-pole" x="64" y="108"/><use href="#x3-pole" x="424" y="108"/>
  <g stroke="${path?.viablePath ? '#ffd077' : '#6b908d'}" stroke-width="3" fill="none" stroke-linecap="round">
    <path d="M81 20q9 11 0 22m9-28q14 17 0 34m10-39q17 22 0 44M407 20q-9 11 0 22m-9-28q-14 17 0 34m-10-39q-17 22 0 44"/>
  </g>
  <path fill="url(#x3-iron)" stroke="#061725" stroke-width="4" d="M146 116V60C146 0 342 0 342 60v56Z"/>
  <path fill="url(#x3-brass)" stroke="#361c15" stroke-width="2" d="M163 115v-47C163-1 325-1 325 68v47Z"/>
  <path fill="#fff0c3" stroke="#232129" stroke-width="4" d="M172 107V70C172 9 316 9 316 70v37Z"/>
  <g transform="translate(244 92)" stroke="#542818" stroke-width="2">${ticks}
    <path d="M-43-27Q0-79 43-27" fill="none" stroke="#9d5527"/>
    ${snr != null ? '<path transform="rotate('+((snr-15)*4)+')" d="M-3 0L0-46L3 0Z" fill="#e45123"/><circle r="7" fill="url(#x3-brass)"/>'
      : '<path d="M-60-19h120v29H-60z" fill="url(#x3-iron)"/><path d="M-15-5h30" stroke="#d79c5d" stroke-width="3"/>'}
  </g>
  <path d="M180 76q7-40 59-40l-25 40Z" opacity=".32" fill="#fff"/>
  ${path && !path.viablePath ? '<path d="M105 31l21 20m0-20l-21 20M362 31l21 20m0-20l-21 20" stroke="#ffba65" stroke-width="6"/>' : ''}
  <rect x="25" y="115" width="438" height="38" rx="7" fill="#051721" stroke="url(#x3-brass)" stroke-width="3"/>
  <g stroke="url(#x3-brass)" stroke-width="3" stroke-linejoin="round">
    <path d="M138 134h85m42 0h85"/>
    <path d="M122 122l14 22h-28Z" fill="${jewel(report?.radioAck)}"/>
    <path d="M229 134l7-11h16l7 11-7 11h-16Z" fill="${jewel(!!report?.wireVid)}"/>
    <path d="M366 121l14 13-14 13-14-13Z" fill="${jewel(!!report?.receipt)}"/>
  </g>
  <g fill="url(#x3-iron)" stroke="url(#x3-brass)" stroke-width="2">
    <circle cx="47" cy="134" r="14"/><circle cx="441" cy="134" r="14"/>
    <path d="M42 143l10-18M446 143l-10-18" stroke-width="4"/>
  </g>${screws}`;
  parent.append(image);
}

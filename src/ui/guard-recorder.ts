// Copyright 2026 John Capobianco. Original engraving CC BY 4.0. Code Apache-2.0.
import type { WatchReport } from '../domain/guard-reports';

// A wire-copy recorder. The socket is at left and the incoming line at right.
// The adjacent HTML strip repeats every measurement, including empty pages.
const symbols = {
  'host-link-up': '<path d="M-31 3H12V14L32 0L12-14V-4H-31Z" fill="#ffbd65"/>',
  'wire-receipt': '<path d="M31 3H-12V14L-32 0L-12-14V-4H31Z" fill="#9cf2e7"/>',
  'root-advertisement': '<path d="M-21-11L-10-2L0-17L10-2L21-11L17 9H-17ZM-16 11H16V16H-16Z" fill="#ffd379"/>',
  refreshed: '<path d="M-30 0H-20L-14-10L-6 12L4-16L12 3H30" fill="none" stroke="#8fefe8" stroke-width="5"/>',
  expired: '<path d="M-13-15H13Q13-7 3 0Q13 10 13 15H-13Q-13 8-3 0Q-13-8-13-15Z" fill="#beece6"/><path d="M-12 13L0 4L12 13Z" fill="#ec973d"/>',
  'state-only': '<path d="M-15-15H-4V15H-15ZM4-15H15V15H4Z" fill="#ffd379"/>',
};

export function recorder(parent: HTMLElement, { event }: WatchReport) {
  const key = 'receiveInfoExpired' in event ? (event.receiveInfoExpired ? 'expired' : 'refreshed') : event.kind;
  const symbol = symbols[key as keyof typeof symbols];
  const plate = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg','svg');
  plate.setAttribute('viewBox','0 0 416 80');
  plate.setAttribute('aria-hidden','true');
  // Only the fixed drawing paths above are interpolated.
  plate.innerHTML = `<defs>
    <linearGradient id="watch-brass" x2="0" y2="1">
      <stop stop-color="#ffebac"/><stop offset=".22" stop-color="#ca843d"/><stop offset=".51" stop-color="#ffdf83"/><stop offset=".87" stop-color="#8f4923"/><stop offset="1" stop-color="#ffbf6f"/>
    </linearGradient>
    <radialGradient id="watch-glass" cx=".35" cy=".29" r=".72">
      <stop stop-color="#fffbd6"/><stop offset=".5" stop-color="#ffb843"/><stop offset="1" stop-color="#aa401b"/>
    </radialGradient>
    <g id="watch-bolt" fill="url(#watch-brass)"><circle r="5"/><path d="M-2 2L2-2"/></g>
    <g id="watch-joint" fill="url(#watch-brass)"><rect x="-10" y="21" width="20" height="38" rx="3"/><path d="M-5 22V58M5 22V58"/></g>
    </defs>
    <g stroke="#1b2024" stroke-width="2" stroke-linejoin="round">
      <rect x="2" y="6" width="412" height="70" rx="10" fill="#653218"/>
      <rect x="2" y="2" width="412" height="70" rx="10" fill="url(#watch-brass)"/>
      <rect x="7" y="7" width="402" height="60" rx="7" fill="#16484e"/>
      <path d="M15 18H401M15 60H401" stroke="#326164"/>
      <path d="M38 29H377V51H38Z" fill="url(#watch-brass)"/>
      <path d="M37 39H378" stroke="#fbd48d" stroke-width="3"/>
      <use href="#watch-joint" x="87"/><use href="#watch-joint" x="150"/>
      <use href="#watch-joint" x="266"/><use href="#watch-joint" x="329"/>
      <g transform="translate(51 38)">
        <path d="M-25-17L-16-26H16L25-17V17L16 26H-16L-25 17Z" fill="url(#watch-brass)"/>
        <rect x="-20" y="-18" width="40" height="36" rx="2" fill="#30434b"/>
        <path d="M-15-12H15V7H8V12H-8V7H-15Z" fill="#041416"/>
        <path d="M-12-11V-3M-8-11V-3M-4-11V-3M0-11V-3M4-11V-3M8-11V-3M12-11V-3" stroke="#ffc87d"/>
      </g>
      <g transform="translate(208 39)">
        <rect x="-48" y="-29" width="96" height="57" rx="16" fill="url(#watch-brass)"/>
        <rect x="-41" y="-23" width="82" height="44" rx="11" fill="#072328"/>
        <path d="M-35-16H32" stroke="#2a6268"/>${symbol}
      </g>
      <g transform="translate(365 38)">
        <circle r="29" fill="url(#watch-brass)"/><circle r="23" fill="#1c353a"/><circle r="18" fill="url(#watch-glass)"/>
        <path d="M-12-6Q-9-12-2-12" stroke="#ffffdd" stroke-linecap="round" stroke-width="4"/>
      </g>
      <use href="#watch-bolt" x="17" y="17"/><use href="#watch-bolt" x="399" y="17"/>
      <use href="#watch-bolt" x="17" y="57"/><use href="#watch-bolt" x="399" y="57"/>
    </g>`;
  parent.append(plate);
}

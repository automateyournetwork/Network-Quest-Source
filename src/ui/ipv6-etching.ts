// Copyright 2026 John Capobianco. Code Apache-2.0. Original engraving CC BY 4.0.
const namespace = 'http://www.w3.org/2000/svg';

// The fixed three-port circuit is engraved into the Quay lantern. The shutter
// selects a set of arrows. Native labels and the tide book carry every reading.
export function neighborEtching(plate: HTMLElement) {
  const panel = plate.ownerDocument.createElementNS(namespace, 'svg');
  panel.setAttribute('aria-hidden', 'true');
  panel.setAttribute('viewBox', '0 0 500 182');
  panel.setAttribute('class', 'nd-engraving');
  panel.innerHTML = `
    <defs>
      <linearGradient id="nd-glass" x2=".3" y2="1">
        <stop stop-color="#031821"/><stop offset=".68" stop-color="#24626a"/><stop offset="1" stop-color="#092328"/>
      </linearGradient>
      <linearGradient id="nd-band">
        <stop stop-color="#512918"/><stop offset=".16" stop-color="#bc7138"/><stop offset=".34" stop-color="#ffd195"/>
        <stop offset=".52" stop-color="#d28a3c"/><stop offset=".82" stop-color="#6c341e"/><stop offset="1" stop-color="#eba857"/>
      </linearGradient>
      <linearGradient id="nd-body">
        <stop stop-color="#153435"/><stop offset=".34" stop-color="#3e9492"/><stop offset=".74" stop-color="#164249"/><stop offset="1" stop-color="#081e29"/>
      </linearGradient>
      <radialGradient id="nd-flare">
        <stop stop-color="#fffac1"/><stop offset=".22" stop-color="#ffcf5c" stop-opacity=".8"/>
        <stop offset="1" stop-color="#ff9534" stop-opacity="0"/>
      </radialGradient>
      <pattern id="nd-arches" width="42" height="46" patternUnits="userSpaceOnUse">
        <path fill="#0a212d" d="M0 46V10L19 2h5l18 8v36Z"/>
        <path fill="#eeaa54" d="M7 27V18a5 5 0 0 1 10 0v9zm16 0V18a5 5 0 0 1 10 0v9z"/>
        <path stroke="#562f20" stroke-width="2" d="M4 21h34M12 12v16m16-16v16"/>
      </pattern>
      <g id="nd-chassis">
        <path d="M-57 2h114l-9 8h-96z" fill="#031820"/>
        <path d="M-48-7h96V3h-96z" fill="url(#nd-band)"/>
        <path d="M-54-12H54v7H-54z" fill="#375c61"/>
        <path d="M-51-11H51" stroke="#ffe3a6"/>
        <path d="M-42-4h84" stroke="#fdd585" stroke-width="3" stroke-dasharray="3 11"/>
      </g>
      <path id="nd-wire" d="M79 91Q117 35 225 35h50q108 0 146 56"/>
      <g id="nd-arrow" fill="#ffe294" stroke="#46271b" stroke-width="3">
        <path d="M-20-13 2 0l-22 13H-6L15 0-6-13Z"/>
      </g>
      <g id="nd-post">
        <rect x="-14" y="-25" width="28" height="52" rx="3" fill="url(#nd-body)"/>
        <path fill="url(#nd-band)" d="M-16-22h32v10h-32zm0 26h32v6h-32zM-13-25v-7H0v7z"/>
        <circle cy="-3" r="5" fill="#ffc761"/>
      </g>
    </defs>
    <rect width="500" height="182" fill="url(#nd-glass)"/>
    <path d="M0 148V85h22V49L36 31l15 18v47h68V79h40v22h29V69h22v39h103V77h35v26h39V84h88V57l13-21 12 21v92Z" fill="#193541" opacity=".68"/>
    <path fill="url(#nd-arches)" opacity=".55" d="M0 96h500v46H0z"/>
    <path d="M0 138h500v44H0z" fill="#113944"/>
    <path d="M0 144h500M23 156h42m91 4h59m89-10h44m-224 19h57m170 2h80m-56-14h58m-162 18h34" stroke="#77b8ae" stroke-width="2" opacity=".5"/>
    <g stroke="#081924" stroke-width="2.6" stroke-linejoin="round">
      <path d="M250 37v88" stroke-width="17"/><path d="M250 37v88" stroke="#669496" stroke-width="9"/>
      <path class="nd-spur" d="M250 45v80" stroke="#ffcb63" stroke-width="5"/>
      <use href="#nd-wire" fill="none" stroke-width="17"/>
      <use href="#nd-wire" fill="none" stroke="#a36237" stroke-width="12"/>
      <use href="#nd-wire" fill="none" stroke="#ffd574" stroke-width="5"/>
      <g class="nd-out">
        <use href="#nd-arrow" transform="translate(151 45) rotate(-14)"/>
        <use href="#nd-arrow" transform="translate(349 45) rotate(14)"/>
      </g>
      <g class="nd-in">
        <use href="#nd-arrow" transform="translate(151 45) rotate(166)"/>
        <use href="#nd-arrow" transform="translate(349 45) rotate(194)"/>
      </g>
      <use class="nd-spur" href="#nd-arrow" transform="translate(250 87) rotate(90) scale(.8)"/>
      <g transform="translate(250 36)">
        <path fill="url(#nd-band)" d="M-32-19 0-31l32 12v38L0 31l-32-12Z"/>
        <circle r="24" fill="#0b2c35"/>
        <path d="M-17-6H8v-6L19-3H-17ZM17 6H-8v6L-19 3h36Z" fill="#ffdf91" stroke="none"/>
        <path d="M-29-9V9M29-9V9" stroke="#622917" stroke-width="3" stroke-dasharray="3 4"/>
      </g>
      <g transform="translate(77 160)">
        <use href="#nd-chassis"/>
        <use href="#nd-post" x="-35" y="-39"/><use href="#nd-post" x="35" y="-39"/>
        <path d="M-43-73Q0-123 43-73v9h-86Z" fill="url(#nd-band)"/>
        <path d="M-35-66h70v52h-70Z" fill="url(#nd-body)"/>
        <rect x="-25" y="-58" width="50" height="36" rx="3" fill="#ffe2a1"/>
        <path d="M-24-56 0-37 24-56M-24-24l17-18m31 18L7-42" stroke="#a66438" fill="none"/>
        <circle cy="-39" r="6" fill="#9d3727"/>
        <path d="M-8-93v-11H8v11" fill="url(#nd-band)"/>
        <circle class="nd-answer" cy="-108" r="39" fill="url(#nd-flare)" stroke="none"/>
        <circle cy="-108" r="9" fill="#80d9c4"/><circle cy="-108" r="4" fill="#e4fffb"/>
      </g>
      <g transform="translate(423 160)">
        <use href="#nd-chassis"/>
        <path d="M-20-88h40l11 74h-62Z" fill="url(#nd-body)"/>
        <path fill="#ffe4ac" d="M-22-72 20-83l2 18-47 12zm-6 42 53-15 3 16-49 14h-9z"/>
        <rect x="-26" y="-122" width="52" height="40" rx="3" fill="url(#nd-band)"/>
        <path d="M-35-121 0-144l35 23zm3 40h64v9h-64z" fill="url(#nd-band)"/>
        <path d="M-18-119h36v35h-36z" fill="#ffa94b"/>
        <circle class="nd-question" cy="-101" r="65" fill="url(#nd-flare)" stroke="none"/>
        <ellipse cy="-101" rx="8" ry="14" fill="#fff9c9" stroke="#ffe392"/>
        <path d="M-12-119v35m24-35v35M0-139v-12" fill="none" stroke="#744126"/>
        <circle cy="-147" r="4" fill="#ffcd73"/>
      </g>
      <g transform="translate(250 168)">
        <use href="#nd-chassis"/>
        <path d="M-41-13v-14a41 30 0 1 1 82 0v14Z" fill="url(#nd-body)"/>
        <path d="M-28-13v-14a28 20 0 1 1 56 0v14Z" fill="#071b2a" stroke="#d39252" stroke-width="4"/>
        <path d="M-18-15v-25m9-4v29m9 0v-29m9 0v29m9 0v-25m-41 10h46" stroke="#937554" stroke-width="4"/>
        <g class="nd-spur" transform="translate(0 -32)">
          <circle r="17" fill="#983a27" stroke="#ffdc9a" stroke-width="3"/>
          <path d="M-8-8 8 8M-8 8 8-8" stroke="#fff1be" stroke-width="5"/>
        </g>
      </g>
      <g class="nd-letter" transform="translate(339 46) rotate(14)">
        <rect x="-21" y="-16" width="42" height="32" rx="3" fill="#fff0bf"/>
        <path d="M-20-14 0 1l20-15" stroke="#81452c" fill="none"/>
        <circle r="5" fill="#9c3526"/>
      </g>
    </g>
    <path d="M0 0H500v182H0z" fill="none" stroke="#031117" stroke-width="10" opacity=".5"/>`;
  plate.append(panel);
}

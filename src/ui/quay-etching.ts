// Copyright 2026 John Capobianco. Code Apache-2.0. Original engravings CC BY 4.0.
import seal from './quay-seal.svg?url';

const namespace = 'http://www.w3.org/2000/svg';

// The harbor, press and apprentice scale separately. These are fixed drawings.
// All addresses and observations are also available to the text reader.
export function quayArtwork(parent: HTMLElement) {
  const doc = parent.ownerDocument;
  function plate(cls: string, box: string) {
    const el = doc.createElementNS(namespace, 'svg');
    el.setAttribute('viewBox', box);
    el.setAttribute('class', cls);
    el.setAttribute('fill', 'none');
    el.setAttribute('aria-hidden', 'true');
    parent.append(el);
    return el;
  }
  const harbor = plate('quay-harbor', '0 0 1200 540');
  harbor.setAttribute('preserveAspectRatio', 'none');
  harbor.innerHTML = `<defs>
    <linearGradient id="q-river" x2="0" y2="1"><stop stop-color="#729794"/><stop offset=".38" stop-color="#29565c"/><stop offset=".88" stop-color="#11323c"/></linearGradient>
    <linearGradient id="q-copper"><stop stop-color="#5d382c"/><stop offset=".13" stop-color="#c27138"/><stop offset=".26" stop-color="#ffc269"/><stop offset=".42" stop-color="#bb6338"/><stop offset=".75" stop-color="#5d3026"/><stop offset="1" stop-color="#a46338"/></linearGradient>
    <linearGradient id="q-glazed" x2=".75" y2=".4"><stop stop-color="#0b3037"/><stop offset=".3" stop-color="#2f746c"/><stop offset=".65" stop-color="#1d5252"/><stop offset="1" stop-color="#0a2832"/></linearGradient>
    <radialGradient id="q-amber"><stop stop-color="#ffdf84"/><stop offset=".23" stop-color="#ffb147" stop-opacity=".77"/><stop offset="1" stop-color="#d88428" stop-opacity="0"/></radialGradient>
    <pattern id="q-foam" patternUnits="userSpaceOnUse" width="138" height="30">
      <path d="M4 6h39m5 0h12m4 9h30m-58 8h28m36-19h16m-20 21h34" stroke="#bde5cc" opacity=".42"/>
      <path d="M3 20h25m38-13h28m21 8h22m-66 9h17" stroke="#103d47" stroke-width="3" opacity=".45"/>
    </pattern>
    <pattern id="q-cabin" patternUnits="userSpaceOnUse" width="32" height="30">
      <rect width="32" height="30" fill="#19363e"/>
      <path d="M5 27V12a11 10 0 0 1 22 0v15Z" stroke="#783c29" stroke-width="3" fill="#ffa84e"/>
      <path d="M16 0v27M4 14h24" stroke="#633927" stroke-width="3"/>
    </pattern>
    <g id="q-pile" stroke="#11252c" stroke-width="2">
      <path d="M-11 4v118h22V4Z" fill="url(#q-copper)"/>
      <path d="M-15 2h30v10h-30zm0 21h30v9h-30zm-2 87h34v12h-34z" fill="url(#q-glazed)"/>
      <ellipse rx="15" ry="5" fill="#c88846"/>
      <path d="M-6 37v65" stroke="#f3aa64" stroke-width="3"/>
    </g>
    <g id="q-lantern">
      <circle r="56" fill="url(#q-amber)" opacity=".7"/>
      <path d="M-11-16h22l-3 32H-8Z" stroke="#8f502c" stroke-width="3" fill="#ffd779"/>
      <path d="M-15-16 0-30l15 14ZM-11 16h22v6h-22z" fill="url(#q-copper)" stroke="#492e22" stroke-width="2"/>
      <path d="M-4-10v20" stroke="#fff6c2" stroke-width="5"/>
    </g>
    <g id="q-rivet">
      <circle r="4" fill="#4c3323"/><circle r="3" cy="-1" fill="#d38e52"/>
      <circle cx="-1" cy="-2" r="1.3" fill="#fff5bd"/>
    </g>
    <g id="q-slip">
      <path d="M-115 63h230l-7 50h-214Z" fill="#122c36" stroke="#562d21" stroke-width="3"/>
      <path d="M-74 111v-22l19-20h110l19 20v22Z" fill="#081f2b"/>
      <path d="M-126 67h252" stroke="#df9252" stroke-width="8"/>
      <path d="M-118 74h236" stroke="#6e4a36" stroke-width="6"/>
      <use href="#q-pile" x="-106"/><use href="#q-pile" x="106"/>
      <use href="#q-lantern" x="-106" y="-19"/><use href="#q-lantern" x="106" y="-19"/>
      <path d="M-65 126h110m-74 8h70m-85 5h23m4 10h23" stroke="#eeb774" stroke-width="3" opacity=".42"/>
    </g>
  </defs>
  <g class="quay-water">
    <path fill="url(#q-river)" d="M89 206h1022v123H89Z"/>
    <path fill="url(#q-foam)" d="M89 206h1022v123H89Z"/>
    <path d="M172 238l90-75 72 77h527l63-99 113 98" stroke="#122d38" stroke-width="8"/>
    <path d="M188 224q67-119 149 1m505 2q96-116 174-10" stroke="#955635" stroke-width="13"/>
    <path d="M188 222q67-119 149 1m505 2q96-116 174-10" stroke="#f0ad5f" stroke-width="3"/>
    <g stroke="#142530" stroke-width="3">
      <path d="M166 238v-96h145v96Z" fill="url(#q-glazed)"/>
      <path d="M151 173l85-67 91 67-18 9H166Z" fill="#83422b"/>
      <path d="M152 168l84-67 92 69m-175 4h171" stroke="#e6a55f" stroke-width="6"/>
      <path d="M237 106v61m-41 1 34-57m27 5 23 51" stroke="#db8f46" stroke-width="3"/>
      <path d="M178 180h122v58H178Z" fill="url(#q-cabin)"/>
      <path d="M868 237v-88a78 74 0 0 1 156 0v88h-30v-82a48 48 0 0 0-96 0v82Z" fill="url(#q-glazed)"/>
      <path d="M878 223v-73a68 64 0 0 1 136 0v73m-129 0v-72a61 58 0 0 1 122 0v72" stroke="#d68e4a" stroke-width="5"/>
      <path d="M855 148h55v16h-55zm127 0h55v16h-55zm-51-69h30v36h-30z" fill="url(#q-copper)"/>
      <path d="M920 209h77l-15 20h-51Z" fill="#9a482b"/>
      <path d="M953 156v52m-3-47-21 38h20Z" fill="#ffdf98"/>
    </g>
    <use href="#q-slip" x="240" y="170"/><use href="#q-slip" x="946" y="170"/>
    <path d="M86 340h1030" stroke="#152f37" stroke-width="12"/>
    <path d="M90 335h1020" stroke="#f0ae60" stroke-width="3"/>
    <path d="M101 225q41 77 31 68m208-54q42 111 113 91m381-87q-44 76-89 67m307-83q21 52 51 42"
      stroke="#1e2025" stroke-width="9"/>
    <path d="M101 223q41 77 31 68m208-54q42 111 113 91m381-87q-44 76-89 67m307-83q21 52 51 42"
      stroke="#d39a5d" stroke-dasharray="4 1" stroke-width="5"/>
    <path d="M125 295h57m136-5h32m-145 15h56m34 8h17m-180-2h38m652-17h34m-12 11h33m143-15h40m-20 6h30"
      stroke="#ffcf7a" stroke-width="2" opacity=".83"/>
  </g>
  <g transform="translate(980 362)">
    <ellipse cx="17" cy="19" rx="92" ry="17" fill="#0d222d" opacity=".68"/>
    <path d="M77 22H14a39 34 0 1 1 12-67q28 1 48 26L67 1H-20" stroke="#582d1d" stroke-width="10"/>
    <path d="M77 20H14a39 34 0 1 1 12-67q28 1 48 26L67 1H-20" stroke="#d7954e" stroke-width="6" stroke-dasharray="4 2"/>
    <ellipse rx="42" ry="15" cy="14" fill="#13343b" stroke="#c98244" stroke-width="5"/>
    <path d="M-17-17h34v31a22 6 0 0 1-34 0Z" fill="url(#q-copper)" stroke="#192425" stroke-width="3"/>
    <ellipse rx="26" ry="10" cy="-15" fill="url(#q-glazed)" stroke="#d58d49" stroke-width="4"/>
    <path d="M-25 3q24 9 55 0m-56 6q24 9 55 0" stroke="#eeb46e" stroke-width="4" stroke-dasharray="3 1"/>
  </g>
  <g stroke-linejoin="round">
    <path d="M99 467h174l43-12-67-11H90Z" fill="#0d2028" opacity=".6"/>
    <path d="M133 455v-44h152v45l-8 4H143Z" fill="url(#q-glazed)" stroke="#172532" stroke-width="4"/>
    <path d="M134 414h151m-148 37h142" stroke="#ba733d" stroke-width="6"/>
    <use href="#q-rivet" x="144" y="433"/><use href="#q-rivet" x="273" y="433"/>
    <path d="M152 425h111v17H152Z" fill="#311e16" stroke="#eda54f" stroke-width="2"/>
    <path d="M178 431h59" stroke="#f3d290" stroke-width="2"/>
    <ellipse cx="780" cy="420" rx="91" ry="21" fill="#0a2130" opacity=".47"/>
    <ellipse cx="780" cy="414" rx="75" ry="19" fill="#0e5055" stroke="#d0985a" stroke-width="5"/>
    <path d="M731 415h98m-72-12 44 23m0-23-44 23" stroke="#d49e65" stroke-width="2"/>
  </g>`;
  for (const name of ['Peer · p2', 'Gateway · p3']) {
    const badge = doc.createElement('span');
    badge.className = 'quay-berth';
    badge.textContent = name;
    parent.append(badge);
  }
  const portrait = doc.createElement('img');
  portrait.alt = '';
  portrait.className = 'quay-clerk';
  portrait.onerror = () => portrait.remove();
  portrait.src = seal;
  parent.append(portrait);
  const press = plate('city-machine quay-machine', '0 0 380 320');
  press.innerHTML = `<defs>
    <linearGradient id="q-shaft"><stop stop-color="#241d1e"/><stop offset=".17" stop-color="#935130"/><stop offset=".33" stop-color="#ffd17d"/><stop offset=".41" stop-color="#ffecb5"/><stop offset=".62" stop-color="#bf7f43"/><stop offset="1" stop-color="#653325"/></linearGradient>
    <linearGradient id="q-side" x2="0" y2="1"><stop stop-color="#4f9384"/><stop offset=".15" stop-color="#225453"/><stop offset="1" stop-color="#112631"/></linearGradient>
    <radialGradient id="q-red" cx=".4" cy=".3"><stop stop-color="#ffb457"/><stop offset=".3" stop-color="#d65c2d"/><stop offset=".7" stop-color="#a73423"/><stop offset="1" stop-color="#5b1b1a"/></radialGradient>
    <g id="q-spindle" stroke="#102028" stroke-width="2">
      <path d="M-9 71h18v183H-9Z" fill="url(#q-shaft)"/>
      <path d="M-18 41h36v42h-36Zm0 169h36v35h-36Z" fill="url(#q-side)"/>
      <path d="M-21 51h42v9h-42Zm0 25h42v12h-42Zm0 128h42v12h-42Zm-2 32h46v14h-46Z" fill="url(#q-shaft)"/>
      <path d="M-4 92v110" stroke="#ffeaaf" stroke-width="3"/>
      <path d="M-24 47h48L15 27h-30Z" fill="url(#q-shaft)"/>
      <circle cy="25" r="9" fill="#e5b672"/>
      <use href="#q-rivet" y="68"/><use href="#q-rivet" y="226"/>
    </g>
    <g id="q-wheel">
      <circle r="36" fill="#152c34" stroke="#57342b" stroke-width="11" stroke-dasharray="9 6"/>
      <circle r="30" stroke="url(#q-shaft)" stroke-width="9"/>
      <path d="M0-31v62M-31 0h62m-53-21 42 42m0-42-42 42" stroke="#af6b3c" stroke-width="6"/>
      <circle r="11" fill="url(#q-shaft)" stroke="#112732" stroke-width="2"/>
    </g>
  </defs>
  <ellipse cx="198" cy="293" rx="173" ry="21" fill="#08171e" opacity=".68"/>
  <g stroke="#0d2028" stroke-width="3" stroke-linejoin="round">
    <path d="M31 251h318v37q-145 39-318 0Z" fill="url(#q-side)"/>
    <path d="M29 282q168 39 322 0" stroke="url(#q-shaft)" stroke-width="10"/>
    <ellipse cx="190" cy="253" rx="160" ry="23" fill="#357670" stroke="#ca874a" stroke-width="7"/>
    <ellipse cx="190" cy="251" rx="128" ry="15" fill="#102c35"/>
    <path d="M67 61Q192 1 313 61v24q-100-48-246 1Z" fill="url(#q-side)"/>
    <path d="M69 60Q192 0 311 60" stroke="#ebac57" stroke-width="7"/>
    <use href="#q-wheel" x="309" y="137"/>
    <path d="M309 138 346 53" stroke="#81482b" stroke-width="11"/>
    <path d="M307 137 344 54" stroke="#e8af6d" stroke-width="3"/>
    <circle cx="350" cy="48" r="16" fill="url(#q-red)"/>
    <use href="#q-spindle" x="64"/><use href="#q-spindle" x="292"/>
    <path d="M111 74v62h146V74l-21-24H135Z" fill="url(#q-glazed)"/>
    <path d="M122 90h124v36H122z" fill="#142930" stroke="#de9f57"/>
    <path d="M158 118h52v41h-52Z" fill="url(#q-shaft)"/>
    <path d="M134 145h100v18H134Z" fill="#af5e36" stroke="#ebad60"/>
    <use href="#q-rivet" x="134" y="106"/><use href="#q-rivet" x="234" y="106"/>
    <path d="M153 103h63m-54 7h45" stroke="#ce904b" stroke-width="3"/>
    <path d="M65 185h17q18-9 18-28v-38q-3-12 12-12m180 67h-20q-13-4-13-33v-34"
      stroke="#583626" stroke-width="11"/>
    <path d="M65 183h17q18-9 18-28v-38q-3-12 12-12m180 67h-20q-13-4-13-33v-34"
      stroke="#df9350" stroke-width="5"/>
    <circle cx="184" cy="54" r="44" fill="url(#q-shaft)"/>
    <circle cx="184" cy="54" r="35" fill="#11303b"/>
    <path d="M156 59a28 28 0 0 1 56-3" stroke="#ffd68f" stroke-width="8" stroke-dasharray="2 5"/>
    <path d="M184 54 198 37" stroke="#fda44a" stroke-width="4"/>
    <circle cx="184" cy="54" r="5" fill="#f2cf83"/>
    <path d="M173 71h22" stroke="#96d9c3"/>
    <path d="M147 149v9m9-9v9m9-9v9m9-9v9m9-9v9m9-9v9m9-9v9m9-9v9m9-9v9"
      stroke="#ffd580" stroke-width="2"/>
    <path d="M114 180h140v65H114Z" fill="#ffe2a4"/>
    <path d="m114 180 70 50 70-50m-140 65 45-31m95 31-45-31" stroke="#835334" stroke-width="3"/>
    <path d="M90 228q87 14 197 0l-25 29H114Z" fill="url(#q-copper)"/>
    <path d="M94 228q87 14 191 0" stroke="#f6bb7a" stroke-width="5"/>
    <circle cx="184" cy="225" r="22" fill="url(#q-red)" stroke="#842e22"/>
    <path d="M48 272q146 29 277 0" stroke="#e9a85b" stroke-width="4" stroke-dasharray="2 14"/>
    <path d="M176 221h16v12h-16zm0 0 8 7 8-7" stroke="#ffd47a" stroke-width="2"/>
  </g>`;
}

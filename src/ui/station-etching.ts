// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Static engravings of the devices on the station plinth. They carry no scored state.
const ns = 'http://www.w3.org/2000/svg';
const devices: Record<string, string> = {
  'spec002:C04': `
    <path fill="#964e31" d="M20 139q71 10 143 0l-23 25H44z"/>
    <path fill="#edc37c" d="M41 96h96v45H41Z"/><path d="m41 96 48 32 48-32m-96 45 32-23m64 23-31-23"/>
    <path fill="url(#civic-bronze)" d="M53 20h74v19H53zm8 46h58v18H61z"/>
    <path fill="#236964" d="M74 39h32v27H74z"/><path stroke="#ffca73" d="M80 40v26M98 40v26"/>
    <circle cx="89" cy="127" r="11" fill="#bd4527"/><path stroke="#ffcc76" d="m84 127 4 4 7-8"/>`,
  'spec002:C05': `
    <path fill="#1a413e" d="M44 110h92v25H44z"/>
    <path fill="#29675f" d="M12 61h73l-8 93H21zM96 61h73l-8 93h-56Z"/>
    <ellipse cx="48" cy="61" rx="37" ry="13" fill="#ffc168"/><ellipse cx="132" cy="61" rx="37" ry="13" fill="#81eedf"/>
    <path stroke="#ebb068" stroke-width="6" d="M18 83h62M102 83h62M22 138h55m29 0h55"/>
    <path fill="#efd198" d="M26 93h45v34H26zm84 0h45v34h-45z"/>
    <path stroke-width="5" d="m34 105 5-4v18m8-18h14v18H47zm69 0h13v8h-13v10h13m6-18h14v18h-14z"/>
    <path stroke="#e7974c" stroke-width="7" d="m29 24 20 37m102-37-20 37"/>`,
  'spec002:C06': `
    <path fill="url(#civic-iron)" d="M20 38h25v117H20zM135 38h25v117h-25z"/>
    <path stroke="#ffcb75" stroke-width="6" d="M32 62h116M32 76h116M32 90h116M32 104h116M32 118h116"/>
    <path fill="url(#civic-bronze)" d="M8 24h164v20H8zm0 113h164v21H8z"/>
    <path fill="#e8bd73" d="M62 80V54l16-10h24l16 10v72H62Z"/>
    <circle cx="90" cy="62" r="5" fill="#21424c"/>
    <path stroke-width="6" d="M74 83h13v10H74v14h13m7-24h13v24H94Z"/>`,
  'spec002:C07': `
    <path fill="url(#civic-bronze)" d="M82 25h16v111h30l12 20H40l12-20h30z"/>
    <path d="m30 55-20 55h40zM150 55l-20 55h40z" stroke="#e8ba73"/>
    <path stroke="#835431" stroke-width="9" d="M21 54h138"/>
    <path fill="#ffca73" d="M3 108h54q-27 37-54 0zm120 0h54q-27 37-54 0z"/>
    <path fill="#3c726a" d="M68 9h44v34H68zM12 48h36v27H12zm120 0h36v27h-36z"/>
    <circle cx="90" cy="54" r="9" fill="#ffcc6b"/>
    <path stroke="#fbe3a5" stroke-width="4" d="M78 20h24M78 31h13M20 58h20M20 66h10M140 58h20M140 66h14"/>`,
  'spec002:C08': `
    <path fill="url(#civic-bronze)" d="M82 40h16v108H82zM48 135h84v21H48z"/>
    <path fill="#226767" d="M34 86q37-7 73-57 12 65-35 78Q47 109 34 86Z"/>
    <path stroke="#fbb870" stroke-width="5" d="m39 37 32 35m-27-41 32 22m-43-10 18 34"/>
    <circle cx="39" cy="37" r="9" fill="#ffda82"/>
    <path stroke="#f5d18d" d="M11 40q-2-29 28-29M8 60q-10-49 47-54"/>
    <path fill="#e7bc71" d="M99 87h62v52H99z"/><path d="M110 98h39m-39 10h31m-31 10h29m-29 10h34"/>`,
  'spec002:C10': `
    <path fill="#703d27" d="M19 75h142v67H19z"/><path fill="url(#civic-bronze)" d="M12 136h156v22H12z"/>
    <path stroke="#20333c" stroke-width="12" d="M46 21v91m88-91v91"/>
    <path stroke="#ffc678" stroke-width="6" stroke-dasharray="8 5" d="M46 21v91m88-91v91"/>
    <g fill="url(#civic-bronze)"><circle cx="46" cy="102" r="37"/><circle cx="134" cy="102" r="37"/></g>
    <g fill="#244652"><circle cx="46" cy="102" r="26"/><circle cx="134" cy="102" r="26"/></g>
    <path stroke="#e6ac67" stroke-width="8" d="M46 83v38m-19-19h38m69-19v38m-19-19h38"/>
    <circle cx="46" cy="102" r="9" fill="#ffcf7a"/><circle cx="134" cy="102" r="9" fill="#ffcf7a"/>`,
  'spec002:C11': `
    <path fill="url(#civic-iron)" d="M14 106h152v50H14z"/>
    <path fill="url(#civic-bronze)" d="M5 91h170v19H5zm0 50h170v18H5zM133 42h18v49h-18z"/>
    <path fill="#f5da9d" d="M38 83h90l17 48H54z"/>
    <path d="M62 101h46m-42 11h56"/>
    <path stroke="#85452b" stroke-width="14" d="m94 51 47-10"/>
    <circle cx="75" cy="53" r="40" fill="url(#civic-bronze)"/><circle cx="75" cy="53" r="30" fill="#308383"/>
    <path stroke="#96efe2" stroke-width="8" d="M55 49q4-14 21-16"/><path stroke="#faecb3" stroke-width="6" d="M63 56h24M67 66h10"/>`,
  'spec002:C12': `
    <path fill="#1a4649" d="M27 156V67Q90-22 153 67v89Z"/>
    <path fill="#f9b65d" d="M47 156V74q43-66 86 0v82Z"/>
    <path fill="#754730" d="M24 63h18v90H24zm114 0h18v90h-18z"/>
    <path fill="#e5c48c" d="M29 89h122v46H29z"/><path d="m29 89 61 34 61-34"/>
    <path fill="url(#civic-bronze)" d="M15 130h150v25H15zM90 8l16 17-16 17-16-17Z"/>
    <circle cx="90" cy="118" r="11" fill="#ae472b"/>`,
};

export function stationHardware(doc: Document, roomId: string) {
  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 220 205');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('city-machine');
  // The selections above are fixed original shapes. Never interpolate content strings here.
  svg.innerHTML = `<defs>
    <linearGradient id="civic-bronze"><stop stop-color="#71321e"/><stop offset=".22" stop-color="#ffcc7c"/><stop offset=".56" stop-color="#c77444"/><stop offset="1" stop-color="#703c29"/></linearGradient>
    <linearGradient id="civic-iron"><stop stop-color="#162730"/><stop offset=".47" stop-color="#266864"/><stop offset=".8" stop-color="#19343c"/><stop offset="1" stop-color="#111e26"/></linearGradient>
  </defs>
  <ellipse cx="110" cy="190" rx="103" ry="12" fill="#102531" opacity=".75"/>
  <g fill="none" stroke-linejoin="round" stroke-linecap="round" stroke="#10252e" stroke-width="3">
    <path fill="url(#civic-iron)" d="M13 183v-17l18-12h158l18 12v17q-97 28-194 0Z"/>
    <path d="M11 177q99 28 198 0" stroke="#d29961" stroke-width="4"/>
    <ellipse cx="110" cy="164" rx="96" ry="13" fill="#ae7047"/>
    <ellipse cx="110" cy="162" rx="88" ry="10" fill="#0f1f28"/>
    <g transform="translate(20 3)">${devices[roomId] ?? ''}</g>
  </g>`;
  return svg;
}

// Copyright 2026 John Capobianco. Original engraving CC BY 4.0. Code Apache-2.0.
import type { ProtectionFile } from '../domain/protection-desk';

// The Inspector's reading glasses show what evidence is available. None of
// these lenses is a verdict. All three readings also appear in ordinary text.
const glass = {
  page:'<path fill="#fff0cb" d="M-11-15H5L11-9V15H-11Z"/><path fill="none" stroke="#724224" d="M4-14V-8H10M-7-4H7M-7 1H7M-7 6H3"/>',
  empty:'<rect x="-13" y="-14" width="26" height="28" rx="3" fill="#14383c" stroke="#92eee3"/><path d="M-7 0H7" stroke="#b0fff2" stroke-width="4"/>',
  missing:'<path fill="#ffd177" d="M-13-16H13V11L6 6L0 12L-6 7L-13 14Z"/><path d="M-4-7Q-4-13 1-12Q7-11 4-6L0-3V0M0 3V6" stroke="#47311d" stroke-width="3" fill="none"/>',
};
export function protectionGlass(doc: Document, card: ProtectionFile) {
  const frame = doc.createElement('div');
  frame.className = 'protection-glass';
  frame.setAttribute('aria-hidden','true');
  const plate = doc.createElementNS('http://www.w3.org/2000/svg','svg');
  plate.setAttribute('viewBox','0 0 420 76');
  const lenses = card.kind === 'admission' ? [glass.page,glass.page,card.session ? glass.page : glass.missing]
    : card.kind === 'inspection' ? [card.ticket ? glass.page : glass.missing,card.binding ? glass.page : glass.empty,
      card.missing ? glass.missing : card.acl ? glass.page : glass.empty] : [glass.page,glass.page,glass.page];
  // The drawing includes only fixed paths from this file and lens positions.
  plate.innerHTML = `<defs>
    <linearGradient id="inspection-plate" x1="0" y1="0" x2=".1" y2="1">
      <stop stop-color="#ffe491"/><stop offset=".21" stop-color="#b86a2f"/><stop offset=".45" stop-color="#ffe8ac"/>
      <stop offset=".69" stop-color="#cb7a34"/><stop offset=".94" stop-color="#62391e"/><stop offset="1" stop-color="#de924b"/>
    </linearGradient>
    <radialGradient id="inspection-lens" cx=".39" cy=".32" r=".7">
      <stop stop-color="#61b8ad"/><stop offset=".45" stop-color="#18706c"/><stop offset=".92" stop-color="#072c36"/><stop offset="1" stop-color="#254e50"/>
    </radialGradient>
    <radialGradient id="inspection-light" cx=".45" cy=".35" r=".72">
      <stop stop-color="#fffcd5"/><stop offset=".48" stop-color="#ffba43"/><stop offset="1" stop-color="#a23d1e"/>
    </radialGradient>
    <g id="inspection-stud"><circle r="4.5" fill="url(#inspection-plate)"/><path d="M-2 2L2-2"/></g>
    <g id="inspection-socket" fill="url(#inspection-plate)">
      <path d="M-41-20L-32-28H32L41-20V21L32 28H-32L-41 21Z"/>
      <rect x="-38" y="-22" width="76" height="44" rx="9" fill="#174447"/>
      <circle r="35"/><circle r="30" fill="#6f4228"/>
      <circle r="28" fill="none" stroke="#ffe1a4" stroke-dasharray="1.5 4.36" stroke-width="3.2"/>
      <circle r="25" fill="url(#inspection-lens)"/>
      <path d="M-19-7Q-17-15-8-19" stroke="#d6ffdd" opacity=".8" fill="none" stroke-linecap="round" stroke-width="3"/>
      <path d="M-5-31V-35H5V-31L0-27Z" fill="#ffcb62"/>
    </g>
    <g id="inspection-collar">
      <rect x="-8" y="-23" width="16" height="46" rx="4" fill="url(#inspection-plate)"/>
      <circle r="12" fill="url(#inspection-plate)"/><circle r="8" fill="url(#inspection-light)"/>
      <path stroke="#fff3be" d="M-4-2L-1-5"/>
    </g>
    </defs>
    <ellipse cx="210" cy="66" rx="199" ry="8" fill="#461e10" opacity=".22"/>
    <g stroke="#291e19" stroke-width="2" stroke-linejoin="round">
      <path fill="url(#inspection-plate)" d="M3 19L16 9H404L417 19V57L404 67H16L3 57Z"/>
      <path fill="#133e42" d="M9 21L17 15H403L411 21V55L403 61H17L9 55Z"/>
      <path fill="url(#inspection-plate)" d="M15 29H405V47H15Z"/>
      <path stroke="#ffdc91" d="M16 35H403"/>
      <use href="#inspection-collar" x="140" y="38"/><use href="#inspection-collar" x="280" y="38"/>
      <use href="#inspection-stud" x="20" y="22"/><use href="#inspection-stud" x="400" y="22"/>
      <use href="#inspection-stud" x="20" y="54"/><use href="#inspection-stud" x="400" y="54"/>
      ${lenses.map((cut,i)=>`<g transform="translate(${70+i*140} 38)"><use href="#inspection-socket"/>${cut}</g>`).join('')}
    </g>`;
  frame.append(plate);
  const captions = card.kind === 'inspection' ? ['Ticket','DHCP','ARP ACL']
    : card.kind === 'admission' ? ['Frame','MAC list','802.1X'] : ['Mirror','Table','Cache'];
  const readings = card.kind === 'witnesses'
    ? [card.records.tap,card.records.fdb,card.records.cache].map(record=>record.sec+' s')
    : lenses.map(lens=>lens===glass.missing?'Missing':lens===glass.empty?'Empty':'On file');
  captions.forEach((name,i)=>{
    const caption = doc.createElement('span'), reading = doc.createElement('em');
    reading.textContent = readings[i]!;
    caption.append(name, reading);
    frame.append(caption);
  });
  return frame;
}

// Original cameo engravings. Copyright 2026 John Capobianco. CC BY 4.0.
// Rendering code. Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import moth from './ledger-moth.svg?url';
import seal from './quay-seal.svg?url';
import switchmaster from './canopy-switchmaster.svg?url';
import tree from './canopy-tree.svg?url';
import dyer from './district-dyer.svg?url';
import weaver from './tag-weaver.svg?url';
import bailiff from './root-bailiff.svg?url';
import keeper from './association-keeper.svg?url';
import { residents, type Resident } from '../state/city-companions';
import { canopyImage } from './canopy-art-index';
import { mountPainting } from './city-paintings';

const plates = new Map(Object.entries({ 'arp-seal': seal, 'ledger-moth': moth, switchmaster, 'spanning-tree': tree,
  'district-dyer': dyer, 'tag-weaver': weaver, 'root-bailiff': bailiff, 'association-keeper': keeper }));

// Each small cut is a profile in a signet ring. Long beaks, antennae, plumes and
// caps extend beyond the station roundel to stay distinct at small text sizes.
const eye = '<circle cx="51" cy="43" r="6" fill="#f9ebb9"/><circle cx="53" cy="43" r="3"/>';
const cap = '<path fill="#27605f" d="M24 35L19 20L50 10L68 22L60 34Z"/><path fill="#e2a958" d="M24 32L59 27L73 31L35 38Z"/><circle fill="#ffd579" cx="46" cy="24" r="5"/>';
const bowler = '<path fill="#23474d" d="M21 35Q16 8 41 10Q63 10 63 29L79 34L11 42L13 36Z"/><path stroke="#efae58" d="M23 30L61 25"/>';
const profile = '<path fill="#dd9356" d="M22 40Q21 17 53 24L60 41L70 52L61 55L57 68L38 70L34 59L26 55Z"/><path d="M21 54L13 31L26 21L56 23L45 32L35 37L32 49L26 44Z"/>' + eye;
const helmet = '<path fill="#be7738" d="M18 34Q20 13 42 13Q61 13 65 31L75 35L16 39Z"/><path d="M38 12L48 11L53 32H41Z" fill="#ffd878"/>';
const ear = '<circle fill="#b3693b" cx="28" cy="30" r="15"/><circle fill="#efb382" cx="28" cy="30" r="10"/>';
const feather = '<path d="M36 75Q32 39 44 21Q68 4 75 22L73 31L44 42Z" fill="#72aca3"/>';
const beak = '<path fill="#ebb356" d="M57 38L89 42L61 52Z"/>';
const lamp = '<path d="M72 80V54Q72 41 84 51L86 80M68 55H91M68 78H91" fill="#ffd683"/>';
const letter = '<path fill="#ffe2aa" d="M53 68L86 58L94 78L59 90ZM53 68L74 74L86 58"/><circle cx="74" cy="74" r="4" fill="#a23825"/>';
const goggles = '<circle fill="#cf9247" cx="52" cy="43" r="12"/><circle fill="#418684" cx="52" cy="43" r="8"/><path d="M46 43L52 37" stroke="#fff4ba"/>';
const metal = '<path d="M39 22L60 32L68 52L52 68L24 61L15 34Z" fill="#54908c"/><path d="M39 21L36 62M21 34L37 39L58 35"/>' + eye;
const coat = '<path d="M14 80Q16 67 32 60L56 61L73 83Q43 106 14 80Z" fill="#276463"/><path d="M20 70L43 91L61 68L44 75Z" fill="#e5a456"/>';

const cuts: Readonly<Record<string, string>> = {
  recursive: '<path stroke="#ffe6a9" d="M25 50L9 29L40 39L55 19L85 29L77 63L55 84L29 70ZM36 51L18 16L51 30L74 14L72 53L54 73Z" fill="#913c26"/><path stroke="#ef9960" d="M43 41L54 50L70 36L67 57L55 65L41 56Z"/><circle cx="49" cy="53" r="3" fill="#ffde77"/><circle cx="60" cy="52" r="3" fill="#ffde77"/>',
  'customs-heron': '<path d="M17 75Q70 60 24 39Q12 25 27 24L67 34L50 41Q73 67 46 81Z" fill="#f6e8c4"/><path fill="#c68942" d="M54 30L99 48L50 40Z"/><circle cx="44" cy="33" r="3"/><path fill="#9f472e" d="M10 30L14 10L51 17L61 27Z"/>',
  'copper-postmouse': ear + '<path fill="#bf7647" d="M22 60L25 45Q38 17 57 37L78 54L56 67L39 69Z"/>' + eye + '<circle cx="77" cy="54" r="4"/><path d="M62 53L86 45M62 56L90 62"/>' + letter,
  'preamble-drummer': metal + '<path fill="#c64332" d="M23 33L17 8L59 13L66 32ZM53 65L82 60L85 76L56 84Z"/><g stroke="#ffd888"><path d="M25 15L28 29M34 16L37 29M44 17L47 29M55 17L57 29M68 64L85 29M72 59L65 40"/></g>',
  'padding-tailor': profile + bowler + '<path fill="#ffe3ac" d="M22 56L38 70L50 65L52 79L36 75L20 79Z"/><path stroke="#ffdf97" d="M12 71L20 79M23 78L29 86M79 35L69 80M75 43Q95 49 87 70" fill="none"/>',
  'crc-smith': profile + '<path d="M31 51L55 57L65 51L63 69L42 82L29 71Z" fill="#542820"/>' + helmet + goggles + '<path d="M78 82L83 46M74 43L92 45L91 55L73 50Z" fill="#8fb6a1"/>',
  'address-bellringer': profile + '<path d="M17 38Q9 18 32 15L57 2L53 21L72 29L49 39L40 24Z" fill="#a8512e"/><path fill="#e6b759" d="M69 75Q77 64 74 54Q84 43 88 55L92 75ZM70 75H92"/><circle cx="81" cy="79" r="4" fill="#ffdc8a"/>',
  'cache-otter': '<ellipse fill="#85462b" cx="37" cy="44" rx="26" ry="24"/><circle fill="#b7683a" cx="23" cy="28" r="7"/><path fill="#f7c180" d="M29 53Q39 40 57 48Q86 53 52 70L30 69Z"/>' + eye + '<circle cx="64" cy="51" r="5"/><path d="M48 53L78 44M48 58L77 60M35 80L74 69" stroke="#ffe4a7"/>',
  'quay-lamplighter': profile + '<path d="M14 55L8 21L39 9L56 13L68 28L43 25L27 38L29 61Z" fill="#7c4631"/><path d="M9 24L49 11" stroke="#ffdc88"/>' + lamp,
  'voice-finch': '<path d="M27 66L15 41L26 13L42 26L54 22L64 34L59 53L41 72Z" fill="#ce5035"/><path d="M30 40L49 48L62 44L56 65L37 73Z" fill="#fbe5b2"/>' + eye + beak + '<path d="M75 28L88 21M76 57L89 63" stroke="#fff1ab"/>',
  'native-ferryman': profile + '<path d="M10 31L36 11L75 24L80 38L53 29L9 42Z" fill="#dda44a"/><path fill="#70503a" d="M67 86L84 17L94 25L81 65L78 59L72 86Z"/>',
  'bpdu-courier': feather + metal + cap + letter,
  'rooftop-swift': '<path fill="#0c2e3a" d="M30 69L4 9L44 33Q65 19 72 36L87 43L62 45L48 67Z"/><path fill="#e8d8b0" d="M31 49L67 42L47 67L35 64Z"/><path stroke="#f6bd68" d="M14 22L33 38L16 32M29 45L23 38"/><circle fill="#ffd786" cx="57" cy="35" r="4"/>',
  'lacp-chainwright': metal + helmet + '<g stroke="#f5cc80" fill="none" stroke-width="4"><ellipse cx="74" cy="36" rx="6" ry="10"/><ellipse cx="74" cy="52" rx="5" ry="10"/><ellipse cx="74" cy="68" rx="6" ry="10"/></g>',
  'optical-diver': '<path d="M20 51Q14 16 40 18V10H54V17Q73 20 72 56L57 67L29 66Z" fill="#bb7038"/><circle fill="#265c62" stroke="#f6cb72" stroke-width="5" cx="51" cy="42" r="19"/><path stroke="#91f7eb" fill="none" d="M31 42L86 37L91 30M40 38L50 28M73 51Q93 52 83 72"/>',
  'mirror-inspector': profile + bowler + '<path d="M52 43L87 75" stroke="#784b31" stroke-width="5"/>' + goggles,
  'wilderness-postmistress': profile + cap + '<path fill="#e5ccac" d="M28 39Q18 67 13 62L8 45L14 30Z"/><path d="M15 58L20 50L25 53" stroke="#d0763d"/>' + letter,
};

function portraitPath(slug: string) {
  if (slug === 'spanning-tree') return canopyImage('tree');
  if (slug === 'switchmaster') return canopyImage('switchmaster');
  return import.meta.env.BASE_URL + 'assets/spec002/images/portraits/' + slug + '.webp';
}

export function speakerPortrait(speaker: string, drawing: string) {
  const resident = residents.find(r => speaker === r.name || speaker === 'The ' + r.name);
  return resident ? portraitPath(resident.id.slice('spec002:CHAR-'.length)) : drawing;
}

export function addCameo(parent: HTMLElement, person: Resident) {
  const doc = parent.ownerDocument;
  const slug = person.id.slice('spec002:CHAR-'.length);
  const plate = plates.get(slug);
  mountPainting(parent, portraitPath(slug), 'portrait', () => {
    if (!plate) {
      const cut = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
      cut.setAttribute('aria-hidden', 'true');
      cut.setAttribute('viewBox', '0 0 100 100');
      // Closed, authored path constants only.
      cut.innerHTML = '<g stroke="#251f20" fill="#17242a" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round"><circle cx="50" cy="50" r="47" fill="#163d40" stroke="#ce9444"/><circle cx="50" cy="50" r="43" fill="#316566" stroke="#ffeb9f" stroke-dasharray="1 5"/>' + coat + cuts[slug] + '</g>';
      return cut;
    }
    const image = doc.createElement('img');
    image.alt = '';
    image.onerror = () => image.remove();
    image.src = plate;
    return image;
  });
}

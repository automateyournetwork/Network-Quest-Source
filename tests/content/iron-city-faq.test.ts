// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { beforeWebUpdate } from './faq-editions';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import world from '../../content/spec002/world.json';
import hall from '../../content/spec002/rooms/C11.json';
import docket from '../../content/spec002/items/hearing-docket.json';
import policy from '../../src/services/campaign-policy.generated.json';
import { prepareDispatch } from '../../src/state/canopy';
import { initialCityRun } from '../../src/state/navigation';
import { serviceOrders, shutdownOrder } from '../../src/ui/span-instrument';
import octets from '../fixtures/spec002/ethernet-octets.json';
import neighbors from '../fixtures/spec002/neighbor-resolution.json';
import stable from '../fixtures/spec002/tree-stable.json';
import changes from '../fixtures/spec002/tree-events.json';
import { chapters as manual } from '../../src/manual/iron-city/chapters';
import { findings } from '../../src/state/aviary';
import { practiceTray, wireLabels } from '../../src/state/city-practices';
import aviary from '../../content/spec002/rooms/C08.json';
import ferry from '../../content/spec002/rooms/C10.json';
import voice from '../../content/spec002/exhibits/voice-port.json';
import vlan from '../fixtures/spec002/vlan-trunks.json';
import guards from '../../content/spec002/exhibits/guard-reports.json';
import optical from '../../content/spec002/quests/optical-gangway.json';
import radio from '../../content/spec002/quests/well-heard-stranger.json';
import desks from '../fixtures/spec002/discovery-guards.json';
import instruments from '../fixtures/spec002/lacp-wlan.json';
import crossovers from '../fixtures/spec002/cross-realm.json';

const faq = readFileSync('public/guides/iron-city-faq.txt', 'utf8');
const fold = (s: string) => s.replaceAll('’', "'").replaceAll('·', '|').replace(/\s+/g, ' ').trim();
const headings = [...faq.matchAll(/^\[([A-Z0-9]+)\] (.+)\n=+$/gm)];
const index = faq.slice(0, headings[0]?.index);
const codes = (s: string) => [...s.matchAll(/\[([A-Z0-9]+)\]/g)].map(m => m[1]!).sort();
const chapters = new Map(headings.map((m, i) => [m[1]!, faq.slice(m.index, headings[i+1]?.index)]));
function read(code: string) {
  const chapter = chapters.get(code);
  if (!chapter) throw new Error('No FAQ heading for ' + code);
  return fold(chapter);
}

it('prints at 77 columns with one LF per line, edition, credit and early spoiler warning', () => {
  expect(faq).not.toMatch(/[^ -~\n]| $/m);
  expect(faq).toMatch(/[^\n]\n$/);
  expect(Math.max(...faq.split('\n').map(row => row.length))).toBeLessThanOrEqual(77);
  expect(index).toContain('FULL SPOILERS');
  expect(index).toContain('December 2026 | Spec002 | Campaign data 2.0.0');
  expect(read('END')).toContain('https://creativecommons.org/licenses/by/4.0/');
});

it('resolves every lookup to one indexed heading and names every room from the world', () => {
  const all = [...chapters.keys()].sort();
  expect(headings).toHaveLength(all.length);
  expect(codes(index)).toEqual(all);
  expect([...faq.matchAll(/^\[([A-Z0-9]+)\]/gm)].map(m => m[1]).sort()).toEqual(all);
  expect([...new Set(codes(faq))]).toEqual(all);
  for (const room of world.rooms) {
    const id = room.id.slice(-3);
    expect(read('I' + id)).toContain(id + ' ' + fold(room.name).toUpperCase());
  }
});

it('draws each walk and the Iron Threshold exactly once, independent of line direction', () => {
  const edge = (a: string, b: string) => [a,b].sort().join(' -- ');
  const streets = [...chapters.get('MAP')!.matchAll(/^ +[CR]\d{2}(?: -- C\d{2})+$/gm)].flatMap(m => {
    const line = m[0].trim().split(' -- ');
    return line.slice(1).map((next,i) => edge(line[i]!,next));
  });
  expect(streets.sort()).toEqual([...world.walkEdges,world.door]
    .map(e => edge(e.from.slice(-3),e.to.slice(-3))).sort());
});

it('uses the two measured checksums and keeps Quay and Hall gateway addresses separate', () => {
  for (const id of ['c02-good','c02-corrupt-pad']) {
    expect(read('IC02')).toContain(octets.cases.find(c => c.id === id)!.expected.computedFcsHex);
  }
  const {p2: peer, p3: gateway} = neighbors.snapshot.ports;
  expect(read('IC04')).toContain('Envelope destination MAC ' + peer.mac);
  expect(read('IC04')).toContain('Envelope destination MAC ' + gateway.mac);
  expect(read('COURIER')).toContain(gateway.mac);
  expect(read('IC12')).toContain('Remote IPv4 ' + neighbors.deliveries.remote4.destinationIp);
  expect(read('IC12')).toContain('Gateway MAC ' + hall.stations.gateway.mac);
  expect(read('IC12')).not.toContain(gateway.mac);
  expect(read('IC12')).toContain('Next observer ________');
});

it('spells out every settled Canopy role and the new cost to Cedar after the break', () => {
  for (const [port,end] of Object.entries(stable.settledTree.ends)) {
    expect(read('IC09')).toContain(port + ' ' + end.role + ' / ' + end.state);
  }
  expect(read('IC09')).toContain('Total root cost ' + changes.linkLoss.settled.rootCosts.C);
});

it('puts the actual closure and job terms before each dispatch confirmation', () => {
  const offers = prepareDispatch({
    ...initialCityRun('00000000-0000-4000-8000-000000000001'), completedObjectiveIds:['spec002:O05'],
  }, () => true);
  if (offers?.kind !== 'ready') throw new Error('Dispatch unavailable');
  for (const job of offers.assignments) {
    const crew = world.charters[job.option];
    const code = job.option === 'span-works' ? 'SPAN' : 'COURIER';
    const review = read('DISPATCH').split('Review ' + job.name + ' ---')[1]!;
    const [terms,after] = review.split('Back to preparation Confirm ' + job.name);
    expect(terms).toContain(fold(`${job.name} Send the only crew to ${job.destination}? ${job.closure} ${job.order}`));
    expect(after).toContain('[' + code + ']');
    expect(read(code)).toContain(crew.roomId.slice(-3) + ' | ' + crew.name.toUpperCase() + ' | ' + crew.job.toUpperCase());
    expect(read('IC11')).toContain(docket.pages[job.option] + ' (' + crew.name + ')');
    expect(read('IC11')).toContain(crew.action);
  }
});

const paths = [
  ['SPAN1','span-works','IC-E1'], ['SPAN3','span-works','IC-E3'],
  ['COURIER2','courier-escort','IC-E2'], ['COURIER3','courier-escort','IC-E3'],
] as const;

it('indexes every legal signature pair and no other pairing', () => {
  const expected = Object.entries(policy.verdictsByCharter)
    .flatMap(([crew,orders]) => orders.map(id => world.charters[crew as keyof typeof world.charters].name.toUpperCase() + ' + ' + id));
  expect(headings.flatMap(h => h[2]!.match(/.+ \+ IC-E\d/g) ?? []).sort()).toEqual(expected.sort());
  expect(read('PORT')).toContain('Reply confirmed at C3 and C5 saw 0 copies');
  expect(read('JACK')).toContain('Reply confirmed at C4 and C5 saw 0 copies');
});

for (const [code,crew,id] of paths) {
  it(code + ' gives the exact warning before signing and names the resulting debrief', () => {
    const order = id === 'IC-E3' ? shutdownOrder(crew) : serviceOrders[id];
    const [before,after] = read(code).split('Back to preparation Sign ' + order.name);
    expect(before).toContain(world.charters[crew].name.toUpperCase() + ' + ' + id + ' ' + order.name.toUpperCase());
    expect(before).toContain('Review ' + order.name);
    expect(before).toContain('Sign ' + order.name + '? ' + world.charters[crew].name + ' | ');
    expect(before).toContain(fold(order.warning));
    expect(after).toContain('Continue to the city debrief');
    expect(after).toContain('Read ' + order.name);
    expect(after).toContain('[IC12]');
  });
}

it('separates binding signatures from the save slot and spells out replay losses and history', () => {
  expect(read('DISPATCH')).toContain('This guest choice is binding in this tab. It uses no account slot.');
  expect(read('DISPATCH')).toContain('even if you restore an earlier save');
  expect(read('SAVE')).toContain('Confirm replacement overwrite the one slot');
  const replay = read('REPLAY');
  expect(replay).toContain('All eight objectives (O01-O08) reset');
  expect(replay).toContain('Keep your Underworld completion, route, inventory and caveats.');
  expect(replay).toContain('signed outcomes stay in the retired journal');
  expect(replay).toContain('This guest replay is binding in this tab. It uses no account slot.');
  expect(replay).toContain('Your manual save stays where you left it.');
  expect(replay).toContain('Back to preparation Retire this run and replay from C01');
});

it('pins Volume I Edition 1.2 and resolves the Volume II manuscript and library references', () => {
  const first = readFileSync('public/guides/network-quest-faq.txt');
  // Undo the three-world notes, bookmark updates, shared slots and source attribution.
  // Compare everything else, including every solution, to the two prior digests.
  const text = first.toString('utf8');
  const project = 'https://github.com/automateyournetwork/Network-Quest';
  const published = '  Published source for the earlier two-realm edition\n  ' + project + '-Source\n';
  const issued = (s: string) => {
    expect(s.split(published)).toHaveLength(2);
    expect(s).not.toContain(project + '\n');
    return s.replace(published, '  Project and current source\n  ' + project + '\n');
  };
  const insert = text.slice(text.indexOf('  One letter, three journeys.'), text.indexOf('  FULL SPOILERS'));
  expect(insert).toContain('Walk to a stop or an exit');
  expect(insert).toContain('Talk to the crew');
  expect(insert).toContain('C12');
  const cityViews = `For a lighter picture, choose Low detail in Scene. Illustrated brings
back the full picture. Read opens the caption and the station report.
Press Q at a room target to read the reply and Escape to return there.
In Sound and reading, try larger text or Reduced motion. Escape returns
you to the same stop.

`;
  expect(faq.split(cityViews)).toHaveLength(2);
  const cityMenu = 'Game > Return to title keeps this room in the tab. Use Resume Level 2\nto come back. Resume Level 1 and Resume Level 3 work in their own worlds.\nReturning to the title does not save. After a direct city start, choose\nPlay Level 1 to keep the city run. New Adventure starts over.\nI opens Inventory, N opens Notebook and C opens Compendium. Open Party\nto check your crew. Scene lists available targets and exits for each verb.\nThe Level 3 Expedition register uses the same account slot where available.\nA new city verdict or replay leaves your original expedition intact.\nThe account remembers your decision even if you reload the older room.\nUse Save here or Game > Expedition register in the Wilderness. Choose\nUpdate account save before signing or restarting there if prompted.\nIf the Expedition register loses a reply, keep this tab open. Choose\nResume first import or Retry same operation to check that request.\nReview account instead reads the slot without saving or loading. If\nthe read fails, choose Read account again. If sign-in expires, sign\nback in with the same account and compare both copies before choosing.\nIn Notebook, choose Guides for the room map. Evidence keeps captions.\nIf a line runs long, choose Read for the full caption. Open Game > Controls\nfor the route to the next world. Sound and reading has the volume controls.\n\n';
  for (const guide of [text, faq, readFileSync('public/guides/wilderness/faq.txt', 'ascii')]) {
    for (const label of ['Walk', 'Look', 'Talk', 'Use', 'Inventory', 'Notebook', 'Compendium', 'Party',
      'Scene', 'Evidence', 'Guides', 'Game', 'Controls', 'Sound and reading', 'Read', 'Low detail', 'Text scene', 'Reduced motion', 'R12', 'C01', 'C12',
      'Postern', 'Return to title', 'Resume Level 1', 'Resume Level 2', 'Resume Level 3', 'Expedition register', 'Update account save',
      'Resume first import', 'Retry same operation', 'Review account instead', 'Read account again'])
      expect(fold(guide)).toContain(label);
  }
  expect(text).toContain('Each account has one slot for all three levels. A new run starts in memory.');
  expect(faq).toContain('one save slot per account for the whole adventure across all three levels.');
  expect(faq.split(cityMenu)).toHaveLength(2);
  const underworld = beforeWebUpdate('network-quest-faq', text)
    .replace(insert, '')
    .replace('Each account has one slot for all three levels. A new run starts in memory.', 'Each account has one slot for both levels. New Adventure starts in memory.')
    .replace(/   manual\/#atlas\/R01 [^]*?(?=\n\n\[MAP\])/, `   manual/iron-city/#atlas/C01      Start at Threshold Customs in Volume II
   guides/iron-city-faq.txt          Iron City walkthrough, full spoilers

The Iron City is playable. Try the Canopy exercise in the book without
changing your adventure. Only Layers 3 through 7 are previews.
`)
    .replace('  Three-world update / 26 DEC 2026     Controls, saving and Volume III.\n', '');
  const city = beforeWebUpdate('iron-city-faq', faq)
    .replace(cityViews, '').replace(cityMenu, '')
    .replace(/The same letter travels from R12[^]*?(?=\n\[ACCESS\])/, '')
    .replace('one save slot per account for the whole adventure across all three levels.', 'one save slot per account for the whole adventure, both levels together.')
    .replace('All realms share two travelling', 'Both realms share two travelling')
    .replace(/  Three-world update [^]*?(?=  Network Quest original writing)/, `  This edition accompanies the two-realm game. The December 3 Underworld
  FAQ describes the earlier edition, when the city door was still shut.
`);
  expect(createHash('sha256').update(issued(underworld)).digest('hex')).toBe('4e9ac9f545320afe0cd10e16000595ba5f5c9ad89758cdbde55c3e4155a69ec7');
  expect(createHash('sha256').update(issued(city)).digest('hex')).toBe('39181b92eb595735ebe9838646382c5af22a054f23bf4b977846307dbe20e98f');
  const library = readFileSync('src/manual/reference.ts','utf8').split('\n').filter(line => line.includes('guides/iron-city-faq.txt'));
  expect(codes(library.join(' '))).toEqual(['IC01','KEY','REPLAY']);
  const references = new Set([...codes(JSON.stringify(manual)), ...codes(library.join(' '))]);
  expect(references.size).toBeGreaterThanOrEqual(19);
  for (const code of references) expect(chapters.has(code),code).toBe(true);
  expect(read('END')).toContain('Volume II | 13 DEC 2026');
});

const choice = (menu: Record<string,string>, key: string) => {
  if (!menu[key]) throw Error('Missing choice ' + key);
  return fold(menu[key]);
};

it('pairs each of the six flights with its actual finding and distinguishes the two desk deliveries', () => {
  for (const {id,expected} of instruments.wlan.cases) {
    const number = aviary.flights[id as keyof typeof aviary.flights].name.split(' ')[0];
    const observed = expected.receipt ? (expected.air === 'east' ? 'East' : 'West') + ' ACK. Tag 20. Desk received W1.'
      : expected.ack ? 'West ACK. Perch ' + (expected.admittedVid ? 'admits tag 10.' : 'rejects tag 20.')
      : (expected.association ? 'West associated.' : 'Visitor only.') + ' No ACK or tag.';
    expect(read('IC08')).toContain([number, observed, choice(findings,expected.finding)].join(' '));
  }
  expect(read('IC08')).toContain('fresh radio test see [X3]');
});

it('accounts for all thirteen copper crossings by carrying links, nominal rate and receipt count', () => {
  const {bundleTables,probeTraces,cases} = instruments.lacp;
  const printed = [...chapters.get('IC10')!.matchAll(/^    ([IVX ]+?) {2,}(m1 and m2|m[12] only|none) +(\d+) +(\d)$/gm)]
    .flatMap(([,ids,links,rate,count]) => ids!.split(' ').map(id => [id,links,rate,count].join(' ')));
  const expected = cases.map(({id,expected}) => {
    const number = ferry.crossings[id as keyof typeof ferry.crossings].name.split(' ')[0];
    const bundle = bundleTables[expected.bundle as keyof typeof bundleTables];
    const marks = probeTraces[expected.trace as keyof typeof probeTraces];
    const active = bundle.dataMembers;
    const links = active.length === 1 ? active[0] + ' only' : active.join(' and ') || 'none';
    return [number,links,bundle.nominalMbps,marks.filter(mark => mark[2]).length].join(' ');
  });
  expect(printed.sort()).toEqual(expected.sort());
  expect(read('IC10')).toContain('optical ticket see [X2]');
});

it('keeps the loan findings separate from the ordinary registers, including historical readings', () => {
  for (const {id,expected} of crossovers.X2.snapshots) {
    const number = optical.setups[id as keyof typeof optical.setups].name.split(' ')[0];
    expect(read('X2')).toContain([number,expected.egressF2 ?? 'No copy',choice(optical.findings,expected.ticket)].join(' '));
  }
  for (const {id,expected} of crossovers.X3.snapshots) {
    const number = radio.setups[id as keyof typeof radio.setups].name.split(' ')[0];
    const row = chapters.get('X3')!.split('\n  ' + number + ' ')[1]!.split(/\n  [IVX]+ |\n\n/)[0]!;
    expect(fold(row).endsWith(choice(radio.findings,expected.ticket)),id).toBe(true);
  }
  expect(read('X1')).toContain('4E 51 at offset 42');
  expect(read('X2')).toContain('Vault (R06). Open Ferry meter. Inspect pair. Measure m2.');
  expect(read('X3')).toContain('Skywell (R07). Open Aviary receiver. Inspect sightline.');
  expect(read('X3')).toContain('Walk back to R08. Open Aviary receiver again. Measure radio.');
  expect(read('X3')).toContain('Revision 2, tick 13 describes earlier admission');
  for (const code of ['X2','X3']) expect(read(code)).toContain('Return kit');
});

it('checks the five delivery labels and the ten guard findings against the independent case records', () => {
  const slips = [...chapters.get('NEIGHBOR')!.matchAll(/^  \d .+? {2,}(\S+) +(.+)$/gm)];
  expect(slips.map(([,expired,ports]) => [expired,fold(ports!)])).toEqual(desks.discovery.cases.map(({expected}) => {
    const lead = expected.leads[0];
    const key = expected.expired[0] as keyof typeof desks.discovery.records | undefined;
    return [key ? desks.discovery.records[key].localPort : 'None',lead ? [lead[1],lead[3]].join(' ') : 'Hold at Exchange'];
  }));
  for (const [i,{expected}] of desks.guards.cases.entries()) {
    const {finding,residual,response} = expected;
    expect(read('GUARDS')).toContain([i+1, choice(guards.findings,finding), choice(guards.residuals,residual),
      choice(guards.actions,response)].join(' '));
  }
  expect(read('GUARDS')).toContain('Walking away clears this practice');
});

it('distinguishes admission, inspection, and the limits of the witnesses at the fourteenth desk case', () => {
  const paper = read('PROTECT');
  const labels = {
    permitted:'Permit this source', 'drop-restrict-port-up':'Drop frame | port stays up',
    admitted:'Admitted', withheld:'Withheld', 'insufficient-evidence':'Insufficient evidence',
    permit:'Permit after check', drop:'Drop', 'pass-without-inspection':'Pass without inspection',
    press:'Current DHCP binding', pressPermit:'Matching ARP ACL', 'no-applicable-permit':'No applicable permit',
    'acl-page-unavailable':'ACL page unavailable', 'ingress-trust':'Trusted ingress', 'record-local-check':'Record the local check',
    'request-approved-policy':'Request approved static policy', 'request-binding':'Request a current binding',
    'request-vlan-acl':'Obtain missing VLAN ACL page', 'request-asset-ticket':'Obtain the asset ticket', 'record-trust':'Record trust only',
  };
  expect(paper).toContain('Person known? to Unestablished on every page');
  for (const [i,{expected}] of desks.admission.cases.entries()) {
    expect(expected.person).toBe('unestablished');
    expect(paper).toContain([i+1,choice(labels,expected.source),choice(labels,expected.ordinaryDataAtControlledPort)].join(' '));
  }
  for (const [i,{expected}] of desks.inspection.cases.entries()) {
    const n = i + 5;
    const number = n===6 || n===7 ? '6,7' : n===10 || n===11 ? '10,11' : n;
    expect(paper).toContain([number,...[expected.disposition,expected.basis,expected.response].map(v=>choice(labels,v))].join(' '));
  }
  expect(paper).toContain('New errors ' + desks.witnesses.expected.inputErrorDelta + ' Quay receipt Unobserved Who and why? Insufficient evidence');
});

it('aligns the trunk VID and both copy triples on all seven phone letters, including rejected frames', () => {
  const rows = chapters.get('PHONE')!.split('\n').filter(line => /^  [1-7] /.test(line));
  const readings = Object.keys(voice.letters).map(id => {
    const { hops, edgeCopies } = vlan.cases.find(c => c.id === id)!;
    const trunk = hops[1]?.admitVid ?? '--';
    return trunk + '       ' + edgeCopies.slice(0,3).join(' ') + '    ' + edgeCopies.slice(3).join(' ');
  });
  // Compare the raw columns before folding white space. Trunk, West and East start at 49, 58 and 67.
  expect(rows.map(line => line.slice(48))).toEqual(readings);
});

it('matches all eleven printed practice turns to their trays, including the two opposite choir orders', () => {
  for (const [kind,code] of [['sort','STAMP'],['loom','LOOM'],['choir','CHOIR']] as const) {
    const tray = practiceTray(kind);
    if (!tray.ok) throw Error(tray.message);
    const paper = read(code);
    let from = 0;
    for (const turn of tray.turns) {
      const answer = turn.kind === 'sort' ? turn.mac + ' ' + turn.answer
        : turn.kind === 'loom' ? turn.answer.map(value => wireLabels[value]).join(' ') : turn.answer;
      const at = paper.indexOf(answer,from);
      expect(at,answer).toBeGreaterThanOrEqual(from);
      from = at + answer.length;
    }
    for (const control of ['Retry','Play again','Exit practice','Escape']) expect(paper).toContain(control);
  }
});

it('shows both optional field kits from invitation through level two, including full party and solo alternatives', () => {
  for (const [code,name,skill,upgrade] of [['MOTH','Ledger Moth','Bookmark tables','Align rows'],
    ['SEAL','ARP Seal','Annotate mapping','Compare neighbours']] as const) {
    const paper = read(code);
    for (const control of ['Talk to '+name,'Solo evidence','Invite '+name,'Travel with '+name,skill,'Upgrade '+name,upgrade,'Rest '+name])
      expect(paper).toContain(control);
  }
  expect(read('MOTH')).toContain('History | stale');
  expect(read('MOTH')).toContain('If full, select a traveller under Companion');
  expect(read('SEAL')).toContain('Set Letter to Outer isles | 203.0.113.42 and Trial to Usable entry');
});

it('separates a rewind, a debrief, loading the older slot, and a new city run', () => {
  expect(read('RETRY')).toContain('Stale | Retry from Preparation');
  expect(read('CONTINUE')).toContain('Confirm Continue to Encounter Preparation');
  expect(read('CONTINUE')).toContain('Continue to the city debrief');
  const restore = read('RESTORE');
  for (const label of ['Continue as guest','Restore Save','Cancel','Discard current progress and load','Resume adventure',
    'C11 with O07','6 | Hear the shutdown debrief','earn O08 again','Save preserved']) expect(restore).toContain(label);
  expect(read('REPLAY')).toContain('The old manual save cannot reverse a confirmed replay.');
  expect(read('REPLAY')).toContain('Earlier Iron City runs');
});

it('keeps the refund window consistent across wrapped instructions and explains concurrent orders', () => {
  const access = read('ACCESS');
  expect([...access.matchAll(/\b(\d+) days?\b/g)].map(match => match[1])).toEqual(['7', '7']);
  expect(access).toContain('Two full-price orders cost US$11.98');
  expect(access).toContain('A dispute pauses access from that payment');
});

it('pairs a locked city return with the crossing and keeps a direct start separate in both volumes', () => {
  const first = fold(readFileSync('public/guides/network-quest-faq.txt', 'utf8').split('[KEY] FIRST FIVE MINUTES')[0]!);
  const instructions = read('ACCESS').split('Returning from a locked city visit ')[1]!.split(' For access, every action')[0]!;
  expect(first).toContain(instructions);
  for (const phrase of ['C04 through C12', 'still own it and crossed from R12',
    'choose Return to the Iron Threshold.', 'If the scene fails to load, choose Return to the Iron Threshold in text mode',
    'You resume at R12', 'city run stays intact and Level 2 stays locked', 'Save and wait for confirmation',
    'Play Level 1 | The Underworld to begin at R01', 'Loading discards unsaved changes']) {
    expect(instructions).toContain(phrase);
  }
});

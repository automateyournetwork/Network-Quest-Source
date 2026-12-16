// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import customs from '../../content/spec002/rooms/C01.json';
import foundry from '../../content/spec002/rooms/C02.json';
import exchange from '../../content/spec002/rooms/C03.json';
import quayRoom from '../../content/spec002/rooms/C04.json';
import voice from '../../content/spec002/exhibits/voice-port.json';
import neighbors from '../../content/spec002/quay-neighbors.json';
import aviaryRoom from '../../content/spec002/rooms/C08.json';
import frontier from '../../content/spec002/rooms/C12.json';
import type { createGuestCityVisit } from '../app/iron-city-visit';
import { shortName } from '../domain/ferry-watch';
import { shortId } from '../state/canopy-reading';
import { crewAccess } from '../state/city-walk';
import { ironThresholdHandover } from '../state/repair-handover';
import { choiceLabel } from './campaign-progress';
import { replyState, pathOf, portState } from './canopy-notes';
import { jackVid } from '../domain/district-dyers';
import { parseMacAddress } from '../domain/mac-address';
import type { CanopyReading } from '../state/canopy-reading';
import { companionEvidence } from '../state/city-companions';
import { readCityIncident } from '../state/city-incident';
import { jobReceipt } from '../state/crew-orders';
import { posternReading, signedHallReceipt } from '../state/postern';
import type { CampaignState, CityRun } from '../state/types';

type Instruments = Pick<ReturnType<typeof createGuestCityVisit>['instruments'],
  'ticket' | 'quay' | 'dyers' | 'loom' | 'court' | 'aviary' | 'ferry'>;
export type PlateContext = { instruments: Instruments; canopy?: () => { view: CanopyReading; field: boolean } };
interface Plate {
  slug: string;
  title: string;
  marks: string[];
  note: string;
  prompt: string;
  fields: [string, string][];
  reverse?: string;
  labels?: string[];
}
export type PlatePair = [Plate, Plate];
const short = (id: string) => id.replace(/^spec002:/, '');
const hex = (bytes: ArrayLike<number>) => Array.from(bytes, value => value.toString(16).padStart(2,'0')).join(' ').toUpperCase();
const retired = 'No earlier reading here.';

function receiving(run: CityRun, { ticket }: Instruments): PlatePair {
  const down = [...run.journal.evidence].reverse().find(e => e.roomId === customs.id && e.profileId === 'spec002:X1-customs-v1'
    && e.stepId === 'look-carrier' && e.fields['carrier'] === false && e.stale);
  const strip = hex(customs.strip.octets);
  return [{
    slug: 'receiving-instrument', title: 'Receiving instrument',
    marks: ['Bench meter', 'Carrier lamp'],
    labels: [ticket.reading ? ticket.passes ? 'PASS' : 'FAIL' : '—',
      ticket.carrierReading ? ticket.carrier ? 'UP' : 'DOWN' : '—'],
    note: 'The dark lantern shows the lamp at rest. Look at the indicator to take a reading.',
    prompt: 'Fit another lead and test it. Which observations belong to this connection?',
    fields: [
      ['Earlier lamp', down ? 'Down · stale · attempt ' + down.attempt + ' · revision ' + down.configurationRevision : retired],
      ['Now · attempt ' + ticket.attempt + ' · revision ' + ticket.revision, customs.bench[ticket.bench].label],
      ['Meter', ticket.reading ?? 'Use the bench to measure this connection.'],
      ['Lamp', ticket.carrierReading ?? 'No reading on this connection.'],
    ],
  }, {
    slug: 'two-byte-letter', title: 'Two-byte letter',
    marks: [strip, customs.strip.label],
    labels: strip.split(' '),
    note: 'The loupe shows two octets from the letter. Each pair of hexadecimal digits fills one space.',
    prompt: 'Follow this scrap from Customs to the Frame Foundry. Where does it sit inside the envelope?',
    fields: [
      ['First octet · N', '4E · 01001110'],
      ['Second octet · Q', '51 · 01010001'],
      ['Foundry press', ticket.stripLoaded ? 'Strip loaded.' : 'Strip waiting to be loaded.'],
    ],
  }];
}

function press({ ticket }: Instruments): PlatePair {
  const frame = foundry.frame;
  const intact = ticket.trace?.steps.filter(s => s.stepId.startsWith('intact-')).at(-1)?.reception;
  const nicked = ticket.trace?.steps.filter(s => s.stepId.startsWith('damaged-')).at(-1)?.reception;
  function comparison(reading: typeof intact) {
    return reading?.suppliedFcs ? hex(reading.suppliedFcs) + ' / ' + hex(reading.computedFcs) + ' · ' + reading.outcome
      : 'Awaiting the receiver.';
  }
  return [{
    slug: 'envelope-cutaway', title: 'Envelope cutaway',
    marks: ['6 + 6 + 2', '40 + 6', '4 octets'],
    note: 'The untagged frame runs from the destination address through the seal. Preamble and start delimiter lie outside.',
    prompt: 'Count the fields in the Foundry pattern. The letter fits inside the 40 octets of data.',
    fields: [
      ['Destination · source', frame.destination.replaceAll(' ',':') + ' · ' + frame.source.replaceAll(' ',':')],
      ['EtherType', frame.etherType + ' · IPv4'],
      ['Data · pad', '40 octets including NQ · 6 octets of padding'],
      ['Frame check sequence (FCS)', '4 octets · 64 in the whole frame'],
    ],
  }, {
    slug: 'broken-impression', title: 'Broken impression',
    marks: ['Received FCS', 'Calculated FCS'],
    note: 'Each seal covers destination through pad. Compare the two sets of four bytes in capture order.',
    prompt: 'Send both specimens on the same connection. Look for a difference even when NQ is unchanged.',
    fields: [
      ['Current bench · revision ' + ticket.revision, customs.bench[ticket.bench].label + ' · attempt ' + ticket.attempt],
      ['Intact · received / calculated', comparison(intact)],
      ['Nicked · received / calculated', comparison(nicked)],
    ],
  }];
}

function addresses(run: CityRun): PlatePair {
  const address = exchange.stations.B.mac;
  const first = address.slice(0,2);
  const bits = parseInt(first,16).toString(2).padStart(8,'0');
  const parsed = parseMacAddress(address, 'source');
  const { move, other } = companionEvidence(run);
  type Row = NonNullable<typeof move>['before'][number];
  const station = (row: Row) => row.mac === address && row.vid === 10;
  const before = move?.before.find(station), after = move?.after.find(station);
  const place = (row?: Row) => row ? short(row.portId) + ' · last seen at tick ' + row.lastSeenTick : 'Awaiting the move.';
  return [{
    slug: 'first-octet-proof', title: 'First octet proof',
    marks: [first, bits],
    labels: [...bits],
    note: 'Read the printed bits with the least significant bit on the right.',
    prompt: 'Read the first octet of B’s stamp. The last two bits have separate jobs.',
    fields: [
      ['Station B', address],
      ['Rightmost · individual/group', bits.at(-1) + ' · ' + parsed.addressClass],
      ['Next left · universal/local', parsed.ulBit + ' · universal bit pattern'],
    ],
  }, {
    slug: 'station-move-slip', title: 'Station move slip',
    marks: ['Before', 'After'],
    labels: [before,after].map(row => row ? short(row.portId) : '—'),
    note: 'Follow the same VLAN and MAC through both drawers. A fresh source sighting can change the port.',
    prompt: move ? 'B changes platforms · attempt ' + move.e.attempt + ' · tick ' + move.e.tick + '.'
      : 'Step through B changes platforms at the Clock & register. Stop when B speaks from a new port.',
    fields: [
      ['VLAN 10 · B', address],
      ['Before', place(before)],
      ['After', place(after)],
      ['VLAN 20 · same address', other ? 'Copy observed on p3 · tick ' + other.tick : 'No copy observed yet.'],
    ],
  }];
}

function ledgers({ quay }: Instruments): PlatePair {
  const { phase, letter, cache, readings } = quay.view;
  const card = phase !== 'choose' ? quayRoom.letters[letter] : null;
  const mapping = cache.find(row => row.owner === 'sender' && row.interface === neighbors.stations.sender.interface
    && row.address === card?.nextHop && row.state === 'usable');
  const outer = readings.find(r => r.stepId === 'ipv4-letter')?.fields;
  const latest = readings.at(-1)?.fields;
  return [{
    slug: 'two-ledgers', title: 'Two ledgers',
    marks: ['Sender · ARP', 'Bridge · FDB'],
    note: 'The sender looks up the local next hop. The bridge learns from a source arriving at a port.',
    prompt: 'Choose a Quay letter. Which book takes an IPv4 address as its key?',
    fields: [
      ['Sender · ' + neighbors.stations.sender.interface + ' · IPv4 → MAC',
        mapping ? mapping.address + ' → ' + mapping.mac : card ? 'No usable row for ' + card.nextHop + '.' : 'Choose a next hop first.'],
      ['Bridge · VLAN + MAC → port', latest
        ? latest['admitVid'] + ' · ' + latest['source'] + ' → ' + short(String(latest['ingressPortId']))
        : 'Waiting for a source at the bridge.'],
    ],
  }, {
    slug: 'gateway-dispatch', title: 'Gateway dispatch',
    marks: ['Ethernet envelope', 'IPv4 letter'],
    note: 'A local handoff shows how far the letter got on this link. Delivery beyond the gateway remains unknown.',
    prompt: 'Compare the Peer and Far shore letters at the press. Which address belongs in the window?',
    fields: [
      ['Letter · final IPv4', card ? card.name + ' · ' + card.destinationIp : 'No letter loaded.'],
      ['Local next hop', card ? card.nextHop + (card.decision === 'on-link' ? ' · on link' : ' · gateway') : 'Waiting for a letter.'],
      ['Envelope · destination MAC', outer ? String(outer['destination']) : 'No IPv4 frame observed yet.'],
      ['Local receipt', outer ? String(outer['receivedBy'] ?? 'None') : 'No observation.'],
    ],
  }];
}

function district({ dyers }: Instruments): PlatePair {
  const { rack, sample } = dyers.view;
  const other = rack.lead === 'desk' ? 'office' : 'desk';
  const assignments = voice.configurations.phone;
  return [{
    slug: 'jack-assignment', title: 'Jack assignment',
    marks: ['Desk', 'Office'],
    note: 'Trace the lead to the jack it actually occupies. Moving the lead and changing a jack’s assignment are different operations.',
    prompt: 'Compare the connected access jack with the spare one. Send another letter after a change.',
    fields: [
      ['Connected · ' + rack.lead, 'VLAN ' + jackVid(rack, rack.lead)],
      ['Other jack · ' + other, 'VLAN ' + jackVid(rack, other)],
      ['East copies', sample ? 'Desk ' + sample.fields.eastDesk + ' · office ' + sample.fields.eastOffice
        + ' · registry ' + sample.fields.eastRegistry : 'No letter on this setting yet.'],
    ],
  }, {
    slug: 'telephone-pass-through', title: 'Telephone pass-through',
    marks: ['Workstation', 'Telephone', 'Wall'],
    note: 'Voice Finch’s separate demonstration uses a phone that can bridge the workstation’s data to the wall.',
    prompt: 'Trace both paths along the one lead from the phone to the switch.',
    fields: [
      ['Workstation through phone', 'Untagged data · switch classifies it in VLAN ' + assignments.dataVid],
      ['Phone’s own voice', 'Tagged · VLAN ' + assignments.voiceVid],
      ['District rack', 'The jack test has its own counters. This example supplies no rack readings.'],
    ],
  }];
}

function trunk({ loom }: Instruments): PlatePair {
  const { spindle } = loom.view;
  const { access, span, landing } = spindle.result ?? {};
  function native(side: 'west' | 'east') {
    const end = spindle.loom[side];
    return spindle[side] ? 'Native ' + end.native + ' · allows ' + end.allowed.join(', ')
      : 'Read the ' + side + ' stencil.';
  }
  return [{
    slug: 'trunk-crossing', title: 'Trunk crossing',
    marks: ['Access', 'Span', 'Landing'],
    note: 'Compare the lengths and seals. When a tag is inserted it sits between the source address and the original type.',
    prompt: 'Send a letter across the loom. Turn over the frame to see what the span tap caught.',
    fields: [
      ['Access', access ? access.length + ' octets · FCS ' + access.fcs : 'No capture.'],
      ['Span', span ? span.length + ' octets · FCS ' + span.fcs : 'No capture.'],
      ['Landing', landing ? landing.length + ' octets · FCS ' + landing.fcs : 'No capture.'],
    ],
    reverse: span?.tag ? 'Tag · ' + span.tag + ' · VID ' + span.vid + ' · low twelve bits ' + span.vid!.toString(2).padStart(12,'0')
      : span ? 'Untagged on this crossing.' : 'No frame observed at the span tap.',
  }, {
    slug: 'two-native-settings', title: 'Two native settings',
    marks: ['West', 'East'],
    labels: [spindle.west ? String(spindle.loom.west.native) : '—', spindle.east ? String(spindle.loom.east.native) : '—'],
    note: 'Each end has its own rule for untagged traffic. Read both ends even when the allowed lists agree.',
    prompt: 'Compare the native VLANs separately from the list of allowed districts.',
    fields: [
      ['West', native('west')],
      ['East', native('east')],
      ['Pair', spindle.west && spindle.east ? (spindle.loom.west.native === spindle.loom.east.native
        ? 'Native settings agree.' : 'Native mismatch.') : 'Waiting for both stencils.'],
    ],
  }];
}

function bridges(run: CityRun, { court }: Instruments): PlatePair {
  const view = court.current();
  const crew = crewAccess(run);
  const slip = crew?.option === 'span-works' ? jobReceipt(run) : null;
  const restored = run.flags['spec002:FLAG-span-restored'] === true;
  return [{
    slug: 'complete-bridge-identifiers', title: 'Complete bridge identifiers',
    marks: ['Priority field', 'Bridge MAC'],
    note: 'The priority field here includes the VLAN number. Compare the MAC addresses only when those complete fields tie.',
    prompt: view.label + ' · VLAN ' + view.vid + '. Which online bridge advertises the lowest identifier?',
    fields: view.plaques.map(p => [p.name + (p.online ? '' : ' · offline'), p.priority + ' · ' + p.mac]),
  }, {
    slug: 'work-order-diagram', title: 'Work order diagram',
    marks: ['Alder', 'Cedar'],
    labels: slip ? [String(slip.fields['alder']), String(slip.fields['cedar'])] : ['Alder', 'Cedar'],
    note: 'A sample span hangs over the workbench. A signed commission and a completed repair have separate records.',
    prompt: 'Check the signature at Dispatch before following a span order back to this court.',
    fields: [
      ['Current run', crew ? 'Signed · ' + crew.charter.name : 'No signed assignment.'],
      ['Span order', slip ? 'Alder ' + slip.fields['alder'] + ' ↔ Cedar ' + slip.fields['cedar']
        : crew?.option === 'span-works' ? 'Match both ends and seal the order at Court.' : 'No span order here.'],
      ['Installation', slip ? restored ? 'Replacement installed.' : 'Replacement ordered.' : 'No installation receipt here.'],
    ],
  }];
}

function flights({ aviary }: Instruments): PlatePair {
  const { page, trace } = aviary;
  const policy = aviary.readAlready('policy');
  const { profile } = aviaryRoom;
  return [{
    slug: 'radio-observation-ticket', title: 'Radio observation ticket',
    marks: ['Access point', 'Swift · ' + profile.station.slice(-2)],
    labels: ['AP', profile.station.slice(-2)],
    note: 'The access point advertises a BSSID. Swift’s band shows the final octet of the station address. Find both addresses in the register.',
    prompt: page.name + ' · Match the leg band to the entry before you inspect the wire.',
    fields: [
      ['Station', profile.station],
      ['Beacons', aviary.readAlready('beacons')
        ? profile.beacons.map(b => b.radio + ' · ' + b.ssid + ' · ' + b.bssid).join(' / ') : 'Read beacons.'],
      ['Association · authorization', !aviary.readAlready('register') ? 'Check register.'
        : page.bssid ? page.bssid + ' · ' + page.authorization : 'No entry for Swift.'],
    ],
  }, {
    slug: 'wired-handoff', title: 'Wired handoff',
    marks: ['Radio', 'Trunk', 'Desk'],
    note: 'A radio acknowledgement and a desk receipt come from different observers.',
    prompt: page.name + ' · Trace W1 from the radio towards the desk.',
    fields: [
      ['Local policy', policy ? 'Iron Post → VLAN ' + page.policyVid + ' · Perch allows ' + page.allowed.join(', ')
        + ' · Desk on 20' : 'Read policy.'],
      ['Radio', !trace ? 'No send yet.' : trace.ack ? page.radio + ' · AP acknowledged W1.' : 'W1 held. No ACK.'],
      ['Uplink', !trace ? 'No observation.' : trace.uplink ? 'Tag ' + trace.uplink.dot1qVid
        + (trace.admittedVid ? ' · admitted' : ' · excluded') : 'No W1 on trunk.'],
      ['Desk', !trace ? 'No observation.' : trace.receipt ?? 'No W1 receipt.'],
    ],
  }];
}

function reports(context: PlateContext): PlatePair {
  const current = context.canopy?.();
  const view = current?.view;
  const leaf = view?.leaves.find(l => l.id === 'C2');
  const stamp = view ? (current?.field ? 'Field test' : 'Rehearsal') + ' · VLAN ' + view.vid + ' · step ' + view.step
    + ' · revision ' + view.revision : 'No open report';
  const probe = view?.traffic?.probe, reply = view?.traffic?.reply;
  return [{
    slug: 'lower-span-report', title: 'Lower span report',
    marks: leaf ? [shortId(leaf.report.from), '→', shortId(leaf.report.to)] : ['Sender', 'Receiver'],
    note: 'A bridge protocol data unit (BPDU) carries one sender’s report. The receiving port adds its own cost.',
    prompt: stamp + '. Follow the report on the link at C2.',
    fields: leaf ? [
      ['BPDU · ' + (leaf.prior ? 'earlier · stale' : 'current'), 'Revision ' + leaf.reportRevision],
      ['Sender', shortId(leaf.report.from) + ' · port ID ' + leaf.report.senderPortId],
      ['Receiver', shortId(leaf.report.to)],
      ['C2 · now', portState(leaf)],
    ] : [['C2', 'No report here.']],
  }, {
    slug: 'return-itinerary', title: 'Return itinerary',
    marks: ['Probe', 'Reply'],
    note: 'Trace the outward letter and its matching reply separately. Check the observer at the end of each path.',
    prompt: stamp + '. Has the original station seen a reply?',
    fields: [
      ['Probe', probe ? pathOf(probe.hops) + ' · ' + (probe.receipt?.message ?? 'no receipt') : 'No probe here.'],
      ['Reply', reply ? pathOf(reply.hops) + ' · ' + (reply.receipt?.message ?? 'no receipt') : 'No reply here.'],
      ['Service', view ? replyState(view) : 'No observation.'],
    ],
  }];
}

function crossing({ ferry }: Instruments): PlatePair {
  const watch = ferry.reading;
  const bundle = ferry.stage >= 2 ? watch?.bundle : null;
  const optical = ferry.optical.view;
  const { meter, report } = optical ?? {};
  const previous = ferry.optical.history().filter(e => e.stale && e.stepId === 'measure-m2').at(-1);
  return [{
    slug: 'bundle-member-sheet', title: 'Bundle member sheet',
    marks: ['Member 1', 'Member 2', 'Po7'],
    note: 'Read the two carriers separately. Check eligibility and the minimum before tracing a letter over the logical link.',
    prompt: watch?.name ?? 'Check the members at the twin capstans.',
    fields: [
      ...(watch?.members.map<[string,string]>(m => [shortName(m.linkId), (m.carrier ? 'Up' : 'Down') + ' · '
        + m.reason.replaceAll('-', ' ') + (bundle ? bundle.dataMembers.includes(m.linkId) ? ' · carrying' : ' · idle' : '')])
        ?? [['Members', 'No readings yet.'] as [string,string]]),
      ['Po7', bundle ? (bundle.operational ? 'Up' : 'Down') + ' · minimum ' + bundle.minimum + ' · '
        + bundle.nominalMbps + ' Mb/s nominal' : 'Read the logical link.'],
      ['Desk', ferry.stage >= 3 && watch ? watch.receipts + ' of 3 marks received.' : 'No marks tested.'],
    ],
  }, {
    slug: 'prism-transfer', title: 'Prism transfer',
    marks: ['Optical meter', 'Ferry test'],
    note: 'Carry the power reading and the ferry test on the same optical ticket. A retired reading stays in the notebook.',
    prompt: !optical ? 'Open an optical ticket at the ferry.' : optical.mode === 'guest-loan'
      ? 'Prism Vault loan · compare the m2 reading with the F2 test.' : 'Local ferry bench · compare the m2 reading with the F2 test.',
    fields: [
      ['Earlier m2', previous ? previous.fields['receiveDbm'] + ' dBm · stale · attempt ' + previous.attempt : retired],
      ['Current ticket · m2', meter ? meter.receiveDbm + ' dBm · ' + (meter.marginDb === null ? 'No margin verdict'
        : meter.marginDb + ' dB margin') : 'No power reading.'],
      ['Po7 · optical test', report ? report.po7 + ' · ' + report.nominalMbps + ' Mb/s' : 'No test.'],
      ['F2', report ? (report.egressF2 ?? 'No copy') + ' → ' + (report.receipt ?? 'No mark') : 'No test.'],
    ],
  }];
}

function hearing(run: CityRun): PlatePair {
  const crew = crewAccess(run);
  const ticket = signedHallReceipt(run);
  const state = readCityIncident(run);
  const test = state?.checked?.fields;
  const closed = ticket?.option === 'IC-E3';
  const status = ticket ? closed ? 'Shutdown signed. Service isolated.' : 'Service order signed.'
    : state ? state.link.installationId ? 'Replacement installed.' : 'Original span out.'
    : 'No open hearing.';
  return [{
    slug: 'echo-ledger', title: 'Echo ledger',
    marks: ['Ingress', 'Copy', 'Reply'],
    note: 'A copy can be traced to the original request. Only the return path can bring a matching answer home.',
    prompt: ticket ? status + ' Earlier trials remain in the notebook.' : 'Send a request at the jacks. Trace its copies on this revision.',
    fields: test ? [
      ['Ingress', test.ingress + ' · VLAN ' + test.vid],
      ['Outward taps', test.out.join(' · ') || 'None'],
      ['Comparison station · C5', test.vlan20Copies + (test.vlan20Copies === 1 ? ' copy' : ' copies') + ' of this broadcast'],
      ['Return taps', test.back.join(' · ') || 'None'],
    ] : [['Record', ticket ? 'No live test after signing.' : 'No current test.']],
  }, {
    slug: 'hearing-papers', title: 'Hearing papers',
    marks: ['Service', 'Isolation'],
    note: 'A local service test requires both a matching reply and a check on the other district. Isolation closes the route.',
    prompt: status,
    fields: [
      ['Dispatch', crew?.charter.name ?? 'Unsigned'],
      ['Service record', closed ? 'Isolated · no service.' : ticket ? 'Signed · ' + ticket.repair.replaceAll('-', ' ')
        : test ? (test.gatewayReply ? 'Gateway replied.' : 'No gateway reply.') + (test.excluded ? ' Other district excluded.' : ' Exclusion unproved.')
        : 'No current test.'],
      ['Hall seal', ticket ? choiceLabel(ticket.option)! : 'Unsigned'],
    ],
  }];
}

function handover(state: CampaignState): PlatePair {
  const { activeRun: run, archivedRuns } = state.episodes.spec002;
  const current = signedHallReceipt(run);
  const page = posternReading(run);
  const lead = page.kind === 'service' ? page.lead?.fields : undefined;
  const closed = page.kind === 'shutdown';
  const last = archivedRuns.at(-1);
  const prior = last && signedHallReceipt(last);
  const entry = ironThresholdHandover(state.episodes.spec001,
    state.outcomeHistory.flatMap(row => row.episodeId === 'spec001' ? [row.event] : []));
  return [{
    slug: 'frontier-envelope', title: 'Frontier envelope',
    marks: ['Local envelope', 'Inner letter'],
    note: 'The envelope names a recipient on this link. The IPv4 letter can name a destination farther away.',
    prompt: closed ? 'The Postern is shut. There is no live handoff.' : 'Which destination belongs to each layer?',
    fields: page.kind === 'service' ? [
      ['Remote IPv4', lead?.remoteIp ?? frontier.letter.destinationIp],
      ['Supplied next hop', lead?.nextHop ?? frontier.letter.nextHop],
      ['Gateway MAC', lead?.gatewayMac ?? 'Send the letter at the handover desk.'],
      ['Last verified hop', lead ? 'Alder ' + lead.lastHop + ' · Gateway received locally. Onward route unknown.' : 'No receipt yet.'],
    ] : [['Dispatch', closed ? 'Isolated · no gateway receipt.' : 'No service order.']],
  }, {
    slug: 'maintenance-folio', title: 'Maintenance folio',
    marks: ['Earlier record', 'Current seal'],
    note: 'Keep the physical repair record, retired city runs and this Hall verdict on separate lines.',
    prompt: 'Which maintenance duties still belong to the path you travelled?',
    fields: [
      ['Underworld', entry ? entry.route + ' · ' + entry.outcome + (entry.outcome === 'E02'
        ? ' · temporary repair, maintenance due' : ' · permanent repair') : 'No verified handover.'],
      ['Earlier city run', prior ? choiceLabel(prior.option)! + ' · retired' : 'No earlier signed verdict.'],
      ['This run', current ? choiceLabel(current.option)! : 'Unsigned'],
      ['Your notes', run.journal.personalNotes || 'No notes entered.'],
    ],
  }];
}

/** Pure projections of the same readings used at the workbench. Opening
 * the Compendium never operates an instrument or files an observation. */
export function cityPlates(state: CampaignState, context: PlateContext): PlatePair {
  const run = state.episodes.spec002.activeRun;
  const { instruments } = context;
  switch (run.roomId) {
    case 'spec002:C01': return receiving(run, instruments);
    case 'spec002:C02': return press(instruments);
    case 'spec002:C03': return addresses(run);
    case 'spec002:C04': return ledgers(instruments);
    case 'spec002:C05': return district(instruments);
    case 'spec002:C06': return trunk(instruments);
    case 'spec002:C07': return bridges(run, instruments);
    case 'spec002:C08': return flights(instruments);
    case 'spec002:C09': return reports(context);
    case 'spec002:C10': return crossing(instruments);
    case 'spec002:C11': return hearing(run);
    case 'spec002:C12': return handover(state);
    default: throw Error('Unregistered instrument plate');
  }
}

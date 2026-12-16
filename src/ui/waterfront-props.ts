// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import neighbors from '../../content/spec002/quay-neighbors.json';
import quay from '../../content/spec002/rooms/C04.json';
import { jackVid } from '../domain/district-dyers';
import { jobReceipt } from '../state/crew-orders';
import type { DyersBench } from '../state/dyers';
import type { QuayPress } from '../state/quay';
import type { TagLoom } from '../state/tagbridge';
import type { CityRun } from '../state/types';

/** The sender's slate ignores a mapping learned by a recipient. The
 * courier's check roller takes only that signed run's matching receipt. */
export function quayProps(press: QuayPress, run?: CityRun | null) {
  const { phase, letter, cache, readings } = press.view;
  const loaded = phase !== 'choose';
  const card = quay.letters[letter];
  const { sender, peer, gateway } = neighbors.stations;
  const mapping = cache.find(row => row.owner === 'sender' && row.interface === sender.interface
    && row.address === card.nextHop && row.state === 'usable');
  const current = new Set(readings.map(row => row.id));
  const archived = press.history.reverse().find(row => !current.has(row.id) && !row.fields['jobId']
    && [peer, gateway].some(station => row.stepId === 'arp-reply'
      ? row.fields['senderProtocol'] === station.address && row.fields['senderHardware'] === station.mac
      : row.stepId === 'ipv4-letter' && row.fields['nextHop'] === station.address
        && row.fields['destination'] === station.mac));
  const prior = archived?.fields[archived.stepId === 'arp-reply' ? 'senderHardware' : 'destination'];
  const request = readings.find(row => row.stepId === 'arp-request');
  const answer = readings.some(row => row.stepId === 'arp-reply');
  const data = readings.find(row => row.stepId === 'ipv4-letter');
  const expired = !!request && !answer && (phase === 'report' || phase === 'filed');
  const slip = run && jobReceipt(run);
  const courier = !!slip && slip.roomId === quay.id && slip.fields['gateway'] === gateway.mac;
  const switches = {
    oldPeer: prior === peer.mac, oldGate: prior === gateway.mac,
    cachePeer: mapping?.mac === peer.mac, cacheGate: mapping?.mac === gateway.mac,
    noEntry: !mapping, broadcast: !!request, answer, expired, waiting: phase === 'listen',
    askPeer: request?.fields['targetProtocol'] === peer.address,
    askGate: request?.fields['targetProtocol'] === gateway.address,
    peerMac: data?.fields['destination'] === peer.mac,
    gateMac: data?.fields['destination'] === gateway.mac,
    paperPeer: loaded && letter === 'peer', paperFar: loaded && letter === 'remote',
    paperIsles: loaded && letter === 'alternate',
    via: loaded && card.decision === 'via-gateway', direct: loaded && card.decision === 'on-link',
    arp: !!request && !data, ipv4: !!data, courier,
  };
  const note = loaded ? 'Letter for ' + card.destinationIp
    + (switches.direct ? ' on this link. ' : ' via ' + card.nextHop + '. ') : '';
  const call = expired ? 'Broadcast went unanswered. ' : answer ? 'Individual reply received. '
    : request ? 'Broadcast sent. ' : '';
  const slate = mapping ? mapping.address + ' → ' + mapping.mac : 'no usable entry';
  const older = prior === peer.mac ? peer : prior === gateway.mac ? gateway : undefined;
  return { switches, reading: note + call + 'Sender’s slate · ' + slate + '.'
    + (data ? ' Envelope to ' + data.fields['destination'] + '.' : '')
    + (older ? ' Archive only · ' + older.address + ' → ' + older.mac + '.' : '')
    + (courier ? ' Courier roller · local gateway receipt at A3.' : '') };
}

/** The dial follows the connected jack. Only a new letter can advance
 * either of the two counters or hoist the east desk's semaphore. */
export function dyerProps(bench: DyersBench) {
  const { rack, sample, filed } = bench.view;
  const selected = jackVid(rack, rack.lead);
  const counts = sample?.fields;
  return {
    switches: {
      selectedTen: selected === 10, selectedTwenty: selected === 20,
      eastDesk: counts?.eastDesk === 1, eastOffice: counts?.eastOffice === 1,
      dryDesk: counts?.eastDesk === 0, dryOffice: counts?.eastOffice === 0,
      unstamped: !counts, swatch: filed,
    },
    reading: 'Selected access VLAN ' + selected + '. '
      + (counts ? 'East link copies · desk ' + counts.eastDesk + ', office ' + counts.eastOffice
        + ', registry ' + counts.eastRegistry + '.' : 'East counters await a fresh letter.')
      + (filed ? ' Swatch filed.' : '')
      + ' The Finch’s separate phone bench pairs plain data on 10 with tagged voice on 20.',
  };
}

/** A closed stencil says nothing about the allowed set or native VLAN.
 * A tap on the span and the access landing are separate observations. */
export function bridgeProps(bridge: TagLoom) {
  const { spindle, trial } = bridge.view;
  const { west, east, result, loom } = spindle;
  const { access, span, landing } = result ?? {};
  const both = !!west && !!east;
  const mismatch = both && loom.west.native !== loom.east.native;
  const added = span && access ? span.length - access.length : null;
  const revised = !!span && !!access && span.fcs !== access.fcs;
  const paired = (trial === 'control' || trial === 'omit') && !!result && bridge.comparison;
  const switches = {
    westSet: !!west && loom.west.allowed.includes(20),
    eastSet: !!east && loom.east.allowed.includes(20),
    westCut: !!west && !loom.west.allowed.includes(20),
    eastCut: !!east && !loom.east.allowed.includes(20),
    west99: !!west && loom.west.native === 99,
    east99: !!east && loom.east.native === 99,
    east10: !!east && loom.east.native === 10,
    mismatch, agree: both && !mismatch, westOnly: !!west && !east,
    stoppedWest: !!result && !span, stoppedEast: !!span && !landing,
    admitted: !!landing, tagged: !!span?.tag, plusFour: added === 4,
    sameSize: added === 0, revised, paired,
    deskCopy: result?.counts[3] === 1, officeCopy: result?.counts[4] === 1, registryCopy: result?.counts[5] === 1,
  };
  const ends = (['west', 'east'] as const).map(side => spindle[side]
    ? (side === 'west' ? 'West' : 'East') + ' allows ' + loom[side].allowed.join(', ') + ', native ' + loom[side].native + '. ' : '').join('');
  const measurement = span ? 'Span ' + span.length + ' bytes'
    + (span.tag ? ' · tag ' + span.tag + ' · VID bits ' + span.vid!.toString(2).padStart(12, '0') : '')
    + (revised ? ' with new FCS' : '') + '. ' : '';
  const edge = landing && result?.edgePortId ? 'Plain copy on ' + result.edgePortId.slice(8) + '.'
    : switches.stoppedWest ? 'Stopped at West.' : switches.stoppedEast ? 'Rejected at East.' : '';
  return { switches, reading: (ends + (mismatch ? 'Native mismatch. ' : '') + measurement + edge
    + (paired ? ' Comparison ticket · 10 crossed while 20 was excluded.' : '')).trim() };
}

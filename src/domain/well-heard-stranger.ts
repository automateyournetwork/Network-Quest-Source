// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import sources from '../../content/spec001/sources.json';
import ticket from '../../content/spec002/quests/well-heard-stranger.json';
import rooftop from '../../content/spec002/rooms/C08.json';
import { queueLetter } from './aviary';
import { evaluateRadio, type RadioProfile } from './radio';
import type { ActionId, WorldVersion } from './types';

export type Setup = keyof typeof ticket.setups;
export type Verdict = keyof typeof ticket.findings;
export function isSetup(id:unknown): id is Setup {
  return typeof id === 'string' && Object.hasOwn(ticket.setups,id);
}

function facts(id:Setup) {
  if (!isSetup(id)) throw Error('Unknown Aviary exercise');
  const setup = ticket.setups[id];
  if (!Object.hasOwn(ticket.readings,setup.physical)) throw Error('Unknown radio path');
  return ticket.readings[setup.physical as keyof typeof ticket.readings];
}

export function sightline(id:Setup) {
  const { settingsCompatible, viablePath } = facts(id);
  return { settingsCompatible, viablePath };
}

/** The same signed input levels are supplied on both cards. A blocked
 * prerequisite withholds the reading before any SNR can be inferred. */
export function receive(id:Setup, issued:string) {
  const { signalDbm, noiseDbm } = facts(id);
  const profile = sources.profiles.find(p => p.id === 'spec001:PROFILE-RADIO') as RadioProfile;
  const expectedVersion = { attemptId:issued, configurationRevision:ticket.setups[id].revision } as WorldVersion;
  const result = evaluateRadio({ kind:'radio-link', profile, ...sightline(id),
    signal:{ value:signalDbm, unit:'dBm' }, noise:{ value:noiseDbm, unit:'dBm' } },
  { actionId:'spec002:X3-measure' as ActionId, expectedVersion, input:{ kind:'measure-link' } },expectedVersion);
  const [reading] = result.observations;
  if (reading?.kind !== 'radio-link') throw Error('Invalid Aviary receiver input');
  return { profile:reading.profileId, signalDbm:reading.snrProven ? reading.signal.value : null,
    noiseDbm:reading.snrProven ? reading.noise.value : null, snrDb:reading.snrProven ? reading.snr.value : null,
    minimumDb:profile.parameters.requiredSNR.value, pass:reading.usableLink, reason:result.reasonCode };
}

/** Read the supplied west register independently. Its date belongs to
 * the source slip, even when the player inspects it in a later setup. */
export function register(id:Setup) {
  if (!isSetup(id)) throw Error('Unknown Aviary exercise');
  const { rowPresent, revision, registerRevision } = ticket.setups[id];
  const source = Object.values(ticket.setups).find(s => s.revision === registerRevision);
  const { station, bssid } = rooftop.profile.sessions.swiftWest;
  const beacon = rooftop.profile.beacons.find(b => b.bssid === bssid);
  if (!beacon || beacon.radio !== 'west' || rooftop.profile.station !== station || !source
    || source.revision > revision || source.registerRevision !== source.revision || source.rowPresent !== rowPresent) {
    throw Error('Invalid Aviary register');
  }
  const association = registerRevision !== revision ? 'historical-only' : rowPresent ? 'current-admitted' : 'absent';
  return { station, bssid, ssid:beacon.ssid, rowPresent, registerRevision, registerTick:source.tick + 3,
    authorization:rowPresent ? 'granted' : 'no-session', association } as const;
}

/** DL09. One settled, locally switched exchange. Both tags are allowed.
 * Only current admission with a usable path supplies an air reception.
 * No ACK, tag or receipt is inferred from the configured mapping alone. */
export function sendLetter(id:Setup, meter:ReturnType<typeof receive>, row:ReturnType<typeof register>) {
  const { policyVid } = ticket.setups[id];
  const { desk, native } = rooftop.profile;
  if (![10,20].includes(policyVid) || desk.accessVid !== 20 || native !== 99) throw Error('Unknown Aviary mapping');
  const current = meter.pass && row.association === 'current-admitted';
  const letter = queueLetter({ bssid:current ? row.bssid : null, authorization:current ? row.authorization : 'no-session',
    policyVid, allowed:[10,20,native] });
  return { policyVid, radioAck:letter.ack, wireVid:letter.uplink?.dot1qVid ?? null, deskVid:desk.accessVid,
    desk:desk.mac, receipt:letter.receipt };
}

export function conclude(meter:ReturnType<typeof receive>, row:ReturnType<typeof register>, wire:ReturnType<typeof sendLetter>):Verdict {
  if (!meter.pass || row.association === 'historical-only') return 'radio-delivery-unproved';
  if (row.association === 'absent') return 'station-unassociated';
  return wire.receipt === 'desk/W1' ? 'local-delivery' : 'wrong-wlan-mapping';
}

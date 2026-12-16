// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import room from '../../content/spec002/rooms/C08.json';

export type Flight = keyof typeof room.flights;
export const flights = Object.keys(room.flights) as Flight[];
export function isFlight(id: string): id is Flight {
  return Object.hasOwn(room.flights,id);
}

/** DL09. A complete AP register for one named pair of infrastructure radios.
 * Each row carries permission for that particular station and BSSID together.
 * These immutable snapshots never infer association from the RF premise. */
export function openFlight(id: Flight) {
  if (!isFlight(id)) throw new Error('Unknown Aviary flight');
  const { station, beacons, sessions, visitor, desk, native } = room.profile;
  const { name, rows, policyVid, allowed } = room.flights[id];
  const stations = new Set<string>();
  const register = rows.map(({ key, admission }) => {
    if (!Object.hasOwn(sessions,key)) throw new Error('Unknown Aviary session');
    const session = sessions[key as keyof typeof sessions];
    const radio = beacons.find(b => b.bssid === session.bssid);
    if (!radio || stations.has(session.station) || ![station,visitor].includes(session.station)
      || (admission !== 'granted' && admission !== 'pending')) throw new Error('Ambiguous AP register');
    stations.add(session.station);
    return { key, ...session, radio: radio.radio, admission };
  });
  if (![10,20].includes(policyVid) || desk.accessVid !== 20 || native !== 99 || !allowed.includes(native)
    || new Set(allowed).size !== allowed.length || !allowed.every(vid => [10,20,99].includes(vid))) {
    throw new Error('Unsupported local bridge profile');
  }
  const swift = register.find(r => r.station === station);
  return { id, name, register, policyVid, allowed, association: swift?.key ?? null,
    bssid: swift?.bssid ?? null, radio: swift?.radio ?? null, authorization: swift?.admission ?? 'no-session' };
}
export type FlightPage = ReturnType<typeof openFlight>;

/** The supplied three-address To DS exchange has one ordinary unicast,
 * one local bridge and one possible edge port. The ACK is on the air hop.
 * A withheld letter has no wire capture, including no untagged frame. */
export function queueLetter(page: Pick<FlightPage, 'bssid' | 'policyVid' | 'allowed' | 'authorization'>) {
  const { station, desk } = room.profile;
  const { bssid, policyVid, allowed, authorization } = page;
  const air = bssid && authorization === 'granted'
    ? { toDS:true, fromDS:false, addr1:bssid, addr2:station, addr3:desk.mac, payload:'W1' } : null;
  const ack = air !== null;
  const uplink = air ? { src:air.addr2, dst:air.addr3, dot1qVid:policyVid, payload:air.payload } : null;
  const admittedVid = uplink && allowed.includes(uplink.dot1qVid) ? uplink.dot1qVid : null;
  const egress = admittedVid === desk.accessVid ? [desk.port] : [];
  const receipt = egress.includes(desk.port) ? 'desk/W1' : null;
  const finding = !bssid ? 'station-unassociated'
    : !air ? 'ordinary-data-not-admitted'
    : admittedVid === null ? 'vid-excluded-at-switch'
    : !receipt ? 'wrong-wlan-mapping' : 'local-delivery';
  return { air, ack, uplink, admittedVid, egress, receipt, finding } as const;
}
export type FlightTrace = ReturnType<typeof queueLetter>;
export type Finding = FlightTrace['finding'];

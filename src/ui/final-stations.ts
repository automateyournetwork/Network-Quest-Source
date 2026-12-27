// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { Ferry } from '../state/ferry';
import { readCityIncident } from '../state/city-incident';
import type { HearingDocket } from '../state/hearing-docket';
import { posternReading, type Postern } from '../state/postern';
import type { CityRun } from '../state/types';
import { hallStations } from '../state/hall-briefing';
import { mountStationModel } from './iron-model';
import './final-stations.css';

type Station = Ferry | HearingDocket | Postern;
type Glass = { switches: Record<string, boolean>; props: Record<string, boolean>; reading: string };

/** Never expose the next reading on the room wall or derive delivery from
 * the position of a dial. The station owns the observations and signatures. */
export function readFinalStation(station: Station, run: CityRun): Glass {
  if (station.kind === 'ferry') {
    const sheet = station.reading;
    const bundle = station.stage >= 2 ? sheet?.bundle : undefined;
    const receipts = station.stage >= 3 ? sheet?.receipts : undefined;
    const switches: Record<string, boolean> = {
      covered: !sheet, unread: !bundle, stopped: bundle?.operational === false,
      single: bundle?.dataMembers.length === 1, double: bundle?.dataMembers.length === 2,
      pending: receipts === undefined, empty: receipts === 0, delivered: receipts === 3,
    };
    const lines = [];
    for (const [index, tag] of ['m1','m2'].entries()) {
      const link = sheet?.members[index];
      const carries = !!link && bundle?.dataMembers.includes(link.linkId);
      switches[tag+'_up'] = link?.carrier === true;
      switches[tag+'_down'] = link?.carrier === false;
      switches[tag+'_carries'] = carries === true;
      switches[tag+'_idle'] = carries === false && !!bundle;
      const state = link ? link.carrier ? 'up' : 'down' : 'unread';
      lines.push(tag + ' carrier ' + state + (bundle ? carries ? ' · carrying data' : ' · idle' : '') + '.');
    }
    lines.push(bundle ? 'Po7 ' + (bundle.operational ? 'up' : 'down') + ' · ' + bundle.nominalMbps + ' Mb/s.' : 'Po7 unread.');
    lines.push(receipts === undefined ? 'Desk untested.' : 'Desk receipts · ' + receipts + ' of 3.');
    // The modes belong to the supplied member sheet. The minimum and
    // forwarding members are covered until the player reads Po7. Reading a
    // hash input does not put a mark on the quay or a receipt at the desk.
    const frames = station.stage >= 3 ? sheet?.frames : undefined;
    const first = frames?.find(frame => frame.mark === 'F1');
    const landing = frames?.filter(frame => frame.peerIngress).length;
    const optical = station.optical.view;
    return {
      switches, reading: lines.join(' '),
      props: {
        dockActive: sheet?.config.dockMode === 'active', dockPassive: sheet?.config.dockMode === 'passive',
        quayActive: sheet?.config.quayMode === 'active', quayPassive: sheet?.config.quayMode === 'passive',
        minOne: bundle?.minimum === 1, minTwo: bundle?.minimum === 2,
        coupled: sheet?.members[0]?.reason === 'eligible',
        released: !!sheet && sheet.members[0]?.reason !== 'eligible',
        viaOne: first?.dockEgress?.linkId === 'spec002:m1', viaTwo: first?.dockEgress?.linkId === 'spec002:m2',
        noCopy: !!first && !first.dockEgress, atQuay: landing === 3, noLanding: landing === 0,
        opticalSlip: !!optical?.meter,
      },
    };
  }
  if (station.kind === 'postern') {
    // During the first paint the session may still be mounting. Use the
    // same validated arrival snapshot as the written handover sign.
    const job = station.read() ?? posternReading(run);
    const service = job?.kind === 'service' ? job : undefined;
    const sealed = job?.kind === 'shutdown';
    const lead = service?.lead;
    return {
      switches: {
        waiting: !sealed && !service, sealed, isolated: sealed, crown: service?.tree === 0,
        branch: service?.tree === 2, letter: !!service && !lead, received: !!lead,
        unfiled: !!lead && !service.earned, filed: !!lead && service.earned,
      },
      props: { addressed: !!service },
      reading: (sealed ? 'Shutdown · No local service. No gateway receipt.'
        : !service ? 'The pigeonhole awaits the signed verdict.'
        : !lead ? 'The letter awaits its local test at Alder.'
        : (service.earned ? 'Handover filed. ' : 'Handover still to file. ') + lead.fields.status)
        + (service?.earned ? ' Check Wilderness routes at the Postern.' : ' The Postern needs a filed handover.'),
    };
  }
  const live = station.incident.read() ?? readCityIncident(run);
  const signed = run.choices['IC-B2'];
  const crown = signed?.option === 'IC-E1', branch = signed?.option === 'IC-E2', isolated = signed?.option === 'IC-E3';
  const working = !!live || crown || branch;
  const repair = signed?.repair === 'spare-jack' || signed?.repair === 'port-reassignment' ? signed.repair : null;
  const { messenger, gateway, comparison, spare } = live?.jacks ?? hallStations(repair);
  const fitted = crown || !!live?.link.installationId;
  const confirmed = crown || branch || !!live?.proof;
  const silent = !!live?.checked && !confirmed;
  const span = live?.identity.charter === 'span-works';
  const state = isolated ? 'The messenger is isolated. No local service.'
    : !working ? 'The station is shuttered. The clerk needs the bound docket.'
    : 'Messenger ' + messenger.port + ' · VLAN ' + messenger.vid + '. Gateway ' + gateway.port + ' · VLAN ' + gateway.vid + '. '
      + 'Comparison ' + comparison.port + ' · VLAN ' + comparison.vid + '. Vacant ' + spare.port + ' · VLAN ' + spare.vid + '. '
      + (fitted ? 'A2–C1 fitted.' : 'A2–C1 out.') + (confirmed ? ' Directed reply confirmed. C5 saw zero copies.'
        : silent ? ' No reply reached the messenger.' : ' No confirmed reply.');
  return {
    switches: {
      idle: !live && !signed, hearing: !!live, works: !!live && span, escort: !!live && !span,
      crown, branch, isolated, covered: !working, active: working,
      original: working && messenger.vid === 20, reassigned: working && messenger.vid === 10 && messenger.port === 'C3',
      spare: working && messenger.port === 'C4', fitted, out: working && !fitted,
      confirmed, silent, pending: working && !confirmed && !silent, vacant: !live,
    },
    props: {
      latched: !!signed, released: !signed,
      c5One: live?.checked?.fields.vlan20Copies === 1,
      c5Zero: crown || branch || live?.checked?.fields.vlan20Copies === 0,
      rehearsed: crown || (span && station.incident.span.read()?.phase === 'review'),
    },
    reading: state,
  };
}

export function mountFinalStation(art: HTMLElement, controls: HTMLElement, target: HTMLButtonElement,
  station: Station, run: CityRun) {
  return mountStationModel(art, controls, target, run.roomId.slice(-3), () => {
    const { switches, props, reading } = readFinalStation(station,run);
    return { switches: { ...switches, ...props }, reading };
  }, 3);
}

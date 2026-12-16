// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import room from '../../content/spec002/rooms/C08.json';
import type { Aviary } from '../state/aviary';
import type { RootCourt } from '../state/root-court';
import { mountStationModel } from './iron-model';
import './heights.css';

type Instrument = RootCourt | Aviary;
type Window = { switches: Record<string, boolean>; reading: string };

/** Projection only. A dial stays covered until the player reads that instrument.
 * Comparing two Bridge IDs in a different hearing never stamps the current one. */
export function readHeights(controller: Instrument): Window {
  if (controller.kind === 'court') {
    const ballot = controller.current();
    const record = controller.records().find(entry => entry.hearing === ballot.hearing);
    const online = ballot.plaques.find(p => p.name === 'Alder')!.online;
    const result = record ? record.first.name + ' · ' + (record.cause === 'priority' ? 'lower priority field' : 'lower MAC')
      : 'open · compare the full IDs before setting the weights';
    return {
      switches: { online, offline: !online, open: !record,
        alder: record?.first.name === 'Alder', birch: record?.first.name === 'Birch' },
      reading: 'Alder ' + (online ? 'online' : 'offline') + '. Root seal · ' + result + '. '
        + 'A seal records an election. Check forwarding and the returned letter at the Canopy.',
    };
  }
  const { page, trace } = controller;
  const signal = controller.readAlready('beacons');
  const list = controller.readAlready('register');
  const policy = controller.readAlready('policy');
  const pending = page.authorization === 'pending';
  const ack = trace?.ack, post = trace?.receipt === 'desk/W1';
  const roster = !list ? 'unread' : !page.radio ? 'absent' : page.radio + (pending ? ' · authorization pending' : ' · authorized');
  return {
    switches: {
      unknown: !signal, excellent: signal,
      closed: !list, absent: list && !page.radio, pending: list && pending,
      west: list && page.radio === 'west' && !pending, east: list && page.radio === 'east' && !pending,
      covered: !policy, ten: policy && page.policyVid === 10, twenty: policy && page.policyVid === 20,
      idle: !trace, ack: !!ack, silent: !!trace && !ack, receipt: post, empty: !!trace && !post,
    },
    reading: 'Supplied radio · ' + (signal ? room.profile.skywell : 'unread') + '. Swift · ' + roster + '. '
      + (policy ? 'Iron Post maps to VLAN ' + page.policyVid + '.' : 'Mapping unread.')
      + (trace ? ' Radio ACK · ' + (ack ? 'yes' : 'no') + '. W1 at desk · ' + (post ? 'yes' : 'no') + '.'
        : ' Radio ACK and desk receipt untested.') + ' The radio acknowledgment covers the air hop only.',
  };
}

export function mountHeights(art: HTMLElement, controls: HTMLElement, target: HTMLButtonElement, controller: Instrument, spanWorks: boolean) {
  const code = controller.kind === 'court' ? 'C07' : 'C08';
  return mountStationModel(art, controls, target, code, () => {
    const window = readHeights(controller);
    if (controller.kind === 'court') window.switches['spanWorks'] = spanWorks;
    return window;
  }, 3);
}

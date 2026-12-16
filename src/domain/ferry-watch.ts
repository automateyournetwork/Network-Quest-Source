// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import station from '../../content/spec002/rooms/C10.json';
import type { cityPhysicalPort, scenarioTopology } from '../content/schema-types.generated';
import { observeFerry, type FerryConfiguration } from './lacp';

export type Crossing = keyof typeof station.crossings;
export const crossings = Object.keys(station.crossings) as Crossing[];
export const isCrossing = (name: string): name is Crossing => Object.hasOwn(station.crossings,name);
const qualified = (key: string) => 'spec002:' + key;
export const shortName = (key: string) => key.replace(/^spec002:/,'').replace('.',':');
const membership = (vid: number) => ({ mode:'access' as const, dataVlanId:qualified('vid' + vid) });
const copper = (end: string, vid: number): cityPhysicalPort =>
  ({ id:qualified(end), medium:'copper', membership:membership(vid) });

function reading(key: string) {
  if (!Object.hasOwn(station.readings,key)) throw Error('Unknown capstan reading ' + key);
  const span = station.readings[key as keyof typeof station.readings];
  if (span.peer !== 'Quay' && span.peer !== 'Elsewhere') throw Error('Unknown ferry pier');
  if (span.accessVid !== 10 && span.accessVid !== 20) throw Error('Unknown ferry VLAN');
  return span;
}

/** Build the physical ends from the supplied departure. Only the resolved
 * peer gets a wire. Quay keeps both jacks in its group even if one is empty. */
export function ferrySetup(id: Crossing) {
  if (!isCrossing(id)) throw Error('Unknown Chain Ferry crossing');
  const plate = station.crossings[id];
  const links = [reading(plate.m1),reading(plate.m2)];
  const bridge = (name: 'Dock'|'Quay'|'Elsewhere', prefix: string, bundle?: string) => {
    const ends = links.map((link,i) => copper(name + '.' + prefix + (i+1),link.accessVid));
    return {
      id:qualified(name), kind:'bridge' as const,
      ports:name === 'Quay' ? [...ends,copper('Quay.desk',20)] : ends,
      ...(bundle && { bundles:[{ id:qualified(bundle), memberPortIds:ends.map(p => p.id), membership:membership(20) }] }),
    };
  };
  const desk = qualified('desk');
  const spans = links.map((link,i) => ({
    id:qualified('m' + (i+1)), medium:'copper' as const,
    ends:[qualified('Dock.d' + (i+1)), qualified(link.peer + '.q' + (i+1))],
  }));
  const topology: scenarioTopology = {
    id:qualified('C10-ferry'), roomId:station.id, vlans:[10,20].map(vid => ({ id:qualified('vid' + vid), vid })),
    devices:[bridge('Dock','d','Po7'),bridge('Quay','q','Quay.Po7'),bridge('Elsewhere','q'),
      { id:qualified('Desk'), kind:'host', ports:[{ id:desk, medium:'copper', membership:{ mode:'endpoint' } }] }],
    links:[...spans,{ id:qualified('desk-drop'), medium:'copper', ends:[qualified('Quay.desk'),desk] }],
    observationPortIds:[...spans.flatMap(span => span.ends),desk],
  };
  const config: FerryConfiguration = {
    dockBundleId:qualified('Po7'), quayBundleId:qualified('Quay.Po7'),
    dockMode:plate.dock as FerryConfiguration['dockMode'], quayMode:plate.quay as FerryConfiguration['quayMode'],
    configuredMinimum:plate.minimum as FerryConfiguration['configuredMinimum'],
    spans:links.map(({ carrier, speedMbps, duplex },i) => ({
      linkId:spans[i]!.id, carrier, speedMbps, duplex:duplex as 'full'|'half'|null,
    })),
    deskNicId:desk, deskMac:station.destination, deskLinkUp:plate.desk,
  };
  const probes = station.frames.map(frame => ({ ...frame, destination:station.destination }));
  return { topology, config, probes };
}

export function ferryWatch(id: Crossing) {
  const { topology, config, probes } = ferrySetup(id);
  const observation = observeFerry(topology,config,probes);
  if (observation.kind === 'authoring-error') throw Error(observation.reason);
  const { members, bundle, frames } = observation;
  const receipts = frames.filter(f => f.deskReceipt?.mark === f.mark).length;
  return {
    id, name:station.crossings[id].name, config, members, bundle, frames, receipts,
    outcome:!bundle.operational ? 'bundle-down' : !receipts ? 'desk-unreached'
      : bundle.dataMembers.length === 1 ? 'reduced-capacity' : 'full-capacity',
  };
}
export type FerryWatch = ReturnType<typeof ferryWatch>;

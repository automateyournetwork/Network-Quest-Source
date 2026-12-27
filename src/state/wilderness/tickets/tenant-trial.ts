// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { measureVxlan } from '../../../domain/network/mpls.ts';
import { freezeMigration } from '../../save-migrations.ts';

export type Service = 'bridged'|'routed';
export type Intervention = 'east'|'west'|'vrf'|null;
export type Observer = 'path'|'overlay'|'tenant'|'client';
export interface TenantEvent {
  readonly type:string;
  readonly ms:number;
  readonly observer?:Observer;
  readonly [key:string]:unknown;
}

// X4 v1. Global service VNIs, one connected pair of untagged VTEPs,
// pre-resolved MACs and a separate RED return lookup. The Express
// practice bench uses a different address pair and L3 association.
const path = { source:'192.0.2.1',target:'192.0.2.2',mtu:1550 };
const red = { west:50000,toC:'10.51.0.11',toA:'10.50.0.10' };
export function tenantTrial(service:Service, intervention:Intervention, revision:number, pathAvailable = true) {
  const envelope = measureVxlan(1500);
  if (!envelope || !['bridged','routed'].includes(service) || !['east','west','vrf',null].includes(intervention)
    || !Number.isSafeInteger(revision) || revision < 0 || !Number.isSafeInteger(revision+1)
    || typeof pathAvailable !== 'boolean') return null;
  const events:TenantEvent[] = [];
  const record = (observer:Observer,type:string,fields:Record<string,unknown>) =>
    events.push({ observer,type,...fields,ms:events.length+1 });
  let west = 10050, east = service === 'bridged' && pathAvailable ? 10051:10050;
  let eastRED:number|null = service === 'routed' ? null:red.west;
  function probe() {
    const { source,target,mtu } = path, ipBytes = envelope!.minimumIpMtu;
    record('path','ping.result',{ vrf:'default',source,target,reply:pathAvailable });
    record('overlay','mapping.shown',{ vid:50,west,east });
    record('tenant','association.shown',{ vrf:'RED',west:red.west,east:eastRED });
    if (!pathAvailable || ipBytes > mtu) {
      record('path','path.failed',{ reason:'underlay-link-down',overlayProof:false });
      return 'underlay-unavailable';
    }
    record('overlay','vxlan.sent',{ vni:west,fromVtep:'West',toVtep:'East',udp:4789,ipBytes });
    if (west !== east) {
      record('overlay','vxlan.dropped',{ reason:'unknown-l2-vni',at:'East',vni:west });
      return intervention === null ? 'ping-is-not-tenant-delivery':'l2-vni-still-mismatched';
    }
    record('overlay','bridge.received',{ vni:west,vid:50,at:'B' });
    record('overlay','bridge.reply',{ vni:east,vid:50,at:'A' });
    if (service === 'bridged') return null;
    record('tenant','route.lookup',{ vrf:'RED',at:'West',destination:red.toC,l3Vni:red.west });
    if (eastRED !== red.west) {
      record('tenant','ip-vrf.unavailable',{ at:'East',vni:red.west,reason:'missing-RED-association' });
      return 'no-routed-receipt';
    }
    record('client','ip.received',{ at:'C',vrf:'RED',vni:eastRED,vid:51 });
    record('tenant','return.lookup',{ at:'East',vrf:'RED',destination:red.toA,l3Vni:eastRED });
    record('client','ip.reply',{ at:'A',vrf:'RED',vni:red.west,vid:50 });
    return null;
  }

  let reason = probe();
  const baseline = events.length;
  if (intervention !== null) {
    const field = intervention === 'vrf' ? 'east.RED':intervention+'.50';
    const value = intervention === 'vrf' ? red.west:intervention === 'east' ? west:east;
    const previous = intervention === 'vrf' ? eastRED:intervention === 'east' ? east:west;
    if (previous !== value) {
      if (intervention === 'vrf') eastRED = value;
      else if (intervention === 'east') east = value;
      else west = value;
      events.push({ type:'configuration.changed',field,value,revision:revision+1,staleThrough:revision,ms:events.length+1 });
      revision++;
    } else if (intervention === 'vrf') record('tenant','association.unchanged',{ vrf:'RED',east:eastRED });
    else record('overlay','mapping.unchanged',{ vid:50,west,east });
    reason = probe();
  }
  const observers:Observer[] = ['path','overlay'];
  if (service === 'routed') observers.push('tenant','client');
  const fields = reason ? null : { vlan:50,eastVni:east,westVni:west,underlay:pathAvailable,tenant:true };
  return freezeMigration({ events,baseline,reason,revision,fields,observers });
}

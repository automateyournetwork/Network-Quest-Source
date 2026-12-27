// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { mountPassage, passageTools } from '../../../src/app/wilderness/W17.ts';
import { mountUniverses, universesTools } from '../../../src/app/wilderness/W23.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { passageHost } from './passage-campaign.ts';
import { segment } from './road-campaign.ts';
import { universesHost } from './universes-campaign.ts';

const name=new URL(location.href).searchParams.get('room'), passage=name!=='W23';
const host=name==='first'?passageHost():await universesHost(passage?'DUAL':null);
if(name==='W17') host.move('W17','atlas');
const reader=createWildernessImageReader();
const room={
  ...(passage?{id:'W17',title:'The Labyrinth Beneath the Mountains',compactTitle:'The Labyrinth',toolText:passageTools}
    :{id:'W23',title:'The Bridge Between Two Universes',compactTitle:'The Bridge',toolText:universesTools}),
  mount(ctx) {
    const mount=passage?mountPassage:mountUniverses;
    let dispose=mount(ctx,host);
    window.report=()=>{
      const read=reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if(read.status!=='ready') throw Error(read.status);
      const {proofs,journal}=segment(read.snapshot);
      return {proofs,rooms:journal.mapRoomIds,installs:host.state.installs,
        rows:journal.evidence.filter(row=>row.subjectId==='spec007:X6')};
    };
    window.revisit=()=>{dispose();dispose=mount(ctx,host);};
    window.unmountRoom=()=>dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'),[room],room);

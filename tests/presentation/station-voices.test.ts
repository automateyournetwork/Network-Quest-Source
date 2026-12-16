// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAudioAdapter, type AudioCue, type AudioState } from '../../src/presentation/audio';
import { createStationVoices, matchingTake, type Reading } from '../../src/presentation/station-voices';
import lines from '../../src/ui/station-lines.json';

// Two test-only paths. No agent, media element or filesystem can play a sound.
vi.mock('../../src/presentation/station-takes.json', async () => {
  const { default:script } = await import('../../src/ui/station-lines.json');
  return { default:script.slice(0,2).map((line,i)=>({ ...line, roomId:'spec002:C01', assetId:'reading-'+i, path:i+'.test' })) };
});
const first = lines[0]!, second = lines[1]!;
const room = 'spec002:C01';
const settle = () => new Promise(resolve=>setImmediate(resolve));

function fixture() {
  let mutation = ()=>{}, hidden = false, shown = true;
  vi.stubGlobal('MutationObserver', class {
    constructor(readonly check:()=>void) {}
    observe() { mutation=this.check; }
    disconnect() { mutation=()=>{}; }
  });
  const dialog = Object.assign(new EventTarget(), {
    open:true, isConnected:true, closest:()=> hidden ? {} : null, contains:()=>true,
  }) as unknown as HTMLDialogElement;
  const pending: {
    cue:AudioCue; start:()=>void; reject:(err:Error)=>void;
    pause:ReturnType<typeof vi.fn>; dispose:ReturnType<typeof vi.fn>; volume:ReturnType<typeof vi.fn>;
  }[]=[];
  const changes:AudioState[]=[];
  const adapter=createAudioAdapter({
    volumes:{music:1,effects:0.5,voice:0.6}, maxCues:2, maxVoices:2, maxPendingPlays:4,
    onChange: state=>{ if (station.owns(state.id)) station.update(state); },
    backend:{userActivated:()=>true,create(cue){
      let start!:()=>void,reject!:(err:Error)=>void;
      const playing=new Promise<void>((yes,no)=>{start=yes;reject=no;});
      const pause=vi.fn(),dispose=vi.fn(),volume=vi.fn();
      pending.push({cue,start,reject,pause,dispose,volume});
      return {play:()=>playing, pause, dispose, setVolume:volume, listen:()=>()=>{}};
    }},
  });
  const station=createStationVoices(dialog,room,adapter,'/arcade/play/');
  const call = (command:Reading['command']='speak', line=first) => {
    const detail:Reading = { panel:dialog, line, shown:()=>shown, command, changed:state=>changes.push(state) };
    dialog.dispatchEvent(new CustomEvent('nq:station-voice',{detail}));
  };
  return {station, pending, changes, adapter, call, dialog,
    observe:()=>mutation(), hide:()=>{hidden=true;}, edit:()=>{shown=false;},
    volume:(voice:number)=>adapter.setVolumes({music:0,effects:1,voice}),
  };
}

afterEach(()=>vi.unstubAllGlobals());
describe('Speaking tube · fixed readings only',()=>{
  it('requires the exact room, caption, speaker and line key',()=>{
    expect(matchingTake(room,first)?.assetId).toBe('reading-0');
    expect(matchingTake('spec002:C02',first)).toBeUndefined();
    for(const replacement of [{caption:first.caption+'!'}, {speaker:'Photon'}, {key:second.key}])
      expect(matchingTake(room,{...first,...replacement})).toBeUndefined();
  });
  it('uses the independent Voice dial, pauses, skips, replays and leaves a silent caption',async()=>{
    const f=fixture();
    try{
      f.volume(0); f.call();
      expect(f.pending).toHaveLength(0);
      expect(f.changes.at(-1)).toMatchObject({text:first.caption,status:'muted'});
      f.volume(0.35); expect(f.pending).toHaveLength(0);
      f.call();
      const track=f.pending[0]!;
      expect(track.cue).toMatchObject({text:first.caption,channel:'voice',src:'/arcade/play/0.test'});
      expect(track.volume).toHaveBeenCalledWith(0.35);
      track.start();await settle();
      expect(f.changes.at(-1)?.status).toBe('playing');
      f.call('pause'); expect(track.pause).toHaveBeenCalledTimes(1);
      f.call('pause');await settle();expect(f.pending).toHaveLength(1);
      f.volume(0.4); expect(track.volume).toHaveBeenLastCalledWith(0.4);
      f.adapter.setSuspended(true);f.adapter.setSuspended(false);
      expect(f.changes.at(-1)?.status).toBe('paused');
      f.call('pause'); await settle(); f.call('skip');
      expect(f.changes.at(-1)?.status).toBe('stopped');
      expect(track.dispose).toHaveBeenCalledOnce();
      f.call(); f.pending[1]!.start();await settle();
      f.volume(0);expect(f.changes.at(-1)?.status).toBe('muted');
      expect(f.adapter.stats().voices).toBe(0);
    } finally {f.station.dispose(); f.adapter.dispose();}
  });
  it('revokes the previous speaker before its pending start and retries only on request',async()=>{
    const f=fixture();
    try{
      f.call(); f.call('speak',second);
      expect(f.pending[0]!.dispose).toHaveBeenCalledOnce();
      f.pending[0]!.start(); await settle();
      expect(f.changes.at(-1)).toMatchObject({text:second.caption,status:'loading'});
      f.pending[1]!.reject(new Error('offline')); await settle();
      expect(f.changes.at(-1)).toMatchObject({text:second.caption,status:'unavailable'});
      f.call('speak',second);f.pending[2]!.start();await settle();
      f.call('skip',first);
      expect(f.changes.at(-1)?.status).toBe('playing');
      f.call('speak',{...second,speaker:'Photon'});
      expect(f.adapter.stats()).toMatchObject({cues:0,voices:0});
    } finally {f.station.dispose(); f.adapter.dispose();}
  });
  for(const reason of ['close','removed','inert','changed words','leave room']) {
    it('drops pending speech on '+reason,async()=>{
      const f=fixture();
      try{
        f.call();
        if(reason==='close') f.dialog.open=false;
        if(reason==='removed') Object.assign(f.dialog,{isConnected:false});
        if(reason==='inert') f.hide();
        if(reason==='changed words') f.edit();
        if(reason==='leave room') f.station.dispose();
        f.observe();
        f.pending[0]!.start();await settle();
        expect(f.pending[0]!.dispose).toHaveBeenCalledOnce();
        expect(f.adapter.stats()).toMatchObject({cues:0,voices:0,pendingPlays:0});
        expect(f.changes.map(s=>s.status)).not.toContain('playing');
        f.call();expect(f.pending).toHaveLength(1);
      } finally {f.station.dispose(); f.adapter.dispose();}
    });
  }
});

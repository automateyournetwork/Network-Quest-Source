// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import official from '../../assets-src/spec002/asset-manifest.json';
import catalog from '../../assets-src/spec002/audio/voices.json';
import desk from '../../assets-src/spec002/audio/voices/company/cues.json';
import { matchingTake } from '../../src/presentation/station-voices';
import station from '../../src/presentation/station-takes.json';
import canopy from '../../src/presentation/canopy-cues.json';
import dialogue from '../../src/ui/station-lines.json';

const digest = (file:string) => createHash('sha256').update(readFileSync(file)).digest('hex');
const slots = official.assets.filter(a=>a.batch==='T124');

describe('Iron City recorded dialogue',()=>{
  it('uses each reserved asset once and excludes audition-only excerpts',()=>{
    expect(slots).toHaveLength(60);
    expect(catalog.tracks).toHaveLength(60);
    expect(catalog.registerSha256).toBe(digest(catalog.register));
    expect(new Set(catalog.tracks.map(t=>t.speaker)).size).toBe(25);
    for(const key of ['assetId','captionId','captionSha256','rawSha256','masterSha256','exportSha256'] as const)
      expect(new Set(catalog.tracks.map(t=>t[key])).size,key).toBe(60);
    for(const slot of slots){
      const track=catalog.tracks.find(t=>t.assetId===slot.assetId)!;
      expect(track).toMatchObject({kind:'voice',channel:'voice',loop:false,roomId:slot.roomId,
        speaker:slot.speaker,title:slot.title,master:slot.master,source:slot.source,export:slot.export});
      expect(track.raw).not.toContain('/audition/');
      expect(track.export).not.toContain('/audition/');
      expect(digest(track.raw)).toBe(track.rawSha256);
      expect(digest(track.master)).toBe(track.masterSha256);
      expect(digest(track.source)).toBe(track.sourceSha256);
      expect(digest(track.export)).toBe(track.exportSha256);
      expect(createHash('sha256').update(track.caption).digest('hex')).toBe(track.captionSha256);
    }
  });

  it('binds 52 sentences to the exact room, line and speaker without dubbing changed observations',()=>{
    expect(station).toHaveLength(52);
    expect(dialogue).toHaveLength(52);
    for(const line of dialogue){
      const room='spec002:'+line.key.slice(0,3), take=matchingTake(room,line)!;
      expect(take).toMatchObject(line);
      const entry=catalog.tracks.find(t=>t.assetId===take.assetId)!;
      expect(entry).toMatchObject({roomId:room,caption:line.caption,speaker:line.speaker,export:'public/'+take.path});
      expect(matchingTake('spec002:C09',line)).toBeUndefined();
      for(const change of [{key:line.key+'-old'},{caption:line.caption+'?'},{speaker:'Photon'}])
        expect(matchingTake(room,{...line,...change})).toBeUndefined();
    }
  });

  it('preserves all eight originals and the two speakers in the original Canopy listening mix',()=>{
    const earlier=slots.filter(s=>s.roomId==='spec002:C09');
    expect(earlier).toHaveLength(8);
    expect(earlier.filter(t=>t.inListeningMix).map(t=>t.speaker).sort()).toEqual(['Spanning Tree','Switchmaster']);
    for(const s of earlier){
      const cue=canopy.find(t=>t.assetId===s.assetId)!;
      expect(cue).toMatchObject({text:s.caption,channel:'voice',captionId:s.captionId});
      expect(digest(s.export)).toBe(s.exportSha256);
      expect(digest(s.source)).toBe(s.sourceSha256);
    }
  });

  it('keeps an ordered listening copy tied to every shipped file and matching caption',()=>{
    expect(desk.cues).toHaveLength(60);
    expect(digest(catalog.reel)).toBe(desk.sha256);
    expect(digest(catalog.cues)).toBe(catalog.cuesSha256);
    expect(digest(catalog.player)).toBe(catalog.playerSha256);
    expect(digest(catalog.captions)).toBe(catalog.captionsSha256);
    expect(digest(catalog.audition)).toBe(catalog.auditionSha256);
    const expected=readFileSync(catalog.captions,'utf8');
    let head=0;
    for(const [i,cue] of desk.cues.entries()){
      const track=catalog.tracks[i]!;
      expect(cue).toMatchObject({number:i+1,assetId:track.assetId,caption:track.caption,
        speaker:track.speaker,input:track.export,sha256:track.exportSha256});
      expect(expected).toContain(cue.speaker+' · '+cue.caption);
      expect(cue.start).toBeCloseTo(head/desk.hz,6);
      head+=track.frames;
      expect(cue.end).toBeCloseTo(head/desk.hz,6);
      head+=Math.round(.48*desk.hz);
    }
    expect(head).toBe(desk.frames);
  });
});

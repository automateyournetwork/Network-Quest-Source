// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Mesh, Object3D, OrthographicCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';
import book from '../../assets-src/spec002/images/scene-layers.json';
import { MEDIA_LOAD_TIMEOUT_MS } from '../../src/presentation/recovery';
import { canopyImage, canopyPaintings } from '../../src/ui/canopy-art-index';
import { ironImage, ironPaintings, ironPlacement, mountIronArt, plateSizes } from '../../src/ui/iron-art';

type File = {path:string; bytes:number; sha256:string};
function checked(entry: File) {
  const bytes = readFileSync(entry.path);
  expect(bytes.length,entry.path).toBe(entry.bytes);
  expect(createHash('sha256').update(bytes).digest('hex'),entry.path).toBe(entry.sha256);
  return bytes;
}
const planes = ['distance','middle','near'] as const;
const codes = Object.keys(ironPaintings);
describe('T119 · all twelve painted rooms', () => {
  it('binds one unedited original, generation record, export and live slot per frozen layer', () => {
    const inventory = JSON.parse(checked(book.inventory).toString());
    const prior = JSON.parse(checked(book.canopy).toString());
    const rows = inventory.assets.filter((r:{batch:string})=>r.batch==='T119');
    expect(book.cameras.map(c=>c.assetId)).toEqual(inventory.batches.T119.cameras);
    expect(book.assets).toHaveLength(36);
    expect(rows).toHaveLength(36);
    const jobs:string[] = [];
    for (const [index,asset] of book.assets.entries()) {
      const {assetId,title,kind,plane,roomId,author,rights,reviewOwner,original,output,runtime} = asset;
      const code = roomId.slice(-3);
      expect(rows[index]).toMatchObject({assetId,title,kind,roomId,author,rights,reviewOwner,plane,
        source:original.path,export:output.path});
      expect(kind).toBe('scene-layer');
      expect(asset.camera).toBe(code+'_camera');
      expect(runtime.interactiveOrEvidence).toBe(false);
      expect(runtime.slot).toBe(code+'_paint_'+asset.name);
      const call = JSON.parse(checked(asset.request).toString());
      const result = JSON.parse(checked(asset.receipt).toString());
      expect(call).toEqual({prompt:expect.stringMatching(/\S/),transparent_background:plane!=='distance'});
      expect(asset.inputs).toEqual([]);
      expect(result).toMatchObject({eventId:asset.eventId,tool:book.generator,seed:'not-exposed',modelRevision:'not-exposed'});
      expect(result.completedUtc.slice(0,10)).toBe(asset.date);
      expect(result.startedUtc <= result.completedUtc).toBe(true);
      jobs.push(result.outputHint.match(/\/exec-[a-f0-9-]+\.png/)[0]);
      const image = checked(original);
      expect(image.subarray(1,4).toString()).toBe('PNG');
      expect([image.readUInt32BE(16),image.readUInt32BE(20),image[25]]).toEqual(
        [original.width,original.height,plane==='distance'?2:6]);
      expect(output.alpha).toBe(plane!=='distance');
      expect(original.alpha).toBe(output.alpha);
      const bytes = checked(output);
      expect(bytes.subarray(8,16).toString()).toBe(output.alpha?'WEBPVP8X':'WEBPVP8 ');
      if (output.alpha) expect(bytes[20]! & 16).toBe(16);
      const size = output.alpha ? [bytes.readUIntLE(24,3)+1,bytes.readUIntLE(27,3)+1]
        : [bytes.readUInt16LE(26),bytes.readUInt16LE(28)];
      expect(size).toEqual([output.width,output.height]);
      expect(output.width*original.height).toBe(output.height*original.width);
      const url = import.meta.env.BASE_URL+output.path.slice('public/'.length);
      if (code==='C09') {
        const name = asset.name as keyof typeof canopyPaintings;
        expect(asset).toMatchObject(prior.assets.find((a:{assetId:string})=>a.assetId===assetId));
        expect(canopyImage(name)).toBe(url);
        expect(canopyPaintings[name]).toEqual(size);
      } else {
        const name = plane as keyof typeof plateSizes;
        expect(ironImage(code,name)).toBe(url);
        expect(plateSizes[name]).toEqual(size);
        expect(runtime.adapter).toBe('src/ui/iron-art.ts');
      }
    }
    for (const keys of [jobs,book.assets.map(a=>a.assetId),book.assets.map(a=>a.title),book.assets.map(a=>a.eventId),
      book.assets.map(a=>a.request.sha256),book.assets.map(a=>a.original.sha256),book.assets.map(a=>a.output.sha256),
      book.assets.map(a=>a.runtime.slot)]) expect(new Set(keys).size).toBe(36);
  });

  it('fits the surveyed opening while keeping the edge ornaments clear of both travellers and tool columns', () => {
    expect(codes).toEqual(book.cameras.map(c=>c.roomId.slice(-3)).filter(code=>code!=='C09'));
    for (const view of book.cameras) {
      const {roomId,camera} = view;
      const code = roomId.slice(-3);
      expect(book.assets.filter(a=>a.roomId===roomId).map(a=>a.plane)).toEqual(
        code==='C09'?['distance','near left','near right']:planes);
      if (code==='C09') continue; // C09 has its own matching and camera tests.
      const survey = JSON.parse(checked(view.survey).toString());
      expect(survey).toMatchObject({roomId,camera,sourceSha256:view.source.sha256,exportSha256:view.model.sha256,
        entryCameraPlate:[1200,540]});
      const layout = ironPaintings[code]!;
      const anchors:Record<string,[number,number]> = survey.anchors;
      for (const height of [515,540,562,610,665,720]) {
        const distance = ironPlacement(layout,'distance',height);
        expect(distance.width/2).toBeGreaterThanOrEqual(600+Math.abs(distance.x-600));
        expect(distance.height/2).toBeGreaterThanOrEqual(height/2+Math.abs(distance.y-270));
        expect(distance.depth).toBeGreaterThan(layout.middle[3]);
        expect(layout.middle[3]).toBeGreaterThan(65);
        for (const plane of planes) {
          const p = ironPlacement(layout,plane,height);
          const [w,h] = plateSizes[plane];
          expect(p.width*h).toBeCloseTo(p.height*w,5);
          expect(Math.abs(p.x-600)).toBeLessThan(600+p.width/2);
          expect(Math.abs(p.y-270)).toBeLessThan((height+p.height)/2);
        }
        const near = ironPlacement(layout,'near',height);
        for (const [mark,[x,y]] of Object.entries(anchors)) {
          if (!/_(walk|photon|tool)_/.test(mark)) continue;
          expect(Math.abs(x-near.x)>near.width/2 || Math.abs(y-near.y)>near.height/2,mark).toBe(true);
        }
      }
    }
  });
});

function documentStub() {
  const requests:Array<{url:string; finish:(wrongSize?:boolean)=>void; fail:()=>void}> = [];
  const document = {createElement() {
    const image = {
      src:'', naturalWidth:0, naturalHeight:0,
      removeAttribute() { image.src = ''; },
      decode() {
        const name = planes.find(p=>image.src.includes('/'+p+'.webp'))!;
        return new Promise<void>((resolve,fail)=>requests.push({url:image.src,fail,finish(wrongSize=false) {
          [image.naturalWidth,image.naturalHeight] = wrongSize?plateSizes.middle:plateSizes[name];
          resolve();
        }}));
      },
    };
    return image;
  }} as unknown as Document;
  function visit(code:string) {
    const owner = new AbortController(), camera = new OrthographicCamera(-10,10,4.5,-4.5,.1,150);
    camera.layers.enable(1);
    const lens = new OrthographicCamera(), sky = new Object3D();
    const canvas = {dataset:{},ownerDocument:document} as unknown as HTMLCanvasElement;
    const draw = vi.fn(), recovery = vi.fn();
    const art = mountIronArt(canvas,camera,lens,sky,code,owner.signal,draw,recovery);
    return {art,owner,camera,lens,sky,canvas,draw,recovery};
  }
  return {requests,visit};
}
const settle = () => new Promise<void>(resolve=>setImmediate(resolve));

describe('Iron City scenery lifetime', () => {
  it.each(codes)('%s only mounts its own paintings, leaves the lens intact and releases every texture', async code => {
    const {requests,visit} = documentStub();
    const {art,owner,camera,lens,sky,canvas,draw,recovery} = visit(code);
    art.show(true);
    expect(requests).toHaveLength(0);
    art.show(false); art.show(false);
    expect(requests.map(r=>r.url)).toEqual(planes.map(p=>ironImage(code,p)));
    requests[0]!.finish(); requests[2]!.finish();
    await settle();
    expect(camera.children).toHaveLength(0);
    expect(canvas.dataset['art']).toBe('loading');
    requests[1]!.finish();
    await settle();
    expect(draw).toHaveBeenCalledOnce();
    expect(canvas.dataset['art']).toBe('ready');
    expect(camera.layers.test(sky.layers)).toBe(false);
    expect(lens.layers.test(sky.layers)).toBe(true);
    expect(camera.children.map(m=>m.name)).toEqual(planes.map(p=>code+'_paint_'+p));
    const disposed = vi.fn();
    for (const mesh of camera.children) {
      if (!(mesh instanceof Mesh)) throw Error('Missing scenery mesh');
      expect(lens.layers.test(mesh.layers)).toBe(false);
      expect(camera.layers.test(mesh.layers)).toBe(true);
      expect(mesh.scale.x/mesh.scale.y).toBeCloseTo(mesh.name.endsWith('distance')?2:1.5,5);
      mesh.material.map.addEventListener('dispose',disposed);
    }
    const near = camera.children[2]!, before = near.position.y;
    camera.top = 6;
    camera.bottom = -6;
    art.show(false);
    expect(Math.abs(near.position.y-before)).toBeCloseTo(1.5,5);
    const tall = near.position.y;
    camera.top = 7;
    art.show(false);
    // Lifting only the upper edge on a phone leaves the deck decoration fixed.
    expect(near.position.y-tall).toBeCloseTo(ironPaintings[code]!.near[3]==='top' ? 1 : 0,5);
    expect(requests).toHaveLength(3);
    art.show(true);
    expect(disposed).toHaveBeenCalledTimes(3);
    expect(camera.children).toHaveLength(0);
    expect(camera.layers.test(sky.layers)).toBe(true);
    owner.abort();
    expect(recovery).not.toHaveBeenCalled();
    expect(disposed).toHaveBeenCalledTimes(3);
    expect([camera.layers.mask,lens.layers.mask]).toEqual([3,1]);
  });

  it('reuses a repaired URL across visits while keeping other rooms and documents cold', async () => {
    const {visit,requests} = documentStub();
    const v = visit('C01');
    v.art.show(false);
    for (const [i,req] of requests.entries()) req.finish(i===2);
    await settle();
    expect(v.canvas.dataset['art']).toBe('fallback');
    expect(v.recovery).toHaveBeenCalledWith(true);
    v.art.show(false);
    expect(requests).toHaveLength(3);
    v.art.retry();
    expect(v.recovery).toHaveBeenLastCalledWith(false);
    const repaired = requests.slice(3).map(r=>r.url);
    for (const url of repaired) expect(url).toMatch(/\.webp\?retry=[a-f0-9-]+$/);
    for (const request of requests.slice(3)) request.finish();
    await settle();
    expect(v.canvas.dataset['art']).toBe('ready');
    v.art.show(true);
    v.owner.abort();
    const next = visit('C02');
    next.art.show(false);
    expect(requests.slice(-3).map(r=>r.url)).toEqual(planes.map(p=>ironImage('C02',p)));
    next.owner.abort();
    const back = visit('C01');
    back.art.show(false);
    expect(requests.slice(-3).map(r=>r.url)).toEqual(repaired);
    back.owner.abort();
    const fresh = documentStub();
    const clean = fresh.visit('C01');
    clean.art.show(false);
    expect(fresh.requests.map(r=>r.url)).toEqual(planes.map(p=>ironImage('C01',p)));
    clean.owner.abort();
  });

  it('expires a stalled load and ignores a retired response after a newer batch succeeds', async () => {
    const {visit,requests} = documentStub();
    const v = visit('C08');
    vi.useFakeTimers();
    try {
      v.art.show(false);
      await vi.advanceTimersByTimeAsync(MEDIA_LOAD_TIMEOUT_MS);
      expect(v.canvas.dataset['art']).toBe('fallback');
    } finally { vi.useRealTimers(); }
    v.art.retry();
    requests[4]!.fail();
    await settle();
    expect(v.canvas.dataset['art']).toBe('fallback');
    v.art.retry();
    expect(requests[8]!.url).not.toBe(requests[5]!.url);
    for (const request of requests.slice(6)) request.finish();
    await settle();
    for (const request of requests.slice(0,6)) request.finish();
    await settle();
    expect(v.draw).toHaveBeenCalledOnce();
    expect(v.canvas.dataset['art']).toBe('ready');
    v.owner.abort();
    expect(v.camera.children).toHaveLength(0);
  });

  it('does not resurrect a retired or low-detail room', async () => {
    const {visit,requests} = documentStub();
    const v = visit('C07');
    v.art.show(false); v.art.show(true); v.art.show(false);
    v.owner.abort();
    for (const request of requests) request.finish();
    await settle();
    v.art.retry(); v.art.show(false);
    expect(requests).toHaveLength(6);
    expect(v.draw).not.toHaveBeenCalled();
    expect(v.recovery).not.toHaveBeenCalled();
    expect(v.camera.children).toHaveLength(0);
    expect(v.canvas.dataset['art']).toBeUndefined();
  });
});

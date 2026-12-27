// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { Mesh, OrthographicCamera, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';

// G5 workshop checks adapted from the Sovereign Realms. These are the
// G4 station keys, independent of the asset manifests and exported survey.
const stations = {
  W19: ['gate','steps','colonel','key','prefix','privacy'],
  W20: ['ferry','buoy','coral','chime','mirrors','shell'],
  W22: ['mirror','cleats','cube','lattice','reeds','shard','lens','prism'],
  W23: ['bridge','jar','well','wheel','crest','train','arch','caliper'],
};
type Room = keyof typeof stations;
type Placement = [number,number,number,number,number,number,string];
const mounts: Record<Room,Record<string,Placement>> = JSON.parse(
  readFileSync('assets-src/spec007/rooms/region-6/mounts.json','utf8'),
);

async function stage(room: Room) {
  const data = readFileSync('public/assets/spec007/rooms/' + room + '/room.glb');
  const { scene, cameras } = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,'');
  scene.updateMatrixWorld(true);
  const camera = cameras[0]!;
  expect(cameras.map(c => c.name)).toEqual([room+'_camera']);
  expect(camera).toBeInstanceOf(OrthographicCamera);
  const node = (part: string) => scene.getObjectByName(room+'_'+part)!;
  const position = (part: string) => node(part).getWorldPosition(new Vector3());
  return { scene, camera, node, position };
}

for (const id of Object.keys(stations) as Room[]) {
  it(id + ' preserves the actor pairs, station controls and all registered fittings', async () => {
    const { scene, camera, node, position } = await stage(id);
    const keys = stations[id];
    const objects = scene.getObjectsByProperty('isObject3D',true);
    for (const kind of ['walk','photon','control','label']) {
      const prefix = id+'_'+kind+'_';
      const names = objects.filter(n => n.name.startsWith(prefix)).map(n => n.name.slice(prefix.length));
      const places = kind==='walk'||kind==='photon' ? ['entry',...keys] : [...keys];
      expect(names.sort()).toEqual(places.sort());
      for (const place of places) {
        const p = position(kind+'_'+place);
        if (kind==='walk') expect(p.y).toBeCloseTo(0);
        if (kind==='control') expect(node(kind+'_'+place).userData['hit']).toBe(place);
        p.project(camera);
        expect(Math.max(Math.abs(p.x),Math.abs(p.y))).toBeLessThan(1);
      }
    }
    const anchors = objects.filter(n => n.userData['mountId']);
    const fittings = objects.filter(n => n.userData['replaceWith']);
    const expected = Object.keys(mounts[id]).sort();
    expect(anchors.map(n => n.userData['mountId']).sort()).toEqual(expected);
    expect([...new Set(fittings.map(n => n.userData['replaceWith']))].sort()).toEqual(expected);
    for (const anchor of anchors) {
      const key = anchor.userData['mountId'];
      const [x,y,z,w,d,h,station] = mounts[id][key]!;
      expect(keys).toContain(station);
      expect(anchor.userData['station']).toBe(station);
      expect(anchor.getWorldPosition(new Vector3()).distanceTo(new Vector3(x,z,-y))).toBeLessThan(.001);
      expect(anchor.userData['bounds']).toEqual([w,d,h]);
      const installed = fittings.filter(n => n.userData['replaceWith']===key);
      expect(installed).toHaveLength(1);
      for (const shape of installed) expect(shape).toBeInstanceOf(Mesh);
    }
  });
}

it('uses the published fitting sizes of returning cast with fresh positions in the Dominion', () => {
  const earlier = (region: number, room: string, name: string) => {
    const path = 'assets-src/spec007/rooms/region-'+region+'/mounts.json';
    const plan: Record<string, Record<string, Placement>> = JSON.parse(readFileSync(path,'utf8'));
    return plan[room]!['spec007:MODEL-'+name]!;
  };
  for (const [region,room,here,name] of [
    [3,'W09','W22','professor-osprey'],
    [4,'W13','W23','border-guardian-phoenix'],
    [4,'W15','W23','natalie-the-newt'],
  ] as const) {
    const old = earlier(region,room,name), next = mounts[here]['spec007:MODEL-'+name]!;
    expect(next.slice(3,6)).toEqual(old.slice(3,6));
    expect(next.slice(0,3)).not.toEqual(old.slice(0,3));
  }
});

it('keeps each cue on its original control through the transformation', async () => {
  for (const room of Object.keys(stations) as Room[]) {
    const { scene, node, position, camera } = await stage(room);
    const visited: string[] = [];
    // Named geometry is checked independently of the survey. The smaller
    // cuffs and index lights have every vertex tested, including both edges.
    function check(stop: string, name: string, cue: string, effect: string, by?: number, offset = new Vector3()) {
      const part = node(name);
      visited.push(part.name);
      expect(part.userData).toMatchObject({cue,effect,value:'true'});
      expect(part.userData['by']).toBe(by);
      const center = position('control_'+stop).project(camera);
      const [w,h] = node('control_'+stop).userData['size'];
      const small = name.startsWith('align_') || name.startsWith('cuff_');
      const samples = [position(name).add(offset)];
      if (small) {
        expect(part).toBeInstanceOf(Mesh);
        const vertices = (part as Mesh).geometry.getAttribute('position');
        for (let i=0; i<vertices.count; i++) {
          samples.push(new Vector3().fromBufferAttribute(vertices,i).applyMatrix4(part.matrixWorld));
        }
      }
      for (const factor of [0,.25,.5,.75,1]) {
        const delta = factor * (by ?? 0);
        const distances = samples.map(p => {
          const q = p.clone();
          if (effect==='turn') q.sub(position(name)).applyAxisAngle(new Vector3(0,0,1),delta).add(position(name));
          if (effect==='across') q.x += delta;
          if (effect==='raise') q.y += delta;
          q.project(camera).sub(center);
          return Math.min(30*w - Math.abs(q.x)*600,30*h - Math.abs(q.y)*276);
        });
        expect(Math.min(...distances),part.name).toBeGreaterThan(small ? 0 : 22);
      }
    }
    switch (room) {
      case 'W19':
        check('gate','west_bolt','open','across',-.92);
        check('gate','east_bolt','open','across',.92);
        check('gate','restored','open','reveal');
        check('gate','letter_seal','open','raise',.56);
        for (let i=0; i<8; i++) check('steps','align_'+i,'open','raise',i%2 ? -.853 : -.68);
        check('colonel','model_colonel_colon','faint','turn',.87,new Vector3(0,1.84,0));
        break;
      case 'W20':
        check('ferry','prop_effies_island_ferry','free','across',.49,new Vector3(0,.52,0));
        check('ferry','tied','free','retire');
        check('ferry','mail','free','across',1.29);
        check('ferry','wake','free','reveal');
        check('ferry','mooring','free','raise',.498);
        break;
      case 'W22':
        check('mirror','west_joint','full','across',.769);
        check('mirror','east_joint','full','across',-.769);
        check('mirror','synchronised','full','reveal');
        check('mirror','stranded','arrived','retire');
        for (const part of ['first_piece','last_piece']) check('mirror',part,'arrived','reveal');
        check('mirror','receiver','arrived','raise',.266);
        break;
      case 'W23':
        check('bridge','village_span','joined','across',1.139);
        check('bridge','press_span','joined','across',-1.139);
        for (const part of ['postcard','binding','dots','fans']) check('bridge',part,'joined','reveal');
        check('wheel','cuff_-1','joined','across',.403);
        check('wheel','cuff_1','joined','across',-.403);
        check('bridge','direct_cab','native','reveal',undefined,new Vector3(0,.789,.13));
    }
    const actual: string[] = [];
    scene.traverse(o => { if (o.userData['cue']) actual.push(o.name); });
    expect(visited.sort()).toEqual(actual.sort());
  }
});

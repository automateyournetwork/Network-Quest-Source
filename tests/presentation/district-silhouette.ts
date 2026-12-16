// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Test-only coverage at the 1200 × 540 survey grid. Ignore depth on
// purpose. A figure behind another can obscure the same part of the image.
import { Matrix4, Mesh, Vector3, type Object3D, type OrthographicCamera } from 'three';

const width = 1200, height = 540;
export class Silhouette {
  private readonly bits = new Uint8Array(width * height);
  private readonly lens = new Matrix4();
  readonly pixels: number[] = [];

  constructor(camera: OrthographicCamera) {
    this.lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  }

  private fill(a: number, b: number, c: number, d: number, e: number, f: number) {
    const area = (c-a)*(f-b) - (d-b)*(e-a);
    if (!area) return;
    const left = Math.max(0,Math.ceil(Math.min(a,c,e)-.5));
    const right = Math.min(width-1,Math.floor(Math.max(a,c,e)-.5));
    const top = Math.max(0,Math.ceil(Math.min(b,d,f)-.5));
    const bottom = Math.min(height-1,Math.floor(Math.max(b,d,f)-.5));
    for (let y=top; y<=bottom; y++) for (let x=left; x<=right; x++) {
      const i=y*width+x;
      if (this.bits[i]) continue;
      const dx=x+.5-a, dy=y+.5-b;
      const u=(dx*(f-b)-dy*(e-a))/area;
      const v=(dy*(c-a)-dx*(d-b))/area;
      if (u < 0 || v < 0 || u+v > 1) continue;
      this.bits[i]=1;
      this.pixels.push(i);
    }
  }

  add(body: Object3D) {
    body.updateWorldMatrix(true,true);
    const clip = new Matrix4(), q = new Vector3();
    body.traverseVisible(mesh => {
      // Contact fades on the floor are separate from the body silhouette.
      if (!(mesh instanceof Mesh) || mesh.name.endsWith('_shade')) return;
      const positions = mesh.geometry.getAttribute('position');
      const triangles = mesh.geometry.index;
      clip.multiplyMatrices(this.lens, mesh.matrixWorld);
      const x = new Float64Array(positions.count), y = new Float64Array(positions.count);
      for(let i=0;i<positions.count;i++) {
        q.fromBufferAttribute(positions,i).applyMatrix4(clip);
        x[i]=(q.x+1)*width/2;
        y[i]=(1-q.y)*height/2;
      }
      for(let i=0;i<(triangles?.count ?? positions.count);i+=3) {
        const a=triangles?.getX(i) ?? i;
        const b=triangles?.getX(i+1) ?? i+1;
        const c=triangles?.getX(i+2) ?? i+2;
        this.fill(x[a]!,y[a]!,x[b]!,y[b]!,x[c]!,y[c]!);
      }
    });
    return this;
  }

  overlap(other: Silhouette) {
    let count=0;
    for (const i of this.pixels) if (other.bits[i]) count++;
    return count;
  }
}

/** The same positions and headings as the workshop renderer. Include
 * the scarf, satchel, goggles, wings and the travellers' entire bodies. */
export function walkingMarks(room: Object3D, camera: OrthographicCamera, code: string,
  apprentice: Object3D, photon: Object3D) {
  const masks = new Map<string, Silhouette>();
  for (const stop of ['entry','0','1','2']) {
    const mark = room.getObjectByName(code+'_walk_'+stop)!;
    const tailoring = room.getObjectByName(code+'_tailoring')!;
    const flutter = room.getObjectByName(code+'_photon_'+stop)!;
    apprentice.position.copy(mark.position);
    tailoring.position.copy(mark.position);
    apprentice.rotation.y = tailoring.rotation.y = mark.userData['heading'];
    photon.position.copy(flutter.position);
    photon.rotation.y = -tailoring.rotation.y;
    masks.set(mark.name,new Silhouette(camera).add(apprentice).add(tailoring));
    masks.set(flutter.name,new Silhouette(camera).add(photon));
  }
  return masks;
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { installCanopyProbe } from '../../tools/measurement/canopy-probe.ts';

// Run the same serialized callback that Chromium receives, on a fresh prototype per test.
function setup() {
  class Canvas extends EventTarget {
    canopy = true;
    kind = 'canopy-model';
    classList = { contains: (name: string) => this.canopy && name === this.kind };
  }
  class Gl {
    canvas = new Canvas();
    TRIANGLES = 4; TRIANGLE_STRIP = 5; TRIANGLE_FAN = 6;
    TEXTURE_3D = 0x806f; TEXTURE_2D = 0x0de1; TEXTURE_2D_ARRAY = 0x8c1a;
    TEXTURE_CUBE_MAP_POSITIVE_X = 0x8515; TEXTURE_CUBE_MAP_NEGATIVE_Z = 0x851a;
    RGBA = 0x1908; RG16F = 0x822f; RGBA16F = 0x881a; UNSIGNED_BYTE = 0x1401;
    texture = {};
    getParameter() { return this.texture; }
    clear() {}
    drawArrays(..._args: number[]) {}
    drawElementsInstanced(..._args: number[]) {}
    texImage2D(..._args: number[]) {}
    texImage3D(..._args: number[]) {}
    texStorage2D(..._args: number[]) {}
    texStorage3D(..._args: number[]) {}
    deleteTexture(_which: object) {}
    lose() { this.canvas.dispatchEvent(new Event('webglcontextlost')); }
  }
  const scope = { WebGL2RenderingContext: Gl, HTMLCanvasElement: Canvas, window: {} as Window };
  runInNewContext(`(${installCanopyProbe.toString()})()`, scope);
  return { Gl, stats: scope.window.__c09 };
}

describe('Canopy WebGL budget', () => {
  it('counts each visible instance and keeps a high water mark across single-pass frames', () => {
    const { Gl, stats } = setup();
    const other = new Gl();
    other.canvas.canopy = false;
    other.drawArrays(other.TRIANGLES, 0, 9000);
    const gl = new Gl();
    gl.clear();
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 5);
    gl.drawElementsInstanced(gl.TRIANGLES, 9, 0, 0, 4);
    expect(stats).toMatchObject({ frames: 1, contexts: 1, triangles: 15, calls: 2 });
    gl.clear();
    gl.drawArrays(gl.TRIANGLE_FAN, 0, 4);
    expect(stats).toMatchObject({ frames: 2, triangles: 2, peakTriangles: 15, calls: 1, peakCalls: 2 });
  });

  it('also counts the city room canvas, class iron-model, and still ignores any other canvas', () => {
    const { Gl, stats } = setup();
    const gl = new Gl();
    gl.canvas.kind = 'iron-model';
    gl.clear();
    gl.drawArrays(gl.TRIANGLES, 0, 30);
    const other = new Gl();
    other.canvas.kind = 'hall-performance';
    other.drawArrays(other.TRIANGLES, 0, 9000);
    expect(stats).toMatchObject({ contexts: 1, frames: 1, triangles: 10, peakTriangles: 10 });
  });

  it('accounts for volume mips, array layers, changes in allocation and per-context release', () => {
    const { Gl, stats } = setup();
    const a = new Gl(), b = new Gl();
    a.texImage3D(a.TEXTURE_3D, 0, a.RGBA, 4, 4, 4, 0, a.RGBA, a.UNSIGNED_BYTE);
    expect(stats.bytes).toBe((64 + 8 + 1) * 4);
    a.texStorage3D(a.TEXTURE_2D_ARRAY, 2, a.RGBA16F, 4, 4, 4);
    expect(stats.bytes).toBe((16 + 4) * 4 * 8);
    b.texStorage2D(b.TEXTURE_2D, 1, b.RG16F, 4, 8);
    expect(stats.peakBytes).toBe(640 + 128);
    a.lose();
    expect(stats.bytes).toBe(128);
    b.deleteTexture(b.texture);
    b.deleteTexture(b.texture);
    b.lose();
    expect(stats).toMatchObject({ contexts: 2, lost: 2, bytes: 0, peakBytes: 768 });
    expect(stats.formats.some(f => f.startsWith('unsupported'))).toBe(false);
  });

  it('charges a whole cube once and reports any unknown format', () => {
    const { Gl, stats } = setup();
    const gl = new Gl();
    for (let face = gl.TEXTURE_CUBE_MAP_POSITIVE_X; face <= gl.TEXTURE_CUBE_MAP_NEGATIVE_Z; face++) {
      gl.texImage2D(face, 0, gl.RGBA, 2, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE);
      gl.texImage2D(face, 1, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE);
    }
    expect(stats.bytes).toBe(6 * (4 + 1) * 4);
    gl.texStorage2D(gl.TEXTURE_2D, 1, 0xffff, 512, 512);
    expect(stats.formats).toContain('unsupported texStorage2D 65535');
  });
});

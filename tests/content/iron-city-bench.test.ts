// Copyright 2026 John Capobianco / Network Quest. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { distributionSize, distributionHash } from '../../tools/distribution-sources.ts';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import inventory from '../../assets-src/spec002/asset-manifest.json';
import atlas from '../../assets-src/spec002/guides/room-plates.json';
import plates from '../../assets-src/spec002/guides/bench-plates.json';
import { index } from '../../src/manual/reference';
import { cityBench, observations } from '../../src/manual/iron-city/bench';
import { faceElevation, instruments, modelPath, platePath } from '../../src/manual/iron-city/bench-poses';
import exchange from '../fixtures/spec002/mac-learning.json';
import trunk from '../fixtures/spec002/vlan-trunks.json';
import tree from '../fixtures/spec002/tree-stable.json';

function check(file: { path: string; bytes: number; sha256: string }) {
  const data = readFileSync(file.path);
  expect(data.length, file.path).toBe(distributionSize(file.path, file.bytes));
  expect(createHash('sha256').update(data).digest('hex'), file.path).toBe(distributionHash(file.path, file.sha256));
  return data;
}

it('binds the three reserved stills to the actual instruments visible in the station plates', () => {
  const slots = inventory.additionalRenditions.filter(slot => slot.batch === 'T135');
  expect(slots).toHaveLength(3);
  expect(plates.license).toBe('CC-BY-4.0');
  expect(plates.camera.faceElevation).toBe(faceElevation);
  expect(plates.specimens.map(item => item.pose)).toEqual(instruments);
  expect(instruments.map(item => item.id)).toEqual(['PR026', 'PR067', 'PR105']);
  expect(new Set(plates.specimens.map(item => item.plate.sha256)).size).toBe(3);
  for (const file of plates.inputs) {
    // Other batches and future lockfile revisions retain their own provenance.
    if (file.path.includes('/bench-') || file.path.endsWith('render-bench.mjs')) check(file);
  }
  for (const pose of instruments) {
    const { id, room, anchor } = pose;
    const item = plates.specimens.find(obj => obj.id === id)!;
    const station = atlas.rooms.find(entry => entry.roomId === 'spec002:' + room)!;
    const fitted = station.props.find(prop => prop.assetId === 'spec002:ASSET-' + id)!;
    expect(fitted.enabled).toBe(true);
    expect(fitted.pixels).toBeGreaterThan(0);
    expect(item).toMatchObject({
      assetId: fitted.assetId, roomId: station.roomId, source: fitted.source, model: fitted.model,
      placement: { anchor, camera: station.camera.name, xy: fitted.xy, visiblePixels: fitted.pixels },
    });
    expect(item.placement.anchor).toBe(fitted.anchor);
    expect(item.model.path).toBe('public/' + modelPath(pose));
    expect(item.plate.path).toBe('public/' + platePath(pose));
    expect(slots.find(slot => slot.assetId === item.plate.assetId)).toMatchObject({
      source: item.source.path, roomId: item.roomId, derivedFrom: [item.assetId], export: item.plate.path,
    });
    check(item.source);
    const glb = check(item.model);
    const mesh = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
    expect(mesh.nodes[0].extras).toMatchObject({ anchor, assetId: fitted.assetId, offset: item.placement.offsetGltf });
    expect(mesh.nodes).toContainEqual(expect.objectContaining({ name: id + '_body' }));
    if (pose.shutter) expect(mesh.nodes).toContainEqual(expect.objectContaining({ name: id + '_if_' + pose.shutter }));
    const image = check(item.plate);
    expect(image.toString('ascii', 8, 16)).toBe('WEBPVP8L');
    const dimensions = image.readUInt32LE(21);
    expect([(dimensions & 0x3fff) + 1, ((dimensions >>> 14) & 0x3fff) + 1]).toEqual([960, 600]);
    expect([item.plate.width, item.plate.height]).toEqual([960, 600]);
  }
});

it('keeps the city bookmark separate and checks the replies against the independent paper cases', () => {
  expect(index['iron-city']).toContainEqual([cityBench.id, cityBench.title]);
  expect(index.underworld).toContainEqual(['bench', 'The inspection bench']);
  const { A, B } = exchange.profile.addressLabels;
  expect([A.slice(0, 2), B.slice(0, 2)]).toEqual(['00', '00']);
  expect(A).not.toBe(B);
  expect(observations.PR026.answer).toMatch(/all six octets.*individual or group.*universal or local/);
  const { tagHex, vid, pcp, dei } = trunk.wires.tag20;
  expect(instruments.find(item => item.id === 'PR067')!.shutter).toBe('twenty');
  expect(observations.PR067.detail).toContain(tagHex.slice(-5));
  expect(observations.PR067.answer).toContain(tagHex);
  expect(observations.PR067.answer).toContain('VLAN ' + vid);
  expect([pcp, dei]).toEqual([0, 0]);
  expect(tree.settledTree.reports.some(report => report.to === 'C2')).toBe(true);
  expect(tree.settledTree.ends.C2).toMatchObject({ state: 'discarding', ordinaryDataEligible: false });
  expect(observations.PR105.answer).toMatch(/discarding port.*both ends.*same VLAN.*fresh reply/);
});

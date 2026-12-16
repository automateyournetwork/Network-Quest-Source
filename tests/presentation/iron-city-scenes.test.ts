// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { verifiedOriginal } from '../../tools/distribution-sources.ts';
import { expect, it } from 'vitest';
import allocation from '../../assets-src/spec002/asset-manifest.json';
import hall from '../../assets-src/spec002/rooms/C11/survey.json';
import actor from '../../assets-src/spec002/characters/recursive/survey.json';
import take from '../../assets-src/spec002/characters/recursive/hearing.json';
import { nextWitnessPose, witnessPoses } from '../../src/presentation/iron-city-scenes';

const digest = (path: string) => verifiedOriginal(path, createHash('sha256').update(readFileSync(path)).digest('hex'));

it('uses exactly the reserved C11 rendition and the two surveyed parents', () => {
  const slots = allocation.additionalRenditions.filter(a => a.batch === 'T121');
  expect(slots).toHaveLength(1);
  const {assetId,title,roomId,kind,source,export:file,rights,author,use,derivedFrom} = slots[0]!;
  expect(take).toMatchObject({assetId,title,roomId,kind,source,export:file,rights,author,use,
    license:'CC-BY-4.0',sourceSha256:digest(source),exportSha256:digest(file),characterMeshes:actor.meshes});
  expect(take.derivedFrom.map(parent => parent.assetId)).toEqual(derivedFrom);
  expect(take.derivedFrom).toEqual([actor,hall].map(parent => ({
    assetId:parent.assetId,source:parent.source,sha256:digest(parent.source),
  })));
  expect(allocation.assets.some(asset => asset.assetId === assetId)).toBe(false);
  const bytes = readFileSync(file);
  expect(bytes.length).toBe(take.exportBytes);
  expect(bytes.subarray(8,16).toString()).toBe('WEBPVP8X');
  expect(bytes[20]! & 0x10).toBe(0x10); // The actor has its own alpha channel.
  expect(bytes[20]! & 0x02).toBe(0); // Timing belongs to the accessible player.
  expect([bytes.readUIntLE(24,3)+1,bytes.readUIntLE(27,3)+1]).toEqual(take.sheet);
});

it('locates the same feet, shade, apprentice and Photon in the actual Hall projection', () => {
  expect(take.camera).toBe(hall.camera);
  for (const [key, xy] of Object.entries(take.anchors)) {
    const at = hall.anchors[key as keyof typeof hall.anchors];
    expect(Math.hypot(at[0]!-xy[0]!,at[1]!-xy[1]!)).toBeLessThan(.01);
  }
  expect(take.anchors.C11_CH04).toEqual(actor.anchors.C11_CH04);
  expect(take.crop).toEqual([870,120,240,256]);
  expect(take.sheet).toEqual([2400,2048]);
  expect(take.shades).toEqual(['Floor under the mirror','Shadows on the lip']);
  expect(Object.keys(take.contacts)).toEqual(Object.keys(actor.contacts));
  for (const [name, contact] of Object.entries(take.contacts)) {
    expect(contact.plate).toEqual(actor.contacts[name as keyof typeof actor.contacts].plate);
    expect(contact.gapMm).toBeLessThan(.1);
    expect(contact.on).toMatch(name.startsWith('Talon') ? /^Black return$/ : /^Cross oak/);
  }
});

it('matches the independently animated lamp and seal exposures to four written holds', () => {
  expect(take.columns).toBe(5);
  expect(take.fps).toBe(12);
  expect(take.frames).toHaveLength(20);
  expect(new Set(take.frames.map(f => f.bill.join(','))).size).toBe(20);
  expect(Object.values(take.holds)).toEqual(witnessPoses.map(p => p.frame));
  expect(witnessPoses.map(p => p.frame)).toEqual([0,6,13,19]);
  for (const [index, frame] of take.frames.entries()) {
    expect(index).toBe(frame.index);
    const caption = witnessPoses.filter(p => p.begins <= index).at(-1)!;
    expect(frame.lamps).toEqual([caption.frame >= 6,caption.frame === 19]);
    expect(frame.seals).toHaveLength(caption.frame >= 13 ? 2 : 1);
    if (frame.seals.length === 2) expect(frame.seals[1]![0]!-frame.seals[0]![0]!).toBeGreaterThan(80);
  }
});

it('advances to a distinct held pose even between beats and never wraps at the last', () => {
  expect(Array.from({length:20},(_,i)=>nextWitnessPose(i))).toEqual([
    6,6,6,6,6,6,13,13,13,13,13,13,13,19,19,19,19,19,19,19,
  ]);
});

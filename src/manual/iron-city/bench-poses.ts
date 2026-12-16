// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// The room engravers pitched their dials towards a camera 29° above the
// horizon. Turn the close-ups relative to those faces, including the reverse.
export const faceElevation = 29;
export const instruments = [
  { id: 'PR026', room: 'C03', anchor: 'C03_PR026', plate: 'address-die', yaw: 23, tilt: 10, shutter: null },
  { id: 'PR067', room: 'C06', anchor: 'C06_PR067', plate: 'tag-press', yaw: -18, tilt: -7, shutter: 'twenty' },
  { id: 'PR105', room: 'C09', anchor: 'C09_leaf_A1', plate: 'bpdu-leaf', yaw: -17, tilt: 8, shutter: null },
] as const;
export type Instrument = typeof instruments[number];

export function modelPath({ id, room }: Instrument) {
  return 'assets/spec002/props/' + room + '/' + id + '.glb';
}

export function platePath({ plate }: Instrument) {
  return 'guides/iron-city/bench/' + plate + '.webp';
}

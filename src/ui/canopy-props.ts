// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { type Object3D, Vector3 } from 'three';
import type { CanopyReading, Leaf } from '../state/canopy-reading';
import type { fitIronProps } from './iron-props';

const elevation = Math.PI * 29 / 180;
const towardEye = new Vector3(0, Math.sin(elevation), Math.cos(elevation));

/** This mechanism reads the same paused observation as the six native
 * controls. No rotor, prediction or contact can author evidence. */
export function setCanopyProps(props: ReturnType<typeof fitIronProps>, item: (key: string) => Object3D,
  view: CanopyReading, pin: Leaf | null) {
  const end = view.leaves.find(leaf => leaf.id === 'C2')!;
  const cost = end.priorLocal ? null : end.bridge.rootCost;
  props.show({
    live: end.up, prior: end.priorLocal,
    alternate: !end.priorLocal && end.end.role === 'alternate',
    root: !end.priorLocal && end.end.role === 'root',
    designated: !end.priorLocal && end.end.role === 'designated',
    forwarding: end.up && end.end.ordinaryDataEligible,
    discarding: end.up && !end.end.ordinaryDataEligible,
    pending: cost === null, zero: cost === 0, four: cost === 4, eight: cost === 8,
  });
  const token = props.get('PR109');
  token.visible = !!pin;
  if (pin) {
    const at = item('leaf_' + pin);
    token.position.fromArray(token.userData['offset']).add(at.position);
  }
  props.get('PR118').visible = view.confirmed;
  props.get('PR119').setRotationFromAxisAngle(towardEye, -Math.PI * view.step / 8);
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { door } from '../../../content/spec002/world.json';
import { bindReader } from '../reader';
import { chapters } from './reference';
import { createRoomIndex } from './room-index';
import { networkMap } from './network-map';
import { cityBench } from './bench';

bindReader('iron-city', door.to, createRoomIndex, [
  ...chapters.slice(0, 3),
  'atlas', networkMap,
  ...chapters.slice(3, 4),
  cityBench,
  ...chapters.slice(4),
]);

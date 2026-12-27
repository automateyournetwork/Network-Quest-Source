// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { room as postern } from '../../../../src/app/wilderness/W01.ts';
import type { GuestRoom, GuestTools } from '../../../../src/app/wilderness/guest-room.ts';
import { mountGuestFieldwork } from './mount.ts';

// Only the reviewed diagnostic rooms and their adapters may join this entry.
const neighbors = import.meta.glob<{ room: GuestRoom }>('../../../../src/app/wilderness/W0[25].ts', { eager: true });
const adapters = import.meta.glob<{ tools: GuestTools }>('./{notebook,hints,content-error,postern}.ts', { eager: true });
const tools: GuestTools = {};
for (const adapter of Object.values(adapters)) Object.assign(tools, adapter.tools);
const rooms = [postern, ...Object.values(neighbors).map(module => module.room)];
const request = new URLSearchParams(location.search).get('room');
mountGuestFieldwork(document.querySelector('main')!, rooms, rooms.find(room => room.id === request) ?? postern, tools);

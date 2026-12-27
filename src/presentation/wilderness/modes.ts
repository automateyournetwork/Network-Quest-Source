// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// The presentation modes of the Endless Wilderness, written down once. Nothing
// in the game imports this file. It names what exists, so a proof can read a
// room and say which mode is showing and what that mode must still offer.

/** The rooms that have a rendered sprite, and its inventory id. */
export const spriteRooms: Readonly<Record<string, string>> = { W05: 'spec007:SPRITE-fibber' };

export type ModeId = 'layered' | 'realtime' | 'illustrated' | 'text' | 'sprite';

export interface Mode {
  readonly id: ModeId;
  /** The label that the specification and the player use. */
  readonly name: string;
  /** `shipped` modes run in the game. `planned` has a source row and no runtime (none now). */
  readonly state: 'shipped' | 'planned';
  readonly draws: string;
  readonly chosen: string;
  /** The mode that takes over when this one fails or is turned off. */
  readonly fallsBackTo: ModeId | null;
}

export const modes: readonly Mode[] = [
  { id: 'layered', name: 'Layered scene', state: 'shipped',
    draws: 'The real-time focal model between three painted layers: distance behind it, middle ground behind it, ' +
      'and a still life in each lower corner in front of it (four images).',
    chosen: 'Whenever the real-time stage is ready and all the paintings (four, or five in W05) have decoded at the right size.',
    fallsBackTo: 'realtime' },
  { id: 'realtime', name: 'Real-time focal model', state: 'shipped',
    draws: 'The WebGL room, its props, the apprentice and Photon, over the modelled sky and backdrop.',
    chosen: 'The default. A painting that is missing or wrong is dropped and the modelled backdrop returns.',
    fallsBackTo: 'illustrated' },
  { id: 'illustrated', name: 'Illustrated scene', state: 'shipped',
    draws: 'The room’s own flat picture with the same buttons. Only a failed 3D attempt shows “3D unavailable” and Retry 3D.',
    chosen: 'By choosing Low detail in Sound and reading, or when WebGL is missing, a context is lost, the room model fails to load or it takes over 12 seconds.',
    fallsBackTo: 'text' },
  { id: 'text', name: 'Text scene', state: 'shipped',
    draws: 'A table of stations with what to check at each, holding the actual targets.',
    chosen: 'By the player, in Sound and reading. It retires any scene, including one still loading.',
    fallsBackTo: null },
  { id: 'sprite', name: 'Rendered sprite', state: 'shipped',
    draws: 'One still of Fibber, rendered in Blender from W05.blend at the Stride frame of his Dispatch motion, ' +
      'floated beside the text record of a local send in W05 (spec007:SPRITE-fibber). Nothing else.',
    chosen: 'Alongside, not instead: with the picture scene, the real-time model and the illustrated fallback, whenever ' +
      'the file loaded at 480 × 450. Never in Text scene, and never when the file is missing, wrong or slow.',
    fallsBackTo: 'text' },
];

/** What a room's own markup shows. The proof collects these from the page. */
export interface Facts {
  /** W01 to W24 */
  readonly room: string;
  /** loading, ready, low, fallback, or absent. The shared stage keeps it in `data-scenery` on the room
   * section, W05's hall in `data-mode` on its picture and W21's lanterns in `data-art` on the room. */
  readonly scenery: string | undefined;
  /** The Text scene table is on screen. */
  readonly table: boolean;
  /** Painted images in place. */
  readonly paintings: number;
}

/** Images that make up a complete set of paintings: distance, middle, and a near still life on each
 * side. The hall (W05) splits its middle ground in two. */
export const paintingsIn = (room: string) => room === 'W05' ? 5 : 4;

/** The sprite is not a scene. It shows beside a record: only in a room that has one, outside Text scene,
 * and only once its file has loaded whole. Every one of its words is also in the record. */
export function spriteShows(room: string, table: boolean, loaded: boolean) {
  return room in spriteRooms && !table && loaded;
}

/** `loading` is not a mode. It is a room that has not chosen yet. */
export function observe({ room, scenery, table, paintings: count }: Facts): ModeId | 'loading' {
  if (table) return 'text';
  if (scenery === 'low' || scenery === 'fallback') return 'illustrated';
  if (scenery === 'ready') return count === paintingsIn(room) ? 'layered' : 'realtime';
  return 'loading';
}

/** Everything that must read the same in every mode of one room. */
export const sameInEveryMode = [
  'the verbs and tools: Walk, Look, Talk, Use, Inventory, Notebook, Compendium, Party, Scene, Evidence',
  'the target names under each verb',
  'the text each target and tool opens',
  'the status line, and the state, evidence and verdict after each step',
] as const;

/** The modes a player can reach by losing something, in order of loss. */
export function chain(from: ModeId): ModeId[] {
  const out: ModeId[] = [];
  for (let id: ModeId | null = from; id; id = modes.find(m => m.id === id)!.fallsBackTo) out.push(id);
  return out;
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

import type { HintRoom } from '../../state/wilderness/hints.ts';
import type { FieldSource, GuestEntry, GuestObservation, GuestRoomId } from '../../state/wilderness/notebook.ts';
import type { PosternTrip } from '../../state/wilderness/postern.ts';
import type { HintSource } from './hints.ts';
export type { GuestEntry, GuestObservation, GuestRoomId };
export type GuestVerb = 'walk' | 'look' | 'talk' | 'use';

export interface GuestContext {
  readonly doc: Document;
  /** Set only from a verified handover. A bare guest starts directly. */
  readonly origin?: 'direct' | 'IC-E1' | 'IC-E2' | 'IC-E3';
  /** Hex octets from the verified C12 receipt. Direct guests use the example. */
  readonly arrivingFrame?: string;
  canVisit?(id: GuestRoomId): boolean;
  /** Append actual room content here. This viewport scrolls at narrow sizes. */
  readonly stage: HTMLElement;
  say(text: string): void;
  /** Append the button yourself. The host mirrors it in the Scene menu. */
  target(label: string, act: (verb: GuestVerb, opener: HTMLButtonElement) => void): HTMLButtonElement;
  /** Opens a scrolling reading window. Escape or Back to room restores focus. */
  open(title: string, contents: HTMLElement, opener?: HTMLElement, onClose?: () => void, withHints?: boolean,
    requestClose?: () => void): void;
  /** Sample the current question only when the player asks for help. */
  bindHints?(read: () => HintSource): void;
  close(): void;
  visit(id: GuestRoomId): void;
  record(entry: GuestEntry, observation?: FieldSource): void;
  error(retry: () => void): void;
}

export interface GuestRoom {
  readonly id: HintRoom;
  readonly title: string;
  readonly compactTitle?: string;
  mount(context: GuestContext): void;
}

export interface GuestView {
  readonly room: HintRoom;
  readonly ctx: GuestContext;
  readonly entries: readonly GuestObservation[];
  readonly visited: readonly HintRoom[];
}

/** Optional diagnostic bindings. No production account, navigation or save capability. */
export interface GuestTools {
  /** Keep the room clue and show the admitted collection in the same reader. */
  inventory?(view: GuestView, pane: HTMLElement, roomClue: string): void;
  /** Append earned pages after this room's existing compendium text. */
  compendium?(view: GuestView, pane: HTMLElement): void;
  /** An admitted campaign can share its party with every mounted encounter. */
  party?(view: GuestView, opener: HTMLElement): void;
  notebook?(view: GuestView, opener: HTMLElement, support: {
    readonly caption: string;
    readonly journal: { text: string };
    readonly askHint?: (opener: HTMLElement, trigger?: MouseEvent) => void;
    readonly question?: HintSource;
  }): void;
  /** One assistance journal for this guest, shared across all visited rooms. */
  hints?(): (opener: HTMLElement, source: HintSource | undefined, trigger?: MouseEvent) => void;
  /** Only a connected, admitted campaign can review an expedition. */
  register?(view: GuestView, opener: HTMLElement): void;
  door?(view: GuestView, opener: HTMLElement, journey: {
    readonly trip: PosternTrip | null;
    cross(trip: PosternTrip): boolean;
    resume(): void;
  }): void;
  error?(view: GuestView, retry: () => void): void;
  onVisit?(view: GuestView): void;
  onRecord?(entry: GuestObservation): void;
}

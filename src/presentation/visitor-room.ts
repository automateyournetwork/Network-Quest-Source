// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { ContentRegistry } from '../content/registry';
import type { room as Room } from '../content/schema-types.generated';
import type { QualifiedId, RoomId } from '../domain/types';
import { createActionBus } from '../ui/action-bus';
import type { SceneObjectView } from '../ui/app-shell';
import type { IntroductionGrayboxView } from './introduction-graybox';
import { createRegisteredLayeredRooms } from './layered-room';
import { createRadioDecoration } from './radio-decoration';
import { createResourcePool } from './resource-pool';
import { createRoomAdapter, type RoomSettings, type RoomStatus } from './room-adapter';
import type { createSpriteRoom } from './sprite-room';
import type { RoomResource } from './three-room';
import { createThresholdMural } from './threshold-mural';

export type VisitorSettings = Pick<RoomSettings, 'detail' | 'reducedMotion'> & { readonly textOnly: boolean };

/** Match the story camera and its authored stops. No adventure, account or payment
 * controller is reachable from a scene object. This bus only accepts Walk. */
export function createVisitorRoom(host: HTMLElement, registry: ContentRegistry, base: string,
  exit: (roomId: RoomId) => void, status: (kind: RoomStatus['kind']) => void,
  position: (label: string) => void) {
  const bus = createActionBus({ getContext: () => null });
  const pool = createResourcePool<RoomResource>({ maxEntries: 32, maxInFlight: 4, maxPrefetch: 0, maxLeases: 32, maxBytes: 244_000_000 });
  const radio = createRadioDecoration(() => undefined);
  const layered = createRegisteredLayeredRooms(host, registry, base, {
    'spec001:R07': radio, 'spec001:R08': radio, 'spec001:R12': createThresholdMural(() => null),
  });
  let sprite: ReturnType<typeof createSpriteRoom> | undefined;
  let current: Readonly<Room> | null = null;
  let stop: string | null = null;
  let pendingMove = false;
  host.dataset['contained'] = 'true';
  function move() {
    if (!current) return;
    // On small screens the two stops can be closer than a fingertip. Show
    // only the destination, leaving every named exit available.
    const here = stop ?? current.safePositions[0]!.id;
    for (const pin of host.querySelectorAll<HTMLElement>('.nq-graybox-pin')) {
      pin.hidden = pin.dataset['grayboxObject'] === here;
    }
    if (!stop) return;
    pendingMove = host.ownerDocument.hidden;
    if (pendingMove) return;
    const renderer = current.presentationMode === 'rendered-room' ? sprite : layered;
    renderer?.react('walk', stop);
  }
  const adapter = createRoomAdapter({
    pool, dispatcher: bus,
    renderers: {
      layered,
      sprite: { async prepare(request) {
        const { createSpriteRoom } = await import('./sprite-room');
        request.signal.throwIfAborted();
        sprite ??= createSpriteRoom(host, registry, base);
        return sprite.prepare(request);
      } },
    },
    onView(view) {
      if (!view) return;
      const { kind } = adapter.status();
      status(kind);
      if (kind === 'ready') move();
    },
  });
  bus.register('interact', ({ input }) => {
    const room = current;
    if (!room || input.kind !== 'interact' || input.verb !== 'walk' || input.itemId !== null) return { status: 'rejected' };
    const destination = room.exits.find(e => e.toRoomId === input.targetId);
    if (destination) {
      exit(destination.toRoomId as RoomId);
    } else {
      const region = room.walkRegions.find(r => r.id === input.targetId);
      const entry = room.safePositions.find(p => p.id === input.targetId);
      if (!region && !entry) return { status: 'rejected' };
      stop = input.targetId;
      position(region?.label ?? 'Room entrance');
      move();
    }
    return { status: 'handled' };
  });
  const walk = (id: string) => ({ kind: 'interact' as const, verb: 'walk' as const, targetId: id as QualifiedId, itemId: null });
  const destination = (id: string, label: string, target = id): SceneObjectView => ({
    id, label, description: '', verbTarget: 'available', actions: [{ id, label, action: walk(target) }],
  });
  function hide() {
    current = null; stop = null; pendingMove = false;
    bus.invalidate(); adapter.hide();
  }
  return {
    show(room: Readonly<Room>, title: string, settings: VisitorSettings) {
      if (current?.id !== room.id) hide();
      current = room;
      const view: IntroductionGrayboxView = {
        roomId: room.id as RoomId, safePositionId: room.safePositions[0]!.id,
        title, description: room.description, context: null, controls: [], evidence: [], captions: [],
        objects: [
          ...room.hotspots.map(({ id, label }) => ({ id, label, description: '', actions: [] })),
          ...room.exits.map(e => destination('exit:' + room.id + ':' + e.toRoomId, e.label, e.toRoomId)),
          ...room.walkRegions.map(r => destination(r.id, r.label)),
          ...room.safePositions.map(p => destination(p.id, 'Room entrance')),
        ],
      };
      adapter.show(view, { mode: settings.textOnly ? 'text' : room.presentationMode === 'rendered-room' ? 'sprite' : 'layered',
        detail: settings.detail, reducedMotion: settings.reducedMotion });
    },
    step() {
      if (!current) return;
      const aisle = current.walkRegions[0]!.id;
      bus.dispatch(bus.capture(walk(stop === aisle ? current.safePositions[0]!.id : aisle)));
    },
    pause(paused: boolean) {
      adapter.setPaused(paused);
      if (!paused && pendingMove) move();
    },
    retry: adapter.retry,
    hide,
    dispose() { hide(); adapter.dispose(); layered.dispose(); sprite?.dispose(); pool.dispose(); bus.dispose(); },
  };
}

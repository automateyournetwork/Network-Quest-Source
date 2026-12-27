// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { AccordAccount } from '../../state/wilderness/binding.ts';
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import type { HintRoom } from '../../state/wilderness/hints.ts';
import type { GuestContext } from './guest-room.ts';
import type { RoomTools } from './mount.ts';

type Play = (context: GuestContext, field: FieldworkHost, account?: AccordAccount) => (() => void) | undefined;
interface Stop {
  compactTitle: string;
  play: Play;
  toolText?: RoomTools;
}

// One explicit import per station. Neither the title nor a scenic visit
// loads a later room's lessons, readers, scene models or encounter logic.
const rooms = {
  W01: async () => ({ compactTitle: 'Postern', play: (await import('./W01.ts')).mountPostern }),
  W02: async () => ({ compactTitle: 'Four Numbers', play: (await import('./W02.ts')).mountValley }),
  W03: async () => ({ compactTitle: 'Gatehouse', play: (await import('./W03.ts')).mountGatehouse, toolText: {
    inventory: 'The loan cart carries the switch book and host book.',
    compendium: 'The virtual router keeps its address when the active gateway changes.',
    party: 'Ask the ARP Seal how to read the host book.',
    notebook: 'Use the loan cart to check the two tables.',
  } }),
  W04: async () => ({ compactTitle: 'Broken Bridge', play: (await import('./W04.ts')).mountBridge, toolText: {
    inventory: 'The loan station has a receive meter and a carrier indicator.',
    notebook: 'Use the X1 loan station to check the readings from your latest repair.',
    compendium: 'A working lease on an old client cannot prove that a new client can get one.',
    party: 'Talk to the ARP Seal about the local gateway.',
  } }),
  W05: async () => ({ compactTitle: 'Living Maps', play: (await import('./living-maps.ts')).hearing }),
  W06: async () => ({ compactTitle: 'Stone Road', play: (await import('./W06.ts')).mountRoad, toolText: {
    inventory: 'A tether reel keeps Gary’s test on its own path.',
    notebook: 'Use the drawbridge for the current readings and stale attempts.',
    compendium: 'Biff listens to the adjacent peer.',
    party: 'The Black Hole awaits a fair hearing.',
  } }),
  W07: async () => ({ compactTitle: 'Crooked Creek', play: (await import('./W07.ts')).mountCreek, toolText: {
    inventory: 'A paddle turns a single round at a time.',
    notebook: 'Use Ripley to review the count and stale attempts.',
    compendium: 'Ripley passes on distances without a mask.',
    party: 'Count Downula keeps TTL candles for each probe.',
  } }),
  W08: async () => ({ compactTitle: 'Masquerade', play: (await import('./W08.ts')).mountMasquerade, toolText: {
    inventory: 'A domino mask cutter and an invitation fan.',
    notebook: 'Read the prince’s failed attempts and both walks.',
    compendium: 'Summy folds a pair of adjoining networks.',
    party: 'Photon lights the dance floor.',
  } }),
  W09: async () => {
    const { mountObservatory, observatoryTools } = await import('./W09.ts');
    return { compactTitle: 'Observatory', play: mountObservatory, toolText: observatoryTools };
  },
  W10: async () => {
    const { mountCouncil, councilTools } = await import('./W10.ts');
    return { compactTitle: 'Council', play: mountCouncil, toolText: councilTools };
  },
  W11: async () => {
    const { mountPass, passTools } = await import('./W11.ts');
    return { compactTitle: 'DUALity', play: mountPass, toolText: passTools };
  },
  W12: async () => ({ compactTitle: 'Lost Temples', play: (await import('./W12.ts')).mountTemples, toolText: {
    inventory: 'The rubbing press can lift a copy of each carving.',
    notebook: 'Use Isidora to review the route and stale attempts.',
    compendium: 'Isidora the Ibis separates the area address from the system ID.',
    party: 'The Sphinx can lose her outside connections and keep a local neighbour.',
  } }),
  W13: async () => {
    const { mountBazaar, bazaarTools } = await import('./W13.ts');
    return { compactTitle: 'Bazaar', play: mountBazaar, toolText: bazaarTools };
  },
  W14: async () => {
    const { mountParliament, parliamentTools } = await import('./W14.ts');
    return { compactTitle: 'Parliament', play: mountParliament, toolText: parliamentTools };
  },
  W15: async () => {
    const { mountMinistry, ministryTools } = await import('./W15.ts');
    return { compactTitle: 'Ministry', play: mountMinistry, toolText: ministryTools };
  },
  W16: async () => {
    const { mountConcert, concertTools } = await import('./W16.ts');
    return { compactTitle: 'Forest of Echoes', play: mountConcert, toolText: concertTools };
  },
  W17: async () => {
    const { mountPassage, passageTools } = await import('./W17.ts');
    return { compactTitle: 'The Labyrinth', play: mountPassage, toolText: passageTools };
  },
  W18: async () => {
    const { mountExpress, expressTools } = await import('./W18.ts');
    return { compactTitle: 'Label Express', play: mountExpress, toolText: expressTools };
  },
  W19: async () => {
    const { mountGates, gatesTools } = await import('./W19.ts');
    return { compactTitle: 'The Gates', play: mountGates, toolText: gatesTools };
  },
  W20: async () => {
    const { mountKingdoms, kingdomsTools } = await import('./W20.ts');
    return { compactTitle: 'The Kingdoms', play: mountKingdoms, toolText: kingdomsTools };
  },
  W21: async () => {
    const { dock, lanternTools } = await import('./glowing-lanterns.ts');
    return { compactTitle: 'Glowing Lanterns', play: dock, toolText: lanternTools };
  },
  W22: async () => {
    const { mountCrystal, crystalTools } = await import('./W22.ts');
    return { compactTitle: 'Crystal Citadel', play: mountCrystal, toolText: crystalTools };
  },
  W23: async () => {
    const { mountUniverses, universesTools } = await import('./W23.ts');
    return { compactTitle: 'Two Universes', play: mountUniverses, toolText: universesTools };
  },
  W24: async () => {
    const { mountHarbor, harborTools } = await import('./W24.ts');
    return { compactTitle: 'Last Router', play: mountHarbor, toolText: harborTools };
  },
} satisfies Record<HintRoom, () => Promise<Stop>>;

const ready = new Map<string, Stop & { id: HintRoom }>();
const known = (id: string): id is HintRoom => Object.hasOwn(rooms, id);
export async function loadRoom(roomId: string) {
  const id = roomId.slice(8);
  if (roomId !== 'spec007:' + id || !known(id)) throw Error('Unknown room');
  if (!ready.has(roomId)) ready.set(roomId, { id, ...await rooms[id]() });
}
export function loadedRoom(roomId: string) {
  return ready.get(roomId);
}

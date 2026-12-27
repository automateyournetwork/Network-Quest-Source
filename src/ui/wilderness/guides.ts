// Copyright 2026 John Capobianco and Network Quest contributors.
// Code: Apache-2.0. Original writing: CC BY 4.0.
import { books } from '../../manual/room-address';

/** Only reachable in an edition that includes the third book. */
export const wildernessLinks = [
  ['The Pathfinder’s route ticket (PDF)', books.wilderness.sheet],
  ['Field engineering worksheets (PDF)', books.wilderness.worksheets],
  ['Wilderness FAQ (spoilers)', books.wilderness.faq],
] as const;

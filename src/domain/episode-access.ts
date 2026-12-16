// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

/** Rooms included in the free adventure. Story prerequisites still apply. */
export const isFreeRoom = (roomId: string) => ['spec001:R01', 'spec001:R02', 'spec001:R03'].includes(roomId);

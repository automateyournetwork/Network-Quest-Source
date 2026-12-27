// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Two accepted props return to the harbor from W06 and W05. Each comes from its
// own small file, so W24 loads neither the W06 bench nor the W05 room.
export default {
  W24: {
    'spec007:PROP-discard-funnel': 'assets/spec007/props/W24/reuse/discard-funnel.glb',
    'spec007:PROP-return-witness-press': 'assets/spec007/props/W24/reuse/return-witness-press.glb',
  },
} satisfies import('../../library.ts').RoomLibrary;

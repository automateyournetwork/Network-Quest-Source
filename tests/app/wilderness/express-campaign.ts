// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { passageHost } from './passage-campaign.ts';

// Test only. O17 guards the road to W19, not the rail yard.
export function expressHost(source?:Parameters<typeof passageHost>[0]) {
  const h = passageHost(source);
  h.move('W18');
  return h;
}

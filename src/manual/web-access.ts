// Copyright 2026 John Capobianco and Network Quest contributors.
// Reader code: Apache-2.0. Original writing: CC BY 4.0.
import { webGuide } from './edition';

// The three readers print the same instructions. Looking up a price here never
// asks the game for an account, an order or the state of a journey.
export const webAccess = webGuide ? [
  ['Level access and prices', 'Open this list on the title screen or from the Game menu in any world. Play R01–R03, C01–C03 and W01–W03 free. Each level has its own start. You can visit later rooms for the scenery. To investigate, unlock that level and finish any earlier work on the road.'],
  ['Levels 1 and 2', 'The Underworld costs US$4.99 and Iron City costs US$6.99. If you own neither, the bundle covers Levels 1 and 2 for US$10.78. Own Level 1? Add Level 2 for US$5.79. Own Level 2? Add Level 1 for US$3.79. Wait for the first unlock before ordering the other. Two full-price orders cost US$11.98 before tax.'],
  ['Level 3 · The Endless Wilderness', 'Level 3 costs US$9.99 separately. W04–W24 offer a Scenic tour without it. The loan stations let you finish the Wilderness even if you own neither earlier level.'],
  ['Before you pay', 'Sign in with Google or GitHub. Check the name and provider, then choose the unlock you want. Prices are for one-time web purchases before applicable tax. Steam purchases are separate. Keep your game tab open. If the new tab is blocked, choose Open secure checkout in a new tab. Check the total before paying.'],
  ['Check purchase', 'Return to the original game tab and choose Check purchase. Lost that tab? Sign back in with the same provider and account. If you may have paid, wait and check again. Don’t pay twice. When Level 3 appears as owned, close the price list. From a Scenic tour, choose Leave tour, then Walk or use the Atlas.'],
  ['A locked save', 'For a locked Wilderness room, choose Cancel. Check Level access and prices with the account that bought it. Signing in and buying leave your save slot unchanged.'],
  ['Refunds', 'Request a full refund within 7 days of purchase. It ends access from that order only, including both levels for a bundle. Your save stays intact.'],
] as const : [];

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { CommerceCatalog, CommerceSku } from '../services/game-api';
import { formatUsd } from '../app/level-two-access';

export const taxNote = 'Prices are before applicable tax. Secure Checkout shows your total, including any tax, before you pay.';
export interface OfferRow {
  readonly sku: CommerceSku; readonly name: string; readonly price: string; readonly detail: string;
  readonly buttonLabel: string;
}
const labels: Record<CommerceSku, string> = {
  'NQ-EP01': 'Unlock Level 1', 'NQ-EP02': 'Unlock Level 2', 'NQ-EP03': 'Unlock Level 3',
  'NQ-EP01-UPGRADE': 'Unlock Level 1 (Level 2 owner price)',
  'NQ-EP02-UPGRADE': 'Unlock Level 2 (Level 1 owner price)', 'NQ-BUNDLE-EP01-EP02': 'Unlock Levels 1 and 2' };

/** Informational prices for guests. These strings cannot initiate a purchase. */
export const guestPrices = [
  'Level 1 · The Underworld · US$4.99',
  'Level 2 · Iron City · US$6.99',
  'Levels 1 and 2 · US$10.78',
  'Level 3 · The Endless Wilderness · US$9.99',
] as const;

/** Only offers the server says can be bought now. Prices and savings are the server's numbers, never computed here. */
export function offerRows(catalog: CommerceCatalog | null): readonly OfferRow[] {
  const offers = catalog?.offers ?? [];
  return offers.filter(offer => offer.offered && !offer.owned).map(offer => {
    const price = formatUsd(offer.unitAmount);
    let detail = '';
    if (offer.savingsAmount) {
      const percent = offer.savingsPercent ? `, ${offer.savingsPercent}% off` : '';
      detail = `Save ${formatUsd(offer.savingsAmount)}${percent} compared with ${formatUsd(offer.listAmount ?? 0)}` +
        (offer.sku === 'NQ-BUNDLE-EP01-EP02' ? ' separately.' : '.');
    }
    // Old catalogs call the bundle "Both levels". Its contents never include Level 3.
    const name = offer.sku === 'NQ-BUNDLE-EP01-EP02' ? 'Levels 1 and 2' : offer.name;
    return { sku: offer.sku, name, price, detail, buttonLabel: `${labels[offer.sku]} · ${price}` };
  });
}

/** Levels the account already owns, for a plain status line. */
export function ownedSummary(catalog: CommerceCatalog | null): string {
  const e = catalog?.entitlements;
  const levels = [e?.episode1, e?.episode2, e?.episode3].flatMap((owned, index) => owned ? ['Level ' + (index + 1)] : []);
  if (levels.length === 3) return 'All three levels are unlocked.';
  return levels.length ? 'Owned: ' + levels.join(' and ') + '.' : '';
}

export function ownershipMessage(one: boolean, two: boolean, three?: boolean): string {
  if (three === undefined) {
    const earlier = one && two ? 'Levels 1 and 2 are unlocked.' : one ? 'Level 1 is unlocked. Level 2 sightseeing stays open.'
      : two ? 'Level 2 is unlocked. Level 1 sightseeing stays open.' : 'Neither Level 1 nor Level 2 is unlocked on this web account.';
    return earlier + ' Level 3 access is unavailable here.';
  }
  if (one && two && three) return 'All three levels are unlocked.';
  if (!one && !two && !three) return 'No levels are unlocked on this web account.';
  if (three) return 'Level 3 is unlocked. Leave any scenic tour and choose Walk to continue.';
  return 'Level 3 is available separately. The first three rooms stay free.';
}

export const refundNote = (contact: string) =>
  `Refunds: full refunds only, within 7 days of purchase, contact ${contact}. Refunding the bundle removes Levels 1 and 2. Refunding a single level, including either owner price, removes only that level.`;

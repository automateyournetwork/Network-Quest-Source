// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { CommerceCatalog, CommerceSku } from '../services/game-api';
import { formatUsd } from '../app/level-two-access';

export const taxNote = 'Prices are before applicable tax. Secure Checkout shows your total, including any tax, before you pay.';
export interface OfferRow {
  readonly sku: CommerceSku; readonly name: string; readonly price: string; readonly detail: string;
  readonly buttonLabel: string;
}
const labels: Record<CommerceSku, string> = {
  'NQ-EP01': 'Unlock Level 1', 'NQ-EP02': 'Unlock Level 2',
  'NQ-EP01-UPGRADE': 'Unlock Level 1 (Level 2 owner price)',
  'NQ-EP02-UPGRADE': 'Unlock Level 2 (Level 1 owner price)', 'NQ-BUNDLE-EP01-EP02': 'Unlock both levels' };

/** Informational prices for guests. These strings cannot initiate a purchase. */
export const guestPrices = [
  'Level 1 · The Underworld · US$4.99',
  'Level 2 · Iron City · US$6.99',
  'Both levels · US$10.78',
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
    return { sku: offer.sku, name: offer.name, price, detail, buttonLabel: `${labels[offer.sku]} · ${price}` };
  });
}

/** Levels the account already owns, for a plain status line. */
export function ownedSummary(catalog: CommerceCatalog | null): string {
  const e = catalog?.entitlements;
  return e?.episode1 && e.episode2 ? 'Owned: Level 1 and Level 2.' : e?.episode1 ? 'Owned: Level 1.' : e?.episode2 ? 'Owned: Level 2.' : '';
}

export function ownershipMessage(one: boolean, two: boolean): string {
  if (one && two) return 'Both levels are unlocked.';
  if (one) return 'Level 1 is unlocked. Level 2 sightseeing stays open until you unlock Level 2.';
  if (two) return 'Level 2 is unlocked. Level 1 sightseeing stays open until you unlock Level 1.';
  return 'Neither level is unlocked on this web account.';
}

export const refundNote = (contact: string) =>
  `Refunds: full refunds only, within 7 days of purchase, contact ${contact}. Refunding the bundle removes both levels. Refunding a single level, including either owner price, removes only that level.`;

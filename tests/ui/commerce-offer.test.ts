// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { CommerceCatalog } from '../../src/services/game-api';
import { guestPrices, offerRows, ownedSummary, ownershipMessage, refundNote, taxNote } from '../../src/ui/commerce-offer';

const catalog = (own1: boolean, own2: boolean): CommerceCatalog => ({ currency: 'usd', pricesIncludeTax: false, supportContact: 'ptcapo@gmail.com', entitlements: { episode1: own1, episode2: own2 }, offers: [
    { sku: 'NQ-EP01', name: 'Level 1 · The Underworld', episodes: [1], unitAmount: 499, owned: own1, offered: !own1 && !own2 },
    { sku: 'NQ-EP02', name: 'Level 2 · Iron City', episodes: [2], unitAmount: 699, owned: own2, offered: !own1 && !own2 },
    { sku: 'NQ-EP02-UPGRADE', name: 'Level 2 owner price', episodes: [2], unitAmount: 579, listAmount: 699, savingsAmount: 120, owned: own2, offered: own1 && !own2 },
    { sku: 'NQ-EP01-UPGRADE', name: 'Level 1 owner price', episodes: [1], unitAmount: 379, listAmount: 499, savingsAmount: 120, owned: own1, offered: own2 && !own1 },
    { sku: 'NQ-BUNDLE-EP01-EP02', name: 'Both levels', episodes: [1, 2], unitAmount: 1078, listAmount: 1198, savingsAmount: 120,
      savingsPercent: 10, owned: own1 && own2, offered: !own1 && !own2 }] }) as CommerceCatalog;
const labels = (c: CommerceCatalog | null) => offerRows(c).map(r => r.buttonLabel);
const withThird = (earlier: CommerceCatalog, owned = false): CommerceCatalog => ({
  ...earlier, entitlements: { ...earlier.entitlements, episode3: owned }, offers: [...earlier.offers,
    { sku: 'NQ-EP03', name: 'Level 3 · The Endless Wilderness', episodes: [3], unitAmount: 999, owned, offered: !owned }],
});

describe('offer rows (server decides what is offered and its prices)', () => {
  it('lists Level 1, Level 2 and the named two-level bundle with the savings for a new buyer', () => {
    const rows = offerRows(catalog(false, false));
    expect(labels(catalog(false, false))).toEqual(['Unlock Level 1 · US$4.99', 'Unlock Level 2 · US$6.99', 'Unlock Levels 1 and 2 · US$10.78']);
    expect(rows[2]!.detail).toBe('Save US$1.20, 10% off compared with US$11.98 separately.');
  });
  it('shows a Level 1 owner only the Level 2 owner price, never US$6.99 or the bundle', () => {
    const rows = offerRows(catalog(true, false));
    expect(rows.map(r => r.buttonLabel)).toEqual(['Unlock Level 2 (Level 1 owner price) · US$5.79']);
    expect(rows[0]!.detail).toBe('Save US$1.20 compared with US$6.99.');
    expect(ownedSummary(catalog(true, false))).toBe('Owned: Level 1.');
  });
  it('offers only Level 1 to a Level 2 owner', () => {
    expect(labels(catalog(false, true))).toEqual(['Unlock Level 1 (Level 2 owner price) · US$3.79']);
    expect(ownedSummary(catalog(false, true))).toBe('Owned: Level 2.');
  });
  it('offers nothing to an owner of both levels', () => {
    expect(labels(catalog(true, true))).toEqual([]); expect(ownedSummary(catalog(true, true))).toBe('Owned: Level 1 and Level 2.');
  });
  it('renders the price the server sent, not a computed one', () => {
    const c = catalog(false, false), odd = { ...c, offers: c.offers.map(o => o.sku === 'NQ-EP02' ? { ...o, unitAmount: 799 } : o) };
    expect(labels(odd)[1]).toBe('Unlock Level 2 · US$7.99');
  });
  it('keeps guest information separate from unavailable account offers', () => {
    expect(labels(null)).toEqual([]);
    expect(guestPrices).toEqual(offerRows(withThird(catalog(false, false))).map(row => row.name + ' · ' + row.price));
    expect(guestPrices).toContain('Level 3 · The Endless Wilderness · US$9.99');
  });
  it.each([[false, false], [true, false], [false, true], [true, true]] as const)(
    'preserves the existing offers for Level 1 %s, Level 2 %s with independent Level 3 access', (one, two) => {
      const earlier = catalog(one, two);
      expect(labels(withThird(earlier))).toEqual([...labels(earlier), 'Unlock Level 3 · US$9.99']);
      expect(labels(withThird(earlier, true))).toEqual(labels(earlier));
      expect(ownedSummary(withThird(earlier, true))).toContain(one && two ? 'All three levels' : 'Level 3');
      expect(ownershipMessage(one, two, true)).toContain(one && two ? 'All three levels' : 'Level 3 is unlocked');
    });
  it('explains the two-level ownership state after a successful check', () => {
    expect(ownershipMessage(false, false)).toBe('Neither Level 1 nor Level 2 is unlocked on this web account. Level 3 access is unavailable here.');
    expect(ownershipMessage(false, true)).toMatch(/Level 2 is unlocked.*Level 1 sightseeing/);
    expect(ownershipMessage(true, false)).toMatch(/Level 1 is unlocked.*Level 2 sightseeing/);
    expect(ownershipMessage(true, true)).toBe('Levels 1 and 2 are unlocked. Level 3 access is unavailable here.');
  });
  it('states tax and refund terms', () => {
    expect(taxNote).toMatch(/before applicable tax/);
    expect(refundNote('ptcapo@gmail.com')).toMatch(/full refunds only, within 7 days of purchase, contact ptcapo@gmail.com/);
    expect(refundNote('x')).toMatch(/bundle removes Levels 1 and 2/);
  });
});

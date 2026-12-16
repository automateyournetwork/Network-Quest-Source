// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createIntroductionRuntime, startIntroduction } from '../../src/app/adventure';
import { cityRoomAccess, directJumpCampaign } from '../../src/app/level-two-access';
import { createSteamEdition } from '../../src/ui/steam-edition';
import { mountSteamLevelTwoOffer } from '../../src/ui/steam-level-two-offer';
import { inspectSave, requiredEpisodes } from '../../desktop/native/save-policy';
import { isFreeCityProgress } from '../../src/services/level-save-policy';
import minimum from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-minimum.json';
import maximum from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import visitor from '../../specs/001-physical-layer-underworld/contracts/examples/save-v1.json';
import type { CampaignState } from '../../src/state/types';
import { registry } from './inventory-fixture';

const direct = () => directJumpCampaign(startIntroduction(createIntroductionRuntime(), registry).game!);
const text = (value: unknown) => JSON.stringify(value);
const atRoom = (campaign: CampaignState, room: string, mutate?: (run: Record<string, any>) => void): CampaignState => {
  const copy = structuredClone(campaign) as unknown as { episodes: { spec002: { activeRun: Record<string, any> } } };
  const run = copy.episodes.spec002.activeRun;
  Object.assign(run, { roomId: room, safePositionId: room + '.entry' });
  run['journal'].mapRoomIds = [room];
  mutate?.(run);
  return copy as unknown as CampaignState;
};

function windowFor(statuses: unknown[], extra: Record<string, unknown> = {}) {
  const status = vi.fn(async () => statuses.length > 1 ? statuses.shift() : statuses[0]);
  const openLevelTwoStore = vi.fn(async () => ({ code: 'ok' as const }));
  const window = Object.assign(new EventTarget(), {
    location: { protocol: 'nq:' }, nqSteam: { status, openLevelTwoStore, readSlot: vi.fn(), writeSlot: vi.fn(), ...extra },
    setInterval: vi.fn(() => 1), clearInterval: vi.fn(),
  });
  return { window: window as unknown as Window, status, openLevelTwoStore, focus: () => window.dispatchEvent(new Event('focus')) };
}
const account = { scope: 'fixture-account', online: true };

describe('Steam Level 2 license in the renderer', () => {
  it('reports only Steam’s exact verdict and fails closed on anything else', async () => {
    for (const [seen, expected] of [['owned', 'owned'], ['not-owned', 'not-owned'], ['unconfigured', 'unavailable'], [true, 'unavailable'], [undefined, 'unavailable'], ['OWNED', 'unavailable']] as const) {
      const t = windowFor([{ ...account, level2: seen }]);
      const changed = vi.fn();
      const edition = createSteamEdition(t.window, changed);
      await vi.waitFor(() => expect(t.status).toHaveBeenCalled());
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(edition.options.steam.levelTwo()).toBe(expected);
      expect(edition.options.steam.ownsLevelTwo()).toBe(expected === 'owned');
      edition.dispose();
    }
  });
  it('grants nothing without an account, whatever the status says', async () => {
    const t = windowFor([{ scope: null, online: false, level2: 'owned' }]);
    const edition = createSteamEdition(t.window, vi.fn());
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(edition.options.steam.ownsLevelTwo()).toBe(false);
    edition.dispose();
  });
  it('follows grant, offline, refund and account change, and asks the application to refresh each time', async () => {
    const t = windowFor([{ ...account, level2: 'not-owned' }]);
    const changed = vi.fn();
    const edition = createSteamEdition(t.window, changed);
    const steam = edition.options.steam;
    await vi.waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
    expect(steam.levelTwo()).toBe('not-owned');
    t.status.mockResolvedValueOnce({ ...account, level2: 'owned' }); t.focus();
    await vi.waitFor(() => expect(steam.ownsLevelTwo()).toBe(true));
    expect(changed).toHaveBeenCalledTimes(2);
    // Offline with a cached license: still owned.
    t.status.mockResolvedValueOnce({ scope: 'fixture-account', online: false, level2: 'owned' }); t.focus();
    await vi.waitFor(() => expect(steam.status().online).toBe(false));
    expect(steam.ownsLevelTwo()).toBe(true);
    // Refund or revocation: not-owned on the next poll.
    t.status.mockResolvedValueOnce({ ...account, level2: 'not-owned' }); t.focus();
    await vi.waitFor(() => expect(steam.ownsLevelTwo()).toBe(false));
    // The Steam client goes away: no account, so nothing is owned.
    t.status.mockResolvedValueOnce({ scope: null, online: false }); t.focus();
    await vi.waitFor(() => expect(steam.status().scope).toBeNull());
    expect(steam.levelTwo()).toBe('unavailable');
    edition.dispose();
  });
  it('opens the Steam store only while Steam says not-owned', async () => {
    const t = windowFor([{ ...account, level2: 'not-owned' }]);
    const edition = createSteamEdition(t.window, vi.fn());
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(await edition.options.steam.openLevelTwoStore()).toEqual({ code: 'ok' });
    expect(t.openLevelTwoStore).toHaveBeenCalledWith('fixture-account');
    t.status.mockResolvedValue({ ...account, level2: 'owned' }); t.focus();
    await vi.waitFor(() => expect(edition.options.steam.ownsLevelTwo()).toBe(true));
    expect(await edition.options.steam.openLevelTwoStore()).toEqual({ code: 'unavailable' });
    expect(t.openLevelTwoStore).toHaveBeenCalledTimes(1);
    edition.dispose();
  });
  it('maps a not-owned license onto the same city boundary the web edition uses', () => {
    for (const room of ['spec002:C01', 'spec002:C02', 'spec002:C03']) expect(cityRoomAccess(room, { episode2: false })).toBe('play');
    for (const room of ['spec002:C04', 'spec002:C12']) {
      expect(cityRoomAccess(room, { episode2: false })).toBe('scenic');
      expect(cityRoomAccess(room, { episode2: true })).toBe('play');
    }
  });
});

// Vitest runs in Node without a DOM. This is the smallest element tree the offer panel needs. The packaged Electron
// smoke (desktop/tests/steam-level2-smoke.mjs) exercises the real DOM.
class FakeElement {
  children: FakeElement[] = []; attributes: Record<string, string> = {}; textContent = ''; type = ''; disabled = false;
  onclick: (() => unknown) | null = null; ownerDocument: { createElement(tag: string): FakeElement };
  constructor(public tag: string, doc?: { createElement(tag: string): FakeElement }) { this.ownerDocument = doc ?? { createElement: t => new FakeElement(t, this.ownerDocument) }; }
  setAttribute(name: string, value: string) { this.attributes[name] = value; }
  append(...nodes: FakeElement[]) { this.children.push(...nodes); }
  click() { return this.onclick?.(); }
  all(): FakeElement[] { return this.children.flatMap(child => [child, ...child.all()]); }
  querySelectorAll(selector: string) { return this.all().filter(node => selector.split(',').map(part => part.trim()).includes(node.tag)); }
  querySelector(selector: string) {
    const role = /\[role="(.+)"\]/.exec(selector)?.[1];
    return role ? this.all().find(node => node.attributes['role'] === role) ?? null : this.querySelectorAll(selector)[0] ?? null;
  }
  get allText(): string { return [this.textContent, ...this.children.map(child => child.allText)].join(' '); }
}
const makeHost = () => new FakeElement('div') as unknown as HTMLElement & FakeElement;

describe('Steam Level 2 offer panel', () => {
  const steamStub = (level2: 'owned' | 'not-owned' | 'unavailable', result = { code: 'ok' } as { code: string }) => ({
    levelTwo: () => level2, ownsLevelTwo: () => level2 === 'owned', status: () => account, bridge: undefined,
    openLevelTwoStore: vi.fn(async () => result),
  });
  it('shows a native Purchase on Steam button, no price, no web checkout, only when Steam can sell it', async () => {
    const host = makeHost();
    const steam = steamStub('not-owned');
    mountSteamLevelTwoOffer(host, steam as never);
    const buttons = [...(host.querySelectorAll('button') as unknown as FakeElement[])];
    expect(buttons.map(b => b.textContent)).toEqual(['Purchase on Steam']);
    expect((host as unknown as FakeElement).allText).not.toMatch(/US\$|\$\d|stripe|checkout|episode|before applicable tax|sign in/i);
    buttons[0]!.click();
    await vi.waitFor(() => expect((host.querySelector('[role="status"]') as unknown as FakeElement | null)?.textContent).toMatch(/Steam overlay is open/));
    expect(steam.openLevelTwoStore).toHaveBeenCalledOnce();
  });
  it('explains an overlay that is off or a store that cannot be opened in words, without leaving the game', async () => {
    for (const [code, pattern] of [['overlay-disabled', /overlay is turned off/], ['unavailable', /could not be opened/], ['session', /account changed/]] as const) {
      const host = makeHost();
      mountSteamLevelTwoOffer(host, steamStub('not-owned', { code }) as never);
      (host.querySelector('button') as unknown as FakeElement).click();
      await vi.waitFor(() => expect((host.querySelector('[role="status"]') as unknown as FakeElement | null)?.textContent).toMatch(pattern));
    }
  });
  it('offers no purchase action with no Steam account or no configured DLC (local package, pre-App ID)', () => {
    const host = makeHost();
    mountSteamLevelTwoOffer(host, steamStub('unavailable') as never);
    expect(host.querySelectorAll('button, a')).toHaveLength(0);
    expect((host as unknown as FakeElement).allText).toMatch(/Level 2 unlocks with an active Steam account/);
  });
});

describe('Steam Level 2 slot policy (mirrors the web server)', () => {
  it('judges a direct start and a free city run as free, and a Level 1 visitor save as free', () => {
    const start = direct();
    expect(isFreeCityProgress(start)).toBe(true);
    expect(requiredEpisodes(start)).toEqual([]);
    expect(inspectSave(text(start), true)).toEqual({ free: true, requires: [] });
    expect(inspectSave(text(visitor), true)).toEqual({ free: true, requires: [] });
  });
  it('requires Level 2 for any record beyond C01-C03 or the two free objectives, and never Level 1 for a city anchor', () => {
    const start = direct();
    const paid = [
      atRoom(start, 'spec002:C04'),
      atRoom(start, 'spec002:C03', run => { run['completedObjectiveIds'] = ['spec002:O01', 'spec002:O02', 'spec002:O03']; }),
      atRoom(start, 'spec002:C03', run => { run['choices'] = { 'IC-B1': 'x', 'IC-B2': null }; }),
      atRoom(start, 'spec002:C03', run => { run['issuedInventory'] = ['spec002:ITEM-x']; }),
      atRoom(start, 'spec002:C03', run => { run['recruits'] = [{ characterId: 'spec002:CHAR-arp-seal' }]; }),
      atRoom(start, 'spec002:C03', run => { run['journal'].factIds = ['spec002:FACT-unavailable-span']; }),
    ];
    for (const campaign of paid) {
      expect(isFreeCityProgress(campaign)).toBe(false);
      expect(requiredEpisodes(campaign)).toEqual([2]);
    }
    // The Ledger Moth recruit and the two free objectives stay free.
    expect(isFreeCityProgress(atRoom(start, 'spec002:C03', run => {
      run['completedObjectiveIds'] = ['spec002:O01', 'spec002:O02']; run['recruits'] = [{ characterId: 'spec002:CHAR-ledger-moth' }];
    }))).toBe(true);
    const archived = structuredClone(start) as any; archived.episodes.spec002.archivedRuns = [{}];
    expect(isFreeCityProgress(archived)).toBe(false);
  });
  it('treats a fixture with city progress as needing Level 2 and an earned Level 1 half as needing Level 1', () => {
    expect(requiredEpisodes(maximum as unknown as CampaignState)).toContain(2);
    const level1Anchor = structuredClone(minimum) as any;
    expect(level1Anchor.episodeId).toBe('spec001');
    expect(requiredEpisodes(level1Anchor).includes(2)).toBe(!isFreeCityProgress(level1Anchor));
  });
  it('refuses a damaged or unknown slot rather than guessing', () => {
    expect(inspectSave('{}', true)).toBeNull();
    expect(inspectSave('not json', true)).toBeNull();
    expect(inspectSave(text({ ...direct(), entry: 'other' }), true)).toBeNull();
    expect(inspectSave(text({ ...direct(), saveSchemaVersion: 3 }), true)).toBeNull();
  });
});

describe('Steam Level 2 slot fixtures used by the desktop service tests', () => {
  const load = (name: string) => readFileSync(resolve('desktop/tests/fixtures', name + '.json'), 'utf8');
  it('pins a free direct start, a free C03 run and a paid C05 run against the real campaign validation', () => {
    expect(inspectSave(load('direct-c01-free'), true)).toEqual({ free: true, requires: [] });
    expect(inspectSave(load('direct-c03-free'), true)).toEqual({ free: true, requires: [] });
    expect(inspectSave(load('direct-c05-paid'), true)).toEqual({ free: false, requires: [2] });
    expect(JSON.parse(load('direct-c01-free')).entry).toBe('direct');
  });
});

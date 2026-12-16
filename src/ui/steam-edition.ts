// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { EpisodePreviewOptions } from '../app/episode-preview';

export interface SteamStatus { scope: string | null; online: boolean }
/** Steam's verdict on the Level 2 DLC. 'unavailable' means no account or no DLC configured: the game offers nothing. */
export type LevelTwoLicense = 'owned' | 'not-owned' | 'unavailable';
export type StoreResult = { code: 'ok' | 'owned' | 'unavailable' | 'overlay-disabled' | 'session' };
type Failure = { code: 'session' | 'storage' | 'conflict' | 'invalid' | 'invalid-slot' | 'outside-base' | 'needs-level-two' };
export interface SteamBridge {
  status(): Promise<SteamStatus & { level2?: unknown }>;
  openLevelTwoStore?(scope: string): Promise<StoreResult>;
  readSlot(scope: string): Promise<Failure | { code: 'ok'; revision: string | null; json: string | null }>;
  writeSlot(scope: string, revision: string | null, json: string): Promise<Failure | { code: 'ok'; revision: string }>;
}
declare global { interface Window { readonly nqSteam?: SteamBridge } }
const unavailable: SteamStatus = { scope: null, online: false };

export function createSteamEdition(win: Window, onChange: () => void) {
  const bridge = win.location.protocol === 'nq:' ? win.nqSteam : undefined;
  let state = unavailable, level2: LevelTwoLicense = 'unavailable', sequence = 0, disposed = false;

  async function refresh() {
    const current = ++sequence;
    let next = unavailable, license: LevelTwoLicense = 'unavailable';
    try {
      if (bridge) {
        const { scope, online, level2: seen } = await bridge.status();
        next = { scope, online };
        // Anything but an exact verdict is treated as no license: ownership fails closed.
        if (scope && (seen === 'owned' || seen === 'not-owned')) license = seen;
      }
    } catch { /* An unavailable Steam account leaves play in guest mode. */ }
    if (disposed || current !== sequence) return;
    if (next.scope !== state.scope || next.online !== state.online || license !== level2) {
      state = next; level2 = license;
      onChange();
    }
  }

  const onFocus = () => { void refresh(); };
  const timer = win.setInterval(onFocus, 1000);
  win.addEventListener('focus', onFocus); void refresh();
  const steam: SteamEdition = { bridge, status: () => state, levelTwo: () => level2, ownsLevelTwo: () => level2 === 'owned',
    async openLevelTwoStore() {
      const scope = state.scope;
      if (!bridge?.openLevelTwoStore || !scope || level2 !== 'not-owned') return { code: 'unavailable' };
      try { return await bridge.openLevelTwoStore(scope); } catch { return { code: 'unavailable' }; } finally { void refresh(); }
    } };
  const options: EpisodePreviewOptions = { edition: 'steam', steam };
  return { options, dispose() { disposed = true; win.clearInterval(timer); win.removeEventListener('focus', onFocus); } };
}
export interface SteamEdition {
  readonly bridge: SteamBridge | undefined;
  status(): SteamStatus;
  /** Steam's current verdict for the Level 2 DLC, refreshed every second and on focus. Never read from a save. */
  levelTwo(): LevelTwoLicense;
  ownsLevelTwo(): boolean;
  /** Asks the main process to open the Steam overlay on the Level 2 store page. Only valid while Steam says not-owned. */
  openLevelTwoStore(): Promise<StoreResult>;
}

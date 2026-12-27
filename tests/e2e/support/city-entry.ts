// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, test as base, type Page, type Route } from '@playwright/test';
import { resolve, sep } from 'node:path';
import { staticBuild } from './candidate-root';
import { closeFrame, revealControl, tabTo } from './adventure-controls';
import type { CampaignState } from '../../../src/state/types';
import { openTransferFixture } from '../../fixtures/spec002/transfer-fixture';
import campaign from '../../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json' with { type: 'json' };

type Save = typeof campaign;
type Run = Save['episodes']['spec002']['activeRun'];
export const game = 'https://game.invalid/arcade/play/network-quest/';
const build = staticBuild;
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

export interface CityOptions {
  /** City room number, for example 3 for C03. */
  room: number;
  /** Mandatory objectives already earned, O01 first. */
  completed: number;
  /** Use the authored example save exactly as shipped, at its own room. */
  verbatim?: boolean;
  /** Adjust the authored run before it is written to the disposable slot. */
  mutate?: (run: Run, record: Save) => void;
  /** Volumes. Muted by default. Audio tests turn it on, the browser stays silent. */
  audio?: boolean;
  textScale?: 1 | 2;
  /** Abort matching static requests, in order of precedence over the build. */
  fail?: RegExp;
  /** Answer matching API requests with this status instead of the fixture. */
  expire?: (method: string, path: string) => boolean;
  /** Lose matching API requests before they reach the account service. */
  drop?: (method: string, path: string) => boolean;
  viewport?: { width: number; height: number };
  /** Open the web-preview commercial edition. Commerce requests are answered by `commerce`, never the account service. */
  edition?: 'web-preview';
  commerce?: (method: string, path: string) => { status?: number; body: unknown } | null;
  /** Stay on the title after loading it instead of pressing Continue. */
  title?: boolean;
  /** Every WebGL context request fails, as on a machine with no usable GPU. */
  noWebGL?: boolean;
}

const heading = (room: number) => ({ 1: 'Threshold Customs', 2: 'Frame Foundry', 3: 'Brass Address Exchange', 4: 'The Seal’s Quay',
  5: 'District Dyers', 6: 'Tagbridge', 7: 'The Root Court', 8: 'Rooftop Aviary', 9: 'Spanning Tree Canopy', 10: 'Chain Ferry',
  11: 'Hall of Echoes', 12: 'Wilderness Postern' } as Record<number, string>)[room]!;

/** The authored safe entry to one city room, with only the stated mandatory
 * objectives, no optional quests, no recruits, no signed choices and no
 * evidence. The real title validates this campaign through Continue. */
export function cityRecord(options: CityOptions) {
  const record = structuredClone(campaign);
  if (options.verbatim) return record;
  const run = record.episodes.spec002.activeRun;
  const id = 'spec002:C' + String(options.room).padStart(2, '0');
  Object.assign(run, {
    roomId: id, safePositionId: id + '.entry', safeState: 'safe-preparation', configurationRevision: 1,
    completedObjectiveIds: run.completedObjectiveIds.slice(0, options.completed),
    choices: { 'IC-B1': null, 'IC-B2': null }, issuedInventory: [], dialogueEffectIds: [], completedQuestIds: [],
    achievementIds: [], recruits: [], flags: {},
  });
  run.journal.evidence = [];
  run.journal.factIds = [];
  run.journal.hypotheses = [];
  run.journal.assistance = [];
  run.journal.mapRoomIds = run.journal.mapRoomIds.slice(0, Math.max(options.room, 1));
  record.episodes.spec002.archivedRuns = [];
  record.player.activeAllyIds = [];
  record.outcomeHistory = record.outcomeHistory.filter(e => e.episodeId === 'spec001' && e.runId !== run.runId);
  options.mutate?.(run, record);
  return record;
}

export interface CityGame {
  page: Page;
  writes: string[];
  errors: string[];
  requests: string[];
  raw: string;
  open(options: CityOptions): Promise<void>;
  /** Change a fault while the page is live, for example to restore an asset. */
  update(change: Partial<CityOptions>): void;
  slot(): Promise<string | null>;
  /** Manual replace of the one slot through the real dialogs, returning the committed campaign. */
  save(): Promise<CampaignState>;
}

/** Route the built client and a disposable PHP account in process. No
 * provider, hosted account, injected adventure or test hook in the game. */
export const test = base.extend<{ city: CityGame }>({
  city: async ({ page }, use) => {
    const fixture = openTransferFixture(false, true);
    const client = fixture.client(false);
    const transport = fixture.transport(false);
    const errors: string[] = [], writes: string[] = [], requests: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    const state: { raw: string; options?: CityOptions } = { raw: '' };
    try {
      const session = await client.getSession();
      if (!session.ok || session.data.state !== 'authenticated') throw Error('Missing local session');
      const { etag } = session.data.preferences;
      const city: CityGame = {
        page, writes, errors, requests, get raw() { return state.raw; },
        update(change) { Object.assign(state.options!, change); },
        async save() {
          const pending = page.waitForResponse(r => r.url() === game + 'api/v1/save' && r.request().method() === 'PUT');
          await closeFrame(page);
          await (await revealControl(page, 'Save')).click();
          await (await revealControl(page, 'Replace With This Adventure')).click();
          await (await revealControl(page, 'Confirm replacement')).click();
          expect((await pending).status()).toBe(200);
          await closeFrame(page, el => el.press('Enter'));
          const raw = await city.slot();
          return JSON.parse(raw!) as CampaignState;
        },
        async slot() { const saved = await client.getSave(); return saved.ok ? saved.snapshotJson ?? null : null; },
        async open(options) {
          state.options = options;
          state.raw = JSON.stringify(cityRecord(options));
          const prepared = client.prepareSaveWrite({ requestId: crypto.randomUUID(), mode: 'manual',
            precondition: { header: 'If-None-Match', value: '*' }, confirmAdventureReplacement: false, bodyBytes: Buffer.from(state.raw) });
          const put = prepared.ok ? await client.putSave(prepared.request) : null;
          if (!prepared.ok || !put?.ok) throw Error('Invalid city fixture ' + JSON.stringify(prepared.ok ? put : prepared).slice(0, 800));
          await page.route('**/*', async (route: Route) => {
            const req = route.request(), url = req.url();
            if (!url.startsWith(game)) return route.abort();
            const path = new URL(url).pathname.slice(new URL(game).pathname.length);
            requests.push(req.method() + ' ' + path);
            if (path.startsWith('api/v1/commerce/') && state.options?.commerce) {
              const answer = state.options.commerce(req.method(), path.slice('api/v1/'.length));
              if (req.method() !== 'GET') writes.push(req.method() + ' ' + path);
              return route.fulfill({ status: answer ? answer.status ?? 200 : 404, contentType: 'application/json', headers: { 'Cache-Control': 'no-store' },
                body: JSON.stringify(answer?.body ?? { code: 'invalid-request', message: 'The request is malformed.', requestId: crypto.randomUUID() }) });
            }
            if (path.startsWith('api/v1/')) {
              if (req.method() !== 'GET') writes.push(req.method() + ' ' + path);
              if (state.options?.drop?.(req.method(), path)) return route.abort('connectionfailed');
              if (state.options?.expire?.(req.method(), path)) {
                return route.fulfill({ status: 401, contentType: 'application/json', headers: { 'Cache-Control': 'no-store' },
                  body: JSON.stringify({ code: 'unauthorized', message: 'The session is missing or expired. Sign in before saving.', requestId: crypto.randomUUID() }) });
              }
              const headers = Object.fromEntries(Object.entries(req.headers()).filter(([k]) => /^(accept|content-type|if-|x-|idempotency-key)/.test(k)));
              const response = await transport(url, { method: req.method(), headers, body: req.postData() ?? '' });
              return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers),
                body: Buffer.from(await response.arrayBuffer()) });
            }
            if (state.options?.fail?.test(path)) return route.abort('failed');
            const file = resolve(build, path || 'index.html');
            return file.startsWith(build + sep) ? route.fulfill({ path: file }) : route.abort();
          });
          const volume = options.audio ? 0.5 : 0;
          const prefs = await client.patchPreferences({ textScale: options.textScale ?? 1, reducedMotion: 'on', musicVolume: volume,
            effectsVolume: volume, voiceVolume: volume, autosaveEnabled: false }, etag);
          expect(prefs.ok).toBe(true);
          if (options.noWebGL) {
            await page.addInitScript(() => {
              const original = HTMLCanvasElement.prototype.getContext;
              HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
                return /webgl/i.test(type) ? null : (original as (...args: unknown[]) => unknown).call(this, type, ...rest);
              } as typeof original;
            });
          }
          await page.setViewportSize(options.viewport ?? { width: 1280, height: 720 });
          await page.goto(options.edition ? game + '?edition=' + options.edition : game);
          if (options.title) return;
          const resume = button(page, 'Continue');
          await expect(resume).toHaveAttribute('aria-disabled', 'false');
          await tabTo(page, resume);
          await page.keyboard.press('Enter');
          await expect(page.getByRole('heading', { name: heading(options.room), exact: true })).toBeFocused();
        },
      };
      await use(city);
      expect(errors).toEqual([]);
    } finally {
      client.dispose();
      await fixture.close();
    }
  },
});
test.use({ serviceWorkers: 'block' });
export { expect };

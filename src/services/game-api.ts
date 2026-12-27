// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { CAMPAIGN_PART_BYTES, SAVE_BODY_BYTES, campaignManifest, prepareCampaignParts, restoreCampaignParts, type CampaignManifest } from './campaign-parts';
import type { CityJournal, CityRun, CampaignState, AuthProvider, ClientGeneration, PresentationSettings, SaveAcknowledgement, SaveSummary } from '../state/types';

/** Volatile API projections. Never include these in an adventure snapshot. */
export interface PreferencesValues extends PresentationSettings { readonly autosaveEnabled: boolean }
export interface Preferences { readonly revision: number; readonly etag: string; readonly values: PreferencesValues }
export type Session = { readonly state: 'guest'; readonly csrfToken: string } | {
  readonly state: 'authenticated'; readonly csrfToken: string; readonly provider: AuthProvider;
  readonly displayName: string; readonly expiresAt: string; readonly preferences: Preferences; readonly saveSummary: SaveSummary | null;
};
export interface Problem { readonly code: string; readonly message: string; readonly requestId: string }
export interface Conflict extends Problem { readonly code: 'save-conflict'; readonly currentSummary: SaveSummary | null }
export interface EpisodeOwnership {
  readonly sku: 'NQ-EP01'; readonly storefront: 'web'; readonly currency: 'usd'; readonly unitAmount: 499; readonly owned: boolean;
}
export type CommerceSku = 'NQ-EP01' | 'NQ-EP02' | 'NQ-EP03' | 'NQ-EP01-UPGRADE' | 'NQ-EP02-UPGRADE' | 'NQ-BUNDLE-EP01-EP02';
export interface CommerceOffer {
  readonly sku: CommerceSku; readonly name: string; readonly episodes: readonly (1 | 2 | 3)[]; readonly unitAmount: number;
  readonly listAmount?: number; readonly savingsAmount?: number; readonly savingsPercent?: number;
  readonly owned: boolean; readonly offered: boolean;
}
export interface CommerceCatalog {
  readonly currency: 'usd'; readonly pricesIncludeTax: false; readonly supportContact: string;
  readonly entitlements: { readonly episode1: boolean; readonly episode2: boolean; readonly episode3?: boolean };
  readonly offers: readonly CommerceOffer[];
}
const commerceRoutes: Readonly<Record<CommerceSku, string>> = Object.freeze({
  'NQ-EP01': 'episode-1', 'NQ-EP02': 'episode-2', 'NQ-EP03': 'episode-3', 'NQ-EP01-UPGRADE': 'episode-1-upgrade', 'NQ-EP02-UPGRADE': 'episode-2-upgrade', 'NQ-BUNDLE-EP01-EP02': 'bundle' });
const commerceAmounts: Readonly<Record<CommerceSku, number>> = Object.freeze({ 'NQ-EP01': 499, 'NQ-EP02': 699, 'NQ-EP03': 999, 'NQ-EP01-UPGRADE': 379, 'NQ-EP02-UPGRADE': 579, 'NQ-BUNDLE-EP01-EP02': 1078 });
const commerceLevels: Readonly<Record<CommerceSku, readonly number[]>> = {
  'NQ-EP01': [1], 'NQ-EP02': [2], 'NQ-EP03': [3], 'NQ-EP01-UPGRADE': [1], 'NQ-EP02-UPGRADE': [2], 'NQ-BUNDLE-EP01-EP02': [1, 2],
};
function validOffer(v: unknown): v is CommerceOffer {
  if (!record(v) || !text(v['sku'], 32) || !Object.hasOwn(commerceAmounts, v['sku'])) return false;
  const allowed = ['sku', 'name', 'episodes', 'unitAmount', 'owned', 'offered', 'listAmount', 'savingsAmount', 'savingsPercent'];
  if (Object.keys(v).some(key => !allowed.includes(key))) return false;
  const bundle = v['sku'] === 'NQ-BUNDLE-EP01-EP02';
  const episodes = commerceLevels[v['sku'] as CommerceSku];
  if (!text(v['name'], 80, 1) || !Array.isArray(v['episodes']) || v['episodes'].length !== episodes.length
    || !v['episodes'].every((e, index) => e === episodes[index]) || v['unitAmount'] !== commerceAmounts[v['sku'] as CommerceSku]
    || typeof v['owned'] !== 'boolean' || typeof v['offered'] !== 'boolean' || (v['owned'] && v['offered'])) return false;
  if (v['sku'] === 'NQ-EP02-UPGRADE' || v['sku'] === 'NQ-EP01-UPGRADE') {
    return v['listAmount'] === (v['sku'] === 'NQ-EP01-UPGRADE' ? 499 : 699) && v['savingsAmount'] === 120 && (!Object.hasOwn(v, 'savingsPercent') || Number.isSafeInteger(v['savingsPercent']));
  }
  if (!bundle) return !['listAmount', 'savingsAmount', 'savingsPercent'].some(key => Object.hasOwn(v, key));
  return v['listAmount'] === 1198 && v['savingsAmount'] === 120 && v['savingsPercent'] === 10;
}
// A legacy deployment may still offer only the first two levels. An incomplete
// rollout or a contradictory price row must never confer Wilderness access.
function validCatalog(v: unknown): v is CommerceCatalog {
  if (!fields(v, ['currency', 'pricesIncludeTax', 'supportContact', 'entitlements', 'offers']) || v['currency'] !== 'usd'
      || v['pricesIncludeTax'] !== false || !text(v['supportContact'], 120, 3)) return false;
  const grants = v['entitlements'], offers = v['offers'];
  if (!record(grants) || typeof grants['episode1'] !== 'boolean' || typeof grants['episode2'] !== 'boolean'
      || !Array.isArray(offers) || !offers.every(validOffer) || new Set(offers.map(o => o.sku)).size !== offers.length) return false;
  const third = offers.find(o => o.sku === 'NQ-EP03');
  if (!third) return fields(grants, ['episode1', 'episode2']) && offers.length === 5;
  return fields(grants, ['episode1', 'episode2', 'episode3']) && offers.length === 6 && grants['episode3'] === third.owned;
}
export type EpisodeCheckout = { readonly status: 'owned' } | { readonly status: 'checkout'; readonly url: string };
export interface AuthorizationStart { readonly authorizationUrl: string; readonly expiresAt: string }
export interface DeletionStatus { readonly state: 'pending' | 'completed'; readonly expiresAt: string }
/** Version dispatch/validation belongs to the reader, before interpreting snapshot. */
export interface SavedSnapshot { readonly summary: SaveSummary; readonly snapshot: Readonly<Record<string, unknown>> }
export type ApiFailure = {
  readonly ok: false;
  readonly kind: 'http' | 'network' | 'timeout' | 'invalid-response' | 'invalid-request' | 'body-too-large' | 'session-required' | 'stale' | 'disposed';
  readonly status?: number; readonly problem?: Problem | Conflict; readonly retryAfterSeconds?: number;
};
export type ApiResult<T> = ApiFailure | {
  readonly ok: true; readonly data: T; readonly generation: ClientGeneration; readonly status: number;
  readonly etag?: string; readonly retryAfterSeconds?: number;
  /** Exact response JSON preserves unknown future save numbers/fields without reinterpretation. */
  readonly rawJson?: string;
  /** Exact snapshot JSON value for TextEncoder -> version-aware SaveReader; never stringify the parsed projection. */
  readonly snapshotJson?: string;
  readonly cityReconciliationRequired?: boolean;
  readonly cityEpoch?: number;
};
export interface CityDecisionRead {
  readonly runId: string;
  readonly successor: string | null;
  readonly matchesSaved: boolean;
  readonly signature: CityRun['choices']['IC-B1'] | CityRun['choices']['IC-B2'];
  readonly proof: Pick<CityJournal, 'evidence'> | null;
}
export interface SaveWriteInput {
  readonly bodyBytes: Uint8Array; readonly requestId: string; readonly mode: 'manual' | 'automatic';
  readonly precondition: { readonly header: 'If-Match' | 'If-None-Match'; readonly value: string };
  readonly confirmAdventureReplacement: boolean;
}
export interface PreparedSaveWrite extends Omit<SaveWriteInput, 'bodyBytes'> {
  readonly bodyBytes: readonly number[]; readonly clientGeneration: ClientGeneration;
}
type ObjectValue = Record<string, unknown>;
type Check = (value: unknown) => boolean;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const saveTag = /^"save-[1-9][0-9]*"$/;
const prefsTag = /^"prefs-[1-9][0-9]*"$/;
const MAX_RESPONSE_BYTES = 294912; // 262144-byte slot plus bounded summary/envelope.
const failure = (kind: ApiFailure['kind']): ApiFailure => ({ ok: false, kind });
const record = (v: unknown): v is ObjectValue => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max: number, min = 0): v is string => typeof v === 'string' && [...v].length >= min && [...v].length <= max;
const positive = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 1;
function fields(v: unknown, keys: readonly string[]): v is ObjectValue {
  return record(v) && Object.keys(v).length === keys.length && keys.every(key => Object.hasOwn(v, key));
}
function date(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > 64 || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(v) || !Number.isFinite(Date.parse(v))) return false;
  const year = Number(v.slice(0, 4)), month = Number(v.slice(5, 7)), day = Number(v.slice(8, 10));
  const days = [31, year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1]! && Number(v.slice(11, 13)) < 24 && Number(v.slice(14, 16)) < 60 && Number(v.slice(17, 19)) < 60;
}
function summary(v: unknown): boolean {
  return fields(v, ['revision', 'etag', 'savedAt', 'adventureId', 'episodeId', 'roomId', 'outcome', 'saveSchemaVersion', 'contentVersion'])
    && positive(v['revision']) && v['etag'] === `"save-${v['revision']}"` && date(v['savedAt'])
    && typeof v['adventureId'] === 'string' && uuid.test(v['adventureId']) && text(v['episodeId'], 32) && text(v['roomId'], 64)
    && [null, 'E01', 'E02'].includes(v['outcome'] as null) && positive(v['saveSchemaVersion']) && text(v['contentVersion'], 32);
}
const preferenceChecks: Record<keyof PreferencesValues, Check> = {
  autosaveEnabled: v => typeof v === 'boolean', captions: v => typeof v === 'boolean',
  reducedMotion: v => ['system', 'on', 'off'].includes(v as string), textScale: v => typeof v === 'number' && v >= 1 && v <= 2,
  musicVolume: v => typeof v === 'number' && v >= 0 && v <= 1,
  effectsVolume: v => typeof v === 'number' && v >= 0 && v <= 1,
  voiceVolume: v => typeof v === 'number' && v >= 0 && v <= 1,
};
function preferencesPatch(v: unknown, complete = false): boolean {
  return record(v) && Object.keys(v).length > 0 && (!complete || Object.keys(v).length === 7)
    && Object.entries(v).every(([key, value]) => Object.hasOwn(preferenceChecks, key) && preferenceChecks[key as keyof PreferencesValues](value));
}
function preferences(v: unknown): boolean {
  return fields(v, ['revision', 'etag', 'values']) && positive(v['revision']) && v['etag'] === `"prefs-${v['revision']}"` && preferencesPatch(v['values'], true);
}
function session(v: unknown): boolean {
  if (!record(v) || !text(v['csrfToken'], 256, 32) || /[\x00-\x20\x7f-\uffff]/.test(v['csrfToken'])) return false;
  if (v['state'] === 'guest') return fields(v, ['state', 'csrfToken']);
  return fields(v, ['state', 'csrfToken', 'provider', 'displayName', 'expiresAt', 'preferences', 'saveSummary']) && v['state'] === 'authenticated'
    && ['google', 'github'].includes(v['provider'] as string) && text(v['displayName'], 128) && date(v['expiresAt']) && preferences(v['preferences'])
    && (v['saveSummary'] === null || summary(v['saveSummary']));
}
function problem(v: unknown, conflict: boolean): boolean {
  return fields(v, conflict ? ['code', 'message', 'requestId', 'currentSummary'] : ['code', 'message', 'requestId'])
    && text(v['code'], 96) && text(v['message'], 512) && typeof v['requestId'] === 'string' && uuid.test(v['requestId'])
    && (!conflict || (v['code'] === 'save-conflict' && (v['currentSummary'] === null || summary(v['currentSummary']))));
}
function acknowledgement(v: unknown): boolean {
  if (!fields(v, ['requestId', 'committedRevision', 'committedAt', 'replayed', 'currentSummary']) || typeof v['requestId'] !== 'string' || !uuid.test(v['requestId'])
    || !positive(v['committedRevision']) || !date(v['committedAt']) || typeof v['replayed'] !== 'boolean' || !summary(v['currentSummary'])) return false;
  const current = v['currentSummary'] as unknown as SaveSummary;
  return v['committedRevision'] <= current.revision && (v['replayed'] || v['committedRevision'] === current.revision);
}
function freeze<T>(value: T): T {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
/** Match server's canonical unpadded encoding: 32 bytes, zero trailing pad bits. */
function receipt(value: string): boolean { return /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(value); }
function scalarJSON(v: unknown, depth = 0): boolean {
  if (depth >= 32) return false;
  if (typeof v === 'number') return Number.isFinite(v);
  if (typeof v === 'string') return !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(v);
  if (v && typeof v === 'object') return Object.entries(v).every(([key, value]) => scalarJSON(key, depth + 1) && scalarJSON(value, depth + 1));
  return v === null || typeof v === 'boolean';
}
function boundedNesting(raw: string): boolean {
  let depth = 0, quoted = false, escaped = false;
  for (const char of raw) {
    if (quoted) { if (escaped) escaped = false; else if (char === '\\') escaped = true; else if (char === '"') quoted = false; }
    else if (char === '"') quoted = true;
    else if (char === '{' || char === '[') { if (++depth >= 32) return false; }
    else if (char === '}' || char === ']') depth--;
  }
  return true;
}
/**
 * After bounded JSON syntax parsing, retain exact top-level value slices. Decode
 * keys only, so escaped aliases cannot hide duplicate envelope/summary members.
 * No interpretation or normalization of snapshot values occurs here.
 */
function objectMembers(raw: string): Map<string, string> | null {
  const members = new Map<string, string>(); let i = 0;
  const whitespace = () => { while (i < raw.length && /[\x20\t\r\n]/.test(raw[i]!)) i++; };
  whitespace(); if (raw[i++] !== '{') return null; whitespace();
  if (raw[i] === '}') return members;
  while (i < raw.length) {
    whitespace(); const keyStart = i;
    if (raw[i++] !== '"') return null;
    let escaped = false;
    while (i < raw.length) {
      const char = raw[i++];
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') break;
    }
    const key: unknown = JSON.parse(raw.slice(keyStart, i));
    if (typeof key !== 'string' || members.has(key)) return null;
    whitespace(); if (raw[i++] !== ':') return null;
    // The GET route embeds the stored bytes directly between the member colon
    // and its delimiter. Whitespace at either end can belong to the saved file.
    const valueStart = i;
    let depth = 0, quoted = false; escaped = false;
    for (; i < raw.length; i++) {
      const char = raw[i];
      if (quoted) { if (escaped) escaped = false; else if (char === '\\') escaped = true; else if (char === '"') quoted = false; }
      else if (char === '"') quoted = true;
      else if (char === '{' || char === '[') depth++;
      else if (char === '}' || char === ']') { if (depth === 0) break; depth--; }
      else if (char === ',' && depth === 0) break;
    }
    members.set(key, raw.slice(valueStart, i));
    if (raw[i] === '}') { i++; whitespace(); return i === raw.length ? members : null; }
    if (raw[i++] !== ',') return null;
  }
  return null;
}
/** The server is authoritative; the browser additionally refuses any unexpected redirect destination. */
export function allowedAuthorizationUrl(value: string, provider: AuthProvider): boolean {
  if (value.length > 8192 || /[\s\\]/.test(value)) return false;
  try {
    const url = new URL(value);
    const authority = provider === 'google' ? 'https://accounts.google.com/' : 'https://github.com/';
    return value.startsWith(authority) && !url.username && !url.password && !url.hash && url.protocol === 'https:' && !url.port
      && (provider === 'google' ? url.origin === 'https://accounts.google.com' && url.pathname === '/o/oauth2/v2/auth'
        : provider === 'github' && url.origin === 'https://github.com' && url.pathname === '/login/oauth/authorize');
  } catch { return false; }
}

/** No storage, arbitrary URL/header API, automatic retry, redirect, sign-in or destructive action. */
export class GameApi {
  readonly origin: string;
  private readonly base: string;
  private readonly fetcher: typeof globalThis.fetch;
  private readonly timeoutMs: number;
  private acceptsCampaign = false;
  private acceptsWilderness = false;
  get supportsCampaignWrites(): boolean { return this.acceptsCampaign; }
  /** True only after a save read in which the service also advertised the three-realm writer (`X-Wilderness-Writes: 1`).
   * The issued service never sends it, so this stays false for every ordinary Level 1 and Level 2 player. */
  get supportsWildernessSlot(): boolean { return this.acceptsWilderness; }
  private readCapability(campaign: string | null, wilderness: string | null) {
    this.acceptsCampaign = campaign === '2';
    this.acceptsWilderness = campaign === '2' && wilderness === '1';
  }
  private readonly saveGenerationHeaders: Record<string, string>;
  private epoch = 0;
  private sessionRead = 0;
  private current: Session | null = null;
  private disposed = false;
  private readonly requests = new Set<AbortController>();
  private rateLimitedUpload: { sha256: string; expectedRevision: number | null; index: number } | null = null;
  private readonly prepared = new WeakMap<PreparedSaveWrite, string>();

  constructor(options: { origin: string; apiBase: string; commercialLaunch?: boolean; fetch?: typeof globalThis.fetch; timeoutMs?: number }) {
    const origin = new URL(options.origin);
    if (origin.origin !== options.origin || origin.protocol !== 'https:' || !/^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+$/.test(options.apiBase)) throw new TypeError('Expected an exact HTTPS origin and plain same-origin API path');
    this.origin = origin.origin; this.base = origin.origin + options.apiBase; this.fetcher = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.saveGenerationHeaders = options.commercialLaunch ? { 'X-Save-Launch-Generation': '1' } : {};
    this.timeoutMs = options.timeoutMs ?? 15000;
    if (!Number.isSafeInteger(this.timeoutMs) || this.timeoutMs < 1 || this.timeoutMs > 30000) throw new TypeError('Invalid API timeout');
  }
  get session(): Session | null { return this.current; }
  capture(): ClientGeneration { return this.epoch as ClientGeneration; }
  isCurrent(generation: ClientGeneration): boolean { return !this.disposed && generation === this.epoch; }
  /** Caller invokes on new account intent, restore/new run or changed account view. Does not erase gameplay. */
  invalidate(): ClientGeneration {
    this.epoch++; this.sessionRead++;
    this.rateLimitedUpload = null;
    for (const request of this.requests) request.abort();
    return this.capture();
  }
  /** Clear local credentials after the caller confirms its owned operation. Makes no server claim. */
  forgetSession(expectedGeneration: ClientGeneration): ClientGeneration | null {
    if (!this.isCurrent(expectedGeneration)) return null;
    this.current = null;
    return this.invalidate();
  }
  dispose(): void { this.invalidate(); this.disposed = true; this.current = null; }

  async getSession(): Promise<ApiResult<Session>> {
    const serial = ++this.sessionRead;
    const result = await this.request<Session>('/session', 'GET', [200], session, [503]);
    if (serial !== this.sessionRead) return failure('stale');
    if (!result.ok) return result;
    const previous = this.current, next = result.data;
    // No stable account key is exposed by this contract. Labels never prove sameness.
    if (!previous || previous.state !== next.state || previous.csrfToken !== next.csrfToken
      || (previous.state === 'authenticated' && next.state === 'authenticated' && (previous.provider !== next.provider || previous.displayName !== next.displayName))) this.invalidate();
    this.current = next;
    return { ...result, generation: this.capture() };
  }
  startAuth(provider: AuthProvider, purpose: 'login' | 'delete-reauth'): Promise<ApiResult<AuthorizationStart>> {
    if (!['google', 'github'].includes(provider) || !['login', 'delete-reauth'].includes(purpose)) return Promise.resolve(failure('invalid-request'));
    return this.mutate(`/auth/${provider}/start`, 'POST', [200], v => fields(v, ['authorizationUrl', 'expiresAt']) && typeof v['authorizationUrl'] === 'string'
      && allowedAuthorizationUrl(v['authorizationUrl'], provider) && date(v['expiresAt']), [400, 401, 403, 429, 503], {}, JSON.stringify({ purpose }), purpose === 'delete-reauth');
  }
  getEpisodeOwnership(): Promise<ApiResult<EpisodeOwnership>> {
    if (this.current?.state !== 'authenticated') return Promise.resolve(failure('session-required'));
    return this.request('/commerce/episode-1', 'GET', [200], v =>
      fields(v, ['sku', 'storefront', 'currency', 'unitAmount', 'owned']) && v['sku'] === 'NQ-EP01'
      && v['storefront'] === 'web' && v['currency'] === 'usd' && v['unitAmount'] === 499 && typeof v['owned'] === 'boolean',
    [400, 401, 403, 429, 503], { 'X-CSRF-Token': this.current.csrfToken });
  }
  getCommerceCatalog(): Promise<ApiResult<CommerceCatalog>> {
    if (this.current?.state !== 'authenticated') return Promise.resolve(failure('session-required'));
    return this.request('/commerce/catalog', 'GET', [200], validCatalog,
    [400, 401, 403, 429, 503], { 'X-CSRF-Token': this.current.csrfToken, 'X-Quest-Levels': '3' });
  }
  startEpisodeCheckout(): Promise<ApiResult<EpisodeCheckout>> { return this.startCheckout('NQ-EP01'); }
  startCheckout(sku: CommerceSku): Promise<ApiResult<EpisodeCheckout>> {
    const route = commerceRoutes[sku];
    if (!route) return Promise.resolve(failure('invalid-request'));
    return this.mutate(`/commerce/${route}/checkout`, 'POST', [200], v => {
      if (fields(v, ['status']) && v['status'] === 'owned') return true;
      if (!fields(v, ['status', 'url']) || v['status'] !== 'checkout' || !text(v['url'], 8192)
        || !v['url'].startsWith('https://checkout.stripe.com/') || /[\s\\]/.test(v['url'])) return false;
      try {
        const url = new URL(v['url']);
        return url.origin === 'https://checkout.stripe.com' && !url.username && !url.password && url.pathname.length > 1;
      } catch { return false; }
    }, [400, 401, 403, 409, 429, 503], {}, undefined, true);
  }
  getCityDecision(slot: SaveSummary, epoch: number, generation: number, point: 'IC-B1' | 'IC-B2', savedOperation?: string) {
    return this.mutate<CityDecisionRead>('/save', 'GET', [200], v => fields(v, ['runId','successor','signature','proof','matchesSaved'])
      && typeof v['matchesSaved'] === 'boolean'
      && typeof v['runId'] === 'string' && uuid.test(v['runId'])
      && (v['successor'] === null || (typeof v['successor'] === 'string' && uuid.test(v['successor'])))
      && (v['signature'] === null || (record(v['signature']) && typeof v['signature']['operationId'] === 'string'
        && Array.isArray(v['signature']['evidenceIds']) && v['signature']['evidenceIds'].every(id => typeof id === 'string')))
      && (v['proof'] === null || (fields(v['proof'], ['evidence']) && Array.isArray(v['proof']['evidence'])
        && v['proof']['evidence'].every(e => record(e) && typeof e['id'] === 'string' && typeof e['roomId'] === 'string'))),
      [400,401,403,404,409,503], { ...this.saveGenerationHeaders, 'If-Match': slot.etag, 'X-City-Read': `${epoch}/${generation}/${point}${savedOperation ? '/' + savedOperation : ''}` }, undefined, true, true);
  }
  async getSave(): Promise<ApiResult<SavedSnapshot>> {
    if (this.current?.state !== 'authenticated') return failure('session-required');
    const headers = { ...this.saveGenerationHeaders, 'X-CSRF-Token': this.current.csrfToken };
    type Stored = SavedSnapshot | { summary: SaveSummary; parts: CampaignManifest };
    const result = await this.request<Stored>('/save', 'GET', [200], v => record(v) && summary(v['summary'])
      && ((fields(v, ['summary', 'snapshot']) && record(v['snapshot']))
        || (fields(v, ['summary', 'parts']) && campaignManifest(v['parts'])
          && (((v['summary'] as SaveSummary).saveSchemaVersion === 2 && (v['summary'] as SaveSummary).contentVersion === '2.0.0')
            || ((v['summary'] as SaveSummary).saveSchemaVersion === 3 && (v['summary'] as SaveSummary).contentVersion === '3.0.0')))),
      [401, 403, 404, 409, 503], headers, undefined, true);
    if (!result.ok) return result;
    if (!this.isCurrent(result.generation)) return failure('stale');
    if ('snapshot' in result.data) return { ...result, data: result.data };
    const { summary: slot, parts } = result.data;
    let interrupted: ApiFailure | undefined;
    try {
      const bytes = await restoreCampaignParts(parts, async index => {
        if (!this.isCurrent(result.generation)) throw new Error('Stale restore.');
        const part = await this.request<{ data: string }>('/save/part', 'GET', [200],
          v => fields(v, ['data']) && typeof v['data'] === 'string', [400, 401, 403, 404, 412, 503],
          { ...headers, 'If-Match': slot.etag, 'X-Save-Part': String(index) }, undefined, true);
        if (!part.ok) { interrupted = part; throw new Error('Interrupted restore.'); }
        return part.data.data;
      });
      if (!this.isCurrent(result.generation)) return failure('stale');
      const snapshotJson = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
      if (!boundedNesting(snapshotJson)) return failure('invalid-response');
      const snapshot: unknown = JSON.parse(snapshotJson);
      if (!record(snapshot)) return failure('invalid-response');
      return { ok: true, status: 200, generation: result.generation, etag: slot.etag,
        ...(result.cityReconciliationRequired && { cityReconciliationRequired: true, ...(result.cityEpoch && { cityEpoch: result.cityEpoch }) }), data: freeze({ summary: slot, snapshot }), snapshotJson };
    } catch {
      return this.isCurrent(result.generation) ? (interrupted ?? failure('invalid-response')) : failure('stale');
    }
  }

  /** Stage bytes after the save coordinator's receipt lookup. Success here cannot acknowledge a save. */
  async uploadCampaignParts(bytes: Uint8Array, expectedRevision: number | null, generation: ClientGeneration): Promise<ApiResult<CampaignManifest>> {
    if (!this.isCurrent(generation)) return failure('stale');
    if (this.current?.state !== 'authenticated') return failure('session-required');
    if (bytes.length <= SAVE_BODY_BYTES || (expectedRevision !== null && !positive(expectedRevision))) return failure('invalid-request');
    const transfer = await prepareCampaignParts(bytes);
    if (!this.isCurrent(generation)) return failure('stale');
    const { manifest } = transfer;
    const paused = this.rateLimitedUpload;
    const start = paused?.sha256 === manifest.sha256 && paused.expectedRevision === expectedRevision ? paused.index : 0;
    this.rateLimitedUpload = null;
    const condition: Record<string, string> = expectedRevision === null ? { 'If-None-Match': '*' } : { 'If-Match': `"save-${expectedRevision}"` };
    for (let index = start; index < Math.ceil(manifest.bytes / CAMPAIGN_PART_BYTES); index++) {
      if (!this.isCurrent(generation)) return failure('stale');
      const response = await this.mutate<null>('/save/part', 'PUT', [204], () => false,
        [400, 401, 403, 412, 413, 429, 503], { ...condition, 'X-Save-Bytes': String(manifest.bytes),
          'X-Save-Sha256': manifest.sha256, 'X-Save-Part': String(index) }, transfer.body(index), true);
      if (!response.ok) {
        // Every preceding part received 204. Leave Retry-After and the decision to retry with the caller.
        if (response.status === 429 && this.isCurrent(generation)) {
          this.rateLimitedUpload = { sha256: manifest.sha256, expectedRevision, index };
        }
        return response;
      }
    }
    return this.isCurrent(generation) ? { ok: true, data: manifest, status: 204, generation } : failure('stale');
  }
  prepareSaveWrite(input: SaveWriteInput): { readonly ok: true; readonly request: PreparedSaveWrite } | ApiFailure {
    if (this.disposed) return failure('disposed');
    if (this.current?.state !== 'authenticated') return failure('session-required');
    if (!uuid.test(input.requestId) || !['manual', 'automatic'].includes(input.mode) || typeof input.confirmAdventureReplacement !== 'boolean'
      || (input.confirmAdventureReplacement && input.mode !== 'manual') || !(input.bodyBytes instanceof Uint8Array)
      || !(input.precondition.header === 'If-Match' ? saveTag.test(input.precondition.value) : input.precondition.header === 'If-None-Match' && input.precondition.value === '*')) return failure('invalid-request');
    let raw: string;
    try { raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(input.bodyBytes);
      if (input.bodyBytes.byteLength > SAVE_BODY_BYTES && ![2, 3].includes(JSON.parse(raw)?.saveSchemaVersion)) return failure('invalid-request');
    } catch { return failure('invalid-request'); }
    const request = Object.freeze({ bodyBytes: Object.freeze(Array.from(input.bodyBytes)), requestId: input.requestId, mode: input.mode,
      precondition: Object.freeze({ header: input.precondition.header, value: input.precondition.value }), confirmAdventureReplacement: input.confirmAdventureReplacement, clientGeneration: this.capture() });
    this.prepared.set(request, raw);
    return { ok: true, request };
  }
  async putSave(request: PreparedSaveWrite): Promise<ApiResult<SaveAcknowledgement>> {
    if (!this.isCurrent(request.clientGeneration)) return Promise.resolve(failure('stale'));
    const raw = this.prepared.get(request);
    if (raw === undefined) return Promise.resolve(failure('invalid-request'));
    const headers: Record<string, string> = { ...this.saveGenerationHeaders, 'Idempotency-Key': request.requestId, 'X-Save-Mode': request.mode, [request.precondition.header]: request.precondition.value };
    if (request.confirmAdventureReplacement) headers['X-Confirm-Adventure-Replacement'] = 'true';
    const publish = (body: string) => this.mutate<SaveAcknowledgement>('/save', 'PUT', [200, 201],
      v => acknowledgement(v) && (v as ObjectValue)['requestId'] === request.requestId,
      [400, 401, 403, 409, 412, 413, 422, 428, 429, 503], headers, body, true, true);
    if (request.bodyBytes.length <= SAVE_BODY_BYTES) return publish(raw);
    const bytes = Uint8Array.from(request.bodyBytes);
    const { manifest } = await prepareCampaignParts(bytes);
    if (!this.isCurrent(request.clientGeneration)) return failure('stale');
    const publication = JSON.stringify({ parts: manifest });
    // An acknowledgement may outlive both the draft and the slot revision.
    const probe = await publish(publication);
    if (probe.ok || probe.problem?.code !== 'parts-required') return probe;
    const revision = request.precondition.header === 'If-Match' ? Number(request.precondition.value.slice(6, -1)) : null;
    const upload = await this.uploadCampaignParts(bytes, revision, request.clientGeneration);
    if (!upload.ok) {
      if (upload.status === 412 && this.isCurrent(request.clientGeneration)) return publish(publication);
      return upload;
    }
    return this.isCurrent(request.clientGeneration) ? publish(publication) : failure('stale');
  }

  /** Called only by a confirmed decision. Submit cited observations and their current context.
   * Personal notes, retired journals and unrelated trace history stay in the adventure. */
  cityChoice(action: 'IC-B1' | 'IC-B2' | 'replay', operationId: string, campaign: CampaignState, expeditionRevision?: number) {
    const run = campaign.episodes.spec002.activeRun;
    type Receipt = { operationId: string; adventureId: string; runId: string; action: typeof action; nextRunId: string | null; current: boolean };
    let body: string;
    if (action === 'replay') {
      body = JSON.stringify({ action, adventureId: campaign.adventureId, episodeId: campaign.episodeId, runId: run.runId,
        roomId: run.roomId, safeState: run.safeState, dispatchId: run.choices['IC-B1']?.operationId, verdictId: run.choices['IC-B2']?.operationId ?? null });
    } else {
      const cited = new Set(run.choices[action]?.evidenceIds.map(id => id.toLowerCase()));
      const choices = action === 'IC-B2' ? { ...run.choices, 'IC-B1': null } : run.choices;
      const proof = { ...campaign, notebook: { ...campaign.notebook, personalNotes: '', hypotheses: [], measurements: [] },
        episodes: { spec001: { ...campaign.episodes.spec001, assistance: [] }, spec002: { archivedRuns: [], activeRun: { ...run, choices, journal: { ...run.journal,
          personalNotes: '', hypotheses: [], assistance: [], evidence: run.journal.evidence.filter(e => cited.has(e.id.toLowerCase())) } } } },
        outcomeHistory: campaign.outcomeHistory.filter(row => row.episodeId === 'spec001'
          ? row.event.attemptId.toLowerCase() === campaign.episodes.spec001.attemptId.toLowerCase() : row.runId === run.runId) };
      body = JSON.stringify({ action, proof: JSON.stringify(proof),
        ...(action === 'IC-B2' && { dispatchId: run.choices['IC-B1']?.operationId }) });
    }
    if (!uuid.test(operationId)) return Promise.resolve(failure('invalid-request'));
    if (new TextEncoder().encode(body).length > SAVE_BODY_BYTES) return Promise.resolve(failure('body-too-large'));
    return this.mutate<Receipt>('/city/choice', 'POST', [200], v => fields(v, ['operationId','adventureId','runId','action','nextRunId','current'])
      && v['operationId'] === operationId && v['runId'] === run.runId && typeof v['adventureId'] === 'string'
      && v['adventureId'].toLowerCase() === campaign.adventureId.toLowerCase() && v['action'] === action && typeof v['current'] === 'boolean'
      && (action === 'replay' ? typeof v['nextRunId'] === 'string' && uuid.test(v['nextRunId']) : v['nextRunId'] === null),
      [400,401,403,409,413,422,429,503], { 'Idempotency-Key': operationId,
        ...(expeditionRevision !== undefined && { 'If-Match': '"save-' + expeditionRevision + '"' }) }, body, true);
  }
  /** Three-realm decision overlay (Level 3 account saving). Only a service that advertises the writer answers. */
  getWildernessDecisions(): Promise<ApiResult<ObjectValue>> {
    return this.mutate('/wilderness/decisions', 'GET', [200], v => record(v) && Array.isArray(v['changes']),
      [401, 403, 404, 409, 422, 503], {}, undefined, true);
  }
  /** One confirmed Level 3 account decision: an accord, a verdict or a replay. The body is built by the decision itself. */
  wildernessOperation(route: 'choice' | 'replay', operationId: string, body: string): Promise<ApiResult<ObjectValue>> {
    if (!uuid.test(operationId) || (route !== 'choice' && route !== 'replay')) return Promise.resolve(failure('invalid-request'));
    if (new TextEncoder().encode(body).length > SAVE_BODY_BYTES) return Promise.resolve(failure('body-too-large'));
    return this.mutate('/wilderness/' + route, 'POST', [200], v => record(v) && typeof v['operationId'] === 'string',
      [400, 401, 403, 409, 413, 422, 429, 503], { 'Idempotency-Key': operationId }, body, true);
  }
  patchPreferences(patch: Partial<PreferencesValues>, etag: string): Promise<ApiResult<Preferences>> {
    if (!preferencesPatch(patch) || !prefsTag.test(etag)) return Promise.resolve(failure('invalid-request'));
    return this.mutate('/preferences', 'PATCH', [200], preferences, [400, 401, 403, 412, 428, 429, 503], { 'If-Match': etag }, JSON.stringify(patch), true, true);
  }
  /** Call only after the UI's explicit confirmation. No save, retry or gameplay mutation. */
  async logout(): Promise<ApiResult<null>> {
    this.invalidate();
    const result = await this.mutate<null>('/logout', 'POST', [204], () => false, [401, 403, 503]);
    if (result.ok && !this.isCurrent(result.generation)) return failure('stale');
    if (result.ok) { this.current = null; this.invalidate(); return { ...result, generation: this.capture() }; }
    return result;
  }
  /** Caller owns fresh reauth/explicit consent. Token alone cannot authorize this mutation. */
  async deleteAccount(receiptToken: string): Promise<ApiResult<null>> {
    if (!receipt(receiptToken)) return failure('invalid-request');
    this.invalidate();
    const result = await this.mutate<null>('/account', 'DELETE', [204], () => false, [400, 401, 403, 409, 429, 503],
      { 'X-Deletion-Receipt': receiptToken, 'X-Confirm-Account-Deletion': 'delete-my-account' }, undefined, true);
    if (result.ok && !this.isCurrent(result.generation)) return failure('stale');
    if (result.ok) { this.current = null; this.invalidate(); return { ...result, generation: this.capture() }; }
    return result;
  }
  getDeletionStatus(receiptToken: string): Promise<ApiResult<DeletionStatus>> {
    if (!receipt(receiptToken)) return Promise.resolve(failure('invalid-request'));
    // Browser supplies Origin. Neither session-bound CSRF nor an account selector is used.
    return this.request('/account/deletion-status', 'POST', [200], v => fields(v, ['state', 'expiresAt']) && ['pending', 'completed'].includes(v['state'] as string) && date(v['expiresAt']),
      [400, 403, 404, 429, 503], { 'X-Deletion-Receipt': receiptToken });
  }
  private mutate<T>(route: string, method: string, statuses: number[], check: Check, errors: number[], headers: Record<string, string> = {}, body?: string, account = false, etag = false): Promise<ApiResult<T>> {
    if (!this.current || (account && this.current.state !== 'authenticated')) return Promise.resolve(failure('session-required'));
    return this.request(route, method, statuses, check, errors, { ...headers, 'X-CSRF-Token': this.current.csrfToken }, body, etag);
  }
  private async request<T>(route: string, method: string, statuses: number[], check: Check, errors: number[], headers: Record<string, string> = {}, body?: string, needsEtag = false): Promise<ApiResult<T>> {
    if (this.disposed) return failure('disposed');
    const generation = this.capture(), controller = new AbortController(); this.requests.add(controller);
    let timedOut = false, timer: ReturnType<typeof setTimeout> | undefined;
    const interrupted = new Promise<ApiFailure>(resolve => {
      controller.signal.addEventListener('abort', () => resolve(failure(timedOut ? 'timeout' : 'stale')), { once: true });
      timer = setTimeout(() => { timedOut = true; controller.abort(); }, this.timeoutMs);
    });
    const run = async (): Promise<ApiResult<T>> => {
      try {
        const response = await this.fetcher(this.base + route, { method, headers: { Accept: 'application/json', ...headers, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
          // no-referrer serializes Origin:null for same-origin mutations. Keep the exact
          // browser-owned Origin while disclosing no document path or query in Referer.
          credentials: 'include', cache: 'no-store', mode: 'same-origin', redirect: 'error', referrerPolicy: 'strict-origin', signal: controller.signal,
          // An explicit zero-byte mutation permits browser-owned Content-Length:0 on HTTP/1.1.
          ...(method === 'GET' ? {} : { body: body ?? '' }) });
        if (!this.isCurrent(generation) || controller.signal.aborted) { void response.body?.cancel().catch(() => {}); return failure(timedOut ? 'timeout' : 'stale'); }
        const invalid = (): ApiFailure => { void response.body?.cancel().catch(() => {}); return failure('invalid-response'); };
        if (response.redirected || !/(?:^|,)\s*no-store\s*(?:,|$)/i.test(response.headers.get('Cache-Control') ?? '') || (!statuses.includes(response.status) && !errors.includes(response.status))) return invalid();
        if (response.status === 204) {
          // Native fetch can expose a stream for an empty 204. Prove it is
          // empty with a zero-byte limit and the same abort/deadline guards.
          if (await this.readBody(response, controller.signal, 0) !== '') return invalid();
          if (!this.isCurrent(generation) || controller.signal.aborted) return failure(timedOut ? 'timeout' : 'stale');
          return { ok: true, data: null as T, generation, status: 204 };
        }
        if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(response.headers.get('Content-Type') ?? '')) return invalid();
        const raw = await this.readBody(response, controller.signal, route === '/save/part' ? SAVE_BODY_BYTES : MAX_RESPONSE_BYTES);
        if (!this.isCurrent(generation)) return failure('stale');
        if (raw === null || !boundedNesting(raw)) return failure('invalid-response');
        let data: unknown; try { data = JSON.parse(raw); } catch { return failure('invalid-response'); }
        const members = objectMembers(raw), saveRead = route === '/save' && method === 'GET' && !headers['X-City-Read'] && response.status === 200;
        if (!members || !scalarJSON(saveRead && record(data) ? data['summary'] : data)) return failure('invalid-response');
        // Unknown snapshot versions remain opaque. The reader applies schema/semantic
        // rules to the exact slice only after selecting a supported version.
        if (saveRead && (!objectMembers(members.get('summary') ?? '') || (members.has('parts') && !objectMembers(members.get('parts')!)))) return failure('invalid-response');
        const retry = response.headers.get('Retry-After');
        const retryAfterSeconds = retry && /^[0-9]{1,9}$/.test(retry) && Number(retry) >= 1 ? Number(retry) : undefined;
        const retryMetadata = retryAfterSeconds === undefined ? {} : { retryAfterSeconds };
        if (errors.includes(response.status)) {
          if (!problem(data, route === '/save' && response.status === 412)) return failure('invalid-response');
          if (route === '/save' && method === 'GET' && response.status === 404 && (data as Problem).code === 'save-not-found') {
            this.readCapability(response.headers.get('X-Campaign-Writes'), response.headers.get('X-Wilderness-Writes'));
          }
          return { ok: false, kind: 'http', status: response.status, problem: freeze(data as Problem), ...retryMetadata };
        }
        if (!check(data)) return failure('invalid-response');
        const etag = response.headers.get('ETag');
        if (needsEtag) {
          const value = data as ObjectValue;
          let expected = headers['If-Match'];
          if (route !== '/save/part' && !headers['X-City-Read']) {
            const current = route === '/preferences' ? value : (saveRead ? value['summary'] : value['currentSummary']) as ObjectValue;
            expected = current['etag'] as string;
          }
          if (!etag || etag !== expected) return failure('invalid-response');
        }
        if (saveRead) this.readCapability(response.headers.get('X-Campaign-Writes'), response.headers.get('X-Wilderness-Writes'));
        return { ok: true, data: freeze(data as T), generation, status: response.status, ...retryMetadata,
          ...(saveRead && response.headers.get('X-City-Reconciliation') === 'required' && { cityReconciliationRequired: true,
            ...(positive(Number(response.headers.get('X-City-Epoch'))) && { cityEpoch: Number(response.headers.get('X-City-Epoch')) }) }),
          ...(needsEtag && etag ? { etag } : {}), ...(saveRead && members.has('snapshot') ? { rawJson: raw, snapshotJson: members.get('snapshot')! } : {}) };
      } catch { return failure(controller.signal.aborted ? (timedOut ? 'timeout' : 'stale') : 'network'); }
    };
    try {
      const result = await Promise.race([run(), interrupted]);
      return this.isCurrent(generation) ? result : failure('stale');
    } finally { clearTimeout(timer); this.requests.delete(controller); }
  }
  private async readBody(response: Response, signal: AbortSignal, maxBytes = MAX_RESPONSE_BYTES): Promise<string | null> {
    const length = response.headers.get('Content-Length');
    if (length !== null && (!/^\d+$/.test(length) || Number(length) > maxBytes)) { void response.body?.cancel().catch(() => {}); return null; }
    if (!response.body) return maxBytes === 0 ? '' : null;
    const reader = response.body.getReader(), chunks: Uint8Array[] = []; let size = 0;
    const cancel = () => { void reader.cancel().catch(() => {}); };
    signal.addEventListener('abort', cancel, { once: true });
    try {
      for (;;) {
        const chunk = await reader.read();
        if (signal.aborted) return null;
        if (chunk.done) break;
        size += chunk.value.byteLength;
        if (size > maxBytes) { cancel(); return null; }
        chunks.push(chunk.value);
      }
      const bytes = new Uint8Array(size); let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
      try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { return null; }
    } finally { signal.removeEventListener('abort', cancel); reader.releaseLock(); }
  }
}

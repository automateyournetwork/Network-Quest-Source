// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { SteamEdition } from './steam-edition';
import type { ReducerState } from '../state/reducer';
import type { SaveReader } from '../state/save-migrations';
import type { SaveValidator } from '../services/save-validator';
import type { CampaignReadResult } from '../state/migrations/campaign';
import { slotLocation } from '../state/migrations/campaign';
import { captureSlotSnapshot } from '../state/snapshot';

type LevelOneRead = Extract<ReturnType<SaveReader['read']>, { status: 'ready' }>;
export type SteamSlotRead = LevelOneRead | Extract<CampaignReadResult, { status: 'ready' }>;
interface CampaignReader { read(input: Uint8Array): CampaignReadResult }

/** The one Steam slot holds either the original Level 1 save (schema 1) or a two-realm campaign (schema 2: a direct
 * Level 2 start or a city run). The reader is chosen from the bytes, the writer from the live adventure. */
export function createSteamSaves(host: HTMLElement, steam: SteamEdition, getState: () => ReducerState,
  validator: SaveValidator, reader: SaveReader, campaignReader: CampaignReader, install: (read: SteamSlotRead) => void, changed: () => void) {
  const doc = host.ownerDocument, element = doc.createElement('section'), message = doc.createElement('p');
  const dialog = doc.createElement('section'), prompt = doc.createElement('p');
  const confirm = doc.createElement('button'), cancel = doc.createElement('button');
  element.className = 'nq-shell'; element.setAttribute('aria-label', 'Steam save');
  message.setAttribute('role', 'status');
  dialog.hidden = true; dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-label', 'Review Steam save');
  confirm.type = cancel.type = 'button'; cancel.textContent = 'Cancel';
  const heading = doc.createElement('h2'); heading.textContent = 'Review Steam save'; heading.tabIndex = -1;
  dialog.append(heading, prompt, confirm, cancel); element.append(message, dialog); host.append(element);
  let operation = 0, disposed = false;
  const invalidate = () => { operation++; dialog.hidden = true; confirm.onclick = null; message.textContent = ''; };
  const explain = (code: string) => ({
    session: 'Steam account changed or is unavailable. Check the active Steam session.',
    conflict: 'This Steam save changed. Read it again before choosing which adventure to keep.',
    'outside-base': 'This adventure includes progress beyond the three playable rooms. Its saved progress is preserved.',
    'needs-level-two': 'This Level 2 adventure goes beyond the free rooms and needs Level 2 on Steam. Its saved progress is preserved. Buy Level 2 on Steam, or start a new adventure and play the free rooms.',
    'invalid-slot': 'This Steam save needs a compatible game version. Its original data is preserved.',
    invalid: 'Finish the current activity before saving.',
  })[code] ?? 'The Steam save could not be confirmed. Read the slot to check its contents.';
  function capture(state: ReducerState): { json: string } | null {
    const { runtime } = state;
    if (runtime.wilderness) return null;
    if (runtime.activity?.kind === 'city-exploration' || runtime.game?.ironCity) {
      const campaign = captureSlotSnapshot(state, validator, true);
      return campaign.ok ? { json: new TextDecoder().decode(Uint8Array.from(campaign.capture.bodyBytes)) } : null;
    }
    const checked = validator.validateRuntime(runtime);
    return checked.ok ? { json: checked.json } : null;
  }
  function parse(json: string): ReturnType<SaveReader['read']> | CampaignReadResult {
    const bytes = new TextEncoder().encode(json);
    let version: unknown;
    try { version = (JSON.parse(json) as { saveSchemaVersion?: unknown } | null)?.saveSchemaVersion; } catch { version = null; }
    return version === 2 ? campaignReader.read(bytes) : reader.read(bytes);
  }
  async function review(intent: 'save' | 'restore') {
    invalidate();
    const sequence = operation, before = getState(), scope = steam.status().scope, bridge = steam.bridge;
    const current = () => !disposed && sequence === operation && getState() === before && steam.status().scope === scope;
    if (!bridge || !scope) { message.textContent = explain('session'); changed(); return; }
    const candidate = intent === 'save' && !before.control.pending ? capture(before) : null;
    if (intent === 'save' && !candidate) { message.textContent = explain('invalid'); changed(); return; }
    function finish(text: string) { dialog.hidden = true; message.textContent = text; changed(); }
    try {
      const row = await bridge.readSlot(scope);
      if (!current()) return;
      if (row.code !== 'ok') { finish(explain(row.code)); return; }
      if (intent === 'restore' && !row.json) { finish('There is no Steam save on this device. Choose New Adventure to begin.'); return; }
      const read = row.json ? parse(row.json) : null;
      if (read && read.status !== 'ready') { finish(explain('invalid-slot')); return; }
      dialog.hidden = false;
      const where = read ? ' Saved room ' + slotLocation(read.snapshot).roomId + '.' : '';
      confirm.textContent = intent === 'save' ? row.json ? 'Replace Steam save' : 'Save this adventure' : 'Load Steam save';
      prompt.textContent = intent === 'save' ? 'Write this adventure to your one Steam slot on this device?' + where
        : 'Load this Steam adventure and discard current unsaved progress?' + where;
      confirm.onclick = async () => {
        if (!current()) { invalidate(); finish('The adventure or Steam account changed. Review the slot again.'); return; }
        dialog.hidden = true; confirm.onclick = null; changed();
        try {
          if (candidate) {
            const result = await bridge.writeSlot(scope, row.revision, candidate.json);
            if (current()) finish(result.code === 'ok' ? 'Steam adventure saved on this device.' : explain(result.code));
          } else if (read) {
            const latest = await bridge.readSlot(scope);
            if (!current()) return;
            if (latest.code !== 'ok' || latest.revision !== row.revision) { finish(explain(latest.code === 'ok' ? 'conflict' : latest.code)); return; }
            install(read); finish('Loaded the Steam save from this device. ' + read.explanations.join(' '));
          }
        } catch { if (current()) finish(explain('storage')); }
      };
      changed(); cancel.focus();
    } catch { if (current()) finish(explain('storage')); }
  }
  cancel.onclick = () => { invalidate(); changed(); };
  dialog.onkeydown = event => { if (event.key === 'Escape') { event.preventDefault(); invalidate(); changed(); } };
  return { review, invalidate, dispose() { disposed = true; invalidate(); element.remove(); } };
}

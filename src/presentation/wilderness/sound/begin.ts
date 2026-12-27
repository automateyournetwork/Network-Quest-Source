// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { PresentationSettings } from '../../../state/types.ts';

/** What Begin asks the sound players to do. Only a Begin click or a click that
 * opens a saved adventure asks. The welcome line belongs to a fresh start. */
export interface BeginIntent { readonly welcome: boolean }

/** True when the browser has seen the player click or press a key on this page.
 * Without that, every browser refuses sound, so nothing is fetched. */
export function activated(doc: Document) {
  return doc.defaultView?.navigator.userActivation?.hasBeenActive ?? true;
}

/** The player asked for a quiet page, by the Reduced motion setting or the
 * system. These win over a start the player did not press. */
export function quietPage(doc: Document, settings: Pick<PresentationSettings, 'reducedMotion'> | undefined) {
  const choice = settings?.reducedMotion ?? 'system';
  if (choice === 'on') return true;
  if (choice === 'off') return false;
  return !!doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Sound that starts by itself is allowed only with a click behind it, a
 * channel above zero and no request for a quiet page. */
export function mayStart(doc: Document, settings: PresentationSettings | undefined, volume: number) {
  return !!settings && volume > 0 && activated(doc) && !quietPage(doc, settings) && !doc.hidden;
}

/** Room sound tells the voice list whether sound is on. */
export const soundEvent = 'nq-room-sound';
/** The voice list tells the players a spoken line is speaking. */
export const duckEvent = 'nq-voice-duck';

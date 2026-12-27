// Copyright 2026 John Capobianco and Network Quest contributors.
// Reader code: Apache-2.0. Original writing: CC BY 4.0.
import { webGuide } from './edition';

/** Shared web guidance for the two distinct routes out of a locked city visit. */
export const cityReturn = webGuide ? [
  'If Level 2 access ends with your save in C04 through C12, you can return to Level 1 if you still own it and crossed from R12. On the locked visit choose Return to the Iron Threshold. If the scene fails to load, choose Return to the Iron Threshold in text mode.',
  'You resume at R12. The city run stays intact and Level 2 stays locked. At a safe moment choose Save and wait for confirmation. Autosave is optional.',
  'If you started in the city and have never crossed from R12, use the Walk to the Underworld door at Threshold Customs, or open Game and choose Play Level 1 · The Underworld, then confirm to begin at R01. To load a saved adventure, choose Continue at the title or review Restore Save in Game. Loading discards unsaved changes.',
] as const : [];

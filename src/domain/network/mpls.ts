// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { runLabelTrial, type LabelAction, type LabelEvent, type LabelProfile, type LabelResult } from './mpls-labels.ts';
import { runOverlayTrial, type OverlayAction, type OverlayEvent, type OverlayProfile, type OverlayResult } from './mpls-overlays.ts';
import { runExpressTrial, type ExpressAction, type ExpressEvent, type ExpressResult } from './mpls-vpn.ts';

export * from './mpls-labels.ts';
export * from './mpls-overlays.ts';
export * from './mpls-vpn.ts';

export type MplsProfile = 'express' | LabelProfile | OverlayProfile;
export type MplsAction = ExpressAction | LabelAction | OverlayAction;
export type MplsEvent = ExpressEvent | LabelEvent | OverlayEvent;
export type MplsResult = ExpressResult | LabelResult | OverlayResult;

/** NW18 v1. Each station validates its own inputs before producing any observations. */
export function runMplsTrial(profile: 'express', initial: unknown, action: ExpressAction): ExpressResult;
export function runMplsTrial(profile: LabelProfile, initial: unknown, action: LabelAction): LabelResult;
export function runMplsTrial(profile: OverlayProfile, initial: unknown, action: OverlayAction): OverlayResult;
export function runMplsTrial(profile: MplsProfile, initial: unknown, action: MplsAction): MplsResult;
export function runMplsTrial(profile: MplsProfile, initial: unknown, action: MplsAction): MplsResult {
  switch (profile) {
    case 'express': return runExpressTrial(initial, action as ExpressAction);
    case 'shim': case 'sid': return runLabelTrial(profile, initial, action as LabelAction);
    default: return runOverlayTrial(profile, initial, action as OverlayAction);
  }
}

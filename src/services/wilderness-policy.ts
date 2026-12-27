// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

/** Data shared with the private PHP reader. The generator is a build dependency only. */
type Reading = string | number | boolean | null;
export type WildernessFields = Record<string, Reading | readonly Reading[]>;
export interface WildernessStepRef { subjectId: string; stepId: string }

export interface WildernessStep {
  roomId: string;
  sourceRoomId: string;
  route: 'field' | 'visit' | 'loan';
  modelId: string;
  modelVersion: number;
  profileId: string;
  profileVersion: number;
  configuration: string;
  scope: 'core' | 'station';
  observer: string;
  layer: 1 | 2 | 3;
  family: 'ipv4' | 'ipv6' | 'link';
  vrf: string | null;
  atMs: number;
  kind: 'observed' | 'proof' | 'failed' | 'retry';
  /** Ordered, earlier references within this trial. Different subjects cite a current proof. */
  basis: WildernessStepRef[];
  /** A missing condition is unrestricted. A supplied condition must match the run or segment. */
  origins?: string[];
  accord?: 'Link-State' | 'DUAL';
  verdict?: string;
  /** The default comparison is exact keys and typed values, including array order.
   * Only named fields get alternate comparisons. The Valley uses its own allocation rule. */
  fields: WildernessFields;
  sets?: string[];
  macs?: string[];
  prefixes?: string[];
  ipv6?: string[];
  /** NW22 only. The configured routerId is independent of its IPv6 source. */
  peerRouterId?: string;
  fieldRule?: 'valley' | 'retry';
}
export type WildernessSteps = Record<string, Record<string, WildernessStep[]>>;

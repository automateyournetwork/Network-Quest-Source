// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
export const hooks: Record<string, string[][]>;
export function connect(path: string, code: string): string;
export function connected(): { name: string; enforce: 'pre'; load(id: string): string | undefined };

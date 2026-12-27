// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { resolve, sep } from 'node:path';

// The route fixtures serve files directly, independently of Playwright's baseURL.
// A private build keeps an existing dist preview and its open games undisturbed.
const override = process.env['NQ_E2E_BUILD'];
export const staticBuild = resolve(override || 'dist');
if (override && !staticBuild.startsWith(resolve('.local') + sep)) {
  throw new Error('NQ_E2E_BUILD must point to a private build under .local/');
}

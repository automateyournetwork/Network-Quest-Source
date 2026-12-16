// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
interface ViteTypeOptions {
  strictImportMetaEnv: unknown;
}

interface ImportMetaEnv {
  readonly VITE_EPISODE_ONE_EDITION?: 'web';
  readonly VITE_API_BASE: string;
}

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { mountLanterns } from './W21.ts';

const preview = mountLanterns(document.querySelector('main')!);
window.addEventListener('pagehide', event => { if (!event.persisted) preview.dispose(); });

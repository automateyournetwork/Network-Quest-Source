// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { manualEdition } from '../edition';
import { bindReader } from '../reader';
import { bookmarks, chapters, firstRoom } from './navigation';
import { createAtlas } from './atlas';
import '../chapters.css';
import './manuscript.css';
import './navigation.css';

// Match the earlier volumes: the desktop guide has no web game to open.
if (manualEdition() === 'desktop') document.getElementById('open-game')?.remove();

bindReader('wilderness', firstRoom, createAtlas, chapters, bookmarks);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import inventory from '../../assets-src/spec002/asset-manifest.json' with { type: 'json' };

interface ExportFile { path: string; bytes: number; gzipBytes: number }
interface Transfer { path: string; bytes: number }

const placed = new Map<string, string>();
for (const asset of [...inventory.assets, ...inventory.additionalRenditions]) {
  if (asset.export.startsWith('public/assets/')) placed.set(asset.export.slice(7), asset.roomId);
}
const shared = new Set(inventory.shared.map(asset => asset.export.slice(7)));

/** Preserve all measured bytes, including repeat and partial requests. Only
 * omit a deferred export when T106 places it elsewhere and the entire C09
 * visit never requested it. Unknown city files count until assigned. */
export function canopyMediaBudget(manifest: readonly ExportFile[], entry: { totalBytes: number; files: readonly Transfer[] },
  visit: readonly Transfer[]) {
  const received = new Map<string, number>();
  for (const { path, bytes } of entry.files) received.set(path, (received.get(path) ?? 0) + bytes);
  const requested = new Set(visit.map(file => file.path));
  let deferredBytes = 0, otherRoomBytes = 0;
  const otherRoomFiles: string[] = [];
  for (const file of manifest) {
    const path = file.path, room = placed.get(path);
    if (!room && !shared.has(path) && !/^assets\/(spec002\/|canopy-)/.test(path)) continue;
    // The measurement server sends MP3s as encoded ranges. Other files use gzip.
    const total = path.endsWith('.mp3') ? file.bytes : file.gzipBytes;
    const remaining = Math.max(0, total - (received.get(path) ?? 0));
    if (room && room !== 'spec002:C09' && !shared.has(path) && !received.has(path) && !requested.has(path)) {
      otherRoomFiles.push(path);
      otherRoomBytes += remaining;
    } else deferredBytes += remaining;
  }
  const allMediaBytes = entry.totalBytes + deferredBytes;
  return { allMediaBytes, deferredBytes, otherRoomFiles, otherRoomBytes, cityMediaBytes: allMediaBytes + otherRoomBytes };
}

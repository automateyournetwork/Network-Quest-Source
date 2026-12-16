// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

/** Base64 of one full slice is 256,000 ASCII bytes. The JSON wrapper adds 11. */
export const CAMPAIGN_PART_BYTES = 192000;
export const SAVE_BODY_BYTES = 262144;

export interface CampaignManifest {
  readonly bytes: number;
  readonly sha256: string;
}

export function campaignManifest(value: unknown): value is CampaignManifest {
  if (!value || typeof value !== 'object' || !('bytes' in value) || !('sha256' in value)) return false;
  return Object.keys(value).length === 2 && typeof value.bytes === 'number' && Number.isSafeInteger(value.bytes)
    && value.bytes > SAVE_BODY_BYTES && typeof value.sha256 === 'string' && /^[a-f0-9]{64}$/.test(value.sha256);
}

async function digest(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
}

function partLength(total: number, index: number): number {
  if (!Number.isSafeInteger(index) || index < 0 || index >= Math.ceil(total / CAMPAIGN_PART_BYTES)) {
    throw new RangeError('Unknown campaign part.');
  }
  return Math.min(CAMPAIGN_PART_BYTES, total - index * CAMPAIGN_PART_BYTES);
}

/** Freeze the byte image before hashing. Retrying an index sends the same body. */
export async function prepareCampaignParts(input: Uint8Array) {
  if (input.byteLength <= SAVE_BODY_BYTES) throw new RangeError('Use the single save body.');
  const bytes = new Uint8Array(input);
  const manifest = Object.freeze({ bytes: bytes.length, sha256: await digest(bytes) });
  return {
    manifest,
    body(index: number): string {
      const length = partLength(bytes.length, index);
      const start = index * CAMPAIGN_PART_BYTES;
      let binary = '';
      for (let offset = 0; offset < length; offset += 8192) {
        binary += String.fromCharCode(...bytes.subarray(start + offset, start + Math.min(offset + 8192, length)));
      }
      return JSON.stringify({ data: btoa(binary) });
    },
  };
}

/** Order comes from the requested index. Allocate the full image only after all bounded replies arrive. */
export async function restoreCampaignParts(manifest: CampaignManifest, read: (index: number) => Promise<string>) {
  if (!campaignManifest(manifest)) throw new Error('Invalid campaign manifest.');
  const chunks: Uint8Array[] = [];
  const { bytes, sha256 } = manifest;
  for (let index = 0; index < Math.ceil(bytes / CAMPAIGN_PART_BYTES); index++) {
    const length = partLength(bytes, index);
    const encoded = await read(index);
    if (encoded.length !== Math.ceil(length / 3) * 4) throw new Error('Incomplete campaign part.');
    const binary = atob(encoded);
    if (binary.length !== length || btoa(binary) !== encoded) throw new Error('Invalid campaign part.');
    chunks.push(Uint8Array.from(binary, c => c.charCodeAt(0)));
  }
  const restored = new Uint8Array(bytes);
  for (const [index, chunk] of chunks.entries()) restored.set(chunk, index * CAMPAIGN_PART_BYTES);
  if (await digest(restored) !== sha256) throw new Error('Campaign bytes changed during restore.');
  return restored;
}

/** Limits for imported 3D models. Each asset travels as base64 inside a bridge message. */
export const ASSET_LIMITS = {
  maxBytes: 8 * 1024 * 1024,
  maxAssets: 20,
} as const;

const ASSET_ID = /^[a-z0-9_]{1,30}$/;

export function decodeBase64(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export type AssetResult = { ok: true; assets: Map<string, ArrayBuffer> } | { ok: false; errors: string[] };

/** Validates and decodes a map of asset id to base64 data. Either every asset is valid, or none is used. */
export function decodeAssets(input: Record<string, string>): AssetResult {
  const errors: string[] = [];
  const out = new Map<string, ArrayBuffer>();
  const entries = Object.entries(input);

  if (entries.length > ASSET_LIMITS.maxAssets) {
    errors.push(`at most ${ASSET_LIMITS.maxAssets} assets are allowed`);
  }

  const maxBase64 = Math.ceil((ASSET_LIMITS.maxBytes * 4) / 3) + 4;
  for (const [id, b64] of entries) {
    if (!ASSET_ID.test(id)) {
      errors.push(`asset id "${id}" must use lowercase letters, digits or _ (up to 30 characters)`);
      continue;
    }
    if (b64.length > maxBase64) {
      errors.push(`asset "${id}" is larger than 8 MB`);
      continue;
    }
    try {
      const buffer = decodeBase64(b64);
      if (buffer.byteLength > ASSET_LIMITS.maxBytes) {
        errors.push(`asset "${id}" is larger than 8 MB`);
      } else {
        out.set(id, buffer);
      }
    } catch {
      errors.push(`asset "${id}" is not valid base64`);
    }
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, assets: out };
}

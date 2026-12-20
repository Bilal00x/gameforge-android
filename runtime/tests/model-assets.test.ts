import { describe, it, expect } from 'vitest';
import { parseScene } from '../src/spec.js';
import { parseInbound } from '../src/bridge.js';
import { decodeAssets, decodeBase64 } from '../src/assets.js';

const scene = (entity: Record<string, unknown>) => ({
  version: 1,
  entities: [{ id: 'hero', position: [0, 0, 0], ...entity }],
});

describe('model entities', () => {
  it('accepts a model that names an asset', () => {
    expect(parseScene(scene({ shape: 'model', asset: 'knight' })).ok).toBe(true);
  });

  it('rejects a model with no asset', () => {
    const r = parseScene(scene({ shape: 'model' }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(' ')).toMatch(/asset/);
  });

  it('rejects an asset id with capital letters', () => {
    expect(parseScene(scene({ shape: 'model', asset: 'Knight' })).ok).toBe(false);
  });
});

describe('loadAssets message', () => {
  it('accepts a map of asset ids to base64 strings', () => {
    expect(parseInbound('{"type":"loadAssets","assets":{"knight":"AAAA"}}').ok).toBe(true);
  });

  it('rejects values that are not strings', () => {
    expect(parseInbound('{"type":"loadAssets","assets":{"knight":5}}').ok).toBe(false);
  });
});

describe('decodeAssets', () => {
  it('decodes valid base64 into bytes', () => {
    const r = decodeAssets({ knight: btoa('glTF') });
    expect(r.ok).toBe(true);
    if (r.ok) expect(new Uint8Array(r.assets.get('knight')!)).toEqual(new Uint8Array([103, 108, 84, 70]));
  });

  it('round-trips through decodeBase64', () => {
    expect(decodeBase64(btoa('abc')).byteLength).toBe(3);
  });

  it('rejects invalid ids and invalid base64', () => {
    const r = decodeAssets({ 'Bad Id': btoa('x'), good: '!!!not base64!!!' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.length).toBe(2);
  });
});

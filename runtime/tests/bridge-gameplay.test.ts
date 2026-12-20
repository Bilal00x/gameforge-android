import { describe, it, expect } from 'vitest';
import { parseInbound } from '../src/bridge.js';

describe('gameplay messages', () => {
  it('accepts loadGameplay with a payload', () => {
    expect(parseInbound('{"type":"loadGameplay","gameplay":{"version":1}}').ok).toBe(true);
  });

  it('rejects a loadGameplay message with an unknown field type', () => {
    expect(parseInbound('{"type":"loadGameplay"}').ok).toBe(true);
    expect(parseInbound('{"type":"loadGameplayX"}').ok).toBe(false);
  });
});

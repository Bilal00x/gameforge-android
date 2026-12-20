import { describe, it, expect } from 'vitest';
import { parseInbound } from '../src/bridge.js';

describe('animation messages', () => {
  it('accepts loadAnimations', () => {
    expect(parseInbound('{"type":"loadAnimations","animations":{"version":1}}').ok).toBe(true);
  });

  it('accepts setAnimationState', () => {
    expect(parseInbound('{"type":"setAnimationState","target":"door","state":"open"}').ok).toBe(true);
  });

  it('rejects setAnimationState without a state', () => {
    expect(parseInbound('{"type":"setAnimationState","target":"door"}').ok).toBe(false);
  });
});

describe('debug messages', () => {
  it('accepts setDebug with a boolean', () => {
    expect(parseInbound('{"type":"setDebug","enabled":true}').ok).toBe(true);
  });

  it('rejects setDebug without a boolean', () => {
    expect(parseInbound('{"type":"setDebug","enabled":"yes"}').ok).toBe(false);
  });
});

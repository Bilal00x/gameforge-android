import { describe, it, expect } from 'vitest';
import { parseInbound } from '../src/bridge.js';

describe('parseInbound', () => {
  it('accepts a valid input message', () => {
    const r = parseInbound('{"type":"input","x":0.5,"y":-1,"jump":true}');
    expect(r.ok).toBe(true);
  });

  it('accepts a loadScene message and keeps the scene payload unparsed', () => {
    const r = parseInbound('{"type":"loadScene","scene":{"version":1}}');
    expect(r.ok && r.message.type).toBe('loadScene');
  });

  it('rejects invalid JSON', () => {
    const r = parseInbound('{oops');
    expect(r).toMatchObject({ ok: false, error: 'message is not valid JSON' });
  });

  it('rejects an unknown message type', () => {
    expect(parseInbound('{"type":"shutdown"}').ok).toBe(false);
  });

  it('rejects joystick values outside [-1, 1]', () => {
    expect(parseInbound('{"type":"input","x":2,"y":0}').ok).toBe(false);
  });

  it('rejects an unknown quality tier', () => {
    expect(parseInbound('{"type":"setQuality","tier":"ultra"}').ok).toBe(false);
  });
});

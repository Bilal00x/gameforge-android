import { describe, it, expect } from 'vitest';
import { formatSse } from '../src/sse.js';

describe('formatSse', () => {
  it('writes one event with a single data line, escaping newlines', () => {
    expect(formatSse('delta', { text: 'a\nb' })).toBe('event: delta\ndata: {"text":"a\\nb"}\n\n');
  });
});

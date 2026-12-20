import { describe, it, expect } from 'vitest';
import { ChatRequestSchema, MAX_MESSAGE_CHARS, MAX_MESSAGES } from '../src/schemas.js';

describe('ChatRequestSchema', () => {
  it('accepts a conversation that starts and ends with the user', () => {
    const r = ChatRequestSchema.safeParse({
      messages: [
        { role: 'user', content: 'make a platformer' },
        { role: 'assistant', content: 'Sure.' },
        { role: 'user', content: 'faster please' },
      ],
    });
    expect(r.success).toBe(true);
  });

  it('rejects a conversation that ends with an assistant message', () => {
    const r = ChatRequestSchema.safeParse({
      messages: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }],
    });
    expect(r.success).toBe(false);
  });

  it('rejects a conversation that starts with an assistant message', () => {
    const r = ChatRequestSchema.safeParse({
      messages: [{ role: 'assistant', content: 'hello' }, { role: 'user', content: 'hi' }],
    });
    expect(r.success).toBe(false);
  });

  it('rejects empty, oversized, or too-long conversations', () => {
    expect(ChatRequestSchema.safeParse({ messages: [] }).success).toBe(false);
    expect(
      ChatRequestSchema.safeParse({ messages: [{ role: 'user', content: 'x'.repeat(MAX_MESSAGE_CHARS + 1) }] }).success,
    ).toBe(false);
    const tooMany = Array.from({ length: MAX_MESSAGES + 1 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: 'x',
    }));
    expect(ChatRequestSchema.safeParse({ messages: tooMany }).success).toBe(false);
  });
});

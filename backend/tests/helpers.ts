import type { Authenticator } from '../src/auth.js';
import type { ChatModel, ChatParams, ChatResult } from '../src/anthropic.js';

export const USER_ID = '11111111-1111-4111-8111-111111111111';
export const VALID_TOKEN = 'valid-token';

export const fakeAuth: Authenticator = {
  async verify(token) {
    return token === VALID_TOKEN ? { id: USER_ID, plan: 'free' } : null;
  },
};

export class FakeModel implements ChatModel {
  readonly calls: ChatParams[] = [];

  constructor(
    private readonly chunks: string[] = ['Hello', ' world'],
    private readonly usage = { inputTokens: 40, outputTokens: 10 },
  ) {}

  async stream(params: ChatParams, onText: (text: string) => void): Promise<ChatResult> {
    this.calls.push(params);
    for (const chunk of this.chunks) onText(chunk);
    return { ...this.usage, stopReason: 'end_turn' };
  }
}

export const testEnv = {
  NODE_ENV: 'test',
  AUTH_MODE: 'local',
  LOCAL_API_TOKEN: 'test-local-token-0123456789',
  ANTHROPIC_API_KEY: 'test-key',
  FREE_DAILY_TOKENS: '100',
  PRO_DAILY_TOKENS: '1000',
  RATE_LIMIT_PER_MINUTE: '20',
  IP_RATE_LIMIT_PER_MINUTE: '1000',
};

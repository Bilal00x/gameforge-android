import Anthropic from '@anthropic-ai/sdk';

export interface ChatParams {
  system: string;
  messages: Anthropic.MessageParam[];
  signal?: AbortSignal;
}

export interface ChatResult {
  inputTokens: number;
  outputTokens: number;
  stopReason: string | null;
}

/** The only surface the rest of the backend uses, so tests can swap in a fake. */
export interface ChatModel {
  stream(params: ChatParams, onText: (text: string) => void): Promise<ChatResult>;
}

export class AnthropicChatModel implements ChatModel {
  private readonly client: Anthropic;

  constructor(
    apiKey: string,
    private readonly model: string,
    private readonly maxTokens: number,
  ) {
    this.client = new Anthropic({ apiKey, maxRetries: 2, timeout: 120_000 });
  }

  async stream(
    { system, messages, signal }: ChatParams,
    onText: (text: string) => void,
  ): Promise<ChatResult> {
    const stream = this.client.messages.stream({
      model: this.model,
      max_tokens: this.maxTokens,
      system,
      messages,
    });

    const abort = (): void => stream.abort();
    if (signal) {
      if (signal.aborted) abort();
      else signal.addEventListener('abort', abort, { once: true });
    }

    stream.on('text', (text: string) => onText(text));

    try {
      const final = await stream.finalMessage();
      return {
        inputTokens: final.usage.input_tokens,
        outputTokens: final.usage.output_tokens,
        stopReason: final.stop_reason,
      };
    } finally {
      signal?.removeEventListener('abort', abort);
    }
  }
}

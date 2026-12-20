import { describe, it, expect } from 'vitest';
import { SYSTEM_PROMPT } from '../src/prompts/system.js';

describe('system prompt', () => {
  it('requires one JSON object as the only output', () => {
    expect(SYSTEM_PROMPT).toMatch(/ONE JSON object/);
  });

  it('names the three project files and the summary block', () => {
    for (const name of ['scene.json', 'animations.json', 'gameplay.json', '<project_summary>']) {
      expect(SYSTEM_PROMPT).toContain(name);
    }
  });

  it('documents every trigger action and effect type the runtime accepts', () => {
    for (const word of ['"win"', '"checkpoint"', '"animationState"', '"spin"', '"shake"', 'collectAll']) {
      expect(SYSTEM_PROMPT).toContain(word);
    }
  });

  it('keeps the escaped example as a valid JSON reply', () => {
    const example = SYSTEM_PROMPT.split('Reply:\n')[1]!.trim();
    expect(() => JSON.parse(example)).not.toThrow();
  });

  it('stays within a size that leaves room for the project in the context', () => {
    expect(SYSTEM_PROMPT.length).toBeLessThan(12_000);
  });
});

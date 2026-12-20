import { describe, it, expect } from 'vitest';
import { parseAiResponse, applyAiResponse, type Files } from '../src/index.js';

describe('reply contract', () => {
  it('parses the example reply from the system prompt and applies it', () => {
    const reply = JSON.stringify({
      explanation: 'ضاعفت سرعة اللاعب قليلاً.',
      files: [{ path: 'scene.json', edits: [{ search: '"playerSpeed": 6', replace: '"playerSpeed": 9' }] }],
      actions: [{ type: 'optimize', label: 'سرعة أعلى' }],
    });
    const parsed = parseAiResponse(reply);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const files: Files = { 'scene.json': '{\n  "physics": {\n    "playerSpeed": 6\n  }\n}' };
    const applied = applyAiResponse(files, parsed.value);
    expect(applied.ok && applied.files['scene.json']).toContain('"playerSpeed": 9');
  });
});

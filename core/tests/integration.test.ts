import { describe, it, expect } from 'vitest';
import { parseAiResponse, applyAiResponse, VersionHistory, type Files } from '../src/index.js';

/** The full path: model reply -> parse -> apply -> commit -> undo. */
describe('AI change pipeline', () => {
  it('applies a model reply, supports undo, and restores the original project', () => {
    const project: Files = {
      'player.js': 'const speed = 5;\n',
      'game.json': '{"title":"Demo"}',
    };
    const history = new VersionHistory(project);

    const reply = [
      'Here is the faster player:',
      '```json',
      JSON.stringify({
        explanation: 'Increased the player speed to 9.',
        files: [{ path: 'player.js', edits: [{ search: 'speed = 5', replace: 'speed = 9' }] }],
        actions: [{ type: 'optimize', label: 'Faster player' }],
      }),
      '```',
    ].join('\n');

    const parsed = parseAiResponse(reply);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const applied = applyAiResponse(history.current.files, parsed.value);
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;

    history.commit(applied.files, 'ai: faster player');
    expect(history.current.files['player.js']).toBe('const speed = 9;\n');

    history.undo();
    expect(history.current.files).toEqual(project);
  });
});

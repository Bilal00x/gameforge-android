import { describe, it, expect } from 'vitest';
import { parseAiResponse } from '../src/parse.js';

describe('parseAiResponse', () => {
  it('reads JSON wrapped in prose and a Markdown fence', () => {
    const raw =
      'Here is the update:\n```json\n{"explanation":"Added jump","files":[{"path":"player.js","content":"// jump"}],"actions":[{"type":"add_jump"}]}\n```\nEnjoy!';
    const result = parseAiResponse(raw);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.files).toHaveLength(1);
      expect(result.value.actions[0]!.type).toBe('add_jump');
    }
  });

  it('fills in empty files and actions when they are missing', () => {
    const result = parseAiResponse('{"explanation":"Just talking"}');
    expect(result).toMatchObject({ ok: true, value: { files: [], actions: [] } });
  });

  it('keeps code containing backticks exactly as written', () => {
    const content = 'const s = "```";\nconsole.log(s);';
    const raw = JSON.stringify({ explanation: 'x', files: [{ path: 'a.js', content }] });
    const result = parseAiResponse(raw);
    expect(result.ok && result.value.files[0]!.content).toBe(content);
  });

  it('rejects a reply with no JSON', () => {
    const result = parseAiResponse('Sorry, I cannot help with that.');
    expect(result).toMatchObject({ ok: false });
  });

  it('reports invalid JSON', () => {
    const result = parseAiResponse('{"explanation": }');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toMatch(/invalid JSON/);
  });

  it('rejects a file change that has both content and edits', () => {
    const raw = JSON.stringify({
      explanation: 'x',
      files: [{ path: 'a.js', content: 'x', edits: [{ search: 'a', replace: 'b' }] }],
    });
    expect(parseAiResponse(raw).ok).toBe(false);
  });

  it('rejects a file change that has neither content nor edits', () => {
    const raw = JSON.stringify({ explanation: 'x', files: [{ path: 'a.js' }] });
    expect(parseAiResponse(raw).ok).toBe(false);
  });

  it('rejects unsafe paths from the model', () => {
    const raw = JSON.stringify({ explanation: 'x', files: [{ path: '../secrets.js', content: 'x' }] });
    const result = parseAiResponse(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(' ')).toMatch(/path|folder|file name/);
  });

  it('rejects empty search strings in edits', () => {
    const raw = JSON.stringify({
      explanation: 'x',
      files: [{ path: 'a.js', edits: [{ search: '', replace: 'x' }] }],
    });
    expect(parseAiResponse(raw).ok).toBe(false);
  });
});

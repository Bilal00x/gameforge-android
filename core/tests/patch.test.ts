import { describe, it, expect } from 'vitest';
import { applyChange, applyAiResponse } from '../src/patch.js';
import type { AiResponse, Files } from '../src/types.js';

const base: Files = { 'player.js': 'const speed = 5;\nfunction move() {}\n' };

describe('applyChange', () => {
  it('creates a new file from content', () => {
    const r = applyChange(base, { path: 'enemy.js', content: '// enemy' });
    expect(r).toMatchObject({ ok: true });
    if (r.ok) expect(r.files['enemy.js']).toBe('// enemy');
  });

  it('overwrites an existing file with content', () => {
    const r = applyChange(base, { path: 'player.js', content: 'new' });
    if (r.ok) expect(r.files['player.js']).toBe('new');
  });

  it('applies a unique search-and-replace edit', () => {
    const r = applyChange(base, {
      path: 'player.js',
      edits: [{ search: 'speed = 5', replace: 'speed = 9' }],
    });
    expect(r.ok && r.files['player.js']).toBe('const speed = 9;\nfunction move() {}\n');
  });

  it('applies several edits to one file in order', () => {
    const r = applyChange(base, {
      path: 'player.js',
      edits: [
        { search: 'speed = 5', replace: 'speed = 9' },
        { search: 'speed = 9', replace: 'speed = 12' },
      ],
    });
    expect(r.ok && r.files['player.js']).toContain('speed = 12');
  });

  it('rejects an edit whose search text is missing', () => {
    const r = applyChange(base, { path: 'player.js', edits: [{ search: 'jump', replace: 'x' }] });
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.error).toMatch(/not found/);
  });

  it('rejects an ambiguous search that matches more than once', () => {
    const files: Files = { 'a.js': 'x = 1;\nx = 1;\n' };
    const r = applyChange(files, { path: 'a.js', edits: [{ search: 'x = 1;', replace: 'x = 2;' }] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/more than once/);
  });

  it('rejects an edit on a file that does not exist', () => {
    const r = applyChange(base, { path: 'missing.js', edits: [{ search: 'a', replace: 'b' }] });
    expect(r.ok).toBe(false);
  });

  it('inserts "$" patterns literally', () => {
    const r = applyChange(base, {
      path: 'player.js',
      edits: [{ search: 'function move() {}', replace: 'const price = "$&$1";' }],
    });
    expect(r.ok && r.files['player.js']).toContain('const price = "$&$1";');
  });

  it('never mutates the input files', () => {
    const snapshot = JSON.stringify(base);
    applyChange(base, { path: 'player.js', edits: [{ search: 'speed', replace: 'velocity' }] });
    expect(JSON.stringify(base)).toBe(snapshot);
  });
});

describe('applyAiResponse', () => {
  it('applies every change when all succeed', () => {
    const response: AiResponse = {
      explanation: 'two changes',
      files: [
        { path: 'player.js', edits: [{ search: 'speed = 5', replace: 'speed = 8' }] },
        { path: 'enemy.js', content: '// enemy' },
      ],
      actions: [],
    };
    const r = applyAiResponse(base, response);
    expect(r).toMatchObject({ ok: true, touched: ['player.js', 'enemy.js'] });
  });

  it('is atomic: one failing change leaves the project untouched', () => {
    const response: AiResponse = {
      explanation: 'partly broken',
      files: [
        { path: 'enemy.js', content: '// enemy' },
        { path: 'player.js', edits: [{ search: 'no such text', replace: 'x' }] },
      ],
      actions: [],
    };
    const r = applyAiResponse(base, response);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toHaveLength(1);
    expect(base).toEqual({ 'player.js': 'const speed = 5;\nfunction move() {}\n' });
  });
});

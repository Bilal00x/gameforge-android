import { describe, it, expect } from 'vitest';
import { VersionHistory } from '../src/versions.js';

const v = (n: number) => ({ 'a.js': `version ${n}` });

describe('VersionHistory', () => {
  it('starts with the initial version as current', () => {
    const h = new VersionHistory(v(0));
    expect(h.current.label).toBe('initial');
    expect(h.current.files).toEqual(v(0));
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
  });

  it('commits and moves to the new version', () => {
    const h = new VersionHistory(v(0));
    h.commit(v(1), 'ai: add jump');
    expect(h.current.files).toEqual(v(1));
    expect(h.canUndo).toBe(true);
  });

  it('undoes and redoes along the history', () => {
    const h = new VersionHistory(v(0));
    h.commit(v(1), 'one');
    h.commit(v(2), 'two');
    expect(h.undo()?.files).toEqual(v(1));
    expect(h.undo()?.files).toEqual(v(0));
    expect(h.undo()).toBeNull();
    expect(h.redo()?.files).toEqual(v(1));
    expect(h.redo()?.files).toEqual(v(2));
    expect(h.redo()).toBeNull();
  });

  it('keeps every version when a new commit follows an undo', () => {
    const h = new VersionHistory(v(0));
    h.commit(v(1), 'one');
    h.commit(v(2), 'two');
    h.undo();
    h.commit(v(3), 'three');
    expect(h.list()).toHaveLength(4);
    expect(h.canRedo).toBe(false);
    expect(h.list().map((x) => x.files['a.js'])).toEqual([
      'version 0',
      'version 1',
      'version 2',
      'version 3',
    ]);
  });

  it('restores an old version as a new version without deleting anything', () => {
    const h = new VersionHistory(v(0));
    const first = h.commit(v(1), 'one');
    h.commit(v(2), 'two');
    const restored = h.restore(first.id);
    expect(restored.files).toEqual(v(1));
    expect(restored.label).toBe(`restore v${first.id}`);
    expect(h.list()).toHaveLength(4);
  });

  it('throws when restoring an unknown version', () => {
    const h = new VersionHistory(v(0));
    expect(() => h.restore(999)).toThrow(/no version/);
  });

  it('stores copies, so later changes to the input do not affect history', () => {
    const files: Record<string, string> = { 'a.js': 'before' };
    const h = new VersionHistory(files);
    files['a.js'] = 'after';
    expect(h.current.files['a.js']).toBe('before');
  });
});

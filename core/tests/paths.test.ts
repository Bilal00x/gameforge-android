import { describe, it, expect } from 'vitest';
import { validatePath } from '../src/paths.js';

describe('validatePath', () => {
  it.each(['scene.js', 'levels/level1.json', 'a/b/c/d.txt', 'my_file-2.js'])('accepts %s', (p) => {
    expect(validatePath(p)).toBeNull();
  });

  it.each([
    ['../secrets.js', 'parent traversal'],
    ['/etc/passwd.js', 'absolute path'],
    ['a\\b.js', 'backslash'],
    ['player.exe', 'disallowed extension'],
    ['noextension', 'missing extension'],
    ['a/b/c/d/e.js', 'too deep'],
    ['bad name.js', 'space in name'],
    ['x'.repeat(130) + '.js', 'too long'],
  ])('rejects %s (%s)', (p) => {
    expect(validatePath(p)).not.toBeNull();
  });
});

import { LIMITS } from './types.js';

const ALLOWED_EXTENSIONS: readonly string[] = ['.js', '.json', '.txt'];
const SEGMENT = /^[A-Za-z0-9_-]+$/;

/** Returns an error message for an unsafe or unsupported path, or null when the path is valid. */
export function validatePath(path: string): string | null {
  if (path.length === 0 || path.length > LIMITS.maxPathLength) {
    return `path must be 1-${LIMITS.maxPathLength} characters`;
  }
  if (path.startsWith('/') || path.includes('\\') || path.includes('\0')) {
    return 'path must be relative and use forward slashes';
  }

  const parts = path.split('/');
  if (parts.length > LIMITS.maxPathDepth) {
    return `path depth must be at most ${LIMITS.maxPathDepth}`;
  }

  for (const folder of parts.slice(0, -1)) {
    if (!SEGMENT.test(folder)) return `invalid folder name "${folder}"`;
  }

  const file = parts[parts.length - 1]!;
  const dot = file.lastIndexOf('.');
  const base = dot > 0 ? file.slice(0, dot) : file;
  const ext = dot > 0 ? file.slice(dot) : '';

  if (!SEGMENT.test(base)) return `invalid file name "${file}"`;
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return `extension must be one of ${ALLOWED_EXTENSIONS.join(', ')}`;
  }
  return null;
}

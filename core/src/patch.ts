import { validatePath } from './paths.js';
import { LIMITS, type AiResponse, type Files, type FileChange } from './types.js';

export type ChangeResult = { ok: true; files: Files } | { ok: false; error: string };
export type PatchResult = { ok: true; files: Files; touched: string[] } | { ok: false; errors: string[] };

function fail(path: string, message: string): ChangeResult {
  return { ok: false, error: `${path}: ${message}` };
}

/** Applies one file change and returns new files. The input object is never modified. */
export function applyChange(files: Files, change: FileChange): ChangeResult {
  const pathError = validatePath(change.path);
  if (pathError) return fail(change.path, pathError);

  if (change.content !== undefined) {
    if (change.content.length > LIMITS.maxFileChars) {
      return fail(change.path, `content exceeds ${LIMITS.maxFileChars} characters`);
    }
    return { ok: true, files: { ...files, [change.path]: change.content } };
  }

  const base: string | undefined = files[change.path];
  if (base === undefined) {
    return fail(change.path, 'cannot edit a file that does not exist; send "content" to create it');
  }

  let text = base;
  const edits = change.edits ?? [];
  for (const [index, edit] of edits.entries()) {
    const first = text.indexOf(edit.search);
    if (first === -1) return fail(change.path, `edit ${index + 1}: search text not found`);

    // Look for any second match, including overlapping ones, so the edit is unambiguous.
    if (text.indexOf(edit.search, first + 1) !== -1) {
      return fail(change.path, `edit ${index + 1}: search text matches more than once`);
    }

    // Slicing (rather than String.replace) keeps "$" in the replacement text literal.
    text = text.slice(0, first) + edit.replace + text.slice(first + edit.search.length);
  }

  if (text.length > LIMITS.maxFileChars) {
    return fail(change.path, `file exceeds ${LIMITS.maxFileChars} characters after edits`);
  }
  return { ok: true, files: { ...files, [change.path]: text } };
}

/**
 * Applies a whole AI response atomically. If any change fails, nothing is applied
 * and every error is returned, so the project never ends up half-updated.
 */
export function applyAiResponse(files: Files, response: AiResponse): PatchResult {
  let current: Files = files;
  const touched: string[] = [];
  const errors: string[] = [];

  for (const change of response.files) {
    const result = applyChange(current, change);
    if (result.ok) {
      current = result.files;
      touched.push(change.path);
    } else {
      errors.push(result.error);
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, files: current, touched: [...new Set(touched)] };
}

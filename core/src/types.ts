/** Project files: path -> content. Paths are relative, such as "scene.js" or "levels/level1.json". */
export type Files = Readonly<Record<string, string>>;

export interface Edit {
  /** Text that must appear exactly once in the file. */
  search: string;
  replace: string;
}

/** A change to one file: either full content (create or overwrite) or a list of edits. */
export interface FileChange {
  path: string;
  content?: string;
  edits?: Edit[];
}

export interface AiAction {
  type: string;
  label?: string;
}

/** The structured answer the AI must return. This contract is the same one the app enforces. */
export interface AiResponse {
  explanation: string;
  files: FileChange[];
  actions: AiAction[];
}

export const LIMITS = {
  maxFiles: 20,
  maxFileChars: 200_000,
  maxPathLength: 120,
  maxPathDepth: 4,
  maxExplanationChars: 4000,
  maxEditsPerFile: 50,
} as const;

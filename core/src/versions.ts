import type { Files } from './types.js';

export interface Version {
  id: number;
  label: string;
  files: Files;
  createdAt: number;
}

/**
 * Linear, non-destructive history. Every version stays in the list, even after undo.
 * Undo and redo move a cursor. A new commit after an undo adds a version at the end,
 * so no version is lost. Restoring an old version creates a new version with its files.
 */
export class VersionHistory {
  private readonly versions: Version[] = [];
  private cursor = 0;
  private nextId = 1;

  constructor(initial: Files, private readonly now: () => number = Date.now) {
    this.versions.push(this.make(initial, 'initial'));
  }

  private make(files: Files, label: string): Version {
    return { id: this.nextId++, label, files: { ...files }, createdAt: this.now() };
  }

  get current(): Version {
    return this.versions[this.cursor]!;
  }

  get canUndo(): boolean {
    return this.cursor > 0;
  }

  get canRedo(): boolean {
    return this.cursor < this.versions.length - 1;
  }

  list(): readonly Version[] {
    return this.versions;
  }

  commit(files: Files, label: string): Version {
    const version = this.make(files, label);
    this.versions.push(version);
    this.cursor = this.versions.length - 1;
    return version;
  }

  undo(): Version | null {
    if (!this.canUndo) return null;
    this.cursor -= 1;
    return this.current;
  }

  redo(): Version | null {
    if (!this.canRedo) return null;
    this.cursor += 1;
    return this.current;
  }

  restore(id: number): Version {
    const source = this.versions.find((v) => v.id === id);
    if (!source) throw new Error(`no version with id ${id}`);
    return this.commit(source.files, `restore v${id}`);
  }
}

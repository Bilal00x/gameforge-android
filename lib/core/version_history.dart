class VersionEntry {
  final int id;
  final String label;
  final Map<String, String> files;
  final int createdAt;

  const VersionEntry({
    required this.id,
    required this.label,
    required this.files,
    required this.createdAt,
  });

  Map<String, dynamic> toJson() => {
        'id': id,
        'label': label,
        'files': files,
        'createdAt': createdAt,
      };

  factory VersionEntry.fromJson(Map<String, dynamic> json) => VersionEntry(
        id: json['id'] as int,
        label: json['label'] as String,
        files: Map<String, String>.from(json['files'] as Map),
        createdAt: json['createdAt'] as int,
      );
}

/// Linear, non-destructive history. Every version is kept, even after undo.
/// Restoring an old version creates a new version with its files.
class VersionHistory {
  final List<VersionEntry> versions;
  int _cursor;
  int _nextId;

  VersionHistory._(this.versions, this._cursor, this._nextId);

  factory VersionHistory.initial(Map<String, String> files) {
    final now = DateTime.now().millisecondsSinceEpoch;
    return VersionHistory._(
      [VersionEntry(id: 1, label: 'initial', files: Map.of(files), createdAt: now)],
      0,
      2,
    );
  }

  factory VersionHistory.fromJson(Map<String, dynamic> json) {
    final list = (json['versions'] as List)
        .map((e) => VersionEntry.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList();
    return VersionHistory._(list, json['cursor'] as int, json['nextId'] as int);
  }

  Map<String, dynamic> toJson() => {
        'versions': versions.map((v) => v.toJson()).toList(),
        'cursor': _cursor,
        'nextId': _nextId,
      };

  VersionEntry get current => versions[_cursor];

  bool get canUndo => _cursor > 0;

  bool get canRedo => _cursor < versions.length - 1;

  VersionEntry commit(Map<String, String> files, String label) {
    final version = VersionEntry(
      id: _nextId++,
      label: label,
      files: Map.of(files),
      createdAt: DateTime.now().millisecondsSinceEpoch,
    );
    versions.add(version);
    _cursor = versions.length - 1;
    return version;
  }

  VersionEntry? undo() {
    if (!canUndo) return null;
    _cursor--;
    return current;
  }

  VersionEntry? redo() {
    if (!canRedo) return null;
    _cursor++;
    return current;
  }

  VersionEntry restore(int id) {
    final source = versions.firstWhere(
      (v) => v.id == id,
      orElse: () => throw ArgumentError('no version with id $id'),
    );
    return commit(source.files, 'restore v$id');
  }
}

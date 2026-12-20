import 'dart:convert';

/// Same rules as the TypeScript core (@gameforge/core). Keep the two in sync.
const int maxFiles = 20;
const int maxFileChars = 200000;
const int maxExplanationChars = 4000;
const int maxEdits = 50;
const List<String> allowedExtensions = ['.js', '.json', '.txt'];

class Edit {
  final String search;
  final String replace;

  const Edit(this.search, this.replace);
}

class FileChange {
  final String path;
  final String? content;
  final List<Edit>? edits;

  const FileChange({required this.path, this.content, this.edits});
}

class AiAction {
  final String type;
  final String? label;

  const AiAction(this.type, this.label);
}

class AiResponse {
  final String explanation;
  final List<FileChange> files;
  final List<AiAction> actions;

  const AiResponse({required this.explanation, required this.files, required this.actions});
}

class ParseResult {
  final AiResponse? value;
  final List<String> errors;

  const ParseResult._(this.value, this.errors);

  factory ParseResult.success(AiResponse value) => ParseResult._(value, const []);

  factory ParseResult.failure(List<String> errors) => ParseResult._(null, errors);

  bool get ok => value != null;
}

final RegExp _segment = RegExp(r'^[A-Za-z0-9_-]+$');

/// Returns an error message for an unsafe or unsupported path, or null when the path is valid.
String? validatePath(String path) {
  if (path.isEmpty || path.length > 120) return 'path must be 1-120 characters';
  if (path.startsWith('/') || path.contains('\\') || path.contains('\u0000')) {
    return 'path must be relative and use forward slashes';
  }
  final parts = path.split('/');
  if (parts.length > 4) return 'path depth must be at most 4';
  for (final folder in parts.sublist(0, parts.length - 1)) {
    if (!_segment.hasMatch(folder)) return 'invalid folder name "$folder"';
  }
  final file = parts.last;
  final dot = file.lastIndexOf('.');
  final base = dot > 0 ? file.substring(0, dot) : file;
  final ext = dot > 0 ? file.substring(dot) : '';
  if (!_segment.hasMatch(base)) return 'invalid file name "$file"';
  if (!allowedExtensions.contains(ext)) {
    return 'extension must be one of ${allowedExtensions.join(', ')}';
  }
  return null;
}

/// Reads the JSON object inside a model reply, ignoring surrounding prose and code fences.
ParseResult parseAiResponse(String raw) {
  final start = raw.indexOf('{');
  final end = raw.lastIndexOf('}');
  if (start == -1 || end <= start) {
    return ParseResult.failure(['no JSON object found in the response']);
  }

  Object? data;
  try {
    data = jsonDecode(raw.substring(start, end + 1));
  } on FormatException catch (e) {
    return ParseResult.failure(['invalid JSON: ${e.message}']);
  }
  if (data is! Map<String, dynamic>) {
    return ParseResult.failure(['response must be a JSON object']);
  }

  final errors = <String>[];

  final explanation = data['explanation'];
  if (explanation is! String) {
    errors.add('explanation: must be a string');
  } else if (explanation.length > maxExplanationChars) {
    errors.add('explanation: too long');
  }

  final files = <FileChange>[];
  final rawFiles = data['files'] ?? <Object?>[];
  if (rawFiles is! List) {
    errors.add('files: must be a list');
  } else if (rawFiles.length > maxFiles) {
    errors.add('files: at most $maxFiles');
  } else {
    for (var i = 0; i < rawFiles.length; i++) {
      final change = _parseChange(rawFiles[i], i, errors);
      if (change != null) files.add(change);
    }
  }

  final actions = <AiAction>[];
  final rawActions = data['actions'] ?? <Object?>[];
  if (rawActions is! List) {
    errors.add('actions: must be a list');
  } else {
    for (final item in rawActions) {
      final type = item is Map<String, dynamic> ? item['type'] : null;
      if (type is String && type.isNotEmpty && type.length <= 40) {
        final label = item is Map<String, dynamic> ? item['label'] : null;
        actions.add(AiAction(type, label is String ? label : null));
      } else {
        errors.add('actions: each action needs a type of 1-40 characters');
      }
    }
  }

  if (errors.isNotEmpty || explanation is! String) {
    return ParseResult.failure(errors.isEmpty ? ['explanation missing'] : errors);
  }
  return ParseResult.success(AiResponse(explanation: explanation, files: files, actions: actions));
}

FileChange? _parseChange(Object? item, int index, List<String> errors) {
  final where = 'files[$index]';
  if (item is! Map<String, dynamic>) {
    errors.add('$where: must be an object');
    return null;
  }
  final path = item['path'];
  if (path is! String) {
    errors.add('$where.path: must be a string');
    return null;
  }
  final pathError = validatePath(path);
  if (pathError != null) {
    errors.add('$where.path: $pathError');
    return null;
  }

  final content = item['content'];
  final rawEdits = item['edits'];
  if ((content == null) == (rawEdits == null)) {
    errors.add('$where: provide exactly one of "content" or "edits"');
    return null;
  }

  if (content != null) {
    if (content is! String || content.length > maxFileChars) {
      errors.add('$where.content: must be text under $maxFileChars characters');
      return null;
    }
    return FileChange(path: path, content: content);
  }

  if (rawEdits is! List || rawEdits.isEmpty || rawEdits.length > maxEdits) {
    errors.add('$where.edits: must be a list of 1-$maxEdits items');
    return null;
  }
  final edits = <Edit>[];
  for (final edit in rawEdits) {
    final search = edit is Map<String, dynamic> ? edit['search'] : null;
    final replace = edit is Map<String, dynamic> ? edit['replace'] : null;
    if (search is! String || search.isEmpty || replace is! String) {
      errors.add('$where.edits: each edit needs search (text) and replace (text)');
      return null;
    }
    edits.add(Edit(search, replace));
  }
  return FileChange(path: path, edits: edits);
}

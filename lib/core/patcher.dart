import 'ai_contract.dart';

class PatchOutcome {
  final Map<String, String>? files;
  final List<String> errors;

  const PatchOutcome._(this.files, this.errors);

  factory PatchOutcome.success(Map<String, String> files) => PatchOutcome._(files, const []);

  factory PatchOutcome.failure(List<String> errors) => PatchOutcome._(null, errors);

  bool get ok => files != null;
}

/// Applies a whole AI response atomically. If any change fails, nothing is applied.
/// The input map is never modified.
PatchOutcome applyAiResponse(Map<String, String> files, AiResponse response) {
  final current = Map<String, String>.from(files);
  final errors = <String>[];
  for (final change in response.files) {
    final error = _applyOne(current, change);
    if (error != null) errors.add(error);
  }
  if (errors.isNotEmpty) return PatchOutcome.failure(errors);
  return PatchOutcome.success(current);
}

String? _applyOne(Map<String, String> files, FileChange change) {
  final pathError = validatePath(change.path);
  if (pathError != null) return '${change.path}: $pathError';

  final content = change.content;
  if (content != null) {
    if (content.length > maxFileChars) return '${change.path}: content too large';
    files[change.path] = content;
    return null;
  }

  final base = files[change.path];
  if (base == null) {
    return '${change.path}: cannot edit a file that does not exist; send "content" to create it';
  }

  var text = base;
  final edits = change.edits ?? const <Edit>[];
  for (var i = 0; i < edits.length; i++) {
    final edit = edits[i];
    final first = text.indexOf(edit.search);
    if (first == -1) return '${change.path}: edit ${i + 1}: search text not found';
    if (text.indexOf(edit.search, first + 1) != -1) {
      return '${change.path}: edit ${i + 1}: search text matches more than once';
    }
    text = text.substring(0, first) + edit.replace + text.substring(first + edit.search.length);
  }

  if (text.length > maxFileChars) return '${change.path}: file too large after edits';
  files[change.path] = text;
  return null;
}

import 'package:flutter_test/flutter_test.dart';
import 'package:gameforge/core/version_history.dart';

void main() {
  Map<String, String> v(int n) => {'a.js': 'version $n'};

  test('undo and redo move along the history', () {
    final h = VersionHistory.initial(v(0));
    h.commit(v(1), 'one');
    h.commit(v(2), 'two');
    expect(h.undo()!.files, v(1));
    expect(h.undo()!.files, v(0));
    expect(h.undo(), isNull);
    expect(h.redo()!.files, v(1));
  });

  test('a commit after undo keeps every version', () {
    final h = VersionHistory.initial(v(0));
    h.commit(v(1), 'one');
    h.undo();
    h.commit(v(2), 'two');
    expect(h.versions.length, 3);
    expect(h.canRedo, isFalse);
  });

  test('restore creates a new version and keeps the old ones', () {
    final h = VersionHistory.initial(v(0));
    final first = h.commit(v(1), 'one');
    h.commit(v(2), 'two');
    final restored = h.restore(first.id);
    expect(restored.files, v(1));
    expect(h.versions.length, 4);
  });

  test('survives a JSON round trip', () {
    final h = VersionHistory.initial(v(0));
    h.commit(v(1), 'one');
    final copy = VersionHistory.fromJson(h.toJson());
    expect(copy.current.files, v(1));
    expect(copy.versions.length, 2);
  });
}

import 'package:flutter_test/flutter_test.dart';
import 'package:gameforge/core/ai_contract.dart';
import 'package:gameforge/core/patcher.dart';

void main() {
  const base = {'player.js': 'const speed = 5;\n'};

  AiResponse reply(List<FileChange> files) =>
      AiResponse(explanation: 'x', files: files, actions: const []);

  test('applies a unique edit', () {
    final outcome = applyAiResponse(
      base,
      reply([
        const FileChange(path: 'player.js', edits: [Edit('speed = 5', 'speed = 9')]),
      ]),
    );
    expect(outcome.ok, isTrue);
    expect(outcome.files!['player.js'], 'const speed = 9;\n');
  });

  test('rejects an ambiguous edit', () {
    final outcome = applyAiResponse(
      {'a.js': 'x;\nx;\n'},
      reply([
        const FileChange(path: 'a.js', edits: [Edit('x;', 'y;')]),
      ]),
    );
    expect(outcome.ok, isFalse);
  });

  test('is atomic: one failure applies nothing', () {
    final outcome = applyAiResponse(
      base,
      reply([
        const FileChange(path: 'enemy.js', content: '// enemy'),
        const FileChange(path: 'player.js', edits: [Edit('missing', 'x')]),
      ]),
    );
    expect(outcome.ok, isFalse);
    expect(base, {'player.js': 'const speed = 5;\n'});
  });

  test('keeps dollar signs in replacements literal', () {
    final outcome = applyAiResponse(
      base,
      reply([
        const FileChange(path: 'player.js', edits: [Edit('speed = 5', r'speed = $&')]),
      ]),
    );
    expect(outcome.files!['player.js'], r'const speed = $&;' '\n');
  });
}

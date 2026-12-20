import 'package:flutter_test/flutter_test.dart';
import 'package:gameforge/core/ai_contract.dart';

void main() {
  test('reads JSON wrapped in prose and a code fence', () {
    const raw = 'Here:\n```json\n{"explanation":"Added jump","files":[{"path":"player.js","content":"// jump"}]}\n```';
    final result = parseAiResponse(raw);
    expect(result.ok, isTrue);
    expect(result.value!.files.single.path, 'player.js');
    expect(result.value!.actions, isEmpty);
  });

  test('rejects a reply with no JSON', () {
    expect(parseAiResponse('Sorry, no.').ok, isFalse);
  });

  test('rejects a change with both content and edits', () {
    const raw = '{"explanation":"x","files":[{"path":"a.js","content":"x","edits":[{"search":"a","replace":"b"}]}]}';
    expect(parseAiResponse(raw).ok, isFalse);
  });

  test('rejects unsafe paths', () {
    expect(validatePath('../secrets.js'), isNotNull);
    expect(validatePath('/abs.js'), isNotNull);
    expect(validatePath('player.exe'), isNotNull);
    expect(validatePath('levels/level1.json'), isNull);
  });
}

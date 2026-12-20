import 'package:flutter_test/flutter_test.dart';
import 'package:gameforge/core/ai_contract.dart';
import 'package:gameforge/core/patcher.dart';

void main() {
  test('parses the example reply from the system prompt and applies it', () {
    const reply = '{"explanation":"ضاعفت سرعة اللاعب قليلاً.","files":[{"path":"scene.json","edits":[{"search":"\\"playerSpeed\\": 6","replace":"\\"playerSpeed\\": 9"}]}],"actions":[{"type":"optimize","label":"سرعة أعلى"}]}';
    final parsed = parseAiResponse(reply);
    expect(parsed.ok, isTrue, reason: parsed.errors.join('; '));

    final outcome = applyAiResponse(
      {'scene.json': '{\n  "physics": {\n    "playerSpeed": 6\n  }\n}'},
      parsed.value!,
    );
    expect(outcome.ok, isTrue);
    expect(outcome.files!['scene.json'], contains('"playerSpeed": 9'));
  });
}

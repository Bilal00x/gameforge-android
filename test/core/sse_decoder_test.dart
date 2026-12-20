import 'package:flutter_test/flutter_test.dart';
import 'package:gameforge/core/sse_decoder.dart';

void main() {
  test('decodes an event with its data', () {
    final d = SseDecoder();
    expect(d.addLine('event: delta'), isNull);
    expect(d.addLine('data: {"text":"hi"}'), isNull);
    final e = d.addLine('');
    expect(e?.event, 'delta');
    expect(e?.data, '{"text":"hi"}');
  });

  test('joins multi-line data with newlines', () {
    final d = SseDecoder();
    d.addLine('event: x');
    d.addLine('data: one');
    d.addLine('data: two');
    expect(d.addLine('')?.data, 'one\ntwo');
  });

  test('ignores comments and empty frames', () {
    final d = SseDecoder();
    expect(d.addLine(': keep-alive'), isNull);
    expect(d.addLine(''), isNull);
  });
}

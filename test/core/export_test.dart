import 'package:flutter_test/flutter_test.dart';
import 'package:gameforge/core/storage.dart';

void main() {
  test('turns file names into valid asset ids', () {
    expect(assetIdFromName('Hero Knight.glb'), 'hero_knight');
    expect(assetIdFromName('!!!.glb'), 'model');
    expect(assetIdFromName('a' * 50 + '.glb').length, 30);
  });

  test('builds a standalone page that carries the project before the runtime starts', () {
    const runtime = '<html><head><title>x</title></head><body></body></html>';
    final html = buildStandaloneHtml(runtime, {
      'scene': {'version': 1},
      'note': '</script><b>',
    });
    expect(html, contains('window.__GAMEFORGE_PROJECT__='));
    expect(html.indexOf('window.__GAMEFORGE_PROJECT__') < html.indexOf('</head>'), isTrue);
    expect(html, isNot(contains('</script><b>')));
    expect(html, contains(r'\u003c/script>'));
  });

  test('rejects a runtime page without a head', () {
    expect(() => buildStandaloneHtml('<html></html>', {}), throwsStateError);
  });
}

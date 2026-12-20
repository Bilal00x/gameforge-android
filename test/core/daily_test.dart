import 'package:flutter_test/flutter_test.dart';
import 'package:gameforge/core/daily.dart';

void main() {
  test('starts at zero on the first day of the year', () {
    expect(dailyIndex(DateTime(2026, 1, 1, 9), 5), 0);
  });

  test('moves to the next template each day and wraps around', () {
    expect(dailyIndex(DateTime(2026, 1, 2), 5), 1);
    expect(dailyIndex(DateTime(2026, 1, 6), 5), 0);
  });

  test('gives the same index for any time on the same day', () {
    expect(dailyIndex(DateTime(2026, 3, 10, 0, 5), 5), dailyIndex(DateTime(2026, 3, 10, 23, 55), 5));
  });
}

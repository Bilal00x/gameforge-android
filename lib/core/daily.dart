/// Picks an index that changes once a day. The same day gives the same index on every device.
int dailyIndex(DateTime now, int count) {
  if (count <= 0) throw ArgumentError('count must be positive');
  final start = DateTime(now.year, 1, 1);
  return now.difference(start).inDays % count;
}

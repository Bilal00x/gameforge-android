import 'dart:async';

class SseEvent {
  final String event;
  final String data;

  const SseEvent(this.event, this.data);
}

/// Turns Server-Sent Event lines into events. Feed it one line at a time.
class SseDecoder {
  String _event = 'message';
  final StringBuffer _data = StringBuffer();
  bool _hasData = false;

  SseEvent? addLine(String line) {
    if (line.isEmpty) {
      if (!_hasData) {
        _event = 'message';
        return null;
      }
      final event = SseEvent(_event, _data.toString());
      _event = 'message';
      _data.clear();
      _hasData = false;
      return event;
    }
    if (line.startsWith(':')) return null;

    final colon = line.indexOf(':');
    final field = colon == -1 ? line : line.substring(0, colon);
    var value = colon == -1 ? '' : line.substring(colon + 1);
    if (value.startsWith(' ')) value = value.substring(1);

    if (field == 'event') {
      _event = value;
    } else if (field == 'data') {
      if (_hasData) _data.write('\n');
      _data.write(value);
      _hasData = true;
    }
    return null;
  }
}

Stream<SseEvent> decodeSse(Stream<String> lines) async* {
  final decoder = SseDecoder();
  await for (final line in lines) {
    final event = decoder.addLine(line);
    if (event != null) yield event;
  }
}

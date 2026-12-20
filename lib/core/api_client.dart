import 'dart:convert';

import 'package:http/http.dart' as http;

import 'sse_decoder.dart';

class ApiException implements Exception {
  final String message;

  ApiException(this.message);

  @override
  String toString() => message;
}

/// Talks to the local proxy. Every request except /health needs the local token.
class ApiClient {
  ApiClient({required this.baseUrl, required this.token, http.Client? client})
      : _client = client ?? http.Client();

  final String baseUrl;
  final String token;
  final http.Client _client;

  Map<String, String> get _auth => {'Authorization': 'Bearer $token'};

  Future<bool> health() async {
    try {
      final response = await _client
          .get(Uri.parse('$baseUrl/health'))
          .timeout(const Duration(seconds: 5));
      return response.statusCode == 200;
    } catch (_) {
      return false;
    }
  }

  Future<Map<String, dynamic>> usage() async {
    final response = await _client
        .get(Uri.parse('$baseUrl/v1/usage'), headers: _auth)
        .timeout(const Duration(seconds: 10));
    if (response.statusCode != 200) {
      throw ApiException(_errorMessage(response.statusCode, response.body));
    }
    return Map<String, dynamic>.from(jsonDecode(response.body) as Map);
  }

  /// Streams the reply as SSE events: start, delta, done, or error.
  Stream<SseEvent> chat({required List<Map<String, String>> messages, String? projectSummary}) async* {
    final request = http.Request('POST', Uri.parse('$baseUrl/v1/chat/stream'));
    request.headers.addAll({..._auth, 'Content-Type': 'application/json'});
    request.body = jsonEncode({
      'messages': messages,
      if (projectSummary != null) 'projectSummary': projectSummary,
    });

    final response = await _client.send(request);
    if (response.statusCode != 200) {
      final body = await response.stream.bytesToString();
      throw ApiException(_errorMessage(response.statusCode, body));
    }

    final lines = response.stream.transform(utf8.decoder).transform(const LineSplitter());
    yield* decodeSse(lines);
  }

  String _errorMessage(int status, String body) {
    try {
      final json = jsonDecode(body) as Map<String, dynamic>;
      final error = json['error'];
      if (error is Map && error['message'] is String) return error['message'] as String;
    } catch (_) {}
    return 'خطأ $status';
  }
}

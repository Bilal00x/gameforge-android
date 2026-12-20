import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../../core/config.dart';

/// Shows the 3D runtime served by the local proxy and exchanges JSON messages with it.
class PreviewView extends StatefulWidget {
  const PreviewView({super.key, required this.onMessage});

  final void Function(Map<String, dynamic> message) onMessage;

  @override
  State<PreviewView> createState() => PreviewViewState();
}

class PreviewViewState extends State<PreviewView> {
  late final WebViewController _controller;

  @override
  void initState() {
    super.initState();
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(const Color(0xFF0B0D14))
      ..addJavaScriptChannel(
        'GameForge',
        onMessageReceived: (JavaScriptMessage message) {
          try {
            final decoded = jsonDecode(message.message);
            if (decoded is Map) {
              widget.onMessage(Map<String, dynamic>.from(decoded));
            }
          } catch (_) {
            // Ignore malformed messages from the page.
          }
        },
      )
      ..loadRequest(Uri.parse('$proxyBaseUrl/runtime'));
  }

  /// Sends one message to the runtime. The JSON is passed as a JS string literal, so it is never executed as code.
  void send(Map<String, dynamic> message) {
    final json = jsonEncode(message);
    _controller.runJavaScript('window.gameforge && window.gameforge.receive(${jsonEncode(json)});');
  }

  @override
  Widget build(BuildContext context) {
    return WebViewWidget(controller: _controller);
  }
}

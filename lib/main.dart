import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;

/// Set this to your deployed proxy URL (for example https://gameforge-proxy.fly.dev).
const String proxyBaseUrl = 'https://YOUR-PROXY-URL';

void main() {
  runApp(const GameForgeApp());
}

class GameForgeApp extends StatelessWidget {
  const GameForgeApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'GameForge AI',
      debugShowCheckedModeBanner: false,
      themeMode: ThemeMode.dark,
      darkTheme: ThemeData.dark(useMaterial3: true),
      home: const HomePage(),
    );
  }
}

class HomePage extends StatefulWidget {
  const HomePage({super.key});

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  String _status = 'اضغط الزر لاختبار الاتصال بالخادم';
  bool _loading = false;

  Future<void> _checkServer() async {
    setState(() {
      _loading = true;
      _status = 'جارٍ الاتصال...';
    });

    try {
      final response = await http
          .get(Uri.parse('$proxyBaseUrl/health'))
          .timeout(const Duration(seconds: 10));

      final message = response.statusCode == 200
          ? 'الخادم يعمل: ${jsonDecode(response.body)['status']}'
          : 'الخادم أعاد الخطأ ${response.statusCode}';
      setState(() => _status = message);
    } catch (_) {
      setState(() => _status = 'تعذّر الاتصال بالخادم');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        appBar: AppBar(title: const Text('GameForge AI')),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.sports_esports, size: 88),
                const SizedBox(height: 16),
                const Text(
                  'مرحباً بك في GameForge AI',
                  style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold),
                ),
                const SizedBox(height: 12),
                Text(_status, textAlign: TextAlign.center),
                const SizedBox(height: 24),
                FilledButton(
                  onPressed: _loading ? null : _checkServer,
                  child: const Text('اختبار الاتصال'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

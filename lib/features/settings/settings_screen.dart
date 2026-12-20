import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../core/config.dart';
import '../../core/settings_store.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  final _store = SettingsStore();
  final _token = TextEditingController();
  String _status = '';

  @override
  void initState() {
    super.initState();
    _store.loadToken().then((value) {
      if (mounted) _token.text = value;
    });
  }

  @override
  void dispose() {
    _token.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    await _store.saveToken(_token.text);
    if (mounted) setState(() => _status = 'تم الحفظ');
  }

  Future<void> _test() async {
    setState(() => _status = 'جارٍ الاختبار...');
    final api = ApiClient(baseUrl: proxyBaseUrl, token: _token.text.trim());
    final healthy = await api.health();
    if (!mounted) return;
    if (!healthy) {
      setState(() => _status = 'الخادم غير متاح. تأكد أنه يعمل في Termux');
      return;
    }
    try {
      final usage = await api.usage();
      if (!mounted) return;
      setState(() => _status = 'متصل. استهلكت اليوم ${usage['used']} من ${usage['limit']} توكن');
    } catch (e) {
      if (!mounted) return;
      setState(() => _status = 'الخادم يعمل لكن التوكن غير صحيح: $e');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('الإعدادات')),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('التوكن المحلي (LOCAL_API_TOKEN)'),
            const SizedBox(height: 8),
            TextField(
              controller: _token,
              obscureText: true,
              decoration: const InputDecoration(border: OutlineInputBorder()),
            ),
            const SizedBox(height: 12),
            FilledButton(onPressed: _save, child: const Text('حفظ')),
            const SizedBox(height: 8),
            OutlinedButton(onPressed: _test, child: const Text('اختبار الاتصال')),
            const SizedBox(height: 16),
            Text(_status, textAlign: TextAlign.center),
          ],
        ),
      ),
    );
  }
}

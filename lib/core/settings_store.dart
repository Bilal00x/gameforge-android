import 'package:shared_preferences/shared_preferences.dart';

class SettingsStore {
  static const _tokenKey = 'local_api_token';

  Future<String> loadToken() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_tokenKey) ?? '';
  }

  Future<void> saveToken(String token) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_tokenKey, token.trim());
  }
}

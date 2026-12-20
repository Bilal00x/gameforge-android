import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import 'project.dart';

/// Stores all projects as one JSON list on the device.
class ProjectStore {
  static const _key = 'projects.v1';

  Future<List<Project>> loadAll() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_key);
    if (raw == null) return <Project>[];
    final list = (jsonDecode(raw) as List)
        .map((e) => Project.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList();
    list.sort((a, b) => b.updatedAt.compareTo(a.updatedAt));
    return list;
  }

  Future<void> saveAll(List<Project> projects) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_key, jsonEncode(projects.map((p) => p.toJson()).toList()));
  }

  Future<void> upsert(Project project) async {
    final all = await loadAll();
    final index = all.indexWhere((p) => p.id == project.id);
    if (index == -1) {
      all.add(project);
    } else {
      all[index] = project;
    }
    await saveAll(all);
  }

  Future<void> remove(String id) async {
    final all = await loadAll();
    all.removeWhere((p) => p.id == id);
    await saveAll(all);
  }
}

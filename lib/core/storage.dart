import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';

import 'config.dart';
import 'project.dart';

const int maxAssetBytes = 8 * 1024 * 1024;

/// Turns a file name into an asset id, for example "Hero Knight.glb" -> "hero_knight".
String assetIdFromName(String fileName) {
  var base = fileName.toLowerCase().replaceAll(RegExp(r'\.glb$'), '');
  base = base.replaceAll(RegExp(r'[^a-z0-9_]+'), '_').replaceAll(RegExp(r'^_+|_+$'), '');
  if (base.isEmpty) base = 'model';
  return base.length > 30 ? base.substring(0, 30) : base;
}

/// Adds _2, _3, ... when the id is already used, and keeps it within 30 characters.
String uniqueAssetId(Project project, String base) {
  var id = base;
  var n = 2;
  while (project.assets.containsKey(id)) {
    final suffix = '_$n';
    final trimmed = base.length + suffix.length > 30 ? base.substring(0, 30 - suffix.length) : base;
    id = '$trimmed$suffix';
    n++;
  }
  return id;
}

String safeFileName(String name) {
  final cleaned = name.replaceAll(RegExp(r'[\\/:*?"<>|\s]+'), '_').replaceAll(RegExp(r'^_+|_+$'), '');
  return cleaned.isEmpty ? 'game' : cleaned;
}

/// Puts the project into the runtime page before it starts, so the page plays without the app.
/// "<" is escaped so the JSON can never close the script tag early.
String buildStandaloneHtml(String runtimeHtml, Map<String, dynamic> payload) {
  if (!runtimeHtml.contains('</head>')) throw StateError('صفحة المعاينة لا تحتوي على </head>');
  final json = jsonEncode(payload).replaceAll('<', r'\u003c');
  final script = '<script>window.__GAMEFORGE_PROJECT__=$json;</script>';
  return runtimeHtml.replaceFirst('</head>', '$script</head>');
}

Future<String> _assetDirPath(String projectId) async {
  final docs = await getApplicationDocumentsDirectory();
  return '${docs.path}/assets/$projectId';
}

Future<Directory> _ensureDir(String path) async {
  final dir = Directory(path);
  if (!await dir.exists()) await dir.create(recursive: true);
  return dir;
}

/// Exports go to a GameForge folder in the app's external storage, which the file manager can open.
Future<String> _writeExport(String fileName, String contents) async {
  final base = await getExternalStorageDirectory() ?? await getApplicationDocumentsDirectory();
  final dir = await _ensureDir('${base.path}/GameForge');
  final file = File('${dir.path}/$fileName');
  await file.writeAsString(contents);
  return file.path;
}

/// Copies a .glb file into the project. Returns the new asset id.
Future<String> importModel(Project project, String sourcePath, String fileName) async {
  final source = File(sourcePath);
  if (await source.length() > maxAssetBytes) throw StateError('الملف أكبر من 8 ميغابايت');
  final id = uniqueAssetId(project, assetIdFromName(fileName));
  final dir = await _ensureDir(await _assetDirPath(project.id));
  await source.copy('${dir.path}/$id.glb');
  project.assets[id] = '$id.glb';
  return id;
}

Future<String> assetBase64(Project project, String id) async {
  final name = project.assets[id];
  if (name == null) throw StateError('لا يوجد نموذج باسم $id');
  final file = File('${await _assetDirPath(project.id)}/$name');
  return base64Encode(await file.readAsBytes());
}

/// Writes one HTML file that plays the current game offline.
Future<String> exportStandalone(Project project) async {
  final files = project.files;
  final sceneText = files['scene.json'];
  if (sceneText == null) throw StateError('لا توجد لعبة لتصديرها بعد');

  final response = await http.get(Uri.parse('$proxyBaseUrl/runtime')).timeout(const Duration(seconds: 10));
  if (response.statusCode != 200) throw StateError('المعاينة غير متاحة. شغّل الخادم في Termux');

  final payload = <String, dynamic>{'scene': jsonDecode(sceneText)};
  final animations = files['animations.json'];
  if (animations != null) payload['animations'] = jsonDecode(animations);
  final gameplay = files['gameplay.json'];
  if (gameplay != null) payload['gameplay'] = jsonDecode(gameplay);

  final assets = <String, String>{};
  for (final id in project.assets.keys) {
    assets[id] = await assetBase64(project, id);
  }
  payload['assets'] = assets;

  return _writeExport('${safeFileName(project.name)}.html', buildStandaloneHtml(response.body, payload));
}

/// Writes a full backup (project and models) that can be imported on another device.
Future<String> exportBundle(Project project) async {
  final assets = <String, String>{};
  for (final id in project.assets.keys) {
    assets[id] = await assetBase64(project, id);
  }
  final bundle = {'gameforge_bundle': 1, 'project': project.toJson(), 'assets': assets};
  return _writeExport('${safeFileName(project.name)}.gfproj.json', jsonEncode(bundle));
}

/// Reads a backup and returns it as a new project, so it never replaces an existing one.
Future<Project> importBundle(String path) async {
  final data = jsonDecode(await File(path).readAsString());
  if (data is! Map || data['gameforge_bundle'] != 1) {
    throw StateError('هذا الملف ليس نسخة GameForge صالحة');
  }
  final source = Project.fromJson(Map<String, dynamic>.from(data['project'] as Map));
  final project = Project(
    id: DateTime.now().microsecondsSinceEpoch.toString(),
    name: source.name,
    history: source.history,
    messages: source.messages,
    assets: Map<String, String>.from(source.assets),
  );
  final assets = Map<String, String>.from(data['assets'] as Map);
  final dir = await _ensureDir(await _assetDirPath(project.id));
  for (final entry in assets.entries) {
    final name = project.assets[entry.key] ?? '${entry.key}.glb';
    await File('${dir.path}/$name').writeAsBytes(base64Decode(entry.value));
  }
  return project;
}

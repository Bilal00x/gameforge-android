import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/project.dart';
import '../../core/daily.dart';
import '../../core/storage.dart';
import '../../core/project_store.dart';
import '../editor/editor_screen.dart';
import '../settings/settings_screen.dart';

const Map<String, String> templates = {
  'منصة قفز': 'أنشئ لعبة منصات قفز بسيطة: لاعب يقفز بين المنصات، وعملات، وهدف في النهاية.',
  'سباق': 'أنشئ لعبة سباق بسيطة على مسار مستقيم مع عقبات وعداد وقت.',
  'ساحة المطاردة': 'أنشئ ساحة يجمع فيها اللاعب البلورات بينما يطارده أعداء.',
  'مسار عقبات': 'أنشئ مسار عقبات يصل فيه اللاعب إلى خط النهاية في أسرع وقت.',
  'عالم مفتوح': 'أنشئ عالماً مفتوحاً صغيراً فيه تضاريس وأشجار وعملات مبعثرة.',
};

/// Templates that come with ready files (assets/templates/<folder>).
const Map<String, String> templateFolders = {
  'منصة قفز': 'platformer',
  'سباق': 'racing',
  'ساحة المطاردة': 'arena',
  'مسار عقبات': 'obstacles',
  'عالم مفتوح': 'openworld',
};

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final _store = ProjectStore();
  List<Project> _projects = <Project>[];
  bool _loaded = false;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  Future<void> _reload() async {
    final list = await _store.loadAll();
    if (!mounted) return;
    setState(() {
      _projects = list;
      _loaded = true;
    });
  }

  /// The same template for everyone on the same day. It needs no server.
  Future<void> _dailyChallenge() async {
    final keys = templateFolders.keys.toList();
    final key = keys[dailyIndex(DateTime.now(), keys.length)];
    await _newProject(name: 'تحدي اليوم: $key', templateFolder: templateFolders[key]);
  }

  Future<void> _importBackup() async {
    final result = await FilePicker.platform.pickFiles(type: FileType.custom, allowedExtensions: ['json']);
    final path = result?.files.single.path;
    if (path == null) return;
    try {
      final project = await importBundle(path);
      await _store.upsert(project);
      _reload();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('تعذّر الاستيراد: $e')));
    }
  }

  Future<void> _open(Project project, {String? prompt}) async {
    await Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => EditorScreen(project: project, initialPrompt: prompt)),
    );
    _reload();
  }

  Future<void> _newProject({String? name, String? prompt, String? templateFolder}) async {
    final files = <String, String>{};
    if (templateFolder != null) {
      for (final file in const ['scene.json', 'animations.json', 'gameplay.json']) {
        files[file] = await rootBundle.loadString('assets/templates/$templateFolder/$file');
      }
    }
    final project = Project.create(name: name ?? 'لعبة جديدة', files: files);
    await _store.upsert(project);
    await _open(project, prompt: prompt);
  }

  Future<void> _confirmDelete(Project project) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('حذف اللعبة؟'),
        content: Text(project.name),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('حذف')),
        ],
      ),
    );
    if (ok == true) {
      await _store.remove(project.id);
      _reload();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('GameForge AI'),
        actions: [
          IconButton(
            icon: const Icon(Icons.file_open),
            tooltip: 'استيراد نسخة احتياطية',
            onPressed: _importBackup,
          ),
          IconButton(
            icon: const Icon(Icons.settings),
            tooltip: 'الإعدادات',
            onPressed: () {
              Navigator.push(context, MaterialPageRoute(builder: (_) => const SettingsScreen()));
            },
          ),
        ],
      ),
      body: Column(
        children: [
          SizedBox(
            height: 56,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.all(8),
              children: [
                Padding(
                  padding: const EdgeInsets.only(left: 8),
                  child: ActionChip(label: const Text('تحدي اليوم'), onPressed: _dailyChallenge),
                ),
                for (final entry in templates.entries)
                  Padding(
                    padding: const EdgeInsets.only(left: 8),
                    child: ActionChip(
                      label: Text(entry.key),
                      onPressed: () => _newProject(
                        name: entry.key,
                        prompt: templateFolders.containsKey(entry.key) ? null : entry.value,
                        templateFolder: templateFolders[entry.key],
                      ),
                    ),
                  ),
              ],
            ),
          ),
          Expanded(
            child: !_loaded
                ? const Center(child: CircularProgressIndicator())
                : _projects.isEmpty
                    ? const Center(child: Text('لا توجد ألعاب بعد. اختر قالباً أو ابدأ لعبة جديدة'))
                    : ListView.builder(
                        itemCount: _projects.length,
                        itemBuilder: (context, index) {
                          final project = _projects[index];
                          return ListTile(
                            leading: const Icon(Icons.sports_esports),
                            title: Text(project.name),
                            subtitle: Text('${project.files.length} ملف · الإصدار ${project.history.current.id}'),
                            onTap: () => _open(project),
                            onLongPress: () => _confirmDelete(project),
                          );
                        },
                      ),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _newProject(),
        icon: const Icon(Icons.add),
        label: const Text('لعبة جديدة'),
      ),
    );
  }
}

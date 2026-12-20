import 'dart:convert';

import 'package:flutter/material.dart';

import '../../core/ai_contract.dart';
import '../../core/api_client.dart';
import '../../core/config.dart';
import '../../core/patcher.dart';
import '../../core/project.dart';
import '../../core/project_store.dart';
import '../../core/settings_store.dart';
import '../../core/storage.dart';
import 'package:file_picker/file_picker.dart';
import '../code/code_screen.dart';
import 'preview_view.dart';

const List<(String, String)> _quickActions = [
  ('إضافة عدو', 'أضف عدواً يطارد اللاعب.'),
  ('إضافة قفز', 'أضف القدرة على القفز للاعب.'),
  ('تحسين الرسوميات', 'حسّن الإضاءة والألوان والسماء.'),
  ('إضافة نقاط', 'أضف عملات ونظام نقاط يظهر في الشاشة.'),
  ('تحسين الأداء', 'قلّل عدد الكائنات واجعل اللعب أسرع على الهواتف.'),
  ('طبيب الألعاب', 'افحص المشروع وابحث عن مشاكل الأداء والصعوبة والأخطاء، وأصلح ما يلزم، واشرح ما وجدته.'),
  ('إعادة التصميم', 'غيّر ثيم اللعبة إلى فضاء أو صحراء أو ليل، مع الحفاظ على آلية اللعب كما هي.'),
  ('تحسين الإضاءة', 'حسّن الإضاءة والظلال وألوان السماء دون تغيير الأشياء.'),
];

class EditorScreen extends StatefulWidget {
  const EditorScreen({super.key, required this.project, this.initialPrompt});

  final Project project;
  final String? initialPrompt;

  @override
  State<EditorScreen> createState() => _EditorScreenState();
}

class _EditorScreenState extends State<EditorScreen> {
  final _store = ProjectStore();
  final _settings = SettingsStore();
  final _previewKey = GlobalKey<PreviewViewState>();
  final _input = TextEditingController();
  final Map<String, String> _assetB64 = {};
  final _scroll = ScrollController();
  late final Project _project = widget.project;

  ApiClient? _api;
  bool _busy = false;
  bool _previewReady = false;
  bool _previewFull = false;
  double _previewFraction = 0.45;
  String? _previewError;
  String? _hud;
  bool _debug = false;

  @override
  void initState() {
    super.initState();
    if (widget.initialPrompt != null) _input.text = widget.initialPrompt!;
    _loadApi();
  }

  @override
  void dispose() {
    _input.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _loadApi() async {
    final token = await _settings.loadToken();
    if (!mounted) return;
    setState(() => _api = ApiClient(baseUrl: proxyBaseUrl, token: token));
  }

  void _toast(String text) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  }

  String _short(String text, int max) => text.length <= max ? text : '${text.substring(0, max)}…';

  void _scrollDown() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients) _scroll.jumpTo(_scroll.position.maxScrollExtent);
    });
  }

  /// The last user and assistant turns, with the first message always from the user.
  List<Map<String, String>> _history() {
    var list = _project.messages.where((m) => m.text.trim().isNotEmpty).toList();
    if (list.length > 20) list = list.sublist(list.length - 20);
    while (list.isNotEmpty && list.first.role != 'user') {
      list = list.sublist(1);
    }
    return list.map((m) => {'role': m.role, 'text': m.text}).toList();
  }

  /// The project as the model sees it. Files are included in full while they fit in the budget,
  /// so search-and-replace edits can copy exact text. Larger files are listed by size only.
  String _summary() {
    final files = _project.files;
    if (files.isEmpty) return 'المشروع فارغ حتى الآن.';
    const budget = 3500;
    final buffer = StringBuffer();
    if (_project.assets.isNotEmpty) {
      buffer.write('الأصول المتاحة (.glb): ${_project.assets.keys.join('، ')}\n');
    }
    for (final entry in files.entries) {
      final block = '--- ${entry.key}\n${entry.value}\n';
      if (buffer.length + block.length > budget) {
        buffer.write('--- ${entry.key} (لم تُضمَّن لطولها: ${entry.value.length} حرف)\n');
      } else {
        buffer.write(block);
      }
    }
    return buffer.toString();
  }

  /// Streams one model reply into the placeholder at [index] and returns the full text.
  Future<String> _stream(ApiClient api, List<Map<String, String>> messages, int index) async {
    final buffer = StringBuffer();
    await for (final event in api.chat(messages: messages, projectSummary: _summary())) {
      if (event.event == 'delta') {
        final data = jsonDecode(event.data) as Map<String, dynamic>;
        buffer.write(data['text'] as String);
        setState(() => _project.messages[index] = ChatMessage(role: 'assistant', text: buffer.toString()));
        _scrollDown();
      } else if (event.event == 'error') {
        final data = jsonDecode(event.data) as Map<String, dynamic>;
        throw ApiException(data['message'] as String? ?? 'خطأ في الخادم');
      }
    }
    return buffer.toString();
  }

  Future<void> _send(String text) async {
    final message = text.trim();
    if (message.isEmpty || _busy) return;
    final api = _api;
    if (api == null || api.token.isEmpty) {
      _toast('أضف التوكن المحلي في الإعدادات أولاً');
      return;
    }

    setState(() {
      _busy = true;
      _project.messages.add(ChatMessage(role: 'user', text: message));
      _project.messages.add(const ChatMessage(role: 'assistant', text: ''));
      _input.clear();
    });
    _scrollDown();

    final index = _project.messages.length - 1;
    try {
      var messages = _history();
      var raw = await _stream(api, messages, index);
      final parsed = parseAiResponse(raw);
      if (!parsed.ok && raw.trim().isNotEmpty) {
        // One automatic repair attempt: show the model its reply and the exact contract errors.
        messages = [
          ...messages,
          {'role': 'assistant', 'text': raw},
          {
            'role': 'user',
            'text': 'ردّك لم يكن صالحاً حسب العقد: ${parsed.errors.join('؛ ')}. أعد الرد كاملاً بصيغة JSON فقط.',
          },
        ];
        setState(() => _project.messages[index] = const ChatMessage(role: 'assistant', text: ''));
        raw = await _stream(api, messages, index);
      }
      _applyReply(raw, index);
    } catch (e) {
      if (mounted) {
        setState(() => _project.messages[index] = ChatMessage(role: 'assistant', text: 'تعذّر الرد: $e'));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
      await _store.upsert(_project);
    }
  }

  void _applyReply(String raw, int index) {
    final parsed = parseAiResponse(raw);
    if (!parsed.ok) {
      setState(() => _project.messages[index] = ChatMessage(
            role: 'assistant',
            text: raw.trim().isEmpty ? 'لم يصل رد.' : raw.trim(),
            note: 'لم يتضمن الرد تعديلاً صالحاً: ${parsed.errors.join('؛ ')}',
          ));
      return;
    }

    final reply = parsed.value!;
    if (reply.files.isEmpty) {
      setState(() => _project.messages[index] = ChatMessage(role: 'assistant', text: reply.explanation));
      return;
    }

    final outcome = applyAiResponse(_project.files, reply);
    if (!outcome.ok) {
      setState(() => _project.messages[index] = ChatMessage(
            role: 'assistant',
            text: reply.explanation,
            note: 'لم يُطبَّق التعديل: ${outcome.errors.join('؛ ')}',
          ));
      return;
    }

    setState(() {
      _project.history.commit(outcome.files!, _short(reply.explanation, 60));
      _project.updatedAt = DateTime.now().millisecondsSinceEpoch;
      _project.messages[index] = ChatMessage(
        role: 'assistant',
        text: reply.explanation,
        note: 'تم تعديل: ${reply.files.map((f) => f.path).join('، ')}',
      );
    });
    _pushScene();
  }

  Object? _jsonFile(String name) {
    final text = _project.files[name];
    if (text == null) return null;
    try {
      return jsonDecode(text);
    } catch (_) {
      _toast('الملف $name ليس JSON صالحاً');
      return null;
    }
  }

  /// Sends the scene, animations and rules to the runtime, in that order.
  Future<void> _pushScene() async {
    final preview = _previewKey.currentState;
    if (!_previewReady || preview == null) return;
    // Models go first, because the scene refers to them by id.
    final encoded = <String, String>{};
    for (final id in _project.assets.keys) {
      encoded[id] = _assetB64[id] ??= await assetBase64(_project, id);
    }
    preview.send({'type': 'loadAssets', 'assets': encoded});

    final scene = _jsonFile('scene.json');
    if (scene is Map) preview.send({'type': 'loadScene', 'scene': scene});

    final animations = _jsonFile('animations.json');
    if (animations is Map) preview.send({'type': 'loadAnimations', 'animations': animations});

    final gameplay = _jsonFile('gameplay.json');
    if (gameplay is Map) preview.send({'type': 'loadGameplay', 'gameplay': gameplay});
  }

  void _onPreviewMessage(Map<String, dynamic> msg) {
    switch (msg['type']) {
      case 'ready':
        _previewReady = true;
        _pushScene();
        break;
      case 'error':
        setState(() => _previewError = msg['message'] as String? ?? 'خطأ غير معروف');
        break;
      case 'hud':
        final hud = msg['hud'];
        if (hud is Map) {
          setState(() => _hud = 'الصحة ${hud['health']}/${hud['maxHealth']}   النقاط ${hud['score']}   الأرواح ${hud['lives']}');
        }
        break;
      case 'gameEvent':
        final event = msg['event'];
        if (event is Map && event['type'] == 'win') _toast('فزت!');
        if (event is Map && event['type'] == 'lose') _toast('انتهت اللعبة');
        if (event is Map && event['type'] == 'message') _toast('${event['text']}');
        break;
    }
  }

  void _fixError() {
    final error = _previewError;
    if (error == null) return;
    setState(() => _previewError = null);
    _send('أصلح هذا الخطأ في المعاينة، وأعد الملفات المتأثرة كاملة: $error');
  }

  void _undo() {
    if (_project.history.undo() == null) return;
    setState(() {});
    _pushScene();
    _store.upsert(_project);
  }

  void _redo() {
    if (_project.history.redo() == null) return;
    setState(() {});
    _pushScene();
    _store.upsert(_project);
  }

  void _showVersions() {
    showModalBottomSheet<void>(
      context: context,
      builder: (sheetContext) => ListView(
        children: [
          for (final v in _project.history.versions.reversed)
            ListTile(
              title: Text(v.label),
              subtitle: Text('الإصدار ${v.id}'),
              trailing: TextButton(
                child: const Text('استعادة'),
                onPressed: () {
                  Navigator.pop(sheetContext);
                  _project.history.restore(v.id);
                  setState(() {});
                  _pushScene();
                  _store.upsert(_project);
                },
              ),
            ),
        ],
      ),
    );
  }

  Future<void> _onMenu(String action) async {
    switch (action) {
      case 'model':
        await _importModel();
        break;
      case 'export':
        await _exportHtml();
        break;
      case 'backup':
        await _backup();
        break;
      case 'debug':
        setState(() => _debug = !_debug);
        _previewKey.currentState?.send({'type': 'setDebug', 'enabled': _debug});
        break;
    }
  }

  Future<void> _importModel() async {
    final result = await FilePicker.platform.pickFiles(type: FileType.custom, allowedExtensions: ['glb']);
    final picked = result?.files.single;
    if (picked == null || picked.path == null) return;
    try {
      final id = await importModel(_project, picked.path!, picked.name);
      _assetB64.remove(id);
      _project.updatedAt = DateTime.now().millisecondsSinceEpoch;
      await _store.upsert(_project);
      _toast('تمت إضافة النموذج "$id". اطلب من المساعد استخدامه');
      setState(() {});
      _pushScene();
    } catch (e) {
      _toast('تعذّر الاستيراد: $e');
    }
  }

  Future<void> _exportHtml() async {
    try {
      final path = await exportStandalone(_project);
      _toast('حُفظت اللعبة في: $path');
    } catch (e) {
      _toast('تعذّر التصدير: $e');
    }
  }

  Future<void> _backup() async {
    try {
      final path = await exportBundle(_project);
      _toast('حُفظت النسخة الاحتياطية في: $path');
    } catch (e) {
      _toast('تعذّر النسخ الاحتياطي: $e');
    }
  }

  Future<void> _openCode() async {
    await Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => CodeScreen(project: _project, store: _store)),
    );
    if (!mounted) return;
    setState(() {});
    _pushScene();
  }

  @override
  Widget build(BuildContext context) {
    final history = _project.history;
    return Scaffold(
      appBar: AppBar(
        title: Text(_project.name, overflow: TextOverflow.ellipsis),
        actions: [
          IconButton(
            icon: const Icon(Icons.undo),
            tooltip: 'تراجع',
            onPressed: history.canUndo ? _undo : null,
          ),
          IconButton(
            icon: const Icon(Icons.redo),
            tooltip: 'إعادة',
            onPressed: history.canRedo ? _redo : null,
          ),
          IconButton(icon: const Icon(Icons.history), tooltip: 'الإصدارات', onPressed: _showVersions),
          PopupMenuButton<String>(
            tooltip: 'المزيد',
            onSelected: _onMenu,
            itemBuilder: (_) => const [
              PopupMenuItem(value: 'model', child: Text('استيراد نموذج (.glb)')),
              PopupMenuItem(value: 'export', child: Text('تصدير اللعبة (HTML)')),
              PopupMenuItem(value: 'backup', child: Text('نسخة احتياطية للمشروع')),
              PopupMenuItem(value: 'debug', child: Text('إظهار الحدود (تصحيح)')),
            ],
          ),
          IconButton(icon: const Icon(Icons.code), tooltip: 'الكود', onPressed: _openCode),
        ],
      ),
      body: LayoutBuilder(
        builder: (context, constraints) {
          final previewHeight =
              _previewFull ? constraints.maxHeight : constraints.maxHeight * _previewFraction;
          return Column(
            children: [
              SizedBox(height: previewHeight, child: _previewStack()),
              if (!_previewFull) _divider(constraints.maxHeight),
              if (!_previewFull) Expanded(child: _chatPanel()),
            ],
          );
        },
      ),
    );
  }

  Widget _previewStack() {
    return Stack(
      children: [
        Positioned.fill(child: PreviewView(key: _previewKey, onMessage: _onPreviewMessage)),
        if (_hud != null)
          Positioned(
            top: 8,
            left: 8,
            right: 56,
            child: Container(
              padding: const EdgeInsets.all(6),
              color: Colors.black54,
              child: Text(_hud!, style: const TextStyle(color: Colors.white)),
            ),
          ),
        if (_previewError != null)
          Positioned(
            left: 8,
            right: 8,
            bottom: 8,
            child: Material(
              color: Colors.red.shade900,
              borderRadius: BorderRadius.circular(8),
              child: Padding(
                padding: const EdgeInsets.all(8),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(_previewError!, maxLines: 3, overflow: TextOverflow.ellipsis),
                    ),
                    TextButton(onPressed: _fixError, child: const Text('إصلاح')),
                  ],
                ),
              ),
            ),
          ),
        Positioned(
          top: 4,
          right: 4,
          child: IconButton(
            icon: Icon(_previewFull ? Icons.fullscreen_exit : Icons.fullscreen),
            onPressed: () => setState(() => _previewFull = !_previewFull),
          ),
        ),
      ],
    );
  }

  Widget _divider(double totalHeight) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onVerticalDragUpdate: (details) => setState(() {
        _previewFraction = (_previewFraction + details.delta.dy / totalHeight).clamp(0.2, 0.8).toDouble();
      }),
      child: SizedBox(
        height: 18,
        child: Center(
          child: Container(
            width: 48,
            height: 5,
            decoration: BoxDecoration(color: Colors.white24, borderRadius: BorderRadius.circular(3)),
          ),
        ),
      ),
    );
  }

  Widget _chatPanel() {
    return Column(
      children: [
        Expanded(
          child: _project.messages.isEmpty
              ? const Center(child: Text('اكتب فكرة لعبتك، وسنبنيها معاً'))
              : ListView.builder(
                  controller: _scroll,
                  padding: const EdgeInsets.all(8),
                  itemCount: _project.messages.length,
                  itemBuilder: (context, i) => _bubble(_project.messages[i]),
                ),
        ),
        SizedBox(
          height: 44,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 8),
            children: [
              for (final action in _quickActions)
                Padding(
                  padding: const EdgeInsets.only(left: 6, top: 6, bottom: 6),
                  child: ActionChip(
                    label: Text(action.$1),
                    onPressed: _busy ? null : () => _send(action.$2),
                  ),
                ),
            ],
          ),
        ),
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(8, 4, 8, 8),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _input,
                    minLines: 1,
                    maxLines: 4,
                    decoration: const InputDecoration(
                      hintText: 'اكتب تعديلاً أو فكرة...',
                      border: OutlineInputBorder(),
                      isDense: true,
                    ),
                  ),
                ),
                const SizedBox(width: 6),
                IconButton.filled(
                  onPressed: _busy ? null : () => _send(_input.text),
                  icon: _busy
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.send),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _bubble(ChatMessage message) {
    final isUser = message.role == 'user';
    return Align(
      alignment: isUser ? AlignmentDirectional.centerEnd : AlignmentDirectional.centerStart,
      child: Container(
        margin: const EdgeInsets.symmetric(vertical: 4),
        padding: const EdgeInsets.all(10),
        constraints: const BoxConstraints(maxWidth: 520),
        decoration: BoxDecoration(
          color: isUser ? Colors.deepPurple.shade700 : Colors.white10,
          borderRadius: BorderRadius.circular(12),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(message.text.isEmpty && !isUser ? '…' : message.text),
            if (message.note != null)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text(
                  message.note!,
                  style: const TextStyle(fontSize: 12, color: Colors.amberAccent),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

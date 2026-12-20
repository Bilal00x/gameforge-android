import 'package:flutter/material.dart';

import '../../core/project.dart';
import '../../core/project_store.dart';

/// Shows the project files and lets the user edit them by hand. Each save is a new version.
class CodeScreen extends StatefulWidget {
  const CodeScreen({super.key, required this.project, required this.store});

  final Project project;
  final ProjectStore store;

  @override
  State<CodeScreen> createState() => _CodeScreenState();
}

class _CodeScreenState extends State<CodeScreen> {
  late String _selected = widget.project.files.isEmpty ? '' : widget.project.files.keys.first;
  late final TextEditingController _controller =
      TextEditingController(text: widget.project.files[_selected] ?? '');
  bool _dirty = false;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _select(String name) {
    setState(() {
      _selected = name;
      _controller.text = widget.project.files[name] ?? '';
      _dirty = false;
    });
  }

  Future<void> _save() async {
    final files = Map<String, String>.from(widget.project.files);
    files[_selected] = _controller.text;
    widget.project.history.commit(files, 'تعديل يدوي: $_selected');
    widget.project.updatedAt = DateTime.now().millisecondsSinceEpoch;
    await widget.store.upsert(widget.project);
    if (!mounted) return;
    setState(() => _dirty = false);
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('تم الحفظ كإصدار جديد')));
  }

  @override
  Widget build(BuildContext context) {
    final names = widget.project.files.keys.toList();
    return Scaffold(
      appBar: AppBar(
        title: const Text('الكود'),
        actions: [
          IconButton(
            icon: const Icon(Icons.save),
            tooltip: 'حفظ',
            onPressed: _selected.isEmpty || !_dirty ? null : _save,
          ),
        ],
      ),
      body: names.isEmpty
          ? const Center(child: Text('لا توجد ملفات بعد. اطلب من المساعد إنشاء اللعبة أولاً.'))
          : Column(
              children: [
                SizedBox(
                  height: 48,
                  child: ListView(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                    children: [
                      for (final name in names)
                        Padding(
                          padding: const EdgeInsets.only(left: 6, top: 6, bottom: 6),
                          child: ChoiceChip(
                            label: Text(name),
                            selected: name == _selected,
                            onSelected: (_) => _select(name),
                          ),
                        ),
                    ],
                  ),
                ),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.all(8),
                    child: TextField(
                      controller: _controller,
                      maxLines: null,
                      expands: true,
                      textAlignVertical: TextAlignVertical.top,
                      style: const TextStyle(fontFamily: 'monospace', fontSize: 13),
                      decoration: const InputDecoration(border: OutlineInputBorder()),
                      onChanged: (_) {
                        if (!_dirty) setState(() => _dirty = true);
                      },
                    ),
                  ),
                ),
              ],
            ),
    );
  }
}

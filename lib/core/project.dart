import 'version_history.dart';

class ChatMessage {
  final String role;
  final String text;
  final String? note;

  const ChatMessage({required this.role, required this.text, this.note});

  Map<String, dynamic> toJson() => {'role': role, 'text': text, 'note': note};

  factory ChatMessage.fromJson(Map<String, dynamic> json) => ChatMessage(
        role: json['role'] as String,
        text: json['text'] as String,
        note: json['note'] as String?,
      );
}

class Project {
  Project({
    required this.id,
    required this.name,
    required this.history,
    List<ChatMessage>? messages,
    int? updatedAt,
    Map<String, String>? assets,
  })  : messages = messages ?? <ChatMessage>[],
        updatedAt = updatedAt ?? DateTime.now().millisecondsSinceEpoch,
        assets = assets ?? <String, String>{};

  final String id;
  String name;
  final VersionHistory history;
  final List<ChatMessage> messages;
  int updatedAt;

  /// Imported models: asset id -> file name inside the project's asset folder.
  final Map<String, String> assets;

  Map<String, String> get files => history.current.files;

  factory Project.create({required String name, Map<String, String> files = const {}}) => Project(
        id: DateTime.now().microsecondsSinceEpoch.toString(),
        name: name,
        history: VersionHistory.initial(files),
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'history': history.toJson(),
        'messages': messages.map((m) => m.toJson()).toList(),
        'updatedAt': updatedAt,
        'assets': assets,
      };

  factory Project.fromJson(Map<String, dynamic> json) => Project(
        id: json['id'] as String,
        name: json['name'] as String,
        history: VersionHistory.fromJson(Map<String, dynamic>.from(json['history'] as Map)),
        messages: (json['messages'] as List)
            .map((m) => ChatMessage.fromJson(Map<String, dynamic>.from(m as Map)))
            .toList(),
        updatedAt: json['updatedAt'] as int,
        assets: (json['assets'] as Map?)?.map((k, v) => MapEntry(k as String, v as String)) ??
            <String, String>{},
      );
}

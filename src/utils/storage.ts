import {
  DEFAULT_PERMISSIONS,
  DEFAULT_SETTINGS,
  type Conversation,
  type MemoryItem,
  type RoboSettings,
  type VoiceAssistant,
  type WorkspaceFile,
} from '../types/robo';

const KEYS = {
  CONVERSATIONS: 'robo_conversations_v1',
  MEMORIES: 'robo_memories_v1',
  FILES: 'robo_workspace_files_v1',
  SETTINGS: 'robo_settings_v1',
  ACTIVE_CONV: 'robo_active_conversation_v1',
  CUSTOM_VOICES: 'robo_custom_voices_v1',
};

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadConversations(): Conversation[] {
  return safeParse<Conversation[]>(localStorage.getItem(KEYS.CONVERSATIONS), []);
}

export function saveConversations(conversations: Conversation[]): void {
  localStorage.setItem(KEYS.CONVERSATIONS, JSON.stringify(conversations));
}

export function loadActiveConversationId(): string | null {
  return localStorage.getItem(KEYS.ACTIVE_CONV);
}

export function saveActiveConversationId(id: string | null): void {
  if (id) {
    localStorage.setItem(KEYS.ACTIVE_CONV, id);
  } else {
    localStorage.removeItem(KEYS.ACTIVE_CONV);
  }
}

export function loadMemories(): MemoryItem[] {
  return safeParse<MemoryItem[]>(localStorage.getItem(KEYS.MEMORIES), []);
}

export function saveMemories(memories: MemoryItem[]): void {
  localStorage.setItem(KEYS.MEMORIES, JSON.stringify(memories));
}

export function loadWorkspaceFiles(): WorkspaceFile[] {
  return safeParse<WorkspaceFile[]>(localStorage.getItem(KEYS.FILES), []);
}

export function saveWorkspaceFiles(files: WorkspaceFile[]): void {
  localStorage.setItem(KEYS.FILES, JSON.stringify(files));
}

export function loadCustomAssistants(): VoiceAssistant[] {
  return safeParse<VoiceAssistant[]>(localStorage.getItem(KEYS.CUSTOM_VOICES), []);
}

export function saveCustomAssistants(assistants: VoiceAssistant[]): void {
  localStorage.setItem(KEYS.CUSTOM_VOICES, JSON.stringify(assistants));
}

export function loadSettings(): RoboSettings {
  const parsed = safeParse<Partial<RoboSettings>>(localStorage.getItem(KEYS.SETTINGS), {});
  return {
    ...DEFAULT_SETTINGS,
    ...parsed,
    permissions: {
      ...DEFAULT_PERMISSIONS,
      ...(parsed.permissions ?? {}),
    },
  };
}

export function saveSettings(settings: RoboSettings): void {
  localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

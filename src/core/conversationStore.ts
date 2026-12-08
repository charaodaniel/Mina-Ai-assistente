import {
  DEFAULT_CHARACTER_APPEARANCE,
  loadCharacterAppearance,
  saveCharacterAppearance,
} from '../storage/CharacterStorage';
import {
  DEFAULT_RUNTIME_SETTINGS,
  loadStoredSettings,
  saveStoredSettings,
} from '../storage/SettingsStorage';
import type {
  AppearanceSettings,
  AppSettings,
  AssistantMode,
  ChatMessage,
  SavedConversationSession,
} from '../types/mina';

const SESSIONS_STORAGE_KEY = 'mina.history.sessions_v1';

function getConversationStorageKey(mode: AssistantMode): string {
  return mode === 'roleplay' ? 'mina_conv_roleplay_v1' : 'mina_conv_daily_v1';
}

export const DEFAULT_APPEARANCE: AppearanceSettings =
  DEFAULT_CHARACTER_APPEARANCE;

export const DEFAULT_APP_SETTINGS: AppSettings = DEFAULT_RUNTIME_SETTINGS;

export function createInitialGreeting(mode: AssistantMode): ChatMessage {
  return {
    id: `mina-greeting-${mode}-${Date.now()}`,
    role: 'assistant',
    content:
      'Olá! Que bom ver você por aqui no meu espaço. Sobre o que você gostaria de conversar hoje?',
    timestamp: Date.now(),
    mode,
    expressionHint: 'smiling',
  };
}

export function loadConversation(
  mode: AssistantMode,
  persistenceEnabled = true
): ChatMessage[] {
  if (!persistenceEnabled) {
    return [createInitialGreeting(mode)];
  }
  try {
    const raw = window.localStorage.getItem(getConversationStorageKey(mode));
    if (!raw) {
      return [createInitialGreeting(mode)];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createInitialGreeting(mode)];
    }
    return parsed.filter(
      (item): item is ChatMessage =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as ChatMessage).id === 'string' &&
        typeof (item as ChatMessage).content === 'string' &&
        ((item as ChatMessage).role === 'user' ||
          (item as ChatMessage).role === 'assistant')
    );
  } catch {
    return [createInitialGreeting(mode)];
  }
}

export function saveConversation(
  mode: AssistantMode,
  messages: ChatMessage[],
  persistenceEnabled = true
): void {
  try {
    if (!persistenceEnabled) {
      window.localStorage.removeItem(getConversationStorageKey(mode));
      return;
    }
    window.localStorage.setItem(
      getConversationStorageKey(mode),
      JSON.stringify(messages)
    );
  } catch {
    // Ignorar falha de quota do navegador
  }
}

export function clearStoredConversation(
  mode: AssistantMode,
  persistenceEnabled = true
): ChatMessage[] {
  const initial = [createInitialGreeting(mode)];
  saveConversation(mode, initial, persistenceEnabled);
  return initial;
}

function buildSessionTitle(messages: ChatMessage[]): string {
  const firstUser = messages.find((m) => m.role === 'user' && m.content.trim());
  if (!firstUser) return 'Conversa com a Mina';
  const clean = firstUser.content.trim().replace(/\s+/g, ' ');
  return clean.length > 52 ? `${clean.slice(0, 49)}...` : clean;
}

export function loadSavedSessions(): SavedConversationSession[] {
  try {
    const raw = window.localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is SavedConversationSession =>
        Boolean(s) &&
        typeof s === 'object' &&
        typeof (s as SavedConversationSession).id === 'string' &&
        Array.isArray((s as SavedConversationSession).messages)
    );
  } catch {
    return [];
  }
}

function writeSavedSessions(sessions: SavedConversationSession[]): void {
  try {
    window.localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    // Ignorar falha de quota
  }
}

export function archiveConversationSession(
  mode: AssistantMode,
  messages: ChatMessage[]
): SavedConversationSession[] {
  const hasUserTurn = messages.some((m) => m.role === 'user');
  const current = loadSavedSessions();
  if (!hasUserTurn) return current;

  const entry: SavedConversationSession = {
    id: `session-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: buildSessionTitle(messages),
    mode,
    messages: [...messages],
    updatedAt: Date.now(),
  };

  const next = [entry, ...current].slice(0, 20);
  writeSavedSessions(next);
  return next;
}

export function deleteSavedSession(id: string): SavedConversationSession[] {
  const next = loadSavedSessions().filter((s) => s.id !== id);
  writeSavedSessions(next);
  return next;
}

export function clearAllSavedSessions(): SavedConversationSession[] {
  writeSavedSessions([]);
  return [];
}

export function loadAppearanceSettings(): AppearanceSettings {
  return loadCharacterAppearance();
}

export function saveAppearanceSettings(settings: AppearanceSettings): void {
  saveCharacterAppearance(settings);
}

export function loadAppSettings(): AppSettings {
  return loadStoredSettings();
}

export function saveAppSettings(settings: AppSettings): void {
  saveStoredSettings(settings);
}

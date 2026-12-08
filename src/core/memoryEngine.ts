import type {
  AssistantMode,
  ChatMessage,
  MemoryFact,
} from '../types/mina';

const MEMORY_FACTS_KEY = 'mina.memory.facts_v1';

export interface MemorySnippet {
  id: string;
  mode: AssistantMode;
  summary: string;
  createdAt: number;
}

export interface MemoryEngine {
  getContextWindow(
    messages: ChatMessage[],
    mode: AssistantMode,
    maxTurns?: number
  ): Array<{ role: 'user' | 'assistant'; content: string }>;
  listFacts(): MemoryFact[];
  addFact(text: string, source?: MemoryFact['source']): MemoryFact[];
  removeFact(id: string): MemoryFact[];
  clearFacts(): MemoryFact[];
  listSnapshots(mode: AssistantMode): Promise<MemorySnippet[]>;
}

export function extractExplicitMemoryCandidate(userText: string): string | null {
  const trimmed = userText.trim();
  if (!trimmed || trimmed.length > 220) return null;

  const rememberMatch = trimmed.match(
    /(?:lembre(?:-se)?\s+(?:que|de)|anota\s+aí\s+que|guarda\s+(?:isso|que))\s+(.+)/i
  );
  if (rememberMatch?.[1]) {
    const cleaned = rememberMatch[1].replace(/[.!?]+$/, '').trim();
    if (cleaned.length >= 4 && cleaned.length <= 160) {
      return cleaned;
    }
  }

  const nameMatch = trimmed.match(/^(?:meu nome é|pode me chamar de)\s+([A-Za-zÀ-ÿ\s]{2,40})/i);
  if (nameMatch?.[1]) {
    return `Prefere ser chamado(a) de ${nameMatch[1].trim()}`;
  }

  return null;
}

export class SessionMemoryEngine implements MemoryEngine {
  getContextWindow(
    messages: ChatMessage[],
    mode: AssistantMode,
    maxTurns = 20
  ): Array<{ role: 'user' | 'assistant'; content: string }> {
    return messages
      .filter(
        (msg) =>
          msg.mode === mode && !msg.error && msg.content.trim().length > 0
      )
      .slice(-maxTurns)
      .map((msg) => ({
        role: msg.role,
        content: msg.content,
      }));
  }

  listFacts(): MemoryFact[] {
    try {
      const raw = window.localStorage.getItem(MEMORY_FACTS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (item): item is MemoryFact =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as MemoryFact).id === 'string' &&
          typeof (item as MemoryFact).text === 'string'
      );
    } catch {
      return [];
    }
  }

  private persistFacts(facts: MemoryFact[]): void {
    try {
      window.localStorage.setItem(MEMORY_FACTS_KEY, JSON.stringify(facts));
    } catch {
      // Ignorar falha de quota
    }
  }

  addFact(text: string, source: MemoryFact['source'] = 'manual'): MemoryFact[] {
    const clean = text.trim().slice(0, 220);
    if (!clean) return this.listFacts();

    const current = this.listFacts();
    const duplicate = current.some(
      (f) => f.text.toLowerCase() === clean.toLowerCase()
    );
    if (duplicate) return current;

    const next: MemoryFact[] = [
      {
        id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: clean,
        source,
        createdAt: Date.now(),
      },
      ...current,
    ].slice(0, 30);

    this.persistFacts(next);
    return next;
  }

  removeFact(id: string): MemoryFact[] {
    const next = this.listFacts().filter((item) => item.id !== id);
    this.persistFacts(next);
    return next;
  }

  clearFacts(): MemoryFact[] {
    this.persistFacts([]);
    return [];
  }

  async listSnapshots(_mode: AssistantMode): Promise<MemorySnippet[]> {
    return this.listFacts().map((f) => ({
      id: f.id,
      mode: _mode,
      summary: f.text,
      createdAt: f.createdAt,
    }));
  }
}

export const sessionMemoryEngine = new SessionMemoryEngine();

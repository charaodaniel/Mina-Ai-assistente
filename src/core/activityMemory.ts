import type { AssistantMode, TouchRegion } from '../types/mina';

export type MinaActivityKind =
  | 'environment'
  | 'outfit'
  | 'touch'
  | 'settings'
  | 'activity'
  | 'memory'
  | 'code'
  | 'session';

export interface MinaActivityEvent {
  id: string;
  timestamp: number;
  mode: AssistantMode;
  kind: MinaActivityKind;
  summary: string;
  detail?: string;
}

const ACTIVITY_STORAGE_KEY = 'mina.activity.events_v1';
const MAX_ACTIVITY_EVENTS = 140;
const MAX_AGE_MS = 14 * 86_400_000;

let inMemoryEvents: MinaActivityEvent[] = [];

function canUseLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && Boolean(window.localStorage);
  } catch {
    return false;
  }
}

export function loadActivityEvents(persistenceEnabled = true): MinaActivityEvent[] {
  if (!persistenceEnabled || !canUseLocalStorage()) {
    return [...inMemoryEvents];
  }
  try {
    const raw = window.localStorage.getItem(ACTIVITY_STORAGE_KEY);
    if (!raw) return [...inMemoryEvents];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [...inMemoryEvents];
    const cutoff = Date.now() - MAX_AGE_MS;
    const valid = parsed.filter(
      (item): item is MinaActivityEvent =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as MinaActivityEvent).id === 'string' &&
        typeof (item as MinaActivityEvent).summary === 'string' &&
        typeof (item as MinaActivityEvent).timestamp === 'number' &&
        (item as MinaActivityEvent).timestamp >= cutoff
    );
    inMemoryEvents = valid.slice(0, MAX_ACTIVITY_EVENTS);
    return [...inMemoryEvents];
  } catch {
    return [...inMemoryEvents];
  }
}

function writeActivityEvents(
  events: MinaActivityEvent[],
  persistenceEnabled = true
): void {
  inMemoryEvents = events.slice(0, MAX_ACTIVITY_EVENTS);
  if (!persistenceEnabled || !canUseLocalStorage()) return;
  try {
    window.localStorage.setItem(
      ACTIVITY_STORAGE_KEY,
      JSON.stringify(inMemoryEvents)
    );
  } catch {
    // Ignorar falha de quota
  }
}

export function clearActivityEvents(): MinaActivityEvent[] {
  inMemoryEvents = [];
  if (canUseLocalStorage()) {
    try {
      window.localStorage.removeItem(ACTIVITY_STORAGE_KEY);
    } catch {
      // Ignorar erro de storage
    }
  }
  return [];
}

export function recordActivityEvent(params: {
  mode: AssistantMode;
  kind: MinaActivityKind;
  summary: string;
  detail?: string;
  persistenceEnabled?: boolean;
  dedupeWindowMs?: number;
  now?: number;
}): MinaActivityEvent[] {
  const persistenceEnabled = params.persistenceEnabled !== false;
  const now = params.now ?? Date.now();
  const cleanSummary = params.summary.trim().slice(0, 180);
  if (!cleanSummary) return loadActivityEvents(persistenceEnabled);

  const current = loadActivityEvents(persistenceEnabled);
  const windowMs = params.dedupeWindowMs ?? 45_000;

  const isDuplicateRecent = current.some(
    (item) =>
      item.mode === params.mode &&
      item.kind === params.kind &&
      item.summary === cleanSummary &&
      Math.abs(now - item.timestamp) <= windowMs
  );
  if (isDuplicateRecent) {
    return current;
  }

  const nextEntry: MinaActivityEvent = {
    id: `act-${now}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: now,
    mode: params.mode,
    kind: params.kind,
    summary: cleanSummary,
    ...(params.detail?.trim()
      ? { detail: params.detail.trim().slice(0, 160) }
      : {}),
  };

  const cutoff = now - MAX_AGE_MS;
  const next = [nextEntry, ...current]
    .filter((item) => item.timestamp >= cutoff)
    .slice(0, MAX_ACTIVITY_EVENTS);

  writeActivityEvents(next, persistenceEnabled);
  return next;
}

const TOUCH_REGION_SUMMARY: Record<TouchRegion, string> = {
  hair: 'Carinho/toque no cabelo',
  face: 'Toque leve no rosto',
  head: 'Cafuné/toque na cabeça',
  shoulders: 'Toque nos ombros',
  body: 'Toque no visual/corpo',
  other: 'Toque leve na personagem',
  empty: 'Toque na área do cenário ao redor',
  ui: 'Interação em controle da interface',
};

export function describeTouchActivity(region: TouchRegion): string {
  return TOUCH_REGION_SUMMARY[region] ?? 'Interação por toque na tela';
}

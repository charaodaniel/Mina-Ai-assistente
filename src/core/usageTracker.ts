import { useSyncExternalStore } from 'react';
import type {
  ApiUsageEntry,
  TokenUsageSnapshot,
  UsageCategory,
  UsageSourceId,
} from '../types/mina';

const USAGE_STORAGE_KEY = 'mina.usage.v1';
const MAX_STORED_ENTRIES = 150;

export interface CategoryUsageTotals {
  apiRequests: number;
  localExecutions: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface ProviderUsageTotals {
  provider: UsageSourceId;
  providerLabel: string;
  apiRequests: number;
  localExecutions: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface UsageAggregateBucket {
  totalApiRequests: number;
  totalLocalExecutions: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  byCategory: Record<UsageCategory, CategoryUsageTotals>;
  byProvider: Record<string, ProviderUsageTotals>;
}

interface PersistedUsagePayload {
  allTime: UsageAggregateBucket;
  entries: ApiUsageEntry[];
  updatedAt: number;
}

export interface UsageStoreSnapshot {
  sessionStartedAt: number;
  session: UsageAggregateBucket;
  allTime: UsageAggregateBucket;
  entries: ApiUsageEntry[];
}

function createEmptyCategoryTotals(): CategoryUsageTotals {
  return {
    apiRequests: 0,
    localExecutions: 0,
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
  };
}

function createEmptyBucket(): UsageAggregateBucket {
  return {
    totalApiRequests: 0,
    totalLocalExecutions: 0,
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    byCategory: {
      chat: createEmptyCategoryTotals(),
      voice: createEmptyCategoryTotals(),
      transcription: createEmptyCategoryTotals(),
    },
    byProvider: {},
  };
}

function normalizeCategoryTotals(
  raw?: Partial<CategoryUsageTotals>
): CategoryUsageTotals {
  return {
    apiRequests: Math.max(0, Number(raw?.apiRequests ?? 0)),
    localExecutions: Math.max(0, Number(raw?.localExecutions ?? 0)),
    promptTokens: Math.max(0, Number(raw?.promptTokens ?? 0)),
    completionTokens: Math.max(0, Number(raw?.completionTokens ?? 0)),
    totalTokens: Math.max(0, Number(raw?.totalTokens ?? 0)),
  };
}

function normalizeBucket(raw?: Partial<UsageAggregateBucket>): UsageAggregateBucket {
  const empty = createEmptyBucket();
  if (!raw) return empty;
  const byProvider: Record<string, ProviderUsageTotals> = {};
  if (raw.byProvider && typeof raw.byProvider === 'object') {
    for (const [key, item] of Object.entries(raw.byProvider)) {
      if (!item || typeof item !== 'object') continue;
      byProvider[key] = {
        provider: item.provider ?? (key as UsageSourceId),
        providerLabel: String(item.providerLabel ?? key),
        apiRequests: Math.max(0, Number(item.apiRequests ?? 0)),
        localExecutions: Math.max(0, Number(item.localExecutions ?? 0)),
        promptTokens: Math.max(0, Number(item.promptTokens ?? 0)),
        completionTokens: Math.max(0, Number(item.completionTokens ?? 0)),
        totalTokens: Math.max(0, Number(item.totalTokens ?? 0)),
      };
    }
  }
  return {
    totalApiRequests: Math.max(0, Number(raw.totalApiRequests ?? 0)),
    totalLocalExecutions: Math.max(0, Number(raw.totalLocalExecutions ?? 0)),
    promptTokens: Math.max(0, Number(raw.promptTokens ?? 0)),
    completionTokens: Math.max(0, Number(raw.completionTokens ?? 0)),
    totalTokens: Math.max(0, Number(raw.totalTokens ?? 0)),
    byCategory: {
      chat: normalizeCategoryTotals(raw.byCategory?.chat),
      voice: normalizeCategoryTotals(raw.byCategory?.voice),
      transcription: normalizeCategoryTotals(raw.byCategory?.transcription),
    },
    byProvider,
  };
}

function applyEntryToBucket(
  bucket: UsageAggregateBucket,
  entry: ApiUsageEntry
): UsageAggregateBucket {
  const isLocal = entry.apiRequests === 0;
  const nextByCategory = {
    ...bucket.byCategory,
    [entry.category]: {
      apiRequests:
        bucket.byCategory[entry.category].apiRequests + entry.apiRequests,
      localExecutions:
        bucket.byCategory[entry.category].localExecutions + (isLocal ? 1 : 0),
      promptTokens:
        bucket.byCategory[entry.category].promptTokens + entry.promptTokens,
      completionTokens:
        bucket.byCategory[entry.category].completionTokens +
        entry.completionTokens,
      totalTokens:
        bucket.byCategory[entry.category].totalTokens + entry.totalTokens,
    },
  };

  const existingProvider = bucket.byProvider[entry.provider] ?? {
    provider: entry.provider,
    providerLabel: entry.providerLabel,
    apiRequests: 0,
    localExecutions: 0,
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
  };

  const nextByProvider: Record<string, ProviderUsageTotals> = {
    ...bucket.byProvider,
    [entry.provider]: {
      ...existingProvider,
      providerLabel: entry.providerLabel || existingProvider.providerLabel,
      apiRequests: existingProvider.apiRequests + entry.apiRequests,
      localExecutions: existingProvider.localExecutions + (isLocal ? 1 : 0),
      promptTokens: existingProvider.promptTokens + entry.promptTokens,
      completionTokens:
        existingProvider.completionTokens + entry.completionTokens,
      totalTokens: existingProvider.totalTokens + entry.totalTokens,
    },
  };

  return {
    totalApiRequests: bucket.totalApiRequests + entry.apiRequests,
    totalLocalExecutions: bucket.totalLocalExecutions + (isLocal ? 1 : 0),
    promptTokens: bucket.promptTokens + entry.promptTokens,
    completionTokens: bucket.completionTokens + entry.completionTokens,
    totalTokens: bucket.totalTokens + entry.totalTokens,
    byCategory: nextByCategory,
    byProvider: nextByProvider,
  };
}

function loadPersistedUsage(): PersistedUsagePayload {
  try {
    if (typeof window === 'undefined') {
      return { allTime: createEmptyBucket(), entries: [], updatedAt: Date.now() };
    }
    const raw = window.localStorage.getItem(USAGE_STORAGE_KEY);
    if (!raw) {
      return { allTime: createEmptyBucket(), entries: [], updatedAt: Date.now() };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedUsagePayload>;
    const entries = Array.isArray(parsed.entries)
      ? parsed.entries.slice(0, MAX_STORED_ENTRIES)
      : [];
    return {
      allTime: normalizeBucket(parsed.allTime),
      entries,
      updatedAt: Number(parsed.updatedAt ?? Date.now()),
    };
  } catch {
    return { allTime: createEmptyBucket(), entries: [], updatedAt: Date.now() };
  }
}

function savePersistedUsage(payload: PersistedUsagePayload): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignorar falha de quota no navegador
  }
}

const initialPersisted = loadPersistedUsage();

let storeSnapshot: UsageStoreSnapshot = {
  sessionStartedAt: Date.now(),
  session: createEmptyBucket(),
  allTime: initialPersisted.allTime,
  entries: initialPersisted.entries,
};

const listeners = new Set<() => void>();

function emitChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function getUsageSnapshot(): UsageStoreSnapshot {
  return storeSnapshot;
}

export function subscribeUsageStats(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useUsageStats(): UsageStoreSnapshot {
  return useSyncExternalStore(
    subscribeUsageStats,
    getUsageSnapshot,
    getUsageSnapshot
  );
}

export interface RecordUsageParams {
  category: UsageCategory;
  provider: UsageSourceId;
  providerLabel: string;
  model?: string;
  apiRequests?: number;
  usage?: TokenUsageSnapshot;
  detail?: string;
}

export function recordUsageEvent(params: RecordUsageParams): ApiUsageEntry {
  const apiRequests =
    typeof params.apiRequests === 'number'
      ? Math.max(0, params.apiRequests)
      : params.provider === 'local' || params.provider === 'browser'
        ? 0
        : 1;
  const promptTokens = Math.max(0, params.usage?.promptTokens ?? 0);
  const completionTokens = Math.max(0, params.usage?.completionTokens ?? 0);
  const totalTokens = Math.max(
    promptTokens + completionTokens,
    params.usage?.totalTokens ?? 0
  );

  const entry: ApiUsageEntry = {
    id: `use-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
    category: params.category,
    provider: params.provider,
    providerLabel: params.providerLabel,
    model: params.model,
    apiRequests,
    promptTokens,
    completionTokens,
    totalTokens,
    estimated: params.usage?.estimated,
    detail: params.detail,
  };

  const nextEntries = [entry, ...storeSnapshot.entries].slice(
    0,
    MAX_STORED_ENTRIES
  );
  const nextSession = applyEntryToBucket(storeSnapshot.session, entry);
  const nextAllTime = applyEntryToBucket(storeSnapshot.allTime, entry);

  storeSnapshot = {
    sessionStartedAt: storeSnapshot.sessionStartedAt,
    session: nextSession,
    allTime: nextAllTime,
    entries: nextEntries,
  };

  savePersistedUsage({
    allTime: nextAllTime,
    entries: nextEntries,
    updatedAt: Date.now(),
  });

  emitChange();
  return entry;
}

export function resetUsageStats(): void {
  storeSnapshot = {
    sessionStartedAt: Date.now(),
    session: createEmptyBucket(),
    allTime: createEmptyBucket(),
    entries: [],
  };
  savePersistedUsage({
    allTime: storeSnapshot.allTime,
    entries: [],
    updatedAt: Date.now(),
  });
  emitChange();
}

export function formatUsageSummaryForMina(): string {
  const { session, allTime } = storeSnapshot;
  const sChat = session.byCategory.chat;
  const sVoice = session.byCategory.voice;
  const sStt = session.byCategory.transcription;
  const aChat = allTime.byCategory.chat;
  const aVoice = allTime.byCategory.voice;
  const aStt = allTime.byCategory.transcription;

  let alertNote = '';
  try {
    if (typeof window !== 'undefined') {
      const rawBudget = window.localStorage.getItem('mina.usage.budget.v1');
      const parsed = rawBudget
        ? (JSON.parse(rawBudget) as {
            enabled?: boolean;
            metric?: string;
            scope?: string;
            limit?: number;
            thresholdPercent?: number;
          })
        : {};
      const enabled = parsed.enabled ?? true;
      const metric = parsed.metric === 'requests' ? 'requests' : 'tokens';
      const scope = parsed.scope === 'session' ? 'session' : 'allTime';
      const limit = Math.max(1, Number(parsed.limit ?? 100_000));
      const threshold = Math.min(
        100,
        Math.max(10, Number(parsed.thresholdPercent ?? 75))
      );
      const bucket = scope === 'session' ? session : allTime;
      const current =
        metric === 'requests' ? bucket.totalApiRequests : bucket.totalTokens;
      const pct = Math.round((current / limit) * 100);
      const unit = metric === 'requests' ? 'requisições' : 'tokens';
      alertNote = enabled
        ? ` Alerta configurado: ${threshold}% de ${limit} ${unit} (${scope === 'session' ? 'sessão' : 'acumulado'}, uso atual: ${pct}%).`
        : ` Alerta automático desativado (uso atual: ${pct}% de ${limit} ${unit}).`;
    }
  } catch {
    alertNote = '';
  }

  return (
    `Nesta sessão: ${session.totalApiRequests} req API (${session.totalTokens} tokens; ` +
    `consultas: ${sChat.apiRequests} req / ${sChat.totalTokens} tok, ` +
    `voz: ${sVoice.apiRequests} req / ${sVoice.totalTokens} tok, ` +
    `transcrição: ${sStt.apiRequests} req / ${sStt.totalTokens} tok, ` +
    `ações locais 0 req: ${session.totalLocalExecutions}). ` +
    `Total acumulado: ${allTime.totalApiRequests} req API (${allTime.totalTokens} tokens; ` +
    `consultas ${aChat.apiRequests} req, voz ${aVoice.apiRequests} req, transcrição ${aStt.apiRequests} req; ` +
    `locais 0 req: ${allTime.totalLocalExecutions}).${alertNote}`
  );
}

import { useSyncExternalStore } from 'react';
import type {
  AlertCommand,
  MinaNotification,
  UsageBudgetConfig,
} from '../types/mina';
import {
  getUsageSnapshot,
  subscribeUsageStats,
  type UsageAggregateBucket,
} from './usageTracker';

const BUDGET_STORAGE_KEY = 'mina.usage.budget.v1';
const NOTIFICATIONS_STORAGE_KEY = 'mina.notifications.v1';
const TRIGGER_STATE_STORAGE_KEY = 'mina.usage.alert_state.v1';
const MAX_NOTIFICATIONS = 40;

export const DEFAULT_USAGE_BUDGET: UsageBudgetConfig = {
  enabled: true,
  metric: 'tokens',
  scope: 'allTime',
  limit: 100_000,
  thresholdPercent: 75,
  browserNotificationsEnabled: true,
  speakAlertsEnabled: true,
};

export interface NotificationStoreSnapshot {
  budget: UsageBudgetConfig;
  notifications: MinaNotification[];
  activeToast: MinaNotification | null;
  browserPermission: NotificationPermission | 'unsupported';
  unreadCount: number;
}

interface TriggerState {
  thresholdHitKey?: string;
  fullLimitHitKey?: string;
}

type ChatAlertListener = (notification: MinaNotification, speakText?: string) => void;

function getBrowserPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return window.Notification.permission;
  } catch {
    return 'unsupported';
  }
}

function loadBudgetConfig(): UsageBudgetConfig {
  try {
    if (typeof window === 'undefined') return DEFAULT_USAGE_BUDGET;
    const raw = window.localStorage.getItem(BUDGET_STORAGE_KEY);
    if (!raw) return DEFAULT_USAGE_BUDGET;
    const parsed = JSON.parse(raw) as Partial<UsageBudgetConfig>;
    return {
      enabled:
        typeof parsed.enabled === 'boolean'
          ? parsed.enabled
          : DEFAULT_USAGE_BUDGET.enabled,
      metric: parsed.metric === 'requests' ? 'requests' : 'tokens',
      scope: parsed.scope === 'session' ? 'session' : 'allTime',
      limit:
        typeof parsed.limit === 'number' &&
        Number.isFinite(parsed.limit) &&
        parsed.limit >= 1
          ? Math.round(parsed.limit)
          : DEFAULT_USAGE_BUDGET.limit,
      thresholdPercent:
        typeof parsed.thresholdPercent === 'number' &&
        Number.isFinite(parsed.thresholdPercent)
          ? Math.min(100, Math.max(10, Math.round(parsed.thresholdPercent)))
          : DEFAULT_USAGE_BUDGET.thresholdPercent,
      browserNotificationsEnabled:
        typeof parsed.browserNotificationsEnabled === 'boolean'
          ? parsed.browserNotificationsEnabled
          : DEFAULT_USAGE_BUDGET.browserNotificationsEnabled,
      speakAlertsEnabled:
        typeof parsed.speakAlertsEnabled === 'boolean'
          ? parsed.speakAlertsEnabled
          : DEFAULT_USAGE_BUDGET.speakAlertsEnabled,
    };
  } catch {
    return DEFAULT_USAGE_BUDGET;
  }
}

function saveBudgetConfig(budget: UsageBudgetConfig): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(budget));
  } catch {
    // Ignorar falha de quota
  }
}

function loadNotifications(): MinaNotification[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (n): n is MinaNotification =>
          Boolean(n) &&
          typeof n === 'object' &&
          typeof (n as MinaNotification).id === 'string' &&
          typeof (n as MinaNotification).title === 'string' &&
          typeof (n as MinaNotification).body === 'string'
      )
      .slice(0, MAX_NOTIFICATIONS);
  } catch {
    return [];
  }
}

function saveNotifications(list: MinaNotification[]): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      NOTIFICATIONS_STORAGE_KEY,
      JSON.stringify(list.slice(0, MAX_NOTIFICATIONS))
    );
  } catch {
    // Ignorar falha de quota
  }
}

function loadTriggerState(): TriggerState {
  try {
    if (typeof window === 'undefined') return {};
    const raw = window.localStorage.getItem(TRIGGER_STATE_STORAGE_KEY);
    if (!raw) return {};
    return (JSON.parse(raw) as TriggerState) ?? {};
  } catch {
    return {};
  }
}

function saveTriggerState(state: TriggerState): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      TRIGGER_STATE_STORAGE_KEY,
      JSON.stringify(state)
    );
  } catch {
    // Ignorar falha de quota
  }
}

function formatNum(value: number): string {
  try {
    return new Intl.NumberFormat('pt-BR').format(Math.round(value));
  } catch {
    return String(Math.round(value));
  }
}

export function computeBudgetProgress(
  budget: UsageBudgetConfig,
  bucket?: UsageAggregateBucket
): {
  currentValue: number;
  limit: number;
  percent: number;
  unitLabel: string;
} {
  const usageSnap = getUsageSnapshot();
  const targetBucket =
    bucket ?? (budget.scope === 'session' ? usageSnap.session : usageSnap.allTime);
  const currentValue =
    budget.metric === 'requests'
      ? targetBucket.totalApiRequests
      : targetBucket.totalTokens;
  const limit = Math.max(1, budget.limit);
  const percent = Math.round((currentValue / limit) * 100);
  const unitLabel = budget.metric === 'requests' ? 'requisições' : 'tokens';
  return { currentValue, limit, percent, unitLabel };
}

export function formatBudgetSummaryForMina(): string {
  const { budget } = storeSnapshot;
  const progress = computeBudgetProgress(budget);
  const scopeLabel =
    budget.scope === 'session' ? 'sessão atual' : 'total acumulado';
  if (!budget.enabled) {
    return `Alerta automático de consumo: desativado (limite configurado em ${formatNum(progress.limit)} ${progress.unitLabel}, uso ${progress.percent}%).`;
  }
  return (
    `Alerta automático de consumo: ATIVO em ${budget.thresholdPercent}% de ` +
    `${formatNum(progress.limit)} ${progress.unitLabel} (${scopeLabel}). ` +
    `Uso atual da meta: ${formatNum(progress.currentValue)}/${formatNum(progress.limit)} (${progress.percent}%).`
  );
}

const initialBudget = loadBudgetConfig();
const initialNotifications = loadNotifications();
let triggerState: TriggerState = loadTriggerState();
let toastTimer: number | null = null;

let storeSnapshot: NotificationStoreSnapshot = {
  budget: initialBudget,
  notifications: initialNotifications,
  activeToast: null,
  browserPermission: getBrowserPermission(),
  unreadCount: initialNotifications.filter((n) => !n.read).length,
};

const listeners = new Set<() => void>();
const chatAlertListeners = new Set<ChatAlertListener>();

function emitChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function getNotificationSnapshot(): NotificationStoreSnapshot {
  return storeSnapshot;
}

export function subscribeNotifications(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function subscribeChatAlertEvents(
  listener: ChatAlertListener
): () => void {
  chatAlertListeners.add(listener);
  return () => {
    chatAlertListeners.delete(listener);
  };
}

export function useNotificationCenter(): NotificationStoreSnapshot {
  return useSyncExternalStore(
    subscribeNotifications,
    getNotificationSnapshot,
    getNotificationSnapshot
  );
}

async function sendNativeBrowserNotification(
  title: string,
  body: string,
  tag: string
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (window.Notification.permission !== 'granted') {
    return false;
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 600)),
      ]);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag,
        });
        return true;
      }
    }
  } catch {
    // Fallback para new Notification() padrão
  }

  try {
    new window.Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag,
    });
    return true;
  } catch {
    return false;
  }
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    storeSnapshot = {
      ...storeSnapshot,
      browserPermission: 'unsupported',
    };
    emitChange();
    return 'unsupported';
  }

  try {
    const result = await window.Notification.requestPermission();
    storeSnapshot = {
      ...storeSnapshot,
      browserPermission: result,
      budget:
        result === 'granted'
          ? { ...storeSnapshot.budget, browserNotificationsEnabled: true }
          : storeSnapshot.budget,
    };
    if (result === 'granted') {
      saveBudgetConfig(storeSnapshot.budget);
    }
    emitChange();
    return result;
  } catch {
    const current = getBrowserPermission();
    storeSnapshot = {
      ...storeSnapshot,
      browserPermission: current,
    };
    emitChange();
    return current;
  }
}

export function pushMinaNotification(params: {
  title: string;
  body: string;
  category?: MinaNotification['category'];
  severity?: MinaNotification['severity'];
  percentage?: number;
  notifyChat?: boolean;
  speakText?: string;
  tag?: string;
}): MinaNotification {
  const entry: MinaNotification = {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: params.title,
    body: params.body,
    category: params.category ?? 'usage',
    severity: params.severity ?? 'info',
    timestamp: Date.now(),
    read: false,
    percentage: params.percentage,
  };

  const nextList = [entry, ...storeSnapshot.notifications].slice(
    0,
    MAX_NOTIFICATIONS
  );

  storeSnapshot = {
    ...storeSnapshot,
    notifications: nextList,
    activeToast: entry,
    browserPermission: getBrowserPermission(),
    unreadCount: nextList.filter((n) => !n.read).length,
  };

  saveNotifications(nextList);
  emitChange();

  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
  }
  toastTimer = window.setTimeout(() => {
    if (storeSnapshot.activeToast?.id === entry.id) {
      storeSnapshot = {
        ...storeSnapshot,
        activeToast: null,
      };
      emitChange();
    }
  }, 10_000);

  if (storeSnapshot.budget.browserNotificationsEnabled) {
    void sendNativeBrowserNotification(
      entry.title,
      entry.body,
      params.tag ?? `mina-${entry.category}`
    );
  }

  if (params.notifyChat) {
    for (const listener of chatAlertListeners) {
      listener(
        entry,
        storeSnapshot.budget.speakAlertsEnabled ? params.speakText : undefined
      );
    }
  }

  return entry;
}

export function dismissActiveToast(): void {
  if (!storeSnapshot.activeToast) return;
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
    toastTimer = null;
  }
  storeSnapshot = {
    ...storeSnapshot,
    activeToast: null,
  };
  emitChange();
}

export function markAllNotificationsRead(): void {
  if (storeSnapshot.unreadCount === 0) return;
  const nextList = storeSnapshot.notifications.map((n) =>
    n.read ? n : { ...n, read: true }
  );
  storeSnapshot = {
    ...storeSnapshot,
    notifications: nextList,
    unreadCount: 0,
  };
  saveNotifications(nextList);
  emitChange();
}

export function clearAllNotifications(): void {
  storeSnapshot = {
    ...storeSnapshot,
    notifications: [],
    activeToast: null,
    unreadCount: 0,
  };
  saveNotifications([]);
  emitChange();
}

export function updateUsageBudgetConfig(
  patch: Partial<UsageBudgetConfig>
): UsageBudgetConfig {
  const prev = storeSnapshot.budget;
  const next: UsageBudgetConfig = {
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : prev.enabled,
    metric:
      patch.metric === 'requests' || patch.metric === 'tokens'
        ? patch.metric
        : prev.metric,
    scope:
      patch.scope === 'session' || patch.scope === 'allTime'
        ? patch.scope
        : prev.scope,
    limit:
      typeof patch.limit === 'number' &&
      Number.isFinite(patch.limit) &&
      patch.limit >= 1
        ? Math.round(patch.limit)
        : prev.limit,
    thresholdPercent:
      typeof patch.thresholdPercent === 'number' &&
      Number.isFinite(patch.thresholdPercent)
        ? Math.min(100, Math.max(10, Math.round(patch.thresholdPercent)))
        : prev.thresholdPercent,
    browserNotificationsEnabled:
      typeof patch.browserNotificationsEnabled === 'boolean'
        ? patch.browserNotificationsEnabled
        : prev.browserNotificationsEnabled,
    speakAlertsEnabled:
      typeof patch.speakAlertsEnabled === 'boolean'
        ? patch.speakAlertsEnabled
        : prev.speakAlertsEnabled,
  };

  if (
    next.limit !== prev.limit ||
    next.thresholdPercent !== prev.thresholdPercent ||
    next.metric !== prev.metric ||
    next.scope !== prev.scope
  ) {
    triggerState = {};
    saveTriggerState(triggerState);
  }

  storeSnapshot = {
    ...storeSnapshot,
    budget: next,
    browserPermission: getBrowserPermission(),
  };
  saveBudgetConfig(next);
  emitChange();

  evaluateUsageBudgetThresholds(false);
  return next;
}

export function sendUsageStatusNotification(options?: {
  notifyChat?: boolean;
}): MinaNotification {
  const snap = getUsageSnapshot();
  const progress = computeBudgetProgress(storeSnapshot.budget);
  const scopeText =
    storeSnapshot.budget.scope === 'session' ? 'na sessão' : 'acumulado';
  const cat = snap.allTime.byCategory;

  const title = `Mina · Resumo de consumo (${progress.percent}%)`;
  const body =
    `${formatNum(progress.currentValue)} / ${formatNum(progress.limit)} ${progress.unitLabel} ${scopeText}. ` +
    `Consultas: ${cat.chat.apiRequests} req · Voz: ${cat.voice.apiRequests} req · Transcrição: ${cat.transcription.apiRequests} req.`;

  return pushMinaNotification({
    title,
    body,
    category: 'usage',
    severity: progress.percent >= storeSnapshot.budget.thresholdPercent ? 'warning' : 'info',
    percentage: progress.percent,
    notifyChat: options?.notifyChat ?? false,
    tag: 'mina-usage-summary',
  });
}

function buildRuleKey(budget: UsageBudgetConfig): string {
  return `${budget.scope}:${budget.metric}:${budget.limit}:${budget.thresholdPercent}`;
}

export function evaluateUsageBudgetThresholds(notifyChatOnHit = true): void {
  const { budget } = storeSnapshot;
  if (!budget.enabled) return;

  const snap = getUsageSnapshot();
  const bucket = budget.scope === 'session' ? snap.session : snap.allTime;
  const { currentValue, limit, percent, unitLabel } = computeBudgetProgress(
    budget,
    bucket
  );

  if (currentValue === 0) {
    if (triggerState.thresholdHitKey || triggerState.fullLimitHitKey) {
      triggerState = {};
      saveTriggerState(triggerState);
    }
    return;
  }

  const ruleKey = buildRuleKey(budget);
  const scopeLabel =
    budget.scope === 'session' ? 'da sessão atual' : 'do total acumulado';
  const cat = bucket.byCategory;

  if (percent >= 100 && triggerState.fullLimitHitKey !== ruleKey) {
    triggerState = {
      ...triggerState,
      thresholdHitKey: ruleKey,
      fullLimitHitKey: ruleKey,
    };
    saveTriggerState(triggerState);

    const title = `Mina · Limite de ${unitLabel} atingido (${percent}%)`;
    const body =
      `Chegamos a ${formatNum(currentValue)} de ${formatNum(limit)} ${unitLabel} ${scopeLabel} ` +
      `(Consulta ${cat.chat.apiRequests} req · Voz ${cat.voice.apiRequests} req · Transcrição ${cat.transcription.apiRequests} req).`;

    pushMinaNotification({
      title,
      body,
      category: 'usage',
      severity: 'warning',
      percentage: percent,
      notifyChat: notifyChatOnHit,
      speakText: `Atenção: atingimos ${percent}% do limite de ${unitLabel} ${scopeLabel}.`,
      tag: 'mina-usage-limit-100',
    });
    return;
  }

  if (
    percent >= budget.thresholdPercent &&
    triggerState.thresholdHitKey !== ruleKey
  ) {
    triggerState = {
      ...triggerState,
      thresholdHitKey: ruleKey,
    };
    saveTriggerState(triggerState);

    const title = `Mina · Alerta de ${budget.thresholdPercent}% de consumo`;
    const body =
      `Você pediu para avisar em ${budget.thresholdPercent}%: já usamos ${formatNum(currentValue)} de ${formatNum(limit)} ${unitLabel} (${percent}%) ${scopeLabel}.`;

    pushMinaNotification({
      title,
      body,
      category: 'usage',
      severity: 'warning',
      percentage: percent,
      notifyChat: notifyChatOnHit,
      speakText: `Oi! Passando para avisar que já chegamos a ${percent}% do consumo configurado de ${unitLabel}.`,
      tag: 'mina-usage-threshold',
    });
  }
}

export function applyAlertCommandFromMina(cmd: AlertCommand): void {
  const patch: Partial<UsageBudgetConfig> = {};
  if (typeof cmd.enabled === 'boolean') patch.enabled = cmd.enabled;
  if (typeof cmd.percent === 'number') {
    patch.thresholdPercent = cmd.percent;
    if (patch.enabled === undefined) patch.enabled = true;
  }
  if (typeof cmd.limit === 'number') patch.limit = cmd.limit;
  if (cmd.metric) patch.metric = cmd.metric;
  if (cmd.scope) patch.scope = cmd.scope;

  if (Object.keys(patch).length > 0) {
    const updated = updateUsageBudgetConfig(patch);
    if (!cmd.notify) {
      const unitLabel =
        updated.metric === 'requests' ? 'requisições' : 'tokens';
      const progress = computeBudgetProgress(updated);
      pushMinaNotification({
        title: `Mina · Alerta configurado (${updated.thresholdPercent}%)`,
        body: `Vou te avisar ao atingir ${updated.thresholdPercent}% de ${formatNum(updated.limit)} ${unitLabel} (atualmente em ${progress.percent}%).`,
        category: 'alert',
        severity: 'info',
        percentage: progress.percent,
        notifyChat: false,
        tag: 'mina-alert-configured',
      });
    }
  }

  if (cmd.notify === 'usage') {
    sendUsageStatusNotification({ notifyChat: false });
  } else if (cmd.notify === 'custom') {
    pushMinaNotification({
      title: cmd.title || 'Mina · Aviso',
      body:
        cmd.message ||
        'Passando para deixar sua notificação conforme combinado!',
      category: 'alert',
      severity: 'info',
      notifyChat: false,
      tag: 'mina-custom-alert',
    });
  }
}

export function detectClientSideAlertFallback(
  userMessage: string
): AlertCommand | undefined {
  const lower = userMessage.toLowerCase();
  const mentionsUsageOrToken =
    /token|consumo|gasto|uso|requisi[cç][aã]o|requisi[cç][oõ]es|cota|limite/.test(
      lower
    );
  const mentionsAlertVerb =
    /avis|notifi|alert|lembra|chegar|bater|atingir/.test(lower);

  if (!mentionsUsageOrToken || !mentionsAlertVerb) {
    return undefined;
  }

  const percentMatch = lower.match(/(\d{2,3})\s*%/);
  const limitMatch = lower.match(
    /(?:de|limite\s*(?:de)?|para)\s*(\d[\d.,]*)\s*(k|mil)?\s*(tokens?|requisi[cç][oõ]es|req)?/
  );

  let parsedLimit: number | undefined;
  if (limitMatch?.[1]) {
    const baseNum = Number(limitMatch[1].replace(/[.,]/g, ''));
    if (Number.isFinite(baseNum) && baseNum >= 1) {
      const mult =
        limitMatch[2] === 'k' || limitMatch[2] === 'mil' ? 1000 : 1;
      parsedLimit = baseNum * mult;
    }
  }

  const metric =
    /requisi[cç][aã]o|requisi[cç][oõ]es|\breq\b/.test(lower)
      ? 'requests'
      : /token/.test(lower)
        ? 'tokens'
        : undefined;

  if (percentMatch) {
    const pct = Math.min(100, Math.max(10, Number(percentMatch[1])));
    return {
      enabled: true,
      percent: pct,
      ...(parsedLimit ? { limit: parsedLimit } : {}),
      ...(metric ? { metric } : {}),
    };
  }

  if (/manda|envia|enviar|mandar|dispara/.test(lower) && /notifica/.test(lower)) {
    return { notify: 'usage' };
  }

  return undefined;
}

// Avalia automaticamente sempre que um novo uso de API for gravado
subscribeUsageStats(() => {
  evaluateUsageBudgetThresholds(true);
});

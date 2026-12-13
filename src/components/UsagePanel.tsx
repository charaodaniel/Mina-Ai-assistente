import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  BellRing,
  CheckCheck,
  Cpu,
  MessageSquare,
  Mic,
  Send,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  clearAllNotifications,
  computeBudgetProgress,
  markAllNotificationsRead,
  requestBrowserNotificationPermission,
  sendUsageStatusNotification,
  updateUsageBudgetConfig,
  useNotificationCenter,
} from '../core/notificationManager';
import { resetUsageStats, useUsageStats } from '../core/usageTracker';
import type {
  ApiUsageEntry,
  UsageAlertMetric,
  UsageAlertScope,
  UsageCategory,
} from '../types/mina';

interface UsagePanelProps {
  activeProviderLabel?: string;
  onAskMinaAboutUsage?: () => void;
}

type ScopeMode = 'session' | 'allTime';
type CategoryFilter = 'all' | UsageCategory;

const CATEGORY_META: Record<
  UsageCategory,
  {
    label: string;
    subtitle: string;
    barClass: string;
    icon: typeof MessageSquare;
  }
> = {
  chat: {
    label: 'Consulta',
    subtitle: 'Diálogo e raciocínio',
    barClass: 'bg-[#8B5CF6]',
    icon: MessageSquare,
  },
  voice: {
    label: 'Voz',
    subtitle: 'Síntese de áudio (TTS)',
    barClass: 'bg-[#F5A8D5]',
    icon: Volume2,
  },
  transcription: {
    label: 'Transcrição',
    subtitle: 'Escuta e ouvido (STT)',
    barClass: 'bg-[#38BDF8]',
    icon: Mic,
  },
};

function formatInt(value: number): string {
  try {
    return new Intl.NumberFormat('pt-BR').format(Math.round(value));
  } catch {
    return String(Math.round(value));
  }
}

function formatEntryTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

function formatSessionSince(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return 'agora';
  }
}

export function UsagePanel({
  activeProviderLabel,
  onAskMinaAboutUsage,
}: UsagePanelProps) {
  const stats = useUsageStats();
  const notifState = useNotificationCenter();
  const [scope, setScope] = useState<ScopeMode>('session');
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [confirmReset, setConfirmReset] = useState(false);
  const [customLimitInput, setCustomLimitInput] = useState(() =>
    String(notifState.budget.limit)
  );

  useEffect(() => {
    setCustomLimitInput(String(notifState.budget.limit));
  }, [notifState.budget.limit]);

  useEffect(() => {
    if (notifState.unreadCount > 0) {
      markAllNotificationsRead();
    }
  }, [notifState.unreadCount]);

  const budgetProgress = computeBudgetProgress(
    notifState.budget,
    notifState.budget.scope === 'session' ? stats.session : stats.allTime
  );
  const clampedBudgetBar = Math.min(100, Math.max(0, budgetProgress.percent));

  const bucket = scope === 'session' ? stats.session : stats.allTime;

  const providerRows = useMemo(() => {
    return Object.values(bucket.byProvider).sort((a, b) => {
      if (b.totalTokens !== a.totalTokens) return b.totalTokens - a.totalTokens;
      if (b.apiRequests !== a.apiRequests) return b.apiRequests - a.apiRequests;
      return b.localExecutions - a.localExecutions;
    });
  }, [bucket.byProvider]);

  const topProvider = providerRows[0];

  const scopedEntries = useMemo(() => {
    return stats.entries.filter((entry) => {
      if (scope === 'session' && entry.timestamp < stats.sessionStartedAt) {
        return false;
      }
      if (filter !== 'all' && entry.category !== filter) {
        return false;
      }
      return true;
    });
  }, [stats.entries, stats.sessionStartedAt, scope, filter]);

  const maxCategoryTokens = Math.max(
    1,
    bucket.byCategory.chat.totalTokens,
    bucket.byCategory.voice.totalTokens,
    bucket.byCategory.transcription.totalTokens
  );

  const maxCategoryRequests = Math.max(
    1,
    bucket.byCategory.chat.apiRequests + bucket.byCategory.chat.localExecutions,
    bucket.byCategory.voice.apiRequests +
      bucket.byCategory.voice.localExecutions,
    bucket.byCategory.transcription.apiRequests +
      bucket.byCategory.transcription.localExecutions
  );

  return (
    <div className="space-y-5 rounded-2xl border border-[#C4A7FF]/22 bg-[#130C28]/82 p-5 sm:p-6 backdrop-blur-xl shadow-[0_18px_48px_rgba(8,5,18,0.6)]">
      {/* Cabeçalho e controles de escopo */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#C4A7FF]/12 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <BarChart3 className="h-5 w-5 text-[#F5A8D5]" aria-hidden="true" />
            <h2 className="font-display text-2xl font-semibold text-[#F5F0FF]">
              Consumo de API e Tokens
            </h2>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-[#C4A7FF]/75">
            Gasto real de requisições e tokens em consulta, voz e transcrição
            {activeProviderLabel ? ` · ativo: ${activeProviderLabel}` : ''}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Período de consumo"
            className="inline-flex rounded-xl border border-[#C4A7FF]/18 bg-[#0D091D]/80 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'session'}
              onClick={() => setScope('session')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                scope === 'session'
                  ? 'bg-[#8B5CF6]/35 text-[#F5F0FF]'
                  : 'text-[#C4A7FF]/75 hover:text-white'
              }`}
            >
              Sessão atual
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'allTime'}
              onClick={() => setScope('allTime')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                scope === 'allTime'
                  ? 'bg-[#8B5CF6]/35 text-[#F5F0FF]'
                  : 'text-[#C4A7FF]/75 hover:text-white'
              }`}
            >
              Total acumulado
            </button>
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C4A7FF]/18 bg-[#16102D]/80 px-3 py-2 text-xs font-medium text-[#C4A7FF] whitespace-nowrap transition-colors hover:border-rose-400/35 hover:text-rose-200"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Zerar</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-xl border border-[#C4A7FF]/18 px-2.5 py-2 text-xs text-[#C4A7FF] hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  resetUsageStats();
                  setConfirmReset(false);
                }}
                className="rounded-xl bg-rose-500/85 px-3 py-2 text-xs font-medium text-white hover:bg-rose-500"
              >
                Confirmar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Faixa de métricas principais */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[#C4A7FF]/14 bg-[#120D24]/78 px-3.5 py-3">
          <div className="text-[11px] font-medium text-[#C4A7FF]/70">
            Tokens totais
          </div>
          <div className="mt-1 font-mono-tabular text-xl font-semibold text-[#F5F0FF]">
            {formatInt(bucket.totalTokens)}
          </div>
          <div className="mt-1 font-mono-tabular text-[11px] text-[#C4A7FF]/65">
            In {formatInt(bucket.promptTokens)} · Out{' '}
            {formatInt(bucket.completionTokens)}
          </div>
        </div>

        <div className="rounded-xl border border-[#C4A7FF]/14 bg-[#120D24]/78 px-3.5 py-3">
          <div className="text-[11px] font-medium text-[#C4A7FF]/70">
            Requisições API
          </div>
          <div className="mt-1 font-mono-tabular text-xl font-semibold text-[#F5A8D5]">
            {formatInt(bucket.totalApiRequests)}
          </div>
          <div className="mt-1 text-[11px] text-[#C4A7FF]/65">
            {scope === 'session'
              ? `Desde ${formatSessionSince(stats.sessionStartedAt)}`
              : 'Chamadas em nuvem'}
          </div>
        </div>

        <div className="rounded-xl border border-[#C4A7FF]/14 bg-[#120D24]/78 px-3.5 py-3">
          <div className="text-[11px] font-medium text-[#C4A7FF]/70">
            Ações locais (0 req)
          </div>
          <div className="mt-1 font-mono-tabular text-xl font-semibold text-emerald-300">
            {formatInt(bucket.totalLocalExecutions)}
          </div>
          <div className="mt-1 text-[11px] text-[#C4A7FF]/65">
            Poupadas sem API
          </div>
        </div>

        <div className="rounded-xl border border-[#C4A7FF]/14 bg-[#120D24]/78 px-3.5 py-3">
          <div className="text-[11px] font-medium text-[#C4A7FF]/70">
            Maior uso
          </div>
          <div className="mt-1 truncate text-sm sm:text-base font-semibold text-[#F5F0FF]">
            {topProvider ? topProvider.providerLabel : 'Sem uso ainda'}
          </div>
          <div className="mt-1 font-mono-tabular text-[11px] text-[#C4A7FF]/65">
            {topProvider
              ? `${formatInt(topProvider.apiRequests)} req · ${formatInt(topProvider.totalTokens)} tok`
              : '0 req · 0 tok'}
          </div>
        </div>
      </section>

      {/* Alertas e Notificações de Consumo */}
      <section className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/78 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-[#F5A8D5]" aria-hidden="true" />
            <div>
              <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
                Alertas e Notificações de Consumo
              </h3>
              <p className="text-[11px] text-[#C4A7FF]/70">
                Receba avisos automáticos na tela, no chat e no navegador ao atingir a meta configurada.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={notifState.budget.enabled}
            onClick={() =>
              updateUsageBudgetConfig({ enabled: !notifState.budget.enabled })
            }
            className={`rounded-xl border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              notifState.budget.enabled
                ? 'border-[#F5A8D5]/50 bg-[#8B5CF6]/28 text-[#F5F0FF]'
                : 'border-[#C4A7FF]/16 bg-[#0D091D]/70 text-[#C4A7FF]/75'
            }`}
          >
            {notifState.budget.enabled ? 'Alerta ativo' : 'Alerta pausado'}
          </button>
        </div>

        {/* Barra de progresso da meta configurada */}
        <div className="space-y-1.5 border-t border-[#C4A7FF]/10 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#E5DAFF]">
              Meta atual ({notifState.budget.scope === 'session' ? 'Sessão' : 'Acumulado'})
            </span>
            <span className="font-mono-tabular font-semibold text-[#F5F0FF]">
              {formatInt(budgetProgress.currentValue)} /{' '}
              {formatInt(budgetProgress.limit)} {budgetProgress.unitLabel} (
              {budgetProgress.percent}%)
            </span>
          </div>

          <div className="relative h-2 w-full overflow-hidden rounded-full bg-[#1C1436]">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                budgetProgress.percent >= 100
                  ? 'bg-rose-400'
                  : budgetProgress.percent >= notifState.budget.thresholdPercent
                    ? 'bg-amber-400'
                    : 'bg-[#8B5CF6]'
              }`}
              style={{ width: `${clampedBudgetBar}%` }}
            />
            {notifState.budget.enabled && (
              <div
                aria-hidden="true"
                className="absolute inset-y-0 w-0.5 bg-[#F5A8D5]"
                style={{ left: `${notifState.budget.thresholdPercent}%` }}
              />
            )}
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#C4A7FF]/65">
            <span className="font-mono-tabular">
              Aviso programado em {notifState.budget.thresholdPercent}%
            </span>
            <span>
              Dica: diga &ldquo;Mina, me avisa quando chegar em 75% de uso&rdquo;
            </span>
          </div>
        </div>

        {/* Controles do limite e porcentagem */}
        <div className="grid gap-3 border-t border-[#C4A7FF]/10 pt-3 sm:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#E5DAFF]">
                Avisar ao atingir (%)
              </span>
              <span className="font-mono-tabular text-xs font-semibold text-[#F5A8D5]">
                {notifState.budget.thresholdPercent}%
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[50, 75, 85, 90].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() =>
                    updateUsageBudgetConfig({
                      enabled: true,
                      thresholdPercent: pct,
                    })
                  }
                  className={`rounded-lg border px-2.5 py-1 font-mono-tabular text-[11px] font-medium transition-colors ${
                    notifState.budget.thresholdPercent === pct
                      ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/28 text-[#F5F0FF]'
                      : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75 hover:border-[#C4A7FF]/35'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              aria-label="Porcentagem do alerta de consumo"
              value={notifState.budget.thresholdPercent}
              onChange={(e) =>
                updateUsageBudgetConfig({
                  enabled: true,
                  thresholdPercent: Number(e.target.value),
                })
              }
              className="w-full accent-[#F5A8D5]"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#E5DAFF]">
                Métrica e teto da cota
              </span>
              <div className="inline-flex rounded-lg border border-[#C4A7FF]/16 bg-[#0D091D]/70 p-0.5">
                {(
                  [
                    { id: 'tokens', label: 'Tokens' },
                    { id: 'requests', label: 'Req.' },
                  ] as Array<{ id: UsageAlertMetric; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      updateUsageBudgetConfig({
                        metric: m.id,
                        limit:
                          m.id === 'requests' && notifState.budget.limit > 2000
                            ? 100
                            : m.id === 'tokens' && notifState.budget.limit < 1000
                              ? 100_000
                              : notifState.budget.limit,
                      })
                    }
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                      notifState.budget.metric === m.id
                        ? 'bg-[#8B5CF6]/35 text-[#F5F0FF]'
                        : 'text-[#C4A7FF]/70 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(notifState.budget.metric === 'tokens'
                ? [25_000, 100_000, 500_000, 1_000_000]
                : [50, 100, 250, 500]
              ).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => updateUsageBudgetConfig({ limit: preset })}
                  className={`rounded-lg border px-2 py-1 font-mono-tabular text-[11px] font-medium transition-colors ${
                    notifState.budget.limit === preset
                      ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/28 text-[#F5F0FF]'
                      : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75 hover:border-[#C4A7FF]/35'
                  }`}
                >
                  {preset >= 1_000_000
                    ? `${preset / 1_000_000}M`
                    : preset >= 1_000
                      ? `${preset / 1_000}k`
                      : preset}
                </button>
              ))}

              <input
                type="number"
                min={1}
                aria-label="Limite personalizado"
                value={customLimitInput}
                onChange={(e) => {
                  setCustomLimitInput(e.target.value);
                  const num = Number(e.target.value);
                  if (Number.isFinite(num) && num >= 1) {
                    updateUsageBudgetConfig({ limit: Math.round(num) });
                  }
                }}
                className="w-24 rounded-lg border border-[#C4A7FF]/18 bg-[#0D091D]/80 px-2 py-1 font-mono-tabular text-[11px] text-[#F5F0FF] focus:border-[#F5A8D5]/50 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {(
                [
                  { id: 'allTime', label: 'Total acumulado' },
                  { id: 'session', label: 'Apenas sessão atual' },
                ] as Array<{ id: UsageAlertScope; label: string }>
              ).map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => updateUsageBudgetConfig({ scope: sc.id })}
                  className={`text-[11px] underline-offset-2 ${
                    notifState.budget.scope === sc.id
                      ? 'font-medium text-[#F5A8D5] underline'
                      : 'text-[#C4A7FF]/70 hover:text-white'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Permissões de notificação do navegador e disparo manual */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#C4A7FF]/10 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            {notifState.browserPermission === 'granted' ? (
              <button
                type="button"
                role="switch"
                aria-checked={notifState.budget.browserNotificationsEnabled}
                onClick={() =>
                  updateUsageBudgetConfig({
                    browserNotificationsEnabled:
                      !notifState.budget.browserNotificationsEnabled,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/12 px-3 py-1.5 text-xs font-medium text-emerald-200"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {notifState.budget.browserNotificationsEnabled
                    ? 'Notificações do sistema ativas'
                    : 'Notificações do sistema pausadas'}
                </span>
              </button>
            ) : notifState.browserPermission === 'denied' ? (
              <span className="text-xs text-amber-200/85">
                Permissão bloqueada no navegador (os avisos continuam aparecendo na tela e no chat)
              </span>
            ) : notifState.browserPermission === 'unsupported' ? (
              <span className="text-xs text-[#C4A7FF]/70">
                Avisos ativos na tela e no chat
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void requestBrowserNotificationPermission()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#C4A7FF]/25 bg-[#191134]/85 px-3 py-1.5 text-xs font-medium text-[#F5F0FF] hover:border-[#F5A8D5]/45"
              >
                <Bell className="h-3.5 w-3.5 text-[#F5A8D5]" aria-hidden="true" />
                <span>Permitir notificações no navegador</span>
              </button>
            )}

            <button
              type="button"
              role="switch"
              aria-checked={notifState.budget.speakAlertsEnabled}
              onClick={() =>
                updateUsageBudgetConfig({
                  speakAlertsEnabled: !notifState.budget.speakAlertsEnabled,
                })
              }
              className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                notifState.budget.speakAlertsEnabled
                  ? 'border-[#F5A8D5]/40 bg-[#8B5CF6]/20 text-[#F5F0FF]'
                  : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/70'
              }`}
            >
              {notifState.budget.speakAlertsEnabled
                ? 'Avisar por voz'
                : 'Aviso silencioso'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => sendUsageStatusNotification({ notifyChat: true })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C4A7FF]/22 bg-[#191134]/85 px-3 py-1.5 text-xs font-medium text-[#F5F0FF] whitespace-nowrap hover:border-[#F5A8D5]/45 hover:bg-[#8B5CF6]/25"
          >
            <Send className="h-3.5 w-3.5 text-[#F5A8D5]" aria-hidden="true" />
            <span>Enviar notificação agora</span>
          </button>
        </div>

        {notifState.notifications.length > 0 && (
          <div className="border-t border-[#C4A7FF]/10 pt-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#E5DAFF]">
                Notificações enviadas ({notifState.notifications.length})
              </span>
              <button
                type="button"
                onClick={clearAllNotifications}
                className="text-[11px] text-[#C4A7FF]/70 hover:text-rose-200"
              >
                Limpar avisos
              </button>
            </div>
            <div className="max-h-[140px] overflow-y-auto mina-scroll divide-y divide-[#C4A7FF]/10">
              {notifState.notifications.slice(0, 8).map((n) => (
                <div key={n.id} className="py-2 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#F5F0FF]">
                      {n.title}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[#C4A7FF]/60 shrink-0">
                      {formatEntryTime(n.timestamp)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#C4A7FF]/75">
                    {n.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Divisão por função: Consulta, Voz e Transcrição */}
      <section className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/78 p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
            Distribuição por função
          </h3>
          <span className="text-[11px] text-[#C4A7FF]/65">
            Consulta · Voz · Transcrição
          </span>
        </div>

        <div className="divide-y divide-[#C4A7FF]/10">
          {(['chat', 'voice', 'transcription'] as UsageCategory[]).map(
            (category) => {
              const meta = CATEGORY_META[category];
              const Icon = meta.icon;
              const totals = bucket.byCategory[category];
              const totalCalls = totals.apiRequests + totals.localExecutions;
              const widthPercent =
                bucket.totalTokens > 0
                  ? Math.max(
                      totals.totalTokens > 0 ? 6 : 0,
                      Math.round((totals.totalTokens / maxCategoryTokens) * 100)
                    )
                  : Math.max(
                      totalCalls > 0 ? 6 : 0,
                      Math.round((totalCalls / maxCategoryRequests) * 100)
                    );

              return (
                <div key={category} className="py-3 first:pt-1 last:pb-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className="h-4 w-4 shrink-0 text-[#C4A7FF]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-medium text-[#F5F0FF]">
                          {meta.label}
                        </div>
                        <div className="text-[11px] text-[#C4A7FF]/65">
                          {meta.subtitle}
                        </div>
                      </div>
                    </div>

                    <div className="text-right font-mono-tabular">
                      <div className="text-xs sm:text-sm font-semibold text-[#F5F0FF]">
                        {formatInt(totals.totalTokens)} tokens
                      </div>
                      <div className="text-[11px] text-[#C4A7FF]/70">
                        {formatInt(totals.apiRequests)} req API ·{' '}
                        {formatInt(totals.localExecutions)} locais
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#1C1436]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${meta.barClass}`}
                        style={{ width: `${widthPercent}%` }}
                      />
                    </div>
                    <span className="font-mono-tabular text-[11px] text-[#C4A7FF]/65 shrink-0">
                      In {formatInt(totals.promptTokens)} · Out{' '}
                      {formatInt(totals.completionTokens)}
                    </span>
                  </div>
                </div>
              );
            }
          )}
        </div>
      </section>

      {/* Tabela por provedor / engine */}
      <section className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/78 overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#C4A7FF]/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[#C4A7FF]" aria-hidden="true" />
            <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
              Por provedor e motor local
            </h3>
          </div>
          <span className="font-mono-tabular text-[11px] text-[#C4A7FF]/65">
            {providerRows.length}{' '}
            {providerRows.length === 1 ? 'ativo' : 'ativos'}
          </span>
        </div>

        {providerRows.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-[#C4A7FF]/65">
            Nenhuma requisição registrada neste período ainda.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#C4A7FF]/10 text-[11px] font-medium text-[#C4A7FF]/65">
                  <th className="px-4 py-2.5 font-medium">Provedor / Motor</th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    Req. API
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium">Locais</th>
                  <th className="px-4 py-2.5 text-right font-medium">Tokens</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C4A7FF]/10">
                {providerRows.map((row) => (
                  <tr key={row.provider} className="text-[#F5F0FF]">
                    <td className="px-4 py-2.5 font-medium">
                      {row.providerLabel}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-tabular text-[#F5A8D5]">
                      {formatInt(row.apiRequests)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-tabular text-emerald-300">
                      {formatInt(row.localExecutions)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-tabular">
                      {formatInt(row.totalTokens)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Registro recente filtrável */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-[#E5DAFF]">
            Atividade recente ({scopedEntries.length})
          </h3>

          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'chat', label: 'Consulta' },
                { id: 'voice', label: 'Voz' },
                { id: 'transcription', label: 'Transcrição' },
              ] as Array<{ id: CategoryFilter; label: string }>
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-[#8B5CF6]/35 text-[#F5F0FF]'
                      : 'text-[#C4A7FF]/70 hover:bg-[#1C1436] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/78 divide-y divide-[#C4A7FF]/10 max-h-[260px] overflow-y-auto mina-scroll">
          {scopedEntries.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#C4A7FF]/70">
              Sem registros para este filtro ainda. Converse, ouça uma resposta em voz ou dite pelo microfone para acompanhar o gasto em tempo real.
            </div>
          ) : (
            scopedEntries.slice(0, 40).map((entry: ApiUsageEntry) => {
              const meta = CATEGORY_META[entry.category];
              const Icon = meta.icon;
              const isLocal = entry.apiRequests === 0;
              return (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 px-4 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className="h-3.5 w-3.5 shrink-0 text-[#C4A7FF]/80"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-[#F5F0FF]">
                        {entry.detail || meta.label}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#C4A7FF]/65">
                        <span>{meta.label}</span>
                        <span aria-hidden="true">·</span>
                        <span>{entry.providerLabel}</span>
                        {entry.model && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-[140px]">
                              {entry.model}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          {formatEntryTime(entry.timestamp)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 text-right font-mono-tabular">
                    <div
                      className={`text-xs font-semibold ${
                        isLocal ? 'text-emerald-300' : 'text-[#F5F0FF]'
                      }`}
                    >
                      {isLocal
                        ? '0 req'
                        : `${formatInt(entry.apiRequests)} req`}
                    </div>
                    <div className="text-[11px] text-[#C4A7FF]/70">
                      {entry.totalTokens > 0
                        ? `${entry.estimated ? '~' : ''}${formatInt(entry.totalTokens)} tok`
                        : '0 tok'}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {onAskMinaAboutUsage && (
        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onAskMinaAboutUsage}
            className="inline-flex items-center gap-2 rounded-xl bg-[#8B5CF6] px-4 py-2 text-xs sm:text-sm font-medium text-[#F5F0FF] transition-colors hover:bg-[#7C3AED]"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Perguntar à Mina sobre esse consumo</span>
          </button>
        </div>
      )}
    </div>
  );
}

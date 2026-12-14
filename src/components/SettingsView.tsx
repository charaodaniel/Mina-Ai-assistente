import { useState } from 'react';
import {
  BarChart3,
  Check,
  Cloud,
  Cpu,
  Download,
  Gauge,
  Layers,
  Loader2,
  Mic,
  Monitor,
  Play,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Square,
  Volume2,
} from 'lucide-react';
import { RENDERER_CATALOG } from '../character/CharacterController';
import { REGISTERED_PROVIDERS } from '../core/aiProviderClient';
import {
  getBridgeModeLabel,
  isPhoneBridgeConfigured,
  isSafeWebhookUrl,
  loadPhoneBridgeConfig,
  savePhoneBridgeConfig,
  executeDeviceCommand,
} from '../core/deviceBridge';
import { warmupLocalSpeechModels } from '../core/localVoiceEngine';
import { useUsageStats } from '../core/usageTracker';
import { VOICE_CATALOG } from '../core/voiceCatalog';
import type { WakeWordStatus } from '../core/useWakeWord';
import { PWAInstallSettingsCard } from './PWAInstallButton';
import type {
  AppearanceSettings,
  AppSettings,
  CharacterQuality,
  PhoneBridgeConfig,
  PhoneBridgeMode,
  ProviderHealthStatus,
  RendererEngineId,
  SttMode,
  VoiceName,
  VoiceProviderId,
} from '../types/mina';

const QUALITY_OPTIONS: Array<{
  id: CharacterQuality;
  label: string;
  description: string;
}> = [
  {
    id: 'auto',
    label: 'Automática',
    description: 'Equilibra suavidade e consumo conforme a tela.',
  },
  {
    id: 'high',
    label: 'Alta',
    description: 'Mantém todos os efeitos visuais e partículas.',
  },
  {
    id: 'eco',
    label: 'Econômica',
    description: 'Reduz partículas e animações para dispositivos leves.',
  },
];

interface SettingsViewProps {
  settings: AppSettings;
  appearance: AppearanceSettings;
  health: ProviderHealthStatus | null;
  wakeWordStatus: WakeWordStatus;
  speakingMessageId?: string | null;
  isSynthesizingVoice?: boolean;
  isPlayingVoice?: boolean;
  onPreviewVoice?: (
    voiceName: VoiceName,
    providerId?: VoiceProviderId,
    forcePlay?: boolean
  ) => Promise<void>;
  onToggleWakeWord: () => void;
  onRefreshHealth: () => void;
  onResetCooldowns: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateAppearance: (patch: Partial<AppearanceSettings>) => void;
  onOpenUsage?: () => void;
}

export function SettingsView({
  settings,
  appearance,
  health,
  wakeWordStatus,
  speakingMessageId,
  isSynthesizingVoice = false,
  isPlayingVoice = false,
  onPreviewVoice,
  onToggleWakeWord,
  onRefreshHealth,
  onResetCooldowns,
  onUpdateSettings,
  onUpdateAppearance,
  onOpenUsage,
}: SettingsViewProps) {
  const usageStats = useUsageStats();
  const [warmupStatus, setWarmupStatus] = useState<string | null>(null);
  const [warmingLocal, setWarmingLocal] = useState(false);
  const [lastCloudVoice, setLastCloudVoice] = useState<VoiceName>(() =>
    settings.voiceName.startsWith('local:') ? 'Leda' : settings.voiceName
  );
  const [lastLocalVoice, setLastLocalVoice] = useState<VoiceName>(() =>
    settings.voiceName.startsWith('local:') ? settings.voiceName : 'local:F1'
  );
  const [bridgeConfig, setBridgeConfig] = useState<PhoneBridgeConfig>(() =>
    loadPhoneBridgeConfig()
  );
  const [bridgeTestNotice, setBridgeTestNotice] = useState<string | null>(null);

  const updateBridgeConfig = (patch: Partial<PhoneBridgeConfig>) => {
    setBridgeConfig((prev) => {
      const next = { ...prev, ...patch };
      savePhoneBridgeConfig(next);
      return next;
    });
  };

  const handleTestBridgeVolume = async () => {
    const res = await executeDeviceCommand(
      { action: 'system_volume', volumeOp: 'up' },
      bridgeConfig,
      { forceLaunch: true }
    );
    setBridgeTestNotice(res.subtitle);
  };

  const handleTestSpotify = async () => {
    const res = await executeDeviceCommand(
      {
        action: 'open_media',
        app: 'spotify',
        appLabel: 'Spotify',
        query: 'Anime Lofi Beats',
      },
      bridgeConfig,
      { forceLaunch: true }
    );
    setBridgeTestNotice(res.subtitle);
  };

  const isLocalVoiceMode =
    settings.voiceProvider === 'local' ||
    settings.voiceName.startsWith('local:');

  const switchToLocalVoice = () => {
    if (!settings.voiceName.startsWith('local:')) {
      setLastCloudVoice(settings.voiceName);
    }
    const nextVoice = settings.voiceName.startsWith('local:')
      ? settings.voiceName
      : lastLocalVoice;
    onUpdateSettings({
      voiceProvider: 'local',
      voiceName: nextVoice,
    });
    void onPreviewVoice?.(nextVoice, 'local', true);
  };

  const switchToCloudVoice = () => {
    if (settings.voiceName.startsWith('local:')) {
      setLastLocalVoice(settings.voiceName);
    }
    const nextVoice = settings.voiceName.startsWith('local:')
      ? lastCloudVoice
      : settings.voiceName;
    onUpdateSettings({
      voiceProvider: 'auto',
      voiceName: nextVoice,
    });
  };

  const handleWarmupLocalModels = async () => {
    if (warmingLocal) return;
    setWarmingLocal(true);
    setWarmupStatus('Preparando modelos locais no navegador...');
    try {
      await warmupLocalSpeechModels({
        tts: true,
        stt: true,
        voiceName: settings.voiceName,
        onStatus: (status) => setWarmupStatus(status),
      });
      setWarmupStatus(
        'Modelos locais (Voz Neural + Whisper) prontos e salvos em cache!'
      );
    } catch (err) {
      setWarmupStatus(
        err instanceof Error
          ? err.message
          : 'Não foi possível baixar os modelos locais agora.'
      );
    } finally {
      setWarmingLocal(false);
    }
  };
  const providerList =
    health?.providers && health.providers.length > 0
      ? health.providers
      : REGISTERED_PROVIDERS.map((p) => ({
          id: p.id,
          label: p.label,
          description: p.description,
          configured: p.id === 'gemini' || p.id === 'free-llm',
          supportsTts: p.id === 'gemini',
          status: (p.id === 'gemini' || p.id === 'free-llm'
            ? 'ready'
            : 'unconfigured') as 'ready' | 'unconfigured' | 'cooldown',
          defaultModel:
            p.id === 'gemini' ? 'gemini-3.1-flash-lite' : 'openai',
          models: health?.availableModels ?? [],
          envHint: undefined,
          cooldownRemainingMs: undefined,
        }));

  const selectedProviderInfo = providerList.find(
    (p) => p.id === settings.activeProvider
  );

  const models =
    selectedProviderInfo?.models && selectedProviderInfo.models.length > 0
      ? selectedProviderInfo.models
      : health?.availableModels ?? [
          {
            id: 'gemini-3.1-flash-lite',
            label: 'Gemini 3.1 Flash Lite',
            description:
              'Recomendado para diálogo em tempo real: respostas rápidas com latência mínima.',
          },
          {
            id: 'gemini-4-hydrogen',
            label: 'Gemini 4 Hydrogen',
            description:
              'Raciocínio mais profundo para perguntas complexas (tempo de resposta maior).',
          },
        ];

  const readyFallbackNames = providerList
    .filter((p) => p.id !== settings.activeProvider && p.configured)
    .map((p) => p.label);

  const hasAnyCooldown = providerList.some((p) => p.status === 'cooldown');

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#C4A7FF]/12 pb-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#F5F0FF]">
            Configurações
          </h2>
          <p className="mt-1 text-sm text-[#C4A7FF]/75">
            Ajustes de provedor de IA, motor de renderização, desempenho, voz e módulos da Mina.
          </p>
        </div>

        {onOpenUsage && (
          <button
            type="button"
            onClick={onOpenUsage}
            className="inline-flex items-center gap-2 rounded-xl border border-[#C4A7FF]/22 bg-[#160E2E]/80 px-3.5 py-2 text-xs font-medium text-[#E5DAFF] whitespace-nowrap transition-colors hover:border-[#F5A8D5]/45 hover:text-white"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#F5A8D5]" aria-hidden="true" />
            <span className="font-mono-tabular">
              {usageStats.allTime.totalApiRequests} req ·{' '}
              {usageStats.allTime.totalTokens} tokens
            </span>
            <span className="text-[#F5A8D5]">Ver consumo</span>
          </button>
        )}
      </div>

      {/* Provedor de IA + Alternância automática */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-[#E5DAFF]">
              Provedor de IA
            </h3>
            <p className="text-xs text-[#C4A7FF]/75">
              Escolha sua conexão principal ou deixe a Mina alternar automaticamente se algum serviço ficar indisponível.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {hasAnyCooldown && (
              <button
                type="button"
                onClick={onResetCooldowns}
                className="rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-100 whitespace-nowrap hover:bg-amber-500/25"
              >
                Reativar pausados
              </button>
            )}
            <button
              type="button"
              onClick={onRefreshHealth}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C4A7FF]/22 bg-[#160E2E]/75 px-3 py-1.5 text-xs font-medium text-[#E5DAFF] whitespace-nowrap hover:border-[#F5A8D5]/45 hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Atualizar</span>
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {providerList.map((provider) => {
            const isSelected = settings.activeProvider === provider.id;
            const statusText =
              provider.status === 'cooldown'
                ? `Em pausa (${Math.ceil((provider.cooldownRemainingMs ?? 0) / 1000)}s)`
                : provider.configured
                  ? 'Conectado'
                  : provider.envHint
                    ? `Chave: ${provider.envHint}`
                    : 'Não configurado';

            return (
              <button
                key={provider.id}
                type="button"
                onClick={() => {
                  onUpdateSettings({
                    activeProvider: provider.id,
                    modelId: provider.defaultModel,
                  });
                }}
                className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-colors ${
                  isSelected
                    ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/22'
                    : provider.configured
                      ? 'border-[#C4A7FF]/18 bg-[#120D24]/75 hover:border-[#C4A7FF]/40'
                      : 'border-[#C4A7FF]/12 bg-[#0E0A1D]/65 hover:border-[#C4A7FF]/28'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-semibold text-[#F5F0FF]">
                      {provider.label}
                    </span>
                    {isSelected && (
                      <Check
                        className="h-4 w-4 shrink-0 text-[#F5A8D5]"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#C4A7FF]/75">
                    {provider.description}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#C4A7FF]/10 pt-2 text-[11px]">
                  <span
                    className={
                      provider.status === 'cooldown'
                        ? 'text-amber-300 font-medium'
                        : provider.configured
                          ? 'text-emerald-300 font-medium'
                          : 'text-[#C4A7FF]/65'
                    }
                  >
                    {statusText}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={settings.autoFallbackEnabled}
          onClick={() =>
            onUpdateSettings({
              autoFallbackEnabled: !settings.autoFallbackEnabled,
            })
          }
          className={`w-full rounded-2xl border px-4 py-3 text-left transition-colors ${
            settings.autoFallbackEnabled
              ? 'border-[#F5A8D5]/45 bg-[#8B5CF6]/20 text-[#F5F0FF]'
              : 'border-[#C4A7FF]/14 bg-[#120D24]/75 text-[#C4A7FF]/75'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-medium">
            <span>
              Alternância automática (Failover) entre provedores disponíveis
            </span>
            <span className="text-xs text-[#F5A8D5]">
              {settings.autoFallbackEnabled ? 'Ativado' : 'Desativado'}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#C4A7FF]/75">
            {settings.autoFallbackEnabled
              ? readyFallbackNames.length > 0
                ? `Se o provedor atual falhar ou ficar indisponível, a Mina alterna automaticamente para: ${readyFallbackNames.join(', ')}.`
                : 'Ativado: configure mais provedores ou mantenha Free LLM ativo para reserva.'
              : 'Desativado: usa apenas o provedor selecionado acima.'}
          </p>
        </button>
      </section>

      {/* Arquitetura híbrida de renderização + Desempenho */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/78 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Monitor className="h-4 w-4 text-[#F5A8D5]" aria-hidden="true" />
            <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
              Mecanismo de renderização híbrida
            </h3>
          </div>
          <div className="space-y-2">
            {RENDERER_CATALOG.map((engine) => {
              const selected = appearance.rendererEngine === engine.id;
              return (
                <button
                  key={engine.id}
                  type="button"
                  disabled={!engine.supported}
                  onClick={() => {
                    if (engine.supported) {
                      onUpdateAppearance({
                        rendererEngine: engine.id as RendererEngineId,
                      });
                    }
                  }}
                  className={`w-full rounded-xl border p-3 text-left transition-colors ${
                    selected
                      ? 'border-[#F5A8D5]/45 bg-[#8B5CF6]/22'
                      : engine.supported
                        ? 'border-[#C4A7FF]/14 bg-[#0D091D]/65 hover:border-[#C4A7FF]/30'
                        : 'border-[#C4A7FF]/10 bg-[#0D091D]/45 opacity-65 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-medium text-[#F5F0FF]">
                      {engine.label}
                    </span>
                    <span className="text-[11px] text-[#F5A8D5]">
                      {engine.supported ? 'Ativo' : 'Planejado'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#C4A7FF]/70">
                    {engine.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/78 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Gauge className="h-4 w-4 text-[#C4A7FF]" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
                Desempenho e acessibilidade
              </h3>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {QUALITY_OPTIONS.map((q) => {
                const selected = settings.characterQuality === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onUpdateSettings({ characterQuality: q.id })}
                    title={q.description}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                      selected
                        ? 'border-[#F5A8D5]/50 bg-[#8B5CF6]/26 text-[#F5F0FF]'
                        : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75 hover:text-white'
                    }`}
                  >
                    {q.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={settings.reducedMotion}
              onClick={() =>
                onUpdateSettings({ reducedMotion: !settings.reducedMotion })
              }
              className={`w-full rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                settings.reducedMotion
                  ? 'border-[#F5A8D5]/45 bg-[#8B5CF6]/22 text-[#F5F0FF]'
                  : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75'
              }`}
            >
              {settings.reducedMotion
                ? 'Movimento reduzido ativado'
                : 'Movimento normal (respeita preferência do sistema)'}
            </button>
          </div>

          <div className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/78 p-5 space-y-2">
            <div className="flex items-center gap-2">
              <ShieldCheck
                className="h-4 w-4 text-[#C4A7FF]"
                aria-hidden="true"
              />
              <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
                Chaves de API e segurança no servidor
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-[#C4A7FF]/75">
              {health
                ? health.configured
                  ? `Provedores prontos no servidor: ${providerList
                      .filter((p) => p.configured)
                      .map((p) => p.label)
                      .join(', ')}.`
                  : 'Nenhuma chave de API foi detectada no servidor.'
                : 'Verificando disponibilidade dos provedores no servidor.'}
            </p>
            <p className="text-[11px] leading-relaxed text-[#C4A7FF]/65">
              Por segurança, chaves de API nunca são digitadas ou salvas no navegador. Para ativar{' '}
              <span className="text-[#E5DAFF]">NVIDIA NIM</span>,{' '}
              <span className="text-[#E5DAFF]">Groq</span> ou{' '}
              <span className="text-[#E5DAFF]">OpenRouter</span>, defina{' '}
              <span className="font-mono-tabular text-[#F5A8D5]">NVIDIA_API_KEY</span>,{' '}
              <span className="font-mono-tabular text-[#F5A8D5]">GROQ_API_KEY</span> ou{' '}
              <span className="font-mono-tabular text-[#F5A8D5]">OPENROUTER_API_KEY</span>{' '}
              nos <span className="text-[#E5DAFF]">Secrets / .env</span> do servidor e clique em Atualizar.
            </p>
          </div>
        </div>
      </section>

      {/* Modelo ativo & Streaming */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/78 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[#C4A7FF]" aria-hidden="true" />
            <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
              Modelo ativo ({selectedProviderInfo?.label ?? 'Provedor'})
            </h3>
          </div>
          <div className="space-y-2">
            {models.map((model) => {
              const selected = settings.modelId === model.id;
              return (
                <button
                  key={model.id}
                  type="button"
                  onClick={() => onUpdateSettings({ modelId: model.id })}
                  className={`w-full rounded-xl border p-3 text-left transition-colors ${
                    selected
                      ? 'border-[#F5A8D5]/45 bg-[#8B5CF6]/22'
                      : 'border-[#C4A7FF]/12 bg-[#0D091D]/65 hover:border-[#C4A7FF]/30'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-xs sm:text-sm font-medium text-[#F5F0FF]">
                      {model.label}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[#C4A7FF]/70 break-all">
                      {model.id}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#C4A7FF]/70">
                    {model.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/78 p-5">
            <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
              Transmissão e busca em tempo real
            </h3>
            <p className="mt-1 text-xs text-[#C4A7FF]/75">
              Controle a exibição progressiva e a busca integrada do Google no Gemini para clima, dólar e cotações sem APIs extras.
            </p>
            <div className="mt-3 space-y-2">
              <button
                type="button"
                role="switch"
                aria-checked={settings.streamingEnabled}
                onClick={() =>
                  onUpdateSettings({
                    streamingEnabled: !settings.streamingEnabled,
                  })
                }
                className={`w-full rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                  settings.streamingEnabled
                    ? 'border-[#C4A7FF]/45 bg-[#8B5CF6]/22 text-[#F5F0FF]'
                    : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75'
                }`}
              >
                {settings.streamingEnabled
                  ? 'Streaming progressivo ativado'
                  : 'Resposta completa por vez'}
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={settings.webSearchEnabled}
                onClick={() =>
                  onUpdateSettings({
                    webSearchEnabled: !settings.webSearchEnabled,
                  })
                }
                className={`w-full rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                  settings.webSearchEnabled
                    ? 'border-[#F5A8D5]/45 bg-[#8B5CF6]/22 text-[#F5F0FF]'
                    : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75'
                }`}
              >
                {settings.webSearchEnabled
                  ? 'Busca do Google no Gemini ativada (clima, dólar e web)'
                  : 'Busca do Google no Gemini desativada'}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-[#C4A7FF]/12 bg-[#120D24]/65 p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#C4A7FF]" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
                  Modos de interação
                </h3>
              </div>
              <span className="text-[11px] text-[#C4A7FF]/75">Daily ativo</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#C4A7FF]/75">
              Daily Mode está ativo como assistente pessoal. O Roleplay Mode permanece separado em preparação para manter os históricos isolados.
            </p>
          </div>
        </div>
      </section>

      {/* Voz & Ouvido */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#C4A7FF]/12 bg-[#120D24]/65 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Mic className="h-4 w-4 text-[#F5A8D5]" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
                Ouvido da Mina (entrada por voz)
              </h3>
            </div>
            <span className="text-[11px] text-[#E5DAFF]">Ativo</span>
          </div>
          <p className="text-xs leading-relaxed text-[#C4A7FF]/75">
            Por padrão, usa a <span className="text-[#E5DAFF]">Escrita por fala</span> do navegador (Google / Gboard no celular, com 0 requisições). Você também pode tocar no botão de teclado na barra inferior para ditar direto pelo microfone do Gboard.
          </p>
          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-[#E5DAFF]">
              Motor de transcrição (Ouvido)
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  {
                    id: 'browser',
                    label: 'Escrita por fala',
                    hint: 'Google / Gboard · 0 req',
                  },
                  {
                    id: 'cloud',
                    label: 'Nuvem HD',
                    hint: 'Gemini / Groq',
                  },
                  {
                    id: 'local-whisper',
                    label: 'Whisper Base',
                    hint: 'Offline · 0 req',
                  },
                ] as Array<{ id: SttMode; label: string; hint: string }>
              ).map((opt) => {
                const selected = settings.sttMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ sttMode: opt.id })}
                    className={`rounded-xl border px-2 py-2 text-left transition-colors ${
                      selected
                        ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/26 text-[#F5F0FF]'
                        : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75 hover:border-[#C4A7FF]/35'
                    }`}
                  >
                    <div className="text-[11px] font-medium leading-tight">
                      {opt.label}
                    </div>
                    <div className="mt-0.5 text-[10px] text-[#F5A8D5]/85">
                      {opt.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.autoSendVoice}
            onClick={() =>
              onUpdateSettings({
                autoSendVoice: !settings.autoSendVoice,
              })
            }
            className={`w-full rounded-xl border px-3.5 py-2 text-left text-xs font-medium transition-colors ${
              settings.autoSendVoice
                ? 'border-[#F5A8D5]/45 bg-[#8B5CF6]/22 text-[#F5F0FF]'
                : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75'
            }`}
          >
            {settings.autoSendVoice
              ? 'Enviar automaticamente após ouvir sua fala'
              : 'Inserir fala transcrita no campo antes de enviar'}
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={settings.wakeWordEnabled}
            disabled={wakeWordStatus === 'unsupported'}
            onClick={onToggleWakeWord}
            className={`w-full rounded-xl border px-3.5 py-2 text-left text-xs font-medium transition-colors disabled:opacity-50 ${
              settings.wakeWordEnabled
                ? 'border-[#F5A8D5]/45 bg-[#8B5CF6]/22 text-[#F5F0FF]'
                : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75'
            }`}
          >
            {wakeWordStatus === 'unsupported'
              ? 'Chamada "Oi, Mina, você está aí?" indisponível neste navegador'
              : wakeWordStatus === 'needs_permission'
                ? 'Toque aqui para autorizar o microfone e ouvir "Oi, Mina, você está aí?"'
                : settings.wakeWordEnabled
                  ? 'Responder ao dizer "Oi, Mina, você está aí?" (ativo)'
                  : 'Chamada por voz "Oi, Mina, você está aí?" desativada'}
          </button>
        </div>

        <div className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/78 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-[#F5A8D5]" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
                Voz da Mina (áudio)
              </h3>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.voiceReplyEnabled}
              onClick={() =>
                onUpdateSettings({
                  voiceReplyEnabled: !settings.voiceReplyEnabled,
                })
              }
              className={`rounded-xl border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                settings.voiceReplyEnabled
                  ? 'border-[#F5A8D5]/45 bg-[#8B5CF6]/25 text-[#F5F0FF]'
                  : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75'
              }`}
            >
              {settings.voiceReplyEnabled ? 'Voz ativada' : 'Voz desativada'}
            </button>
          </div>

          <div className="rounded-xl border border-[#C4A7FF]/12 bg-[#0D091D]/65 px-3 py-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="mina-voice-volume" className="text-[#E5DAFF]">
                Volume da voz
              </label>
              <span className="font-mono-tabular text-[#F5A8D5]">
                {Math.round(settings.voiceVolume * 100)}%
              </span>
            </div>
            <input
              id="mina-voice-volume"
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(settings.voiceVolume * 100)}
              onChange={(e) =>
                onUpdateSettings({
                  voiceVolume: Number(e.target.value) / 100,
                })
              }
              className="w-full accent-[#F5A8D5]"
            />
            <p className="text-[11px] text-[#C4A7FF]/70">
              Sincronização labial e movimento rítmico guiados pela amplitude real do áudio.
            </p>
          </div>

          <div className="space-y-2 rounded-xl border border-[#C4A7FF]/14 bg-[#0D091D]/72 p-3">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-xs font-semibold text-[#F5F0FF]">
                Modo de processamento da voz
              </span>
              <span className="text-[11px] text-[#C4A7FF]/75">
                {isLocalVoiceMode
                  ? 'Local ativo (0 req · 0 tokens)'
                  : 'Nuvem ativa (como estava antes)'}
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={switchToLocalVoice}
                aria-pressed={isLocalVoiceMode}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                  isLocalVoiceMode
                    ? 'border-emerald-400/55 bg-emerald-500/18 text-[#F5F0FF]'
                    : 'border-[#C4A7FF]/14 bg-[#120D24]/75 text-[#C4A7FF]/80 hover:border-[#C4A7FF]/38'
                }`}
              >
                <Smartphone
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    isLocalVoiceMode ? 'text-emerald-300' : 'text-[#C4A7FF]'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <span>Processar localmente</span>
                    <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-200">
                      0 req
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#C4A7FF]/75">
                    Roda no aparelho com timbre fixo sem gastar tokens ou requisições da API.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={switchToCloudVoice}
                aria-pressed={!isLocalVoiceMode}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                  !isLocalVoiceMode
                    ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/24 text-[#F5F0FF]'
                    : 'border-[#C4A7FF]/14 bg-[#120D24]/75 text-[#C4A7FF]/80 hover:border-[#C4A7FF]/38'
                }`}
              >
                <Cloud
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    !isLocalVoiceMode ? 'text-[#F5A8D5]' : 'text-[#C4A7FF]'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold">
                    Voz na nuvem (padrão)
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#C4A7FF]/75">
                    Mantém as vozes neurais da API (Gemini, NVIDIA ou Groq) como estava antes.
                  </p>
                </div>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-[11px] font-medium text-[#E5DAFF]">
                Provedor de voz (pode usar NVIDIA, Groq ou Google mesmo em outro chat)
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onUpdateSettings({ voiceProvider: 'auto' })}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  settings.voiceProvider === 'auto'
                    ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/28 text-[#F5F0FF]'
                    : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75 hover:border-[#C4A7FF]/35'
                }`}
              >
                Automático (por voz)
              </button>
              <button
                type="button"
                onClick={() => {
                  const firstLocal = VOICE_CATALOG.find(
                    (v) => v.provider === 'local'
                  );
                  const currentIsLocal =
                    VOICE_CATALOG.find((v) => v.id === settings.voiceName)
                      ?.provider === 'local';
                  const nextVoice = currentIsLocal
                    ? settings.voiceName
                    : firstLocal?.id ?? 'local:F1';
                  onUpdateSettings({
                    voiceProvider: 'local',
                    voiceName: nextVoice,
                  });
                  void onPreviewVoice?.(nextVoice, 'local', true);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  settings.voiceProvider === 'local'
                    ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/28 text-[#F5F0FF]'
                    : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75 hover:border-[#C4A7FF]/35'
                }`}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                  aria-hidden="true"
                />
                <span>Local Neural (0 req)</span>
              </button>
              {providerList
                .filter(
                  (p) =>
                    p.id === 'gemini' ||
                    p.id === 'nvidia' ||
                    p.id === 'groq' ||
                    p.supportsTts
                )
                .map((p) => {
                  const selected = settings.voiceProvider === p.id;
                  return (
                    <button
                      key={`tts-${p.id}`}
                      type="button"
                      onClick={() => {
                        const firstForProvider = VOICE_CATALOG.find(
                          (v) => v.provider === p.id
                        );
                        const currentBelongsToProvider =
                          VOICE_CATALOG.find((v) => v.id === settings.voiceName)
                            ?.provider === p.id;
                        const nextVoice = currentBelongsToProvider
                          ? settings.voiceName
                          : firstForProvider?.id ?? settings.voiceName;
                        onUpdateSettings({
                          voiceProvider: p.id,
                          voiceName: nextVoice,
                        });
                        if (firstForProvider) {
                          void onPreviewVoice?.(nextVoice, p.id, true);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        selected
                          ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/28 text-[#F5F0FF]'
                          : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75 hover:border-[#C4A7FF]/35'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          p.supportsTts
                            ? 'bg-emerald-400'
                            : 'bg-[#C4A7FF]/35'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{p.label}</span>
                    </button>
                  );
                })}
            </div>
            <p className="text-[11px] text-[#C4A7FF]/65">
              Ao clicar em qualquer voz abaixo, a Mina já fala uma frase de exemplo para você ouvir como fica.
            </p>
          </div>

          <div className="mina-scroll grid max-h-[320px] gap-2 overflow-y-auto pr-1">
            {VOICE_CATALOG.filter((voice) => {
              const providerInfo =
                voice.provider === 'local'
                  ? undefined
                  : providerList.find((p) => p.id === voice.provider);
              if (
                (voice.provider === 'free-llm' ||
                  voice.provider === 'openrouter') &&
                !providerInfo?.supportsTts
              ) {
                return false;
              }
              if (settings.voiceProvider !== 'auto') {
                return voice.provider === settings.voiceProvider;
              }
              return true;
            }).map((voice) => {
              const selected = settings.voiceName === voice.id;
              const isPreviewTarget =
                speakingMessageId === `voice-preview-${voice.id}`;
              const isBusyPreview =
                isPreviewTarget && (isSynthesizingVoice || isPlayingVoice);
              const providerInfo =
                voice.provider === 'local'
                  ? undefined
                  : providerList.find((p) => p.id === voice.provider);
              const isProviderConnected =
                voice.provider === 'local' || Boolean(providerInfo?.supportsTts);

              return (
                <div
                  key={voice.id}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 transition-colors ${
                    selected
                      ? 'border-[#F5A8D5]/50 bg-[#8B5CF6]/22'
                      : 'border-[#C4A7FF]/12 bg-[#0D091D]/65 hover:border-[#C4A7FF]/30'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSettings({
                        voiceName: voice.id,
                        ...(settings.voiceProvider !== 'auto' &&
                        settings.voiceProvider !== voice.provider
                          ? { voiceProvider: 'auto' }
                          : {}),
                      });
                      void onPreviewVoice?.(voice.id, voice.provider, true);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#F5F0FF]">
                      <span className="truncate">{voice.label}</span>
                      {voice.badge && (
                        <span className="shrink-0 rounded bg-[#F5A8D5]/18 px-1.5 py-0.5 text-[10px] font-medium text-[#F5A8D5]">
                          {voice.badge}
                        </span>
                      )}
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] ${
                          isProviderConnected
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-[#C4A7FF]/10 text-[#C4A7FF]/65'
                        }`}
                      >
                        {isProviderConnected
                          ? voice.providerLabel
                          : `${voice.providerLabel} (fallback)`}
                      </span>
                      {selected && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-[#F5A8D5]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#C4A7FF]/70 line-clamp-1">
                      {voice.description}
                    </p>
                  </button>

                  {onPreviewVoice && (
                    <button
                      type="button"
                      onClick={() =>
                        void onPreviewVoice(voice.id, voice.provider, false)
                      }
                      aria-label={
                        isBusyPreview
                          ? `Parar prévia de ${voice.id}`
                          : `Ouvir voz ${voice.id}`
                      }
                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                        isBusyPreview
                          ? 'border-[#F5A8D5]/55 bg-[#F5A8D5]/20 text-[#F5F0FF]'
                          : 'border-[#C4A7FF]/22 bg-[#160E2E]/80 text-[#E5DAFF] hover:border-[#F5A8D5]/45 hover:text-white'
                      }`}
                    >
                      {isPreviewTarget && isSynthesizingVoice ? (
                        <Loader2
                          className="h-3 w-3 animate-spin"
                          aria-hidden="true"
                        />
                      ) : isBusyPreview ? (
                        <Square className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Play className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>
                        {isPreviewTarget && isSynthesizingVoice
                          ? 'Gerando'
                          : isBusyPreview
                            ? 'Parar'
                            : 'Ouvir'}
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="space-y-2 border-t border-[#C4A7FF]/12 pt-3">
            <button
              type="button"
              role="switch"
              aria-checked={settings.localVoiceFallbackEnabled}
              onClick={() =>
                onUpdateSettings({
                  localVoiceFallbackEnabled: !settings.localVoiceFallbackEnabled,
                })
              }
              className={`w-full rounded-xl border px-3.5 py-2 text-left text-xs font-medium transition-colors ${
                settings.localVoiceFallbackEnabled
                  ? 'border-[#F5A8D5]/45 bg-[#8B5CF6]/22 text-[#F5F0FF]'
                  : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75'
              }`}
            >
              {settings.localVoiceFallbackEnabled
                ? 'Usar voz neural local como reserva se a nuvem falhar (0 req)'
                : 'Reserva de voz neural local desativada'}
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={settings.avoidBrowserNarrator}
              onClick={() =>
                onUpdateSettings({
                  avoidBrowserNarrator: !settings.avoidBrowserNarrator,
                })
              }
              className={`w-full rounded-xl border px-3.5 py-2 text-left text-xs font-medium transition-colors ${
                settings.avoidBrowserNarrator
                  ? 'border-[#F5A8D5]/45 bg-[#8B5CF6]/22 text-[#F5F0FF]'
                  : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75'
              }`}
            >
              {settings.avoidBrowserNarrator
                ? 'Bloqueando voz robótica do narrador Google do navegador'
                : 'Permitindo narrador padrão do navegador em último caso'}
            </button>

            <button
              type="button"
              disabled={warmingLocal}
              onClick={() => void handleWarmupLocalModels()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#C4A7FF]/22 bg-[#160E2E]/85 px-3.5 py-2 text-xs font-medium text-[#E5DAFF] transition-colors hover:border-[#F5A8D5]/45 hover:text-white disabled:opacity-60"
            >
              {warmingLocal ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {warmingLocal
                  ? 'Baixando modelos locais...'
                  : 'Pré-carregar modelos offline (Voz Neural + Whisper Base)'}
              </span>
            </button>

            {warmupStatus && (
              <p className="text-[11px] text-[#F5A8D5]/90">{warmupStatus}</p>
            )}
          </div>
        </div>
      </section>

      {/* Privacidade e memória */}
      <section className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/78 p-5 space-y-3">
        <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
          Privacidade, memória e persistência
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            role="switch"
            aria-checked={settings.memoryEnabled}
            onClick={() =>
              onUpdateSettings({ memoryEnabled: !settings.memoryEnabled })
            }
            className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
              settings.memoryEnabled
                ? 'border-[#F5A8D5]/45 bg-[#8B5CF6]/22 text-[#F5F0FF]'
                : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75'
            }`}
          >
            {settings.memoryEnabled
              ? 'Memória contextual ativada nas respostas'
              : 'Memória contextual desativada'}
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={settings.persistenceEnabled}
            onClick={() =>
              onUpdateSettings({
                persistenceEnabled: !settings.persistenceEnabled,
              })
            }
            className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
              settings.persistenceEnabled
                ? 'border-[#F5A8D5]/45 bg-[#8B5CF6]/22 text-[#F5F0FF]'
                : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75'
            }`}
          >
            {settings.persistenceEnabled
              ? 'Histórico local salvo neste navegador'
              : 'Modo efêmero (sem salvar histórico ao fechar)'}
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={settings.selfVisionEnabled}
            onClick={() =>
              onUpdateSettings({
                selfVisionEnabled: !settings.selfVisionEnabled,
              })
            }
            className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors sm:col-span-2 ${
              settings.selfVisionEnabled
                ? 'border-[#F5A8D5]/45 bg-[#8B5CF6]/22 text-[#F5F0FF]'
                : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75'
            }`}
          >
            {settings.selfVisionEnabled
              ? 'Visão de tela ativada (Mina vê o cenário e a própria aparência)'
              : 'Visão de tela desativada'}
          </button>
        </div>
      </section>

      {/* Controle do celular e ponte PWA */}
      <section className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/78 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#F5F0FF] flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-[#F5A8D5]" aria-hidden="true" />
              <span>Controle do celular e ponte PWA (Android / iOS)</span>
            </h3>
            <p className="mt-1 text-xs text-[#C4A7FF]/75 leading-relaxed">
              Spotify, YouTube Music e YouTube abrem direto por link inteligente. Para controlar o volume físico do aparelho e buscar dentro do Morpheus / Morpheus YT, conecte seu app de automação.
            </p>
          </div>
          <span className="text-[11px] font-medium text-[#F5A8D5] whitespace-nowrap">
            {isPhoneBridgeConfigured(bridgeConfig)
              ? `${getBridgeModeLabel(bridgeConfig.mode)} ativa`
              : 'Somente links diretos'}
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          {(
            [
              { id: 'none', label: 'Apenas links' },
              { id: 'macrodroid', label: 'MacroDroid' },
              { id: 'tasker', label: 'Tasker / HTTP' },
              { id: 'ios-shortcuts', label: 'Atalhos (iOS)' },
              { id: 'custom-webhook', label: 'Webhook livre' },
            ] as Array<{ id: PhoneBridgeMode; label: string }>
          ).map((item) => {
            const active = bridgeConfig.mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => updateBridgeConfig({ mode: item.id })}
                aria-pressed={active}
                className={`min-h-[40px] rounded-xl border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/28 text-white'
                    : 'border-[#C4A7FF]/16 bg-[#0D091D]/70 text-[#C4A7FF]/80 hover:border-[#F5A8D5]/35 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {(bridgeConfig.mode === 'macrodroid' ||
          bridgeConfig.mode === 'tasker' ||
          bridgeConfig.mode === 'custom-webhook') && (
          <div className="space-y-3 rounded-xl border border-[#C4A7FF]/14 bg-[#0D091D]/70 p-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="mina-bridge-webhook"
                className="block text-xs font-medium text-[#E5DAFF]"
              >
                URL do Webhook ({getBridgeModeLabel(bridgeConfig.mode)})
              </label>
              <input
                id="mina-bridge-webhook"
                type="url"
                value={bridgeConfig.webhookUrl}
                onChange={(e) =>
                  updateBridgeConfig({ webhookUrl: e.target.value })
                }
                placeholder={
                  bridgeConfig.mode === 'macrodroid'
                    ? 'https://trigger.macrodroid.com/SEU_ID/mina_controle'
                    : 'http://127.0.0.1:8080/mina'
                }
                className="w-full rounded-xl border border-[#C4A7FF]/22 bg-[#140E2A]/85 px-3 py-2 text-xs text-[#F5F0FF] placeholder:text-[#C4A7FF]/40 focus:border-[#F5A8D5]/60 focus:outline-none"
              />
              {bridgeConfig.webhookUrl.trim() &&
                !isSafeWebhookUrl(bridgeConfig.webhookUrl) && (
                  <p className="text-[11px] text-rose-300">
                    Informe uma URL válida começando com https:// ou http://.
                  </p>
                )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#C4A7FF]/80">Método HTTP</span>
              <div className="flex items-center gap-1 rounded-lg border border-[#C4A7FF]/18 bg-[#140E2A] p-0.5">
                {(['GET', 'POST'] as const).map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => updateBridgeConfig({ webhookMethod: method })}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      bridgeConfig.webhookMethod === method
                        ? 'bg-[#8B5CF6] text-white'
                        : 'text-[#C4A7FF]/75 hover:text-white'
                    }`}
                  >
                    {method}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-[#C4A7FF]/75">
              Parâmetros enviados automaticamente na URL: <code className="text-[#F5A8D5]">action</code> (open_media, open_app, system_volume), <code className="text-[#F5A8D5]">app</code> (spotify, ytmusic, youtube, morpheus), <code className="text-[#F5A8D5]">q</code> (texto da busca), <code className="text-[#F5A8D5]">op</code> (up, down, mute, unmute, set) e <code className="text-[#F5A8D5]">volume</code> (0 a 100).
            </p>
          </div>
        )}

        {bridgeConfig.mode === 'ios-shortcuts' && (
          <div className="space-y-2 rounded-xl border border-[#C4A7FF]/14 bg-[#0D091D]/70 p-3.5">
            <label
              htmlFor="mina-bridge-shortcut"
              className="block text-xs font-medium text-[#E5DAFF]"
            >
              Nome do Atalho no app Atalhos (iPhone/iPad)
            </label>
            <input
              id="mina-bridge-shortcut"
              type="text"
              value={bridgeConfig.shortcutName}
              onChange={(e) =>
                updateBridgeConfig({ shortcutName: e.target.value })
              }
              placeholder="Mina Controle"
              className="w-full rounded-xl border border-[#C4A7FF]/22 bg-[#140E2A]/85 px-3 py-2 text-xs text-[#F5F0FF] placeholder:text-[#C4A7FF]/40 focus:border-[#F5A8D5]/60 focus:outline-none"
            />
            <p className="text-[11px] text-[#C4A7FF]/75">
              A Mina passa a instrução como entrada de texto para esse atalho (ex.: <code className="text-[#F5A8D5]">volume:up</code> ou JSON com app e busca).
            </p>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="mina-morpheus-target"
            className="block text-xs font-medium text-[#E5DAFF]"
          >
            Pacote Android ou URI personalizado para Morpheus / Morpheus YT (opcional)
          </label>
          <input
            id="mina-morpheus-target"
            type="text"
            value={bridgeConfig.morpheusUriOrPackage}
            onChange={(e) =>
              updateBridgeConfig({ morpheusUriOrPackage: e.target.value })
            }
            placeholder="Ex.: com.morpheus.yt ou morpheus://search?q={q}"
            className="w-full rounded-xl border border-[#C4A7FF]/22 bg-[#0D091D]/80 px-3 py-2 text-xs text-[#F5F0FF] placeholder:text-[#C4A7FF]/40 focus:border-[#F5A8D5]/60 focus:outline-none"
          />
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={bridgeConfig.autoLaunchLinks}
          onClick={() =>
            updateBridgeConfig({ autoLaunchLinks: !bridgeConfig.autoLaunchLinks })
          }
          className={`w-full rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
            bridgeConfig.autoLaunchLinks
              ? 'border-[#F5A8D5]/45 bg-[#8B5CF6]/22 text-[#F5F0FF]'
              : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75'
          }`}
        >
          {bridgeConfig.autoLaunchLinks
            ? 'Abrir links de mídia automaticamente ao pedir no chat'
            : 'Mostrar somente botão no balão antes de abrir o app'}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleTestSpotify()}
            className="min-h-[38px] rounded-xl border border-[#C4A7FF]/22 bg-[#160E2E]/85 px-3 py-1.5 text-xs font-medium text-[#E5DAFF] transition-colors hover:border-[#F5A8D5]/45 hover:text-white"
          >
            Testar Spotify
          </button>
          <button
            type="button"
            onClick={() => void handleTestBridgeVolume()}
            className="min-h-[38px] rounded-xl border border-[#C4A7FF]/22 bg-[#160E2E]/85 px-3 py-1.5 text-xs font-medium text-[#E5DAFF] transition-colors hover:border-[#F5A8D5]/45 hover:text-white"
          >
            Testar Volume +
          </button>
          {bridgeTestNotice && (
            <span className="text-[11px] text-[#F5A8D5]">{bridgeTestNotice}</span>
          )}
        </div>
      </section>

      <PWAInstallSettingsCard />
    </div>
  );
}

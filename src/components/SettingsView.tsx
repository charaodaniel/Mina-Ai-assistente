import {
  Check,
  Cpu,
  Gauge,
  Layers,
  Loader2,
  Mic,
  Monitor,
  Play,
  RefreshCw,
  ShieldCheck,
  Square,
  Volume2,
} from 'lucide-react';
import { RENDERER_CATALOG } from '../character/CharacterController';
import { REGISTERED_PROVIDERS } from '../core/aiProviderClient';
import type { WakeWordStatus } from '../core/useWakeWord';
import { PWAInstallSettingsCard } from './PWAInstallButton';
import type {
  AppearanceSettings,
  AppSettings,
  CharacterQuality,
  ProviderHealthStatus,
  RendererEngineId,
  VoiceName,
} from '../types/mina';

const VOICE_OPTIONS: Array<{
  id: VoiceName;
  label: string;
  badge?: string;
  description: string;
}> = [
  {
    id: 'Leda',
    label: 'Leda · Jovem e delicada',
    badge: 'Jovem',
    description: 'Timbre juvenil leve, doce e natural para conversas do dia a dia.',
  },
  {
    id: 'Laomedeia',
    label: 'Laomedeia · Jovem e animada',
    badge: 'Jovem',
    description: 'Voz jovem alegre, vibrante e espontânea com energia contagiante.',
  },
  {
    id: 'Aoede',
    label: 'Aoede · Jovem e fluida',
    badge: 'Jovem',
    description: 'Tom leve, arejado e descontraído com cadência natural.',
  },
  {
    id: 'Despina',
    label: 'Despina · Doce e suave',
    badge: 'Jovem',
    description: 'Voz jovem macia, gentil e acolhedora para momentos tranquilos.',
  },
  {
    id: 'Achernar',
    label: 'Achernar · Meiga e calma',
    badge: 'Jovem',
    description: 'Timbre delicado e próximo com entonação suave.',
  },
  {
    id: 'Autonoe',
    label: 'Autonoe · Brilhante e sorridente',
    badge: 'Jovem',
    description: 'Voz jovem clara e positiva com tom expressivo.',
  },
  {
    id: 'Vindemiatrix',
    label: 'Vindemiatrix · Terna e serena',
    description: 'Tom feminino gentil, equilibrado e delicado.',
  },
  {
    id: 'Sulafat',
    label: 'Sulafat · Calorosa e amiga',
    description: 'Voz jovem afetuosa e envolvente.',
  },
  {
    id: 'Zephyr',
    label: 'Zephyr · Expressiva',
    description: 'Tom leve e arejado com entonação delicada.',
  },
  {
    id: 'Kore',
    label: 'Kore · Equilibrada',
    description: 'Timbre claro e firme clássico.',
  },
  {
    id: 'Puck',
    label: 'Puck · Brincalhona',
    description: 'Voz espontânea e cheia de ritmo.',
  },
];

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
  onPreviewVoice?: (voiceName: VoiceName) => Promise<void>;
  onToggleWakeWord: () => void;
  onRefreshHealth: () => void;
  onResetCooldowns: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateAppearance: (patch: Partial<AppearanceSettings>) => void;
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
}: SettingsViewProps) {
  const providerList =
    health?.providers && health.providers.length > 0
      ? health.providers
      : REGISTERED_PROVIDERS.map((p) => ({
          id: p.id,
          label: p.label,
          description: p.description,
          configured: p.id === 'gemini' || p.id === 'free-llm',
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
      <div className="border-b border-[#C4A7FF]/12 pb-4">
        <h2 className="font-display text-2xl font-semibold text-[#F5F0FF]">
          Configurações
        </h2>
        <p className="mt-1 text-sm text-[#C4A7FF]/75">
          Ajustes de provedor de IA, motor de renderização, desempenho, voz e módulos da Mina.
        </p>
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
              Transmissão de respostas
            </h3>
            <p className="mt-1 text-xs text-[#C4A7FF]/75">
              Exibe as palavras da Mina progressivamente enquanto ela responde.
            </p>
            <button
              type="button"
              role="switch"
              aria-checked={settings.streamingEnabled}
              onClick={() =>
                onUpdateSettings({
                  streamingEnabled: !settings.streamingEnabled,
                })
              }
              className={`mt-3 w-full rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                settings.streamingEnabled
                  ? 'border-[#C4A7FF]/45 bg-[#8B5CF6]/22 text-[#F5F0FF]'
                  : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75'
              }`}
            >
              {settings.streamingEnabled
                ? 'Streaming progressivo ativado'
                : 'Resposta completa por vez'}
            </button>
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
            Fale pelo microfone no chat usando transcrição via Gemini.
          </p>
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

          <div className="mina-scroll grid max-h-[300px] gap-2 overflow-y-auto pr-1">
            {VOICE_OPTIONS.map((voice) => {
              const selected = settings.voiceName === voice.id;
              const isPreviewTarget =
                speakingMessageId === `voice-preview-${voice.id}`;
              const isBusyPreview =
                isPreviewTarget && (isSynthesizingVoice || isPlayingVoice);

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
                    onClick={() => onUpdateSettings({ voiceName: voice.id })}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-2 text-xs font-medium text-[#F5F0FF]">
                      <span className="truncate">{voice.label}</span>
                      {voice.badge && (
                        <span className="shrink-0 rounded bg-[#F5A8D5]/18 px-1.5 py-0.5 text-[10px] font-medium text-[#F5A8D5]">
                          {voice.badge}
                        </span>
                      )}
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
                      onClick={() => void onPreviewVoice(voice.id)}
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

      <PWAInstallSettingsCard />
    </div>
  );
}

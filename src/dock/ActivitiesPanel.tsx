import { useState } from 'react';
import {
  ArrowRightLeft,
  CloudSun,
  Compass,
  Coins,
  Footprints,
  Gamepad2,
  MapPin,
  MessageSquare,
  Mic,
  Music2,
  Play,
  Settings,
  Smartphone,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { requestMinaWalk } from '../character/walkEngine';
import { MINA_CHARACTER_PROFILE } from '../characters/characterRegistry';
import {
  executeDeviceCommand,
  getBridgeModeLabel,
  isPhoneBridgeConfigured,
  loadPhoneBridgeConfig,
} from '../core/deviceBridge';
import type {
  DeviceAppId,
  DeviceVolumeOperation,
  OutfitId,
  SkinId,
} from '../types/mina';

interface ActivitiesPanelProps {
  currentEnvironmentId?: SkinId;
  onVisitEnvironment?: (skinId: SkinId, outfitId?: OutfitId) => void;
  onStartConversationPrompt: (prompt: string, activityTitle?: string) => Promise<void>;
  onStartVoice: () => void;
  onOpenPhoneBridgeSettings?: () => void;
}

const CURRENCY_OPTIONS = [
  { code: 'USD', label: 'Dólar (USD)' },
  { code: 'EUR', label: 'Euro (EUR)' },
  { code: 'BRL', label: 'Real (BRL)' },
  { code: 'GBP', label: 'Libra (GBP)' },
  { code: 'ARS', label: 'Peso Arg. (ARS)' },
  { code: 'JPY', label: 'Iene (JPY)' },
  { code: 'BTC', label: 'Bitcoin (BTC)' },
];

const ACTIVE_INTERACTIONS = [
  {
    title: 'Projetos e ideias do dia',
    description:
      'Trocar ideias sobre design, código ou organizar três prioridades leves com a Mina.',
    prompt:
      'Mina, me conta o que você anda mexendo aí no seu computador hoje — vamos organizar três ideias juntos?',
  },
  {
    title: 'Papo espontâneo e opinião sincera',
    description:
      'Conversar sem formalidade, provocar de leve e ouvir a opinião própria da Mina.',
    prompt:
      'E aí Mina, sem ficar concordando com tudo: qual é a melhor coisa para fazer quando o dia parece monótono?',
  },
  {
    title: 'Check-in do momento',
    description:
      'Contar como está sendo seu dia e acompanhar as reações e o humor dela em tempo real.',
    prompt: 'Oi Mina, quero te contar como está sendo meu dia até agora.',
  },
  {
    title: 'Sobre o mundo e a origem dela',
    description:
      'Explorar o quarto digital da Mina e o mistério leve sobre como ela surgiu ali.',
    prompt:
      'Mina, como é a rotina aí no seu universo digital? Você lembra de como tudo começou?',
  },
];

const UPCOMING_ACTIVITIES = [
  {
    icon: Gamepad2,
    title: 'Mini-jogos interativos',
    description:
      'Espaço reservado para jogos leves e desafios cooperativos com a Mina em versões futuras.',
  },
  {
    icon: Music2,
    title: 'Sessão musical compartilhada',
    description:
      'Espaço reservado para ambiente sonoro e reações musicais sincronizadas no quarto virtual.',
  },
  {
    icon: Sparkles,
    title: 'Roleplay Mode isolado',
    description:
      'Modo narrativo separado com memória e contexto próprios, sem misturar com o Daily Mode.',
  },
];

export function ActivitiesPanel({
  currentEnvironmentId,
  onVisitEnvironment,
  onStartConversationPrompt,
  onStartVoice,
  onOpenPhoneBridgeSettings,
}: ActivitiesPanelProps) {
  const environments = MINA_CHARACTER_PROFILE.universeEnvironments;
  const [weatherCity, setWeatherCity] = useState('São Paulo');
  const [weatherDetailMode, setWeatherDetailMode] = useState<'simple' | 'detailed'>('simple');
  const [fxAmount, setFxAmount] = useState('100');
  const [fxFrom, setFxFrom] = useState('USD');
  const [fxTo, setFxTo] = useState('BRL');
  const [mediaQuery, setMediaQuery] = useState('');
  const [deviceFeedback, setDeviceFeedback] = useState<string | null>(null);
  const bridgeConfig = loadPhoneBridgeConfig();
  const bridgeConfigured = isPhoneBridgeConfigured(bridgeConfig);

  const handleQuickAppLaunch = async (app: DeviceAppId, appLabel: string) => {
    const cleanQuery = mediaQuery.trim();
    const res = await executeDeviceCommand(
      {
        action: cleanQuery ? 'open_media' : 'open_app',
        app,
        appLabel,
        ...(cleanQuery ? { query: cleanQuery } : {}),
      },
      bridgeConfig,
      { forceLaunch: true }
    );
    setDeviceFeedback(res.subtitle);
  };

  const handleQuickPhoneVolume = async (op: DeviceVolumeOperation) => {
    const res = await executeDeviceCommand(
      {
        action: 'system_volume',
        volumeOp: op,
      },
      bridgeConfig,
      { forceLaunch: true }
    );
    setDeviceFeedback(res.subtitle);
  };

  const handleWeatherLookup = () => {
    const city = weatherCity.trim();
    const prompt = city
      ? weatherDetailMode === 'detailed'
        ? `Mina, busca no Google a previsão detalhada do tempo hoje em ${city} (temperatura atual, sensação térmica, mínima e máxima, chance de chuva, umidade e vento).`
        : `Mina, busca no Google como está o clima hoje em ${city} em versão simples e direta (temperatura, condição e previsão resumida, sem detalhes extras).`
      : weatherDetailMode === 'detailed'
        ? 'Mina, quero a previsão do tempo detalhada de hoje — busca no Google para a minha cidade ou me pergunta onde estou.'
        : 'Mina, quero ver o clima de hoje em versão simples — busca no Google para a minha cidade ou me pergunta onde estou.';
    void onStartConversationPrompt(
      prompt,
      city
        ? `Clima ${weatherDetailMode === 'detailed' ? 'detalhado' : 'direto'} · ${city}`
        : 'Previsão do tempo'
    );
  };

  const handleCurrencyConvert = () => {
    const rawNum = Number(fxAmount.replace(',', '.'));
    const validAmount = Number.isFinite(rawNum) && rawNum > 0 ? rawNum : 1;
    const prompt = `Mina, busca no Google a cotação atual de ${fxFrom} para ${fxTo} agora e converte ${validAmount} ${fxFrom} para ${fxTo}.`;
    void onStartConversationPrompt(
      prompt,
      `Conversão ${validAmount} ${fxFrom} → ${fxTo}`
    );
  };

  const handleSwapCurrencies = () => {
    setFxFrom(fxTo);
    setFxTo(fxFrom);
  };

  return (
    <div className="space-y-6 rounded-2xl border border-[#C4A7FF]/22 bg-[#130C28]/82 p-5 sm:p-6 backdrop-blur-xl shadow-[0_18px_48px_rgba(8,5,18,0.6)]">
      <div className="border-b border-[#C4A7FF]/12 pb-4">
        <h2 className="font-display text-2xl font-semibold text-[#F5F0FF]">
          Atividades e rotina da Mina
        </h2>
        <p className="mt-1 text-sm text-[#C4A7FF]/75">
          Consulte clima e moedas pela busca do Google no Gemini, visite os ambientes ou converse com a Mina.
        </p>
      </div>

      {/* Consultas rápidas via Busca do Google no Gemini */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CloudSun className="h-4 w-4 text-[#F5A8D5]" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold text-[#E5DAFF]">
              Tempo e cotações via Busca do Google
            </h3>
          </div>
          <span className="text-[11px] text-[#C4A7FF]/70">
            Integrado ao Gemini
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#C4A7FF]/18 bg-[#160E2E]/78 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F0FF]">
                  <CloudSun className="h-4 w-4 shrink-0 text-[#F5A8D5]" aria-hidden="true" />
                  <span>Previsão do tempo</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#C4A7FF]/80">
                  Escolha resposta direta (só graus e condição) ou previsão detalhada.
                </p>
              </div>
              <div
                role="group"
                aria-label="Estilo da previsão do tempo"
                className="flex items-center gap-0.5 rounded-lg border border-[#C4A7FF]/18 bg-[#0D091D]/80 p-0.5 shrink-0"
              >
                <button
                  type="button"
                  onClick={() => setWeatherDetailMode('simple')}
                  aria-pressed={weatherDetailMode === 'simple'}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    weatherDetailMode === 'simple'
                      ? 'bg-[#8B5CF6] text-white'
                      : 'text-[#C4A7FF]/80 hover:text-white'
                  }`}
                >
                  Simples
                </button>
                <button
                  type="button"
                  onClick={() => setWeatherDetailMode('detailed')}
                  aria-pressed={weatherDetailMode === 'detailed'}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    weatherDetailMode === 'detailed'
                      ? 'bg-[#8B5CF6] text-white'
                      : 'text-[#C4A7FF]/80 hover:text-white'
                  }`}
                >
                  Detalhada
                </button>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={weatherCity}
                onChange={(e) => setWeatherCity(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleWeatherLookup();
                  }
                }}
                placeholder="Ex.: São Paulo, Manaus, Curitiba..."
                aria-label="Cidade para previsão do tempo"
                className="min-w-0 flex-1 rounded-xl border border-[#C4A7FF]/22 bg-[#0D091D]/80 px-3 py-1.5 text-xs text-[#F5F0FF] placeholder:text-[#C4A7FF]/45 focus:border-[#F5A8D5]/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleWeatherLookup}
                className="shrink-0 rounded-xl border border-[#F5A8D5]/45 bg-[#8B5CF6]/28 px-3 py-1.5 text-xs font-medium text-[#F5F0FF] transition-colors hover:bg-[#8B5CF6]/45 whitespace-nowrap"
              >
                Ver clima
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#C4A7FF]/18 bg-[#160E2E]/78 p-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F0FF]">
                <Coins className="h-4 w-4 shrink-0 text-[#F5A8D5]" aria-hidden="true" />
                <span>Cotação e conversão</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#C4A7FF]/80">
                Dólar, euro, libra, bitcoin e conversão direta em tempo real.
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  inputMode="decimal"
                  value={fxAmount}
                  onChange={(e) => setFxAmount(e.target.value)}
                  aria-label="Valor para converter"
                  className="w-20 rounded-xl border border-[#C4A7FF]/22 bg-[#0D091D]/80 px-2.5 py-1.5 text-xs font-mono-tabular text-[#F5F0FF] focus:border-[#F5A8D5]/60 focus:outline-none"
                />
                <select
                  value={fxFrom}
                  onChange={(e) => setFxFrom(e.target.value)}
                  aria-label="Moeda de origem"
                  className="min-w-0 flex-1 rounded-xl border border-[#C4A7FF]/22 bg-[#0D091D]/80 px-2 py-1.5 text-xs text-[#F5F0FF] focus:border-[#F5A8D5]/60 focus:outline-none"
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={`from-${c.code}`} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleSwapCurrencies}
                  aria-label="Inverter moedas"
                  title="Inverter moedas"
                  className="rounded-lg border border-[#C4A7FF]/18 bg-[#0D091D]/70 p-1.5 text-[#C4A7FF] hover:border-[#F5A8D5]/45 hover:text-white"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <select
                  value={fxTo}
                  onChange={(e) => setFxTo(e.target.value)}
                  aria-label="Moeda de destino"
                  className="min-w-0 flex-1 rounded-xl border border-[#C4A7FF]/22 bg-[#0D091D]/80 px-2 py-1.5 text-xs text-[#F5F0FF] focus:border-[#F5A8D5]/60 focus:outline-none"
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={`to-${c.code}`} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void onStartConversationPrompt(
                      'Mina, busca no Google quanto está a cotação do dólar comercial e do euro hoje para real.',
                      'Cotação dólar e euro hoje'
                    )
                  }
                  className="text-[11px] font-medium text-[#C4A7FF]/85 hover:text-[#F5A8D5]"
                >
                  Dólar & Euro hoje
                </button>
                <button
                  type="button"
                  onClick={handleCurrencyConvert}
                  className="rounded-xl border border-[#F5A8D5]/45 bg-[#8B5CF6]/28 px-3 py-1.5 text-xs font-medium text-[#F5F0FF] transition-colors hover:bg-[#8B5CF6]/45"
                >
                  Converter
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Controle rápido de apps e celular (PWA) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-[#F5A8D5]" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold text-[#E5DAFF]">
              Controle de mídia e celular no PWA
            </h3>
          </div>
          {onOpenPhoneBridgeSettings && (
            <button
              type="button"
              onClick={onOpenPhoneBridgeSettings}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#C4A7FF]/80 hover:text-[#F5A8D5]"
            >
              <Settings className="h-3 w-3" aria-hidden="true" />
              <span>
                {bridgeConfigured
                  ? getBridgeModeLabel(bridgeConfig.mode)
                  : 'Configurar ponte'}
              </span>
            </button>
          )}
        </div>

        <div className="rounded-2xl border border-[#C4A7FF]/18 bg-[#160E2E]/78 p-4 space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              value={mediaQuery}
              onChange={(e) => setMediaQuery(e.target.value)}
              placeholder="Música, artista ou vídeo para buscar nos apps..."
              aria-label="Música ou vídeo para abrir no aplicativo"
              className="min-w-0 flex-1 rounded-xl border border-[#C4A7FF]/22 bg-[#0D091D]/80 px-3 py-2 text-xs text-[#F5F0FF] placeholder:text-[#C4A7FF]/45 focus:border-[#F5A8D5]/60 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              [
                { id: 'spotify', label: 'Spotify' },
                { id: 'ytmusic', label: 'YT Music' },
                { id: 'youtube', label: 'YouTube' },
                { id: 'morpheus', label: 'Morpheus YT' },
              ] as Array<{ id: DeviceAppId; label: string }>
            ).map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={() => void handleQuickAppLaunch(app.id, app.label)}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#C4A7FF]/22 bg-[#0D091D]/80 px-3 py-2 text-xs font-medium text-[#F5F0FF] whitespace-nowrap transition-colors hover:border-[#F5A8D5]/50 hover:bg-[#8B5CF6]/25"
              >
                <Play className="h-3.5 w-3.5 text-[#F5A8D5] shrink-0" aria-hidden="true" />
                <span>{app.label}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#C4A7FF]/12 pt-3">
            <span className="text-xs text-[#C4A7FF]/80">
              Volume do aparelho {bridgeConfigured ? `(${getBridgeModeLabel(bridgeConfig.mode)})` : '(requer ponte)'}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleQuickPhoneVolume('down')}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#C4A7FF]/22 bg-[#0D091D]/80 px-3 py-1.5 text-xs font-medium text-[#E5DAFF] transition-colors hover:border-[#F5A8D5]/50 hover:text-white"
              >
                <Volume2 className="h-3.5 w-3.5 text-[#F5A8D5]" aria-hidden="true" />
                <span>-</span>
              </button>
              <button
                type="button"
                onClick={() => void handleQuickPhoneVolume('mute')}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#C4A7FF]/22 bg-[#0D091D]/80 px-3 py-1.5 text-xs font-medium text-[#E5DAFF] transition-colors hover:border-[#F5A8D5]/50 hover:text-white"
              >
                <VolumeX className="h-3.5 w-3.5 text-[#F5A8D5]" aria-hidden="true" />
                <span>Mudo</span>
              </button>
              <button
                type="button"
                onClick={() => void handleQuickPhoneVolume('up')}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#C4A7FF]/22 bg-[#0D091D]/80 px-3 py-1.5 text-xs font-medium text-[#E5DAFF] transition-colors hover:border-[#F5A8D5]/50 hover:text-white"
              >
                <Volume2 className="h-3.5 w-3.5 text-[#F5A8D5]" aria-hidden="true" />
                <span>+</span>
              </button>
            </div>
          </div>

          {deviceFeedback && (
            <p className="text-[11px] text-[#F5A8D5]/95">{deviceFeedback}</p>
          )}
        </div>
      </section>

      {/* Ambientes da rotina da Mina */}
      {onVisitEnvironment && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#F5A8D5]" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold text-[#E5DAFF]">
              Ambientes da casa e cidade digital
            </h3>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {environments.map((env) => {
              const isHere = currentEnvironmentId === env.id;
              return (
                <button
                  key={env.id}
                  type="button"
                  onClick={() => onVisitEnvironment(env.id, env.pairedOutfitId)}
                  className={`overflow-hidden rounded-xl border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5] ${
                    isHere
                      ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/22'
                      : 'border-[#C4A7FF]/16 bg-[#160E2E]/78 hover:border-[#F5A8D5]/40'
                  }`}
                >
                  <div className="h-16 w-full overflow-hidden border-b border-[#C4A7FF]/12">
                    <img
                      src={env.bgSrc}
                      alt={env.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-2.5">
                    <div className="flex items-center justify-between gap-1 text-xs font-semibold text-[#F5F0FF]">
                      <span className="truncate">{env.name}</span>
                      {isHere && (
                        <span className="text-[10px] font-medium text-[#F5A8D5]">
                          Atual
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#C4A7FF]/75 truncate">
                      {env.role}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Ações reais disponíveis */}
      <section className="space-y-3">
        <h3 className="font-display text-base font-semibold text-[#E5DAFF]">
          Disponíveis agora
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              requestMinaWalk();
              setDeviceFeedback('Mina começou a passear pelo quarto!');
              setTimeout(() => setDeviceFeedback(null), 3500);
            }}
            className="flex flex-col justify-between rounded-2xl border border-[#F5A8D5]/35 bg-gradient-to-br from-[#8B5CF6]/22 to-[#F5A8D5]/14 p-4 text-left transition-colors hover:border-[#F5A8D5]/60 hover:bg-[#8B5CF6]/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5] sm:col-span-2"
          >
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F0FF]">
                <Footprints
                  className="h-4 w-4 shrink-0 text-[#F5A8D5]"
                  aria-hidden="true"
                />
                <span>Passear pelo quarto agora (Caminhada viva 2D)</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#C4A7FF]/85">
                Faz a Mina se levantar e caminhar livremente pela tela com ciclo articulado de pernas, elevação de passos, balanço contralateral de braços e inclinação suave de cabeça.
              </p>
            </div>
            <span className="mt-3 text-xs font-semibold text-[#F5A8D5] flex items-center gap-1">
              Iniciar caminhada no quarto →
            </span>
          </button>

          {ACTIVE_INTERACTIONS.map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => void onStartConversationPrompt(item.prompt, item.title)}
              className="flex flex-col justify-between rounded-2xl border border-[#C4A7FF]/18 bg-[#160E2E]/78 p-4 text-left transition-colors hover:border-[#F5A8D5]/45 hover:bg-[#8B5CF6]/22 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5]"
            >
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F0FF]">
                  <MessageSquare
                    className="h-4 w-4 shrink-0 text-[#F5A8D5]"
                    aria-hidden="true"
                  />
                  <span>{item.title}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#C4A7FF]/80">
                  {item.description}
                </p>
              </div>
              <span className="mt-3 text-xs font-medium text-[#F5A8D5]">
                Iniciar no chat
              </span>
            </button>
          ))}

          <button
            type="button"
            onClick={onStartVoice}
            className="flex flex-col justify-between rounded-2xl border border-[#C4A7FF]/18 bg-[#160E2E]/78 p-4 text-left transition-colors hover:border-[#F5A8D5]/45 hover:bg-[#8B5CF6]/22 sm:col-span-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5]"
          >
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F0FF]">
                <Mic
                  className="h-4 w-4 shrink-0 text-[#F5A8D5]"
                  aria-hidden="true"
                />
                <span>Conversa rápida por voz</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#C4A7FF]/80">
                Ativa o microfone imediatamente para falar com a Mina e ouvir a resposta em áudio.
              </p>
            </div>
            <span className="mt-3 text-xs font-medium text-[#F5A8D5]">
              Ativar ouvido da Mina
            </span>
          </button>
        </div>
      </section>

      {/* Espaço reservado honesto para funcionalidades futuras (não clicáveis) */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-[#C4A7FF]" aria-hidden="true" />
          <h3 className="font-display text-base font-semibold text-[#E5DAFF]">
            Funcionalidades futuras planejadas
          </h3>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {UPCOMING_ACTIVITIES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-[#C4A7FF]/12 bg-[#100B20]/65 p-4 opacity-80"
              >
                <div className="flex items-center justify-between gap-2">
                  <Icon
                    className="h-4 w-4 shrink-0 text-[#C4A7FF]/80"
                    aria-hidden="true"
                  />
                  <span className="text-[11px] text-[#C4A7FF]/65">
                    Em planejamento
                  </span>
                </div>
                <div className="mt-2.5 text-sm font-semibold text-[#F5F0FF]">
                  {item.title}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#C4A7FF]/70">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
